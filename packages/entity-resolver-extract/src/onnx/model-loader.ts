/**
 * GLiNER ONNX model loader.
 *
 * This module is the only place that touches the model runtime and the network.
 * It is deliberately isolated from `ner-adapter.ts` so the adapter's logic can
 * be unit-tested with a deterministic loader, and so deployments can replace
 * model hosting (private artefact registry) without touching pipeline code.
 *
 * Coverage note: this file performs a remote model download on first use and is
 * therefore exercised by the opt-in integration job (`ONNX_INTEGRATION=1`),
 * not by the unit-test coverage gate.
 */

import type { GlinerEntity, GlinerWrapper } from './types.js';

interface GlinerInstance {
  extract(params: {
    texts: string[];
    entities: string[];
    flatNer: boolean;
    threshold: number;
  }): Promise<GlinerEntity[]>;
}

/** Default hosted model. Override with `ER_GLINER_MODEL_URL` for private mirrors. */
const DEFAULT_MODEL_URL =
  process.env.ER_GLINER_MODEL_URL ??
  'https://huggingface.co/urchade/gliner_small-v2.1/resolve/main/onnx/model.onnx';
const DEFAULT_TOKENIZER_URL =
  process.env.ER_GLINER_TOKENIZER_URL ??
  'https://huggingface.co/urchade/gliner_small-v2.1/resolve/main/tokenizer.json';

/** Load the GLiNER model and return an extractor bound to it. */
export async function loadGlinerModel(): Promise<GlinerWrapper> {
  const { Gliner } = await import('gliner');
  const instance = new Gliner({
    tokenizerPath: DEFAULT_TOKENIZER_URL,
    onnxSettings: { modelPath: DEFAULT_MODEL_URL },
    maxWidth: 512,
    modelType: 'base',
  });
  const gliner = instance as unknown as GlinerInstance;

  return {
    extract: async (text: string, labels: string[]) => {
      const result = await gliner.extract({
        texts: [text],
        entities: labels,
        flatNer: true,
        threshold: 0.3,
      });
      if (!Array.isArray(result)) return [];
      return result
        .flat()
        .filter((entity) => Boolean(entity?.entity) && Boolean(entity?.text))
        .map((entity) => ({
          entity: entity.entity,
          text: entity.text,
          score: entity.score ?? 0.5,
        }));
    },
  };
}
