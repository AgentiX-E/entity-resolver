## Classes

### BrowserApiEmbeddingProvider

Defined in: [browser/embedding/api-provider.ts:18](https://github.com/AgentiX-E/entity-resolver/blob/6664b184a600a734557bc9692e5e093d8ad736e5/packages/entity-resolver/src/browser/embedding/api-provider.ts#L18)

#### Implements

- `IEmbeddingProvider`

#### Constructors

##### Constructor

```ts
new BrowserApiEmbeddingProvider(cfg): BrowserApiEmbeddingProvider;
```

Defined in: [browser/embedding/api-provider.ts:25](https://github.com/AgentiX-E/entity-resolver/blob/6664b184a600a734557bc9692e5e093d8ad736e5/packages/entity-resolver/src/browser/embedding/api-provider.ts#L25)

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `cfg` | [`ApiEmbeddingConfig`](#apiembeddingconfig) |

###### Returns

[`BrowserApiEmbeddingProvider`](#browserapiembeddingprovider)

#### Properties

##### name

```ts
readonly name: string;
```

Defined in: [browser/embedding/api-provider.ts:19](https://github.com/AgentiX-E/entity-resolver/blob/6664b184a600a734557bc9692e5e093d8ad736e5/packages/entity-resolver/src/browser/embedding/api-provider.ts#L19)

Unique identifier for this provider (e.g., "minilm", "bge", "vertex-ai").

###### Implementation of

`IEmbeddingProvider.name`

##### dimensions

```ts
readonly dimensions: number;
```

Defined in: [browser/embedding/api-provider.ts:20](https://github.com/AgentiX-E/entity-resolver/blob/6664b184a600a734557bc9692e5e093d8ad736e5/packages/entity-resolver/src/browser/embedding/api-provider.ts#L20)

Output dimension of the embedding vectors.

###### Implementation of

`IEmbeddingProvider.dimensions`

#### Methods

##### initialize()

```ts
initialize(): Promise<void>;
```

Defined in: [browser/embedding/api-provider.ts:32](https://github.com/AgentiX-E/entity-resolver/blob/6664b184a600a734557bc9692e5e093d8ad736e5/packages/entity-resolver/src/browser/embedding/api-provider.ts#L32)

One-time initialization (model loading, API key validation).

###### Returns

`Promise`\<`void`\>

###### Implementation of

`IEmbeddingProvider.initialize`

##### embed()

```ts
embed(texts): Promise<Float32Array<ArrayBufferLike>[]>;
```

Defined in: [browser/embedding/api-provider.ts:37](https://github.com/AgentiX-E/entity-resolver/blob/6664b184a600a734557bc9692e5e093d8ad736e5/packages/entity-resolver/src/browser/embedding/api-provider.ts#L37)

Generate embeddings for a batch of texts.

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `texts` | readonly `string`[] |

###### Returns

`Promise`\<`Float32Array`\<`ArrayBufferLike`\>[]\>

###### Implementation of

`IEmbeddingProvider.embed`

##### dispose()

```ts
dispose(): Promise<void>;
```

Defined in: [browser/embedding/api-provider.ts:74](https://github.com/AgentiX-E/entity-resolver/blob/6664b184a600a734557bc9692e5e093d8ad736e5/packages/entity-resolver/src/browser/embedding/api-provider.ts#L74)

Release resources (model unload, connection close).

###### Returns

`Promise`\<`void`\>

###### Implementation of

`IEmbeddingProvider.dispose`

***

### DuckDBWasmStore

Defined in: [browser/storage/duckdb-wasm-store.ts:127](https://github.com/AgentiX-E/entity-resolver/blob/6664b184a600a734557bc9692e5e093d8ad736e5/packages/entity-resolver/src/browser/storage/duckdb-wasm-store.ts#L127)

#### Implements

- `IEntityStore`
- `ICloseableStore`

#### Constructors

##### Constructor

```ts
new DuckDBWasmStore(options?, logger?): DuckDBWasmStore;
```

Defined in: [browser/storage/duckdb-wasm-store.ts:142](https://github.com/AgentiX-E/entity-resolver/blob/6664b184a600a734557bc9692e5e093d8ad736e5/packages/entity-resolver/src/browser/storage/duckdb-wasm-store.ts#L142)

###### Parameters

| Parameter | Type | Default value |
| ------ | ------ | ------ |
| `options?` | [`DuckDBWasmOptions`](#duckdbwasmoptions) | `undefined` |
| `logger?` | `ILogger` | `NoopLogger` |

###### Returns

[`DuckDBWasmStore`](#duckdbwasmstore)

#### Accessors

##### degraded

###### Get Signature

```ts
get degraded(): boolean;
```

Defined in: [browser/storage/duckdb-wasm-store.ts:171](https://github.com/AgentiX-E/entity-resolver/blob/6664b184a600a734557bc9692e5e093d8ad736e5/packages/entity-resolver/src/browser/storage/duckdb-wasm-store.ts#L171)

True while the store is serving from the memory fallback because the WASM
engine is not active (before init, offline mode, or failed init).

###### Returns

`boolean`

###### Implementation of

`IEntityStore.degraded`

##### persistent

###### Get Signature

```ts
get persistent(): boolean;
```

Defined in: [browser/storage/duckdb-wasm-store.ts:179](https://github.com/AgentiX-E/entity-resolver/blob/6664b184a600a734557bc9692e5e093d8ad736e5/packages/entity-resolver/src/browser/storage/duckdb-wasm-store.ts#L179)

True only when the WASM engine is active on an OPFS-backed database file,
so entities survive page reloads.

###### Returns

`boolean`

#### Methods

##### getInitResult()

```ts
getInitResult(): DuckDBWasmInitResult;
```

Defined in: [browser/storage/duckdb-wasm-store.ts:163](https://github.com/AgentiX-E/entity-resolver/blob/6664b184a600a734557bc9692e5e093d8ad736e5/packages/entity-resolver/src/browser/storage/duckdb-wasm-store.ts#L163)

Get initialization result for health monitoring.

###### Returns

[`DuckDBWasmInitResult`](#duckdbwasminitresult)

##### init()

```ts
init(): Promise<DuckDBWasmInitResult>;
```

Defined in: [browser/storage/duckdb-wasm-store.ts:194](https://github.com/AgentiX-E/entity-resolver/blob/6664b184a600a734557bc9692e5e093d8ad736e5/packages/entity-resolver/src/browser/storage/duckdb-wasm-store.ts#L194)

Initialize DuckDB WASM with enterprise distribution model.

Resolution order:
1. opts.offline → skip WASM, use memory
2. opts.wasmUrl → custom URL (enterprise self-hosting)
3. Bundled WASM in npm package → default
4. opts.wasmFallbackUrls → try each in order
5. GitHub Releases assets → last-resort CDN
6. MemoryEntityStore → graceful degradation (never crashes)

###### Returns

`Promise`\<[`DuckDBWasmInitResult`](#duckdbwasminitresult)\>

##### getEntity()

```ts
getEntity(id): Promise<EntityRecord | null>;
```

Defined in: [browser/storage/duckdb-wasm-store.ts:416](https://github.com/AgentiX-E/entity-resolver/blob/6664b184a600a734557bc9692e5e093d8ad736e5/packages/entity-resolver/src/browser/storage/duckdb-wasm-store.ts#L416)

Retrieve a single entity by its cluster ID. Returns null if not found.

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `id` | `string` |

###### Returns

`Promise`\<`EntityRecord` \| `null`\>

###### Implementation of

`IEntityStore.getEntity`

##### queryNeighbors()

```ts
queryNeighbors(id, hops?): Promise<EntityRecord[]>;
```

Defined in: [browser/storage/duckdb-wasm-store.ts:439](https://github.com/AgentiX-E/entity-resolver/blob/6664b184a600a734557bc9692e5e093d8ad736e5/packages/entity-resolver/src/browser/storage/duckdb-wasm-store.ts#L439)

Find neighboring entities via member overlap.

###### Parameters

| Parameter | Type | Default value | Description |
| ------ | ------ | ------ | ------ |
| `id` | `string` | `undefined` | — starting entity |
| `hops?` | `number` | `1` | — how many levels of neighbor expansion (default: 1) |

###### Returns

`Promise`\<`EntityRecord`[]\>

entities with overlapping memberIds, ordered by proximity

###### Implementation of

`IEntityStore.queryNeighbors`

##### upsertEntity()

```ts
upsertEntity(e): Promise<void>;
```

Defined in: [browser/storage/duckdb-wasm-store.ts:465](https://github.com/AgentiX-E/entity-resolver/blob/6664b184a600a734557bc9692e5e093d8ad736e5/packages/entity-resolver/src/browser/storage/duckdb-wasm-store.ts#L465)

Insert or update an entity record.

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `e` | `EntityRecord` |

###### Returns

`Promise`\<`void`\>

###### Implementation of

`IEntityStore.upsertEntity`

##### deleteEntity()

```ts
deleteEntity(id): Promise<void>;
```

Defined in: [browser/storage/duckdb-wasm-store.ts:485](https://github.com/AgentiX-E/entity-resolver/blob/6664b184a600a734557bc9692e5e093d8ad736e5/packages/entity-resolver/src/browser/storage/duckdb-wasm-store.ts#L485)

Remove an entity from the store. Idempotent.

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `id` | `string` |

###### Returns

`Promise`\<`void`\>

###### Implementation of

`IEntityStore.deleteEntity`

##### applyMerge()

```ts
applyMerge(from, into): Promise<void>;
```

Defined in: [browser/storage/duckdb-wasm-store.ts:499](https://github.com/AgentiX-E/entity-resolver/blob/6664b184a600a734557bc9692e5e093d8ad736e5/packages/entity-resolver/src/browser/storage/duckdb-wasm-store.ts#L499)

Merge entity `from` into entity `into`.
After completion: `into` contains union of both member sets,
`from` is deleted from the store.

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `from` | `string` |
| `into` | `string` |

###### Returns

`Promise`\<`void`\>

###### Implementation of

`IEntityStore.applyMerge`

##### applySplit()

```ts
applySplit(id, groups): Promise<void>;
```

Defined in: [browser/storage/duckdb-wasm-store.ts:512](https://github.com/AgentiX-E/entity-resolver/blob/6664b184a600a734557bc9692e5e093d8ad736e5/packages/entity-resolver/src/browser/storage/duckdb-wasm-store.ts#L512)

Split an entity into multiple sub-entities.
After completion: original entity is deleted,
N new entities are created with IDs `${entityId}_split_0..N-1`.

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `id` | `string` |
| `groups` | `string`[][] |

###### Returns

`Promise`\<`void`\>

###### Implementation of

`IEntityStore.applySplit`

##### close()

```ts
close(): Promise<void>;
```

Defined in: [browser/storage/duckdb-wasm-store.ts:523](https://github.com/AgentiX-E/entity-resolver/blob/6664b184a600a734557bc9692e5e093d8ad736e5/packages/entity-resolver/src/browser/storage/duckdb-wasm-store.ts#L523)

###### Returns

`Promise`\<`void`\>

###### Implementation of

`ICloseableStore.close`

***

### IndexedDbEntityStore

Defined in: [browser/storage/indexeddb-store.ts:125](https://github.com/AgentiX-E/entity-resolver/blob/6664b184a600a734557bc9692e5e093d8ad736e5/packages/entity-resolver/src/browser/storage/indexeddb-store.ts#L125)

Durable IEntityStore backed by a browser IndexedDB object store.

Records are stored with `keyPath: 'clusterId'`; member IDs are cloned on
read and write so callers never share mutable arrays with the database.

#### Implements

- `IEntityStore`
- `ICloseableStore`

#### Accessors

##### degraded

###### Get Signature

```ts
get degraded(): boolean;
```

Defined in: [browser/storage/indexeddb-store.ts:171](https://github.com/AgentiX-E/entity-resolver/blob/6664b184a600a734557bc9692e5e093d8ad736e5/packages/entity-resolver/src/browser/storage/indexeddb-store.ts#L171)

True when the store can no longer serve operations (it has been closed).
A live IndexedDB store is never degraded: initialization failures reject
from [create](#create) instead of producing a silent fallback.

###### Returns

`boolean`

###### Implementation of

`IEntityStore.degraded`

#### Methods

##### create()

```ts
static create(options?): Promise<IndexedDbEntityStore>;
```

Defined in: [browser/storage/indexeddb-store.ts:143](https://github.com/AgentiX-E/entity-resolver/blob/6664b184a600a734557bc9692e5e093d8ad736e5/packages/entity-resolver/src/browser/storage/indexeddb-store.ts#L143)

Open (or create) the database and return a ready store.

Rejects with IOError when IndexedDB is unavailable or the open
request fails, so resolvers can report degradation truthfully.

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `options?` | [`IndexedDbOptions`](#indexeddboptions) |

###### Returns

`Promise`\<[`IndexedDbEntityStore`](#indexeddbentitystore)\>

##### getEntity()

```ts
getEntity(id): Promise<EntityRecord | null>;
```

Defined in: [browser/storage/indexeddb-store.ts:246](https://github.com/AgentiX-E/entity-resolver/blob/6664b184a600a734557bc9692e5e093d8ad736e5/packages/entity-resolver/src/browser/storage/indexeddb-store.ts#L246)

Retrieve a single entity by its cluster ID. Returns null if not found.

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `id` | `string` |

###### Returns

`Promise`\<`EntityRecord` \| `null`\>

###### Implementation of

`IEntityStore.getEntity`

##### queryNeighbors()

```ts
queryNeighbors(id, hops?): Promise<EntityRecord[]>;
```

Defined in: [browser/storage/indexeddb-store.ts:255](https://github.com/AgentiX-E/entity-resolver/blob/6664b184a600a734557bc9692e5e093d8ad736e5/packages/entity-resolver/src/browser/storage/indexeddb-store.ts#L255)

Find neighboring entities via member overlap.

###### Parameters

| Parameter | Type | Default value | Description |
| ------ | ------ | ------ | ------ |
| `id` | `string` | `undefined` | — starting entity |
| `hops?` | `number` | `1` | — how many levels of neighbor expansion (default: 1) |

###### Returns

`Promise`\<`EntityRecord`[]\>

entities with overlapping memberIds, ordered by proximity

###### Implementation of

`IEntityStore.queryNeighbors`

##### upsertEntity()

```ts
upsertEntity(entity): Promise<void>;
```

Defined in: [browser/storage/indexeddb-store.ts:297](https://github.com/AgentiX-E/entity-resolver/blob/6664b184a600a734557bc9692e5e093d8ad736e5/packages/entity-resolver/src/browser/storage/indexeddb-store.ts#L297)

Insert or update an entity record.

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `entity` | `EntityRecord` |

###### Returns

`Promise`\<`void`\>

###### Implementation of

`IEntityStore.upsertEntity`

##### deleteEntity()

```ts
deleteEntity(id): Promise<void>;
```

Defined in: [browser/storage/indexeddb-store.ts:308](https://github.com/AgentiX-E/entity-resolver/blob/6664b184a600a734557bc9692e5e093d8ad736e5/packages/entity-resolver/src/browser/storage/indexeddb-store.ts#L308)

Remove an entity from the store. Idempotent.

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `id` | `string` |

###### Returns

`Promise`\<`void`\>

###### Implementation of

`IEntityStore.deleteEntity`

##### applyMerge()

```ts
applyMerge(from, into): Promise<void>;
```

Defined in: [browser/storage/indexeddb-store.ts:315](https://github.com/AgentiX-E/entity-resolver/blob/6664b184a600a734557bc9692e5e093d8ad736e5/packages/entity-resolver/src/browser/storage/indexeddb-store.ts#L315)

Merge entity `from` into entity `into`.
After completion: `into` contains union of both member sets,
`from` is deleted from the store.

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `from` | `string` |
| `into` | `string` |

###### Returns

`Promise`\<`void`\>

###### Implementation of

`IEntityStore.applyMerge`

##### applySplit()

```ts
applySplit(id, groups): Promise<void>;
```

Defined in: [browser/storage/indexeddb-store.ts:335](https://github.com/AgentiX-E/entity-resolver/blob/6664b184a600a734557bc9692e5e093d8ad736e5/packages/entity-resolver/src/browser/storage/indexeddb-store.ts#L335)

Split an entity into multiple sub-entities.
After completion: original entity is deleted,
N new entities are created with IDs `${entityId}_split_0..N-1`.

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `id` | `string` |
| `groups` | `string`[][] |

###### Returns

`Promise`\<`void`\>

###### Implementation of

`IEntityStore.applySplit`

##### close()

```ts
close(): Promise<void>;
```

Defined in: [browser/storage/indexeddb-store.ts:350](https://github.com/AgentiX-E/entity-resolver/blob/6664b184a600a734557bc9692e5e093d8ad736e5/packages/entity-resolver/src/browser/storage/indexeddb-store.ts#L350)

Close the underlying database connection. Idempotent.

###### Returns

`Promise`\<`void`\>

###### Implementation of

`ICloseableStore.close`

***

### BrowserWorkerPool

Defined in: [browser/worker-pool.ts:33](https://github.com/AgentiX-E/entity-resolver/blob/6664b184a600a734557bc9692e5e093d8ad736e5/packages/entity-resolver/src/browser/worker-pool.ts#L33)

#### Implements

- `IWorkerPool`

#### Constructors

##### Constructor

```ts
new BrowserWorkerPool(config?): BrowserWorkerPool;
```

Defined in: [browser/worker-pool.ts:39](https://github.com/AgentiX-E/entity-resolver/blob/6664b184a600a734557bc9692e5e093d8ad736e5/packages/entity-resolver/src/browser/worker-pool.ts#L39)

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `config?` | `WorkerPoolConfig` |

###### Returns

[`BrowserWorkerPool`](#browserworkerpool)

#### Properties

##### maxWorkers

```ts
readonly maxWorkers: number;
```

Defined in: [browser/worker-pool.ts:34](https://github.com/AgentiX-E/entity-resolver/blob/6664b184a600a734557bc9692e5e093d8ad736e5/packages/entity-resolver/src/browser/worker-pool.ts#L34)

Maximum concurrent workers.

###### Implementation of

`IWorkerPool.maxWorkers`

#### Accessors

##### activeWorkers

###### Get Signature

```ts
get activeWorkers(): number;
```

Defined in: [browser/worker-pool.ts:44](https://github.com/AgentiX-E/entity-resolver/blob/6664b184a600a734557bc9692e5e093d8ad736e5/packages/entity-resolver/src/browser/worker-pool.ts#L44)

Number of active workers.

###### Returns

`number`

###### Implementation of

`IWorkerPool.activeWorkers`

#### Methods

##### executeAll()

```ts
executeAll<T>(tasks, processor): Promise<Map<number, T>>;
```

Defined in: [browser/worker-pool.ts:57](https://github.com/AgentiX-E/entity-resolver/blob/6664b184a600a734557bc9692e5e093d8ad736e5/packages/entity-resolver/src/browser/worker-pool.ts#L57)

Execute arbitrary tasks on the calling thread.

A `processor` is a JavaScript closure, so it cannot be transferred to a
Web Worker. Parallelism is therefore offered by [scorePairs](#scorepairs), which
ships the self-contained pair-scoring script instead. This method keeps the
IWorkerPool contract exact: every task's result comes from the
supplied processor, for any batch size.

###### Type Parameters

| Type Parameter |
| ------ |
| <a id="type-parameter-t"></a> `T` |

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `tasks` | \{ `id`: `number`; `payload`: `unknown`; \}[] |
| `processor` | `TaskProcessor`\<`T`\> |

###### Returns

`Promise`\<`Map`\<`number`, `T`\>\>

###### Implementation of

`IWorkerPool.executeAll`

##### scorePairs()

```ts
scorePairs(tasks): Promise<Map<number, PairScore>>;
```

Defined in: [browser/worker-pool.ts:83](https://github.com/AgentiX-E/entity-resolver/blob/6664b184a600a734557bc9692e5e093d8ad736e5/packages/entity-resolver/src/browser/worker-pool.ts#L83)

Score record pairs across a pool of Web Workers.

Each pair is `{ left, right }`; the worker returns the per-field bigram
cosine similarities and their mean. Batches are split so that every worker
receives `ceil(n / maxWorkers)` pairs, and large inputs are chained in
rounds so no worker ever exceeds its slice.

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `tasks` | readonly \{ `id`: `number`; `payload`: `PairScorePayload`; \}[] |

###### Returns

`Promise`\<`Map`\<`number`, `PairScore`\>\>

##### terminate()

```ts
terminate(): void;
```

Defined in: [browser/worker-pool.ts:171](https://github.com/AgentiX-E/entity-resolver/blob/6664b184a600a734557bc9692e5e093d8ad736e5/packages/entity-resolver/src/browser/worker-pool.ts#L171)

Shut down all workers.

###### Returns

`void`

###### Implementation of

`IWorkerPool.terminate`

## Interfaces

### BrowserStorageConfig

Defined in: [browser/storage-resolver.ts:35](https://github.com/AgentiX-E/entity-resolver/blob/6664b184a600a734557bc9692e5e093d8ad736e5/packages/entity-resolver/src/browser/storage-resolver.ts#L35)

Configuration understood by the built-in browser providers.

#### Properties

##### indexedDb?

```ts
readonly indexedDb?: IndexedDbOptions;
```

Defined in: [browser/storage-resolver.ts:36](https://github.com/AgentiX-E/entity-resolver/blob/6664b184a600a734557bc9692e5e093d8ad736e5/packages/entity-resolver/src/browser/storage-resolver.ts#L36)

##### duckdbWasm?

```ts
readonly duckdbWasm?: DuckDBWasmOptions;
```

Defined in: [browser/storage-resolver.ts:37](https://github.com/AgentiX-E/entity-resolver/blob/6664b184a600a734557bc9692e5e093d8ad736e5/packages/entity-resolver/src/browser/storage-resolver.ts#L37)

***

### BrowserStorageResolverOptions

Defined in: [browser/storage-resolver.ts:41](https://github.com/AgentiX-E/entity-resolver/blob/6664b184a600a734557bc9692e5e093d8ad736e5/packages/entity-resolver/src/browser/storage-resolver.ts#L41)

Resolver configuration for browser hosts.

#### Properties

##### backend?

```ts
readonly backend?: BrowserStorageBackend;
```

Defined in: [browser/storage-resolver.ts:48](https://github.com/AgentiX-E/entity-resolver/blob/6664b184a600a734557bc9692e5e093d8ad736e5/packages/entity-resolver/src/browser/storage-resolver.ts#L48)

Backend name. Omitted or 'auto' selects the browser environment default
(`indexeddb` — durable across reloads); `'duckdb-wasm'` selects the WASM
engine (durable only with `persistence: 'opfs'`); `'memory'` is an explicit
zero-dependency choice.

##### indexedDb?

```ts
readonly indexedDb?: IndexedDbOptions;
```

Defined in: [browser/storage-resolver.ts:50](https://github.com/AgentiX-E/entity-resolver/blob/6664b184a600a734557bc9692e5e093d8ad736e5/packages/entity-resolver/src/browser/storage-resolver.ts#L50)

Options forwarded to IndexedDbEntityStore.

##### duckdbWasm?

```ts
readonly duckdbWasm?: DuckDBWasmOptions;
```

Defined in: [browser/storage-resolver.ts:52](https://github.com/AgentiX-E/entity-resolver/blob/6664b184a600a734557bc9692e5e093d8ad736e5/packages/entity-resolver/src/browser/storage-resolver.ts#L52)

Options forwarded to DuckDBWasmStore.

##### config?

```ts
readonly config?: unknown;
```

Defined in: [browser/storage-resolver.ts:54](https://github.com/AgentiX-E/entity-resolver/blob/6664b184a600a734557bc9692e5e093d8ad736e5/packages/entity-resolver/src/browser/storage-resolver.ts#L54)

Provider-specific configuration; defaults to `{ indexedDb, duckdbWasm }`.

##### store?

```ts
readonly store?: IEntityStore;
```

Defined in: [browser/storage-resolver.ts:56](https://github.com/AgentiX-E/entity-resolver/blob/6664b184a600a734557bc9692e5e093d8ad736e5/packages/entity-resolver/src/browser/storage-resolver.ts#L56)

Inject a ready store directly; bypasses all engine initialization.

##### persistent?

```ts
readonly persistent?: boolean;
```

Defined in: [browser/storage-resolver.ts:58](https://github.com/AgentiX-E/entity-resolver/blob/6664b184a600a734557bc9692e5e093d8ad736e5/packages/entity-resolver/src/browser/storage-resolver.ts#L58)

Durability hint for an injected store. Defaults to false (unproven).

##### provider?

```ts
readonly provider?: IStorageProvider<unknown>;
```

Defined in: [browser/storage-resolver.ts:60](https://github.com/AgentiX-E/entity-resolver/blob/6664b184a600a734557bc9692e5e093d8ad736e5/packages/entity-resolver/src/browser/storage-resolver.ts#L60)

Inject a single provider; selected when no `backend` is named.

##### providers?

```ts
readonly providers?: readonly IStorageProvider<unknown>[];
```

Defined in: [browser/storage-resolver.ts:62](https://github.com/AgentiX-E/entity-resolver/blob/6664b184a600a734557bc9692e5e093d8ad736e5/packages/entity-resolver/src/browser/storage-resolver.ts#L62)

Additional providers registered for this resolution only.

##### registry?

```ts
readonly registry?: StorageRegistry;
```

Defined in: [browser/storage-resolver.ts:64](https://github.com/AgentiX-E/entity-resolver/blob/6664b184a600a734557bc9692e5e093d8ad736e5/packages/entity-resolver/src/browser/storage-resolver.ts#L64)

Host-supplied registry replacing the built-in browser registry.

##### fallbackToMemory?

```ts
readonly fallbackToMemory?: boolean;
```

Defined in: [browser/storage-resolver.ts:66](https://github.com/AgentiX-E/entity-resolver/blob/6664b184a600a734557bc9692e5e093d8ad736e5/packages/entity-resolver/src/browser/storage-resolver.ts#L66)

Fall back to memory when engine initialization fails. Default: true.

***

### DuckDBWasmOptions

Defined in: [browser/storage/duckdb-wasm-store.ts:39](https://github.com/AgentiX-E/entity-resolver/blob/6664b184a600a734557bc9692e5e093d8ad736e5/packages/entity-resolver/src/browser/storage/duckdb-wasm-store.ts#L39)

Configuration for DuckDB WASM initialization.
Designed for enterprise deployment scenarios.

#### Properties

##### wasmUrl?

```ts
readonly wasmUrl?: string;
```

Defined in: [browser/storage/duckdb-wasm-store.ts:45](https://github.com/AgentiX-E/entity-resolver/blob/6664b184a600a734557bc9692e5e093d8ad736e5/packages/entity-resolver/src/browser/storage/duckdb-wasm-store.ts#L45)

Override the WASM bundle URL.
Use for enterprise self-hosting: '/assets/duckdb-eh.wasm'
or internal artifact server: 'https://artifacts.corp.com/duckdb.wasm'

##### wasmFallbackUrls?

```ts
readonly wasmFallbackUrls?: readonly string[];
```

Defined in: [browser/storage/duckdb-wasm-store.ts:51](https://github.com/AgentiX-E/entity-resolver/blob/6664b184a600a734557bc9692e5e093d8ad736e5/packages/entity-resolver/src/browser/storage/duckdb-wasm-store.ts#L51)

Fallback URLs to try in order if the primary URL fails.
Example: ['https://cdn1.corp.com/duckdb.wasm', 'https://cdn2.corp.com/duckdb.wasm']

##### offline?

```ts
readonly offline?: boolean;
```

Defined in: [browser/storage/duckdb-wasm-store.ts:57](https://github.com/AgentiX-E/entity-resolver/blob/6664b184a600a734557bc9692e5e093d8ad736e5/packages/entity-resolver/src/browser/storage/duckdb-wasm-store.ts#L57)

Skip WASM initialization entirely — use MemoryEntityStore directly.
Set to true for: air-gapped environments, CI without network, development.

##### downloadTimeout?

```ts
readonly downloadTimeout?: number;
```

Defined in: [browser/storage/duckdb-wasm-store.ts:63](https://github.com/AgentiX-E/entity-resolver/blob/6664b184a600a734557bc9692e5e093d8ad736e5/packages/entity-resolver/src/browser/storage/duckdb-wasm-store.ts#L63)

Maximum time (ms) to wait for WASM download before falling back.
Default: 30000 (30 seconds).

##### debug?

```ts
readonly debug?: boolean;
```

Defined in: [browser/storage/duckdb-wasm-store.ts:69](https://github.com/AgentiX-E/entity-resolver/blob/6664b184a600a734557bc9692e5e093d8ad736e5/packages/entity-resolver/src/browser/storage/duckdb-wasm-store.ts#L69)

Enable debug logging for WASM initialization steps.
Useful for diagnosing network/CDN issues in enterprise environments.

##### persistence?

```ts
readonly persistence?: "memory" | "opfs";
```

Defined in: [browser/storage/duckdb-wasm-store.ts:78](https://github.com/AgentiX-E/entity-resolver/blob/6664b184a600a734557bc9692e5e093d8ad736e5/packages/entity-resolver/src/browser/storage/duckdb-wasm-store.ts#L78)

Storage mode for the WASM database. Default: `'memory'` (worker-scoped,
lost on reload). `'opfs'` opens the database file in the origin-private
filesystem so entities survive reloads; requires a browser with OPFS
synchronous access handles (dedicated workers). If OPFS is unavailable the
store degrades honestly to the memory fallback (`degraded: true`).

##### opfsPath?

```ts
readonly opfsPath?: string;
```

Defined in: [browser/storage/duckdb-wasm-store.ts:85](https://github.com/AgentiX-E/entity-resolver/blob/6664b184a600a734557bc9692e5e093d8ad736e5/packages/entity-resolver/src/browser/storage/duckdb-wasm-store.ts#L85)

Database filename inside OPFS when `persistence: 'opfs'`.
Must be a single filename (no path separators or traversal).
Default: [DEFAULT\_OPFS\_DATABASE](#default-opfs-database).

***

### DuckDBWasmInitResult

Defined in: [browser/storage/duckdb-wasm-store.ts:89](https://github.com/AgentiX-E/entity-resolver/blob/6664b184a600a734557bc9692e5e093d8ad736e5/packages/entity-resolver/src/browser/storage/duckdb-wasm-store.ts#L89)

Result of WASM initialization — provides status for monitoring.

#### Properties

##### tier

```ts
readonly tier: 
  | "bundled"
  | "custom_url"
  | "fallback_url"
  | "github_assets"
  | "memory_fallback";
```

Defined in: [browser/storage/duckdb-wasm-store.ts:91](https://github.com/AgentiX-E/entity-resolver/blob/6664b184a600a734557bc9692e5e093d8ad736e5/packages/entity-resolver/src/browser/storage/duckdb-wasm-store.ts#L91)

Which tier was used for WASM.

##### wasmActive

```ts
readonly wasmActive: boolean;
```

Defined in: [browser/storage/duckdb-wasm-store.ts:93](https://github.com/AgentiX-E/entity-resolver/blob/6664b184a600a734557bc9692e5e093d8ad736e5/packages/entity-resolver/src/browser/storage/duckdb-wasm-store.ts#L93)

Whether WASM SQL engine is active.

##### status

```ts
readonly status: string;
```

Defined in: [browser/storage/duckdb-wasm-store.ts:95](https://github.com/AgentiX-E/entity-resolver/blob/6664b184a600a734557bc9692e5e093d8ad736e5/packages/entity-resolver/src/browser/storage/duckdb-wasm-store.ts#L95)

Human-readable status message for health endpoints.

***

### IndexedDbOptions

Defined in: [browser/storage/indexeddb-store.ts:26](https://github.com/AgentiX-E/entity-resolver/blob/6664b184a600a734557bc9692e5e093d8ad736e5/packages/entity-resolver/src/browser/storage/indexeddb-store.ts#L26)

Configuration for [IndexedDbEntityStore](#indexeddbentitystore).

#### Properties

##### databaseName?

```ts
readonly databaseName?: string;
```

Defined in: [browser/storage/indexeddb-store.ts:28](https://github.com/AgentiX-E/entity-resolver/blob/6664b184a600a734557bc9692e5e093d8ad736e5/packages/entity-resolver/src/browser/storage/indexeddb-store.ts#L28)

Database name (default: `entity-resolver`).

##### storeName?

```ts
readonly storeName?: string;
```

Defined in: [browser/storage/indexeddb-store.ts:30](https://github.com/AgentiX-E/entity-resolver/blob/6664b184a600a734557bc9692e5e093d8ad736e5/packages/entity-resolver/src/browser/storage/indexeddb-store.ts#L30)

Object store name (default: `entities`).

##### factory?

```ts
readonly factory?: IDBFactory;
```

Defined in: [browser/storage/indexeddb-store.ts:35](https://github.com/AgentiX-E/entity-resolver/blob/6664b184a600a734557bc9692e5e093d8ad736e5/packages/entity-resolver/src/browser/storage/indexeddb-store.ts#L35)

Explicit IndexedDB factory. Defaults to the global `indexedDB`. Useful for
tests (fake-indexeddb), workers, or polyfilled environments.

##### logger?

```ts
readonly logger?: ILogger;
```

Defined in: [browser/storage/indexeddb-store.ts:37](https://github.com/AgentiX-E/entity-resolver/blob/6664b184a600a734557bc9692e5e093d8ad736e5/packages/entity-resolver/src/browser/storage/indexeddb-store.ts#L37)

Optional logger for diagnostics.

***

### ApiEmbeddingConfig

Defined in: [embedding/adapters.ts:13](https://github.com/AgentiX-E/entity-resolver/blob/6664b184a600a734557bc9692e5e093d8ad736e5/packages/entity-resolver/src/embedding/adapters.ts#L13)

#### Properties

##### name

```ts
readonly name: string;
```

Defined in: [embedding/adapters.ts:14](https://github.com/AgentiX-E/entity-resolver/blob/6664b184a600a734557bc9692e5e093d8ad736e5/packages/entity-resolver/src/embedding/adapters.ts#L14)

##### endpoint

```ts
readonly endpoint: string;
```

Defined in: [embedding/adapters.ts:15](https://github.com/AgentiX-E/entity-resolver/blob/6664b184a600a734557bc9692e5e093d8ad736e5/packages/entity-resolver/src/embedding/adapters.ts#L15)

##### dimensions

```ts
readonly dimensions: number;
```

Defined in: [embedding/adapters.ts:16](https://github.com/AgentiX-E/entity-resolver/blob/6664b184a600a734557bc9692e5e093d8ad736e5/packages/entity-resolver/src/embedding/adapters.ts#L16)

##### headers

```ts
readonly headers: Record<string, string>;
```

Defined in: [embedding/adapters.ts:17](https://github.com/AgentiX-E/entity-resolver/blob/6664b184a600a734557bc9692e5e093d8ad736e5/packages/entity-resolver/src/embedding/adapters.ts#L17)

##### buildRequest

```ts
readonly buildRequest: EmbedRequestBuilder;
```

Defined in: [embedding/adapters.ts:18](https://github.com/AgentiX-E/entity-resolver/blob/6664b184a600a734557bc9692e5e093d8ad736e5/packages/entity-resolver/src/embedding/adapters.ts#L18)

##### parseResponse

```ts
readonly parseResponse: EmbedResponseParser;
```

Defined in: [embedding/adapters.ts:19](https://github.com/AgentiX-E/entity-resolver/blob/6664b184a600a734557bc9692e5e093d8ad736e5/packages/entity-resolver/src/embedding/adapters.ts#L19)

##### maxBatchSize?

```ts
readonly maxBatchSize?: number;
```

Defined in: [embedding/adapters.ts:20](https://github.com/AgentiX-E/entity-resolver/blob/6664b184a600a734557bc9692e5e093d8ad736e5/packages/entity-resolver/src/embedding/adapters.ts#L20)

##### timeoutMs?

```ts
readonly timeoutMs?: number;
```

Defined in: [embedding/adapters.ts:21](https://github.com/AgentiX-E/entity-resolver/blob/6664b184a600a734557bc9692e5e093d8ad736e5/packages/entity-resolver/src/embedding/adapters.ts#L21)

##### maxInputChars?

```ts
readonly maxInputChars?: number;
```

Defined in: [embedding/adapters.ts:29](https://github.com/AgentiX-E/entity-resolver/blob/6664b184a600a734557bc9692e5e093d8ad736e5/packages/entity-resolver/src/embedding/adapters.ts#L29)

Maximum characters per input text when the endpoint enforces an input
ceiling. Over-long texts are truncated to this many characters before the
request: the local ONNX encoder truncates at its own 512-token context,
while an API rejects the whole batch when one text exceeds its limit.
Default: no truncation.

##### onUsage?

```ts
readonly onUsage?: (usage) => void;
```

Defined in: [embedding/adapters.ts:35](https://github.com/AgentiX-E/entity-resolver/blob/6664b184a600a734557bc9692e5e093d8ad736e5/packages/entity-resolver/src/embedding/adapters.ts#L35)

Called with the provider-reported token usage after each successful
embedding request. A response without a valid usage block reports nothing
rather than an invented zero.

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `usage` | `EmbeddingUsage` |

###### Returns

`void`

## Type Aliases

### BuiltinBrowserStorageBackend

```ts
type BuiltinBrowserStorageBackend = "auto" | "indexeddb" | "duckdb-wasm" | "memory";
```

Defined in: [browser/storage-resolver.ts:29](https://github.com/AgentiX-E/entity-resolver/blob/6664b184a600a734557bc9692e5e093d8ad736e5/packages/entity-resolver/src/browser/storage-resolver.ts#L29)

Built-in backends plus 'auto' for environment-based selection.

***

### BrowserStorageBackend

```ts
type BrowserStorageBackend = 
  | BuiltinBrowserStorageBackend
  | string & {
};
```

Defined in: [browser/storage-resolver.ts:32](https://github.com/AgentiX-E/entity-resolver/blob/6664b184a600a734557bc9692e5e093d8ad736e5/packages/entity-resolver/src/browser/storage-resolver.ts#L32)

Backend name: a built-in or any provider registered by the host.

## Variables

### DEFAULT\_OPFS\_DATABASE

```ts
const DEFAULT_OPFS_DATABASE: "entity-resolver.duckdb" = 'entity-resolver.duckdb';
```

Defined in: [browser/storage/duckdb-wasm-store.ts:21](https://github.com/AgentiX-E/entity-resolver/blob/6664b184a600a734557bc9692e5e093d8ad736e5/packages/entity-resolver/src/browser/storage/duckdb-wasm-store.ts#L21)

Default filename for an OPFS-backed DuckDB WASM database.

***

### DEFAULT\_INDEXEDDB\_DATABASE

```ts
const DEFAULT_INDEXEDDB_DATABASE: "entity-resolver" = 'entity-resolver';
```

Defined in: [browser/storage/indexeddb-store.ts:21](https://github.com/AgentiX-E/entity-resolver/blob/6664b184a600a734557bc9692e5e093d8ad736e5/packages/entity-resolver/src/browser/storage/indexeddb-store.ts#L21)

Default database name when the host does not configure one.

***

### DEFAULT\_INDEXEDDB\_STORE

```ts
const DEFAULT_INDEXEDDB_STORE: "entities" = 'entities';
```

Defined in: [browser/storage/indexeddb-store.ts:23](https://github.com/AgentiX-E/entity-resolver/blob/6664b184a600a734557bc9692e5e093d8ad736e5/packages/entity-resolver/src/browser/storage/indexeddb-store.ts#L23)

Default object store name when the host does not configure one.

## Functions

### createBrowserStorageRegistry()

```ts
function createBrowserStorageRegistry(): StorageRegistry;
```

Defined in: [browser/storage-resolver.ts:105](https://github.com/AgentiX-E/entity-resolver/blob/6664b184a600a734557bc9692e5e093d8ad736e5/packages/entity-resolver/src/browser/storage-resolver.ts#L105)

Create a fresh registry containing the built-in browser providers.

#### Returns

`StorageRegistry`

***

### resolveBrowserStorage()

```ts
function resolveBrowserStorage(options?, logger?): Promise<StorageResolution>;
```

Defined in: [browser/storage-resolver.ts:126](https://github.com/AgentiX-E/entity-resolver/blob/6664b184a600a734557bc9692e5e093d8ad736e5/packages/entity-resolver/src/browser/storage-resolver.ts#L126)

Resolve and initialize an entity store for a browser host.

Selection logic mirrors resolveStorage in the Node package: an injected
store wins, an injected provider is selected when no backend is named,
`'auto'` selects `indexeddb` (durable across reloads), and creation failures
fall back to memory with `degraded: true`.

#### Parameters

| Parameter | Type | Default value |
| ------ | ------ | ------ |
| `options?` | [`BrowserStorageResolverOptions`](#browserstorageresolveroptions) | `{}` |
| `logger?` | `ILogger` | `NoopLogger` |

#### Returns

`Promise`\<`StorageResolution`\>
