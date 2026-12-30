## Classes

### StudioPairReviewElement

Defined in: [packages/entity-resolver/src/studio/components/pair-review.ts:15](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/studio/components/pair-review.ts#L15)

#### Extends

- `HTMLElement`

#### Constructors

##### Constructor

```ts
new StudioPairReviewElement(): StudioPairReviewElement;
```

Defined in: node\_modules/.pnpm/typescript@5.9.3/node\_modules/typescript/lib/lib.dom.d.ts:13847

###### Returns

[`StudioPairReviewElement`](#studiopairreviewelement)

###### Inherited from

`HTMLElement.constructor`

#### Methods

##### connectedCallback()

```ts
connectedCallback(): void;
```

Defined in: [packages/entity-resolver/src/studio/components/pair-review.ts:20](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/studio/components/pair-review.ts#L20)

###### Returns

`void`

##### setPair()

```ts
setPair(
   pair, 
   index, 
   total
): void;
```

Defined in: [packages/entity-resolver/src/studio/components/pair-review.ts:24](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/studio/components/pair-review.ts#L24)

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `pair` | [`StudioPair`](#studiopair) |
| `index` | `number` |
| `total` | `number` |

###### Returns

`void`

## Interfaces

### StudioPair

Defined in: [packages/entity-resolver/src/studio/session.ts:12](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/studio/session.ts#L12)

#### Properties

##### id

```ts
id: string;
```

Defined in: [packages/entity-resolver/src/studio/session.ts:13](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/studio/session.ts#L13)

##### left

```ts
left: Record<string, unknown>;
```

Defined in: [packages/entity-resolver/src/studio/session.ts:14](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/studio/session.ts#L14)

##### right

```ts
right: Record<string, unknown>;
```

Defined in: [packages/entity-resolver/src/studio/session.ts:15](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/studio/session.ts#L15)

##### machineScore

```ts
machineScore: number;
```

Defined in: [packages/entity-resolver/src/studio/session.ts:16](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/studio/session.ts#L16)

##### fieldScores

```ts
fieldScores: readonly FieldScore[];
```

Defined in: [packages/entity-resolver/src/studio/session.ts:17](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/studio/session.ts#L17)

##### label

```ts
label: boolean | null;
```

Defined in: [packages/entity-resolver/src/studio/session.ts:18](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/studio/session.ts#L18)

##### labeledAt

```ts
labeledAt: number | null;
```

Defined in: [packages/entity-resolver/src/studio/session.ts:19](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/studio/session.ts#L19)

***

### FieldScore

Defined in: [packages/entity-resolver/src/studio/session.ts:22](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/studio/session.ts#L22)

#### Properties

##### fieldName

```ts
fieldName: string;
```

Defined in: [packages/entity-resolver/src/studio/session.ts:23](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/studio/session.ts#L23)

##### leftValue

```ts
leftValue: unknown;
```

Defined in: [packages/entity-resolver/src/studio/session.ts:24](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/studio/session.ts#L24)

##### rightValue

```ts
rightValue: unknown;
```

Defined in: [packages/entity-resolver/src/studio/session.ts:25](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/studio/session.ts#L25)

##### score

```ts
score: number;
```

Defined in: [packages/entity-resolver/src/studio/session.ts:26](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/studio/session.ts#L26)

***

### StudioBatch

Defined in: [packages/entity-resolver/src/studio/session.ts:29](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/studio/session.ts#L29)

#### Properties

##### pairs

```ts
pairs: readonly StudioPair[];
```

Defined in: [packages/entity-resolver/src/studio/session.ts:30](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/studio/session.ts#L30)

##### batchNumber

```ts
batchNumber: number;
```

Defined in: [packages/entity-resolver/src/studio/session.ts:31](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/studio/session.ts#L31)

##### totalBatches

```ts
totalBatches: number;
```

Defined in: [packages/entity-resolver/src/studio/session.ts:32](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/studio/session.ts#L32)

##### progress

```ts
progress: number;
```

Defined in: [packages/entity-resolver/src/studio/session.ts:33](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/studio/session.ts#L33)

***

### StudioSession

Defined in: [packages/entity-resolver/src/studio/session.ts:36](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/studio/session.ts#L36)

#### Properties

##### sessionId

```ts
sessionId: string;
```

Defined in: [packages/entity-resolver/src/studio/session.ts:37](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/studio/session.ts#L37)

##### pairs

```ts
pairs: StudioPair[];
```

Defined in: [packages/entity-resolver/src/studio/session.ts:38](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/studio/session.ts#L38)

##### totalCount

```ts
totalCount: number;
```

Defined in: [packages/entity-resolver/src/studio/session.ts:39](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/studio/session.ts#L39)

##### batchSize

```ts
batchSize: number;
```

Defined in: [packages/entity-resolver/src/studio/session.ts:40](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/studio/session.ts#L40)

***

### StudioState

Defined in: [packages/entity-resolver/src/studio/state-machine.ts:12](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/studio/state-machine.ts#L12)

#### Properties

##### session

```ts
session: StudioSession | null;
```

Defined in: [packages/entity-resolver/src/studio/state-machine.ts:13](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/studio/state-machine.ts#L13)

##### batch

```ts
batch: StudioBatch | null;
```

Defined in: [packages/entity-resolver/src/studio/state-machine.ts:14](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/studio/state-machine.ts#L14)

##### isComplete

```ts
isComplete: boolean;
```

Defined in: [packages/entity-resolver/src/studio/state-machine.ts:15](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/studio/state-machine.ts#L15)

##### selectedIndex

```ts
selectedIndex: number;
```

Defined in: [packages/entity-resolver/src/studio/state-machine.ts:16](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/studio/state-machine.ts#L16)

## Type Aliases

### StudioAction

```ts
type StudioAction = 
  | {
  type: "start";
  pairs: readonly ScoredPair[];
  records: readonly Record<string, unknown>[];
  batchSize?: number;
}
  | {
  type: "match";
}
  | {
  type: "noMatch";
}
  | {
  type: "skip";
}
  | {
  type: "undo";
}
  | {
  type: "selectNext";
}
  | {
  type: "selectPrev";
}
  | {
  type: "nextBatch";
}
  | {
  type: "reset";
};
```

Defined in: [packages/entity-resolver/src/studio/state-machine.ts:19](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/studio/state-machine.ts#L19)

## Variables

### studioVersion

```ts
const studioVersion: "1.1.1" = '1.1.1';
```

Defined in: [packages/entity-resolver/src/version.ts:5](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/version.ts#L5)

Version of the published package, reported by the server, studio and model metadata.

## Functions

### createStudioSession()

```ts
function createStudioSession(
   scoredPairs, 
   records, 
   batchSize?, 
   maxPairs?
): StudioSession;
```

Defined in: [packages/entity-resolver/src/studio/session.ts:43](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/studio/session.ts#L43)

#### Parameters

| Parameter | Type | Default value |
| ------ | ------ | ------ |
| `scoredPairs` | readonly `ScoredPair`[] | `undefined` |
| `records` | readonly `Record`\<`string`, `unknown`\>[] | `undefined` |
| `batchSize?` | `number` | `10` |
| `maxPairs?` | `number` | `200` |

#### Returns

[`StudioSession`](#studiosession)

***

### studioNextBatch()

```ts
function studioNextBatch(session): StudioBatch | null;
```

Defined in: [packages/entity-resolver/src/studio/session.ts:70](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/studio/session.ts#L70)

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `session` | [`StudioSession`](#studiosession) |

#### Returns

[`StudioBatch`](#studiobatch) \| `null`

***

### studioApply()

```ts
function studioApply(session, labels): void;
```

Defined in: [packages/entity-resolver/src/studio/session.ts:83](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/studio/session.ts#L83)

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `session` | [`StudioSession`](#studiosession) |
| `labels` | readonly \{ `pairId`: `string`; `isMatch`: `boolean`; \}[] |

#### Returns

`void`

***

### studioReset()

```ts
function studioReset(session): void;
```

Defined in: [packages/entity-resolver/src/studio/session.ts:97](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/studio/session.ts#L97)

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `session` | [`StudioSession`](#studiosession) |

#### Returns

`void`

***

### createStudioMachine()

```ts
function createStudioMachine(onChange): {
  state: StudioState;
  dispatch: (action) => void;
};
```

Defined in: [packages/entity-resolver/src/studio/state-machine.ts:35](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/studio/state-machine.ts#L35)

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `onChange` | (`state`) => `void` |

#### Returns

```ts
{
  state: StudioState;
  dispatch: (action) => void;
}
```

| Name | Type | Defined in |
| ------ | ------ | ------ |
| `state` | [`StudioState`](#studiostate) | [packages/entity-resolver/src/studio/state-machine.ts:36](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/studio/state-machine.ts#L36) |
| `dispatch()` | (`action`) => `void` | [packages/entity-resolver/src/studio/state-machine.ts:37](https://github.com/AgentiX-E/entity-resolver/blob/cb24a4ae211a15b69c530c28b133f27e81912e68/packages/entity-resolver/src/studio/state-machine.ts#L37) |
