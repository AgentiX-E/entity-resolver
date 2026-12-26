/**
 * Embedding model downloader — real HTTP server, real zip archives, real cache.
 */
import { describe, it, expect, beforeAll, afterAll, afterEach } from 'vitest';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { mkdtemp, mkdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { createHash } from 'node:crypto';
import {
  EMBEDDING_MODEL_ID,
  defaultEmbeddingCacheDir,
  downloadEmbeddingModel,
  embeddingReleaseUrl,
  inspectEmbeddingModel,
  parseEmbeddingModelDescriptor,
  resolveEmbeddingDownloadUrl,
  verifyEmbeddingModelDirectory,
  type EmbeddingModelDescriptor,
} from '../../embedding/model-downloader.js';

const execFileAsync = promisify(execFile);
const MODEL_DIR = `Xenova/bge-small-en-v1.5`;

const DEFAULT_FILES: Record<string, string> = {
  'config.json': '{"hidden_size":384}',
  'tokenizer.json': '{"version":"1.0"}',
  'tokenizer_config.json': '{}',
  'onnx/model_quantized.onnx': 'fake-onnx-weights',
};

interface ArchiveFixture {
  readonly zip: Buffer;
  readonly descriptor: EmbeddingModelDescriptor;
}

async function buildArchive(
  root: string,
  options: { files?: Record<string, string>; tamperDescriptor?: boolean } = {},
): Promise<ArchiveFixture> {
  const files = options.files ?? DEFAULT_FILES;
  const stage = join(root, `stage-${String(Math.random()).slice(2)}`);
  const modelDir = join(stage, MODEL_DIR);
  const entries: { path: string; sha256: string; size: number }[] = [];
  for (const [path, content] of Object.entries(files)) {
    const full = join(modelDir, path);
    await mkdir(join(full, '..'), { recursive: true });
    const data = Buffer.from(content);
    await writeFile(full, data);
    entries.push({
      path,
      sha256: createHash('sha256').update(data).digest('hex'),
      size: data.length,
    });
  }
  let descriptor: EmbeddingModelDescriptor = {
    schema: 1,
    model: { id: EMBEDDING_MODEL_ID, hfRevision: 'test-rev' },
    files: entries,
  };
  if (options.tamperDescriptor) {
    descriptor = {
      ...descriptor,
      files: [{ ...entries[0]!, sha256: 'a'.repeat(64) }, ...entries.slice(1)],
    };
  }
  await writeFile(join(modelDir, 'model-descriptor.json'), JSON.stringify(descriptor));
  const zipPath = join(root, `model-${String(Math.random()).slice(2)}.zip`);
  await execFileAsync('zip', ['-qr', zipPath, 'Xenova'], { cwd: stage });
  return { zip: await readFile(zipPath), descriptor };
}

type RouteHandler = (req: IncomingMessage, res: ServerResponse, count: number) => void;

describe('embedding model downloader', () => {
  const hits = new Map<string, number>();
  let activePath = '';
  let activeHandler: RouteHandler | null = null;
  function setRoute(path: string, handler: RouteHandler): void {
    activePath = path;
    activeHandler = handler;
  }
  function clearRoutes(): void {
    activePath = '';
    activeHandler = null;
  }
  let baseUrl = '';
  let closeServer: () => Promise<void> = () => Promise.resolve();

  beforeAll(async () => {
    const server = createServer((req, res) => {
      const path = (req.url ?? '/').split('?')[0]!;
      const count = (hits.get(path) ?? 0) + 1;
      hits.set(path, count);
      if (activeHandler !== null && path === activePath) activeHandler(req, res, count);
      else {
        res.writeHead(404);
        res.end();
      }
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    baseUrl = `http://127.0.0.1:${String((server.address() as AddressInfo).port)}`;
    closeServer = () =>
      new Promise<void>((resolve, reject) => {
        server.close((e) => {
          if (e) reject(e);
          else resolve();
        });
      });
  });

  afterEach(() => {
    clearRoutes();
    hits.clear();
  });

  afterAll(async () => {
    await closeServer();
  });

  it('validates descriptors strictly', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'er-desc-'));
    try {
      const { descriptor } = await buildArchive(dir);
      const parsed = parseEmbeddingModelDescriptor(JSON.stringify(descriptor));
      expect(parsed).toEqual(descriptor);
      expect(() => parseEmbeddingModelDescriptor('{oops')).toThrow(
        /Invalid embedding model descriptor/,
      );
      expect(() => parseEmbeddingModelDescriptor([])).toThrow(/root must be an object/);
      expect(() => parseEmbeddingModelDescriptor({ ...descriptor, schema: 2 })).toThrow(/schema/);
      expect(() => parseEmbeddingModelDescriptor({ ...descriptor, model: undefined })).toThrow(
        /model must/,
      );
      expect(() =>
        parseEmbeddingModelDescriptor({ ...descriptor, model: { id: 'other' } }),
      ).toThrow(/model.id/);
      expect(() => parseEmbeddingModelDescriptor({ ...descriptor, files: [] })).toThrow(
        /non-empty/,
      );
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  it('rejects unsafe or malformed file entries', () => {
    const base = {
      schema: 1 as const,
      model: { id: EMBEDDING_MODEL_ID, hfRevision: 'r', exportedAt: 't' },
      files: [{ path: 'a.bin', sha256: 'a'.repeat(64), size: 1 }],
    };
    const bad: [unknown, RegExp][] = [
      [{ ...base, model: { id: EMBEDDING_MODEL_ID, hfRevision: 1 } }, /hfRevision/],
      [{ ...base, model: { id: EMBEDDING_MODEL_ID, exportedAt: 1 } }, /exportedAt/],
      [{ ...base, files: ['x'] }, /file entry/],
      [{ ...base, files: [{ ...base.files[0], path: '' }] }, /non-empty string/],
      [{ ...base, files: [{ ...base.files[0], path: '/abs' }] }, /relative/],
      [{ ...base, files: [{ ...base.files[0], path: 'a\\b' }] }, /relative/],
      [{ ...base, files: [{ ...base.files[0], path: '../escape' }] }, /escapes/],
      [{ ...base, files: [{ ...base.files[0], sha256: 'xyz' }] }, /sha256/],
      [{ ...base, files: [{ ...base.files[0], size: 1.5 }] }, /size/],
      [{ ...base, files: [{ ...base.files[0], size: -1 }] }, /size/],
      [{ ...base, files: [base.files[0], base.files[0]] }, /duplicate/],
    ];
    for (const [input, pattern] of bad) {
      expect(() => parseEmbeddingModelDescriptor(input)).toThrow(pattern);
    }
  });

  it('resolves download URLs and default cache directories', () => {
    expect(embeddingReleaseUrl()).toBe(
      'https://github.com/AgentiX-E/entity-resolver/releases/download/embedding-latest/entity-resolver-embed-bge-small-en-v1.5.zip',
    );
    expect(resolveEmbeddingDownloadUrl({ env: {} })).toContain('/embedding-latest/');
    expect(
      resolveEmbeddingDownloadUrl({
        env: { ER_EMBEDDING_SOURCE: 'custom', ER_EMBEDDING_MODEL_URL: 'https://mirror/m.zip' },
      }),
    ).toBe('https://mirror/m.zip');
    expect(
      resolveEmbeddingDownloadUrl({ source: 'custom', url: 'http://127.0.0.1:1/m.zip', env: {} }),
    ).toBe('http://127.0.0.1:1/m.zip');
    expect(
      resolveEmbeddingDownloadUrl({ source: 'github', url: 'https://mirror/m.zip', env: {} }),
    ).toBe('https://mirror/m.zip');
    expect(() => resolveEmbeddingDownloadUrl({ source: 'custom', env: {} })).toThrow(
      /requires a URL/,
    );
    expect(() => resolveEmbeddingDownloadUrl({ env: { ER_EMBEDDING_SOURCE: 'ftp' } })).toThrow(
      /Unknown/,
    );
    expect(() => resolveEmbeddingDownloadUrl({ url: 'ftp://x/m.zip', env: {} })).toThrow(
      /http or https/,
    );
    expect(() => resolveEmbeddingDownloadUrl({ url: 'not a url', env: {} })).toThrow(/Invalid/);
    expect(defaultEmbeddingCacheDir({ ER_EMBEDDING_CACHE_DIR: '/tmp/c' }, '/home/u')).toBe(
      '/tmp/c',
    );
    expect(defaultEmbeddingCacheDir({ XDG_CACHE_HOME: '/xdg' }, '/home/u')).toBe(
      '/xdg/entity-resolver/embedding',
    );
    expect(defaultEmbeddingCacheDir({}, '/home/u')).toBe(
      '/home/u/.cache/entity-resolver/embedding',
    );
  });

  it('downloads, verifies, caches and force-refreshes the model', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'er-model-'));
    try {
      const { zip, descriptor } = await buildArchive(dir);
      setRoute('/model.zip', (_req, res) => {
        res.writeHead(200, { 'content-length': String(zip.length) });
        res.end(zip);
      });
      const cacheDir = join(dir, 'cache');
      const url = `${baseUrl}/model.zip`;
      let progressEvents = 0;
      const first = await downloadEmbeddingModel({
        cacheDir,
        source: 'custom',
        url,
        env: {},
        progressIntervalMs: 0,
        onProgress: () => {
          progressEvents += 1;
        },
      });
      expect(first.cached).toBe(false);
      expect(first.bytesDownloaded).toBe(zip.length);
      expect(first.descriptor).toEqual(descriptor);
      expect(first.modelId).toBe(EMBEDDING_MODEL_ID);
      expect(first.localModelPath).toBe(cacheDir);
      expect(progressEvents).toBeGreaterThan(0);
      expect(hits.get('/model.zip')).toBe(1);
      expect(await readFile(join(first.modelDir, 'onnx/model_quantized.onnx'), 'utf-8')).toBe(
        'fake-onnx-weights',
      );
      const second = await downloadEmbeddingModel({ cacheDir, source: 'custom', url, env: {} });
      expect(second.cached).toBe(true);
      expect(second.bytesDownloaded).toBe(0);
      expect(hits.get('/model.zip')).toBe(1);
      const third = await downloadEmbeddingModel({
        cacheDir,
        source: 'custom',
        url,
        env: {},
        force: true,
      });
      expect(third.cached).toBe(false);
      expect(hits.get('/model.zip')).toBe(2);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  it('re-hashes when the sidecar is stale and re-downloads on tamper', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'er-model-'));
    try {
      const { zip, descriptor } = await buildArchive(dir);
      setRoute('/model.zip', (_req, res) => {
        res.writeHead(200, { 'content-length': String(zip.length) });
        res.end(zip);
      });
      const cacheDir = join(dir, 'cache');
      const url = `${baseUrl}/model.zip`;
      const first = await downloadEmbeddingModel({ cacheDir, source: 'custom', url, env: {} });
      const markerPath = join(first.modelDir, '.verified.json');
      const configPath = join(first.modelDir, 'config.json');
      await rm(markerPath, { force: true });
      expect((await inspectEmbeddingModel(cacheDir))?.model.id).toBe(EMBEDDING_MODEL_ID);
      expect(await stat(markerPath).then((s) => s.size)).toBeGreaterThan(0);
      await writeFile(configPath, '{"hidden_size":999}');
      await writeFile(markerPath, '{}');
      expect(await inspectEmbeddingModel(cacheDir)).toBeNull();
      const repaired = await downloadEmbeddingModel({ cacheDir, source: 'custom', url, env: {} });
      expect(repaired.cached).toBe(false);
      expect(repaired.descriptor).toEqual(descriptor);
      expect(await readFile(configPath, 'utf-8')).toBe('{"hidden_size":384}');
      expect(hits.get('/model.zip')).toBe(2);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  it('fails closed on HTTP errors, missing manifests and checksum mismatches', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'er-model-'));
    try {
      const cacheDir = join(dir, 'cache');
      await expect(
        downloadEmbeddingModel({ cacheDir, source: 'custom', url: `${baseUrl}/absent`, env: {} }),
      ).rejects.toMatchObject({ code: 'http', status: 404 });
      const bad = await buildArchive(dir, { tamperDescriptor: true });
      setRoute('/bad.zip', (_req, res) => {
        res.writeHead(200, { 'content-length': String(bad.zip.length) });
        res.end(bad.zip);
      });
      await expect(
        downloadEmbeddingModel({ cacheDir, source: 'custom', url: `${baseUrl}/bad.zip`, env: {} }),
      ).rejects.toMatchObject({ code: 'integrity' });
      expect(await inspectEmbeddingModel(cacheDir)).toBeNull();
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  it('rejects an archive without a manifest', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'er-nodesc-'));
    try {
      const stage = join(dir, 's');
      const modelDir = join(stage, MODEL_DIR);
      await mkdir(join(modelDir, 'onnx'), { recursive: true });
      await writeFile(join(modelDir, 'config.json'), '{}');
      const zipPath = join(dir, 'nodesc.zip');
      await execFileAsync('zip', ['-qr', zipPath, 'Xenova'], { cwd: stage });
      const zip = await readFile(zipPath);
      setRoute('/nodesc.zip', (_req, res) => {
        res.writeHead(200, { 'content-length': String(zip.length) });
        res.end(zip);
      });
      await expect(
        downloadEmbeddingModel({
          cacheDir: join(dir, 'cache'),
          source: 'custom',
          url: `${baseUrl}/nodesc.zip`,
          env: {},
        }),
      ).rejects.toThrow(/does not contain/);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  it('verifies installed files and reports each integrity failure class', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'er-verify-'));
    try {
      const { zip, descriptor } = await buildArchive(dir);
      setRoute('/m.zip', (_req, res) => {
        res.writeHead(200, { 'content-length': String(zip.length) });
        res.end(zip);
      });
      const result = await downloadEmbeddingModel({
        cacheDir: join(dir, 'cache'),
        source: 'custom',
        url: `${baseUrl}/m.zip`,
        env: {},
      });
      await expect(
        verifyEmbeddingModelDirectory(result.modelDir, descriptor),
      ).resolves.toBeUndefined();
      const onnx = join(result.modelDir, 'onnx/model_quantized.onnx');
      await writeFile(onnx, 'short');
      await expect(verifyEmbeddingModelDirectory(result.modelDir, descriptor)).rejects.toThrow(
        /Size mismatch/,
      );
      const expected = descriptor.files.find((f) => f.path === 'onnx/model_quantized.onnx')!;
      await writeFile(onnx, 'x'.repeat(expected.size));
      await expect(verifyEmbeddingModelDirectory(result.modelDir, descriptor)).rejects.toThrow(
        /Checksum mismatch/,
      );
      await rm(onnx);
      await expect(verifyEmbeddingModelDirectory(result.modelDir, descriptor)).rejects.toThrow(
        /Missing/,
      );
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
});
