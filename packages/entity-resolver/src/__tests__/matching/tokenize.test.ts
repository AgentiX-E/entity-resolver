/**
 * The shared tokenisation rule.
 *
 * Every token-level comparison means "the same tokens on both backends" only
 * if there is exactly one rule. These tests pin the rule itself: the SQL side
 * is asserted separately, against this function's output, in
 * `packages/entity-resolver/src/node/__tests__/sql-idf-cosine.test.ts`.
 */
import { describe, it, expect } from 'vitest';
import { comparisonTokens, foldComparisonText } from '../../matching/tokenize.js';

describe('comparisonTokens', () => {
  it('treats punctuation runs as one separator and keeps the words', () => {
    expect(comparisonTokens('Canon (SD500), "Silver" — 7.1MP')).toEqual([
      'canon',
      'sd500',
      'silver',
      '7',
      '1mp',
    ]);
  });

  it('folds diacritics so one catalogue spelling matches another', () => {
    // DBLP-ACM carries the case that motivated this: one side writes "Müller",
    // the other "Muller", and 470 accented characters appear on one side only.
    expect(comparisonTokens('Müller')).toEqual(['muller']);
    expect(comparisonTokens('Jörg')).toEqual(['jorg']);
    expect(comparisonTokens('Café')).toEqual(['cafe']);
    expect(comparisonTokens('Müller')).toEqual(comparisonTokens('Muller'));
  });

  it('keeps CJK text instead of deleting it', () => {
    // An ASCII rule turned every CJK title into no tokens at all, which read as
    // "no evidence" for a pair the engine simply refused to read.
    expect(comparisonTokens('中文 标题')).toEqual(['中文', '标题']);
    expect(comparisonTokens('Canon 中文 SD500')).toEqual(['canon', '中文', 'sd500']);
  });

  it('turns CJK runs into overlapping bigrams and keeps single characters', () => {
    // Bigrams let an abbreviated organisation share tokens with its full name,
    // and a single character cannot produce a bigram.
    expect(comparisonTokens('星辰科技')).toEqual(['星辰', '辰科', '科技']);
    expect(comparisonTokens('北京星辰科技有限公司')).toContain('星辰');
    expect(comparisonTokens('星')).toEqual(['星']);
    expect(comparisonTokens('東京タワー')).toEqual(['东京', '京タ', 'タワ', 'ワー']);
  });

  it('folds Traditional Chinese to Simplified before tokenising', () => {
    expect(comparisonTokens('中國')).toEqual(['中国']);
    expect(comparisonTokens('張偉有限公司')).toEqual(comparisonTokens('张伟有限公司'));
    expect(comparisonTokens('北京華泰建材有限公司')).toEqual(
      comparisonTokens('北京华泰建材有限公司'),
    );
    // A character outside the old hand-written 160-pair table.
    expect(comparisonTokens('廣州')).toEqual(['广州']);
  });

  it('folds fullwidth ASCII into the same tokens as the plain spelling', () => {
    expect(comparisonTokens('ＡＢＣ１２３　ｘｙｚ')).toEqual(['abc123', 'xyz']);
    expect(comparisonTokens('１８９-１００３-１１０８')).toEqual(comparisonTokens('189-1003-1108'));
  });

  it('keeps voiced kana distinct from unvoiced kana', () => {
    // strip_accents / NFKD dropped the voicing mark, so がっこう and かっこう
    // produced the same bigrams. The marking is semantic, not decorative.
    expect(comparisonTokens('がっこう')).not.toEqual(comparisonTokens('かっこう'));
    expect(comparisonTokens('ぱぴぷ')).not.toEqual(comparisonTokens('はひふ'));
    expect(comparisonTokens('がっこう')).toEqual(['がっ', 'っこ', 'こう']);
  });

  it('keeps Hangul syllables composed rather than splitting them into Jamo', () => {
    // NFKD decomposes Hangul syllables canonically; the SQL side keeps them
    // composed, so the shared tokenizer must not diverge on Korean text.
    expect(comparisonTokens('한국')).toEqual(['한국']);
    expect(foldComparisonText('한국')).toBe('한국');
  });

  it('keeps digits, including those attached to units', () => {
    expect(comparisonTokens('7.1MP / 2GB')).toEqual(['7', '1mp', '2gb']);
    expect(comparisonTokens('SD-500')).toEqual(['sd', '500']);
  });

  it('returns no tokens for absent or blank values', () => {
    expect(comparisonTokens(null)).toEqual([]);
    expect(comparisonTokens(undefined)).toEqual([]);
    expect(comparisonTokens('')).toEqual([]);
    expect(comparisonTokens('  ,.;  ')).toEqual([]);
  });

  it('stringifies non-string values rather than dropping them', () => {
    expect(comparisonTokens(42)).toEqual(['42']);
    expect(comparisonTokens(true)).toEqual(['true']);
  });

  it('never returns an empty token', () => {
    const tokens = comparisonTokens('  a -- b,,c  ');
    expect(tokens).toEqual(['a', 'b', 'c']);
    expect(tokens).not.toContain('');
  });
});
