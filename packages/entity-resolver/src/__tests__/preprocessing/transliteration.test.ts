/**
 * Deterministic Cyrillic, Greek, Arabic and Hebrew transliteration for
 * blocking keys. The round-trip cases pin the rule tables against the real
 * OpenSanctions spellings that motivated the bridge, and the edge cases pin
 * that unknown scripts, punctuation and digits survive unchanged.
 */
import { describe, expect, it } from 'vitest';
import { transliterateToLatin } from '../../preprocessing/transliteration.js';

describe('transliterateToLatin', () => {
  it('romanises Russian names and legal forms', () => {
    expect(transliterateToLatin('Шперов Павел Валентинович')).toBe('shperov pavel valentinovich');
    expect(transliterateToLatin('АО НПО Высокоточные Комплексы')).toBe(
      'ao npo vysokotochnye kompleksy',
    );
    expect(transliterateToLatin('Москва')).toBe('moskva');
    expect(transliterateToLatin('Щёкино')).toBe('shchekino');
  });

  it('covers the Ukrainian, Belarusian, Bulgarian, Serbian and Macedonian letters', () => {
    expect(transliterateToLatin('Київ')).toBe('kiyiv');
    expect(transliterateToLatin('Беларусь')).toBe('belarus');
    expect(transliterateToLatin('България')).toBe('blgariya');
    expect(transliterateToLatin('Ђорђе')).toBe('djordje');
    expect(transliterateToLatin('Скопје')).toBe('skopje');
  });

  it('romanises monotonic Greek and strips tonos and dialytika', () => {
    expect(transliterateToLatin('Παπαδόπουλος')).toBe('papadopoulos');
    expect(transliterateToLatin('Αθήνα')).toBe('athina');
    expect(transliterateToLatin('Θεσσαλονίκη')).toBe('thessaloniki');
    expect(transliterateToLatin('Ξάνθη')).toBe('xanthi');
    expect(transliterateToLatin('Ψυχικό')).toBe('psychiko');
    expect(transliterateToLatin('Ω')).toBe('o');
  });

  it('romanises Arabic names and drops harakat and tatweel', () => {
    expect(transliterateToLatin('أبو بكر الجزائري')).toBe('abw bkr aljzayry');
    expect(transliterateToLatin('مُحَمَّد')).toBe('mhmd');
    expect(transliterateToLatin('مـحـمـد')).toBe('mhmd');
    expect(transliterateToLatin('پاکستان')).toBe('pakstan');
  });

  it('maps Arabic-Indic and Persian digits to ASCII', () => {
    expect(transliterateToLatin('١٢٣')).toBe('123');
    expect(transliterateToLatin('۱۲۳')).toBe('123');
  });

  it('romanises Hebrew including final letter forms', () => {
    expect(transliterateToLatin('שלום')).toBe('shlvm');
    expect(transliterateToLatin('כהן')).toBe('khn');
    expect(transliterateToLatin('ץ')).toBe('ts');
    expect(transliterateToLatin('ספר')).toBe('spr');
  });

  it('folds Latin accents and non-decomposing Latin letters', () => {
    expect(transliterateToLatin('Müller')).toBe('muller');
    expect(transliterateToLatin('Straße')).toBe('strasse');
    expect(transliterateToLatin('København')).toBe('kobenhavn');
    expect(transliterateToLatin('Łódź')).toBe('lodz');
  });

  it('leaves Latin, CJK, punctuation and spacing untouched apart from case', () => {
    expect(transliterateToLatin('ACME-2026 / LTD.')).toBe('acme-2026 / ltd.');
    expect(transliterateToLatin('张伟, Inc.')).toBe('张伟, inc.');
    expect(transliterateToLatin('  Ivan   Petrov  ')).toBe('  ivan   petrov  ');
    expect(transliterateToLatin('')).toBe('');
  });

  it('is idempotent on its own output', () => {
    const once = transliterateToLatin('Шперов Павел');
    expect(transliterateToLatin(once)).toBe(once);
  });
});
