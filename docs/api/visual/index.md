# @agentix-e/entity-resolver/visual

**Framework-agnostic, embeddable diagnostic components.**

The visual entry point provides a 3-layer architecture for entity resolver visualization and diagnostics:

1. **Data API** — Framework-agnostic data layer
2. **Headless** — Logic layer with state machines
3. **Web Components** — Reusable UI components

## Installation

```bash
npm install @agentix-e/entity-resolver

# import from the subpath
import { /* … */ } from '@agentix-e/entity-resolver/visual';
```

## Quick Example

```typescript
import {
  buildWaterfallData,
  buildHistogramData,
  registerAllElements,
} from '@agentix-e/entity-resolver/visual';

// Layer 1: framework-agnostic JSON for your own renderer
const waterfall = buildWaterfallData(result, 0);
const histogram = buildHistogramData(result, 0.7);

// Layer 3: register the web components (<er-waterfall> etc.)
registerAllElements();
```

## Complete API Reference

→ [Full auto-generated API reference](/api/visual/reference)
