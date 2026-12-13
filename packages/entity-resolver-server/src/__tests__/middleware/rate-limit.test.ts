/**
 * Rate limiting middleware, exercised through a real Hono app.
 *
 * Uses fake timers to advance the token bucket instead of sleeping.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { Hono } from 'hono';
import { createRateLimitMiddleware, startBucketCleanup } from '../../middleware/rate-limit.js';

function appWith(limiter: ReturnType<typeof createRateLimitMiddleware>): Hono {
  const app = new Hono();
  app.use('*', limiter.middleware);
  app.get('/resource', (c) => c.json({ ok: true }));
  app.get('/health', (c) => c.json({ status: 'up' }));
  return app;
}

describe('createRateLimitMiddleware', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('allows requests up to the limit and then returns 429', async () => {
    const limiter = createRateLimitMiddleware({ maxRequests: 2, windowMs: 60000 });
    const app = appWith(limiter);

    expect((await app.request('/resource')).status).toBe(200);
    expect((await app.request('/resource')).status).toBe(200);

    const blocked = await app.request('/resource');
    expect(blocked.status).toBe(429);
    const body = (await blocked.json()) as { error: string; retryAfter: number };
    expect(body.error).toBe('Too Many Requests');
    expect(body.retryAfter).toBeGreaterThan(0);
    limiter.dispose();
  });

  it('never rate limits the health endpoint', async () => {
    const limiter = createRateLimitMiddleware({ maxRequests: 1, windowMs: 60000 });
    const app = appWith(limiter);

    await app.request('/resource');
    expect((await app.request('/health')).status).toBe(200);
    expect((await app.request('/health')).status).toBe(200);
    limiter.dispose();
  });

  it('refills tokens as the window advances', async () => {
    const limiter = createRateLimitMiddleware({ maxRequests: 2, windowMs: 1000 });
    const app = appWith(limiter);

    await app.request('/resource');
    await app.request('/resource');
    expect((await app.request('/resource')).status).toBe(429);

    // Half a window refills roughly half the budget; a full window restores it.
    vi.advanceTimersByTime(600);
    expect((await app.request('/resource')).status).toBe(200);
    vi.advanceTimersByTime(1000);
    expect((await app.request('/resource')).status).toBe(200);
    limiter.dispose();
  });

  it('keeps separate buckets per client ip', async () => {
    const limiter = createRateLimitMiddleware({ maxRequests: 1, windowMs: 60000 });
    const app = appWith(limiter);

    const first = await app.request('/resource', { headers: { 'X-Real-IP': '10.0.0.1' } });
    const second = await app.request('/resource', { headers: { 'X-Real-IP': '10.0.0.2' } });
    const third = await app.request('/resource', { headers: { 'X-Real-IP': '10.0.0.1' } });

    expect([first.status, second.status, third.status]).toStrictEqual([200, 200, 429]);
    limiter.dispose();
  });

  it('prefers CF-Connecting-IP over X-Real-IP', async () => {
    const limiter = createRateLimitMiddleware({ maxRequests: 1, windowMs: 60000 });
    const app = appWith(limiter);

    const headers = { 'CF-Connecting-IP': '203.0.113.7', 'X-Real-IP': '10.0.0.9' };
    await app.request('/resource', { headers });
    expect((await app.request('/resource', { headers })).status).toBe(429);
    limiter.dispose();
  });

  it('ignores X-Forwarded-For when no proxy is trusted', async () => {
    const limiter = createRateLimitMiddleware({ maxRequests: 1, windowMs: 60000 });
    const app = appWith(limiter);

    const request = async (forwarded: string): Promise<Response> =>
      app.request('/resource', {
        headers: { 'X-Real-IP': '10.0.0.1', 'X-Forwarded-For': forwarded },
      });

    await request('1.1.1.1');
    // A spoofed XFF must not buy a fresh bucket.
    expect((await request('2.2.2.2')).status).toBe(429);
    limiter.dispose();
  });

  it('uses the rightmost X-Forwarded-For entry behind a trusted proxy', async () => {
    const limiter = createRateLimitMiddleware({
      maxRequests: 1,
      windowMs: 60000,
      trustedProxies: ['10.0.0.1'],
    });
    const app = appWith(limiter);

    const request = async (forwarded: string): Promise<Response> =>
      app.request('/resource', {
        headers: { 'X-Real-IP': '10.0.0.1', 'X-Forwarded-For': forwarded },
      });

    await request('198.51.100.1, 203.0.113.5');
    // Same rightmost client → same bucket → blocked.
    expect((await request('198.51.100.2, 203.0.113.5')).status).toBe(429);
    // Different rightmost client → new bucket.
    expect((await request('198.51.100.1, 203.0.113.6')).status).toBe(200);
    limiter.dispose();
  });

  it('ignores an empty X-Forwarded-For value from a trusted proxy', async () => {
    const limiter = createRateLimitMiddleware({
      maxRequests: 1,
      windowMs: 60000,
      trustedProxies: ['10.0.0.1'],
    });
    const app = appWith(limiter);

    const headers = { 'X-Real-IP': '10.0.0.1', 'X-Forwarded-For': ' , ' };
    await app.request('/resource', { headers });
    expect((await app.request('/resource', { headers })).status).toBe(429);
    limiter.dispose();
  });

  it('falls back to the anonymous bucket without any ip headers', async () => {
    const limiter = createRateLimitMiddleware({ maxRequests: 1, windowMs: 60000 });
    const app = appWith(limiter);

    await app.request('/resource');
    expect((await app.request('/resource')).status).toBe(429);
    limiter.dispose();
  });

  it('supports a custom key generator', async () => {
    const limiter = createRateLimitMiddleware({
      maxRequests: 1,
      windowMs: 60000,
      keyGenerator: (c) => c.req.header('X-Api-Key') ?? 'anonymous',
    });
    const app = appWith(limiter);

    const call = async (key: string): Promise<Response> =>
      app.request('/resource', { headers: { 'X-Api-Key': key } });
    expect((await call('a')).status).toBe(200);
    expect((await call('b')).status).toBe(200);
    expect((await call('a')).status).toBe(429);
    limiter.dispose();
  });

  it('evicts idle buckets during the periodic cleanup', async () => {
    const limiter = createRateLimitMiddleware({ maxRequests: 1, windowMs: 1000 });
    const app = appWith(limiter);

    await app.request('/resource');
    expect((await app.request('/resource')).status).toBe(429);

    // Two windows of inactivity: the bucket is evicted and starts full again.
    vi.advanceTimersByTime(3000);
    expect((await app.request('/resource')).status).toBe(200);
    limiter.dispose();
  });

  it('stops the cleanup timer on dispose and is safe to call twice', () => {
    const limiter = createRateLimitMiddleware({ maxRequests: 1, windowMs: 1000 });
    limiter.dispose();
    expect(() => {
      limiter.dispose();
    }).not.toThrow();
  });

  it('exposes the deprecated cleanup helper as a no-op', () => {
    // eslint-disable-next-line @typescript-eslint/no-deprecated -- the shim must stay callable for existing users
    const stop = startBucketCleanup(1000);
    expect(typeof stop).toBe('function');
    expect(() => {
      stop();
    }).not.toThrow();
  });

  it('ignores X-Forwarded-For when the direct peer is not a trusted proxy', async () => {
    const limiter = createRateLimitMiddleware({
      maxRequests: 1,
      windowMs: 60000,
      trustedProxies: ['10.0.0.1'],
    });
    const app = appWith(limiter);

    const request = async (forwarded: string): Promise<Response> =>
      app.request('/resource', {
        headers: { 'X-Real-IP': '203.0.113.9', 'X-Forwarded-For': forwarded },
      });

    expect((await request('198.51.100.1')).status).toBe(200);
    // Rotating the forwarded address must not buy another bucket.
    expect((await request('198.51.100.2')).status).toBe(429);
    limiter.dispose();
  });

  it('uses the runtime peer address when no proxy headers are present', async () => {
    const limiter = createRateLimitMiddleware({ maxRequests: 1, windowMs: 60000 });
    const app = appWith(limiter);

    expect((await app.request('/resource', {}, { remoteAddr: '198.51.100.4' })).status).toBe(200);
    expect((await app.request('/resource', {}, { remoteAddr: '198.51.100.4' })).status).toBe(429);
    // A different peer gets its own bucket.
    expect((await app.request('/resource', {}, { remoteAddr: '198.51.100.5' })).status).toBe(200);
    limiter.dispose();
  });

  it('defaults to 100 requests per minute when unconfigured', async () => {
    const limiter = createRateLimitMiddleware();
    const app = appWith(limiter);

    for (let i = 0; i < 100; i += 1) {
      expect((await app.request('/resource')).status).toBe(200);
    }
    expect((await app.request('/resource')).status).toBe(429);
    limiter.dispose();
  });

  it('falls back to a shared anonymous bucket when no address is available', async () => {
    const limiter = createRateLimitMiddleware({ maxRequests: 1, windowMs: 60000 });
    const app = appWith(limiter);

    expect((await app.request('/resource')).status).toBe(200);
    expect((await app.request('/resource')).status).toBe(429);
    limiter.dispose();
  });
});
