import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  GLINER_DEFAULT_MAX_WIDTH,
  GLINER_DEFAULT_MODEL_URL,
  GLINER_DEFAULT_THRESHOLD,
  GLINER_DEFAULT_TOKENIZER,
  glinerModelCachePath,
  isRemoteModelSource,
  materializeGlinerModel,
  resolveGlinerConfig,
} from '../gliner-config.js';

describe('resolveGlinerConfig', () => {
  it('returns the working ONNX defaults', () => {
    const config = resolveGlinerConfig({}, '/home/tester');
    expect(config.modelSource).toBe(GLINER_DEFAULT_MODEL_URL);
    expect(config.tokenizerPath).toBe(GLINER_DEFAULT_TOKENIZER);
    expect(config.maxWidth).toBe(GLINER_DEFAULT_MAX_WIDTH);
    expect(config.threshold).toBe(GLINER_DEFAULT_THRESHOLD);
    expect(config.cacheDir).toBe('/home/tester/.cache/entity-resolver');
    expect(config.allowLocalModels).toBe(false);
  });

  it('reads every environment override', () => {
    const config = resolveGlinerConfig(
      {
        ER_GLINER_MODEL_URL: '/models/local.onnx',
        ER_GLINER_TOKENIZER: '/models/tokenizer',
        ER_GLINER_MAX_WIDTH: '8',
        ER_GLINER_THRESHOLD: '0.6',
        ER_GLINER_CACHE_DIR: '/tmp/er-cache',
        ER_GLINER_ALLOW_LOCAL: '1',
      },
      '/home/tester',
    );
    expect(config).toEqual({
      modelSource: '/models/local.onnx',
      tokenizerPath: '/models/tokenizer',
      maxWidth: 8,
      threshold: 0.6,
      cacheDir: '/tmp/er-cache',
      allowLocalModels: true,
    });
  });

  it('falls back on invalid numeric overrides instead of producing NaN', () => {
    const config = resolveGlinerConfig(
      {
        ER_GLINER_MAX_WIDTH: '0',
        ER_GLINER_THRESHOLD: '1.5',
        ER_GLINER_MODEL_URL: '',
        ER_GLINER_TOKENIZER: '',
        ER_GLINER_CACHE_DIR: '',
      },
      '/home/tester',
    );
    expect(config.maxWidth).toBe(GLINER_DEFAULT_MAX_WIDTH);
    expect(config.threshold).toBe(GLINER_DEFAULT_THRESHOLD);
    expect(config.modelSource).toBe(GLINER_DEFAULT_MODEL_URL);
    expect(config.tokenizerPath).toBe(GLINER_DEFAULT_TOKENIZER);
    expect(config.cacheDir).toBe('/home/tester/.cache/entity-resolver');
  });

  it('rejects non-integer widths and non-positive thresholds', () => {
    const invalid = resolveGlinerConfig(
      { ER_GLINER_MAX_WIDTH: '12.5', ER_GLINER_THRESHOLD: '0 ' },
      '/home/tester',
    );
    expect(invalid.maxWidth).toBe(GLINER_DEFAULT_MAX_WIDTH);
    expect(invalid.threshold).toBe(GLINER_DEFAULT_THRESHOLD);
  });
});

describe('glinerModelCachePath', () => {
  it('derives a stable name with a URL hash', () => {
    const a = glinerModelCachePath('https://example.test/a/model.onnx', '/cache');
    const b = glinerModelCachePath('https://example.test/b/model.onnx', '/cache');
    expect(a).toMatch(/^\/cache\/gliner\/[0-9a-f]{12}-model\.onnx$/);
    expect(b).not.toBe(a);
    expect(glinerModelCachePath('https://example.test/a/model.onnx', '/cache')).toBe(a);
  });

  it('sanitises odd file names and falls back for empty ones', () => {
    const encoded = glinerModelCachePath('https://example.test/a/model%20v1.onnx', '/cache');
    expect(encoded).toMatch(/^\/cache\/gliner\/[0-9a-f]{12}-model_20v1\.onnx$/);
    const empty = glinerModelCachePath('https://example.test/', '/cache');
    expect(empty).toMatch(/\/[0-9a-f]{12}-model\.onnx$/);
  });

  it('recognises only http(s) sources as remote', () => {
    expect(isRemoteModelSource('https://example.test/model.onnx')).toBe(true);
    expect(isRemoteModelSource('HTTP://example.test/model.onnx')).toBe(true);
    expect(isRemoteModelSource('/models/model.onnx')).toBe(false);
    expect(isRemoteModelSource('model.onnx')).toBe(false);
  });
});

