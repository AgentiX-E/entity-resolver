/**
 * Model asset transport shared by the embedding model downloader.
 *
 * This module owns everything between "a URL and configured proxy" and "a
 * verified byte stream": proxy resolution (explicit, `ER_PROXY_*`, and the
 * standard environment variables), retries with non-retryable classification,
 * streaming progress, atomic temporary files, and archive extraction. Keeping
 * it transport-only lets the model-specific layer describe what to verify
 * without re-implementing socket handling.
 */
import { createHash, type Hash } from 'node:crypto';
import { createReadStream, createWriteStream, readFileSync } from 'node:fs';
import { mkdir, rm } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { dirname } from 'node:path';

// ── Errors ─────────────────────────────────────────────────────────────────

/** Machine-readable failure class for a model asset operation. */
export type ModelAssetErrorCode =
  'configuration' | 'network' | 'http' | 'incomplete' | 'checksum' | 'extract' | 'integrity';

/** A model asset failure with a stable code and optional HTTP status. */
export class ModelAssetError extends Error {
  constructor(
    message: string,
    readonly code: ModelAssetErrorCode,
    readonly status?: number,
  ) {
    super(message);
    this.name = 'ModelAssetError';
  }
}

// ── Proxy configuration ─────────────────────────────────────────────────────

/**
 * Proxy settings for downloading model assets through corporate firewalls.
 *
 * Resolution priority:
 *   1. Explicit `proxy` argument
 *   2. `ER_PROXY_URL` (+ `ER_PROXY_USERNAME`, `ER_PROXY_PASSWORD`,
 *      `ER_PROXY_PASSWORD_FILE`)
 *   3. `HTTPS_PROXY` / `HTTP_PROXY` (`https_proxy` / `http_proxy`), unless the
 *      target host matches `NO_PROXY` / `no_proxy`
 *   4. No proxy
 */
export interface ModelProxyConfig {
  /** Proxy URL, e.g. `http://proxy.company.com:8080`. */
  url: string;
  /** Optional proxy username. */
  username?: string;
  /** Optional proxy password (prefer the environment or a password file). */
  password?: string;
}

/**
 * Match one `NO_PROXY` entry against a target hostname.
 *
 * Supports `*`, an optional leading dot, and an optional `:port` suffix that
 * is ignored because matching is by hostname. Both `.example.com` and
 * `example.com` match the bare host and its subdomains.
 */
export function matchesNoProxy(pattern: string, hostname: string): boolean {
  let candidate = pattern.trim().toLowerCase();
  if (candidate === '') return false;
  if (candidate === '*') return true;

  if (candidate.startsWith('[')) {
    const closing = candidate.indexOf(']');
    if (closing !== -1) candidate = candidate.slice(1, closing);
  } else {
    const colon = candidate.lastIndexOf(':');
    if (colon !== -1 && candidate.indexOf(':') === colon) {
      candidate = candidate.slice(0, colon);
    }
  }

  const host = hostname.trim().toLowerCase();
  if (candidate.startsWith('.')) candidate = candidate.slice(1);
  if (candidate === '') return false;
  return host === candidate || host.endsWith(`.${candidate}`);
}

function proxyUrlWithCredentials(proxy: ModelProxyConfig): string {
  if (!proxy.username && !proxy.password) return proxy.url;
  try {
    const parsed = new URL(proxy.url);
    parsed.username = proxy.username ?? '';
    parsed.password = proxy.password ?? '';
    return parsed.toString();
  } catch {
    return proxy.url;
  }
}

function readPasswordFile(path: string): string | undefined {
  try {
    const value = readFileSync(path, 'utf-8').trim();
    return value === '' ? undefined : value;
  } catch {
    return undefined;
  }
}

/**
 * Resolve the proxy for a model URL.
 *
 * `env` is injected so the precedence rules can be tested without touching
 * the process environment.
 */
