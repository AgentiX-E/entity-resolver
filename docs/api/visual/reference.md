## Classes

### `abstract` ErBaseElement

Defined in: [components/web/elements.ts:123](https://github.com/AgentiX-E/entity-resolver/blob/a596ddb31f58723b44cc6b32d48bb9becde99a10/packages/entity-resolver/src/visual/components/web/elements.ts#L123)

Base class for entity-resolver web components.
Provides common Shadow DOM setup and attribute observation.

Theme variables are applied via a `<style>` block inside the Shadow DOM
using :host selectors, rather than polluting the host element's inline styles.

#### Extends

- `HTMLElement`

#### Extended by

- [`ErWaterfallElement`](#erwaterfallelement)
- [`ErHistogramElement`](#erhistogramelement)
- [`ErClusterExplorerElement`](#erclusterexplorerelement)
- [`ErMuChartElement`](#ermuchartelement)
- [`ErEvaluationRadarElement`](#erevaluationradarelement)

#### Constructors

##### Constructor

```ts
new ErBaseElement(): ErBaseElement;
```

Defined in: [components/web/elements.ts:126](https://github.com/AgentiX-E/entity-resolver/blob/a596ddb31f58723b44cc6b32d48bb9becde99a10/packages/entity-resolver/src/visual/components/web/elements.ts#L126)

###### Returns

[`ErBaseElement`](#abstract-erbaseelement)

###### Overrides

`HTMLElement.constructor`

#### Properties

##### root

```ts
protected root: ShadowRoot;
```

Defined in: [components/web/elements.ts:124](https://github.com/AgentiX-E/entity-resolver/blob/a596ddb31f58723b44cc6b32d48bb9becde99a10/packages/entity-resolver/src/visual/components/web/elements.ts#L124)

#### Methods

##### buildThemeStyle()

```ts
protected buildThemeStyle(): HTMLStyleElement;
```

Defined in: [components/web/elements.ts:132](https://github.com/AgentiX-E/entity-resolver/blob/a596ddb31f58723b44cc6b32d48bb9becde99a10/packages/entity-resolver/src/visual/components/web/elements.ts#L132)

Build a `<style>` element with :host theme variables for the Shadow DOM.

###### Returns

`HTMLStyleElement`

##### parseDataAttr()

```ts
protected parseDataAttr<T>(attr): T | null;
```

Defined in: [components/web/elements.ts:141](https://github.com/AgentiX-E/entity-resolver/blob/a596ddb31f58723b44cc6b32d48bb9becde99a10/packages/entity-resolver/src/visual/components/web/elements.ts#L141)

Parse a JSON attribute value safely.

###### Type Parameters

| Type Parameter |
| ------ |
| <a id="type-parameter-t"></a> `T` |

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `attr` | `string` \| `null` |

###### Returns

`T` \| `null`

***

### ErWaterfallElement

Defined in: [components/web/elements.ts:178](https://github.com/AgentiX-E/entity-resolver/blob/a596ddb31f58723b44cc6b32d48bb9becde99a10/packages/entity-resolver/src/visual/components/web/elements.ts#L178)

Base class for entity-resolver web components.
Provides common Shadow DOM setup and attribute observation.

Theme variables are applied via a `<style>` block inside the Shadow DOM
using :host selectors, rather than polluting the host element's inline styles.

#### Extends

- [`ErBaseElement`](#abstract-erbaseelement)

#### Constructors

##### Constructor

```ts
new ErWaterfallElement(): ErWaterfallElement;
```

Defined in: [components/web/elements.ts:126](https://github.com/AgentiX-E/entity-resolver/blob/a596ddb31f58723b44cc6b32d48bb9becde99a10/packages/entity-resolver/src/visual/components/web/elements.ts#L126)

###### Returns

[`ErWaterfallElement`](#erwaterfallelement)

###### Inherited from

[`ErBaseElement`](#abstract-erbaseelement).[`constructor`](#constructor)

#### Properties

##### root

```ts
protected root: ShadowRoot;
```

Defined in: [components/web/elements.ts:124](https://github.com/AgentiX-E/entity-resolver/blob/a596ddb31f58723b44cc6b32d48bb9becde99a10/packages/entity-resolver/src/visual/components/web/elements.ts#L124)

###### Inherited from

[`ErBaseElement`](#abstract-erbaseelement).[`root`](#root)

##### observedAttributes

```ts
readonly static observedAttributes: string[];
```

Defined in: [components/web/elements.ts:179](https://github.com/AgentiX-E/entity-resolver/blob/a596ddb31f58723b44cc6b32d48bb9becde99a10/packages/entity-resolver/src/visual/components/web/elements.ts#L179)

#### Accessors

##### data

###### Get Signature

```ts
get data(): WaterfallChartData | null;
```

Defined in: [components/web/elements.ts:184](https://github.com/AgentiX-E/entity-resolver/blob/a596ddb31f58723b44cc6b32d48bb9becde99a10/packages/entity-resolver/src/visual/components/web/elements.ts#L184)

Chart data; assigning re-renders the component.

###### Returns

[`WaterfallChartData`](#waterfallchartdata) \| `null`

###### Set Signature

```ts
set data(value): void;
```

Defined in: [components/web/elements.ts:188](https://github.com/AgentiX-E/entity-resolver/blob/a596ddb31f58723b44cc6b32d48bb9becde99a10/packages/entity-resolver/src/visual/components/web/elements.ts#L188)

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `value` | [`WaterfallChartData`](#waterfallchartdata) \| `null` |

###### Returns

`void`

#### Methods

##### buildThemeStyle()

```ts
protected buildThemeStyle(): HTMLStyleElement;
```

Defined in: [components/web/elements.ts:132](https://github.com/AgentiX-E/entity-resolver/blob/a596ddb31f58723b44cc6b32d48bb9becde99a10/packages/entity-resolver/src/visual/components/web/elements.ts#L132)

Build a `<style>` element with :host theme variables for the Shadow DOM.

###### Returns

`HTMLStyleElement`

###### Inherited from

[`ErBaseElement`](#abstract-erbaseelement).[`buildThemeStyle`](#buildthemestyle)

##### parseDataAttr()

```ts
protected parseDataAttr<T>(attr): T | null;
```

Defined in: [components/web/elements.ts:141](https://github.com/AgentiX-E/entity-resolver/blob/a596ddb31f58723b44cc6b32d48bb9becde99a10/packages/entity-resolver/src/visual/components/web/elements.ts#L141)

Parse a JSON attribute value safely.

###### Type Parameters

| Type Parameter |
| ------ |
| <a id="type-parameter-t-1"></a> `T` |

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `attr` | `string` \| `null` |

###### Returns

`T` \| `null`

###### Inherited from

[`ErBaseElement`](#abstract-erbaseelement).[`parseDataAttr`](#parsedataattr)

##### connectedCallback()

```ts
connectedCallback(): void;
```

Defined in: [components/web/elements.ts:193](https://github.com/AgentiX-E/entity-resolver/blob/a596ddb31f58723b44cc6b32d48bb9becde99a10/packages/entity-resolver/src/visual/components/web/elements.ts#L193)

###### Returns

`void`

##### attributeChangedCallback()

```ts
attributeChangedCallback(
   name, 
   _oldValue, 
   newValue
): void;
```

Defined in: [components/web/elements.ts:197](https://github.com/AgentiX-E/entity-resolver/blob/a596ddb31f58723b44cc6b32d48bb9becde99a10/packages/entity-resolver/src/visual/components/web/elements.ts#L197)

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `name` | `string` |
| `_oldValue` | `string` \| `null` |
| `newValue` | `string` \| `null` |

###### Returns

`void`

***

### ErHistogramElement

Defined in: [components/web/elements.ts:227](https://github.com/AgentiX-E/entity-resolver/blob/a596ddb31f58723b44cc6b32d48bb9becde99a10/packages/entity-resolver/src/visual/components/web/elements.ts#L227)

Base class for entity-resolver web components.
Provides common Shadow DOM setup and attribute observation.

Theme variables are applied via a `<style>` block inside the Shadow DOM
using :host selectors, rather than polluting the host element's inline styles.

#### Extends

- [`ErBaseElement`](#abstract-erbaseelement)

#### Constructors

##### Constructor

```ts
new ErHistogramElement(): ErHistogramElement;
```

Defined in: [components/web/elements.ts:126](https://github.com/AgentiX-E/entity-resolver/blob/a596ddb31f58723b44cc6b32d48bb9becde99a10/packages/entity-resolver/src/visual/components/web/elements.ts#L126)

###### Returns

[`ErHistogramElement`](#erhistogramelement)

###### Inherited from

[`ErBaseElement`](#abstract-erbaseelement).[`constructor`](#constructor)

#### Properties

##### root

```ts
protected root: ShadowRoot;
```

Defined in: [components/web/elements.ts:124](https://github.com/AgentiX-E/entity-resolver/blob/a596ddb31f58723b44cc6b32d48bb9becde99a10/packages/entity-resolver/src/visual/components/web/elements.ts#L124)

###### Inherited from

[`ErBaseElement`](#abstract-erbaseelement).[`root`](#root)

##### observedAttributes

```ts
readonly static observedAttributes: string[];
```

Defined in: [components/web/elements.ts:228](https://github.com/AgentiX-E/entity-resolver/blob/a596ddb31f58723b44cc6b32d48bb9becde99a10/packages/entity-resolver/src/visual/components/web/elements.ts#L228)

#### Accessors

##### data

###### Get Signature

```ts
get data(): HistogramData | null;
```

Defined in: [components/web/elements.ts:233](https://github.com/AgentiX-E/entity-resolver/blob/a596ddb31f58723b44cc6b32d48bb9becde99a10/packages/entity-resolver/src/visual/components/web/elements.ts#L233)

Chart data; assigning re-renders the component.

###### Returns

[`HistogramData`](#histogramdata) \| `null`

###### Set Signature

```ts
set data(value): void;
```

Defined in: [components/web/elements.ts:237](https://github.com/AgentiX-E/entity-resolver/blob/a596ddb31f58723b44cc6b32d48bb9becde99a10/packages/entity-resolver/src/visual/components/web/elements.ts#L237)

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `value` | [`HistogramData`](#histogramdata) \| `null` |

###### Returns

`void`

#### Methods

##### buildThemeStyle()

```ts
protected buildThemeStyle(): HTMLStyleElement;
```

Defined in: [components/web/elements.ts:132](https://github.com/AgentiX-E/entity-resolver/blob/a596ddb31f58723b44cc6b32d48bb9becde99a10/packages/entity-resolver/src/visual/components/web/elements.ts#L132)

Build a `<style>` element with :host theme variables for the Shadow DOM.

###### Returns

`HTMLStyleElement`

###### Inherited from

[`ErBaseElement`](#abstract-erbaseelement).[`buildThemeStyle`](#buildthemestyle)

##### parseDataAttr()

```ts
protected parseDataAttr<T>(attr): T | null;
```

Defined in: [components/web/elements.ts:141](https://github.com/AgentiX-E/entity-resolver/blob/a596ddb31f58723b44cc6b32d48bb9becde99a10/packages/entity-resolver/src/visual/components/web/elements.ts#L141)

Parse a JSON attribute value safely.

###### Type Parameters

| Type Parameter |
| ------ |
| <a id="type-parameter-t-2"></a> `T` |

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `attr` | `string` \| `null` |

###### Returns

`T` \| `null`

###### Inherited from

[`ErBaseElement`](#abstract-erbaseelement).[`parseDataAttr`](#parsedataattr)

##### connectedCallback()

```ts
connectedCallback(): void;
```

Defined in: [components/web/elements.ts:242](https://github.com/AgentiX-E/entity-resolver/blob/a596ddb31f58723b44cc6b32d48bb9becde99a10/packages/entity-resolver/src/visual/components/web/elements.ts#L242)

###### Returns

`void`

##### attributeChangedCallback()

```ts
attributeChangedCallback(
   name, 
   _oldValue, 
   newValue
): void;
```

Defined in: [components/web/elements.ts:246](https://github.com/AgentiX-E/entity-resolver/blob/a596ddb31f58723b44cc6b32d48bb9becde99a10/packages/entity-resolver/src/visual/components/web/elements.ts#L246)

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `name` | `string` |
| `_oldValue` | `string` \| `null` |
| `newValue` | `string` \| `null` |

###### Returns

`void`

***

### ErClusterExplorerElement

Defined in: [components/web/elements.ts:275](https://github.com/AgentiX-E/entity-resolver/blob/a596ddb31f58723b44cc6b32d48bb9becde99a10/packages/entity-resolver/src/visual/components/web/elements.ts#L275)

Base class for entity-resolver web components.
Provides common Shadow DOM setup and attribute observation.

Theme variables are applied via a `<style>` block inside the Shadow DOM
using :host selectors, rather than polluting the host element's inline styles.

#### Extends

- [`ErBaseElement`](#abstract-erbaseelement)

#### Constructors

##### Constructor

```ts
new ErClusterExplorerElement(): ErClusterExplorerElement;
```

Defined in: [components/web/elements.ts:126](https://github.com/AgentiX-E/entity-resolver/blob/a596ddb31f58723b44cc6b32d48bb9becde99a10/packages/entity-resolver/src/visual/components/web/elements.ts#L126)

###### Returns

[`ErClusterExplorerElement`](#erclusterexplorerelement)

###### Inherited from

[`ErBaseElement`](#abstract-erbaseelement).[`constructor`](#constructor)

#### Properties

##### root

```ts
protected root: ShadowRoot;
```

Defined in: [components/web/elements.ts:124](https://github.com/AgentiX-E/entity-resolver/blob/a596ddb31f58723b44cc6b32d48bb9becde99a10/packages/entity-resolver/src/visual/components/web/elements.ts#L124)

###### Inherited from

[`ErBaseElement`](#abstract-erbaseelement).[`root`](#root)

##### observedAttributes

```ts
readonly static observedAttributes: string[];
```

Defined in: [components/web/elements.ts:276](https://github.com/AgentiX-E/entity-resolver/blob/a596ddb31f58723b44cc6b32d48bb9becde99a10/packages/entity-resolver/src/visual/components/web/elements.ts#L276)

#### Accessors

##### data

###### Get Signature

```ts
get data(): ClusterExplorerData | null;
```

Defined in: [components/web/elements.ts:281](https://github.com/AgentiX-E/entity-resolver/blob/a596ddb31f58723b44cc6b32d48bb9becde99a10/packages/entity-resolver/src/visual/components/web/elements.ts#L281)

Chart data; assigning re-renders the component.

###### Returns

[`ClusterExplorerData`](#clusterexplorerdata) \| `null`

###### Set Signature

```ts
set data(value): void;
```

Defined in: [components/web/elements.ts:285](https://github.com/AgentiX-E/entity-resolver/blob/a596ddb31f58723b44cc6b32d48bb9becde99a10/packages/entity-resolver/src/visual/components/web/elements.ts#L285)

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `value` | [`ClusterExplorerData`](#clusterexplorerdata) \| `null` |

###### Returns

`void`

#### Methods

##### buildThemeStyle()

```ts
protected buildThemeStyle(): HTMLStyleElement;
```

Defined in: [components/web/elements.ts:132](https://github.com/AgentiX-E/entity-resolver/blob/a596ddb31f58723b44cc6b32d48bb9becde99a10/packages/entity-resolver/src/visual/components/web/elements.ts#L132)

Build a `<style>` element with :host theme variables for the Shadow DOM.

###### Returns

`HTMLStyleElement`

###### Inherited from

[`ErBaseElement`](#abstract-erbaseelement).[`buildThemeStyle`](#buildthemestyle)

##### parseDataAttr()

```ts
protected parseDataAttr<T>(attr): T | null;
```

Defined in: [components/web/elements.ts:141](https://github.com/AgentiX-E/entity-resolver/blob/a596ddb31f58723b44cc6b32d48bb9becde99a10/packages/entity-resolver/src/visual/components/web/elements.ts#L141)

Parse a JSON attribute value safely.

###### Type Parameters

| Type Parameter |
| ------ |
| <a id="type-parameter-t-3"></a> `T` |

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `attr` | `string` \| `null` |

###### Returns

`T` \| `null`

###### Inherited from

[`ErBaseElement`](#abstract-erbaseelement).[`parseDataAttr`](#parsedataattr)

##### connectedCallback()

```ts
connectedCallback(): void;
```

Defined in: [components/web/elements.ts:290](https://github.com/AgentiX-E/entity-resolver/blob/a596ddb31f58723b44cc6b32d48bb9becde99a10/packages/entity-resolver/src/visual/components/web/elements.ts#L290)

###### Returns

`void`

##### attributeChangedCallback()

```ts
attributeChangedCallback(
   name, 
   _oldValue, 
   newValue
): void;
```

Defined in: [components/web/elements.ts:294](https://github.com/AgentiX-E/entity-resolver/blob/a596ddb31f58723b44cc6b32d48bb9becde99a10/packages/entity-resolver/src/visual/components/web/elements.ts#L294)

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `name` | `string` |
| `_oldValue` | `string` \| `null` |
| `newValue` | `string` \| `null` |

###### Returns

`void`

***

### ErMuChartElement

Defined in: [components/web/elements.ts:370](https://github.com/AgentiX-E/entity-resolver/blob/a596ddb31f58723b44cc6b32d48bb9becde99a10/packages/entity-resolver/src/visual/components/web/elements.ts#L370)

Base class for entity-resolver web components.
Provides common Shadow DOM setup and attribute observation.

Theme variables are applied via a `<style>` block inside the Shadow DOM
using :host selectors, rather than polluting the host element's inline styles.

#### Extends

- [`ErBaseElement`](#abstract-erbaseelement)

#### Constructors

##### Constructor

```ts
new ErMuChartElement(): ErMuChartElement;
```

Defined in: [components/web/elements.ts:126](https://github.com/AgentiX-E/entity-resolver/blob/a596ddb31f58723b44cc6b32d48bb9becde99a10/packages/entity-resolver/src/visual/components/web/elements.ts#L126)

###### Returns

[`ErMuChartElement`](#ermuchartelement)

###### Inherited from

[`ErBaseElement`](#abstract-erbaseelement).[`constructor`](#constructor)

#### Properties

##### root

```ts
protected root: ShadowRoot;
```

Defined in: [components/web/elements.ts:124](https://github.com/AgentiX-E/entity-resolver/blob/a596ddb31f58723b44cc6b32d48bb9becde99a10/packages/entity-resolver/src/visual/components/web/elements.ts#L124)

###### Inherited from

[`ErBaseElement`](#abstract-erbaseelement).[`root`](#root)

##### observedAttributes

```ts
readonly static observedAttributes: string[];
```

Defined in: [components/web/elements.ts:371](https://github.com/AgentiX-E/entity-resolver/blob/a596ddb31f58723b44cc6b32d48bb9becde99a10/packages/entity-resolver/src/visual/components/web/elements.ts#L371)

#### Accessors

##### data

###### Get Signature

```ts
get data(): MuChartData | null;
```

Defined in: [components/web/elements.ts:376](https://github.com/AgentiX-E/entity-resolver/blob/a596ddb31f58723b44cc6b32d48bb9becde99a10/packages/entity-resolver/src/visual/components/web/elements.ts#L376)

Chart data; assigning re-renders the component.

###### Returns

[`MuChartData`](#muchartdata) \| `null`

###### Set Signature

```ts
set data(value): void;
```

Defined in: [components/web/elements.ts:380](https://github.com/AgentiX-E/entity-resolver/blob/a596ddb31f58723b44cc6b32d48bb9becde99a10/packages/entity-resolver/src/visual/components/web/elements.ts#L380)

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `value` | [`MuChartData`](#muchartdata) \| `null` |

###### Returns

`void`

#### Methods

##### buildThemeStyle()

```ts
protected buildThemeStyle(): HTMLStyleElement;
```

Defined in: [components/web/elements.ts:132](https://github.com/AgentiX-E/entity-resolver/blob/a596ddb31f58723b44cc6b32d48bb9becde99a10/packages/entity-resolver/src/visual/components/web/elements.ts#L132)

Build a `<style>` element with :host theme variables for the Shadow DOM.

###### Returns

`HTMLStyleElement`

###### Inherited from

[`ErBaseElement`](#abstract-erbaseelement).[`buildThemeStyle`](#buildthemestyle)

##### parseDataAttr()

```ts
protected parseDataAttr<T>(attr): T | null;
```

Defined in: [components/web/elements.ts:141](https://github.com/AgentiX-E/entity-resolver/blob/a596ddb31f58723b44cc6b32d48bb9becde99a10/packages/entity-resolver/src/visual/components/web/elements.ts#L141)

Parse a JSON attribute value safely.

###### Type Parameters

| Type Parameter |
| ------ |
| <a id="type-parameter-t-4"></a> `T` |

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `attr` | `string` \| `null` |

###### Returns

`T` \| `null`

###### Inherited from

[`ErBaseElement`](#abstract-erbaseelement).[`parseDataAttr`](#parsedataattr)

##### connectedCallback()

```ts
connectedCallback(): void;
```

Defined in: [components/web/elements.ts:385](https://github.com/AgentiX-E/entity-resolver/blob/a596ddb31f58723b44cc6b32d48bb9becde99a10/packages/entity-resolver/src/visual/components/web/elements.ts#L385)

###### Returns

`void`

##### attributeChangedCallback()

```ts
attributeChangedCallback(
   name, 
   _oldValue, 
   newValue
): void;
```

Defined in: [components/web/elements.ts:389](https://github.com/AgentiX-E/entity-resolver/blob/a596ddb31f58723b44cc6b32d48bb9becde99a10/packages/entity-resolver/src/visual/components/web/elements.ts#L389)

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `name` | `string` |
| `_oldValue` | `string` \| `null` |
| `newValue` | `string` \| `null` |

###### Returns

`void`

***

### ErEvaluationRadarElement

Defined in: [components/web/elements.ts:481](https://github.com/AgentiX-E/entity-resolver/blob/a596ddb31f58723b44cc6b32d48bb9becde99a10/packages/entity-resolver/src/visual/components/web/elements.ts#L481)

Base class for entity-resolver web components.
Provides common Shadow DOM setup and attribute observation.

Theme variables are applied via a `<style>` block inside the Shadow DOM
using :host selectors, rather than polluting the host element's inline styles.

#### Extends

- [`ErBaseElement`](#abstract-erbaseelement)

#### Constructors

##### Constructor

```ts
new ErEvaluationRadarElement(): ErEvaluationRadarElement;
```

Defined in: [components/web/elements.ts:126](https://github.com/AgentiX-E/entity-resolver/blob/a596ddb31f58723b44cc6b32d48bb9becde99a10/packages/entity-resolver/src/visual/components/web/elements.ts#L126)

###### Returns

[`ErEvaluationRadarElement`](#erevaluationradarelement)

###### Inherited from

[`ErBaseElement`](#abstract-erbaseelement).[`constructor`](#constructor)

#### Properties

##### root

```ts
protected root: ShadowRoot;
```

Defined in: [components/web/elements.ts:124](https://github.com/AgentiX-E/entity-resolver/blob/a596ddb31f58723b44cc6b32d48bb9becde99a10/packages/entity-resolver/src/visual/components/web/elements.ts#L124)

###### Inherited from

[`ErBaseElement`](#abstract-erbaseelement).[`root`](#root)

##### observedAttributes

```ts
readonly static observedAttributes: string[];
```

Defined in: [components/web/elements.ts:482](https://github.com/AgentiX-E/entity-resolver/blob/a596ddb31f58723b44cc6b32d48bb9becde99a10/packages/entity-resolver/src/visual/components/web/elements.ts#L482)

#### Accessors

##### data

###### Get Signature

```ts
get data(): EvaluationRadarData | null;
```

Defined in: [components/web/elements.ts:487](https://github.com/AgentiX-E/entity-resolver/blob/a596ddb31f58723b44cc6b32d48bb9becde99a10/packages/entity-resolver/src/visual/components/web/elements.ts#L487)

Chart data; assigning re-renders the component.

###### Returns

[`EvaluationRadarData`](#evaluationradardata) \| `null`

###### Set Signature

```ts
set data(value): void;
```

Defined in: [components/web/elements.ts:491](https://github.com/AgentiX-E/entity-resolver/blob/a596ddb31f58723b44cc6b32d48bb9becde99a10/packages/entity-resolver/src/visual/components/web/elements.ts#L491)

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `value` | [`EvaluationRadarData`](#evaluationradardata) \| `null` |

###### Returns

`void`

#### Methods

##### buildThemeStyle()

```ts
protected buildThemeStyle(): HTMLStyleElement;
```

Defined in: [components/web/elements.ts:132](https://github.com/AgentiX-E/entity-resolver/blob/a596ddb31f58723b44cc6b32d48bb9becde99a10/packages/entity-resolver/src/visual/components/web/elements.ts#L132)

Build a `<style>` element with :host theme variables for the Shadow DOM.

###### Returns

`HTMLStyleElement`

###### Inherited from

[`ErBaseElement`](#abstract-erbaseelement).[`buildThemeStyle`](#buildthemestyle)

##### parseDataAttr()

```ts
protected parseDataAttr<T>(attr): T | null;
```

Defined in: [components/web/elements.ts:141](https://github.com/AgentiX-E/entity-resolver/blob/a596ddb31f58723b44cc6b32d48bb9becde99a10/packages/entity-resolver/src/visual/components/web/elements.ts#L141)

Parse a JSON attribute value safely.

###### Type Parameters

| Type Parameter |
| ------ |
| <a id="type-parameter-t-5"></a> `T` |

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `attr` | `string` \| `null` |

###### Returns

`T` \| `null`

###### Inherited from

[`ErBaseElement`](#abstract-erbaseelement).[`parseDataAttr`](#parsedataattr)

##### connectedCallback()

```ts
connectedCallback(): void;
```

Defined in: [components/web/elements.ts:496](https://github.com/AgentiX-E/entity-resolver/blob/a596ddb31f58723b44cc6b32d48bb9becde99a10/packages/entity-resolver/src/visual/components/web/elements.ts#L496)

###### Returns

`void`

##### attributeChangedCallback()

```ts
attributeChangedCallback(
   name, 
   _o, 
   n
): void;
```

Defined in: [components/web/elements.ts:500](https://github.com/AgentiX-E/entity-resolver/blob/a596ddb31f58723b44cc6b32d48bb9becde99a10/packages/entity-resolver/src/visual/components/web/elements.ts#L500)

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `name` | `string` |
| `_o` | `string` \| `null` |
| `n` | `string` \| `null` |

###### Returns

`void`

***

### ComparisonViewer

Defined in: [dashboard/comparison-viewer.ts:83](https://github.com/AgentiX-E/entity-resolver/blob/a596ddb31f58723b44cc6b32d48bb9becde99a10/packages/entity-resolver/src/visual/dashboard/comparison-viewer.ts#L83)

Comparison Viewer Custom Element.

Usage:
  `<er-comparison-viewer></er-comparison-viewer>`
  viewer.load(pairIndex, pipelineResult, records)

#### Extends

- `HTMLElement`

#### Constructors

##### Constructor

```ts
new ComparisonViewer(): ComparisonViewer;
```

Defined in: [dashboard/comparison-viewer.ts:86](https://github.com/AgentiX-E/entity-resolver/blob/a596ddb31f58723b44cc6b32d48bb9becde99a10/packages/entity-resolver/src/visual/dashboard/comparison-viewer.ts#L86)

###### Returns

[`ComparisonViewer`](#comparisonviewer)

###### Overrides

`HTMLElement.constructor`

#### Methods

##### load()

```ts
load(
   pairIndex, 
   result, 
   records
): void;
```

Defined in: [dashboard/comparison-viewer.ts:95](https://github.com/AgentiX-E/entity-resolver/blob/a596ddb31f58723b44cc6b32d48bb9becde99a10/packages/entity-resolver/src/visual/dashboard/comparison-viewer.ts#L95)

Load comparison data for a specific pair.

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `pairIndex` | `number` |
| `result` | `PipelineResult` |
| `records` | `RawRecord`[] |

###### Returns

`void`

***

### DashboardEventBus

Defined in: [dashboard/interactions.ts:33](https://github.com/AgentiX-E/entity-resolver/blob/a596ddb31f58723b44cc6b32d48bb9becde99a10/packages/entity-resolver/src/visual/dashboard/interactions.ts#L33)

Singleton event bus shared across all dashboard components.

#### Constructors

##### Constructor

```ts
new DashboardEventBus(root): DashboardEventBus;
```

Defined in: [dashboard/interactions.ts:38](https://github.com/AgentiX-E/entity-resolver/blob/a596ddb31f58723b44cc6b32d48bb9becde99a10/packages/entity-resolver/src/visual/dashboard/interactions.ts#L38)

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `root` | `HTMLElement` |

###### Returns

[`DashboardEventBus`](#dashboardeventbus)

#### Methods

##### emit()

```ts
emit(type, detail?): void;
```

Defined in: [dashboard/interactions.ts:58](https://github.com/AgentiX-E/entity-resolver/blob/a596ddb31f58723b44cc6b32d48bb9becde99a10/packages/entity-resolver/src/visual/dashboard/interactions.ts#L58)

Dispatch an event to every bus listening on the same element.

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `type` | [`DashboardEventType`](#dashboardeventtype) |
| `detail?` | `Record`\<`string`, `unknown`\> |

###### Returns

`void`

##### on()

```ts
on(type, handler): () => void;
```

Defined in: [dashboard/interactions.ts:82](https://github.com/AgentiX-E/entity-resolver/blob/a596ddb31f58723b44cc6b32d48bb9becde99a10/packages/entity-resolver/src/visual/dashboard/interactions.ts#L82)

Register a listener for a specific event type. Returns unsubscribe function.

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `type` | [`DashboardEventType`](#dashboardeventtype) |
| `handler` | `EventHandler` |

###### Returns

() => `void`

##### destroy()

```ts
destroy(): void;
```

Defined in: [dashboard/interactions.ts:95](https://github.com/AgentiX-E/entity-resolver/blob/a596ddb31f58723b44cc6b32d48bb9becde99a10/packages/entity-resolver/src/visual/dashboard/interactions.ts#L95)

Remove all handlers and DOM bridges. Used for cleanup on unmount.

###### Returns

`void`

***

### DashboardShell

Defined in: [dashboard/shell.ts:136](https://github.com/AgentiX-E/entity-resolver/blob/a596ddb31f58723b44cc6b32d48bb9becde99a10/packages/entity-resolver/src/visual/dashboard/shell.ts#L136)

Dashboard Shell Custom Element.

Usage:
  `<er-dashboard></er-dashboard>`
  document.querySelector('er-dashboard').load(pipelineResult)

#### Extends

- `HTMLElement`

#### Constructors

##### Constructor

```ts
new DashboardShell(): DashboardShell;
```

Defined in: [dashboard/shell.ts:143](https://github.com/AgentiX-E/entity-resolver/blob/a596ddb31f58723b44cc6b32d48bb9becde99a10/packages/entity-resolver/src/visual/dashboard/shell.ts#L143)

###### Returns

[`DashboardShell`](#dashboardshell)

###### Overrides

`HTMLElement.constructor`

#### Methods

##### connectedCallback()

```ts
connectedCallback(): void;
```

Defined in: [dashboard/shell.ts:149](https://github.com/AgentiX-E/entity-resolver/blob/a596ddb31f58723b44cc6b32d48bb9becde99a10/packages/entity-resolver/src/visual/dashboard/shell.ts#L149)

###### Returns

`void`

##### disconnectedCallback()

```ts
disconnectedCallback(): void;
```

Defined in: [dashboard/shell.ts:154](https://github.com/AgentiX-E/entity-resolver/blob/a596ddb31f58723b44cc6b32d48bb9becde99a10/packages/entity-resolver/src/visual/dashboard/shell.ts#L154)

###### Returns

`void`

##### load()

```ts
load(result, records?): void;
```

Defined in: [dashboard/shell.ts:164](https://github.com/AgentiX-E/entity-resolver/blob/a596ddb31f58723b44cc6b32d48bb9becde99a10/packages/entity-resolver/src/visual/dashboard/shell.ts#L164)

Load a PipelineResult and render all visualizations.

###### Parameters

| Parameter | Type | Description |
| ------ | ------ | ------ |
| `result` | `PipelineResult` | — pipeline output with clusters, pairs, diagnostics |
| `records?` | `RawRecord`[] | — optional source records for the comparison viewer |

###### Returns

`void`

## Interfaces

### DashboardEvent

Defined in: [dashboard/interactions.ts:16](https://github.com/AgentiX-E/entity-resolver/blob/a596ddb31f58723b44cc6b32d48bb9becde99a10/packages/entity-resolver/src/visual/dashboard/interactions.ts#L16)

#### Properties

##### type

```ts
type: DashboardEventType;
```

Defined in: [dashboard/interactions.ts:17](https://github.com/AgentiX-E/entity-resolver/blob/a596ddb31f58723b44cc6b32d48bb9becde99a10/packages/entity-resolver/src/visual/dashboard/interactions.ts#L17)

##### detail?

```ts
detail?: Record<string, unknown>;
```

Defined in: [dashboard/interactions.ts:18](https://github.com/AgentiX-E/entity-resolver/blob/a596ddb31f58723b44cc6b32d48bb9becde99a10/packages/entity-resolver/src/visual/dashboard/interactions.ts#L18)

***

### WaterfallBar

Defined in: [data/api.ts:12](https://github.com/AgentiX-E/entity-resolver/blob/a596ddb31f58723b44cc6b32d48bb9becde99a10/packages/entity-resolver/src/visual/data/api.ts#L12)

A single bar in the waterfall chart.

#### Properties

##### label

```ts
readonly label: string;
```

Defined in: [data/api.ts:13](https://github.com/AgentiX-E/entity-resolver/blob/a596ddb31f58723b44cc6b32d48bb9becde99a10/packages/entity-resolver/src/visual/data/api.ts#L13)

##### weight

```ts
readonly weight: number;
```

Defined in: [data/api.ts:14](https://github.com/AgentiX-E/entity-resolver/blob/a596ddb31f58723b44cc6b32d48bb9becde99a10/packages/entity-resolver/src/visual/data/api.ts#L14)

##### cumulative

```ts
readonly cumulative: number;
```

Defined in: [data/api.ts:15](https://github.com/AgentiX-E/entity-resolver/blob/a596ddb31f58723b44cc6b32d48bb9becde99a10/packages/entity-resolver/src/visual/data/api.ts#L15)

##### valueA

```ts
readonly valueA: string;
```

Defined in: [data/api.ts:16](https://github.com/AgentiX-E/entity-resolver/blob/a596ddb31f58723b44cc6b32d48bb9becde99a10/packages/entity-resolver/src/visual/data/api.ts#L16)

##### valueB

```ts
readonly valueB: string;
```

Defined in: [data/api.ts:17](https://github.com/AgentiX-E/entity-resolver/blob/a596ddb31f58723b44cc6b32d48bb9becde99a10/packages/entity-resolver/src/visual/data/api.ts#L17)

##### comparisonLevel

```ts
readonly comparisonLevel: string;
```

Defined in: [data/api.ts:18](https://github.com/AgentiX-E/entity-resolver/blob/a596ddb31f58723b44cc6b32d48bb9becde99a10/packages/entity-resolver/src/visual/data/api.ts#L18)

***

### WaterfallChartData

Defined in: [data/api.ts:22](https://github.com/AgentiX-E/entity-resolver/blob/a596ddb31f58723b44cc6b32d48bb9becde99a10/packages/entity-resolver/src/visual/data/api.ts#L22)

Complete waterfall chart data for a record pair.

#### Properties

##### recordPair

```ts
readonly recordPair: {
  idA: number;
  idB: number;
};
```

Defined in: [data/api.ts:23](https://github.com/AgentiX-E/entity-resolver/blob/a596ddb31f58723b44cc6b32d48bb9becde99a10/packages/entity-resolver/src/visual/data/api.ts#L23)

###### idA

```ts
readonly idA: number;
```

###### idB

```ts
readonly idB: number;
```

##### priorWeight

```ts
readonly priorWeight: number;
```

Defined in: [data/api.ts:24](https://github.com/AgentiX-E/entity-resolver/blob/a596ddb31f58723b44cc6b32d48bb9becde99a10/packages/entity-resolver/src/visual/data/api.ts#L24)

##### bars

```ts
readonly bars: readonly WaterfallBar[];
```

Defined in: [data/api.ts:25](https://github.com/AgentiX-E/entity-resolver/blob/a596ddb31f58723b44cc6b32d48bb9becde99a10/packages/entity-resolver/src/visual/data/api.ts#L25)

##### totalWeight

```ts
readonly totalWeight: number;
```

Defined in: [data/api.ts:26](https://github.com/AgentiX-E/entity-resolver/blob/a596ddb31f58723b44cc6b32d48bb9becde99a10/packages/entity-resolver/src/visual/data/api.ts#L26)

##### matchProbability

```ts
readonly matchProbability: number;
```

Defined in: [data/api.ts:27](https://github.com/AgentiX-E/entity-resolver/blob/a596ddb31f58723b44cc6b32d48bb9becde99a10/packages/entity-resolver/src/visual/data/api.ts#L27)

***

### HistogramBin

Defined in: [data/api.ts:82](https://github.com/AgentiX-E/entity-resolver/blob/a596ddb31f58723b44cc6b32d48bb9becde99a10/packages/entity-resolver/src/visual/data/api.ts#L82)

A histogram bin for match weight distribution.

#### Properties

##### minWeight

```ts
readonly minWeight: number;
```

Defined in: [data/api.ts:83](https://github.com/AgentiX-E/entity-resolver/blob/a596ddb31f58723b44cc6b32d48bb9becde99a10/packages/entity-resolver/src/visual/data/api.ts#L83)

##### maxWeight

```ts
readonly maxWeight: number;
```

Defined in: [data/api.ts:84](https://github.com/AgentiX-E/entity-resolver/blob/a596ddb31f58723b44cc6b32d48bb9becde99a10/packages/entity-resolver/src/visual/data/api.ts#L84)

##### count

```ts
readonly count: number;
```

Defined in: [data/api.ts:85](https://github.com/AgentiX-E/entity-resolver/blob/a596ddb31f58723b44cc6b32d48bb9becde99a10/packages/entity-resolver/src/visual/data/api.ts#L85)

***

### HistogramData

Defined in: [data/api.ts:89](https://github.com/AgentiX-E/entity-resolver/blob/a596ddb31f58723b44cc6b32d48bb9becde99a10/packages/entity-resolver/src/visual/data/api.ts#L89)

Complete histogram data.

#### Properties

##### bins

```ts
readonly bins: readonly HistogramBin[];
```

Defined in: [data/api.ts:90](https://github.com/AgentiX-E/entity-resolver/blob/a596ddb31f58723b44cc6b32d48bb9becde99a10/packages/entity-resolver/src/visual/data/api.ts#L90)

##### threshold?

```ts
readonly threshold?: number;
```

Defined in: [data/api.ts:91](https://github.com/AgentiX-E/entity-resolver/blob/a596ddb31f58723b44cc6b32d48bb9becde99a10/packages/entity-resolver/src/visual/data/api.ts#L91)

##### summary

```ts
readonly summary: {
  totalPairs: number;
  aboveThreshold: number;
  belowThreshold: number;
};
```

Defined in: [data/api.ts:92](https://github.com/AgentiX-E/entity-resolver/blob/a596ddb31f58723b44cc6b32d48bb9becde99a10/packages/entity-resolver/src/visual/data/api.ts#L92)

###### totalPairs

```ts
readonly totalPairs: number;
```

###### aboveThreshold

```ts
readonly aboveThreshold: number;
```

###### belowThreshold

```ts
readonly belowThreshold: number;
```

***

### MuFieldData

Defined in: [data/api.ts:164](https://github.com/AgentiX-E/entity-resolver/blob/a596ddb31f58723b44cc6b32d48bb9becde99a10/packages/entity-resolver/src/visual/data/api.ts#L164)

A single field's m/u parameters.

#### Properties

##### field

```ts
readonly field: string;
```

Defined in: [data/api.ts:165](https://github.com/AgentiX-E/entity-resolver/blob/a596ddb31f58723b44cc6b32d48bb9becde99a10/packages/entity-resolver/src/visual/data/api.ts#L165)

##### levels

```ts
readonly levels: readonly MuLevelData[];
```

Defined in: [data/api.ts:166](https://github.com/AgentiX-E/entity-resolver/blob/a596ddb31f58723b44cc6b32d48bb9becde99a10/packages/entity-resolver/src/visual/data/api.ts#L166)

***

### MuLevelData

Defined in: [data/api.ts:170](https://github.com/AgentiX-E/entity-resolver/blob/a596ddb31f58723b44cc6b32d48bb9becde99a10/packages/entity-resolver/src/visual/data/api.ts#L170)

Parameters for one comparison level.

#### Properties

##### label

```ts
readonly label: string;
```

Defined in: [data/api.ts:171](https://github.com/AgentiX-E/entity-resolver/blob/a596ddb31f58723b44cc6b32d48bb9becde99a10/packages/entity-resolver/src/visual/data/api.ts#L171)

##### mProbability

```ts
readonly mProbability: number;
```

Defined in: [data/api.ts:172](https://github.com/AgentiX-E/entity-resolver/blob/a596ddb31f58723b44cc6b32d48bb9becde99a10/packages/entity-resolver/src/visual/data/api.ts#L172)

##### uProbability

```ts
readonly uProbability: number;
```

Defined in: [data/api.ts:173](https://github.com/AgentiX-E/entity-resolver/blob/a596ddb31f58723b44cc6b32d48bb9becde99a10/packages/entity-resolver/src/visual/data/api.ts#L173)

##### weight

```ts
readonly weight: number;
```

Defined in: [data/api.ts:174](https://github.com/AgentiX-E/entity-resolver/blob/a596ddb31f58723b44cc6b32d48bb9becde99a10/packages/entity-resolver/src/visual/data/api.ts#L174)

***

### MuChartData

Defined in: [data/api.ts:178](https://github.com/AgentiX-E/entity-resolver/blob/a596ddb31f58723b44cc6b32d48bb9becde99a10/packages/entity-resolver/src/visual/data/api.ts#L178)

Complete m/u chart data.

#### Properties

##### fields

```ts
readonly fields: readonly MuFieldData[];
```

Defined in: [data/api.ts:179](https://github.com/AgentiX-E/entity-resolver/blob/a596ddb31f58723b44cc6b32d48bb9becde99a10/packages/entity-resolver/src/visual/data/api.ts#L179)

##### lambda

```ts
readonly lambda: number;
```

Defined in: [data/api.ts:180](https://github.com/AgentiX-E/entity-resolver/blob/a596ddb31f58723b44cc6b32d48bb9becde99a10/packages/entity-resolver/src/visual/data/api.ts#L180)

***

### ClusterTreeNode

Defined in: [data/api.ts:213](https://github.com/AgentiX-E/entity-resolver/blob/a596ddb31f58723b44cc6b32d48bb9becde99a10/packages/entity-resolver/src/visual/data/api.ts#L213)

Tree node for cluster exploration.

#### Properties

##### id

```ts
readonly id: string;
```

Defined in: [data/api.ts:214](https://github.com/AgentiX-E/entity-resolver/blob/a596ddb31f58723b44cc6b32d48bb9becde99a10/packages/entity-resolver/src/visual/data/api.ts#L214)

##### label

```ts
readonly label: string;
```

Defined in: [data/api.ts:215](https://github.com/AgentiX-E/entity-resolver/blob/a596ddb31f58723b44cc6b32d48bb9becde99a10/packages/entity-resolver/src/visual/data/api.ts#L215)

##### size

```ts
readonly size: number;
```

Defined in: [data/api.ts:216](https://github.com/AgentiX-E/entity-resolver/blob/a596ddb31f58723b44cc6b32d48bb9becde99a10/packages/entity-resolver/src/visual/data/api.ts#L216)

##### cohesion

```ts
readonly cohesion: number;
```

Defined in: [data/api.ts:217](https://github.com/AgentiX-E/entity-resolver/blob/a596ddb31f58723b44cc6b32d48bb9becde99a10/packages/entity-resolver/src/visual/data/api.ts#L217)

##### children

```ts
readonly children: readonly ClusterTreeNode[];
```

Defined in: [data/api.ts:218](https://github.com/AgentiX-E/entity-resolver/blob/a596ddb31f58723b44cc6b32d48bb9becde99a10/packages/entity-resolver/src/visual/data/api.ts#L218)

***

### ClusterExplorerData

Defined in: [data/api.ts:222](https://github.com/AgentiX-E/entity-resolver/blob/a596ddb31f58723b44cc6b32d48bb9becde99a10/packages/entity-resolver/src/visual/data/api.ts#L222)

Complete cluster explorer data.

#### Properties

##### tree

```ts
readonly tree: ClusterTreeNode;
```

Defined in: [data/api.ts:223](https://github.com/AgentiX-E/entity-resolver/blob/a596ddb31f58723b44cc6b32d48bb9becde99a10/packages/entity-resolver/src/visual/data/api.ts#L223)

##### totalClusters

```ts
readonly totalClusters: number;
```

Defined in: [data/api.ts:224](https://github.com/AgentiX-E/entity-resolver/blob/a596ddb31f58723b44cc6b32d48bb9becde99a10/packages/entity-resolver/src/visual/data/api.ts#L224)

##### totalRecords

```ts
readonly totalRecords: number;
```

Defined in: [data/api.ts:225](https://github.com/AgentiX-E/entity-resolver/blob/a596ddb31f58723b44cc6b32d48bb9becde99a10/packages/entity-resolver/src/visual/data/api.ts#L225)

##### singletonCount

```ts
readonly singletonCount: number;
```

Defined in: [data/api.ts:226](https://github.com/AgentiX-E/entity-resolver/blob/a596ddb31f58723b44cc6b32d48bb9becde99a10/packages/entity-resolver/src/visual/data/api.ts#L226)

***

### RecordSummary

Defined in: [data/api.ts:230](https://github.com/AgentiX-E/entity-resolver/blob/a596ddb31f58723b44cc6b32d48bb9becde99a10/packages/entity-resolver/src/visual/data/api.ts#L230)

A summary of a single record for display in cluster view.

#### Properties

##### id

```ts
readonly id: number;
```

Defined in: [data/api.ts:231](https://github.com/AgentiX-E/entity-resolver/blob/a596ddb31f58723b44cc6b32d48bb9becde99a10/packages/entity-resolver/src/visual/data/api.ts#L231)

##### fields

```ts
readonly fields: Readonly<Record<string, unknown>>;
```

Defined in: [data/api.ts:232](https://github.com/AgentiX-E/entity-resolver/blob/a596ddb31f58723b44cc6b32d48bb9becde99a10/packages/entity-resolver/src/visual/data/api.ts#L232)

***

### EvaluationAxis

Defined in: [data/api.ts:279](https://github.com/AgentiX-E/entity-resolver/blob/a596ddb31f58723b44cc6b32d48bb9becde99a10/packages/entity-resolver/src/visual/data/api.ts#L279)

Single axis in the evaluation radar chart.

#### Properties

##### name

```ts
readonly name: string;
```

Defined in: [data/api.ts:280](https://github.com/AgentiX-E/entity-resolver/blob/a596ddb31f58723b44cc6b32d48bb9becde99a10/packages/entity-resolver/src/visual/data/api.ts#L280)

##### value

```ts
readonly value: number;
```

Defined in: [data/api.ts:281](https://github.com/AgentiX-E/entity-resolver/blob/a596ddb31f58723b44cc6b32d48bb9becde99a10/packages/entity-resolver/src/visual/data/api.ts#L281)

##### maxValue

```ts
readonly maxValue: number;
```

Defined in: [data/api.ts:282](https://github.com/AgentiX-E/entity-resolver/blob/a596ddb31f58723b44cc6b32d48bb9becde99a10/packages/entity-resolver/src/visual/data/api.ts#L282)

***

### EvaluationRadarData

Defined in: [data/api.ts:286](https://github.com/AgentiX-E/entity-resolver/blob/a596ddb31f58723b44cc6b32d48bb9becde99a10/packages/entity-resolver/src/visual/data/api.ts#L286)

Complete evaluation visualization data.

#### Properties

##### axes

```ts
readonly axes: readonly EvaluationAxis[];
```

Defined in: [data/api.ts:287](https://github.com/AgentiX-E/entity-resolver/blob/a596ddb31f58723b44cc6b32d48bb9becde99a10/packages/entity-resolver/src/visual/data/api.ts#L287)

***

### UnlinkablesData

Defined in: [data/api.ts:330](https://github.com/AgentiX-E/entity-resolver/blob/a596ddb31f58723b44cc6b32d48bb9becde99a10/packages/entity-resolver/src/visual/data/api.ts#L330)

Unlinkable record analysis data.

#### Properties

##### totalRecords

```ts
readonly totalRecords: number;
```

Defined in: [data/api.ts:331](https://github.com/AgentiX-E/entity-resolver/blob/a596ddb31f58723b44cc6b32d48bb9becde99a10/packages/entity-resolver/src/visual/data/api.ts#L331)

##### linkedRecords

```ts
readonly linkedRecords: number;
```

Defined in: [data/api.ts:332](https://github.com/AgentiX-E/entity-resolver/blob/a596ddb31f58723b44cc6b32d48bb9becde99a10/packages/entity-resolver/src/visual/data/api.ts#L332)

##### unlinkedRecords

```ts
readonly unlinkedRecords: number;
```

Defined in: [data/api.ts:333](https://github.com/AgentiX-E/entity-resolver/blob/a596ddb31f58723b44cc6b32d48bb9becde99a10/packages/entity-resolver/src/visual/data/api.ts#L333)

##### matchRate

```ts
readonly matchRate: number;
```

Defined in: [data/api.ts:334](https://github.com/AgentiX-E/entity-resolver/blob/a596ddb31f58723b44cc6b32d48bb9becde99a10/packages/entity-resolver/src/visual/data/api.ts#L334)

***

### WaterfallState

Defined in: [headless/state-machines.ts:20](https://github.com/AgentiX-E/entity-resolver/blob/a596ddb31f58723b44cc6b32d48bb9becde99a10/packages/entity-resolver/src/visual/headless/state-machines.ts#L20)

#### Properties

##### data

```ts
readonly data: WaterfallChartData | null;
```

Defined in: [headless/state-machines.ts:21](https://github.com/AgentiX-E/entity-resolver/blob/a596ddb31f58723b44cc6b32d48bb9becde99a10/packages/entity-resolver/src/visual/headless/state-machines.ts#L21)

##### hoveredBar

```ts
readonly hoveredBar: number | null;
```

Defined in: [headless/state-machines.ts:22](https://github.com/AgentiX-E/entity-resolver/blob/a596ddb31f58723b44cc6b32d48bb9becde99a10/packages/entity-resolver/src/visual/headless/state-machines.ts#L22)

##### selectedPair

```ts
readonly selectedPair: number;
```

Defined in: [headless/state-machines.ts:23](https://github.com/AgentiX-E/entity-resolver/blob/a596ddb31f58723b44cc6b32d48bb9becde99a10/packages/entity-resolver/src/visual/headless/state-machines.ts#L23)

***

### WaterfallActions

Defined in: [headless/state-machines.ts:26](https://github.com/AgentiX-E/entity-resolver/blob/a596ddb31f58723b44cc6b32d48bb9becde99a10/packages/entity-resolver/src/visual/headless/state-machines.ts#L26)

#### Methods

##### hover()

```ts
hover(barIndex): void;
```

Defined in: [headless/state-machines.ts:27](https://github.com/AgentiX-E/entity-resolver/blob/a596ddb31f58723b44cc6b32d48bb9becde99a10/packages/entity-resolver/src/visual/headless/state-machines.ts#L27)

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `barIndex` | `number` |

###### Returns

`void`

##### unhover()

```ts
unhover(): void;
```

Defined in: [headless/state-machines.ts:28](https://github.com/AgentiX-E/entity-resolver/blob/a596ddb31f58723b44cc6b32d48bb9becde99a10/packages/entity-resolver/src/visual/headless/state-machines.ts#L28)

###### Returns

`void`

##### selectPair()

```ts
selectPair(pairIndex): void;
```

Defined in: [headless/state-machines.ts:29](https://github.com/AgentiX-E/entity-resolver/blob/a596ddb31f58723b44cc6b32d48bb9becde99a10/packages/entity-resolver/src/visual/headless/state-machines.ts#L29)

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `pairIndex` | `number` |

###### Returns

`void`

##### loadData()

```ts
loadData(data): void;
```

Defined in: [headless/state-machines.ts:30](https://github.com/AgentiX-E/entity-resolver/blob/a596ddb31f58723b44cc6b32d48bb9becde99a10/packages/entity-resolver/src/visual/headless/state-machines.ts#L30)

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `data` | [`WaterfallChartData`](#waterfallchartdata) |

###### Returns

`void`

***

### HistogramState

Defined in: [headless/state-machines.ts:62](https://github.com/AgentiX-E/entity-resolver/blob/a596ddb31f58723b44cc6b32d48bb9becde99a10/packages/entity-resolver/src/visual/headless/state-machines.ts#L62)

#### Properties

##### data

```ts
readonly data: HistogramData | null;
```

Defined in: [headless/state-machines.ts:63](https://github.com/AgentiX-E/entity-resolver/blob/a596ddb31f58723b44cc6b32d48bb9becde99a10/packages/entity-resolver/src/visual/headless/state-machines.ts#L63)

##### hoveredBin

```ts
readonly hoveredBin: number | null;
```

Defined in: [headless/state-machines.ts:64](https://github.com/AgentiX-E/entity-resolver/blob/a596ddb31f58723b44cc6b32d48bb9becde99a10/packages/entity-resolver/src/visual/headless/state-machines.ts#L64)

##### threshold

```ts
readonly threshold: number;
```

Defined in: [headless/state-machines.ts:65](https://github.com/AgentiX-E/entity-resolver/blob/a596ddb31f58723b44cc6b32d48bb9becde99a10/packages/entity-resolver/src/visual/headless/state-machines.ts#L65)

***

### HistogramActions

Defined in: [headless/state-machines.ts:68](https://github.com/AgentiX-E/entity-resolver/blob/a596ddb31f58723b44cc6b32d48bb9becde99a10/packages/entity-resolver/src/visual/headless/state-machines.ts#L68)

#### Methods

##### hover()

```ts
hover(binIndex): void;
```

Defined in: [headless/state-machines.ts:69](https://github.com/AgentiX-E/entity-resolver/blob/a596ddb31f58723b44cc6b32d48bb9becde99a10/packages/entity-resolver/src/visual/headless/state-machines.ts#L69)

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `binIndex` | `number` |

###### Returns

`void`

##### unhover()

```ts
unhover(): void;
```

Defined in: [headless/state-machines.ts:70](https://github.com/AgentiX-E/entity-resolver/blob/a596ddb31f58723b44cc6b32d48bb9becde99a10/packages/entity-resolver/src/visual/headless/state-machines.ts#L70)

###### Returns

`void`

##### setThreshold()

```ts
setThreshold(t): void;
```

Defined in: [headless/state-machines.ts:71](https://github.com/AgentiX-E/entity-resolver/blob/a596ddb31f58723b44cc6b32d48bb9becde99a10/packages/entity-resolver/src/visual/headless/state-machines.ts#L71)

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `t` | `number` |

###### Returns

`void`

##### loadData()

```ts
loadData(data): void;
```

Defined in: [headless/state-machines.ts:72](https://github.com/AgentiX-E/entity-resolver/blob/a596ddb31f58723b44cc6b32d48bb9becde99a10/packages/entity-resolver/src/visual/headless/state-machines.ts#L72)

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `data` | [`HistogramData`](#histogramdata) |

###### Returns

`void`

***

### ClusterExplorerState

Defined in: [headless/state-machines.ts:105](https://github.com/AgentiX-E/entity-resolver/blob/a596ddb31f58723b44cc6b32d48bb9becde99a10/packages/entity-resolver/src/visual/headless/state-machines.ts#L105)

#### Properties

##### data

```ts
readonly data: ClusterExplorerData | null;
```

Defined in: [headless/state-machines.ts:106](https://github.com/AgentiX-E/entity-resolver/blob/a596ddb31f58723b44cc6b32d48bb9becde99a10/packages/entity-resolver/src/visual/headless/state-machines.ts#L106)

##### expandedNodes

```ts
readonly expandedNodes: ReadonlySet<string>;
```

Defined in: [headless/state-machines.ts:107](https://github.com/AgentiX-E/entity-resolver/blob/a596ddb31f58723b44cc6b32d48bb9becde99a10/packages/entity-resolver/src/visual/headless/state-machines.ts#L107)

##### selectedNode

```ts
readonly selectedNode: string | null;
```

Defined in: [headless/state-machines.ts:108](https://github.com/AgentiX-E/entity-resolver/blob/a596ddb31f58723b44cc6b32d48bb9becde99a10/packages/entity-resolver/src/visual/headless/state-machines.ts#L108)

***

### ClusterExplorerActions

Defined in: [headless/state-machines.ts:111](https://github.com/AgentiX-E/entity-resolver/blob/a596ddb31f58723b44cc6b32d48bb9becde99a10/packages/entity-resolver/src/visual/headless/state-machines.ts#L111)

#### Methods

##### toggleNode()

```ts
toggleNode(nodeId): void;
```

Defined in: [headless/state-machines.ts:112](https://github.com/AgentiX-E/entity-resolver/blob/a596ddb31f58723b44cc6b32d48bb9becde99a10/packages/entity-resolver/src/visual/headless/state-machines.ts#L112)

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `nodeId` | `string` |

###### Returns

`void`

##### selectNode()

```ts
selectNode(nodeId): void;
```

Defined in: [headless/state-machines.ts:113](https://github.com/AgentiX-E/entity-resolver/blob/a596ddb31f58723b44cc6b32d48bb9becde99a10/packages/entity-resolver/src/visual/headless/state-machines.ts#L113)

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `nodeId` | `string` |

###### Returns

`void`

##### loadData()

```ts
loadData(data): void;
```

Defined in: [headless/state-machines.ts:114](https://github.com/AgentiX-E/entity-resolver/blob/a596ddb31f58723b44cc6b32d48bb9becde99a10/packages/entity-resolver/src/visual/headless/state-machines.ts#L114)

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `data` | [`ClusterExplorerData`](#clusterexplorerdata) |

###### Returns

`void`

##### expandAll()

```ts
expandAll(): void;
```

Defined in: [headless/state-machines.ts:115](https://github.com/AgentiX-E/entity-resolver/blob/a596ddb31f58723b44cc6b32d48bb9becde99a10/packages/entity-resolver/src/visual/headless/state-machines.ts#L115)

###### Returns

`void`

##### collapseAll()

```ts
collapseAll(): void;
```

Defined in: [headless/state-machines.ts:116](https://github.com/AgentiX-E/entity-resolver/blob/a596ddb31f58723b44cc6b32d48bb9becde99a10/packages/entity-resolver/src/visual/headless/state-machines.ts#L116)

###### Returns

`void`

***

### MuChartState

Defined in: [headless/state-machines.ts:171](https://github.com/AgentiX-E/entity-resolver/blob/a596ddb31f58723b44cc6b32d48bb9becde99a10/packages/entity-resolver/src/visual/headless/state-machines.ts#L171)

#### Properties

##### data

```ts
readonly data: MuChartData | null;
```

Defined in: [headless/state-machines.ts:172](https://github.com/AgentiX-E/entity-resolver/blob/a596ddb31f58723b44cc6b32d48bb9becde99a10/packages/entity-resolver/src/visual/headless/state-machines.ts#L172)

##### selectedField

```ts
readonly selectedField: number | null;
```

Defined in: [headless/state-machines.ts:173](https://github.com/AgentiX-E/entity-resolver/blob/a596ddb31f58723b44cc6b32d48bb9becde99a10/packages/entity-resolver/src/visual/headless/state-machines.ts#L173)

##### viewMode

```ts
readonly viewMode: "grouped" | "stacked";
```

Defined in: [headless/state-machines.ts:174](https://github.com/AgentiX-E/entity-resolver/blob/a596ddb31f58723b44cc6b32d48bb9becde99a10/packages/entity-resolver/src/visual/headless/state-machines.ts#L174)

***

### MuChartActions

Defined in: [headless/state-machines.ts:177](https://github.com/AgentiX-E/entity-resolver/blob/a596ddb31f58723b44cc6b32d48bb9becde99a10/packages/entity-resolver/src/visual/headless/state-machines.ts#L177)

#### Methods

##### selectField()

```ts
selectField(fieldIndex): void;
```

Defined in: [headless/state-machines.ts:178](https://github.com/AgentiX-E/entity-resolver/blob/a596ddb31f58723b44cc6b32d48bb9becde99a10/packages/entity-resolver/src/visual/headless/state-machines.ts#L178)

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `fieldIndex` | `number` |

###### Returns

`void`

##### setViewMode()

```ts
setViewMode(mode): void;
```

Defined in: [headless/state-machines.ts:179](https://github.com/AgentiX-E/entity-resolver/blob/a596ddb31f58723b44cc6b32d48bb9becde99a10/packages/entity-resolver/src/visual/headless/state-machines.ts#L179)

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `mode` | `"grouped"` \| `"stacked"` |

###### Returns

`void`

##### loadData()

```ts
loadData(data): void;
```

Defined in: [headless/state-machines.ts:180](https://github.com/AgentiX-E/entity-resolver/blob/a596ddb31f58723b44cc6b32d48bb9becde99a10/packages/entity-resolver/src/visual/headless/state-machines.ts#L180)

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `data` | [`MuChartData`](#muchartdata) |

###### Returns

`void`

## Type Aliases

### DashboardEventType

```ts
type DashboardEventType = 
  | "cluster:select"
  | "pair:select"
  | "threshold:change"
  | "record:hover"
  | "view:switch";
```

Defined in: [dashboard/interactions.ts:13](https://github.com/AgentiX-E/entity-resolver/blob/a596ddb31f58723b44cc6b32d48bb9becde99a10/packages/entity-resolver/src/visual/dashboard/interactions.ts#L13)

Dashboard Event Bus — lightweight cross-component communication.

Enables decoupled interaction between dashboard components:
- Cluster click → Waterfall updates to show best pair
- Threshold drag → Histogram + Cluster re-render
- Pair select → Comparison Viewer shows details

Zero dependencies. Uses DOM CustomEvent under the hood
for interoperability with Web Components.

## Variables

### DEFAULT\_THEME

```ts
const DEFAULT_THEME: {
  "--er-color-primary": "#1a73e8";
  "--er-color-match": "#34a853";
  "--er-color-nonmatch": "#ea4335";
  "--er-color-prior": "#9aa0a6";
  "--er-color-background": "#ffffff";
  "--er-color-text": "#202124";
  "--er-color-border": "#dadce0";
  "--er-font-family": "system-ui, -apple-system, sans-serif";
  "--er-font-size-sm": "12px";
  "--er-font-size-md": "14px";
  "--er-font-size-lg": "18px";
  "--er-bar-height": "24px";
  "--er-bar-gap": "4px";
  "--er-border-radius": "4px";
  "--er-shadow": "0 1px 3px rgba(0,0,0,0.12)";
  "--er-transition": "200ms ease";
  "--er-max-width": "800px";
};
```

Defined in: [components/web/elements.ts:45](https://github.com/AgentiX-E/entity-resolver/blob/a596ddb31f58723b44cc6b32d48bb9becde99a10/packages/entity-resolver/src/visual/components/web/elements.ts#L45)

Default CSS custom properties for theming. Consumers override these.

#### Type Declaration

| Name | Type | Default value | Defined in |
| ------ | ------ | ------ | ------ |
| <a id="property-er-color-primary"></a> `--er-color-primary` | `"#1a73e8"` | `'#1a73e8'` | [components/web/elements.ts:46](https://github.com/AgentiX-E/entity-resolver/blob/a596ddb31f58723b44cc6b32d48bb9becde99a10/packages/entity-resolver/src/visual/components/web/elements.ts#L46) |
| <a id="property-er-color-match"></a> `--er-color-match` | `"#34a853"` | `'#34a853'` | [components/web/elements.ts:47](https://github.com/AgentiX-E/entity-resolver/blob/a596ddb31f58723b44cc6b32d48bb9becde99a10/packages/entity-resolver/src/visual/components/web/elements.ts#L47) |
| <a id="property-er-color-nonmatch"></a> `--er-color-nonmatch` | `"#ea4335"` | `'#ea4335'` | [components/web/elements.ts:48](https://github.com/AgentiX-E/entity-resolver/blob/a596ddb31f58723b44cc6b32d48bb9becde99a10/packages/entity-resolver/src/visual/components/web/elements.ts#L48) |
| <a id="property-er-color-prior"></a> `--er-color-prior` | `"#9aa0a6"` | `'#9aa0a6'` | [components/web/elements.ts:49](https://github.com/AgentiX-E/entity-resolver/blob/a596ddb31f58723b44cc6b32d48bb9becde99a10/packages/entity-resolver/src/visual/components/web/elements.ts#L49) |
| <a id="property-er-color-background"></a> `--er-color-background` | `"#ffffff"` | `'#ffffff'` | [components/web/elements.ts:50](https://github.com/AgentiX-E/entity-resolver/blob/a596ddb31f58723b44cc6b32d48bb9becde99a10/packages/entity-resolver/src/visual/components/web/elements.ts#L50) |
| <a id="property-er-color-text"></a> `--er-color-text` | `"#202124"` | `'#202124'` | [components/web/elements.ts:51](https://github.com/AgentiX-E/entity-resolver/blob/a596ddb31f58723b44cc6b32d48bb9becde99a10/packages/entity-resolver/src/visual/components/web/elements.ts#L51) |
| <a id="property-er-color-border"></a> `--er-color-border` | `"#dadce0"` | `'#dadce0'` | [components/web/elements.ts:52](https://github.com/AgentiX-E/entity-resolver/blob/a596ddb31f58723b44cc6b32d48bb9becde99a10/packages/entity-resolver/src/visual/components/web/elements.ts#L52) |
| <a id="property-er-font-family"></a> `--er-font-family` | `"system-ui, -apple-system, sans-serif"` | `'system-ui, -apple-system, sans-serif'` | [components/web/elements.ts:53](https://github.com/AgentiX-E/entity-resolver/blob/a596ddb31f58723b44cc6b32d48bb9becde99a10/packages/entity-resolver/src/visual/components/web/elements.ts#L53) |
| <a id="property-er-font-size-sm"></a> `--er-font-size-sm` | `"12px"` | `'12px'` | [components/web/elements.ts:54](https://github.com/AgentiX-E/entity-resolver/blob/a596ddb31f58723b44cc6b32d48bb9becde99a10/packages/entity-resolver/src/visual/components/web/elements.ts#L54) |
| <a id="property-er-font-size-md"></a> `--er-font-size-md` | `"14px"` | `'14px'` | [components/web/elements.ts:55](https://github.com/AgentiX-E/entity-resolver/blob/a596ddb31f58723b44cc6b32d48bb9becde99a10/packages/entity-resolver/src/visual/components/web/elements.ts#L55) |
| <a id="property-er-font-size-lg"></a> `--er-font-size-lg` | `"18px"` | `'18px'` | [components/web/elements.ts:56](https://github.com/AgentiX-E/entity-resolver/blob/a596ddb31f58723b44cc6b32d48bb9becde99a10/packages/entity-resolver/src/visual/components/web/elements.ts#L56) |
| <a id="property-er-bar-height"></a> `--er-bar-height` | `"24px"` | `'24px'` | [components/web/elements.ts:57](https://github.com/AgentiX-E/entity-resolver/blob/a596ddb31f58723b44cc6b32d48bb9becde99a10/packages/entity-resolver/src/visual/components/web/elements.ts#L57) |
| <a id="property-er-bar-gap"></a> `--er-bar-gap` | `"4px"` | `'4px'` | [components/web/elements.ts:58](https://github.com/AgentiX-E/entity-resolver/blob/a596ddb31f58723b44cc6b32d48bb9becde99a10/packages/entity-resolver/src/visual/components/web/elements.ts#L58) |
| <a id="property-er-border-radius"></a> `--er-border-radius` | `"4px"` | `'4px'` | [components/web/elements.ts:59](https://github.com/AgentiX-E/entity-resolver/blob/a596ddb31f58723b44cc6b32d48bb9becde99a10/packages/entity-resolver/src/visual/components/web/elements.ts#L59) |
| <a id="property-er-shadow"></a> `--er-shadow` | `"0 1px 3px rgba(0,0,0,0.12)"` | `'0 1px 3px rgba(0,0,0,0.12)'` | [components/web/elements.ts:60](https://github.com/AgentiX-E/entity-resolver/blob/a596ddb31f58723b44cc6b32d48bb9becde99a10/packages/entity-resolver/src/visual/components/web/elements.ts#L60) |
| <a id="property-er-transition"></a> `--er-transition` | `"200ms ease"` | `'200ms ease'` | [components/web/elements.ts:61](https://github.com/AgentiX-E/entity-resolver/blob/a596ddb31f58723b44cc6b32d48bb9becde99a10/packages/entity-resolver/src/visual/components/web/elements.ts#L61) |
| <a id="property-er-max-width"></a> `--er-max-width` | `"800px"` | `'800px'` | [components/web/elements.ts:62](https://github.com/AgentiX-E/entity-resolver/blob/a596ddb31f58723b44cc6b32d48bb9becde99a10/packages/entity-resolver/src/visual/components/web/elements.ts#L62) |

***

### THEME\_VARIABLE\_COUNT

```ts
const THEME_VARIABLE_COUNT: number;
```

Defined in: [components/web/elements.ts:66](https://github.com/AgentiX-E/entity-resolver/blob/a596ddb31f58723b44cc6b32d48bb9becde99a10/packages/entity-resolver/src/visual/components/web/elements.ts#L66)

Number of customizable theme variables.

## Functions

### registerAllElements()

```ts
function registerAllElements(): void;
```

Defined in: [components/web/elements.ts:524](https://github.com/AgentiX-E/entity-resolver/blob/a596ddb31f58723b44cc6b32d48bb9becde99a10/packages/entity-resolver/src/visual/components/web/elements.ts#L524)

Register all custom elements. Safe to call multiple times — idempotent.

#### Returns

`void`

***

### renderWaterfallSvg()

```ts
function renderWaterfallSvg(data, containerWidth?): SVGSVGElement;
```

Defined in: [components/web/svg-charts.ts:51](https://github.com/AgentiX-E/entity-resolver/blob/a596ddb31f58723b44cc6b32d48bb9becde99a10/packages/entity-resolver/src/visual/components/web/svg-charts.ts#L51)

#### Parameters

| Parameter | Type | Default value |
| ------ | ------ | ------ |
| `data` | [`WaterfallChartData`](#waterfallchartdata) | `undefined` |
| `containerWidth?` | `number` | `600` |

#### Returns

`SVGSVGElement`

***

### renderHistogramSvg()

```ts
function renderHistogramSvg(data, containerWidth?): SVGSVGElement;
```

Defined in: [components/web/svg-charts.ts:202](https://github.com/AgentiX-E/entity-resolver/blob/a596ddb31f58723b44cc6b32d48bb9becde99a10/packages/entity-resolver/src/visual/components/web/svg-charts.ts#L202)

#### Parameters

| Parameter | Type | Default value |
| ------ | ------ | ------ |
| `data` | [`HistogramData`](#histogramdata) | `undefined` |
| `containerWidth?` | `number` | `600` |

#### Returns

`SVGSVGElement`

***

### renderEvaluationRadarSvg()

```ts
function renderEvaluationRadarSvg(data, containerWidth?): SVGSVGElement;
```

Defined in: [components/web/svg-charts.ts:303](https://github.com/AgentiX-E/entity-resolver/blob/a596ddb31f58723b44cc6b32d48bb9becde99a10/packages/entity-resolver/src/visual/components/web/svg-charts.ts#L303)

#### Parameters

| Parameter | Type | Default value |
| ------ | ------ | ------ |
| `data` | [`EvaluationRadarData`](#evaluationradardata) | `undefined` |
| `containerWidth?` | `number` | `400` |

#### Returns

`SVGSVGElement`

***

### exportDashboardHTML()

```ts
function exportDashboardHTML(result, records?): string;
```

Defined in: [dashboard/index.ts:28](https://github.com/AgentiX-E/entity-resolver/blob/a596ddb31f58723b44cc6b32d48bb9becde99a10/packages/entity-resolver/src/visual/dashboard/index.ts#L28)

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `result` | `PipelineResult` |
| `records?` | `RawRecord`[] |

#### Returns

`string`

***

### buildWaterfallData()

```ts
function buildWaterfallData(result, pairIndex): WaterfallChartData;
```

Defined in: [data/api.ts:34](https://github.com/AgentiX-E/entity-resolver/blob/a596ddb31f58723b44cc6b32d48bb9becde99a10/packages/entity-resolver/src/visual/data/api.ts#L34)

Build waterfall chart data from a pipeline result.
Shows how each field contributes to the total match weight.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `result` | `PipelineResult` |
| `pairIndex` | `number` |

#### Returns

[`WaterfallChartData`](#waterfallchartdata)

***

### buildHistogramData()

```ts
function buildHistogramData(result, threshold?): HistogramData;
```

Defined in: [data/api.ts:102](https://github.com/AgentiX-E/entity-resolver/blob/a596ddb31f58723b44cc6b32d48bb9becde99a10/packages/entity-resolver/src/visual/data/api.ts#L102)

Build match weight histogram data from pipeline diagnostics.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `result` | `PipelineResult` |
| `threshold?` | `number` |

#### Returns

[`HistogramData`](#histogramdata)

***

### buildMuChartData()

```ts
function buildMuChartData(result, lambda?): MuChartData;
```

Defined in: [data/api.ts:186](https://github.com/AgentiX-E/entity-resolver/blob/a596ddb31f58723b44cc6b32d48bb9becde99a10/packages/entity-resolver/src/visual/data/api.ts#L186)

Build m/u parameter chart data from pipeline diagnostics.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `result` | `PipelineResult` |
| `lambda?` | `number` |

#### Returns

[`MuChartData`](#muchartdata)

***

### buildClusterData()

```ts
function buildClusterData(result, _records?): ClusterExplorerData;
```

Defined in: [data/api.ts:238](https://github.com/AgentiX-E/entity-resolver/blob/a596ddb31f58723b44cc6b32d48bb9becde99a10/packages/entity-resolver/src/visual/data/api.ts#L238)

Build cluster tree data for interactive exploration.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `result` | `PipelineResult` |
| `_records?` | readonly `Record`\<`string`, `unknown`\>[] |

#### Returns

[`ClusterExplorerData`](#clusterexplorerdata)

***

### buildEvaluationData()

```ts
function buildEvaluationData(metrics): EvaluationRadarData;
```

Defined in: [data/api.ts:293](https://github.com/AgentiX-E/entity-resolver/blob/a596ddb31f58723b44cc6b32d48bb9becde99a10/packages/entity-resolver/src/visual/data/api.ts#L293)

Build 12-axis evaluation radar chart data from evaluation metrics.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `metrics` | \{ `pairwisePrecision`: `number`; `pairwiseRecall`: `number`; `pairwiseF1`: `number`; `clusterPrecision`: `number`; `clusterRecall`: `number`; `clusterF1`: `number`; `bCubedPrecision`: `number`; `bCubedRecall`: `number`; `bCubedF1`: `number`; `adjustedRandIndex`: `number`; `fowlkesMallowsIndex`: `number`; `vMeasure`: `number`; \} |
| `metrics.pairwisePrecision` | `number` |
| `metrics.pairwiseRecall` | `number` |
| `metrics.pairwiseF1` | `number` |
| `metrics.clusterPrecision` | `number` |
| `metrics.clusterRecall` | `number` |
| `metrics.clusterF1` | `number` |
| `metrics.bCubedPrecision` | `number` |
| `metrics.bCubedRecall` | `number` |
| `metrics.bCubedF1` | `number` |
| `metrics.adjustedRandIndex` | `number` |
| `metrics.fowlkesMallowsIndex` | `number` |
| `metrics.vMeasure` | `number` |

#### Returns

[`EvaluationRadarData`](#evaluationradardata)

***

### buildUnlinkablesData()

```ts
function buildUnlinkablesData(result): UnlinkablesData;
```

Defined in: [data/api.ts:340](https://github.com/AgentiX-E/entity-resolver/blob/a596ddb31f58723b44cc6b32d48bb9becde99a10/packages/entity-resolver/src/visual/data/api.ts#L340)

Build unlinkables analysis from pipeline statistics.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `result` | `PipelineResult` |

#### Returns

[`UnlinkablesData`](#unlinkablesdata)

***

### useWaterfall()

```ts
function useWaterfall(): {
  state: WaterfallState;
  actions: WaterfallActions;
};
```

Defined in: [headless/state-machines.ts:33](https://github.com/AgentiX-E/entity-resolver/blob/a596ddb31f58723b44cc6b32d48bb9becde99a10/packages/entity-resolver/src/visual/headless/state-machines.ts#L33)

#### Returns

```ts
{
  state: WaterfallState;
  actions: WaterfallActions;
}
```

| Name | Type | Defined in |
| ------ | ------ | ------ |
| `state` | [`WaterfallState`](#waterfallstate) | [headless/state-machines.ts:33](https://github.com/AgentiX-E/entity-resolver/blob/a596ddb31f58723b44cc6b32d48bb9becde99a10/packages/entity-resolver/src/visual/headless/state-machines.ts#L33) |
| `actions` | [`WaterfallActions`](#waterfallactions) | [headless/state-machines.ts:33](https://github.com/AgentiX-E/entity-resolver/blob/a596ddb31f58723b44cc6b32d48bb9becde99a10/packages/entity-resolver/src/visual/headless/state-machines.ts#L33) |

***

### useHistogram()

```ts
function useHistogram(): {
  state: HistogramState;
  actions: HistogramActions;
};
```

Defined in: [headless/state-machines.ts:75](https://github.com/AgentiX-E/entity-resolver/blob/a596ddb31f58723b44cc6b32d48bb9becde99a10/packages/entity-resolver/src/visual/headless/state-machines.ts#L75)

#### Returns

```ts
{
  state: HistogramState;
  actions: HistogramActions;
}
```

| Name | Type | Defined in |
| ------ | ------ | ------ |
| `state` | [`HistogramState`](#histogramstate) | [headless/state-machines.ts:75](https://github.com/AgentiX-E/entity-resolver/blob/a596ddb31f58723b44cc6b32d48bb9becde99a10/packages/entity-resolver/src/visual/headless/state-machines.ts#L75) |
| `actions` | [`HistogramActions`](#histogramactions) | [headless/state-machines.ts:75](https://github.com/AgentiX-E/entity-resolver/blob/a596ddb31f58723b44cc6b32d48bb9becde99a10/packages/entity-resolver/src/visual/headless/state-machines.ts#L75) |

***

### useClusterExplorer()

```ts
function useClusterExplorer(): {
  state: ClusterExplorerState;
  actions: ClusterExplorerActions;
};
```

Defined in: [headless/state-machines.ts:130](https://github.com/AgentiX-E/entity-resolver/blob/a596ddb31f58723b44cc6b32d48bb9becde99a10/packages/entity-resolver/src/visual/headless/state-machines.ts#L130)

#### Returns

```ts
{
  state: ClusterExplorerState;
  actions: ClusterExplorerActions;
}
```

| Name | Type | Defined in |
| ------ | ------ | ------ |
| `state` | [`ClusterExplorerState`](#clusterexplorerstate) | [headless/state-machines.ts:131](https://github.com/AgentiX-E/entity-resolver/blob/a596ddb31f58723b44cc6b32d48bb9becde99a10/packages/entity-resolver/src/visual/headless/state-machines.ts#L131) |
| `actions` | [`ClusterExplorerActions`](#clusterexploreractions) | [headless/state-machines.ts:132](https://github.com/AgentiX-E/entity-resolver/blob/a596ddb31f58723b44cc6b32d48bb9becde99a10/packages/entity-resolver/src/visual/headless/state-machines.ts#L132) |

***

### useMuChart()

```ts
function useMuChart(): {
  state: MuChartState;
  actions: MuChartActions;
};
```

Defined in: [headless/state-machines.ts:183](https://github.com/AgentiX-E/entity-resolver/blob/a596ddb31f58723b44cc6b32d48bb9becde99a10/packages/entity-resolver/src/visual/headless/state-machines.ts#L183)

#### Returns

```ts
{
  state: MuChartState;
  actions: MuChartActions;
}
```

| Name | Type | Defined in |
| ------ | ------ | ------ |
| `state` | [`MuChartState`](#muchartstate) | [headless/state-machines.ts:183](https://github.com/AgentiX-E/entity-resolver/blob/a596ddb31f58723b44cc6b32d48bb9becde99a10/packages/entity-resolver/src/visual/headless/state-machines.ts#L183) |
| `actions` | [`MuChartActions`](#muchartactions) | [headless/state-machines.ts:183](https://github.com/AgentiX-E/entity-resolver/blob/a596ddb31f58723b44cc6b32d48bb9becde99a10/packages/entity-resolver/src/visual/headless/state-machines.ts#L183) |
