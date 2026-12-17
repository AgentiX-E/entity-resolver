/**
 * GLiNER ONNX engine configuration and model materialisation.
 *
 * The ONNX span decoder is only useful if a deployment can actually obtain a
 * working model. The previous defaults pointed at URLs that did not exist and
 * the engine was constructed with the wrong model type, width and method, so
 * the ONNX layer silently degraded on every call. This module owns the pure
 * pieces of that contract — environment resolution, cache paths and streaming
 * downloads — so they can be tested without loading a multi-hundred-megabyte
 * model in the unit gate.
 */

import { createHash } from 'node:crypto';
import { createWriteStream } from 'node:fs';
import { mkdir, rename, rm, stat } from 'node:fs/promises';
import { homedir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import type { ReadableStream as NodeReadableStream } from 'node:stream/web';

/** Public ONNX export of `urchade/gliner_small-v2.1` (fp32). */
export const GLINER_DEFAULT_MODEL_URL =
  'https://huggingface.co/onnx-community/gliner_small-v2.1/resolve/main/onnx/model.onnx';

/**
 * Hugging Face repo id used by the tokenizer loader. It must be a repo id or a
 * local directory; `@xenova/transformers` expects a model directory, not a URL
 * to a single `tokenizer.json` file.
 */
export const GLINER_DEFAULT_TOKENIZER = 'onnx-community/gliner_small-v2.1';

/** `max_width` of the v2.1 GLiNER span table (12 words per span). */
export const GLINER_DEFAULT_MAX_WIDTH = 12;

/** Confidence threshold for zero-shot spans. */
export const GLINER_DEFAULT_THRESHOLD = 0.3;

/** Subdirectory used inside the entity-resolver cache root. */
const CACHE_SUBDIR = 'gliner';

/** Fully resolved engine configuration. */
export interface GlinerEngineConfig {
  /** Remote URL or local path of the ONNX model. */
  readonly modelSource: string;
  /** Tokenizer repo id or local directory accepted by transformers.js. */
  readonly tokenizerPath: string;
  /** Span width passed to the span processor and decoder. */
  readonly maxWidth: number;
  /** Minimum span probability kept by the decoder. */
  readonly threshold: number;
  /** Root cache directory for downloaded weights. */
  readonly cacheDir: string;
  /** Whether transformers.js may read the tokenizer from the local filesystem. */
  readonly allowLocalModels: boolean;
}

function parsePositiveInt(raw: string | undefined, fallback: number): number {
  if (raw === undefined || raw.trim() === '') return fallback;
  const value = Number(raw);
  return Number.isInteger(value) && value > 0 ? value : fallback;
}

function parseThreshold(raw: string | undefined, fallback: number): number {
  if (raw === undefined || raw.trim() === '') return fallback;
  const value = Number(raw);
  return Number.isFinite(value) && value > 0 && value <= 1 ? value : fallback;
}

/**
 * Resolve engine settings from the environment.
 *
 * Invalid numeric overrides fall back to the documented defaults instead of
 * producing a silently broken decoder (`maxWidth = NaN`, threshold `0`).
 */
export function resolveGlinerConfig(
  env: NodeJS.ProcessEnv = process.env,
  homeDir: string = homedir(),
): GlinerEngineConfig {
  return {
    modelSource:
      env.ER_GLINER_MODEL_URL !== undefined && env.ER_GLINER_MODEL_URL !== ''
        ? env.ER_GLINER_MODEL_URL
        : GLINER_DEFAULT_MODEL_URL,
    tokenizerPath:
      env.ER_GLINER_TOKENIZER !== undefined && env.ER_GLINER_TOKENIZER !== ''
        ? env.ER_GLINER_TOKENIZER
        : GLINER_DEFAULT_TOKENIZER,
    maxWidth: parsePositiveInt(env.ER_GLINER_MAX_WIDTH, GLINER_DEFAULT_MAX_WIDTH),
    threshold: parseThreshold(env.ER_GLINER_THRESHOLD, GLINER_DEFAULT_THRESHOLD),
    cacheDir:
      env.ER_GLINER_CACHE_DIR !== undefined && env.ER_GLINER_CACHE_DIR !== ''
        ? env.ER_GLINER_CACHE_DIR
        : join(homeDir, '.cache', 'entity-resolver'),
    allowLocalModels: env.ER_GLINER_ALLOW_LOCAL === '1',
  };
}

/** True when a model source must be fetched over HTTP(S). */
export function isRemoteModelSource(source: string): boolean {
  return /^https?:\/\//i.test(source);
}

/**
 * Deterministic cache path for a model URL.
 *
 * The URL hash keeps two mirrors that end in the same file name from
 * overwriting each other.
 */
export function glinerModelCachePath(source: string, cacheDir: string): string {
  const pathname = new URL(source).pathname;
  const rawName = basename(pathname).replace(/[^A-Za-z0-9._-]/g, '_');
  const name = rawName === '' || rawName === '.' ? 'model.onnx' : rawName;
  const digest = createHash('sha256').update(source).digest('hex').slice(0, 12);
  return join(cacheDir, CACHE_SUBDIR, `${digest}-${name}`);
}

/** Size of a cached file, or zero when it is missing. */
async function cachedSize(path: string): Promise<number> {
  try {
    const info = await stat(path);
    return info.isFile() ? info.size : 0;
  } catch {
    return 0;
  }
}

/**
 * Return a local path for an ONNX model source.
 *
 * Local paths pass through unchanged. Remote URLs stream into the cache using
 * a temporary `.part` file so an interrupted download never leaves a truncated
 * model that looks like a cache hit.
 */
export async function materializeGlinerModel(source: string, cacheDir: string): Promise<string> {
  if (!isRemoteModelSource(source)) return source;

  const target = glinerModelCachePath(source, cacheDir);
  if ((await cachedSize(target)) > 0) return target;

  await mkdir(dirname(target), { recursive: true });
  // A zero-size file or a stale directory at the target must not block the
  // rename of the freshly downloaded model.
  await rm(target, { recursive: true, force: true });
  const response = await fetch(source, { redirect: 'follow' });
  if (!response.ok || response.body === null) {
    throw new Error(`Failed to download GLiNER model from ${source}: HTTP ${response.status}`);
  }

  const temp = `${target}.${process.pid}.${Date.now()}.part`;
  try {
    await pipeline(
      Readable.fromWeb(response.body as unknown as NodeReadableStream<Uint8Array>),
      createWriteStream(temp),
    );
    if ((await cachedSize(temp)) === 0) {
      throw new Error(`Downloaded GLiNER model from ${source} is empty`);
    }
    await rename(temp, target);
  } catch (error) {
    await rm(temp, { force: true });
    throw error;
  }
  return target;
}