export function resolveModelProxy(options: {
  proxy?: ModelProxyConfig;
  url?: string;
  env?: NodeJS.ProcessEnv;
}): ModelProxyConfig | null {
  if (options.proxy?.url) return options.proxy;

  const env = options.env ?? process.env;
  const erProxyUrl = env.ER_PROXY_URL;
  if (erProxyUrl) {
    const password =
      env.ER_PROXY_PASSWORD ??
      (env.ER_PROXY_PASSWORD_FILE ? readPasswordFile(env.ER_PROXY_PASSWORD_FILE) : undefined);
    const username = env.ER_PROXY_USERNAME;
    return {
      url: erProxyUrl,
      ...(username && username !== '' ? { username } : {}),
      ...(password && password !== '' ? { password } : {}),
    };
  }

  const standardUrl = env.HTTPS_PROXY ?? env.https_proxy ?? env.HTTP_PROXY ?? env.http_proxy;
  if (!standardUrl) return null;

  const noProxy = env.NO_PROXY ?? env.no_proxy;
  if (noProxy) {
    let host: string;
    try {
      host = new URL(options.url ?? 'https://github.com').hostname.toLowerCase();
    } catch {
      host = 'github.com';
    }
    const excluded = noProxy
      .split(',')
      .map((entry) => entry.trim())
      .filter((entry) => entry !== '')
      .some((entry) => matchesNoProxy(entry, host));
    if (excluded) return null;
  }
  return { url: standardUrl };
}

/** Temporarily export proxy variables for transports that read the environment. */
export function applyProxyEnv(proxy: ModelProxyConfig): () => void {
  const keys = ['HTTPS_PROXY', 'https_proxy', 'HTTP_PROXY', 'http_proxy'] as const;
  const saved: Record<string, string | undefined> = {};
  for (const key of keys) saved[key] = process.env[key];
  const value = proxyUrlWithCredentials(proxy);
  for (const key of keys) process.env[key] = value;
  return () => {
    for (const key of keys) {
      if (saved[key] === undefined) Reflect.deleteProperty(process.env, key);
      else process.env[key] = saved[key];
    }
  };
}

interface ProxyAgentLike {
  close?: () => Promise<void>;
}

export interface UndiciModule {
  ProxyAgent: new (options: { uri: string }) => ProxyAgentLike;
}

export interface ProxyFetchOptions {
  readonly fetchOptions: { dispatcher?: unknown };
  readonly restoreEnv?: () => void;
  readonly dispose?: () => Promise<void>;
}

/**
 * Attach a proxy to `fetch` options.
 *
 * Uses undici's ProxyAgent when the module is available (Node's own fetch is
 * undici). Bundled environments where the dynamic import fails fall back to
 * temporary proxy environment variables, so a configured proxy is never
 * silently dropped.
 */
async function importUndici(): Promise<UndiciModule> {
  const specifier: string = 'undici';
  return (await import(specifier)) as UndiciModule;
}

export async function applyProxyToFetch(
  proxy: ModelProxyConfig | null,
  loadUndici: () => Promise<UndiciModule> = () => importUndici(),
): Promise<ProxyFetchOptions> {
  if (!proxy) return { fetchOptions: {} };
  try {
    const undici = await loadUndici();
    const dispatcher = new undici.ProxyAgent({ uri: proxyUrlWithCredentials(proxy) });
    return {
      fetchOptions: { dispatcher },
      dispose: async () => {
        try {
          await dispatcher.close?.();
        } catch {
          // Best-effort cleanup: a failed close must not mask a result.
        }
      },
    };
  } catch {
    const restoreEnv = applyProxyEnv(proxy);
    return { fetchOptions: {}, restoreEnv };
  }
}

/** Stream a file through SHA-256 and return the lowercase hex digest. */
export function sha256File(filePath: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const hash = createHash('sha256');
    const stream = createReadStream(filePath);
    stream.on('error', reject);
    stream.on('data', (chunk) => hash.update(chunk));
    stream.on('end', () => {
      resolve(hash.digest('hex'));
    });
  });
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** Options for one streamed download, with retries and integrity checks. */
export interface DownloadFileOptions {
  readonly url: string;
  readonly tempPath: string;
  readonly headers?: Record<string, string>;
  readonly proxy?: ModelProxyConfig | null;
  readonly maxAttempts?: number;
  readonly retryDelayMs?: number;
  readonly progressIntervalMs?: number;
  readonly onProgress?: (received: number, total: number | null, bytesPerSecond: number) => void;
  readonly expectedBytes?: number;
  readonly expectedSha256?: string;
  readonly verifyContentLength?: boolean;
  readonly signal?: AbortSignal;
  readonly sleep?: (ms: number) => Promise<void>;
  readonly loadUndici?: () => Promise<UndiciModule>;
}

/** Outcome of a completed download. */
export interface DownloadFileResult {
  readonly receivedBytes: number;
  readonly sha256: string | null;
  readonly contentLength: number;
}

const NON_RETRYABLE = Symbol('modelAssetNonRetryable');

function markNonRetryable(error: ModelAssetError): ModelAssetError {
  (error as ModelAssetError & { [NON_RETRYABLE]?: boolean })[NON_RETRYABLE] = true;
  return error;
}

