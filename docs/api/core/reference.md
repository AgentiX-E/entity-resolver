## Classes

### `abstract` EntityResolverError

Defined in: [errors/hierarchy.ts:40](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/errors/hierarchy.ts#L40)

Base error class for all entity-resolver errors.

Every error has:
- code: machine-readable error code (ER_xxx)
- statusCode: suggested HTTP status code for API responses
- context: structured diagnostic information
- toJSON: safe serialization (no stack trace leak)

#### Extends

- `Error`

#### Extended by

- [`ValidationError`](#validationerror)
- [`ConfigurationError`](#configurationerror)
- [`IOError`](#ioerror)
- [`ParseError`](#parseerror)
- [`ResolutionError`](#resolutionerror)
- [`BlockingError`](#blockingerror)
- [`ScoringError`](#scoringerror)
- [`ClusteringError`](#clusteringerror)
- [`EvaluationError`](#evaluationerror)
- [`ConvergenceError`](#convergenceerror)
- [`LLMError`](#llmerror)
- [`AuthError`](#autherror)
- [`RateLimitError`](#ratelimiterror)
- [`InternalError`](#internalerror)

#### Constructors

##### Constructor

```ts
new EntityResolverError(
   message, 
   code, 
   statusCode, 
   context?
): EntityResolverError;
```

Defined in: [errors/hierarchy.ts:46](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/errors/hierarchy.ts#L46)

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `message` | `string` |
| `code` | `string` |
| `statusCode` | `number` |
| `context?` | [`ErrorContext`](#errorcontext) |

###### Returns

[`EntityResolverError`](#abstract-entityresolvererror)

###### Overrides

`Error.constructor`

#### Properties

##### code

```ts
readonly code: string;
```

Defined in: [errors/hierarchy.ts:41](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/errors/hierarchy.ts#L41)

##### statusCode

```ts
readonly statusCode: number;
```

Defined in: [errors/hierarchy.ts:42](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/errors/hierarchy.ts#L42)

##### context

```ts
readonly context: ErrorContext;
```

Defined in: [errors/hierarchy.ts:43](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/errors/hierarchy.ts#L43)

##### timestamp

```ts
readonly timestamp: string;
```

Defined in: [errors/hierarchy.ts:44](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/errors/hierarchy.ts#L44)

#### Methods

##### toJSON()

```ts
toJSON(): Record<string, unknown>;
```

Defined in: [errors/hierarchy.ts:59](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/errors/hierarchy.ts#L59)

Safe JSON serialization — omits stack trace.

###### Returns

`Record`\<`string`, `unknown`\>

***

### ValidationError

Defined in: [errors/hierarchy.ts:76](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/errors/hierarchy.ts#L76)

Invalid input or configuration provided by the caller.

#### Extends

- [`EntityResolverError`](#abstract-entityresolvererror)

#### Constructors

##### Constructor

```ts
new ValidationError(message, context?): ValidationError;
```

Defined in: [errors/hierarchy.ts:77](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/errors/hierarchy.ts#L77)

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `message` | `string` |
| `context?` | [`ErrorContext`](#errorcontext) |

###### Returns

[`ValidationError`](#validationerror)

###### Overrides

[`EntityResolverError`](#abstract-entityresolvererror).[`constructor`](#constructor)

#### Properties

##### code

```ts
readonly code: string;
```

Defined in: [errors/hierarchy.ts:41](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/errors/hierarchy.ts#L41)

###### Inherited from

[`EntityResolverError`](#abstract-entityresolvererror).[`code`](#code)

##### statusCode

```ts
readonly statusCode: number;
```

Defined in: [errors/hierarchy.ts:42](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/errors/hierarchy.ts#L42)

###### Inherited from

[`EntityResolverError`](#abstract-entityresolvererror).[`statusCode`](#statuscode)

##### context

```ts
readonly context: ErrorContext;
```

Defined in: [errors/hierarchy.ts:43](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/errors/hierarchy.ts#L43)

###### Inherited from

[`EntityResolverError`](#abstract-entityresolvererror).[`context`](#context)

##### timestamp

```ts
readonly timestamp: string;
```

Defined in: [errors/hierarchy.ts:44](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/errors/hierarchy.ts#L44)

###### Inherited from

[`EntityResolverError`](#abstract-entityresolvererror).[`timestamp`](#timestamp)

#### Methods

##### toJSON()

```ts
toJSON(): Record<string, unknown>;
```

Defined in: [errors/hierarchy.ts:59](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/errors/hierarchy.ts#L59)

Safe JSON serialization — omits stack trace.

###### Returns

`Record`\<`string`, `unknown`\>

###### Inherited from

[`EntityResolverError`](#abstract-entityresolvererror).[`toJSON`](#tojson)

***

### ConfigurationError

Defined in: [errors/hierarchy.ts:83](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/errors/hierarchy.ts#L83)

Pipeline configuration is malformed or missing required fields.

#### Extends

- [`EntityResolverError`](#abstract-entityresolvererror)

#### Constructors

##### Constructor

```ts
new ConfigurationError(message, context?): ConfigurationError;
```

Defined in: [errors/hierarchy.ts:84](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/errors/hierarchy.ts#L84)

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `message` | `string` |
| `context?` | [`ErrorContext`](#errorcontext) |

###### Returns

[`ConfigurationError`](#configurationerror)

###### Overrides

[`EntityResolverError`](#abstract-entityresolvererror).[`constructor`](#constructor)

#### Properties

##### code

```ts
readonly code: string;
```

Defined in: [errors/hierarchy.ts:41](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/errors/hierarchy.ts#L41)

###### Inherited from

[`EntityResolverError`](#abstract-entityresolvererror).[`code`](#code)

##### statusCode

```ts
readonly statusCode: number;
```

Defined in: [errors/hierarchy.ts:42](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/errors/hierarchy.ts#L42)

###### Inherited from

[`EntityResolverError`](#abstract-entityresolvererror).[`statusCode`](#statuscode)

##### context

```ts
readonly context: ErrorContext;
```

Defined in: [errors/hierarchy.ts:43](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/errors/hierarchy.ts#L43)

###### Inherited from

[`EntityResolverError`](#abstract-entityresolvererror).[`context`](#context)

##### timestamp

```ts
readonly timestamp: string;
```

Defined in: [errors/hierarchy.ts:44](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/errors/hierarchy.ts#L44)

###### Inherited from

[`EntityResolverError`](#abstract-entityresolvererror).[`timestamp`](#timestamp)

#### Methods

##### toJSON()

```ts
toJSON(): Record<string, unknown>;
```

Defined in: [errors/hierarchy.ts:59](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/errors/hierarchy.ts#L59)

Safe JSON serialization — omits stack trace.

###### Returns

`Record`\<`string`, `unknown`\>

###### Inherited from

[`EntityResolverError`](#abstract-entityresolvererror).[`toJSON`](#tojson)

***

### IOError

Defined in: [errors/hierarchy.ts:90](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/errors/hierarchy.ts#L90)

External I/O failure (file, network, database).

#### Extends

- [`EntityResolverError`](#abstract-entityresolvererror)

#### Constructors

##### Constructor

```ts
new IOError(message, context?): IOError;
```

Defined in: [errors/hierarchy.ts:91](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/errors/hierarchy.ts#L91)

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `message` | `string` |
| `context?` | [`ErrorContext`](#errorcontext) |

###### Returns

[`IOError`](#ioerror)

###### Overrides

[`EntityResolverError`](#abstract-entityresolvererror).[`constructor`](#constructor)

#### Properties

##### code

```ts
readonly code: string;
```

Defined in: [errors/hierarchy.ts:41](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/errors/hierarchy.ts#L41)

###### Inherited from

[`EntityResolverError`](#abstract-entityresolvererror).[`code`](#code)

##### statusCode

```ts
readonly statusCode: number;
```

Defined in: [errors/hierarchy.ts:42](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/errors/hierarchy.ts#L42)

###### Inherited from

[`EntityResolverError`](#abstract-entityresolvererror).[`statusCode`](#statuscode)

##### context

```ts
readonly context: ErrorContext;
```

Defined in: [errors/hierarchy.ts:43](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/errors/hierarchy.ts#L43)

###### Inherited from

[`EntityResolverError`](#abstract-entityresolvererror).[`context`](#context)

##### timestamp

```ts
readonly timestamp: string;
```

Defined in: [errors/hierarchy.ts:44](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/errors/hierarchy.ts#L44)

###### Inherited from

[`EntityResolverError`](#abstract-entityresolvererror).[`timestamp`](#timestamp)

#### Methods

##### toJSON()

```ts
toJSON(): Record<string, unknown>;
```

Defined in: [errors/hierarchy.ts:59](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/errors/hierarchy.ts#L59)

Safe JSON serialization — omits stack trace.

###### Returns

`Record`\<`string`, `unknown`\>

###### Inherited from

[`EntityResolverError`](#abstract-entityresolvererror).[`toJSON`](#tojson)

***

### ParseError

Defined in: [errors/hierarchy.ts:97](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/errors/hierarchy.ts#L97)

Data parsing failure (CSV, JSON, etc. — structural, not semantic).

#### Extends

- [`EntityResolverError`](#abstract-entityresolvererror)

#### Constructors

##### Constructor

```ts
new ParseError(message, context?): ParseError;
```

Defined in: [errors/hierarchy.ts:98](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/errors/hierarchy.ts#L98)

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `message` | `string` |
| `context?` | [`ErrorContext`](#errorcontext) |

###### Returns

[`ParseError`](#parseerror)

###### Overrides

[`EntityResolverError`](#abstract-entityresolvererror).[`constructor`](#constructor)

#### Properties

##### code

```ts
readonly code: string;
```

Defined in: [errors/hierarchy.ts:41](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/errors/hierarchy.ts#L41)

###### Inherited from

[`EntityResolverError`](#abstract-entityresolvererror).[`code`](#code)

##### statusCode

```ts
readonly statusCode: number;
```

Defined in: [errors/hierarchy.ts:42](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/errors/hierarchy.ts#L42)

###### Inherited from

[`EntityResolverError`](#abstract-entityresolvererror).[`statusCode`](#statuscode)

##### context

```ts
readonly context: ErrorContext;
```

Defined in: [errors/hierarchy.ts:43](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/errors/hierarchy.ts#L43)

###### Inherited from

[`EntityResolverError`](#abstract-entityresolvererror).[`context`](#context)

##### timestamp

```ts
readonly timestamp: string;
```

Defined in: [errors/hierarchy.ts:44](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/errors/hierarchy.ts#L44)

###### Inherited from

[`EntityResolverError`](#abstract-entityresolvererror).[`timestamp`](#timestamp)

#### Methods

##### toJSON()

```ts
toJSON(): Record<string, unknown>;
```

Defined in: [errors/hierarchy.ts:59](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/errors/hierarchy.ts#L59)

Safe JSON serialization — omits stack trace.

###### Returns

`Record`\<`string`, `unknown`\>

###### Inherited from

[`EntityResolverError`](#abstract-entityresolvererror).[`toJSON`](#tojson)

***

### ResolutionError

Defined in: [errors/hierarchy.ts:104](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/errors/hierarchy.ts#L104)

Entity resolution failure during deduplication/matching/linking.

#### Extends

- [`EntityResolverError`](#abstract-entityresolvererror)

#### Constructors

##### Constructor

```ts
new ResolutionError(message, context?): ResolutionError;
```

Defined in: [errors/hierarchy.ts:105](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/errors/hierarchy.ts#L105)

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `message` | `string` |
| `context?` | [`ErrorContext`](#errorcontext) |

###### Returns

[`ResolutionError`](#resolutionerror)

###### Overrides

[`EntityResolverError`](#abstract-entityresolvererror).[`constructor`](#constructor)

#### Properties

##### code

```ts
readonly code: string;
```

Defined in: [errors/hierarchy.ts:41](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/errors/hierarchy.ts#L41)

###### Inherited from

[`EntityResolverError`](#abstract-entityresolvererror).[`code`](#code)

##### statusCode

```ts
readonly statusCode: number;
```

Defined in: [errors/hierarchy.ts:42](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/errors/hierarchy.ts#L42)

###### Inherited from

[`EntityResolverError`](#abstract-entityresolvererror).[`statusCode`](#statuscode)

##### context

```ts
readonly context: ErrorContext;
```

Defined in: [errors/hierarchy.ts:43](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/errors/hierarchy.ts#L43)

###### Inherited from

[`EntityResolverError`](#abstract-entityresolvererror).[`context`](#context)

##### timestamp

```ts
readonly timestamp: string;
```

Defined in: [errors/hierarchy.ts:44](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/errors/hierarchy.ts#L44)

###### Inherited from

[`EntityResolverError`](#abstract-entityresolvererror).[`timestamp`](#timestamp)

#### Methods

##### toJSON()

```ts
toJSON(): Record<string, unknown>;
```

Defined in: [errors/hierarchy.ts:59](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/errors/hierarchy.ts#L59)

Safe JSON serialization — omits stack trace.

###### Returns

`Record`\<`string`, `unknown`\>

###### Inherited from

[`EntityResolverError`](#abstract-entityresolvererror).[`toJSON`](#tojson)

***

### BlockingError

Defined in: [errors/hierarchy.ts:111](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/errors/hierarchy.ts#L111)

Blocking stage failure (empty blocks, no candidates generated).

#### Extends

- [`EntityResolverError`](#abstract-entityresolvererror)

#### Constructors

##### Constructor

```ts
new BlockingError(message, context?): BlockingError;
```

Defined in: [errors/hierarchy.ts:112](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/errors/hierarchy.ts#L112)

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `message` | `string` |
| `context?` | [`ErrorContext`](#errorcontext) |

###### Returns

[`BlockingError`](#blockingerror)

###### Overrides

[`EntityResolverError`](#abstract-entityresolvererror).[`constructor`](#constructor)

#### Properties

##### code

```ts
readonly code: string;
```

Defined in: [errors/hierarchy.ts:41](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/errors/hierarchy.ts#L41)

###### Inherited from

[`EntityResolverError`](#abstract-entityresolvererror).[`code`](#code)

##### statusCode

```ts
readonly statusCode: number;
```

Defined in: [errors/hierarchy.ts:42](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/errors/hierarchy.ts#L42)

###### Inherited from

[`EntityResolverError`](#abstract-entityresolvererror).[`statusCode`](#statuscode)

##### context

```ts
readonly context: ErrorContext;
```

Defined in: [errors/hierarchy.ts:43](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/errors/hierarchy.ts#L43)

###### Inherited from

[`EntityResolverError`](#abstract-entityresolvererror).[`context`](#context)

##### timestamp

```ts
readonly timestamp: string;
```

Defined in: [errors/hierarchy.ts:44](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/errors/hierarchy.ts#L44)

###### Inherited from

[`EntityResolverError`](#abstract-entityresolvererror).[`timestamp`](#timestamp)

#### Methods

##### toJSON()

```ts
toJSON(): Record<string, unknown>;
```

Defined in: [errors/hierarchy.ts:59](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/errors/hierarchy.ts#L59)

Safe JSON serialization — omits stack trace.

###### Returns

`Record`\<`string`, `unknown`\>

###### Inherited from

[`EntityResolverError`](#abstract-entityresolvererror).[`toJSON`](#tojson)

***

### ScoringError

Defined in: [errors/hierarchy.ts:118](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/errors/hierarchy.ts#L118)

Scoring stage failure (unknown scorer, WASM crash, etc.).

#### Extends

- [`EntityResolverError`](#abstract-entityresolvererror)

#### Constructors

##### Constructor

```ts
new ScoringError(message, context?): ScoringError;
```

Defined in: [errors/hierarchy.ts:119](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/errors/hierarchy.ts#L119)

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `message` | `string` |
| `context?` | [`ErrorContext`](#errorcontext) |

###### Returns

[`ScoringError`](#scoringerror)

###### Overrides

[`EntityResolverError`](#abstract-entityresolvererror).[`constructor`](#constructor)

#### Properties

##### code

```ts
readonly code: string;
```

Defined in: [errors/hierarchy.ts:41](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/errors/hierarchy.ts#L41)

###### Inherited from

[`EntityResolverError`](#abstract-entityresolvererror).[`code`](#code)

##### statusCode

```ts
readonly statusCode: number;
```

Defined in: [errors/hierarchy.ts:42](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/errors/hierarchy.ts#L42)

###### Inherited from

[`EntityResolverError`](#abstract-entityresolvererror).[`statusCode`](#statuscode)

##### context

```ts
readonly context: ErrorContext;
```

Defined in: [errors/hierarchy.ts:43](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/errors/hierarchy.ts#L43)

###### Inherited from

[`EntityResolverError`](#abstract-entityresolvererror).[`context`](#context)

##### timestamp

```ts
readonly timestamp: string;
```

Defined in: [errors/hierarchy.ts:44](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/errors/hierarchy.ts#L44)

###### Inherited from

[`EntityResolverError`](#abstract-entityresolvererror).[`timestamp`](#timestamp)

#### Methods

##### toJSON()

```ts
toJSON(): Record<string, unknown>;
```

Defined in: [errors/hierarchy.ts:59](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/errors/hierarchy.ts#L59)

Safe JSON serialization — omits stack trace.

###### Returns

`Record`\<`string`, `unknown`\>

###### Inherited from

[`EntityResolverError`](#abstract-entityresolvererror).[`toJSON`](#tojson)

***

### ClusteringError

Defined in: [errors/hierarchy.ts:125](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/errors/hierarchy.ts#L125)

Clustering stage failure (algorithm error, invalid graph state).

#### Extends

- [`EntityResolverError`](#abstract-entityresolvererror)

#### Constructors

##### Constructor

```ts
new ClusteringError(message, context?): ClusteringError;
```

Defined in: [errors/hierarchy.ts:126](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/errors/hierarchy.ts#L126)

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `message` | `string` |
| `context?` | [`ErrorContext`](#errorcontext) |

###### Returns

[`ClusteringError`](#clusteringerror)

###### Overrides

[`EntityResolverError`](#abstract-entityresolvererror).[`constructor`](#constructor)

#### Properties

##### code

```ts
readonly code: string;
```

Defined in: [errors/hierarchy.ts:41](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/errors/hierarchy.ts#L41)

###### Inherited from

[`EntityResolverError`](#abstract-entityresolvererror).[`code`](#code)

##### statusCode

```ts
readonly statusCode: number;
```

Defined in: [errors/hierarchy.ts:42](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/errors/hierarchy.ts#L42)

###### Inherited from

[`EntityResolverError`](#abstract-entityresolvererror).[`statusCode`](#statuscode)

##### context

```ts
readonly context: ErrorContext;
```

Defined in: [errors/hierarchy.ts:43](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/errors/hierarchy.ts#L43)

###### Inherited from

[`EntityResolverError`](#abstract-entityresolvererror).[`context`](#context)

##### timestamp

```ts
readonly timestamp: string;
```

Defined in: [errors/hierarchy.ts:44](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/errors/hierarchy.ts#L44)

###### Inherited from

[`EntityResolverError`](#abstract-entityresolvererror).[`timestamp`](#timestamp)

#### Methods

##### toJSON()

```ts
toJSON(): Record<string, unknown>;
```

Defined in: [errors/hierarchy.ts:59](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/errors/hierarchy.ts#L59)

Safe JSON serialization — omits stack trace.

###### Returns

`Record`\<`string`, `unknown`\>

###### Inherited from

[`EntityResolverError`](#abstract-entityresolvererror).[`toJSON`](#tojson)

***

### EvaluationError

Defined in: [errors/hierarchy.ts:132](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/errors/hierarchy.ts#L132)

Evaluation/benchmark stage failure.

#### Extends

- [`EntityResolverError`](#abstract-entityresolvererror)

#### Constructors

##### Constructor

```ts
new EvaluationError(message, context?): EvaluationError;
```

Defined in: [errors/hierarchy.ts:133](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/errors/hierarchy.ts#L133)

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `message` | `string` |
| `context?` | [`ErrorContext`](#errorcontext) |

###### Returns

[`EvaluationError`](#evaluationerror)

###### Overrides

[`EntityResolverError`](#abstract-entityresolvererror).[`constructor`](#constructor)

#### Properties

##### code

```ts
readonly code: string;
```

Defined in: [errors/hierarchy.ts:41](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/errors/hierarchy.ts#L41)

###### Inherited from

[`EntityResolverError`](#abstract-entityresolvererror).[`code`](#code)

##### statusCode

```ts
readonly statusCode: number;
```

Defined in: [errors/hierarchy.ts:42](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/errors/hierarchy.ts#L42)

###### Inherited from

[`EntityResolverError`](#abstract-entityresolvererror).[`statusCode`](#statuscode)

##### context

```ts
readonly context: ErrorContext;
```

Defined in: [errors/hierarchy.ts:43](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/errors/hierarchy.ts#L43)

###### Inherited from

[`EntityResolverError`](#abstract-entityresolvererror).[`context`](#context)

##### timestamp

```ts
readonly timestamp: string;
```

Defined in: [errors/hierarchy.ts:44](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/errors/hierarchy.ts#L44)

###### Inherited from

[`EntityResolverError`](#abstract-entityresolvererror).[`timestamp`](#timestamp)

#### Methods

##### toJSON()

```ts
toJSON(): Record<string, unknown>;
```

Defined in: [errors/hierarchy.ts:59](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/errors/hierarchy.ts#L59)

Safe JSON serialization — omits stack trace.

###### Returns

`Record`\<`string`, `unknown`\>

###### Inherited from

[`EntityResolverError`](#abstract-entityresolvererror).[`toJSON`](#tojson)

***

### ConvergenceError

Defined in: [errors/hierarchy.ts:139](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/errors/hierarchy.ts#L139)

Fellegi-Sunter EM convergence failure.

#### Extends

- [`EntityResolverError`](#abstract-entityresolvererror)

#### Constructors

##### Constructor

```ts
new ConvergenceError(message, context?): ConvergenceError;
```

Defined in: [errors/hierarchy.ts:140](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/errors/hierarchy.ts#L140)

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `message` | `string` |
| `context?` | [`ErrorContext`](#errorcontext) |

###### Returns

[`ConvergenceError`](#convergenceerror)

###### Overrides

[`EntityResolverError`](#abstract-entityresolvererror).[`constructor`](#constructor)

#### Properties

##### code

```ts
readonly code: string;
```

Defined in: [errors/hierarchy.ts:41](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/errors/hierarchy.ts#L41)

###### Inherited from

[`EntityResolverError`](#abstract-entityresolvererror).[`code`](#code)

##### statusCode

```ts
readonly statusCode: number;
```

Defined in: [errors/hierarchy.ts:42](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/errors/hierarchy.ts#L42)

###### Inherited from

[`EntityResolverError`](#abstract-entityresolvererror).[`statusCode`](#statuscode)

##### context

```ts
readonly context: ErrorContext;
```

Defined in: [errors/hierarchy.ts:43](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/errors/hierarchy.ts#L43)

###### Inherited from

[`EntityResolverError`](#abstract-entityresolvererror).[`context`](#context)

##### timestamp

```ts
readonly timestamp: string;
```

Defined in: [errors/hierarchy.ts:44](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/errors/hierarchy.ts#L44)

###### Inherited from

[`EntityResolverError`](#abstract-entityresolvererror).[`timestamp`](#timestamp)

#### Methods

##### toJSON()

```ts
toJSON(): Record<string, unknown>;
```

Defined in: [errors/hierarchy.ts:59](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/errors/hierarchy.ts#L59)

Safe JSON serialization — omits stack trace.

###### Returns

`Record`\<`string`, `unknown`\>

###### Inherited from

[`EntityResolverError`](#abstract-entityresolvererror).[`toJSON`](#tojson)

***

### LLMError

Defined in: [errors/hierarchy.ts:146](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/errors/hierarchy.ts#L146)

LLM/API integration failure.

#### Extends

- [`EntityResolverError`](#abstract-entityresolvererror)

#### Constructors

##### Constructor

```ts
new LLMError(message, context?): LLMError;
```

Defined in: [errors/hierarchy.ts:147](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/errors/hierarchy.ts#L147)

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `message` | `string` |
| `context?` | [`ErrorContext`](#errorcontext) |

###### Returns

[`LLMError`](#llmerror)

###### Overrides

[`EntityResolverError`](#abstract-entityresolvererror).[`constructor`](#constructor)

#### Properties

##### code

```ts
readonly code: string;
```

Defined in: [errors/hierarchy.ts:41](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/errors/hierarchy.ts#L41)

###### Inherited from

[`EntityResolverError`](#abstract-entityresolvererror).[`code`](#code)

##### statusCode

```ts
readonly statusCode: number;
```

Defined in: [errors/hierarchy.ts:42](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/errors/hierarchy.ts#L42)

###### Inherited from

[`EntityResolverError`](#abstract-entityresolvererror).[`statusCode`](#statuscode)

##### context

```ts
readonly context: ErrorContext;
```

Defined in: [errors/hierarchy.ts:43](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/errors/hierarchy.ts#L43)

###### Inherited from

[`EntityResolverError`](#abstract-entityresolvererror).[`context`](#context)

##### timestamp

```ts
readonly timestamp: string;
```

Defined in: [errors/hierarchy.ts:44](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/errors/hierarchy.ts#L44)

###### Inherited from

[`EntityResolverError`](#abstract-entityresolvererror).[`timestamp`](#timestamp)

#### Methods

##### toJSON()

```ts
toJSON(): Record<string, unknown>;
```

Defined in: [errors/hierarchy.ts:59](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/errors/hierarchy.ts#L59)

Safe JSON serialization — omits stack trace.

###### Returns

`Record`\<`string`, `unknown`\>

###### Inherited from

[`EntityResolverError`](#abstract-entityresolvererror).[`toJSON`](#tojson)

***

### AuthError

Defined in: [errors/hierarchy.ts:153](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/errors/hierarchy.ts#L153)

Authentication/authorization failure.

#### Extends

- [`EntityResolverError`](#abstract-entityresolvererror)

#### Constructors

##### Constructor

```ts
new AuthError(message, context?): AuthError;
```

Defined in: [errors/hierarchy.ts:154](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/errors/hierarchy.ts#L154)

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `message` | `string` |
| `context?` | [`ErrorContext`](#errorcontext) |

###### Returns

[`AuthError`](#autherror)

###### Overrides

[`EntityResolverError`](#abstract-entityresolvererror).[`constructor`](#constructor)

#### Properties

##### code

```ts
readonly code: string;
```

Defined in: [errors/hierarchy.ts:41](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/errors/hierarchy.ts#L41)

###### Inherited from

[`EntityResolverError`](#abstract-entityresolvererror).[`code`](#code)

##### statusCode

```ts
readonly statusCode: number;
```

Defined in: [errors/hierarchy.ts:42](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/errors/hierarchy.ts#L42)

###### Inherited from

[`EntityResolverError`](#abstract-entityresolvererror).[`statusCode`](#statuscode)

##### context

```ts
readonly context: ErrorContext;
```

Defined in: [errors/hierarchy.ts:43](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/errors/hierarchy.ts#L43)

###### Inherited from

[`EntityResolverError`](#abstract-entityresolvererror).[`context`](#context)

##### timestamp

```ts
readonly timestamp: string;
```

Defined in: [errors/hierarchy.ts:44](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/errors/hierarchy.ts#L44)

###### Inherited from

[`EntityResolverError`](#abstract-entityresolvererror).[`timestamp`](#timestamp)

#### Methods

##### toJSON()

```ts
toJSON(): Record<string, unknown>;
```

Defined in: [errors/hierarchy.ts:59](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/errors/hierarchy.ts#L59)

Safe JSON serialization — omits stack trace.

###### Returns

`Record`\<`string`, `unknown`\>

###### Inherited from

[`EntityResolverError`](#abstract-entityresolvererror).[`toJSON`](#tojson)

***

### RateLimitError

Defined in: [errors/hierarchy.ts:160](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/errors/hierarchy.ts#L160)

Rate limit exceeded.

#### Extends

- [`EntityResolverError`](#abstract-entityresolvererror)

#### Constructors

##### Constructor

```ts
new RateLimitError(
   message, 
   retryAfterSeconds, 
   context?
): RateLimitError;
```

Defined in: [errors/hierarchy.ts:163](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/errors/hierarchy.ts#L163)

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `message` | `string` |
| `retryAfterSeconds` | `number` |
| `context?` | [`ErrorContext`](#errorcontext) |

###### Returns

[`RateLimitError`](#ratelimiterror)

###### Overrides

[`EntityResolverError`](#abstract-entityresolvererror).[`constructor`](#constructor)

#### Properties

##### code

```ts
readonly code: string;
```

Defined in: [errors/hierarchy.ts:41](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/errors/hierarchy.ts#L41)

###### Inherited from

[`EntityResolverError`](#abstract-entityresolvererror).[`code`](#code)

##### statusCode

```ts
readonly statusCode: number;
```

Defined in: [errors/hierarchy.ts:42](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/errors/hierarchy.ts#L42)

###### Inherited from

[`EntityResolverError`](#abstract-entityresolvererror).[`statusCode`](#statuscode)

##### context

```ts
readonly context: ErrorContext;
```

Defined in: [errors/hierarchy.ts:43](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/errors/hierarchy.ts#L43)

###### Inherited from

[`EntityResolverError`](#abstract-entityresolvererror).[`context`](#context)

##### timestamp

```ts
readonly timestamp: string;
```

Defined in: [errors/hierarchy.ts:44](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/errors/hierarchy.ts#L44)

###### Inherited from

[`EntityResolverError`](#abstract-entityresolvererror).[`timestamp`](#timestamp)

##### retryAfterSeconds

```ts
readonly retryAfterSeconds: number;
```

Defined in: [errors/hierarchy.ts:161](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/errors/hierarchy.ts#L161)

#### Methods

##### toJSON()

```ts
toJSON(): Record<string, unknown>;
```

Defined in: [errors/hierarchy.ts:59](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/errors/hierarchy.ts#L59)

Safe JSON serialization — omits stack trace.

###### Returns

`Record`\<`string`, `unknown`\>

###### Inherited from

[`EntityResolverError`](#abstract-entityresolvererror).[`toJSON`](#tojson)

***

### InternalError

Defined in: [errors/hierarchy.ts:170](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/errors/hierarchy.ts#L170)

Internal invariant violation (should never happen — indicates a bug).

#### Extends

- [`EntityResolverError`](#abstract-entityresolvererror)

#### Constructors

##### Constructor

```ts
new InternalError(message, context?): InternalError;
```

Defined in: [errors/hierarchy.ts:171](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/errors/hierarchy.ts#L171)

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `message` | `string` |
| `context?` | [`ErrorContext`](#errorcontext) |

###### Returns

[`InternalError`](#internalerror)

###### Overrides

[`EntityResolverError`](#abstract-entityresolvererror).[`constructor`](#constructor)

#### Properties

##### code

```ts
readonly code: string;
```

Defined in: [errors/hierarchy.ts:41](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/errors/hierarchy.ts#L41)

###### Inherited from

[`EntityResolverError`](#abstract-entityresolvererror).[`code`](#code)

##### statusCode

```ts
readonly statusCode: number;
```

Defined in: [errors/hierarchy.ts:42](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/errors/hierarchy.ts#L42)

###### Inherited from

[`EntityResolverError`](#abstract-entityresolvererror).[`statusCode`](#statuscode)

##### context

```ts
readonly context: ErrorContext;
```

Defined in: [errors/hierarchy.ts:43](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/errors/hierarchy.ts#L43)

###### Inherited from

[`EntityResolverError`](#abstract-entityresolvererror).[`context`](#context)

##### timestamp

```ts
readonly timestamp: string;
```

Defined in: [errors/hierarchy.ts:44](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/errors/hierarchy.ts#L44)

###### Inherited from

[`EntityResolverError`](#abstract-entityresolvererror).[`timestamp`](#timestamp)

#### Methods

##### toJSON()

```ts
toJSON(): Record<string, unknown>;
```

Defined in: [errors/hierarchy.ts:59](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/errors/hierarchy.ts#L59)

Safe JSON serialization — omits stack trace.

###### Returns

`Record`\<`string`, `unknown`\>

###### Inherited from

[`EntityResolverError`](#abstract-entityresolvererror).[`toJSON`](#tojson)

***

### TFAdjustmentLookup

Defined in: [fellegi-sunter/tf-adjust.ts:133](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/fellegi-sunter/tf-adjust.ts#L133)

Pre-computed TF adjustment lookup for batch processing.

Both the legacy multiplicative factor and the raw document frequency are
kept. The weight-space correction reads the frequencies; the older factor is
retained because the streaming SQL path still applies it and callers depend
on the accessor.

#### Constructors

##### Constructor

```ts
new TFAdjustmentLookup(frequencies): TFAdjustmentLookup;
```

Defined in: [fellegi-sunter/tf-adjust.ts:139](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/fellegi-sunter/tf-adjust.ts#L139)

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `frequencies` | `Map`\<`string`, [`TermFrequency`](#termfrequency)[]\> |

###### Returns

[`TFAdjustmentLookup`](#tfadjustmentlookup)

#### Accessors

##### totalRecords

###### Get Signature

```ts
get totalRecords(): number;
```

Defined in: [fellegi-sunter/tf-adjust.ts:178](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/fellegi-sunter/tf-adjust.ts#L178)

Size of the corpus the frequencies were built over.

###### Returns

`number`

#### Methods

##### meanFrequency()

```ts
meanFrequency(field): number;
```

Defined in: [fellegi-sunter/tf-adjust.ts:166](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/fellegi-sunter/tf-adjust.ts#L166)

Average document frequency for a field, or 0 when it was never profiled.

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `field` | `string` |

###### Returns

`number`

##### getFrequency()

```ts
getFrequency(field, value): number;
```

Defined in: [fellegi-sunter/tf-adjust.ts:171](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/fellegi-sunter/tf-adjust.ts#L171)

Document frequency of a value, or 0 when the value never occurred.

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `field` | `string` |
| `value` | `unknown` |

###### Returns

`number`

##### getAdjustment()

```ts
getAdjustment(field, value): number;
```

Defined in: [fellegi-sunter/tf-adjust.ts:186](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/fellegi-sunter/tf-adjust.ts#L186)

Get the TF adjustment factor for a field-value pair.
Returns 1.0 (no adjustment) if the value is not in the lookup.

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `field` | `string` |
| `value` | `unknown` |

###### Returns

`number`

***

### IdentityStore

Defined in: [identity/identity-store.ts:206](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/identity/identity-store.ts#L206)

In-memory identity store with event log and provenance.

Thread-safe: all mutations are synchronous and produce events.
Replayable: events can be re-applied to reconstruct state.

#### Constructors

##### Constructor

```ts
new IdentityStore(): IdentityStore;
```

###### Returns

[`IdentityStore`](#identitystore)

#### Accessors

##### entityCount

###### Get Signature

```ts
get entityCount(): number;
```

Defined in: [identity/identity-store.ts:531](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/identity/identity-store.ts#L531)

Total entity count.

###### Returns

`number`

##### recordCount

###### Get Signature

```ts
get recordCount(): number;
```

Defined in: [identity/identity-store.ts:536](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/identity/identity-store.ts#L536)

Total record count.

###### Returns

`number`

##### edgeCount

###### Get Signature

```ts
get edgeCount(): number;
```

Defined in: [identity/identity-store.ts:541](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/identity/identity-store.ts#L541)

Total edge count.

###### Returns

`number`

##### eventCount

###### Get Signature

```ts
get eventCount(): number;
```

Defined in: [identity/identity-store.ts:546](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/identity/identity-store.ts#L546)

Total event count.

###### Returns

`number`

#### Methods

##### createEntity()

```ts
createEntity(
   goldenRecord, 
   confidence, 
   actor?, 
   trust?
): IdentityNode;
```

Defined in: [identity/identity-store.ts:236](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/identity/identity-store.ts#L236)

Create a new entity from a golden record.

###### Parameters

| Parameter | Type | Default value |
| ------ | ------ | ------ |
| `goldenRecord` | `Record`\<`string`, `unknown`\> | `undefined` |
| `confidence` | `number` | `undefined` |
| `actor?` | `string` | `'system'` |
| `trust?` | `number` | `1.0` |

###### Returns

[`IdentityNode`](#identitynode)

##### absorbRecord()

```ts
absorbRecord(
   entityId, 
   source, 
   payload, 
   naturalKey?, 
   actor?, 
   trust?
): SourceRecord;
```

Defined in: [identity/identity-store.ts:268](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/identity/identity-store.ts#L268)

Absorb a source record into an existing entity.

###### Parameters

| Parameter | Type | Default value |
| ------ | ------ | ------ |
| `entityId` | `string` | `undefined` |
| `source` | `string` | `undefined` |
| `payload` | `Record`\<`string`, `unknown`\> | `undefined` |
| `naturalKey?` | `string` | `undefined` |
| `actor?` | `string` | `'system'` |
| `trust?` | `number` | `1.0` |

###### Returns

[`SourceRecord`](#sourcerecord)

##### addEdge()

```ts
addEdge(
   sourceRecordId, 
   targetRecordId, 
   kind, 
   fieldScores, 
   actor?, 
   trust?
): EvidenceEdge;
```

Defined in: [identity/identity-store.ts:320](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/identity/identity-store.ts#L320)

Add an evidence edge between two records.

###### Parameters

| Parameter | Type | Default value |
| ------ | ------ | ------ |
| `sourceRecordId` | `string` | `undefined` |
| `targetRecordId` | `string` | `undefined` |
| `kind` | `"same_as"` \| `"conflicts_with"` | `undefined` |
| `fieldScores` | `Record`\<`string`, `number`\> | `undefined` |
| `actor?` | `string` | `'system'` |
| `trust?` | `number` | `1.0` |

###### Returns

[`EvidenceEdge`](#evidenceedge)

##### mergeEntities()

```ts
mergeEntities(
   survivorId, 
   absorbedIds, 
   actor?, 
   trust?
): IdentityNode;
```

Defined in: [identity/identity-store.ts:346](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/identity/identity-store.ts#L346)

Merge multiple entities into a single surviving entity.

###### Parameters

| Parameter | Type | Default value |
| ------ | ------ | ------ |
| `survivorId` | `string` | `undefined` |
| `absorbedIds` | readonly `string`[] | `undefined` |
| `actor?` | `string` | `'system'` |
| `trust?` | `number` | `1.0` |

###### Returns

[`IdentityNode`](#identitynode)

##### splitEntity()

```ts
splitEntity(
   entityId, 
   memberGroups, 
   actor?, 
   trust?
): IdentityNode[];
```

Defined in: [identity/identity-store.ts:425](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/identity/identity-store.ts#L425)

Split an entity into multiple independent entities.

###### Parameters

| Parameter | Type | Default value |
| ------ | ------ | ------ |
| `entityId` | `string` | `undefined` |
| `memberGroups` | readonly (readonly `string`[])[] | `undefined` |
| `actor?` | `string` | `'system'` |
| `trust?` | `number` | `1.0` |

###### Returns

[`IdentityNode`](#identitynode)[]

##### retireEntity()

```ts
retireEntity(
   entityId, 
   actor?, 
   trust?
): IdentityNode;
```

Defined in: [identity/identity-store.ts:478](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/identity/identity-store.ts#L478)

Retire an entity (mark as no longer active).

###### Parameters

| Parameter | Type | Default value |
| ------ | ------ | ------ |
| `entityId` | `string` | `undefined` |
| `actor?` | `string` | `'system'` |
| `trust?` | `number` | `1.0` |

###### Returns

[`IdentityNode`](#identitynode)

##### getEntity()

```ts
getEntity(entityId): IdentityNode | undefined;
```

Defined in: [identity/identity-store.ts:504](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/identity/identity-store.ts#L504)

Get an entity by ID.

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `entityId` | `string` |

###### Returns

[`IdentityNode`](#identitynode) \| `undefined`

##### getEntityRecords()

```ts
getEntityRecords(entityId): SourceRecord[];
```

Defined in: [identity/identity-store.ts:509](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/identity/identity-store.ts#L509)

Get all records for an entity.

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `entityId` | `string` |

###### Returns

[`SourceRecord`](#sourcerecord)[]

##### getEntityEvents()

```ts
getEntityEvents(entityId): IdentityEvent[];
```

Defined in: [identity/identity-store.ts:516](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/identity/identity-store.ts#L516)

Get all events for an entity (audit trail).

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `entityId` | `string` |

###### Returns

[`IdentityEvent`](#identityevent)[]

##### getEventLog()

```ts
getEventLog(): readonly IdentityEvent[];
```

Defined in: [identity/identity-store.ts:521](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/identity/identity-store.ts#L521)

Get the complete event log.

###### Returns

readonly [`IdentityEvent`](#identityevent)[]

##### getActiveEntities()

```ts
getActiveEntities(): IdentityNode[];
```

Defined in: [identity/identity-store.ts:526](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/identity/identity-store.ts#L526)

Get all active entities.

###### Returns

[`IdentityNode`](#identitynode)[]

***

### LLMProviderError

Defined in: [llm/providers.ts:112](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/llm/providers.ts#L112)

Thrown for transport and protocol failures.

#### Extends

- `Error`

#### Constructors

##### Constructor

```ts
new LLMProviderError(
   message, 
   status?, 
   retryable?
): LLMProviderError;
```

Defined in: [llm/providers.ts:116](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/llm/providers.ts#L116)

###### Parameters

| Parameter | Type | Default value |
| ------ | ------ | ------ |
| `message` | `string` | `undefined` |
| `status?` | `number` | `0` |
| `retryable?` | `boolean` | `false` |

###### Returns

[`LLMProviderError`](#llmprovidererror)

###### Overrides

`Error.constructor`

#### Properties

##### status

```ts
readonly status: number;
```

Defined in: [llm/providers.ts:113](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/llm/providers.ts#L113)

##### retryable

```ts
readonly retryable: boolean;
```

Defined in: [llm/providers.ts:114](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/llm/providers.ts#L114)

***

### IdfCosineScorer

Defined in: [matching/corpus-stats.ts:122](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/matching/corpus-stats.ts#L122)

IDF-weighted cosine similarity against a fixed corpus.

One instance serves one pipeline run: it holds the corpus statistics and a
vector cache, so a value that appears in a thousand candidate pairs is
tokenised and weighted once. The cache is keyed by the field's raw text and
is bounded by the number of distinct values in the corpus, not by the number
of pairs.

#### Constructors

##### Constructor

```ts
new IdfCosineScorer(statistics): IdfCosineScorer;
```

Defined in: [matching/corpus-stats.ts:125](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/matching/corpus-stats.ts#L125)

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `statistics` | [`CorpusStatistics`](#corpusstatistics) |

###### Returns

[`IdfCosineScorer`](#idfcosinescorer)

#### Methods

##### score()

```ts
score(
   field, 
   left, 
   right
): number;
```

Defined in: [matching/corpus-stats.ts:137](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/matching/corpus-stats.ts#L137)

Cosine similarity of two field values' IDF-weighted token vectors.

A value scoring 1.0 shares exactly the same tokens, weighted identically;
a shared rare token moves the score much further than a shared common one.
Values with no tokens score 0 — absence is not agreement.

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `field` | `string` |
| `left` | `unknown` |
| `right` | `unknown` |

###### Returns

`number`

###### Throws

ValidationError if the field was never profiled, because a silent
  0 would report "no evidence" for a configuration mistake.

***

### EmbeddingCosineScorer

Defined in: [matching/embedding-cosine.ts:237](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/matching/embedding-cosine.ts#L237)

Cosine similarity over prepared vectors.

Scores are in [-1, 1]: unrelated text embedding models place unrelated
strings near orthogonal, so a negative cosine is a real answer rather than
an error. A blank or absent value scores 0 — absence is not agreement — and
a field that was never prepared throws, because a silent 0 would report "no
evidence" for a configuration mistake.

#### Constructors

##### Constructor

```ts
new EmbeddingCosineScorer(
   providerName, 
   fields, 
   vectors, 
   sourceFields
): EmbeddingCosineScorer;
```

Defined in: [matching/embedding-cosine.ts:241](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/matching/embedding-cosine.ts#L241)

###### Parameters

| Parameter | Type | Description |
| ------ | ------ | ------ |
| `providerName` | `string` | - |
| `fields` | readonly `string`[] | Fields the run prepared vectors for. |
| `vectors` | `ReadonlyMap`\<`string`, [`EmbeddingVector`](#embeddingvector)\> | - |
| `sourceFields` | `ReadonlyMap`\<`string`, readonly `string`[]\> | Per-field source fields; every prepared field has an entry. |

###### Returns

[`EmbeddingCosineScorer`](#embeddingcosinescorer)

#### Properties

##### fields

```ts
readonly fields: readonly string[];
```

Defined in: [matching/embedding-cosine.ts:244](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/matching/embedding-cosine.ts#L244)

Fields the run prepared vectors for.

#### Methods

##### textOf()

```ts
textOf(field, record): string;
```

Defined in: [matching/embedding-cosine.ts:260](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/matching/embedding-cosine.ts#L260)

Composed text a comparison reads from a record.

The same helper feeds preparation, the JavaScript scoring path and the SQL
vector table, so the three cannot disagree about which text a vector
belongs to.

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `field` | `string` |
| `record` | `Record`\<`string`, `unknown`\> |

###### Returns

`string`

##### score()

```ts
score(
   field, 
   left, 
   right
): number;
```

Defined in: [matching/embedding-cosine.ts:271](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/matching/embedding-cosine.ts#L271)

Cosine similarity of two field values' embeddings.

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `field` | `string` |
| `left` | `unknown` |
| `right` | `unknown` |

###### Returns

`number`

###### Throws

ValidationError if the field was never prepared.

##### vectorOf()

```ts
vectorOf(field, value): EmbeddingVector | undefined;
```

Defined in: [matching/embedding-cosine.ts:288](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/matching/embedding-cosine.ts#L288)

Prepared vector for a field value, or `undefined` when the value was blank
(and therefore never embedded).

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `field` | `string` |
| `value` | `unknown` |

###### Returns

[`EmbeddingVector`](#embeddingvector) \| `undefined`

***

### MemoryConfigStore

Defined in: [memory/config-store.ts:11](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/memory/config-store.ts#L11)

Persistence contract for pipeline configurations.
Enables saving, loading, and listing named configurations
across runs — critical for reproducible entity resolution workflows.

#### Implements

- [`IConfigStore`](#iconfigstore)

#### Constructors

##### Constructor

```ts
new MemoryConfigStore(): MemoryConfigStore;
```

###### Returns

[`MemoryConfigStore`](#memoryconfigstore)

#### Methods

##### load()

```ts
load(name): Promise<StoredConfig | null>;
```

Defined in: [memory/config-store.ts:18](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/memory/config-store.ts#L18)

Load a named configuration. Returns null if not found.

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `name` | `string` |

###### Returns

`Promise`\<[`StoredConfig`](#storedconfig) \| `null`\>

###### Implementation of

[`IConfigStore`](#iconfigstore).[`load`](#load)

##### save()

```ts
save(name, config): Promise<void>;
```

Defined in: [memory/config-store.ts:30](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/memory/config-store.ts#L30)

Save (upsert) a named configuration.

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `name` | `string` |
| `config` | [`PipelineConfig`](#pipelineconfig) |

###### Returns

`Promise`\<`void`\>

###### Implementation of

[`IConfigStore`](#iconfigstore).[`save`](#save)

##### list()

```ts
list(): Promise<string[]>;
```

Defined in: [memory/config-store.ts:41](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/memory/config-store.ts#L41)

List all saved configuration names.

###### Returns

`Promise`\<`string`[]\>

###### Implementation of

[`IConfigStore`](#iconfigstore).[`list`](#list)

##### delete()

```ts
delete(name): Promise<void>;
```

Defined in: [memory/config-store.ts:46](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/memory/config-store.ts#L46)

Delete a named configuration. Idempotent.

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `name` | `string` |

###### Returns

`Promise`\<`void`\>

###### Implementation of

[`IConfigStore`](#iconfigstore).[`delete`](#delete)

***

### MemoryEntityStore

Defined in: [memory/entity-store.ts:18](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/memory/entity-store.ts#L18)

Persistence contract for the entity graph.

All implementations must handle the following semantics:
- `queryNeighbors`: returns entities that share at least one member record.
- `applyMerge`: atomic merge — after completion, `into` contains union of
  members, `from` no longer exists.
- `applySplit`: atomic split — after completion, original entity is gone,
  replaced by N new entities.
- `deleteEntity`: idempotent — deleting a non-existent entity is a no-op.

#### Implements

- [`IEntityStore`](#ientitystore)

#### Constructors

##### Constructor

```ts
new MemoryEntityStore(): MemoryEntityStore;
```

###### Returns

[`MemoryEntityStore`](#memoryentitystore)

#### Methods

##### getEntity()

```ts
getEntity(id): Promise<EntityRecord | null>;
```

Defined in: [memory/entity-store.ts:22](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/memory/entity-store.ts#L22)

Retrieve a single entity by its cluster ID. Returns null if not found.

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `id` | `string` |

###### Returns

`Promise`\<[`EntityRecord`](#entityrecord) \| `null`\>

###### Implementation of

[`IEntityStore`](#ientitystore).[`getEntity`](#getentity-1)

##### queryNeighbors()

```ts
queryNeighbors(id, hops?): Promise<EntityRecord[]>;
```

Defined in: [memory/entity-store.ts:28](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/memory/entity-store.ts#L28)

Find neighboring entities via member overlap.

###### Parameters

| Parameter | Type | Default value | Description |
| ------ | ------ | ------ | ------ |
| `id` | `string` | `undefined` | — starting entity |
| `hops?` | `number` | `1` | — how many levels of neighbor expansion (default: 1) |

###### Returns

`Promise`\<[`EntityRecord`](#entityrecord)[]\>

entities with overlapping memberIds, ordered by proximity

###### Implementation of

[`IEntityStore`](#ientitystore).[`queryNeighbors`](#queryneighbors)

##### upsertEntity()

```ts
upsertEntity(entity): Promise<void>;
```

Defined in: [memory/entity-store.ts:87](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/memory/entity-store.ts#L87)

Insert or update an entity record.

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `entity` | [`EntityRecord`](#entityrecord) |

###### Returns

`Promise`\<`void`\>

###### Implementation of

[`IEntityStore`](#ientitystore).[`upsertEntity`](#upsertentity)

##### deleteEntity()

```ts
deleteEntity(id): Promise<void>;
```

Defined in: [memory/entity-store.ts:96](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/memory/entity-store.ts#L96)

Remove an entity from the store. Idempotent.

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `id` | `string` |

###### Returns

`Promise`\<`void`\>

###### Implementation of

[`IEntityStore`](#ientitystore).[`deleteEntity`](#deleteentity)

##### applyMerge()

```ts
applyMerge(from, into): Promise<void>;
```

Defined in: [memory/entity-store.ts:101](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/memory/entity-store.ts#L101)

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

[`IEntityStore`](#ientitystore).[`applyMerge`](#applymerge)

##### applySplit()

```ts
applySplit(entityId, memberGroups): Promise<void>;
```

Defined in: [memory/entity-store.ts:111](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/memory/entity-store.ts#L111)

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

[`IEntityStore`](#ientitystore).[`applySplit`](#applysplit)

***

### SettingsCreator

Defined in: [pipeline/settings.ts:70](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pipeline/settings.ts#L70)

Builder for PipelineSettings with a fluent, self-documenting API.

Usage:
```typescript
const settings = new SettingsCreator('dedupe_only')
  .addComparison({ field: 'name', scorerName: 'ensemble', levels: [...] })
  .addBlockingRule({ fields: ['name'], transforms: ['lowercase'] })
  .withMatchThreshold(0.7)
  .build();
```

#### Constructors

##### Constructor

```ts
new SettingsCreator(linkType): SettingsCreator;
```

Defined in: [pipeline/settings.ts:82](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pipeline/settings.ts#L82)

Create a new SettingsCreator for the given link type.

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `linkType` | [`LinkType`](#linktype) |

###### Returns

[`SettingsCreator`](#settingscreator)

#### Methods

##### addComparison()

```ts
addComparison(spec): this;
```

Defined in: [pipeline/settings.ts:87](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pipeline/settings.ts#L87)

Add a field comparison specification.

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `spec` | [`ComparisonSpec`](#comparisonspec) |

###### Returns

`this`

##### addComparisons()

```ts
addComparisons(specs): this;
```

Defined in: [pipeline/settings.ts:93](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pipeline/settings.ts#L93)

Add multiple comparison specs at once.

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `specs` | readonly [`ComparisonSpec`](#comparisonspec)[] |

###### Returns

`this`

##### addBlockingRule()

```ts
addBlockingRule(pass): this;
```

Defined in: [pipeline/settings.ts:99](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pipeline/settings.ts#L99)

Add a blocking rule for candidate pair generation.

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `pass` | [`BlockingPass`](#blockingpass) |

###### Returns

`this`

##### addBlockingRules()

```ts
addBlockingRules(passes): this;
```

Defined in: [pipeline/settings.ts:105](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pipeline/settings.ts#L105)

Add multiple blocking rules at once.

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `passes` | readonly [`BlockingPass`](#blockingpass)[] |

###### Returns

`this`

##### withMatchThreshold()

```ts
withMatchThreshold(threshold): this;
```

Defined in: [pipeline/settings.ts:111](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pipeline/settings.ts#L111)

Set the match probability threshold.

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `threshold` | `number` |

###### Returns

`this`

##### withLinkType()

```ts
withLinkType(linkType): this;
```

Defined in: [pipeline/settings.ts:117](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pipeline/settings.ts#L117)

Set the link type (useful for cloning and changing).

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `linkType` | [`LinkType`](#linktype) |

###### Returns

`this`

##### withTermFrequencyAdjustment()

```ts
withTermFrequencyAdjustment(fields): this;
```

Defined in: [pipeline/settings.ts:123](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pipeline/settings.ts#L123)

Enable term frequency adjustment for the given fields.

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `fields` | `string`[] |

###### Returns

`this`

##### withUniqueIdColumn()

```ts
withUniqueIdColumn(column): this;
```

Defined in: [pipeline/settings.ts:129](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pipeline/settings.ts#L129)

Set the unique ID column name.

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `column` | `string` |

###### Returns

`this`

##### withEmConvergence()

```ts
withEmConvergence(epsilon): this;
```

Defined in: [pipeline/settings.ts:135](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pipeline/settings.ts#L135)

Set EM convergence epsilon.

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `epsilon` | `number` |

###### Returns

`this`

##### withMaxIterations()

```ts
withMaxIterations(iterations): this;
```

Defined in: [pipeline/settings.ts:141](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pipeline/settings.ts#L141)

Set maximum EM iterations.

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `iterations` | `number` |

###### Returns

`this`

##### withProbabilityTwoRandomRecordsMatch()

```ts
withProbabilityTwoRandomRecordsMatch(probability): this;
```

Defined in: [pipeline/settings.ts:147](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pipeline/settings.ts#L147)

Set estimated probability of two random records matching.

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `probability` | `number` |

###### Returns

`this`

##### fromAutoConfig()

```ts
fromAutoConfig(autoResult): this;
```

Defined in: [pipeline/settings.ts:156](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pipeline/settings.ts#L156)

Configure all settings from an auto-detection result.
Accepts the output of autoConfigure() for zero-config usage.

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `autoResult` | \{ `config`: [`PipelineConfig`](#pipelineconfig); \} |
| `autoResult.config` | [`PipelineConfig`](#pipelineconfig) |

###### Returns

`this`

##### build()

```ts
build(): PipelineSettings;
```

Defined in: [pipeline/settings.ts:171](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pipeline/settings.ts#L171)

Build an immutable PipelineSettings snapshot.
Validates that required fields are present.

###### Returns

[`PipelineSettings`](#pipelinesettings)

##### toJSON()

```ts
toJSON(): string;
```

Defined in: [pipeline/settings.ts:202](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pipeline/settings.ts#L202)

Serialize to JSON for persistence.

###### Returns

`string`

***

### SingleThreadPool

Defined in: [pipeline/worker-pool.ts:63](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pipeline/worker-pool.ts#L63)

Abstract worker pool interface. Platform packages (browser, node) implement
this with real threading. Core provides a single-threaded fallback that uses
Promise.all — correct but not parallel.

#### Implements

- [`IWorkerPool`](#iworkerpool)

#### Constructors

##### Constructor

```ts
new SingleThreadPool(config?): SingleThreadPool;
```

Defined in: [pipeline/worker-pool.ts:67](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pipeline/worker-pool.ts#L67)

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `config?` | [`WorkerPoolConfig`](#workerpoolconfig) |

###### Returns

[`SingleThreadPool`](#singlethreadpool)

#### Properties

##### maxWorkers

```ts
readonly maxWorkers: number;
```

Defined in: [pipeline/worker-pool.ts:64](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pipeline/worker-pool.ts#L64)

Maximum concurrent workers.

###### Implementation of

[`IWorkerPool`](#iworkerpool).[`maxWorkers`](#maxworkers-1)

#### Accessors

##### activeWorkers

###### Get Signature

```ts
get activeWorkers(): number;
```

Defined in: [pipeline/worker-pool.ts:71](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pipeline/worker-pool.ts#L71)

Number of active workers.

###### Returns

`number`

Number of active workers.

###### Implementation of

[`IWorkerPool`](#iworkerpool).[`activeWorkers`](#activeworkers)

#### Methods

##### executeAll()

```ts
executeAll<T>(tasks, processor): Promise<Map<number, T>>;
```

Defined in: [pipeline/worker-pool.ts:75](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pipeline/worker-pool.ts#L75)

Submit a batch of tasks for parallel execution.

###### Type Parameters

| Type Parameter |
| ------ |
| <a id="type-parameter-t-6"></a> `T` |

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `tasks` | \{ `id`: `number`; `payload`: `unknown`; \}[] |
| `processor` | [`TaskProcessor`](#taskprocessor)\<`T`\> |

###### Returns

`Promise`\<`Map`\<`number`, `T`\>\>

###### Implementation of

[`IWorkerPool`](#iworkerpool).[`executeAll`](#executeall)

##### terminate()

```ts
terminate(): void;
```

Defined in: [pipeline/worker-pool.ts:99](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pipeline/worker-pool.ts#L99)

Shut down all workers.

###### Returns

`void`

###### Implementation of

[`IWorkerPool`](#iworkerpool).[`terminate`](#terminate)

***

### StorageRegistry

Defined in: [storage/storage-registry.ts:20](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/storage/storage-registry.ts#L20)

Name → provider registry for storage engines.

Registration is fail-closed: duplicate names throw instead of silently
shadowing a built-in engine. `extend` returns a detached registry so a host
can add providers for one resolution without mutating a shared default.

#### Constructors

##### Constructor

```ts
new StorageRegistry(providers?): StorageRegistry;
```

Defined in: [storage/storage-registry.ts:23](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/storage/storage-registry.ts#L23)

###### Parameters

| Parameter | Type | Default value |
| ------ | ------ | ------ |
| `providers?` | readonly [`IStorageProvider`](#istorageprovider)\<`unknown`\>[] | `[]` |

###### Returns

[`StorageRegistry`](#storageregistry)

#### Methods

##### register()

```ts
register(provider): this;
```

Defined in: [storage/storage-registry.ts:28](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/storage/storage-registry.ts#L28)

Register a provider. Returns this registry for chaining.

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `provider` | [`IStorageProvider`](#istorageprovider) |

###### Returns

`this`

##### has()

```ts
has(name): boolean;
```

Defined in: [storage/storage-registry.ts:39](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/storage/storage-registry.ts#L39)

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `name` | `string` |

###### Returns

`boolean`

##### get()

```ts
get(name): IStorageProvider<unknown> | undefined;
```

Defined in: [storage/storage-registry.ts:43](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/storage/storage-registry.ts#L43)

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `name` | `string` |

###### Returns

[`IStorageProvider`](#istorageprovider)\<`unknown`\> \| `undefined`

##### list()

```ts
list(): string[];
```

Defined in: [storage/storage-registry.ts:48](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/storage/storage-registry.ts#L48)

Provider names in registration order.

###### Returns

`string`[]

##### extend()

```ts
extend(providers): StorageRegistry;
```

Defined in: [storage/storage-registry.ts:56](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/storage/storage-registry.ts#L56)

Return a new registry containing this registry's providers followed by
`providers`. The receiver is not mutated, and duplicate names still throw.

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `providers` | readonly [`IStorageProvider`](#istorageprovider)\<`unknown`\>[] |

###### Returns

[`StorageRegistry`](#storageregistry)

## Interfaces

### LabeledPair

Defined in: [active-learning/learner.ts:11](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/active-learning/learner.ts#L11)

A labeled pair: match (1) or non-match (0).

#### Properties

##### leftId

```ts
readonly leftId: number;
```

Defined in: [active-learning/learner.ts:12](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/active-learning/learner.ts#L12)

##### rightId

```ts
readonly rightId: number;
```

Defined in: [active-learning/learner.ts:13](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/active-learning/learner.ts#L13)

##### label

```ts
readonly label: number;
```

Defined in: [active-learning/learner.ts:14](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/active-learning/learner.ts#L14)

***

### ActiveLearningSession

Defined in: [active-learning/learner.ts:18](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/active-learning/learner.ts#L18)

Active learning session state.

#### Properties

##### labeledPairs

```ts
labeledPairs: LabeledPair[];
```

Defined in: [active-learning/learner.ts:19](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/active-learning/learner.ts#L19)

##### unlabeledPairs

```ts
unlabeledPairs: ScoredPair[];
```

Defined in: [active-learning/learner.ts:20](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/active-learning/learner.ts#L20)

##### iteration

```ts
iteration: number;
```

Defined in: [active-learning/learner.ts:21](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/active-learning/learner.ts#L21)

##### classifier

```ts
classifier: LogisticClassifier | null;
```

Defined in: [active-learning/learner.ts:22](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/active-learning/learner.ts#L22)

##### converged

```ts
converged: boolean;
```

Defined in: [active-learning/learner.ts:23](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/active-learning/learner.ts#L23)

***

### LogisticClassifier

Defined in: [active-learning/learner.ts:27](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/active-learning/learner.ts#L27)

Logistic regression classifier for match prediction.

#### Properties

##### weights

```ts
readonly weights: readonly number[];
```

Defined in: [active-learning/learner.ts:28](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/active-learning/learner.ts#L28)

##### bias

```ts
readonly bias: number;
```

Defined in: [active-learning/learner.ts:29](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/active-learning/learner.ts#L29)

##### accuracy

```ts
readonly accuracy: number;
```

Defined in: [active-learning/learner.ts:30](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/active-learning/learner.ts#L30)

***

### DetectedField

Defined in: [auto-config/detector.ts:27](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/auto-config/detector.ts#L27)

Detected field metadata.

#### Properties

##### name

```ts
readonly name: string;
```

Defined in: [auto-config/detector.ts:28](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/auto-config/detector.ts#L28)

##### semanticType

```ts
readonly semanticType: SemanticType;
```

Defined in: [auto-config/detector.ts:29](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/auto-config/detector.ts#L29)

##### confidence

```ts
readonly confidence: number;
```

Defined in: [auto-config/detector.ts:30](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/auto-config/detector.ts#L30)

##### cardinality

```ts
readonly cardinality: number;
```

Defined in: [auto-config/detector.ts:31](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/auto-config/detector.ts#L31)

##### nullRatio

```ts
readonly nullRatio: number;
```

Defined in: [auto-config/detector.ts:32](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/auto-config/detector.ts#L32)

##### isNumeric

```ts
readonly isNumeric: boolean;
```

Defined in: [auto-config/detector.ts:33](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/auto-config/detector.ts#L33)

##### avgLength

```ts
readonly avgLength: number;
```

Defined in: [auto-config/detector.ts:34](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/auto-config/detector.ts#L34)

##### sampleValues

```ts
readonly sampleValues: readonly string[];
```

Defined in: [auto-config/detector.ts:35](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/auto-config/detector.ts#L35)

##### shortCode?

```ts
readonly shortCode?: boolean;
```

Defined in: [auto-config/detector.ts:37](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/auto-config/detector.ts#L37)

Internal hint: alphanumeric short code, scored with q-grams.

##### unique?

```ts
readonly unique?: boolean;
```

Defined in: [auto-config/detector.ts:46](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/auto-config/detector.ts#L46)

Every value in the corpus is distinct.

A surrogate key carries no entity signal: across two sources the two id
spaces do not overlap, and within one table no two rows share it. Comparing
it adds a column of noise to the match weight, so it is left out of the
comparisons while remaining available to callers.

##### multiValue?

```ts
readonly multiValue?: boolean;
```

Defined in: [auto-config/detector.ts:48](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/auto-config/detector.ts#L48)

Internal hint: comma/semicolon-delimited multi-value field.

***

### AutoConfigResult

Defined in: [auto-config/detector.ts:52](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/auto-config/detector.ts#L52)

Complete auto-configuration result.

#### Properties

##### fields

```ts
readonly fields: readonly DetectedField[];
```

Defined in: [auto-config/detector.ts:53](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/auto-config/detector.ts#L53)

##### config

```ts
readonly config: PipelineConfig;
```

Defined in: [auto-config/detector.ts:54](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/auto-config/detector.ts#L54)

##### confidence

```ts
readonly confidence: number;
```

Defined in: [auto-config/detector.ts:55](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/auto-config/detector.ts#L55)

##### warnings

```ts
readonly warnings: readonly string[];
```

Defined in: [auto-config/detector.ts:56](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/auto-config/detector.ts#L56)

***

### BenchmarkDataset

Defined in: [benchmarks/datasets.ts:36](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/benchmarks/datasets.ts#L36)

A benchmark dataset with records and ground truth clusters.

#### Properties

##### name

```ts
readonly name: string;
```

Defined in: [benchmarks/datasets.ts:37](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/benchmarks/datasets.ts#L37)

##### description

```ts
readonly description: string;
```

Defined in: [benchmarks/datasets.ts:38](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/benchmarks/datasets.ts#L38)

##### type

```ts
readonly type: BenchmarkType;
```

Defined in: [benchmarks/datasets.ts:40](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/benchmarks/datasets.ts#L40)

Whether this is a deduplication or record_linkage problem.

##### recordCount

```ts
readonly recordCount: number;
```

Defined in: [benchmarks/datasets.ts:41](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/benchmarks/datasets.ts#L41)

##### trueMatchCount

```ts
readonly trueMatchCount: number;
```

Defined in: [benchmarks/datasets.ts:42](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/benchmarks/datasets.ts#L42)

##### records

```ts
readonly records: RawRecord[];
```

Defined in: [benchmarks/datasets.ts:43](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/benchmarks/datasets.ts#L43)

##### groundTruth

```ts
readonly groundTruth: Map<string, number[]>;
```

Defined in: [benchmarks/datasets.ts:44](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/benchmarks/datasets.ts#L44)

##### leftIndices?

```ts
readonly leftIndices?: readonly number[];
```

Defined in: [benchmarks/datasets.ts:46](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/benchmarks/datasets.ts#L46)

For record_linkage: which records belong to the left dataset (indices).

##### rightIndices?

```ts
readonly rightIndices?: readonly number[];
```

Defined in: [benchmarks/datasets.ts:48](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/benchmarks/datasets.ts#L48)

For record_linkage: which records belong to the right dataset (indices).

***

### BenchmarkResult

Defined in: [benchmarks/datasets.ts:52](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/benchmarks/datasets.ts#L52)

Result of running a benchmark.

#### Properties

##### dataset

```ts
readonly dataset: string;
```

Defined in: [benchmarks/datasets.ts:53](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/benchmarks/datasets.ts#L53)

##### recordCount

```ts
readonly recordCount: number;
```

Defined in: [benchmarks/datasets.ts:54](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/benchmarks/datasets.ts#L54)

##### trueMatchCount

```ts
readonly trueMatchCount: number;
```

Defined in: [benchmarks/datasets.ts:55](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/benchmarks/datasets.ts#L55)

##### foundMatchCount

```ts
readonly foundMatchCount: number;
```

Defined in: [benchmarks/datasets.ts:56](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/benchmarks/datasets.ts#L56)

##### purity

```ts
readonly purity: number;
```

Defined in: [benchmarks/datasets.ts:57](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/benchmarks/datasets.ts#L57)

##### completeness

```ts
readonly completeness: number;
```

Defined in: [benchmarks/datasets.ts:58](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/benchmarks/datasets.ts#L58)

##### executionTimeMs

```ts
readonly executionTimeMs: number;
```

Defined in: [benchmarks/datasets.ts:59](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/benchmarks/datasets.ts#L59)

***

### BlockingAnalysisResult

Defined in: [blocking/analyzer.ts:10](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/blocking/analyzer.ts#L10)

Result of blocking rule analysis.

#### Properties

##### estimatedPairCount

```ts
readonly estimatedPairCount: number;
```

Defined in: [blocking/analyzer.ts:12](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/blocking/analyzer.ts#L12)

Estimated number of pairs this rule will generate (sampling-based).

##### estimatedReductionRatio

```ts
readonly estimatedReductionRatio: number;
```

Defined in: [blocking/analyzer.ts:14](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/blocking/analyzer.ts#L14)

Reduction ratio estimate.

##### hasSkewedBlocks

```ts
readonly hasSkewedBlocks: boolean;
```

Defined in: [blocking/analyzer.ts:16](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/blocking/analyzer.ts#L16)

Whether any blocks are skewed (one block dominates).

##### maxBlockRatio

```ts
readonly maxBlockRatio: number;
```

Defined in: [blocking/analyzer.ts:18](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/blocking/analyzer.ts#L18)

The size ratio of the largest block vs average.

##### warning?

```ts
readonly warning?: string;
```

Defined in: [blocking/analyzer.ts:20](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/blocking/analyzer.ts#L20)

Human-readable warning if skew is detected.

***

### BlockingPredicate

Defined in: [blocking/composable.ts:17](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/blocking/composable.ts#L17)

A single field-value based blocking predicate.

#### Methods

##### blockKey()

```ts
blockKey(record): string | null;
```

Defined in: [blocking/composable.ts:19](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/blocking/composable.ts#L19)

Blocking key from a record's field.

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `record` | `Record`\<`string`, `unknown`\> |

###### Returns

`string` \| `null`

***

### MetaBlockingConfig

Defined in: [blocking/meta-blocking.ts:246](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/blocking/meta-blocking.ts#L246)

#### Properties

##### fields?

```ts
readonly fields?: readonly string[];
```

Defined in: [blocking/meta-blocking.ts:248](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/blocking/meta-blocking.ts#L248)

Fields for token blocking.

##### weightingScheme?

```ts
readonly weightingScheme?: WeightingScheme;
```

Defined in: [blocking/meta-blocking.ts:250](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/blocking/meta-blocking.ts#L250)

Weighting scheme. Default: 'CBS'.

##### pruningMethod?

```ts
readonly pruningMethod?: PruningMethod;
```

Defined in: [blocking/meta-blocking.ts:252](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/blocking/meta-blocking.ts#L252)

Pruning method. Default: 'WEP'.

##### maxBlockSize?

```ts
readonly maxBlockSize?: number;
```

Defined in: [blocking/meta-blocking.ts:254](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/blocking/meta-blocking.ts#L254)

Block purging max size. Default: 500.

##### topK?

```ts
readonly topK?: number;
```

Defined in: [blocking/meta-blocking.ts:256](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/blocking/meta-blocking.ts#L256)

Top-K for CEP/CNP methods. Default: 10.

***

### SuffixArraysConfig

Defined in: [blocking/strategies-pyjedai.ts:87](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/blocking/strategies-pyjedai.ts#L87)

#### Properties

##### fields?

```ts
readonly fields?: readonly string[];
```

Defined in: [blocking/strategies-pyjedai.ts:88](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/blocking/strategies-pyjedai.ts#L88)

##### suffixLength?

```ts
readonly suffixLength?: number;
```

Defined in: [blocking/strategies-pyjedai.ts:90](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/blocking/strategies-pyjedai.ts#L90)

Minimum suffix length. Default: 6.

##### maxBlockSize?

```ts
readonly maxBlockSize?: number;
```

Defined in: [blocking/strategies-pyjedai.ts:92](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/blocking/strategies-pyjedai.ts#L92)

Maximum block size (drops oversized blocks). Default: 53.

***

### ExtendedSuffixArraysConfig

Defined in: [blocking/strategies-pyjedai.ts:151](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/blocking/strategies-pyjedai.ts#L151)

#### Properties

##### fields?

```ts
readonly fields?: readonly string[];
```

Defined in: [blocking/strategies-pyjedai.ts:152](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/blocking/strategies-pyjedai.ts#L152)

##### minLength?

```ts
readonly minLength?: number;
```

Defined in: [blocking/strategies-pyjedai.ts:154](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/blocking/strategies-pyjedai.ts#L154)

Minimum ngram length. Default: 6.

##### maxBlockSize?

```ts
readonly maxBlockSize?: number;
```

Defined in: [blocking/strategies-pyjedai.ts:156](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/blocking/strategies-pyjedai.ts#L156)

Maximum block size. Default: 39.

***

### ExtendedQGramsConfig

Defined in: [blocking/strategies-pyjedai.ts:222](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/blocking/strategies-pyjedai.ts#L222)

#### Properties

##### fields?

```ts
readonly fields?: readonly string[];
```

Defined in: [blocking/strategies-pyjedai.ts:223](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/blocking/strategies-pyjedai.ts#L223)

##### qgrams?

```ts
readonly qgrams?: number;
```

Defined in: [blocking/strategies-pyjedai.ts:225](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/blocking/strategies-pyjedai.ts#L225)

Q-gram size. Default: 6.

##### threshold?

```ts
readonly threshold?: number;
```

Defined in: [blocking/strategies-pyjedai.ts:231](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/blocking/strategies-pyjedai.ts#L231)

Threshold for q-gram combination generation.
At each recursive level, generates q-gram combinations
with cumulative proportion >= threshold. Default: 0.95.

##### maxCombinations?

```ts
readonly maxCombinations?: number;
```

Defined in: [blocking/strategies-pyjedai.ts:233](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/blocking/strategies-pyjedai.ts#L233)

Maximum number of q-gram combinations per entity. Default: 15.

***

### TfIdfBlockingConfig

Defined in: [blocking/tfidf-blocking.ts:87](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/blocking/tfidf-blocking.ts#L87)

Configuration for TF-IDF blocking.

#### Properties

##### fields

```ts
readonly fields: readonly string[];
```

Defined in: [blocking/tfidf-blocking.ts:89](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/blocking/tfidf-blocking.ts#L89)

Fields to tokenize for blocking.

##### topK?

```ts
readonly topK?: number;
```

Defined in: [blocking/tfidf-blocking.ts:91](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/blocking/tfidf-blocking.ts#L91)

Number of top-IDF tokens to use per record. Default: 3.

##### minTokenLength?

```ts
readonly minTokenLength?: number;
```

Defined in: [blocking/tfidf-blocking.ts:93](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/blocking/tfidf-blocking.ts#L93)

Minimum token length to consider. Default: 2.

***

### CandidatePair

Defined in: [blocking/types.ts:11](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/blocking/types.ts#L11)

A candidate pair of record IDs to be compared in the matching phase.

#### Properties

##### leftId

```ts
readonly leftId: number;
```

Defined in: [blocking/types.ts:12](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/blocking/types.ts#L12)

##### rightId

```ts
readonly rightId: number;
```

Defined in: [blocking/types.ts:13](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/blocking/types.ts#L13)

***

### BlockingConfig

Defined in: [blocking/types.ts:17](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/blocking/types.ts#L17)

Configuration for a blocking strategy.

#### Properties

##### fields?

```ts
readonly fields?: readonly string[];
```

Defined in: [blocking/types.ts:19](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/blocking/types.ts#L19)

Fields to block on.

##### passes?

```ts
readonly passes?: readonly BlockingPass[];
```

Defined in: [blocking/types.ts:21](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/blocking/types.ts#L21)

Number of passes for multi-pass strategies.

##### windowSize?

```ts
readonly windowSize?: number;
```

Defined in: [blocking/types.ts:23](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/blocking/types.ts#L23)

Window size for sorted neighborhood.

##### maxBlockSize?

```ts
readonly maxBlockSize?: number;
```

Defined in: [blocking/types.ts:27](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/blocking/types.ts#L27)

Maximum block size for token-based strategies. Blocks exceeding
 this are skipped to prevent O(n²) explosions from common tokens.
 Default: 1000.

##### transforms?

```ts
readonly transforms?: readonly BlockingTransform[];
```

Defined in: [blocking/types.ts:29](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/blocking/types.ts#L29)

Transforms to apply to blocking keys.

***

### BlockingPass

Defined in: [blocking/types.ts:46](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/blocking/types.ts#L46)

A single blocking pass in a multi-pass strategy.

#### Properties

##### fields

```ts
readonly fields: readonly string[];
```

Defined in: [blocking/types.ts:47](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/blocking/types.ts#L47)

##### transforms

```ts
readonly transforms: readonly BlockingTransform[];
```

Defined in: [blocking/types.ts:48](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/blocking/types.ts#L48)

##### strategy?

```ts
readonly strategy?: BlockingStrategy;
```

Defined in: [blocking/types.ts:50](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/blocking/types.ts#L50)

Key construction strategy. Defaults to `composite`.

##### minTokenLength?

```ts
readonly minTokenLength?: number;
```

Defined in: [blocking/types.ts:56](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/blocking/types.ts#L56)

Tokens shorter than this are dropped in `token` mode. Single characters
("a", "x") form the largest blocks and separate almost nothing, so they
cost pairs without adding recall.

##### maxTokenFrequency?

```ts
readonly maxTokenFrequency?: number;
```

Defined in: [blocking/types.ts:62](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/blocking/types.ts#L62)

Tokens occurring in more than this many records are dropped in `token`
mode — the token-blocking equivalent of a stop-word list. Without it the
ubiquitous words ("for", "and") expand to quadratic blocks.

***

### BlockingResult

Defined in: [blocking/types.ts:121](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/blocking/types.ts#L121)

Result of a blocking operation.

#### Properties

##### pairs

```ts
readonly pairs: readonly CandidatePair[];
```

Defined in: [blocking/types.ts:123](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/blocking/types.ts#L123)

Candidate pairs generated.

##### totalRecords

```ts
readonly totalRecords: number;
```

Defined in: [blocking/types.ts:125](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/blocking/types.ts#L125)

Total records processed.

##### reductionRatio

```ts
readonly reductionRatio: number;
```

Defined in: [blocking/types.ts:127](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/blocking/types.ts#L127)

Reduction ratio: 1 - (pairs / (n*(n-1)/2)).

##### blockCount

```ts
readonly blockCount: number;
```

Defined in: [blocking/types.ts:129](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/blocking/types.ts#L129)

This many clusters (blocks) were created.

***

### CenterClusteringOptions

Defined in: [clustering/algorithms-pyjedai.ts:174](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/clustering/algorithms-pyjedai.ts#L174)

Options for [centerClustering](#centerclustering).

#### Properties

##### threshold?

```ts
threshold?: number;
```

Defined in: [clustering/algorithms-pyjedai.ts:176](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/clustering/algorithms-pyjedai.ts#L176)

Edges with similarity **≤** this are discarded. Default 0.5.

***

### BestMatchClusteringOptions

Defined in: [clustering/algorithms-pyjedai.ts:290](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/clustering/algorithms-pyjedai.ts#L290)

#### Properties

##### threshold?

```ts
threshold?: number;
```

Defined in: [clustering/algorithms-pyjedai.ts:292](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/clustering/algorithms-pyjedai.ts#L292)

Edges with similarity **≤** this are discarded. Default 0.5.

##### sourceCount?

```ts
sourceCount?: number;
```

Defined in: [clustering/algorithms-pyjedai.ts:297](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/clustering/algorithms-pyjedai.ts#L297)

Number of D1 entities. When given, every pair must satisfy
`leftId < sourceCount <= rightId`, which is what makes the run CCER.

##### order?

```ts
order?: "reverse" | "inorder";
```

Defined in: [clustering/algorithms-pyjedai.ts:304](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/clustering/algorithms-pyjedai.ts#L304)

Ordering direction:
- `"inorder"`  — D1 → D2  (each D1 entity picks its best D2 match)
- `"reverse"`  — D2 → D1  (each D2 entity picks its best D1 match)
Default: `"inorder"`.

***

### MergeCenterClusteringOptions

Defined in: [clustering/algorithms-pyjedai.ts:388](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/clustering/algorithms-pyjedai.ts#L388)

Options for [mergeCenterClustering](#mergecenterclustering).

#### Properties

##### threshold?

```ts
threshold?: number;
```

Defined in: [clustering/algorithms-pyjedai.ts:390](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/clustering/algorithms-pyjedai.ts#L390)

Edges with similarity **≤** this are discarded. Default 0.5.

##### sourceCount?

```ts
sourceCount?: number;
```

Defined in: [clustering/algorithms-pyjedai.ts:395](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/clustering/algorithms-pyjedai.ts#L395)

Number of D1 entities. When given, every pair must satisfy
`leftId < sourceCount <= rightId`, which is what makes the run CCER.

***

### CorrelationClusteringOptions

Defined in: [clustering/algorithms-pyjedai.ts:464](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/clustering/algorithms-pyjedai.ts#L464)

Options for [correlationClustering](#correlationclustering).

#### Properties

##### initialThreshold?

```ts
initialThreshold?: number;
```

Defined in: [clustering/algorithms-pyjedai.ts:469](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/clustering/algorithms-pyjedai.ts#L469)

Initial threshold — edges below this are discarded for the initial
connected-components seeding. Default 0.5.

##### similarityThreshold?

```ts
similarityThreshold?: number;
```

Defined in: [clustering/algorithms-pyjedai.ts:474](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/clustering/algorithms-pyjedai.ts#L474)

Similarity above which two entities are considered "similar" for the
objective function. Default 0.8.

##### nonSimilarityThreshold?

```ts
nonSimilarityThreshold?: number;
```

Defined in: [clustering/algorithms-pyjedai.ts:479](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/clustering/algorithms-pyjedai.ts#L479)

Similarity below which two entities are considered "dissimilar" for the
objective function. Default 0.2.

##### moveLimit?

```ts
moveLimit?: number;
```

Defined in: [clustering/algorithms-pyjedai.ts:484](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/clustering/algorithms-pyjedai.ts#L484)

Maximum number of move types (0=change, 1=merge, 2=split).
Default 3 (all three enabled).

##### iterations?

```ts
iterations?: number;
```

Defined in: [clustering/algorithms-pyjedai.ts:488](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/clustering/algorithms-pyjedai.ts#L488)

Number of iterative improvement steps. Default 100.

##### seed?

```ts
seed?: number;
```

Defined in: [clustering/algorithms-pyjedai.ts:492](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/clustering/algorithms-pyjedai.ts#L492)

Random seed for reproducibility. Default 42.

***

### CutClusteringOptions

Defined in: [clustering/algorithms-pyjedai.ts:714](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/clustering/algorithms-pyjedai.ts#L714)

Options for [cutClustering](#cutclustering).

#### Properties

##### threshold?

```ts
threshold?: number;
```

Defined in: [clustering/algorithms-pyjedai.ts:716](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/clustering/algorithms-pyjedai.ts#L716)

Edges with similarity **≤** this are discarded. Default 0.5.

##### alpha?

```ts
alpha?: number;
```

Defined in: [clustering/algorithms-pyjedai.ts:721](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/clustering/algorithms-pyjedai.ts#L721)

Alpha weight for the sink node. All edges from the sink to every real node
have weight `alpha`. Lower values lead to more splitting. Default 0.2.

***

### MarkovClusteringOptions

Defined in: [clustering/algorithms-pyjedai.ts:1109](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/clustering/algorithms-pyjedai.ts#L1109)

Options for [markovClustering](#markovclustering).

#### Properties

##### threshold?

```ts
threshold?: number;
```

Defined in: [clustering/algorithms-pyjedai.ts:1111](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/clustering/algorithms-pyjedai.ts#L1111)

Edges with similarity **≤** this are discarded from initial matrix. Default 0.5.

##### clusterThreshold?

```ts
clusterThreshold?: number;
```

Defined in: [clustering/algorithms-pyjedai.ts:1116](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/clustering/algorithms-pyjedai.ts#L1116)

Minimum cluster edge weight to include in the final graph.
Default 0.001.

##### convergenceThreshold?

```ts
convergenceThreshold?: number;
```

Defined in: [clustering/algorithms-pyjedai.ts:1121](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/clustering/algorithms-pyjedai.ts#L1121)

Element-wise delta below which the matrix is considered to have reached
equilibrium. Default 0.00001.

##### maxIterations?

```ts
maxIterations?: number;
```

Defined in: [clustering/algorithms-pyjedai.ts:1125](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/clustering/algorithms-pyjedai.ts#L1125)

Max expansion/inflation iterations. Default 10.

##### expansionPower?

```ts
expansionPower?: number;
```

Defined in: [clustering/algorithms-pyjedai.ts:1129](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/clustering/algorithms-pyjedai.ts#L1129)

Expansion power (matrix exponent). Default 2.

##### inflationPower?

```ts
inflationPower?: number;
```

Defined in: [clustering/algorithms-pyjedai.ts:1133](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/clustering/algorithms-pyjedai.ts#L1133)

Inflation power (element-wise). Default 2.

***

### KiralyMSMOptions

Defined in: [clustering/algorithms-pyjedai.ts:1282](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/clustering/algorithms-pyjedai.ts#L1282)

Options for [kiralyMSMClustering](#kiralymsmclustering).

#### Properties

##### threshold?

```ts
threshold?: number;
```

Defined in: [clustering/algorithms-pyjedai.ts:1284](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/clustering/algorithms-pyjedai.ts#L1284)

Edges with similarity **≤** this are discarded. Default 0.1.

***

### RicochetSROptions

Defined in: [clustering/algorithms-pyjedai.ts:1499](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/clustering/algorithms-pyjedai.ts#L1499)

Options for [ricochetSRClustering](#ricochetsrclustering).

#### Properties

##### threshold?

```ts
threshold?: number;
```

Defined in: [clustering/algorithms-pyjedai.ts:1501](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/clustering/algorithms-pyjedai.ts#L1501)

Edges with similarity **≤** this are discarded. Default 0.5.

***

### RowColumnClusteringOptions

Defined in: [clustering/algorithms-pyjedai.ts:1717](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/clustering/algorithms-pyjedai.ts#L1717)

Options for [rowColumnClustering](#rowcolumnclustering).

#### Properties

##### threshold?

```ts
threshold?: number;
```

Defined in: [clustering/algorithms-pyjedai.ts:1719](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/clustering/algorithms-pyjedai.ts#L1719)

Edges with similarity **≤** this are discarded. Default 0.5.

***

### ClusteringResult

Defined in: [clustering/algorithms.ts:7](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/clustering/algorithms.ts#L7)

#### Properties

##### clusters

```ts
readonly clusters: ReadonlyMap<string, Cluster>;
```

Defined in: [clustering/algorithms.ts:8](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/clustering/algorithms.ts#L8)

##### singletons

```ts
readonly singletons: readonly number[];
```

Defined in: [clustering/algorithms.ts:9](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/clustering/algorithms.ts#L9)

##### metadata

```ts
readonly metadata: ClusteringMetadata;
```

Defined in: [clustering/algorithms.ts:10](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/clustering/algorithms.ts#L10)

***

### ClusteringMetadata

Defined in: [clustering/algorithms.ts:13](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/clustering/algorithms.ts#L13)

#### Properties

##### numClusters

```ts
readonly numClusters: number;
```

Defined in: [clustering/algorithms.ts:14](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/clustering/algorithms.ts#L14)

##### numSingletons

```ts
readonly numSingletons: number;
```

Defined in: [clustering/algorithms.ts:15](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/clustering/algorithms.ts#L15)

##### averageClusterSize

```ts
readonly averageClusterSize: number;
```

Defined in: [clustering/algorithms.ts:16](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/clustering/algorithms.ts#L16)

##### maxClusterSize

```ts
readonly maxClusterSize: number;
```

Defined in: [clustering/algorithms.ts:17](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/clustering/algorithms.ts#L17)

##### totalRecords

```ts
readonly totalRecords: number;
```

Defined in: [clustering/algorithms.ts:18](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/clustering/algorithms.ts#L18)

***

### NodeMetrics

Defined in: [clustering/graph-metrics.ts:17](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/clustering/graph-metrics.ts#L17)

Per-node metrics for a single record.

#### Properties

##### id

```ts
readonly id: number;
```

Defined in: [clustering/graph-metrics.ts:19](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/clustering/graph-metrics.ts#L19)

Entity ID.

##### degree

```ts
readonly degree: number;
```

Defined in: [clustering/graph-metrics.ts:21](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/clustering/graph-metrics.ts#L21)

Number of edges connected to this node (above threshold).

##### avgEdgeWeight

```ts
readonly avgEdgeWeight: number;
```

Defined in: [clustering/graph-metrics.ts:23](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/clustering/graph-metrics.ts#L23)

Average similarity score of this node's edges.

##### maxEdgeWeight

```ts
readonly maxEdgeWeight: number;
```

Defined in: [clustering/graph-metrics.ts:25](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/clustering/graph-metrics.ts#L25)

Maximum similarity score.

***

### ClusterMetrics

Defined in: [clustering/graph-metrics.ts:29](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/clustering/graph-metrics.ts#L29)

Metrics for a single cluster.

#### Properties

##### clusterId

```ts
readonly clusterId: string;
```

Defined in: [clustering/graph-metrics.ts:30](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/clustering/graph-metrics.ts#L30)

##### size

```ts
readonly size: number;
```

Defined in: [clustering/graph-metrics.ts:32](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/clustering/graph-metrics.ts#L32)

Number of entities in the cluster.

##### density

```ts
readonly density: number;
```

Defined in: [clustering/graph-metrics.ts:34](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/clustering/graph-metrics.ts#L34)

Cluster density: 2 * |edges| / (|nodes| * (|nodes| - 1)).

##### centrality

```ts
readonly centrality: number;
```

Defined in: [clustering/graph-metrics.ts:39](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/clustering/graph-metrics.ts#L39)

Cluster centrality: proportion of nodes with degree > average degree
within the cluster (star-shaped clusters have low centrality).

##### isConnected

```ts
readonly isConnected: boolean;
```

Defined in: [clustering/graph-metrics.ts:41](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/clustering/graph-metrics.ts#L41)

Whether this cluster is connected (all members reachable via edges).

***

### ClusterGraphMetrics

Defined in: [clustering/graph-metrics.ts:45](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/clustering/graph-metrics.ts#L45)

Aggregate metrics across all clusters.

#### Properties

##### nodes

```ts
readonly nodes: readonly NodeMetrics[];
```

Defined in: [clustering/graph-metrics.ts:47](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/clustering/graph-metrics.ts#L47)

Per-node metrics.

##### clusters

```ts
readonly clusters: readonly ClusterMetrics[];
```

Defined in: [clustering/graph-metrics.ts:49](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/clustering/graph-metrics.ts#L49)

Per-cluster metrics.

##### totalEntities

```ts
readonly totalEntities: number;
```

Defined in: [clustering/graph-metrics.ts:51](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/clustering/graph-metrics.ts#L51)

Total number of entities.

##### clusteredEntities

```ts
readonly clusteredEntities: number;
```

Defined in: [clustering/graph-metrics.ts:53](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/clustering/graph-metrics.ts#L53)

Total number of entities in non-singleton clusters.

##### maxClusterSize

```ts
readonly maxClusterSize: number;
```

Defined in: [clustering/graph-metrics.ts:55](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/clustering/graph-metrics.ts#L55)

Size of the largest cluster.

##### averageClusterSize

```ts
readonly averageClusterSize: number;
```

Defined in: [clustering/graph-metrics.ts:57](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/clustering/graph-metrics.ts#L57)

Average cluster size (excluding singletons).

##### singletonCount

```ts
readonly singletonCount: number;
```

Defined in: [clustering/graph-metrics.ts:59](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/clustering/graph-metrics.ts#L59)

Number of singletons (entities with no edges).

***

### ApiEmbeddingConfig

Defined in: [embedding/adapters.ts:8](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/embedding/adapters.ts#L8)

#### Properties

##### name

```ts
readonly name: string;
```

Defined in: [embedding/adapters.ts:9](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/embedding/adapters.ts#L9)

##### endpoint

```ts
readonly endpoint: string;
```

Defined in: [embedding/adapters.ts:10](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/embedding/adapters.ts#L10)

##### dimensions

```ts
readonly dimensions: number;
```

Defined in: [embedding/adapters.ts:11](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/embedding/adapters.ts#L11)

##### headers

```ts
readonly headers: Record<string, string>;
```

Defined in: [embedding/adapters.ts:12](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/embedding/adapters.ts#L12)

##### buildRequest

```ts
readonly buildRequest: EmbedRequestBuilder;
```

Defined in: [embedding/adapters.ts:13](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/embedding/adapters.ts#L13)

##### parseResponse

```ts
readonly parseResponse: EmbedResponseParser;
```

Defined in: [embedding/adapters.ts:14](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/embedding/adapters.ts#L14)

##### maxBatchSize?

```ts
readonly maxBatchSize?: number;
```

Defined in: [embedding/adapters.ts:15](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/embedding/adapters.ts#L15)

##### timeoutMs?

```ts
readonly timeoutMs?: number;
```

Defined in: [embedding/adapters.ts:16](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/embedding/adapters.ts#L16)

***

### ErrorContext

Defined in: [errors/hierarchy.ts:15](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/errors/hierarchy.ts#L15)

Structured error context attached to every EntityResolverError.

#### Properties

##### operation?

```ts
readonly operation?: string;
```

Defined in: [errors/hierarchy.ts:17](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/errors/hierarchy.ts#L17)

The operation that was in progress when the error occurred.

##### details?

```ts
readonly details?: Record<string, unknown>;
```

Defined in: [errors/hierarchy.ts:19](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/errors/hierarchy.ts#L19)

Additional key-value diagnostic data.

##### cause?

```ts
readonly cause?: unknown;
```

Defined in: [errors/hierarchy.ts:21](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/errors/hierarchy.ts#L21)

The original cause, if this error wraps another.

***

### SplitConfig

Defined in: [evaluation/cross-validate.ts:18](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/evaluation/cross-validate.ts#L18)

Split configuration.

#### Extended by

- [`CrossValidateConfig`](#crossvalidateconfig)

#### Properties

##### testFraction?

```ts
readonly testFraction?: number;
```

Defined in: [evaluation/cross-validate.ts:20](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/evaluation/cross-validate.ts#L20)

Test fraction (0.0–1.0). Default: 0.3.

##### seed?

```ts
readonly seed?: number;
```

Defined in: [evaluation/cross-validate.ts:22](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/evaluation/cross-validate.ts#L22)

Random seed for reproducibility.

***

### CrossValidateConfig

Defined in: [evaluation/cross-validate.ts:26](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/evaluation/cross-validate.ts#L26)

Cross-validation configuration.

#### Extends

- [`SplitConfig`](#splitconfig)

#### Properties

##### testFraction?

```ts
readonly testFraction?: number;
```

Defined in: [evaluation/cross-validate.ts:20](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/evaluation/cross-validate.ts#L20)

Test fraction (0.0–1.0). Default: 0.3.

###### Inherited from

[`SplitConfig`](#splitconfig).[`testFraction`](#testfraction)

##### seed?

```ts
readonly seed?: number;
```

Defined in: [evaluation/cross-validate.ts:22](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/evaluation/cross-validate.ts#L22)

Random seed for reproducibility.

###### Inherited from

[`SplitConfig`](#splitconfig).[`seed`](#seed-1)

##### folds?

```ts
readonly folds?: number;
```

Defined in: [evaluation/cross-validate.ts:28](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/evaluation/cross-validate.ts#L28)

Number of folds. Default: 5.

***

### FoldResult

Defined in: [evaluation/cross-validate.ts:32](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/evaluation/cross-validate.ts#L32)

A single fold's evaluation result.

#### Properties

##### fold

```ts
readonly fold: number;
```

Defined in: [evaluation/cross-validate.ts:33](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/evaluation/cross-validate.ts#L33)

##### trainingRecords

```ts
readonly trainingRecords: number;
```

Defined in: [evaluation/cross-validate.ts:34](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/evaluation/cross-validate.ts#L34)

##### testRecords

```ts
readonly testRecords: number;
```

Defined in: [evaluation/cross-validate.ts:35](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/evaluation/cross-validate.ts#L35)

##### pairwisePrecision

```ts
readonly pairwisePrecision: number;
```

Defined in: [evaluation/cross-validate.ts:36](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/evaluation/cross-validate.ts#L36)

##### pairwiseRecall

```ts
readonly pairwiseRecall: number;
```

Defined in: [evaluation/cross-validate.ts:37](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/evaluation/cross-validate.ts#L37)

##### pairwiseF1

```ts
readonly pairwiseF1: number;
```

Defined in: [evaluation/cross-validate.ts:38](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/evaluation/cross-validate.ts#L38)

##### clusterPrecision

```ts
readonly clusterPrecision: number;
```

Defined in: [evaluation/cross-validate.ts:39](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/evaluation/cross-validate.ts#L39)

##### clusterRecall

```ts
readonly clusterRecall: number;
```

Defined in: [evaluation/cross-validate.ts:40](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/evaluation/cross-validate.ts#L40)

##### clusterF1

```ts
readonly clusterF1: number;
```

Defined in: [evaluation/cross-validate.ts:41](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/evaluation/cross-validate.ts#L41)

***

### CrossValidateReport

Defined in: [evaluation/cross-validate.ts:45](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/evaluation/cross-validate.ts#L45)

Complete cross-validation report.

#### Properties

##### folds

```ts
readonly folds: readonly FoldResult[];
```

Defined in: [evaluation/cross-validate.ts:46](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/evaluation/cross-validate.ts#L46)

##### avgPairwiseF1

```ts
readonly avgPairwiseF1: number;
```

Defined in: [evaluation/cross-validate.ts:47](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/evaluation/cross-validate.ts#L47)

##### stdPairwiseF1

```ts
readonly stdPairwiseF1: number;
```

Defined in: [evaluation/cross-validate.ts:48](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/evaluation/cross-validate.ts#L48)

##### avgClusterF1

```ts
readonly avgClusterF1: number;
```

Defined in: [evaluation/cross-validate.ts:49](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/evaluation/cross-validate.ts#L49)

##### stdClusterF1

```ts
readonly stdClusterF1: number;
```

Defined in: [evaluation/cross-validate.ts:50](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/evaluation/cross-validate.ts#L50)

##### totalRecords

```ts
readonly totalRecords: number;
```

Defined in: [evaluation/cross-validate.ts:51](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/evaluation/cross-validate.ts#L51)

***

### TrainTestSplit

Defined in: [evaluation/cross-validate.ts:55](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/evaluation/cross-validate.ts#L55)

Result of train-test split.

#### Properties

##### train

```ts
readonly train: Record<string, unknown>[];
```

Defined in: [evaluation/cross-validate.ts:56](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/evaluation/cross-validate.ts#L56)

##### test

```ts
readonly test: Record<string, unknown>[];
```

Defined in: [evaluation/cross-validate.ts:57](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/evaluation/cross-validate.ts#L57)

##### trainIndices

```ts
readonly trainIndices: readonly number[];
```

Defined in: [evaluation/cross-validate.ts:58](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/evaluation/cross-validate.ts#L58)

##### testIndices

```ts
readonly testIndices: readonly number[];
```

Defined in: [evaluation/cross-validate.ts:59](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/evaluation/cross-validate.ts#L59)

***

### EvaluationMetrics

Defined in: [evaluation/metrics.ts:10](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/evaluation/metrics.ts#L10)

Complete evaluation metrics for a clustering result.

#### Properties

##### pairwisePrecision

```ts
readonly pairwisePrecision: number;
```

Defined in: [evaluation/metrics.ts:12](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/evaluation/metrics.ts#L12)

##### pairwiseRecall

```ts
readonly pairwiseRecall: number;
```

Defined in: [evaluation/metrics.ts:13](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/evaluation/metrics.ts#L13)

##### pairwiseF1

```ts
readonly pairwiseF1: number;
```

Defined in: [evaluation/metrics.ts:14](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/evaluation/metrics.ts#L14)

##### clusterPrecision

```ts
readonly clusterPrecision: number;
```

Defined in: [evaluation/metrics.ts:17](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/evaluation/metrics.ts#L17)

##### clusterRecall

```ts
readonly clusterRecall: number;
```

Defined in: [evaluation/metrics.ts:18](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/evaluation/metrics.ts#L18)

##### clusterF1

```ts
readonly clusterF1: number;
```

Defined in: [evaluation/metrics.ts:19](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/evaluation/metrics.ts#L19)

##### bCubedPrecision

```ts
readonly bCubedPrecision: number;
```

Defined in: [evaluation/metrics.ts:22](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/evaluation/metrics.ts#L22)

##### bCubedRecall

```ts
readonly bCubedRecall: number;
```

Defined in: [evaluation/metrics.ts:23](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/evaluation/metrics.ts#L23)

##### bCubedF1

```ts
readonly bCubedF1: number;
```

Defined in: [evaluation/metrics.ts:24](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/evaluation/metrics.ts#L24)

##### adjustedRandIndex

```ts
readonly adjustedRandIndex: number;
```

Defined in: [evaluation/metrics.ts:27](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/evaluation/metrics.ts#L27)

##### fowlkesMallowsIndex

```ts
readonly fowlkesMallowsIndex: number;
```

Defined in: [evaluation/metrics.ts:28](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/evaluation/metrics.ts#L28)

##### vMeasure

```ts
readonly vMeasure: number;
```

Defined in: [evaluation/metrics.ts:29](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/evaluation/metrics.ts#L29)

##### clusterHomogeneity

```ts
readonly clusterHomogeneity: number;
```

Defined in: [evaluation/metrics.ts:32](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/evaluation/metrics.ts#L32)

##### clusterCompleteness

```ts
readonly clusterCompleteness: number;
```

Defined in: [evaluation/metrics.ts:33](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/evaluation/metrics.ts#L33)

##### numPredictedClusters

```ts
readonly numPredictedClusters: number;
```

Defined in: [evaluation/metrics.ts:36](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/evaluation/metrics.ts#L36)

##### numReferenceClusters

```ts
readonly numReferenceClusters: number;
```

Defined in: [evaluation/metrics.ts:37](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/evaluation/metrics.ts#L37)

##### totalRecords

```ts
readonly totalRecords: number;
```

Defined in: [evaluation/metrics.ts:38](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/evaluation/metrics.ts#L38)

***

### ContinuousAggregationOptions

Defined in: [fellegi-sunter/continuous-tilt.ts:68](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/fellegi-sunter/continuous-tilt.ts#L68)

Options naming how the continuous aggregation is fitted.

#### Properties

##### prior?

```ts
readonly prior?: number;
```

Defined in: [fellegi-sunter/continuous-tilt.ts:70](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/fellegi-sunter/continuous-tilt.ts#L70)

Prior match probability used by the E-step and the intercept.

##### ridge?

```ts
readonly ridge?: number;
```

Defined in: [fellegi-sunter/continuous-tilt.ts:72](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/fellegi-sunter/continuous-tilt.ts#L72)

L2 penalty on the tilt weights.

##### iterations?

```ts
readonly iterations?: number;
```

Defined in: [fellegi-sunter/continuous-tilt.ts:74](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/fellegi-sunter/continuous-tilt.ts#L74)

Outer EM iterations.

##### samplePerSide?

```ts
readonly samplePerSide?: number;
```

Defined in: [fellegi-sunter/continuous-tilt.ts:76](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/fellegi-sunter/continuous-tilt.ts#L76)

Records sampled per side for the chance-pair expectation.

***

### ContinuousTiltModel

Defined in: [fellegi-sunter/continuous-tilt.ts:83](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/fellegi-sunter/continuous-tilt.ts#L83)

A fitted exponential-tilt model. Weights and intercept are log2 bits.

#### Properties

##### fields

```ts
readonly fields: readonly string[];
```

Defined in: [fellegi-sunter/continuous-tilt.ts:85](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/fellegi-sunter/continuous-tilt.ts#L85)

Comparison keys the weight vector is ordered by.

##### prior

```ts
readonly prior: number;
```

Defined in: [fellegi-sunter/continuous-tilt.ts:87](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/fellegi-sunter/continuous-tilt.ts#L87)

Prior match probability the fit used.

##### intercept

```ts
readonly intercept: number;
```

Defined in: [fellegi-sunter/continuous-tilt.ts:89](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/fellegi-sunter/continuous-tilt.ts#L89)

Intercept in log2 bits: `log2(prior/(1-prior)) - log2(Z)` in effect.

##### weights

```ts
readonly weights: readonly number[];
```

Defined in: [fellegi-sunter/continuous-tilt.ts:91](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/fellegi-sunter/continuous-tilt.ts#L91)

Per-field log2 odds weight on the raw comparison score.

##### iterations

```ts
readonly iterations: number;
```

Defined in: [fellegi-sunter/continuous-tilt.ts:93](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/fellegi-sunter/continuous-tilt.ts#L93)

Outer iterations actually consumed.

##### converged

```ts
readonly converged: boolean;
```

Defined in: [fellegi-sunter/continuous-tilt.ts:95](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/fellegi-sunter/continuous-tilt.ts#L95)

Whether the Newton M-step reached its fixed point.

***

### ContinuousAggregationHost

Defined in: [fellegi-sunter/continuous-tilt.ts:99](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/fellegi-sunter/continuous-tilt.ts#L99)

Anything with a comparison list — a `PipelineConfig` or a settings draft.

#### Properties

##### comparisons

```ts
readonly comparisons: readonly ComparisonSpec[];
```

Defined in: [fellegi-sunter/continuous-tilt.ts:100](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/fellegi-sunter/continuous-tilt.ts#L100)

***

### WaterfallChart

Defined in: [fellegi-sunter/diagnostics.ts:37](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/fellegi-sunter/diagnostics.ts#L37)

Complete waterfall chart data for a single record pair.

#### Properties

##### leftId

```ts
readonly leftId: number;
```

Defined in: [fellegi-sunter/diagnostics.ts:39](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/fellegi-sunter/diagnostics.ts#L39)

Left record index.

##### rightId

```ts
readonly rightId: number;
```

Defined in: [fellegi-sunter/diagnostics.ts:41](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/fellegi-sunter/diagnostics.ts#L41)

Right record index.

##### totalWeight

```ts
readonly totalWeight: number;
```

Defined in: [fellegi-sunter/diagnostics.ts:43](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/fellegi-sunter/diagnostics.ts#L43)

Final total match weight.

##### bars

```ts
readonly bars: readonly WaterfallBar[];
```

Defined in: [fellegi-sunter/diagnostics.ts:45](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/fellegi-sunter/diagnostics.ts#L45)

Per-field breakdown bars.

##### isMatch

```ts
readonly isMatch: boolean;
```

Defined in: [fellegi-sunter/diagnostics.ts:47](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/fellegi-sunter/diagnostics.ts#L47)

Whether this pair is classified as a match at the configured threshold.

***

### CurvePoint

Defined in: [fellegi-sunter/diagnostics.ts:102](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/fellegi-sunter/diagnostics.ts#L102)

A single point on the ROC/PR curve.

#### Properties

##### threshold

```ts
readonly threshold: number;
```

Defined in: [fellegi-sunter/diagnostics.ts:104](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/fellegi-sunter/diagnostics.ts#L104)

Threshold value.

##### truePositiveRate

```ts
readonly truePositiveRate: number;
```

Defined in: [fellegi-sunter/diagnostics.ts:106](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/fellegi-sunter/diagnostics.ts#L106)

True positive rate at this threshold.

##### falsePositiveRate

```ts
readonly falsePositiveRate: number;
```

Defined in: [fellegi-sunter/diagnostics.ts:108](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/fellegi-sunter/diagnostics.ts#L108)

False positive rate at this threshold.

##### precision

```ts
readonly precision: number;
```

Defined in: [fellegi-sunter/diagnostics.ts:110](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/fellegi-sunter/diagnostics.ts#L110)

Precision at this threshold.

##### recall

```ts
readonly recall: number;
```

Defined in: [fellegi-sunter/diagnostics.ts:112](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/fellegi-sunter/diagnostics.ts#L112)

Recall at this threshold.

##### f1

```ts
readonly f1: number;
```

Defined in: [fellegi-sunter/diagnostics.ts:114](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/fellegi-sunter/diagnostics.ts#L114)

F1 score at this threshold.

##### truePositives

```ts
readonly truePositives: number;
```

Defined in: [fellegi-sunter/diagnostics.ts:116](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/fellegi-sunter/diagnostics.ts#L116)

Number of true positives.

##### falsePositives

```ts
readonly falsePositives: number;
```

Defined in: [fellegi-sunter/diagnostics.ts:118](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/fellegi-sunter/diagnostics.ts#L118)

Number of false positives.

***

### ROCCurve

Defined in: [fellegi-sunter/diagnostics.ts:122](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/fellegi-sunter/diagnostics.ts#L122)

Complete ROC/PR curve with AUC computation.

#### Properties

##### points

```ts
readonly points: readonly CurvePoint[];
```

Defined in: [fellegi-sunter/diagnostics.ts:124](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/fellegi-sunter/diagnostics.ts#L124)

All curve points across the threshold sweep.

##### aucROC

```ts
readonly aucROC: number;
```

Defined in: [fellegi-sunter/diagnostics.ts:126](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/fellegi-sunter/diagnostics.ts#L126)

Area Under the ROC Curve (AUC-ROC).

##### aucPR

```ts
readonly aucPR: number;
```

Defined in: [fellegi-sunter/diagnostics.ts:128](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/fellegi-sunter/diagnostics.ts#L128)

Area Under the Precision-Recall Curve (AUC-PR).

##### optimalThreshold

```ts
readonly optimalThreshold: number;
```

Defined in: [fellegi-sunter/diagnostics.ts:130](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/fellegi-sunter/diagnostics.ts#L130)

Optimal threshold (maximizes F1).

##### optimalF1

```ts
readonly optimalF1: number;
```

Defined in: [fellegi-sunter/diagnostics.ts:132](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/fellegi-sunter/diagnostics.ts#L132)

F1 at optimal threshold.

***

### MUPoint

Defined in: [fellegi-sunter/diagnostics.ts:250](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/fellegi-sunter/diagnostics.ts#L250)

A single m/u parameter pair for a comparison level.

#### Properties

##### key

```ts
readonly key: string;
```

Defined in: [fellegi-sunter/diagnostics.ts:252](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/fellegi-sunter/diagnostics.ts#L252)

Comparison key in "field:level" format.

##### field

```ts
readonly field: string;
```

Defined in: [fellegi-sunter/diagnostics.ts:254](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/fellegi-sunter/diagnostics.ts#L254)

Field name.

##### level

```ts
readonly level: string;
```

Defined in: [fellegi-sunter/diagnostics.ts:256](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/fellegi-sunter/diagnostics.ts#L256)

Comparison level name.

##### mProbability

```ts
readonly mProbability: number;
```

Defined in: [fellegi-sunter/diagnostics.ts:258](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/fellegi-sunter/diagnostics.ts#L258)

m-probability: P(observation | records match).

##### uProbability

```ts
readonly uProbability: number;
```

Defined in: [fellegi-sunter/diagnostics.ts:260](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/fellegi-sunter/diagnostics.ts#L260)

u-probability: P(observation | records do not match).

##### matchWeight

```ts
readonly matchWeight: number;
```

Defined in: [fellegi-sunter/diagnostics.ts:262](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/fellegi-sunter/diagnostics.ts#L262)

Match weight contribution: log2(m/u).

***

### TFAdjustmentConfig

Defined in: [fellegi-sunter/diagnostics.ts:302](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/fellegi-sunter/diagnostics.ts#L302)

Configuration for term frequency adjustment.

#### Properties

##### minUValue?

```ts
readonly minUValue?: number;
```

Defined in: [fellegi-sunter/diagnostics.ts:305](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/fellegi-sunter/diagnostics.ts#L305)

Minimum u-value floor — prevents over-adjustment for extremely rare values.
 Splink default: 1e-6. Default: 1e-6.

##### floor?

```ts
readonly floor?: number;
```

Defined in: [fellegi-sunter/diagnostics.ts:308](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/fellegi-sunter/diagnostics.ts#L308)

Adjustment floor — minimum multiplier applied to weights.
 Values below this are clamped. Default: 0.01 (1% of original weight).

##### useGreatest?

```ts
readonly useGreatest?: boolean;
```

Defined in: [fellegi-sunter/diagnostics.ts:311](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/fellegi-sunter/diagnostics.ts#L311)

Whether to use GREATEST(tf_l, tf_r) — Splink's approach of using
 the MORE common value for the adjustment. Default: true.

***

### EMOptions

Defined in: [fellegi-sunter/em.ts:24](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/fellegi-sunter/em.ts#L24)

Configuration for the EM algorithm.

#### Properties

##### maxIterations?

```ts
readonly maxIterations?: number;
```

Defined in: [fellegi-sunter/em.ts:25](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/fellegi-sunter/em.ts#L25)

##### epsilon?

```ts
readonly epsilon?: number;
```

Defined in: [fellegi-sunter/em.ts:26](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/fellegi-sunter/em.ts#L26)

##### seed?

```ts
readonly seed?: number;
```

Defined in: [fellegi-sunter/em.ts:27](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/fellegi-sunter/em.ts#L27)

##### numRestarts?

```ts
readonly numRestarts?: number;
```

Defined in: [fellegi-sunter/em.ts:28](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/fellegi-sunter/em.ts#L28)

##### maxPairs?

```ts
readonly maxPairs?: number;
```

Defined in: [fellegi-sunter/em.ts:36](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/fellegi-sunter/em.ts#L36)

Maximum number of pairs to use for EM training.
When set, pairs are deterministically sampled (hash-based) to cap
training data size. This enables EM to run on large datasets without
O(N²) memory. Uses Splink-style hash-based sampling for reproducibility.
Default: undefined (no cap — uses all pairs).

##### fixedU?

```ts
readonly fixedU?: boolean;
```

Defined in: [fellegi-sunter/em.ts:46](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/fellegi-sunter/em.ts#L46)

Hold `u` fixed at its initial value.

`u` is the chance-agreement distribution, and a candidate set is the wrong
place to measure it: blockers emit pairs precisely because they agree, so
the empirical distribution among candidates is enriched exactly where `u`
should be rare. Callers pass `u` estimated from random record pairs and set
this flag so the M-step leaves it alone.

##### initialState?

```ts
readonly initialState?: {
  lambda?: number;
  m?: ReadonlyMap<string, number>;
  u?: ReadonlyMap<string, number>;
};
```

Defined in: [fellegi-sunter/em.ts:56](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/fellegi-sunter/em.ts#L56)

Starting point for the parameters.

Default initialisation (per-field exponential priors, see
`createDefaultParameters`) makes the first E-step assign almost every
candidate a high posterior on a small candidate set, after which λ
converges to "everything matches" and PAVA pools the levels. A caller that
knows the marginal level distribution supplies it here instead.

###### lambda?

```ts
readonly lambda?: number;
```

###### m?

```ts
readonly m?: ReadonlyMap<string, number>;
```

###### u?

```ts
readonly u?: ReadonlyMap<string, number>;
```

##### levelRanks?

```ts
readonly levelRanks?: ReadonlyMap<string, number>;
```

Defined in: [fellegi-sunter/em.ts:72](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/fellegi-sunter/em.ts#L72)

Explicit comparison-level ordering for the monotonicity projection.

Keyed by `field:level`; lower ranks are stronger evidence and `not_match`
is weaker than every configured level. Callers that own the comparison
specs supply this because the declared array order is the only place the
strength of a custom label such as `very_close` or `same_order` is known —
a name table cannot rank labels it has never seen. Without it, an unknown
label falls back to the lowest rank, which made PAVA pool it with
`not_match` and lose the configured ordering entirely.

***

### EMResult

Defined in: [fellegi-sunter/em.ts:76](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/fellegi-sunter/em.ts#L76)

Result of EM parameter estimation.

#### Properties

##### parameters

```ts
readonly parameters: FSParameters;
```

Defined in: [fellegi-sunter/em.ts:78](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/fellegi-sunter/em.ts#L78)

Estimated FS parameters.

##### iterations

```ts
readonly iterations: number;
```

Defined in: [fellegi-sunter/em.ts:80](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/fellegi-sunter/em.ts#L80)

Number of iterations performed.

##### converged

```ts
readonly converged: boolean;
```

Defined in: [fellegi-sunter/em.ts:82](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/fellegi-sunter/em.ts#L82)

Whether the algorithm converged (vs hit maxIterations).

##### logLikelihood

```ts
readonly logLikelihood: number;
```

Defined in: [fellegi-sunter/em.ts:84](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/fellegi-sunter/em.ts#L84)

Final log-likelihood.

##### logLikelihoodHistory

```ts
readonly logLikelihoodHistory: readonly number[];
```

Defined in: [fellegi-sunter/em.ts:86](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/fellegi-sunter/em.ts#L86)

History of log-likelihoods per iteration.

##### posteriors

```ts
readonly posteriors: readonly number[];
```

Defined in: [fellegi-sunter/em.ts:88](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/fellegi-sunter/em.ts#L88)

Per-pair posterior match probabilities from the final E-step.

***

### CorrelationWarning

Defined in: [fellegi-sunter/field-independence.ts:9](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/fellegi-sunter/field-independence.ts#L9)

Correlation warning for a pair of fields.

#### Properties

##### fieldA

```ts
readonly fieldA: string;
```

Defined in: [fellegi-sunter/field-independence.ts:10](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/fellegi-sunter/field-independence.ts#L10)

##### fieldB

```ts
readonly fieldB: string;
```

Defined in: [fellegi-sunter/field-independence.ts:11](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/fellegi-sunter/field-independence.ts#L11)

##### cramersV

```ts
readonly cramersV: number;
```

Defined in: [fellegi-sunter/field-independence.ts:13](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/fellegi-sunter/field-independence.ts#L13)

Cramér's V measure of association (0 = independent, 1 = perfect association).

##### severity

```ts
readonly severity: "low" | "medium" | "high";
```

Defined in: [fellegi-sunter/field-independence.ts:15](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/fellegi-sunter/field-independence.ts#L15)

Severity of the correlation violation.

***

### CorrelationReport

Defined in: [fellegi-sunter/field-independence.ts:21](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/fellegi-sunter/field-independence.ts#L21)

Complete field correlation report.

#### Properties

##### warnings

```ts
readonly warnings: readonly CorrelationWarning[];
```

Defined in: [fellegi-sunter/field-independence.ts:22](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/fellegi-sunter/field-independence.ts#L22)

##### hasSevereViolations

```ts
readonly hasSevereViolations: boolean;
```

Defined in: [fellegi-sunter/field-independence.ts:23](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/fellegi-sunter/field-independence.ts#L23)

***

### LevelTrainingResult

Defined in: [fellegi-sunter/level-training.ts:82](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/fellegi-sunter/level-training.ts#L82)

Result of training on level rows.

#### Properties

##### parameters

```ts
readonly parameters: FSParameters;
```

Defined in: [fellegi-sunter/level-training.ts:83](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/fellegi-sunter/level-training.ts#L83)

##### iterations

```ts
readonly iterations: number;
```

Defined in: [fellegi-sunter/level-training.ts:84](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/fellegi-sunter/level-training.ts#L84)

##### converged

```ts
readonly converged: boolean;
```

Defined in: [fellegi-sunter/level-training.ts:85](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/fellegi-sunter/level-training.ts#L85)

##### logLikelihood

```ts
readonly logLikelihood: number;
```

Defined in: [fellegi-sunter/level-training.ts:86](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/fellegi-sunter/level-training.ts#L86)

##### logLikelihoodHistory

```ts
readonly logLikelihoodHistory: readonly number[];
```

Defined in: [fellegi-sunter/level-training.ts:88](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/fellegi-sunter/level-training.ts#L88)

Log-likelihood at each EM iteration, as `estimateParameters` reports it.

##### posteriors

```ts
readonly posteriors: readonly number[];
```

Defined in: [fellegi-sunter/level-training.ts:90](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/fellegi-sunter/level-training.ts#L90)

Per-pair posterior match probabilities from the final E-step.

##### pairsUsed

```ts
readonly pairsUsed: number;
```

Defined in: [fellegi-sunter/level-training.ts:91](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/fellegi-sunter/level-training.ts#L91)

##### uSource

```ts
readonly uSource: "random-pairs" | "candidates";
```

Defined in: [fellegi-sunter/level-training.ts:93](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/fellegi-sunter/level-training.ts#L93)

How u was obtained: from the random-pair sample, or from the candidates.

***

### ChanceLevelBound

Defined in: [fellegi-sunter/level-training.ts:236](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/fellegi-sunter/level-training.ts#L236)

Sampling uncertainty of one chance-agreement level's weight.

#### Properties

##### field

```ts
readonly field: string;
```

Defined in: [fellegi-sunter/level-training.ts:238](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/fellegi-sunter/level-training.ts#L238)

Comparison key the level belongs to.

##### level

```ts
readonly level: string;
```

Defined in: [fellegi-sunter/level-training.ts:240](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/fellegi-sunter/level-training.ts#L240)

Configured level label, `not_match`, or `missing`.

##### count

```ts
readonly count: number;
```

Defined in: [fellegi-sunter/level-training.ts:242](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/fellegi-sunter/level-training.ts#L242)

Raw count in the uniform pair sample.

##### u

```ts
readonly u: number;
```

Defined in: [fellegi-sunter/level-training.ts:244](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/fellegi-sunter/level-training.ts#L244)

Smoothed chance frequency `u`, the value the estimator uses.

##### standardError

```ts
readonly standardError: number;
```

Defined in: [fellegi-sunter/level-training.ts:246](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/fellegi-sunter/level-training.ts#L246)

Plug-in standard error of `u` under the pair sample.

##### weightStandardErrorBits

```ts
readonly weightStandardErrorBits: number;
```

Defined in: [fellegi-sunter/level-training.ts:248](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/fellegi-sunter/level-training.ts#L248)

Delta-method standard error of the log2 weight `log2(m/u)`, in bits.

##### weightHalfWidth95Bits

```ts
readonly weightHalfWidth95Bits: number;
```

Defined in: [fellegi-sunter/level-training.ts:250](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/fellegi-sunter/level-training.ts#L250)

Half-width of the 95% normal interval of that weight, in bits.

***

### ChanceVarianceBound

Defined in: [fellegi-sunter/level-training.ts:254](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/fellegi-sunter/level-training.ts#L254)

Finite-sample bound on the chance-agreement sampling error.

#### Properties

##### pairs

```ts
readonly pairs: number;
```

Defined in: [fellegi-sunter/level-training.ts:256](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/fellegi-sunter/level-training.ts#L256)

Number of independent pairs `n` in the sample.

##### levels

```ts
readonly levels: readonly ChanceLevelBound[];
```

Defined in: [fellegi-sunter/level-training.ts:258](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/fellegi-sunter/level-training.ts#L258)

One entry per comparison level.

##### maxWeightStandardErrorBits

```ts
readonly maxWeightStandardErrorBits: number;
```

Defined in: [fellegi-sunter/level-training.ts:260](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/fellegi-sunter/level-training.ts#L260)

Largest weight standard error over all levels, in bits.

##### maxWeightHalfWidth95Bits

```ts
readonly maxWeightHalfWidth95Bits: number;
```

Defined in: [fellegi-sunter/level-training.ts:262](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/fellegi-sunter/level-training.ts#L262)

Largest 95% half-width over all levels, in bits.

***

### MatchWeightResult

Defined in: [fellegi-sunter/match-weight.ts:11](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/fellegi-sunter/match-weight.ts#L11)

Result of match weight calculation for a pair of records.

#### Properties

##### priorWeight

```ts
readonly priorWeight: number;
```

Defined in: [fellegi-sunter/match-weight.ts:13](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/fellegi-sunter/match-weight.ts#L13)

Prior weight: log2(lambda / (1 - lambda)).

##### fieldWeights

```ts
readonly fieldWeights: ReadonlyMap<string, number>;
```

Defined in: [fellegi-sunter/match-weight.ts:15](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/fellegi-sunter/match-weight.ts#L15)

Per-field match weights { fieldName: weight }.

##### totalWeight

```ts
readonly totalWeight: number;
```

Defined in: [fellegi-sunter/match-weight.ts:17](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/fellegi-sunter/match-weight.ts#L17)

Total match weight: prior + sum(fieldWeights).

##### probability

```ts
readonly probability: number;
```

Defined in: [fellegi-sunter/match-weight.ts:19](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/fellegi-sunter/match-weight.ts#L19)

Match probability derived from totalWeight: 2^M / (1 + 2^M).

***

### SerializedModel

Defined in: [fellegi-sunter/model-serialization.ts:17](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/fellegi-sunter/model-serialization.ts#L17)

Full serializable model snapshot.

#### Properties

##### version

```ts
readonly version: string;
```

Defined in: [fellegi-sunter/model-serialization.ts:19](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/fellegi-sunter/model-serialization.ts#L19)

Schema version for forward/backward compatibility.

##### serializedAt

```ts
readonly serializedAt: string;
```

Defined in: [fellegi-sunter/model-serialization.ts:21](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/fellegi-sunter/model-serialization.ts#L21)

When the model was serialized (ISO 8601).

##### producedBy

```ts
readonly producedBy: string;
```

Defined in: [fellegi-sunter/model-serialization.ts:23](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/fellegi-sunter/model-serialization.ts#L23)

Package version that produced this model.

##### parameters

```ts
readonly parameters: SerializedFSParameters;
```

Defined in: [fellegi-sunter/model-serialization.ts:25](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/fellegi-sunter/model-serialization.ts#L25)

Fellegi-Sunter parameters.

##### comparisons

```ts
readonly comparisons: readonly SerializedComparisonSpec[];
```

Defined in: [fellegi-sunter/model-serialization.ts:27](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/fellegi-sunter/model-serialization.ts#L27)

Comparison specs used during training.

##### blocking

```ts
readonly blocking: SerializedBlockingConfig;
```

Defined in: [fellegi-sunter/model-serialization.ts:29](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/fellegi-sunter/model-serialization.ts#L29)

Blocking configuration used during training.

##### matchThreshold

```ts
readonly matchThreshold: number;
```

Defined in: [fellegi-sunter/model-serialization.ts:31](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/fellegi-sunter/model-serialization.ts#L31)

Match threshold used for clustering.

***

### DeserializedModel

Defined in: [fellegi-sunter/model-serialization.ts:64](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/fellegi-sunter/model-serialization.ts#L64)

Result of deserialization with validation.

#### Properties

##### valid

```ts
readonly valid: boolean;
```

Defined in: [fellegi-sunter/model-serialization.ts:66](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/fellegi-sunter/model-serialization.ts#L66)

Whether validation passed.

##### model?

```ts
readonly model?: SerializedModel;
```

Defined in: [fellegi-sunter/model-serialization.ts:68](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/fellegi-sunter/model-serialization.ts#L68)

The model if valid, undefined otherwise.

##### errors

```ts
readonly errors: readonly string[];
```

Defined in: [fellegi-sunter/model-serialization.ts:70](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/fellegi-sunter/model-serialization.ts#L70)

Validation errors if any.

***

### FSParameters

Defined in: [fellegi-sunter/parameters.ts:14](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/fellegi-sunter/parameters.ts#L14)

Fellegi-Sunter model parameters.

m-probability: P(observation | records match) — measures data quality/reliability
u-probability: P(observation | records do not match) — measures coincidence/cardinality
lambda: P(match) — prior probability that any two records match

#### Properties

##### lambda

```ts
readonly lambda: number;
```

Defined in: [fellegi-sunter/parameters.ts:16](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/fellegi-sunter/parameters.ts#L16)

Prior match probability. Range: (0, 1).

##### mProbabilities

```ts
readonly mProbabilities: ReadonlyMap<string, number>;
```

Defined in: [fellegi-sunter/parameters.ts:22](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/fellegi-sunter/parameters.ts#L22)

m-probabilities keyed by "field:level".
E.g., "name:exact_match" => 0.95 means: when records match,
there's a 95% chance the name field is an exact match.

##### uProbabilities

```ts
readonly uProbabilities: ReadonlyMap<string, number>;
```

Defined in: [fellegi-sunter/parameters.ts:28](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/fellegi-sunter/parameters.ts#L28)

u-probabilities keyed by "field:level".
E.g., "name:exact_match" => 0.01 means: when records DON'T match,
there's only a 1% chance the name field coincidentally matches exactly.

***

### SqlEMOptions

Defined in: [fellegi-sunter/sql-em.ts:22](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/fellegi-sunter/sql-em.ts#L22)

Configuration for SQL-backed EM parameter estimation.

#### Properties

##### maxIterations?

```ts
readonly maxIterations?: number;
```

Defined in: [fellegi-sunter/sql-em.ts:23](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/fellegi-sunter/sql-em.ts#L23)

##### epsilon?

```ts
readonly epsilon?: number;
```

Defined in: [fellegi-sunter/sql-em.ts:24](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/fellegi-sunter/sql-em.ts#L24)

##### tableName?

```ts
readonly tableName?: string;
```

Defined in: [fellegi-sunter/sql-em.ts:25](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/fellegi-sunter/sql-em.ts#L25)

##### levelRanks?

```ts
readonly levelRanks?: ReadonlyMap<string, number>;
```

Defined in: [fellegi-sunter/sql-em.ts:27](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/fellegi-sunter/sql-em.ts#L27)

Comparison-level ordering for PAVA; see [EMOptions.levelRanks](#levelranks).

***

### SqlEMResult

Defined in: [fellegi-sunter/sql-em.ts:31](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/fellegi-sunter/sql-em.ts#L31)

Result of SQL EM parameter estimation.

#### Properties

##### parameters

```ts
readonly parameters: FSParameters;
```

Defined in: [fellegi-sunter/sql-em.ts:32](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/fellegi-sunter/sql-em.ts#L32)

##### iterations

```ts
readonly iterations: number;
```

Defined in: [fellegi-sunter/sql-em.ts:33](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/fellegi-sunter/sql-em.ts#L33)

##### converged

```ts
readonly converged: boolean;
```

Defined in: [fellegi-sunter/sql-em.ts:34](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/fellegi-sunter/sql-em.ts#L34)

##### logLikelihood

```ts
readonly logLikelihood: number;
```

Defined in: [fellegi-sunter/sql-em.ts:35](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/fellegi-sunter/sql-em.ts#L35)

##### logLikelihoodHistory

```ts
readonly logLikelihoodHistory: readonly number[];
```

Defined in: [fellegi-sunter/sql-em.ts:36](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/fellegi-sunter/sql-em.ts#L36)

***

### TermFrequency

Defined in: [fellegi-sunter/tf-adjust.ts:9](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/fellegi-sunter/tf-adjust.ts#L9)

Term frequency statistics for a single field-value pair.

#### Properties

##### field

```ts
readonly field: string;
```

Defined in: [fellegi-sunter/tf-adjust.ts:11](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/fellegi-sunter/tf-adjust.ts#L11)

The field name.

##### value

```ts
readonly value: string;
```

Defined in: [fellegi-sunter/tf-adjust.ts:13](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/fellegi-sunter/tf-adjust.ts#L13)

The value being analyzed.

##### frequency

```ts
readonly frequency: number;
```

Defined in: [fellegi-sunter/tf-adjust.ts:15](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/fellegi-sunter/tf-adjust.ts#L15)

How many times this value appears in the dataset.

##### totalRecords

```ts
readonly totalRecords: number;
```

Defined in: [fellegi-sunter/tf-adjust.ts:17](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/fellegi-sunter/tf-adjust.ts#L17)

Total number of records in the dataset.

##### ratio

```ts
readonly ratio: number;
```

Defined in: [fellegi-sunter/tf-adjust.ts:19](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/fellegi-sunter/tf-adjust.ts#L19)

Frequency ratio: frequency / totalRecords.

***

### FieldSurvivorRule

Defined in: [golden-record.ts:24](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/golden-record.ts#L24)

Field configuration for golden record generation.

#### Properties

##### field

```ts
readonly field: string;
```

Defined in: [golden-record.ts:26](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/golden-record.ts#L26)

The field name to apply the strategy to.

##### strategy

```ts
readonly strategy: SurvivorStrategy;
```

Defined in: [golden-record.ts:28](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/golden-record.ts#L28)

Survivorship strategy for this field.

##### separator?

```ts
readonly separator?: string;
```

Defined in: [golden-record.ts:30](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/golden-record.ts#L30)

Separator for concatenate strategy. Default: '; '.

***

### GoldenRecordConfig

Defined in: [golden-record.ts:34](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/golden-record.ts#L34)

Full golden record generation configuration.

#### Properties

##### rules?

```ts
readonly rules?: readonly FieldSurvivorRule[];
```

Defined in: [golden-record.ts:36](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/golden-record.ts#L36)

Field-level survivorship rules. Falls back to 'longest' for unconfigured fields.

##### defaultStrategy?

```ts
readonly defaultStrategy?: SurvivorStrategy;
```

Defined in: [golden-record.ts:38](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/golden-record.ts#L38)

Default strategy for fields not covered by explicit rules.

##### sourcePriority?

```ts
readonly sourcePriority?: ReadonlyMap<string, number>;
```

Defined in: [golden-record.ts:43](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/golden-record.ts#L43)

Source priority mapping for source_priority strategy.
Lower number = higher priority. Source names not in the map get priority 999.

***

### GoldenRecordResult

Defined in: [golden-record.ts:47](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/golden-record.ts#L47)

Result of golden record generation.

#### Properties

##### goldenRecord

```ts
readonly goldenRecord: RawRecord;
```

Defined in: [golden-record.ts:49](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/golden-record.ts#L49)

The canonical golden record with merged field values.

##### sourceCount

```ts
readonly sourceCount: number;
```

Defined in: [golden-record.ts:51](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/golden-record.ts#L51)

Number of source records consolidated.

##### fieldSources

```ts
readonly fieldSources: Record<string, {
  value: unknown;
  from: number[];
}>;
```

Defined in: [golden-record.ts:53](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/golden-record.ts#L53)

Per-field details about which source contributed each value.

***

### IdentityNode

Defined in: [identity/identity-store.ts:72](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/identity/identity-store.ts#L72)

An entity (person, organization, etc.) in the identity graph.

#### Properties

##### entityId

```ts
readonly entityId: string;
```

Defined in: [identity/identity-store.ts:74](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/identity/identity-store.ts#L74)

UUIDv7 identifier — stable across runs.

##### status

```ts
readonly status: EntityStatus;
```

Defined in: [identity/identity-store.ts:76](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/identity/identity-store.ts#L76)

Current status.

##### mergedInto?

```ts
readonly mergedInto?: string;
```

Defined in: [identity/identity-store.ts:78](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/identity/identity-store.ts#L78)

If merged, points to the surviving entity.

##### goldenRecord

```ts
readonly goldenRecord: Record<string, unknown>;
```

Defined in: [identity/identity-store.ts:80](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/identity/identity-store.ts#L80)

Golden record — canonical representation of this entity.

##### confidence

```ts
readonly confidence: number;
```

Defined in: [identity/identity-store.ts:82](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/identity/identity-store.ts#L82)

Confidence score [0, 1] for entity resolution quality.

##### createdAt

```ts
readonly createdAt: number;
```

Defined in: [identity/identity-store.ts:84](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/identity/identity-store.ts#L84)

Creation timestamp (milliseconds since epoch).

##### updatedAt

```ts
readonly updatedAt: number;
```

Defined in: [identity/identity-store.ts:86](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/identity/identity-store.ts#L86)

Last modification timestamp.

***

### SourceRecord

Defined in: [identity/identity-store.ts:90](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/identity/identity-store.ts#L90)

A raw input record linked to an entity.

#### Properties

##### recordId

```ts
readonly recordId: string;
```

Defined in: [identity/identity-store.ts:92](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/identity/identity-store.ts#L92)

Deterministic record ID: "{source}:{natural_key}" or "{source}:h1:{hash}".

##### entityId

```ts
readonly entityId: string;
```

Defined in: [identity/identity-store.ts:94](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/identity/identity-store.ts#L94)

The entity this record belongs to.

##### source

```ts
readonly source: string;
```

Defined in: [identity/identity-store.ts:96](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/identity/identity-store.ts#L96)

Source system identifier.

##### payload

```ts
readonly payload: Record<string, unknown>;
```

Defined in: [identity/identity-store.ts:98](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/identity/identity-store.ts#L98)

Original record payload.

##### contentHash

```ts
readonly contentHash: string;
```

Defined in: [identity/identity-store.ts:100](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/identity/identity-store.ts#L100)

Content hash for deduplication.

***

### EvidenceEdge

Defined in: [identity/identity-store.ts:104](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/identity/identity-store.ts#L104)

An evidence edge connecting two records.

#### Properties

##### edgeId

```ts
readonly edgeId: string;
```

Defined in: [identity/identity-store.ts:106](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/identity/identity-store.ts#L106)

Edge ID (UUIDv7).

##### sourceRecordId

```ts
readonly sourceRecordId: string;
```

Defined in: [identity/identity-store.ts:108](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/identity/identity-store.ts#L108)

Source record ID.

##### targetRecordId

```ts
readonly targetRecordId: string;
```

Defined in: [identity/identity-store.ts:110](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/identity/identity-store.ts#L110)

Target record ID.

##### kind

```ts
readonly kind: "same_as" | "conflicts_with";
```

Defined in: [identity/identity-store.ts:112](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/identity/identity-store.ts#L112)

Edge kind: SAME_AS or CONFLICTS_WITH.

##### fieldScores

```ts
readonly fieldScores: Readonly<Record<string, number>>;
```

Defined in: [identity/identity-store.ts:114](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/identity/identity-store.ts#L114)

Per-field match scores for explainability.

##### actor

```ts
readonly actor: string;
```

Defined in: [identity/identity-store.ts:116](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/identity/identity-store.ts#L116)

Actor that created this edge (system, user, agent).

##### trust

```ts
readonly trust: number;
```

Defined in: [identity/identity-store.ts:118](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/identity/identity-store.ts#L118)

Trust level (0-1) assigned to the actor.

##### createdAt

```ts
readonly createdAt: number;
```

Defined in: [identity/identity-store.ts:120](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/identity/identity-store.ts#L120)

Creation timestamp.

***

### IdentityEvent

Defined in: [identity/identity-store.ts:136](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/identity/identity-store.ts#L136)

An immutable event in the identity audit trail.

#### Properties

##### eventId

```ts
readonly eventId: string;
```

Defined in: [identity/identity-store.ts:138](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/identity/identity-store.ts#L138)

Event ID (UUIDv7).

##### entityId

```ts
readonly entityId: string;
```

Defined in: [identity/identity-store.ts:140](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/identity/identity-store.ts#L140)

Entity ID this event pertains to.

##### kind

```ts
readonly kind: EventKind;
```

Defined in: [identity/identity-store.ts:142](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/identity/identity-store.ts#L142)

Event kind.

##### actor

```ts
readonly actor: string;
```

Defined in: [identity/identity-store.ts:144](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/identity/identity-store.ts#L144)

Actor that caused this event.

##### trust

```ts
readonly trust: number;
```

Defined in: [identity/identity-store.ts:146](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/identity/identity-store.ts#L146)

Trust level of the actor.

##### claimType

```ts
readonly claimType: ClaimType;
```

Defined in: [identity/identity-store.ts:148](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/identity/identity-store.ts#L148)

Claim authority level.

##### evidenceRef?

```ts
readonly evidenceRef?: string;
```

Defined in: [identity/identity-store.ts:150](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/identity/identity-store.ts#L150)

Reference to evidence that caused this event.

##### previousClaimId?

```ts
readonly previousClaimId?: string;
```

Defined in: [identity/identity-store.ts:152](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/identity/identity-store.ts#L152)

Previous claim ID for lifecycle chain verification.

##### payload

```ts
readonly payload: Record<string, unknown>;
```

Defined in: [identity/identity-store.ts:154](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/identity/identity-store.ts#L154)

Event payload (type-specific data).

##### createdAt

```ts
readonly createdAt: number;
```

Defined in: [identity/identity-store.ts:156](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/identity/identity-store.ts#L156)

Creation timestamp.

##### eventHash

```ts
readonly eventHash: string;
```

Defined in: [identity/identity-store.ts:158](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/identity/identity-store.ts#L158)

Hash of the event for tamper-evidence.

***

### StoredConfig

Defined in: [interfaces/IConfigStore.ts:10](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/interfaces/IConfigStore.ts#L10)

A serializable configuration for an entity resolution pipeline run.
Wraps PipelineConfig with metadata for cataloging.

#### Properties

##### name

```ts
readonly name: string;
```

Defined in: [interfaces/IConfigStore.ts:11](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/interfaces/IConfigStore.ts#L11)

##### config

```ts
readonly config: PipelineConfig;
```

Defined in: [interfaces/IConfigStore.ts:12](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/interfaces/IConfigStore.ts#L12)

##### createdAt

```ts
readonly createdAt: string;
```

Defined in: [interfaces/IConfigStore.ts:13](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/interfaces/IConfigStore.ts#L13)

##### updatedAt

```ts
readonly updatedAt: string;
```

Defined in: [interfaces/IConfigStore.ts:14](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/interfaces/IConfigStore.ts#L14)

***

### IConfigStore

Defined in: [interfaces/IConfigStore.ts:22](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/interfaces/IConfigStore.ts#L22)

Persistence contract for pipeline configurations.
Enables saving, loading, and listing named configurations
across runs — critical for reproducible entity resolution workflows.

#### Methods

##### load()

```ts
load(name): Promise<StoredConfig | null>;
```

Defined in: [interfaces/IConfigStore.ts:24](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/interfaces/IConfigStore.ts#L24)

Load a named configuration. Returns null if not found.

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `name` | `string` |

###### Returns

`Promise`\<[`StoredConfig`](#storedconfig) \| `null`\>

##### save()

```ts
save(name, config): Promise<void>;
```

Defined in: [interfaces/IConfigStore.ts:27](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/interfaces/IConfigStore.ts#L27)

Save (upsert) a named configuration.

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `name` | `string` |
| `config` | [`PipelineConfig`](#pipelineconfig) |

###### Returns

`Promise`\<`void`\>

##### list()

```ts
list(): Promise<string[]>;
```

Defined in: [interfaces/IConfigStore.ts:30](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/interfaces/IConfigStore.ts#L30)

List all saved configuration names.

###### Returns

`Promise`\<`string`[]\>

##### delete()

```ts
delete(name): Promise<void>;
```

Defined in: [interfaces/IConfigStore.ts:33](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/interfaces/IConfigStore.ts#L33)

Delete a named configuration. Idempotent.

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `name` | `string` |

###### Returns

`Promise`\<`void`\>

***

### ReadOptions

Defined in: [interfaces/IDataSource.ts:13](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/interfaces/IDataSource.ts#L13)

Options for reading data from a source.

#### Properties

##### limit?

```ts
readonly limit?: number;
```

Defined in: [interfaces/IDataSource.ts:15](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/interfaces/IDataSource.ts#L15)

Maximum number of records to read (undefined = all).

##### offset?

```ts
readonly offset?: number;
```

Defined in: [interfaces/IDataSource.ts:17](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/interfaces/IDataSource.ts#L17)

Number of records to skip before reading.

##### fields?

```ts
readonly fields?: readonly string[];
```

Defined in: [interfaces/IDataSource.ts:19](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/interfaces/IDataSource.ts#L19)

Fields to include (undefined = all).

***

### IDataSource

Defined in: [interfaces/IDataSource.ts:23](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/interfaces/IDataSource.ts#L23)

Contract for pluggable data sources.

#### Methods

##### read()

```ts
read(options?): AsyncIterable<Record<string, unknown>>;
```

Defined in: [interfaces/IDataSource.ts:31](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/interfaces/IDataSource.ts#L31)

Read records as an async iterable.

Implementations may stream from files, databases, APIs, etc.
The iterable may be consumed only once — callers should collect
records into an array if multiple passes are needed.

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `options?` | [`ReadOptions`](#readoptions) |

###### Returns

`AsyncIterable`\<`Record`\<`string`, `unknown`\>\>

##### estimatedCount()

```ts
estimatedCount(): Promise<number>;
```

Defined in: [interfaces/IDataSource.ts:34](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/interfaces/IDataSource.ts#L34)

Return the full dataset size (may be estimated for lazy sources).

###### Returns

`Promise`\<`number`\>

***

### IEmbeddingProvider

Defined in: [interfaces/IEmbeddingProvider.ts:10](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/interfaces/IEmbeddingProvider.ts#L10)

IEmbeddingProvider — Pluggable embedding abstraction.

Enables swappable embedding backends (Transformers.js, ONNX, API)
without coupling to any specific model or runtime.

Design principle: core defines the contract — platform packages
provide the engine. Consistent with ISqlBackend, IDataSource, etc.

#### Properties

##### name

```ts
readonly name: string;
```

Defined in: [interfaces/IEmbeddingProvider.ts:12](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/interfaces/IEmbeddingProvider.ts#L12)

Unique identifier for this provider (e.g., "minilm", "bge", "vertex-ai").

##### dimensions

```ts
readonly dimensions: number;
```

Defined in: [interfaces/IEmbeddingProvider.ts:14](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/interfaces/IEmbeddingProvider.ts#L14)

Output dimension of the embedding vectors.

#### Methods

##### initialize()

```ts
initialize(): Promise<void>;
```

Defined in: [interfaces/IEmbeddingProvider.ts:16](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/interfaces/IEmbeddingProvider.ts#L16)

One-time initialization (model loading, API key validation).

###### Returns

`Promise`\<`void`\>

##### embed()

```ts
embed(texts): Promise<Float32Array<ArrayBufferLike>[]>;
```

Defined in: [interfaces/IEmbeddingProvider.ts:18](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/interfaces/IEmbeddingProvider.ts#L18)

Generate embeddings for a batch of texts.

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `texts` | readonly `string`[] |

###### Returns

`Promise`\<`Float32Array`\<`ArrayBufferLike`\>[]\>

##### dispose()

```ts
dispose(): Promise<void>;
```

Defined in: [interfaces/IEmbeddingProvider.ts:20](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/interfaces/IEmbeddingProvider.ts#L20)

Release resources (model unload, connection close).

###### Returns

`Promise`\<`void`\>

***

### EntityRecord

Defined in: [interfaces/IEntityStore.ts:11](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/interfaces/IEntityStore.ts#L11)

A single entity (cluster) record stored in the entity graph.
Represents one real-world entity with its member record IDs.

#### Properties

##### clusterId

```ts
readonly clusterId: string;
```

Defined in: [interfaces/IEntityStore.ts:12](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/interfaces/IEntityStore.ts#L12)

##### memberIds

```ts
readonly memberIds: readonly number[];
```

Defined in: [interfaces/IEntityStore.ts:13](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/interfaces/IEntityStore.ts#L13)

##### cohesion

```ts
readonly cohesion: number;
```

Defined in: [interfaces/IEntityStore.ts:14](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/interfaces/IEntityStore.ts#L14)

***

### IEntityStore

Defined in: [interfaces/IEntityStore.ts:28](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/interfaces/IEntityStore.ts#L28)

Persistence contract for the entity graph.

All implementations must handle the following semantics:
- `queryNeighbors`: returns entities that share at least one member record.
- `applyMerge`: atomic merge — after completion, `into` contains union of
  members, `from` no longer exists.
- `applySplit`: atomic split — after completion, original entity is gone,
  replaced by N new entities.
- `deleteEntity`: idempotent — deleting a non-existent entity is a no-op.

#### Properties

##### degraded?

```ts
readonly degraded?: boolean;
```

Defined in: [interfaces/IEntityStore.ts:34](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/interfaces/IEntityStore.ts#L34)

Optional self-reported degradation flag. True when the store is serving
from an internal fallback instead of its configured engine — a resolver
must not report such a store as durable.

#### Methods

##### getEntity()

```ts
getEntity(id): Promise<EntityRecord | null>;
```

Defined in: [interfaces/IEntityStore.ts:37](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/interfaces/IEntityStore.ts#L37)

Retrieve a single entity by its cluster ID. Returns null if not found.

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `id` | `string` |

###### Returns

`Promise`\<[`EntityRecord`](#entityrecord) \| `null`\>

##### queryNeighbors()

```ts
queryNeighbors(id, hops?): Promise<EntityRecord[]>;
```

Defined in: [interfaces/IEntityStore.ts:45](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/interfaces/IEntityStore.ts#L45)

Find neighboring entities via member overlap.

###### Parameters

| Parameter | Type | Description |
| ------ | ------ | ------ |
| `id` | `string` | — starting entity |
| `hops?` | `number` | — how many levels of neighbor expansion (default: 1) |

###### Returns

`Promise`\<[`EntityRecord`](#entityrecord)[]\>

entities with overlapping memberIds, ordered by proximity

##### upsertEntity()

```ts
upsertEntity(entity): Promise<void>;
```

Defined in: [interfaces/IEntityStore.ts:48](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/interfaces/IEntityStore.ts#L48)

Insert or update an entity record.

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `entity` | [`EntityRecord`](#entityrecord) |

###### Returns

`Promise`\<`void`\>

##### deleteEntity()

```ts
deleteEntity(id): Promise<void>;
```

Defined in: [interfaces/IEntityStore.ts:51](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/interfaces/IEntityStore.ts#L51)

Remove an entity from the store. Idempotent.

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `id` | `string` |

###### Returns

`Promise`\<`void`\>

##### applyMerge()

```ts
applyMerge(from, into): Promise<void>;
```

Defined in: [interfaces/IEntityStore.ts:58](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/interfaces/IEntityStore.ts#L58)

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

##### applySplit()

```ts
applySplit(entityId, memberGroups): Promise<void>;
```

Defined in: [interfaces/IEntityStore.ts:65](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/interfaces/IEntityStore.ts#L65)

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

***

### ICloseableStore

Defined in: [interfaces/IEntityStore.ts:72](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/interfaces/IEntityStore.ts#L72)

Optional resource cleanup. Implemented by stores that hold external
connections (database pools, WASM workers).

#### Methods

##### close()

```ts
close(): Promise<void>;
```

Defined in: [interfaces/IEntityStore.ts:73](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/interfaces/IEntityStore.ts#L73)

###### Returns

`Promise`\<`void`\>

***

### LogContext

Defined in: [interfaces/ILogger.ts:16](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/interfaces/ILogger.ts#L16)

Structured context attached to a log entry.

#### Indexable

```ts
[key: string]: unknown
```

Additional key-value diagnostic data.

#### Properties

##### operation?

```ts
readonly operation?: string;
```

Defined in: [interfaces/ILogger.ts:18](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/interfaces/ILogger.ts#L18)

The operation or module that produced this log entry.

***

### ILogger

Defined in: [interfaces/ILogger.ts:24](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/interfaces/ILogger.ts#L24)

Contract that all logger implementations must satisfy.

#### Methods

##### debug()

```ts
debug(message, context?): void;
```

Defined in: [interfaces/ILogger.ts:26](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/interfaces/ILogger.ts#L26)

Debug-level diagnostic information. Only enabled in development.

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `message` | `string` |
| `context?` | [`LogContext`](#logcontext) |

###### Returns

`void`

##### info()

```ts
info(message, context?): void;
```

Defined in: [interfaces/ILogger.ts:29](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/interfaces/ILogger.ts#L29)

Informational message about normal operations.

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `message` | `string` |
| `context?` | [`LogContext`](#logcontext) |

###### Returns

`void`

##### warn()

```ts
warn(message, context?): void;
```

Defined in: [interfaces/ILogger.ts:32](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/interfaces/ILogger.ts#L32)

Warning about a potential issue that doesn't prevent operation.

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `message` | `string` |
| `context?` | [`LogContext`](#logcontext) |

###### Returns

`void`

##### error()

```ts
error(message, context?): void;
```

Defined in: [interfaces/ILogger.ts:35](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/interfaces/ILogger.ts#L35)

Error that impacts functionality. Should include structured context.

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `message` | `string` |
| `context?` | [`LogContext`](#logcontext) |

###### Returns

`void`

***

### IScorer

Defined in: [interfaces/IScorer.ts:14](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/interfaces/IScorer.ts#L14)

A scoring function that computes similarity between two field values.
All implementations return a score in [0, 1] where 1.0 means perfect match.

Implemented by:
  - Pure JS scorers (scorers/js/) — always available
  - WASM scorers (scorers/wasm/) — auto-detected, ~5x faster

#### Properties

##### name

```ts
readonly name: string;
```

Defined in: [interfaces/IScorer.ts:16](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/interfaces/IScorer.ts#L16)

Unique name of this scorer (e.g., "levenshtein", "jaro_winkler").

##### kernelized

```ts
readonly kernelized: boolean;
```

Defined in: [interfaces/IScorer.ts:26](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/interfaces/IScorer.ts#L26)

Whether this scorer uses WASM acceleration (false for pure JS).

#### Methods

##### score()

```ts
score(
   a, 
   b, 
   field
): number;
```

Defined in: [interfaces/IScorer.ts:23](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/interfaces/IScorer.ts#L23)

Compute similarity between two field values.

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `a` | `unknown` |
| `b` | `unknown` |
| `field` | [`FieldMetadata`](#fieldmetadata) |

###### Returns

`number`

A score in [0, 1]. 1.0 = perfect match, 0.0 = completely different.

###### Throws

Never — scorers must handle all input gracefully and return 0 for edge cases.

***

### TempTableConfig

Defined in: [interfaces/ISqlBackend.ts:19](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/interfaces/ISqlBackend.ts#L19)

Configuration for a temporary table loaded from records.

#### Properties

##### name

```ts
readonly name: string;
```

Defined in: [interfaces/ISqlBackend.ts:21](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/interfaces/ISqlBackend.ts#L21)

Table name (must be unique within a session).

##### columns?

```ts
readonly columns?: readonly string[];
```

Defined in: [interfaces/ISqlBackend.ts:23](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/interfaces/ISqlBackend.ts#L23)

Column definitions (for CREATE TABLE). Inferred from first record if omitted.

***

### SqlBlockingConfig

Defined in: [interfaces/ISqlBackend.ts:27](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/interfaces/ISqlBackend.ts#L27)

Options for SQL-based blocking.

#### Properties

##### rules

```ts
readonly rules: readonly string[];
```

Defined in: [interfaces/ISqlBackend.ts:29](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/interfaces/ISqlBackend.ts#L29)

Blocking rules as SQL WHERE clauses (e.g., 'l.name = r.name').

##### deduplicate?

```ts
readonly deduplicate?: boolean;
```

Defined in: [interfaces/ISqlBackend.ts:31](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/interfaces/ISqlBackend.ts#L31)

Whether to deduplicate (l.id < r.id) within each rule. Default: true.

##### maxPairs?

```ts
readonly maxPairs?: number;
```

Defined in: [interfaces/ISqlBackend.ts:33](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/interfaces/ISqlBackend.ts#L33)

Max pairs to return. Default: no limit.

***

### ISqlBackend

Defined in: [interfaces/ISqlBackend.ts:37](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/interfaces/ISqlBackend.ts#L37)

Contract for pluggable SQL execution engines.

#### Methods

##### query()

```ts
query(sql, params?): Promise<SqlRow[]>;
```

Defined in: [interfaces/ISqlBackend.ts:41](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/interfaces/ISqlBackend.ts#L41)

Execute a SQL query and return rows.

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `sql` | `string` |
| `params?` | `unknown`[] |

###### Returns

`Promise`\<[`SqlRow`](#sqlrow)[]\>

##### createTempTable()

```ts
createTempTable(records, config): Promise<void>;
```

Defined in: [interfaces/ISqlBackend.ts:46](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/interfaces/ISqlBackend.ts#L46)

Create a temporary table from an in-memory array of records.

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `records` | readonly `Record`\<`string`, `unknown`\>[] |
| `config` | [`TempTableConfig`](#temptableconfig) |

###### Returns

`Promise`\<`void`\>

##### streamToTable()

```ts
streamToTable(
   source, 
   config, 
   batchSize?
): Promise<void>;
```

Defined in: [interfaces/ISqlBackend.ts:60](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/interfaces/ISqlBackend.ts#L60)

Stream records from an AsyncIterable into a temporary table.
Materializes rows in configurable batch sizes — O(batch) memory,
not O(N). Suitable for 100K+ record datasets.

###### Parameters

| Parameter | Type | Description |
| ------ | ------ | ------ |
| `source` | `AsyncIterable`\<`Record`\<`string`, `unknown`\>\> | — async iterable yielding records |
| `config` | [`TempTableConfig`](#temptableconfig) | — table name and optional column definitions |
| `batchSize?` | `number` | — number of records per INSERT batch (default: 1000) |

###### Returns

`Promise`\<`void`\>

##### rowCount()

```ts
rowCount(tableName): Promise<number>;
```

Defined in: [interfaces/ISqlBackend.ts:69](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/interfaces/ISqlBackend.ts#L69)

Return the number of rows in a table.

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `tableName` | `string` |

###### Returns

`Promise`\<`number`\>

##### dropTempTable()

```ts
dropTempTable(name): Promise<void>;
```

Defined in: [interfaces/ISqlBackend.ts:74](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/interfaces/ISqlBackend.ts#L74)

Drop a temporary table.

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `name` | `string` |

###### Returns

`Promise`\<`void`\>

##### exec()

```ts
exec(sql): Promise<void>;
```

Defined in: [interfaces/ISqlBackend.ts:79](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/interfaces/ISqlBackend.ts#L79)

Execute a raw SQL statement (DDL, INSERT, etc.) without returning rows.

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `sql` | `string` |

###### Returns

`Promise`\<`void`\>

##### close()

```ts
close(): Promise<void>;
```

Defined in: [interfaces/ISqlBackend.ts:84](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/interfaces/ISqlBackend.ts#L84)

Close the backend and release all resources.

###### Returns

`Promise`\<`void`\>

##### createFunction()?

```ts
createFunction?(name, fn): Promise<void>;
```

Defined in: [interfaces/ISqlBackend.ts:95](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/interfaces/ISqlBackend.ts#L95)

Register a scalar SQL function in the engine.

Used for custom scorer functions (e.g., ensemble_similarity)
that cannot be expressed as simple built-in function calls.

###### Parameters

| Parameter | Type | Description |
| ------ | ------ | ------ |
| `name` | `string` | — function name in SQL |
| `fn` | (...`args`) => `unknown` | — JavaScript implementation (args) => result |

###### Returns

`Promise`\<`void`\>

***

### IStorageProvider

Defined in: [interfaces/IStorageProvider.ts:17](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/interfaces/IStorageProvider.ts#L17)

A persistence engine capable of creating an entity store.

Providers are descriptors, not connections: `create` owns initialization and
must reject when the engine is unavailable. The resolver uses that rejection
to decide between a logged fallback and a fail-closed error.

#### Type Parameters

| Type Parameter | Default type |
| ------ | ------ |
| <a id="type-parameter-tconfig"></a> `TConfig` | `unknown` |

#### Properties

##### name

```ts
readonly name: string;
```

Defined in: [interfaces/IStorageProvider.ts:19](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/interfaces/IStorageProvider.ts#L19)

Stable identifier used in configuration, logs, and resolution metadata.

##### persistent

```ts
readonly persistent: boolean;
```

Defined in: [interfaces/IStorageProvider.ts:26](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/interfaces/IStorageProvider.ts#L26)

Whether stores produced by this provider can outlive the current
process/page under their default configuration. Providers whose durability
depends on configuration refine this with [isPersistent](#ispersistent).

#### Methods

##### isPersistent()?

```ts
isPersistent?(config?): boolean;
```

Defined in: [interfaces/IStorageProvider.ts:33](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/interfaces/IStorageProvider.ts#L33)

Config-aware durability check. When present, it overrides `persistent` for
resolution metadata (for example, an embedded database configured with an
in-memory path is not durable).

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `config?` | `TConfig` |

###### Returns

`boolean`

##### create()

```ts
create(config?): Promise<IEntityStore>;
```

Defined in: [interfaces/IStorageProvider.ts:40](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/interfaces/IStorageProvider.ts#L40)

Create and initialize a store for this engine.

###### Parameters

| Parameter | Type | Description |
| ------ | ------ | ------ |
| `config?` | `TConfig` | — engine-specific configuration supplied by the host. |

###### Returns

`Promise`\<[`IEntityStore`](#ientitystore)\>

***

### Pricing

Defined in: [llm/providers.ts:19](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/llm/providers.ts#L19)

#### Properties

##### inputPerMillionUsd

```ts
readonly inputPerMillionUsd: number;
```

Defined in: [llm/providers.ts:20](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/llm/providers.ts#L20)

##### outputPerMillionUsd

```ts
readonly outputPerMillionUsd: number;
```

Defined in: [llm/providers.ts:21](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/llm/providers.ts#L21)

##### cacheInputPerMillionUsd?

```ts
readonly cacheInputPerMillionUsd?: number;
```

Defined in: [llm/providers.ts:31](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/llm/providers.ts#L31)

Rate for prompt tokens the provider served from its prefix cache.

A cached prefix is the normal case here: the field contract is identical
for every document in a run, so the provider bills it once at the input
rate and afterwards at this one. Defaults to the input rate, which is the
conservative reading — a report that cannot see a discount must not
assume one.

***

### LLMProviderConfig

Defined in: [llm/providers.ts:34](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/llm/providers.ts#L34)

#### Properties

##### kind

```ts
readonly kind: ProviderKind;
```

Defined in: [llm/providers.ts:35](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/llm/providers.ts#L35)

##### model

```ts
readonly model: string;
```

Defined in: [llm/providers.ts:36](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/llm/providers.ts#L36)

##### apiKey?

```ts
readonly apiKey?: string;
```

Defined in: [llm/providers.ts:38](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/llm/providers.ts#L38)

Read from the environment by the caller; never hardcoded in libraries.

##### baseUrl?

```ts
readonly baseUrl?: string;
```

Defined in: [llm/providers.ts:39](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/llm/providers.ts#L39)

##### temperature?

```ts
readonly temperature?: number;
```

Defined in: [llm/providers.ts:40](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/llm/providers.ts#L40)

##### maxTokens?

```ts
readonly maxTokens?: number;
```

Defined in: [llm/providers.ts:41](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/llm/providers.ts#L41)

##### timeoutMs?

```ts
readonly timeoutMs?: number;
```

Defined in: [llm/providers.ts:42](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/llm/providers.ts#L42)

##### maxRetries?

```ts
readonly maxRetries?: number;
```

Defined in: [llm/providers.ts:43](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/llm/providers.ts#L43)

##### jsonMode?

```ts
readonly jsonMode?: boolean;
```

Defined in: [llm/providers.ts:45](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/llm/providers.ts#L45)

Ask the provider for a JSON object response when supported.

##### extraHeaders?

```ts
readonly extraHeaders?: Readonly<Record<string, string>>;
```

Defined in: [llm/providers.ts:46](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/llm/providers.ts#L46)

##### pricing?

```ts
readonly pricing?: Pricing;
```

Defined in: [llm/providers.ts:47](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/llm/providers.ts#L47)

***

### LLMRequest

Defined in: [llm/providers.ts:50](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/llm/providers.ts#L50)

#### Properties

##### system

```ts
readonly system: string;
```

Defined in: [llm/providers.ts:51](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/llm/providers.ts#L51)

##### user

```ts
readonly user: string;
```

Defined in: [llm/providers.ts:52](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/llm/providers.ts#L52)

##### jsonSchema?

```ts
readonly jsonSchema?: Record<string, unknown>;
```

Defined in: [llm/providers.ts:53](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/llm/providers.ts#L53)

##### temperature?

```ts
readonly temperature?: number;
```

Defined in: [llm/providers.ts:54](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/llm/providers.ts#L54)

##### maxTokens?

```ts
readonly maxTokens?: number;
```

Defined in: [llm/providers.ts:55](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/llm/providers.ts#L55)

***

### LLMUsage

Defined in: [llm/providers.ts:58](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/llm/providers.ts#L58)

#### Properties

##### promptTokens

```ts
readonly promptTokens: number;
```

Defined in: [llm/providers.ts:59](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/llm/providers.ts#L59)

##### completionTokens

```ts
readonly completionTokens: number;
```

Defined in: [llm/providers.ts:60](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/llm/providers.ts#L60)

##### cacheHitTokens?

```ts
readonly cacheHitTokens?: number;
```

Defined in: [llm/providers.ts:68](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/llm/providers.ts#L68)

Prompt tokens the provider served from its prefix cache, when it says so.

Carried rather than inferred: the split is the provider's own bill, and a
pipeline that cannot see it reports a cost nobody pays — up to ten times
the real figure on a workload whose prompt is a repeated contract.

##### cacheMissTokens?

```ts
readonly cacheMissTokens?: number;
```

Defined in: [llm/providers.ts:70](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/llm/providers.ts#L70)

Prompt tokens billed at the full input rate, when the provider says so.

***

### LLMResponse

Defined in: [llm/providers.ts:73](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/llm/providers.ts#L73)

#### Properties

##### content

```ts
readonly content: string;
```

Defined in: [llm/providers.ts:74](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/llm/providers.ts#L74)

##### finishReason?

```ts
readonly finishReason?: string;
```

Defined in: [llm/providers.ts:83](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/llm/providers.ts#L83)

Why the model stopped, as the provider reported it.

`length` means the answer was cut at the token cap — the caller has to raise
the cap and ask again, because the answer it received is incomplete. An
empty `content` with `length` is a reasoning model that spent the whole
budget thinking, not a model that had nothing to say.

##### usage

```ts
readonly usage: LLMUsage;
```

Defined in: [llm/providers.ts:84](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/llm/providers.ts#L84)

##### model

```ts
readonly model: string;
```

Defined in: [llm/providers.ts:85](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/llm/providers.ts#L85)

***

### LLMProvider

Defined in: [llm/providers.ts:88](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/llm/providers.ts#L88)

#### Properties

##### id

```ts
readonly id: string;
```

Defined in: [llm/providers.ts:90](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/llm/providers.ts#L90)

Stable identifier used in provenance and reports.

##### model

```ts
readonly model: string;
```

Defined in: [llm/providers.ts:91](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/llm/providers.ts#L91)

#### Methods

##### complete()

```ts
complete(request): Promise<LLMResponse>;
```

Defined in: [llm/providers.ts:92](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/llm/providers.ts#L92)

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `request` | [`LLMRequest`](#llmrequest) |

###### Returns

`Promise`\<[`LLMResponse`](#llmresponse)\>

***

### EmbeddingProviderConfig

Defined in: [llm/providers.ts:95](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/llm/providers.ts#L95)

#### Properties

##### kind

```ts
readonly kind: "openai" | "custom" | "openai-compatible" | "zhipu";
```

Defined in: [llm/providers.ts:96](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/llm/providers.ts#L96)

##### model

```ts
readonly model: string;
```

Defined in: [llm/providers.ts:97](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/llm/providers.ts#L97)

##### apiKey?

```ts
readonly apiKey?: string;
```

Defined in: [llm/providers.ts:98](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/llm/providers.ts#L98)

##### baseUrl?

```ts
readonly baseUrl?: string;
```

Defined in: [llm/providers.ts:99](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/llm/providers.ts#L99)

##### timeoutMs?

```ts
readonly timeoutMs?: number;
```

Defined in: [llm/providers.ts:100](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/llm/providers.ts#L100)

##### dimensions?

```ts
readonly dimensions?: number;
```

Defined in: [llm/providers.ts:101](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/llm/providers.ts#L101)

***

### EmbeddingProvider

Defined in: [llm/providers.ts:104](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/llm/providers.ts#L104)

#### Properties

##### id

```ts
readonly id: string;
```

Defined in: [llm/providers.ts:105](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/llm/providers.ts#L105)

##### model

```ts
readonly model: string;
```

Defined in: [llm/providers.ts:106](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/llm/providers.ts#L106)

##### dimensions

```ts
readonly dimensions: number;
```

Defined in: [llm/providers.ts:107](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/llm/providers.ts#L107)

#### Methods

##### embed()

```ts
embed(texts): Promise<number[][]>;
```

Defined in: [llm/providers.ts:108](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/llm/providers.ts#L108)

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `texts` | readonly `string`[] |

###### Returns

`Promise`\<`number`[][]\>

***

### LLMScorerProviderConfig

Defined in: [llm/scorer.ts:70](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/llm/scorer.ts#L70)

LLM provider configuration.

#### Extended by

- [`LLMScorerConfig`](#llmscorerconfig)

#### Properties

##### provider?

```ts
readonly provider?: LLMProviderKind;
```

Defined in: [llm/scorer.ts:72](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/llm/scorer.ts#L72)

LLM provider. Default: deepseek.

##### apiBaseUrl?

```ts
readonly apiBaseUrl?: string;
```

Defined in: [llm/scorer.ts:74](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/llm/scorer.ts#L74)

API base URL. Auto-selected per provider if not set.

##### model?

```ts
readonly model?: string;
```

Defined in: [llm/scorer.ts:76](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/llm/scorer.ts#L76)

Model name. Auto-selected per provider if not set.

##### apiKey

```ts
readonly apiKey: string;
```

Defined in: [llm/scorer.ts:78](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/llm/scorer.ts#L78)

API key for the provider. MUST be provided by the caller (never from env).

##### maxTokens?

```ts
readonly maxTokens?: number;
```

Defined in: [llm/scorer.ts:80](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/llm/scorer.ts#L80)

Max tokens for LLM response.

##### batchSize?

```ts
readonly batchSize?: number;
```

Defined in: [llm/scorer.ts:87](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/llm/scorer.ts#L87)

Pairs read concurrently — one request each, issued together. Default: 5.

Not a multi-pair prompt: requests carry one pair, so a failure costs one
verdict rather than a whole batch's answers.

##### maxRetries?

```ts
readonly maxRetries?: number;
```

Defined in: [llm/scorer.ts:89](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/llm/scorer.ts#L89)

Maximum retry attempts on transient failures. Default: 3.

##### retryBaseMs?

```ts
readonly retryBaseMs?: number;
```

Defined in: [llm/scorer.ts:91](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/llm/scorer.ts#L91)

Base delay for exponential backoff (ms). Default: 1000.

##### circuitBreakerThreshold?

```ts
readonly circuitBreakerThreshold?: number;
```

Defined in: [llm/scorer.ts:93](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/llm/scorer.ts#L93)

Circuit breaker: max consecutive failures before pausing. Default: 5.

##### circuitBreakerCooldownMs?

```ts
readonly circuitBreakerCooldownMs?: number;
```

Defined in: [llm/scorer.ts:95](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/llm/scorer.ts#L95)

Circuit breaker cooldown (ms). Default: 60000.

***

### LLMScorerConfig

Defined in: [llm/scorer.ts:99](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/llm/scorer.ts#L99)

LLM scorer configuration.

#### Extends

- [`LLMScorerProviderConfig`](#llmscorerproviderconfig)

#### Properties

##### provider?

```ts
readonly provider?: LLMProviderKind;
```

Defined in: [llm/scorer.ts:72](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/llm/scorer.ts#L72)

LLM provider. Default: deepseek.

###### Inherited from

[`LLMScorerProviderConfig`](#llmscorerproviderconfig).[`provider`](#provider)

##### apiBaseUrl?

```ts
readonly apiBaseUrl?: string;
```

Defined in: [llm/scorer.ts:74](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/llm/scorer.ts#L74)

API base URL. Auto-selected per provider if not set.

###### Inherited from

[`LLMScorerProviderConfig`](#llmscorerproviderconfig).[`apiBaseUrl`](#apibaseurl)

##### model?

```ts
readonly model?: string;
```

Defined in: [llm/scorer.ts:76](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/llm/scorer.ts#L76)

Model name. Auto-selected per provider if not set.

###### Inherited from

[`LLMScorerProviderConfig`](#llmscorerproviderconfig).[`model`](#model-6)

##### apiKey

```ts
readonly apiKey: string;
```

Defined in: [llm/scorer.ts:78](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/llm/scorer.ts#L78)

API key for the provider. MUST be provided by the caller (never from env).

###### Inherited from

[`LLMScorerProviderConfig`](#llmscorerproviderconfig).[`apiKey`](#apikey-2)

##### maxTokens?

```ts
readonly maxTokens?: number;
```

Defined in: [llm/scorer.ts:80](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/llm/scorer.ts#L80)

Max tokens for LLM response.

###### Inherited from

[`LLMScorerProviderConfig`](#llmscorerproviderconfig).[`maxTokens`](#maxtokens-2)

##### batchSize?

```ts
readonly batchSize?: number;
```

Defined in: [llm/scorer.ts:87](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/llm/scorer.ts#L87)

Pairs read concurrently — one request each, issued together. Default: 5.

Not a multi-pair prompt: requests carry one pair, so a failure costs one
verdict rather than a whole batch's answers.

###### Inherited from

[`LLMScorerProviderConfig`](#llmscorerproviderconfig).[`batchSize`](#batchsize)

##### maxRetries?

```ts
readonly maxRetries?: number;
```

Defined in: [llm/scorer.ts:89](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/llm/scorer.ts#L89)

Maximum retry attempts on transient failures. Default: 3.

###### Inherited from

[`LLMScorerProviderConfig`](#llmscorerproviderconfig).[`maxRetries`](#maxretries-1)

##### retryBaseMs?

```ts
readonly retryBaseMs?: number;
```

Defined in: [llm/scorer.ts:91](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/llm/scorer.ts#L91)

Base delay for exponential backoff (ms). Default: 1000.

###### Inherited from

[`LLMScorerProviderConfig`](#llmscorerproviderconfig).[`retryBaseMs`](#retrybasems)

##### circuitBreakerThreshold?

```ts
readonly circuitBreakerThreshold?: number;
```

Defined in: [llm/scorer.ts:93](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/llm/scorer.ts#L93)

Circuit breaker: max consecutive failures before pausing. Default: 5.

###### Inherited from

[`LLMScorerProviderConfig`](#llmscorerproviderconfig).[`circuitBreakerThreshold`](#circuitbreakerthreshold)

##### circuitBreakerCooldownMs?

```ts
readonly circuitBreakerCooldownMs?: number;
```

Defined in: [llm/scorer.ts:95](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/llm/scorer.ts#L95)

Circuit breaker cooldown (ms). Default: 60000.

###### Inherited from

[`LLMScorerProviderConfig`](#llmscorerproviderconfig).[`circuitBreakerCooldownMs`](#circuitbreakercooldownms)

##### candidateLo?

```ts
readonly candidateLo?: number;
```

Defined in: [llm/scorer.ts:108](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/llm/scorer.ts#L108)

Lower bound of a score band to score. Omitted: no lower bound.

A band is the caller's choice, not this function's: which scores are
"boundary" depends on the posterior, and on Abt-Buy a fixed `[0.3, 0.7]`
selects no pair at all. Callers that want a boundary should pick it from the
distribution — see `selectBoundaryPairs`.

##### candidateHi?

```ts
readonly candidateHi?: number;
```

Defined in: [llm/scorer.ts:110](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/llm/scorer.ts#L110)

Upper bound of the score band. Omitted: no upper bound.

***

### LLMCostEstimate

Defined in: [llm/scorer.ts:114](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/llm/scorer.ts#L114)

Cost estimation for an LLM scoring run.

#### Properties

##### estimatedPromptTokens

```ts
readonly estimatedPromptTokens: number;
```

Defined in: [llm/scorer.ts:115](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/llm/scorer.ts#L115)

##### estimatedCompletionTokens

```ts
readonly estimatedCompletionTokens: number;
```

Defined in: [llm/scorer.ts:116](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/llm/scorer.ts#L116)

##### estimatedCostUSD

```ts
readonly estimatedCostUSD: number;
```

Defined in: [llm/scorer.ts:117](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/llm/scorer.ts#L117)

***

### LLMCostBreakdown

Defined in: [llm/scorer.ts:121](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/llm/scorer.ts#L121)

Per-pair cost tracking in results.

#### Properties

##### promptTokens

```ts
readonly promptTokens: number;
```

Defined in: [llm/scorer.ts:122](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/llm/scorer.ts#L122)

##### completionTokens

```ts
readonly completionTokens: number;
```

Defined in: [llm/scorer.ts:123](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/llm/scorer.ts#L123)

##### costUSD

```ts
readonly costUSD: number;
```

Defined in: [llm/scorer.ts:124](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/llm/scorer.ts#L124)

***

### LLMScorerResult

Defined in: [llm/scorer.ts:139](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/llm/scorer.ts#L139)

Result from LLM scoring a record pair.

#### Properties

##### leftId

```ts
readonly leftId: number;
```

Defined in: [llm/scorer.ts:140](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/llm/scorer.ts#L140)

##### rightId

```ts
readonly rightId: number;
```

Defined in: [llm/scorer.ts:141](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/llm/scorer.ts#L141)

##### originalScore

```ts
readonly originalScore: number;
```

Defined in: [llm/scorer.ts:142](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/llm/scorer.ts#L142)

##### llmScore

```ts
readonly llmScore: number;
```

Defined in: [llm/scorer.ts:143](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/llm/scorer.ts#L143)

##### reasoning

```ts
readonly reasoning: string;
```

Defined in: [llm/scorer.ts:144](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/llm/scorer.ts#L144)

##### neutralCause?

```ts
readonly neutralCause?: NeutralCause;
```

Defined in: [llm/scorer.ts:146](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/llm/scorer.ts#L146)

Present only when `llmScore` is the neutral 0.5.

##### cost?

```ts
readonly cost?: LLMCostBreakdown;
```

Defined in: [llm/scorer.ts:148](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/llm/scorer.ts#L148)

Cost breakdown for this specific pair (if token usage was reported).

***

### FieldHint

Defined in: [llm/scorer.ts:630](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/llm/scorer.ts#L630)

Field-level hint for schema-informed LLM prompts.

#### Properties

##### name

```ts
readonly name: string;
```

Defined in: [llm/scorer.ts:631](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/llm/scorer.ts#L631)

##### semanticType

```ts
readonly semanticType: string;
```

Defined in: [llm/scorer.ts:632](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/llm/scorer.ts#L632)

##### hint

```ts
readonly hint: string;
```

Defined in: [llm/scorer.ts:633](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/llm/scorer.ts#L633)

***

### SchemaPromptConfig

Defined in: [llm/scorer.ts:637](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/llm/scorer.ts#L637)

Schema-informed prompt template with chain-of-thought reasoning.

#### Properties

##### fieldHints

```ts
readonly fieldHints: readonly FieldHint[];
```

Defined in: [llm/scorer.ts:638](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/llm/scorer.ts#L638)

##### chainOfThought?

```ts
readonly chainOfThought?: boolean;
```

Defined in: [llm/scorer.ts:639](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/llm/scorer.ts#L639)

##### domainContext?

```ts
readonly domainContext?: string;
```

Defined in: [llm/scorer.ts:640](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/llm/scorer.ts#L640)

***

### CalibrationPoint

Defined in: [llm/scorer.ts:743](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/llm/scorer.ts#L743)

Calibration point mapping a threshold to F1 metrics.

#### Properties

##### threshold

```ts
readonly threshold: number;
```

Defined in: [llm/scorer.ts:744](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/llm/scorer.ts#L744)

##### precision

```ts
readonly precision: number;
```

Defined in: [llm/scorer.ts:745](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/llm/scorer.ts#L745)

##### recall

```ts
readonly recall: number;
```

Defined in: [llm/scorer.ts:746](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/llm/scorer.ts#L746)

##### f1

```ts
readonly f1: number;
```

Defined in: [llm/scorer.ts:747](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/llm/scorer.ts#L747)

##### truePositives

```ts
readonly truePositives: number;
```

Defined in: [llm/scorer.ts:748](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/llm/scorer.ts#L748)

##### falsePositives

```ts
readonly falsePositives: number;
```

Defined in: [llm/scorer.ts:749](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/llm/scorer.ts#L749)

##### falseNegatives

```ts
readonly falseNegatives: number;
```

Defined in: [llm/scorer.ts:750](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/llm/scorer.ts#L750)

***

### ComparisonLevel

Defined in: [matching/comparison.ts:13](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/matching/comparison.ts#L13)

A single comparison level with a threshold.

#### Properties

##### label

```ts
readonly label: string;
```

Defined in: [matching/comparison.ts:15](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/matching/comparison.ts#L15)

Label for diagnostics (e.g., "exact_match", "levenshtein<2").

##### threshold?

```ts
readonly threshold?: number;
```

Defined in: [matching/comparison.ts:24](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/matching/comparison.ts#L24)

Score threshold for this level: values >= threshold are assigned to it.

Absent for `isExact`/`isNull` levels, which test the raw values instead, and
defaulted to [DEFAULT\_LEVEL\_THRESHOLD](#default-level-threshold) when a plain level omits it —
configs are JSON at runtime, so "required" only ever meant "typed in the
good path and missing in the one that ships".

##### isExact?

```ts
readonly isExact?: boolean;
```

Defined in: [matching/comparison.ts:29](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/matching/comparison.ts#L29)

SQL pushdown hint: compare with native equality instead of a similarity
function. Set by auto-configuration for identifier-like fields.

##### isNull?

```ts
readonly isNull?: boolean;
```

Defined in: [matching/comparison.ts:31](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/matching/comparison.ts#L31)

SQL pushdown hint: treat missing values as this level.

***

### ComparisonSpec

Defined in: [matching/comparison.ts:35](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/matching/comparison.ts#L35)

Configuration for comparing a single field.

#### Properties

##### field

```ts
readonly field: string;
```

Defined in: [matching/comparison.ts:37](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/matching/comparison.ts#L37)

The field being compared.

##### name?

```ts
readonly name?: string;
```

Defined in: [matching/comparison.ts:45](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/matching/comparison.ts#L45)

Optional comparison identity.

Defaults to the field name. Set it when two comparisons read the same
field with different scorers — a lexical and a semantic view of the title,
for instance — so their parameter keys and level columns cannot collide.

##### scorerName

```ts
readonly scorerName: string;
```

Defined in: [matching/comparison.ts:47](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/matching/comparison.ts#L47)

Scorer name (from registry).

##### textFields?

```ts
readonly textFields?: readonly string[];
```

Defined in: [matching/comparison.ts:59](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/matching/comparison.ts#L59)

Source fields for a text-fitted comparison (`embedding_cosine`).

Their trimmed, non-blank values are joined with single spaces in the given
order and that composed text is what the encoder sees, so a semantic view
can cover a title and its description at once without depending on a
derived `title_desc` column in the caller's data. Defaults to `[field]`.
Only valid on embedding-fitted comparisons: a lexical scorer reads one
field by construction, and accepting the option there would silently
ignore it.

##### levels

```ts
readonly levels: readonly ComparisonLevel[];
```

Defined in: [matching/comparison.ts:61](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/matching/comparison.ts#L61)

Ordered comparison levels (first match wins).

***

### ComparisonVector

Defined in: [matching/comparison.ts:151](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/matching/comparison.ts#L151)

A comparison vector — the comparison result for a single field
between two records.

#### Properties

##### field

```ts
readonly field: string;
```

Defined in: [matching/comparison.ts:153](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/matching/comparison.ts#L153)

Field name.

##### level

```ts
readonly level: string;
```

Defined in: [matching/comparison.ts:155](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/matching/comparison.ts#L155)

The comparison level that matched (first level whose threshold was met).

##### score

```ts
readonly score: number;
```

Defined in: [matching/comparison.ts:157](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/matching/comparison.ts#L157)

The raw similarity score.

##### scorer

```ts
readonly scorer: string;
```

Defined in: [matching/comparison.ts:159](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/matching/comparison.ts#L159)

The scorer used.

***

### FieldTokenStatistics

Defined in: [matching/corpus-stats.ts:34](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/matching/corpus-stats.ts#L34)

Token statistics for one field.

#### Properties

##### documentCount

```ts
readonly documentCount: number;
```

Defined in: [matching/corpus-stats.ts:36](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/matching/corpus-stats.ts#L36)

Records that contribute at least one token to this field.

##### documentFrequency

```ts
readonly documentFrequency: ReadonlyMap<string, number>;
```

Defined in: [matching/corpus-stats.ts:38](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/matching/corpus-stats.ts#L38)

Token → number of records containing it.

***

### EmbeddingRunOptions

Defined in: [matching/embedding-cosine.ts:57](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/matching/embedding-cosine.ts#L57)

Run options for an embedding-fitted comparison.

The provider is a contract, not a vendor: `TransformersEmbeddingProvider`
(local ONNX) and `ApiEmbeddingProvider` (any OpenAI-compatible endpoint)
both satisfy it, and tests inject a deterministic double.

#### Properties

##### provider

```ts
readonly provider: IEmbeddingProvider;
```

Defined in: [matching/embedding-cosine.ts:59](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/matching/embedding-cosine.ts#L59)

Embedding model adapter.

##### maxTexts?

```ts
readonly maxTexts?: number;
```

Defined in: [matching/embedding-cosine.ts:65](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/matching/embedding-cosine.ts#L65)

Hard cap on distinct texts sent to the provider in this run. Checked
before the first call; exceeding it throws instead of spending. Default:
[DEFAULT\_EMBEDDING\_MAX\_TEXTS](#default-embedding-max-texts).

##### cache?

```ts
readonly cache?: Map<string, Float32Array<ArrayBufferLike>>;
```

Defined in: [matching/embedding-cosine.ts:71](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/matching/embedding-cosine.ts#L71)

Optional cross-run cache of raw vectors, keyed by provider name, field and
text (see [embeddingCacheKey](#embeddingcachekey)). Shared across datasets or repeated
runs it turns every text already paid for into a hit.

##### batchSize?

```ts
readonly batchSize?: number;
```

Defined in: [matching/embedding-cosine.ts:73](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/matching/embedding-cosine.ts#L73)

Texts per `provider.embed` call. Default: [DEFAULT\_EMBEDDING\_BATCH](#default-embedding-batch).

***

### EmbeddingVector

Defined in: [matching/embedding-cosine.ts:77](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/matching/embedding-cosine.ts#L77)

A prepared embedding: the raw vector and its L2 norm.

#### Properties

##### values

```ts
readonly values: Float32Array;
```

Defined in: [matching/embedding-cosine.ts:78](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/matching/embedding-cosine.ts#L78)

##### norm

```ts
readonly norm: number;
```

Defined in: [matching/embedding-cosine.ts:79](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/matching/embedding-cosine.ts#L79)

***

### EmbeddingPreparationStats

Defined in: [matching/embedding-cosine.ts:83](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/matching/embedding-cosine.ts#L83)

What one preparation cost, for reporting and tests.

#### Properties

##### fields

```ts
readonly fields: readonly string[];
```

Defined in: [matching/embedding-cosine.ts:85](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/matching/embedding-cosine.ts#L85)

Fields the run prepared vectors for, in configuration order.

##### texts

```ts
readonly texts: number;
```

Defined in: [matching/embedding-cosine.ts:87](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/matching/embedding-cosine.ts#L87)

Distinct non-blank texts seen across those fields.

##### embedded

```ts
readonly embedded: number;
```

Defined in: [matching/embedding-cosine.ts:89](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/matching/embedding-cosine.ts#L89)

Texts sent to the provider (the billed quantity).

##### cacheHits

```ts
readonly cacheHits: number;
```

Defined in: [matching/embedding-cosine.ts:91](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/matching/embedding-cosine.ts#L91)

Texts served from the caller's cache instead of the provider.

##### dimensions

```ts
readonly dimensions: number;
```

Defined in: [matching/embedding-cosine.ts:93](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/matching/embedding-cosine.ts#L93)

Vector width reported by the provider.

***

### PreparedEmbedding

Defined in: [matching/embedding-cosine.ts:97](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/matching/embedding-cosine.ts#L97)

A prepared scorer and what preparing it cost.

#### Properties

##### scorer

```ts
readonly scorer: EmbeddingCosineScorer;
```

Defined in: [matching/embedding-cosine.ts:98](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/matching/embedding-cosine.ts#L98)

##### stats

```ts
readonly stats: EmbeddingPreparationStats;
```

Defined in: [matching/embedding-cosine.ts:99](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/matching/embedding-cosine.ts#L99)

***

### SemanticViewOptions

Defined in: [matching/semantic-view.ts:53](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/matching/semantic-view.ts#L53)

Options for [semanticComparisonSpec](#semanticcomparisonspec) and [withSemanticView](#withsemanticview).

#### Properties

##### field

```ts
readonly field: string;
```

Defined in: [matching/semantic-view.ts:55](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/matching/semantic-view.ts#L55)

Field whose value the semantic view reads (its default single text).

##### extraFields?

```ts
readonly extraFields?: readonly string[];
```

Defined in: [matching/semantic-view.ts:63](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/matching/semantic-view.ts#L63)

Extra fields composed after `field`, in order.

Their trimmed, non-blank values are joined with single spaces into the
text that is embedded, which is the measured composite view when
`extraFields` is `['description']`. Defaults to none (the field alone).

##### name?

```ts
readonly name?: string;
```

Defined in: [matching/semantic-view.ts:65](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/matching/semantic-view.ts#L65)

Comparison name; defaults to `${field}_semantic`.

##### levels?

```ts
readonly levels?: readonly ComparisonLevel[];
```

Defined in: [matching/semantic-view.ts:67](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/matching/semantic-view.ts#L67)

Explicit level ladder; defaults to the calibrated ladder for the text width.

***

### SemanticViewHost

Defined in: [matching/semantic-view.ts:71](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/matching/semantic-view.ts#L71)

Anything with a comparison list — a `PipelineConfig` or a settings draft.

#### Properties

##### comparisons

```ts
readonly comparisons: readonly ComparisonSpec[];
```

Defined in: [matching/semantic-view.ts:72](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/matching/semantic-view.ts#L72)

***

### CompositeSemanticViewOptions

Defined in: [matching/semantic-view.ts:79](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/matching/semantic-view.ts#L79)

Options for [withCompositeSemanticView](#withcompositesemanticview): the measured defaults
(`title` + `description`) may be renamed or given an explicit ladder.

#### Properties

##### field?

```ts
readonly field?: string;
```

Defined in: [matching/semantic-view.ts:81](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/matching/semantic-view.ts#L81)

Base field whose value leads the composed text (default `'title'`).

##### extraFields?

```ts
readonly extraFields?: readonly string[];
```

Defined in: [matching/semantic-view.ts:83](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/matching/semantic-view.ts#L83)

Companion fields appended after the base field (default `['description']`).

##### name?

```ts
readonly name?: string;
```

Defined in: [matching/semantic-view.ts:85](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/matching/semantic-view.ts#L85)

Comparison name; defaults to `${field}_semantic`.

##### levels?

```ts
readonly levels?: readonly ComparisonLevel[];
```

Defined in: [matching/semantic-view.ts:87](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/matching/semantic-view.ts#L87)

Explicit level ladder; defaults to the composed calibrated ladder.

***

### SqlComparisonConfig

Defined in: [matching/sql-comparison.ts:208](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/matching/sql-comparison.ts#L208)

Configuration for SQL-based comparison.

#### Properties

##### comparisons

```ts
readonly comparisons: readonly ComparisonSpec[];
```

Defined in: [matching/sql-comparison.ts:210](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/matching/sql-comparison.ts#L210)

Comparison specs (same as JS pipeline).

##### candidatesTable?

```ts
readonly candidatesTable?: string;
```

Defined in: [matching/sql-comparison.ts:212](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/matching/sql-comparison.ts#L212)

Table name for candidate pairs. Default: '__er_candidates'.

##### recordsTable?

```ts
readonly recordsTable?: string;
```

Defined in: [matching/sql-comparison.ts:214](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/matching/sql-comparison.ts#L214)

Table name for records. Default: '__er_records'.

***

### PairComparisonVectors

Defined in: [matching/sql-comparison.ts:252](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/matching/sql-comparison.ts#L252)

Comparison vectors of one candidate pair, keeping the pair identity.

#### Properties

##### leftId

```ts
readonly leftId: number;
```

Defined in: [matching/sql-comparison.ts:253](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/matching/sql-comparison.ts#L253)

##### rightId

```ts
readonly rightId: number;
```

Defined in: [matching/sql-comparison.ts:254](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/matching/sql-comparison.ts#L254)

##### vectors

```ts
readonly vectors: ComparisonVector[];
```

Defined in: [matching/sql-comparison.ts:255](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/matching/sql-comparison.ts#L255)

***

### BoundaryGateConfig

Defined in: [pipeline/boundary-gate.ts:87](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pipeline/boundary-gate.ts#L87)

What the gate needs, and nothing it can infer badly.

#### Properties

##### apiKey

```ts
readonly apiKey: string;
```

Defined in: [pipeline/boundary-gate.ts:89](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pipeline/boundary-gate.ts#L89)

API key for the provider. MUST be injected — never read from the environment.

##### provider?

```ts
readonly provider?: LLMProviderKind;
```

Defined in: [pipeline/boundary-gate.ts:91](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pipeline/boundary-gate.ts#L91)

Provider (default: the scorer's DeepSeek default).

##### model?

```ts
readonly model?: string;
```

Defined in: [pipeline/boundary-gate.ts:93](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pipeline/boundary-gate.ts#L93)

Model name (default: the provider's chat model).

##### apiBaseUrl?

```ts
readonly apiBaseUrl?: string;
```

Defined in: [pipeline/boundary-gate.ts:95](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pipeline/boundary-gate.ts#L95)

Base URL override for OpenAI-compatible gateways.

##### pairsPerRun?

```ts
readonly pairsPerRun?: number;
```

Defined in: [pipeline/boundary-gate.ts:104](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pipeline/boundary-gate.ts#L104)

Boundary pairs to read per run (default: 400).

This is the cost dial. Cost is linear in it — 400 pairs measured 160K-240K
tokens across the multi-class grid — and the F1 return was monotone through
400, so the default sits at the top of the measured range. Pair it with
`tokenBudget` when the provider bill must be bounded.

##### maxTokensPerPair?

```ts
readonly maxTokensPerPair?: number;
```

Defined in: [pipeline/boundary-gate.ts:106](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pipeline/boundary-gate.ts#L106)

Token ceiling per request (default: 900).

##### tokenBudget?

```ts
readonly tokenBudget?: number;
```

Defined in: [pipeline/boundary-gate.ts:114](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pipeline/boundary-gate.ts#L114)

Hard ceiling on total tokens (prompt + completion) for the whole run.

When a batch would exceed it, the run stops and the remaining pairs keep
their lexical scores. A budget that is only a hope is not a budget; this one
is checked between round trips, so the overshoot is at most one batch.

##### mode?

```ts
readonly mode?: GateMode;
```

Defined in: [pipeline/boundary-gate.ts:116](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pipeline/boundary-gate.ts#L116)

How to apply verdicts (default: 'gate').

##### gateThreshold?

```ts
readonly gateThreshold?: number;
```

Defined in: [pipeline/boundary-gate.ts:118](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pipeline/boundary-gate.ts#L118)

Verdict at or above this confirms a pair (default: 0.5).

##### maxRetries?

```ts
readonly maxRetries?: number;
```

Defined in: [pipeline/boundary-gate.ts:120](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pipeline/boundary-gate.ts#L120)

Retries per pair on a transient failure (default: the scorer's 3).

##### retryBaseMs?

```ts
readonly retryBaseMs?: number;
```

Defined in: [pipeline/boundary-gate.ts:122](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pipeline/boundary-gate.ts#L122)

Base backoff in ms (default: the scorer's 1000).

##### circuitBreakerThreshold?

```ts
readonly circuitBreakerThreshold?: number;
```

Defined in: [pipeline/boundary-gate.ts:129](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pipeline/boundary-gate.ts#L129)

Consecutive failures that open the breaker (default: the scorer's 5).

Lower values fail faster, which is what a budgeted run wants: a provider
outage should end the gate, not spend the budget on 429s.

***

### BoundaryGateReport

Defined in: [pipeline/boundary-gate.ts:137](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pipeline/boundary-gate.ts#L137)

What one gate run cost and decided. Mirrors the benchmark's accounting.

#### Properties

##### mode

```ts
readonly mode: GateMode;
```

Defined in: [pipeline/boundary-gate.ts:138](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pipeline/boundary-gate.ts#L138)

##### threshold

```ts
readonly threshold: number;
```

Defined in: [pipeline/boundary-gate.ts:140](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pipeline/boundary-gate.ts#L140)

Decision threshold the boundary was drawn around.

##### pairsPerRun

```ts
readonly pairsPerRun: number;
```

Defined in: [pipeline/boundary-gate.ts:142](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pipeline/boundary-gate.ts#L142)

Pairs requested per run.

##### evaluated

```ts
readonly evaluated: number;
```

Defined in: [pipeline/boundary-gate.ts:144](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pipeline/boundary-gate.ts#L144)

Pairs actually sent to the model.

##### accepted

```ts
readonly accepted: number;
```

Defined in: [pipeline/boundary-gate.ts:146](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pipeline/boundary-gate.ts#L146)

Verdicts confirming a pair.

##### rejected

```ts
readonly rejected: number;
```

Defined in: [pipeline/boundary-gate.ts:148](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pipeline/boundary-gate.ts#L148)

Verdicts rejecting a pair — the only source of precision here.

##### neutral

```ts
readonly neutral: number;
```

Defined in: [pipeline/boundary-gate.ts:150](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pipeline/boundary-gate.ts#L150)

Verdicts that decided nothing; these pairs were kept.

##### unparseable

```ts
readonly unparseable: number;
```

Defined in: [pipeline/boundary-gate.ts:151](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pipeline/boundary-gate.ts#L151)

##### circuitOpen

```ts
readonly circuitOpen: number;
```

Defined in: [pipeline/boundary-gate.ts:152](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pipeline/boundary-gate.ts#L152)

##### requestFailed

```ts
readonly requestFailed: number;
```

Defined in: [pipeline/boundary-gate.ts:153](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pipeline/boundary-gate.ts#L153)

##### declined

```ts
readonly declined: number;
```

Defined in: [pipeline/boundary-gate.ts:154](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pipeline/boundary-gate.ts#L154)

##### promptTokens

```ts
readonly promptTokens: number;
```

Defined in: [pipeline/boundary-gate.ts:155](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pipeline/boundary-gate.ts#L155)

##### completionTokens

```ts
readonly completionTokens: number;
```

Defined in: [pipeline/boundary-gate.ts:156](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pipeline/boundary-gate.ts#L156)

##### costUSD

```ts
readonly costUSD: number;
```

Defined in: [pipeline/boundary-gate.ts:157](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pipeline/boundary-gate.ts#L157)

##### stoppedForBudget

```ts
readonly stoppedForBudget: boolean;
```

Defined in: [pipeline/boundary-gate.ts:159](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pipeline/boundary-gate.ts#L159)

True when `tokenBudget` stopped the run before the boundary was exhausted.

***

### BoundaryGateOutcome

Defined in: [pipeline/boundary-gate.ts:163](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pipeline/boundary-gate.ts#L163)

The pairs after the gate, and the run that decided them.

#### Properties

##### pairs

```ts
readonly pairs: readonly ScoredPair[];
```

Defined in: [pipeline/boundary-gate.ts:164](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pipeline/boundary-gate.ts#L164)

##### report

```ts
readonly report: BoundaryGateReport;
```

Defined in: [pipeline/boundary-gate.ts:165](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pipeline/boundary-gate.ts#L165)

***

### GateVerdict

Defined in: [pipeline/boundary-gate.ts:222](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pipeline/boundary-gate.ts#L222)

A pair and what the model said about it.

#### Properties

##### key

```ts
readonly key: string;
```

Defined in: [pipeline/boundary-gate.ts:223](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pipeline/boundary-gate.ts#L223)

##### score

```ts
readonly score: number;
```

Defined in: [pipeline/boundary-gate.ts:224](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pipeline/boundary-gate.ts#L224)

##### cause?

```ts
readonly cause?: NeutralCause;
```

Defined in: [pipeline/boundary-gate.ts:226](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pipeline/boundary-gate.ts#L226)

Present only on a neutral verdict — why the model did not answer.

***

### CanonicalCluster

Defined in: [pipeline/canonical.ts:23](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pipeline/canonical.ts#L23)

A cluster as a sorted array entry.

#### Properties

##### clusterId

```ts
readonly clusterId: string;
```

Defined in: [pipeline/canonical.ts:24](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pipeline/canonical.ts#L24)

##### memberIds

```ts
readonly memberIds: readonly number[];
```

Defined in: [pipeline/canonical.ts:26](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pipeline/canonical.ts#L26)

Zero-based indices into the input `records` array, ascending.

##### cohesion

```ts
readonly cohesion: number;
```

Defined in: [pipeline/canonical.ts:27](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pipeline/canonical.ts#L27)

***

### CanonicalParameter

Defined in: [pipeline/canonical.ts:31](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pipeline/canonical.ts#L31)

One `field:level` probability, ordered by key.

#### Properties

##### key

```ts
readonly key: string;
```

Defined in: [pipeline/canonical.ts:32](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pipeline/canonical.ts#L32)

##### value

```ts
readonly value: number;
```

Defined in: [pipeline/canonical.ts:33](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pipeline/canonical.ts#L33)

***

### CanonicalFieldParameters

Defined in: [pipeline/canonical.ts:37](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pipeline/canonical.ts#L37)

Per-field m/u parameters with stable ordering.

#### Properties

##### field

```ts
readonly field: string;
```

Defined in: [pipeline/canonical.ts:38](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pipeline/canonical.ts#L38)

##### m

```ts
readonly m: readonly CanonicalParameter[];
```

Defined in: [pipeline/canonical.ts:39](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pipeline/canonical.ts#L39)

##### u

```ts
readonly u: readonly CanonicalParameter[];
```

Defined in: [pipeline/canonical.ts:40](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pipeline/canonical.ts#L40)

***

### CanonicalDiagnostics

Defined in: [pipeline/canonical.ts:44](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pipeline/canonical.ts#L44)

Diagnostics with every map flattened and ordered.

#### Properties

##### muParameters

```ts
readonly muParameters: readonly CanonicalFieldParameters[];
```

Defined in: [pipeline/canonical.ts:45](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pipeline/canonical.ts#L45)

##### matchWeightDistribution

```ts
readonly matchWeightDistribution: readonly MatchWeightBin[];
```

Defined in: [pipeline/canonical.ts:46](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pipeline/canonical.ts#L46)

##### unlinkableCount

```ts
readonly unlinkableCount: number;
```

Defined in: [pipeline/canonical.ts:47](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pipeline/canonical.ts#L47)

***

### CanonicalPipelineResult

Defined in: [pipeline/canonical.ts:65](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pipeline/canonical.ts#L65)

Deterministic, JSON-serialisable form of a pipeline result.

Sorting rules:
- `clusters`: by the smallest member index, then by `clusterId`; members
  ascending.
- `scoredPairs`: by `leftId`, then `rightId`.
- `singletons`: ascending.
- `diagnostics.muParameters`: by field name; keys inside each field
  ascending.
- `diagnostics.matchWeightDistribution`: by `minWeight`, then `maxWeight`.

#### Properties

##### clusters

```ts
readonly clusters: readonly CanonicalCluster[];
```

Defined in: [pipeline/canonical.ts:66](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pipeline/canonical.ts#L66)

##### scoredPairs

```ts
readonly scoredPairs: readonly ScoredPair[];
```

Defined in: [pipeline/canonical.ts:67](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pipeline/canonical.ts#L67)

##### singletons

```ts
readonly singletons: readonly number[];
```

Defined in: [pipeline/canonical.ts:68](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pipeline/canonical.ts#L68)

##### statistics

```ts
readonly statistics: CanonicalStatistics;
```

Defined in: [pipeline/canonical.ts:69](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pipeline/canonical.ts#L69)

##### diagnostics

```ts
readonly diagnostics: CanonicalDiagnostics;
```

Defined in: [pipeline/canonical.ts:70](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pipeline/canonical.ts#L70)

##### boundaryGate?

```ts
readonly boundaryGate?: BoundaryGateReport;
```

Defined in: [pipeline/canonical.ts:71](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pipeline/canonical.ts#L71)

***

### GazetteerConfig

Defined in: [pipeline/linking.ts:25](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pipeline/linking.ts#L25)

Configuration for Gazetteer matching.

#### Properties

##### comparisons

```ts
readonly comparisons: readonly ComparisonSpec[];
```

Defined in: [pipeline/linking.ts:27](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pipeline/linking.ts#L27)

Comparison specs for matching fields.

##### matchThreshold

```ts
readonly matchThreshold: number;
```

Defined in: [pipeline/linking.ts:29](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pipeline/linking.ts#L29)

Match threshold for accepting a pair as a match.

##### blockOnFields?

```ts
readonly blockOnFields?: readonly string[];
```

Defined in: [pipeline/linking.ts:31](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pipeline/linking.ts#L31)

Blocking pass fields (auto-generated if not provided).

***

### RecordLinkConfig

Defined in: [pipeline/linking.ts:153](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pipeline/linking.ts#L153)

Configuration for Record Linking.

#### Properties

##### comparisons

```ts
readonly comparisons: readonly ComparisonSpec[];
```

Defined in: [pipeline/linking.ts:155](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pipeline/linking.ts#L155)

Comparison specs for matching fields.

##### blocking?

```ts
readonly blocking?: BlockingConfig;
```

Defined in: [pipeline/linking.ts:157](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pipeline/linking.ts#L157)

Blocking configuration.

##### matchThreshold

```ts
readonly matchThreshold: number;
```

Defined in: [pipeline/linking.ts:159](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pipeline/linking.ts#L159)

Match threshold for clustering.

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

***

### BatchConfig

Defined in: [pipeline/parallel-scorer.ts:28](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pipeline/parallel-scorer.ts#L28)

Batch comparison config.

#### Properties

##### concurrency?

```ts
concurrency?: number;
```

Defined in: [pipeline/parallel-scorer.ts:30](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pipeline/parallel-scorer.ts#L30)

Maximum concurrency slots. Default: navigator.hardwareConcurrency ?? 4

***

### PipelineConfig

Defined in: [pipeline/runner.ts:61](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pipeline/runner.ts#L61)

Pipeline configuration.

#### Properties

##### blocking

```ts
readonly blocking: BlockingConfig;
```

Defined in: [pipeline/runner.ts:63](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pipeline/runner.ts#L63)

Blocking strategy configuration.

##### comparisons

```ts
readonly comparisons: readonly ComparisonSpec[];
```

Defined in: [pipeline/runner.ts:65](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pipeline/runner.ts#L65)

Comparison specs for matching.

##### matchThreshold

```ts
readonly matchThreshold: number;
```

Defined in: [pipeline/runner.ts:67](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pipeline/runner.ts#L67)

Match threshold for clustering.

##### mergePolicy?

```ts
readonly mergePolicy?: MergePolicy;
```

Defined in: [pipeline/runner.ts:77](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pipeline/runner.ts#L77)

How accepted pairs become clusters (default `connected`).

`unique` is greedy one-to-one matching: each record joins at most one
cluster and no pair chains. On the WDC Products multi-class grid — where
every entity has exactly two offers — it beats connected components by
+0.0407 B-cubed mean (9/9). It is opt-in because a dataset whose entities
have three or more records needs transitive closure.

##### tfFields?

```ts
readonly tfFields?: readonly string[];
```

Defined in: [pipeline/runner.ts:79](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pipeline/runner.ts#L79)

Fields to use for term frequency adjustment.

##### autoConfigure?

```ts
readonly autoConfigure?: boolean;
```

Defined in: [pipeline/runner.ts:81](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pipeline/runner.ts#L81)

Whether to run auto-configure (simplified in I5).

##### boundaryGate?

```ts
readonly boundaryGate?: BoundaryGateConfig;
```

Defined in: [pipeline/runner.ts:88](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pipeline/runner.ts#L88)

The boundary gate: an optional model read of the pairs nearest the decision
threshold. Gating only — rejected pairs are dropped, survivors keep their
calibrated score. See `boundary-gate.ts` for what measurement kept and what
it retired.

##### continuousAggregation?

```ts
readonly continuousAggregation?: ContinuousAggregationOptions;
```

Defined in: [pipeline/runner.ts:96](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pipeline/runner.ts#L96)

Continuous-score aggregation: an exponential tilt of the chance score
distribution, linear in each comparison's raw similarity score. Absent,
the discrete Fellegi-Sunter level weights are used. See
`fellegi-sunter/continuous-tilt.ts` for the model and BENCHMARKS.md for the
measured cells.

***

### PipelineOptions

Defined in: [pipeline/runner.ts:100](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pipeline/runner.ts#L100)

Pipeline execution options.

#### Properties

##### maxEmIterations?

```ts
readonly maxEmIterations?: number;
```

Defined in: [pipeline/runner.ts:102](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pipeline/runner.ts#L102)

Maximum EM iterations.

##### emEpsilon?

```ts
readonly emEpsilon?: number;
```

Defined in: [pipeline/runner.ts:104](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pipeline/runner.ts#L104)

EM convergence epsilon.

##### mutateInput?

```ts
readonly mutateInput?: boolean;
```

Defined in: [pipeline/runner.ts:110](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pipeline/runner.ts#L110)

If true, preprocess records in-place without cloning.
Faster and uses less memory, but mutates the input array.
Default: true (in-place). Set false to preserve input.

##### maxPairs?

```ts
readonly maxPairs?: number;
```

Defined in: [pipeline/runner.ts:118](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pipeline/runner.ts#L118)

Maximum number of candidate pairs to process in the pipeline.
When set, candidates beyond this limit are deterministically
sampled. Critical for large datasets where blocking produces
O(N²) pairs.
Default: undefined (no cap).

##### maxEmPairs?

```ts
readonly maxEmPairs?: number;
```

Defined in: [pipeline/runner.ts:124](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pipeline/runner.ts#L124)

Maximum number of pairs to use for EM parameter estimation.
Deterministic hash-based sampling for reproducibility.
Default: undefined (no cap — uses all pairs).

##### logger?

```ts
readonly logger?: ILogger;
```

Defined in: [pipeline/runner.ts:126](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pipeline/runner.ts#L126)

Structured logger for pipeline stage instrumentation. Default: NoopLogger.

##### sqlBackend?

```ts
readonly sqlBackend?: ISqlBackend;
```

Defined in: [pipeline/runner.ts:134](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pipeline/runner.ts#L134)

Optional SQL backend for EM parameter estimation.
When provided, comparison vectors are stored in SQL temp tables
and EM iterations use the database engine for data access,
reducing JS memory pressure on large datasets (100K+ pairs).
Falls back to in-memory EM if not provided.

##### embedding?

```ts
readonly embedding?: EmbeddingRunOptions;
```

Defined in: [pipeline/runner.ts:140](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pipeline/runner.ts#L140)

Provider and budget for any `embedding_cosine` comparison. Absent, a
configuration that names the scorer fails loudly; a configuration that
does not name it never touches the provider.

***

### PipelineSettings

Defined in: [pipeline/settings.ts:33](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pipeline/settings.ts#L33)

Immutable, serializable pipeline settings created by SettingsCreator.

#### Properties

##### linkType

```ts
readonly linkType: LinkType;
```

Defined in: [pipeline/settings.ts:35](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pipeline/settings.ts#L35)

Type of entity resolution operation.

##### comparisons

```ts
readonly comparisons: readonly ComparisonSpec[];
```

Defined in: [pipeline/settings.ts:37](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pipeline/settings.ts#L37)

Field comparisons with scorer + level configuration.

##### blockingRules

```ts
readonly blockingRules: readonly BlockingPass[];
```

Defined in: [pipeline/settings.ts:39](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pipeline/settings.ts#L39)

Blocking rules for candidate pair generation.

##### matchThreshold

```ts
readonly matchThreshold: number;
```

Defined in: [pipeline/settings.ts:41](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pipeline/settings.ts#L41)

Match probability threshold for clustering.

##### tfFields?

```ts
readonly tfFields?: readonly string[];
```

Defined in: [pipeline/settings.ts:43](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pipeline/settings.ts#L43)

Fields eligible for term frequency adjustment.

##### uniqueIdColumn?

```ts
readonly uniqueIdColumn?: string;
```

Defined in: [pipeline/settings.ts:45](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pipeline/settings.ts#L45)

Unique ID column name in the input data.

##### emConvergence?

```ts
readonly emConvergence?: number;
```

Defined in: [pipeline/settings.ts:47](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pipeline/settings.ts#L47)

EM convergence epsilon (default: 0.0001).

##### maxIterations?

```ts
readonly maxIterations?: number;
```

Defined in: [pipeline/settings.ts:49](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pipeline/settings.ts#L49)

Maximum EM iterations (default: 25).

##### probabilityTwoRandomRecordsMatch?

```ts
readonly probabilityTwoRandomRecordsMatch?: number;
```

Defined in: [pipeline/settings.ts:51](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pipeline/settings.ts#L51)

Estimated probability two random records match (default: 0.0001).

***

### SqlPipelineResult

Defined in: [pipeline/sql-pipeline.ts:70](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pipeline/sql-pipeline.ts#L70)

#### Properties

##### pairs

```ts
pairs: {
  leftId: number;
  rightId: number;
  score: number;
  probability: number;
  weight: number;
}[];
```

Defined in: [pipeline/sql-pipeline.ts:76](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pipeline/sql-pipeline.ts#L76)

Scored candidate pairs. `score` and `probability` are the posterior
probability; `weight` is the same posterior as log-odds in bits, which
stays informative above the point where the probability rounds to 1.

###### leftId

```ts
leftId: number;
```

###### rightId

```ts
rightId: number;
```

###### score

```ts
score: number;
```

###### probability

```ts
probability: number;
```

###### weight

```ts
weight: number;
```

##### timing

```ts
timing: {
  blockingMs: number;
  comparisonMs: number;
  emMs: number;
};
```

Defined in: [pipeline/sql-pipeline.ts:83](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pipeline/sql-pipeline.ts#L83)

###### blockingMs

```ts
blockingMs: number;
```

###### comparisonMs

```ts
comparisonMs: number;
```

###### emMs

```ts
emMs: number;
```

##### stats

```ts
stats: {
  inputRows: number;
  blockedPairs: number;
  scoredPairs: number;
};
```

Defined in: [pipeline/sql-pipeline.ts:84](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pipeline/sql-pipeline.ts#L84)

###### inputRows

```ts
inputRows: number;
```

###### blockedPairs

```ts
blockedPairs: number;
```

###### scoredPairs

```ts
scoredPairs: number;
```

##### boundaryGate?

```ts
boundaryGate?: BoundaryGateReport;
```

Defined in: [pipeline/sql-pipeline.ts:86](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pipeline/sql-pipeline.ts#L86)

Present only when a boundary gate ran, and what it cost to run.

***

### SqlPipelineConfig

Defined in: [pipeline/sql-runner.ts:66](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pipeline/sql-runner.ts#L66)

Configuration for SQL pipeline execution.

#### Properties

##### backend

```ts
readonly backend: ISqlBackend;
```

Defined in: [pipeline/sql-runner.ts:68](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pipeline/sql-runner.ts#L68)

SQL execution backend (DuckDB, PostgreSQL, etc.).

##### pipeline

```ts
readonly pipeline: PipelineConfig;
```

Defined in: [pipeline/sql-runner.ts:70](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pipeline/sql-runner.ts#L70)

Standard pipeline config (comparisons, thresholds, TF fields).

##### sqlRules

```ts
readonly sqlRules: readonly string[];
```

Defined in: [pipeline/sql-runner.ts:72](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pipeline/sql-runner.ts#L72)

Blocking rules as SQL WHERE clauses.

##### options?

```ts
readonly options?: PipelineOptions;
```

Defined in: [pipeline/sql-runner.ts:74](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pipeline/sql-runner.ts#L74)

Optional pipeline execution options.

***

### WorkerTask

Defined in: [pipeline/worker-pool.ts:15](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pipeline/worker-pool.ts#L15)

Worker Pool — Abstract interface + single-threaded reference implementation.

Defines the contract for parallel task execution. The browser package
provides a real Web Worker implementation; this module provides a
single-threaded fallback for environments without Worker API.

Design principle: core defines the contract, platform packages implement.

Reference:
  - Transferable objects: https://developer.mozilla.org/en-US/docs/Glossary/Transferable_objects
  - Atomics.waitAsync: https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Atomics/waitAsync

#### Type Parameters

| Type Parameter | Default type |
| ------ | ------ |
| <a id="type-parameter-t-3"></a> `T` | `unknown` |

#### Properties

##### id

```ts
readonly id: number;
```

Defined in: [pipeline/worker-pool.ts:17](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pipeline/worker-pool.ts#L17)

Unique task identifier.

##### payload

```ts
readonly payload: unknown;
```

Defined in: [pipeline/worker-pool.ts:19](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pipeline/worker-pool.ts#L19)

Task payload — must be serializable (structured clone or Transferable).

##### status

```ts
status: "error" | "pending" | "done" | "running";
```

Defined in: [pipeline/worker-pool.ts:21](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pipeline/worker-pool.ts#L21)

Current status.

##### result?

```ts
result?: T;
```

Defined in: [pipeline/worker-pool.ts:23](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pipeline/worker-pool.ts#L23)

Result (populated on completion).

##### error?

```ts
error?: string;
```

Defined in: [pipeline/worker-pool.ts:25](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pipeline/worker-pool.ts#L25)

Error message (populated on error).

***

### WorkerPoolConfig

Defined in: [pipeline/worker-pool.ts:28](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pipeline/worker-pool.ts#L28)

#### Properties

##### maxWorkers?

```ts
readonly maxWorkers?: number;
```

Defined in: [pipeline/worker-pool.ts:30](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pipeline/worker-pool.ts#L30)

Maximum concurrent workers. Default: hardwareConcurrency - 1 (leave 1 for UI).

##### workerScript?

```ts
readonly workerScript?: string;
```

Defined in: [pipeline/worker-pool.ts:32](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pipeline/worker-pool.ts#L32)

Worker script URL or path.

##### idleTimeoutMs?

```ts
readonly idleTimeoutMs?: number;
```

Defined in: [pipeline/worker-pool.ts:34](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pipeline/worker-pool.ts#L34)

Time-to-idle before terminating workers (ms). Default: 30000.

***

### IWorkerPool

Defined in: [pipeline/worker-pool.ts:44](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pipeline/worker-pool.ts#L44)

Abstract worker pool interface. Platform packages (browser, node) implement
this with real threading. Core provides a single-threaded fallback that uses
Promise.all — correct but not parallel.

#### Properties

##### activeWorkers

```ts
readonly activeWorkers: number;
```

Defined in: [pipeline/worker-pool.ts:52](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pipeline/worker-pool.ts#L52)

Number of active workers.

##### maxWorkers

```ts
readonly maxWorkers: number;
```

Defined in: [pipeline/worker-pool.ts:55](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pipeline/worker-pool.ts#L55)

Maximum concurrent workers.

#### Methods

##### executeAll()

```ts
executeAll<T>(tasks, processor): Promise<Map<number, T>>;
```

Defined in: [pipeline/worker-pool.ts:46](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pipeline/worker-pool.ts#L46)

Submit a batch of tasks for parallel execution.

###### Type Parameters

| Type Parameter | Default type |
| ------ | ------ |
| <a id="type-parameter-t-5"></a> `T` | `unknown` |

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `tasks` | \{ `id`: `number`; `payload`: `unknown`; \}[] |
| `processor` | [`TaskProcessor`](#taskprocessor)\<`T`\> |

###### Returns

`Promise`\<`Map`\<`number`, `T`\>\>

##### terminate()

```ts
terminate(): void;
```

Defined in: [pipeline/worker-pool.ts:58](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pipeline/worker-pool.ts#L58)

Shut down all workers.

###### Returns

`void`

***

### BloomFilterConfig

Defined in: [pprl/bloom.ts:13](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pprl/bloom.ts#L13)

#### Properties

##### ngramSize?

```ts
readonly ngramSize?: number;
```

Defined in: [pprl/bloom.ts:14](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pprl/bloom.ts#L14)

##### hashFunctions?

```ts
readonly hashFunctions?: number;
```

Defined in: [pprl/bloom.ts:15](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pprl/bloom.ts#L15)

##### filterSize?

```ts
readonly filterSize?: number;
```

Defined in: [pprl/bloom.ts:16](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pprl/bloom.ts#L16)

##### hmacKey?

```ts
readonly hmacKey?: string;
```

Defined in: [pprl/bloom.ts:17](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pprl/bloom.ts#L17)

***

### CJKNameParts

Defined in: [preprocessing/cjk.ts:255](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/preprocessing/cjk.ts#L255)

Parse a CJK name into surname and given name components.

#### Properties

##### surname

```ts
readonly surname: string;
```

Defined in: [preprocessing/cjk.ts:256](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/preprocessing/cjk.ts#L256)

##### givenName

```ts
readonly givenName: string;
```

Defined in: [preprocessing/cjk.ts:257](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/preprocessing/cjk.ts#L257)

##### isCompound

```ts
readonly isCompound: boolean;
```

Defined in: [preprocessing/cjk.ts:258](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/preprocessing/cjk.ts#L258)

***

### TransliterationFolds

Defined in: [preprocessing/romanization.ts:667](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/preprocessing/romanization.ts#L667)

Script context flags that decide which Latin spellings need folding.

#### Properties

##### japanese

```ts
readonly japanese: boolean;
```

Defined in: [preprocessing/romanization.ts:668](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/preprocessing/romanization.ts#L668)

##### korean

```ts
readonly korean: boolean;
```

Defined in: [preprocessing/romanization.ts:669](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/preprocessing/romanization.ts#L669)

***

### StorageResolution

Defined in: [storage/storage-registry.ts:62](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/storage/storage-registry.ts#L62)

Outcome of resolving a persistence backend.

#### Properties

##### backend

```ts
readonly backend: string;
```

Defined in: [storage/storage-registry.ts:64](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/storage/storage-registry.ts#L64)

Name of the provider that produced `store`.

##### store

```ts
readonly store: IEntityStore;
```

Defined in: [storage/storage-registry.ts:66](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/storage/storage-registry.ts#L66)

The initialized store.

##### persistent

```ts
readonly persistent: boolean;
```

Defined in: [storage/storage-registry.ts:68](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/storage/storage-registry.ts#L68)

True only when the store is durable and not degraded.

##### degraded

```ts
readonly degraded: boolean;
```

Defined in: [storage/storage-registry.ts:73](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/storage/storage-registry.ts#L73)

True when the requested engine could not be used and the store is running
on a fallback (or self-reports degradation).

***

### ResolveStorageOptions

Defined in: [storage/storage-registry.ts:77](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/storage/storage-registry.ts#L77)

Host-facing options shared by the Node and browser resolvers.

#### Properties

##### backend?

```ts
readonly backend?: string;
```

Defined in: [storage/storage-registry.ts:79](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/storage/storage-registry.ts#L79)

Backend name, `'auto'`, or omitted for the runtime default.

##### config?

```ts
readonly config?: unknown;
```

Defined in: [storage/storage-registry.ts:81](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/storage/storage-registry.ts#L81)

Provider-specific configuration.

##### store?

```ts
readonly store?: IEntityStore;
```

Defined in: [storage/storage-registry.ts:83](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/storage/storage-registry.ts#L83)

Inject a ready store directly; bypasses provider selection.

##### persistent?

```ts
readonly persistent?: boolean;
```

Defined in: [storage/storage-registry.ts:85](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/storage/storage-registry.ts#L85)

Durability hint for an injected store. Defaults to false (unproven).

##### provider?

```ts
readonly provider?: IStorageProvider<unknown>;
```

Defined in: [storage/storage-registry.ts:87](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/storage/storage-registry.ts#L87)

Inject a single provider; selected when no backend is named.

##### providers?

```ts
readonly providers?: readonly IStorageProvider<unknown>[];
```

Defined in: [storage/storage-registry.ts:89](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/storage/storage-registry.ts#L89)

Additional providers registered for this resolution only.

##### registry?

```ts
readonly registry?: StorageRegistry;
```

Defined in: [storage/storage-registry.ts:91](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/storage/storage-registry.ts#L91)

Host-supplied registry replacing the runtime default.

##### fallbackToMemory?

```ts
readonly fallbackToMemory?: boolean;
```

Defined in: [storage/storage-registry.ts:93](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/storage/storage-registry.ts#L93)

Fall back to the runtime memory provider when creation fails. Default true.

***

### StorageResolverDefaults

Defined in: [storage/storage-registry.ts:97](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/storage/storage-registry.ts#L97)

Runtime-specific defaults for [resolveEntityStore](#resolveentitystore).

#### Properties

##### registry

```ts
readonly registry: StorageRegistry;
```

Defined in: [storage/storage-registry.ts:99](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/storage/storage-registry.ts#L99)

Built-in providers for the runtime (node, browser, ...).

##### defaultBackend

```ts
readonly defaultBackend: string;
```

Defined in: [storage/storage-registry.ts:101](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/storage/storage-registry.ts#L101)

Backend used when the caller does not name one.

##### autoBackend

```ts
readonly autoBackend: string;
```

Defined in: [storage/storage-registry.ts:103](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/storage/storage-registry.ts#L103)

Backend that `'auto'` resolves to in this runtime.

##### fallbackProvider

```ts
readonly fallbackProvider: IStorageProvider;
```

Defined in: [storage/storage-registry.ts:105](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/storage/storage-registry.ts#L105)

Provider used for memory fallback (normally `'memory'`).

##### fallbackConfig?

```ts
readonly fallbackConfig?: unknown;
```

Defined in: [storage/storage-registry.ts:107](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/storage/storage-registry.ts#L107)

Configuration passed to the fallback provider (unused by memory).

##### logger?

```ts
readonly logger?: ILogger;
```

Defined in: [storage/storage-registry.ts:109](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/storage/storage-registry.ts#L109)

Logger for fallback notices.

***

### FieldMetadata

Defined in: [types/core.ts:32](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/types/core.ts#L32)

Metadata describing a data field.

#### Properties

##### name

```ts
readonly name: string;
```

Defined in: [types/core.ts:34](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/types/core.ts#L34)

Field name as it appears in the data source.

##### semanticType

```ts
readonly semanticType: string;
```

Defined in: [types/core.ts:36](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/types/core.ts#L36)

Detected semantic type (e.g., "email", "name", "date").

##### cardinality

```ts
readonly cardinality: number;
```

Defined in: [types/core.ts:38](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/types/core.ts#L38)

Number of distinct values observed in sample.

##### isNumeric

```ts
readonly isNumeric: boolean;
```

Defined in: [types/core.ts:40](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/types/core.ts#L40)

Whether the field appears to contain numeric data.

***

### ScoredPair

Defined in: [types/core.ts:44](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/types/core.ts#L44)

A scored candidate pair produced by the matching phase.

#### Properties

##### leftId

```ts
readonly leftId: number;
```

Defined in: [types/core.ts:45](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/types/core.ts#L45)

##### rightId

```ts
readonly rightId: number;
```

Defined in: [types/core.ts:46](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/types/core.ts#L46)

##### score

```ts
readonly score: number;
```

Defined in: [types/core.ts:48](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/types/core.ts#L48)

Aggregate similarity score in [0, 1].

##### probability?

```ts
readonly probability?: number;
```

Defined in: [types/core.ts:50](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/types/core.ts#L50)

Match probability from the Fellegi-Sunter model, if available.

##### weight?

```ts
readonly weight?: number;
```

Defined in: [types/core.ts:59](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/types/core.ts#L59)

Posterior log-odds in bits (log2), before the probability squash.

`score`/`probability` saturate at 1 for any weight above ~53 bits, so two
pairs that differ by tens of bits of evidence become indistinguishable at
that scale. Ranking or sweeping thresholds on the weight keeps the
resolution; the probability is for humans.

***

### Cluster

Defined in: [types/core.ts:63](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/types/core.ts#L63)

A cluster of records representing one real-world entity.

#### Properties

##### clusterId

```ts
readonly clusterId: string;
```

Defined in: [types/core.ts:64](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/types/core.ts#L64)

##### memberIds

```ts
readonly memberIds: number[];
```

Defined in: [types/core.ts:65](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/types/core.ts#L65)

##### cohesion

```ts
readonly cohesion: number;
```

Defined in: [types/core.ts:67](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/types/core.ts#L67)

Average pairwise similarity within the cluster.

***

### PipelineResult

Defined in: [types/core.ts:71](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/types/core.ts#L71)

The complete result of an entity resolver run.

#### Properties

##### clusters

```ts
readonly clusters: ReadonlyMap<string, Cluster>;
```

Defined in: [types/core.ts:72](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/types/core.ts#L72)

##### scoredPairs

```ts
readonly scoredPairs: readonly ScoredPair[];
```

Defined in: [types/core.ts:73](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/types/core.ts#L73)

##### singletons

```ts
readonly singletons: readonly number[];
```

Defined in: [types/core.ts:74](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/types/core.ts#L74)

##### statistics

```ts
readonly statistics: PipelineStatistics;
```

Defined in: [types/core.ts:75](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/types/core.ts#L75)

##### diagnostics

```ts
readonly diagnostics: DiagnosticData;
```

Defined in: [types/core.ts:76](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/types/core.ts#L76)

##### boundaryGate?

```ts
readonly boundaryGate?: BoundaryGateReport;
```

Defined in: [types/core.ts:78](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/types/core.ts#L78)

Present only when a boundary gate ran, and what it cost to run.

***

### PipelineStatistics

Defined in: [types/core.ts:82](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/types/core.ts#L82)

Summary statistics for a pipeline run.

#### Properties

##### totalRecords

```ts
readonly totalRecords: number;
```

Defined in: [types/core.ts:83](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/types/core.ts#L83)

##### totalClusters

```ts
readonly totalClusters: number;
```

Defined in: [types/core.ts:84](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/types/core.ts#L84)

##### matchedRecords

```ts
readonly matchedRecords: number;
```

Defined in: [types/core.ts:85](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/types/core.ts#L85)

##### matchRate

```ts
readonly matchRate: number;
```

Defined in: [types/core.ts:86](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/types/core.ts#L86)

##### averageClusterSize

```ts
readonly averageClusterSize: number;
```

Defined in: [types/core.ts:87](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/types/core.ts#L87)

##### maxClusterSize

```ts
readonly maxClusterSize: number;
```

Defined in: [types/core.ts:88](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/types/core.ts#L88)

##### executionTimeMs

```ts
readonly executionTimeMs: number;
```

Defined in: [types/core.ts:89](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/types/core.ts#L89)

***

### DiagnosticData

Defined in: [types/core.ts:93](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/types/core.ts#L93)

Diagnostic data for model introspection.

#### Properties

##### muParameters

```ts
readonly muParameters: ReadonlyMap<string, FieldMuParams>;
```

Defined in: [types/core.ts:95](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/types/core.ts#L95)

Per-field m/u parameters from the Fellegi-Sunter model.

##### matchWeightDistribution

```ts
readonly matchWeightDistribution: readonly MatchWeightBin[];
```

Defined in: [types/core.ts:97](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/types/core.ts#L97)

Match weight distribution across all candidate pairs.

##### unlinkableCount

```ts
readonly unlinkableCount: number;
```

Defined in: [types/core.ts:99](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/types/core.ts#L99)

Pairs that were blocked but scored below threshold.

***

### FieldMuParams

Defined in: [types/core.ts:103](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/types/core.ts#L103)

m-probability and u-probability for a single field.

#### Properties

##### mProbabilities

```ts
readonly mProbabilities: ReadonlyMap<string, number>;
```

Defined in: [types/core.ts:104](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/types/core.ts#L104)

##### uProbabilities

```ts
readonly uProbabilities: ReadonlyMap<string, number>;
```

Defined in: [types/core.ts:105](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/types/core.ts#L105)

***

### MatchWeightBin

Defined in: [types/core.ts:109](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/types/core.ts#L109)

A histogram bin for match weight distribution.

#### Properties

##### minWeight

```ts
readonly minWeight: number;
```

Defined in: [types/core.ts:110](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/types/core.ts#L110)

##### maxWeight

```ts
readonly maxWeight: number;
```

Defined in: [types/core.ts:111](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/types/core.ts#L111)

##### count

```ts
readonly count: number;
```

Defined in: [types/core.ts:112](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/types/core.ts#L112)

***

### MemoryGuardConfig

Defined in: [utils/memory-guard.ts:4](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/utils/memory-guard.ts#L4)

Memory guard state and thresholds.

#### Properties

##### warnThreshold?

```ts
readonly warnThreshold?: number;
```

Defined in: [utils/memory-guard.ts:6](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/utils/memory-guard.ts#L6)

Memory threshold in bytes at which to emit warnings. Default: 500MB.

##### errorThreshold?

```ts
readonly errorThreshold?: number;
```

Defined in: [utils/memory-guard.ts:8](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/utils/memory-guard.ts#L8)

Memory threshold in bytes at which to reject operations. Default: 2GB.

***

### MemorySnapshot

Defined in: [utils/memory-guard.ts:12](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/utils/memory-guard.ts#L12)

Current memory snapshot.

#### Properties

##### heapUsed

```ts
readonly heapUsed: number;
```

Defined in: [utils/memory-guard.ts:14](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/utils/memory-guard.ts#L14)

Current process heap used (bytes).

##### heapTotal

```ts
readonly heapTotal: number;
```

Defined in: [utils/memory-guard.ts:16](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/utils/memory-guard.ts#L16)

Total heap size (bytes).

##### warned

```ts
readonly warned: boolean;
```

Defined in: [utils/memory-guard.ts:18](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/utils/memory-guard.ts#L18)

Whether the warn threshold has been exceeded.

## Type Aliases

### SemanticType

```ts
type SemanticType = 
  | "email"
  | "phone"
  | "name"
  | "surname"
  | "address"
  | "city"
  | "postcode"
  | "date"
  | "company"
  | "product"
  | "numeric"
  | "identifier"
  | "text";
```

Defined in: [auto-config/detector.ts:11](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/auto-config/detector.ts#L11)

Semantic type inferred for a field.

***

### WeightingScheme

```ts
type WeightingScheme = "CBS" | "JACCARD" | "COSINE" | "DICE" | "ECBS" | "EJS" | "X2";
```

Defined in: [blocking/meta-blocking.ts:38](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/blocking/meta-blocking.ts#L38)

Available meta-blocking weighting schemes.

| Scheme   | Formula |
|----------|---------|
| CBS      | Co-occurrence count (raw frequency) |
| JACCARD  | |A ∩ B| / |A ∪ B| |
| COSINE   | |A ∩ B| / √(|A| × |B|) |
| DICE     | 2·|A ∩ B| / (|A| + |B|) |
| ECBS     | co-occur × log10(N/|A|) × log10(N/|B|) |
| EJS      | JS score × log10(distinct/comp[A]) × log10(distinct/comp[B]) |
| X2       | Chi-square statistic |

***

### PruningMethod

```ts
type PruningMethod = "WEP" | "CEP" | "CNP" | "RCNP" | "WNP" | "BLAST" | "RWNP" | "CP";
```

Defined in: [blocking/meta-blocking.ts:232](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/blocking/meta-blocking.ts#L232)

Available pruning methods.

***

### BlockingStrategy

```ts
type BlockingStrategy = "composite" | "token";
```

Defined in: [blocking/types.ts:43](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/blocking/types.ts#L43)

How a pass turns a record into blocking keys.

- `composite` (default): the transformed field values are concatenated into
  one key, so two records block together only when every field agrees.
- `token`: the transformed values are split on non-alphanumerics and one key
  per token is emitted, so two records block together when they share any
  word. This is the classic token-blocking strategy: on product titles the
  leading brand diverges ("Canon PowerShot SD500" vs "SD500 Digital Camera")
  yet they still share `sd500`, and a composite key cannot express that.

***

### TokenVocabulary

```ts
type TokenVocabulary = ReadonlySet<string>;
```

Defined in: [blocking/types.ts:73](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/blocking/types.ts#L73)

Document frequency of every token a pass would emit, keyed by blocking key.

A vocabulary is computed once per pass over the whole corpus so that the
in-memory and SQL blockers prune exactly the same tokens — two independent
prunings would produce different candidate sets and a recall difference that
looks like a modelling effect but is really a plumbing bug.

***

### BlockingTransform

```ts
type BlockingTransform = 
  | "lowercase"
  | "uppercase"
  | "strip"
  | "digits_only"
  | "digit_runs"
  | "alpha_only"
  | "soundex"
  | `substring:${number}:${number}`
  | "metaphone"
  | "cjk_fold"
  | "cjk_romanize";
```

Defined in: [blocking/types.ts:94](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/blocking/types.ts#L94)

Transforms applied to blocking key values.

***

### MergePolicy

```ts
type MergePolicy = "connected" | "unique";
```

Defined in: [clustering/algorithms.ts:181](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/clustering/algorithms.ts#L181)

Merge policy: how accepted pairs become clusters.

- `connected`: union-find connected components (transitive closure). A chain
  of pairs merges every record it touches into one cluster, which is right
  when entities can have three or more records but lets one false positive
  chain two entities together.
- `unique`: greedy one-to-one matching (best match). Pairs are accepted in
  descending score order and only while both endpoints are still free, so a
  record joins at most one cluster and no edge propagates. Measured on the
  nine WDC Products multi-class cells at +0.0407 B-cubed mean over connected
  components (9/9), because those entities have exactly two offers each and
  transitive closure was chaining them.

***

### EmbedRequestBuilder

```ts
type EmbedRequestBuilder = (texts) => Record<string, unknown>;
```

Defined in: [embedding/adapters.ts:5](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/embedding/adapters.ts#L5)

Shared embedding adapter types and helpers (platform-agnostic).
Used by both node and browser embedding providers.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `texts` | readonly `string`[] |

#### Returns

`Record`\<`string`, `unknown`\>

***

### EmbedResponseParser

```ts
type EmbedResponseParser = (json) => Float32Array[];
```

Defined in: [embedding/adapters.ts:6](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/embedding/adapters.ts#L6)

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `json` | `Record`\<`string`, `unknown`\> |

#### Returns

`Float32Array`[]

***

### ErrorCode

```ts
type ErrorCode = string;
```

Defined in: [errors/hierarchy.ts:25](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/errors/hierarchy.ts#L25)

Error code format: ER_{CATEGORY}_{CODE}

***

### ResolvedContinuousAggregation

```ts
type ResolvedContinuousAggregation = Required<ContinuousAggregationOptions>;
```

Defined in: [fellegi-sunter/continuous-tilt.ts:80](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/fellegi-sunter/continuous-tilt.ts#L80)

Options after defaults and validation have been applied.

***

### LevelRow

```ts
type LevelRow = readonly number[];
```

Defined in: [fellegi-sunter/level-training.ts:30](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/fellegi-sunter/level-training.ts#L30)

One candidate pair as the SQL layer reports it: the level index each
comparison landed on, in the same order as the comparison list.

`-1` means "no level matched" — the field disagreed at every threshold. It is
a distinct outcome (a negative signal), not a missing value, so it is kept as
its own level and learned like any other.

***

### SurvivorStrategy

```ts
type SurvivorStrategy = 
  | "longest"
  | "most_popular"
  | "most_complete"
  | "source_priority"
  | "first"
  | "concatenate"
  | "avg"
  | "min"
  | "max"
  | "sum"
  | "median"
  | "most_recent"
  | "oldest";
```

Defined in: [golden-record.ts:8](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/golden-record.ts#L8)

Field-level survivorship strategy.

***

### EntityStatus

```ts
type EntityStatus = "active" | "merged_into" | "split_from" | "retired";
```

Defined in: [identity/identity-store.ts:69](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/identity/identity-store.ts#L69)

Status of an entity in the identity graph.

***

### EventKind

```ts
type EventKind = 
  | "entity_created"
  | "record_absorbed"
  | "entities_merged"
  | "entity_split"
  | "entity_retired"
  | "entity_promoted";
```

Defined in: [identity/identity-store.ts:124](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/identity/identity-store.ts#L124)

Type of identity event for audit trail.

***

### ClaimType

```ts
type ClaimType = "observation" | "inference" | "verified" | "directive";
```

Defined in: [identity/identity-store.ts:133](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/identity/identity-store.ts#L133)

Authority level for an event claim.

***

### LogLevel

```ts
type LogLevel = "debug" | "info" | "warn" | "error";
```

Defined in: [interfaces/ILogger.ts:13](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/interfaces/ILogger.ts#L13)

Standard log levels.

***

### ScorerFactory

```ts
type ScorerFactory = () => IScorer;
```

Defined in: [interfaces/IScorer.ts:30](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/interfaces/IScorer.ts#L30)

Factory type for creating scorers.

#### Returns

[`IScorer`](#iscorer)

***

### SqlRow

```ts
type SqlRow = Record<string, unknown>;
```

Defined in: [interfaces/ISqlBackend.ts:16](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/interfaces/ISqlBackend.ts#L16)

A row returned from a SQL query.

***

### ProviderKind

```ts
type ProviderKind = "openai-compatible" | "deepseek" | "zhipu" | "openai" | "custom";
```

Defined in: [llm/providers.ts:17](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/llm/providers.ts#L17)

Model provider abstraction.

The pipeline must not know which vendor produced a completion. Everything
vendor-specific lives in configuration: endpoint, model id, auth header,
JSON-mode support, and pricing. Users can supply their own [LLMProvider](#llmprovider)
or [EmbeddingProvider](#embeddingprovider) implementation without touching the pipeline.

Both weak (non-reasoning) and strong (reasoning) models are first-class:
reasoning models are handled by leaving sampling decisions to the provider
and by never relying on temperature for determinism.

Cost is measured, not assumed: usage is read from the response, falling back
to a character-based estimate when a provider omits it.

***

### LLMProviderKind

```ts
type LLMProviderKind = "deepseek" | "openai" | "anthropic" | "ollama" | "custom";
```

Defined in: [llm/scorer.ts:24](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/llm/scorer.ts#L24)

Supported LLM providers.

***

### NeutralCause

```ts
type NeutralCause = "unparseable" | "circuitOpen" | "requestFailed" | "declined";
```

Defined in: [llm/scorer.ts:136](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/llm/scorer.ts#L136)

Why a verdict is neutral (0.5).

The scorer returns 0.5 for four different situations, and they mean different
things: a truncated reply, an open circuit, a failed request, or a model that
genuinely declined. Callers that gate on verdicts must not fold a broken run
into a rejection, so the cause travels as a field rather than as prose the
caller has to pattern-match.

***

### CorpusStatistics

```ts
type CorpusStatistics = ReadonlyMap<string, FieldTokenStatistics>;
```

Defined in: [matching/corpus-stats.ts:42](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/matching/corpus-stats.ts#L42)

Token statistics for every field that needs them, keyed by field name.

***

### ScorerInitResult

```ts
type ScorerInitResult = "wasm" | "js";
```

Defined in: [matching/scorers/registry.ts:23](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/matching/scorers/registry.ts#L23)

Result of scorer initialization.

***

### CalibratedSemanticLevel

```ts
type CalibratedSemanticLevel = ComparisonLevel & {
  threshold: number;
};
```

Defined in: [matching/semantic-view.ts:25](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/matching/semantic-view.ts#L25)

A calibrated level whose cut is always present (unlike a generic level).

#### Type Declaration

| Name | Type | Defined in |
| ------ | ------ | ------ |
| `threshold` | `number` | [matching/semantic-view.ts:25](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/matching/semantic-view.ts#L25) |

***

### ScorerFn

```ts
type ScorerFn = (a, b) => number;
```

Defined in: [matching/sql-comparison.ts:357](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/matching/sql-comparison.ts#L357)

A callback that computes a similarity score for a pair of field values.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `a` | `unknown` |
| `b` | `unknown` |

#### Returns

`number`

***

### GateMode

```ts
type GateMode = "gate" | "replace";
```

Defined in: [pipeline/boundary-gate.ts:84](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pipeline/boundary-gate.ts#L84)

How the model's verdicts are applied to the base ranking.

***

### CanonicalStatistics

```ts
type CanonicalStatistics = Omit<PipelineStatistics, "executionTimeMs">;
```

Defined in: [pipeline/canonical.ts:51](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pipeline/canonical.ts#L51)

Statistics without the wall-clock field.

***

### LMParseResponse

```ts
type LMParseResponse = (rawResponse, pairs) => LMPairVerdict[];
```

Defined in: [pipeline/llm-adapter.ts:28](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pipeline/llm-adapter.ts#L28)

Response parser: extracts verdicts from raw LLM output.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `rawResponse` | `string` |
| `pairs` | readonly [`LMPair`](#lmpair)[] |

#### Returns

[`LMPairVerdict`](#lmpairverdict)[]

***

### LMPromptBuilder

```ts
type LMPromptBuilder = (pairs) => string;
```

Defined in: [pipeline/llm-adapter.ts:31](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pipeline/llm-adapter.ts#L31)

Prompt builder: constructs the prompt from a batch of pairs.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `pairs` | readonly [`LMPair`](#lmpair)[] |

#### Returns

`string`

***

### LinkType

```ts
type LinkType = "dedupe_only" | "link_only" | "link_and_dedupe";
```

Defined in: [pipeline/settings.ts:26](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pipeline/settings.ts#L26)

The type of entity resolution operation.

***

### TaskProcessor

```ts
type TaskProcessor<T> = (payload) => Promise<T>;
```

Defined in: [pipeline/worker-pool.ts:37](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pipeline/worker-pool.ts#L37)

#### Type Parameters

| Type Parameter | Default type |
| ------ | ------ |
| <a id="type-parameter-t-4"></a> `T` | `unknown` |

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `payload` | `unknown` |

#### Returns

`Promise`\<`T`\>

***

### RecordId

```ts
type RecordId = number;
```

Defined in: [types/core.ts:7](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/types/core.ts#L7)

Unique identifier for a record within a dataset.

***

### EntityId

```ts
type EntityId = string;
```

Defined in: [types/core.ts:10](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/types/core.ts#L10)

Unique identifier for an entity (cluster) across datasets.

***

### RawRecord

```ts
type RawRecord = Record<string, unknown>;
```

Defined in: [types/core.ts:13](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/types/core.ts#L13)

A raw record — any object with string-indexable fields.

## Variables

### DEFAULT\_CONTINUOUS\_PRIOR

```ts
const DEFAULT_CONTINUOUS_PRIOR: 0.03 = 0.03;
```

Defined in: [fellegi-sunter/continuous-tilt.ts:44](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/fellegi-sunter/continuous-tilt.ts#L44)

Default prior match probability inside a blocked candidate pool.

***

### DEFAULT\_CONTINUOUS\_RIDGE

```ts
const DEFAULT_CONTINUOUS_RIDGE: 0.01 = 0.01;
```

Defined in: [fellegi-sunter/continuous-tilt.ts:47](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/fellegi-sunter/continuous-tilt.ts#L47)

L2 penalty on the tilt weights (keeps a singular covariance solvable).

***

### DEFAULT\_CONTINUOUS\_ITERATIONS

```ts
const DEFAULT_CONTINUOUS_ITERATIONS: 80 = 80;
```

Defined in: [fellegi-sunter/continuous-tilt.ts:50](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/fellegi-sunter/continuous-tilt.ts#L50)

Outer EM iterations before the fit stops at its current parameters.

***

### DEFAULT\_CONTINUOUS\_SAMPLE\_PER\_SIDE

```ts
const DEFAULT_CONTINUOUS_SAMPLE_PER_SIDE: 400 = 400;
```

Defined in: [fellegi-sunter/continuous-tilt.ts:53](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/fellegi-sunter/continuous-tilt.ts#L53)

Random record pairs drawn per side to estimate the chance expectation.

***

### NO\_LEVEL

```ts
const NO_LEVEL: -1 = -1;
```

Defined in: [fellegi-sunter/level-training.ts:33](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/fellegi-sunter/level-training.ts#L33)

Level index used when a comparison matches none of its thresholds.

***

### MISSING\_LEVEL\_INDEX

```ts
const MISSING_LEVEL_INDEX: -2 = -2;
```

Defined in: [fellegi-sunter/level-training.ts:43](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/fellegi-sunter/level-training.ts#L43)

Level index for a field missing on at least one side.

Separate from [NO\_LEVEL](#no-level): absence is not a disagreement, and merging
the two made a genuine contradiction look as weak as an unobserved field.
A spec that declares an explicit `isNull` level receives that level's index
instead of this sentinel.

***

### NORMAL\_Z\_95

```ts
const NORMAL_Z_95: 1.959963984540054 = 1.959963984540054;
```

Defined in: [fellegi-sunter/level-training.ts:233](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/fellegi-sunter/level-training.ts#L233)

z for a two-sided 95% normal interval.

***

### MATCH\_WEIGHT\_INTERPRETATION

```ts
const MATCH_WEIGHT_INTERPRETATION: {
  NEUTRAL: 0;
  WEAK: 2;
  MODERATE: 3;
  STRONG: 4;
  VERY_STRONG: 7;
};
```

Defined in: [fellegi-sunter/match-weight.ts:151](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/fellegi-sunter/match-weight.ts#L151)

Interpreting match weights (for diagnostics):
- M = 0  → 50% probability
- M = 2  → ~80% probability
- M = 3  → ~90% probability
- M = 4  → ~95% probability
- M = 7  → ~99% probability

#### Type Declaration

| Name | Type | Default value | Defined in |
| ------ | ------ | ------ | ------ |
| <a id="property-neutral"></a> `NEUTRAL` | `0` | `0` | [fellegi-sunter/match-weight.ts:152](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/fellegi-sunter/match-weight.ts#L152) |
| <a id="property-weak"></a> `WEAK` | `2` | `2` | [fellegi-sunter/match-weight.ts:153](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/fellegi-sunter/match-weight.ts#L153) |
| <a id="property-moderate"></a> `MODERATE` | `3` | `3` | [fellegi-sunter/match-weight.ts:154](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/fellegi-sunter/match-weight.ts#L154) |
| <a id="property-strong"></a> `STRONG` | `4` | `4` | [fellegi-sunter/match-weight.ts:155](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/fellegi-sunter/match-weight.ts#L155) |
| <a id="property-very_strong"></a> `VERY_STRONG` | `7` | `7` | [fellegi-sunter/match-weight.ts:156](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/fellegi-sunter/match-weight.ts#L156) |

***

### MODEL\_VERSION

```ts
const MODEL_VERSION: "1.0.0" = '1.0.0';
```

Defined in: [fellegi-sunter/model-serialization.ts:14](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/fellegi-sunter/model-serialization.ts#L14)

Current model format version. Increment on breaking schema changes.

***

### NoopLogger

```ts
const NoopLogger: ILogger;
```

Defined in: [interfaces/ILogger.ts:42](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/interfaces/ILogger.ts#L42)

No-op logger implementation. Used as the default when no logger
is provided. All methods silently discard messages.

***

### PROVIDER\_PRESETS

```ts
const PROVIDER_PRESETS: Readonly<Record<Exclude<ProviderKind, "custom">, Preset>>;
```

Defined in: [llm/providers.ts:134](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/llm/providers.ts#L134)

Provider presets. Pricing is an estimate snapshot (`2026-12`) used only for
reporting; override it per deployment to match your contract.

***

### DEFAULT\_LEVEL\_THRESHOLD

```ts
const DEFAULT_LEVEL_THRESHOLD: 0.7 = 0.7;
```

Defined in: [matching/comparison.ts:83](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/matching/comparison.ts#L83)

Threshold applied to a level that does not declare one.

Configs are plain JSON at runtime, so a level can arrive without a usable
threshold. Defaulting here keeps the in-memory matcher and the SQL pushdown
in agreement — otherwise `undefined` reaches the SQL generator and DuckDB
reports `Referenced column "undefined" not found`.

***

### MISSING\_LEVEL

```ts
const MISSING_LEVEL: "missing" = 'missing';
```

Defined in: [matching/comparison.ts:86](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/matching/comparison.ts#L86)

Reserved comparison-level label for a field missing on at least one side.

***

### COMPARISON\_LEVELS

```ts
const COMPARISON_LEVELS: {
  EXACT_MATCH: {
     label: "exact_match";
     threshold: 0.99;
  };
  STRONG_MATCH: {
     label: "strong_match";
     threshold: 0.85;
  };
  MODERATE_MATCH: {
     label: "moderate_match";
     threshold: 0.7;
  };
  WEAK_MATCH: {
     label: "weak_match";
     threshold: 0.5;
  };
};
```

Defined in: [matching/comparison.ts:249](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/matching/comparison.ts#L249)

Common comparison level presets.

#### Type Declaration

| Name | Type | Default value | Defined in |
| ------ | ------ | ------ | ------ |
| <a id="property-exact_match"></a> `EXACT_MATCH` | \{ `label`: `"exact_match"`; `threshold`: `0.99`; \} | - | [matching/comparison.ts:250](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/matching/comparison.ts#L250) |
| `EXACT_MATCH.label` | `"exact_match"` | `'exact_match'` | [matching/comparison.ts:250](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/matching/comparison.ts#L250) |
| `EXACT_MATCH.threshold` | `0.99` | `0.99` | [matching/comparison.ts:250](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/matching/comparison.ts#L250) |
| <a id="property-strong_match"></a> `STRONG_MATCH` | \{ `label`: `"strong_match"`; `threshold`: `0.85`; \} | - | [matching/comparison.ts:251](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/matching/comparison.ts#L251) |
| `STRONG_MATCH.label` | `"strong_match"` | `'strong_match'` | [matching/comparison.ts:251](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/matching/comparison.ts#L251) |
| `STRONG_MATCH.threshold` | `0.85` | `0.85` | [matching/comparison.ts:251](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/matching/comparison.ts#L251) |
| <a id="property-moderate_match"></a> `MODERATE_MATCH` | \{ `label`: `"moderate_match"`; `threshold`: `0.7`; \} | - | [matching/comparison.ts:252](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/matching/comparison.ts#L252) |
| `MODERATE_MATCH.label` | `"moderate_match"` | `'moderate_match'` | [matching/comparison.ts:252](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/matching/comparison.ts#L252) |
| `MODERATE_MATCH.threshold` | `0.7` | `0.7` | [matching/comparison.ts:252](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/matching/comparison.ts#L252) |
| <a id="property-weak_match"></a> `WEAK_MATCH` | \{ `label`: `"weak_match"`; `threshold`: `0.5`; \} | - | [matching/comparison.ts:253](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/matching/comparison.ts#L253) |
| `WEAK_MATCH.label` | `"weak_match"` | `'weak_match'` | [matching/comparison.ts:253](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/matching/comparison.ts#L253) |
| `WEAK_MATCH.threshold` | `0.5` | `0.5` | [matching/comparison.ts:253](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/matching/comparison.ts#L253) |

***

### CORPUS\_SCORERS

```ts
const CORPUS_SCORERS: readonly string[];
```

Defined in: [matching/corpus-stats.ts:23](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/matching/corpus-stats.ts#L23)

Scorer names whose score depends on corpus statistics, not on the pair alone.

***

### IDF\_COSINE

```ts
const IDF_COSINE: "idf_cosine" = 'idf_cosine';
```

Defined in: [matching/corpus-stats.ts:31](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/matching/corpus-stats.ts#L31)

Name of the IDF-weighted cosine scorer.

***

### EMBEDDING\_COSINE

```ts
const EMBEDDING_COSINE: "embedding_cosine" = 'embedding_cosine';
```

Defined in: [matching/embedding-cosine.ts:31](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/matching/embedding-cosine.ts#L31)

Name of the embedding-backed cosine comparison.

***

### DEFAULT\_EMBEDDING\_MAX\_TEXTS

```ts
const DEFAULT_EMBEDDING_MAX_TEXTS: 4096 = 4096;
```

Defined in: [matching/embedding-cosine.ts:40](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/matching/embedding-cosine.ts#L40)

Default ceiling on distinct texts embedded in one run.

One run of the WDC Products grid compares ~2,000 offers per field; the cap
leaves room for a second field and for a corpus a few times larger while
still stopping a runaway call on a million-row table before it bills.

***

### DEFAULT\_EMBEDDING\_BATCH

```ts
const DEFAULT_EMBEDDING_BATCH: 64 = 64;
```

Defined in: [matching/embedding-cosine.ts:43](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/matching/embedding-cosine.ts#L43)

Default number of texts handed to one `provider.embed` call.

***

### exactScorer

```ts
const exactScorer: IScorer;
```

Defined in: [matching/scorers/js/scorers.ts:64](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/matching/scorers/js/scorers.ts#L64)

Exact match: 1.0 if equal after trimming, 0.0 otherwise.
Best for: identifiers, emails, phone numbers (after normalization).

***

### levenshteinScorer

```ts
const levenshteinScorer: IScorer;
```

Defined in: [matching/scorers/js/scorers.ts:78](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/matching/scorers/js/scorers.ts#L78)

Normalized Levenshtein similarity [0, 1].
Best for: general text with typos.

***

### damerauLevenshteinScorer

```ts
const damerauLevenshteinScorer: IScorer;
```

Defined in: [matching/scorers/js/scorers.ts:92](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/matching/scorers/js/scorers.ts#L92)

Normalized Damerau-Levenshtein similarity (includes transpositions).
Best for: text with character-swap errors (e.g., "CAKE" vs "ACKE").

***

### jaroScorer

```ts
const jaroScorer: IScorer;
```

Defined in: [matching/scorers/js/scorers.ts:104](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/matching/scorers/js/scorers.ts#L104)

Jaro similarity [0, 1].
Best for: short strings like ID numbers where character order matters less.

***

### jaroWinklerScorer

```ts
const jaroWinklerScorer: IScorer;
```

Defined in: [matching/scorers/js/scorers.ts:116](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/matching/scorers/js/scorers.ts#L116)

Jaro-Winkler similarity — Jaro with prefix bonus.
Best for: personal names (MARTHA vs MARHTA = 0.961).

***

### diceScorer

```ts
const diceScorer: IScorer;
```

Defined in: [matching/scorers/js/scorers.ts:128](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/matching/scorers/js/scorers.ts#L128)

Dice coefficient — bigram overlap [0, 1].
Best for: multi-word text, company names.

***

### jaccardScorer

```ts
const jaccardScorer: IScorer;
```

Defined in: [matching/scorers/js/scorers.ts:140](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/matching/scorers/js/scorers.ts#L140)

Jaccard similarity — n-gram set overlap [0, 1].
Best for: sets, addresses split into tokens.

***

### overlapScorer

```ts
const overlapScorer: IScorer;
```

Defined in: [matching/scorers/js/scorers.ts:152](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/matching/scorers/js/scorers.ts#L152)

Overlap coefficient [0, 1].
Best for: cases where subset/superset relationship matters.

***

### lcsScorer

```ts
const lcsScorer: IScorer;
```

Defined in: [matching/scorers/js/scorers.ts:164](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/matching/scorers/js/scorers.ts#L164)

Longest Common Subsequence similarity [0, 1].
Best for: preserving order in long text comparisons.

***

### soundexScorer

```ts
const soundexScorer: IScorer;
```

Defined in: [matching/scorers/js/scorers.ts:176](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/matching/scorers/js/scorers.ts#L176)

Soundex phonetic match: 1.0 if same Soundex code, 0.0 otherwise.
Best for: English surnames — Robert vs Rupert share R163.

***

### doubleMetaphoneScorer

```ts
const doubleMetaphoneScorer: IScorer;
```

Defined in: [matching/scorers/js/scorers.ts:198](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/matching/scorers/js/scorers.ts#L198)

Double Metaphone fuzzy phonetic match.
Best for: non-English names, complex phonetic variations.

***

### cjkPinyinScorer

```ts
const cjkPinyinScorer: IScorer;
```

Defined in: [matching/scorers/js/scorers.ts:228](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/matching/scorers/js/scorers.ts#L228)

Pinyin / script-bridging similarity for Chinese names and organisations.

Hanzi characters are transliterated to pinyin readings (with alternatives
for polyphonic characters) and compared against both Hanzi and Latin
spellings; see `preprocessing/pinyin.ts` for the two comparing keys. This is
a weak field-level signal by design: it links `张伟`, `張偉`, `Zhang Wei` and
`Wei Zhang`, and homophones such as `张玮`, while phone/email/organisation
evidence still separates two genuinely different people with the same
pronunciation.

***

### tokenSortScorer

```ts
const tokenSortScorer: IScorer;
```

Defined in: [matching/scorers/js/scorers.ts:253](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/matching/scorers/js/scorers.ts#L253)

Token Sort Ratio: tokenize both strings, sort alphabetically, then
compute Jaro-Winkler on the joined sorted tokens.
Best for: word-order-independent comparisons (names, addresses).

***

### digitTokenSetScorer

```ts
const digitTokenSetScorer: IScorer;
```

Defined in: [matching/scorers/js/scorers.ts:315](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/matching/scorers/js/scorers.ts#L315)

***

### tfidfCosineScorer

```ts
const tfidfCosineScorer: IScorer;
```

Defined in: [matching/scorers/js/scorers.ts:333](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/matching/scorers/js/scorers.ts#L333)

TF-IDF Cosine similarity using character bigrams as tokens.
Best for: product names, short text where bigram patterns matter.

***

### qgramJaccardScorer

```ts
const qgramJaccardScorer: IScorer;
```

Defined in: [matching/scorers/js/scorers.ts:384](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/matching/scorers/js/scorers.ts#L384)

Q-gram TF-IDF: tokenize into q-grams and compute Jaccard on the sets.
Best for: pyJedAI-compatible token-based comparisons.

***

### ensembleScorer

```ts
const ensembleScorer: IScorer;
```

Defined in: [matching/scorers/js/scorers.ts:421](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/matching/scorers/js/scorers.ts#L421)

Ensemble scorer: GoldenMatch-inspired max-of-three for name matching.

Instead of weighted averaging (which can be pulled down by one weak signal),
this picks the BEST matching signal across three independent dimensions:
  - jaro_winkler: catches typos and character swaps
  - token_sort:    catches word reordering
  - soundex:       catches phonetic variants (weighted at 0.8 to prevent
                    false positives from common phonetic collisions)

Best for: name, surname, company, and product fields where different
          types of variation benefit from different similarity measures.

Reference: GoldenMatch's ensemble strategy in goldenmatch/scoring.py

***

### numericDiffScorer

```ts
const numericDiffScorer: IScorer;
```

Defined in: [matching/scorers/js/scorers.ts:454](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/matching/scorers/js/scorers.ts#L454)

Numeric difference scorer: 1.0 if equal, linear relative decay otherwise.

Uses RELATIVE normalization: score = 1 - |a-b| / max(|a|, |b|, 1).
This means a difference of 1 is large for small numbers (1 vs 2 → 0.5)
but negligible for large numbers (100 vs 101 → 0.99). This is the
standard approach for price, quantity, and other magnitude-sensitive
fields — a $1 difference matters more on a $2 item than a $200 item.

For absolute-threshold comparisons (e.g., "within 5 units"), use
comparison levels with explicit thresholds instead.

Best for: numeric fields (age, quantity, price).

***

### dateDiffScorer

```ts
const dateDiffScorer: IScorer;
```

Defined in: [matching/scorers/js/scorers.ts:472](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/matching/scorers/js/scorers.ts#L472)

Date difference scorer: similarity based on days between two dates.
Best for: date of birth, event dates.

***

### booleanMatchScorer

```ts
const booleanMatchScorer: IScorer;
```

Defined in: [matching/scorers/js/scorers.ts:496](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/matching/scorers/js/scorers.ts#L496)

Boolean match: 1.0 if both truthy or both falsy.
Best for: binary flags, yes/no fields.

***

### radialScorer

```ts
const radialScorer: IScorer;
```

Defined in: [matching/scorers/js/scorers.ts:511](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/matching/scorers/js/scorers.ts#L511)

Radial (geospatial) scorer — Haversine distance.
Expects values in "lat,lng" or "lat, lng" format.
Returns similarity in [0, 1] where 1 = same point, 0 = very far.

***

### ALL\_SCORERS

```ts
const ALL_SCORERS: Readonly<Record<string, IScorer>>;
```

Defined in: [matching/scorers/js/scorers.ts:535](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/matching/scorers/js/scorers.ts#L535)

All built-in scorers in a name-indexed map.

24 entries, 23 distinct measures: `qgram_tfidf` is the legacy name for
`qgram_jaccard`. Use [IMPLEMENTED\_SCORER\_COUNT](#implemented-scorer-count) rather than restating
the number.

***

### IMPLEMENTED\_SCORER\_COUNT

```ts
const IMPLEMENTED_SCORER_COUNT: number;
```

Defined in: [matching/scorers/js/scorers.ts:563](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/matching/scorers/js/scorers.ts#L563)

Number of fully implemented scorers — runtime-computed.

***

### TITLE\_SEMANTIC\_LEVELS

```ts
const TITLE_SEMANTIC_LEVELS: readonly CalibratedSemanticLevel[];
```

Defined in: [matching/semantic-view.ts:28](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/matching/semantic-view.ts#L28)

Calibrated cosine ladder for a single-field semantic view (a title alone).

***

### COMPOSED\_SEMANTIC\_LEVELS

```ts
const COMPOSED_SEMANTIC_LEVELS: readonly CalibratedSemanticLevel[];
```

Defined in: [matching/semantic-view.ts:44](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/matching/semantic-view.ts#L44)

Calibrated cosine ladder for a composed multi-field text.

Composing `title + description` (or any other textFields list) raises the
cosine of every pair; these lower cuts sit at pooled high quantiles of that
distribution, so the levels still split the candidate pairs instead of
collapsing them into one bucket.

***

### SQL\_UDF\_SCORERS

```ts
const SQL_UDF_SCORERS: readonly ["levenshtein", "jaro", "jaro_winkler", "dice", "soundex"];
```

Defined in: [matching/sql-comparison.ts:332](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/matching/sql-comparison.ts#L332)

String scorers that backends also expose as UDFs.

These are the ones a backend can register once and then call from SQL without
a round trip. They are a subset of [requiresUdf](#requiresudf): every other registry
scorer is patched in-process from the same scorer functions.

***

### GATE\_THRESHOLD

```ts
const GATE_THRESHOLD: 0.5 = 0.5;
```

Defined in: [pipeline/boundary-gate.ts:42](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pipeline/boundary-gate.ts#L42)

A verdict at or above this confirms a pair.

***

### DEFAULT\_PAIRS\_PER\_RUN

```ts
const DEFAULT_PAIRS_PER_RUN: 400 = 400;
```

Defined in: [pipeline/boundary-gate.ts:55](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pipeline/boundary-gate.ts#L55)

How many boundary pairs one run reads by default.

400 is the largest width measured on the WDC Products multi-class grid
(100 / 200 / 400 boundary pairs per cell under a 200,000-token ceiling).
The F1 gain was monotone in width under both merge rules — connected merge
+0.0180..+0.0320 at 200 and +0.0498..+0.0591 at 400, one-to-one merge
+0.0019..+0.0157 — and the cost stayed linear: 399-599 tokens per read pair,
$0.064-$0.072 per 1,000 candidate pairs. 400 reads about 0.07% of a
17,000-pair cell and buys the top of the measured curve for roughly $0.03.

***

### DEFAULT\_MAX\_TOKENS\_PER\_PAIR

```ts
const DEFAULT_MAX_TOKENS_PER_PAIR: 900 = 900;
```

Defined in: [pipeline/boundary-gate.ts:74](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pipeline/boundary-gate.ts#L74)

Room for a reasoning model to think and still emit its JSON.

200 tokens truncated `deepseek-reasoner` in 56% of replies, and a truncated
reply is not an abstention — it was being counted as one until the neutral
reasons were separated.

## Functions

### selectUncertainPairs()

```ts
function selectUncertainPairs(pairs, count): number[];
```

Defined in: [active-learning/learner.ts:45](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/active-learning/learner.ts#L45)

Select the most uncertain pairs for labeling.
Uncertainty = 1 - |2 * probability - 1| (maximal at probability = 0.5)

#### Parameters

| Parameter | Type | Description |
| ------ | ------ | ------ |
| `pairs` | readonly [`ScoredPair`](#scoredpair)[] | All scored candidate pairs |
| `count` | `number` | Number of most uncertain pairs to select |

#### Returns

`number`[]

Indices of the most uncertain pairs (sorted by uncertainty descending)

***

### selectDiverseUncertainPairs()

```ts
function selectDiverseUncertainPairs(pairs, count): number[];
```

Defined in: [active-learning/learner.ts:63](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/active-learning/learner.ts#L63)

Select a diverse batch of uncertain pairs using greedy diversity sampling.
After picking the most uncertain pair, subsequent picks are penalized if
they share records with already-selected pairs (prevents labeling redundant info).

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `pairs` | readonly [`ScoredPair`](#scoredpair)[] |
| `count` | `number` |

#### Returns

`number`[]

***

### trainLogisticClassifier()

```ts
function trainLogisticClassifier(
   labeled, 
   pairs, 
   options?
): LogisticClassifier;
```

Defined in: [active-learning/learner.ts:110](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/active-learning/learner.ts#L110)

Train a logistic regression classifier on labeled pairs.
Uses gradient descent with sigmoid activation.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `labeled` | readonly [`LabeledPair`](#labeledpair)[] |
| `pairs` | readonly [`ScoredPair`](#scoredpair)[] |
| `options?` | \{ `learningRate?`: `number`; `epochs?`: `number`; \} |
| `options.learningRate?` | `number` |
| `options.epochs?` | `number` |

#### Returns

[`LogisticClassifier`](#logisticclassifier)

***

### predictClassifier()

```ts
function predictClassifier(classifier, pair): number;
```

Defined in: [active-learning/learner.ts:183](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/active-learning/learner.ts#L183)

Predict match probability for a pair using a trained classifier.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `classifier` | [`LogisticClassifier`](#logisticclassifier) |
| `pair` | [`ScoredPair`](#scoredpair) |

#### Returns

`number`

***

### createSession()

```ts
function createSession(pairs): ActiveLearningSession;
```

Defined in: [active-learning/learner.ts:196](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/active-learning/learner.ts#L196)

Create a new active learning session.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `pairs` | readonly [`ScoredPair`](#scoredpair)[] |

#### Returns

[`ActiveLearningSession`](#activelearningsession)

***

### nextLabelingBatch()

```ts
function nextLabelingBatch(session, batchSize): number[];
```

Defined in: [active-learning/learner.ts:210](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/active-learning/learner.ts#L210)

Select the next batch of pairs to label and update the session.
Returns the indices (into the original pairs array) to label next.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `session` | [`ActiveLearningSession`](#activelearningsession) |
| `batchSize` | `number` |

#### Returns

`number`[]

***

### applyLabels()

```ts
function applyLabels(session, labels): void;
```

Defined in: [active-learning/learner.ts:218](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/active-learning/learner.ts#L218)

Apply labels to the session and retrain the classifier.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `session` | [`ActiveLearningSession`](#activelearningsession) |
| `labels` | readonly [`LabeledPair`](#labeledpair)[] |

#### Returns

`void`

***

### simulateLabeling()

```ts
function simulateLabeling(
   pairs, 
   indices, 
   groundTruth
): LabeledPair[];
```

Defined in: [active-learning/learner.ts:235](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/active-learning/learner.ts#L235)

Simulate labeling by using ground truth data.
Returns labeled pairs for the given indices.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `pairs` | readonly [`ScoredPair`](#scoredpair)[] |
| `indices` | readonly `number`[] |
| `groundTruth` | `ReadonlyMap`\<`string`, `number`\> |

#### Returns

[`LabeledPair`](#labeledpair)[]

***

### detectLabelContradictions()

```ts
function detectLabelContradictions(labeled): {
  contradictions: string[];
  hasContradiction: boolean;
};
```

Defined in: [active-learning/learner.ts:257](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/active-learning/learner.ts#L257)

Assess labeling quality by detecting direct contradictory labels
(the same record pair labeled with conflicting match/non-match values).

Note: Transitive contradictions (A≈B, B≈C, but A≉C) are NOT detected
by this function. For full transitive consistency checking, use
connected components on the match-labeled graph to verify that
non-match labels do not connect components that should be separate.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `labeled` | readonly [`LabeledPair`](#labeledpair)[] |

#### Returns

```ts
{
  contradictions: string[];
  hasContradiction: boolean;
}
```

| Name | Type | Defined in |
| ------ | ------ | ------ |
| `contradictions` | `string`[] | [active-learning/learner.ts:258](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/active-learning/learner.ts#L258) |
| `hasContradiction` | `boolean` | [active-learning/learner.ts:259](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/active-learning/learner.ts#L259) |

***

### detectFields()

```ts
function detectFields(records): DetectedField[];
```

Defined in: [auto-config/detector.ts:184](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/auto-config/detector.ts#L184)

Analyze a dataset and detect field semantics.
Uses combined name-pattern + value-distribution matching.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `records` | readonly [`RawRecord`](#rawrecord)[] |

#### Returns

[`DetectedField`](#detectedfield)[]

***

### autoConfigure()

```ts
function autoConfigure(records): AutoConfigResult;
```

Defined in: [auto-config/detector.ts:345](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/auto-config/detector.ts#L345)

Auto-generate a PipelineConfig from detected fields.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `records` | readonly [`RawRecord`](#rawrecord)[] |

#### Returns

[`AutoConfigResult`](#autoconfigresult)

***

### loadFebrl()

```ts
function loadFebrl(): BenchmarkDataset;
```

Defined in: [benchmarks/datasets.ts:66](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/benchmarks/datasets.ts#L66)

#### Returns

[`BenchmarkDataset`](#benchmarkdataset)

***

### loadDblpAcm()

```ts
function loadDblpAcm(logger?): BenchmarkDataset;
```

Defined in: [benchmarks/datasets.ts:257](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/benchmarks/datasets.ts#L257)

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `logger?` | [`ILogger`](#ilogger) |

#### Returns

[`BenchmarkDataset`](#benchmarkdataset)

***

### loadAbtBuy()

```ts
function loadAbtBuy(): BenchmarkDataset;
```

Defined in: [benchmarks/datasets.ts:265](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/benchmarks/datasets.ts#L265)

#### Returns

[`BenchmarkDataset`](#benchmarkdataset)

***

### loadAmazonGoogle()

```ts
function loadAmazonGoogle(): BenchmarkDataset;
```

Defined in: [benchmarks/datasets.ts:288](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/benchmarks/datasets.ts#L288)

#### Returns

[`BenchmarkDataset`](#benchmarkdataset)

***

### loadWdcProducts()

```ts
function loadWdcProducts(): BenchmarkDataset;
```

Defined in: [benchmarks/datasets.ts:310](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/benchmarks/datasets.ts#L310)

#### Returns

[`BenchmarkDataset`](#benchmarkdataset)

***

### loadWdcOffers()

```ts
function loadWdcOffers(): BenchmarkDataset;
```

Defined in: [benchmarks/datasets.ts:332](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/benchmarks/datasets.ts#L332)

#### Returns

[`BenchmarkDataset`](#benchmarkdataset)

***

### loadItunesAmazon()

```ts
function loadItunesAmazon(): BenchmarkDataset;
```

Defined in: [benchmarks/datasets.ts:354](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/benchmarks/datasets.ts#L354)

#### Returns

[`BenchmarkDataset`](#benchmarkdataset)

***

### loadCora()

```ts
function loadCora(): BenchmarkDataset;
```

Defined in: [benchmarks/datasets.ts:376](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/benchmarks/datasets.ts#L376)

#### Returns

[`BenchmarkDataset`](#benchmarkdataset)

***

### loadAllBenchmarks()

```ts
function loadAllBenchmarks(): BenchmarkDataset[];
```

Defined in: [benchmarks/datasets.ts:398](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/benchmarks/datasets.ts#L398)

#### Returns

[`BenchmarkDataset`](#benchmarkdataset)[]

***

### runBenchmark()

```ts
function runBenchmark(dataset, logger?): Promise<BenchmarkResult>;
```

Defined in: [benchmarks/runner.ts:23](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/benchmarks/runner.ts#L23)

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `dataset` | [`BenchmarkDataset`](#benchmarkdataset) |
| `logger?` | [`ILogger`](#ilogger) |

#### Returns

`Promise`\<[`BenchmarkResult`](#benchmarkresult)\>

***

### runAllBenchmarks()

```ts
function runAllBenchmarks(logger?, options?): Promise<{
  results: BenchmarkResult[];
  totalTimeMs: number;
}>;
```

Defined in: [benchmarks/runner.ts:163](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/benchmarks/runner.ts#L163)

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `logger?` | [`ILogger`](#ilogger) |
| `options?` | `RunAllBenchmarksOptions` |

#### Returns

`Promise`\<\{
  `results`: [`BenchmarkResult`](#benchmarkresult)[];
  `totalTimeMs`: `number`;
\}\>

***

### formatBenchmarkReport()

```ts
function formatBenchmarkReport(results): string;
```

Defined in: [benchmarks/runner.ts:197](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/benchmarks/runner.ts#L197)

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `results` | [`BenchmarkResult`](#benchmarkresult)[] |

#### Returns

`string`

***

### analyzeBlockingRule()

```ts
function analyzeBlockingRule(
   records, 
   pass, 
   options?
): BlockingAnalysisResult;
```

Defined in: [blocking/analyzer.ts:27](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/blocking/analyzer.ts#L27)

Analyze a blocking rule without generating all pairs.
Uses sampling to estimate pair count and detect skew.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `records` | readonly `Record`\<`string`, `unknown`\>[] |
| `pass` | [`BlockingPass`](#blockingpass) |
| `options?` | \{ `sampleSize?`: `number`; \} |
| `options.sampleSize?` | `number` |

#### Returns

[`BlockingAnalysisResult`](#blockinganalysisresult)

***

### recommendBlockingRules()

```ts
function recommendBlockingRules(records, candidatePasses): BlockingPass[];
```

Defined in: [blocking/analyzer.ts:88](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/blocking/analyzer.ts#L88)

Analyze all blocking rules in a config and return recommendations.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `records` | readonly `Record`\<`string`, `unknown`\>[] |
| `candidatePasses` | readonly [`BlockingPass`](#blockingpass)[] |

#### Returns

[`BlockingPass`](#blockingpass)[]

***

### verifyBlockingRecall()

```ts
function verifyBlockingRecall(pairs, trueMatchPairs): number;
```

Defined in: [blocking/analyzer.ts:121](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/blocking/analyzer.ts#L121)

Verify that a set of blocking rules captures a target percentage of true matches.
This is a verification function, not optimization.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `pairs` | readonly [`CandidatePair`](#candidatepair)[] |
| `trueMatchPairs` | readonly [`CandidatePair`](#candidatepair)[] |

#### Returns

`number`

***

### blockOnAll()

```ts
function blockOnAll(fields, transforms?): BlockingPass;
```

Defined in: [blocking/composable.ts:43](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/blocking/composable.ts#L43)

Create a blocking rule that blocks on multiple fields concatenated.
Records match if ALL fields have identical values.

#### Parameters

| Parameter | Type | Default value |
| ------ | ------ | ------ |
| `fields` | readonly `string`[] | `undefined` |
| `transforms?` | readonly [`BlockingTransform`](#blockingtransform)[] | `[]` |

#### Returns

[`BlockingPass`](#blockingpass)

***

### andBlocking()

```ts
function andBlocking(passes): BlockingPass[];
```

Defined in: [blocking/composable.ts:55](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/blocking/composable.ts#L55)

Combine blocking passes with AND semantics (intersection of pairs).
Each pass generates candidates independently, then pairs are filtered
to those appearing in ALL passes.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `passes` | readonly [`BlockingPass`](#blockingpass)[] |

#### Returns

[`BlockingPass`](#blockingpass)[]

***

### orBlocking()

```ts
function orBlocking(passes): BlockingPass[];
```

Defined in: [blocking/composable.ts:68](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/blocking/composable.ts#L68)

Combine blocking passes with OR semantics (union of pairs).
This is the default behavior — each pass adds more candidate pairs.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `passes` | readonly [`BlockingPass`](#blockingpass)[] |

#### Returns

[`BlockingPass`](#blockingpass)[]

***

### intersectPairs()

```ts
function intersectPairs(results): BlockingResult;
```

Defined in: [blocking/composable.ts:82](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/blocking/composable.ts#L82)

Apply AND composition: keep only pairs that appear in ALL result sets.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `results` | readonly [`BlockingResult`](#blockingresult)[] |

#### Returns

[`BlockingResult`](#blockingresult)

***

### unionPairs()

```ts
function unionPairs(results): BlockingResult;
```

Defined in: [blocking/composable.ts:127](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/blocking/composable.ts#L127)

Apply OR composition: union of all result sets (deduplicated).

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `results` | readonly [`BlockingResult`](#blockingresult)[] |

#### Returns

[`BlockingResult`](#blockingresult)

***

### subtractPairs()

```ts
function subtractPairs(includeResult, excludeResults): BlockingResult;
```

Defined in: [blocking/composable.ts:157](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/blocking/composable.ts#L157)

Apply NOT composition: exclude pairs from excludeResults that appear in includeResult.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `includeResult` | [`BlockingResult`](#blockingresult) |
| `excludeResults` | readonly [`BlockingResult`](#blockingresult)[] |

#### Returns

[`BlockingResult`](#blockingresult)

***

### metaBlockingFull()

```ts
function metaBlockingFull(records, config?): BlockingResult;
```

Defined in: [blocking/meta-blocking.ts:265](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/blocking/meta-blocking.ts#L265)

Run the full meta-blocking pipeline:
Token Blocking → Block Purging → Weighting → Pruning → Candidate Pairs.

This implements the pyJedAI meta-blocking workflow in TypeScript.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `records` | readonly `Record`\<`string`, `unknown`\>[] |
| `config?` | [`MetaBlockingConfig`](#metablockingconfig) |

#### Returns

[`BlockingResult`](#blockingresult)

***

### sqlBlocking()

```ts
function sqlBlocking(
   records, 
   backend, 
   config
): Promise<BlockingResult>;
```

Defined in: [blocking/sql-blocking.ts:36](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/blocking/sql-blocking.ts#L36)

Generate candidate pairs using SQL-based blocking.

Creates a temp table from the records, then executes SQL blocking
rules as JOIN conditions. Each rule produces candidates via
INNER JOIN on the blocking key expression. Results are UNIONed
across all rules.

#### Parameters

| Parameter | Type | Description |
| ------ | ------ | ------ |
| `records` | readonly `Record`\<`string`, `unknown`\>[] | — entity records to block |
| `backend` | [`ISqlBackend`](#isqlbackend) | — SQL execution backend (DuckDB, PostgreSQL, etc.) |
| `config` | [`SqlBlockingConfig`](#sqlblockingconfig) | — blocking rule configuration |

#### Returns

`Promise`\<[`BlockingResult`](#blockingresult)\>

BlockingResult with candidate pairs

***

### standardBlocking()

```ts
function standardBlocking(records, config): BlockingResult;
```

Defined in: [blocking/standard.ts:33](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/blocking/standard.ts#L33)

Standard blocking: groups records by blocking key and produces
all pairwise combinations within each group.

Multiple passes are combined via UNION (a pair is included if
it matches ANY pass).

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `records` | readonly `Record`\<`string`, `unknown`\>[] |
| `config` | [`BlockingConfig`](#blockingconfig) |

#### Returns

[`BlockingResult`](#blockingresult)

***

### buildBlockingKey()

```ts
function buildBlockingKey(record, pass): string;
```

Defined in: [blocking/standard.ts:105](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/blocking/standard.ts#L105)

Build a blocking key from a record's field values.

Exported so the SQL pipeline materialises exactly the keys the in-memory
pipeline would compute — a second implementation would drift, and a drifted
key silently changes the candidate set rather than failing.

Composite passes only. A token pass has no single key, so calling this for
one throws instead of returning its first token: a first-token key looks like
working blocking while quietly discarding every other token.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `record` | `Record`\<`string`, `unknown`\> |
| `pass` | [`BlockingPass`](#blockingpass) |

#### Returns

`string`

***

### buildBlockingKeys()

```ts
function buildBlockingKeys(
   record, 
   pass, 
   vocabulary?
): string[];
```

Defined in: [blocking/standard.ts:130](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/blocking/standard.ts#L130)

Build every blocking key a record contributes to a pass.

Composite passes contribute at most one key; token passes contribute one per
surviving token, each namespaced by field so that a token shared by a title
and a manufacturer does not create a cross-field block.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `record` | `Record`\<`string`, `unknown`\> |
| `pass` | [`BlockingPass`](#blockingpass) |
| `vocabulary?` | [`TokenVocabulary`](#tokenvocabulary) |

#### Returns

`string`[]

***

### buildTokenVocabulary()

```ts
function buildTokenVocabulary(records, pass): TokenVocabulary;
```

Defined in: [blocking/standard.ts:159](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/blocking/standard.ts#L159)

Collect the tokens a token pass may keep across a corpus.

Pruning is corpus-wide rather than per-record: whether a token is a stop word
depends on how many records carry it, and both blocking backends must prune
the same set or their candidate sets diverge.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `records` | readonly `Record`\<`string`, `unknown`\>[] |
| `pass` | [`BlockingPass`](#blockingpass) |

#### Returns

[`TokenVocabulary`](#tokenvocabulary)

***

### blockOn()

```ts
function blockOn(...fields): BlockingPass;
```

Defined in: [blocking/standard.ts:192](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/blocking/standard.ts#L192)

Convenience function: create a blocking pass config.
Usage: blockOn("first_name", "surname") — Splink-style

#### Parameters

| Parameter | Type |
| ------ | ------ |
| ...`fields` | readonly `string`[] |

#### Returns

[`BlockingPass`](#blockingpass)

***

### blockOnSoundex()

```ts
function blockOnSoundex(...fields): BlockingPass;
```

Defined in: [blocking/standard.ts:202](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/blocking/standard.ts#L202)

Convenience: block with soundex phonetic matching.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| ...`fields` | readonly `string`[] |

#### Returns

[`BlockingPass`](#blockingpass)

***

### suffixArraysBlocking()

```ts
function suffixArraysBlocking(records, config?): BlockingResult;
```

Defined in: [blocking/strategies-pyjedai.ts:101](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/blocking/strategies-pyjedai.ts#L101)

Creates one block for every suffix that appears in the attribute value
tokens of at least two entities.

Blocks larger than maxBlockSize are dropped to prevent excessive comparisons.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `records` | readonly `Record`\<`string`, `unknown`\>[] |
| `config?` | [`SuffixArraysConfig`](#suffixarraysconfig) |

#### Returns

[`BlockingResult`](#blockingresult)

***

### extendedSuffixArraysBlocking()

```ts
function extendedSuffixArraysBlocking(records, config?): BlockingResult;
```

Defined in: [blocking/strategies-pyjedai.ts:163](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/blocking/strategies-pyjedai.ts#L163)

Creates one block for every substring (not just suffix) that appears
in the tokens of at least two entities.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `records` | readonly `Record`\<`string`, `unknown`\>[] |
| `config?` | [`ExtendedSuffixArraysConfig`](#extendedsuffixarraysconfig) |

#### Returns

[`BlockingResult`](#blockingresult)

***

### extendedQGramsBlocking()

```ts
function extendedQGramsBlocking(records, config?): BlockingResult;
```

Defined in: [blocking/strategies-pyjedai.ts:243](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/blocking/strategies-pyjedai.ts#L243)

Extended QGrams Blocking — creates blocks from combinations of q-grams.

For each entity's tokens, generates q-grams and recursively combines them
up to maxCombinations. The threshold controls the proportion of q-gram
combinations to use (higher = fewer blocks, lower = more recall).

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `records` | readonly `Record`\<`string`, `unknown`\>[] |
| `config?` | [`ExtendedQGramsConfig`](#extendedqgramsconfig) |

#### Returns

[`BlockingResult`](#blockingresult)

***

### tokenBlocking()

```ts
function tokenBlocking(records, config): BlockingResult;
```

Defined in: [blocking/strategies.ts:20](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/blocking/strategies.ts#L20)

Token Blocking: each token in a field value creates a block.
A record can belong to multiple blocks (lazy overlapping blocks).

Blocks exceeding maxBlockSize are skipped to prevent O(n²) explosion
from common tokens (e.g., "the", "and", "of"). Use the config's
`maxBlockSize` to adjust this threshold (default: 1000).

This is the first stage of pyJedAI's multi-stage pipeline.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `records` | readonly `Record`\<`string`, `unknown`\>[] |
| `config` | [`BlockingConfig`](#blockingconfig) |

#### Returns

[`BlockingResult`](#blockingresult)

***

### sortedNeighborhood()

```ts
function sortedNeighborhood(records, config): BlockingResult;
```

Defined in: [blocking/strategies.ts:70](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/blocking/strategies.ts#L70)

Sorted Neighborhood: sort records by a key, then slide a window
of size `windowSize` over the sorted list, comparing records within
each window.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `records` | readonly `Record`\<`string`, `unknown`\>[] |
| `config` | [`BlockingConfig`](#blockingconfig) |

#### Returns

[`BlockingResult`](#blockingresult)

***

### multiPassBlocking()

```ts
function multiPassBlocking(records, config): BlockingResult;
```

Defined in: [blocking/strategies.ts:114](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/blocking/strategies.ts#L114)

Multi-pass Blocking: multiple independent passes (exact + soundex + substring).
Pairs are the UNION of all passes.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `records` | readonly `Record`\<`string`, `unknown`\>[] |
| `config` | [`BlockingConfig`](#blockingconfig) |

#### Returns

[`BlockingResult`](#blockingresult)

***

### blockPurging()

```ts
function blockPurging(blocks, maxBlockSize?): Map<string, number[]>;
```

Defined in: [blocking/strategies.ts:187](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/blocking/strategies.ts#L187)

Block Purging: remove blocks that are too large (oversized).
Oversized blocks contribute many comparisons but few matches.

#### Parameters

| Parameter | Type | Default value |
| ------ | ------ | ------ |
| `blocks` | `Map`\<`string`, `number`[]\> | `undefined` |
| `maxBlockSize?` | `number` | `500` |

#### Returns

`Map`\<`string`, `number`[]\>

***

### comparisonNeighborhoodPruning()

```ts
function comparisonNeighborhoodPruning(blocks, minNeighborWeight?): Set<string>;
```

Defined in: [blocking/strategies.ts:207](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/blocking/strategies.ts#L207)

Comparison Neighborhood Pruning (CNP): for each entity, keep only
the most promising comparisons based on neighborhood weight.

Simplified implementation: for each block, keep entity pairs
where the weighted overlap meets a threshold.

#### Parameters

| Parameter | Type | Default value |
| ------ | ------ | ------ |
| `blocks` | `Map`\<`string`, `number`[]\> | `undefined` |
| `minNeighborWeight?` | `number` | `2` |

#### Returns

`Set`\<`string`\>

***

### metaBlocking()

```ts
function metaBlocking(records, config): BlockingResult;
```

Defined in: [blocking/strategies.ts:237](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/blocking/strategies.ts#L237)

Full Meta-blocking pipeline (pyJedAI-style):
  Token Blocking → Block Purging → CNP

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `records` | readonly `Record`\<`string`, `unknown`\>[] |
| `config` | [`BlockingConfig`](#blockingconfig) |

#### Returns

[`BlockingResult`](#blockingresult)

***

### splitOversizedBlocks()

```ts
function splitOversizedBlocks(
   records, 
   blockIndices, 
   maxBlockSize?
): CandidatePair[];
```

Defined in: [blocking/strategies.ts:299](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/blocking/strategies.ts#L299)

Split an oversized block into sub-blocks using the highest-cardinality
column. Each unique value in that column becomes a separate sub-block.

This mirrors GoldenMatch's auto-split behavior — instead of skipping
oversized blocks entirely, they are broken down by the field that
provides the most discriminatory power.

#### Parameters

| Parameter | Type | Default value |
| ------ | ------ | ------ |
| `records` | readonly `Record`\<`string`, `unknown`\>[] | `undefined` |
| `blockIndices` | readonly `number`[][] | `undefined` |
| `maxBlockSize?` | `number` | `MAX_SAFE_BLOCK_SIZE` |

#### Returns

[`CandidatePair`](#candidatepair)[]

***

### estimateBlockingCoverage()

```ts
function estimateBlockingCoverage(
   records, 
   passes, 
   target?
): boolean;
```

Defined in: [blocking/strategies.ts:351](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/blocking/strategies.ts#L351)

Coverage gate: estimate what fraction of records participate in
at least one blocking-pass match. Used to decide whether union
blocking should be activated.

Returns true if estimated coverage ≥ target (default: 0.95).

#### Parameters

| Parameter | Type | Default value |
| ------ | ------ | ------ |
| `records` | readonly `Record`\<`string`, `unknown`\>[] | `undefined` |
| `passes` | readonly \{ `fields`: readonly `string`[]; `transforms`: readonly `string`[]; \}[] | `undefined` |
| `target?` | `number` | `0.95` |

#### Returns

`boolean`

***

### bm25Score()

```ts
function bm25Score(
   queryTokens, 
   docTokens, 
   idf, 
   avgDocLen, 
   k1?, 
   b?
): number;
```

Defined in: [blocking/tfidf-blocking.ts:57](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/blocking/tfidf-blocking.ts#L57)

Compute BM25 score between two token lists.

#### Parameters

| Parameter | Type | Default value |
| ------ | ------ | ------ |
| `queryTokens` | `string`[] | `undefined` |
| `docTokens` | `string`[] | `undefined` |
| `idf` | `Map`\<`string`, `number`\> | `undefined` |
| `avgDocLen` | `number` | `undefined` |
| `k1?` | `number` | `1.2` |
| `b?` | `number` | `0.75` |

#### Returns

`number`

***

### tfidfBlocking()

```ts
function tfidfBlocking(records, config): BlockingResult;
```

Defined in: [blocking/tfidf-blocking.ts:111](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/blocking/tfidf-blocking.ts#L111)

TF-IDF based blocking.

For each record:
1. Tokenize all specified fields
2. Select the top-K highest-IDF tokens
3. Block records that share any of these high-IDF tokens

This produces significantly more true-match candidates than
exact-key blocking, at the cost of more candidate pairs.

#### Parameters

| Parameter | Type | Description |
| ------ | ------ | ------ |
| `records` | readonly `Record`\<`string`, `unknown`\>[] | — entity records |
| `config` | [`TfIdfBlockingConfig`](#tfidfblockingconfig) | — TF-IDF blocking configuration |

#### Returns

[`BlockingResult`](#blockingresult)

BlockingResult with candidate pairs

***

### computeAvgDocLen()

```ts
function computeAvgDocLen(records, fields): number;
```

Defined in: [blocking/tfidf-blocking.ts:181](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/blocking/tfidf-blocking.ts#L181)

Compute average document length (for BM25).

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `records` | readonly `Record`\<`string`, `unknown`\>[] |
| `fields` | readonly `string`[] |

#### Returns

`number`

***

### defaultMaxTokenFrequency()

```ts
function defaultMaxTokenFrequency(recordCount): number;
```

Defined in: [blocking/types.ts:89](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/blocking/types.ts#L89)

Adaptive document-frequency ceiling for token blocking.

A token carried by a large share of the corpus separates nothing, while the
absolute size of "large" depends on the corpus: 40 records is half of an
80-record corpus and a rounding error in a million-record one. One percent is
the stop-word threshold used by token-blocking implementations (PyJedAI's
block purging, Magellan's `max_block_size`): it keeps the pruned set at a
fixed relative selectivity, with a floor so small corpora do not lose every
token.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `recordCount` | `number` |

#### Returns

`number`

***

### computeReductionRatio()

```ts
function computeReductionRatio(pairCount, totalRecords): number;
```

Defined in: [blocking/types.ts:137](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/blocking/types.ts#L137)

Compute the blocking reduction ratio.
ratio = 1 - (pairs / totalPossiblePairs)
where totalPossiblePairs = n * (n - 1) / 2 for deduplication

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `pairCount` | `number` |
| `totalRecords` | `number` |

#### Returns

`number`

***

### applyBlockingTransforms()

```ts
function applyBlockingTransforms(value, transforms): string;
```

Defined in: [blocking/types.ts:157](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/blocking/types.ts#L157)

Apply transforms to a field value for blocking key generation.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `value` | `string` |
| `transforms` | readonly [`BlockingTransform`](#blockingtransform)[] |

#### Returns

`string`

***

### splitBlockingTokens()

```ts
function splitBlockingTokens(
   value, 
   transforms, 
   minLength?
): string[];
```

Defined in: [blocking/types.ts:228](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/blocking/types.ts#L228)

Split a field value into blocking tokens.

Transforms run first so `digits_only` or `substring` shapes the text before
tokenisation, then the result is case-folded and split on any run of
non-alphanumerics. Case folding happens here rather than being left to the
caller because a token is compared across records: `Sony` and `SONY` must
block together or the strategy is a silent no-op.

#### Parameters

| Parameter | Type | Default value |
| ------ | ------ | ------ |
| `value` | `string` | `undefined` |
| `transforms` | readonly [`BlockingTransform`](#blockingtransform)[] | `undefined` |
| `minLength?` | `number` | `DEFAULT_MIN_TOKEN_LENGTH` |

#### Returns

`string`[]

***

### centerClustering()

```ts
function centerClustering(
   pairs, 
   totalRecords, 
   options?
): ClusteringResult;
```

Defined in: [clustering/algorithms-pyjedai.ts:198](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/clustering/algorithms-pyjedai.ts#L198)

**Center Clustering** — pyJedAI port.

1. Sorts candidate pairs by similarity (descending).
2. Tracks cumulative weight (`edges_weight`) and edge count (`edges_attached`)
   per entity.
3. Processes pairs in priority order:
   - If neither entity is a center or member → the one with higher normalised
     weight (`edges_weight / edges_attached`) becomes the center, the other a
     member. An edge is added to the new graph.
   - If one is a center and the other is unlabelled → attach the unlabelled
     one as member.
   - If both are centers or both are members → skip.
4. Returns the connected components of the resulting graph.

#### Parameters

| Parameter | Type | Description |
| ------ | ------ | ------ |
| `pairs` | readonly [`ScoredPair`](#scoredpair)[] | Scored candidate pairs. |
| `totalRecords` | `number` | Total number of records across all datasets. |
| `options?` | [`CenterClusteringOptions`](#centerclusteringoptions) | Optional configuration (threshold). |

#### Returns

`ClusteringResult`

***

### bestMatchClustering()

```ts
function bestMatchClustering(
   pairs, 
   totalRecords, 
   options?
): ClusteringResult;
```

Defined in: [clustering/algorithms-pyjedai.ts:320](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/clustering/algorithms-pyjedai.ts#L320)

**Best Match Clustering** — pyJedAI port (CCER only).

For each entity in the source dataset (determined by `order`), the algorithm
keeps only the single best candidate (highest similarity) from the target
dataset. Once a target entity has been matched it cannot be chosen again.

Throws if a pair connects two entities from the same dataset (i.e. in Dirty ER).

#### Parameters

| Parameter | Type | Description |
| ------ | ------ | ------ |
| `pairs` | readonly [`ScoredPair`](#scoredpair)[] | Scored candidate pairs. |
| `totalRecords` | `number` | Total number of records (D1 + D2). |
| `options?` | [`BestMatchClusteringOptions`](#bestmatchclusteringoptions) | Optional configuration. |

#### Returns

`ClusteringResult`

***

### mergeCenterClustering()

```ts
function mergeCenterClustering(
   pairs, 
   totalRecords, 
   options?
): ClusteringResult;
```

Defined in: [clustering/algorithms-pyjedai.ts:411](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/clustering/algorithms-pyjedai.ts#L411)

**Merge Center Clustering** — pyJedAI port (CCER only).

A simplified version of Center Clustering. Entities from the left dataset
(smaller IDs) are treated as automatic cluster centers, and entities from the
right dataset (larger IDs) are assigned as members of those centers.

Throws if a pair connects two entities from the same dataset.

#### Parameters

| Parameter | Type | Description |
| ------ | ------ | ------ |
| `pairs` | readonly [`ScoredPair`](#scoredpair)[] | Scored candidate pairs. |
| `totalRecords` | `number` | Total number of records (D1 + D2). |
| `options?` | [`MergeCenterClusteringOptions`](#mergecenterclusteringoptions) | Optional configuration. |

#### Returns

`ClusteringResult`

***

### correlationClustering()

```ts
function correlationClustering(
   pairs, 
   totalRecords, 
   options?
): ClusteringResult;
```

Defined in: [clustering/algorithms-pyjedai.ts:532](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/clustering/algorithms-pyjedai.ts#L532)

**Correlation Clustering** — pyJedAI port.

Iteratively optimises clusters by choosing among three possible moves:

- `0` — **Change**: Move a random entity to a different random cluster.
- `1` — **Merge**: Combine two random clusters.
- `2` — **Split**: Move half the members of a random cluster to a new cluster.

A move is accepted only if it improves the objective function (number of
"agreements" — similar entities in the same cluster + dissimilar entities in
different clusters).

#### Parameters

| Parameter | Type | Description |
| ------ | ------ | ------ |
| `pairs` | readonly [`ScoredPair`](#scoredpair)[] | Scored candidate pairs. |
| `totalRecords` | `number` | Total number of records. |
| `options?` | [`CorrelationClusteringOptions`](#correlationclusteringoptions) | Optional configuration. |

#### Returns

`ClusteringResult`

***

### cutClustering()

```ts
function cutClustering(
   pairs, 
   totalRecords, 
   options?
): ClusteringResult;
```

Defined in: [clustering/algorithms-pyjedai.ts:740](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/clustering/algorithms-pyjedai.ts#L740)

**Cut Clustering** — pyJedAI port (simplified).

Builds a graph from pairs above `threshold`, adds a sink node connected to
every node with weight `alpha`, computes a Gomory-Hu tree via successive
max-flow / min-cut computations (Push-Relabel implementation), and returns
the connected components after removing the sink.

This is a simplified but faithful port that implements the Push-Relabel
maximum flow algorithm with global relabeling gap heuristic to compute
all-pairs min-cuts for the Gomory-Hu tree.

#### Parameters

| Parameter | Type | Description |
| ------ | ------ | ------ |
| `pairs` | readonly [`ScoredPair`](#scoredpair)[] | Scored candidate pairs. |
| `totalRecords` | `number` | Total number of records. |
| `options?` | [`CutClusteringOptions`](#cutclusteringoptions) | Optional configuration. |

#### Returns

`ClusteringResult`

***

### markovClustering()

```ts
function markovClustering(
   pairs, 
   totalRecords, 
   options?
): ClusteringResult;
```

Defined in: [clustering/algorithms-pyjedai.ts:1157](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/clustering/algorithms-pyjedai.ts#L1157)

**Markov Clustering (MCL)** — pyJedAI port.

Simulates random walks on the similarity graph by alternating:
1. **Expansion** — raise the transition matrix to `expansionPower` (matrix
   squaring by default).
2. **Inflation** — raise every entry to `inflationPower` then re-normalise
   columns.

Stops when the matrix converges (entries change less than
`convergenceThreshold`) or `maxIterations` is reached.

Final clusters are the connected components of the thresholded matrix.

**Note:** This uses a dense `n × n` Float64 matrix. For datasets with
thousands of records, memory and runtime grow quadratically.

#### Parameters

| Parameter | Type | Description |
| ------ | ------ | ------ |
| `pairs` | readonly [`ScoredPair`](#scoredpair)[] | Scored candidate pairs. |
| `totalRecords` | `number` | Total number of records. |
| `options?` | [`MarkovClusteringOptions`](#markovclusteringoptions) | Optional configuration. |

#### Returns

`ClusteringResult`

***

### kiralyMSMClustering()

```ts
function kiralyMSMClustering(
   pairs, 
   totalRecords, 
   options?
): ClusteringResult;
```

Defined in: [clustering/algorithms-pyjedai.ts:1304](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/clustering/algorithms-pyjedai.ts#L1304)

**Kiraly MSM Approximate Clustering** — pyJedAI port (CCER only).

Implements Zoltán Király's 3/2-approximation to the Maximum Stable Marriage
problem.  Uses a modified Gale-Shapley matching where:

- "Men" (D1 entities) propose to "women" (D2 entities).
- A man's candidates are deactivated as they are rejected.
- A man may become "bachelor" (all candidates exhausted) and re-enter the
  proposal loop after reactivating his candidates.

Throws if a pair connects two entities from the same dataset.

#### Parameters

| Parameter | Type | Description |
| ------ | ------ | ------ |
| `pairs` | readonly [`ScoredPair`](#scoredpair)[] | Scored candidate pairs. |
| `totalRecords` | `number` | Total number of records (D1 + D2). |
| `options?` | [`KiralyMSMOptions`](#kiralymsmoptions) | Optional configuration. |

#### Returns

`ClusteringResult`

***

### ricochetSRClustering()

```ts
function ricochetSRClustering(
   pairs, 
   totalRecords, 
   options?
): ClusteringResult;
```

Defined in: [clustering/algorithms-pyjedai.ts:1522](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/clustering/algorithms-pyjedai.ts#L1522)

**Ricochet SR Clustering** — pyJedAI port.

Sequential Round Robin clustering with vertex-based center reassignment:

1. Build a `Vertex` for each entity, tracking edges, cumulative weight, and
   average weight.
2. Sort vertices by average weight (descending).
3. Start with the top vertex as center, its best neighbor as first member.
4. Process remaining vertices in order. If a vertex offers a higher
   similarity to an existing member than that member's current center, the
   vertex becomes a new center and "steals" the member. Centers that end up
   with fewer than 2 members are re-assigned.

#### Parameters

| Parameter | Type | Description |
| ------ | ------ | ------ |
| `pairs` | readonly [`ScoredPair`](#scoredpair)[] | Scored candidate pairs. |
| `totalRecords` | `number` | Total number of records. |
| `options?` | [`RicochetSROptions`](#ricochetsroptions) | Optional configuration. |

#### Returns

`ClusteringResult`

***

### rowColumnClustering()

```ts
function rowColumnClustering(
   pairs, 
   totalRecords, 
   options?
): ClusteringResult;
```

Defined in: [clustering/algorithms-pyjedai.ts:1742](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/clustering/algorithms-pyjedai.ts#L1742)

**Row Column Clustering** — pyJedAI port (CCER only).

Treats the pair scores as a matrix of size `numD1 × numD2`. Computes two
greedy assignments:

1. **Row scan**: For each row (D1 entity), pick the minimum-cost (most
   similar) uncovered column.
2. **Column scan**: For each column (D2 entity), pick the minimum-cost
   (most similar) uncovered row.

Chooses the direction with the lower total cost and returns the connected
components of the resulting matches.

Throws if a pair connects two entities from the same dataset.

#### Parameters

| Parameter | Type | Description |
| ------ | ------ | ------ |
| `pairs` | readonly [`ScoredPair`](#scoredpair)[] | Scored candidate pairs. |
| `totalRecords` | `number` | Total number of records (D1 + D2). |
| `options?` | [`RowColumnClusteringOptions`](#rowcolumnclusteringoptions) | Optional configuration. |

#### Returns

`ClusteringResult`

***

### connectedComponents()

```ts
function connectedComponents(
   pairs, 
   totalRecords, 
   threshold
): ClusteringResult;
```

Defined in: [clustering/algorithms.ts:62](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/clustering/algorithms.ts#L62)

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `pairs` | readonly [`ScoredPair`](#scoredpair)[] |
| `totalRecords` | `number` |
| `threshold` | `number` |

#### Returns

[`ClusteringResult`](#clusteringresult)

***

### dbscanClustering()

```ts
function dbscanClustering(
   pairs, 
   totalRecords, 
   eps, 
   minPts
): ClusteringResult;
```

Defined in: [clustering/algorithms.ts:82](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/clustering/algorithms.ts#L82)

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `pairs` | readonly [`ScoredPair`](#scoredpair)[] |
| `totalRecords` | `number` |
| `eps` | `number` |
| `minPts` | `number` |

#### Returns

[`ClusteringResult`](#clusteringresult)

***

### uniqueMapping()

```ts
function uniqueMapping(
   pairs, 
   totalRecords, 
   threshold
): ClusteringResult;
```

Defined in: [clustering/algorithms.ts:140](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/clustering/algorithms.ts#L140)

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `pairs` | readonly [`ScoredPair`](#scoredpair)[] |
| `totalRecords` | `number` |
| `threshold` | `number` |

#### Returns

[`ClusteringResult`](#clusteringresult)

***

### clusterScoredPairs()

```ts
function clusterScoredPairs(
   pairs, 
   totalRecords, 
   threshold, 
   policy?
): ClusteringResult;
```

Defined in: [clustering/algorithms.ts:190](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/clustering/algorithms.ts#L190)

Cluster scored pairs with the configured merge policy.

Defaults to `connected` so callers that do not opt in keep the historical
transitive-closure behaviour. An unknown policy throws rather than silently
falling back, because the partition changes with the policy.

#### Parameters

| Parameter | Type | Default value |
| ------ | ------ | ------ |
| `pairs` | readonly [`ScoredPair`](#scoredpair)[] | `undefined` |
| `totalRecords` | `number` | `undefined` |
| `threshold` | `number` | `undefined` |
| `policy?` | [`MergePolicy`](#mergepolicy) | `'connected'` |

#### Returns

[`ClusteringResult`](#clusteringresult)

***

### computeGraphMetrics()

```ts
function computeGraphMetrics(
   pairs, 
   clusters, 
   totalRecords
): ClusterGraphMetrics;
```

Defined in: [clustering/graph-metrics.ts:73](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/clustering/graph-metrics.ts#L73)

Compute comprehensive graph metrics from scored pairs and clusters.

#### Parameters

| Parameter | Type | Description |
| ------ | ------ | ------ |
| `pairs` | readonly [`ScoredPair`](#scoredpair)[] | All scored pairs (filtered by threshold) |
| `clusters` | `ReadonlyMap`\<`string`, \{ `memberIds`: readonly `number`[]; \}\> | Entity clusters (from connectedComponents or any other method) |
| `totalRecords` | `number` | Total number of records in the dataset |

#### Returns

[`ClusterGraphMetrics`](#clustergraphmetrics)

***

### detectBridges()

```ts
function detectBridges(pairs, cluster): {
  leftId: number;
  rightId: number;
}[];
```

Defined in: [clustering/graph-metrics.ts:169](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/clustering/graph-metrics.ts#L169)

Detect bridge edges: edges whose removal disconnects the cluster.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `pairs` | readonly [`ScoredPair`](#scoredpair)[] |
| `cluster` | \{ `memberIds`: readonly `number`[]; \} |
| `cluster.memberIds` | readonly `number`[] |

#### Returns

\{
  `leftId`: `number`;
  `rightId`: `number`;
\}[]

***

### openAICompatibleAdapter()

```ts
function openAICompatibleAdapter(model): {
  buildRequest: EmbedRequestBuilder;
  parseResponse: EmbedResponseParser;
};
```

Defined in: [embedding/adapters.ts:20](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/embedding/adapters.ts#L20)

OpenAI-compatible adapter (works with Zhipu GLM, DeepSeek, OpenAI).

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `model` | `string` |

#### Returns

```ts
{
  buildRequest: EmbedRequestBuilder;
  parseResponse: EmbedResponseParser;
}
```

| Name | Type | Defined in |
| ------ | ------ | ------ |
| `buildRequest` | [`EmbedRequestBuilder`](#embedrequestbuilder) | [embedding/adapters.ts:21](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/embedding/adapters.ts#L21) |
| `parseResponse` | [`EmbedResponseParser`](#embedresponseparser) | [embedding/adapters.ts:22](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/embedding/adapters.ts#L22) |

***

### vertexAIAdapter()

```ts
function vertexAIAdapter(): {
  buildRequest: EmbedRequestBuilder;
  parseResponse: EmbedResponseParser;
};
```

Defined in: [embedding/adapters.ts:39](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/embedding/adapters.ts#L39)

Vertex AI adapter.

#### Returns

```ts
{
  buildRequest: EmbedRequestBuilder;
  parseResponse: EmbedResponseParser;
}
```

| Name | Type | Defined in |
| ------ | ------ | ------ |
| `buildRequest` | [`EmbedRequestBuilder`](#embedrequestbuilder) | [embedding/adapters.ts:40](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/embedding/adapters.ts#L40) |
| `parseResponse` | [`EmbedResponseParser`](#embedresponseparser) | [embedding/adapters.ts:41](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/embedding/adapters.ts#L41) |

***

### reconstructError()

```ts
function reconstructError(json): EntityResolverError | Error;
```

Defined in: [errors/hierarchy.ts:204](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/errors/hierarchy.ts#L204)

Reconstruct a typed error from its JSON representation.
Returns a plain Error if the code is unknown.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `json` | `Record`\<`string`, `unknown`\> |

#### Returns

[`EntityResolverError`](#abstract-entityresolvererror) \| `Error`

***

### wrapError()

```ts
function wrapError(err, fallbackMessage?): EntityResolverError;
```

Defined in: [errors/hierarchy.ts:235](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/errors/hierarchy.ts#L235)

Wrap an unknown error into an EntityResolverError.
If it's already an EntityResolverError, return as-is.

#### Parameters

| Parameter | Type | Default value |
| ------ | ------ | ------ |
| `err` | `unknown` | `undefined` |
| `fallbackMessage?` | `string` | `'An unexpected error occurred'` |

#### Returns

[`EntityResolverError`](#abstract-entityresolvererror)

***

### trainTestSplit()

```ts
function trainTestSplit(
   records, 
   groundTruth, 
   config?
): TrainTestSplit;
```

Defined in: [evaluation/cross-validate.ts:74](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/evaluation/cross-validate.ts#L74)

Split records into training and test sets.

Stratified by ground-truth clusters: records from the same entity
are kept together in either train or test, never split across.
This prevents data leakage in entity resolution.

#### Parameters

| Parameter | Type | Description |
| ------ | ------ | ------ |
| `records` | readonly `Record`\<`string`, `unknown`\>[] | — all records |
| `groundTruth` | `ReadonlyMap`\<`string`, `number`[]\> | — cluster assignments (id → member indices) |
| `config?` | [`SplitConfig`](#splitconfig) | — split configuration |

#### Returns

[`TrainTestSplit`](#traintestsplit)

TrainTestSplit with records and indices

***

### crossValidate()

```ts
function crossValidate(
   records, 
   groundTruth, 
   pipelineFn, 
   config?
): CrossValidateReport;
```

Defined in: [evaluation/cross-validate.ts:144](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/evaluation/cross-validate.ts#L144)

Run k-fold cross-validation for entity resolution.

Splits records into k folds (stratified by clusters), trains on k-1 folds,
evaluates on the held-out fold. Repeats k times and reports mean/std
of pairwise and cluster F1 scores.

The user provides a pipeline function that takes records and returns
predictions. This enables evaluating any model configuration.

#### Parameters

| Parameter | Type | Description |
| ------ | ------ | ------ |
| `records` | readonly `Record`\<`string`, `unknown`\>[] | — all entity records |
| `groundTruth` | `ReadonlyMap`\<`string`, `number`[]\> | — cluster assignments |
| `pipelineFn` | (`records`) => [`PipelineResult`](#pipelineresult) | — (records) => PipelineResult with clusters and pairs |
| `config?` | [`CrossValidateConfig`](#crossvalidateconfig) | — cross-validation config |

#### Returns

[`CrossValidateReport`](#crossvalidatereport)

CrossValidateReport with per-fold and summary metrics

***

### evaluateClustering()

```ts
function evaluateClustering(predicted, reference): EvaluationMetrics;
```

Defined in: [evaluation/metrics.ts:49](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/evaluation/metrics.ts#L49)

Evaluate a predicted clustering against a reference (ground truth) clustering.
Only records that appear in BOTH clusterings are considered (inner join).

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `predicted` | `ReadonlyMap`\<`string`, [`Cluster`](#cluster)\> |
| `reference` | `ReadonlyMap`\<`string`, [`Cluster`](#cluster)\> |

#### Returns

[`EvaluationMetrics`](#evaluationmetrics)

***

### resolveContinuousAggregation()

```ts
function resolveContinuousAggregation(options?): ResolvedContinuousAggregation;
```

Defined in: [fellegi-sunter/continuous-tilt.ts:120](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/fellegi-sunter/continuous-tilt.ts#L120)

Validate options and fill every default.

A partial config arriving as JSON passes through here before any fit, so a
typo in one option is rejected instead of silently leaving the default.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `options?` | [`ContinuousAggregationOptions`](#continuousaggregationoptions) |

#### Returns

[`ResolvedContinuousAggregation`](#resolvedcontinuousaggregation)

***

### withContinuousAggregation()

```ts
function withContinuousAggregation<T>(config, options?): T;
```

Defined in: [fellegi-sunter/continuous-tilt.ts:155](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/fellegi-sunter/continuous-tilt.ts#L155)

Return a copy of a configuration with continuous aggregation enabled.

The input is not mutated. A configuration that already carries the option is
rejected rather than silently replaced: two different fits under one config
would make the reported numbers unreproducible from the object itself.

#### Type Parameters

| Type Parameter |
| ------ |
| <a id="type-parameter-t"></a> `T` *extends* [`ContinuousAggregationHost`](#continuousaggregationhost) & \{ `continuousAggregation?`: `unknown`; \} |

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `config` | `T` |
| `options?` | [`ContinuousAggregationOptions`](#continuousaggregationoptions) |

#### Returns

`T`

***

### sampleRecordIndices()

```ts
function sampleRecordIndices(total, perSide): number[];
```

Defined in: [fellegi-sunter/continuous-tilt.ts:177](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/fellegi-sunter/continuous-tilt.ts#L177)

Deterministic record sample used by the in-memory path for chance pairs.

Evenly spaced indices spread the sample across the input without hashing,
and `perSide >= total` returns every index. The SQL path draws its own
uniform sample from the table; both estimate the same expectation.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `total` | `number` |
| `perSide` | `number` |

#### Returns

`number`[]

***

### fitContinuousTilt()

```ts
function fitContinuousTilt(
   fields, 
   candidateScores, 
   chanceScores, 
   options?
): ContinuousTiltModel;
```

Defined in: [fellegi-sunter/continuous-tilt.ts:300](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/fellegi-sunter/continuous-tilt.ts#L300)

Fit the exponential-tilt model from unlabeled candidate scores and a
uniformly random pair sample.

`candidateScores` are the blocked candidate pairs (the population whose
marginal likelihood is maximised); `chanceScores` are random record pairs
(the reference distribution `u` the tilt is normalised against). Both carry
one raw comparison score per column in `fields` order.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `fields` | readonly `string`[] |
| `candidateScores` | readonly (readonly `number`[])[] |
| `chanceScores` | readonly (readonly `number`[])[] |
| `options?` | [`ContinuousAggregationOptions`](#continuousaggregationoptions) |

#### Returns

[`ContinuousTiltModel`](#continuoustiltmodel)

***

### continuousTiltWeight()

```ts
function continuousTiltWeight(scores, model): number;
```

Defined in: [fellegi-sunter/continuous-tilt.ts:442](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/fellegi-sunter/continuous-tilt.ts#L442)

Score one pair's raw comparisons under a fitted tilt model (log2 bits).

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `scores` | readonly `number`[] |
| `model` | [`ContinuousTiltModel`](#continuoustiltmodel) |

#### Returns

`number`

***

### buildWaterfallChart()

```ts
function buildWaterfallChart(
   leftId, 
   rightId, 
   vectors, 
   params, 
   matchThreshold
): WaterfallChart;
```

Defined in: [fellegi-sunter/diagnostics.ts:57](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/fellegi-sunter/diagnostics.ts#L57)

Generate waterfall chart data for a scored record pair.

Shows how each field contributed to the final match weight,
enabling users to understand exactly why two records matched
(or didn't match).

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `leftId` | `number` |
| `rightId` | `number` |
| `vectors` | readonly [`ComparisonVector`](#comparisonvector)[] |
| `params` | [`FSParameters`](#fsparameters) |
| `matchThreshold` | `number` |

#### Returns

[`WaterfallChart`](#waterfallchart)

***

### computeROCCurve()

```ts
function computeROCCurve(
   pairs, 
   groundTruth, 
   leftIds, 
   rightIds
): ROCCurve;
```

Defined in: [fellegi-sunter/diagnostics.ts:141](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/fellegi-sunter/diagnostics.ts#L141)

Compute ROC and Precision-Recall curves from scored pairs.

Sweeps match probability thresholds from 0.0 to 1.0 and computes
classification metrics at each point against ground truth.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `pairs` | readonly [`ScoredPair`](#scoredpair)[] |
| `groundTruth` | `Set`\<`string`\> |
| `leftIds` | readonly `string`[] |
| `rightIds` | readonly `string`[] |

#### Returns

[`ROCCurve`](#roccurve)

***

### extractMUParameters()

```ts
function extractMUParameters(params, comparisons): readonly MUPoint[];
```

Defined in: [fellegi-sunter/diagnostics.ts:271](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/fellegi-sunter/diagnostics.ts#L271)

Extract m/u parameter data for visualization.

Converts internal FSParameters to a format suitable for
rendering as a dual-axis bar chart or scatter plot.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `params` | [`FSParameters`](#fsparameters) |
| `comparisons` | readonly [`ComparisonSpec`](#comparisonspec)[] |

#### Returns

readonly [`MUPoint`](#mupoint)[]

***

### computeTFAdjustmentSplink()

```ts
function computeTFAdjustmentSplink(
   leftFreq, 
   rightFreq, 
   totalRecords, 
   baseU, 
   config?
): number;
```

Defined in: [fellegi-sunter/diagnostics.ts:330](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/fellegi-sunter/diagnostics.ts#L330)

Compute TF adjustment with configurable floor and minimum u-value.

Splink-equivalent formula:
  adjusted_u = max(min_u, u_prob * (1 + tf_weight * log10(GREATEST(tf_l, tf_r) / N)))
  adjusted_mw = log2(m / adjusted_u)

This prevents over-adjustment for values with very low frequency
while still penalizing extremely common values like "Smith".

#### Parameters

| Parameter | Type | Description |
| ------ | ------ | ------ |
| `leftFreq` | `number` | — frequency of the value in the left dataset |
| `rightFreq` | `number` | — frequency of the value in the right dataset |
| `totalRecords` | `number` | — total number of records |
| `baseU` | `number` | — base u-probability before adjustment |
| `config?` | [`TFAdjustmentConfig`](#tfadjustmentconfig) | — adjustment configuration |

#### Returns

`number`

***

### estimateParameters()

```ts
function estimateParameters(pairVectors, options?): EMResult;
```

Defined in: [fellegi-sunter/em.ts:137](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/fellegi-sunter/em.ts#L137)

Run the EM algorithm to estimate Fellegi-Sunter parameters
from a set of comparison vector groups (one group per record pair).

Each element of `pairVectors` represents one record pair, containing
the comparison vectors for each field of that pair. The algorithm
computes a per-pair posterior match probability and uses those
posteriors to weight the M-step parameter updates.

#### Parameters

| Parameter | Type | Description |
| ------ | ------ | ------ |
| `pairVectors` | readonly (readonly [`ComparisonVector`](#comparisonvector)[])[] | Comparison vectors grouped by record pair. Each element is an array of ComparisonVectors for one pair (one per field). |
| `options?` | [`EMOptions`](#emoptions) | EM configuration |

#### Returns

[`EMResult`](#emresult)

Estimated parameters, convergence diagnostics, and per-pair posteriors

***

### levelRanksFromSpecs()

```ts
function levelRanksFromSpecs(specs): Map<string, number>;
```

Defined in: [fellegi-sunter/em.ts:158](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/fellegi-sunter/em.ts#L158)

Build the comparison-level ordering for [EMOptions.levelRanks](#levelranks) from the
configured specs.

The declared array order is the contract: levels are listed strongest first,
`not_match` comes after all configured levels, and the implicit `missing`
outcome last (it is excluded from PAVA but still needs a stable key). The
name table used as a fallback only knows the shipped vocabulary, so configs
with labels such as `very_close` or `same_order` must pass this map or PAVA
treats those levels as tied with `not_match` and pools them.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `specs` | readonly [`ComparisonSpec`](#comparisonspec)[] |

#### Returns

`Map`\<`string`, `number`\>

***

### calibrateLinear()

```ts
function calibrateLinear(scores): number[];
```

Defined in: [fellegi-sunter/em.ts:348](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/fellegi-sunter/em.ts#L348)

Calibrate raw Fellegi-Sunter match weights to [0, 1] probability range.

Uses linear calibration: score = (W - W_min) / (W_max - W_min).
This is the GoldenMatch approach — measured better than posterior
probability calibration on DBLP-ACM benchmark.

W = sum of per-field log₂(m_k / u_k) for each pair.

#### Parameters

| Parameter | Type | Description |
| ------ | ------ | ------ |
| `scores` | readonly `number`[] | — raw match weights |

#### Returns

`number`[]

calibrated scores in [0, 1]

***

### computePairWeights()

```ts
function computePairWeights(pairVectors, params): number[];
```

Defined in: [fellegi-sunter/em.ts:375](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/fellegi-sunter/em.ts#L375)

Extract per-pair match weights from comparison vectors and
calibrated FS parameters.

weight = Σ log₂(m_k / u_k) for each field:level in the pair.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `pairVectors` | readonly (readonly [`ComparisonVector`](#comparisonvector)[])[] |
| `params` | [`FSParameters`](#fsparameters) |

#### Returns

`number`[]

***

### fieldFromKey()

```ts
function fieldFromKey(key): string;
```

Defined in: [fellegi-sunter/em.ts:659](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/fellegi-sunter/em.ts#L659)

**`Internal`**

Extract field name from composite key "field:level".
 Uses lastIndexOf(':') to handle field names that contain colons
 (e.g., "location:city:exact_match" → "location:city").
  — exported for testing transparency.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `key` | `string` |

#### Returns

`string`

***

### analyzeFieldCorrelations()

```ts
function analyzeFieldCorrelations(records, fields): CorrelationReport;
```

Defined in: [fellegi-sunter/field-independence.ts:38](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/fellegi-sunter/field-independence.ts#L38)

Analyze field correlations in a dataset.

Detects pairs of fields that are too closely correlated for the
independence assumption of the Fellegi-Sunter model.

Severity thresholds (based on Cramér's V):
  V >= 0.5  → high severity — FS model validity compromised
  V >= 0.3  → medium severity — use with caution
  V >= 0.1  → low severity — minor concern
  V < 0.1   → no warning (fields are sufficiently independent)

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `records` | readonly `Record`\<`string`, `unknown`\>[] |
| `fields` | readonly `string`[] |

#### Returns

[`CorrelationReport`](#correlationreport)

***

### priorLogOdds()

```ts
function priorLogOdds(lambda): number;
```

Defined in: [fellegi-sunter/level-training.ts:46](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/fellegi-sunter/level-training.ts#L46)

`log2(λ / (1-λ))` — the weight a pair carries before any field evidence.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `lambda` | `number` |

#### Returns

`number`

***

### levelLabel()

```ts
function levelLabel(spec, index): string;
```

Defined in: [fellegi-sunter/level-training.ts:51](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/fellegi-sunter/level-training.ts#L51)

Label for a level index, or `not_match` beyond the configured levels.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `spec` | [`ComparisonSpec`](#comparisonspec) |
| `index` | `number` |

#### Returns

`string`

***

### levelsToVectors()

```ts
function levelsToVectors(rows, specs): {
  field: string;
  level: string;
  score: number;
  scorer: string;
}[][];
```

Defined in: [fellegi-sunter/level-training.ts:58](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/fellegi-sunter/level-training.ts#L58)

Convert level rows into the comparison-vector shape EM consumes.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `rows` | readonly [`LevelRow`](#levelrow)[] |
| `specs` | readonly [`ComparisonSpec`](#comparisonspec)[] |

#### Returns

\{
  `field`: `string`;
  `level`: `string`;
  `score`: `number`;
  `scorer`: `string`;
\}[][]

***

### trainFromLevels()

```ts
function trainFromLevels(
   rows, 
   specs, 
   options?
): LevelTrainingResult | undefined;
```

Defined in: [fellegi-sunter/level-training.ts:129](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/fellegi-sunter/level-training.ts#L129)

Estimate m/u and the candidate-level prior from level rows.

Returns `undefined` when there is nothing to learn from — a single pair
cannot distinguish levels, and EM on it would bias u towards whatever that
pair happened to agree on.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `rows` | readonly [`LevelRow`](#levelrow)[] |
| `specs` | readonly [`ComparisonSpec`](#comparisonspec)[] |
| `options?` | `LevelTrainingOptions` |

#### Returns

[`LevelTrainingResult`](#leveltrainingresult) \| `undefined`

***

### chanceAgreementVariance()

```ts
function chanceAgreementVariance(randomRows, specs): ChanceVarianceBound | undefined;
```

Defined in: [fellegi-sunter/level-training.ts:282](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/fellegi-sunter/level-training.ts#L282)

Finite-sample variance of the chance-agreement estimate.

Each level count in a uniform sample of `n` independent pairs is
`c ~ Binomial(n, u)`, so `Var(c/n) = u(1-u)/n`; the smoothed estimate
`û = (c+1)/(n+K)` keeps the same `O(n^-1/2)` term. A level's weight is
`W = log2(m/u)` with `m` estimated from the candidate set and `u` from this
sample; with `m` held fixed the delta method gives
`Var(W) = (1-u) / (n u (ln 2)^2)`, i.e. a standard error of
`sqrt((1-u)/(n u)) / ln 2` bits.

Two consequences follow and both are reported: a level seen at rate `u` needs
`n ≳ 1/u` pairs before its weight is pinned to 0.1 bits, and the smoothed
`u = 1/(n+K)` of an unseen level is the worst case — it is a lower bound on
the weight, not a measured one. Returns `undefined` for fewer than two rows,
the same guard `trainFromLevels` uses.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `randomRows` | readonly [`LevelRow`](#levelrow)[] |
| `specs` | readonly [`ComparisonSpec`](#comparisonspec)[] |

#### Returns

[`ChanceVarianceBound`](#chancevariancebound) \| `undefined`

***

### levelWeight()

```ts
function levelWeight(
   spec, 
   label, 
   parameters
): number;
```

Defined in: [fellegi-sunter/level-training.ts:448](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/fellegi-sunter/level-training.ts#L448)

Weight of one comparison level: `log2(m/u)`.

An unseen level falls back to the field average (`field:*`) and then to the
0.9/0.1 default. Falling back rather than returning zero matters: a zero
weight would treat "the postcode matches" and "nobody looked at the postcode"
as the same evidence.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `spec` | [`ComparisonSpec`](#comparisonspec) |
| `label` | `string` |
| `parameters` | [`FSParameters`](#fsparameters) |

#### Returns

`number`

***

### scoreLevelRow()

```ts
function scoreLevelRow(
   row, 
   specs, 
   parameters
): number;
```

Defined in: [fellegi-sunter/level-training.ts:462](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/fellegi-sunter/level-training.ts#L462)

Total weight for one level row: prior log-odds plus every field's evidence.

This is log2 of the posterior odds, so `weightToProbability` on it yields the
probability the pair is a match — the same quantity the in-memory matcher
reports.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `row` | [`LevelRow`](#levelrow) |
| `specs` | readonly [`ComparisonSpec`](#comparisonspec)[] |
| `parameters` | [`FSParameters`](#fsparameters) |

#### Returns

`number`

***

### probabilityForLevelRow()

```ts
function probabilityForLevelRow(
   row, 
   specs, 
   parameters
): number;
```

Defined in: [fellegi-sunter/level-training.ts:476](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/fellegi-sunter/level-training.ts#L476)

Match probability for one level row.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `row` | [`LevelRow`](#levelrow) |
| `specs` | readonly [`ComparisonSpec`](#comparisonspec)[] |
| `parameters` | [`FSParameters`](#fsparameters) |

#### Returns

`number`

***

### computeMatchWeight()

```ts
function computeMatchWeight(vector, params): MatchWeightResult;
```

Defined in: [fellegi-sunter/match-weight.ts:29](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/fellegi-sunter/match-weight.ts#L29)

Compute the match weight for a comparison vector using
estimated FS parameters.

Formula: M = log2(lambda/(1-lambda)) + sum(log2(m_i/u_i))
Probability = 2^M / (1 + 2^M)

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `vector` | [`ComparisonVector`](#comparisonvector) |
| `params` | [`FSParameters`](#fsparameters) |

#### Returns

[`MatchWeightResult`](#matchweightresult)

***

### computeAggregateMatchWeight()

```ts
function computeAggregateMatchWeight(vectors, params): MatchWeightResult;
```

Defined in: [fellegi-sunter/match-weight.ts:72](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/fellegi-sunter/match-weight.ts#L72)

Compute the aggregate match weight for a full set of comparison vectors.
Assumes field independence — match weights are additive across fields.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `vectors` | readonly [`ComparisonVector`](#comparisonvector)[] |
| `params` | [`FSParameters`](#fsparameters) |

#### Returns

[`MatchWeightResult`](#matchweightresult)

***

### weightToProbability()

```ts
function weightToProbability(weight): number;
```

Defined in: [fellegi-sunter/match-weight.ts:112](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/fellegi-sunter/match-weight.ts#L112)

Convert a match weight to a match probability.
Formula: P = 2^M / (1 + 2^M)

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `weight` | `number` |

#### Returns

`number`

***

### probabilityToWeight()

```ts
function probabilityToWeight(probability): number;
```

Defined in: [fellegi-sunter/match-weight.ts:125](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/fellegi-sunter/match-weight.ts#L125)

Convert a match probability to a match weight.
Formula: M = log2(P / (1 - P))

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `probability` | `number` |

#### Returns

`number`

***

### priorWeight()

```ts
function priorWeight(lambda): number;
```

Defined in: [fellegi-sunter/match-weight.ts:134](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/fellegi-sunter/match-weight.ts#L134)

Compute prior weight from lambda.
Formula: M_prior = log2(lambda / (1 - lambda))

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `lambda` | `number` |

#### Returns

`number`

***

### passesEvidenceGate()

```ts
function passesEvidenceGate(totalWeight): boolean;
```

Defined in: [fellegi-sunter/match-weight.ts:175](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/fellegi-sunter/match-weight.ts#L175)

Positive-evidence gate: refuse to link pairs where the net
log-likelihood ratio is ≤ 0 (i.e., evidence against match is
stronger than evidence for match).

This mirrors GoldenMatch's "positive evidence gate" which
is ON by default and refuses to link pairs where the
cumulative weight indicates the pair is more likely a
non-match than a match.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `totalWeight` | `number` |

#### Returns

`boolean`

true if the pair passes the evidence gate

***

### blockingFieldWeights()

```ts
function blockingFieldWeights(numLevels): readonly number[];
```

Defined in: [fellegi-sunter/match-weight.ts:192](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/fellegi-sunter/match-weight.ts#L192)

Compute blocking-field match weights with linear spacing.

GoldenMatch uses fixed weights for blocking fields (which are
always conditioned — every pair is in the same block):
  -3.0 for 2-level fields, linearly spaced to +3.0

This prevents blocking fields from dominating non-blocking
field evidence while still contributing to the total weight.

#### Parameters

| Parameter | Type | Description |
| ------ | ------ | ------ |
| `numLevels` | `number` | — number of comparison levels for the blocking field |

#### Returns

readonly `number`[]

array of weights [weakest_level_weight, ..., strongest_level_weight]

***

### serializeModel()

```ts
function serializeModel(
   emResult, 
   comparisons, 
   blocking, 
   matchThreshold
): string;
```

Defined in: [fellegi-sunter/model-serialization.ts:81](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/fellegi-sunter/model-serialization.ts#L81)

Serialize a trained model to a JSON string for persistence.

Captures FS parameters, comparison specs, blocking config,
and metadata (version, timestamp) for reproducibility.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `emResult` | [`EMResult`](#emresult) |
| `comparisons` | readonly [`ComparisonSpec`](#comparisonspec)[] |
| `blocking` | [`BlockingConfig`](#blockingconfig) |
| `matchThreshold` | `number` |

#### Returns

`string`

***

### serializeFSParamsToJSON()

```ts
function serializeFSParamsToJSON(params): string;
```

Defined in: [fellegi-sunter/model-serialization.ts:103](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/fellegi-sunter/model-serialization.ts#L103)

Serialize just the FS parameters (lightweight option).

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `params` | [`FSParameters`](#fsparameters) |

#### Returns

`string`

***

### deserializeModel()

```ts
function deserializeModel(json): DeserializedModel;
```

Defined in: [fellegi-sunter/model-serialization.ts:115](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/fellegi-sunter/model-serialization.ts#L115)

Deserialize a model from a JSON string with full validation.

Validates schema version, parameter ranges, and structural integrity.
Returns a DeserializedModel with explicit success/failure.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `json` | `string` |

#### Returns

[`DeserializedModel`](#deserializedmodel)

***

### deserializeFSParamsFromJSON()

```ts
function deserializeFSParamsFromJSON(json): FSParameters;
```

Defined in: [fellegi-sunter/model-serialization.ts:207](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/fellegi-sunter/model-serialization.ts#L207)

Deserialize FS parameters from a JSON string.
Throws if validation fails.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `json` | `string` |

#### Returns

[`FSParameters`](#fsparameters)

***

### createDefaultParameters()

```ts
function createDefaultParameters(comparisonKeys, options?): FSParameters;
```

Defined in: [fellegi-sunter/parameters.ts:44](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/fellegi-sunter/parameters.ts#L44)

Default/initial parameters for EM algorithm.

I41: Uses GoldenMatch-style exponential m-priors where higher-agreement
levels get exponentially more weight. This biases the EM toward
treating high-agreement observations as strong match evidence,
which is the correct prior for entity resolution.

m[k] = 2^k / Σ(2^k)  where k=0 is the weakest level

E.g., for 4 levels (exact, strong, moderate, weak):
  m = [1/15, 2/15, 4/15, 8/15] ≈ [0.067, 0.133, 0.267, 0.533]

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `comparisonKeys` | readonly `string`[] |
| `options?` | \{ `initialLambda?`: `number`; `initialM?`: `number`; `initialU?`: `number`; \} |
| `options.initialLambda?` | `number` |
| `options.initialM?` | `number` |
| `options.initialU?` | `number` |

#### Returns

[`FSParameters`](#fsparameters)

***

### extractComparisonKeys()

```ts
function extractComparisonKeys(vectors): string[];
```

Defined in: [fellegi-sunter/parameters.ts:107](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/fellegi-sunter/parameters.ts#L107)

Extract all unique "field:level" keys from a set of comparison vectors.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `vectors` | readonly [`ComparisonVector`](#comparisonvector)[] |

#### Returns

`string`[]

***

### cloneParametersMutable()

```ts
function cloneParametersMutable(params): {
  lambda: number;
  mProbabilities: Map<string, number>;
  uProbabilities: Map<string, number>;
};
```

Defined in: [fellegi-sunter/parameters.ts:120](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/fellegi-sunter/parameters.ts#L120)

Clone FSParameters with mutable Maps for EM iteration.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `params` | [`FSParameters`](#fsparameters) |

#### Returns

```ts
{
  lambda: number;
  mProbabilities: Map<string, number>;
  uProbabilities: Map<string, number>;
}
```

| Name | Type | Defined in |
| ------ | ------ | ------ |
| `lambda` | `number` | [fellegi-sunter/parameters.ts:121](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/fellegi-sunter/parameters.ts#L121) |
| `mProbabilities` | `Map`\<`string`, `number`\> | [fellegi-sunter/parameters.ts:122](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/fellegi-sunter/parameters.ts#L122) |
| `uProbabilities` | `Map`\<`string`, `number`\> | [fellegi-sunter/parameters.ts:123](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/fellegi-sunter/parameters.ts#L123) |

***

### freezeParameters()

```ts
function freezeParameters(params): FSParameters;
```

Defined in: [fellegi-sunter/parameters.ts:135](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/fellegi-sunter/parameters.ts#L135)

Freeze mutable parameter maps into an immutable FSParameters.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `params` | \{ `lambda`: `number`; `mProbabilities`: `Map`\<`string`, `number`\>; `uProbabilities`: `Map`\<`string`, `number`\>; \} |
| `params.lambda` | `number` |
| `params.mProbabilities` | `Map`\<`string`, `number`\> |
| `params.uProbabilities` | `Map`\<`string`, `number`\> |

#### Returns

[`FSParameters`](#fsparameters)

***

### validateParameters()

```ts
function validateParameters(params): void;
```

Defined in: [fellegi-sunter/parameters.ts:153](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/fellegi-sunter/parameters.ts#L153)

Validate that m/u parameters are physically meaningful.
In a valid FS model: m > u for exact_match levels (match evidence),
and m < u for not_match levels (non-match evidence).
Throws if parameters are invalid.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `params` | [`FSParameters`](#fsparameters) |

#### Returns

`void`

***

### sqlEstimateParameters()

```ts
function sqlEstimateParameters(
   backend, 
   pairVectors, 
   options?
): Promise<SqlEMResult>;
```

Defined in: [fellegi-sunter/sql-em.ts:91](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/fellegi-sunter/sql-em.ts#L91)

Run EM parameter estimation with SQL-backed data storage.

Comparison vectors are stored in a SQL temp table (avoiding JS memory
for the full pair vector set on large datasets). EM computation uses
the trusted JS implementation for mathematical correctness.

#### Parameters

| Parameter | Type | Description |
| ------ | ------ | ------ |
| `backend` | [`ISqlBackend`](#isqlbackend) | — SQL execution backend |
| `pairVectors` | readonly [`ComparisonVector`](#comparisonvector)[][] | — comparison vectors |
| `options?` | [`SqlEMOptions`](#sqlemoptions) | — EM configuration |

#### Returns

`Promise`\<[`SqlEMResult`](#sqlemresult)\>

Estimated FS parameters

***

### buildTermFrequencies()

```ts
function buildTermFrequencies(records, fields): Map<string, TermFrequency[]>;
```

Defined in: [fellegi-sunter/tf-adjust.ts:25](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/fellegi-sunter/tf-adjust.ts#L25)

Build term frequency statistics for a set of records.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `records` | readonly `Record`\<`string`, `unknown`\>[] |
| `fields` | readonly `string`[] |

#### Returns

`Map`\<`string`, [`TermFrequency`](#termfrequency)[]\>

***

### computeTFAdjustment()

```ts
function computeTFAdjustment(frequency, totalRecords): number;
```

Defined in: [fellegi-sunter/tf-adjust.ts:68](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/fellegi-sunter/tf-adjust.ts#L68)

Term-frequency adjustment factor (legacy log-ratio form).

Retained as the live formula behind [adjustWeightByTF](#adjustweightbytf),
[TFAdjustmentLookup](#tfadjustmentlookup) and the SQL runner's TF path, so it is not
deprecated. For new weighting work prefer
`computeTFAdjustmentSplink` from `diagnostics.ts`, which adjusts the
u-probability instead of the weight and is therefore composable with
per-level weights (see I42).

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `frequency` | `number` |
| `totalRecords` | `number` |

#### Returns

`number`

***

### adjustWeightByTF()

```ts
function adjustWeightByTF(
   weight, 
   frequency, 
   totalRecords
): number;
```

Defined in: [fellegi-sunter/tf-adjust.ts:88](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/fellegi-sunter/tf-adjust.ts#L88)

Adjust a match weight by term frequency.

adjustedWeight = weight * tfAdjustment

This reduces the contribution of high-frequency values to the total match weight.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `weight` | `number` |
| `frequency` | `number` |
| `totalRecords` | `number` |

#### Returns

`number`

***

### computeTermFrequencyCorrection()

```ts
function computeTermFrequencyCorrection(
   leftFrequency, 
   rightFrequency, 
   meanFrequency
): number;
```

Defined in: [fellegi-sunter/tf-adjust.ts:114](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/fellegi-sunter/tf-adjust.ts#L114)

Evidence correction, in bits, for two records agreeing on the same value.

Under independence two records agree on a value by chance with probability
`df_left * df_right / N²`. Under a match they agree almost always. Comparing
that chance against the *field's own average* chance — rather than against 1
— is what makes the correction well scaled:

  correction = log2( mean_df² / (df_left * df_right) )

An average value earns nothing, a value seen twice as often as average on
both sides costs about two bits, and a unique pair on both sides earns about
two bits. The absolute form (`-log2(df_left * df_right / N²)`) was tried
first and measured: it earned roughly `2 * log2 N` bits — 22 on these
corpora — which swamped the level weights themselves and cost 0.16 F1 on
Abt-Buy by inventing confidence for exact name agreements.

The left and right frequencies are read separately rather than as one pooled
count: a value that fills one catalogue but appears once in the other still
says something, and pooling would erase that.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `leftFrequency` | `number` |
| `rightFrequency` | `number` |
| `meanFrequency` | `number` |

#### Returns

`number`

***

### buildGoldenRecord()

```ts
function buildGoldenRecord(records, config?): GoldenRecordResult;
```

Defined in: [golden-record.ts:153](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/golden-record.ts#L153)

Generate a golden (canonical) record from a cluster of matched entity records.

Applies field-level survivorship strategies to produce the best single
representation of the entity, suitable for Customer 360, MDM systems,
and entity consolidation pipelines.

#### Parameters

| Parameter | Type | Description |
| ------ | ------ | ------ |
| `records` | readonly [`RawRecord`](#rawrecord)[] | The cluster's member records. |
| `config?` | [`GoldenRecordConfig`](#goldenrecordconfig) | Survivorship strategy configuration. |

#### Returns

[`GoldenRecordResult`](#goldenrecordresult)

The golden record with field-level provenance information.

***

### generateUUIDv7()

```ts
function generateUUIDv7(): string;
```

Defined in: [identity/identity-store.ts:33](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/identity/identity-store.ts#L33)

Generate a UUIDv7 (time-ordered UUID).

Layout (128 bits):
  [48 bits: unix timestamp ms][4 bits: version 7]
  [12 bits: random_a][2 bits: variant 10][62 bits: random_b]

Properties:
  - Globally unique (122 bits of randomness)
  - Time-ordered by millisecond timestamp in high bits
  - Sortable — suitable for B-tree indexes
  - RFC 9562 compliant

#### Returns

`string`

***

### buildRecordId()

```ts
function buildRecordId(
   source, 
   naturalKey?, 
   contentHash?
): string;
```

Defined in: [identity/identity-store.ts:171](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/identity/identity-store.ts#L171)

Build a deterministic record ID from source and key.

Format: "{source}:{natural_key}" when natural key is available,
or "{source}:h1:{content_hash}" for content-based deduplication.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `source` | `string` |
| `naturalKey?` | `string` |
| `contentHash?` | `string` |

#### Returns

`string`

***

### computeContentHash()

```ts
function computeContentHash(payload): string;
```

Defined in: [identity/identity-store.ts:186](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/identity/identity-store.ts#L186)

Compute a simple content hash for a record payload.
Uses FNV-1a hash — not cryptographic, but sufficient for
content-based deduplication in entity resolution.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `payload` | `Record`\<`string`, `unknown`\> |

#### Returns

`string`

***

### estimateTokens()

```ts
function estimateTokens(text): number;
```

Defined in: [llm/providers.ts:164](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/llm/providers.ts#L164)

Rough token estimate used only when a provider omits usage data.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `text` | `string` |

#### Returns

`number`

***

### estimateCostUsd()

```ts
function estimateCostUsd(usage, pricing): number;
```

Defined in: [llm/providers.ts:182](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/llm/providers.ts#L182)

USD estimate for one call.

The prompt is split the way the provider reported it. When it reported only
one half, the other is the remainder; when it reported neither, the whole
prompt is billed at the input rate. A provider that reports both is believed
even if the two do not add up to `promptTokens`, because the split is what it
invoices.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `usage` | [`LLMUsage`](#llmusage) |
| `pricing` | [`Pricing`](#pricing) |

#### Returns

`number`

***

### createLLMProvider()

```ts
function createLLMProvider(config): LLMProvider;
```

Defined in: [llm/providers.ts:302](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/llm/providers.ts#L302)

Create an OpenAI-chat-compatible provider.

DeepSeek, Zhipu (GLM), OpenAI, vLLM, SGLang, Ollama, and LM Studio all expose
this protocol, so one implementation covers hosted and self-hosted models.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `config` | [`LLMProviderConfig`](#llmproviderconfig) |

#### Returns

[`LLMProvider`](#llmprovider)

***

### createEmbeddingProvider()

```ts
function createEmbeddingProvider(config): EmbeddingProvider;
```

Defined in: [llm/providers.ts:396](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/llm/providers.ts#L396)

Create an OpenAI-embeddings-compatible provider.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `config` | [`EmbeddingProviderConfig`](#embeddingproviderconfig) |

#### Returns

[`EmbeddingProvider`](#embeddingprovider)

***

### createHashingEmbeddingProvider()

```ts
function createHashingEmbeddingProvider(dimensions?): EmbeddingProvider;
```

Defined in: [llm/providers.ts:460](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/llm/providers.ts#L460)

Offline lexical embedding provider.

Hashed character n-grams with signed accumulation. This is not a semantic
model and must not be compared to one; it exists so chunk ranking has a
zero-cost, zero-network, fully deterministic option, which matters for
privacy-sensitive deployments and for keeping benchmarks reproducible.

#### Parameters

| Parameter | Type | Default value |
| ------ | ------ | ------ |
| `dimensions?` | `number` | `128` |

#### Returns

[`EmbeddingProvider`](#embeddingprovider)

***

### cosineSimilarity()

```ts
function cosineSimilarity(a, b): number;
```

Defined in: [llm/providers.ts:511](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/llm/providers.ts#L511)

Cosine similarity for chunk ranking.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `a` | readonly `number`[] |
| `b` | readonly `number`[] |

#### Returns

`number`

***

### estimateLLMCost()

```ts
function estimateLLMCost(
   pairCount, 
   averageFieldsPerRecord, 
   provider?
): LLMCostEstimate;
```

Defined in: [llm/scorer.ts:192](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/llm/scorer.ts#L192)

Estimate LLM cost before making API calls.
Useful for budgeting and cost-aware decision making.

#### Parameters

| Parameter | Type | Default value | Description |
| ------ | ------ | ------ | ------ |
| `pairCount` | `number` | `undefined` | — Number of record pairs to score |
| `averageFieldsPerRecord` | `number` | `undefined` | — Average number of fields per record |
| `provider?` | [`LLMProviderKind`](#llmproviderkind) | `'deepseek'` | — LLM provider for pricing |

#### Returns

[`LLMCostEstimate`](#llmcostestimate)

***

### resetCircuitBreaker()

```ts
function resetCircuitBreaker(key?): void;
```

Defined in: [llm/scorer.ts:261](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/llm/scorer.ts#L261)

**`Internal`**

Reset the circuit breaker state for testing.
 Not part of the public API.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `key?` | `string` |

#### Returns

`void`

***

### scoreWithLLM()

```ts
function scoreWithLLM(
   pairs, 
   records, 
   config, 
   logger?
): Promise<LLMScorerResult[]>;
```

Defined in: [llm/scorer.ts:288](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/llm/scorer.ts#L288)

Score ambiguous boundary pairs using an LLM.

Pairs with scores in [candidateLo, candidateHi] are sent to the LLM
for semantic judgment. Pairs outside this range are returned as-is.

Features:
- Circuit breaker: pauses after N consecutive failures
- Exponential backoff retry on transient errors (429, 500, 503)
- Configurable batch parallelism
- Graceful degradation: returns neutral scores when circuit is open

The API key MUST be provided via config.apiKey — never read from
environment variables or hardcoded.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `pairs` | readonly [`ScoredPair`](#scoredpair)[] |
| `records` | readonly `Record`\<`string`, `unknown`\>[] |
| `config` | [`LLMScorerConfig`](#llmscorerconfig) |
| `logger?` | [`ILogger`](#ilogger) |

#### Returns

`Promise`\<[`LLMScorerResult`](#llmscorerresult)[]\>

***

### buildSchemaPrompt()

```ts
function buildSchemaPrompt(
   recordA, 
   recordB, 
   config
): string;
```

Defined in: [llm/scorer.ts:648](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/llm/scorer.ts#L648)

Build a schema-informed comparison prompt for the LLM with optional
chain-of-thought reasoning. Field hints derived from auto-config
detection provide domain-aware entity resolution context.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `recordA` | `Record`\<`string`, `unknown`\> |
| `recordB` | `Record`\<`string`, `unknown`\> |
| `config` | [`SchemaPromptConfig`](#schemapromptconfig) |

#### Returns

`string`

***

### fieldHintsFromDetectedFields()

```ts
function fieldHintsFromDetectedFields(fields): FieldHint[];
```

Defined in: [llm/scorer.ts:708](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/llm/scorer.ts#L708)

Builder for schema hints from auto-config detected fields.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `fields` | readonly \{ `name`: `string`; `semanticType`: `string`; \}[] |

#### Returns

[`FieldHint`](#fieldhint)[]

***

### calibrateThreshold()

```ts
function calibrateThreshold(
   scores, 
   groundTruth, 
   leftIds, 
   rightIds
): {
  optimalThreshold: number;
  optimalF1: number;
  curve: readonly CalibrationPoint[];
};
```

Defined in: [llm/scorer.ts:757](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/llm/scorer.ts#L757)

Calibrate LLM scores against ground truth to find the optimal
classification threshold. Sweeps thresholds 0.1–0.95 in 0.05 steps.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `scores` | readonly [`LLMScorerResult`](#llmscorerresult)[] |
| `groundTruth` | `Set`\<`string`\> |
| `leftIds` | readonly `string`[] |
| `rightIds` | readonly `string`[] |

#### Returns

```ts
{
  optimalThreshold: number;
  optimalF1: number;
  curve: readonly CalibrationPoint[];
}
```

| Name | Type | Defined in |
| ------ | ------ | ------ |
| `optimalThreshold` | `number` | [llm/scorer.ts:762](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/llm/scorer.ts#L762) |
| `optimalF1` | `number` | [llm/scorer.ts:762](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/llm/scorer.ts#L762) |
| `curve` | readonly [`CalibrationPoint`](#calibrationpoint)[] | [llm/scorer.ts:762](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/llm/scorer.ts#L762) |

***

### comparisonKey()

```ts
function comparisonKey(spec): string;
```

Defined in: [matching/comparison.ts:71](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/matching/comparison.ts#L71)

Identity of a comparison in parameter maps, level columns and diagnostics.

The field is the data source; the key is the comparison's name in every
learned parameter map (`m`/`u`), which is what allows two comparisons to
read one field without overwriting each other's weights.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `spec` | \{ `field`: `string`; `name?`: `string`; \} |
| `spec.field` | `string` |
| `spec.name?` | `string` |

#### Returns

`string`

***

### isMissingComparisonValue()

```ts
function isMissingComparisonValue(value): boolean;
```

Defined in: [matching/comparison.ts:95](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/matching/comparison.ts#L95)

True when a field value is absent or blank.

The SQL side treats NULL and a blank string after trimming as missing; the
JavaScript side must agree or the two engines invent different categories
for the same record pair.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `value` | `unknown` |

#### Returns

`boolean`

***

### classifyComparisonLevel()

```ts
function classifyComparisonLevel(
   spec, 
   valueA, 
   valueB, 
   rawScore
): string;
```

Defined in: [matching/comparison.ts:109](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/matching/comparison.ts#L109)

Resolve the level label a comparison produces for a pair of values.

Missing values are their own outcome: when a spec declares an `isNull` level
it wins, otherwise the pair lands on the reserved `missing` label. Treating
absence as `not_match` diluted the weight of a genuine disagreement with the
weight of unobserved data. Exact levels test raw equality and threshold
levels test the supplied score, the same order the SQL pushdown emits.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `spec` | [`ComparisonSpec`](#comparisonspec) |
| `valueA` | `unknown` |
| `valueB` | `unknown` |
| `rawScore` | `number` |

#### Returns

`string`

***

### resolveLevelThreshold()

```ts
function resolveLevelThreshold(level): number;
```

Defined in: [matching/comparison.ts:140](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/matching/comparison.ts#L140)

Resolve a level's threshold, defaulting when it is absent or unusable.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `level` | \{ `threshold?`: `number`; \} |
| `level.threshold?` | `number` |

#### Returns

`number`

***

### generateComparisonVectors()

```ts
function generateComparisonVectors(
   recordA, 
   recordB, 
   specs, 
   fieldMetadata, 
   corpus?, 
   embedding?
): ComparisonVector[];
```

Defined in: [matching/comparison.ts:176](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/matching/comparison.ts#L176)

Generate comparison vectors for a pair of records given comparison specs.
For each spec, compares the two records' field values and assigns
the first matching level.

#### Parameters

| Parameter | Type | Description |
| ------ | ------ | ------ |
| `recordA` | `Record`\<`string`, `unknown`\> | - |
| `recordB` | `Record`\<`string`, `unknown`\> | - |
| `specs` | readonly [`ComparisonSpec`](#comparisonspec)[] | - |
| `fieldMetadata` | `Map`\<`string`, [`FieldMetadata`](#fieldmetadata)\> | - |
| `corpus?` | [`IdfCosineScorer`](#idfcosinescorer) | — corpus-fitted scorer, required by any spec that names a corpus scorer (`idf_cosine`). Statistics are built once per run from the records the pipeline was given; a spec that needs them and does not get them fails here rather than scoring every pair as "no evidence". |
| `embedding?` | [`EmbeddingCosineScorer`](#embeddingcosinescorer) | — embedding-fitted scorer, required by any spec that names `embedding_cosine`. Prepared once per run from the records the pipeline was given through an injected provider; a spec that needs one and does not get it fails here for the same reason. |

#### Returns

[`ComparisonVector`](#comparisonvector)[]

***

### nameComparisonSpec()

```ts
function nameComparisonSpec(field): ComparisonSpec;
```

Defined in: [matching/comparison.ts:257](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/matching/comparison.ts#L257)

Generate a standard Splink-style ComparisonSpec for a name field.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `field` | `string` |

#### Returns

[`ComparisonSpec`](#comparisonspec)

***

### emailComparisonSpec()

```ts
function emailComparisonSpec(field): ComparisonSpec;
```

Defined in: [matching/comparison.ts:271](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/matching/comparison.ts#L271)

Generate a standard Splink-style ComparisonSpec for an email field.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `field` | `string` |

#### Returns

[`ComparisonSpec`](#comparisonspec)

***

### dateComparisonSpec()

```ts
function dateComparisonSpec(field): ComparisonSpec;
```

Defined in: [matching/comparison.ts:280](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/matching/comparison.ts#L280)

Generate a standard Splink-style ComparisonSpec for a date field.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `field` | `string` |

#### Returns

[`ComparisonSpec`](#comparisonspec)

***

### requiresCorpus()

```ts
function requiresCorpus(scorerName): boolean;
```

Defined in: [matching/corpus-stats.ts:26](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/matching/corpus-stats.ts#L26)

Whether a scorer needs corpus statistics before it can score a pair.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `scorerName` | `string` |

#### Returns

`boolean`

***

### inverseDocumentFrequency()

```ts
function inverseDocumentFrequency(documentFrequency, documentCount): number;
```

Defined in: [matching/corpus-stats.ts:56](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/matching/corpus-stats.ts#L56)

Smoothed inverse document frequency.

`ln((N + 1) / (df + 0.5))`: the half-count keeps a token that appears in
every record from weighing exactly nothing (it would then be invisible, not
merely uninformative), and the `N + 1` keeps the value positive for the
single-record corpus where `df = N`. A token in half the corpus scores
`ln(2) ≈ 0.69`; a token in one record of ten thousand scores `≈ 9.9`.

The absolute scale does not matter to a cosine — it cancels — but the
ordering does, and the ordering is the entire point.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `documentFrequency` | `number` |
| `documentCount` | `number` |

#### Returns

`number`

***

### buildCorpusStatistics()

```ts
function buildCorpusStatistics(records, fields): CorpusStatistics;
```

Defined in: [matching/corpus-stats.ts:83](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/matching/corpus-stats.ts#L83)

Build token statistics for the named fields.

The corpus is the records the pipeline was handed — both pools for linkage,
the single pool for deduplication. Statistics are therefore batch-scoped: a
later batch with a different vocabulary re-weights its own tokens. That is
the honest definition for an unsupervised run (there is no external training
corpus to inherit), and it is what makes the measure deterministic for a
given input.

#### Parameters

| Parameter | Type | Description |
| ------ | ------ | ------ |
| `records` | readonly `Record`\<`string`, `unknown`\>[] | — corpus records, already preprocessed. |
| `fields` | readonly `string`[] | — fields to profile; a field with no non-blank values still gets an entry, so a config that names it fails on its own terms rather than on a missing key. |

#### Returns

[`CorpusStatistics`](#corpusstatistics)

***

### requiresEmbedding()

```ts
function requiresEmbedding(scorerName): boolean;
```

Defined in: [matching/embedding-cosine.ts:46](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/matching/embedding-cosine.ts#L46)

Whether a comparison names the embedding-fitted cosine.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `scorerName` | `string` |

#### Returns

`boolean`

***

### embeddingCacheKey()

```ts
function embeddingCacheKey(
   providerName, 
   field, 
   text
): string;
```

Defined in: [matching/embedding-cosine.ts:110](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/matching/embedding-cosine.ts#L110)

Cache key for a vector.

The provider name is part of the key because two providers can embed the
same text into the same width and mean different things by it; the field is
part of the key because a future provider may prefix the field's role to the
text, so the same string under two fields is not assumed to share a vector.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `providerName` | `string` |
| `field` | `string` |
| `text` | `string` |

#### Returns

`string`

***

### embeddingTextFields()

```ts
function embeddingTextFields(spec): readonly string[];
```

Defined in: [matching/embedding-cosine.ts:128](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/matching/embedding-cosine.ts#L128)

Fields whose values a text-fitted comparison composes into one text.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `spec` | \{ `field`: `string`; `textFields?`: readonly `string`[]; \} |
| `spec.field` | `string` |
| `spec.textFields?` | readonly `string`[] |

#### Returns

readonly `string`[]

***

### embeddingSourceText()

```ts
function embeddingSourceText(record, fields): string;
```

Defined in: [matching/embedding-cosine.ts:144](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/matching/embedding-cosine.ts#L144)

Compose a record's text for one text-fitted comparison.

Values are trimmed in field order and blanks are skipped, so a record with a
title and no description is embedded as its title rather than as a title
followed by a stray space. The composed text is the cache key and the text
sent to the provider, which is what keeps a cached vector reusable by index
exactly when the two records would have produced the same request.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `record` | `Record`\<`string`, `unknown`\> |
| `fields` | readonly `string`[] |

#### Returns

`string`

***

### validateComparisonTextFields()

```ts
function validateComparisonTextFields(spec): void;
```

Defined in: [matching/embedding-cosine.ts:166](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/matching/embedding-cosine.ts#L166)

Validate an optional `textFields` declaration on a comparison.

Only text-fitted comparisons read more than one field; accepting the option
on a lexical scorer would silently ignore it and change nothing about the
score, which is worse than rejecting the configuration.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `spec` | [`ComparisonSpec`](#comparisonspec) |

#### Returns

`void`

***

### prepareEmbeddingScorer()

```ts
function prepareEmbeddingScorer(
   records, 
   comparisons, 
   options
): Promise<PreparedEmbedding | undefined>;
```

Defined in: [matching/embedding-cosine.ts:316](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/matching/embedding-cosine.ts#L316)

Prepare the vectors an embedding-fitted configuration needs.

Returns `undefined` when no comparison names `embedding_cosine`, so callers
can invoke it unconditionally; throws when a comparison needs embeddings and
no provider was given, when a provider misbehaves, or when the run would
exceed its text budget.

The budget is checked against the texts that are *not* already cached, before
the provider is initialised or called: a failed check therefore spends
nothing, and a retry with a larger `maxTexts` or a warm cache succeeds.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `records` | readonly `Record`\<`string`, `unknown`\>[] |
| `comparisons` | readonly [`ComparisonSpec`](#comparisonspec)[] |
| `options` | [`EmbeddingRunOptions`](#embeddingrunoptions) \| `undefined` |

#### Returns

`Promise`\<[`PreparedEmbedding`](#preparedembedding) \| `undefined`\>

***

### initScorers()

```ts
function initScorers(logger?, loader?): Promise<ScorerInitResult>;
```

Defined in: [matching/scorers/registry.ts:34](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/matching/scorers/registry.ts#L34)

Initialize scorers, preferring WASM-accelerated versions when available.

Call once at application startup. If WASM binaries are available on the
current platform, ~5x faster Rust-compiled scorers replace the pure JS
versions. Falls back transparently to pure JS if WASM is unavailable.

#### Parameters

| Parameter | Type | Default value |
| ------ | ------ | ------ |
| `logger?` | [`ILogger`](#ilogger) | `undefined` |
| `loader?` | (`logger?`) => `Promise`\<`Readonly`\<`Record`\<`string`, [`IScorer`](#iscorer)\>\> \| `null`\> | `tryLoadWasmScorers` |

#### Returns

`Promise`\<[`ScorerInitResult`](#scorerinitresult)\>

'wasm' if WASM scorers loaded, 'js' if pure JS fallback is used.

***

### getScorers()

```ts
function getScorers(): Readonly<Record<string, IScorer>>;
```

Defined in: [matching/scorers/registry.ts:73](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/matching/scorers/registry.ts#L73)

Get all available scorers.

If `initScorers()` was called, WASM-accelerated versions are preferred
for supported names (levenshtein, jaro, jaro_winkler, dice, soundex).
Falls back to pure JS scorers if WASM initialization has not been called
or failed.

#### Returns

`Readonly`\<`Record`\<`string`, [`IScorer`](#iscorer)\>\>

***

### getScorer()

```ts
function getScorer(name): IScorer;
```

Defined in: [matching/scorers/registry.ts:86](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/matching/scorers/registry.ts#L86)

Get a single scorer by name.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `name` | `string` |

#### Returns

[`IScorer`](#iscorer)

#### Throws

If the scorer name is not registered.

***

### scorerCount()

```ts
function scorerCount(): number;
```

Defined in: [matching/scorers/registry.ts:98](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/matching/scorers/registry.ts#L98)

Number of scorers currently loaded.

#### Returns

`number`

***

### resetScorerCache()

```ts
function resetScorerCache(): void;
```

Defined in: [matching/scorers/registry.ts:103](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/matching/scorers/registry.ts#L103)

Reset the scorer cache (for testing).

#### Returns

`void`

***

### validateScorerRegistry()

```ts
function validateScorerRegistry(scorers?): {
  valid: boolean;
  errors: string[];
};
```

Defined in: [matching/scorers/registry.ts:114](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/matching/scorers/registry.ts#L114)

Validate that all scorers are loaded and functional.

#### Parameters

| Parameter | Type | Description |
| ------ | ------ | ------ |
| `scorers?` | `Readonly`\<`Record`\<`string`, [`IScorer`](#iscorer)\>\> | — registry to inspect; defaults to the active scorer map. |

#### Returns

```ts
{
  valid: boolean;
  errors: string[];
}
```

| Name | Type | Defined in |
| ------ | ------ | ------ |
| `valid` | `boolean` | [matching/scorers/registry.ts:115](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/matching/scorers/registry.ts#L115) |
| `errors` | `string`[] | [matching/scorers/registry.ts:116](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/matching/scorers/registry.ts#L116) |

***

### tryLoadWasmScorers()

```ts
function tryLoadWasmScorers(logger?): Promise<Readonly<Record<string, IScorer>> | null>;
```

Defined in: [matching/scorers/wasm/loader.ts:8](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/matching/scorers/wasm/loader.ts#L8)

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `logger?` | [`ILogger`](#ilogger) |

#### Returns

`Promise`\<`Readonly`\<`Record`\<`string`, [`IScorer`](#iscorer)\>\> \| `null`\>

***

### semanticViewLevels()

```ts
function semanticViewLevels(textFields): readonly CalibratedSemanticLevel[];
```

Defined in: [matching/semantic-view.ts:91](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/matching/semantic-view.ts#L91)

The calibrated ladder matching a text width (one field vs several).

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `textFields` | readonly `string`[] |

#### Returns

readonly [`CalibratedSemanticLevel`](#calibratedsemanticlevel)[]

***

### semanticComparisonSpec()

```ts
function semanticComparisonSpec(options): ComparisonSpec;
```

Defined in: [matching/semantic-view.ts:111](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/matching/semantic-view.ts#L111)

Build the semantic-view `ComparisonSpec` for a field and optional companions.

The comparison is named so it sits beside the lexical view of the same
field (`title` and `title_semantic` key separate EM parameters and level
columns); the text width selects the calibrated ladder unless the caller
names one. Invalid field lists are rejected here, before the run reaches
the provider, by the same validator the pipeline applies.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `options` | [`SemanticViewOptions`](#semanticviewoptions) |

#### Returns

[`ComparisonSpec`](#comparisonspec)

***

### withSemanticView()

```ts
function withSemanticView<T>(config, options): T;
```

Defined in: [matching/semantic-view.ts:177](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/matching/semantic-view.ts#L177)

Return a copy of a configuration with the semantic view appended.

The input is not mutated. A configuration that already holds a comparison
under the same key is rejected rather than silently duplicated: two specs
under one name would share EM parameters and level columns and overwrite
each other's evidence.

#### Type Parameters

| Type Parameter |
| ------ |
| <a id="type-parameter-t-1"></a> `T` *extends* [`SemanticViewHost`](#semanticviewhost) |

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `config` | `T` |
| `options` | [`SemanticViewOptions`](#semanticviewoptions) |

#### Returns

`T`

***

### withCompositeSemanticView()

```ts
function withCompositeSemanticView<T>(config, options?): T;
```

Defined in: [matching/semantic-view.ts:214](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/matching/semantic-view.ts#L214)

The measured composite semantic view, as the default semantic preset.

`title` plus `description` is the view that won all nine multi-class and all
nine pair-wise WDC Products cells in the study (see BENCHMARKS.md): a
semantic comparison built on the composed text and the composed ladder. This
wrapper names those defaults once so a caller who wants the shipped semantic
view does not have to retype them. Other fields and ladders stay available
through `withSemanticView`; this helper only supplies the measured defaults.

#### Type Parameters

| Type Parameter |
| ------ |
| <a id="type-parameter-t-2"></a> `T` *extends* [`SemanticViewHost`](#semanticviewhost) |

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `config` | `T` |
| `options?` | [`CompositeSemanticViewOptions`](#compositesemanticviewoptions) |

#### Returns

`T`

***

### resolveScorerName()

```ts
function resolveScorerName(name): string;
```

Defined in: [matching/sql-comparison.ts:111](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/matching/sql-comparison.ts#L111)

Resolve a scorer name to the one the registry knows.

This builder predates the registry's snake_case names and callers still pass
`tokenSort` or `numericDiff`. Those are the same measure under a different
spelling, so they resolve rather than fail; anything else is returned as
given and refused later if it names nothing.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `name` | `string` |

#### Returns

`string`

***

### buildComparisonQuery()

```ts
function buildComparisonQuery(config): string;
```

Defined in: [matching/sql-comparison.ts:225](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/matching/sql-comparison.ts#L225)

Generate a SQL query that performs all comparisons on candidate pairs.

The query joins candidate pairs with their source records, computes
similarity scores for each field, and assigns comparison levels.

The output rows have columns: left_id, right_id, field_name__score, field_name__level

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `config` | [`SqlComparisonConfig`](#sqlcomparisonconfig) |

#### Returns

`string`

***

### pairKey()

```ts
function pairKey(leftId, rightId): string;
```

Defined in: [matching/sql-comparison.ts:264](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/matching/sql-comparison.ts#L264)

Canonical key for a candidate pair, used to align SQL results with candidates.

SQL engines are free to return join results in any order (hash joins, parallel
scans), so results must be matched by pair identity rather than row position.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `leftId` | `number` |
| `rightId` | `number` |

#### Returns

`string`

***

### parseComparisonRowsWithIds()

```ts
function parseComparisonRowsWithIds(rows, comparisons): PairComparisonVectors[];
```

Defined in: [matching/sql-comparison.ts:274](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/matching/sql-comparison.ts#L274)

Parse SQL comparison query results into comparison vectors keyed by pair.

Prefer this over [parseComparisonRows](#parsecomparisonrows) whenever the parsed vectors are
later zipped with a candidate list: the database does not guarantee row order.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `rows` | [`SqlRow`](#sqlrow)[] |
| `comparisons` | readonly [`ComparisonSpec`](#comparisonspec)[] |

#### Returns

[`PairComparisonVectors`](#paircomparisonvectors)[]

***

### parseComparisonRows()

```ts
function parseComparisonRows(rows, comparisons): ComparisonVector[][];
```

Defined in: [matching/sql-comparison.ts:314](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/matching/sql-comparison.ts#L314)

Parse SQL comparison query results into ComparisonVector arrays.

Each row produces one ComparisonVector per field (for EM estimation).

The returned array follows the database's row order, which is not guaranteed
to match the candidate order. Use [parseComparisonRowsWithIds](#parsecomparisonrowswithids) when the
vectors must be correlated with specific pairs.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `rows` | [`SqlRow`](#sqlrow)[] |
| `comparisons` | readonly [`ComparisonSpec`](#comparisonspec)[] |

#### Returns

[`ComparisonVector`](#comparisonvector)[][]

***

### requiresUdf()

```ts
function requiresUdf(scorerName): boolean;
```

Defined in: [matching/sql-comparison.ts:342](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/matching/sql-comparison.ts#L342)

Check whether a scorer's score has to come from JavaScript.

True for every scorer the registry implements that has no faithful SQL
expression — not just the string scorers that also ship as backend UDFs.
Callers use this to decide what to patch; a scorer this returns false for is
either rendered entirely in SQL or refused.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `scorerName` | `string` |

#### Returns

`boolean`

***

### isSqlNative()

```ts
function isSqlNative(scorerName): boolean;
```

Defined in: [matching/sql-comparison.ts:348](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/matching/sql-comparison.ts#L348)

Check if a scorer name has native SQL support (no UDF needed).

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `scorerName` | `string` |

#### Returns

`boolean`

***

### patchUdfVectors()

```ts
function patchUdfVectors(
   rows, 
   candidates, 
   comparisons, 
   records, 
   scorers
): void;
```

Defined in: [matching/sql-comparison.ts:370](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/matching/sql-comparison.ts#L370)

Patch comparison vectors whose score came back as the sentinel.

For each comparison spec the engine could not evaluate, re-compute the score
from the registry function and re-derive its level from that score.

#### Parameters

| Parameter | Type | Description |
| ------ | ------ | ------ |
| `rows` | [`ComparisonVector`](#comparisonvector)[][] | — SQL comparison result rows (parsed into vectors) |
| `candidates` | \{ `leftId`: `number`; `rightId`: `number`; \}[] | - |
| `comparisons` | readonly [`ComparisonSpec`](#comparisonspec)[] | — comparison specifications |
| `records` | readonly `Record`\<`string`, `unknown`\>[] | — source records with __row_id__ |
| `scorers` | `Map`\<`string`, [`ScorerFn`](#scorerfn)\> | — Map of scorerName → ScorerFn for scorers needing a patch |

#### Returns

`void`

***

### comparisonTokens()

```ts
function comparisonTokens(value): string[];
```

Defined in: [matching/tokenize.ts:74](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/matching/tokenize.ts#L74)

Tokenise a field value for comparison.

Identical values must produce identical tokens on every backend, so this
deliberately does no language-specific stemming: "speakers" and "speaker"
stay distinct tokens, and a corpus-fitted measure is what decides how much
that costs.

Order is deterministic but token-based scorers treat tokens as a set; the
SQL tokenizer returns the same tokens in a different order.

#### Parameters

| Parameter | Type | Description |
| ------ | ------ | ------ |
| `value` | `unknown` | — any field value; `null`/`undefined` and blank strings yield no tokens rather than a token for the empty string. |

#### Returns

`string`[]

***

### pairScore()

```ts
function pairScore(pair): number;
```

Defined in: [pipeline/boundary-gate.ts:173](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pipeline/boundary-gate.ts#L173)

The score a pair is ranked by: the calibrated posterior when present.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `pair` | [`ScoredPair`](#scoredpair) |

#### Returns

`number`

***

### selectBoundaryPairs()

```ts
function selectBoundaryPairs(
   pairs, 
   threshold, 
   pairsPerRun
): ScoredPair[];
```

Defined in: [pipeline/boundary-gate.ts:198](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pipeline/boundary-gate.ts#L198)

The `pairsPerRun` weakest pairs at or above `threshold` — the margin of the
decision.

One-sided, and the asymmetry is the point. The gate can only remove, and a
pair below the threshold is already not a match, so a verdict about it cannot
change the clustering. Spending half the budget there is spending it on
no-ops: on Amazon-Google the two-sided rule removed 455 pairs below the
operator's cut and left the result byte-identical.

Distance to the threshold, not membership in a band: the band depends on the
score distribution, which is per dataset and which the caller does not know.
Ties break on the pair key so two runs over the same pairs read the same
pairs — without that, a rerun costing real tokens could not be compared to the
last one.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `pairs` | readonly [`ScoredPair`](#scoredpair)[] |
| `threshold` | `number` |
| `pairsPerRun` | `number` |

#### Returns

[`ScoredPair`](#scoredpair)[]

***

### applyGate()

```ts
function applyGate(
   pairs, 
   verdicts, 
   mode?, 
   gateThreshold?
): ScoredPair[];
```

Defined in: [pipeline/boundary-gate.ts:250](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pipeline/boundary-gate.ts#L250)

Apply verdicts to the ranking.

`gate` drops pairs the model rejected and leaves every survivor's score
untouched, so the ordering the Fellegi-Sunter model produced survives the
gate. `replace` writes the model's score into the pair; it is kept for
ablation, not recommended — it discards the calibration and the measured
gain it appears to produce is re-thresholding in disguise.

A pair with no verdict — outside the boundary, or skipped for budget — is
returned unchanged in both modes.

A neutral verdict (exactly `GATE_THRESHOLD`, the scorer's abstention) is kept
even when `gateThreshold` is set higher: the model did not reject the pair, it
failed to answer, and an unanswered pair must not silently lose recall.

#### Parameters

| Parameter | Type | Default value |
| ------ | ------ | ------ |
| `pairs` | readonly [`ScoredPair`](#scoredpair)[] | `undefined` |
| `verdicts` | readonly [`GateVerdict`](#gateverdict)[] | `undefined` |
| `mode?` | [`GateMode`](#gatemode) | `'gate'` |
| `gateThreshold?` | `number` | `GATE_THRESHOLD` |

#### Returns

[`ScoredPair`](#scoredpair)[]

***

### runBoundaryGate()

```ts
function runBoundaryGate(
   pairs, 
   pools, 
   config, 
   threshold, 
   logger?
): Promise<BoundaryGateOutcome>;
```

Defined in: [pipeline/boundary-gate.ts:325](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pipeline/boundary-gate.ts#L325)

Read the boundary and apply the verdicts.

The run is fail-open by construction: a provider error stops the loop and the
pairs that were not read keep their lexical scores. A gate that can abort a
pipeline is not worth the precision it buys.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `pairs` | readonly [`ScoredPair`](#scoredpair)[] |
| `pools` | `GatePools` |
| `config` | [`BoundaryGateConfig`](#boundarygateconfig) |
| `threshold` | `number` |
| `logger?` | [`ILogger`](#ilogger) |

#### Returns

`Promise`\<[`BoundaryGateOutcome`](#boundarygateoutcome)\>

***

### toCanonicalResult()

```ts
function toCanonicalResult(result): CanonicalPipelineResult;
```

Defined in: [pipeline/canonical.ts:153](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pipeline/canonical.ts#L153)

Project a pipeline result into its deterministic, JSON-serialisable form.

```ts
const canonical = toCanonicalResult(result);
const digest = JSON.stringify(canonical);
```

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `result` | [`PipelineResult`](#pipelineresult) |

#### Returns

[`CanonicalPipelineResult`](#canonicalpipelineresult)

***

### incrementalAdd()

```ts
function incrementalAdd(
   newRecords, 
   existingRecords, 
   existingResult, 
   existingPairs, 
   matchFn, 
   threshold
): Promise<ClusteringResult>;
```

Defined in: [pipeline/incremental.ts:26](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pipeline/incremental.ts#L26)

Incrementally add new records to an existing clustering.

Compares each new record against every existing record using `matchFn`,
appends the scored pairs, and re-clusters the combined set.

#### Parameters

| Parameter | Type | Description |
| ------ | ------ | ------ |
| `newRecords` | [`RawRecord`](#rawrecord)[] | Records being added |
| `existingRecords` | [`RawRecord`](#rawrecord)[] | All existing records (for pairwise comparison) |
| `existingResult` | [`ClusteringResult`](#clusteringresult) | Current clustering result |
| `existingPairs` | [`ScoredPair`](#scoredpair)[] | All existing scored pairs |
| `matchFn` | (`a`, `b`) => `Promise`\<[`ScoredPair`](#scoredpair)\> | Async function that computes ScoredPair for two records |
| `threshold` | `number` | Clustering threshold for connected components |

#### Returns

`Promise`\<[`ClusteringResult`](#clusteringresult)\>

Updated clustering result with new records integrated

***

### incrementalDelete()

```ts
function incrementalDelete(
   deletedIds, 
   existingResult, 
   existingPairs, 
   threshold
): ClusteringResult;
```

Defined in: [pipeline/incremental.ts:77](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pipeline/incremental.ts#L77)

Incrementally delete records from an existing clustering.

Removes all pairs involving deleted record IDs, remaps IDs to compact
range, and re-clusters the remaining pairs.

#### Parameters

| Parameter | Type | Description |
| ------ | ------ | ------ |
| `deletedIds` | readonly `number`[] | Record IDs to delete (refer to original ID space) |
| `existingResult` | [`ClusteringResult`](#clusteringresult) | Current clustering result |
| `existingPairs` | [`ScoredPair`](#scoredpair)[] | All existing scored pairs |
| `threshold` | `number` | Clustering threshold |

#### Returns

[`ClusteringResult`](#clusteringresult)

Updated clustering result with deleted records removed

***

### incrementalModify()

```ts
function incrementalModify(
   modifiedIds, 
   allRecords, 
   existingPairs, 
   matchFn, 
   threshold
): Promise<ClusteringResult>;
```

Defined in: [pipeline/incremental.ts:123](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pipeline/incremental.ts#L123)

Incrementally modify records in an existing clustering.

Drops all edges involving modified records, then re-compares each
modified record against ALL other records (both modified and unmodified).

#### Parameters

| Parameter | Type | Description |
| ------ | ------ | ------ |
| `modifiedIds` | readonly `number`[] | Record IDs that were modified |
| `allRecords` | [`RawRecord`](#rawrecord)[] | All records in current state (after modifications) |
| `existingPairs` | [`ScoredPair`](#scoredpair)[] | All existing scored pairs (before modifications) |
| `matchFn` | (`a`, `b`) => `Promise`\<[`ScoredPair`](#scoredpair)\> | Async function to compute new ScoredPairs |
| `threshold` | `number` | Clustering threshold |

#### Returns

`Promise`\<[`ClusteringResult`](#clusteringresult)\>

Updated clustering result with modified edges re-computed

***

### gazetteerMatch()

```ts
function gazetteerMatch(
   queryRecords, 
   indexRecords, 
   config
): Promise<PipelineResult & {
  queryToIndexMatches: ScoredPair[];
}>;
```

Defined in: [pipeline/linking.ts:44](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pipeline/linking.ts#L44)

Run Gazetteer matching: compare each query record against the index records.

Unlike deduplication (O(n²) within one set), Gazetteer matching is O(m × n)
where m = queryRecords length and n = indexRecords length. Only cross-set
pairs are compared — no within-set pairs.

Returns a ranked list of scored pairs from query → index, sorted by score descending.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `queryRecords` | [`RawRecord`](#rawrecord)[] |
| `indexRecords` | [`RawRecord`](#rawrecord)[] |
| `config` | [`GazetteerConfig`](#gazetteerconfig) |

#### Returns

`Promise`\<[`PipelineResult`](#pipelineresult) & \{
  `queryToIndexMatches`: [`ScoredPair`](#scoredpair)[];
\}\>

***

### linkRecords()

```ts
function linkRecords(
   leftRecords, 
   rightRecords, 
   config
): Promise<PipelineResult & {
  crossPairs: ScoredPair[];
}>;
```

Defined in: [pipeline/linking.ts:172](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pipeline/linking.ts#L172)

Link records across two datasets (Left and Right).

Compares records from dataset A against dataset B using blocking
and Fellegi-Sunter matching. Returns cross-set matched pairs and clusters.

This is the standard "record linkage" workflow for joining two tables
without a common key.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `leftRecords` | [`RawRecord`](#rawrecord)[] |
| `rightRecords` | [`RawRecord`](#rawrecord)[] |
| `config` | [`RecordLinkConfig`](#recordlinkconfig) |

#### Returns

`Promise`\<[`PipelineResult`](#pipelineresult) & \{
  `crossPairs`: [`ScoredPair`](#scoredpair)[];
\}\>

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

[`LMPromptBuilder`](#lmpromptbuilder)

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

[`LMPromptBuilder`](#lmpromptbuilder)

***

### standardMatchParser()

```ts
function standardMatchParser(): LMParseResponse;
```

Defined in: [pipeline/llm-adapter.ts:107](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pipeline/llm-adapter.ts#L107)

Standard response parser: matches "N. MATCH" / "N. NO_MATCH" patterns.
Works with both simple and few-shot prompt formats.

#### Returns

[`LMParseResponse`](#lmparseresponse)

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

***

### compareBlocks()

```ts
function compareBlocks(
   records, 
   blocks, 
   comparisons, 
   fieldMeta, 
   config?
): Promise<ScoredPair[]>;
```

Defined in: [pipeline/parallel-scorer.ts:42](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pipeline/parallel-scorer.ts#L42)

Process candidate pairs in parallel by block group.

#### Parameters

| Parameter | Type | Description |
| ------ | ------ | ------ |
| `records` | readonly [`RawRecord`](#rawrecord)[] | — Cleaned record data |
| `blocks` | (readonly \{ `leftId`: `number`; `rightId`: `number`; \}[])[] | - |
| `comparisons` | readonly [`ComparisonSpec`](#comparisonspec)[] | — Active comparisons from pipeline config |
| `fieldMeta` | `Map`\<`string`, [`FieldMetadata`](#fieldmetadata)\> | — Field metadata for scoring |
| `config?` | [`BatchConfig`](#batchconfig) | — Batch processing config |

#### Returns

`Promise`\<[`ScoredPair`](#scoredpair)[]\>

***

### groupByBlock()

```ts
function groupByBlock(candidates, minBlockSize?): {
  leftId: number;
  rightId: number;
}[][];
```

Defined in: [pipeline/parallel-scorer.ts:113](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pipeline/parallel-scorer.ts#L113)

Group candidate pairs by their blocking key for parallel processing.
Returns blocks (disjoint groups that can be processed in parallel).

#### Parameters

| Parameter | Type | Default value |
| ------ | ------ | ------ |
| `candidates` | readonly \{ `leftId`: `number`; `rightId`: `number`; \}[] | `undefined` |
| `minBlockSize?` | `number` | `2` |

#### Returns

\{
  `leftId`: `number`;
  `rightId`: `number`;
\}[][]

***

### runPipeline()

```ts
function runPipeline(
   records, 
   config, 
   options?, 
   _groundTruth?
): Promise<PipelineResult>;
```

Defined in: [pipeline/runner.ts:153](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pipeline/runner.ts#L153)

Run the full entity resolver pipeline on a set of records.

Pipeline stages:
1. Preprocessing — Unicode repair, normalization
2. Blocking — Generate candidate pairs
3. Matching — Generate comparison vectors + FS match weights
4. Clustering — Group pairs into entity clusters
5. Evaluation — Compute 12 metrics (if ground truth provided)

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `records` | [`RawRecord`](#rawrecord)[] |
| `config` | [`PipelineConfig`](#pipelineconfig) |
| `options?` | [`PipelineOptions`](#pipelineoptions) |
| `_groundTruth?` | `Map`\<`string`, `number`[]\> |

#### Returns

`Promise`\<[`PipelineResult`](#pipelineresult)\>

***

### runPipelineFromSource()

```ts
function runPipelineFromSource(
   source, 
   config, 
   options?
): Promise<PipelineResult>;
```

Defined in: [pipeline/runner.ts:481](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pipeline/runner.ts#L481)

Run the pipeline from a streaming data source.

Materializes all records into memory first (for blocking/clustering which
require full dataset access), but prepares the architecture for future
true-streaming stages.

Prefer this over runPipeline() when consuming from an IDataSource —
it handles the async iteration and provides better memory diagnostics.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `source` | \{ `read`(): `AsyncIterable`\<[`RawRecord`](#rawrecord)\>; \} |
| `source.read` | () => `AsyncIterable`\<[`RawRecord`](#rawrecord)\> |
| `config` | [`PipelineConfig`](#pipelineconfig) |
| `options?` | [`PipelineOptions`](#pipelineoptions) |

#### Returns

`Promise`\<[`PipelineResult`](#pipelineresult)\>

***

### toPipelineConfig()

```ts
function toPipelineConfig(settings): PipelineConfig;
```

Defined in: [pipeline/settings.ts:216](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pipeline/settings.ts#L216)

Convert PipelineSettings to the execution-layer PipelineConfig.
This enables seamless use of SettingsCreator output with the
existing runPipeline() / runSqlLinkage() entry points.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `settings` | [`PipelineSettings`](#pipelinesettings) |

#### Returns

[`PipelineConfig`](#pipelineconfig)

***

### fromPipelineConfig()

```ts
function fromPipelineConfig(config, linkType?): PipelineSettings;
```

Defined in: [pipeline/settings.ts:230](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pipeline/settings.ts#L230)

Create PipelineSettings from a legacy PipelineConfig.
Backward compatibility: existing configs work unchanged.

#### Parameters

| Parameter | Type | Default value |
| ------ | ------ | ------ |
| `config` | [`PipelineConfig`](#pipelineconfig) | `undefined` |
| `linkType?` | [`LinkType`](#linktype) | `'dedupe_only'` |

#### Returns

[`PipelineSettings`](#pipelinesettings)

***

### settingsFromJSON()

```ts
function settingsFromJSON(json): PipelineSettings;
```

Defined in: [pipeline/settings.ts:246](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pipeline/settings.ts#L246)

Deserialize PipelineSettings from JSON.
Supports round-trip: build() → toJSON() → fromJSON() → build()
produces identical settings.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `json` | `string` |

#### Returns

[`PipelineSettings`](#pipelinesettings)

***

### dedupeSettings()

```ts
function dedupeSettings(): SettingsCreator;
```

Defined in: [pipeline/settings.ts:284](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pipeline/settings.ts#L284)

Create a SettingsCreator pre-configured for entity deduplication.
Shortcut for: new SettingsCreator('dedupe_only').

#### Returns

[`SettingsCreator`](#settingscreator)

***

### linkageSettings()

```ts
function linkageSettings(): SettingsCreator;
```

Defined in: [pipeline/settings.ts:292](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pipeline/settings.ts#L292)

Create a SettingsCreator pre-configured for record linkage.
Shortcut for: new SettingsCreator('link_only').

#### Returns

[`SettingsCreator`](#settingscreator)

***

### autoSettings()

```ts
function autoSettings(records): SettingsCreator;
```

Defined in: [pipeline/settings.ts:300](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pipeline/settings.ts#L300)

Create a SettingsCreator with auto-detected configuration.
Analyzes the provided records and returns a pre-configured builder.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `records` | readonly [`RawRecord`](#rawrecord)[] |

#### Returns

[`SettingsCreator`](#settingscreator)

***

### runSqlPipeline()

```ts
function runSqlPipeline(
   records, 
   config, 
   backend, 
   embedding?
): Promise<SqlPipelineResult>;
```

Defined in: [pipeline/sql-pipeline.ts:187](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pipeline/sql-pipeline.ts#L187)

Deduplicate a single record pool.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `records` | readonly `Record`\<`string`, `unknown`\>[] |
| `config` | [`PipelineConfig`](#pipelineconfig) |
| `backend` | [`ISqlBackend`](#isqlbackend) |
| `embedding?` | [`EmbeddingRunOptions`](#embeddingrunoptions) |

#### Returns

`Promise`\<[`SqlPipelineResult`](#sqlpipelineresult)\>

***

### runSqlLinkage()

```ts
function runSqlLinkage(
   leftRecords, 
   rightRecords, 
   config, 
   backend, 
   embedding?
): Promise<SqlPipelineResult>;
```

Defined in: [pipeline/sql-pipeline.ts:236](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pipeline/sql-pipeline.ts#L236)

Link two separate record pools (DBLP-ACM, Abt-Buy, Amazon-Google).

Right-hand ids are rebased to the right pool so callers index into the pool
they passed in, not into a virtual concatenation of both.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `leftRecords` | readonly `Record`\<`string`, `unknown`\>[] |
| `rightRecords` | readonly `Record`\<`string`, `unknown`\>[] |
| `config` | [`PipelineConfig`](#pipelineconfig) |
| `backend` | [`ISqlBackend`](#isqlbackend) |
| `embedding?` | [`EmbeddingRunOptions`](#embeddingrunoptions) |

#### Returns

`Promise`\<[`SqlPipelineResult`](#sqlpipelineresult)\>

***

### resolveSqlScorerFn()

```ts
function resolveSqlScorerFn(n): string;
```

Defined in: [pipeline/sql-pipeline.ts:1719](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pipeline/sql-pipeline.ts#L1719)

Resolve a scorer name to its DuckDB SQL function name.
 Throws if the scorer is not supported in the SQL pipeline.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `n` | `string` |

#### Returns

`string`

***

### runPipelineFromSqlSource()

```ts
function runPipelineFromSqlSource(source, config): Promise<PipelineResult>;
```

Defined in: [pipeline/sql-runner.ts:88](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pipeline/sql-runner.ts#L88)

Run the entity resolver pipeline using SQL backend for blocking and comparison.

Streams records from an IDataSource directly into SQL (O(batch) memory),
then executes blocking + comparison natively in the engine.
Only materializes the reduced candidate pair set in JS for EM + clustering.

#### Parameters

| Parameter | Type | Description |
| ------ | ------ | ------ |
| `source` | `AsyncIterable`\<`Record`\<`string`, `unknown`\>\> | — streaming data source (CSV file, API, database) |
| `config` | [`SqlPipelineConfig`](#sqlpipelineconfig) | — SQL pipeline configuration |

#### Returns

`Promise`\<[`PipelineResult`](#pipelineresult)\>

PipelineResult with clusters, pairs, and diagnostics

***

### tokenizeForCLK()

```ts
function tokenizeForCLK(text, ngramSize?): string[];
```

Defined in: [pprl/bloom.ts:20](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pprl/bloom.ts#L20)

#### Parameters

| Parameter | Type | Default value |
| ------ | ------ | ------ |
| `text` | `string` | `undefined` |
| `ngramSize?` | `number` | `2` |

#### Returns

`string`[]

***

### encodeBloomFilter()

```ts
function encodeBloomFilter(
   record, 
   fields, 
   config?
): string;
```

Defined in: [pprl/bloom.ts:53](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pprl/bloom.ts#L53)

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `record` | `Record`\<`string`, `unknown`\> |
| `fields` | readonly `string`[] |
| `config?` | [`BloomFilterConfig`](#bloomfilterconfig) |

#### Returns

`string`

***

### encodeBloomFilters()

```ts
function encodeBloomFilters(
   records, 
   fields, 
   config?
): string[];
```

Defined in: [pprl/bloom.ts:79](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pprl/bloom.ts#L79)

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `records` | readonly `Record`\<`string`, `unknown`\>[] |
| `fields` | readonly `string`[] |
| `config?` | [`BloomFilterConfig`](#bloomfilterconfig) |

#### Returns

`string`[]

***

### diceCoefficient()

```ts
function diceCoefficient(filterA, filterB): number;
```

Defined in: [pprl/bloom.ts:87](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pprl/bloom.ts#L87)

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `filterA` | `string` |
| `filterB` | `string` |

#### Returns

`number`

***

### diceMatrix()

```ts
function diceMatrix(fA, fB): number[][];
```

Defined in: [pprl/bloom.ts:112](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pprl/bloom.ts#L112)

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `fA` | readonly `string`[] |
| `fB` | readonly `string`[] |

#### Returns

`number`[][]

***

### estimateThreshold()

```ts
function estimateThreshold(
   filtersA, 
   filtersB, 
   sampleSize?
): number;
```

Defined in: [pprl/bloom.ts:116](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pprl/bloom.ts#L116)

#### Parameters

| Parameter | Type | Default value |
| ------ | ------ | ------ |
| `filtersA` | readonly `string`[] | `undefined` |
| `filtersB` | readonly `string`[] | `undefined` |
| `sampleSize?` | `number` | `100` |

#### Returns

`number`

***

### autoTuneFilter()

```ts
function autoTuneFilter(avgLen): Required<BloomFilterConfig>;
```

Defined in: [pprl/bloom.ts:133](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pprl/bloom.ts#L133)

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `avgLen` | `number` |

#### Returns

`Required`\<[`BloomFilterConfig`](#bloomfilterconfig)\>

***

### averageFieldLength()

```ts
function averageFieldLength(records, fields): number;
```

Defined in: [pprl/bloom.ts:156](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/pprl/bloom.ts#L156)

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `records` | readonly `Record`\<`string`, `unknown`\>[] |
| `fields` | readonly `string`[] |

#### Returns

`number`

***

### isCJK()

```ts
function isCJK(c): boolean;
```

Defined in: [preprocessing/cjk.ts:35](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/preprocessing/cjk.ts#L35)

Check if a character is CJK (Chinese/Japanese/Korean).

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `c` | `string` |

#### Returns

`boolean`

***

### hasCJK()

```ts
function hasCJK(text): boolean;
```

Defined in: [preprocessing/cjk.ts:45](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/preprocessing/cjk.ts#L45)

Check if a string contains any CJK characters.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `text` | `string` |

#### Returns

`boolean`

***

### cjkTokenize()

```ts
function cjkTokenize(text): string[];
```

Defined in: [preprocessing/cjk.ts:65](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/preprocessing/cjk.ts#L65)

Tokenize text with CJK character boundary awareness.

Latin words and numbers stay as whole tokens;
CJK characters are segmented into overlapping bigrams.

Example: "John Smith 张三" → ["john", "smith", "张", "三", "张三"]
Example: "東京タワー" → ["東", "京", "東京", "京タ", "タワ", "ワー"]

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `text` | `string` |

#### Returns

`string`[]

***

### simplifiedToTraditional()

```ts
function simplifiedToTraditional(text): string;
```

Defined in: [preprocessing/cjk.ts:143](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/preprocessing/cjk.ts#L143)

Convert Simplified Chinese to Traditional.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `text` | `string` |

#### Returns

`string`

***

### traditionalToSimplified()

```ts
function traditionalToSimplified(text): string;
```

Defined in: [preprocessing/cjk.ts:152](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/preprocessing/cjk.ts#L152)

Convert Traditional Chinese to Simplified.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `text` | `string` |

#### Returns

`string`

***

### areSTVariants()

```ts
function areSTVariants(a, b): boolean;
```

Defined in: [preprocessing/cjk.ts:164](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/preprocessing/cjk.ts#L164)

Check if two strings are S↔T variants of each other.
Returns true if converting either direction produces a match.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `a` | `string` |
| `b` | `string` |

#### Returns

`boolean`

***

### parseCJKName()

```ts
function parseCJKName(fullName): CJKNameParts | null;
```

Defined in: [preprocessing/cjk.ts:265](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/preprocessing/cjk.ts#L265)

Parse a Chinese-style name into surname + given name.
Handles both single-character (王) and compound (欧阳) surnames.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `fullName` | `string` |

#### Returns

[`CJKNameParts`](#cjknameparts) \| `null`

***

### stripCJKHonorifics()

```ts
function stripCJKHonorifics(name): string;
```

Defined in: [preprocessing/cjk.ts:299](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/preprocessing/cjk.ts#L299)

Strip common CJK honorifics from a name string.
Handles: 先生, 女士, 小姐, 太太, 同志, 老师, 博士, 医生
and Japanese: さん, くん, さま, 先生

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `name` | `string` |

#### Returns

`string`

***

### decodeHtmlEntities()

```ts
function decodeHtmlEntities(input): string;
```

Defined in: [preprocessing/cleaner.ts:104](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/preprocessing/cleaner.ts#L104)

Decode HTML character references in a string.

A single left-to-right pass, so `&amp;lt;` becomes `&lt;` rather than `<`.
Unknown names and invalid scalar values are kept verbatim: silently deleting
a malformed reference would drop content the caller can still read.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `input` | `string` |

#### Returns

`string`

***

### repairUnicode()

```ts
function repairUnicode(input): string;
```

Defined in: [preprocessing/cleaner.ts:139](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/preprocessing/cleaner.ts#L139)

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `input` | `string` |

#### Returns

`string`

***

### normalizeCJK()

```ts
function normalizeCJK(value): string;
```

Defined in: [preprocessing/cleaner.ts:176](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/preprocessing/cleaner.ts#L176)

Normalize CJK text for entity resolution.

Operations (in order):
1. NFKC normalization — folds fullwidth ASCII, fullwidth currency symbols
   (U+FFE0–U+FFE6) and the ideographic space (U+3000) onto their ASCII forms
2. Katakana → Hiragana
3. Control-character removal

This ensures that:
- "Ｍｉｃｒｏｓｏｆｔ" matches "Microsoft"
- "株式会社" written in halfwidth matches fullwidth
- "コンピュータ" (katakana) matches "こんぴゅーた" (hiragana, after normalization)

#### Parameters

| Parameter | Type | Description |
| ------ | ------ | ------ |
| `value` | `string` | — string to normalize |

#### Returns

`string`

CJK-normalized string

***

### normalize()

```ts
function normalize(value): string;
```

Defined in: [preprocessing/cleaner.ts:200](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/preprocessing/cleaner.ts#L200)

Normalize a string value for comparison:
- Unicode repair (confusables, mojibake)
- CJK normalization (NFKC, fullwidth, katakana)
- Lowercase + whitespace collapse

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `value` | `unknown` |

#### Returns

`string`

***

### normalizeEmail()

```ts
function normalizeEmail(value): string;
```

Defined in: [preprocessing/cleaner.ts:210](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/preprocessing/cleaner.ts#L210)

Normalize an email address.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `value` | `unknown` |

#### Returns

`string`

***

### normalizePhone()

```ts
function normalizePhone(value): string;
```

Defined in: [preprocessing/cleaner.ts:221](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/preprocessing/cleaner.ts#L221)

Normalize a phone number — strip non-digits.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `value` | `unknown` |

#### Returns

`string`

***

### preprocessRecords()

```ts
function preprocessRecords(records, options?): void;
```

Defined in: [preprocessing/cleaner.ts:228](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/preprocessing/cleaner.ts#L228)

Apply preprocessing to a batch of records in-place.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `records` | `Record`\<`string`, `unknown`\>[] |
| `options?` | \{ `emailFields?`: readonly `string`[]; `phoneFields?`: readonly `string`[]; \} |
| `options.emailFields?` | readonly `string`[] |
| `options.phoneFields?` | readonly `string`[] |

#### Returns

`void`

***

### pinyinReadings()

```ts
function pinyinReadings(char): readonly string[] | undefined;
```

Defined in: [preprocessing/pinyin.ts:46](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/preprocessing/pinyin.ts#L46)

Readings for one character, primary first, or `undefined` when the
character is not in the table.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `char` | `string` |

#### Returns

readonly `string`[] \| `undefined`

***

### cjkPinyinSimilarity()

```ts
function cjkPinyinSimilarity(a, b): number;
```

Defined in: [preprocessing/pinyin.ts:165](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/preprocessing/pinyin.ts#L165)

Phonetic similarity of two names/organisations in [0, 1].

Returns 1 for identical non-empty strings, 0 when either side has no
letters, digits or known Hanzi. The maximum is taken over at most
MAX\_FORMS × MAX\_FORMS reading combinations, comparing both
the concatenated pinyin key and the order-insensitive unit set.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `a` | `unknown` |
| `b` | `unknown` |

#### Returns

`number`

***

### cjkOrganizationSimilarity()

```ts
function cjkOrganizationSimilarity(a, b): number;
```

Defined in: [preprocessing/pinyin.ts:1065](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/preprocessing/pinyin.ts#L1065)

Organisation similarity that bridges scripts, abbreviations and legal forms.

`cjk_pinyin` is designed for names: it rewards edit distance on the whole
romanised key, which dilutes a long organisation against its short brand
(`上海凌云科技股份有限公司` vs `Shanghai Lingyun Keji` scored 0.53) and gives
two different companies sharing a city and prefix a moderate score. Legal
forms and script variants hide the actual identity — the brand core.

This scorer strips common Chinese/Japanese/Korean and Latin legal forms,
romanises with the same tables as `cjk_pinyin`, splits parallel names
(`A、B`, `A,B`, `A；B`) and Hanzi parenthetical aliases, adds the parent
institution for a campus qualifier (`…东单院区`, `…总部一期`), and then:
- returns 1 when the brand-core keys are equal across scripts or spellings;
- returns 1 for a trailing abbreviation at unit boundaries (`联信信息` inside
  `广州联信信息`), for a region or education-affiliation prefix around a
  shared hospital brand (`北京宣武医院` / `首都医科大学宣武医院`), and for a
  conventional abbreviation of a university or ordinal hospital name
  (`浙大一院`, `南京鼓楼医院`, `上海六院`);
- caps similarity when numbers/ordinals conflict, when two same-head
  organisations differ in their distinctive body, or when one name inserts a
  district/county branch (`佛山市顺德区第一人民医院` vs `佛山市第一人民医院`);
- otherwise returns multiset Jaccard over phonetic units, so a shared subset
  of syllables is not enough (`西安盛世建材` vs `西安盛世电子` scores 0.5).

Like `cjk_pinyin`, the script context is symmetric: if either side carries
kana or Hangul, both sides are folded into the same canonical Latin spelling.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `a` | `unknown` |
| `b` | `unknown` |

#### Returns

`number`

***

### hasKana()

```ts
function hasKana(text): boolean;
```

Defined in: [preprocessing/romanization.ts:43](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/preprocessing/romanization.ts#L43)

Halfwidth katakana or kana proper: true when the text needs kana handling.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `text` | `string` |

#### Returns

`boolean`

***

### hasHangul()

```ts
function hasHangul(text): boolean;
```

Defined in: [preprocessing/romanization.ts:54](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/preprocessing/romanization.ts#L54)

Hangul syllable or jamo: true when the text needs Korean handling.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `text` | `string` |

#### Returns

`boolean`

***

### katakanaToHiragana()

```ts
function katakanaToHiragana(text): string;
```

Defined in: [preprocessing/romanization.ts:65](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/preprocessing/romanization.ts#L65)

Fold fullwidth katakana to hiragana (NFKC handles halfwidth forms).

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `text` | `string` |

#### Returns

`string`

***

### romanizeKana()

```ts
function romanizeKana(text): string;
```

Defined in: [preprocessing/romanization.ts:226](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/preprocessing/romanization.ts#L226)

Romanise kana to Hepburn romaji, leaving every other character in place.

`っ` doubles the following mora's leading consonant (`t` before `ch`), `ー`
repeats the previous vowel, and characters without a reading are passed
through unchanged. Callers fold long vowels separately so `たろう`,
`Tarō` and `Tarou` reach the same key.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `text` | `string` |

#### Returns

`string`

***

### romanizeHangul()

```ts
function romanizeHangul(text): string;
```

Defined in: [preprocessing/romanization.ts:511](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/preprocessing/romanization.ts#L511)

Romanise every Hangul syllable run in the text, leaving other characters in
place. Syllables are separated by single spaces so each one is a phonetic
unit, matching how Hanzi readings are compared per character.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `text` | `string` |

#### Returns

`string`

***

### canonicalizeKoreanLatin()

```ts
function canonicalizeKoreanLatin(text): string;
```

Defined in: [preprocessing/romanization.ts:605](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/preprocessing/romanization.ts#L605)

Rewrite Latin word tokens through the Korean spelling-variant table.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `text` | `string` |

#### Returns

`string`

***

### foldJapaneseLongVowels()

```ts
function foldJapaneseLongVowels(text): string;
```

Defined in: [preprocessing/romanization.ts:629](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/preprocessing/romanization.ts#L629)

Collapse Japanese long-vowel spellings to one canonical form.

`Tōkyō` (macron), `Toukyou` (wāpuro) and `Tokyo` all reduce to `tokyo`;
`コーポレーション` romanises to `kooporeeshon` and folds to `koporeshon`,
which matches the macron spelling `Kōporēshon`. Runs are folded repeatedly
because collapsing one pair can expose another (`oouu` → `ou` → `o`).

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `text` | `string` |

#### Returns

`string`

***

### transliterateKanaHangul()

```ts
function transliterateKanaHangul(text): string;
```

Defined in: [preprocessing/romanization.ts:647](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/preprocessing/romanization.ts#L647)

Transliterate kana and Hangul to lowercase Latin while preserving the rest.

Hanzi is left for the pinyin table; Latin accented letters lose their marks
unless the text carries kana (whose voiced marks are semantic and must
survive). This is the shared script bridge used by the phonetic scorer and
by the `cjk_romanize` blocking transform.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `text` | `string` |

#### Returns

`string`

***

### transliterateKanaHangulFolded()

```ts
function transliterateKanaHangulFolded(text, folds): string;
```

Defined in: [preprocessing/romanization.ts:685](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/preprocessing/romanization.ts#L685)

Transliterate kana/Hangul and fold Latin spellings into the same canonical
key.

Korean surname and given-name variants (`Kim` → `gim`, `Young-hee` →
`yeong hui`) are rewritten on the *source* text before transliteration, so
only ASCII tokens the user actually wrote are touched: romanised Hangul
syllables like `cheong` (청) must stay `cheong`, not be rewritten to `jeong`
by the 정 spelling rule, and Japanese `ko` must not become the Korean 고 `go`.
Japanese long vowels are folded before and after romanisation for the same
reason: macrons on Latin input and `ー`/`ou` runs in kana output both have to
reach `tokyo`.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `text` | `string` |
| `folds` | [`TransliterationFolds`](#transliterationfolds) |

#### Returns

`string`

***

### cjkRomanizeKey()

```ts
function cjkRomanizeKey(text): string;
```

Defined in: [preprocessing/romanization.ts:703](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/preprocessing/romanization.ts#L703)

Compact blocking key for Japanese/Korean script variants.

The phonetic scorer compares two values; blocking needs one string that is
identical across scripts and spacing conventions. This folds case, fullwidth
forms, Traditional Chinese, kana and Hangul, canonicalises Korean surname
spellings and Japanese long vowels, and drops every separator so
`Minato Denki`, `ミナトデンキ` and `MinatoDenki` produce `minatodenki`.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `text` | `string` |

#### Returns

`string`

***

### resolveEntityStore()

```ts
function resolveEntityStore(options?, defaults): Promise<StorageResolution>;
```

Defined in: [storage/storage-registry.ts:126](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/storage/storage-registry.ts#L126)

Resolve an entity store according to host options and runtime defaults.

Precedence:
1. An injected `store` is returned as-is.
2. An injected `provider` is selected when no backend is named.
3. `'auto'` maps to the runtime's `autoBackend`.
4. Named backends are looked up in the effective registry.

Unknown names fail fast with a ConfigurationError (a typo must not silently
discard durability). Creation failures fall back to memory when
`fallbackToMemory` is not false, and the resolution always reports
`degraded: true` and `persistent: false` in that case.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `options?` | [`ResolveStorageOptions`](#resolvestorageoptions) |
| `defaults` | [`StorageResolverDefaults`](#storageresolverdefaults) |

#### Returns

`Promise`\<[`StorageResolution`](#storageresolution)\>

***

### checkMemory()

```ts
function checkMemory(config?): MemorySnapshot;
```

Defined in: [utils/memory-guard.ts:34](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/utils/memory-guard.ts#L34)

Check current memory usage against configured thresholds.

Returns a snapshot with `warned: true` if the warn threshold is exceeded.
Does NOT throw — callers decide how to handle the warning (e.g., log, trigger GC).

Uses `process.memoryUsage()` which is available in Node.js.
In browser/non-Node environments, returns a stub with heapUsed=0.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `config?` | [`MemoryGuardConfig`](#memoryguardconfig) |

#### Returns

[`MemorySnapshot`](#memorysnapshot)

***

### isMemoryHigh()

```ts
function isMemoryHigh(config?): boolean;
```

Defined in: [utils/memory-guard.ts:69](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/utils/memory-guard.ts#L69)

Check if the current memory usage is below the warn threshold.
Convenience method for conditional logging.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `config?` | [`MemoryGuardConfig`](#memoryguardconfig) |

#### Returns

`boolean`

***

### estimateBlockingMemory()

```ts
function estimateBlockingMemory(
   _recordCount, 
   estimatedPairs, 
   comparisonsPerPair?
): number;
```

Defined in: [utils/memory-guard.ts:77](https://github.com/AgentiX-E/entity-resolver/blob/30a5cf710f8e3d9ca96f3720d41f179c11d667f3/packages/entity-resolver/src/utils/memory-guard.ts#L77)

Estimate the number of candidate pairs from record count and block sizes.
Used to predict memory requirements before running blocking.

#### Parameters

| Parameter | Type | Default value |
| ------ | ------ | ------ |
| `_recordCount` | `number` | `undefined` |
| `estimatedPairs` | `number` | `undefined` |
| `comparisonsPerPair?` | `number` | `3` |

#### Returns

`number`
