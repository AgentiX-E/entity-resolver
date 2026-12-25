## Interfaces

### CliDependencies

Defined in: [index.ts:76](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/cli/index.ts#L76)

Collaborators that embedding callers (and tests) may substitute.

The benchmark runner is a seam because the real suite executes every
benchmark dataset — minutes of work that does not belong in a unit test.

#### Properties

##### runAllBenchmarks?

```ts
readonly runAllBenchmarks?: () => Promise<{
  results: readonly BenchmarkResult[];
}>;
```

Defined in: [index.ts:78](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/cli/index.ts#L78)

Runs the benchmark suite. Defaults to the core runner over all datasets.

###### Returns

`Promise`\<\{
  `results`: readonly `BenchmarkResult`[];
\}\>

## Functions

### errorMessage()

```ts
function errorMessage(err): string;
```

Defined in: [index.ts:25](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/cli/index.ts#L25)

Render a thrown value as a single-line message for stderr.

Shared by every command so failure output stays consistent and the
`instanceof` check lives in exactly one place.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `err` | `unknown` |

#### Returns

`string`

***

### main()

```ts
function main(args?, dependencies?): Promise<void>;
```

Defined in: [index.ts:84](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/cli/index.ts#L84)

CLI entry point — called when the package is invoked as a command.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `args?` | `string`[] |
| `dependencies?` | [`CliDependencies`](#clidependencies) |

#### Returns

`Promise`\<`void`\>

***

### reportFatal()

```ts
function reportFatal(reason, prefix?): void;
```

Defined in: [index.ts:369](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/cli/index.ts#L369)

Report a fatal error on stderr and terminate with exit code 1.

Exported so the bootstrap can be exercised without ending the test process.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `reason` | `unknown` |
| `prefix?` | `string` |

#### Returns

`void`

***

### handleUnhandledRejection()

```ts
function handleUnhandledRejection(reason): void;
```

Defined in: [index.ts:376](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/cli/index.ts#L376)

Process-level handler for rejections nobody awaited.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `reason` | `unknown` |

#### Returns

`void`

***

### renderWaterfallTUI()

```ts
function renderWaterfallTUI(data, maxWidth?): string;
```

Defined in: [tui/renderers.ts:49](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/cli/tui/renderers.ts#L49)

#### Parameters

| Parameter | Type | Default value |
| ------ | ------ | ------ |
| `data` | `WaterfallChartData` | `undefined` |
| `maxWidth?` | `number` | `60` |

#### Returns

`string`

***

### renderHistogramTUI()

```ts
function renderHistogramTUI(data, maxWidth?): string;
```

Defined in: [tui/renderers.ts:74](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/cli/tui/renderers.ts#L74)

#### Parameters

| Parameter | Type | Default value |
| ------ | ------ | ------ |
| `data` | `HistogramData` | `undefined` |
| `maxWidth?` | `number` | `60` |

#### Returns

`string`

***

### renderMuTableTUI()

```ts
function renderMuTableTUI(data, maxWidth?): string;
```

Defined in: [tui/renderers.ts:104](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/cli/tui/renderers.ts#L104)

#### Parameters

| Parameter | Type | Default value |
| ------ | ------ | ------ |
| `data` | `MuChartData` | `undefined` |
| `maxWidth?` | `number` | `72` |

#### Returns

`string`

***

### renderClusterTreeTUI()

```ts
function renderClusterTreeTUI(data, maxWidth?): string;
```

Defined in: [tui/renderers.ts:141](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/cli/tui/renderers.ts#L141)

#### Parameters

| Parameter | Type | Default value |
| ------ | ------ | ------ |
| `data` | `ClusterExplorerData` | `undefined` |
| `maxWidth?` | `number` | `60` |

#### Returns

`string`

***

### renderThresholdTUI()

```ts
function renderThresholdTUI(
   threshold, 
   totalPairs, 
   aboveThreshold, 
   maxWidth?
): string;
```

Defined in: [tui/renderers.ts:168](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/cli/tui/renderers.ts#L168)

#### Parameters

| Parameter | Type | Default value |
| ------ | ------ | ------ |
| `threshold` | `number` | `undefined` |
| `totalPairs` | `number` | `undefined` |
| `aboveThreshold` | `number` | `undefined` |
| `maxWidth?` | `number` | `50` |

#### Returns

`string`

***

### renderNavHint()

```ts
function renderNavHint(): string;
```

Defined in: [tui/renderers.ts:207](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/cli/tui/renderers.ts#L207)

#### Returns

`string`
