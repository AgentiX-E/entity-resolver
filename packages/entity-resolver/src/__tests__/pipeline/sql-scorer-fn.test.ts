// Tests for resolveSqlScorerFn — DuckDB scorer function name mapping.
// These are pure unit tests that do not require a DuckDB backend.
import { describe, it, expect } from 'vitest';
import { resolveSqlScorerFn } from '../../index.js';

describe('resolveSqlScorerFn', () => {
  // ── Known scorer mappings ──
  it('maps jaro_winkler to jaro_winkler_similarity', () => {
    expect(resolveSqlScorerFn('jaro_winkler')).toBe('jaro_winkler_similarity');
  });

  it('maps jaro to jaro_similarity', () => {
    expect(resolveSqlScorerFn('jaro')).toBe('jaro_similarity');
  });

  it('maps levenshtein to levenshtein', () => {
    expect(resolveSqlScorerFn('levenshtein')).toBe('levenshtein');
  });

  it('maps damerau_levenshtein to damerau_levenshtein', () => {
    expect(resolveSqlScorerFn('damerau_levenshtein')).toBe('damerau_levenshtein');
  });

  it('maps exact to __exact__ (SQL equality sentinel)', () => {
    // P1: exact scorer uses SQL l."f"=r."f" equality — not a DuckDB function
    expect(resolveSqlScorerFn('exact')).toBe('__exact__');
  });

  it('maps alias_set to its registered scalar UDF', () => {
    expect(resolveSqlScorerFn('alias_set')).toBe('alias_set');
  });

  it('rejects jaccard, whose JavaScript form has no SQL equivalent', () => {
    // The JS `jaccard` is a character n-gram measure; DuckDB has no such
    // function, and silently substituting a token-level one would make the SQL
    // comparison mean something different from the in-memory one.
    expect(() => resolveSqlScorerFn('jaccard')).toThrow(/character n-gram/);
  });

  it('rejects dice for the same reason', () => {
    expect(() => resolveSqlScorerFn('dice')).toThrow(/character n-gram/);
  });

  it('maps token_set to the token-Jaccard marker', () => {
    expect(resolveSqlScorerFn('token_set')).toBe('__token_jaccard__');
  });

  it('maps ensemble to the macro the backend registers', () => {
    expect(resolveSqlScorerFn('ensemble')).toBe('ensemble_similarity');
  });

  it('maps org_ensemble to its registered scalar UDF', () => {
    expect(resolveSqlScorerFn('org_ensemble')).toBe('org_ensemble');
  });

  it('maps hamming to hamming', () => {
    expect(resolveSqlScorerFn('hamming')).toBe('hamming');
  });

  // ── Scorers NOT supported in the SQL pipeline (must throw) ──
  it('throws for unsupported scorer soundex', () => {
    expect(() => resolveSqlScorerFn('soundex')).toThrow(
      'Scorer "soundex" is not supported in the SQL pipeline',
    );
  });

  it('maps token_sort to the backend macro that sorts tokens first', () => {
    expect(resolveSqlScorerFn('token_sort')).toBe('token_sort_similarity');
  });

  it('throws for unsupported scorer double_metaphone', () => {
    expect(() => resolveSqlScorerFn('double_metaphone')).toThrow(
      'Scorer "double_metaphone" is not supported in the SQL pipeline',
    );
  });

  it('throws for embedding_cosine with a pointer at the pipeline entry points', () => {
    expect(() => resolveSqlScorerFn('embedding_cosine')).toThrow(/needs embeddings/);
  });

  it('throws for unsupported scorer tfidf_cosine', () => {
    expect(() => resolveSqlScorerFn('tfidf_cosine')).toThrow(
      'Scorer "tfidf_cosine" is not supported in the SQL pipeline',
    );
  });

  it('maps numeric_diff to the relative-agreement marker', () => {
    // Price-like fields need relative agreement: an exact string match almost
    // never fires across two catalogues, and the expression is rendered rather
    // than looked up, so the map entry is a marker like token_set's.
    expect(resolveSqlScorerFn('numeric_diff')).toBe('__numeric_diff__');
  });

  it('rejects idf_cosine with the reason that it needs corpus statistics', () => {
    // It is supported — by the pipeline, which builds the token vectors the
    // expression reads. A bare function lookup cannot honour the contract, and
    // silently degrading to exact matching would change what the comparison
    // means.
    expect(() => resolveSqlScorerFn('idf_cosine')).toThrow(/corpus statistics/);
  });

  it('throws for unsupported scorer date_diff', () => {
    expect(() => resolveSqlScorerFn('date_diff')).toThrow(/not supported in the SQL pipeline/);
  });

  it('throws for completely unknown scorer', () => {
    expect(() => resolveSqlScorerFn('nonexistent_scorer')).toThrow(
      'Scorer "nonexistent_scorer" is not supported in the SQL pipeline',
    );
  });

  // ── Error message quality ──
  it('error message lists all supported scorers', () => {
    try {
      resolveSqlScorerFn('unknown');
    } catch (e: unknown) {
      const msg = (e as Error).message;
      expect(msg).toContain('jaro_winkler');
      expect(msg).toContain('jaro');
      expect(msg).toContain('levenshtein');
      expect(msg).toContain('damerau_levenshtein');
      expect(msg).toContain('exact');
      expect(msg).toContain('token_set');
      expect(msg).toContain('ensemble');
      expect(msg).toContain('hamming');
    }
  });
});
