/**
 * Pinyin transliteration matching.
 *
 * The Chinese-variants linkage corpus writes one identity four ways — Hanzi,
 * Traditional characters, pinyin with family name last, and reordered pinyin —
 * plus homophones and misspelled pinyin. These tests pin the phonetic bridge
 * itself: deterministic readings, the two comparison keys (concatenated pinyin
 * and unit set), and the boundaries where there is no evidence.
 */
import { describe, it, expect } from 'vitest';
import {
  cjkOrganizationSimilarity,
  cjkPinyinSimilarity,
  pinyinReadings,
} from '../../preprocessing/pinyin.js';

describe('pinyinReadings', () => {
  it('returns the primary reading first', () => {
    expect(pinyinReadings('张')?.[0]).toBe('zhang');
    expect(pinyinReadings('伟')?.[0]).toBe('wei');
  });

  it('keeps alternative readings for polyphonic characters', () => {
    const readings = pinyinReadings('重');
    expect(readings).toContain('zhong');
    expect(readings).toContain('chong');
    expect(readings?.[0]).toBe('zhong');
  });

  it('returns undefined for characters outside the table', () => {
    expect(pinyinReadings('A')).toBeUndefined();
    expect(pinyinReadings('🙂')).toBeUndefined();
  });
});

describe('cjkPinyinSimilarity', () => {
  it('links a name across scripts and name orders', () => {
    expect(cjkPinyinSimilarity('张伟', '張偉')).toBe(1);
    expect(cjkPinyinSimilarity('张伟', 'Zhang Wei')).toBe(1);
    expect(cjkPinyinSimilarity('张伟', 'Wei Zhang')).toBe(1);
    expect(cjkPinyinSimilarity('张伟', 'ZHANG WEI')).toBe(1);
  });

  it('matches homophones and tolerable pinyin typos', () => {
    expect(cjkPinyinSimilarity('张玮', '张伟')).toBe(1);
    expect(cjkPinyinSimilarity('张玮', 'Zhang Wei')).toBe(1);
    // A transliteration typo ("Chengdou" for Chengdu) keeps a high score
    // rather than collapsing to zero.
    expect(cjkPinyinSimilarity('成都', 'Chengdou')).toBeGreaterThan(0.8);
  });

  it('scores different names low', () => {
    expect(cjkPinyinSimilarity('李娜', '张伟')).toBeCloseTo(0.125, 6);
    expect(cjkPinyinSimilarity('张伟', '李娜')).toBeCloseTo(0.125, 6);
  });

  it('is symmetric over a sample of mixed-script pairs', () => {
    const values = [
      '张伟',
      '張偉',
      'Zhang Wei',
      'Wei Zhang',
      '张玮',
      '李娜',
      '北京星辰科技',
      'Beijing Xingchen Keji',
      '---',
      '',
    ];
    for (const a of values) {
      for (const b of values) {
        expect(cjkPinyinSimilarity(a, b)).toBeCloseTo(cjkPinyinSimilarity(b, a), 12);
        const score = cjkPinyinSimilarity(a, b);
        expect(score).toBeGreaterThanOrEqual(0);
        expect(score).toBeLessThanOrEqual(1);
      }
    }
  });

  it('returns 1 for identical non-empty values and 0 for empty input', () => {
    expect(cjkPinyinSimilarity('张伟', '张伟')).toBe(1);
    expect(cjkPinyinSimilarity(42, 42)).toBe(1);
    expect(cjkPinyinSimilarity('', '')).toBe(0);
    expect(cjkPinyinSimilarity('   ', '   ')).toBe(1);
    expect(cjkPinyinSimilarity(' 张伟 ', '张伟')).toBe(1);
    expect(cjkPinyinSimilarity('   ', '张伟')).toBe(0);
    expect(cjkPinyinSimilarity('张伟', '  ')).toBe(0);
  });

  it('returns 0 when either side is absent', () => {
    expect(cjkPinyinSimilarity(null, '张伟')).toBe(0);
    expect(cjkPinyinSimilarity('张伟', undefined)).toBe(0);
    expect(cjkPinyinSimilarity(undefined, undefined)).toBe(0);
  });

  it('returns 0 when neither side has phonetic units', () => {
    expect(cjkPinyinSimilarity('---', '...')).toBe(0);
    expect(cjkPinyinSimilarity('---', '张伟')).toBe(0);
    expect(cjkPinyinSimilarity('张伟', '---')).toBe(0);
  });

  it('composes decomposed Hangul input before romanising', () => {
    // An NFD-decomposed syllable must reach the same key as its composed form.
    expect(cjkPinyinSimilarity('한글', '한글'.normalize('NFD'))).toBe(1);
  });

  it('links Japanese names across kana, katakana and romaji', () => {
    expect(cjkPinyinSimilarity('たなか たろう', 'タナカ タロウ')).toBe(1);
    expect(cjkPinyinSimilarity('たなか たろう', 'Tanaka Taro')).toBe(1);
    expect(cjkPinyinSimilarity('たなかたろう', 'Tanaka Taro')).toBe(1);
    expect(cjkPinyinSimilarity('たろう たなか', 'Tanaka Taro')).toBe(1);
    expect(cjkPinyinSimilarity('たなか たろう', 'Tōkyō Taro')).toBeLessThan(0.8);
  });

  it('folds Japanese long vowels and katakana organisation spellings', () => {
    expect(cjkPinyinSimilarity('トーキョー', 'Tokyo')).toBe(1);
    expect(cjkPinyinSimilarity('トーキョー', 'Tōkyō')).toBe(1);
    expect(cjkPinyinSimilarity('トーキョー', 'Toukyou')).toBe(1);
    expect(cjkPinyinSimilarity('ミナトデンキ', 'Minato Denki')).toBe(1);
    expect(cjkPinyinSimilarity('コーポレーション', 'Kōporēshon')).toBe(1);
  });

  it('keeps voiced kana distinct from unvoiced kana', () => {
    // NFKD used to strip the dakuten, so がっこう (school) and かっこう
    // (pattern) returned 1. They differ by one mora and must not be equal.
    expect(cjkPinyinSimilarity('がっこう', 'かっこう')).toBeLessThan(1);
    expect(cjkPinyinSimilarity('がっこう', 'がっこう')).toBe(1);
    expect(cjkPinyinSimilarity('ぱぴぷ', 'はひふ')).toBeLessThan(0.8);
  });

  it('links Korean names across Hangul and Romanization spellings', () => {
    expect(cjkPinyinSimilarity('김민수', 'Kim Min-su')).toBe(1);
    expect(cjkPinyinSimilarity('김민수', 'Gim Minsu')).toBe(1);
    expect(cjkPinyinSimilarity('김민수', 'Min-su Kim')).toBe(1);
    expect(cjkPinyinSimilarity('박지성', 'Park Ji-sung')).toBe(1);
    expect(cjkPinyinSimilarity('이영희', 'Lee Young-hee')).toBe(1);
  });

  it('links Korean organisations and places across scripts', () => {
    expect(cjkPinyinSimilarity('한빛전자', 'Hanbit Jeonja')).toBe(1);
    expect(cjkPinyinSimilarity('서울', 'Seoul')).toBe(1);
    expect(cjkPinyinSimilarity('부산', 'Busan')).toBe(1);
    expect(cjkPinyinSimilarity('제주', 'Jeju')).toBe(1);
  });

  it('scores unrelated Japanese and Korean names low', () => {
    const score = cjkPinyinSimilarity('たなか たろう', 'すずき はなこ');
    expect(score).toBeLessThan(0.5);
    expect(cjkPinyinSimilarity('김민수', '박지성')).toBeLessThan(0.5);
  });

  it('treats Latin words and digits as whole phonetic units', () => {
    expect(cjkPinyinSimilarity('John Smith', 'JohnSmith')).toBe(1);
    expect(cjkPinyinSimilarity('ABC 123', '123 ABC')).toBe(1);
    // A word adjacent to Hanzi is flushed before the character unit.
    expect(cjkPinyinSimilarity('Zhang张伟', 'Zhang Wei Zhang')).toBeGreaterThan(0.5);
  });

  it('bounds polyphonic combinations instead of exploding', () => {
    // Four characters with 2-3 readings each would be 36 combinations without
    // the enumeration cap. The primary reading still matches.
    expect(cjkPinyinSimilarity('重长重长', 'zhongzhangzhongzhang')).toBe(1);
    expect(cjkPinyinSimilarity('重长', 'chongzhang')).toBe(1);
  });

  it('folds fullwidth and accented Latin spellings', () => {
    expect(cjkPinyinSimilarity('Ｚｈａｎｇ Ｗｅｉ', 'Zhang Wei')).toBe(1);
    expect(cjkPinyinSimilarity('Müller', 'Muller')).toBe(1);
  });
});

