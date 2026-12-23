/**
 * Offline-first local provider factory — real archive over HTTP, injected
 * pipeline double for the Transformer call.
 */
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { createHash } from 'node:crypto';
import { createLocalEmbeddingProvider } from '../../embedding/local-provider.js';
import { EMBEDDING_MODEL_ID } from '../../embedding/model-downloader.js';
import {
  TransformersEmbeddingProvider,
  type TransformersLoadOptions,
} from '../../embedding/transformers-provider.js';

const execFileAsync = promisify(execFile);

async function buildZip(root: string): Promise<Buffer> {
  const stage = join(root, 'stage');
  const modelDir = join(stage, 'Xenova/bge-small-en-v1.5');
  await mkdir(join(modelDir, 'onnx'), { recursive: true });
  const files: Record<string, string> = {
    'config.json': '{}',
    'tokenizer.json': '{}',
    'tokenizer_config.json': '{}',
    'onnx/model_quantized.onnx': 'weights',
  };
  const entries: { path: string; sha256: string; size: number }[] = [];
  for (const [path, content] of Object.entries(files)) {
    await writeFile(join(modelDir, path), content);
    const data = Buffer.from(content);
    entries.push({
      path,
      sha256: createHash('sha256').update(data).digest('hex'),
      size: data.length,
    });
  }
  await writeFile(
    join(modelDir, 'model-descriptor.json'),
    JSON.stringify({ schema: 1, model: { id: EMBEDDING_MODEL_ID }, files: entries }),
  );
  const zipPath = join(root, 'm.zip');
  await execFileAsync('zip', ['-qr', zipPath, 'Xenova'], { cwd: stage });
  return readFile(zipPath);
}

describe('createLocalEmbeddingProvider', () => {
  let baseUrl = '';
  let close: () => Promise<void> = () => Promise.resolve();
  const zips = new Map<string, Buffer>();

  beforeAll(async () => {
    const server = createServer((req, res) => {
      const body = zips.get(req.url ?? '');
      if (!body) {
        res.writeHead(404);
        res.end();
        return;
      }
      res.writeHead(200, { 'content-length': String(body.length) });
      res.end(body);
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    baseUrl = `http://127.0.0.1:${String((server.address() as AddressInfo).port)}`;
    close = () =>
      new Promise<void>((resolve, reject) => {
        server.close((e) => {
          if (e) reject(e);
          else resolve();
        });
      });
  });

  afterAll(async () => {
    await close();
  });

  it('downloads the asset once and wires an offline loader', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'er-local-'));
    try {
      zips.set('/m.zip', await buildZip(dir));
      const captured: { id: string; options: TransformersLoadOptions }[] = [];
      const pipe = (text: string) =>
        Promise.resolve({ data: new Float32Array(384).fill(text.length) });
      const options = {
        cacheDir: join(dir, 'cache'),
        source: 'custom' as const,
        url: `${baseUrl}/m.zip`,
        env: {},
        loadPipeline: (id: string, loaderOptions: TransformersLoadOptions) => {
          captured.push({ id, options: loaderOptions });
          return Promise.resolve(pipe);
        },
      };
      const first = await createLocalEmbeddingProvider(options);
      expect(first.asset.cached).toBe(false);
      expect(first.provider.dimensions).toBe(384);
      await first.provider.embed(['hello']);
      expect(captured).toEqual([
        {
          id: EMBEDDING_MODEL_ID,
          options: { localModelPath: join(dir, 'cache'), offline: true },
        },
      ]);
      const firstVectors = await first.provider.embed(['hello']);
      expect(firstVectors).toHaveLength(1);
      expect(firstVectors[0]).toHaveLength(384);
      const second = await createLocalEmbeddingProvider(options);
      expect(second.asset.cached).toBe(true);
      await second.provider.dispose();
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
});

describe('TransformersEmbeddingProvider offline options', () => {
  it('passes only present loader options and forwards batchSize', async () => {
    const calls: { id: string; options: TransformersLoadOptions }[] = [];
    const batches: string[] = [];
    const pipe = (input: string | readonly string[]) => {
      const count = typeof input === 'string' ? 1 : input.length;
      batches.push(typeof input === 'string' ? `one:${input}` : `batch:${input.join(',')}`);
      return Promise.resolve({ data: new Float32Array(count * 384).fill(1) });
    };
    const provider = new TransformersEmbeddingProvider({
      modelId: 'Xenova/all-MiniLM-L6-v2',
      batchSize: 2,
      loadPipeline: (id, options) => {
        calls.push({ id, options });
        return Promise.resolve(pipe);
      },
    });

    const vectors = await provider.embed(['a', 'b', 'c']);
    expect(vectors).toHaveLength(3);
    expect(vectors[0]).toHaveLength(384);
    expect(calls).toEqual([{ id: 'Xenova/all-MiniLM-L6-v2', options: {} }]);
    expect(batches).toEqual(['batch:a,b', 'one:c']);
  });
});
