/**
 * Model asset transport — exercised against a real node:http server on
 * 127.0.0.1, real files on disk and the real unzip binary.
 */
import { describe, it, expect } from 'vitest';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { createHash } from 'node:crypto';
import {
  applyProxyEnv,
  applyProxyToFetch,
  defaultZipCommands,
  downloadFile,
  extractZip,
  matchesNoProxy,
  resolveModelProxy,
  sha256File,
} from '../../embedding/model-asset-transfer.js';

const execFileAsync = promisify(execFile);

interface TestServer {
  readonly url: string;
  readonly requests: number[];
  close(): Promise<void>;
}

async function startServer(
  handler: (req: IncomingMessage, res: ServerResponse, count: number) => void,
): Promise<TestServer> {
  const requests: number[] = [];
  const server = createServer((req, res) => {
    requests.push(requests.length + 1);
    handler(req, res, requests.length);
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address() as AddressInfo;
  return {
    url: `http://127.0.0.1:${String(port)}`,
    requests,
    close: () =>
      new Promise<void>((resolve, reject) => {
        server.close((error) => {
          if (error) reject(error);
          else resolve();
        });
      }),
  };
}

describe('proxy resolution', () => {
  it('matches NO_PROXY entries', () => {
    expect(matchesNoProxy('*', 'github.com')).toBe(true);
    expect(matchesNoProxy('github.com', 'github.com')).toBe(true);
    expect(matchesNoProxy('.github.com', 'api.github.com')).toBe(true);
    expect(matchesNoProxy('github.com', 'api.github.com')).toBe(true);
    expect(matchesNoProxy('github.com:443', 'github.com')).toBe(true);
    expect(matchesNoProxy('[::1]:8080', '::1')).toBe(true);
    expect(matchesNoProxy('example.com', 'github.com')).toBe(false);
    expect(matchesNoProxy('', 'github.com')).toBe(false);
    expect(matchesNoProxy('...', 'github.com')).toBe(false);
  });

  it('honours explicit, ER_PROXY and standard variables', () => {
    const explicit = { url: 'http://explicit:1' };
    expect(resolveModelProxy({ proxy: explicit, env: { HTTPS_PROXY: 'http://env:2' } })).toEqual(
      explicit,
    );
    expect(resolveModelProxy({ env: { HTTPS_PROXY: 'http://env:2' } })).toEqual({
      url: 'http://env:2',
    });
    expect(
      resolveModelProxy({
        env: { https_proxy: 'http://lower:3', NO_PROXY: 'github.com' },
        url: 'https://github.com/a',
      }),
    ).toBeNull();
    expect(
      resolveModelProxy({
        env: { http_proxy: 'http://plain:4', NO_PROXY: 'example.com' },
        url: 'https://github.com/a',
      }),
    ).toEqual({ url: 'http://plain:4' });
    expect(resolveModelProxy({ env: {} })).toBeNull();
  });
});

describe('proxy environment and undici', () => {
  it('reads ER_PROXY credentials and the password file', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'er-proxy-'));
    const file = join(dir, 'pw');
    await writeFile(file, '  secret\n');
    expect(
      resolveModelProxy({
        env: {
          ER_PROXY_URL: 'http://proxy:8080',
          ER_PROXY_USERNAME: 'u',
          ER_PROXY_PASSWORD_FILE: file,
        },
      }),
    ).toEqual({ url: 'http://proxy:8080', username: 'u', password: 'secret' });
    expect(
      resolveModelProxy({
        env: { ER_PROXY_URL: 'http://proxy:8080', ER_PROXY_PASSWORD: 'inline' },
      }),
    ).toEqual({ url: 'http://proxy:8080', password: 'inline' });
    expect(
      resolveModelProxy({
        env: { ER_PROXY_URL: 'http://proxy:8080', ER_PROXY_PASSWORD_FILE: join(dir, 'missing') },
      }),
    ).toEqual({ url: 'http://proxy:8080' });
    await rm(dir, { recursive: true, force: true });
  });

  it('sets and restores environment variables', () => {
    const before = process.env.HTTPS_PROXY;
    const restore = applyProxyEnv({ url: 'http://p:1', username: 'u', password: 'p' });
    expect(process.env.HTTPS_PROXY).toBe('http://u:p@p:1/');
    restore();
    expect(process.env.HTTPS_PROXY).toBe(before);
  });
  it('attaches a ProxyAgent when undici is available', async () => {
    let closed = false;
    const undici = {
      ProxyAgent: class {
        readonly uri: string;
        constructor(options: { uri: string }) {
          this.uri = options.uri;
        }
        close(): Promise<void> {
          closed = true;
          return Promise.resolve();
        }
      },
    };
    const result = await applyProxyToFetch({ url: 'http://p:1' }, () => Promise.resolve(undici));
    expect(result.fetchOptions.dispatcher).toBeInstanceOf(undici.ProxyAgent);
    await result.dispose?.();
    expect(closed).toBe(true);
  });

  it('falls back to environment variables when undici is unavailable', async () => {
    const result = await applyProxyToFetch({ url: 'http://p:2' }, () =>
      Promise.reject(new Error('no undici')),
    );
    expect(process.env.HTTPS_PROXY).toBe('http://p:2');
    result.restoreEnv?.();
    expect(result.fetchOptions).toEqual({});
    expect(await applyProxyToFetch(null)).toEqual({ fetchOptions: {} });
  });
});

