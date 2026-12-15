/**
 * Japanese and Korean romanisation for the phonetic bridge.
 *
 * The phonetic scorer only linked Hanzi and pinyin before this module existed:
 * a kana name and its romaji scored 0, a Hangul name and its Revised
 * Romanization scored 0, and NFKD even stripped kana voicing marks so
 * `がっこう` matched `かっこう` as an identity. These tests pin the
 * transliteration rules themselves — Hepburn kana, Revised Romanization with
 * sandhi, surname spellings, long-vowel folding — and the compact blocking key
 * built from them.
 */
import { describe, expect, it } from 'vitest';
import {
  canonicalizeKoreanLatin,
  cjkRomanizeKey,
  foldJapaneseLongVowels,
  hasHangul,
  hasKana,
  katakanaToHiragana,
  romanizeHangul,
  romanizeKana,
  transliterateKanaHangul,
  transliterateKanaHangulFolded,
} from '../../preprocessing/romanization.js';

describe('script detection', () => {
  it('detects kana including halfwidth and the long-vowel mark', () => {
    expect(hasKana('たなか')).toBe(true);
    expect(hasKana('タナカ')).toBe(true);
    expect(hasKana('ー')).toBe(true);
    expect(hasKana('ｶﾀｶﾅ')).toBe(true);
    expect(hasKana('漢字')).toBe(false);
    expect(hasKana('한국')).toBe(false);
    expect(hasKana('Latin')).toBe(false);
  });

  it('detects Hangul syllables, jamo and compatibility jamo', () => {
    expect(hasHangul('김민수')).toBe(true);
    expect(hasHangul('\u1100')).toBe(true);
    expect(hasHangul('\u3131')).toBe(true);
    expect(hasHangul('カタカナ')).toBe(false);
    expect(hasHangul('Latin')).toBe(false);
  });
});

describe('katakanaToHiragana', () => {
  it('folds the katakana block and preserves the long-vowel mark and other text', () => {
    expect(katakanaToHiragana('トーキョー')).toBe('とーきょー');
    expect(katakanaToHiragana('カタカナ')).toBe('かたかな');
    expect(katakanaToHiragana('A漢')).toBe('A漢');
  });
});

describe('romanizeKana', () => {
  it('reads every hiragana row in Hepburn', () => {
    expect(romanizeKana('あいうえお')).toBe('aiueo');
    expect(romanizeKana('かきくけこ')).toBe('kakikukeko');
    expect(romanizeKana('がぎぐげご')).toBe('gagigugego');
    expect(romanizeKana('さしすせそ')).toBe('sashisuseso');
    expect(romanizeKana('ざじずぜぞ')).toBe('zajizuzezo');
    expect(romanizeKana('たちつてと')).toBe('tachitsuteto');
    expect(romanizeKana('だぢづでど')).toBe('dajizudedo');
    expect(romanizeKana('なにぬねの')).toBe('naninuneno');
    expect(romanizeKana('はひふへほ')).toBe('hahifuheho');
    expect(romanizeKana('ばびぶべぼ')).toBe('babibubebo');
    expect(romanizeKana('ぱぴぷぺぽ')).toBe('papipupepo');
    expect(romanizeKana('まみむめも')).toBe('mamimumemo');
    expect(romanizeKana('やゆよ')).toBe('yayuyo');
    expect(romanizeKana('らりるれろ')).toBe('rarirurero');
    expect(romanizeKana('わをん')).toBe('waon');
    expect(romanizeKana('ゔ')).toBe('vu');
    expect(romanizeKana('ぁぃぅぇぉゃゅょゎ')).toBe('aiueoyayuyowa');
    expect(romanizeKana('ゐゑ')).toBe('wiwe');
  });

  it('reads the palatalised and loanword digraphs', () => {
    expect(romanizeKana('きゃきゅきょ')).toBe('kyakyukyo');
    expect(romanizeKana('ぎゃぎゅぎょ')).toBe('gyagyugyo');
    expect(romanizeKana('しゃしゅしょ')).toBe('shashusho');
    expect(romanizeKana('じゃじゅじょ')).toBe('jajujo');
    expect(romanizeKana('ちゃちゅちょ')).toBe('chachucho');
    expect(romanizeKana('ぢゃぢゅぢょ')).toBe('jajujo');
    expect(romanizeKana('にゃにゅにょ')).toBe('nyanyunyo');
    expect(romanizeKana('ひゃひゅひょ')).toBe('hyahyuhyo');
    expect(romanizeKana('びゃびゅびょ')).toBe('byabyubyo');
    expect(romanizeKana('ぴゃぴゅぴょ')).toBe('pyapyupyo');
    expect(romanizeKana('みゃみゅみょ')).toBe('myamyumyo');
    expect(romanizeKana('りゃりゅりょ')).toBe('ryaryuryo');
    expect(romanizeKana('ふぁふぃふぇふぉ')).toBe('fafifefo');
    expect(romanizeKana('てぃでぃとぅどぅ')).toBe('tiditudu');
    expect(romanizeKana('うぃうぇうぉ')).toBe('wiwewo');
    expect(romanizeKana('ゔぁゔぃゔぇゔぉ')).toBe('vavivevo');
    expect(romanizeKana('くぁぐぁ')).toBe('kwagwa');
  });

  it('doubles the next consonant with a small tsu, using t before ch', () => {
    expect(romanizeKana('がっこう')).toBe('gakkou');
    expect(romanizeKana('さっか')).toBe('sakka');
    expect(romanizeKana('まっちゃ')).toBe('matcha');
    expect(romanizeKana('あっ')).toBe('a');
  });

  it('repeats the previous vowel for the katakana long-vowel mark', () => {
    expect(romanizeKana('コーヒー')).toBe('koohii');
    expect(romanizeKana('トーキョー')).toBe('tookyoo');
    expect(romanizeKana('ー')).toBe('');
  });

  it('passes non-kana characters through and keeps a final consonant-free kana whole', () => {
    expect(romanizeKana('き')).toBe('ki');
    expect(romanizeKana('たなか ・ たろう')).toBe('tanaka ・ tarou');
    expect(romanizeKana('AたっB')).toBe('AtaB');
  });
});

