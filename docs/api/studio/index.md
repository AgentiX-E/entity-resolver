# @agentix-e/entity-resolver/studio

**Interactive pair-review session for human-in-the-loop labeling.**

## Installation

```bash
npm install @agentix-e/entity-resolver

# import from the subpath
import { /* … */ } from '@agentix-e/entity-resolver/studio';
```

## Key Modules

| Module | Description |
|--------|-------------|
| Session | `createStudioSession`, `studioNextBatch`, `studioApply`, `studioReset` — batch review state and verdict application |
| State machine | `createStudioMachine` — pure reducer for pair navigation and decisions |
| Pair review element | `StudioPairReviewElement` — `<er-pair-review>` Web Component |

## Quick Example

```typescript
import { createStudioSession, studioNextBatch } from '@agentix-e/entity-resolver/studio';

const session = createStudioSession(scoredPairs, records, 20);
const batch = studioNextBatch(session);
```

## Complete API Reference

→ [Full API reference](/api/studio/reference)
