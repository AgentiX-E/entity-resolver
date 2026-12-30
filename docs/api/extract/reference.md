## Classes

### PatternRegistry

Defined in: [extract/pattern/pattern-registry.ts:54](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/pattern/pattern-registry.ts#L54)

PatternRegistry — Central registry for field-type → matcher mappings.

Each field type (e.g. 'email', 'phone', 'date') maps to one PatternMatcher.
The registry supports registration, query, and batch extraction against all
registered types.

#### Constructors

##### Constructor

```ts
new PatternRegistry(): PatternRegistry;
```

###### Returns

[`PatternRegistry`](#patternregistry)

#### Accessors

##### size

###### Get Signature

```ts
get size(): number;
```

Defined in: [extract/pattern/pattern-registry.ts:128](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/pattern/pattern-registry.ts#L128)

Number of registered matchers.

###### Returns

`number`

#### Methods

##### register()

```ts
register(
   fieldType, 
   matcher, 
   priority?
): void;
```

Defined in: [extract/pattern/pattern-registry.ts:61](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/pattern/pattern-registry.ts#L61)

Register a pattern matcher for a field type.
Higher priority matchers are tried first during ambiguous extractions.

###### Parameters

| Parameter | Type | Default value |
| ------ | ------ | ------ |
| `fieldType` | `string` | `undefined` |
| `matcher` | [`PatternMatcher`](#patternmatcher) | `undefined` |
| `priority?` | `number` | `0` |

###### Returns

`void`

##### has()

```ts
has(fieldType): boolean;
```

Defined in: [extract/pattern/pattern-registry.ts:75](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/pattern/pattern-registry.ts#L75)

Check whether a matcher is registered for the given field type.

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `fieldType` | `string` |

###### Returns

`boolean`

##### get()

```ts
get(fieldType): PatternMatcher | undefined;
```

Defined in: [extract/pattern/pattern-registry.ts:82](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/pattern/pattern-registry.ts#L82)

Get the registered matcher for a field type, or undefined.

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `fieldType` | `string` |

###### Returns

[`PatternMatcher`](#patternmatcher) \| `undefined`

##### extract()

```ts
extract(fieldType, text): PatternMatch | null;
```

Defined in: [extract/pattern/pattern-registry.ts:90](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/pattern/pattern-registry.ts#L90)

Attempt to extract a value from text using the registered matcher.
Returns the best match (highest confidence) or null if no match.

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `fieldType` | `string` |
| `text` | `string` |

###### Returns

[`PatternMatch`](#patternmatch) \| `null`

##### extractAll()

```ts
extractAll(text): Map<string, PatternMatch>;
```

Defined in: [extract/pattern/pattern-registry.ts:107](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/pattern/pattern-registry.ts#L107)

Extract values for all registered field types from the given text.
Returns a map of fieldType → best match.

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `text` | `string` |

###### Returns

`Map`\<`string`, [`PatternMatch`](#patternmatch)\>

##### getRegisteredTypes()

```ts
getRegisteredTypes(): string[];
```

Defined in: [extract/pattern/pattern-registry.ts:121](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/pattern/pattern-registry.ts#L121)

List all registered field types.

###### Returns

`string`[]

##### clear()

```ts
clear(): void;
```

Defined in: [extract/pattern/pattern-registry.ts:135](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/pattern/pattern-registry.ts#L135)

Remove all registered matchers (useful for testing).

###### Returns

`void`

***

### LLMProviderError

Defined in: [llm/providers.ts:138](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/llm/providers.ts#L138)

Thrown for transport and protocol failures.

#### Extends

- `Error`

#### Constructors

##### Constructor

```ts
new LLMProviderError(
   message, 
   status?, 
   retryable?, 
   retryAfterMs?
): LLMProviderError;
```

Defined in: [llm/providers.ts:144](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/llm/providers.ts#L144)

###### Parameters

| Parameter | Type | Default value |
| ------ | ------ | ------ |
| `message` | `string` | `undefined` |
| `status?` | `number` | `0` |
| `retryable?` | `boolean` | `false` |
| `retryAfterMs?` | `number` | `undefined` |

###### Returns

[`LLMProviderError`](#llmprovidererror)

###### Overrides

`Error.constructor`

#### Properties

##### status

```ts
readonly status: number;
```

Defined in: [llm/providers.ts:139](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/llm/providers.ts#L139)

##### retryable

```ts
readonly retryable: boolean;
```

Defined in: [llm/providers.ts:140](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/llm/providers.ts#L140)

##### retryAfterMs?

```ts
readonly retryAfterMs?: number;
```

Defined in: [llm/providers.ts:142](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/llm/providers.ts#L142)

Server-requested wait before the next attempt, when the response named one.

## Interfaces

### IntentDefinition

Defined in: [extract/context/intent-context.ts:26](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/context/intent-context.ts#L26)

A single intent definition.

#### Properties

##### name

```ts
name: string;
```

Defined in: [extract/context/intent-context.ts:28](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/context/intent-context.ts#L28)

Intent name (e.g. "alarm", "reminder", "schedule")

##### fields

```ts
fields: IntentField[];
```

Defined in: [extract/context/intent-context.ts:30](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/context/intent-context.ts#L30)

Fields relevant to this intent, in priority order

##### synonyms?

```ts
synonyms?: string[];
```

Defined in: [extract/context/intent-context.ts:32](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/context/intent-context.ts#L32)

Synonyms for this intent (used for fuzzy matching)

##### defaults?

```ts
defaults?: Record<string, unknown>;
```

Defined in: [extract/context/intent-context.ts:34](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/context/intent-context.ts#L34)

Default field values when not found in text

***

### IntentField

Defined in: [extract/context/intent-context.ts:37](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/context/intent-context.ts#L37)

#### Properties

##### name

```ts
name: string;
```

Defined in: [extract/context/intent-context.ts:39](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/context/intent-context.ts#L39)

Field name (matches schema field name)

##### type

```ts
type: string;
```

Defined in: [extract/context/intent-context.ts:41](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/context/intent-context.ts#L41)

Expected type hint

##### boost

```ts
boost: number;
```

Defined in: [extract/context/intent-context.ts:43](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/context/intent-context.ts#L43)

Confidence boost [0, 1] applied to pattern matches

##### required?

```ts
required?: boolean;
```

Defined in: [extract/context/intent-context.ts:45](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/context/intent-context.ts#L45)

Is this field required for the intent to be valid?

##### synonyms?

```ts
synonyms?: string[];
```

Defined in: [extract/context/intent-context.ts:47](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/context/intent-context.ts#L47)

Synonyms for field name (e.g. "time" ↔ "when", "at")

##### description?

```ts
description?: string;
```

Defined in: [extract/context/intent-context.ts:49](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/context/intent-context.ts#L49)

Field description for LLM-enabled extraction (I16)

***

### IntentContextResult

Defined in: [extract/context/intent-context.ts:55](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/context/intent-context.ts#L55)

Result of applying intent context to extraction.

#### Properties

##### intentName

```ts
intentName: string;
```

Defined in: [extract/context/intent-context.ts:57](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/context/intent-context.ts#L57)

Intent name that was matched

##### prioritizedFields

```ts
prioritizedFields: FieldDescriptor[];
```

Defined in: [extract/context/intent-context.ts:59](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/context/intent-context.ts#L59)

Fields sorted by intent priority

##### boosts

```ts
boosts: Record<string, number>;
```

Defined in: [extract/context/intent-context.ts:61](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/context/intent-context.ts#L61)

Confidence boost per field name

##### defaults

```ts
defaults: Record<string, unknown>;
```

Defined in: [extract/context/intent-context.ts:63](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/context/intent-context.ts#L63)

Default values per field name

##### requiredFields

```ts
requiredFields: string[];
```

Defined in: [extract/context/intent-context.ts:65](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/context/intent-context.ts#L65)

Required fields that must be present

***

### ExtractionContext

Defined in: [extract/context/slot-inheritance.ts:29](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/context/slot-inheritance.ts#L29)

Previous turn's extraction context.

#### Properties

##### values

```ts
values: Record<string, unknown>;
```

Defined in: [extract/context/slot-inheritance.ts:31](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/context/slot-inheritance.ts#L31)

Extracted values from the previous turn

##### confidence

```ts
confidence: Record<string, number>;
```

Defined in: [extract/context/slot-inheritance.ts:33](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/context/slot-inheritance.ts#L33)

Confidence scores from the previous turn

##### provenance

```ts
provenance: Record<string, "pattern" | "onnx" | "llm">;
```

Defined in: [extract/context/slot-inheritance.ts:35](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/context/slot-inheritance.ts#L35)

Provenance per field

##### intentName?

```ts
intentName?: string;
```

Defined in: [extract/context/slot-inheritance.ts:37](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/context/slot-inheritance.ts#L37)

The intent from the previous turn (optional)

##### normalizedText?

```ts
normalizedText?: string;
```

Defined in: [extract/context/slot-inheritance.ts:39](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/context/slot-inheritance.ts#L39)

Normalized text from previous turn (optional)

***

### InheritResult

Defined in: [extract/context/slot-inheritance.ts:114](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/context/slot-inheritance.ts#L114)

#### Properties

##### values

```ts
values: Record<string, unknown>;
```

Defined in: [extract/context/slot-inheritance.ts:116](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/context/slot-inheritance.ts#L116)

Merged values (previous + new, with conflicts resolved)

##### inheritedFields

```ts
inheritedFields: string[];
```

Defined in: [extract/context/slot-inheritance.ts:118](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/context/slot-inheritance.ts#L118)

Which fields came from inheritance (not new extraction)

##### modifiedFields

```ts
modifiedFields: string[];
```

Defined in: [extract/context/slot-inheritance.ts:120](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/context/slot-inheritance.ts#L120)

Which fields were modified by this turn

##### canceled

```ts
canceled: boolean;
```

Defined in: [extract/context/slot-inheritance.ts:122](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/context/slot-inheritance.ts#L122)

Whether the user canceled the action

***

### BatchProviderOptions

Defined in: [extract/document/batching.ts:30](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/document/batching.ts#L30)

#### Properties

##### provider

```ts
readonly provider: LLMProvider;
```

Defined in: [extract/document/batching.ts:32](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/document/batching.ts#L32)

The provider that actually answers.

##### maxBatch?

```ts
readonly maxBatch?: number;
```

Defined in: [extract/document/batching.ts:34](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/document/batching.ts#L34)

Documents merged into one call. Default 4; below 2 the decorator is inert.

##### flushMs?

```ts
readonly flushMs?: number;
```

Defined in: [extract/document/batching.ts:40](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/document/batching.ts#L40)

How long a partial batch waits for company, in milliseconds. Default 0 —
enough to collect the requests a `Promise.all` files in the same tick, and no
longer than a caller would notice.

***

### BatchingProvider

Defined in: [extract/document/batching.ts:43](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/document/batching.ts#L43)

#### Extends

- [`LLMProvider`](#llmprovider)

#### Properties

##### pending

```ts
readonly pending: number;
```

Defined in: [extract/document/batching.ts:45](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/document/batching.ts#L45)

Requests waiting for a batch to form.

##### id

```ts
readonly id: string;
```

Defined in: [llm/providers.ts:112](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/llm/providers.ts#L112)

Stable identifier used in provenance and reports.

###### Inherited from

[`LLMProvider`](#llmprovider).[`id`](#id-3)

##### model

```ts
readonly model: string;
```

Defined in: [llm/providers.ts:113](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/llm/providers.ts#L113)

###### Inherited from

[`LLMProvider`](#llmprovider).[`model`](#model-4)

#### Methods

##### complete()

```ts
complete(request): Promise<LLMResponse>;
```

Defined in: [llm/providers.ts:114](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/llm/providers.ts#L114)

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `request` | [`LLMRequest`](#llmrequest) |

###### Returns

`Promise`\<[`LLMResponse`](#llmresponse)\>

###### Inherited from

[`LLMProvider`](#llmprovider).[`complete`](#complete-1)

***

### Candidate

Defined in: [extract/document/candidates.ts:28](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/document/candidates.ts#L28)

#### Properties

##### value

```ts
readonly value: string;
```

Defined in: [extract/document/candidates.ts:29](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/document/candidates.ts#L29)

##### raw

```ts
readonly raw: string;
```

Defined in: [extract/document/candidates.ts:30](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/document/candidates.ts#L30)

##### charStart

```ts
readonly charStart: number;
```

Defined in: [extract/document/candidates.ts:31](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/document/candidates.ts#L31)

##### charEnd

```ts
readonly charEnd: number;
```

Defined in: [extract/document/candidates.ts:32](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/document/candidates.ts#L32)

##### confidence

```ts
readonly confidence: number;
```

Defined in: [extract/document/candidates.ts:33](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/document/candidates.ts#L33)

##### extractor

```ts
readonly extractor: string;
```

Defined in: [extract/document/candidates.ts:34](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/document/candidates.ts#L34)

##### evidence

```ts
readonly evidence: string;
```

Defined in: [extract/document/candidates.ts:35](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/document/candidates.ts#L35)

##### fallback?

```ts
readonly fallback?: true;
```

Defined in: [extract/document/candidates.ts:41](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/document/candidates.ts#L41)

True for a value that is only an inference, such as an organization read
from an email domain. The finalizer uses it only when no other candidate
or model answer names the field.

***

### PageInput

Defined in: [extract/document/chunker.ts:20](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/document/chunker.ts#L20)

#### Properties

##### page

```ts
readonly page: number;
```

Defined in: [extract/document/chunker.ts:21](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/document/chunker.ts#L21)

##### width

```ts
readonly width: number;
```

Defined in: [extract/document/chunker.ts:22](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/document/chunker.ts#L22)

##### height

```ts
readonly height: number;
```

Defined in: [extract/document/chunker.ts:23](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/document/chunker.ts#L23)

##### items

```ts
readonly items: readonly TextItem[];
```

Defined in: [extract/document/chunker.ts:24](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/document/chunker.ts#L24)

***

### ChunkOptions

Defined in: [extract/document/chunker.ts:27](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/document/chunker.ts#L27)

#### Properties

##### maxChars?

```ts
readonly maxChars?: number;
```

Defined in: [extract/document/chunker.ts:29](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/document/chunker.ts#L29)

Maximum characters per chunk. Default 1200.

##### overlapChars?

```ts
readonly overlapChars?: number;
```

Defined in: [extract/document/chunker.ts:31](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/document/chunker.ts#L31)

Characters repeated from the previous chunk. Default 120.

##### minChars?

```ts
readonly minChars?: number;
```

Defined in: [extract/document/chunker.ts:33](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/document/chunker.ts#L33)

Minimum characters per chunk (except the tail). Default 40.

***

### FieldScore

Defined in: [extract/document/evaluate.ts:24](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/document/evaluate.ts#L24)

#### Properties

##### field

```ts
readonly field: string;
```

Defined in: [extract/document/evaluate.ts:25](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/document/evaluate.ts#L25)

##### tp

```ts
readonly tp: number;
```

Defined in: [extract/document/evaluate.ts:26](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/document/evaluate.ts#L26)

##### fp

```ts
readonly fp: number;
```

Defined in: [extract/document/evaluate.ts:27](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/document/evaluate.ts#L27)

##### fn

```ts
readonly fn: number;
```

Defined in: [extract/document/evaluate.ts:28](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/document/evaluate.ts#L28)

##### precision

```ts
readonly precision: number;
```

Defined in: [extract/document/evaluate.ts:29](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/document/evaluate.ts#L29)

##### recall

```ts
readonly recall: number;
```

Defined in: [extract/document/evaluate.ts:30](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/document/evaluate.ts#L30)

##### f1

```ts
readonly f1: number;
```

Defined in: [extract/document/evaluate.ts:31](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/document/evaluate.ts#L31)

***

### ScoreSummary

Defined in: [extract/document/evaluate.ts:34](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/document/evaluate.ts#L34)

#### Properties

##### perField

```ts
readonly perField: readonly FieldScore[];
```

Defined in: [extract/document/evaluate.ts:35](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/document/evaluate.ts#L35)

##### macroF1

```ts
readonly macroF1: number;
```

Defined in: [extract/document/evaluate.ts:36](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/document/evaluate.ts#L36)

##### microF1

```ts
readonly microF1: number;
```

Defined in: [extract/document/evaluate.ts:37](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/document/evaluate.ts#L37)

##### microPrecision

```ts
readonly microPrecision: number;
```

Defined in: [extract/document/evaluate.ts:38](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/document/evaluate.ts#L38)

##### microRecall

```ts
readonly microRecall: number;
```

Defined in: [extract/document/evaluate.ts:39](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/document/evaluate.ts#L39)

##### documents

```ts
readonly documents: number;
```

Defined in: [extract/document/evaluate.ts:40](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/document/evaluate.ts#L40)

***

### ExtractionCalibrationPoint

Defined in: [extract/document/evaluate.ts:178](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/document/evaluate.ts#L178)

#### Properties

##### confidence

```ts
readonly confidence: number;
```

Defined in: [extract/document/evaluate.ts:179](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/document/evaluate.ts#L179)

##### correct

```ts
readonly correct: boolean;
```

Defined in: [extract/document/evaluate.ts:180](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/document/evaluate.ts#L180)

***

### DocumentExtractOptions

Defined in: [extract/document/extract-document.ts:81](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/document/extract-document.ts#L81)

#### Properties

##### fields

```ts
readonly fields: readonly FieldSpec[];
```

Defined in: [extract/document/extract-document.ts:82](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/document/extract-document.ts#L82)

##### provider?

```ts
readonly provider?: LLMProvider;
```

Defined in: [extract/document/extract-document.ts:84](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/document/extract-document.ts#L84)

Omit to run in deterministic-only mode (no network, no tokens).

##### chunking?

```ts
readonly chunking?: ChunkOptions;
```

Defined in: [extract/document/extract-document.ts:85](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/document/extract-document.ts#L85)

##### maxLlmChunks?

```ts
readonly maxLlmChunks?: number;
```

Defined in: [extract/document/extract-document.ts:87](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/document/extract-document.ts#L87)

Maximum chunks sent to the model per document. Default 3.

##### maxLlmChars?

```ts
readonly maxLlmChars?: number;
```

Defined in: [extract/document/extract-document.ts:89](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/document/extract-document.ts#L89)

Maximum total characters sent to the model per document. Default 6000.

##### promptStyle?

```ts
readonly promptStyle?: PromptStyle;
```

Defined in: [extract/document/extract-document.ts:105](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/document/extract-document.ts#L105)

How the field contract is rendered into the request.

- `explicit` puts the task, the shape and the field list in the user turn,
  after a system turn of rules.
- `compact` puts the rules, the shape and the field list in the system turn
  and leaves the user turn holding nothing but the text.

`compact` is smaller and, more importantly, identical for every document in
a run. That makes it a cacheable prefix: a provider that bills cached input
at a fraction of the rate charges for the contract once per run instead of
once per document, which is the difference between 600 prompt tokens per
document and a few hundredths of a cent. Measured on the 24-document corpus:
see BENCHMARKS.md.

##### askEvidence?

```ts
readonly askEvidence?: boolean;
```

Defined in: [extract/document/extract-document.ts:120](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/document/extract-document.ts#L120)

Ask the model to quote the text each value came from. Default true.

A quote is the strongest provenance the verifier has: it says *where* the
value came from, so a value that also occurs somewhere unrelated — in an
instruction, in a letterhead, in a footer — can still be traced to the
sentence that means it. It is also billed as completion tokens on every
document, and it is the largest part of a short answer.

Turning it off keeps the verifier's other half: a value that occurs
verbatim in the document is accepted at a confidence discounted to the
located weight, and one that does not occur anywhere is still rejected.
That is a measured trade, not a free saving — see BENCHMARKS.md.

##### askAllFields?

```ts
readonly askAllFields?: boolean;
```

Defined in: [extract/document/extract-document.ts:132](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/document/extract-document.ts#L132)

Ask the model about every field, not only the ones the candidate layer
could not answer. Default false.

The default is cheaper in raw tokens and more expensive in billing: the
field block is the first thing that differs between documents, and a prefix
that differs is a prefix that stops being cached. Sending the whole contract
every time costs a few hundred more tokens per document on a labelled
document and makes the system turn byte-identical for the whole run, which
is the only shape a provider can cache from the first document onward.

##### askResolvedFields?

```ts
readonly askResolvedFields?: boolean;
```

Defined in: [extract/document/extract-document.ts:150](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/document/extract-document.ts#L150)

Ask the model about fields the candidate layer already resolved.

Default true. The shipped rule is narrower than the flag's name suggests,
and the code is what it is: a field whose best pattern candidate is
confident (≥0.9) and unambiguous — one hit, or a single-valued field — is
answered from the candidate layer without a model turn, whatever this flag
says. That is why the pipeline is cheap on labelled documents, and it is
the configuration every published number was measured with.

Passing false adds one thing: an email address is settled by its pattern
even when several were found, because the pattern is anchored on `@` and
its normalizer rejects what it cannot parse, so a second hit is a second
address rather than a lookalike. A field whose pattern over-matches stays
with the model either way: an invoice total parses as a phone number, and
the model's veto is what keeps it out of `phone`.

##### minConfidence?

```ts
readonly minConfidence?: number;
```

Defined in: [extract/document/extract-document.ts:152](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/document/extract-document.ts#L152)

Fields below this confidence are reported as abstained. Default 0.5.

##### reaskOnInvalid?

```ts
readonly reaskOnInvalid?: boolean;
```

Defined in: [extract/document/extract-document.ts:154](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/document/extract-document.ts#L154)

One corrective retry when the payload fails schema validation. Default true.

##### schemaVersion?

```ts
readonly schemaVersion?: string;
```

Defined in: [extract/document/extract-document.ts:155](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/document/extract-document.ts#L155)

##### embeddingProvider?

```ts
readonly embeddingProvider?: EmbeddingProvider;
```

Defined in: [extract/document/extract-document.ts:157](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/document/extract-document.ts#L157)

Optional chunk ranking signal. Falls back to lexical scoring.

##### pricing?

```ts
readonly pricing?: Pricing;
```

Defined in: [extract/document/extract-document.ts:159](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/document/extract-document.ts#L159)

Cost table used for reporting; defaults to zero.

##### maxTokensPerCall?

```ts
readonly maxTokensPerCall?: number;
```

Defined in: [extract/document/extract-document.ts:169](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/document/extract-document.ts#L169)

Completion cap per call, in tokens.

Defaults to a cap sized to the schema: a six-field document answer with
evidence spans does not fit in the provider's 800-token default, and a
truncated reply is a lost document. Observed on the reasoning model: the
JSON was cut mid-object at 285 characters and every field in it was
reported as a schema violation.

##### defaultCountry?

```ts
readonly defaultCountry?: string;
```

Defined in: [extract/document/extract-document.ts:179](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/document/extract-document.ts#L179)

ISO 3166-1 alpha-2 region assumed for phone numbers written without a
country code.

Omitted by default: `0161 555 0134` is a Manchester number and
`0512 6688 7712` is a Suzhou one, and a normalizer that guesses from the
shape turns one of them into the wrong country. A caller that knows its
corpus can supply the region and receive E.164 for national numbers too.

##### scope?

```ts
readonly scope?: false | ScopeOptions;
```

Defined in: [extract/document/extract-document.ts:203](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/document/extract-document.ts#L203)

Drop values a document assigns to someone other than its subject.

Default `{}` — on. A letter names the sender and the recipient, a manifest
names the shipper and the consignee, an invoice names the company and its
bank; all of those strings occur verbatim, so grounding accepts them and a
field comes back with two answers, one of which is the other party. The
rule the corpus labels is in the field descriptions already, and the model
still returns both, so the decision is made where it can be made
deterministically: on the role label that opens the line — see
`scope.ts`.

It is a removal rule only. A value on a counterparty line is dropped when
the same field has a value from elsewhere, so a document whose only
address sits after `To:` keeps it, and a value that shares a mail domain
with the sender's is kept as the same party's second address. Measured by
replaying recorded answers: three false positives removed on the tuned
corpus and five on the held-out one, with no true positive removed — see
BENCHMARKS.md.

Pass `false` to disable, or `{ dropInternal: true }` to also remove the
workflow roles of an invoice (`开票人`, `复核`).

##### onModelResponse?

```ts
readonly onModelResponse?: (event) => void;
```

Defined in: [extract/document/extract-document.ts:211](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/document/extract-document.ts#L211)

Observer for every model reply, verbatim.

Diagnostics only: a caller that has to explain why a field came back empty
needs the reply itself, not a summary of it. The benchmark records these so
a failing run can be read from its artifact.

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `event` | [`ModelResponseEvent`](#modelresponseevent) |

###### Returns

`void`

***

### ModelResponseEvent

Defined in: [extract/document/extract-document.ts:215](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/document/extract-document.ts#L215)

One model reply, as received.

#### Properties

##### call

```ts
readonly call: number;
```

Defined in: [extract/document/extract-document.ts:217](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/document/extract-document.ts#L217)

1-based call number within the document.

##### chunkIndex

```ts
readonly chunkIndex: number;
```

Defined in: [extract/document/extract-document.ts:219](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/document/extract-document.ts#L219)

Index of the chunk the call was built from.

##### content

```ts
readonly content: string;
```

Defined in: [extract/document/extract-document.ts:221](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/document/extract-document.ts#L221)

Raw assistant content (JSON as the model wrote it).

##### promptTokens

```ts
readonly promptTokens: number;
```

Defined in: [extract/document/extract-document.ts:222](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/document/extract-document.ts#L222)

##### completionTokens

```ts
readonly completionTokens: number;
```

Defined in: [extract/document/extract-document.ts:223](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/document/extract-document.ts#L223)

##### finishReason?

```ts
readonly finishReason?: string;
```

Defined in: [extract/document/extract-document.ts:225](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/document/extract-document.ts#L225)

Provider stop reason, when it reports one (`stop`, `length`, …).

***

### Alignment

Defined in: [extract/document/grounding.ts:21](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/document/grounding.ts#L21)

#### Properties

##### status

```ts
readonly status: AlignmentStatus;
```

Defined in: [extract/document/grounding.ts:22](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/document/grounding.ts#L22)

##### charStart

```ts
readonly charStart: number;
```

Defined in: [extract/document/grounding.ts:23](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/document/grounding.ts#L23)

##### charEnd

```ts
readonly charEnd: number;
```

Defined in: [extract/document/grounding.ts:24](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/document/grounding.ts#L24)

***

### NormalizedPhone

Defined in: [extract/document/normalize.ts:25](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/document/normalize.ts#L25)

#### Properties

##### e164

```ts
readonly e164: string | null;
```

Defined in: [extract/document/normalize.ts:27](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/document/normalize.ts#L27)

E.164 form when the country is stated or unmistakable, otherwise null.

##### digits

```ts
readonly digits: string;
```

Defined in: [extract/document/normalize.ts:28](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/document/normalize.ts#L28)

##### extension

```ts
readonly extension: string | null;
```

Defined in: [extract/document/normalize.ts:29](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/document/normalize.ts#L29)

##### kind

```ts
readonly kind: PhoneKind;
```

Defined in: [extract/document/normalize.ts:30](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/document/normalize.ts#L30)

***

### ReadingOrderOptions

Defined in: [extract/document/reading-order.ts:20](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/document/reading-order.ts#L20)

#### Properties

##### minGapRatio?

```ts
readonly minGapRatio?: number;
```

Defined in: [extract/document/reading-order.ts:25](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/document/reading-order.ts#L25)

Minimum gutter width as a fraction of the region's width (for vertical
cuts) or height (for horizontal cuts). Default 0.02.

##### lineOverlapRatio?

```ts
readonly lineOverlapRatio?: number;
```

Defined in: [extract/document/reading-order.ts:30](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/document/reading-order.ts#L30)

Minimum vertical overlap (fraction of the shorter item) for two items to
be considered part of the same line. Default 0.5.

***

### ValidationIssue

Defined in: [extract/document/schema.ts:18](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/document/schema.ts#L18)

#### Properties

##### path

```ts
readonly path: string;
```

Defined in: [extract/document/schema.ts:19](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/document/schema.ts#L19)

##### message

```ts
readonly message: string;
```

Defined in: [extract/document/schema.ts:20](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/document/schema.ts#L20)

***

### ValidationResult

Defined in: [extract/document/schema.ts:23](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/document/schema.ts#L23)

#### Properties

##### valid

```ts
readonly valid: boolean;
```

Defined in: [extract/document/schema.ts:24](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/document/schema.ts#L24)

##### issues

```ts
readonly issues: readonly ValidationIssue[];
```

Defined in: [extract/document/schema.ts:25](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/document/schema.ts#L25)

***

### PayloadField

Defined in: [extract/document/schema.ts:29](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/document/schema.ts#L29)

One accepted field entry parsed from a model response.

#### Properties

##### name

```ts
readonly name: string;
```

Defined in: [extract/document/schema.ts:30](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/document/schema.ts#L30)

##### value

```ts
readonly value: string | number | boolean | readonly string[] | null;
```

Defined in: [extract/document/schema.ts:31](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/document/schema.ts#L31)

##### evidence

```ts
readonly evidence: readonly string[];
```

Defined in: [extract/document/schema.ts:39](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/document/schema.ts#L39)

Verbatim source spans supporting the value.

One span per value is the honest shape for a multi-valued field: two phone
numbers in different sections cannot both appear inside a single quote, and
requiring that made correct answers unverifiable.

##### confidence

```ts
readonly confidence: number | null;
```

Defined in: [extract/document/schema.ts:40](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/document/schema.ts#L40)

***

### BBox

Defined in: [extract/document/types.ts:20](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/document/types.ts#L20)

Axis-aligned bounding box in page coordinates (origin: top-left).

#### Properties

##### x0

```ts
readonly x0: number;
```

Defined in: [extract/document/types.ts:21](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/document/types.ts#L21)

##### y0

```ts
readonly y0: number;
```

Defined in: [extract/document/types.ts:22](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/document/types.ts#L22)

##### x1

```ts
readonly x1: number;
```

Defined in: [extract/document/types.ts:23](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/document/types.ts#L23)

##### y1

```ts
readonly y1: number;
```

Defined in: [extract/document/types.ts:24](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/document/types.ts#L24)

***

### TextItem

Defined in: [extract/document/types.ts:28](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/document/types.ts#L28)

A single positioned text run produced by a parser or OCR engine.

#### Properties

##### text

```ts
readonly text: string;
```

Defined in: [extract/document/types.ts:29](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/document/types.ts#L29)

##### bbox

```ts
readonly bbox: BBox;
```

Defined in: [extract/document/types.ts:30](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/document/types.ts#L30)

***

### Page

Defined in: [extract/document/types.ts:34](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/document/types.ts#L34)

One page of a parsed document. Plain text inputs use a synthetic page.

#### Properties

##### page

```ts
readonly page: number;
```

Defined in: [extract/document/types.ts:35](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/document/types.ts#L35)

##### width

```ts
readonly width: number;
```

Defined in: [extract/document/types.ts:36](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/document/types.ts#L36)

##### height

```ts
readonly height: number;
```

Defined in: [extract/document/types.ts:37](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/document/types.ts#L37)

##### items

```ts
readonly items: readonly TextItem[];
```

Defined in: [extract/document/types.ts:38](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/document/types.ts#L38)

***

### TextBlock

Defined in: [extract/document/types.ts:42](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/document/types.ts#L42)

A layout block in reading order, with global character offsets.

#### Properties

##### id

```ts
readonly id: string;
```

Defined in: [extract/document/types.ts:43](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/document/types.ts#L43)

##### page

```ts
readonly page: number;
```

Defined in: [extract/document/types.ts:44](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/document/types.ts#L44)

##### text

```ts
readonly text: string;
```

Defined in: [extract/document/types.ts:45](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/document/types.ts#L45)

##### charStart

```ts
readonly charStart: number;
```

Defined in: [extract/document/types.ts:46](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/document/types.ts#L46)

##### charEnd

```ts
readonly charEnd: number;
```

Defined in: [extract/document/types.ts:47](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/document/types.ts#L47)

##### order

```ts
readonly order: number;
```

Defined in: [extract/document/types.ts:48](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/document/types.ts#L48)

***

### DocumentIR

Defined in: [extract/document/types.ts:52](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/document/types.ts#L52)

Format-neutral intermediate representation of a document.

#### Properties

##### text

```ts
readonly text: string;
```

Defined in: [extract/document/types.ts:54](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/document/types.ts#L54)

Concatenated document text. All block/chunk offsets index into this.

##### pages

```ts
readonly pages: readonly Page[];
```

Defined in: [extract/document/types.ts:55](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/document/types.ts#L55)

##### blocks

```ts
readonly blocks: readonly TextBlock[];
```

Defined in: [extract/document/types.ts:56](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/document/types.ts#L56)

##### source

```ts
readonly source: "plain" | "pages" | "pdf";
```

Defined in: [extract/document/types.ts:57](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/document/types.ts#L57)

***

### Chunk

Defined in: [extract/document/types.ts:61](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/document/types.ts#L61)

A contiguous window over [DocumentIR.text](#text-2).

#### Properties

##### id

```ts
readonly id: string;
```

Defined in: [extract/document/types.ts:62](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/document/types.ts#L62)

##### text

```ts
readonly text: string;
```

Defined in: [extract/document/types.ts:63](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/document/types.ts#L63)

##### charStart

```ts
readonly charStart: number;
```

Defined in: [extract/document/types.ts:64](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/document/types.ts#L64)

##### charEnd

```ts
readonly charEnd: number;
```

Defined in: [extract/document/types.ts:65](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/document/types.ts#L65)

##### page

```ts
readonly page: number | null;
```

Defined in: [extract/document/types.ts:67](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/document/types.ts#L67)

Page number the chunk starts on, or null when unknown.

***

### FieldSpec

Defined in: [extract/document/types.ts:71](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/document/types.ts#L71)

Declarative description of one field to extract.

#### Properties

##### name

```ts
readonly name: string;
```

Defined in: [extract/document/types.ts:72](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/document/types.ts#L72)

##### type

```ts
readonly type: FieldType;
```

Defined in: [extract/document/types.ts:73](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/document/types.ts#L73)

##### description

```ts
readonly description: string;
```

Defined in: [extract/document/types.ts:75](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/document/types.ts#L75)

Model-facing definition. Be specific: it is the only schema the LLM sees.

##### label?

```ts
readonly label?: string;
```

Defined in: [extract/document/types.ts:77](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/document/types.ts#L77)

Optional short label used in compact prompts to save tokens.

##### required?

```ts
readonly required?: boolean;
```

Defined in: [extract/document/types.ts:78](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/document/types.ts#L78)

##### multi?

```ts
readonly multi?: boolean;
```

Defined in: [extract/document/types.ts:80](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/document/types.ts#L80)

True when several values may legitimately occur (e.g. multiple phones).

##### examples?

```ts
readonly examples?: readonly string[];
```

Defined in: [extract/document/types.ts:81](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/document/types.ts#L81)

##### enumValues?

```ts
readonly enumValues?: readonly string[];
```

Defined in: [extract/document/types.ts:82](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/document/types.ts#L82)

##### threshold?

```ts
readonly threshold?: number;
```

Defined in: [extract/document/types.ts:84](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/document/types.ts#L84)

Minimum accepted confidence before the field is reported as abstained.

***

### Provenance

Defined in: [extract/document/types.ts:88](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/document/types.ts#L88)

Where a value came from, at character granularity.

#### Properties

##### page?

```ts
readonly page?: number;
```

Defined in: [extract/document/types.ts:89](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/document/types.ts#L89)

##### bbox?

```ts
readonly bbox?: BBox;
```

Defined in: [extract/document/types.ts:90](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/document/types.ts#L90)

##### charStart?

```ts
readonly charStart?: number;
```

Defined in: [extract/document/types.ts:91](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/document/types.ts#L91)

##### charEnd?

```ts
readonly charEnd?: number;
```

Defined in: [extract/document/types.ts:92](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/document/types.ts#L92)

##### chunkId?

```ts
readonly chunkId?: string;
```

Defined in: [extract/document/types.ts:93](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/document/types.ts#L93)

***

### FieldResult

Defined in: [extract/document/types.ts:97](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/document/types.ts#L97)

Result for one field.

#### Properties

##### value

```ts
readonly value: unknown;
```

Defined in: [extract/document/types.ts:98](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/document/types.ts#L98)

##### confidence

```ts
readonly confidence: number;
```

Defined in: [extract/document/types.ts:100](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/document/types.ts#L100)

Calibrated confidence in [0, 1].

##### status

```ts
readonly status: FieldStatus;
```

Defined in: [extract/document/types.ts:101](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/document/types.ts#L101)

##### extractor

```ts
readonly extractor: string;
```

Defined in: [extract/document/types.ts:103](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/document/types.ts#L103)

Extractor that produced the accepted value ("pattern:email", "llm", ...).

##### provenance

```ts
readonly provenance: Provenance;
```

Defined in: [extract/document/types.ts:104](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/document/types.ts#L104)

##### schemaVersion

```ts
readonly schemaVersion: string;
```

Defined in: [extract/document/types.ts:105](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/document/types.ts#L105)

##### evidence?

```ts
readonly evidence?: string;
```

Defined in: [extract/document/types.ts:107](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/document/types.ts#L107)

Verbatim source text that supports the value.

##### normalized?

```ts
readonly normalized?: unknown;
```

Defined in: [extract/document/types.ts:109](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/document/types.ts#L109)

Normalized form of the value (phone -> E.164, date -> ISO 8601).

##### missingReason?

```ts
readonly missingReason?: string;
```

Defined in: [extract/document/types.ts:111](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/document/types.ts#L111)

Populated for non-ok statuses. Never used to mask a failure.

***

### CostReport

Defined in: [extract/document/types.ts:115](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/document/types.ts#L115)

Token and cost accounting for one document.

#### Properties

##### calls

```ts
readonly calls: number;
```

Defined in: [extract/document/types.ts:116](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/document/types.ts#L116)

##### promptTokens

```ts
readonly promptTokens: number;
```

Defined in: [extract/document/types.ts:117](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/document/types.ts#L117)

##### completionTokens

```ts
readonly completionTokens: number;
```

Defined in: [extract/document/types.ts:118](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/document/types.ts#L118)

##### totalTokens

```ts
readonly totalTokens: number;
```

Defined in: [extract/document/types.ts:119](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/document/types.ts#L119)

##### cacheHitTokens

```ts
readonly cacheHitTokens: number;
```

Defined in: [extract/document/types.ts:128](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/document/types.ts#L128)

Prompt tokens the provider served from its prefix cache.

The contract is the same for every document in a run, so this is where a
document's prompt mostly goes after the first call. Reported separately
because the two halves are billed at different rates: a total without the
split cannot be priced.

##### cacheMissTokens

```ts
readonly cacheMissTokens: number;
```

Defined in: [extract/document/types.ts:130](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/document/types.ts#L130)

Prompt tokens billed at the full input rate.

##### estimatedUsd

```ts
readonly estimatedUsd: number;
```

Defined in: [extract/document/types.ts:132](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/document/types.ts#L132)

USD estimate from the provider pricing table; 0 for deterministic runs.

***

### DocumentExtractionResult

Defined in: [extract/document/types.ts:136](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/document/types.ts#L136)

Aggregate result of a document extraction.

#### Properties

##### fields

```ts
readonly fields: Readonly<Record<string, FieldResult>>;
```

Defined in: [extract/document/types.ts:137](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/document/types.ts#L137)

##### text

```ts
readonly text: string;
```

Defined in: [extract/document/types.ts:138](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/document/types.ts#L138)

##### schemaVersion

```ts
readonly schemaVersion: string;
```

Defined in: [extract/document/types.ts:139](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/document/types.ts#L139)

##### chunks

```ts
readonly chunks: number;
```

Defined in: [extract/document/types.ts:140](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/document/types.ts#L140)

##### cost

```ts
readonly cost: CostReport;
```

Defined in: [extract/document/types.ts:141](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/document/types.ts#L141)

***

### ExtractionResult

Defined in: [extract/extractor.ts:38](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/extractor.ts#L38)

#### Properties

##### values

```ts
values: Record<string, unknown>;
```

Defined in: [extract/extractor.ts:40](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/extractor.ts#L40)

The extracted field values, keyed by schema field name

##### provenance

```ts
provenance: Record<string, "pattern" | "onnx" | "llm">;
```

Defined in: [extract/extractor.ts:42](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/extractor.ts#L42)

Which layer produced each field

##### confidence

```ts
confidence: Record<string, number>;
```

Defined in: [extract/extractor.ts:44](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/extractor.ts#L44)

Per-field confidence scores [0, 1]

##### normalizedText

```ts
normalizedText: string;
```

Defined in: [extract/extractor.ts:46](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/extractor.ts#L46)

Input text after normalization

***

### FieldDescriptor

Defined in: [extract/extractor.ts:54](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/extractor.ts#L54)

Schema field descriptor �? minimal representation derived from
zod schema introspection. In I13 this is manually constructed;
in I16 it will be auto-derived from actual zod schemas.

#### Properties

##### name

```ts
name: string;
```

Defined in: [extract/extractor.ts:56](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/extractor.ts#L56)

Field name (from schema key)

##### type

```ts
type: string;
```

Defined in: [extract/extractor.ts:58](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/extractor.ts#L58)

Expected type: 'string' | 'number' | 'boolean' | 'date' | 'email' | 'phone' | 'url' | etc.

##### description?

```ts
description?: string;
```

Defined in: [extract/extractor.ts:60](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/extractor.ts#L60)

Human-readable description (from .describe() or field name)

##### required?

```ts
required?: boolean;
```

Defined in: [extract/extractor.ts:62](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/extractor.ts#L62)

Whether this field is required

***

### ExtractOptions

Defined in: [extract/extractor.ts:65](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/extractor.ts#L65)

#### Properties

##### intent?

```ts
intent?: string;
```

Defined in: [extract/extractor.ts:67](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/extractor.ts#L67)

Intent name for intent-enhanced mode (I15)

##### previousResult?

```ts
previousResult?: ExtractionResult;
```

Defined in: [extract/extractor.ts:69](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/extractor.ts#L69)

Previous extraction result for slot inheritance (I15)

##### previousContext?

```ts
previousContext?: ExtractionContext;
```

Defined in: [extract/extractor.ts:71](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/extractor.ts#L71)

Previous context for multi-turn dialog (I15)

##### registry?

```ts
registry?: PatternRegistry;
```

Defined in: [extract/extractor.ts:73](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/extractor.ts#L73)

Custom PatternRegistry �? if not provided, builtins are used

##### enableOnnx?

```ts
enableOnnx?: boolean;
```

Defined in: [extract/extractor.ts:75](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/extractor.ts#L75)

Enable ONNX NER layer (I16)

##### enableLlm?

```ts
enableLlm?: boolean;
```

Defined in: [extract/extractor.ts:77](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/extractor.ts#L77)

Enable LLM fallback (I16)

##### \_onnxInjection?

```ts
_onnxInjection?: Map<string, FieldExtraction>;
```

Defined in: [extract/extractor.ts:83](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/extractor.ts#L83)

**`Internal`**

Inject ONNX extraction results for testing. (I16 �? internal test hook)
Maps field name �? FieldExtraction.

##### \_llmInjection?

```ts
_llmInjection?: Map<string, FieldExtraction>;
```

Defined in: [extract/extractor.ts:89](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/extractor.ts#L89)

**`Internal`**

Inject LLM extraction results for testing. (I16 �? internal test hook)
Maps field name �? FieldExtraction.

***

### LLMExtractOptions

Defined in: [extract/llm/llm-extractor.ts:66](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/llm/llm-extractor.ts#L66)

#### Properties

##### provider?

```ts
readonly provider?: LLMProvider;
```

Defined in: [extract/llm/llm-extractor.ts:68](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/llm/llm-extractor.ts#L68)

Preferred: an explicit provider instance.

##### apiKey?

```ts
readonly apiKey?: string;
```

Defined in: [extract/llm/llm-extractor.ts:70](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/llm/llm-extractor.ts#L70)

Legacy: API key. Defaults to `DEEPSEEK_API_KEY` when no provider is given.

##### apiUrl?

```ts
readonly apiUrl?: string;
```

Defined in: [extract/llm/llm-extractor.ts:72](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/llm/llm-extractor.ts#L72)

Legacy: endpoint. Defaults to the DeepSeek preset.

##### model?

```ts
readonly model?: string;
```

Defined in: [extract/llm/llm-extractor.ts:74](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/llm/llm-extractor.ts#L74)

Legacy: model id. Defaults to `deepseek-chat`.

##### maxRetries?

```ts
readonly maxRetries?: number;
```

Defined in: [extract/llm/llm-extractor.ts:75](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/llm/llm-extractor.ts#L75)

##### pricing?

```ts
readonly pricing?: Pricing;
```

Defined in: [extract/llm/llm-extractor.ts:76](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/llm/llm-extractor.ts#L76)

***

### LLMExtractResult

Defined in: [extract/llm/llm-extractor.ts:79](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/llm/llm-extractor.ts#L79)

#### Properties

##### attempted

```ts
readonly attempted: boolean;
```

Defined in: [extract/llm/llm-extractor.ts:80](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/llm/llm-extractor.ts#L80)

##### values

```ts
readonly values: Record<string, unknown> | null;
```

Defined in: [extract/llm/llm-extractor.ts:81](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/llm/llm-extractor.ts#L81)

##### confidence

```ts
readonly confidence: number;
```

Defined in: [extract/llm/llm-extractor.ts:82](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/llm/llm-extractor.ts#L82)

##### error?

```ts
readonly error?: string;
```

Defined in: [extract/llm/llm-extractor.ts:83](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/llm/llm-extractor.ts#L83)

##### usage?

```ts
readonly usage?: LLMUsage;
```

Defined in: [extract/llm/llm-extractor.ts:84](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/llm/llm-extractor.ts#L84)

##### costUsd?

```ts
readonly costUsd?: number;
```

Defined in: [extract/llm/llm-extractor.ts:85](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/llm/llm-extractor.ts#L85)

##### providerId?

```ts
readonly providerId?: string;
```

Defined in: [extract/llm/llm-extractor.ts:86](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/llm/llm-extractor.ts#L86)

***

### CoercionResult

Defined in: [extract/normalization/type-coercion.ts:135](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/normalization/type-coercion.ts#L135)

#### Properties

##### value

```ts
value: unknown;
```

Defined in: [extract/normalization/type-coercion.ts:137](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/normalization/type-coercion.ts#L137)

The coerced value in its target type, or null if coercion failed

##### success

```ts
success: boolean;
```

Defined in: [extract/normalization/type-coercion.ts:139](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/normalization/type-coercion.ts#L139)

Whether the coercion was successful

##### rawValue

```ts
rawValue: unknown;
```

Defined in: [extract/normalization/type-coercion.ts:141](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/normalization/type-coercion.ts#L141)

The original raw value

##### targetType

```ts
targetType: CoercionTarget;
```

Defined in: [extract/normalization/type-coercion.ts:143](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/normalization/type-coercion.ts#L143)

Target type attempted

***

### OnnxExtractResult

Defined in: [extract/onnx/ner-adapter.ts:17](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/onnx/ner-adapter.ts#L17)

#### Properties

##### values

```ts
readonly values: Record<string, unknown> | null;
```

Defined in: [extract/onnx/ner-adapter.ts:18](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/onnx/ner-adapter.ts#L18)

##### confidence

```ts
readonly confidence: number;
```

Defined in: [extract/onnx/ner-adapter.ts:19](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/onnx/ner-adapter.ts#L19)

***

### FieldExtraction

Defined in: [extract/pattern/pattern-extractor.ts:14](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/pattern/pattern-extractor.ts#L14)

#### Properties

##### field

```ts
field: string;
```

Defined in: [extract/pattern/pattern-extractor.ts:16](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/pattern/pattern-extractor.ts#L16)

Field name (from schema)

##### match

```ts
match: PatternMatch | null;
```

Defined in: [extract/pattern/pattern-extractor.ts:18](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/pattern/pattern-extractor.ts#L18)

Best match for this field, or null if no pattern matched

##### fieldType

```ts
fieldType: string;
```

Defined in: [extract/pattern/pattern-extractor.ts:20](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/pattern/pattern-extractor.ts#L20)

The field type used for lookup (e.g. 'email', 'phone')

***

### PatternExtractionResult

Defined in: [extract/pattern/pattern-extractor.ts:23](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/pattern/pattern-extractor.ts#L23)

#### Properties

##### fields

```ts
fields: Map<string, FieldExtraction>;
```

Defined in: [extract/pattern/pattern-extractor.ts:25](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/pattern/pattern-extractor.ts#L25)

Per-field extraction results

##### matched

```ts
matched: string[];
```

Defined in: [extract/pattern/pattern-extractor.ts:27](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/pattern/pattern-extractor.ts#L27)

Fields successfully extracted

##### unmatched

```ts
unmatched: string[];
```

Defined in: [extract/pattern/pattern-extractor.ts:29](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/pattern/pattern-extractor.ts#L29)

Fields that could not be matched by patterns

***

### PatternMatcher

Defined in: [extract/pattern/pattern-registry.ts:20](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/pattern/pattern-registry.ts#L20)

PatternRegistry — Extensible pattern matching engine for entity extraction.

Architecture:
  Inspired by spaCy's EntityRuler, PatternRegistry provides a hybrid rule-based
  matching system. Each registered pattern consists of:
  - A named matcher function that takes text and returns extracted values
  - Optional priority for disambiguation
  - A field type name for schema-driven auto-configuration

Usage:
  const registry = new PatternRegistry();
  registry.register('email', emailMatcher, { priority: 10 });
  const result = registry.extract('email', 'contact@example.com');

The registry is extensible — users can register custom patterns at runtime.
Built-in patterns are pre-registered at module load time via registerBuiltins().

#### Properties

##### name

```ts
name: string;
```

Defined in: [extract/pattern/pattern-registry.ts:22](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/pattern/pattern-registry.ts#L22)

Human-readable name for diagnostics

##### extract

```ts
extract: (text) => PatternMatch[];
```

Defined in: [extract/pattern/pattern-registry.ts:28](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/pattern/pattern-registry.ts#L28)

Attempt to extract the target value from text.
Returns an array of candidate matches with confidence scores.
Returns empty array if no match found.

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `text` | `string` |

###### Returns

[`PatternMatch`](#patternmatch)[]

***

### PatternMatch

Defined in: [extract/pattern/pattern-registry.ts:31](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/pattern/pattern-registry.ts#L31)

#### Properties

##### value

```ts
value: unknown;
```

Defined in: [extract/pattern/pattern-registry.ts:33](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/pattern/pattern-registry.ts#L33)

The extracted value in its native type (string, number, boolean, Date)

##### confidence

```ts
confidence: number;
```

Defined in: [extract/pattern/pattern-registry.ts:35](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/pattern/pattern-registry.ts#L35)

Confidence score [0, 1]

##### matchedText

```ts
matchedText: string;
```

Defined in: [extract/pattern/pattern-registry.ts:37](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/pattern/pattern-registry.ts#L37)

The raw substring that matched

##### offset

```ts
offset: number;
```

Defined in: [extract/pattern/pattern-registry.ts:39](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/pattern/pattern-registry.ts#L39)

Character offset in the original text

***

### PatternRegistration

Defined in: [extract/pattern/pattern-registry.ts:42](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/pattern/pattern-registry.ts#L42)

#### Properties

##### matcher

```ts
matcher: PatternMatcher;
```

Defined in: [extract/pattern/pattern-registry.ts:43](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/pattern/pattern-registry.ts#L43)

##### priority

```ts
priority: number;
```

Defined in: [extract/pattern/pattern-registry.ts:44](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/pattern/pattern-registry.ts#L44)

***

### TemporalResult

Defined in: [extract/temporal/parser.ts:45](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/temporal/parser.ts#L45)

#### Properties

##### date

```ts
date: string | null;
```

Defined in: [extract/temporal/parser.ts:47](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/temporal/parser.ts#L47)

ISO 8601 date string (YYYY-MM-DD)

##### time

```ts
time: string | null;
```

Defined in: [extract/temporal/parser.ts:49](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/temporal/parser.ts#L49)

ISO 8601 time string (HH:MM:SS) or null if only date

##### datetime

```ts
datetime: string | null;
```

Defined in: [extract/temporal/parser.ts:51](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/temporal/parser.ts#L51)

Full ISO 8601 datetime string or null

##### matchedText

```ts
matchedText: string;
```

Defined in: [extract/temporal/parser.ts:53](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/temporal/parser.ts#L53)

Raw matched text

##### offset

```ts
offset: number;
```

Defined in: [extract/temporal/parser.ts:55](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/temporal/parser.ts#L55)

Character offset in the original text

##### confidence

```ts
confidence: number;
```

Defined in: [extract/temporal/parser.ts:57](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/temporal/parser.ts#L57)

Confidence score [0, 1]

##### granularity

```ts
granularity: "year" | "month" | "day" | "hour" | "minute" | "second";
```

Defined in: [extract/temporal/parser.ts:59](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/temporal/parser.ts#L59)

Temporal granularity

***

### ParseTemporalOptions

Defined in: [extract/temporal/parser.ts:62](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/temporal/parser.ts#L62)

#### Properties

##### referenceDate?

```ts
referenceDate?: Date;
```

Defined in: [extract/temporal/parser.ts:64](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/temporal/parser.ts#L64)

Reference date for relative expressions (default: now)

***

### Pricing

Defined in: [llm/providers.ts:25](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/llm/providers.ts#L25)

#### Properties

##### inputPerMillionUsd

```ts
readonly inputPerMillionUsd: number;
```

Defined in: [llm/providers.ts:26](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/llm/providers.ts#L26)

##### outputPerMillionUsd

```ts
readonly outputPerMillionUsd: number;
```

Defined in: [llm/providers.ts:27](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/llm/providers.ts#L27)

##### cacheInputPerMillionUsd?

```ts
readonly cacheInputPerMillionUsd?: number;
```

Defined in: [llm/providers.ts:37](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/llm/providers.ts#L37)

Rate for prompt tokens the provider served from its prefix cache.

A cached prefix is the normal case here: the field contract is identical
for every document in a run, so the provider bills it once at the input
rate and afterwards at this one. Defaults to the input rate, which is the
conservative reading — a report that cannot see a discount must not
assume one.

***

### LLMProviderConfig

Defined in: [llm/providers.ts:40](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/llm/providers.ts#L40)

#### Properties

##### kind

```ts
readonly kind: ProviderKind;
```

Defined in: [llm/providers.ts:41](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/llm/providers.ts#L41)

##### model

```ts
readonly model: string;
```

Defined in: [llm/providers.ts:42](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/llm/providers.ts#L42)

##### apiKey?

```ts
readonly apiKey?: string;
```

Defined in: [llm/providers.ts:44](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/llm/providers.ts#L44)

Read from the environment by the caller; never hardcoded in libraries.

##### baseUrl?

```ts
readonly baseUrl?: string;
```

Defined in: [llm/providers.ts:45](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/llm/providers.ts#L45)

##### temperature?

```ts
readonly temperature?: number;
```

Defined in: [llm/providers.ts:46](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/llm/providers.ts#L46)

##### maxTokens?

```ts
readonly maxTokens?: number;
```

Defined in: [llm/providers.ts:47](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/llm/providers.ts#L47)

##### timeoutMs?

```ts
readonly timeoutMs?: number;
```

Defined in: [llm/providers.ts:48](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/llm/providers.ts#L48)

##### maxRetries?

```ts
readonly maxRetries?: number;
```

Defined in: [llm/providers.ts:49](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/llm/providers.ts#L49)

##### retryBaseMs?

```ts
readonly retryBaseMs?: number;
```

Defined in: [llm/providers.ts:51](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/llm/providers.ts#L51)

Base of the exponential backoff in ms (default: the provider policy).

##### maxRetryDelayMs?

```ts
readonly maxRetryDelayMs?: number;
```

Defined in: [llm/providers.ts:53](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/llm/providers.ts#L53)

Ceiling of a single backoff wait in ms, including a `Retry-After` hint.

##### minIntervalMs?

```ts
readonly minIntervalMs?: number;
```

Defined in: [llm/providers.ts:55](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/llm/providers.ts#L55)

Minimum spacing between request starts in ms (0 disables pacing).

##### thinking?

```ts
readonly thinking?: "enabled" | "disabled";
```

Defined in: [llm/providers.ts:65](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/llm/providers.ts#L65)

Reasoning switch of providers with a thinking mode (Zhipu GLM-4.7+).

The 4.7 family thinks by default and reasoning tokens count against
`maxTokens`: a structured JSON request with a small cap comes back with an
empty completion and `finish_reason: length`. Structured matching calls
default to `disabled` so the cap pays for the answer, not the monologue;
pass `enabled` to opt back in.

##### jsonMode?

```ts
readonly jsonMode?: boolean;
```

Defined in: [llm/providers.ts:67](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/llm/providers.ts#L67)

Ask the provider for a JSON object response when supported.

##### extraHeaders?

```ts
readonly extraHeaders?: Readonly<Record<string, string>>;
```

Defined in: [llm/providers.ts:68](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/llm/providers.ts#L68)

##### pricing?

```ts
readonly pricing?: Pricing;
```

Defined in: [llm/providers.ts:69](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/llm/providers.ts#L69)

***

### LLMRequest

Defined in: [llm/providers.ts:72](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/llm/providers.ts#L72)

#### Properties

##### system

```ts
readonly system: string;
```

Defined in: [llm/providers.ts:73](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/llm/providers.ts#L73)

##### user

```ts
readonly user: string;
```

Defined in: [llm/providers.ts:74](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/llm/providers.ts#L74)

##### jsonSchema?

```ts
readonly jsonSchema?: Record<string, unknown>;
```

Defined in: [llm/providers.ts:75](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/llm/providers.ts#L75)

##### temperature?

```ts
readonly temperature?: number;
```

Defined in: [llm/providers.ts:76](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/llm/providers.ts#L76)

##### maxTokens?

```ts
readonly maxTokens?: number;
```

Defined in: [llm/providers.ts:77](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/llm/providers.ts#L77)

***

### LLMUsage

Defined in: [llm/providers.ts:80](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/llm/providers.ts#L80)

#### Properties

##### promptTokens

```ts
readonly promptTokens: number;
```

Defined in: [llm/providers.ts:81](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/llm/providers.ts#L81)

##### completionTokens

```ts
readonly completionTokens: number;
```

Defined in: [llm/providers.ts:82](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/llm/providers.ts#L82)

##### cacheHitTokens?

```ts
readonly cacheHitTokens?: number;
```

Defined in: [llm/providers.ts:90](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/llm/providers.ts#L90)

Prompt tokens the provider served from its prefix cache, when it says so.

Carried rather than inferred: the split is the provider's own bill, and a
pipeline that cannot see it reports a cost nobody pays — up to ten times
the real figure on a workload whose prompt is a repeated contract.

##### cacheMissTokens?

```ts
readonly cacheMissTokens?: number;
```

Defined in: [llm/providers.ts:92](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/llm/providers.ts#L92)

Prompt tokens billed at the full input rate, when the provider says so.

***

### LLMResponse

Defined in: [llm/providers.ts:95](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/llm/providers.ts#L95)

#### Properties

##### content

```ts
readonly content: string;
```

Defined in: [llm/providers.ts:96](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/llm/providers.ts#L96)

##### finishReason?

```ts
readonly finishReason?: string;
```

Defined in: [llm/providers.ts:105](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/llm/providers.ts#L105)

Why the model stopped, as the provider reported it.

`length` means the answer was cut at the token cap — the caller has to raise
the cap and ask again, because the answer it received is incomplete. An
empty `content` with `length` is a reasoning model that spent the whole
budget thinking, not a model that had nothing to say.

##### usage

```ts
readonly usage: LLMUsage;
```

Defined in: [llm/providers.ts:106](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/llm/providers.ts#L106)

##### model

```ts
readonly model: string;
```

Defined in: [llm/providers.ts:107](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/llm/providers.ts#L107)

***

### LLMProvider

Defined in: [llm/providers.ts:110](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/llm/providers.ts#L110)

#### Extended by

- [`BatchingProvider`](#batchingprovider)

#### Properties

##### id

```ts
readonly id: string;
```

Defined in: [llm/providers.ts:112](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/llm/providers.ts#L112)

Stable identifier used in provenance and reports.

##### model

```ts
readonly model: string;
```

Defined in: [llm/providers.ts:113](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/llm/providers.ts#L113)

#### Methods

##### complete()

```ts
complete(request): Promise<LLMResponse>;
```

Defined in: [llm/providers.ts:114](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/llm/providers.ts#L114)

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `request` | [`LLMRequest`](#llmrequest) |

###### Returns

`Promise`\<[`LLMResponse`](#llmresponse)\>

***

### EmbeddingProviderConfig

Defined in: [llm/providers.ts:117](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/llm/providers.ts#L117)

#### Properties

##### kind

```ts
readonly kind: "openai-compatible" | "zhipu" | "openai" | "custom";
```

Defined in: [llm/providers.ts:118](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/llm/providers.ts#L118)

##### model

```ts
readonly model: string;
```

Defined in: [llm/providers.ts:119](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/llm/providers.ts#L119)

##### apiKey?

```ts
readonly apiKey?: string;
```

Defined in: [llm/providers.ts:120](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/llm/providers.ts#L120)

##### baseUrl?

```ts
readonly baseUrl?: string;
```

Defined in: [llm/providers.ts:121](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/llm/providers.ts#L121)

##### timeoutMs?

```ts
readonly timeoutMs?: number;
```

Defined in: [llm/providers.ts:122](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/llm/providers.ts#L122)

##### maxRetries?

```ts
readonly maxRetries?: number;
```

Defined in: [llm/providers.ts:123](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/llm/providers.ts#L123)

##### retryBaseMs?

```ts
readonly retryBaseMs?: number;
```

Defined in: [llm/providers.ts:124](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/llm/providers.ts#L124)

##### maxRetryDelayMs?

```ts
readonly maxRetryDelayMs?: number;
```

Defined in: [llm/providers.ts:125](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/llm/providers.ts#L125)

##### minIntervalMs?

```ts
readonly minIntervalMs?: number;
```

Defined in: [llm/providers.ts:126](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/llm/providers.ts#L126)

##### dimensions?

```ts
readonly dimensions?: number;
```

Defined in: [llm/providers.ts:127](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/llm/providers.ts#L127)

***

### EmbeddingProvider

Defined in: [llm/providers.ts:130](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/llm/providers.ts#L130)

#### Properties

##### id

```ts
readonly id: string;
```

Defined in: [llm/providers.ts:131](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/llm/providers.ts#L131)

##### model

```ts
readonly model: string;
```

Defined in: [llm/providers.ts:132](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/llm/providers.ts#L132)

##### dimensions

```ts
readonly dimensions: number;
```

Defined in: [llm/providers.ts:133](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/llm/providers.ts#L133)

#### Methods

##### embed()

```ts
embed(texts): Promise<number[][]>;
```

Defined in: [llm/providers.ts:134](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/llm/providers.ts#L134)

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `texts` | readonly `string`[] |

###### Returns

`Promise`\<`number`[][]\>

## Type Aliases

### FieldGold

```ts
type FieldGold = Readonly<Record<string, readonly string[]>>;
```

Defined in: [extract/document/evaluate.ts:20](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/document/evaluate.ts#L20)

***

### FieldPrediction

```ts
type FieldPrediction = Readonly<Record<string, readonly string[]>>;
```

Defined in: [extract/document/evaluate.ts:22](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/document/evaluate.ts#L22)

***

### PromptStyle

```ts
type PromptStyle = "explicit" | "compact";
```

Defined in: [extract/document/extract-document.ts:264](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/document/extract-document.ts#L264)

How the field contract is rendered into a request. See [DocumentExtractOptions.promptStyle](#promptstyle).

***

### AlignmentStatus

```ts
type AlignmentStatus = "ok" | "unaligned" | "empty";
```

Defined in: [extract/document/grounding.ts:19](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/document/grounding.ts#L19)

***

### PhoneKind

```ts
type PhoneKind = "mobile" | "landline" | "service" | "international" | "unknown";
```

Defined in: [extract/document/normalize.ts:23](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/document/normalize.ts#L23)

Phone number classification used for confidence weighting.

***

### FieldStatus

```ts
type FieldStatus = 
  | "ok"
  | "unaligned"
  | "invalid"
  | "invalid_schema"
  | "abstained"
  | "missing";
```

Defined in: [extract/document/types.ts:12](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/document/types.ts#L12)

Terminal state of a single field extraction.

***

### FieldType

```ts
type FieldType = 
  | "string"
  | "person_name"
  | "organization"
  | "email"
  | "phone"
  | "url"
  | "date"
  | "number"
  | "id";
```

Defined in: [extract/document/types.ts:16](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/document/types.ts#L16)

Semantic field type. Drives candidate generation and normalization.

***

### CoercionTarget

```ts
type CoercionTarget = 
  | "string"
  | "number"
  | "integer"
  | "boolean"
  | "date"
  | "time"
  | "datetime"
  | "email"
  | "phone"
  | "url";
```

Defined in: [extract/normalization/type-coercion.ts:123](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/normalization/type-coercion.ts#L123)

***

### ProviderKind

```ts
type ProviderKind = "openai-compatible" | "deepseek" | "zhipu" | "openai" | "custom";
```

Defined in: [llm/providers.ts:23](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/llm/providers.ts#L23)

## Variables

### extractVersion

```ts
const extractVersion: "0.2.0" = '0.2.0';
```

Defined in: [extract/index.ts:69](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/index.ts#L69)

***

### PROVIDER\_PRESETS

```ts
const PROVIDER_PRESETS: Readonly<Record<Exclude<ProviderKind, "custom">, Preset>>;
```

Defined in: [llm/providers.ts:224](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/llm/providers.ts#L224)

Provider presets. Pricing is an estimate snapshot (`2026-12`) used only for
reporting; override it per deployment to match your contract.

## Functions

### registerIntent()

```ts
function registerIntent(intent): void;
```

Defined in: [extract/context/intent-context.ts:280](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/context/intent-context.ts#L280)

Register a custom intent definition.
Overwrites existing intent with the same name.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `intent` | [`IntentDefinition`](#intentdefinition) |

#### Returns

`void`

***

### lookupIntent()

```ts
function lookupIntent(name): IntentDefinition | undefined;
```

Defined in: [extract/context/intent-context.ts:292](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/context/intent-context.ts#L292)

Look up an intent by name or synonym.
Returns undefined if no intent matches.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `name` | `string` |

#### Returns

[`IntentDefinition`](#intentdefinition) \| `undefined`

***

### resolveIntent()

```ts
function resolveIntent(intentHint?, text?): IntentContextResult | undefined;
```

Defined in: [extract/context/intent-context.ts:301](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/context/intent-context.ts#L301)

Resolve an intent from text or explicit name.
Returns the best-matching intent or undefined.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `intentHint?` | `string` |
| `text?` | `string` |

#### Returns

[`IntentContextResult`](#intentcontextresult) \| `undefined`

***

### applyIntentContext()

```ts
function applyIntentContext(confidence, context): Record<string, number>;
```

Defined in: [extract/context/intent-context.ts:363](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/context/intent-context.ts#L363)

Apply intent context to extraction results.
Boosts confidence scores for intent-relevant fields.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `confidence` | `Record`\<`string`, `number`\> |
| `context` | [`IntentContextResult`](#intentcontextresult) |

#### Returns

`Record`\<`string`, `number`\>

***

### applyDefaults()

```ts
function applyDefaults(values, defaults): Record<string, unknown>;
```

Defined in: [extract/context/intent-context.ts:380](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/context/intent-context.ts#L380)

Merge default values into extraction results.
Only fills fields that were not extracted from the text.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `values` | `Record`\<`string`, `unknown`\> |
| `defaults` | `Record`\<`string`, `unknown`\> |

#### Returns

`Record`\<`string`, `unknown`\>

***

### detectModification()

```ts
function detectModification(text, previousContext?): {
  isModification: boolean;
  changedField?: string;
};
```

Defined in: [extract/context/slot-inheritance.ts:64](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/context/slot-inheritance.ts#L64)

Detect if text contains slot modification intent.
Returns the field name being modified, or undefined.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `text` | `string` |
| `previousContext?` | [`ExtractionContext`](#extractioncontext) |

#### Returns

```ts
{
  isModification: boolean;
  changedField?: string;
}
```

| Name | Type | Defined in |
| ------ | ------ | ------ |
| `isModification` | `boolean` | [extract/context/slot-inheritance.ts:67](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/context/slot-inheritance.ts#L67) |
| `changedField?` | `string` | [extract/context/slot-inheritance.ts:67](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/context/slot-inheritance.ts#L67) |

***

### detectCancellation()

```ts
function detectCancellation(text): boolean;
```

Defined in: [extract/context/slot-inheritance.ts:101](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/context/slot-inheritance.ts#L101)

Detect if the text indicates cancellation.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `text` | `string` |

#### Returns

`boolean`

***

### detectCorrection()

```ts
function detectCorrection(text): boolean;
```

Defined in: [extract/context/slot-inheritance.ts:108](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/context/slot-inheritance.ts#L108)

Detect if the text contains a self-correction ("not X, Y").

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `text` | `string` |

#### Returns

`boolean`

***

### inheritSlots()

```ts
function inheritSlots(
   newValues, 
   newConfidence, 
   previous, 
   text
): InheritResult;
```

Defined in: [extract/context/slot-inheritance.ts:140](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/context/slot-inheritance.ts#L140)

Inherit slots from a previous extraction context.

Rules:
  1. New extractions always override inherited values
  2. If text contains a change keyword, only the changed field gets the new value;
     other new extractions are ignored (they might be noise from the change text)
  3. If text indicates cancellation, all values are cleared
  4. Inherited confidence decays by 10% per turn (reliability discount)

#### Parameters

| Parameter | Type | Description |
| ------ | ------ | ------ |
| `newValues` | `Record`\<`string`, `unknown`\> | Freshly extracted values from current text |
| `newConfidence` | `Record`\<`string`, `number`\> | Confidence scores from current extraction |
| `previous` | [`ExtractionContext`](#extractioncontext) | Previous turn's extraction context |
| `text` | `string` | Raw text of the current utterance (for change detection) |

#### Returns

[`InheritResult`](#inheritresult)

***

### buildExtractionContext()

```ts
function buildExtractionContext(
   values, 
   confidence, 
   provenance, 
   intentName?, 
   normalizedText?
): ExtractionContext;
```

Defined in: [extract/context/slot-inheritance.ts:214](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/context/slot-inheritance.ts#L214)

Build extraction context from a previous extraction result.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `values` | `Record`\<`string`, `unknown`\> |
| `confidence` | `Record`\<`string`, `number`\> |
| `provenance` | `Record`\<`string`, `"pattern"` \| `"onnx"` \| `"llm"`\> |
| `intentName?` | `string` |
| `normalizedText?` | `string` |

#### Returns

[`ExtractionContext`](#extractioncontext)

***

### createBatchingProvider()

```ts
function createBatchingProvider(options): BatchingProvider;
```

Defined in: [extract/document/batching.ts:213](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/document/batching.ts#L213)

Wrap a provider so that concurrent calls under one contract share a call.

The decorator is inert while requests arrive one at a time: a lone request is
the request it was given, so wrapping a provider cannot change what a
single-document pipeline sends.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `options` | [`BatchProviderOptions`](#batchprovideroptions) |

#### Returns

[`BatchingProvider`](#batchingprovider)

***

### findEmails()

```ts
function findEmails(text): Candidate[];
```

Defined in: [extract/document/candidates.ts:203](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/document/candidates.ts#L203)

Extract emails with validated syntax.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `text` | `string` |

#### Returns

[`Candidate`](#candidate)[]

***

### findUrls()

```ts
function findUrls(text): Candidate[];
```

Defined in: [extract/document/candidates.ts:338](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/document/candidates.ts#L338)

Extract URLs.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `text` | `string` |

#### Returns

[`Candidate`](#candidate)[]

***

### findPhones()

```ts
function findPhones(text): Candidate[];
```

Defined in: [extract/document/candidates.ts:383](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/document/candidates.ts#L383)

Extract phone-number-like spans.

A span is accepted when it contains 7-15 digits and does not look like a
date, a money amount, or a longer identifier. Confidence reflects the
evidence: labelled context and a valid mobile prefix score higher.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `text` | `string` |

#### Returns

[`Candidate`](#candidate)[]

***

### findIdentifiers()

```ts
function findIdentifiers(text): Candidate[];
```

Defined in: [extract/document/candidates.ts:451](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/document/candidates.ts#L451)

Extract validated Chinese credit codes and resident IDs.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `text` | `string` |

#### Returns

[`Candidate`](#candidate)[]

***

### findPersonNames()

```ts
function findPersonNames(text): Candidate[];
```

Defined in: [extract/document/candidates.ts:1730](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/document/candidates.ts#L1730)

Heuristic person-name extraction for non-templated documents.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `text` | `string` |

#### Returns

[`Candidate`](#candidate)[]

***

### findOrganizations()

```ts
function findOrganizations(text): Candidate[];
```

Defined in: [extract/document/candidates.ts:2982](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/document/candidates.ts#L2982)

Heuristic organization-name extraction.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `text` | `string` |

#### Returns

[`Candidate`](#candidate)[]

***

### candidatesForField()

```ts
function candidatesForField(field, doc): Candidate[];
```

Defined in: [extract/document/candidates.ts:4284](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/document/candidates.ts#L4284)

Generate deterministic candidates for a field.

Candidates are returned in descending confidence; the verifier merges them
with model output and never treats them as ground truth.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `field` | [`FieldSpec`](#fieldspec) |
| `doc` | [`DocumentIR`](#documentir) |

#### Returns

[`Candidate`](#candidate)[]

***

### irFromText()

```ts
function irFromText(text): DocumentIR;
```

Defined in: [extract/document/chunker.ts:41](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/document/chunker.ts#L41)

Build an IR for plain text (a single synthetic page).

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `text` | `string` |

#### Returns

[`DocumentIR`](#documentir)

***

### irFromPages()

```ts
function irFromPages(pages, source?): DocumentIR;
```

Defined in: [extract/document/chunker.ts:71](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/document/chunker.ts#L71)

Build an IR from positioned pages (parser or OCR output).

Reading order is reconstructed per page before joining, so multi-column
layouts produce coherent blocks instead of interleaved text.

#### Parameters

| Parameter | Type | Default value |
| ------ | ------ | ------ |
| `pages` | readonly [`PageInput`](#pageinput)[] | `undefined` |
| `source?` | `"pages"` \| `"pdf"` | `'pages'` |

#### Returns

[`DocumentIR`](#documentir)

***

### chunkDocument()

```ts
function chunkDocument(doc, options?): Chunk[];
```

Defined in: [extract/document/chunker.ts:175](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/document/chunker.ts#L175)

Chunk a document for extraction.

The returned chunks satisfy the slice invariant and cover every character of
the document at least once.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `doc` | [`DocumentIR`](#documentir) |
| `options?` | [`ChunkOptions`](#chunkoptions) |

#### Returns

[`Chunk`](#chunk)[]

***

### pageAt()

```ts
function pageAt(doc, offset): number | null;
```

Defined in: [extract/document/chunker.ts:218](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/document/chunker.ts#L218)

Page number containing a global offset, or null when unknown.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `doc` | [`DocumentIR`](#documentir) |
| `offset` | `number` |

#### Returns

`number` \| `null`

***

### chunkCoverage()

```ts
function chunkCoverage(doc, chunks): number;
```

Defined in: [extract/document/chunker.ts:228](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/document/chunker.ts#L228)

Fraction of document characters covered by at least one chunk.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `doc` | [`DocumentIR`](#documentir) |
| `chunks` | readonly [`Chunk`](#chunk)[] |

#### Returns

`number`

***

### canonicalize()

```ts
function canonicalize(value): string;
```

Defined in: [extract/document/evaluate.ts:44](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/document/evaluate.ts#L44)

Canonical form used for exact comparison after normalization.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `value` | `string` |

#### Returns

`string`

***

### scoreFields()

```ts
function scoreFields(predictions, gold): ScoreSummary;
```

Defined in: [extract/document/evaluate.ts:93](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/document/evaluate.ts#L93)

Score a batch of documents at field level.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `predictions` | readonly `Readonly`\<`Record`\<`string`, readonly `string`[]\>\>[] |
| `gold` | readonly `Readonly`\<`Record`\<`string`, readonly `string`[]\>\>[] |

#### Returns

[`ScoreSummary`](#scoresummary)

***

### documentExactMatch()

```ts
function documentExactMatch(predictions, gold): number;
```

Defined in: [extract/document/evaluate.ts:144](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/document/evaluate.ts#L144)

Document-level exact match: every gold field is correct and nothing extra.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `predictions` | readonly `Readonly`\<`Record`\<`string`, readonly `string`[]\>\>[] |
| `gold` | readonly `Readonly`\<`Record`\<`string`, readonly `string`[]\>\>[] |

#### Returns

`number`

***

### expectedCalibrationError()

```ts
function expectedCalibrationError(points, bins?): number;
```

Defined in: [extract/document/evaluate.ts:184](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/document/evaluate.ts#L184)

Expected calibration error over equal-width confidence bins.

#### Parameters

| Parameter | Type | Default value |
| ------ | ------ | ------ |
| `points` | readonly [`ExtractionCalibrationPoint`](#extractioncalibrationpoint)[] | `undefined` |
| `bins?` | `number` | `10` |

#### Returns

`number`

***

### createRng()

```ts
function createRng(seed): () => number;
```

Defined in: [extract/document/evaluate.ts:208](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/document/evaluate.ts#L208)

Deterministic PRNG (mulberry32) for reproducible resampling.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `seed` | `number` |

#### Returns

() => `number`

***

### bootstrapCI()

```ts
function bootstrapCI(
   values, 
   resamples?, 
   seed?, 
   alpha?
): ConfidenceInterval;
```

Defined in: [extract/document/evaluate.ts:227](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/document/evaluate.ts#L227)

Percentile bootstrap confidence interval for the mean.

#### Parameters

| Parameter | Type | Default value |
| ------ | ------ | ------ |
| `values` | readonly `number`[] | `undefined` |
| `resamples?` | `number` | `1000` |
| `seed?` | `number` | `42` |
| `alpha?` | `number` | `0.05` |

#### Returns

`ConfidenceInterval`

***

### mcnemarExact()

```ts
function mcnemarExact(a, b): number;
```

Defined in: [extract/document/evaluate.ts:270](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/document/evaluate.ts#L270)

Exact two-sided McNemar test.

`a` = baseline correct / system wrong, `b` = baseline wrong / system correct.
Returns the p-value of the binomial test with p = 1/2.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `a` | `number` |
| `b` | `number` |

#### Returns

`number`

***

### buildExtractionPrompt()

```ts
function buildExtractionPrompt(
   fields, 
   chunkText, 
   contract?
): {
  system: string;
  user: string;
};
```

Defined in: [extract/document/extract-document.ts:365](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/document/extract-document.ts#L365)

Build the compact prompt used for extraction.

#### Parameters

| Parameter | Type | Default value |
| ------ | ------ | ------ |
| `fields` | readonly [`FieldSpec`](#fieldspec)[] | `undefined` |
| `chunkText` | `string` | `undefined` |
| `contract?` | [`PromptStyle`](#promptstyle-1) \| `PromptContract` | `'compact'` |

#### Returns

```ts
{
  system: string;
  user: string;
}
```

| Name | Type | Defined in |
| ------ | ------ | ------ |
| `system` | `string` | [extract/document/extract-document.ts:369](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/document/extract-document.ts#L369) |
| `user` | `string` | [extract/document/extract-document.ts:369](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/document/extract-document.ts#L369) |

***

### extractDocument()

```ts
function extractDocument(input, options): Promise<DocumentExtractionResult>;
```

Defined in: [extract/document/extract-document.ts:723](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/document/extract-document.ts#L723)

Extract fields from a document.

Accepts raw text or a pre-parsed [DocumentIR](#documentir). Set `provider` to enable
the model layer; without it the call is fully offline and deterministic.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `input` | `string` \| [`DocumentIR`](#documentir) |
| `options` | [`DocumentExtractOptions`](#documentextractoptions) |

#### Returns

`Promise`\<[`DocumentExtractionResult`](#documentextractionresult)\>

***

### extractDocumentFromPages()

```ts
function extractDocumentFromPages(
   pages, 
   options, 
   source?
): Promise<DocumentExtractionResult>;
```

Defined in: [extract/document/extract-document.ts:1810](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/document/extract-document.ts#L1810)

Convenience wrapper for positioned pages (PDF text layer, OCR output).

#### Parameters

| Parameter | Type | Default value |
| ------ | ------ | ------ |
| `pages` | readonly [`PageInput`](#pageinput)[] | `undefined` |
| `options` | [`DocumentExtractOptions`](#documentextractoptions) | `undefined` |
| `source?` | `"pages"` \| `"pdf"` | `'pages'` |

#### Returns

`Promise`\<[`DocumentExtractionResult`](#documentextractionresult)\>

***

### alignEvidence()

```ts
function alignEvidence(source, evidence): Alignment;
```

Defined in: [extract/document/grounding.ts:93](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/document/grounding.ts#L93)

Align an evidence string against the document text.

Returns `ok` with global offsets when the evidence occurs in the source and
`unaligned` otherwise. An empty evidence string yields `empty` so callers can
distinguish "model returned nothing" from "model returned something false".

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `source` | `string` |
| `evidence` | `string` \| `null` |

#### Returns

[`Alignment`](#alignment)

***

### evidenceSupportsValue()

```ts
function evidenceSupportsValue(
   source, 
   evidence, 
   value
): boolean;
```

Defined in: [extract/document/grounding.ts:127](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/document/grounding.ts#L127)

Verify that a value occurs at the reported evidence offsets.

Guards against a model that returns correct evidence for a different value.
The comparison uses the identity form, so a span and a value that differ only
in how their parts are separated agree, while a span that lacks a character
the value has does not.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `source` | `string` |
| `evidence` | `string` |
| `value` | `string` |

#### Returns

`boolean`

***

### normalizePhoneValue()

```ts
function normalizePhoneValue(raw, options?): NormalizedPhone;
```

Defined in: [extract/document/normalize.ts:257](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/document/normalize.ts#L257)

Normalize a phone number.

Three outcomes, in order of how much the input states:

  1. an international prefix (`+`, `00`) fixes the country — E.164;
  2. a plan-specific shape that belongs to exactly one country — a mainland
     mobile prefix, or a North American `1` + ten digits — is readable as
     E.164, because the allocation table proves it;
  3. anything else stays national, with the digits exactly as written.

The third rule is the important one. `020 7946 0321` is a London number and
a syntactically valid Guangzhou number; `0161 555 0134` is Manchester and
`0512 6688 7712` is Suzhou. Prefixing `+86` because the shape fits invented a
country that no document stated, and made the extracted entity compare
unequal to the text it was read from. Callers that know their data pass
`defaultCountry` and get E.164 for national numbers too.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `raw` | `string` |
| `options?` | `PhoneNormalizeOptions` |

#### Returns

[`NormalizedPhone`](#normalizedphone)

***

### normalizeEmailValue()

```ts
function normalizeEmailValue(raw): string | null;
```

Defined in: [extract/document/normalize.ts:363](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/document/normalize.ts#L363)

Normalize and validate an email address. Returns null when invalid.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `raw` | `string` |

#### Returns

`string` \| `null`

***

### normalizePersonName()

```ts
function normalizePersonName(raw): string;
```

Defined in: [extract/document/normalize.ts:426](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/document/normalize.ts#L426)

Normalize a person name: strip honorifics, collapse whitespace.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `raw` | `string` |

#### Returns

`string`

***

### looksLikeMailDomain()

```ts
function looksLikeMailDomain(value): boolean;
```

Defined in: [extract/document/normalize.ts:458](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/document/normalize.ts#L458)

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `value` | `string` |

#### Returns

`boolean`

***

### normalizeOrganization()

```ts
function normalizeOrganization(raw): string;
```

Defined in: [extract/document/normalize.ts:488](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/document/normalize.ts#L488)

Normalize an organization name.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `raw` | `string` |

#### Returns

`string`

***

### normalizeDateValue()

```ts
function normalizeDateValue(raw): string | null;
```

Defined in: [extract/document/normalize.ts:799](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/document/normalize.ts#L799)

Normalize a date to ISO 8601 (`YYYY-MM-DD`).

Only unambiguous formats are accepted; `03/05/2026` is rejected because day
and month order cannot be determined without a locale. Invalid calendar
dates (e.g. 2026-02-30) return null instead of rolling over.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `raw` | `string` |

#### Returns

`string` \| `null`

***

### isValidUscc()

```ts
function isValidUscc(value): boolean;
```

Defined in: [extract/document/normalize.ts:816](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/document/normalize.ts#L816)

Validate a Unified Social Credit Code (GB 32100-2015).

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `value` | `string` |

#### Returns

`boolean`

***

### isValidCnId()

```ts
function isValidCnId(value): boolean;
```

Defined in: [extract/document/normalize.ts:835](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/document/normalize.ts#L835)

Validate a mainland-China 18-digit resident identity number.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `value` | `string` |

#### Returns

`boolean`

***

### unionBBox()

```ts
function unionBBox(items): BBox;
```

Defined in: [extract/document/reading-order.ts:37](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/document/reading-order.ts#L37)

Union bounding box of a non-empty item list.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `items` | readonly [`TextItem`](#textitem)[] |

#### Returns

[`BBox`](#bbox)

***

### readingOrder()

```ts
function readingOrder(items, options?): TextItem[];
```

Defined in: [extract/document/reading-order.ts:211](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/document/reading-order.ts#L211)

Reconstruct reading order for a page's text items.

The returned array is a permutation of the input: no item is dropped and no
item is duplicated, which callers rely on for offset bookkeeping.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `items` | readonly [`TextItem`](#textitem)[] |
| `options?` | [`ReadingOrderOptions`](#readingorderoptions) |

#### Returns

[`TextItem`](#textitem)[]

***

### joinItems()

```ts
function joinItems(items, options?): string;
```

Defined in: [extract/document/reading-order.ts:228](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/document/reading-order.ts#L228)

Join ordered items into page text.

Items on the same visual line are separated by a single space; a new line
starts when the vertical position moves to a new line band. This keeps
hyphen-free word boundaries intact while preserving paragraph structure.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `items` | readonly [`TextItem`](#textitem)[] |
| `options?` | [`ReadingOrderOptions`](#readingorderoptions) |

#### Returns

`string`

***

### jsonTypeOf()

```ts
function jsonTypeOf(type): "string" | "number";
```

Defined in: [extract/document/schema.ts:44](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/document/schema.ts#L44)

JSON type for a field value.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `type` | [`FieldType`](#fieldtype) |

#### Returns

`"string"` \| `"number"`

***

### buildExtractionSchema()

```ts
function buildExtractionSchema(
   fields, 
   schemaVersion?, 
   options?
): Record<string, unknown>;
```

Defined in: [extract/document/schema.ts:63](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/document/schema.ts#L63)

Build the JSON Schema for a document extraction call.

#### Parameters

| Parameter | Type | Default value |
| ------ | ------ | ------ |
| `fields` | readonly [`FieldSpec`](#fieldspec)[] | `undefined` |
| `schemaVersion?` | `string` | `'1.0.0'` |
| `options?` | `ExtractionSchemaOptions` | `{}` |

#### Returns

`Record`\<`string`, `unknown`\>

***

### parseJsonObject()

```ts
function parseJsonObject(raw): Record<string, unknown> | null;
```

Defined in: [extract/document/schema.ts:150](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/document/schema.ts#L150)

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `raw` | `string` |

#### Returns

`Record`\<`string`, `unknown`\> \| `null`

***

### validateExtractionPayload()

```ts
function validateExtractionPayload(payload, fields): ValidationResult;
```

Defined in: [extract/document/schema.ts:252](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/document/schema.ts#L252)

Validate a payload against the emitted schema subset.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `payload` | `unknown` |
| `fields` | readonly [`FieldSpec`](#fieldspec)[] |

#### Returns

[`ValidationResult`](#validationresult)

***

### readPayloadFields()

```ts
function readPayloadFields(payload, fields): PayloadField[];
```

Defined in: [extract/document/schema.ts:405](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/document/schema.ts#L405)

Extract field entries from a validated payload.

Unvalidated input must not be passed here; callers run
[validateExtractionPayload](#validateextractionpayload) first so schema violations are reported
rather than coerced.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `payload` | `Record`\<`string`, `unknown`\> |
| `fields` | readonly [`FieldSpec`](#fieldspec)[] |

#### Returns

[`PayloadField`](#payloadfield)[]

***

### extract()

```ts
function extract(
   text, 
   fields, 
   options?
): ExtractionResult;
```

Defined in: [extract/extractor.ts:142](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/extractor.ts#L142)

Extract structured entities from unstructured text.

#### Parameters

| Parameter | Type | Description |
| ------ | ------ | ------ |
| `text` | `string` | The input text to extract from |
| `fields` | [`FieldDescriptor`](#fielddescriptor)[] | Schema field descriptors defining what to extract |
| `options?` | [`ExtractOptions`](#extractoptions) | Extraction options (mode, registry, toggles) |

#### Returns

[`ExtractionResult`](#extractionresult)

ExtractionResult with values, provenance, and confidence

#### Example

```typescript
const result = extract(
  "Contact john@example.com or call +86-13800000000",
  [
    { name: 'email', type: 'email' },
    { name: 'phone', type: 'phone' }
  ]
);
// result.values = { email: 'john@example.com', phone: '+86-13800000000' }
```

***

### extractAsync()

```ts
function extractAsync(
   text, 
   fields, 
   options?
): Promise<ExtractionResult>;
```

Defined in: [extract/extractor.ts:271](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/extractor.ts#L271)

Asynchronous extraction with full cascade (Pattern, ONNX, LLM).
Builds on the synchronous extract() by adding ONNX NER and LLM fallback
for fields that pattern matching could not extract.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `text` | `string` |
| `fields` | [`FieldDescriptor`](#fielddescriptor)[] |
| `options?` | [`ExtractOptions`](#extractoptions) |

#### Returns

`Promise`\<[`ExtractionResult`](#extractionresult)\>

***

### resetLLMCircuitBreaker()

```ts
function resetLLMCircuitBreaker(): void;
```

Defined in: [extract/llm/llm-extractor.ts:42](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/llm/llm-extractor.ts#L42)

Reset circuit breaker state (useful for testing and for recovery hooks).

#### Returns

`void`

***

### getCircuitBreakerState()

```ts
function getCircuitBreakerState(): CircuitState;
```

Defined in: [extract/llm/llm-extractor.ts:47](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/llm/llm-extractor.ts#L47)

Current circuit breaker state (diagnostics).

#### Returns

`CircuitState`

***

### llmExtract()

```ts
function llmExtract(
   text, 
   fields, 
   options?
): Promise<LLMExtractResult>;
```

Defined in: [extract/llm/llm-extractor.ts:118](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/llm/llm-extractor.ts#L118)

Extract entities with an LLM.

Returns `attempted: false` when no provider is configured: absence of
credentials is a configuration state, not an error.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `text` | `string` |
| `fields` | [`FieldDescriptor`](#fielddescriptor)[] |
| `options?` | [`LLMExtractOptions`](#llmextractoptions) |

#### Returns

`Promise`\<[`LLMExtractResult`](#llmextractresult)\>

***

### coerce()

```ts
function coerce(value, targetType): CoercionResult;
```

Defined in: [extract/normalization/type-coercion.ts:153](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/normalization/type-coercion.ts#L153)

Coerce a value to a target type.

#### Parameters

| Parameter | Type | Description |
| ------ | ------ | ------ |
| `value` | `unknown` | The raw extracted value (from PatternMatch.value) |
| `targetType` | [`CoercionTarget`](#coerciontarget) | The desired output type |

#### Returns

[`CoercionResult`](#coercionresult)

CoercionResult with success flag

***

### coerceAll()

```ts
function coerceAll(fields, fieldTypes): Map<string, CoercionResult>;
```

Defined in: [extract/normalization/type-coercion.ts:377](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/normalization/type-coercion.ts#L377)

Coerce multiple field values at once.
Returns a map of field → CoercionResult.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `fields` | `Record`\<`string`, `unknown`\> |
| `fieldTypes` | `Record`\<`string`, [`CoercionTarget`](#coerciontarget)\> |

#### Returns

`Map`\<`string`, [`CoercionResult`](#coercionresult)\>

***

### normalizeText()

```ts
function normalizeText(text): string;
```

Defined in: [extract/normalization/value-normalizer.ts:34](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/normalization/value-normalizer.ts#L34)

Normalize input text for extraction.

Applies the full normalization pipeline:
  1. Unicode repair (fix Mojibake, strip control characters)
  2. CJK normalization (fullwidth→halfwidth, etc.)
  3. Whitespace normalization

#### Parameters

| Parameter | Type | Description |
| ------ | ------ | ------ |
| `text` | `string` | Raw input text |

#### Returns

`string`

Normalized text ready for pattern matching

***

### onnxExtract()

```ts
function onnxExtract(text, fields): Promise<OnnxExtractResult>;
```

Defined in: [extract/onnx/ner-adapter.ts:40](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/onnx/ner-adapter.ts#L40)

Extract entities for the given fields using the ONNX model.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `text` | `string` |
| `fields` | [`FieldDescriptor`](#fielddescriptor)[] |

#### Returns

`Promise`\<[`OnnxExtractResult`](#onnxextractresult)\>

***

### isOnnxAvailable()

```ts
function isOnnxAvailable(): boolean;
```

Defined in: [extract/onnx/ner-adapter.ts:96](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/onnx/ner-adapter.ts#L96)

True when a model is loaded and the last load did not fail.

#### Returns

`boolean`

***

### getOnnxError()

```ts
function getOnnxError(): string | null;
```

Defined in: [extract/onnx/ner-adapter.ts:101](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/onnx/ner-adapter.ts#L101)

Last model-loading error, if any.

#### Returns

`string` \| `null`

***

### resetOnnxState()

```ts
function resetOnnxState(): void;
```

Defined in: [extract/onnx/ner-adapter.ts:106](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/onnx/ner-adapter.ts#L106)

Clear all model state so the next call reloads.

#### Returns

`void`

***

### registerBuiltins()

```ts
function registerBuiltins(registry): void;
```

Defined in: [extract/pattern/builtin-patterns.ts:499](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/pattern/builtin-patterns.ts#L499)

Register all built-in matchers into a PatternRegistry.
Call this once during initialization.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `registry` | \{ `register`: (`fieldType`, `matcher`, `priority?`) => `void`; \} |
| `registry.register` | (`fieldType`, `matcher`, `priority?`) => `void` |

#### Returns

`void`

***

### extractPatterns()

```ts
function extractPatterns(
   text, 
   fieldTypes, 
   registry
): PatternExtractionResult;
```

Defined in: [extract/pattern/pattern-extractor.ts:60](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/pattern/pattern-extractor.ts#L60)

Attempt to match a set of field definitions against the given text.

#### Parameters

| Parameter | Type | Description |
| ------ | ------ | ------ |
| `text` | `string` | The normalized text to search |
| `fieldTypes` | `Record`\<`string`, `string`\> | Map of field name → expected type (e.g. { "email_addr": "email" }) |
| `registry` | [`PatternRegistry`](#patternregistry) | The PatternRegistry with registered matchers |

#### Returns

[`PatternExtractionResult`](#patternextractionresult)

Extraction result with per-field matches

***

### parseTemporal()

```ts
function parseTemporal(text, options?): TemporalResult[];
```

Defined in: [extract/temporal/parser.ts:71](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/extract/temporal/parser.ts#L71)

Parse temporal expressions from text.
Returns all temporal matches sorted by confidence (descending).

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `text` | `string` |
| `options?` | [`ParseTemporalOptions`](#parsetemporaloptions) |

#### Returns

[`TemporalResult`](#temporalresult)[]

***

### estimateTokens()

```ts
function estimateTokens(text): number;
```

Defined in: [llm/providers.ts:258](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/llm/providers.ts#L258)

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

Defined in: [llm/providers.ts:276](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/llm/providers.ts#L276)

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
| `pricing` | [`Pricing`](#pricing-2) |

#### Returns

`number`

***

### createLLMProvider()

```ts
function createLLMProvider(config): LLMProvider;
```

Defined in: [llm/providers.ts:402](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/llm/providers.ts#L402)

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

Defined in: [llm/providers.ts:527](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/llm/providers.ts#L527)

Create an OpenAI-embeddings-compatible provider.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `config` | [`EmbeddingProviderConfig`](#embeddingproviderconfig) |

#### Returns

[`EmbeddingProvider`](#embeddingprovider-1)

***

### createHashingEmbeddingProvider()

```ts
function createHashingEmbeddingProvider(dimensions?): EmbeddingProvider;
```

Defined in: [llm/providers.ts:627](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/llm/providers.ts#L627)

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

[`EmbeddingProvider`](#embeddingprovider-1)

***

### cosineSimilarity()

```ts
function cosineSimilarity(a, b): number;
```

Defined in: [llm/providers.ts:678](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/llm/providers.ts#L678)

Cosine similarity for chunk ranking.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `a` | readonly `number`[] |
| `b` | readonly `number`[] |

#### Returns

`number`