describe('romanizeHangul', () => {
  it('reads syllables with final-consonant neutralisation, keeping syllable boundaries', () => {
    expect(romanizeHangul('김민수')).toBe('gim min su');
    expect(romanizeHangul('한국어')).toBe('han guk eo');
    expect(romanizeHangul('서울')).toBe('seo ul');
    expect(romanizeHangul('가')).toBe('ga');
    expect(romanizeHangul('빛')).toBe('bit');
    expect(romanizeHangul('현우')).toBe('hyeon u');
    expect(romanizeHangul('박연우')).toBe('bak yeon u');
    expect(romanizeHangul('박 연우')).toBe('bak yeon u');
    expect(romanizeHangul('강이')).toBe('gang i');
    expect(romanizeHangul('물이')).toBe('mul i');
  });

  it('handles the aspirated ㅎ cases and silent ㅎ before a vowel', () => {
    expect(romanizeHangul('좋다')).toBe('jo ta');
    expect(romanizeHangul('놓고')).toBe('no ko');
    expect(romanizeHangul('많다')).toBe('man ta');
    expect(romanizeHangul('앉아')).toBe('an ja');
    expect(romanizeHangul('많아')).toBe('man a');
    expect(romanizeHangul('좋아')).toBe('jo a');
    expect(romanizeHangul('놓네')).toBe('not ne');
  });

  it('handles compound finals, ㄹㄹ and ㅀ liaison', () => {
    expect(romanizeHangul('닭이')).toBe('dal gi');
    expect(romanizeHangul('값이')).toBe('gap si');
    expect(romanizeHangul('물류')).toBe('mul lyu');
    expect(romanizeHangul('싫어')).toBe('si reo');
    expect(romanizeHangul('싫고')).toBe('sil ko');
  });

  it('keeps the same reading whether or not a space is inserted in a name', () => {
    // A spaced Hangul name splits into two runs; with consonant liaison the
    // first syllable would read differently from the unspaced spelling.
    expect(romanizeHangul('김민수')).toBe(romanizeHangul('김 민수'));
    expect(romanizeHangul('박연우')).toBe(romanizeHangul('박 연우'));
  });

  it('leaves non-Hangul text in place and separates adjacent Latin text', () => {
    expect(romanizeHangul('abc')).toBe('abc');
    expect(romanizeHangul('Kim김')).toBe('Kim gim');
    expect(romanizeHangul('김민수 Kim')).toBe('gim min su Kim');
  });
});

describe('canonicalizeKoreanLatin', () => {
  it('maps conventional surname and given-name spellings to Revised Romanization', () => {
    expect(canonicalizeKoreanLatin('Kim Min-su')).toBe('gim min-su');
    expect(canonicalizeKoreanLatin('Lee Young-hee')).toBe('i yeong-hui');
    expect(canonicalizeKoreanLatin('Park Ji-sung')).toBe('bak ji-seong');
    expect(canonicalizeKoreanLatin('Choi Hoon')).toBe('choe hun');
    expect(canonicalizeKoreanLatin('Jung Woo-joo')).toBe('jeong u-ju');
    expect(canonicalizeKoreanLatin('Moon Do-yoon')).toBe('mun do-yun');
  });

  it('leaves tokens outside the table untouched', () => {
    expect(canonicalizeKoreanLatin('min 42 acme')).toBe('min 42 acme');
  });
});

