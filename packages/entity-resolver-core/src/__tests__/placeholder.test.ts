import { describe, it, expect } from 'vitest';
import { IMPLEMENTED_SCORER_COUNT } from '../index.js';

describe('entity-resolver-core', () => {
  it('should export a scorers table and its size', () => {
    expect(IMPLEMENTED_SCORER_COUNT).toBeGreaterThan(0);
  });
});
