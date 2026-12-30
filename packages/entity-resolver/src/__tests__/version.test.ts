// @vitest-environment jsdom
// Version consistency: the runtime-reported version must match package.json.

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, it, expect } from 'vitest';
import { estimateParameters, serializeModel } from '../index.js';
import { studioVersion } from '../studio/index.js';
import { PACKAGE_VERSION } from '../version.js';
import type { ComparisonSpec } from '../matching/comparison.js';
import type { BlockingConfig } from '../blocking/types.js';

describe('PACKAGE_VERSION', () => {
  it('matches the published package version', () => {
    const manifest = JSON.parse(readFileSync(resolve(process.cwd(), 'package.json'), 'utf8')) as {
      version: string;
    };
    expect(PACKAGE_VERSION).toBe(manifest.version);
    expect(PACKAGE_VERSION).toMatch(/^\d+\.\d+\.\d+$/);
  });

  it('is what the studio entry point reports', () => {
    expect(studioVersion).toBe(PACKAGE_VERSION);
  });

  it('is recorded as producedBy on serialized models', () => {
    const em = estimateParameters([
      [{ field: 'name', level: 'exact_match', score: 1, scorer: 'exact' }],
      [{ field: 'name', level: 'exact_match', score: 1, scorer: 'exact' }],
      [{ field: 'name', level: 'not_match', score: 0.1, scorer: 'jw' }],
      [{ field: 'name', level: 'not_match', score: 0.1, scorer: 'jw' }],
    ]);
    const comparisons: ComparisonSpec[] = [
      { field: 'name', scorerName: 'jaro_winkler', levels: [{ label: 'strong', threshold: 0.8 }] },
    ];
    const blocking: BlockingConfig = { passes: [{ fields: ['name'], transforms: ['lowercase'] }] };
    const serialized = serializeModel(em, comparisons, blocking, 0.5);
    expect((JSON.parse(serialized) as { producedBy: string }).producedBy).toBe(PACKAGE_VERSION);
  });
});
