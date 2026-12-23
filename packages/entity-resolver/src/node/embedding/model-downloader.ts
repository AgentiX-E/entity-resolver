/**
 * Embedding model downloader.
 *
 * The npm package ships code only. The quantized ONNX encoder is published as
 * a GitHub Release asset by `.github/workflows/model-release.yml` and fetched
 * on first use into a platform cache directory. Downloads go through the
 * shared model asset transport (proxy, retries, progress, atomic temp files)
 * and are verified against the SHA-256 manifest inside the archive before the
 * model directory becomes visible to Transformers.js.
 *
 * Sources:
 *   - `github` (default): `embedding-latest` release of this repository
 *   - `custom`: explicit URL or `ER_EMBEDDING_MODEL_URL` (mirror / local server)
 *
 * Cached model layout:
 *   <cacheDir>/Xenova/bge-small-en-v1.5/{config.json,tokenizer.json,
 *     tokenizer_config.json,onnx/model_quantized.onnx,model-descriptor.json}
 *   <cacheDir>/Xenova/bge-small-en-v1.5/.verified.json   (integrity sidecar)
 */
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { mkdir, rename, rm, stat, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { dirname, isAbsolute, join, normalize } from 'node:path';
export { ModelAssetError } from './model-asset-transfer.js';
export type { ModelAssetErrorCode, ModelProxyConfig } from './model-asset-transfer.js';
import {
  downloadFile,
  extractZip,
  ModelAssetError,
  resolveModelProxy,
  sha256File,
  type ModelProxyConfig,
  type UndiciModule,
} from './model-asset-transfer.js';

/** Model id used by Transformers.js and by every benchmark embedding run. */
export const EMBEDDING_MODEL_ID = 'Xenova/bge-small-en-v1.5';
/** Output width of the released encoder. */
export const EMBEDDING_MODEL_DIMENSIONS = 384;
/** Repository hosting the release assets. */
export const EMBEDDING_RELEASE_REPO = 'AgentiX-E/entity-resolver';
/** Rolling release tag updated by the model release workflow. */
export const EMBEDDING_RELEASE_TAG = 'embedding-latest';
/** Archive asset name inside the release. */
export const EMBEDDING_RELEASE_ASSET = 'entity-resolver-embed-bge-small-en-v1.5.zip';
/** Manifest file inside the extracted model directory. */
export const EMBEDDING_DESCRIPTOR_FILE = 'model-descriptor.json';
/** Integrity sidecar written after a verified download. */
export const EMBEDDING_INTEGRITY_FILE = '.verified.json';
/** The only archive layout accepted by this downloader. */
const MODEL_DIR_NAME = EMBEDDING_MODEL_ID;

/** One verified file inside the model directory. */
export interface EmbeddingModelFile {
  /** Path relative to the model directory, POSIX separators. */
  readonly path: string;
  /** Lowercase hex SHA-256 of the file. */
  readonly sha256: string;
  /** Exact byte size. */
  readonly size: number;
}

/** Manifest shipped inside the model archive. */
export interface EmbeddingModelDescriptor {
  readonly schema: 1;
  readonly model: {
    readonly id: string;
    readonly hfRevision?: string;
    readonly exportedAt?: string;
  };
  readonly files: readonly EmbeddingModelFile[];
}

/** Where the archive comes from. */
export type EmbeddingDownloadSource = 'github' | 'custom';

/** Options for {@link downloadEmbeddingModel}. */
export interface DownloadEmbeddingModelOptions {
  /** Cache root (default: `ER_EMBEDDING_CACHE_DIR`, `$XDG_CACHE_HOME`, `~/.cache`). */
  readonly cacheDir?: string;
  /** `github` (default) or `custom` mirror. */
  readonly source?: EmbeddingDownloadSource;
  /** Explicit archive URL; overrides the release URL. */
  readonly url?: string;
  /** Re-download even when a verified cache exists. */
  readonly force?: boolean;
  /** Explicit proxy; otherwise `ER_PROXY_*` / standard variables apply. */
  readonly proxy?: ModelProxyConfig;
  /** Progress callback in bytes. */
  readonly onProgress?: (received: number, total: number | null, bytesPerSecond: number) => void;
  /** Aborts an in-flight request. */
  readonly signal?: AbortSignal;
  /** Total attempts for retryable failures (default 3). */
  readonly maxAttempts?: number;
  /** Delay between attempts in milliseconds (default 1000). */
  readonly retryDelayMs?: number;
  /** Minimum spacing between progress callbacks (default 200 ms). */
  readonly progressIntervalMs?: number;
  /** Environment used for defaults (injected for tests). */
  readonly env?: NodeJS.ProcessEnv;
  /** Home directory used for the default cache path (injected for tests). */
  readonly homeDir?: string;
  /** Delay injector (tests avoid wall-clock waits). */
  readonly sleep?: (ms: number) => Promise<void>;
  /** undici loader injector. */
  readonly loadUndici?: () => Promise<UndiciModule>;
}

/** Outcome of ensuring the embedding model is available locally. */
export interface DownloadEmbeddingModelResult {
  /** Directory to pass as `localModelPath` to Transformers.js. */
  readonly localModelPath: string;
  /** Directory of the model itself (`<cacheDir>/Xenova/bge-small-en-v1.5`). */
  readonly modelDir: string;
  /** Model id. */
  readonly modelId: string;
  /** True when a verified cache was reused without downloading. */
  readonly cached: boolean;
  /** Verified manifest. */
  readonly descriptor: EmbeddingModelDescriptor;
  /** Bytes written by this call (0 on a cache hit). */
  readonly bytesDownloaded: number;
}

/** Default cache root, honouring `ER_EMBEDDING_CACHE_DIR` and XDG. */
export function defaultEmbeddingCacheDir(
  env: NodeJS.ProcessEnv = process.env,
  homeDir: string = homedir(),
): string {
  const explicit = env.ER_EMBEDDING_CACHE_DIR;
  if (explicit !== undefined && explicit !== '') return explicit;
  const xdg = env.XDG_CACHE_HOME;
  const base = xdg !== undefined && xdg !== '' ? xdg : join(homeDir, '.cache');
  return join(base, 'entity-resolver', 'embedding');
}

/** Release URL of the rolling embedding model asset. */
export function embeddingReleaseUrl(
  tag: string = EMBEDDING_RELEASE_TAG,
  asset: string = EMBEDDING_RELEASE_ASSET,
): string {
  return `https://github.com/${EMBEDDING_RELEASE_REPO}/releases/download/${tag}/${asset}`;
}

function assertHttpUrl(url: string): string {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    throw new ModelAssetError(`Invalid embedding model URL: ${url}`, 'configuration');
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new ModelAssetError(
      `Embedding model URL must use http or https: ${url}`,
      'configuration',
    );
  }
  return url;
}