describe('materializeGlinerModel', () => {
  let root: string;
  let cacheDir: string;
  let server: ReturnType<typeof createServer>;
  let baseUrl: string;
  let requests = 0;
  const payload = Buffer.from('fake-onnx-bytes');

  function handler(request: IncomingMessage, response: ServerResponse): void {
    requests++;
    const url = new URL(request.url ?? '/', 'http://127.0.0.1').pathname;
    if (url === '/model.onnx') {
      response.writeHead(200, { 'content-type': 'application/octet-stream' });
      response.end(payload);
    } else if (url === '/empty.onnx') {
      response.writeHead(200, { 'content-type': 'application/octet-stream' });
      response.end(Buffer.alloc(0));
    } else if (url === '/no-content.onnx') {
      response.writeHead(204);
      response.end();
    } else {
      response.writeHead(404);
      response.end('missing');
    }
  }

  beforeAll(async () => {
    root = await mkdtemp(join(tmpdir(), 'er-gliner-'));
    cacheDir = join(root, 'cache');
    server = createServer(handler);
    await new Promise<void>((resolve) => {
      server.listen(0, '127.0.0.1', () => {
        resolve();
      });
    });
    const address = server.address();
    if (address === null || typeof address === 'string') {
      throw new Error('Expected a TCP server address');
    }
    baseUrl = `http://127.0.0.1:${address.port}`;
  });

  afterAll(async () => {
    await new Promise<void>((resolve) => {
      server.close(() => {
        resolve();
      });
    });
    await rm(root, { recursive: true, force: true });
  });

  it('passes a local model path through without touching the network', async () => {
    const local = join(root, 'local.onnx');
    await writeFile(local, payload);
    expect(await materializeGlinerModel(local, cacheDir)).toBe(local);
  });

  it('streams a remote model into the cache and reuses the cached file', async () => {
    requests = 0;
    const first = await materializeGlinerModel(`${baseUrl}/model.onnx`, cacheDir);
    const second = await materializeGlinerModel(`${baseUrl}/model.onnx`, cacheDir);
    expect(first).toBe(second);
    expect(await readFile(first)).toEqual(payload);
    expect(requests).toBe(1);
  });

  it('rejects an HTTP error without leaving a cache entry', async () => {
    await expect(materializeGlinerModel(`${baseUrl}/missing.onnx`, cacheDir)).rejects.toThrow(
      /HTTP 404/,
    );
  });

  it('rejects an empty response and removes the temporary file', async () => {
    await expect(materializeGlinerModel(`${baseUrl}/empty.onnx`, cacheDir)).rejects.toThrow(
      /is empty/,
    );
  });

  it('rejects a response without a body', async () => {
    await expect(materializeGlinerModel(`${baseUrl}/no-content.onnx`, cacheDir)).rejects.toThrow(
      /HTTP 204/,
    );
  });

  it('redownloads when a cache entry is a directory rather than a file', async () => {
    requests = 0;
    const url = `${baseUrl}/model.onnx?dir=1`;
    const cachePath = glinerModelCachePath(url, cacheDir);
    await rm(cachePath, { force: true });
    await (await import('node:fs/promises')).mkdir(cachePath, { recursive: true });
    const path = await materializeGlinerModel(url, cacheDir);
    expect(path).toBe(cachePath);
    expect(requests).toBe(1);
    expect(await readFile(path)).toEqual(payload);
  });
});
