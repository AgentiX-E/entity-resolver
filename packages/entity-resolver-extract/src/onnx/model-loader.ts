/**
 * GLiNER ONNX model loader.
 *
 * This module is the only place that touches the model runtime and the network.
 * It is deliberately isolated from `ner-adapter.ts` so the adapter's logic can
 * be unit-tested with a deterministic loader, and so deployments can replace
 * model hosting (private artefact registry) without touching pipeline code.
 *
 * The Node entry point (`gliner/node`) is imported rather than the package root:
 * the browser bundle imports `onnxruntime-web/webgpu`, which is not exported by
 * the runtime version installed in Node and makes the root import fail before
 * a model is even reached.
 *
 * Coverage note: this file performs a remote model download on first use and is
 * therefore exercised by the opt-in integration job (`ONNX_INTEGRATION=1`),
 * not by the unit-test coverage gate. The pure configuration and download
 * helpers live in `gliner-config.ts` and are covered by unit tests.
 */

import { materializeGlinerModel, resolveGlinerConfig } from './gliner-config.js';
import type { GlinerEntity, GlinerWrapper } from './types.js';

interface GlinerSpan {
  readonly label?: string;
  readonly spanText?: string;
  readonly score?: number;
}

interface GlinerInstance {
  initialize(): Promise<void>;
  inference(params: {
    texts: string[];
    entities: string[];
    flatNer: boolean;
    threshold: number;
  }): Promise<GlinerSpan[] | GlinerSpan[][]>;
}

/** Flatten the per-text result shape into a single span list. */
function flattenSpans(result: GlinerSpan[] | GlinerSpan[][]): GlinerSpan[] {
  if (!Array.isArray(result)) return [];
  if (result.length === 0) return [];
  const first = result[0];
  if (Array.isArray(first)) {
    return (result as GlinerSpan[][]).flat();
  }
  return result as GlinerSpan[];
}

/** Load the GLiNER model and return an extractor bound to it. */
export async function loadGlinerModel(): Promise<GlinerWrapper> {
  const config = resolveGlinerConfig();
  const modelPath = await materializeGlinerModel(config.modelSource, config.cacheDir);

  const { Gliner } = await import('gliner/node');
  const instance = new Gliner({
    tokenizerPath: config.tokenizerPath,
    onnxSettings: { modelPath },
    transformersSettings: {
      allowLocalModels: config.allowLocalModels,
      useBrowserCache: false,
    },
    maxWidth: config.maxWidth,
    // The v2.1 checkpoints are span-level models; `base` selected the token
    // decoder, which expects a different output layout and returns nothing.
    modelType: 'span-level',
  });
  await instance.initialize();
  const gliner = instance as unknown as GlinerInstance;

  return {
    extract: async (text: string, labels: string[]): Promise<GlinerEntity[]> => {
      const result = await gliner.inference({
        texts: [text],
        entities: labels,
        flatNer: true,
        threshold: config.threshold,
      });
      return flattenSpans(result)
        .filter(
          (entity) =>
            typeof entity.label === 'string' &&
            entity.label !== '' &&
            typeof entity.spanText === 'string' &&
            entity.spanText !== '',
        )
        .map((entity) => ({
          entity: entity.label!,
          text: entity.spanText!,
          score: typeof entity.score === 'number' ? entity.score : 0.5,
        }));
    },
  };
}