describe('downloadFile', () => {
  it('streams a file, reports progress and verifies the digest', async () => {
    const payload = Buffer.alloc(64 * 1024, 7);
    const server = await startServer((_req, res) => {
      res.writeHead(200, { 'content-length': String(payload.length) });
      res.end(payload);
    });
    const dir = await mkdtemp(join(tmpdir(), 'er-dl-'));
    const dest = join(dir, 'a.bin');
    const events: [number, number | null][] = [];
    try {
      const digest = createHash('sha256').update(payload).digest('hex');
      const result = await downloadFile({
        url: `${server.url}/f`,
        tempPath: dest,
        expectedSha256: digest,
        verifyContentLength: true,
        progressIntervalMs: 0,
        onProgress: (received, total) => events.push([received, total]),
      });
      expect(result.receivedBytes).toBe(payload.length);
      expect(result.sha256).toBe(digest);
      expect(result.contentLength).toBe(payload.length);
      expect(events.length).toBeGreaterThan(0);
      expect(events.at(-1)?.[0]).toBe(payload.length);
      expect((await readFile(dest)).equals(payload)).toBe(true);
    } finally {
      await server.close();
      await rm(dir, { recursive: true, force: true });
    }
  });

  it('fails closed on checksum and size mismatches without retrying', async () => {
    const payload = Buffer.from('hello world');
    const server = await startServer((_req, res) => {
      res.writeHead(200, { 'content-length': String(payload.length) });
      res.end(payload);
    });
    const dir = await mkdtemp(join(tmpdir(), 'er-dl-'));
    try {
      for (const extra of [
        { expectedSha256: '0'.repeat(64) },
        { expectedBytes: payload.length + 1 },
      ]) {
        await expect(
          downloadFile({
            url: `${server.url}/f`,
            tempPath: join(dir, 'x.bin'),
            maxAttempts: 3,
            ...extra,
          }),
        ).rejects.toMatchObject({ code: expect.stringMatching(/checksum|incomplete/) });
      }
      expect(server.requests.length).toBe(2);
    } finally {
      await server.close();
      await rm(dir, { recursive: true, force: true });
    }
  });

  it('classifies HTTP errors and retries only retryable statuses', async () => {
    const server = await startServer((req, res, count) => {
      if (req.url === '/404') {
        res.writeHead(404);
        res.end();
      } else if (req.url === '/407') {
        res.writeHead(407);
        res.end();
      } else if (count === 2) {
        res.writeHead(503);
        res.end();
      } else {
        res.writeHead(200, { 'content-length': '2' });
        res.end('ok');
      }
    });
    const dir = await mkdtemp(join(tmpdir(), 'er-dl-'));
    let slept = 0;
    try {
      await expect(
        downloadFile({ url: `${server.url}/404`, tempPath: join(dir, 'a'), maxAttempts: 3 }),
      ).rejects.toMatchObject({ code: 'http', status: 404 });
      const ok = await downloadFile({
        url: `${server.url}/flaky`,
        tempPath: join(dir, 'c'),
        maxAttempts: 2,
        retryDelayMs: 5,
        sleep: (ms) => {
          slept += ms;
          return Promise.resolve();
        },
      });
      expect(ok.receivedBytes).toBe(2);
      expect(slept).toBe(5);
      expect(server.requests.length).toBe(3);
    } finally {
      await server.close();
      await rm(dir, { recursive: true, force: true });
    }
  });

  it('reports network failures, empty bodies and exhausted retries', async () => {
    const quiet = await startServer((_req, res) => {
      res.writeHead(204);
      res.end();
    });
    const failing = await startServer((_req, res) => {
      res.writeHead(500);
      res.end();
    });
    const dir = await mkdtemp(join(tmpdir(), 'er-dl-'));
    try {
      await expect(
        downloadFile({ url: `${quiet.url}/empty`, tempPath: join(dir, 'a') }),
      ).rejects.toMatchObject({ code: 'incomplete', status: 204 });
      await expect(
        downloadFile({
          url: `${failing.url}/down`,
          tempPath: join(dir, 'b'),
          maxAttempts: 2,
          sleep: () => Promise.resolve(),
        }),
      ).rejects.toMatchObject({ code: 'http', status: 500 });
      expect(failing.requests.length).toBe(2);
      await quiet.close();
      await expect(
        downloadFile({
          url: `${quiet.url}/unreachable`,
          tempPath: join(dir, 'c'),
          maxAttempts: 2,
          sleep: () => Promise.resolve(),
        }),
      ).rejects.toMatchObject({ code: 'network' });
    } finally {
      await failing.close();
      await rm(dir, { recursive: true, force: true });
    }
  });

  it('forwards headers, accepts chunked bodies and honours an abort signal', async () => {
    let seenHeader: string | undefined;
    const server = await startServer((req, res) => {
      seenHeader = req.headers['x-test'] as string | undefined;
      res.writeHead(200);
      res.write(Buffer.from('chunk'));
      res.end();
    });
    const dir = await mkdtemp(join(tmpdir(), 'er-dl-'));
    try {
      const result = await downloadFile({
        url: `${server.url}/chunked`,
        tempPath: join(dir, 'a'),
        headers: { 'x-test': 'yes' },
        verifyContentLength: true,
      });
      expect(seenHeader).toBe('yes');
      expect(result.contentLength).toBe(0);
      expect(result.sha256).toBeNull();
      const controller = new AbortController();
      controller.abort();
      await expect(
        downloadFile({
          url: `${server.url}/aborted`,
          tempPath: join(dir, 'b'),
          signal: controller.signal,
        }),
      ).rejects.toMatchObject({ code: 'network' });
    } finally {
      await server.close();
      await rm(dir, { recursive: true, force: true });
    }
  });
});

