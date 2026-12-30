// @agentix-e/entity-resolver/studio
// Interactive labeling and cluster review application.
//
// Dependencies: the core engine (algorithms) + the visual entry point
// (Web Component base) + the browser entry point (IndexedDB persistence).
//
// Can optionally bridge to the server entry point for multi-user labeling.

export { createStudioSession, studioNextBatch, studioApply, studioReset } from './session.js';
export type { StudioSession, StudioPair, StudioBatch, FieldScore } from './session.js';

export { createStudioMachine } from './state-machine.js';
export type { StudioState, StudioAction } from './state-machine.js';

export { StudioPairReviewElement } from './components/pair-review.js';

export { PACKAGE_VERSION as studioVersion } from '../version.js';