function isNonRetryable(error: unknown): boolean {
  return (
    error instanceof ModelAssetError &&
    (error as ModelAssetError & { [NON_RETRYABLE]?: boolean })[NON_RETRYABLE] === true
  );
}

function throwStreamError(error: Error | null): void {
  if (error !== null) throw error;
}

async function downloadFileOnce(
  options: DownloadFileOptions,
  proxyConfig: ModelProxyConfig | null,
): Promise<DownloadFileResult> {
  const { fetchOptions, restoreEnv, dispose } = await applyProxyToFetch(
    proxyConfig,
    options.loadUndici,
  );
  try {
    let response: Response;
    try {
      const init = {
        redirect: 'follow',
        headers: {
          Accept: 'application/octet-stream',
          'Accept-Encoding': 'identity',
          ...options.headers,
        },
        ...(options.signal ? { signal: options.signal } : {}),
        ...fetchOptions,
      } as RequestInit;
      response = await fetch(options.url, init);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      throw new ModelAssetError(`Failed to download ${options.url}: ${message}`, 'network');
    }

    if (!response.ok) {
      try {
        await response.body?.cancel();
      } catch {
        // The body may already be closed.
      }
      const proxyHint = proxyConfig
        ? ` (proxy ${proxyConfig.url}); verify proxy credentials and connectivity`
        : '';
      const error = new ModelAssetError(
        `Failed to download ${options.url}: HTTP ${response.status}${proxyHint}`,
        response.status === 407 ? 'configuration' : 'http',
        response.status,
      );
      const retryable =
        response.status === 408 || response.status === 429 || response.status >= 500;
      throw retryable ? error : markNonRetryable(error);
    }

    const reader = response.body?.getReader();
    if (!reader) {
      throw new ModelAssetError('Download response has no body', 'incomplete', response.status);
    }
    const rawLength = Number.parseInt(response.headers.get('content-length') ?? '0', 10);
    const contentLength = Number.isFinite(rawLength) && rawLength > 0 ? rawLength : 0;
    const total = contentLength > 0 ? contentLength : null;

    await mkdir(dirname(options.tempPath), { recursive: true });
    const file = createWriteStream(options.tempPath);
    let streamError: Error | null = null;
    file.on('error', (error) => {
      streamError ??= error;
    });
    const hasher: Hash | null = options.expectedSha256 ? createHash('sha256') : null;
    let received = 0;
    const startedAt = Date.now();
    const interval = options.progressIntervalMs ?? 200;
    let lastProgressAt = 0;
    try {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        const chunk = value as Uint8Array;
        throwStreamError(streamError);
        received += chunk.length;
        hasher?.update(chunk);
        if (!file.write(chunk)) {
          await new Promise<void>((resolve, reject) => {
            const onDrain = () => {
              cleanup();
              resolve();
            };
            const onError = (error: Error) => {
              cleanup();
              reject(error);
            };
            const cleanup = () => {
              file.off('drain', onDrain);
              file.off('error', onError);
            };
            file.once('drain', onDrain);
            file.once('error', onError);
          });
        }
        throwStreamError(streamError);
        if (options.onProgress && Date.now() - lastProgressAt >= interval) {
          lastProgressAt = Date.now();
          const elapsed = (Date.now() - startedAt) / 1000;
          options.onProgress(received, total, received / Math.max(elapsed, 0.001));
        }
      }

      throwStreamError(streamError);
      await new Promise<void>((resolve, reject) => {
        const onError = (error: Error) => {
          cleanup();
          reject(error);
        };
        const onClose = () => {
          cleanup();
          if (streamError) reject(streamError);
          else resolve();
        };
        const cleanup = () => {
          file.off('error', onError);
          file.off('close', onClose);
        };
        file.once('error', onError);
        file.once('close', onClose);
        file.end();
      });
      throwStreamError(streamError);

      if (options.verifyContentLength && contentLength > 0 && received !== contentLength) {
        throw markNonRetryable(
          new ModelAssetError(
            `Download incomplete: expected ${contentLength} bytes, got ${received} bytes`,
            'incomplete',
          ),
        );
      }
      let digest: string | null = null;
      if (hasher) {
        digest = hasher.digest('hex');
        const expected = options.expectedSha256!.toLowerCase();
        if (digest !== expected) {
          throw markNonRetryable(
            new ModelAssetError(
              `Checksum mismatch: expected ${expected}, got ${digest}`,
              'checksum',
            ),
          );
        }
      }
      if (options.expectedBytes !== undefined && received !== options.expectedBytes) {
        throw markNonRetryable(
          new ModelAssetError(
            `Download size mismatch: expected ${options.expectedBytes} bytes, got ${received} bytes`,
            'incomplete',
          ),
        );
      }
      if (options.onProgress) {
        const elapsed = (Date.now() - startedAt) / 1000;
        options.onProgress(received, total, received / Math.max(elapsed, 0.001));
      }
      return { receivedBytes: received, sha256: digest, contentLength };
    } catch (error) {
      try {
        await reader.cancel();
      } catch {
        // The stream may already be closed.
      }
      file.destroy();
      try {
        await rm(options.tempPath, { force: true });
      } catch {
        // Cleanup failure must not hide the download failure.
      }
      throw error;
    }
  } finally {
    restoreEnv?.();
    await dispose?.();
  }
}