describe('cjkOrganizationSimilarity', () => {
  it('returns 0 for absent or blank values and 1 for identical strings', () => {
    expect(cjkOrganizationSimilarity(null, 'Acme')).toBe(0);
    expect(cjkOrganizationSimilarity('Acme', undefined)).toBe(0);
    expect(cjkOrganizationSimilarity('', 'Acme')).toBe(0);
    expect(cjkOrganizationSimilarity('Acme', '   ')).toBe(0);
    expect(cjkOrganizationSimilarity('Acme', 'Acme')).toBe(1);
    expect(cjkOrganizationSimilarity('  Acme  ', 'Acme')).toBe(1);
    expect(cjkOrganizationSimilarity('北京华泰建材有限公司', '北京华泰建材有限公司')).toBe(1);
  });

  it('returns 0 when neither side has phonetic units', () => {
    expect(cjkOrganizationSimilarity('---', 'Acme')).toBe(0);
    expect(cjkOrganizationSimilarity('---', '...')).toBe(0);
  });

  it('links organisations across scripts after stripping the legal form', () => {
    expect(cjkOrganizationSimilarity('上海凌云科技股份有限公司', 'Shanghai Lingyun Keji')).toBe(1);
    expect(cjkOrganizationSimilarity('北京华泰建材有限公司', 'Beijing Huatai Jiancai')).toBe(1);
    expect(cjkOrganizationSimilarity('上海凌云科技股份有限公司', '上海凌云科技')).toBe(1);
    expect(cjkOrganizationSimilarity('廣州聯信信息有限責任公司', '联信信息')).toBe(1);
  });

  it('treats a brand-core abbreviation as the same organisation', () => {
    expect(cjkOrganizationSimilarity('广州联信信息有限责任公司', '联信信息')).toBe(1);
    expect(cjkOrganizationSimilarity('西安汇通科技有限责任公司', '汇通科技')).toBe(1);
  });

  it('does not let a shared prefix make two different companies equal', () => {
    // The false positive on the Chinese board shared 西安盛世 and the legal
    // form; only the brand core differs and must stay below the weak level.
    expect(
      cjkOrganizationSimilarity('西安盛世建材股份有限公司', '西安盛世电子集团有限公司'),
    ).toBeCloseTo(0.5, 6);
    expect(cjkOrganizationSimilarity('Acme', 'Other')).toBe(0);
  });

  it('requires an abbreviation to align at unit boundaries and keep two units', () => {
    expect(cjkOrganizationSimilarity('A', 'AB')).toBe(0);
    // The first occurrence of "ab" is inside a unit; the second starts at a
    // boundary and ends at one, so the match is accepted.
    expect(cjkOrganizationSimilarity('XAB A B', 'A B')).toBe(1);
  });

  it('handles Japanese legal prefixes, kana and long vowels', () => {
    expect(cjkOrganizationSimilarity('株式会社トヨタ', 'Toyota')).toBe(1);
    expect(cjkOrganizationSimilarity('株式 会社トヨタ', 'トヨタ')).toBe(1);
    expect(cjkOrganizationSimilarity('ミナトデンキ', 'Minato Denki')).toBe(1);
    expect(cjkOrganizationSimilarity('株式会社ミナトデンキ', 'Minato Denki')).toBe(1);
    expect(cjkOrganizationSimilarity('トーキョー デンキ', 'Tokyo Denki')).toBe(1);
  });

  it('handles Korean legal prefixes and Hangul romanisation', () => {
    expect(cjkOrganizationSimilarity('한빛전자', 'Hanbit Jeonja')).toBe(1);
    expect(cjkOrganizationSimilarity('주식회사 한빛전자', 'Hanbit Jeonja')).toBe(1);
  });

  it('strips Latin legal forms at either edge and keeps the brand core', () => {
    expect(cjkOrganizationSimilarity('Acme Corp', 'ACME')).toBe(1);
    expect(cjkOrganizationSimilarity('Acme Co., Ltd.', 'Acme Limited')).toBe(1);
    expect(cjkOrganizationSimilarity('Corp Acme', 'Acme')).toBe(1);
    expect(cjkOrganizationSimilarity('Ltd. Acme', 'Acme')).toBe(1);
  });

  it('refuses to strip a legal phrase when nothing would remain', () => {
    expect(cjkOrganizationSimilarity('有限公司', 'Acme')).toBe(0);
    expect(cjkOrganizationSimilarity('株式会社', 'Toyota')).toBe(0);
  });

  it('splits parallel and parenthetical Chinese aliases into components', () => {
    expect(
      cjkOrganizationSimilarity(
        '北京肿瘤医院、北京大学肿瘤医院、北京大学肿瘤医院互联网医院',
        '北京大学肿瘤医院',
      ),
    ).toBe(1);
    expect(
      cjkOrganizationSimilarity('天津市肿瘤医院（天津医科大学肿瘤医院）', '天津肿瘤医院'),
    ).toBe(1);
    expect(
      cjkOrganizationSimilarity('天津市肿瘤医院（天津医科大学肿瘤医院）', '天津医科大学肿瘤医院'),
    ).toBe(1);
    expect(cjkOrganizationSimilarity('甲医院（乙医院、）', '乙医院')).toBe(1);
    expect(cjkOrganizationSimilarity('甲医院（乙医院）', '甲医院')).toBe(1);
    // Latin parentheses are not alias containers, so `Holdings` is not
    // extracted as a separate name.
    expect(cjkOrganizationSimilarity('Acme (Holdings) Ltd', 'Holdings')).toBeCloseTo(0.5, 6);
    // A punctuation-only string falls back to comparing itself and yields 0.
    expect(cjkOrganizationSimilarity('、、', '人民医院')).toBe(0);
  });

  it('caps similarities when ordinals, codes or inserted ordinals contradict', () => {
    expect(cjkOrganizationSimilarity('第一附属医院', '第二附属医院')).toBeCloseTo(0.3, 6);
    expect(cjkOrganizationSimilarity('第一人民医院', '第二人民医院')).toBeCloseTo(0.3, 6);
    expect(cjkOrganizationSimilarity('北京301医院', '北京医院')).toBeCloseTo(0.3, 6);
    expect(
      cjkOrganizationSimilarity('中国人民解放军总医院第五医学中心', '中国人民解放军第302医院'),
    ).toBeCloseTo(0.3, 6);
    expect(cjkOrganizationSimilarity('第123医院', '第124医院')).toBeCloseTo(0.3, 6);
    // A suffix match must not bypass the conflict (`附属医院` is a suffix of
    // `第二附属医院`, but the full names denote different institutions).
    expect(cjkOrganizationSimilarity('附属医院', '第二附属医院')).toBeCloseTo(0.3, 6);
    expect(cjkOrganizationSimilarity('人民医院', '第二人民医院')).toBeCloseTo(0.3, 6);
    // Chinese and Arabic numerals normalise to the same marker.
    expect(cjkOrganizationSimilarity('第一百二十三医院', '第123医院')).toBeGreaterThan(0.3);
    expect(cjkOrganizationSimilarity('第一千零一医院', '第1001医院')).toBeGreaterThan(0);
    expect(cjkOrganizationSimilarity('第一百零二医院', '第102医院')).toBeGreaterThan(0);
    expect(cjkOrganizationSimilarity('第十医院', '第10医院')).toBeGreaterThan(0);
    // A one-sided marker is an omitted qualifier, not a contradiction.
    expect(
      cjkOrganizationSimilarity('中国人民解放军总医院第一医学中心', '中国人民解放军总医院'),
    ).toBeGreaterThan(0.5);
  });

  it('does not abbreviate a research institute to a numbered hospital', () => {
    // 科学院/研究院/研究所 are research institutes, not education affiliations
    // — isAffiliationPrefix already excludes them. isAbbreviationOf and
    // institutionBody must agree: `医学科学院` must not be read as the
    // affiliation token `学院` with an empty body, which would let any shared
    // region + hospital head pass the abbreviation guard. These are different
    // institutions (an academy of medical sciences vs a numbered hospital).
    // Before the fix all three scored exactly 1.0 (an identity claim). After
    // the fix only shared generic tokens remain, so they fall to weak-level
    // similarity at most — never an exact or strong match.
    expect(cjkOrganizationSimilarity('广东省医学科学院', '广东省177医院')).toBeLessThan(0.6);
    expect(cjkOrganizationSimilarity('中国医学科学院', '中国101医院')).toBeLessThan(0.6);
    expect(cjkOrganizationSimilarity('中国医学科学院肿瘤医院', '中国101肿瘤医院')).toBeLessThan(
      0.6,
    );
    // The research institute itself still abbreviates (`医科院` for
    // `医学科学院`), and real education-affiliation abbreviations stay exact.
    expect(cjkOrganizationSimilarity('医科院肿瘤医院', '中国医学科学院肿瘤医院')).toBe(1);
    expect(
      cjkOrganizationSimilarity('中国医学科学院肿瘤医院', '中国医学科学院肿瘤医院（国家癌症中心）'),
    ).toBe(1);
    expect(cjkOrganizationSimilarity('浙江大学医学院附属第一医院', '浙大一院')).toBe(1);
    expect(cjkOrganizationSimilarity('复旦大学附属肿瘤医院', '复旦肿瘤医院')).toBe(1);
  });

  it('caps same-head names whose distinctive body differs', () => {
    expect(
      cjkOrganizationSimilarity('上海交通大学医学院附属瑞金医院', '上海交通大学医学院附属松江医院'),
    ).toBeCloseTo(0.4, 6);
    expect(
      cjkOrganizationSimilarity('中国医学科学院肿瘤医院', '中国医学科学院阜外医院'),
    ).toBeCloseTo(0.4, 6);
    // A one-character body is too short to call a contradiction.
    expect(cjkOrganizationSimilarity('甲医院', '乙医院')).toBeCloseTo(0.5, 6);
    // Different heads or no head do not trigger the same-head rule.
    expect(cjkOrganizationSimilarity('甲大学', '甲医院')).toBeCloseTo(0.2, 6);
    expect(cjkOrganizationSimilarity('甲乙', '甲丙')).toBeCloseTo(1 / 3, 5);
  });

  it('caps district and county branch qualifiers', () => {
    expect(cjkOrganizationSimilarity('佛山市第一人民医院', '佛山市顺德区第一人民医院')).toBeCloseTo(
      0.4,
      6,
    );
    expect(cjkOrganizationSimilarity('杭州市第一人民医院', '杭州市临安区第一人民医院')).toBeCloseTo(
      0.4,
      6,
    );
    // A city spelling suffix on a recognised region core (上海 → 上海市)
    // is an orthographic variant, not a branch qualifier. It must reach the
    // same identity as the other administrative-variant alias patterns
    // (with an ordinal or affiliation), which already score 1.0.
    expect(cjkOrganizationSimilarity('上海市肺科医院', '上海肺科医院')).toBe(1);
    expect(cjkOrganizationSimilarity('上海市东方医院', '上海东方医院')).toBe(1);
    expect(cjkOrganizationSimilarity('上海市胸科医院', '上海胸科医院')).toBe(1);
    expect(cjkOrganizationSimilarity('北京市协和医院', '北京协和医院')).toBe(1);
    // A two-character extension that is not an administrative subdivision is
    // not a branch conflict.
    expect(cjkOrganizationSimilarity('甲市第一人民医院', '甲市乙丙第一人民医院')).toBeCloseTo(
      0.8,
      6,
    );
  });

  it('treats a region administrative suffix as a spelling variant, not a branch', () => {
    // The suffix must be a known region core spelling variant: stripping it
    // yields exactly the short remainder. The branch rule already makes this
    // distinction (a subdivision name is at least two characters, 顺德区 /
    // 浦东新区). isSuffixDominant must agree, for both prefix positions.
    expect(cjkOrganizationSimilarity('上海市肺科医院', '上海肺科医院')).toBe(1);
    expect(cjkOrganizationSimilarity('上海肺科医院', '上海市肺科医院')).toBe(1);
    expect(cjkOrganizationSimilarity('广东省第二人民医院', '广东第二人民医院')).toBe(1);
    // Genuine district/county branches stay far below identity — the extra
    // text is a subdivision name that regionCore does not strip.
    expect(
      cjkOrganizationSimilarity('上海市第一人民医院', '上海市浦东新区第一人民医院'),
    ).toBeLessThan(0.5);
    expect(
      cjkOrganizationSimilarity('佛山市第一人民医院', '佛山市顺德区第一人民医院'),
    ).toBeLessThan(0.5);
    // An unrecognised "region" prefix cannot claim the spelling-variant rule.
    expect(cjkOrganizationSimilarity('甲市第一人民医院', '甲市乙丙第一人民医院')).toBeLessThan(1);
  });

  it('accepts a region or affiliation prefix around a shared organization name', () => {
    expect(cjkOrganizationSimilarity('上海瑞金医院', '上海交通大学医学院附属瑞金医院')).toBe(1);
    expect(cjkOrganizationSimilarity('北京宣武医院', '首都医科大学宣武医院')).toBe(1);
    expect(cjkOrganizationSimilarity('上海市第一人民医院', '首都医科大学附属第一人民医院')).toBe(1);
    expect(cjkOrganizationSimilarity('广东省第一人民医院', '中山大学附属第一人民医院')).toBe(1);
    // An abbreviation as an ordered subsequence of the longer prefix.
    expect(cjkOrganizationSimilarity('上海瑞金医院', '中国上海瑞金医院')).toBe(1);
    expect(cjkOrganizationSimilarity('上海人民医院', '中国上海北京人民医院')).toBe(1);
    // Two unrelated remainders are neither a region/affiliation pair nor a
    // subsequence, so the shared suffix is not enough.
    expect(cjkOrganizationSimilarity('甲乙人民医院', '丙丁人民医院')).toBeCloseTo(0.5, 6);
    // A research-institute prefix is not an education affiliation.
    expect(cjkOrganizationSimilarity('北京肿瘤医院', '医科院肿瘤医院')).toBeLessThan(0.5);
  });

  it('accepts a prefecture-city prefix around a shared hospital name', () => {
    // A city names the same location as its province for the region-prefix
    // alias rule: `武汉协和医院` is `华中科技大学同济医学院附属协和医院` through
    // the city-to-province map, exactly as `上海瑞金医院` already worked
    // through the province name. The administrative suffix is a spelling
    // variant, not a branch.
    const pairs: [string, string][] = [
      ['武汉协和医院', '华中科技大学同济医学院附属协和医院'],
      ['武汉同济医院', '华中科技大学同济医学院附属同济医院'],
      ['南京中大医院', '东南大学附属中大医院'],
      ['成都华西医院', '四川大学华西医院'],
      ['武汉市胸科医院', '武汉胸科医院'],
    ];
    for (const [short, long] of pairs) {
      expect(cjkOrganizationSimilarity(short, long)).toBe(1);
      expect(cjkOrganizationSimilarity(long, short)).toBe(1);
    }
    // The city maps to its own province: a university that names another
    // province, or a macro-region that does not cover it, is a different
    // hospital (武汉 is 湖北; 华中 covers 湖北, 华南 does not).
    expect(cjkOrganizationSimilarity('武汉协和医院', '福建医科大学附属协和医院')).toBeLessThan(0.5);
    expect(cjkOrganizationSimilarity('武汉协和医院', '华南理工大学附属协和医院')).toBeLessThan(0.5);
    // A city plus head only is still a region, not an abbreviation of every
    // hospital that shares the city.
    expect(cjkOrganizationSimilarity('武汉医院', '武汉协和医院')).toBeLessThan(0.6);
    expect(cjkOrganizationSimilarity('南京医院', '南京鼓楼医院')).toBeLessThan(0.6);
    // A locality outside the table gets no alias credit.
    expect(cjkOrganizationSimilarity('武汉市中心医院', '汉口中心医院')).toBeLessThan(1);
  });

  it('refuses a university affiliation that names a different region', () => {
    // A province explicitly named inside the university prefix is the
    // affiliation's location. When it disagrees with the short name's region,
    // the two are same-body hospitals in different cities, not an alias —
    // 北京协和医院 is not 福建医科大学附属协和医院. The branch comment in
    // isSuffixDominant already promises "two different regions are not" an
    // alias; this test makes that promise executable.
    expect(cjkOrganizationSimilarity('北京协和医院', '福建医科大学附属协和医院')).toBeLessThan(0.5);
    // Same-region and province-free affiliations remain valid aliases.
    expect(cjkOrganizationSimilarity('上海瑞金医院', '上海交通大学医学院附属瑞金医院')).toBe(1);
    expect(cjkOrganizationSimilarity('广东省第一人民医院', '中山大学附属第一人民医院')).toBe(1);
    expect(cjkOrganizationSimilarity('北京协和医院', '中国医学科学院北京协和医院')).toBe(1);
  });

  it('refuses a macro-region university affiliation in another region', () => {
    // A broad region word (华中/华南/...) embedded in a university name is a
    // region marker too. When the short name's province lies outside that
    // macro-region's coverage, the shared body names two different hospitals:
    // 北京协和医院 is not 华中科技大学同济医学院附属协和医院 (Wuhan).
    const migrations: readonly (readonly [string, string])[] = [
      ['北京协和医院', '华中科技大学同济医学院附属协和医院'],
      ['北京协和医院', '华南理工大学附属协和医院'],
      ['北京协和医院', '华东师范大学附属协和医院'],
      ['北京协和医院', '西南交通大学附属协和医院'],
      ['北京协和医院', '西北工业大学附属协和医院'],
      ['北京协和医院', '东北大学附属协和医院'],
      ['北京协和医院', '中南大学附属协和医院'],
    ];
    for (const [short, long] of migrations) {
      expect(cjkOrganizationSimilarity(short, long)).toBeLessThan(0.5);
      expect(cjkOrganizationSimilarity(long, short)).toBeLessThan(0.5);
    }
    // The gate is symmetric and scoped to the region+affiliation branch: a
    // macro-region whose coverage contains the short province stays a valid
    // alias (华北 covers 北京; 华中 covers 湖北/河南), as do province-free
    // affiliations and same-region universities.
    expect(cjkOrganizationSimilarity('北京协和医院', '华北电力大学附属协和医院')).toBe(1);
    expect(cjkOrganizationSimilarity('湖北协和医院', '华中科技大学同济医学院附属协和医院')).toBe(1);
    expect(cjkOrganizationSimilarity('广东协和医院', '华南理工大学附属协和医院')).toBe(1);
    expect(cjkOrganizationSimilarity('北京协和医院', '首都医科大学附属协和医院')).toBe(1);
  });

  it('normalises an administrative suffix in the region before the coverage test', () => {
    // A `市`/`省` suffix is part of the region prefix, not the distinctive
    // body. It must not dilute a four-character body below the suffix-coverage
    // floor: `上海市胸科医院` and `上海瑞金医院` are the same alias pattern.
    expect(cjkOrganizationSimilarity('上海市胸科医院', '上海交通大学医学院附属胸科医院')).toBe(1);
    expect(cjkOrganizationSimilarity('上海市东方医院', '同济大学附属东方医院')).toBe(1);
    // A different distinctive body is still a different institution, even
    // with the same city and affiliation.
    expect(cjkOrganizationSimilarity('上海市胸科医院', '上海市肺科医院')).toBeLessThan(0.5);
    expect(cjkOrganizationSimilarity('上海市第六人民医院', '上海市第一人民医院')).toBeLessThan(0.5);
  });

  it('requires suffix containment at unit boundaries without prefix matches', () => {
    expect(cjkOrganizationSimilarity('北京儿童医院', '北京儿童医院顺义妇儿医院')).toBeLessThan(0.8);
    expect(cjkOrganizationSimilarity('A B', 'XA B')).toBeCloseTo(1 / 3, 5);
    expect(cjkOrganizationSimilarity('北京科技', '北京科技北京')).toBeCloseTo(2 / 3, 5);
  });

  it('splits Chinese list punctuation into alias components', () => {
    expect(
      cjkOrganizationSimilarity('宜兴市人民医院,宜兴市人民医院互联网医院', '宜兴市人民医院'),
    ).toBe(1);
    expect(
      cjkOrganizationSimilarity('宁波大学附属康宁医院；宁波市康宁医院', '宁波大学附属康宁医院'),
    ).toBe(1);
    expect(
      cjkOrganizationSimilarity(
        '山东第二医科大学附属医院，山东第二医科大学附属医院互联网医院',
        '山东第二医科大学附属医院',
      ),
    ).toBe(1);
    expect(
      cjkOrganizationSimilarity(
        '绍兴市妇幼保健院（绍兴市妇女儿童医院，绍兴市妇幼保健院互联网医院）',
        '绍兴市妇女儿童医院',
      ),
    ).toBe(1);
    // Latin commas are not Chinese list punctuation: the legal-form test still
    // strips both forms.
    expect(cjkOrganizationSimilarity('Acme Co., Ltd.', 'Acme Limited')).toBe(1);
  });

  it('matches abbreviated university and ordinal hospital names', () => {
    const pairs: [string, string][] = [
      ['浙江大学医学院附属第一医院', '浙大一院'],
      ['浙江大学医学院附属第二医院', '浙大二院'],
      ['哈尔滨医科大学第三临床医学院', '哈医大三院'],
      ['南京大学医学院附属鼓楼医院', '南京鼓楼医院'],
      ['北京大学第一医院', '北大一院'],
      ['安徽医科大学第一附属医院', '安医大一附院'],
      ['上海市第六人民医院', '上海六院'],
      ['上海交通大学医学院附属第九人民医院', '上海九院'],
      ['河北医科大学第二医院', '河北二院'],
      ['中国医科大学附属第一医院', '中国医大一院'],
      ['天津医科大学总医院', '天津总医院'],
      ['中山大学附属肿瘤医院', '中山大学肿瘤医院'],
      ['复旦大学附属肿瘤医院', '复旦肿瘤医院'],
    ];
    for (const [long, short] of pairs) {
      expect(cjkOrganizationSimilarity(long, short)).toBe(1);
      expect(cjkOrganizationSimilarity(short, long)).toBe(1);
    }
  });

  it('matches an abbreviation that omits the institution head but keeps a distinctive body', () => {
    // Same abbreviations as the head-carrying forms in the block above, with
    // only the trailing `医院` / `中心` dropped. The body is distinctive, so
    // they denote the same institution.
    const pairs: [string, string][] = [
      ['北京大学肿瘤医院', '北大肿瘤'],
      ['复旦大学附属肿瘤医院', '复旦肿瘤'],
      ['中山大学附属肿瘤医院', '中山肿瘤'],
      ['苏州大学附属第一医院', '苏大附一'],
      ['福建医科大学附属协和医院', '福建协和'],
      ['中山大学附属第一医院', '中山附一'],
    ];
    for (const [long, short] of pairs) {
      expect(cjkOrganizationSimilarity(long, short)).toBe(1);
      expect(cjkOrganizationSimilarity(short, long)).toBe(1);
    }
    // A research-institute abbreviation keeps its head (`医科院肿瘤医院`);
    // dropping it changes the leading character and stays a distant match.
    expect(cjkOrganizationSimilarity('中国医学科学院肿瘤医院', '医科院肿瘤')).toBeLessThan(0.6);
    // A generic all-filler body is still refused even with the head dropped.
    expect(cjkOrganizationSimilarity('北京大学人民医院', '北大人民')).toBeLessThan(0.6);
    expect(cjkOrganizationSimilarity('广东药科大学附属第一医院', '广医一院')).toBeLessThan(0.6);
    // A different distinctive body never matches.
    expect(cjkOrganizationSimilarity('北京大学肿瘤医院', '北大心脏')).toBeLessThan(0.6);
    // Dropping the head does not license a different city or ordinal.
    expect(cjkOrganizationSimilarity('福建医科大学附属协和医院', '福州协和')).toBeLessThan(0.6);
    expect(cjkOrganizationSimilarity('中山大学附属第一医院', '中山附二')).toBeLessThan(0.6);
    expect(cjkOrganizationSimilarity('苏州大学附属第一医院', '苏大附二')).toBeLessThan(0.6);
  });

  it('rejects abbreviation lookalikes that drop a body or change an ordinal', () => {
    // A region-only name (`北京医院`) is not an abbreviation of every Beijing
    // hospital that shares the head.
    expect(cjkOrganizationSimilarity('北京医院', '北京协和医院')).toBeLessThan(0.6);
    expect(cjkOrganizationSimilarity('北京医院', '北京朝阳医院')).toBeLessThan(0.6);
    // A bare university abbreviation does not pick an arbitrary ordinal.
    expect(cjkOrganizationSimilarity('北京大学第三医院', '北大医院')).toBeLessThan(0.6);
    expect(cjkOrganizationSimilarity('北京大学第一医院', '北大三院')).toBeLessThan(0.6);
    // An ordinal in the short form must agree with the long form's ordinal.
    expect(cjkOrganizationSimilarity('中国医科大学附属盛京医院', '中国医大一院')).toBeLessThan(0.6);
    // A different university with the same initial does not own the short form.
    expect(cjkOrganizationSimilarity('广东药科大学附属第一医院', '广医一院')).toBeLessThan(0.6);
    // A university abbreviation cannot omit the long form's distinctive body.
    expect(cjkOrganizationSimilarity('北京大学肿瘤医院', '北大医院')).toBeLessThan(0.6);
    // A non-affiliation abbreviation cannot omit a distinctive modifier.
    expect(cjkOrganizationSimilarity('中日友好医院', '中日医院')).toBeLessThan(0.6);
    // A body extension after the shared brand is a branch, not an alias.
    expect(cjkOrganizationSimilarity('四川大学华西医院', '四川大学华西空港医院')).toBeLessThan(0.6);
    expect(
      cjkOrganizationSimilarity('中国医学科学院阜外医院', '中国医学科学院阜外心血管病医院'),
    ).toBeLessThan(0.6);
    // A generic all-filler body (`人民医院`) is not a university abbreviation.
    expect(cjkOrganizationSimilarity('北京大学人民医院', '北大医院')).toBeLessThan(0.6);
    // Same leading character but a different university modifier is rejected.
    expect(cjkOrganizationSimilarity('浙江中医药大学附属第二医院', '浙大二院')).toBeLessThan(0.6);
    // A research institute (`科学院`) is not an education affiliation prefix.
    expect(cjkOrganizationSimilarity('北京肿瘤医院', '中国医学科学院肿瘤医院')).toBeLessThan(0.5);
  });

  it('maps campus qualifiers to the parent institution', () => {
    expect(cjkOrganizationSimilarity('北京协和医院东单院区', '中国医学科学院北京协和医院')).toBe(1);
    expect(cjkOrganizationSimilarity('瑞金医院北部院区', '上海交通大学医学院附属瑞金医院')).toBe(1);
    expect(cjkOrganizationSimilarity('浙大二院滨江院区', '浙江大学医学院附属第二医院')).toBe(1);
    expect(cjkOrganizationSimilarity('浙大一院总部一期', '浙江大学医学院附属第一医院')).toBe(1);
    // The district branch conflict still wins for sibling institutions.
    expect(cjkOrganizationSimilarity('佛山市顺德区第一人民医院', '佛山市第一人民医院')).toBeCloseTo(
      0.4,
      6,
    );
  });

  it('maps a directional campus suffix to the parent institution', () => {
    // A compass-direction qualifier attached directly to a hospital head
    // (`…医院东院`) names a campus registered under the parent, exactly as
    // `…医院东单院区` already does. The alias corpus maps several such names
    // to the parent institution (e.g. `中山大学附属第一医院东院`).
    expect(cjkOrganizationSimilarity('中山大学附属第一医院', '中山大学附属第一医院东院')).toBe(1);
    expect(cjkOrganizationSimilarity('中山大学附属第一医院东院', '中山大学附属第一医院')).toBe(1);
    expect(cjkOrganizationSimilarity('北京协和医院', '北京协和医院东院')).toBe(1);
    expect(cjkOrganizationSimilarity('北京协和医院', '北京协和医院西院')).toBe(1);
    // Only the compass qualifier is stripped: a different ordinal body or a
    // different hospital is never an alias just because it ends in `东院`.
    expect(
      cjkOrganizationSimilarity('中山大学附属第一医院', '中山大学附属第二医院东院'),
    ).toBeLessThan(0.6);
    expect(cjkOrganizationSimilarity('北京协和医院东院', '中国医学科学院阜外医院')).toBeLessThan(
      0.5,
    );
  });

  it('is symmetric in argument order', () => {
    const pairs: [string, string][] = [
      ['上海凌云科技股份有限公司', 'Shanghai Lingyun Keji'],
      ['广州联信信息有限责任公司', '联信信息'],
      ['西安盛世建材股份有限公司', '西安盛世电子集团有限公司'],
      ['株式会社トヨタ', 'Toyota'],
      ['한빛전자', 'Hanbit Jeonja'],
      ['北京肿瘤医院、北京大学肿瘤医院', '北京大学肿瘤医院'],
      ['佛山市第一人民医院', '佛山市顺德区第一人民医院'],
      ['第一附属医院', '第二附属医院'],
      ['上海瑞金医院', '上海交通大学医学院附属瑞金医院'],
      ['浙江大学医学院附属第一医院', '浙大一院'],
      ['北京协和医院东单院区', '中国医学科学院北京协和医院'],
    ];
    for (const [a, b] of pairs) {
      expect(cjkOrganizationSimilarity(a, b)).toBe(cjkOrganizationSimilarity(b, a));
    }
  });
});
