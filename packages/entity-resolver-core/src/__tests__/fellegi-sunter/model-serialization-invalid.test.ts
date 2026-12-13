/**
 * Rejection paths for model (de)serialization.
 *
 * A persisted model is external input: it can carry a malformed comparison
 * entry, a probability outside [0, 1], or a blocking config without passes.
 * Each case must produce a `ParseError` naming the offending field rather than a
 * partially built model.
 */
import { describe, it, expect } from 'vitest';
import {
  deserializeFSParamsFromJSON,
  deserializeModel,
  serializeFSParamsToJSON,
  serializeModel,
} from '../../fellegi-sunter/model-serialization.js';
import type { FSParameters } from '../../fellegi-sunter/parameters.js';

const params: FSParameters = {
  lambda: 0.5,
  mProbabilities: new Map([['name:match', 0.9]]),
  uProbabilities: new Map([['name:match', 0.1]]),
};

const comparisons = [
  {
    field: 'name',
    scorerName: 'jaro_winkler',
    levels: [{ label: 'match', threshold: 0.9 }],
  },
];

describe('deserializeFSParamsFromJSON', () => {
  it('rejects a payload that is not an object', () => {
    expect(() => deserializeFSParamsFromJSON('[]')).toThrow(/must be a JSON object/);
    expect(() => deserializeFSParamsFromJSON('7')).toThrow(/must be a JSON object/);
  });

  it('rejects malformed JSON', () => {
    expect(() => deserializeFSParamsFromJSON('{oops')).toThrow(/Invalid JSON/);
  });

  it('rejects a probability outside the unit interval', () => {
    const payload = JSON.parse(serializeFSParamsToJSON(params)) as Record<string, unknown>;
    payload.uProbabilities = { 'name:match': 2 };
    expect(() => deserializeFSParamsFromJSON(JSON.stringify(payload))).toThrow(
      /must be in \[0, 1\]/,
    );
  });

  it('rejects a non-numeric probability', () => {
    const payload = JSON.parse(serializeFSParamsToJSON(params)) as Record<string, unknown>;
    payload.mProbabilities = { 'name:match': 'high' };
    expect(() => deserializeFSParamsFromJSON(JSON.stringify(payload))).toThrow(
      /parameters\.mProbabilities/,
    );
  });

  it('round-trips a valid parameter set', () => {
    const restored = deserializeFSParamsFromJSON(serializeFSParamsToJSON(params));
    expect(restored.lambda).toBe(0.5);
    expect(restored.mProbabilities.get('name:match')).toBe(0.9);
  });
});

describe('deserializeModel', () => {
  const emResult = {
    parameters: params,
    iterations: 3,
    converged: true,
    logLikelihood: -1,
    logLikelihoodHistory: [-1],
    posteriors: [0.5],
  };
  const blocking = { passes: [{ fields: ['name'], transforms: ['lowercase'] as const }] };

  it('accepts a model produced by serializeModel', () => {
    const result = deserializeModel(serializeModel(emResult, comparisons, blocking, 0.7));
    expect(result.valid).toBe(true);
    expect(result.errors).toStrictEqual([]);
    expect(result.model?.parameters.lambda).toBe(0.5);
    expect(result.model?.comparisons[0]?.field).toBe('name');
  });

  it('reports a non-object comparison entry instead of throwing', () => {
    const payload = JSON.parse(serializeModel(emResult, comparisons, blocking, 0.7)) as Record<
      string,
      unknown
    >;
    payload.comparisons = ['not-an-object'];
    const result = deserializeModel(JSON.stringify(payload));
    expect(result.valid).toBe(false);
    expect(result.errors.join(' ')).toContain('comparisons[0]: must be an object');
  });

  it('reports a blocking config that lost its passes', () => {
    const payload = JSON.parse(serializeModel(emResult, comparisons, blocking, 0.7)) as Record<
      string,
      unknown
    >;
    delete payload.blocking;
    const result = deserializeModel(JSON.stringify(payload));
    expect(result.valid).toBe(false);
    expect(result.errors.length).toBeGreaterThan(0);
  });

  it('rejects a payload whose root is not an object', () => {
    const result = deserializeModel('[]');
    expect(result.valid).toBe(false);
    expect(result.errors).toContain('Root must be an object');
  });

  it('serializes a blocking config without passes as an empty list', () => {
    const json = serializeModel(emResult, comparisons, {}, 0.7);
    const result = deserializeModel(json);
    expect(result.model?.blocking.passes).toStrictEqual([]);
  });
});