/**
 * Stream a download to `tempPath` with retries, progress and integrity checks.
 *
 * Checksum and size mismatches are never retried: a mirror serving wrong
 * bytes will serve them again. Network errors, 408/429 and 5xx responses are
 * retried up to `maxAttempts` with a fixed delay.
 */
export async function downloadFile(options: DownloadFileOptions): Promise<DownloadFileResult> {
  const maxAttempts = Math.max(1, Math.floor(options.maxAttempts ?? 1));
  const retryDelayMs = Math.max(0, options.retryDelayMs ?? 0);
  const sleep = options.sleep ?? delay;
  let lastError: unknown = new ModelAssetError(`Failed to download ${options.url}`, 'network');

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await downloadFileOnce(options, options.proxy ?? null);
    } catch (error) {
      lastError = error;
      if (attempt === maxAttempts || isNonRetryable(error)) break;
      if (retryDelayMs > 0) await sleep(retryDelayMs);
    }
  }

  throw lastError instanceof Error
    ? lastError
    : new ModelAssetError(`Failed to download ${options.url}`, 'network');
}

/** One archive extractor invocation. */
export interface ExtractorCommand {
  readonly command: string;
  readonly args: readonly string[];
}

function quotePowerShell(value: string): string {
  return `'${value.replace(/'/g, "''")}'`;
}

/** Platform extractor fallbacks in preference order. */
export function defaultZipCommands(
  zipPath: string,
  outDir: string,
  platform: NodeJS.Platform = process.platform,
): ExtractorCommand[] {
  if (platform === 'win32') {
    return [
      {
        command: 'powershell.exe',
        args: [
          '-NoProfile',
          '-NonInteractive',
          '-Command',
          `Expand-Archive -LiteralPath ${quotePowerShell(zipPath)} -DestinationPath ${quotePowerShell(outDir)} -Force`,
        ],
      },
      { command: '7z', args: ['x', '-y', `-o${outDir}`, zipPath] },
      { command: 'unzip', args: ['-o', zipPath, '-d', outDir] },
    ];
  }
  return [
    { command: 'unzip', args: ['-o', zipPath, '-d', outDir] },
    { command: '7z', args: ['x', '-y', `-o${outDir}`, zipPath] },
  ];
}

function runExtractor(command: ExtractorCommand): Promise<{ code: number; stderr: string }> {
  return new Promise((resolve) => {
    let stderr = '';
    const child = spawn(command.command, command.args, { stdio: ['ignore', 'ignore', 'pipe'] });
    child.stderr.setEncoding('utf8');
    child.stderr.on('data', (chunk: string) => {
      stderr += chunk;
    });
    child.on('error', (error) => {
      resolve({ code: -1, stderr: error.message });
    });
    child.on('close', (code) => {
      resolve({ code: code ?? -1, stderr });
    });
  });
}

/**
 * Extract a zip archive, trying platform extractors in order.
 *
 * Returns the command that succeeded. Every failure is collected so the
 * message names what was attempted instead of only the last tool's error.
 */
export async function extractZip(
  zipPath: string,
  outDir: string,
  options: { commands?: readonly ExtractorCommand[] } = {},
): Promise<ExtractorCommand> {
  await mkdir(outDir, { recursive: true });
  const commands = options.commands ?? defaultZipCommands(zipPath, outDir);
  const failures: string[] = [];
  for (const command of commands) {
    const result = await runExtractor(command);
    if (result.code === 0) return command;
    const detail = result.stderr.trim().split('\n').pop() ?? '';
    failures.push(`${command.command} (exit ${result.code})${detail ? `: ${detail}` : ''}`);
  }
  throw new ModelAssetError(
    `Failed to extract ${zipPath}: ${failures.join('; ')}. Install unzip (apt-get install unzip) or 7z.`,
    'extract',
  );
}
