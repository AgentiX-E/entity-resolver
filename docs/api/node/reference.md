## Classes

### NodeDuckDBBackend

Defined in: [node/duckdb-backend.ts:37](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/node/duckdb-backend.ts#L37)

#### Implements

- `ISqlBackend`

#### Constructors

##### Constructor

```ts
new NodeDuckDBBackend(connectionString?): NodeDuckDBBackend;
```

Defined in: [node/duckdb-backend.ts:43](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/node/duckdb-backend.ts#L43)

###### Parameters

| Parameter | Type | Default value |
| ------ | ------ | ------ |
| `connectionString?` | `string` | `':memory:'` |

###### Returns

[`NodeDuckDBBackend`](#nodeduckdbbackend)

#### Methods

##### query()

```ts
query(sql): Promise<SqlRow[]>;
```

Defined in: [node/duckdb-backend.ts:63](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/node/duckdb-backend.ts#L63)

Execute a SQL query and return rows.

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `sql` | `string` |

###### Returns

`Promise`\<`SqlRow`[]\>

###### Implementation of

`ISqlBackend.query`

##### exec()

```ts
exec(sql): Promise<void>;
```

Defined in: [node/duckdb-backend.ts:69](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/node/duckdb-backend.ts#L69)

Execute a raw SQL statement (DDL, INSERT, etc.) without returning rows.

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `sql` | `string` |

###### Returns

`Promise`\<`void`\>

###### Implementation of

`ISqlBackend.exec`

##### createTempTable()

```ts
createTempTable(records, config): Promise<void>;
```

Defined in: [node/duckdb-backend.ts:74](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/node/duckdb-backend.ts#L74)

Create a temporary table from an in-memory array of records.

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `records` | readonly `Record`\<`string`, `unknown`\>[] |
| `config` | `TempTableConfig` |

###### Returns

`Promise`\<`void`\>

###### Implementation of

`ISqlBackend.createTempTable`

##### streamToTable()

```ts
streamToTable(
   source, 
   config, 
   batchSize?
): Promise<void>;
```

Defined in: [node/duckdb-backend.ts:119](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/node/duckdb-backend.ts#L119)

Stream records from an AsyncIterable into a temporary table.
Materializes rows in configurable batch sizes — O(batch) memory,
not O(N). Suitable for 100K+ record datasets.

###### Parameters

| Parameter | Type | Default value | Description |
| ------ | ------ | ------ | ------ |
| `source` | `AsyncIterable`\<`Record`\<`string`, `unknown`\>\> | `undefined` | — async iterable yielding records |
| `config` | `TempTableConfig` | `undefined` | — table name and optional column definitions |
| `batchSize?` | `number` | `5000` | — number of records per INSERT batch (default: 1000) |

###### Returns

`Promise`\<`void`\>

###### Implementation of

`ISqlBackend.streamToTable`

##### rowCount()

```ts
rowCount(tableName): Promise<number>;
```

Defined in: [node/duckdb-backend.ts:163](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/node/duckdb-backend.ts#L163)

Return the number of rows in a table.

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `tableName` | `string` |

###### Returns

`Promise`\<`number`\>

###### Implementation of

`ISqlBackend.rowCount`

##### dropTempTable()

```ts
dropTempTable(name): Promise<void>;
```

Defined in: [node/duckdb-backend.ts:169](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/node/duckdb-backend.ts#L169)

Drop a temporary table.

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `name` | `string` |

###### Returns

`Promise`\<`void`\>

###### Implementation of

`ISqlBackend.dropTempTable`

##### createFunction()

```ts
createFunction(name, fn): Promise<void>;
```

Defined in: [node/duckdb-backend.ts:182](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/node/duckdb-backend.ts#L182)

Register a scalar SQL function as a DuckDB macro.

For ensemble scoring, registers three macros:
  1. token_sort_similarity — jaro_winkler on sorted word tokens
  2. dl_normalized_similarity — normalized damerau-levenshtein
  3. ensemble_similarity — max of all three signals

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `name` | `string` |
| `fn` | (...`args`) => `unknown` |

###### Returns

`Promise`\<`void`\>

###### Implementation of

`ISqlBackend.createFunction`

##### close()

```ts
close(): Promise<void>;
```

Defined in: [node/duckdb-backend.ts:235](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/node/duckdb-backend.ts#L235)

Close the backend and release all resources.

###### Returns

`Promise`\<`void`\>

###### Implementation of

`ISqlBackend.close`

***

### ApiEmbeddingProvider

Defined in: [node/embedding/api-provider.ts:14](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/node/embedding/api-provider.ts#L14)

#### Implements

- `IEmbeddingProvider`

#### Constructors

##### Constructor

```ts
new ApiEmbeddingProvider(cfg): ApiEmbeddingProvider;
```

Defined in: [node/embedding/api-provider.ts:25](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/node/embedding/api-provider.ts#L25)

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `cfg` | `ApiEmbeddingConfig` |

###### Returns

[`ApiEmbeddingProvider`](#apiembeddingprovider)

#### Properties

##### name

```ts
readonly name: string;
```

Defined in: [node/embedding/api-provider.ts:15](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/node/embedding/api-provider.ts#L15)

Unique identifier for this provider (e.g., "minilm", "bge", "vertex-ai").

###### Implementation of

`IEmbeddingProvider.name`

##### dimensions

```ts
readonly dimensions: number;
```

Defined in: [node/embedding/api-provider.ts:16](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/node/embedding/api-provider.ts#L16)

Output dimension of the embedding vectors.

###### Implementation of

`IEmbeddingProvider.dimensions`

#### Methods

##### initialize()

```ts
initialize(): Promise<void>;
```

Defined in: [node/embedding/api-provider.ts:36](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/node/embedding/api-provider.ts#L36)

One-time initialization (model loading, API key validation).

###### Returns

`Promise`\<`void`\>

###### Implementation of

`IEmbeddingProvider.initialize`

##### embed()

```ts
embed(texts): Promise<Float32Array<ArrayBufferLike>[]>;
```

Defined in: [node/embedding/api-provider.ts:41](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/node/embedding/api-provider.ts#L41)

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

Defined in: [node/embedding/api-provider.ts:53](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/node/embedding/api-provider.ts#L53)

Release resources (model unload, connection close).

###### Returns

`Promise`\<`void`\>

###### Implementation of

`IEmbeddingProvider.dispose`

***

### ModelAssetError

Defined in: [node/embedding/model-asset-transfer.ts:24](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/node/embedding/model-asset-transfer.ts#L24)

A model asset failure with a stable code and optional HTTP status.

#### Extends

- `Error`

#### Constructors

##### Constructor

```ts
new ModelAssetError(
   message, 
   code, 
   status?
): ModelAssetError;
```

Defined in: [node/embedding/model-asset-transfer.ts:25](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/node/embedding/model-asset-transfer.ts#L25)

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `message` | `string` |
| `code` | [`ModelAssetErrorCode`](#modelasseterrorcode) |
| `status?` | `number` |

###### Returns

[`ModelAssetError`](#modelasseterror)

###### Overrides

`Error.constructor`

#### Properties

##### code

```ts
readonly code: ModelAssetErrorCode;
```

Defined in: [node/embedding/model-asset-transfer.ts:27](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/node/embedding/model-asset-transfer.ts#L27)

##### status?

```ts
readonly status?: number;
```

Defined in: [node/embedding/model-asset-transfer.ts:28](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/node/embedding/model-asset-transfer.ts#L28)

***

### TransformersEmbeddingProvider

Defined in: [node/embedding/transformers-provider.ts:95](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/node/embedding/transformers-provider.ts#L95)

#### Implements

- `IEmbeddingProvider`

#### Constructors

##### Constructor

```ts
new TransformersEmbeddingProvider(config?): TransformersEmbeddingProvider;
```

Defined in: [node/embedding/transformers-provider.ts:110](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/node/embedding/transformers-provider.ts#L110)

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `config?` | [`TransformersEmbeddingsConfig`](#transformersembeddingsconfig) |

###### Returns

[`TransformersEmbeddingProvider`](#transformersembeddingprovider)

#### Properties

##### name

```ts
readonly name: string;
```

Defined in: [node/embedding/transformers-provider.ts:96](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/node/embedding/transformers-provider.ts#L96)

Unique identifier for this provider (e.g., "minilm", "bge", "vertex-ai").

###### Implementation of

`IEmbeddingProvider.name`

#### Accessors

##### dimensions

###### Get Signature

```ts
get dimensions(): number;
```

Defined in: [node/embedding/transformers-provider.ts:128](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/node/embedding/transformers-provider.ts#L128)

Output dimension of the embedding vectors.

###### Returns

`number`

###### Implementation of

`IEmbeddingProvider.dimensions`

#### Methods

##### initialize()

```ts
initialize(): Promise<void>;
```

Defined in: [node/embedding/transformers-provider.ts:134](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/node/embedding/transformers-provider.ts#L134)

One-time initialization (model loading, API key validation).

###### Returns

`Promise`\<`void`\>

###### Implementation of

`IEmbeddingProvider.initialize`

##### embed()

```ts
embed(texts): Promise<Float32Array<ArrayBufferLike>[]>;
```

Defined in: [node/embedding/transformers-provider.ts:144](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/node/embedding/transformers-provider.ts#L144)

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

Defined in: [node/embedding/transformers-provider.ts:180](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/node/embedding/transformers-provider.ts#L180)

Release resources (model unload, connection close).

###### Returns

`Promise`\<`void`\>

###### Implementation of

`IEmbeddingProvider.dispose`

***

### LLMAdapter

Defined in: [node/pipeline/llm-adapter.ts:25](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/node/pipeline/llm-adapter.ts#L25)

Standard LLM adapter — model-agnostic HTTP transport.

#### Implements

- [`ILLMAdapter`](#illmadapter)

#### Constructors

##### Constructor

```ts
new LLMAdapter(config): LLMAdapter;
```

Defined in: [node/pipeline/llm-adapter.ts:28](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/node/pipeline/llm-adapter.ts#L28)

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `config` | [`LLMModelConfig`](#llmmodelconfig) |

###### Returns

[`LLMAdapter`](#llmadapter)

#### Methods

##### review()

```ts
review(pairs): Promise<LMPairVerdict[]>;
```

Defined in: [node/pipeline/llm-adapter.ts:32](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/node/pipeline/llm-adapter.ts#L32)

Review a batch of pairs, returning binary verdicts.

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `pairs` | readonly [`LMPair`](#lmpair)[] |

###### Returns

`Promise`\<[`LMPairVerdict`](#lmpairverdict)[]\>

###### Implementation of

[`ILLMAdapter`](#illmadapter).[`review`](#review-1)

##### dispose()

```ts
dispose(): Promise<void>;
```

Defined in: [node/pipeline/llm-adapter.ts:64](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/node/pipeline/llm-adapter.ts#L64)

Release resources.

###### Returns

`Promise`\<`void`\>

###### Implementation of

[`ILLMAdapter`](#illmadapter).[`dispose`](#dispose-3)

***

### DuckDbSqlBackend

Defined in: [node/storage/duckdb-sql-backend.ts:39](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/node/storage/duckdb-sql-backend.ts#L39)

DuckDB SQL backend — embedded analytical database.

Features:
- In-memory or file-backed storage
- Automatic `__row_id__` column injection on temp tables
- Columnar execution engine (fast for analytics workloads)
- Same binary as browser DuckDB WASM (cross-platform compatibility)

#### Implements

- `ISqlBackend`

#### Constructors

##### Constructor

```ts
new DuckDbSqlBackend(config?): DuckDbSqlBackend;
```

Defined in: [node/storage/duckdb-sql-backend.ts:46](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/node/storage/duckdb-sql-backend.ts#L46)

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `config?` | [`DuckDbSqlBackendConfig`](#duckdbsqlbackendconfig) |

###### Returns

[`DuckDbSqlBackend`](#duckdbsqlbackend)

#### Methods

##### query()

```ts
query(sql, params?): Promise<SqlRow[]>;
```

Defined in: [node/storage/duckdb-sql-backend.ts:98](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/node/storage/duckdb-sql-backend.ts#L98)

Execute a query and return rows.
Supports $1, $2, ... positional parameters.

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `sql` | `string` |
| `params?` | `unknown`[] |

###### Returns

`Promise`\<`SqlRow`[]\>

###### Implementation of

`ISqlBackend.query`

##### createTempTable()

```ts
createTempTable(records, config): Promise<void>;
```

Defined in: [node/storage/duckdb-sql-backend.ts:112](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/node/storage/duckdb-sql-backend.ts#L112)

Create a temporary table from an array of records.
Automatically adds a `__row_id__` column for blocking queries.

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `records` | readonly `Record`\<`string`, `unknown`\>[] |
| `config` | `TempTableConfig` |

###### Returns

`Promise`\<`void`\>

###### Implementation of

`ISqlBackend.createTempTable`

##### dropTempTable()

```ts
dropTempTable(name): Promise<void>;
```

Defined in: [node/storage/duckdb-sql-backend.ts:154](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/node/storage/duckdb-sql-backend.ts#L154)

Drop a temporary table.

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `name` | `string` |

###### Returns

`Promise`\<`void`\>

###### Implementation of

`ISqlBackend.dropTempTable`

##### streamToTable()

```ts
streamToTable(
   source, 
   config, 
   batchSize?
): Promise<void>;
```

Defined in: [node/storage/duckdb-sql-backend.ts:163](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/node/storage/duckdb-sql-backend.ts#L163)

Stream records from an AsyncIterable into a temp table.
Batches INSERT statements to control memory — O(batch) not O(N).

###### Parameters

| Parameter | Type | Default value |
| ------ | ------ | ------ |
| `source` | `AsyncIterable`\<`Record`\<`string`, `unknown`\>\> | `undefined` |
| `config` | `TempTableConfig` | `undefined` |
| `batchSize?` | `number` | `1000` |

###### Returns

`Promise`\<`void`\>

###### Implementation of

`ISqlBackend.streamToTable`

##### rowCount()

```ts
rowCount(tableName): Promise<number>;
```

Defined in: [node/storage/duckdb-sql-backend.ts:211](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/node/storage/duckdb-sql-backend.ts#L211)

Return the number of rows in a table.

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `tableName` | `string` |

###### Returns

`Promise`\<`number`\>

###### Implementation of

`ISqlBackend.rowCount`

##### exec()

```ts
exec(sql): Promise<void>;
```

Defined in: [node/storage/duckdb-sql-backend.ts:253](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/node/storage/duckdb-sql-backend.ts#L253)

Execute a raw SQL statement.

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `sql` | `string` |

###### Returns

`Promise`\<`void`\>

###### Implementation of

`ISqlBackend.exec`

##### close()

```ts
close(): Promise<void>;
```

Defined in: [node/storage/duckdb-sql-backend.ts:266](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/node/storage/duckdb-sql-backend.ts#L266)

Close the backend and release all DuckDB resources.
All temporary tables are dropped automatically.

###### Returns

`Promise`\<`void`\>

###### Implementation of

`ISqlBackend.close`

***

### DuckDBStore

Defined in: [node/storage/duckdb-store.ts:37](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/node/storage/duckdb-store.ts#L37)

DuckDB-backed IEntityStore.
Member IDs are stored as JSON strings so the column stays VARCHAR-only and
survives round trips through engines that do not preserve array types.

#### Implements

- `IEntityStore`
- `ICloseableStore`

#### Constructors

##### Constructor

```ts
new DuckDBStore(backend): DuckDBStore;
```

Defined in: [node/storage/duckdb-store.ts:51](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/node/storage/duckdb-store.ts#L51)

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `backend` | `ISqlBackend` |

###### Returns

[`DuckDBStore`](#duckdbstore)

#### Accessors

##### degraded

###### Get Signature

```ts
get degraded(): boolean;
```

Defined in: [node/storage/duckdb-store.ts:47](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/node/storage/duckdb-store.ts#L47)

True when the engine could not be initialized and every operation is
served from the in-memory fallback. Resolvers surface this so callers do
not mistake a degraded store for a durable one.

###### Returns

`boolean`

###### Implementation of

`IEntityStore.degraded`

#### Methods

##### create()

```ts
static create(config?): Promise<DuckDBStore>;
```

Defined in: [node/storage/duckdb-store.ts:56](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/node/storage/duckdb-store.ts#L56)

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `config?` | [`DuckDBStoreConfig`](#duckdbstoreconfig) |

###### Returns

`Promise`\<[`DuckDBStore`](#duckdbstore)\>

##### getEntity()

```ts
getEntity(id): Promise<EntityRecord | null>;
```

Defined in: [node/storage/duckdb-store.ts:124](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/node/storage/duckdb-store.ts#L124)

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

Defined in: [node/storage/duckdb-store.ts:133](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/node/storage/duckdb-store.ts#L133)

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

Defined in: [node/storage/duckdb-store.ts:170](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/node/storage/duckdb-store.ts#L170)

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

Defined in: [node/storage/duckdb-store.ts:183](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/node/storage/duckdb-store.ts#L183)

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

Defined in: [node/storage/duckdb-store.ts:191](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/node/storage/duckdb-store.ts#L191)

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
applySplit(entityId, memberGroups): Promise<void>;
```

Defined in: [node/storage/duckdb-store.ts:209](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/node/storage/duckdb-store.ts#L209)

Split an entity into multiple sub-entities.
After completion: original entity is deleted,
N new entities are created with IDs `${entityId}_split_0..N-1`.

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `entityId` | `string` |
| `memberGroups` | `string`[][] |

###### Returns

`Promise`\<`void`\>

###### Implementation of

`IEntityStore.applySplit`

##### close()

```ts
close(): Promise<void>;
```

Defined in: [node/storage/duckdb-store.ts:224](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/node/storage/duckdb-store.ts#L224)

###### Returns

`Promise`\<`void`\>

###### Implementation of

`ICloseableStore.close`

***

### PgSqlBackend

Defined in: [node/storage/pg-sql-backend.ts:49](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/node/storage/pg-sql-backend.ts#L49)

PostgreSQL SQL backend.

All statements share a single pooled connection so that temp tables created by
[PgSqlBackend.createTempTable](#createtemptable-2) remain reachable; the pool bounds resource
usage and provides connection reuse across backend instances.

#### Implements

- `ISqlBackend`

#### Constructors

##### Constructor

```ts
new PgSqlBackend(config): PgSqlBackend;
```

Defined in: [node/storage/pg-sql-backend.ts:55](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/node/storage/pg-sql-backend.ts#L55)

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `config` | [`PgSqlBackendConfig`](#pgsqlbackendconfig) |

###### Returns

[`PgSqlBackend`](#pgsqlbackend)

#### Methods

##### query()

```ts
query(sql, params?): Promise<SqlRow[]>;
```

Defined in: [node/storage/pg-sql-backend.ts:83](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/node/storage/pg-sql-backend.ts#L83)

Execute a SQL query and return rows.

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `sql` | `string` |
| `params?` | `unknown`[] |

###### Returns

`Promise`\<`SqlRow`[]\>

###### Implementation of

`ISqlBackend.query`

##### createTempTable()

```ts
createTempTable(records, config): Promise<void>;
```

Defined in: [node/storage/pg-sql-backend.ts:99](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/node/storage/pg-sql-backend.ts#L99)

Create a temporary table from an in-memory array of records.

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `records` | readonly `Record`\<`string`, `unknown`\>[] |
| `config` | `TempTableConfig` |

###### Returns

`Promise`\<`void`\>

###### Implementation of

`ISqlBackend.createTempTable`

##### streamToTable()

```ts
streamToTable(
   source, 
   config, 
   batchSize?
): Promise<void>;
```

Defined in: [node/storage/pg-sql-backend.ts:139](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/node/storage/pg-sql-backend.ts#L139)

Stream records into a temp table, flushing every `batchSize` records.

`__row_id__` values are assigned from a running counter so that batches after
the first continue the sequence instead of restarting it (duplicate row ids
would silently misalign downstream join results).

###### Parameters

| Parameter | Type | Default value |
| ------ | ------ | ------ |
| `source` | `AsyncIterable`\<`Record`\<`string`, `unknown`\>\> | `undefined` |
| `config` | `TempTableConfig` | `undefined` |
| `batchSize?` | `number` | `1000` |

###### Returns

`Promise`\<`void`\>

###### Implementation of

`ISqlBackend.streamToTable`

##### rowCount()

```ts
rowCount(tableName): Promise<number>;
```

Defined in: [node/storage/pg-sql-backend.ts:202](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/node/storage/pg-sql-backend.ts#L202)

Return the number of rows in a table.

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `tableName` | `string` |

###### Returns

`Promise`\<`number`\>

###### Implementation of

`ISqlBackend.rowCount`

##### dropTempTable()

```ts
dropTempTable(name): Promise<void>;
```

Defined in: [node/storage/pg-sql-backend.ts:211](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/node/storage/pg-sql-backend.ts#L211)

Drop a temporary table.

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `name` | `string` |

###### Returns

`Promise`\<`void`\>

###### Implementation of

`ISqlBackend.dropTempTable`

##### exec()

```ts
exec(sql): Promise<void>;
```

Defined in: [node/storage/pg-sql-backend.ts:220](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/node/storage/pg-sql-backend.ts#L220)

Execute a raw SQL statement (DDL, INSERT, etc.) without returning rows.

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `sql` | `string` |

###### Returns

`Promise`\<`void`\>

###### Implementation of

`ISqlBackend.exec`

##### close()

```ts
close(): Promise<void>;
```

Defined in: [node/storage/pg-sql-backend.ts:224](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/node/storage/pg-sql-backend.ts#L224)

Close the backend and release all resources.

###### Returns

`Promise`\<`void`\>

###### Implementation of

`ISqlBackend.close`

***

### PgEntityStore

Defined in: [node/storage/pg-store.ts:197](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/node/storage/pg-store.ts#L197)

#### Implements

- `IEntityStore`
- `ICloseableStore`

#### Constructors

##### Constructor

```ts
new PgEntityStore(pool): PgEntityStore;
```

Defined in: [node/storage/pg-store.ts:200](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/node/storage/pg-store.ts#L200)

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `pool` | `Pool` |

###### Returns

[`PgEntityStore`](#pgentitystore)

#### Methods

##### create()

```ts
static create(config): Promise<PgEntityStore>;
```

Defined in: [node/storage/pg-store.ts:205](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/node/storage/pg-store.ts#L205)

Create a store from configuration. Connects with full mTLS support.

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `config` | [`PgStoreConfig`](#pgstoreconfig) |

###### Returns

`Promise`\<[`PgEntityStore`](#pgentitystore)\>

##### migrate()

```ts
migrate(): Promise<void>;
```

Defined in: [node/storage/pg-store.ts:215](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/node/storage/pg-store.ts#L215)

Run schema migration.

###### Returns

`Promise`\<`void`\>

##### getEntity()

```ts
getEntity(id): Promise<EntityRecord | null>;
```

Defined in: [node/storage/pg-store.ts:220](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/node/storage/pg-store.ts#L220)

Get an entity by its cluster ID.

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

Defined in: [node/storage/pg-store.ts:230](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/node/storage/pg-store.ts#L230)

Query neighboring entities by member overlap.

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `id` | `string` |
| `hops?` | `number` |

###### Returns

`Promise`\<`EntityRecord`[]\>

###### Implementation of

`IEntityStore.queryNeighbors`

##### upsertEntity()

```ts
upsertEntity(entity): Promise<void>;
```

Defined in: [node/storage/pg-store.ts:240](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/node/storage/pg-store.ts#L240)

Upsert an entity.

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

Defined in: [node/storage/pg-store.ts:253](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/node/storage/pg-store.ts#L253)

Delete an entity.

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

Defined in: [node/storage/pg-store.ts:258](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/node/storage/pg-store.ts#L258)

Merge two entities.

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
applySplit(entityId, memberGroups): Promise<void>;
```

Defined in: [node/storage/pg-store.ts:286](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/node/storage/pg-store.ts#L286)

Split an entity into multiple groups.

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `entityId` | `string` |
| `memberGroups` | `string`[][] |

###### Returns

`Promise`\<`void`\>

###### Implementation of

`IEntityStore.applySplit`

##### close()

```ts
close(): Promise<void>;
```

Defined in: [node/storage/pg-store.ts:307](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/node/storage/pg-store.ts#L307)

Close the connection pool gracefully.

###### Returns

`Promise`\<`void`\>

###### Implementation of

`ICloseableStore.close`

## Interfaces

### LocalEmbeddingProviderOptions

Defined in: [node/embedding/local-provider.ts:21](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/node/embedding/local-provider.ts#L21)

Options for [createLocalEmbeddingProvider](#createlocalembeddingprovider).

#### Extends

- [`DownloadEmbeddingModelOptions`](#downloadembeddingmodeloptions)

#### Properties

##### batchSize?

```ts
readonly batchSize?: number;
```

Defined in: [node/embedding/local-provider.ts:23](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/node/embedding/local-provider.ts#L23)

Texts per pipeline call forwarded to the provider.

##### loadPipeline?

```ts
readonly loadPipeline?: (modelId, options) => Promise<FeaturePipeline>;
```

Defined in: [node/embedding/local-provider.ts:25](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/node/embedding/local-provider.ts#L25)

Pipeline loader for tests / custom runtimes.

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `modelId` | `string` |
| `options` | `TransformersLoadOptions` |

###### Returns

`Promise`\<`FeaturePipeline`\>

##### cacheDir?

```ts
readonly cacheDir?: string;
```

Defined in: [node/embedding/model-downloader.ts:81](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/node/embedding/model-downloader.ts#L81)

Cache root (default: `ER_EMBEDDING_CACHE_DIR`, `$XDG_CACHE_HOME`, `~/.cache`).

###### Inherited from

[`DownloadEmbeddingModelOptions`](#downloadembeddingmodeloptions).[`cacheDir`](#cachedir-1)

##### source?

```ts
readonly source?: EmbeddingDownloadSource;
```

Defined in: [node/embedding/model-downloader.ts:83](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/node/embedding/model-downloader.ts#L83)

`github` (default) or `custom` mirror.

###### Inherited from

[`DownloadEmbeddingModelOptions`](#downloadembeddingmodeloptions).[`source`](#source-1)

##### url?

```ts
readonly url?: string;
```

Defined in: [node/embedding/model-downloader.ts:85](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/node/embedding/model-downloader.ts#L85)

Explicit archive URL; overrides the release URL.

###### Inherited from

[`DownloadEmbeddingModelOptions`](#downloadembeddingmodeloptions).[`url`](#url-2)

##### force?

```ts
readonly force?: boolean;
```

Defined in: [node/embedding/model-downloader.ts:87](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/node/embedding/model-downloader.ts#L87)

Re-download even when a verified cache exists.

###### Inherited from

[`DownloadEmbeddingModelOptions`](#downloadembeddingmodeloptions).[`force`](#force-1)

##### proxy?

```ts
readonly proxy?: ModelProxyConfig;
```

Defined in: [node/embedding/model-downloader.ts:89](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/node/embedding/model-downloader.ts#L89)

Explicit proxy; otherwise `ER_PROXY_*` / standard variables apply.

###### Inherited from

[`DownloadEmbeddingModelOptions`](#downloadembeddingmodeloptions).[`proxy`](#proxy-1)

##### onProgress?

```ts
readonly onProgress?: (received, total, bytesPerSecond) => void;
```

Defined in: [node/embedding/model-downloader.ts:91](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/node/embedding/model-downloader.ts#L91)

Progress callback in bytes.

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `received` | `number` |
| `total` | `number` \| `null` |
| `bytesPerSecond` | `number` |

###### Returns

`void`

###### Inherited from

[`DownloadEmbeddingModelOptions`](#downloadembeddingmodeloptions).[`onProgress`](#onprogress-1)

##### signal?

```ts
readonly signal?: AbortSignal;
```

Defined in: [node/embedding/model-downloader.ts:93](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/node/embedding/model-downloader.ts#L93)

Aborts an in-flight request.

###### Inherited from

[`DownloadEmbeddingModelOptions`](#downloadembeddingmodeloptions).[`signal`](#signal-1)

##### maxAttempts?

```ts
readonly maxAttempts?: number;
```

Defined in: [node/embedding/model-downloader.ts:95](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/node/embedding/model-downloader.ts#L95)

Total attempts for retryable failures (default 3).

###### Inherited from

[`DownloadEmbeddingModelOptions`](#downloadembeddingmodeloptions).[`maxAttempts`](#maxattempts-1)

##### retryDelayMs?

```ts
readonly retryDelayMs?: number;
```

Defined in: [node/embedding/model-downloader.ts:97](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/node/embedding/model-downloader.ts#L97)

Delay between attempts in milliseconds (default 1000).

###### Inherited from

[`DownloadEmbeddingModelOptions`](#downloadembeddingmodeloptions).[`retryDelayMs`](#retrydelayms-1)

##### progressIntervalMs?

```ts
readonly progressIntervalMs?: number;
```

Defined in: [node/embedding/model-downloader.ts:99](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/node/embedding/model-downloader.ts#L99)

Minimum spacing between progress callbacks (default 200 ms).

###### Inherited from

[`DownloadEmbeddingModelOptions`](#downloadembeddingmodeloptions).[`progressIntervalMs`](#progressintervalms-1)

##### env?

```ts
readonly env?: ProcessEnv;
```

Defined in: [node/embedding/model-downloader.ts:101](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/node/embedding/model-downloader.ts#L101)

Environment used for defaults (injected for tests).

###### Inherited from

[`DownloadEmbeddingModelOptions`](#downloadembeddingmodeloptions).[`env`](#env-1)

##### homeDir?

```ts
readonly homeDir?: string;
```

Defined in: [node/embedding/model-downloader.ts:103](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/node/embedding/model-downloader.ts#L103)

Home directory used for the default cache path (injected for tests).

###### Inherited from

[`DownloadEmbeddingModelOptions`](#downloadembeddingmodeloptions).[`homeDir`](#homedir-1)

##### sleep?

```ts
readonly sleep?: (ms) => Promise<void>;
```

Defined in: [node/embedding/model-downloader.ts:105](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/node/embedding/model-downloader.ts#L105)

Delay injector (tests avoid wall-clock waits).

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `ms` | `number` |

###### Returns

`Promise`\<`void`\>

###### Inherited from

[`DownloadEmbeddingModelOptions`](#downloadembeddingmodeloptions).[`sleep`](#sleep-1)

##### loadUndici?

```ts
readonly loadUndici?: () => Promise<UndiciModule>;
```

Defined in: [node/embedding/model-downloader.ts:107](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/node/embedding/model-downloader.ts#L107)

undici loader injector.

###### Returns

`Promise`\<`UndiciModule`\>

###### Inherited from

[`DownloadEmbeddingModelOptions`](#downloadembeddingmodeloptions).[`loadUndici`](#loadundici-1)

***

### LocalEmbeddingProviderHandle

Defined in: [node/embedding/local-provider.ts:29](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/node/embedding/local-provider.ts#L29)

The created provider plus the verified asset it runs on.

#### Properties

##### provider

```ts
readonly provider: TransformersEmbeddingProvider;
```

Defined in: [node/embedding/local-provider.ts:30](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/node/embedding/local-provider.ts#L30)

##### asset

```ts
readonly asset: DownloadEmbeddingModelResult;
```

Defined in: [node/embedding/local-provider.ts:31](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/node/embedding/local-provider.ts#L31)

***

### ModelProxyConfig

Defined in: [node/embedding/model-asset-transfer.ts:48](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/node/embedding/model-asset-transfer.ts#L48)

Proxy settings for downloading model assets through corporate firewalls.

Resolution priority:
  1. Explicit `proxy` argument
  2. `ER_PROXY_URL` (+ `ER_PROXY_USERNAME`, `ER_PROXY_PASSWORD`,
     `ER_PROXY_PASSWORD_FILE`)
  3. `HTTPS_PROXY` / `HTTP_PROXY` (`https_proxy` / `http_proxy`), unless the
     target host matches `NO_PROXY` / `no_proxy`
  4. No proxy

#### Properties

##### url

```ts
url: string;
```

Defined in: [node/embedding/model-asset-transfer.ts:50](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/node/embedding/model-asset-transfer.ts#L50)

Proxy URL, e.g. `http://proxy.company.com:8080`.

##### username?

```ts
username?: string;
```

Defined in: [node/embedding/model-asset-transfer.ts:52](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/node/embedding/model-asset-transfer.ts#L52)

Optional proxy username.

##### password?

```ts
password?: string;
```

Defined in: [node/embedding/model-asset-transfer.ts:54](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/node/embedding/model-asset-transfer.ts#L54)

Optional proxy password (prefer the environment or a password file).

***

### EmbeddingModelFile

Defined in: [node/embedding/model-downloader.ts:55](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/node/embedding/model-downloader.ts#L55)

One verified file inside the model directory.

#### Properties

##### path

```ts
readonly path: string;
```

Defined in: [node/embedding/model-downloader.ts:57](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/node/embedding/model-downloader.ts#L57)

Path relative to the model directory, POSIX separators.

##### sha256

```ts
readonly sha256: string;
```

Defined in: [node/embedding/model-downloader.ts:59](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/node/embedding/model-downloader.ts#L59)

Lowercase hex SHA-256 of the file.

##### size

```ts
readonly size: number;
```

Defined in: [node/embedding/model-downloader.ts:61](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/node/embedding/model-downloader.ts#L61)

Exact byte size.

***

### EmbeddingModelDescriptor

Defined in: [node/embedding/model-downloader.ts:65](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/node/embedding/model-downloader.ts#L65)

Manifest shipped inside the model archive.

#### Properties

##### schema

```ts
readonly schema: 1;
```

Defined in: [node/embedding/model-downloader.ts:66](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/node/embedding/model-downloader.ts#L66)

##### model

```ts
readonly model: {
  id: string;
  hfRevision?: string;
  exportedAt?: string;
};
```

Defined in: [node/embedding/model-downloader.ts:67](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/node/embedding/model-downloader.ts#L67)

###### id

```ts
readonly id: string;
```

###### hfRevision?

```ts
readonly hfRevision?: string;
```

###### exportedAt?

```ts
readonly exportedAt?: string;
```

##### files

```ts
readonly files: readonly EmbeddingModelFile[];
```

Defined in: [node/embedding/model-downloader.ts:72](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/node/embedding/model-downloader.ts#L72)

***

### DownloadEmbeddingModelOptions

Defined in: [node/embedding/model-downloader.ts:79](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/node/embedding/model-downloader.ts#L79)

Options for [downloadEmbeddingModel](#downloadembeddingmodel).

#### Extended by

- [`LocalEmbeddingProviderOptions`](#localembeddingprovideroptions)

#### Properties

##### cacheDir?

```ts
readonly cacheDir?: string;
```

Defined in: [node/embedding/model-downloader.ts:81](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/node/embedding/model-downloader.ts#L81)

Cache root (default: `ER_EMBEDDING_CACHE_DIR`, `$XDG_CACHE_HOME`, `~/.cache`).

##### source?

```ts
readonly source?: EmbeddingDownloadSource;
```

Defined in: [node/embedding/model-downloader.ts:83](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/node/embedding/model-downloader.ts#L83)

`github` (default) or `custom` mirror.

##### url?

```ts
readonly url?: string;
```

Defined in: [node/embedding/model-downloader.ts:85](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/node/embedding/model-downloader.ts#L85)

Explicit archive URL; overrides the release URL.

##### force?

```ts
readonly force?: boolean;
```

Defined in: [node/embedding/model-downloader.ts:87](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/node/embedding/model-downloader.ts#L87)

Re-download even when a verified cache exists.

##### proxy?

```ts
readonly proxy?: ModelProxyConfig;
```

Defined in: [node/embedding/model-downloader.ts:89](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/node/embedding/model-downloader.ts#L89)

Explicit proxy; otherwise `ER_PROXY_*` / standard variables apply.

##### onProgress?

```ts
readonly onProgress?: (received, total, bytesPerSecond) => void;
```

Defined in: [node/embedding/model-downloader.ts:91](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/node/embedding/model-downloader.ts#L91)

Progress callback in bytes.

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `received` | `number` |
| `total` | `number` \| `null` |
| `bytesPerSecond` | `number` |

###### Returns

`void`

##### signal?

```ts
readonly signal?: AbortSignal;
```

Defined in: [node/embedding/model-downloader.ts:93](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/node/embedding/model-downloader.ts#L93)

Aborts an in-flight request.

##### maxAttempts?

```ts
readonly maxAttempts?: number;
```

Defined in: [node/embedding/model-downloader.ts:95](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/node/embedding/model-downloader.ts#L95)

Total attempts for retryable failures (default 3).

##### retryDelayMs?

```ts
readonly retryDelayMs?: number;
```

Defined in: [node/embedding/model-downloader.ts:97](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/node/embedding/model-downloader.ts#L97)

Delay between attempts in milliseconds (default 1000).

##### progressIntervalMs?

```ts
readonly progressIntervalMs?: number;
```

Defined in: [node/embedding/model-downloader.ts:99](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/node/embedding/model-downloader.ts#L99)

Minimum spacing between progress callbacks (default 200 ms).

##### env?

```ts
readonly env?: ProcessEnv;
```

Defined in: [node/embedding/model-downloader.ts:101](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/node/embedding/model-downloader.ts#L101)

Environment used for defaults (injected for tests).

##### homeDir?

```ts
readonly homeDir?: string;
```

Defined in: [node/embedding/model-downloader.ts:103](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/node/embedding/model-downloader.ts#L103)

Home directory used for the default cache path (injected for tests).

##### sleep?

```ts
readonly sleep?: (ms) => Promise<void>;
```

Defined in: [node/embedding/model-downloader.ts:105](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/node/embedding/model-downloader.ts#L105)

Delay injector (tests avoid wall-clock waits).

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `ms` | `number` |

###### Returns

`Promise`\<`void`\>

##### loadUndici?

```ts
readonly loadUndici?: () => Promise<UndiciModule>;
```

Defined in: [node/embedding/model-downloader.ts:107](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/node/embedding/model-downloader.ts#L107)

undici loader injector.

###### Returns

`Promise`\<`UndiciModule`\>

***

### DownloadEmbeddingModelResult

Defined in: [node/embedding/model-downloader.ts:111](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/node/embedding/model-downloader.ts#L111)

Outcome of ensuring the embedding model is available locally.

#### Properties

##### localModelPath

```ts
readonly localModelPath: string;
```

Defined in: [node/embedding/model-downloader.ts:113](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/node/embedding/model-downloader.ts#L113)

Directory to pass as `localModelPath` to Transformers.js.

##### modelDir

```ts
readonly modelDir: string;
```

Defined in: [node/embedding/model-downloader.ts:115](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/node/embedding/model-downloader.ts#L115)

Directory of the model itself (`<cacheDir>/Xenova/bge-small-en-v1.5`).

##### modelId

```ts
readonly modelId: string;
```

Defined in: [node/embedding/model-downloader.ts:117](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/node/embedding/model-downloader.ts#L117)

Model id.

##### cached

```ts
readonly cached: boolean;
```

Defined in: [node/embedding/model-downloader.ts:119](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/node/embedding/model-downloader.ts#L119)

True when a verified cache was reused without downloading.

##### descriptor

```ts
readonly descriptor: EmbeddingModelDescriptor;
```

Defined in: [node/embedding/model-downloader.ts:121](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/node/embedding/model-downloader.ts#L121)

Verified manifest.

##### bytesDownloaded

```ts
readonly bytesDownloaded: number;
```

Defined in: [node/embedding/model-downloader.ts:123](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/node/embedding/model-downloader.ts#L123)

Bytes written by this call (0 on a cache hit).

***

### TransformersEmbeddingsConfig

Defined in: [node/embedding/transformers-provider.ts:65](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/node/embedding/transformers-provider.ts#L65)

#### Properties

##### modelId?

```ts
readonly modelId?: string;
```

Defined in: [node/embedding/transformers-provider.ts:67](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/node/embedding/transformers-provider.ts#L67)

Hugging Face model ID (default: all-MiniLM-L6-v2).

##### pooling?

```ts
readonly pooling?: "mean" | "cls";
```

Defined in: [node/embedding/transformers-provider.ts:69](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/node/embedding/transformers-provider.ts#L69)

Pooling strategy (default: mean).

##### batchSize?

```ts
readonly batchSize?: number;
```

Defined in: [node/embedding/transformers-provider.ts:78](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/node/embedding/transformers-provider.ts#L78)

Texts per pipeline call (default: 32).

Transformers.js amortises tokenisation and ONNX session overhead across a
batch, which is the difference between a benchmark run taking seconds and
minutes. A batch of one is still passed as a single string so injected
single-text pipelines keep working.

##### loadPipeline?

```ts
readonly loadPipeline?: (modelId, options) => Promise<FeaturePipeline>;
```

Defined in: [node/embedding/transformers-provider.ts:85](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/node/embedding/transformers-provider.ts#L85)

Loader for the Transformers.js feature-extraction pipeline.

Defaults to importing `@xenova/transformers` lazily. Injecting the loader
keeps the provider testable without downloading model weights.

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `modelId` | `string` |
| `options` | `TransformersLoadOptions` |

###### Returns

`Promise`\<`FeaturePipeline`\>

##### localModelPath?

```ts
readonly localModelPath?: string;
```

Defined in: [node/embedding/transformers-provider.ts:90](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/node/embedding/transformers-provider.ts#L90)

Directory holding `<org>/<model>` folders for offline loading.

##### offline?

```ts
readonly offline?: boolean;
```

Defined in: [node/embedding/transformers-provider.ts:92](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/node/embedding/transformers-provider.ts#L92)

Never fall back to remote downloads; requires `localModelPath`.

***

### DuckDBOptions

Defined in: [node/storage-resolver.ts:32](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/node/storage-resolver.ts#L32)

Options for the DuckDB backend.

#### Properties

##### path?

```ts
readonly path?: string;
```

Defined in: [node/storage-resolver.ts:33](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/node/storage-resolver.ts#L33)

***

### PgOptions

Defined in: [node/storage-resolver.ts:37](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/node/storage-resolver.ts#L37)

Options for the PostgreSQL backend.

#### Properties

##### host?

```ts
readonly host?: string;
```

Defined in: [node/storage-resolver.ts:38](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/node/storage-resolver.ts#L38)

##### port?

```ts
readonly port?: number;
```

Defined in: [node/storage-resolver.ts:39](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/node/storage-resolver.ts#L39)

##### database

```ts
readonly database: string;
```

Defined in: [node/storage-resolver.ts:40](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/node/storage-resolver.ts#L40)

##### user?

```ts
readonly user?: string;
```

Defined in: [node/storage-resolver.ts:41](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/node/storage-resolver.ts#L41)

##### password?

```ts
readonly password?: string;
```

Defined in: [node/storage-resolver.ts:42](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/node/storage-resolver.ts#L42)

##### tls?

```ts
readonly tls?: PgTlsConfig;
```

Defined in: [node/storage-resolver.ts:43](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/node/storage-resolver.ts#L43)

##### poolSize?

```ts
readonly poolSize?: number;
```

Defined in: [node/storage-resolver.ts:44](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/node/storage-resolver.ts#L44)

##### connectTimeoutMs?

```ts
readonly connectTimeoutMs?: number;
```

Defined in: [node/storage-resolver.ts:46](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/node/storage-resolver.ts#L46)

TCP connect budget in milliseconds before falling back to memory.

***

### NodeStorageConfig

Defined in: [node/storage-resolver.ts:50](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/node/storage-resolver.ts#L50)

Configuration understood by the built-in Node providers.

#### Properties

##### duckdbPath?

```ts
readonly duckdbPath?: string;
```

Defined in: [node/storage-resolver.ts:51](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/node/storage-resolver.ts#L51)

##### pgConfig?

```ts
readonly pgConfig?: PgOptions;
```

Defined in: [node/storage-resolver.ts:52](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/node/storage-resolver.ts#L52)

***

### StorageResolverOptions

Defined in: [node/storage-resolver.ts:56](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/node/storage-resolver.ts#L56)

Resolver configuration.

#### Properties

##### backend?

```ts
readonly backend?: StorageBackend;
```

Defined in: [node/storage-resolver.ts:61](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/node/storage-resolver.ts#L61)

Backend name. Omitted or 'auto' selects the Node environment default
(`duckdb`); `'memory'` is an explicit zero-dependency choice.

##### duckdbPath?

```ts
readonly duckdbPath?: string;
```

Defined in: [node/storage-resolver.ts:62](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/node/storage-resolver.ts#L62)

##### pgConfig?

```ts
readonly pgConfig?: PgOptions;
```

Defined in: [node/storage-resolver.ts:63](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/node/storage-resolver.ts#L63)

##### config?

```ts
readonly config?: unknown;
```

Defined in: [node/storage-resolver.ts:65](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/node/storage-resolver.ts#L65)

Provider-specific configuration; defaults to `{ duckdbPath, pgConfig }`.

##### store?

```ts
readonly store?: IEntityStore;
```

Defined in: [node/storage-resolver.ts:67](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/node/storage-resolver.ts#L67)

Inject a ready store directly; bypasses all engine initialization.

##### persistent?

```ts
readonly persistent?: boolean;
```

Defined in: [node/storage-resolver.ts:69](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/node/storage-resolver.ts#L69)

Durability hint for an injected store. Defaults to false (unproven).

##### provider?

```ts
readonly provider?: IStorageProvider<unknown>;
```

Defined in: [node/storage-resolver.ts:71](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/node/storage-resolver.ts#L71)

Inject a single provider; selected when no `backend` is named.

##### providers?

```ts
readonly providers?: readonly IStorageProvider<unknown>[];
```

Defined in: [node/storage-resolver.ts:73](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/node/storage-resolver.ts#L73)

Additional providers registered for this resolution only.

##### registry?

```ts
readonly registry?: StorageRegistry;
```

Defined in: [node/storage-resolver.ts:75](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/node/storage-resolver.ts#L75)

Host-supplied registry replacing the built-in Node registry.

##### fallbackToMemory?

```ts
readonly fallbackToMemory?: boolean;
```

Defined in: [node/storage-resolver.ts:77](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/node/storage-resolver.ts#L77)

Fall back to memory when engine initialization fails. Default: true.

***

### DuckDbSqlBackendConfig

Defined in: [node/storage/duckdb-sql-backend.ts:23](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/node/storage/duckdb-sql-backend.ts#L23)

Default configuration for DuckDB backend.

#### Properties

##### path?

```ts
readonly path?: string;
```

Defined in: [node/storage/duckdb-sql-backend.ts:25](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/node/storage/duckdb-sql-backend.ts#L25)

Database path. ':memory:' for in-memory (default).

##### extensions?

```ts
readonly extensions?: readonly string[];
```

Defined in: [node/storage/duckdb-sql-backend.ts:27](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/node/storage/duckdb-sql-backend.ts#L27)

Enable DuckDB extensions (e.g., 'fts', 'json').

***

### DuckDBStoreConfig

Defined in: [node/storage/duckdb-store.ts:17](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/node/storage/duckdb-store.ts#L17)

#### Properties

##### path?

```ts
readonly path?: string;
```

Defined in: [node/storage/duckdb-store.ts:18](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/node/storage/duckdb-store.ts#L18)

***

### PgSqlBackendConfig

Defined in: [node/storage/pg-sql-backend.ts:28](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/node/storage/pg-sql-backend.ts#L28)

PostgreSQL connection configuration.

#### Properties

##### pool

```ts
readonly pool: PoolConfig;
```

Defined in: [node/storage/pg-sql-backend.ts:30](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/node/storage/pg-sql-backend.ts#L30)

PostgreSQL connection pool config.

***

### PgTlsConfig

Defined in: [node/storage/pg-store.ts:14](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/node/storage/pg-store.ts#L14)

mTLS configuration — all paths in PEM format.

#### Properties

##### ca?

```ts
readonly ca?: string;
```

Defined in: [node/storage/pg-store.ts:16](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/node/storage/pg-store.ts#L16)

Path to CA certificate (PEM).

##### cert?

```ts
readonly cert?: string;
```

Defined in: [node/storage/pg-store.ts:18](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/node/storage/pg-store.ts#L18)

Path to client certificate for mutual TLS (PEM).

##### key?

```ts
readonly key?: string;
```

Defined in: [node/storage/pg-store.ts:20](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/node/storage/pg-store.ts#L20)

Path to client private key for mutual TLS (PEM).

##### servername?

```ts
readonly servername?: string;
```

Defined in: [node/storage/pg-store.ts:22](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/node/storage/pg-store.ts#L22)

Server Name Indication override.

##### rejectUnauthorized?

```ts
readonly rejectUnauthorized?: boolean;
```

Defined in: [node/storage/pg-store.ts:24](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/node/storage/pg-store.ts#L24)

Reject unauthorized certificates (default: true).

***

### PgStoreConfig

Defined in: [node/storage/pg-store.ts:28](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/node/storage/pg-store.ts#L28)

PostgreSQL connection configuration.

#### Properties

##### host?

```ts
readonly host?: string;
```

Defined in: [node/storage/pg-store.ts:29](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/node/storage/pg-store.ts#L29)

##### port?

```ts
readonly port?: number;
```

Defined in: [node/storage/pg-store.ts:30](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/node/storage/pg-store.ts#L30)

##### database

```ts
readonly database: string;
```

Defined in: [node/storage/pg-store.ts:31](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/node/storage/pg-store.ts#L31)

##### user?

```ts
readonly user?: string;
```

Defined in: [node/storage/pg-store.ts:32](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/node/storage/pg-store.ts#L32)

##### password?

```ts
readonly password?: string;
```

Defined in: [node/storage/pg-store.ts:33](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/node/storage/pg-store.ts#L33)

##### tls?

```ts
readonly tls?: PgTlsConfig;
```

Defined in: [node/storage/pg-store.ts:34](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/node/storage/pg-store.ts#L34)

##### poolSize?

```ts
readonly poolSize?: number;
```

Defined in: [node/storage/pg-store.ts:35](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/node/storage/pg-store.ts#L35)

##### connectTimeoutMs?

```ts
readonly connectTimeoutMs?: number;
```

Defined in: [node/storage/pg-store.ts:37](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/node/storage/pg-store.ts#L37)

TCP connect budget in milliseconds. Default: [DEFAULT\_CONNECT\_TIMEOUT\_MS](#default-connect-timeout-ms).

##### \_schema?

```ts
readonly _schema?: string;
```

Defined in: [node/storage/pg-store.ts:39](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/node/storage/pg-store.ts#L39)

Schema name for ER tables. Default: 'public'.

***

### LMPair

Defined in: [pipeline/llm-adapter.ts:13](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pipeline/llm-adapter.ts#L13)

A pair submitted for LLM review.

#### Properties

##### leftId

```ts
readonly leftId: number;
```

Defined in: [pipeline/llm-adapter.ts:14](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pipeline/llm-adapter.ts#L14)

##### rightId

```ts
readonly rightId: number;
```

Defined in: [pipeline/llm-adapter.ts:15](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pipeline/llm-adapter.ts#L15)

##### leftText

```ts
readonly leftText: string;
```

Defined in: [pipeline/llm-adapter.ts:16](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pipeline/llm-adapter.ts#L16)

##### rightText

```ts
readonly rightText: string;
```

Defined in: [pipeline/llm-adapter.ts:17](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pipeline/llm-adapter.ts#L17)

***

### LMPairVerdict

Defined in: [pipeline/llm-adapter.ts:21](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pipeline/llm-adapter.ts#L21)

Binary verdict from an LLM review.

#### Properties

##### leftId

```ts
readonly leftId: number;
```

Defined in: [pipeline/llm-adapter.ts:22](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pipeline/llm-adapter.ts#L22)

##### rightId

```ts
readonly rightId: number;
```

Defined in: [pipeline/llm-adapter.ts:23](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pipeline/llm-adapter.ts#L23)

##### verdict

```ts
readonly verdict: "match" | "deny";
```

Defined in: [pipeline/llm-adapter.ts:24](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pipeline/llm-adapter.ts#L24)

***

### LLMModelConfig

Defined in: [pipeline/llm-adapter.ts:34](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pipeline/llm-adapter.ts#L34)

Complete LLM model configuration.

#### Properties

##### name

```ts
readonly name: string;
```

Defined in: [pipeline/llm-adapter.ts:36](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pipeline/llm-adapter.ts#L36)

Human-readable model name (e.g., "deepseek-v4-flash").

##### endpoint

```ts
readonly endpoint: string;
```

Defined in: [pipeline/llm-adapter.ts:38](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pipeline/llm-adapter.ts#L38)

API endpoint URL.

##### model

```ts
readonly model: string;
```

Defined in: [pipeline/llm-adapter.ts:40](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pipeline/llm-adapter.ts#L40)

Model identifier passed to the API.

##### headers

```ts
readonly headers: Record<string, string>;
```

Defined in: [pipeline/llm-adapter.ts:42](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pipeline/llm-adapter.ts#L42)

HTTP headers (Authorization, Content-Type).

##### maxTokens

```ts
readonly maxTokens: number;
```

Defined in: [pipeline/llm-adapter.ts:44](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pipeline/llm-adapter.ts#L44)

Maximum token budget per API call.

##### temperature

```ts
readonly temperature: number;
```

Defined in: [pipeline/llm-adapter.ts:46](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pipeline/llm-adapter.ts#L46)

Sampling temperature (0 = deterministic).

##### batchSize

```ts
readonly batchSize: number;
```

Defined in: [pipeline/llm-adapter.ts:48](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pipeline/llm-adapter.ts#L48)

Pairs per API call.

##### timeoutMs

```ts
readonly timeoutMs: number;
```

Defined in: [pipeline/llm-adapter.ts:50](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pipeline/llm-adapter.ts#L50)

Timeout per API call in ms.

##### buildPrompt

```ts
readonly buildPrompt: LMPromptBuilder;
```

Defined in: [pipeline/llm-adapter.ts:52](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pipeline/llm-adapter.ts#L52)

Builds the prompt from pairs. Injected, not baked in.

##### parseResponse

```ts
readonly parseResponse: LMParseResponse;
```

Defined in: [pipeline/llm-adapter.ts:54](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pipeline/llm-adapter.ts#L54)

Parses the API response into verdicts. Injected, not baked in.

***

### ILLMAdapter

Defined in: [pipeline/llm-adapter.ts:58](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pipeline/llm-adapter.ts#L58)

Standard LLM adapter — model-agnostic HTTP transport.

#### Methods

##### review()

```ts
review(pairs): Promise<LMPairVerdict[]>;
```

Defined in: [pipeline/llm-adapter.ts:60](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pipeline/llm-adapter.ts#L60)

Review a batch of pairs, returning binary verdicts.

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `pairs` | readonly [`LMPair`](#lmpair)[] |

###### Returns

`Promise`\<[`LMPairVerdict`](#lmpairverdict)[]\>

##### dispose()

```ts
dispose(): Promise<void>;
```

Defined in: [pipeline/llm-adapter.ts:62](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pipeline/llm-adapter.ts#L62)

Release resources.

###### Returns

`Promise`\<`void`\>

## Type Aliases

### ModelAssetErrorCode

```ts
type ModelAssetErrorCode = 
  | "configuration"
  | "network"
  | "http"
  | "incomplete"
  | "checksum"
  | "extract"
  | "integrity";
```

Defined in: [node/embedding/model-asset-transfer.ts:20](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/node/embedding/model-asset-transfer.ts#L20)

Machine-readable failure class for a model asset operation.

***

### EmbeddingDownloadSource

```ts
type EmbeddingDownloadSource = "github" | "custom";
```

Defined in: [node/embedding/model-downloader.ts:76](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/node/embedding/model-downloader.ts#L76)

Where the archive comes from.

***

### BuiltinStorageBackend

```ts
type BuiltinStorageBackend = "auto" | "duckdb" | "postgres" | "memory";
```

Defined in: [node/storage-resolver.ts:26](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/node/storage-resolver.ts#L26)

Built-in backends plus 'auto' for environment-based selection.

***

### StorageBackend

```ts
type StorageBackend = 
  | BuiltinStorageBackend
  | string & {
};
```

Defined in: [node/storage-resolver.ts:29](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/node/storage-resolver.ts#L29)

Backend name: a built-in or any provider registered by the host.

***

### ResolvedStorage

```ts
type ResolvedStorage = StorageResolution;
```

Defined in: [node/storage-resolver.ts:81](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/node/storage-resolver.ts#L81)

Resolved storage with metadata about the active backend.

## Variables

### EMBEDDING\_MODEL\_ID

```ts
const EMBEDDING_MODEL_ID: "Xenova/bge-small-en-v1.5" = 'Xenova/bge-small-en-v1.5';
```

Defined in: [node/embedding/model-downloader.ts:38](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/node/embedding/model-downloader.ts#L38)

Model id used by Transformers.js and by every benchmark embedding run.

***

### EMBEDDING\_MODEL\_DIMENSIONS

```ts
const EMBEDDING_MODEL_DIMENSIONS: 384 = 384;
```

Defined in: [node/embedding/model-downloader.ts:40](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/node/embedding/model-downloader.ts#L40)

Output width of the released encoder.

***

### EMBEDDING\_RELEASE\_REPO

```ts
const EMBEDDING_RELEASE_REPO: "AgentiX-E/entity-resolver" = 'AgentiX-E/entity-resolver';
```

Defined in: [node/embedding/model-downloader.ts:42](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/node/embedding/model-downloader.ts#L42)

Repository hosting the release assets.

***

### EMBEDDING\_RELEASE\_TAG

```ts
const EMBEDDING_RELEASE_TAG: "embedding-latest" = 'embedding-latest';
```

Defined in: [node/embedding/model-downloader.ts:44](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/node/embedding/model-downloader.ts#L44)

Rolling release tag updated by the model release workflow.

***

### EMBEDDING\_RELEASE\_ASSET

```ts
const EMBEDDING_RELEASE_ASSET: "entity-resolver-embed-bge-small-en-v1.5.zip" = 'entity-resolver-embed-bge-small-en-v1.5.zip';
```

Defined in: [node/embedding/model-downloader.ts:46](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/node/embedding/model-downloader.ts#L46)

Archive asset name inside the release.

***

### EMBEDDING\_DESCRIPTOR\_FILE

```ts
const EMBEDDING_DESCRIPTOR_FILE: "model-descriptor.json" = 'model-descriptor.json';
```

Defined in: [node/embedding/model-downloader.ts:48](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/node/embedding/model-downloader.ts#L48)

Manifest file inside the extracted model directory.

***

### EMBEDDING\_INTEGRITY\_FILE

```ts
const EMBEDDING_INTEGRITY_FILE: ".verified.json" = '.verified.json';
```

Defined in: [node/embedding/model-downloader.ts:50](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/node/embedding/model-downloader.ts#L50)

Integrity sidecar written after a verified download.

***

### DEFAULT\_CONNECT\_TIMEOUT\_MS

```ts
const DEFAULT_CONNECT_TIMEOUT_MS: 5000 = 5_000;
```

Defined in: [node/storage/pg-store.ts:49](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/node/storage/pg-store.ts#L49)

Budget for establishing a single pool connection.

`pg` defaults this to `0` (wait forever), which means a blackholed host —
a firewall DROP rather than a RST — keeps the caller blocked for the whole
kernel SYN-retry cycle (130 s on Linux). Startup must fail fast instead.

***

### ER\_SCHEMA\_SQL

```ts
const ER_SCHEMA_SQL: "\nCREATE TABLE IF NOT EXISTS er_entities (\n  cluster_id   TEXT PRIMARY KEY,\n  member_ids   INTEGER[] NOT NULL DEFAULT '{}',\n  cohesion     DOUBLE PRECISION DEFAULT 0,\n  created_at   TIMESTAMPTZ DEFAULT NOW(),\n  updated_at   TIMESTAMPTZ DEFAULT NOW()\n);\n\nCREATE INDEX IF NOT EXISTS idx_er_entities_updated\n  ON er_entities (updated_at DESC);\n";
```

Defined in: [node/storage/pg-store.ts:62](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/node/storage/pg-store.ts#L62)

## Functions

### createLocalEmbeddingProvider()

```ts
function createLocalEmbeddingProvider(options?): Promise<LocalEmbeddingProviderHandle>;
```

Defined in: [node/embedding/local-provider.ts:40](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/node/embedding/local-provider.ts#L40)

Ensure the released embedding model is cached and return an offline provider.

The asset is verified before the provider is built, so the provider can
never point at a partial download.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `options?` | [`LocalEmbeddingProviderOptions`](#localembeddingprovideroptions) |

#### Returns

`Promise`\<[`LocalEmbeddingProviderHandle`](#localembeddingproviderhandle)\>

***

### defaultEmbeddingCacheDir()

```ts
function defaultEmbeddingCacheDir(env?, homeDir?): string;
```

Defined in: [node/embedding/model-downloader.ts:127](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/node/embedding/model-downloader.ts#L127)

Default cache root, honouring `ER_EMBEDDING_CACHE_DIR` and XDG.

#### Parameters

| Parameter | Type | Default value |
| ------ | ------ | ------ |
| `env?` | `ProcessEnv` | `process.env` |
| `homeDir?` | `string` | `...` |

#### Returns

`string`

***

### embeddingReleaseUrl()

```ts
function embeddingReleaseUrl(tag?, asset?): string;
```

Defined in: [node/embedding/model-downloader.ts:139](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/node/embedding/model-downloader.ts#L139)

Release URL of the rolling embedding model asset.

#### Parameters

| Parameter | Type | Default value |
| ------ | ------ | ------ |
| `tag?` | `string` | `EMBEDDING_RELEASE_TAG` |
| `asset?` | `string` | `EMBEDDING_RELEASE_ASSET` |

#### Returns

`string`

***

### resolveEmbeddingDownloadUrl()

```ts
function resolveEmbeddingDownloadUrl(options?): string;
```

Defined in: [node/embedding/model-downloader.ts:163](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/node/embedding/model-downloader.ts#L163)

Resolve the archive URL from options and environment.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `options?` | `Pick`\<[`DownloadEmbeddingModelOptions`](#downloadembeddingmodeloptions), `"source"` \| `"url"` \| `"env"`\> |

#### Returns

`string`

***

### parseEmbeddingModelDescriptor()

```ts
function parseEmbeddingModelDescriptor(input, expectedModelId?): EmbeddingModelDescriptor;
```

Defined in: [node/embedding/model-downloader.ts:231](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/node/embedding/model-downloader.ts#L231)

Parse and strictly validate a descriptor.

Rejects unknown schemas, mismatched model ids, duplicate or unsafe paths,
missing digests and non-integer sizes: a malformed manifest must fail
closed rather than verify nothing.

#### Parameters

| Parameter | Type | Default value |
| ------ | ------ | ------ |
| `input` | `unknown` | `undefined` |
| `expectedModelId?` | `string` | `EMBEDDING_MODEL_ID` |

#### Returns

[`EmbeddingModelDescriptor`](#embeddingmodeldescriptor)

***

### verifyEmbeddingModelDirectory()

```ts
function verifyEmbeddingModelDirectory(modelDir, descriptor): Promise<void>;
```

Defined in: [node/embedding/model-downloader.ts:311](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/node/embedding/model-downloader.ts#L311)

Verify every file of a model directory against its descriptor.

Throws `ModelAssetError('integrity')` on a missing file, size mismatch or
SHA-256 mismatch. Used both before publishing a download into the cache and
when a sidecar is stale.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `modelDir` | `string` |
| `descriptor` | [`EmbeddingModelDescriptor`](#embeddingmodeldescriptor) |

#### Returns

`Promise`\<`void`\>

***

### inspectEmbeddingModel()

```ts
function inspectEmbeddingModel(cacheDir): Promise<EmbeddingModelDescriptor | null>;
```

Defined in: [node/embedding/model-downloader.ts:362](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/node/embedding/model-downloader.ts#L362)

Return the cached descriptor when the model directory is intact.

Fast path: descriptor parses, the sidecar digest matches and every file's
size and mtime match its recorded stamp. Otherwise the files are re-hashed
and the sidecar repaired; any failure returns null so the caller re-downloads.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `cacheDir` | `string` |

#### Returns

`Promise`\<[`EmbeddingModelDescriptor`](#embeddingmodeldescriptor) \| `null`\>

***

### downloadEmbeddingModel()

```ts
function downloadEmbeddingModel(options?): Promise<DownloadEmbeddingModelResult>;
```

Defined in: [node/embedding/model-downloader.ts:420](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/node/embedding/model-downloader.ts#L420)

Ensure the embedding model is present and verified locally.

Returns a cache hit without network access when the descriptor and
integrity sidecar match. Otherwise downloads the archive from GitHub
Releases (or a custom mirror), extracts into a work directory, verifies
every file against the embedded manifest and only then moves the model
directory into place, so a failed download never leaves a half-installed
model that looks like a cache hit.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `options?` | [`DownloadEmbeddingModelOptions`](#downloadembeddingmodeloptions) |

#### Returns

`Promise`\<[`DownloadEmbeddingModelResult`](#downloadembeddingmodelresult)\>

***

### createNodeStorageRegistry()

```ts
function createNodeStorageRegistry(): StorageRegistry;
```

Defined in: [node/storage-resolver.ts:125](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/node/storage-resolver.ts#L125)

Create a fresh registry containing the built-in Node providers.

#### Returns

`StorageRegistry`

***

### resolveStorage()

```ts
function resolveStorage(options?, logger?): Promise<StorageResolution>;
```

Defined in: [node/storage-resolver.ts:153](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/node/storage-resolver.ts#L153)

Resolve and initialize the appropriate storage backend.

Selection logic:
- injected `store` → returned as-is
- injected `provider` → selected when no backend is named
- `'auto'` (default) → `duckdb` (embedded engine); memory fallback on failure
- `'memory'` → MemoryEntityStore (pure JS Map)
- `'duckdb'` → DuckDBStore (embedded database)
- `'postgres'` → PgEntityStore (PostgreSQL with mTLS)
- any other name → a provider registered via `providers`/`registry`

The returned `degraded` and `persistent` flags always describe the store
that is actually serving, never just the requested engine.

#### Parameters

| Parameter | Type | Default value |
| ------ | ------ | ------ |
| `options?` | [`StorageResolverOptions`](#storageresolveroptions) | `{}` |
| `logger?` | `ILogger` | `NoopLogger` |

#### Returns

`Promise`\<`StorageResolution`\>

***

### buildPoolConfig()

```ts
function buildPoolConfig(config, logger?): PoolConfig;
```

Defined in: [node/storage/pg-store.ts:88](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/node/storage/pg-store.ts#L88)

Build a pg PoolConfig from our config with mTLS support.
This is a pure function — testable without a real database.

#### Parameters

| Parameter | Type | Default value |
| ------ | ------ | ------ |
| `config` | [`PgStoreConfig`](#pgstoreconfig) | `undefined` |
| `logger?` | `ILogger` | `NoopLogger` |

#### Returns

`PoolConfig`

***

### simpleMatchPrompt()

```ts
function simpleMatchPrompt(): LMPromptBuilder;
```

Defined in: [pipeline/llm-adapter.ts:72](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pipeline/llm-adapter.ts#L72)

Creates a prompt builder that requests MATCH/NO_MATCH per pair.
This format works with DeepSeek, GLM-4, GPT-4o-mini, and most
instruction-tuned models when prompted correctly.

#### Returns

`LMPromptBuilder`

***

### fewShotMatchPrompt()

```ts
function fewShotMatchPrompt(): LMPromptBuilder;
```

Defined in: [pipeline/llm-adapter.ts:88](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pipeline/llm-adapter.ts#L88)

Creates a few-shot prompt builder — shows expected output format
before asking for real verdicts. Better for models that tend to
produce verbose output (GLM-4 family).

#### Returns

`LMPromptBuilder`

***

### standardMatchParser()

```ts
function standardMatchParser(): LMParseResponse;
```

Defined in: [pipeline/llm-adapter.ts:107](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pipeline/llm-adapter.ts#L107)

Standard response parser: matches "N. MATCH" / "N. NO_MATCH" patterns.
Works with both simple and few-shot prompt formats.

#### Returns

`LMParseResponse`

***

### deepSeekV4FlashConfig()

```ts
function deepSeekV4FlashConfig(apiKey): LLMModelConfig;
```

Defined in: [pipeline/llm-adapter.ts:132](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pipeline/llm-adapter.ts#L132)

DeepSeek v4 Flash — best general-purpose, strict format adherence.
Uses simple prompt (no few-shot needed — DeepSeek follows instructions).

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `apiKey` | `string` |

#### Returns

[`LLMModelConfig`](#llmmodelconfig)

***

### glm4Config()

```ts
function glm4Config(apiKey): LLMModelConfig;
```

Defined in: [pipeline/llm-adapter.ts:154](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pipeline/llm-adapter.ts#L154)

Zhipu GLM-4 — needs few-shot prompting to adhere to format.
Standard GLM-4 is better than flash for product matching.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `apiKey` | `string` |

#### Returns

[`LLMModelConfig`](#llmmodelconfig)

***

### glm4FlashConfig()

```ts
function glm4FlashConfig(apiKey): LLMModelConfig;
```

Defined in: [pipeline/llm-adapter.ts:175](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pipeline/llm-adapter.ts#L175)

Zhipu GLM-4 Flash — fast/cheap, needs few-shot.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `apiKey` | `string` |

#### Returns

[`LLMModelConfig`](#llmmodelconfig)
