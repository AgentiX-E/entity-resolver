/**
 * ONNX NER adapter — Layer 2 of the text cascade.
 *
 * Zero-shot entity extraction through GLiNER. The model runtime is injected
 * (see `model-loader.ts`), which keeps this module pure orchestration: it maps
 * spans onto declared fields, caps confidence, and degrades to a typed failure
 * instead of throwing into the pipeline.
 *
 * Model loading happens once and is cached. A failed load is remembered, so a
 * cold start without network does not retry on every document.
 */

import type { FieldDescriptor } from '../extractor.js';
import { loadGlinerModel } from './model-loader.js';
import type { GlinerWrapper } from './types.js';

export interface OnnxExtractResult {
  readonly values: Record<string, unknown> | null;
  readonly confidence: number;
}

/** Maximum confidence attributed to a zero-shot span. */
const CONFIDENCE_CEILING = 0.85;

let modelLoaded = false;
let modelLoadError: string | null = null;
let wrapper: GlinerWrapper | null = null;
let loader: () => Promise<GlinerWrapper> = loadGlinerModel;

/**
 * Replace the model loader. Intended for tests and for deployments that host
 * the model differently; production callers should not need this.
 */
export function setOnnxLoader(next: (() => Promise<GlinerWrapper>) | null): void {
  loader = next ?? loadGlinerModel;
  resetOnnxState();
}

/** Extract entities for the given fields using the ONNX model. */
export async function onnxExtract(
  text: string,
  fields: FieldDescriptor[],
): Promise<OnnxExtractResult> {
  if (modelLoadError !== null) return { values: null, confidence: 0 };

  if (!modelLoaded) {
    try {
      wrapper = await loader();
      modelLoaded = true;
    } catch (error) {
      modelLoadError = error instanceof Error ? error.message : String(error);
      return { values: null, confidence: 0 };
    }
  }

  if (!wrapper) return { values: null, confidence: 0 };

  try {
    const labels = fields.map((field) => field.name);
    const entities = await wrapper.extract(text, labels);
    if (entities.length === 0) return { values: null, confidence: 0 };

    const values: Record<string, unknown> = {};
    for (const entity of entities) {
      const label = entity.entity;
      const known = fields.some((field) => field.name === label);
      if (known && !(label in values)) values[label] = entity.text;
    }

    const total = entities.reduce((sum, entity) => sum + entity.score, 0);
    const average = total / entities.length;

    return {
      values: Object.keys(values).length > 0 ? values : null,
      confidence: Math.min(average, CONFIDENCE_CEILING),
    };
  } catch {
    // A runtime failure is a degradation, not a document-level error.
    return { values: null, confidence: 0 };
  }
}

/** True when a model is loaded and the last load did not fail. */
export function isOnnxAvailable(): boolean {
  return modelLoaded && wrapper !== null && modelLoadError === null;
}

/** Last model-loading error, if any. */
export function getOnnxError(): string | null {
  return modelLoadError;
}

/** Clear all model state so the next call reloads. */
export function resetOnnxState(): void {
  modelLoaded = false;
  modelLoadError = null;
  wrapper = null;
}