describe('sha256File and zip extraction', () => {
  it('hashes a file with SHA-256', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'er-sha-'));
    try {
      const path = join(dir, 'a.txt');
      await writeFile(path, 'abc');
      expect(await sha256File(path)).toBe(
        'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
      );
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  it('lists platform extractor fallbacks', () => {
    const win = defaultZipCommands('a.zip', 'out', 'win32').map((c) => c.command);
    expect(win).toEqual(['powershell.exe', '7z', 'unzip']);
    const unix = defaultZipCommands('a.zip', 'out', 'linux').map((c) => c.command);
    expect(unix).toEqual(['unzip', '7z']);
  });

  it('extracts a real archive, falls back across commands and reports failures', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'er-zip-'));
    try {
      const src = join(dir, 'src');
      await mkdir(join(src, 'nested'), { recursive: true });
      await writeFile(join(src, 'nested', 'a.txt'), 'payload');
      const zip = join(dir, 'a.zip');
      await execFileAsync('zip', ['-qr', zip, 'nested'], { cwd: src });
      const out = join(dir, 'out');
      const used = await extractZip(zip, out, {
        commands: [
          { command: 'definitely-not-an-extractor', args: [] },
          { command: 'unzip', args: ['-o', zip, '-d', out] },
        ],
      });
      expect(used.command).toBe('unzip');
      expect(await readFile(join(out, 'nested', 'a.txt'), 'utf-8')).toBe('payload');
      await expect(
        extractZip(zip, join(dir, 'out2'), {
          commands: [{ command: 'definitely-not-an-extractor', args: [] }],
        }),
      ).rejects.toMatchObject({ code: 'extract' });
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
});
