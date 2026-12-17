// Tests for the persistence-layer contracts: StorageRegistry and the
// runtime-neutral resolveEntityStore policy. Providers used here are real
// in-test implementations — no module mocks.

import { describe, it, expect } from 'vitest';
import { StorageRegistry, resolveEntityStore } from '../../storage/storage-registry.js';
import type {
  ResolveStorageOptions,
  StorageResolverDefaults,
  StorageResolution,
} from '../../storage/storage-registry.js';
import { ConfigurationError } from '../../errors/hierarchy.js';
import { MemoryEntityStore } from '../../memory/entity-store.js';
import type { IEntityStore } from '../../interfaces/IEntityStore.js';
import type { IStorageProvider } from '../../interfaces/IStorageProvider.js';
import type { ILogger, LogContext, LogLevel } from '../../interfaces/ILogger.js';

class RecordingLogger implements ILogger {
  readonly messages: { level: LogLevel; message: string; context?: LogContext }[] = [];

  private record(level: LogLevel, message: string, context?: LogContext): void {
    this.messages.push(context === undefined ? { level, message } : { level, message, context });
  }

  debug(message: string, context?: LogContext): void {
    this.record('debug', message, context);
  }

  info(message: string, context?: LogContext): void {
    this.record('info', message, context);
  }

  warn(message: string, context?: LogContext): void {
    this.record('warn', message, context);
  }

  error(message: string, context?: LogContext): void {
    this.record('error', message, context);
  }
}

/** A store that reports degradation, used to prove the flag propagates. */
class DegradedStore extends MemoryEntityStore implements IEntityStore {
  readonly degraded = true;
}

function fixedProvider(
  name: string,
  options: { persistent?: boolean; degraded?: boolean } = {},
): IStorageProvider {
  const { persistent = false, degraded = false } = options;
  return {
    name,
    persistent,
    create: () => Promise.resolve(degraded ? new DegradedStore() : new MemoryEntityStore()),
  };
}

function defaults(overrides: Partial<StorageResolverDefaults> = {}): StorageResolverDefaults {
  const fallbackProvider = fixedProvider('memory');
  return {
    registry: new StorageRegistry([
      fallbackProvider,
      fixedProvider('embedded', { persistent: true }),
      fixedProvider('remote', { persistent: true }),
      fixedProvider('fragile', { persistent: true, degraded: true }),
    ]),
    defaultBackend: 'auto',
    autoBackend: 'embedded',
    fallbackProvider,
    ...overrides,
  };
}

describe('StorageRegistry', () => {
  it('registers providers and exposes them by name', () => {
    const registry = new StorageRegistry([fixedProvider('memory')]);
    const provider = fixedProvider('embedded', { persistent: true });
    registry.register(provider);

    expect(registry.has('memory')).toBe(true);
    expect(registry.has('missing')).toBe(false);
    expect(registry.get('embedded')).toBe(provider);
    expect(registry.get('missing')).toBeUndefined();
    expect(registry.list()).toStrictEqual(['memory', 'embedded']);
  });

  it('preserves registration order when constructed from a list', () => {
    const registry = new StorageRegistry([fixedProvider('a'), fixedProvider('b')]);
    expect(registry.list()).toStrictEqual(['a', 'b']);
  });

  it('is chainable from register', () => {
    const registry = new StorageRegistry();
    expect(registry.register(fixedProvider('a'))).toBe(registry);
  });

  it('rejects an empty provider name', () => {
    const registry = new StorageRegistry();
    expect(() => registry.register({ ...fixedProvider(''), name: '   ' })).toThrow(
      ConfigurationError,
    );
    expect(() => registry.register({ ...fixedProvider(''), name: '' })).toThrow(
      'Storage provider name must not be empty',
    );
  });

  it('rejects duplicate provider names instead of shadowing silently', () => {
    const registry = new StorageRegistry([fixedProvider('duckdb')]);
    expect(() => registry.register(fixedProvider('duckdb'))).toThrow(ConfigurationError);
    expect(() => registry.register(fixedProvider('duckdb'))).toThrow(
      'Storage provider "duckdb" is already registered',
    );
  });

  it('extend returns a new registry and leaves the receiver untouched', () => {
    const base = new StorageRegistry([fixedProvider('memory')]);
    const extra = fixedProvider('custom', { persistent: true });
    const extended = base.extend([extra]);

    expect(extended).not.toBe(base);
    expect(extended.has('custom')).toBe(true);
    expect(base.has('custom')).toBe(false);
    expect(extended.list()).toStrictEqual(['memory', 'custom']);
  });

  it('extend with no additions still returns a detached copy', () => {
    const base = new StorageRegistry([fixedProvider('memory')]);
    const copy = base.extend([]);
    copy.register(fixedProvider('another'));
    expect(base.has('another')).toBe(false);
  });

  it('extend rejects a duplicate against the receiver', () => {
    const base = new StorageRegistry([fixedProvider('memory')]);
    expect(() => base.extend([fixedProvider('memory')])).toThrow(ConfigurationError);
  });
});

