## Classes

### LLMProviderError

Defined in: entity-resolver-core/dist/llm/providers.d.ts:73

Thrown for transport and protocol failures.

#### Extends

- `Error`

#### Constructors

##### Constructor

```ts
new LLMProviderError(
   message, 
   status?, 
   retryable?): LLMProviderError;
```

Defined in: entity-resolver-core/dist/llm/providers.d.ts:76

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `message` | `string` |
| `status?` | `number` |
| `retryable?` | `boolean` |

###### Returns

[`LLMProviderError`](#llmprovidererror)

###### Overrides

```ts
Error.constructor
```

#### Properties

##### status

```ts
readonly status: number;
```

Defined in: entity-resolver-core/dist/llm/providers.d.ts:74

##### retryable

```ts
readonly retryable: boolean;
```

Defined in: entity-resolver-core/dist/llm/providers.d.ts:75

***

### PatternRegistry

Defined in: [entity-resolver-extract/src/pattern/pattern-registry.ts:54](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/pattern/pattern-registry.ts#L54)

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

Defined in: [entity-resolver-extract/src/pattern/pattern-registry.ts:128](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/pattern/pattern-registry.ts#L128)

Number of registered matchers.

###### Returns

`number`

#### Methods

##### register()

```ts
register(
   fieldType, 
   matcher, 
   priority?): void;
```

Defined in: [entity-resolver-extract/src/pattern/pattern-registry.ts:61](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/pattern/pattern-registry.ts#L61)

Register a pattern matcher for a field type.
Higher priority matchers are tried first during ambiguous extractions.

###### Parameters

| Parameter | Type | Default value |
| ------ | ------ | ------ |
| `fieldType` | `string` | `undefined` |
| `matcher` | [`PatternMatcher`](#patternmatcher) | `undefined` |
| `priority` | `number` | `0` |

###### Returns

`void`

##### has()

```ts
has(fieldType): boolean;
```

Defined in: [entity-resolver-extract/src/pattern/pattern-registry.ts:75](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/pattern/pattern-registry.ts#L75)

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

Defined in: [entity-resolver-extract/src/pattern/pattern-registry.ts:82](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/pattern/pattern-registry.ts#L82)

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

Defined in: [entity-resolver-extract/src/pattern/pattern-registry.ts:90](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/pattern/pattern-registry.ts#L90)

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

Defined in: [entity-resolver-extract/src/pattern/pattern-registry.ts:107](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/pattern/pattern-registry.ts#L107)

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

Defined in: [entity-resolver-extract/src/pattern/pattern-registry.ts:121](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/pattern/pattern-registry.ts#L121)

List all registered field types.

###### Returns

`string`[]

##### clear()

```ts
clear(): void;
```

Defined in: [entity-resolver-extract/src/pattern/pattern-registry.ts:135](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/pattern/pattern-registry.ts#L135)

Remove all registered matchers (useful for testing).

###### Returns

`void`

## Interfaces

### Pricing

Defined in: entity-resolver-core/dist/llm/providers.d.ts:17

#### Properties

##### inputPerMillionUsd

```ts
readonly inputPerMillionUsd: number;
```

Defined in: entity-resolver-core/dist/llm/providers.d.ts:18

##### outputPerMillionUsd

```ts
readonly outputPerMillionUsd: number;
```

Defined in: entity-resolver-core/dist/llm/providers.d.ts:19

***

### LLMProviderConfig

Defined in: entity-resolver-core/dist/llm/providers.d.ts:21

#### Properties

##### kind

```ts
readonly kind: ProviderKind;
```

Defined in: entity-resolver-core/dist/llm/providers.d.ts:22

##### model

```ts
readonly model: string;
```

Defined in: entity-resolver-core/dist/llm/providers.d.ts:23

##### apiKey?

```ts
readonly optional apiKey?: string;
```

Defined in: entity-resolver-core/dist/llm/providers.d.ts:25

Read from the environment by the caller; never hardcoded in libraries.

##### baseUrl?

```ts
readonly optional baseUrl?: string;
```

Defined in: entity-resolver-core/dist/llm/providers.d.ts:26

##### temperature?

```ts
readonly optional temperature?: number;
```

Defined in: entity-resolver-core/dist/llm/providers.d.ts:27

##### maxTokens?

```ts
readonly optional maxTokens?: number;
```

Defined in: entity-resolver-core/dist/llm/providers.d.ts:28

##### timeoutMs?

```ts
readonly optional timeoutMs?: number;
```

Defined in: entity-resolver-core/dist/llm/providers.d.ts:29

##### maxRetries?

```ts
readonly optional maxRetries?: number;
```

Defined in: entity-resolver-core/dist/llm/providers.d.ts:30

##### jsonMode?

```ts
readonly optional jsonMode?: boolean;
```

Defined in: entity-resolver-core/dist/llm/providers.d.ts:32

Ask the provider for a JSON object response when supported.

##### extraHeaders?

```ts
readonly optional extraHeaders?: Readonly<Record<string, string>>;
```

Defined in: entity-resolver-core/dist/llm/providers.d.ts:33

##### pricing?

```ts
readonly optional pricing?: Pricing;
```

Defined in: entity-resolver-core/dist/llm/providers.d.ts:34

***

### LLMRequest

Defined in: entity-resolver-core/dist/llm/providers.d.ts:36

#### Properties

##### system

```ts
readonly system: string;
```

Defined in: entity-resolver-core/dist/llm/providers.d.ts:37

##### user

```ts
readonly user: string;
```

Defined in: entity-resolver-core/dist/llm/providers.d.ts:38

##### jsonSchema?

```ts
readonly optional jsonSchema?: Record<string, unknown>;
```

Defined in: entity-resolver-core/dist/llm/providers.d.ts:39

##### temperature?

```ts
readonly optional temperature?: number;
```

Defined in: entity-resolver-core/dist/llm/providers.d.ts:40

##### maxTokens?

```ts
readonly optional maxTokens?: number;
```

Defined in: entity-resolver-core/dist/llm/providers.d.ts:41

***

### LLMUsage

Defined in: entity-resolver-core/dist/llm/providers.d.ts:43

#### Properties

##### promptTokens

```ts
readonly promptTokens: number;
```

Defined in: entity-resolver-core/dist/llm/providers.d.ts:44

##### completionTokens

```ts
readonly completionTokens: number;
```

Defined in: entity-resolver-core/dist/llm/providers.d.ts:45

***

### LLMResponse

Defined in: entity-resolver-core/dist/llm/providers.d.ts:47

#### Properties

##### content

```ts
readonly content: string;
```

Defined in: entity-resolver-core/dist/llm/providers.d.ts:48

##### usage

```ts
readonly usage: LLMUsage;
```

Defined in: entity-resolver-core/dist/llm/providers.d.ts:49

##### model

```ts
readonly model: string;
```

Defined in: entity-resolver-core/dist/llm/providers.d.ts:50

***

### LLMProvider

Defined in: entity-resolver-core/dist/llm/providers.d.ts:52

#### Properties

##### id

```ts
readonly id: string;
```

Defined in: entity-resolver-core/dist/llm/providers.d.ts:54

Stable identifier used in provenance and reports.

##### model

```ts
readonly model: string;
```

Defined in: entity-resolver-core/dist/llm/providers.d.ts:55

#### Methods

##### complete()

```ts
complete(request): Promise<LLMResponse>;
```

Defined in: entity-resolver-core/dist/llm/providers.d.ts:56

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `request` | [`LLMRequest`](#llmrequest) |

###### Returns

`Promise`\<[`LLMResponse`](#llmresponse)\>

***

### EmbeddingProviderConfig

Defined in: entity-resolver-core/dist/llm/providers.d.ts:58

#### Properties

##### kind

```ts
readonly kind: "openai-compatible" | "zhipu" | "openai" | "custom";
```

Defined in: entity-resolver-core/dist/llm/providers.d.ts:59

##### model

```ts
readonly model: string;
```

Defined in: entity-resolver-core/dist/llm/providers.d.ts:60

##### apiKey?

```ts
readonly optional apiKey?: string;
```

Defined in: entity-resolver-core/dist/llm/providers.d.ts:61

##### baseUrl?

```ts
readonly optional baseUrl?: string;
```

Defined in: entity-resolver-core/dist/llm/providers.d.ts:62

##### timeoutMs?

```ts
readonly optional timeoutMs?: number;
```

Defined in: entity-resolver-core/dist/llm/providers.d.ts:63

##### dimensions?

```ts
readonly optional dimensions?: number;
```

Defined in: entity-resolver-core/dist/llm/providers.d.ts:64

***

### EmbeddingProvider

Defined in: entity-resolver-core/dist/llm/providers.d.ts:66

#### Properties

##### id

```ts
readonly id: string;
```

Defined in: entity-resolver-core/dist/llm/providers.d.ts:67

##### model

```ts
readonly model: string;
```

Defined in: entity-resolver-core/dist/llm/providers.d.ts:68

##### dimensions

```ts
readonly dimensions: number;
```

Defined in: entity-resolver-core/dist/llm/providers.d.ts:69

#### Methods

##### embed()

```ts
embed(texts): Promise<number[][]>;
```

Defined in: entity-resolver-core/dist/llm/providers.d.ts:70

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `texts` | readonly `string`[] |

###### Returns

`Promise`\<`number`[][]\>

***

### IntentDefinition

Defined in: [entity-resolver-extract/src/context/intent-context.ts:26](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/context/intent-context.ts#L26)

A single intent definition.

#### Properties

##### name

```ts
name: string;
```

Defined in: [entity-resolver-extract/src/context/intent-context.ts:28](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/context/intent-context.ts#L28)

Intent name (e.g. "alarm", "reminder", "schedule")

##### fields

```ts
fields: IntentField[];
```

Defined in: [entity-resolver-extract/src/context/intent-context.ts:30](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/context/intent-context.ts#L30)

Fields relevant to this intent, in priority order

##### synonyms?

```ts
optional synonyms?: string[];
```

Defined in: [entity-resolver-extract/src/context/intent-context.ts:32](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/context/intent-context.ts#L32)

Synonyms for this intent (used for fuzzy matching)

##### defaults?

```ts
optional defaults?: Record<string, unknown>;
```

Defined in: [entity-resolver-extract/src/context/intent-context.ts:34](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/context/intent-context.ts#L34)

Default field values when not found in text

***

### IntentField

Defined in: [entity-resolver-extract/src/context/intent-context.ts:37](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/context/intent-context.ts#L37)

#### Properties

##### name

```ts
name: string;
```

Defined in: [entity-resolver-extract/src/context/intent-context.ts:39](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/context/intent-context.ts#L39)

Field name (matches schema field name)

##### type

```ts
type: string;
```

Defined in: [entity-resolver-extract/src/context/intent-context.ts:41](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/context/intent-context.ts#L41)

Expected type hint

##### boost

```ts
boost: number;
```

Defined in: [entity-resolver-extract/src/context/intent-context.ts:43](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/context/intent-context.ts#L43)

Confidence boost [0, 1] applied to pattern matches

##### required?

```ts
optional required?: boolean;
```

Defined in: [entity-resolver-extract/src/context/intent-context.ts:45](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/context/intent-context.ts#L45)

Is this field required for the intent to be valid?

##### synonyms?

```ts
optional synonyms?: string[];
```

Defined in: [entity-resolver-extract/src/context/intent-context.ts:47](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/context/intent-context.ts#L47)

Synonyms for field name (e.g. "time" ↔ "when", "at")

##### description?

```ts
optional description?: string;
```

Defined in: [entity-resolver-extract/src/context/intent-context.ts:49](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/context/intent-context.ts#L49)

Field description for LLM-enabled extraction (I16)

***

### IntentContextResult

Defined in: [entity-resolver-extract/src/context/intent-context.ts:55](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/context/intent-context.ts#L55)

Result of applying intent context to extraction.

#### Properties

##### intentName

```ts
intentName: string;
```

Defined in: [entity-resolver-extract/src/context/intent-context.ts:57](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/context/intent-context.ts#L57)

Intent name that was matched

##### prioritizedFields

```ts
prioritizedFields: FieldDescriptor[];
```

Defined in: [entity-resolver-extract/src/context/intent-context.ts:59](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/context/intent-context.ts#L59)

Fields sorted by intent priority

##### boosts

```ts
boosts: Record<string, number>;
```

Defined in: [entity-resolver-extract/src/context/intent-context.ts:61](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/context/intent-context.ts#L61)

Confidence boost per field name

##### defaults

```ts
defaults: Record<string, unknown>;
```

Defined in: [entity-resolver-extract/src/context/intent-context.ts:63](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/context/intent-context.ts#L63)

Default values per field name

##### requiredFields

```ts
requiredFields: string[];
```

Defined in: [entity-resolver-extract/src/context/intent-context.ts:65](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/context/intent-context.ts#L65)

Required fields that must be present

***

### ExtractionContext

Defined in: [entity-resolver-extract/src/context/slot-inheritance.ts:29](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/context/slot-inheritance.ts#L29)

Previous turn's extraction context.

#### Properties

##### values

```ts
values: Record<string, unknown>;
```

Defined in: [entity-resolver-extract/src/context/slot-inheritance.ts:31](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/context/slot-inheritance.ts#L31)

Extracted values from the previous turn

##### confidence

```ts
confidence: Record<string, number>;
```

Defined in: [entity-resolver-extract/src/context/slot-inheritance.ts:33](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/context/slot-inheritance.ts#L33)

Confidence scores from the previous turn

##### provenance

```ts
provenance: Record<string, "pattern" | "onnx" | "llm">;
```

Defined in: [entity-resolver-extract/src/context/slot-inheritance.ts:35](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/context/slot-inheritance.ts#L35)

Provenance per field

##### intentName?

```ts
optional intentName?: string;
```

Defined in: [entity-resolver-extract/src/context/slot-inheritance.ts:37](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/context/slot-inheritance.ts#L37)

The intent from the previous turn (optional)

##### normalizedText?

```ts
optional normalizedText?: string;
```

Defined in: [entity-resolver-extract/src/context/slot-inheritance.ts:39](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/context/slot-inheritance.ts#L39)

Normalized text from previous turn (optional)

***

### InheritResult

Defined in: [entity-resolver-extract/src/context/slot-inheritance.ts:114](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/context/slot-inheritance.ts#L114)

#### Properties

##### values

```ts
values: Record<string, unknown>;
```

Defined in: [entity-resolver-extract/src/context/slot-inheritance.ts:116](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/context/slot-inheritance.ts#L116)

Merged values (previous + new, with conflicts resolved)

##### inheritedFields

```ts
inheritedFields: string[];
```

Defined in: [entity-resolver-extract/src/context/slot-inheritance.ts:118](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/context/slot-inheritance.ts#L118)

Which fields came from inheritance (not new extraction)

##### modifiedFields

```ts
modifiedFields: string[];
```

Defined in: [entity-resolver-extract/src/context/slot-inheritance.ts:120](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/context/slot-inheritance.ts#L120)

Which fields were modified by this turn

##### canceled

```ts
canceled: boolean;
```

Defined in: [entity-resolver-extract/src/context/slot-inheritance.ts:122](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/context/slot-inheritance.ts#L122)

Whether the user canceled the action

***

### Candidate

Defined in: [entity-resolver-extract/src/document/candidates.ts:20](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/document/candidates.ts#L20)

#### Properties

##### value

```ts
readonly value: string;
```

Defined in: [entity-resolver-extract/src/document/candidates.ts:21](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/document/candidates.ts#L21)

##### raw

```ts
readonly raw: string;
```

Defined in: [entity-resolver-extract/src/document/candidates.ts:22](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/document/candidates.ts#L22)

##### charStart

```ts
readonly charStart: number;
```

Defined in: [entity-resolver-extract/src/document/candidates.ts:23](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/document/candidates.ts#L23)

##### charEnd

```ts
readonly charEnd: number;
```

Defined in: [entity-resolver-extract/src/document/candidates.ts:24](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/document/candidates.ts#L24)

##### confidence

```ts
readonly confidence: number;
```

Defined in: [entity-resolver-extract/src/document/candidates.ts:25](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/document/candidates.ts#L25)

##### extractor

```ts
readonly extractor: string;
```

Defined in: [entity-resolver-extract/src/document/candidates.ts:26](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/document/candidates.ts#L26)

##### evidence

```ts
readonly evidence: string;
```

Defined in: [entity-resolver-extract/src/document/candidates.ts:27](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/document/candidates.ts#L27)

***

### PageInput

Defined in: [entity-resolver-extract/src/document/chunker.ts:20](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/document/chunker.ts#L20)

#### Properties

##### page

```ts
readonly page: number;
```

Defined in: [entity-resolver-extract/src/document/chunker.ts:21](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/document/chunker.ts#L21)

##### width

```ts
readonly width: number;
```

Defined in: [entity-resolver-extract/src/document/chunker.ts:22](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/document/chunker.ts#L22)

##### height

```ts
readonly height: number;
```

Defined in: [entity-resolver-extract/src/document/chunker.ts:23](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/document/chunker.ts#L23)

##### items

```ts
readonly items: readonly TextItem[];
```

Defined in: [entity-resolver-extract/src/document/chunker.ts:24](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/document/chunker.ts#L24)

***

### ChunkOptions

Defined in: [entity-resolver-extract/src/document/chunker.ts:27](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/document/chunker.ts#L27)

#### Properties

##### maxChars?

```ts
readonly optional maxChars?: number;
```

Defined in: [entity-resolver-extract/src/document/chunker.ts:29](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/document/chunker.ts#L29)

Maximum characters per chunk. Default 1200.

##### overlapChars?

```ts
readonly optional overlapChars?: number;
```

Defined in: [entity-resolver-extract/src/document/chunker.ts:31](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/document/chunker.ts#L31)

Characters repeated from the previous chunk. Default 120.

##### minChars?

```ts
readonly optional minChars?: number;
```

Defined in: [entity-resolver-extract/src/document/chunker.ts:33](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/document/chunker.ts#L33)

Minimum characters per chunk (except the tail). Default 40.

***

### FieldScore

Defined in: [entity-resolver-extract/src/document/evaluate.ts:22](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/document/evaluate.ts#L22)

#### Properties

##### field

```ts
readonly field: string;
```

Defined in: [entity-resolver-extract/src/document/evaluate.ts:23](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/document/evaluate.ts#L23)

##### tp

```ts
readonly tp: number;
```

Defined in: [entity-resolver-extract/src/document/evaluate.ts:24](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/document/evaluate.ts#L24)

##### fp

```ts
readonly fp: number;
```

Defined in: [entity-resolver-extract/src/document/evaluate.ts:25](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/document/evaluate.ts#L25)

##### fn

```ts
readonly fn: number;
```

Defined in: [entity-resolver-extract/src/document/evaluate.ts:26](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/document/evaluate.ts#L26)

##### precision

```ts
readonly precision: number;
```

Defined in: [entity-resolver-extract/src/document/evaluate.ts:27](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/document/evaluate.ts#L27)

##### recall

```ts
readonly recall: number;
```

Defined in: [entity-resolver-extract/src/document/evaluate.ts:28](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/document/evaluate.ts#L28)

##### f1

```ts
readonly f1: number;
```

Defined in: [entity-resolver-extract/src/document/evaluate.ts:29](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/document/evaluate.ts#L29)

***

### ScoreSummary

Defined in: [entity-resolver-extract/src/document/evaluate.ts:32](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/document/evaluate.ts#L32)

#### Properties

##### perField

```ts
readonly perField: readonly FieldScore[];
```

Defined in: [entity-resolver-extract/src/document/evaluate.ts:33](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/document/evaluate.ts#L33)

##### macroF1

```ts
readonly macroF1: number;
```

Defined in: [entity-resolver-extract/src/document/evaluate.ts:34](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/document/evaluate.ts#L34)

##### microF1

```ts
readonly microF1: number;
```

Defined in: [entity-resolver-extract/src/document/evaluate.ts:35](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/document/evaluate.ts#L35)

##### microPrecision

```ts
readonly microPrecision: number;
```

Defined in: [entity-resolver-extract/src/document/evaluate.ts:36](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/document/evaluate.ts#L36)

##### microRecall

```ts
readonly microRecall: number;
```

Defined in: [entity-resolver-extract/src/document/evaluate.ts:37](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/document/evaluate.ts#L37)

##### documents

```ts
readonly documents: number;
```

Defined in: [entity-resolver-extract/src/document/evaluate.ts:38](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/document/evaluate.ts#L38)

***

### ExtractionCalibrationPoint

Defined in: [entity-resolver-extract/src/document/evaluate.ts:154](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/document/evaluate.ts#L154)

#### Properties

##### confidence

```ts
readonly confidence: number;
```

Defined in: [entity-resolver-extract/src/document/evaluate.ts:155](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/document/evaluate.ts#L155)

##### correct

```ts
readonly correct: boolean;
```

Defined in: [entity-resolver-extract/src/document/evaluate.ts:156](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/document/evaluate.ts#L156)

***

### DocumentExtractOptions

Defined in: [entity-resolver-extract/src/document/extract-document.ts:58](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/document/extract-document.ts#L58)

#### Properties

##### fields

```ts
readonly fields: readonly FieldSpec[];
```

Defined in: [entity-resolver-extract/src/document/extract-document.ts:59](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/document/extract-document.ts#L59)

##### provider?

```ts
readonly optional provider?: LLMProvider;
```

Defined in: [entity-resolver-extract/src/document/extract-document.ts:61](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/document/extract-document.ts#L61)

Omit to run in deterministic-only mode (no network, no tokens).

##### chunking?

```ts
readonly optional chunking?: ChunkOptions;
```

Defined in: [entity-resolver-extract/src/document/extract-document.ts:62](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/document/extract-document.ts#L62)

##### maxLlmChunks?

```ts
readonly optional maxLlmChunks?: number;
```

Defined in: [entity-resolver-extract/src/document/extract-document.ts:64](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/document/extract-document.ts#L64)

Maximum chunks sent to the model per document. Default 3.

##### maxLlmChars?

```ts
readonly optional maxLlmChars?: number;
```

Defined in: [entity-resolver-extract/src/document/extract-document.ts:66](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/document/extract-document.ts#L66)

Maximum total characters sent to the model per document. Default 6000.

##### minConfidence?

```ts
readonly optional minConfidence?: number;
```

Defined in: [entity-resolver-extract/src/document/extract-document.ts:68](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/document/extract-document.ts#L68)

Fields below this confidence are reported as abstained. Default 0.5.

##### reaskOnInvalid?

```ts
readonly optional reaskOnInvalid?: boolean;
```

Defined in: [entity-resolver-extract/src/document/extract-document.ts:70](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/document/extract-document.ts#L70)

One corrective retry when the payload fails schema validation. Default true.

##### schemaVersion?

```ts
readonly optional schemaVersion?: string;
```

Defined in: [entity-resolver-extract/src/document/extract-document.ts:71](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/document/extract-document.ts#L71)

##### embeddingProvider?

```ts
readonly optional embeddingProvider?: EmbeddingProvider;
```

Defined in: [entity-resolver-extract/src/document/extract-document.ts:73](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/document/extract-document.ts#L73)

Optional chunk ranking signal. Falls back to lexical scoring.

##### pricing?

```ts
readonly optional pricing?: Pricing;
```

Defined in: [entity-resolver-extract/src/document/extract-document.ts:75](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/document/extract-document.ts#L75)

Cost table used for reporting; defaults to zero.

##### maxTokensPerCall?

```ts
readonly optional maxTokensPerCall?: number;
```

Defined in: [entity-resolver-extract/src/document/extract-document.ts:76](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/document/extract-document.ts#L76)

***

### Alignment

Defined in: [entity-resolver-extract/src/document/grounding.ts:18](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/document/grounding.ts#L18)

#### Properties

##### status

```ts
readonly status: AlignmentStatus;
```

Defined in: [entity-resolver-extract/src/document/grounding.ts:19](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/document/grounding.ts#L19)

##### charStart

```ts
readonly charStart: number;
```

Defined in: [entity-resolver-extract/src/document/grounding.ts:20](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/document/grounding.ts#L20)

##### charEnd

```ts
readonly charEnd: number;
```

Defined in: [entity-resolver-extract/src/document/grounding.ts:21](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/document/grounding.ts#L21)

***

### NormalizedPhone

Defined in: [entity-resolver-extract/src/document/normalize.ts:14](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/document/normalize.ts#L14)

#### Properties

##### e164

```ts
readonly e164: string | null;
```

Defined in: [entity-resolver-extract/src/document/normalize.ts:16](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/document/normalize.ts#L16)

E.164 form when the country could be inferred, otherwise null.

##### digits

```ts
readonly digits: string;
```

Defined in: [entity-resolver-extract/src/document/normalize.ts:17](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/document/normalize.ts#L17)

##### extension

```ts
readonly extension: string | null;
```

Defined in: [entity-resolver-extract/src/document/normalize.ts:18](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/document/normalize.ts#L18)

##### kind

```ts
readonly kind: PhoneKind;
```

Defined in: [entity-resolver-extract/src/document/normalize.ts:19](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/document/normalize.ts#L19)

***

### ReadingOrderOptions

Defined in: [entity-resolver-extract/src/document/reading-order.ts:20](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/document/reading-order.ts#L20)

#### Properties

##### minGapRatio?

```ts
readonly optional minGapRatio?: number;
```

Defined in: [entity-resolver-extract/src/document/reading-order.ts:25](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/document/reading-order.ts#L25)

Minimum gutter width as a fraction of the region's width (for vertical
cuts) or height (for horizontal cuts). Default 0.02.

##### lineOverlapRatio?

```ts
readonly optional lineOverlapRatio?: number;
```

Defined in: [entity-resolver-extract/src/document/reading-order.ts:30](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/document/reading-order.ts#L30)

Minimum vertical overlap (fraction of the shorter item) for two items to
be considered part of the same line. Default 0.5.

***

### ValidationIssue

Defined in: [entity-resolver-extract/src/document/schema.ts:17](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/document/schema.ts#L17)

#### Properties

##### path

```ts
readonly path: string;
```

Defined in: [entity-resolver-extract/src/document/schema.ts:18](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/document/schema.ts#L18)

##### message

```ts
readonly message: string;
```

Defined in: [entity-resolver-extract/src/document/schema.ts:19](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/document/schema.ts#L19)

***

### ValidationResult

Defined in: [entity-resolver-extract/src/document/schema.ts:22](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/document/schema.ts#L22)

#### Properties

##### valid

```ts
readonly valid: boolean;
```

Defined in: [entity-resolver-extract/src/document/schema.ts:23](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/document/schema.ts#L23)

##### issues

```ts
readonly issues: readonly ValidationIssue[];
```

Defined in: [entity-resolver-extract/src/document/schema.ts:24](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/document/schema.ts#L24)

***

### PayloadField

Defined in: [entity-resolver-extract/src/document/schema.ts:28](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/document/schema.ts#L28)

One accepted field entry parsed from a model response.

#### Properties

##### name

```ts
readonly name: string;
```

Defined in: [entity-resolver-extract/src/document/schema.ts:29](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/document/schema.ts#L29)

##### value

```ts
readonly value: string | number | boolean | readonly string[] | null;
```

Defined in: [entity-resolver-extract/src/document/schema.ts:30](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/document/schema.ts#L30)

##### evidence

```ts
readonly evidence: readonly string[];
```

Defined in: [entity-resolver-extract/src/document/schema.ts:38](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/document/schema.ts#L38)

Verbatim source spans supporting the value.

One span per value is the honest shape for a multi-valued field: two phone
numbers in different sections cannot both appear inside a single quote, and
requiring that made correct answers unverifiable.

##### confidence

```ts
readonly confidence: number | null;
```

Defined in: [entity-resolver-extract/src/document/schema.ts:39](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/document/schema.ts#L39)

***

### BBox

Defined in: [entity-resolver-extract/src/document/types.ts:20](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/document/types.ts#L20)

Axis-aligned bounding box in page coordinates (origin: top-left).

#### Properties

##### x0

```ts
readonly x0: number;
```

Defined in: [entity-resolver-extract/src/document/types.ts:21](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/document/types.ts#L21)

##### y0

```ts
readonly y0: number;
```

Defined in: [entity-resolver-extract/src/document/types.ts:22](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/document/types.ts#L22)

##### x1

```ts
readonly x1: number;
```

Defined in: [entity-resolver-extract/src/document/types.ts:23](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/document/types.ts#L23)

##### y1

```ts
readonly y1: number;
```

Defined in: [entity-resolver-extract/src/document/types.ts:24](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/document/types.ts#L24)

***

### TextItem

Defined in: [entity-resolver-extract/src/document/types.ts:28](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/document/types.ts#L28)

A single positioned text run produced by a parser or OCR engine.

#### Properties

##### text

```ts
readonly text: string;
```

Defined in: [entity-resolver-extract/src/document/types.ts:29](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/document/types.ts#L29)

##### bbox

```ts
readonly bbox: BBox;
```

Defined in: [entity-resolver-extract/src/document/types.ts:30](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/document/types.ts#L30)

***

### Page

Defined in: [entity-resolver-extract/src/document/types.ts:34](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/document/types.ts#L34)

One page of a parsed document. Plain text inputs use a synthetic page.

#### Properties

##### page

```ts
readonly page: number;
```

Defined in: [entity-resolver-extract/src/document/types.ts:35](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/document/types.ts#L35)

##### width

```ts
readonly width: number;
```

Defined in: [entity-resolver-extract/src/document/types.ts:36](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/document/types.ts#L36)

##### height

```ts
readonly height: number;
```

Defined in: [entity-resolver-extract/src/document/types.ts:37](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/document/types.ts#L37)

##### items

```ts
readonly items: readonly TextItem[];
```

Defined in: [entity-resolver-extract/src/document/types.ts:38](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/document/types.ts#L38)

***

### TextBlock

Defined in: [entity-resolver-extract/src/document/types.ts:42](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/document/types.ts#L42)

A layout block in reading order, with global character offsets.

#### Properties

##### id

```ts
readonly id: string;
```

Defined in: [entity-resolver-extract/src/document/types.ts:43](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/document/types.ts#L43)

##### page

```ts
readonly page: number;
```

Defined in: [entity-resolver-extract/src/document/types.ts:44](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/document/types.ts#L44)

##### text

```ts
readonly text: string;
```

Defined in: [entity-resolver-extract/src/document/types.ts:45](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/document/types.ts#L45)

##### charStart

```ts
readonly charStart: number;
```

Defined in: [entity-resolver-extract/src/document/types.ts:46](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/document/types.ts#L46)

##### charEnd

```ts
readonly charEnd: number;
```

Defined in: [entity-resolver-extract/src/document/types.ts:47](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/document/types.ts#L47)

##### order

```ts
readonly order: number;
```

Defined in: [entity-resolver-extract/src/document/types.ts:48](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/document/types.ts#L48)

***

### DocumentIR

Defined in: [entity-resolver-extract/src/document/types.ts:52](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/document/types.ts#L52)

Format-neutral intermediate representation of a document.

#### Properties

##### text

```ts
readonly text: string;
```

Defined in: [entity-resolver-extract/src/document/types.ts:54](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/document/types.ts#L54)

Concatenated document text. All block/chunk offsets index into this.

##### pages

```ts
readonly pages: readonly Page[];
```

Defined in: [entity-resolver-extract/src/document/types.ts:55](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/document/types.ts#L55)

##### blocks

```ts
readonly blocks: readonly TextBlock[];
```

Defined in: [entity-resolver-extract/src/document/types.ts:56](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/document/types.ts#L56)

##### source

```ts
readonly source: "plain" | "pages" | "pdf";
```

Defined in: [entity-resolver-extract/src/document/types.ts:57](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/document/types.ts#L57)

***

### Chunk

Defined in: [entity-resolver-extract/src/document/types.ts:61](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/document/types.ts#L61)

A contiguous window over [DocumentIR.text](#text-2).

#### Properties

##### id

```ts
readonly id: string;
```

Defined in: [entity-resolver-extract/src/document/types.ts:62](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/document/types.ts#L62)

##### text

```ts
readonly text: string;
```

Defined in: [entity-resolver-extract/src/document/types.ts:63](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/document/types.ts#L63)

##### charStart

```ts
readonly charStart: number;
```

Defined in: [entity-resolver-extract/src/document/types.ts:64](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/document/types.ts#L64)

##### charEnd

```ts
readonly charEnd: number;
```

Defined in: [entity-resolver-extract/src/document/types.ts:65](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/document/types.ts#L65)

##### page

```ts
readonly page: number | null;
```

Defined in: [entity-resolver-extract/src/document/types.ts:67](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/document/types.ts#L67)

Page number the chunk starts on, or null when unknown.

***

### FieldSpec

Defined in: [entity-resolver-extract/src/document/types.ts:71](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/document/types.ts#L71)

Declarative description of one field to extract.

#### Properties

##### name

```ts
readonly name: string;
```

Defined in: [entity-resolver-extract/src/document/types.ts:72](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/document/types.ts#L72)

##### type

```ts
readonly type: FieldType;
```

Defined in: [entity-resolver-extract/src/document/types.ts:73](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/document/types.ts#L73)

##### description

```ts
readonly description: string;
```

Defined in: [entity-resolver-extract/src/document/types.ts:75](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/document/types.ts#L75)

Model-facing definition. Be specific: it is the only schema the LLM sees.

##### label?

```ts
readonly optional label?: string;
```

Defined in: [entity-resolver-extract/src/document/types.ts:77](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/document/types.ts#L77)

Optional short label used in compact prompts to save tokens.

##### required?

```ts
readonly optional required?: boolean;
```

Defined in: [entity-resolver-extract/src/document/types.ts:78](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/document/types.ts#L78)

##### multi?

```ts
readonly optional multi?: boolean;
```

Defined in: [entity-resolver-extract/src/document/types.ts:80](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/document/types.ts#L80)

True when several values may legitimately occur (e.g. multiple phones).

##### examples?

```ts
readonly optional examples?: readonly string[];
```

Defined in: [entity-resolver-extract/src/document/types.ts:81](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/document/types.ts#L81)

##### enumValues?

```ts
readonly optional enumValues?: readonly string[];
```

Defined in: [entity-resolver-extract/src/document/types.ts:82](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/document/types.ts#L82)

##### threshold?

```ts
readonly optional threshold?: number;
```

Defined in: [entity-resolver-extract/src/document/types.ts:84](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/document/types.ts#L84)

Minimum accepted confidence before the field is reported as abstained.

***

### Provenance

Defined in: [entity-resolver-extract/src/document/types.ts:88](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/document/types.ts#L88)

Where a value came from, at character granularity.

#### Properties

##### page?

```ts
readonly optional page?: number;
```

Defined in: [entity-resolver-extract/src/document/types.ts:89](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/document/types.ts#L89)

##### bbox?

```ts
readonly optional bbox?: BBox;
```

Defined in: [entity-resolver-extract/src/document/types.ts:90](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/document/types.ts#L90)

##### charStart?

```ts
readonly optional charStart?: number;
```

Defined in: [entity-resolver-extract/src/document/types.ts:91](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/document/types.ts#L91)

##### charEnd?

```ts
readonly optional charEnd?: number;
```

Defined in: [entity-resolver-extract/src/document/types.ts:92](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/document/types.ts#L92)

##### chunkId?

```ts
readonly optional chunkId?: string;
```

Defined in: [entity-resolver-extract/src/document/types.ts:93](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/document/types.ts#L93)

***

### FieldResult

Defined in: [entity-resolver-extract/src/document/types.ts:97](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/document/types.ts#L97)

Result for one field.

#### Properties

##### value

```ts
readonly value: unknown;
```

Defined in: [entity-resolver-extract/src/document/types.ts:98](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/document/types.ts#L98)

##### confidence

```ts
readonly confidence: number;
```

Defined in: [entity-resolver-extract/src/document/types.ts:100](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/document/types.ts#L100)

Calibrated confidence in [0, 1].

##### status

```ts
readonly status: FieldStatus;
```

Defined in: [entity-resolver-extract/src/document/types.ts:101](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/document/types.ts#L101)

##### extractor

```ts
readonly extractor: string;
```

Defined in: [entity-resolver-extract/src/document/types.ts:103](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/document/types.ts#L103)

Extractor that produced the accepted value ("pattern:email", "llm", ...).

##### provenance

```ts
readonly provenance: Provenance;
```

Defined in: [entity-resolver-extract/src/document/types.ts:104](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/document/types.ts#L104)

##### schemaVersion

```ts
readonly schemaVersion: string;
```

Defined in: [entity-resolver-extract/src/document/types.ts:105](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/document/types.ts#L105)

##### evidence?

```ts
readonly optional evidence?: string;
```

Defined in: [entity-resolver-extract/src/document/types.ts:107](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/document/types.ts#L107)

Verbatim source text that supports the value.

##### normalized?

```ts
readonly optional normalized?: unknown;
```

Defined in: [entity-resolver-extract/src/document/types.ts:109](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/document/types.ts#L109)

Normalized form of the value (phone -> E.164, date -> ISO 8601).

##### missingReason?

```ts
readonly optional missingReason?: string;
```

Defined in: [entity-resolver-extract/src/document/types.ts:111](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/document/types.ts#L111)

Populated for non-ok statuses. Never used to mask a failure.

***

### CostReport

Defined in: [entity-resolver-extract/src/document/types.ts:115](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/document/types.ts#L115)

Token and cost accounting for one document.

#### Properties

##### calls

```ts
readonly calls: number;
```

Defined in: [entity-resolver-extract/src/document/types.ts:116](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/document/types.ts#L116)

##### promptTokens

```ts
readonly promptTokens: number;
```

Defined in: [entity-resolver-extract/src/document/types.ts:117](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/document/types.ts#L117)

##### completionTokens

```ts
readonly completionTokens: number;
```

Defined in: [entity-resolver-extract/src/document/types.ts:118](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/document/types.ts#L118)

##### totalTokens

```ts
readonly totalTokens: number;
```

Defined in: [entity-resolver-extract/src/document/types.ts:119](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/document/types.ts#L119)

##### estimatedUsd

```ts
readonly estimatedUsd: number;
```

Defined in: [entity-resolver-extract/src/document/types.ts:121](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/document/types.ts#L121)

USD estimate from the provider pricing table; 0 for deterministic runs.

***

### DocumentExtractionResult

Defined in: [entity-resolver-extract/src/document/types.ts:125](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/document/types.ts#L125)

Aggregate result of a document extraction.

#### Properties

##### fields

```ts
readonly fields: Readonly<Record<string, FieldResult>>;
```

Defined in: [entity-resolver-extract/src/document/types.ts:126](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/document/types.ts#L126)

##### text

```ts
readonly text: string;
```

Defined in: [entity-resolver-extract/src/document/types.ts:127](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/document/types.ts#L127)

##### schemaVersion

```ts
readonly schemaVersion: string;
```

Defined in: [entity-resolver-extract/src/document/types.ts:128](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/document/types.ts#L128)

##### chunks

```ts
readonly chunks: number;
```

Defined in: [entity-resolver-extract/src/document/types.ts:129](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/document/types.ts#L129)

##### cost

```ts
readonly cost: CostReport;
```

Defined in: [entity-resolver-extract/src/document/types.ts:130](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/document/types.ts#L130)

***

### ExtractionResult

Defined in: [entity-resolver-extract/src/extractor.ts:38](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/extractor.ts#L38)

#### Properties

##### values

```ts
values: Record<string, unknown>;
```

Defined in: [entity-resolver-extract/src/extractor.ts:40](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/extractor.ts#L40)

The extracted field values, keyed by schema field name

##### provenance

```ts
provenance: Record<string, "pattern" | "onnx" | "llm">;
```

Defined in: [entity-resolver-extract/src/extractor.ts:42](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/extractor.ts#L42)

Which layer produced each field

##### confidence

```ts
confidence: Record<string, number>;
```

Defined in: [entity-resolver-extract/src/extractor.ts:44](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/extractor.ts#L44)

Per-field confidence scores [0, 1]

##### normalizedText

```ts
normalizedText: string;
```

Defined in: [entity-resolver-extract/src/extractor.ts:46](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/extractor.ts#L46)

Input text after normalization

***

### FieldDescriptor

Defined in: [entity-resolver-extract/src/extractor.ts:54](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/extractor.ts#L54)

Schema field descriptor �? minimal representation derived from
zod schema introspection. In I13 this is manually constructed;
in I16 it will be auto-derived from actual zod schemas.

#### Properties

##### name

```ts
name: string;
```

Defined in: [entity-resolver-extract/src/extractor.ts:56](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/extractor.ts#L56)

Field name (from schema key)

##### type

```ts
type: string;
```

Defined in: [entity-resolver-extract/src/extractor.ts:58](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/extractor.ts#L58)

Expected type: 'string' | 'number' | 'boolean' | 'date' | 'email' | 'phone' | 'url' | etc.

##### description?

```ts
optional description?: string;
```

Defined in: [entity-resolver-extract/src/extractor.ts:60](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/extractor.ts#L60)

Human-readable description (from .describe() or field name)

##### required?

```ts
optional required?: boolean;
```

Defined in: [entity-resolver-extract/src/extractor.ts:62](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/extractor.ts#L62)

Whether this field is required

***

### ExtractOptions

Defined in: [entity-resolver-extract/src/extractor.ts:65](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/extractor.ts#L65)

#### Properties

##### intent?

```ts
optional intent?: string;
```

Defined in: [entity-resolver-extract/src/extractor.ts:67](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/extractor.ts#L67)

Intent name for intent-enhanced mode (I15)

##### previousResult?

```ts
optional previousResult?: ExtractionResult;
```

Defined in: [entity-resolver-extract/src/extractor.ts:69](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/extractor.ts#L69)

Previous extraction result for slot inheritance (I15)

##### previousContext?

```ts
optional previousContext?: ExtractionContext;
```

Defined in: [entity-resolver-extract/src/extractor.ts:71](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/extractor.ts#L71)

Previous context for multi-turn dialog (I15)

##### registry?

```ts
optional registry?: PatternRegistry;
```

Defined in: [entity-resolver-extract/src/extractor.ts:73](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/extractor.ts#L73)

Custom PatternRegistry �? if not provided, builtins are used

##### enableOnnx?

```ts
optional enableOnnx?: boolean;
```

Defined in: [entity-resolver-extract/src/extractor.ts:75](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/extractor.ts#L75)

Enable ONNX NER layer (I16)

##### enableLlm?

```ts
optional enableLlm?: boolean;
```

Defined in: [entity-resolver-extract/src/extractor.ts:77](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/extractor.ts#L77)

Enable LLM fallback (I16)

##### \_onnxInjection?

```ts
optional _onnxInjection?: Map<string, FieldExtraction>;
```

Defined in: [entity-resolver-extract/src/extractor.ts:83](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/extractor.ts#L83)

**`Internal`**

Inject ONNX extraction results for testing. (I16 �? internal test hook)
Maps field name �? FieldExtraction.

##### \_llmInjection?

```ts
optional _llmInjection?: Map<string, FieldExtraction>;
```

Defined in: [entity-resolver-extract/src/extractor.ts:89](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/extractor.ts#L89)

**`Internal`**

Inject LLM extraction results for testing. (I16 �? internal test hook)
Maps field name �? FieldExtraction.

***

### LLMExtractOptions

Defined in: [entity-resolver-extract/src/llm/llm-extractor.ts:65](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/llm/llm-extractor.ts#L65)

#### Properties

##### provider?

```ts
readonly optional provider?: LLMProvider;
```

Defined in: [entity-resolver-extract/src/llm/llm-extractor.ts:67](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/llm/llm-extractor.ts#L67)

Preferred: an explicit provider instance.

##### apiKey?

```ts
readonly optional apiKey?: string;
```

Defined in: [entity-resolver-extract/src/llm/llm-extractor.ts:69](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/llm/llm-extractor.ts#L69)

Legacy: API key. Defaults to `DEEPSEEK_API_KEY` when no provider is given.

##### apiUrl?

```ts
readonly optional apiUrl?: string;
```

Defined in: [entity-resolver-extract/src/llm/llm-extractor.ts:71](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/llm/llm-extractor.ts#L71)

Legacy: endpoint. Defaults to the DeepSeek preset.

##### model?

```ts
readonly optional model?: string;
```

Defined in: [entity-resolver-extract/src/llm/llm-extractor.ts:73](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/llm/llm-extractor.ts#L73)

Legacy: model id. Defaults to `deepseek-chat`.

##### maxRetries?

```ts
readonly optional maxRetries?: number;
```

Defined in: [entity-resolver-extract/src/llm/llm-extractor.ts:74](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/llm/llm-extractor.ts#L74)

##### pricing?

```ts
readonly optional pricing?: Pricing;
```

Defined in: [entity-resolver-extract/src/llm/llm-extractor.ts:75](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/llm/llm-extractor.ts#L75)

***

### LLMExtractResult

Defined in: [entity-resolver-extract/src/llm/llm-extractor.ts:78](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/llm/llm-extractor.ts#L78)

#### Properties

##### attempted

```ts
readonly attempted: boolean;
```

Defined in: [entity-resolver-extract/src/llm/llm-extractor.ts:79](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/llm/llm-extractor.ts#L79)

##### values

```ts
readonly values: Record<string, unknown> | null;
```

Defined in: [entity-resolver-extract/src/llm/llm-extractor.ts:80](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/llm/llm-extractor.ts#L80)

##### confidence

```ts
readonly confidence: number;
```

Defined in: [entity-resolver-extract/src/llm/llm-extractor.ts:81](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/llm/llm-extractor.ts#L81)

##### error?

```ts
readonly optional error?: string;
```

Defined in: [entity-resolver-extract/src/llm/llm-extractor.ts:82](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/llm/llm-extractor.ts#L82)

##### usage?

```ts
readonly optional usage?: {
  promptTokens: number;
  completionTokens: number;
};
```

Defined in: [entity-resolver-extract/src/llm/llm-extractor.ts:83](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/llm/llm-extractor.ts#L83)

###### promptTokens

```ts
readonly promptTokens: number;
```

###### completionTokens

```ts
readonly completionTokens: number;
```

##### costUsd?

```ts
readonly optional costUsd?: number;
```

Defined in: [entity-resolver-extract/src/llm/llm-extractor.ts:84](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/llm/llm-extractor.ts#L84)

##### providerId?

```ts
readonly optional providerId?: string;
```

Defined in: [entity-resolver-extract/src/llm/llm-extractor.ts:85](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/llm/llm-extractor.ts#L85)

***

### CoercionResult

Defined in: [entity-resolver-extract/src/normalization/type-coercion.ts:28](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/normalization/type-coercion.ts#L28)

#### Properties

##### value

```ts
value: unknown;
```

Defined in: [entity-resolver-extract/src/normalization/type-coercion.ts:30](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/normalization/type-coercion.ts#L30)

The coerced value in its target type, or null if coercion failed

##### success

```ts
success: boolean;
```

Defined in: [entity-resolver-extract/src/normalization/type-coercion.ts:32](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/normalization/type-coercion.ts#L32)

Whether the coercion was successful

##### rawValue

```ts
rawValue: unknown;
```

Defined in: [entity-resolver-extract/src/normalization/type-coercion.ts:34](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/normalization/type-coercion.ts#L34)

The original raw value

##### targetType

```ts
targetType: CoercionTarget;
```

Defined in: [entity-resolver-extract/src/normalization/type-coercion.ts:36](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/normalization/type-coercion.ts#L36)

Target type attempted

***

### OnnxExtractResult

Defined in: [entity-resolver-extract/src/onnx/ner-adapter.ts:17](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/onnx/ner-adapter.ts#L17)

#### Properties

##### values

```ts
readonly values: Record<string, unknown> | null;
```

Defined in: [entity-resolver-extract/src/onnx/ner-adapter.ts:18](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/onnx/ner-adapter.ts#L18)

##### confidence

```ts
readonly confidence: number;
```

Defined in: [entity-resolver-extract/src/onnx/ner-adapter.ts:19](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/onnx/ner-adapter.ts#L19)

***

### FieldExtraction

Defined in: [entity-resolver-extract/src/pattern/pattern-extractor.ts:14](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/pattern/pattern-extractor.ts#L14)

#### Properties

##### field

```ts
field: string;
```

Defined in: [entity-resolver-extract/src/pattern/pattern-extractor.ts:16](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/pattern/pattern-extractor.ts#L16)

Field name (from schema)

##### match

```ts
match: PatternMatch | null;
```

Defined in: [entity-resolver-extract/src/pattern/pattern-extractor.ts:18](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/pattern/pattern-extractor.ts#L18)

Best match for this field, or null if no pattern matched

##### fieldType

```ts
fieldType: string;
```

Defined in: [entity-resolver-extract/src/pattern/pattern-extractor.ts:20](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/pattern/pattern-extractor.ts#L20)

The field type used for lookup (e.g. 'email', 'phone')

***

### PatternExtractionResult

Defined in: [entity-resolver-extract/src/pattern/pattern-extractor.ts:23](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/pattern/pattern-extractor.ts#L23)

#### Properties

##### fields

```ts
fields: Map<string, FieldExtraction>;
```

Defined in: [entity-resolver-extract/src/pattern/pattern-extractor.ts:25](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/pattern/pattern-extractor.ts#L25)

Per-field extraction results

##### matched

```ts
matched: string[];
```

Defined in: [entity-resolver-extract/src/pattern/pattern-extractor.ts:27](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/pattern/pattern-extractor.ts#L27)

Fields successfully extracted

##### unmatched

```ts
unmatched: string[];
```

Defined in: [entity-resolver-extract/src/pattern/pattern-extractor.ts:29](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/pattern/pattern-extractor.ts#L29)

Fields that could not be matched by patterns

***

### PatternMatcher

Defined in: [entity-resolver-extract/src/pattern/pattern-registry.ts:20](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/pattern/pattern-registry.ts#L20)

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

Defined in: [entity-resolver-extract/src/pattern/pattern-registry.ts:22](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/pattern/pattern-registry.ts#L22)

Human-readable name for diagnostics

##### extract

```ts
extract: (text) => PatternMatch[];
```

Defined in: [entity-resolver-extract/src/pattern/pattern-registry.ts:28](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/pattern/pattern-registry.ts#L28)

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

Defined in: [entity-resolver-extract/src/pattern/pattern-registry.ts:31](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/pattern/pattern-registry.ts#L31)

#### Properties

##### value

```ts
value: unknown;
```

Defined in: [entity-resolver-extract/src/pattern/pattern-registry.ts:33](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/pattern/pattern-registry.ts#L33)

The extracted value in its native type (string, number, boolean, Date)

##### confidence

```ts
confidence: number;
```

Defined in: [entity-resolver-extract/src/pattern/pattern-registry.ts:35](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/pattern/pattern-registry.ts#L35)

Confidence score [0, 1]

##### matchedText

```ts
matchedText: string;
```

Defined in: [entity-resolver-extract/src/pattern/pattern-registry.ts:37](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/pattern/pattern-registry.ts#L37)

The raw substring that matched

##### offset

```ts
offset: number;
```

Defined in: [entity-resolver-extract/src/pattern/pattern-registry.ts:39](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/pattern/pattern-registry.ts#L39)

Character offset in the original text

***

### PatternRegistration

Defined in: [entity-resolver-extract/src/pattern/pattern-registry.ts:42](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/pattern/pattern-registry.ts#L42)

#### Properties

##### matcher

```ts
matcher: PatternMatcher;
```

Defined in: [entity-resolver-extract/src/pattern/pattern-registry.ts:43](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/pattern/pattern-registry.ts#L43)

##### priority

```ts
priority: number;
```

Defined in: [entity-resolver-extract/src/pattern/pattern-registry.ts:44](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/pattern/pattern-registry.ts#L44)

***

### TemporalResult

Defined in: [entity-resolver-extract/src/temporal/parser.ts:44](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/temporal/parser.ts#L44)

#### Properties

##### date

```ts
date: string | null;
```

Defined in: [entity-resolver-extract/src/temporal/parser.ts:46](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/temporal/parser.ts#L46)

ISO 8601 date string (YYYY-MM-DD)

##### time

```ts
time: string | null;
```

Defined in: [entity-resolver-extract/src/temporal/parser.ts:48](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/temporal/parser.ts#L48)

ISO 8601 time string (HH:MM:SS) or null if only date

##### datetime

```ts
datetime: string | null;
```

Defined in: [entity-resolver-extract/src/temporal/parser.ts:50](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/temporal/parser.ts#L50)

Full ISO 8601 datetime string or null

##### matchedText

```ts
matchedText: string;
```

Defined in: [entity-resolver-extract/src/temporal/parser.ts:52](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/temporal/parser.ts#L52)

Raw matched text

##### offset

```ts
offset: number;
```

Defined in: [entity-resolver-extract/src/temporal/parser.ts:54](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/temporal/parser.ts#L54)

Character offset in the original text

##### confidence

```ts
confidence: number;
```

Defined in: [entity-resolver-extract/src/temporal/parser.ts:56](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/temporal/parser.ts#L56)

Confidence score [0, 1]

##### granularity

```ts
granularity: "year" | "month" | "day" | "hour" | "minute" | "second";
```

Defined in: [entity-resolver-extract/src/temporal/parser.ts:58](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/temporal/parser.ts#L58)

Temporal granularity

***

### ParseTemporalOptions

Defined in: [entity-resolver-extract/src/temporal/parser.ts:61](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/temporal/parser.ts#L61)

#### Properties

##### referenceDate?

```ts
optional referenceDate?: Date;
```

Defined in: [entity-resolver-extract/src/temporal/parser.ts:63](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/temporal/parser.ts#L63)

Reference date for relative expressions (default: now)

## Type Aliases

### ProviderKind

```ts
type ProviderKind = "openai-compatible" | "deepseek" | "zhipu" | "openai" | "custom";
```

Defined in: entity-resolver-core/dist/llm/providers.d.ts:16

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

### FieldGold

```ts
type FieldGold = Readonly<Record<string, readonly string[]>>;
```

Defined in: [entity-resolver-extract/src/document/evaluate.ts:18](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/document/evaluate.ts#L18)

Evaluation primitives.

Benchmarks are only evidence if the statistics are correct and reproducible.
This module implements the metrics used by the extraction benchmarks and the
ablation study:

  - field-level precision / recall / F1, micro and macro averaged;
  - document-level exact match (every field correct, no extras);
  - expected calibration error (ECE) for confidence;
  - bootstrap confidence intervals with a fixed seed;
  - exact McNemar test for paired system comparisons.

Canonicalization is intentionally strict: case, width, and spacing are
ignored, but characters are not deleted. A wrong digit is a wrong answer.

***

### FieldPrediction

```ts
type FieldPrediction = Readonly<Record<string, readonly string[]>>;
```

Defined in: [entity-resolver-extract/src/document/evaluate.ts:20](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/document/evaluate.ts#L20)

***

### AlignmentStatus

```ts
type AlignmentStatus = "ok" | "unaligned" | "empty";
```

Defined in: [entity-resolver-extract/src/document/grounding.ts:16](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/document/grounding.ts#L16)

Evidence grounding.

A model that returns a plausible value without support in the source is
hallucinating, regardless of how confident it claims to be. Every accepted
value therefore carries an `evidence` string that must occur in the source
text; this module verifies that and converts the local match into global
character offsets.

Matching is whitespace-insensitive and case-insensitive, and it tolerates
full-width/half-width variation, because OCR and PDF text layers both
introduce those differences. It is never fuzzy at the character level: a
paraphrase is not evidence.

***

### PhoneKind

```ts
type PhoneKind = "mobile" | "landline" | "service" | "international" | "unknown";
```

Defined in: [entity-resolver-extract/src/document/normalize.ts:12](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/document/normalize.ts#L12)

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

Defined in: [entity-resolver-extract/src/document/types.ts:12](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/document/types.ts#L12)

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

Defined in: [entity-resolver-extract/src/document/types.ts:16](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/document/types.ts#L16)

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

Defined in: [entity-resolver-extract/src/normalization/type-coercion.ts:16](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/normalization/type-coercion.ts#L16)

TypeCoercion — Converts extracted string values to their target types.

After pattern matching, values are often in string form (the matched text).
TypeCoercion converts them to the target type specified by the schema:
  string → number (parseInt/parseFloat, strip formatting)
  string → boolean (match against truth tables)
  string → Date (parse ISO 8601 and common formats)
  string → string (passthrough with whitespace trim)
  string → enum (exact match against allowed values)

Coercion failures are returned as null — the caller should fall back
to ONNX NER or LLM extraction for failed coercions.

## Variables

### PROVIDER\_PRESETS

```ts
const PROVIDER_PRESETS: Readonly<Record<Exclude<ProviderKind, "custom">, Preset>>;
```

Defined in: entity-resolver-core/dist/llm/providers.d.ts:87

Provider presets. Pricing is an estimate snapshot (`2026-12`) used only for
reporting; override it per deployment to match your contract.

***

### extractVersion

```ts
const extractVersion: "0.2.0" = '0.2.0';
```

Defined in: [entity-resolver-extract/src/index.ts:69](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/index.ts#L69)

## Functions

### estimateTokens()

```ts
function estimateTokens(text): number;
```

Defined in: entity-resolver-core/dist/llm/providers.d.ts:89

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

Defined in: entity-resolver-core/dist/llm/providers.d.ts:91

USD estimate for one call.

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

Defined in: entity-resolver-core/dist/llm/providers.d.ts:98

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

Defined in: entity-resolver-core/dist/llm/providers.d.ts:102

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

Defined in: entity-resolver-core/dist/llm/providers.d.ts:111

Offline lexical embedding provider.

Hashed character n-grams with signed accumulation. This is not a semantic
model and must not be compared to one; it exists so chunk ranking has a
zero-cost, zero-network, fully deterministic option, which matters for
privacy-sensitive deployments and for keeping benchmarks reproducible.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `dimensions?` | `number` |

#### Returns

[`EmbeddingProvider`](#embeddingprovider)

***

### cosineSimilarity()

```ts
function cosineSimilarity(a, b): number;
```

Defined in: entity-resolver-core/dist/llm/providers.d.ts:113

Cosine similarity for chunk ranking.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `a` | readonly `number`[] |
| `b` | readonly `number`[] |

#### Returns

`number`

***

### registerIntent()

```ts
function registerIntent(intent): void;
```

Defined in: [entity-resolver-extract/src/context/intent-context.ts:275](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/context/intent-context.ts#L275)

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

Defined in: [entity-resolver-extract/src/context/intent-context.ts:287](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/context/intent-context.ts#L287)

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

Defined in: [entity-resolver-extract/src/context/intent-context.ts:296](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/context/intent-context.ts#L296)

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

Defined in: [entity-resolver-extract/src/context/intent-context.ts:356](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/context/intent-context.ts#L356)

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

Defined in: [entity-resolver-extract/src/context/intent-context.ts:373](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/context/intent-context.ts#L373)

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

Defined in: [entity-resolver-extract/src/context/slot-inheritance.ts:64](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/context/slot-inheritance.ts#L64)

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
| `isModification` | `boolean` | [entity-resolver-extract/src/context/slot-inheritance.ts:67](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/context/slot-inheritance.ts#L67) |
| `changedField?` | `string` | [entity-resolver-extract/src/context/slot-inheritance.ts:67](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/context/slot-inheritance.ts#L67) |

***

### detectCancellation()

```ts
function detectCancellation(text): boolean;
```

Defined in: [entity-resolver-extract/src/context/slot-inheritance.ts:101](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/context/slot-inheritance.ts#L101)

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

Defined in: [entity-resolver-extract/src/context/slot-inheritance.ts:108](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/context/slot-inheritance.ts#L108)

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
   text): InheritResult;
```

Defined in: [entity-resolver-extract/src/context/slot-inheritance.ts:140](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/context/slot-inheritance.ts#L140)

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
   normalizedText?): ExtractionContext;
```

Defined in: [entity-resolver-extract/src/context/slot-inheritance.ts:214](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/context/slot-inheritance.ts#L214)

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

### findEmails()

```ts
function findEmails(text): Candidate[];
```

Defined in: [entity-resolver-extract/src/document/candidates.ts:51](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/document/candidates.ts#L51)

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

Defined in: [entity-resolver-extract/src/document/candidates.ts:72](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/document/candidates.ts#L72)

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

Defined in: [entity-resolver-extract/src/document/candidates.ts:97](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/document/candidates.ts#L97)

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

Defined in: [entity-resolver-extract/src/document/candidates.ts:124](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/document/candidates.ts#L124)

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

Defined in: [entity-resolver-extract/src/document/candidates.ts:232](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/document/candidates.ts#L232)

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

Defined in: [entity-resolver-extract/src/document/candidates.ts:312](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/document/candidates.ts#L312)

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

Defined in: [entity-resolver-extract/src/document/candidates.ts:368](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/document/candidates.ts#L368)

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

Defined in: [entity-resolver-extract/src/document/chunker.ts:41](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/document/chunker.ts#L41)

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

Defined in: [entity-resolver-extract/src/document/chunker.ts:71](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/document/chunker.ts#L71)

Build an IR from positioned pages (parser or OCR output).

Reading order is reconstructed per page before joining, so multi-column
layouts produce coherent blocks instead of interleaved text.

#### Parameters

| Parameter | Type | Default value |
| ------ | ------ | ------ |
| `pages` | readonly [`PageInput`](#pageinput)[] | `undefined` |
| `source` | `"pages"` \| `"pdf"` | `'pages'` |

#### Returns

[`DocumentIR`](#documentir)

***

### chunkDocument()

```ts
function chunkDocument(doc, options?): Chunk[];
```

Defined in: [entity-resolver-extract/src/document/chunker.ts:175](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/document/chunker.ts#L175)

Chunk a document for extraction.

The returned chunks satisfy the slice invariant and cover every character of
the document at least once.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `doc` | [`DocumentIR`](#documentir) |
| `options` | [`ChunkOptions`](#chunkoptions) |

#### Returns

[`Chunk`](#chunk)[]

***

### pageAt()

```ts
function pageAt(doc, offset): number | null;
```

Defined in: [entity-resolver-extract/src/document/chunker.ts:218](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/document/chunker.ts#L218)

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

Defined in: [entity-resolver-extract/src/document/chunker.ts:228](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/document/chunker.ts#L228)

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

Defined in: [entity-resolver-extract/src/document/evaluate.ts:42](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/document/evaluate.ts#L42)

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

Defined in: [entity-resolver-extract/src/document/evaluate.ts:69](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/document/evaluate.ts#L69)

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

Defined in: [entity-resolver-extract/src/document/evaluate.ts:120](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/document/evaluate.ts#L120)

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

Defined in: [entity-resolver-extract/src/document/evaluate.ts:160](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/document/evaluate.ts#L160)

Expected calibration error over equal-width confidence bins.

#### Parameters

| Parameter | Type | Default value |
| ------ | ------ | ------ |
| `points` | readonly [`ExtractionCalibrationPoint`](#extractioncalibrationpoint)[] | `undefined` |
| `bins` | `number` | `10` |

#### Returns

`number`

***

### createRng()

```ts
function createRng(seed): () => number;
```

Defined in: [entity-resolver-extract/src/document/evaluate.ts:184](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/document/evaluate.ts#L184)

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
   alpha?): ConfidenceInterval;
```

Defined in: [entity-resolver-extract/src/document/evaluate.ts:203](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/document/evaluate.ts#L203)

Percentile bootstrap confidence interval for the mean.

#### Parameters

| Parameter | Type | Default value |
| ------ | ------ | ------ |
| `values` | readonly `number`[] | `undefined` |
| `resamples` | `number` | `1000` |
| `seed` | `number` | `42` |
| `alpha` | `number` | `0.05` |

#### Returns

`ConfidenceInterval`

***

### mcnemarExact()

```ts
function mcnemarExact(a, b): number;
```

Defined in: [entity-resolver-extract/src/document/evaluate.ts:246](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/document/evaluate.ts#L246)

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
function buildExtractionPrompt(fields, chunkText): {
  system: string;
  user: string;
};
```

Defined in: [entity-resolver-extract/src/document/extract-document.ts:102](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/document/extract-document.ts#L102)

Build the compact prompt used for extraction.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `fields` | readonly [`FieldSpec`](#fieldspec)[] |
| `chunkText` | `string` |

#### Returns

```ts
{
  system: string;
  user: string;
}
```

| Name | Type | Defined in |
| ------ | ------ | ------ |
| `system` | `string` | [entity-resolver-extract/src/document/extract-document.ts:105](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/document/extract-document.ts#L105) |
| `user` | `string` | [entity-resolver-extract/src/document/extract-document.ts:105](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/document/extract-document.ts#L105) |

***

### extractDocument()

```ts
function extractDocument(input, options): Promise<DocumentExtractionResult>;
```

Defined in: [entity-resolver-extract/src/document/extract-document.ts:351](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/document/extract-document.ts#L351)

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
source?): Promise<DocumentExtractionResult>;
```

Defined in: [entity-resolver-extract/src/document/extract-document.ts:950](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/document/extract-document.ts#L950)

Convenience wrapper for positioned pages (PDF text layer, OCR output).

#### Parameters

| Parameter | Type | Default value |
| ------ | ------ | ------ |
| `pages` | readonly [`PageInput`](#pageinput)[] | `undefined` |
| `options` | [`DocumentExtractOptions`](#documentextractoptions) | `undefined` |
| `source` | `"pages"` \| `"pdf"` | `'pages'` |

#### Returns

`Promise`\<[`DocumentExtractionResult`](#documentextractionresult)\>

***

### alignEvidence()

```ts
function alignEvidence(source, evidence): Alignment;
```

Defined in: [entity-resolver-extract/src/document/grounding.ts:62](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/document/grounding.ts#L62)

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
   value): boolean;
```

Defined in: [entity-resolver-extract/src/document/grounding.ts:91](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/document/grounding.ts#L91)

Verify that a value occurs at the reported evidence offsets.

Guards against a model that returns correct evidence for a different value.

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
function normalizePhoneValue(raw): NormalizedPhone;
```

Defined in: [entity-resolver-extract/src/document/normalize.ts:97](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/document/normalize.ts#L97)

Normalize a phone number.

Handles mainland-China mobile and landline formats plus international
`+`/`00` prefixes. Service numbers (400/800) are kept as digits only because
they are not internationally dialable.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `raw` | `string` |

#### Returns

[`NormalizedPhone`](#normalizedphone)

***

### normalizeEmailValue()

```ts
function normalizeEmailValue(raw): string | null;
```

Defined in: [entity-resolver-extract/src/document/normalize.ts:178](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/document/normalize.ts#L178)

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

Defined in: [entity-resolver-extract/src/document/normalize.ts:212](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/document/normalize.ts#L212)

Normalize a person name: strip honorifics, collapse whitespace.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `raw` | `string` |

#### Returns

`string`

***

### normalizeOrganization()

```ts
function normalizeOrganization(raw): string;
```

Defined in: [entity-resolver-extract/src/document/normalize.ts:232](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/document/normalize.ts#L232)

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

Defined in: [entity-resolver-extract/src/document/normalize.ts:271](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/document/normalize.ts#L271)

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

Defined in: [entity-resolver-extract/src/document/normalize.ts:288](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/document/normalize.ts#L288)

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

Defined in: [entity-resolver-extract/src/document/normalize.ts:307](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/document/normalize.ts#L307)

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

Defined in: [entity-resolver-extract/src/document/reading-order.ts:37](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/document/reading-order.ts#L37)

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

Defined in: [entity-resolver-extract/src/document/reading-order.ts:211](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/document/reading-order.ts#L211)

Reconstruct reading order for a page's text items.

The returned array is a permutation of the input: no item is dropped and no
item is duplicated, which callers rely on for offset bookkeeping.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `items` | readonly [`TextItem`](#textitem)[] |
| `options` | [`ReadingOrderOptions`](#readingorderoptions) |

#### Returns

[`TextItem`](#textitem)[]

***

### joinItems()

```ts
function joinItems(items, options?): string;
```

Defined in: [entity-resolver-extract/src/document/reading-order.ts:228](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/document/reading-order.ts#L228)

Join ordered items into page text.

Items on the same visual line are separated by a single space; a new line
starts when the vertical position moves to a new line band. This keeps
hyphen-free word boundaries intact while preserving paragraph structure.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `items` | readonly [`TextItem`](#textitem)[] |
| `options` | [`ReadingOrderOptions`](#readingorderoptions) |

#### Returns

`string`

***

### jsonTypeOf()

```ts
function jsonTypeOf(type): "string" | "number";
```

Defined in: [entity-resolver-extract/src/document/schema.ts:43](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/document/schema.ts#L43)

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
function buildExtractionSchema(fields, schemaVersion?): Record<string, unknown>;
```

Defined in: [entity-resolver-extract/src/document/schema.ts:48](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/document/schema.ts#L48)

Build the JSON Schema for a document extraction call.

#### Parameters

| Parameter | Type | Default value |
| ------ | ------ | ------ |
| `fields` | readonly [`FieldSpec`](#fieldspec)[] | `undefined` |
| `schemaVersion` | `string` | `'1.0.0'` |

#### Returns

`Record`\<`string`, `unknown`\>

***

### parseJsonObject()

```ts
function parseJsonObject(raw): Record<string, unknown> | null;
```

Defined in: [entity-resolver-extract/src/document/schema.ts:117](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/document/schema.ts#L117)

Parse a model response into a JSON object.

Handles fenced code blocks and leading/trailing prose, both of which are
common with weaker models. Returns null when no object can be recovered.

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

Defined in: [entity-resolver-extract/src/document/schema.ts:134](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/document/schema.ts#L134)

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

Defined in: [entity-resolver-extract/src/document/schema.ts:286](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/document/schema.ts#L286)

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
   options?): ExtractionResult;
```

Defined in: [entity-resolver-extract/src/extractor.ts:142](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/extractor.ts#L142)

Extract structured entities from unstructured text.

#### Parameters

| Parameter | Type | Description |
| ------ | ------ | ------ |
| `text` | `string` | The input text to extract from |
| `fields` | [`FieldDescriptor`](#fielddescriptor)[] | Schema field descriptors defining what to extract |
| `options` | [`ExtractOptions`](#extractoptions) | Extraction options (mode, registry, toggles) |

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
options?): Promise<ExtractionResult>;
```

Defined in: [entity-resolver-extract/src/extractor.ts:267](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/extractor.ts#L267)

Asynchronous extraction with full cascade (Pattern, ONNX, LLM).
Builds on the synchronous extract() by adding ONNX NER and LLM fallback
for fields that pattern matching could not extract.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `text` | `string` |
| `fields` | [`FieldDescriptor`](#fielddescriptor)[] |
| `options` | [`ExtractOptions`](#extractoptions) |

#### Returns

`Promise`\<[`ExtractionResult`](#extractionresult)\>

***

### resetLLMCircuitBreaker()

```ts
function resetLLMCircuitBreaker(): void;
```

Defined in: [entity-resolver-extract/src/llm/llm-extractor.ts:41](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/llm/llm-extractor.ts#L41)

Reset circuit breaker state (useful for testing and for recovery hooks).

#### Returns

`void`

***

### getCircuitBreakerState()

```ts
function getCircuitBreakerState(): CircuitState;
```

Defined in: [entity-resolver-extract/src/llm/llm-extractor.ts:46](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/llm/llm-extractor.ts#L46)

Current circuit breaker state (diagnostics).

#### Returns

`CircuitState`

***

### llmExtract()

```ts
function llmExtract(
   text, 
   fields, 
options?): Promise<LLMExtractResult>;
```

Defined in: [entity-resolver-extract/src/llm/llm-extractor.ts:117](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/llm/llm-extractor.ts#L117)

Extract entities with an LLM.

Returns `attempted: false` when no provider is configured: absence of
credentials is a configuration state, not an error.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `text` | `string` |
| `fields` | [`FieldDescriptor`](#fielddescriptor)[] |
| `options` | [`LLMExtractOptions`](#llmextractoptions) |

#### Returns

`Promise`\<[`LLMExtractResult`](#llmextractresult)\>

***

### coerce()

```ts
function coerce(value, targetType): CoercionResult;
```

Defined in: [entity-resolver-extract/src/normalization/type-coercion.ts:46](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/normalization/type-coercion.ts#L46)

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

Defined in: [entity-resolver-extract/src/normalization/type-coercion.ts:220](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/normalization/type-coercion.ts#L220)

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

Defined in: [entity-resolver-extract/src/normalization/value-normalizer.ts:34](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/normalization/value-normalizer.ts#L34)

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

Defined in: [entity-resolver-extract/src/onnx/ner-adapter.ts:40](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/onnx/ner-adapter.ts#L40)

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

Defined in: [entity-resolver-extract/src/onnx/ner-adapter.ts:84](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/onnx/ner-adapter.ts#L84)

True when a model is loaded and the last load did not fail.

#### Returns

`boolean`

***

### getOnnxError()

```ts
function getOnnxError(): string | null;
```

Defined in: [entity-resolver-extract/src/onnx/ner-adapter.ts:89](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/onnx/ner-adapter.ts#L89)

Last model-loading error, if any.

#### Returns

`string` \| `null`

***

### resetOnnxState()

```ts
function resetOnnxState(): void;
```

Defined in: [entity-resolver-extract/src/onnx/ner-adapter.ts:94](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/onnx/ner-adapter.ts#L94)

Clear all model state so the next call reloads.

#### Returns

`void`

***

### registerBuiltins()

```ts
function registerBuiltins(registry): void;
```

Defined in: [entity-resolver-extract/src/pattern/builtin-patterns.ts:452](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/pattern/builtin-patterns.ts#L452)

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
   registry): PatternExtractionResult;
```

Defined in: [entity-resolver-extract/src/pattern/pattern-extractor.ts:60](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/pattern/pattern-extractor.ts#L60)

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

Defined in: [entity-resolver-extract/src/temporal/parser.ts:70](https://github.com/AgentiX-E/entity-resolver/blob/a8686db13a00340f242d03ee2cb8097a3ccebaaa/packages/entity-resolver-extract/src/temporal/parser.ts#L70)

Parse temporal expressions from text.
Returns all temporal matches sorted by confidence (descending).

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `text` | `string` |
| `options` | [`ParseTemporalOptions`](#parsetemporaloptions) |

#### Returns

[`TemporalResult`](#temporalresult)[]