/** Resolve the archive URL from options and environment. */
export function resolveEmbeddingDownloadUrl(
  options: Pick<DownloadEmbeddingModelOptions, 'source' | 'url' | 'env'> = {},
): string {
  const env = options.env ?? process.env;
  const rawSource = (options.source ?? env.ER_EMBEDDING_SOURCE ?? 'github').trim().toLowerCase();
  if (rawSource !== 'github' && rawSource !== 'custom') {
    throw new ModelAssetError(
      `Unknown embedding download source "${rawSource}" (expected "github" or "custom")`,
      'configuration',
    );
  }
  const configuredUrl = options.url ?? env.ER_EMBEDDING_MODEL_URL;
  if (options.url !== undefined) return assertHttpUrl(options.url);
  if (rawSource === 'custom') {
    if (configuredUrl === undefined || configuredUrl === '') {
      throw new ModelAssetError(
        'Custom embedding download source requires a URL (options.url or ER_EMBEDDING_MODEL_URL)',
        'configuration',
      );
    }
    return assertHttpUrl(configuredUrl);
  }
  return embeddingReleaseUrl();
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function invalidDescriptor(detail: string): ModelAssetError {
  return new ModelAssetError(`Invalid embedding model descriptor: ${detail}`, 'integrity');
}

function normalizeModelFilePath(path: unknown): string {
  if (typeof path !== 'string' || path.trim() === '') {
    throw invalidDescriptor('file path must be a non-empty string');
  }
  if (path.includes('\\') || isAbsolute(path)) {
    throw invalidDescriptor(`file path must be relative with POSIX separators: ${path}`);
  }
  const normalized = normalize(path);
  if (normalized === '.' || normalized.startsWith('..') || isAbsolute(normalized)) {
    throw invalidDescriptor(`file path escapes the model directory: ${path}`);
  }
  return normalized.split('\\').join('/');
}

function parseDescriptorFile(value: unknown): EmbeddingModelFile {
  if (!isRecord(value)) throw invalidDescriptor('file entry must be an object');
  const path = normalizeModelFilePath(value.path);
  const sha256 = value.sha256;
  if (typeof sha256 !== 'string' || !/^[0-9a-f]{64}$/i.test(sha256)) {
    throw invalidDescriptor(`invalid sha256 for ${path}`);
  }
  const size = value.size;
  if (typeof size !== 'number' || !Number.isInteger(size) || size < 0) {
    throw invalidDescriptor(`invalid size for ${path}`);
  }
  return { path, sha256: sha256.toLowerCase(), size };
}

/**
 * Parse and strictly validate a descriptor.
 *
 * Rejects unknown schemas, mismatched model ids, duplicate or unsafe paths,
 * missing digests and non-integer sizes: a malformed manifest must fail
 * closed rather than verify nothing.
 */
export function parseEmbeddingModelDescriptor(
  input: unknown,
  expectedModelId: string = EMBEDDING_MODEL_ID,
): EmbeddingModelDescriptor {
  let value: unknown = input;
  if (typeof input === 'string') {
    try {
      value = JSON.parse(input);
    } catch (error) {
      throw invalidDescriptor(error instanceof Error ? error.message : 'malformed JSON');
    }
  }
  if (!isRecord(value)) throw invalidDescriptor('root must be an object');
  if (value.schema !== 1) throw invalidDescriptor(`unsupported schema ${String(value.schema)}`);
  if (!isRecord(value.model)) throw invalidDescriptor('model must be an object');
  const model = value.model;
  if (typeof model.id !== 'string' || model.id !== expectedModelId) {
    throw invalidDescriptor(`model.id must be "${expectedModelId}"`);
  }
  if (model.hfRevision !== undefined && typeof model.hfRevision !== 'string') {
    throw invalidDescriptor('model.hfRevision must be a string');
  }
  if (model.exportedAt !== undefined && typeof model.exportedAt !== 'string') {
    throw invalidDescriptor('model.exportedAt must be a string');
  }
  if (!Array.isArray(value.files) || value.files.length === 0) {
    throw invalidDescriptor('files must be a non-empty array');
  }
  const files: EmbeddingModelFile[] = [];
  const seen = new Set<string>();
  for (const entry of value.files) {
    const file = parseDescriptorFile(entry);
    if (seen.has(file.path)) throw invalidDescriptor(`duplicate path ${file.path}`);
    seen.add(file.path);
    files.push(file);
  }
  return {
    schema: 1,
    model: {
      id: model.id,
      ...(model.hfRevision !== undefined ? { hfRevision: model.hfRevision } : {}),
      ...(model.exportedAt !== undefined ? { exportedAt: model.exportedAt } : {}),
    },
    files,
  };
}

interface FileStamp {
  readonly size: number;
  readonly mtimeMs: number;
}

interface IntegrityMarker {
  readonly schema: 1;
  readonly descriptorSha256: string;
  readonly files: Record<string, FileStamp>;
}

function descriptorDigest(descriptor: EmbeddingModelDescriptor): string {
  return createHash('sha256').update(JSON.stringify(descriptor)).digest('hex');
}

function readIntegrityMarker(path: string): IntegrityMarker | null {
  try {
    const raw: unknown = JSON.parse(readFileSync(path, 'utf-8'));
    if (!isRecord(raw) || raw.schema !== 1) return null;
    if (typeof raw.descriptorSha256 !== 'string' || !isRecord(raw.files)) return null;
    return raw as unknown as IntegrityMarker;
  } catch {
    return null;
  }
}

/**
 * Verify every file of a model directory against its descriptor.
 *
 * Throws `ModelAssetError('integrity')` on a missing file, size mismatch or
 * SHA-256 mismatch. Used both before publishing a download into the cache and
 * when a sidecar is stale.
 */
export async function verifyEmbeddingModelDirectory(
  modelDir: string,
  descriptor: EmbeddingModelDescriptor,
): Promise<void> {
  for (const file of descriptor.files) {
    const fullPath = join(modelDir, file.path);
    let info: Awaited<ReturnType<typeof stat>>;
    try {
      info = await stat(fullPath);
    } catch {
      throw new ModelAssetError(`Missing embedding model file: ${file.path}`, 'integrity');
    }
    if (info.size !== file.size) {
      throw new ModelAssetError(
        `Size mismatch for ${file.path}: expected ${file.size}, got ${info.size}`,
        'integrity',
      );
    }
    const digest = await sha256File(fullPath);
    if (digest !== file.sha256) {
      throw new ModelAssetError(
        `Checksum mismatch for ${file.path}: expected ${file.sha256}, got ${digest}`,
        'integrity',
      );
    }
  }
}
async function writeIntegrityMarker(
  modelDir: string,
  descriptor: EmbeddingModelDescriptor,
): Promise<void> {
  const files: Record<string, FileStamp> = {};
  for (const file of descriptor.files) {
    const info = await stat(join(modelDir, file.path));
    files[file.path] = { size: info.size, mtimeMs: info.mtimeMs };
  }
  const marker: IntegrityMarker = {
    schema: 1,
    descriptorSha256: descriptorDigest(descriptor),
    files,
  };
  await writeFile(join(modelDir, EMBEDDING_INTEGRITY_FILE), `${JSON.stringify(marker)}\n`);
}

/**
 * Return the cached descriptor when the model directory is intact.
 *
 * Fast path: descriptor parses, the sidecar digest matches and every file's
 * size and mtime match its recorded stamp. Otherwise the files are re-hashed
 * and the sidecar repaired; any failure returns null so the caller re-downloads.
 */
export async function inspectEmbeddingModel(
  cacheDir: string,
): Promise<EmbeddingModelDescriptor | null> {
  const modelDir = join(cacheDir, MODEL_DIR_NAME);
  let descriptor: EmbeddingModelDescriptor;
  try {
    descriptor = parseEmbeddingModelDescriptor(
      readFileSync(join(modelDir, EMBEDDING_DESCRIPTOR_FILE), 'utf-8'),
    );
  } catch {
    return null;
  }
  const marker = readIntegrityMarker(join(modelDir, EMBEDDING_INTEGRITY_FILE));
  let metadataMatches = false;
  if (marker?.descriptorSha256 === descriptorDigest(descriptor)) {
    metadataMatches = true;
    for (const file of descriptor.files) {
      const stamp = marker.files[file.path];
      if (!stamp) {
        metadataMatches = false;
        break;
      }
      try {
        const info = await stat(join(modelDir, file.path));
        if (
          stamp.size !== file.size ||
          stamp.size !== info.size ||
          stamp.mtimeMs !== info.mtimeMs
        ) {
          metadataMatches = false;
          break;
        }
      } catch {
        metadataMatches = false;
        break;
      }
    }
  }
  if (metadataMatches) return descriptor;
  try {
    await verifyEmbeddingModelDirectory(modelDir, descriptor);
    await writeIntegrityMarker(modelDir, descriptor);
    return descriptor;
  } catch {
    return null;
  }
}

/**
 * Ensure the embedding model is present and verified locally.
 *
 * Returns a cache hit without network access when the descriptor and
 * integrity sidecar match. Otherwise downloads the archive from GitHub
 * Releases (or a custom mirror), extracts into a work directory, verifies
 * every file against the embedded manifest and only then moves the model
 * directory into place, so a failed download never leaves a half-installed
 * model that looks like a cache hit.
 */
export async function downloadEmbeddingModel(
  options: DownloadEmbeddingModelOptions = {},
): Promise<DownloadEmbeddingModelResult> {
  const env = options.env ?? process.env;
  const cacheDir = options.cacheDir ?? defaultEmbeddingCacheDir(env, options.homeDir);
  const url = resolveEmbeddingDownloadUrl({
    ...(options.source !== undefined ? { source: options.source } : {}),
    ...(options.url !== undefined ? { url: options.url } : {}),
    env,
  });
  const modelDir = join(cacheDir, MODEL_DIR_NAME);

  if (!options.force) {
    const cached = await inspectEmbeddingModel(cacheDir);
    if (cached) {
      return {
        localModelPath: cacheDir,
        modelDir,
        modelId: EMBEDDING_MODEL_ID,
        cached: true,
        descriptor: cached,
        bytesDownloaded: 0,
      };
    }
  }

  const stamp = `${process.pid}-${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
  const workDir = join(cacheDir, `.work-${stamp}`);
  const tempZip = join(workDir, EMBEDDING_RELEASE_ASSET);
  try {
    await mkdir(workDir, { recursive: true });
    const proxy = resolveModelProxy({
      ...(options.proxy !== undefined ? { proxy: options.proxy } : {}),
      url,
      env,
    });
    const download = await downloadFile({
      url,
      tempPath: tempZip,
      proxy,
      maxAttempts: options.maxAttempts ?? 3,
      retryDelayMs: options.retryDelayMs ?? 1000,
      ...(options.progressIntervalMs !== undefined
        ? { progressIntervalMs: options.progressIntervalMs }
        : {}),
      ...(options.onProgress !== undefined ? { onProgress: options.onProgress } : {}),
      verifyContentLength: true,
      ...(options.signal !== undefined ? { signal: options.signal } : {}),
      ...(options.sleep !== undefined ? { sleep: options.sleep } : {}),
      ...(options.loadUndici !== undefined ? { loadUndici: options.loadUndici } : {}),
    });

    const extractDir = join(workDir, 'extract');
    await extractZip(tempZip, extractDir);
    const stagedModelDir = join(extractDir, MODEL_DIR_NAME);
    let rawDescriptor: string;
    try {
      rawDescriptor = readFileSync(join(stagedModelDir, EMBEDDING_DESCRIPTOR_FILE), 'utf-8');
    } catch {
      throw new ModelAssetError(
        `Downloaded archive does not contain ${MODEL_DIR_NAME}/${EMBEDDING_DESCRIPTOR_FILE}`,
        'integrity',
      );
    }
    const descriptor = parseEmbeddingModelDescriptor(rawDescriptor);
    await verifyEmbeddingModelDirectory(stagedModelDir, descriptor);
    await writeIntegrityMarker(stagedModelDir, descriptor);

    await mkdir(dirname(modelDir), { recursive: true });
    await rm(modelDir, { recursive: true, force: true });
    await rename(stagedModelDir, modelDir);
    return {
      localModelPath: cacheDir,
      modelDir,
      modelId: EMBEDDING_MODEL_ID,
      cached: false,
      descriptor,
      bytesDownloaded: download.receivedBytes,
    };
  } finally {
    try {
      await rm(workDir, { recursive: true, force: true });
    } catch {
      // Best-effort cleanup of the temporary work directory.
    }
  }
}