describe('foldJapaneseLongVowels', () => {
  it('collapses macron, wāpuro and plain spellings to one key', () => {
    expect(foldJapaneseLongVowels('tōkyō')).toBe('tokyo');
    expect(foldJapaneseLongVowels('toukyou')).toBe('tokyo');
    expect(foldJapaneseLongVowels('tokyo')).toBe('tokyo');
    expect(foldJapaneseLongVowels('kōporēshon')).toBe('koporeshon');
    expect(foldJapaneseLongVowels('kooporeeshon')).toBe('koporeshon');
  });

  it('folds repeatedly because one collapse can expose another', () => {
    expect(foldJapaneseLongVowels('oouu')).toBe('o');
    expect(foldJapaneseLongVowels('あ\u0304')).toBe('あ');
  });
});

describe('transliterateKanaHangul', () => {
  it('keeps voiced kana distinct from unvoiced kana', () => {
    expect(transliterateKanaHangul('がっこう')).toBe('gakkou');
    expect(transliterateKanaHangul('かっこう')).toBe('kakkou');
    expect(transliterateKanaHangul('ぱぴぷ')).not.toBe(transliterateKanaHangul('はひふ'));
  });

  it('romanizes kana and Hangul while leaving Hanzi for the pinyin table', () => {
    expect(transliterateKanaHangul('田中たなか')).toBe('田中tanaka');
    expect(transliterateKanaHangul('김민수')).toBe('gim min su');
    expect(transliterateKanaHangul('張偉')).toBe('张伟');
    expect(transliterateKanaHangul('Müller')).toBe('muller');
  });

  it('skips accent stripping when kana is present, matching the SQL tokenizer', () => {
    expect(transliterateKanaHangul('Café が')).toBe('café ga');
  });
});

describe('transliterateKanaHangulFolded', () => {
  it('folds Latin spellings without touching romanised Hangul or kana syllables', () => {
    // `cheong` is the Hangul syllable 청; it must not be rewritten to `jeong`
    // by the 정 surname-variant rule, and Japanese コ must stay `ko` rather
    // than become the Korean 고 spelling `go`.
    expect(transliterateKanaHangulFolded('청계산업', { japanese: false, korean: true })).toContain(
      'cheong',
    );
    expect(
      transliterateKanaHangulFolded('청계산업', { japanese: false, korean: true }),
    ).not.toContain('jeong');
    expect(transliterateKanaHangulFolded('コ', { japanese: true, korean: false })).toBe('ko');
    expect(transliterateKanaHangulFolded('Kim Min-su', { japanese: false, korean: true })).toBe(
      'gim min-su',
    );
    expect(transliterateKanaHangulFolded('Tarou', { japanese: true, korean: false })).toBe('taro');
    expect(transliterateKanaHangulFolded('トーキョー', { japanese: true, korean: false })).toBe(
      'tokyo',
    );
  });
});

describe('cjkRomanizeKey', () => {
  it('builds one key across scripts, spacing and fullwidth forms for Japanese', () => {
    expect(cjkRomanizeKey('Minato Denki')).toBe('minatodenki');
    expect(cjkRomanizeKey('ミナトデンキ')).toBe('minatodenki');
    expect(cjkRomanizeKey('MinatoDenki')).toBe('minatodenki');
    expect(cjkRomanizeKey('Ｔｏｋｙｏ')).toBe('tokyo');
    expect(cjkRomanizeKey('トーキョー')).toBe('tokyo');
    expect(cjkRomanizeKey('とうきょう')).toBe('tokyo');
    expect(cjkRomanizeKey('Tōkyō')).toBe('tokyo');
  });

  it('builds one key across scripts and surname spellings for Korean', () => {
    expect(cjkRomanizeKey('김민수')).toBe('gimminsu');
    expect(cjkRomanizeKey('Kim Min-su')).toBe('gimminsu');
    expect(cjkRomanizeKey('Gim Minsu')).toBe('gimminsu');
    expect(cjkRomanizeKey('박지성')).toBe('bakjiseong');
    expect(cjkRomanizeKey('Park Ji-sung')).toBe('bakjiseong');
    expect(cjkRomanizeKey('한빛전자')).toBe('hanbitjeonja');
    expect(cjkRomanizeKey('Hanbit Jeonja')).toBe('hanbitjeonja');
  });

  it('still folds Traditional Chinese and keeps the compact form for plain text', () => {
    expect(cjkRomanizeKey('張偉有限公司')).toBe(cjkRomanizeKey('张伟有限公司'));
    expect(cjkRomanizeKey('Acme Corp')).toBe('acmecorp');
  });

  it('keeps Hangul readings intact in organisation and name keys', () => {
    expect(cjkRomanizeKey('청계산업')).toBe('cheonggyesaneop');
    expect(cjkRomanizeKey('cheonggye saneop')).toBe('cheonggyesaneop');
    expect(cjkRomanizeKey('박연우')).toBe('bakyeonu');
    expect(cjkRomanizeKey('Park Yeon-u')).toBe('bakyeonu');
  });
});
