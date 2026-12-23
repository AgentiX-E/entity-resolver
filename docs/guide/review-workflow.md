# Review Workflow: Human Labels and Feedback

Entity resolution is rarely finished by the first threshold. This page shows
how to collect human `merge` / `separate` decisions with the studio session and
the active-learning helpers, how to persist them, and what does — and does not —
feed back into the pipeline.

## 1. Review the uncertain pairs (studio)

The `./studio` entry point turns scored pairs into an interactive batch:

```typescript
import { createStudioSession, studioNextBatch, studioApply } from '@agentix-e/entity-resolver/studio';
import type { StudioSession } from '@agentix-e/entity-resolver/studio';

const session: StudioSession = createStudioSession(
  result.scoredPairs,
  records,
  10,   // batchSize
  200,  // maxPairs
);

const batch = studioNextBatch(session);
if (batch) {
  // Present `batch.pairs` to the reviewer; each pair carries
  // `machineScore`, per-field `fieldScores`, and `label: null`.
  studioApply(session, [
    { pairId: batch.pairs[0]!.id, isMatch: true },
    { pairId: batch.pairs[1]!.id, isMatch: false },
  ]);
}
```

`createStudioSession` picks the pairs with the highest uncertainty
(`1 - |2·p - 1|`), sorted most-uncertain first, and caps them at `maxPairs`.
`studioApply` records a label only the first time a pair is labelled; use
`studioReset(session)` to clear labels for a fresh pass.

The Web Component in `@agentix-e/entity-resolver/studio` (`StudioPairReviewElement`)
renders the same session. It has no server dependency.

## 2. Persist the decisions

Labels live in memory on the session (`pair.label` is `true`, `false`, or
`null`; `pair.labeledAt` is a timestamp). The package does not impose a storage
schema; persist them wherever your application already keeps review state.
`StudioPair` carries the record values (`left` / `right`), not their indices,
so give each record a stable `id` field before reviewing and persist that:

```typescript
interface PersistedLabel {
  leftId: string;
  rightId: string;
  label: 0 | 1;
  labeledAt: number;
}

function exportLabels(session: StudioSession): PersistedLabel[] {
  return session.pairs
    .filter((p) => p.label !== null)
    .map((p) => ({
      leftId: String(p.left.id),
      rightId: String(p.right.id),
      label: p.label ? 1 : 0,
      labeledAt: p.labeledAt ?? 0,
    }));
}
```

Store the array as JSON (or in your database). The pair `id` (`sp0`, `sp1`, …)
is only a session-local handle: it indexes the uncertain pairs in the order
`createStudioSession` selected them, not the input `records` array. Map your
own stable IDs before persisting, and translate back to indices with
`records.findIndex((r) => String(r.id) === leftId)` when rehydrating for
`applyLabels` below.

## 3. Active-learning loop

The active-learning helpers select a diverse batch of uncertain pairs, train a
logistic classifier on the labels, and expose the trained classifier:

```typescript
import {
  createSession,
  nextLabelingBatch,
  applyLabels,
  predictClassifier,
  detectLabelContradictions,
} from '@agentix-e/entity-resolver';

const al = createSession(result.scoredPairs);

// Indices into result.scoredPairs, chosen by uncertainty + diversity.
const indices = nextLabelingBatch(al, 20);

// After the reviewer labels those pairs:
applyLabels(al, [
  { leftId: 0, rightId: 1, label: 1 },
  { leftId: 2, rightId: 7, label: 0 },
]);

const contradictions = detectLabelContradictions(al.labeledPairs);
if (contradictions.hasContradiction) {
  console.warn(contradictions.contradictions);
}

if (al.classifier) {
  // Re-score a pair with the learned 1-feature logistic model.
  const p = predictClassifier(al.classifier, result.scoredPairs[0]!);
  console.log(p, al.classifier.accuracy);
}
```

`detectLabelContradictions` catches the same pair labelled both ways. It does
**not** check transitive consistency (A≈B and B≈C while A≉C); if that matters
for your domain, run connected components over the positive labels and review
any non-match edge inside a component.

## 4. What feeds back — and what does not

There is no hidden feedback loop. Specifically:

- **`matchThreshold` is not changed automatically.** Labels do not rewrite the
  config. To tune the cut from review data, sweep candidate thresholds over the
  labeled pairs and pick the one that maximises your objective (for example F1
  on the reviewed set), then pass the chosen value to `runPipeline`:

  ```typescript
  // `reviewed` pairs a persisted label with the score the pipeline gave it.
  function bestThreshold(reviewed: readonly { score: number; label: 0 | 1 }[]): number {
    let best = 0.5;
    let bestF1 = -1;
    for (let t = 0.05; t <= 0.95; t += 0.05) {
      let tp = 0, fp = 0, fn = 0;
      for (const s of reviewed) {
        const pred = s.score >= t ? 1 : 0;
        if (pred && s.label) tp++;
        else if (pred && !s.label) fp++;
        else if (!pred && s.label) fn++;
      }
      const f1 = tp === 0 ? 0 : (2 * tp) / (2 * tp + fp + fn);
      if (f1 > bestF1) { bestF1 = f1; best = t; }
    }
    return best;
  }
  ```

- **Cluster constraints are not applied automatically.** To force a reviewed
  `merge`, union the pair yourself before or after clustering; to force a
  `separate`, exclude the edge. `runPipeline` always derives clusters from the
  pairs at or above `matchThreshold`.
- **EM parameters are not retrained from labels.** `m`/`u` are estimated by
  unsupervised EM from the candidate comparison vectors. Labels influence the
  pipeline only through the decisions you apply explicitly (threshold,
  constraints, or the learned classifier).

This is deliberate: a review session cannot silently change a production
configuration. Every feedback step is visible in your code.
