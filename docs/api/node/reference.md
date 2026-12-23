## Classes

### NodeDuckDBBackend

Defined in: [node/duckdb-backend.ts:37](https://github.com/AgentiX-E/entity-resolver/blob/409d7ac8567b34f33173744b9f77b38e1aae6c3c/packages/entity-resolver/src/node/duckdb-backend.ts#L37)

#### Implements

- `ISqlBackend`

#### Constructors

##### Constructor

```ts
new NodeDuckDBBackend(connectionString?): NodeDuckDBBackend;
```

Defined in: [node/duckdb-backend.ts:43](https://github.com/AgentiX-E/entity-resolver/blob/409d7ac8567b34f33173744b9f77b38e1aae6c3c/packages/entity-resolver/src/node/duckdb-backend.ts#L43)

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

Defined in: [node/duckdb-backend.ts:63](https://github.com/AgentiX-E/entity-resolver/blob/409d7ac8567b34f33173744b9f77b38e1aae6c3c/packages/entity-resolver/src/node/duckdb-backend.ts#L63)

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

Defined in: [node/duckdb-backend.ts:69](https://github.com/AgentiX-E/entity-resolver/blob/409d7ac8567b34f33173744b9f77b38e1aae6c3c/packages/entity-resolver/src/node/duckdb-backend.ts#L69)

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

Defined in: [node/duckdb-backend.ts:74](https://github.com/AgentiX-E/entity-resolver/blob/409d7ac8567b34f33173744b9f77b38e1aae6c3c/packages/entity-resolver/src/node/duckdb-backend.ts#L74)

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

Defined in: [node/duckdb-backend.ts:119](https://github.com/AgentiX-E/entity-resolver/blob/409d7ac8567b34f33173744b9f77b38e1aae6c3c/packages/entity-resolver/src/node/duckdb-backend.ts#L119)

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

Defined in: [node/duckdb-backend.ts:163](https://github.com/AgentiX-E/entity-resolver/blob/409d7ac8567b34f33173744b9f77b38e1aae6c3c/packages/entity-resolver/src/node/duckdb-backend.ts#L163)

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

Defined in: [node/duckdb-backend.ts:169](https://github.com/AgentiX-E/entity-resolver/blob/409d7ac8567b34f33173744b9f77b38e1aae6c3c/packages/entity-resolver/src/node/duckdb-backend.ts#L169)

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

Defined in: [node/duckdb-backend.ts:182](https://github.com/AgentiX-E/entity-resolver/blob/409d7ac8567b34f33173744b9f77b38e1aae6c3c/packages/entity-resolver/src/node/duckdb-backend.ts#L182)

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

Defined in: [node/duckdb-backend.ts:235](https://github.com/AgentiX-E/entity-resolver/blob/409d7ac8567b34f33173744b9f77b38e1aae6c3c/packages/entity-resolver/src/node/duckdb-backend.ts#L235)

Close the backend and release all resources.

###### Returns

`Promise`\<`void`\>

###### Implementation of

`ISqlBackend.close`

***

### ApiEmbeddingProvider

Defined in: [node/embedding/api-provider.ts:14](https://github.com/AgentiX-E/entity-resolver/blob/409d7ac8567b34f33173744b9f77b38e1aae6c3c/packages/entity-resolver/src/node/embedding/api-provider.ts#L14)

#### Implements

- `IEmbeddingProvider`

#### Constructors

##### Constructor

```ts
new ApiEmbeddingProvider(cfg): ApiEmbeddingProvider;
```

Defined in: [node/embedding/api-provider.ts:25](https://github.com/AgentiX-E/entity-resolver/blob/409d7ac8567b34f33173744b9f77b38e1aae6c3c/packages/entity-resolver/src/node/embedding/api-provider.ts#L25)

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

Defined in: [node/embedding/api-provider.ts:15](https://github.com/AgentiX-E/entity-resolver/blob/409d7ac8567b34f33173744b9f77b38e1aae6c3c/packages/entity-resolver/src/node/embedding/api-provider.ts#L15)

Unique identifier for this provider (e.g., "minilm", "bge", "vertex-ai").

###### Implementation of

`IEmbeddingProvider.name`

##### dimensions

```ts
readonly dimensions: number;
```

Defined in: [node/embedding/api-provider.ts:16](https://github.com/AgentiX-E/entity-resolver/blob/409d7ac8567b34f33173744b9f77b38e1aae6c3c/packages/entity-resolver/src/node/embedding/api-provider.ts#L16)

Output dimension of the embedding vectors.

###### Implementation of

`IEmbeddingProvider.dimensions`

#### Methods

##### initialize()

```ts
initialize(): Promise<void>;
```

Defined in: [node/embedding/api-provider.ts:36](https://github.com/AgentiX-E/entity-resolver/blob/409d7ac8567b34f33173744b9f77b38e1aae6c3c/packages/entity-resolver/src/node/embedding/api-provider.ts#L36)

One-time initialization (model loading, API key validation).

###### Returns

`Promise`\<`void`\>

###### Implementation of

`IEmbeddingProvider.initialize`

##### embed()

```ts
embed(texts): Promise<Float32Array<ArrayBufferLike>[]>;
```

Defined in: [node/embedding/api-provider.ts:41](https://github.com/AgentiX-E/entity-resolver/blob/409d7ac8567b34f33173744b9f77b38e1aae6c3c/packages/entity-resolver/src/node/embedding/api-provider.ts#L41)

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

Defined in: [node/embedding/api-provider.ts:53](https://github.com/AgentiX-E/entity-resolver/blob/409d7ac8567b34f33173744b9f77b38e1aae6c3c/packages/entity-resolver/src/node/embedding/api-provider.ts#L53)

Release resources (model unload, connection close).

###### Returns

`Promise`\<`void`\>

###### Implementation of

`IEmbeddingProvider.dispose`

***

### TransformersEmbeddingProvider

Defined in: [node/embedding/transformers-provider.ts:49](https://github.com/AgentiX-E/entity-resolver/blob/409d7ac8567b34f33173744b9f77b38e1aae6c3c/packages/entity-resolver/src/node/embedding/transformers-provider.ts#L49)

#### Implements

- `IEmbeddingProvider`

#### Constructors

##### Constructor

```ts
new TransformersEmbeddingProvider(config?): TransformersEmbeddingProvider;
```

Defined in: [node/embedding/transformers-provider.ts:58](https://github.com/AgentiX-E/entity-resolver/blob/409d7ac8567b34f33173744b9f77b38e1aae6c3c/packages/entity-resolver/src/node/embedding/transformers-provider.ts#L58)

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

Defined in: [node/embedding/transformers-provider.ts:50](https://github.com/AgentiX-E/entity-resolver/blob/409d7ac8567b34f33173744b9f77b38e1aae6c3c/packages/entity-resolver/src/node/embedding/transformers-provider.ts#L50)

Unique identifier for this provider (e.g., "minilm", "bge", "vertex-ai").

###### Implementation of

`IEmbeddingProvider.name`

#### Accessors

##### dimensions

###### Get Signature

```ts
get dimensions(): number;
```

Defined in: [node/embedding/transformers-provider.ts:72](https://github.com/AgentiX-E/entity-resolver/blob/409d7ac8567b34f33173744b9f77b38e1aae6c3c/packages/entity-resolver/src/node/embedding/transformers-provider.ts#L72)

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

Defined in: [node/embedding/transformers-provider.ts:78](https://github.com/AgentiX-E/entity-resolver/blob/409d7ac8567b34f33173744b9f77b38e1aae6c3c/packages/entity-resolver/src/node/embedding/transformers-provider.ts#L78)

One-time initialization (model loading, API key validation).

###### Returns

`Promise`\<`void`\>

###### Implementation of

`IEmbeddingProvider.initialize`

##### embed()

```ts
embed(texts): Promise<Float32Array<ArrayBufferLike>[]>;
```

Defined in: [node/embedding/transformers-provider.ts:84](https://github.com/AgentiX-E/entity-resolver/blob/409d7ac8567b34f33173744b9f77b38e1aae6c3c/packages/entity-resolver/src/node/embedding/transformers-provider.ts#L84)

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

Defined in: [node/embedding/transformers-provider.ts:100](https://github.com/AgentiX-E/entity-resolver/blob/409d7ac8567b34f33173744b9f77b38e1aae6c3c/packages/entity-resolver/src/node/embedding/transformers-provider.ts#L100)

Release resources (model unload, connection close).

###### Returns

`Promise`\<`void`\>

###### Implementation of

`IEmbeddingProvider.dispose`

***

### LLMAdapter

Defined in: [node/pipeline/llm-adapter.ts:25](https://github.com/AgentiX-E/entity-resolver/blob/409d7ac8567b34f33173744b9f77b38e1aae6c3c/packages/entity-resolver/src/node/pipeline/llm-adapter.ts#L25)

Standard LLM adapter — model-agnostic HTTP transport.

#### Implements

- [`ILLMAdapter`](#illmadapter)

#### Constructors

##### Constructor

```ts
new LLMAdapter(config): LLMAdapter;
```

Defined in: [node/pipeline/llm-adapter.ts:28](https://github.com/AgentiX-E/entity-resolver/blob/409d7ac8567b34f33173744b9f77b38e1aae6c3c/packages/entity-resolver/src/node/pipeline/llm-adapter.ts#L28)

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

Defined in: [node/pipeline/llm-adapter.ts:32](https://github.com/AgentiX-E/entity-resolver/blob/409d7ac8567b34f33173744b9f77b38e1aae6c3c/packages/entity-resolver/src/node/pipeline/llm-adapter.ts#L32)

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

Defined in: [node/pipeline/llm-adapter.ts:64](https://github.com/AgentiX-E/entity-resolver/blob/409d7ac8567b34f33173744b9f77b38e1aae6c3c/packages/entity-resolver/src/node/pipeline/llm-adapter.ts#L64)

Release resources.

###### Returns

`Promise`\<`void`\>

###### Implementation of

[`ILLMAdapter`](#illmadapter).[`dispose`](#dispose-3)

***

### DuckDbSqlBackend

Defined in: [node/storage/duckdb-sql-backend.ts:39](https://github.com/AgentiX-E/entity-resolver/blob/409d7ac8567b34f33173744b9f77b38e1aae6c3c/packages/entity-resolver/src/node/storage/duckdb-sql-backend.ts#L39)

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

Defined in: [node/storage/duckdb-sql-backend.ts:46](https://github.com/AgentiX-E/entity-resolver/blob/409d7ac8567b34f33173744b9f77b38e1aae6c3c/packages/entity-resolver/src/node/storage/duckdb-sql-backend.ts#L46)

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

Defined in: [node/storage/duckdb-sql-backend.ts:98](https://github.com/AgentiX-E/entity-resolver/blob/409d7ac8567b34f33173744b9f77b38e1aae6c3c/packages/entity-resolver/src/node/storage/duckdb-sql-backend.ts#L98)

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

Defined in: [node/storage/duckdb-sql-backend.ts:112](https://github.com/AgentiX-E/entity-resolver/blob/409d7ac8567b34f33173744b9f77b38e1aae6c3c/packages/entity-resolver/src/node/storage/duckdb-sql-backend.ts#L112)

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

Defined in: [node/storage/duckdb-sql-backend.ts:154](https://github.com/AgentiX-E/entity-resolver/blob/409d7ac8567b34f33173744b9f77b38e1aae6c3c/packages/entity-resolver/src/node/storage/duckdb-sql-backend.ts#L154)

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

Defined in: [node/storage/duckdb-sql-backend.ts:163](https://github.com/AgentiX-E/entity-resolver/blob/409d7ac8567b34f33173744b9f77b38e1aae6c3c/packages/entity-resolver/src/node/storage/duckdb-sql-backend.ts#L163)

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

Defined in: [node/storage/duckdb-sql-backend.ts:211](https://github.com/AgentiX-E/entity-resolver/blob/409d7ac8567b34f33173744b9f77b38e1aae6c3c/packages/entity-resolver/src/node/storage/duckdb-sql-backend.ts#L211)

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

Defined in: [node/storage/duckdb-sql-backend.ts:253](https://github.com/AgentiX-E/entity-resolver/blob/409d7ac8567b34f33173744b9f77b38e1aae6c3c/packages/entity-resolver/src/node/storage/duckdb-sql-backend.ts#L253)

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

Defined in: [node/storage/duckdb-sql-backend.ts:266](https://github.com/AgentiX-E/entity-resolver/blob/409d7ac8567b34f33173744b9f77b38e1aae6c3c/packages/entity-resolver/src/node/storage/duckdb-sql-backend.ts#L266)

Close the backend and release all DuckDB resources.
All temporary tables are dropped automatically.

###### Returns

`Promise`\<`void`\>

###### Implementation of

`ISqlBackend.close`

***

### DuckDBStore

Defined in: [node/storage/duckdb-store.ts:37](https://github.com/AgentiX-E/entity-resolver/blob/409d7ac8567b34f33173744b9f77b38e1aae6c3c/packages/entity-resolver/src/node/storage/duckdb-store.ts#L37)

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

Defined in: [node/storage/duckdb-store.ts:51](https://github.com/AgentiX-E/entity-resolver/blob/409d7ac8567b34f33173744b9f77b38e1aae6c3c/packages/entity-resolver/src/node/storage/duckdb-store.ts#L51)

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

Defined in: [node/storage/duckdb-store.ts:47](https://github.com/AgentiX-E/entity-resolver/blob/409d7ac8567b34f33173744b9f77b38e1aae6c3c/packages/entity-resolver/src/node/storage/duckdb-store.ts#L47)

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

Defined in: [node/storage/duckdb-store.ts:56](https://github.com/AgentiX-E/entity-resolver/blob/409d7ac8567b34f33173744b9f77b38e1aae6c3c/packages/entity-resolver/src/node/storage/duckdb-store.ts#L56)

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

Defined in: [node/storage/duckdb-store.ts:124](https://github.com/AgentiX-E/entity-resolver/blob/409d7ac8567b34f33173744b9f77b38e1aae6c3c/packages/entity-resolver/src/node/storage/duckdb-store.ts#L124)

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

Defined in: [node/storage/duckdb-store.ts:133](https://github.com/AgentiX-E/entity-resolver/blob/409d7ac8567b34f33173744b9f77b38e1aae6c3c/packages/entity-resolver/src/node/storage/duckdb-store.ts#L133)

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

Defined in: [node/storage/duckdb-store.ts:170](https://github.com/AgentiX-E/entity-resolver/blob/409d7ac8567b34f33173744b9f77b38e1aae6c3c/packages/entity-resolver/src/node/storage/duckdb-store.ts#L170)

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

Defined in: [node/storage/duckdb-store.ts:183](https://github.com/AgentiX-E/entity-resolver/blob/409d7ac8567b34f33173744b9f77b38e1aae6c3c/packages/entity-resolver/src/node/storage/duckdb-store.ts#L183)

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

Defined in: [node/storage/duckdb-store.ts:191](https://github.com/AgentiX-E/entity-resolver/blob/409d7ac8567b34f33173744b9f77b38e1aae6c3c/packages/entity-resolver/src/node/storage/duckdb-store.ts#L191)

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

Defined in: [node/storage/duckdb-store.ts:209](https://github.com/AgentiX-E/entity-resolver/blob/409d7ac8567b34f33173744b9f77b38e1aae6c3c/packages/entity-resolver/src/node/storage/duckdb-store.ts#L209)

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

Defined in: [node/storage/duckdb-store.ts:224](https://github.com/AgentiX-E/entity-resolver/blob/409d7ac8567b34f33173744b9f77b38e1aae6c3c/packages/entity-resolver/src/node/storage/duckdb-store.ts#L224)

###### Returns

`Promise`\<`void`\>

###### Implementation of

`ICloseableStore.close`

***

### PgSqlBackend

Defined in: [node/storage/pg-sql-backend.ts:49](https://github.com/AgentiX-E/entity-resolver/blob/409d7ac8567b34f33173744b9f77b38e1aae6c3c/packages/entity-resolver/src/node/storage/pg-sql-backend.ts#L49)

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

Defined in: [node/storage/pg-sql-backend.ts:55](https://github.com/AgentiX-E/entity-resolver/blob/409d7ac8567b34f33173744b9f77b38e1aae6c3c/packages/entity-resolver/src/node/storage/pg-sql-backend.ts#L55)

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

Defined in: [node/storage/pg-sql-backend.ts:83](https://github.com/AgentiX-E/entity-resolver/blob/409d7ac8567b34f33173744b9f77b38e1aae6c3c/packages/entity-resolver/src/node/storage/pg-sql-backend.ts#L83)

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

Defined in: [node/storage/pg-sql-backend.ts:99](https://github.com/AgentiX-E/entity-resolver/blob/409d7ac8567b34f33173744b9f77b38e1aae6c3c/packages/entity-resolver/src/node/storage/pg-sql-backend.ts#L99)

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

Defined in: [node/storage/pg-sql-backend.ts:139](https://github.com/AgentiX-E/entity-resolver/blob/409d7ac8567b34f33173744b9f77b38e1aae6c3c/packages/entity-resolver/src/node/storage/pg-sql-backend.ts#L139)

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

Defined in: [node/storage/pg-sql-backend.ts:202](https://github.com/AgentiX-E/entity-resolver/blob/409d7ac8567b34f33173744b9f77b38e1aae6c3c/packages/entity-resolver/src/node/storage/pg-sql-backend.ts#L202)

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

Defined in: [node/storage/pg-sql-backend.ts:211](https://github.com/AgentiX-E/entity-resolver/blob/409d7ac8567b34f33173744b9f77b38e1aae6c3c/packages/entity-resolver/src/node/storage/pg-sql-backend.ts#L211)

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

Defined in: [node/storage/pg-sql-backend.ts:220](https://github.com/AgentiX-E/entity-resolver/blob/409d7ac8567b34f33173744b9f77b38e1aae6c3c/packages/entity-resolver/src/node/storage/pg-sql-backend.ts#L220)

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

Defined in: [node/storage/pg-sql-backend.ts:224](https://github.com/AgentiX-E/entity-resolver/blob/409d7ac8567b34f33173744b9f77b38e1aae6c3c/packages/entity-resolver/src/node/storage/pg-sql-backend.ts#L224)

Close the backend and release all resources.

###### Returns

`Promise`\<`void`\>

###### Implementation of

`ISqlBackend.close`

***

### PgEntityStore

Defined in: [node/storage/pg-store.ts:197](https://github.com/AgentiX-E/entity-resolver/blob/409d7ac8567b34f33173744b9f77b38e1aae6c3c/packages/entity-resolver/src/node/storage/pg-store.ts#L197)

#### Implements

- `IEntityStore`
- `ICloseableStore`

#### Constructors

##### Constructor

```ts
new PgEntityStore(pool): PgEntityStore;
```

Defined in: [node/storage/pg-store.ts:200](https://github.com/AgentiX-E/entity-resolver/blob/409d7ac8567b34f33173744b9f77b38e1aae6c3c/packages/entity-resolver/src/node/storage/pg-store.ts#L200)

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

Defined in: [node/storage/pg-store.ts:205](https://github.com/AgentiX-E/entity-resolver/blob/409d7ac8567b34f33173744b9f77b38e1aae6c3c/packages/entity-resolver/src/node/storage/pg-store.ts#L205)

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

Defined in: [node/storage/pg-store.ts:215](https://github.com/AgentiX-E/entity-resolver/blob/409d7ac8567b34f33173744b9f77b38e1aae6c3c/packages/entity-resolver/src/node/storage/pg-store.ts#L215)

Run schema migration.

###### Returns

`Promise`\<`void`\>

##### getEntity()

```ts
getEntity(id): Promise<EntityRecord | null>;
```

Defined in: [node/storage/pg-store.ts:220](https://github.com/AgentiX-E/entity-resolver/blob/409d7ac8567b34f33173744b9f77b38e1aae6c3c/packages/entity-resolver/src/node/storage/pg-store.ts#L220)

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

Defined in: [node/storage/pg-store.ts:230](https://github.com/AgentiX-E/entity-resolver/blob/409d7ac8567b34f33173744b9f77b38e1aae6c3c/packages/entity-resolver/src/node/storage/pg-store.ts#L230)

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

Defined in: [node/storage/pg-store.ts:240](https://github.com/AgentiX-E/entity-resolver/blob/409d7ac8567b34f33173744b9f77b38e1aae6c3c/packages/entity-resolver/src/node/storage/pg-store.ts#L240)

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

Defined in: [node/storage/pg-store.ts:253](https://github.com/AgentiX-E/entity-resolver/blob/409d7ac8567b34f33173744b9f77b38e1aae6c3c/packages/entity-resolver/src/node/storage/pg-store.ts#L253)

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

Defined in: [node/storage/pg-store.ts:258](https://github.com/AgentiX-E/entity-resolver/blob/409d7ac8567b34f33173744b9f77b38e1aae6c3c/packages/entity-resolver/src/node/storage/pg-store.ts#L258)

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

Defined in: [node/storage/pg-store.ts:286](https://github.com/AgentiX-E/entity-resolver/blob/409d7ac8567b34f33173744b9f77b38e1aae6c3c/packages/entity-resolver/src/node/storage/pg-store.ts#L286)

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

Defined in: [node/storage/pg-store.ts:307](https://github.com/AgentiX-E/entity-resolver/blob/409d7ac8567b34f33173744b9f77b38e1aae6c3c/packages/entity-resolver/src/node/storage/pg-store.ts#L307)

Close the connection pool gracefully.

###### Returns

`Promise`\<`void`\>

###### Implementation of

`ICloseableStore.close`

## Interfaces

### TransformersEmbeddingsConfig

Defined in: [node/embedding/transformers-provider.ts:35](https://github.com/AgentiX-E/entity-resolver/blob/409d7ac8567b34f33173744b9f77b38e1aae6c3c/packages/entity-resolver/src/node/embedding/transformers-provider.ts#L35)

#### Properties

##### modelId?

```ts
readonly modelId?: string;
```

Defined in: [node/embedding/transformers-provider.ts:37](https://github.com/AgentiX-E/entity-resolver/blob/409d7ac8567b34f33173744b9f77b38e1aae6c3c/packages/entity-resolver/src/node/embedding/transformers-provider.ts#L37)

Hugging Face model ID (default: all-MiniLM-L6-v2).

##### pooling?

```ts
readonly pooling?: "mean" | "cls";
```

Defined in: [node/embedding/transformers-provider.ts:39](https://github.com/AgentiX-E/entity-resolver/blob/409d7ac8567b34f33173744b9f77b38e1aae6c3c/packages/entity-resolver/src/node/embedding/transformers-provider.ts#L39)

Pooling strategy (default: mean).

##### loadPipeline?

```ts
readonly loadPipeline?: (modelId) => Promise<FeaturePipeline>;
```

Defined in: [node/embedding/transformers-provider.ts:46](https://github.com/AgentiX-E/entity-resolver/blob/409d7ac8567b34f33173744b9f77b38e1aae6c3c/packages/entity-resolver/src/node/embedding/transformers-provider.ts#L46)

Loader for the Transformers.js feature-extraction pipeline.

Defaults to importing `@xenova/transformers` lazily. Injecting the loader
keeps the provider testable without downloading model weights.

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `modelId` | `string` |

###### Returns

`Promise`\<`FeaturePipeline`\>

***

### DuckDBOptions

Defined in: [node/storage-resolver.ts:32](https://github.com/AgentiX-E/entity-resolver/blob/409d7ac8567b34f33173744b9f77b38e1aae6c3c/packages/entity-resolver/src/node/storage-resolver.ts#L32)

Options for the DuckDB backend.

#### Properties

##### path?

```ts
readonly path?: string;
```

Defined in: [node/storage-resolver.ts:33](https://github.com/AgentiX-E/entity-resolver/blob/409d7ac8567b34f33173744b9f77b38e1aae6c3c/packages/entity-resolver/src/node/storage-resolver.ts#L33)

***

### PgOptions

Defined in: [node/storage-resolver.ts:37](https://github.com/AgentiX-E/entity-resolver/blob/409d7ac8567b34f33173744b9f77b38e1aae6c3c/packages/entity-resolver/src/node/storage-resolver.ts#L37)

Options for the PostgreSQL backend.

#### Properties

##### host?

```ts
readonly host?: string;
```

Defined in: [node/storage-resolver.ts:38](https://github.com/AgentiX-E/entity-resolver/blob/409d7ac8567b34f33173744b9f77b38e1aae6c3c/packages/entity-resolver/src/node/storage-resolver.ts#L38)

##### port?

```ts
readonly port?: number;
```

Defined in: [node/storage-resolver.ts:39](https://github.com/AgentiX-E/entity-resolver/blob/409d7ac8567b34f33173744b9f77b38e1aae6c3c/packages/entity-resolver/src/node/storage-resolver.ts#L39)

##### database

```ts
readonly database: string;
```

Defined in: [node/storage-resolver.ts:40](https://github.com/AgentiX-E/entity-resolver/blob/409d7ac8567b34f33173744b9f77b38e1aae6c3c/packages/entity-resolver/src/node/storage-resolver.ts#L40)

##### user?

```ts
readonly user?: string;
```

Defined in: [node/storage-resolver.ts:41](https://github.com/AgentiX-E/entity-resolver/blob/409d7ac8567b34f33173744b9f77b38e1aae6c3c/packages/entity-resolver/src/node/storage-resolver.ts#L41)

##### password?

```ts
readonly password?: string;
```

Defined in: [node/storage-resolver.ts:42](https://github.com/AgentiX-E/entity-resolver/blob/409d7ac8567b34f33173744b9f77b38e1aae6c3c/packages/entity-resolver/src/node/storage-resolver.ts#L42)

##### tls?

```ts
readonly tls?: PgTlsConfig;
```

Defined in: [node/storage-resolver.ts:43](https://github.com/AgentiX-E/entity-resolver/blob/409d7ac8567b34f33173744b9f77b38e1aae6c3c/packages/entity-resolver/src/node/storage-resolver.ts#L43)

##### poolSize?

```ts
readonly poolSize?: number;
```

Defined in: [node/storage-resolver.ts:44](https://github.com/AgentiX-E/entity-resolver/blob/409d7ac8567b34f33173744b9f77b38e1aae6c3c/packages/entity-resolver/src/node/storage-resolver.ts#L44)

##### connectTimeoutMs?

```ts
readonly connectTimeoutMs?: number;
```

Defined in: [node/storage-resolver.ts:46](https://github.com/AgentiX-E/entity-resolver/blob/409d7ac8567b34f33173744b9f77b38e1aae6c3c/packages/entity-resolver/src/node/storage-resolver.ts#L46)

TCP connect budget in milliseconds before falling back to memory.

***

### NodeStorageConfig

Defined in: [node/storage-resolver.ts:50](https://github.com/AgentiX-E/entity-resolver/blob/409d7ac8567b34f33173744b9f77b38e1aae6c3c/packages/entity-resolver/src/node/storage-resolver.ts#L50)

Configuration understood by the built-in Node providers.

#### Properties

##### duckdbPath?

```ts
readonly duckdbPath?: string;
```

Defined in: [node/storage-resolver.ts:51](https://github.com/AgentiX-E/entity-resolver/blob/409d7ac8567b34f33173744b9f77b38e1aae6c3c/packages/entity-resolver/src/node/storage-resolver.ts#L51)

##### pgConfig?

```ts
readonly pgConfig?: PgOptions;
```

Defined in: [node/storage-resolver.ts:52](https://github.com/AgentiX-E/entity-resolver/blob/409d7ac8567b34f33173744b9f77b38e1aae6c3c/packages/entity-resolver/src/node/storage-resolver.ts#L52)

***

### StorageResolverOptions

Defined in: [node/storage-resolver.ts:56](https://github.com/AgentiX-E/entity-resolver/blob/409d7ac8567b34f33173744b9f77b38e1aae6c3c/packages/entity-resolver/src/node/storage-resolver.ts#L56)

Resolver configuration.

#### Properties

##### backend?

```ts
readonly backend?: StorageBackend;
```

Defined in: [node/storage-resolver.ts:61](https://github.com/AgentiX-E/entity-resolver/blob/409d7ac8567b34f33173744b9f77b38e1aae6c3c/packages/entity-resolver/src/node/storage-resolver.ts#L61)

Backend name. Omitted or 'auto' selects the Node environment default
(`duckdb`); `'memory'` is an explicit zero-dependency choice.

##### duckdbPath?

```ts
readonly duckdbPath?: string;
```

Defined in: [node/storage-resolver.ts:62](https://github.com/AgentiX-E/entity-resolver/blob/409d7ac8567b34f33173744b9f77b38e1aae6c3c/packages/entity-resolver/src/node/storage-resolver.ts#L62)

##### pgConfig?

```ts
readonly pgConfig?: PgOptions;
```

Defined in: [node/storage-resolver.ts:63](https://github.com/AgentiX-E/entity-resolver/blob/409d7ac8567b34f33173744b9f77b38e1aae6c3c/packages/entity-resolver/src/node/storage-resolver.ts#L63)

##### config?

```ts
readonly config?: unknown;
```

Defined in: [node/storage-resolver.ts:65](https://github.com/AgentiX-E/entity-resolver/blob/409d7ac8567b34f33173744b9f77b38e1aae6c3c/packages/entity-resolver/src/node/storage-resolver.ts#L65)

Provider-specific configuration; defaults to `{ duckdbPath, pgConfig }`.

##### store?

```ts
readonly store?: IEntityStore;
```

Defined in: [node/storage-resolver.ts:67](https://github.com/AgentiX-E/entity-resolver/blob/409d7ac8567b34f33173744b9f77b38e1aae6c3c/packages/entity-resolver/src/node/storage-resolver.ts#L67)

Inject a ready store directly; bypasses all engine initialization.

##### persistent?

```ts
readonly persistent?: boolean;
```

Defined in: [node/storage-resolver.ts:69](https://github.com/AgentiX-E/entity-resolver/blob/409d7ac8567b34f33173744b9f77b38e1aae6c3c/packages/entity-resolver/src/node/storage-resolver.ts#L69)

Durability hint for an injected store. Defaults to false (unproven).

##### provider?

```ts
readonly provider?: IStorageProvider<unknown>;
```

Defined in: [node/storage-resolver.ts:71](https://github.com/AgentiX-E/entity-resolver/blob/409d7ac8567b34f33173744b9f77b38e1aae6c3c/packages/entity-resolver/src/node/storage-resolver.ts#L71)

Inject a single provider; selected when no `backend` is named.

##### providers?

```ts
readonly providers?: readonly IStorageProvider<unknown>[];
```

Defined in: [node/storage-resolver.ts:73](https://github.com/AgentiX-E/entity-resolver/blob/409d7ac8567b34f33173744b9f77b38e1aae6c3c/packages/entity-resolver/src/node/storage-resolver.ts#L73)

Additional providers registered for this resolution only.

##### registry?

```ts
readonly registry?: StorageRegistry;
```

Defined in: [node/storage-resolver.ts:75](https://github.com/AgentiX-E/entity-resolver/blob/409d7ac8567b34f33173744b9f77b38e1aae6c3c/packages/entity-resolver/src/node/storage-resolver.ts#L75)

Host-supplied registry replacing the built-in Node registry.

##### fallbackToMemory?

```ts
readonly fallbackToMemory?: boolean;
```

Defined in: [node/storage-resolver.ts:77](https://github.com/AgentiX-E/entity-resolver/blob/409d7ac8567b34f33173744b9f77b38e1aae6c3c/packages/entity-resolver/src/node/storage-resolver.ts#L77)

Fall back to memory when engine initialization fails. Default: true.

***

### DuckDbSqlBackendConfig

Defined in: [node/storage/duckdb-sql-backend.ts:23](https://github.com/AgentiX-E/entity-resolver/blob/409d7ac8567b34f33173744b9f77b38e1aae6c3c/packages/entity-resolver/src/node/storage/duckdb-sql-backend.ts#L23)

Default configuration for DuckDB backend.

#### Properties

##### path?

```ts
readonly path?: string;
```

Defined in: [node/storage/duckdb-sql-backend.ts:25](https://github.com/AgentiX-E/entity-resolver/blob/409d7ac8567b34f33173744b9f77b38e1aae6c3c/packages/entity-resolver/src/node/storage/duckdb-sql-backend.ts#L25)

Database path. ':memory:' for in-memory (default).

##### extensions?

```ts
readonly extensions?: readonly string[];
```

Defined in: [node/storage/duckdb-sql-backend.ts:27](https://github.com/AgentiX-E/entity-resolver/blob/409d7ac8567b34f33173744b9f77b38e1aae6c3c/packages/entity-resolver/src/node/storage/duckdb-sql-backend.ts#L27)

Enable DuckDB extensions (e.g., 'fts', 'json').

***

### DuckDBStoreConfig

Defined in: [node/storage/duckdb-store.ts:17](https://github.com/AgentiX-E/entity-resolver/blob/409d7ac8567b34f33173744b9f77b38e1aae6c3c/packages/entity-resolver/src/node/storage/duckdb-store.ts#L17)

#### Properties

##### path?

```ts
readonly path?: string;
```

Defined in: [node/storage/duckdb-store.ts:18](https://github.com/AgentiX-E/entity-resolver/blob/409d7ac8567b34f33173744b9f77b38e1aae6c3c/packages/entity-resolver/src/node/storage/duckdb-store.ts#L18)

***

### PgSqlBackendConfig

Defined in: [node/storage/pg-sql-backend.ts:28](https://github.com/AgentiX-E/entity-resolver/blob/409d7ac8567b34f33173744b9f77b38e1aae6c3c/packages/entity-resolver/src/node/storage/pg-sql-backend.ts#L28)

PostgreSQL connection configuration.

#### Properties

##### pool

```ts
readonly pool: PoolConfig;
```

Defined in: [node/storage/pg-sql-backend.ts:30](https://github.com/AgentiX-E/entity-resolver/blob/409d7ac8567b34f33173744b9f77b38e1aae6c3c/packages/entity-resolver/src/node/storage/pg-sql-backend.ts#L30)

PostgreSQL connection pool config.

***

### PgTlsConfig

Defined in: [node/storage/pg-store.ts:14](https://github.com/AgentiX-E/entity-resolver/blob/409d7ac8567b34f33173744b9f77b38e1aae6c3c/packages/entity-resolver/src/node/storage/pg-store.ts#L14)

mTLS configuration — all paths in PEM format.

#### Properties

##### ca?

```ts
readonly ca?: string;
```

Defined in: [node/storage/pg-store.ts:16](https://github.com/AgentiX-E/entity-resolver/blob/409d7ac8567b34f33173744b9f77b38e1aae6c3c/packages/entity-resolver/src/node/storage/pg-store.ts#L16)

Path to CA certificate (PEM).

##### cert?

```ts
readonly cert?: string;
```

Defined in: [node/storage/pg-store.ts:18](https://github.com/AgentiX-E/entity-resolver/blob/409d7ac8567b34f33173744b9f77b38e1aae6c3c/packages/entity-resolver/src/node/storage/pg-store.ts#L18)

Path to client certificate for mutual TLS (PEM).

##### key?

```ts
readonly key?: string;
```

Defined in: [node/storage/pg-store.ts:20](https://github.com/AgentiX-E/entity-resolver/blob/409d7ac8567b34f33173744b9f77b38e1aae6c3c/packages/entity-resolver/src/node/storage/pg-store.ts#L20)

Path to client private key for mutual TLS (PEM).

##### servername?

```ts
readonly servername?: string;
```

Defined in: [node/storage/pg-store.ts:22](https://github.com/AgentiX-E/entity-resolver/blob/409d7ac8567b34f33173744b9f77b38e1aae6c3c/packages/entity-resolver/src/node/storage/pg-store.ts#L22)

Server Name Indication override.

##### rejectUnauthorized?

```ts
readonly rejectUnauthorized?: boolean;
```

Defined in: [node/storage/pg-store.ts:24](https://github.com/AgentiX-E/entity-resolver/blob/409d7ac8567b34f33173744b9f77b38e1aae6c3c/packages/entity-resolver/src/node/storage/pg-store.ts#L24)

Reject unauthorized certificates (default: true).

***

### PgStoreConfig

Defined in: [node/storage/pg-store.ts:28](https://github.com/AgentiX-E/entity-resolver/blob/409d7ac8567b34f33173744b9f77b38e1aae6c3c/packages/entity-resolver/src/node/storage/pg-store.ts#L28)

PostgreSQL connection configuration.

#### Properties

##### host?

```ts
readonly host?: string;
```

Defined in: [node/storage/pg-store.ts:29](https://github.com/AgentiX-E/entity-resolver/blob/409d7ac8567b34f33173744b9f77b38e1aae6c3c/packages/entity-resolver/src/node/storage/pg-store.ts#L29)

##### port?

```ts
readonly port?: number;
```

Defined in: [node/storage/pg-store.ts:30](https://github.com/AgentiX-E/entity-resolver/blob/409d7ac8567b34f33173744b9f77b38e1aae6c3c/packages/entity-resolver/src/node/storage/pg-store.ts#L30)

##### database

```ts
readonly database: string;
```

Defined in: [node/storage/pg-store.ts:31](https://github.com/AgentiX-E/entity-resolver/blob/409d7ac8567b34f33173744b9f77b38e1aae6c3c/packages/entity-resolver/src/node/storage/pg-store.ts#L31)

##### user?

```ts
readonly user?: string;
```

Defined in: [node/storage/pg-store.ts:32](https://github.com/AgentiX-E/entity-resolver/blob/409d7ac8567b34f33173744b9f77b38e1aae6c3c/packages/entity-resolver/src/node/storage/pg-store.ts#L32)

##### password?

```ts
readonly password?: string;
```

Defined in: [node/storage/pg-store.ts:33](https://github.com/AgentiX-E/entity-resolver/blob/409d7ac8567b34f33173744b9f77b38e1aae6c3c/packages/entity-resolver/src/node/storage/pg-store.ts#L33)

##### tls?

```ts
readonly tls?: PgTlsConfig;
```

Defined in: [node/storage/pg-store.ts:34](https://github.com/AgentiX-E/entity-resolver/blob/409d7ac8567b34f33173744b9f77b38e1aae6c3c/packages/entity-resolver/src/node/storage/pg-store.ts#L34)

##### poolSize?

```ts
readonly poolSize?: number;
```

Defined in: [node/storage/pg-store.ts:35](https://github.com/AgentiX-E/entity-resolver/blob/409d7ac8567b34f33173744b9f77b38e1aae6c3c/packages/entity-resolver/src/node/storage/pg-store.ts#L35)

##### connectTimeoutMs?

```ts
readonly connectTimeoutMs?: number;
```

Defined in: [node/storage/pg-store.ts:37](https://github.com/AgentiX-E/entity-resolver/blob/409d7ac8567b34f33173744b9f77b38e1aae6c3c/packages/entity-resolver/src/node/storage/pg-store.ts#L37)

TCP connect budget in milliseconds. Default: [DEFAULT\_CONNECT\_TIMEOUT\_MS](#default-connect-timeout-ms).

##### \_schema?

```ts
readonly _schema?: string;
```

Defined in: [node/storage/pg-store.ts:39](https://github.com/AgentiX-E/entity-resolver/blob/409d7ac8567b34f33173744b9f77b38e1aae6c3c/packages/entity-resolver/src/node/storage/pg-store.ts#L39)

Schema name for ER tables. Default: 'public'.

***

### LMPair

Defined in: [pipeline/llm-adapter.ts:13](https://github.com/AgentiX-E/entity-resolver/blob/409d7ac8567b34f33173744b9f77b38e1aae6c3c/packages/entity-resolver/src/pipeline/llm-adapter.ts#L13)

A pair submitted for LLM review.

#### Properties

##### leftId

```ts
readonly leftId: number;
```

Defined in: [pipeline/llm-adapter.ts:14](https://github.com/AgentiX-E/entity-resolver/blob/409d7ac8567b34f33173744b9f77b38e1aae6c3c/packages/entity-resolver/src/pipeline/llm-adapter.ts#L14)

##### rightId

```ts
readonly rightId: number;
```

Defined in: [pipeline/llm-adapter.ts:15](https://github.com/AgentiX-E/entity-resolver/blob/409d7ac8567b34f33173744b9f77b38e1aae6c3c/packages/entity-resolver/src/pipeline/llm-adapter.ts#L15)

##### leftText

```ts
readonly leftText: string;
```

Defined in: [pipeline/llm-adapter.ts:16](https://github.com/AgentiX-E/entity-resolver/blob/409d7ac8567b34f33173744b9f77b38e1aae6c3c/packages/entity-resolver/src/pipeline/llm-adapter.ts#L16)

##### rightText

```ts
readonly rightText: string;
```

Defined in: [pipeline/llm-adapter.ts:17](https://github.com/AgentiX-E/entity-resolver/blob/409d7ac8567b34f33173744b9f77b38e1aae6c3c/packages/entity-resolver/src/pipeline/llm-adapter.ts#L17)

***

### LMPairVerdict

Defined in: [pipeline/llm-adapter.ts:21](https://github.com/AgentiX-E/entity-resolver/blob/409d7ac8567b34f33173744b9f77b38e1aae6c3c/packages/entity-resolver/src/pipeline/llm-adapter.ts#L21)

Binary verdict from an LLM review.

#### Properties

##### leftId

```ts
readonly leftId: number;
```

Defined in: [pipeline/llm-adapter.ts:22](https://github.com/AgentiX-E/entity-resolver/blob/409d7ac8567b34f33173744b9f77b38e1aae6c3c/packages/entity-resolver/src/pipeline/llm-adapter.ts#L22)

##### rightId

```ts
readonly rightId: number;
```

Defined in: [pipeline/llm-adapter.ts:23](https://github.com/AgentiX-E/entity-resolver/blob/409d7ac8567b34f33173744b9f77b38e1aae6c3c/packages/entity-resolver/src/pipeline/llm-adapter.ts#L23)

##### verdict

```ts
readonly verdict: "match" | "deny";
```

Defined in: [pipeline/llm-adapter.ts:24](https://github.com/AgentiX-E/entity-resolver/blob/409d7ac8567b34f33173744b9f77b38e1aae6c3c/packages/entity-resolver/src/pipeline/llm-adapter.ts#L24)

***

### LLMModelConfig

Defined in: [pipeline/llm-adapter.ts:34](https://github.com/AgentiX-E/entity-resolver/blob/409d7ac8567b34f33173744b9f77b38e1aae6c3c/packages/entity-resolver/src/pipeline/llm-adapter.ts#L34)

Complete LLM model configuration.

#### Properties

##### name

```ts
readonly name: string;
```

Defined in: [pipeline/llm-adapter.ts:36](https://github.com/AgentiX-E/entity-resolver/blob/409d7ac8567b34f33173744b9f77b38e1aae6c3c/packages/entity-resolver/src/pipeline/llm-adapter.ts#L36)

Human-readable model name (e.g., "deepseek-v4-flash").

##### endpoint

```ts
readonly endpoint: string;
```

Defined in: [pipeline/llm-adapter.ts:38](https://github.com/AgentiX-E/entity-resolver/blob/409d7ac8567b34f33173744b9f77b38e1aae6c3c/packages/entity-resolver/src/pipeline/llm-adapter.ts#L38)

API endpoint URL.

##### model

```ts
readonly model: string;
```

Defined in: [pipeline/llm-adapter.ts:40](https://github.com/AgentiX-E/entity-resolver/blob/409d7ac8567b34f33173744b9f77b38e1aae6c3c/packages/entity-resolver/src/pipeline/llm-adapter.ts#L40)

Model identifier passed to the API.

##### headers

```ts
readonly headers: Record<string, string>;
```

Defined in: [pipeline/llm-adapter.ts:42](https://github.com/AgentiX-E/entity-resolver/blob/409d7ac8567b34f33173744b9f77b38e1aae6c3c/packages/entity-resolver/src/pipeline/llm-adapter.ts#L42)

HTTP headers (Authorization, Content-Type).

##### maxTokens

```ts
readonly maxTokens: number;
```

Defined in: [pipeline/llm-adapter.ts:44](https://github.com/AgentiX-E/entity-resolver/blob/409d7ac8567b34f33173744b9f77b38e1aae6c3c/packages/entity-resolver/src/pipeline/llm-adapter.ts#L44)

Maximum token budget per API call.

##### temperature

```ts
readonly temperature: number;
```

Defined in: [pipeline/llm-adapter.ts:46](https://github.com/AgentiX-E/entity-resolver/blob/409d7ac8567b34f33173744b9f77b38e1aae6c3c/packages/entity-resolver/src/pipeline/llm-adapter.ts#L46)

Sampling temperature (0 = deterministic).

##### batchSize

```ts
readonly batchSize: number;
```

Defined in: [pipeline/llm-adapter.ts:48](https://github.com/AgentiX-E/entity-resolver/blob/409d7ac8567b34f33173744b9f77b38e1aae6c3c/packages/entity-resolver/src/pipeline/llm-adapter.ts#L48)

Pairs per API call.

##### timeoutMs

```ts
readonly timeoutMs: number;
```

Defined in: [pipeline/llm-adapter.ts:50](https://github.com/AgentiX-E/entity-resolver/blob/409d7ac8567b34f33173744b9f77b38e1aae6c3c/packages/entity-resolver/src/pipeline/llm-adapter.ts#L50)

Timeout per API call in ms.

##### buildPrompt

```ts
readonly buildPrompt: LMPromptBuilder;
```

Defined in: [pipeline/llm-adapter.ts:52](https://github.com/AgentiX-E/entity-resolver/blob/409d7ac8567b34f33173744b9f77b38e1aae6c3c/packages/entity-resolver/src/pipeline/llm-adapter.ts#L52)

Builds the prompt from pairs. Injected, not baked in.

##### parseResponse

```ts
readonly parseResponse: LMParseResponse;
```

Defined in: [pipeline/llm-adapter.ts:54](https://github.com/AgentiX-E/entity-resolver/blob/409d7ac8567b34f33173744b9f77b38e1aae6c3c/packages/entity-resolver/src/pipeline/llm-adapter.ts#L54)

Parses the API response into verdicts. Injected, not baked in.

***

### ILLMAdapter

Defined in: [pipeline/llm-adapter.ts:58](https://github.com/AgentiX-E/entity-resolver/blob/409d7ac8567b34f33173744b9f77b38e1aae6c3c/packages/entity-resolver/src/pipeline/llm-adapter.ts#L58)

Standard LLM adapter — model-agnostic HTTP transport.

#### Methods

##### review()

```ts
review(pairs): Promise<LMPairVerdict[]>;
```

Defined in: [pipeline/llm-adapter.ts:60](https://github.com/AgentiX-E/entity-resolver/blob/409d7ac8567b34f33173744b9f77b38e1aae6c3c/packages/entity-resolver/src/pipeline/llm-adapter.ts#L60)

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

Defined in: [pipeline/llm-adapter.ts:62](https://github.com/AgentiX-E/entity-resolver/blob/409d7ac8567b34f33173744b9f77b38e1aae6c3c/packages/entity-resolver/src/pipeline/llm-adapter.ts#L62)

Release resources.

###### Returns

`Promise`\<`void`\>

## Type Aliases

### BuiltinStorageBackend

```ts
type BuiltinStorageBackend = "auto" | "duckdb" | "postgres" | "memory";
```

Defined in: [node/storage-resolver.ts:26](https://github.com/AgentiX-E/entity-resolver/blob/409d7ac8567b34f33173744b9f77b38e1aae6c3c/packages/entity-resolver/src/node/storage-resolver.ts#L26)

Built-in backends plus 'auto' for environment-based selection.

***

### StorageBackend

```ts
type StorageBackend = 
  | BuiltinStorageBackend
  | string & {
};
```

Defined in: [node/storage-resolver.ts:29](https://github.com/AgentiX-E/entity-resolver/blob/409d7ac8567b34f33173744b9f77b38e1aae6c3c/packages/entity-resolver/src/node/storage-resolver.ts#L29)

Backend name: a built-in or any provider registered by the host.

***

### ResolvedStorage

```ts
type ResolvedStorage = StorageResolution;
```

Defined in: [node/storage-resolver.ts:81](https://github.com/AgentiX-E/entity-resolver/blob/409d7ac8567b34f33173744b9f77b38e1aae6c3c/packages/entity-resolver/src/node/storage-resolver.ts#L81)

Resolved storage with metadata about the active backend.

## Variables

### DEFAULT\_CONNECT\_TIMEOUT\_MS

```ts
const DEFAULT_CONNECT_TIMEOUT_MS: 5000 = 5_000;
```

Defined in: [node/storage/pg-store.ts:49](https://github.com/AgentiX-E/entity-resolver/blob/409d7ac8567b34f33173744b9f77b38e1aae6c3c/packages/entity-resolver/src/node/storage/pg-store.ts#L49)

Budget for establishing a single pool connection.

`pg` defaults this to `0` (wait forever), which means a blackholed host —
a firewall DROP rather than a RST — keeps the caller blocked for the whole
kernel SYN-retry cycle (130 s on Linux). Startup must fail fast instead.

***

### ER\_SCHEMA\_SQL

```ts
const ER_SCHEMA_SQL: "\nCREATE TABLE IF NOT EXISTS er_entities (\n  cluster_id   TEXT PRIMARY KEY,\n  member_ids   INTEGER[] NOT NULL DEFAULT '{}',\n  cohesion     DOUBLE PRECISION DEFAULT 0,\n  created_at   TIMESTAMPTZ DEFAULT NOW(),\n  updated_at   TIMESTAMPTZ DEFAULT NOW()\n);\n\nCREATE INDEX IF NOT EXISTS idx_er_entities_updated\n  ON er_entities (updated_at DESC);\n";
```

Defined in: [node/storage/pg-store.ts:62](https://github.com/AgentiX-E/entity-resolver/blob/409d7ac8567b34f33173744b9f77b38e1aae6c3c/packages/entity-resolver/src/node/storage/pg-store.ts#L62)

## Functions

### createNodeStorageRegistry()

```ts
function createNodeStorageRegistry(): StorageRegistry;
```

Defined in: [node/storage-resolver.ts:125](https://github.com/AgentiX-E/entity-resolver/blob/409d7ac8567b34f33173744b9f77b38e1aae6c3c/packages/entity-resolver/src/node/storage-resolver.ts#L125)

Create a fresh registry containing the built-in Node providers.

#### Returns

`StorageRegistry`

***

### resolveStorage()

```ts
function resolveStorage(options?, logger?): Promise<StorageResolution>;
```

Defined in: [node/storage-resolver.ts:153](https://github.com/AgentiX-E/entity-resolver/blob/409d7ac8567b34f33173744b9f77b38e1aae6c3c/packages/entity-resolver/src/node/storage-resolver.ts#L153)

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

Defined in: [node/storage/pg-store.ts:88](https://github.com/AgentiX-E/entity-resolver/blob/409d7ac8567b34f33173744b9f77b38e1aae6c3c/packages/entity-resolver/src/node/storage/pg-store.ts#L88)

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

Defined in: [pipeline/llm-adapter.ts:72](https://github.com/AgentiX-E/entity-resolver/blob/409d7ac8567b34f33173744b9f77b38e1aae6c3c/packages/entity-resolver/src/pipeline/llm-adapter.ts#L72)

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

Defined in: [pipeline/llm-adapter.ts:88](https://github.com/AgentiX-E/entity-resolver/blob/409d7ac8567b34f33173744b9f77b38e1aae6c3c/packages/entity-resolver/src/pipeline/llm-adapter.ts#L88)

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

Defined in: [pipeline/llm-adapter.ts:107](https://github.com/AgentiX-E/entity-resolver/blob/409d7ac8567b34f33173744b9f77b38e1aae6c3c/packages/entity-resolver/src/pipeline/llm-adapter.ts#L107)

Standard response parser: matches "N. MATCH" / "N. NO_MATCH" patterns.
Works with both simple and few-shot prompt formats.

#### Returns

`LMParseResponse`

***

### deepSeekV4FlashConfig()

```ts
function deepSeekV4FlashConfig(apiKey): LLMModelConfig;
```

Defined in: [pipeline/llm-adapter.ts:132](https://github.com/AgentiX-E/entity-resolver/blob/409d7ac8567b34f33173744b9f77b38e1aae6c3c/packages/entity-resolver/src/pipeline/llm-adapter.ts#L132)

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

Defined in: [pipeline/llm-adapter.ts:154](https://github.com/AgentiX-E/entity-resolver/blob/409d7ac8567b34f33173744b9f77b38e1aae6c3c/packages/entity-resolver/src/pipeline/llm-adapter.ts#L154)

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

Defined in: [pipeline/llm-adapter.ts:175](https://github.com/AgentiX-E/entity-resolver/blob/409d7ac8567b34f33173744b9f77b38e1aae6c3c/packages/entity-resolver/src/pipeline/llm-adapter.ts#L175)

Zhipu GLM-4 Flash — fast/cheap, needs few-shot.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `apiKey` | `string` |

#### Returns

[`LLMModelConfig`](#llmmodelconfig)