describe('resolveEntityStore', () => {
  it('returns an injected store without touching any provider', async () => {
    const store = new MemoryEntityStore();
    const result = await resolveEntityStore({ store }, defaults());

    expect(result.backend).toBe('custom');
    expect(result.store).toBe(store);
    expect(result.persistent).toBe(false);
    expect(result.degraded).toBe(false);
  });

  it('honours an explicit label and durability hint for an injected store', async () => {
    const store = new MemoryEntityStore();
    const result = await resolveEntityStore(
      { store, backend: 'host-ledger', persistent: true },
      defaults(),
    );

    expect(result.backend).toBe('host-ledger');
    expect(result.persistent).toBe(true);
  });

  it('marks an injected degraded store as non-persistent', async () => {
    const result = await resolveEntityStore(
      { store: new DegradedStore(), persistent: true },
      defaults(),
    );

    expect(result.degraded).toBe(true);
    expect(result.persistent).toBe(false);
  });

  it('uses the singular provider when no backend is requested', async () => {
    const custom = fixedProvider('host-store', { persistent: true });
    const result = await resolveEntityStore({ provider: custom }, defaults());

    expect(result.backend).toBe('host-store');
    expect(result.persistent).toBe(true);
    expect(result.store).toBeInstanceOf(MemoryEntityStore);
  });

  it('uses the singular provider even when the default is auto', async () => {
    const custom = fixedProvider('host-store');
    const result = await resolveEntityStore(
      { backend: 'auto', provider: custom },
      defaults({ defaultBackend: 'auto' }),
    );
    expect(result.backend).toBe('host-store');
  });

  it('selects an explicit backend by name', async () => {
    const result = await resolveEntityStore({ backend: 'remote' }, defaults());
    expect(result.backend).toBe('remote');
    expect(result.persistent).toBe(true);
  });

  it('resolves auto to the runtime auto backend', async () => {
    const result = await resolveEntityStore({}, defaults());
    expect(result.backend).toBe('embedded');
    expect(result.persistent).toBe(true);
  });

  it('falls back to the default backend when none was requested', async () => {
    const result = await resolveEntityStore(
      {},
      defaults({ defaultBackend: 'remote', autoBackend: 'embedded' }),
    );
    expect(result.backend).toBe('remote');
  });

  it('accepts extra providers through the providers array', async () => {
    const extra = fixedProvider('extra-store', { persistent: true });
    const result = await resolveEntityStore(
      { backend: 'extra-store', providers: [extra] },
      defaults(),
    );
    expect(result.backend).toBe('extra-store');
    expect(result.persistent).toBe(true);
  });

  it('accepts a host-supplied registry', async () => {
    const registry = new StorageRegistry([fixedProvider('host-registry', { persistent: true })]);
    const result = await resolveEntityStore({ backend: 'host-registry', registry }, defaults());
    expect(result.backend).toBe('host-registry');
    expect(result.persistent).toBe(true);
  });

  it('passes provider configuration through to create', async () => {
    const seen: unknown[] = [];
    const provider: IStorageProvider<{ url: string }> = {
      name: 'configured',
      persistent: true,
      create: (config) => {
        seen.push(config);
        return Promise.resolve(new MemoryEntityStore());
      },
    };
    await resolveEntityStore({ provider, config: { url: 'mem://x' } }, defaults());
    expect(seen).toStrictEqual([{ url: 'mem://x' }]);
  });

  it('uses the config-aware durability check when present', async () => {
    const provider: IStorageProvider<{ durable: boolean }> = {
      name: 'configurable',
      persistent: true,
      isPersistent: (config) => config?.durable === true,
      create: () => Promise.resolve(new MemoryEntityStore()),
    };

    const transient = await resolveEntityStore(
      { backend: 'configurable', providers: [provider], config: { durable: false } },
      defaults(),
    );
    expect(transient.persistent).toBe(false);

    const durable = await resolveEntityStore(
      { backend: 'configurable', providers: [provider], config: { durable: true } },
      defaults(),
    );
    expect(durable.persistent).toBe(true);
  });

  it('never reports persistence when the store self-reports degradation', async () => {
    const result = await resolveEntityStore({ backend: 'fragile' }, defaults());
    expect(result.degraded).toBe(true);
    expect(result.persistent).toBe(false);
  });

  it('throws a ConfigurationError for an unknown backend, listing the options', async () => {
    await expect(resolveEntityStore({ backend: 'nope' }, defaults())).rejects.toThrow(
      ConfigurationError,
    );
    await expect(resolveEntityStore({ backend: 'nope' }, defaults())).rejects.toThrow(
      'Unknown storage backend "nope"',
    );
  });

  it('reports a duplicate between built-in and host providers as a ConfigurationError', async () => {
    await expect(
      resolveEntityStore(
        { backend: 'embedded', providers: [fixedProvider('embedded')] },
        defaults(),
      ),
    ).rejects.toThrow(ConfigurationError);
  });

  it('falls back to memory when the selected provider rejects', async () => {
    const logger = new RecordingLogger();
    const failing: IStorageProvider = {
      name: 'broken',
      persistent: true,
      create: () => Promise.reject(new Error('engine offline')),
    };

    const result = await resolveEntityStore(
      { backend: 'broken', providers: [failing] },
      defaults({ logger }),
    );

    expect(result.backend).toBe('memory');
    expect(result.store).toBeInstanceOf(MemoryEntityStore);
    expect(result.persistent).toBe(false);
    expect(result.degraded).toBe(true);
    expect(logger.messages).toHaveLength(1);
    expect(logger.messages[0]!.level).toBe('warn');
    expect(logger.messages[0]!.message).toContain('broken');
    expect(logger.messages[0]!.context?.cause).toContain('engine offline');
  });

  it('fails closed when fallbackToMemory is false', async () => {
    const failing: IStorageProvider = {
      name: 'broken',
      persistent: true,
      create: () => Promise.reject(new Error('engine offline')),
    };

    await expect(
      resolveEntityStore(
        { backend: 'broken', providers: [failing], fallbackToMemory: false },
        defaults(),
      ),
    ).rejects.toThrow('engine offline');
  });

  it('works without a logger', async () => {
    const failing: IStorageProvider = {
      name: 'broken',
      persistent: true,
      create: () => Promise.reject(new Error('engine offline')),
    };
    const result = await resolveEntityStore(
      { backend: 'broken', providers: [failing] },
      defaults(),
    );
    expect(result.backend).toBe('memory');
  });

  it('returns a resolution whose store satisfies the IEntityStore contract', async () => {
    const resolution: StorageResolution = await resolveEntityStore(
      { backend: 'memory' },
      defaults(),
    );
    await resolution.store.upsertEntity({ clusterId: 'c', memberIds: [1], cohesion: 0.5 });
    const entity = await resolution.store.getEntity('c');
    expect(entity?.memberIds).toStrictEqual([1]);
  });

  it('respects options passed as a typed object', async () => {
    const options: ResolveStorageOptions = { backend: 'embedded' };
    const result = await resolveEntityStore(options, defaults());
    expect(result.backend).toBe('embedded');
  });
});
