/**
 * Pinyin matching for Chinese entity resolution.
 *
 * Two records can name the same person or company in scripts that share no
 * characters: `张伟`, `張偉`, `Zhang Wei` and `Wei Zhang` are one identity
 * written in four ways. The S/T table handles the first pair; this module
 * handles the phonetic bridge.
 *
 * Readings come from the embedded GB2312 table in `cjk-dictionaries.ts`
 * (pypinyin default readings, with alternative readings for polyphonic
 * characters). A Hanzi character contributes its reading(s) as units; Latin and
 * digit runs contribute the word itself. Two forms are compared both as a
 * concatenated key (`hangzhouxingchenkeji` matches `Hangzhou Xingchen Keji`)
 * and as an order-insensitive unit set (`Zhang Wei` matches `张伟` and
 * `Wei Zhang`), and the higher of the two is the score.
 */
import { PINYIN_DATA } from './cjk-dictionaries.js';
import { levenshteinSimilarity } from 'strsimkit';
import { hasHangul, hasKana, transliterateKanaHangulFolded } from './romanization.js';
import { traditionalToSimplified } from './cjk.js';

/** Maximum reading combinations enumerated per string. */
const MAX_FORMS = 8;

/** A letter or digit (anything that belongs in a phonetic word). */
const LETTER_OR_NUMBER = /^[\p{L}\p{N}]$/u;

/** Character -> ordered readings, primary reading first. */
const PINYIN_READINGS: ReadonlyMap<string, readonly string[]> = (() => {
  const table = new Map<string, readonly string[]>();
  for (const entry of PINYIN_DATA.trim().split(/\s+/)) {
    const char = entry.slice(0, 1);
    const readings = entry
      .slice(1)
      .split('/')
      .map((reading) => reading.toLowerCase());
    table.set(char, readings);
  }
  return table;
})();

/**
 * Readings for one character, primary first, or `undefined` when the
 * character is not in the table.
 */
export function pinyinReadings(char: string): readonly string[] | undefined {
  return PINYIN_READINGS.get(char);
}

/**
 * Split a string into phonetic units.
 *
 * Each Hanzi character yields its reading alternatives; each run of letters or
 * digits without a table entry (Latin, Cyrillic, digits, rare ideographs) stays
 * one word unit. Punctuation and whitespace are separators.
 */
function pinyinUnits(normalized: string): string[][] {
  const units: string[][] = [];
  let word = '';
  const flush = (): void => {
    if (word !== '') {
      units.push([word]);
      word = '';
    }
  };
  for (const char of normalized) {
    const readings = PINYIN_READINGS.get(char);
    if (readings !== undefined) {
      flush();
      units.push([...readings]);
    } else if (LETTER_OR_NUMBER.test(char)) {
      word += char;
    } else {
      flush();
    }
  }
  flush();
  return units;
}

/**
 * Enumerate concatenated keys for a unit sequence, bounded by {@link MAX_FORMS}.
 * The primary reading of every unit is always the first form.
 */
function pinyinForms(units: readonly string[][]): string[][] {
  const forms: string[][] = [];
  const build = (index: number, acc: string[]): void => {
    if (index === units.length) {
      forms.push([...acc]);
      return;
    }
    for (const reading of units[index]!) {
      if (forms.length >= MAX_FORMS) break;
      acc.push(reading);
      build(index + 1, acc);
      acc.pop();
    }
  };
  build(0, []);
  return forms;
}

/** Jaccard similarity of two unit sets, in [0, 1]. */
function unitJaccard(a: readonly string[], b: readonly string[]): number {
  const setA = new Set(a);
  const setB = new Set(b);
  let shared = 0;
  for (const unit of setA) if (setB.has(unit)) shared++;
  return shared / (setA.size + setB.size - shared);
}

/**
 * Multiset (bag) Jaccard similarity of two unit sequences.
 *
 * Set Jaccard returned 1 whenever the shorter sequence's syllables were a
 * subset of the longer one — `人民医院` matched every hospital whose name
 * happened to contain those syllables, and `第一` equalled `第二` because
 * `一` and `医` share the syllable `yi`, collapsing the difference. Counting
 * occurrences keeps multiplicity and restores the expected penalty for added
 * or substituted characters while staying order-insensitive.
 */
function multisetJaccard(a: readonly string[], b: readonly string[]): number {
  const countsA = new Map<string, number>();
  const countsB = new Map<string, number>();
  for (const unit of a) countsA.set(unit, (countsA.get(unit) ?? 0) + 1);
  for (const unit of b) countsB.set(unit, (countsB.get(unit) ?? 0) + 1);
  let shared = 0;
  let total = 0;
  for (const [unit, countA] of countsA) {
    const countB = countsB.get(unit) ?? 0;
    shared += Math.min(countA, countB);
    total += Math.max(countA, countB);
  }
  for (const [unit, countB] of countsB) {
    if (!countsA.has(unit)) total += countB;
  }
  return shared / total;
}

/**
 * Normalise one side of a phonetic comparison.
 *
 * Compatibility fold, case fold and Traditional → Simplified run for every
 * script. Kana and Hangul are then romanised (Hepburn and Revised
 * Romanization); when either side of the comparison carries Japanese or Korean
 * script, the Latin side is folded into the same canonical spelling so
 * `Tarō`/`Tarou`/`たろう` and `Kim`/`Gim`/`김` reach one key. Hanzi stays for
 * the pinyin table to read.
 */
function normalizePhoneticText(
  text: string,
  folds: { readonly japanese: boolean; readonly korean: boolean },
): string {
  return transliterateKanaHangulFolded(text, folds);
}

/**
 * Phonetic similarity of two names/organisations in [0, 1].
 *
 * Returns 1 for identical non-empty strings, 0 when either side has no
 * letters, digits or known Hanzi. The maximum is taken over at most
 * {@link MAX_FORMS} × {@link MAX_FORMS} reading combinations, comparing both
 * the concatenated pinyin key and the order-insensitive unit set.
 */
export function cjkPinyinSimilarity(a: unknown, b: unknown): number {
  if (a === null || a === undefined || b === null || b === undefined) return 0;
  // Identical non-empty values agree before trimming: the scorer contract
  // returns 1 for equal strings even when they consist only of whitespace.
  // eslint-disable-next-line @typescript-eslint/no-base-to-string -- scorer contract accepts arbitrary field values
  const textA = String(a);
  // eslint-disable-next-line @typescript-eslint/no-base-to-string -- scorer contract accepts arbitrary field values
  const textB = String(b);
  if (textA !== '' && textA === textB) return 1;
  const rawA = textA.trim();
  const rawB = textB.trim();
  if (rawA === '' || rawB === '') return 0;
  if (rawA === rawB) return 1;

  // Symmetric script context: both sides are folded the same way whenever
  // either side is Japanese or Korean, so the score cannot depend on argument
  // order.
  const folds = {
    japanese: hasKana(rawA) || hasKana(rawB),
    korean: hasHangul(rawA) || hasHangul(rawB),
  };
  const unitsA = pinyinUnits(normalizePhoneticText(rawA, folds));
  const unitsB = pinyinUnits(normalizePhoneticText(rawB, folds));
  if (unitsA.length === 0 || unitsB.length === 0) return 0;
  const formsA = pinyinForms(unitsA);
  const formsB = pinyinForms(unitsB);

  let best = 0;
  for (const formA of formsA) {
    for (const formB of formsB) {
      const concatA = formA.join('');
      const concatB = formB.join('');
      const concatScore = levenshteinSimilarity(concatA, concatB);
      const tokenScore = unitJaccard(formA, formB);
      const score = Math.max(concatScore, tokenScore);
      if (score > best) best = score;
      if (best === 1) return 1;
    }
  }
  return best;
}

// ─── Organisation similarity ────────────────────────────────────

/**
 * CJK legal-form phrases removed before comparing organisations.
 *
 * Longest first so `股份有限公司` disappears before the trailing `公司` rule
 * can leave `股份有限` behind. Both Traditional and Simplified spellings are
 * listed because the strip runs before the script fold, and Korean forms are
 * included for the same reason.
 */
const LEGAL_FORM_SUFFIXES: readonly string[] = [
  '股份有限公司',
  '有限责任公司',
  '集团有限公司',
  '有限責任公司',
  '集團有限公司',
  '株式会社',
  '有限会社',
  '株式會社',
  '有限會社',
  '주식회사',
  '유한회사',
  '有限公司',
  '公司',
  '集团',
  '集團',
];

/** Legal forms that precede the brand name (`株式会社トヨタ`). */
const LEGAL_FORM_PREFIXES: readonly string[] = ['株式会社', '株式會社', '주식회사'];

/** Separators skipped while matching a CJK legal-form phrase. */
const LEGAL_FORM_SEPARATOR = /[\s.,()（）·\-]/;

/** Latin legal-form tokens stripped from either edge of a name. */
const LATIN_LEGAL_FORMS: ReadonlySet<string> = new Set([
  'corp',
  'corporation',
  'inc',
  'incorporated',
  'ltd',
  'limited',
  'llc',
  'llp',
  'co',
  'company',
  'gmbh',
  'plc',
  'sa',
  'srl',
  'bv',
  'pte',
  'pty',
]);

/**
 * Remove `phrase` from the end of `text`, ignoring separators between its
 * characters. Returns `undefined` when the phrase does not match or removing
 * it would leave no word character behind.
 */
function removeTrailingPhrase(text: string, phrase: string): string | undefined {
  let i = text.length - 1;
  let p = phrase.length - 1;
  while (i >= 0 && p >= 0) {
    const ch = text[i]!;
    if (LEGAL_FORM_SEPARATOR.test(ch)) {
      i--;
      continue;
    }
    if (ch !== phrase[p]) return undefined;
    i--;
    p--;
  }
  if (p >= 0) return undefined;
  const rest = text.slice(0, i + 1);
  return /\p{L}|\p{N}/u.test(rest) ? rest : undefined;
}

/** Mirror of {@link removeTrailingPhrase} for a leading phrase. */
function removeLeadingPhrase(text: string, phrase: string): string | undefined {
  let i = 0;
  let p = 0;
  while (i < text.length && p < phrase.length) {
    const ch = text[i]!;
    if (LEGAL_FORM_SEPARATOR.test(ch)) {
      i++;
      continue;
    }
    if (ch !== phrase[p]) return undefined;
    i++;
    p++;
  }
  if (p < phrase.length) return undefined;
  const rest = text.slice(i);
  return /\p{L}|\p{N}/u.test(rest) ? rest : undefined;
}

/**
 * Strip legal-form phrases and Latin company suffixes from an organisation
 * name, leaving the brand core.
 */
function stripLegalForm(raw: string): string {
  let text = raw.trim();
  for (const suffix of LEGAL_FORM_SUFFIXES) {
    const stripped = removeTrailingPhrase(text, suffix);
    if (stripped !== undefined) {
      text = stripped;
      break;
    }
  }
  for (const prefix of LEGAL_FORM_PREFIXES) {
    const stripped = removeLeadingPhrase(text, prefix);
    if (stripped !== undefined) {
      text = stripped;
      break;
    }
  }
  const words = text.split(/[\s.,()（）·\-]+/).filter((word) => word !== '');
  while (words.length > 1 && LATIN_LEGAL_FORMS.has(words[words.length - 1]!.toLowerCase())) {
    words.pop();
  }
  while (words.length > 1 && LATIN_LEGAL_FORMS.has(words[0]!.toLowerCase())) {
    words.shift();
  }
  return words.join(' ');
}

/** One phonetic form of an organisation: concatenated key and unit boundaries. */
interface OrganizationKey {
  readonly concat: string;
  readonly units: readonly string[];
  readonly boundaries: ReadonlySet<number>;
}

/**
 * Build the bounded phonetic forms of an organisation name.
 *
 * Legal forms are stripped first so `联信信息` and
 * `广州联信信息有限责任公司` compare brand cores rather than suffixes, then the
 * same transliteration as {@link cjkPinyinSimilarity} turns Hanzi, kana and
 * Hangul into pinyin/romaji keys.
 */
function organizationKeys(
  raw: string,
  folds: { readonly japanese: boolean; readonly korean: boolean },
): OrganizationKey[] {
  const units = pinyinUnits(normalizePhoneticText(stripLegalForm(raw), folds));
  if (units.length === 0) return [];
  return pinyinForms(units).map((form) => {
    let concat = '';
    const boundaries = new Set<number>([0]);
    for (const unit of form) {
      concat += unit;
      boundaries.add(concat.length);
    }
    return { concat, units: form, boundaries };
  });
}

/** Minimum units an abbreviation must keep before containment counts. */
const ABBREVIATION_MIN_UNITS = 2;

/**
 * Whether `short` is a trailing abbreviation of `long` at unit boundaries.
 *
 * Only a suffix counts. A prefix match (`北京儿童医院` inside
 * `北京儿童医院顺义妇儿医院`) is a branch or affiliated hospital, not an
 * abbreviation of the shorter name: the trailing organisation head marks a
 * separate entity. Matching the suffix still accepts the real abbreviations
 * (`联信信息` for `广州联信信息`), and restricting to unit boundaries stops a
 * substring starting inside a syllable (`keji` in `huakejidi`) from matching.
 */
function isContainedAtBoundary(short: OrganizationKey, long: OrganizationKey): boolean {
  if (short.units.length < ABBREVIATION_MIN_UNITS || short.concat.length > long.concat.length) {
    return false;
  }
  const at = long.concat.length - short.concat.length;
  if (!long.concat.endsWith(short.concat)) return false;
  return long.boundaries.has(at);
}

/** Chinese list separators that divide parallel registered names. */
const CJK_LIST_SEPARATOR = /[、,，;；]/u;

/** Whether a component contains Hanzi (the only script list-splitting applies to). */
const HAS_HANZI = /[\u4e00-\u9fff]/u;

/** Split one raw alias list into trimmed non-empty names. */
function splitAliasList(text: string): string[] {
  const pieces = HAS_HANZI.test(text) ? text.split(CJK_LIST_SEPARATOR) : [text];
  return pieces.map((part) => part.trim()).filter((part) => part !== '');
}

/**
 * Strip a trailing campus or headquarters qualifier from a registered name.
 *
 * `北京协和医院东单院区` and `浙大一院总部一期` name a campus of, and are
 * registered under, the parent institution. A compass-direction qualifier
 * attached directly to the head (`中山大学附属第一医院东院`) is the same
 * pattern: the direction is a campus label, not part of the hospital body.
 * The qualifier sits after an institution head (`医院`, `院`, `中心`, …) and
 * is at most four characters before `院区`; the district/county branch rule
 * still wins for sibling names like `佛山市顺德区第一人民医院`.
 */
function parentInstitution(text: string): string | undefined {
  const campus = /^(.+?(?:医院|医学院|中心|大学|学院|院))[^医院]{1,4}院区$/u.exec(text);
  if (campus) return campus[1];
  const headquarters = /^(.+?(?:医院|医学院|中心|大学|学院|院))总部[一二三四]期$/u.exec(text);
  if (headquarters) return headquarters[1];
  // A compass direction immediately after the institution head names a campus
  // registered under that parent (`…医院东院` → `…医院`). The head set omits a
  // bare `院` on purpose: allowing it would let the regex consume the `院` of
  // `医院` and return a body truncated by one character (`…医`). A direction
  // inside the body (`东城医院`, `西城医院`) never matches because it is not
  // preceded by a head, and no registered institution in the corpus ends in a
  // compass direction as its own name.
  const directional = /^(.+?(?:医院|医学院|中心|大学|学院))[东南西北中]院$/u.exec(text);
  return directional?.[1];
}

/** Split parallel names (`A、B` and `A（B、C）`) into comparable components. */
/**
 * Replace each parenthesised group that contains a CJK character with a space,
 * passing the group's content to `onInner`. Linear scan; mirrors
 * `/[（(]([^）)]*[\u4e00-\u9fff][^）)]*)[）)]/g`.
 */
function replaceCjkParentheticals(raw: string, onInner: (inner: string) => void): string {
  const out: string[] = [];
  let i = 0;
  while (i < raw.length) {
    const ch = raw[i]!;
    if (ch === '(' || ch === '（') {
      let j = i + 1;
      while (j < raw.length && raw[j] !== ')' && raw[j] !== '）') j++;
      if (j < raw.length) {
        const inner = raw.slice(i + 1, j);
        if (/[\u4e00-\u9fff]/.test(inner)) {
          onInner(inner);
          out.push(' ');
          i = j + 1;
          continue;
        }
      }
    }
    out.push(ch);
    i++;
  }
  return out.join('');
}

function organizationComponents(raw: string): string[] {
  const components: string[] = [];
  let outer = raw;
  // Parenthetical alternatives are common in official Chinese registrations:
  // the main name and each listed alias are the same organisation, and the
  // alias often omits the affiliation prefix that defeated a whole-string
  // comparison. Non-CJK parentheses are left untouched so Latin names such as
  // `Acme (Holdings) Ltd` keep their existing tokenisation.
  outer = replaceCjkParentheticals(outer, (inner) => {
    for (const part of splitAliasList(inner)) components.push(part);
  });
  for (const part of splitAliasList(outer)) components.push(part);
  const expanded: string[] = [];
  for (const component of components) {
    expanded.push(component);
    const parent = parentInstitution(component);
    if (parent !== undefined) expanded.push(parent);
  }
  return expanded;
}

/** Normalise Chinese numerals used in ordinals (`第一` → `1`). */
function parseChineseNumber(text: string): string {
  if (/^\d+$/.test(text)) return String(Number(text));
  const digits: Record<string, number> = {
    零: 0,
    〇: 0,
    一: 1,
    二: 2,
    两: 2,
    三: 3,
    四: 4,
    五: 5,
    六: 6,
    七: 7,
    八: 8,
    九: 9,
  };
  let result = 0;
  let current = 0;
  for (const ch of text) {
    const digit = digits[ch];
    if (digit !== undefined) {
      current = digit;
      continue;
    }
    const unit = ch === '十' ? 10 : ch === '百' ? 100 : 1000;
    result += (current === 0 ? 1 : current) * unit;
    current = 0;
  }
  return String(result + current);
}

/** Distinct numeric markers that identify an organisation's ordinal or code. */
function numericMarkers(raw: string): string[] {
  const markers = new Set<string>();
  for (const match of raw.matchAll(/\d+/g)) markers.add(match[0]);
  for (const match of raw.matchAll(/第\s*([0-9零〇一二三四五六七八九十百千两]+)/g)) {
    markers.add(`#${parseChineseNumber(match[1]!)}`);
  }
  return [...markers];
}

/**
 * Whether two names disagree on an ordinal or numeric identifier.
 *
 * `第一附属医院` and `第二附属医院` share almost every syllable, and pinyin
 * folds `一` onto `医`, so character similarity stayed above 0.9 and two
 * different hospitals matched. A differing number is a contradiction, not a
 * near miss: the similarity is capped below the weak threshold. A marker that
 * only one side carries is not a contradiction — short aliases routinely omit
 * it.
 */
function hasNumericConflict(a: readonly string[], b: readonly string[]): boolean {
  if (a.length === 0 || b.length === 0) return false;
  const setB = new Set(b);
  return !a.some((marker) => setB.has(marker));
}

/** Folded letters and digits of a name, for equality after removing a phrase. */
function compactFold(text: string): string {
  const folded = traditionalToSimplified(text.toLowerCase());
  return Array.from(folded)
    .filter((ch) => /[\p{L}\p{N}]/u.test(ch))
    .join('');
}

/**
 * Whether one name is the other with an ordinal inserted (`附属医院` vs
 * `第二附属医院`, `人民医院` vs `第二人民医院`).
 *
 * Two sibling hospitals differ only by that ordinal, and the shorter alias
 * omits it, so a one-sided marker cannot be treated as harmless in general.
 * When deleting the ordinal yields the other name exactly, the names denote
 * two different institutions and the similarity is capped. Real aliases that
 * happen to omit an ordinal (`北大医院` for `北京大学第一医院`) do not
 * collapse to equality and are unaffected.
 */
function hasOrdinalInsertionConflict(a: string, b: string): boolean {
  const stripOrdinal = (text: string): string =>
    compactFold(text.replace(/第\s*[0-9零〇一二三四五六七八九十百千两]+/g, '').replace(/\d+/g, ''));
  const foldedA = compactFold(a);
  const foldedB = compactFold(b);
  if (foldedA === foldedB) return false;
  return stripOrdinal(a) === foldedB || stripOrdinal(b) === foldedA;
}

/** Cap applied when two organisations disagree on an ordinal or code. */
const NUMERIC_CONFLICT_CAP = 0.3;

/** Common Chinese organisation heads whose preceding characters name the body. */
const INSTITUTION_HEADS: readonly string[] = [
  '医院',
  '医科大学',
  '医学院',
  '研究院',
  '研究所',
  '委员会',
  '大学',
  '学院',
  '中心',
  '学校',
  '银行',
];

/** Cap applied when two same-head organisations differ in their distinctive tail. */
const HEAD_TAIL_CONFLICT_CAP = 0.4;

/** Minimum fraction of the shorter name covered by a shared trailing suffix. */
const SUFFIX_COVERAGE_MIN = 2 / 3;

/** Provincial-level region names used as optional prefixes in Chinese aliases. */
const REGION_PREFIXES: ReadonlySet<string> = new Set([
  '北京',
  '上海',
  '天津',
  '重庆',
  '河北',
  '山西',
  '辽宁',
  '吉林',
  '黑龙江',
  '江苏',
  '浙江',
  '安徽',
  '福建',
  '江西',
  '山东',
  '河南',
  '湖北',
  '湖南',
  '广东',
  '海南',
  '四川',
  '贵州',
  '云南',
  '陕西',
  '甘肃',
  '青海',
  '台湾',
  '内蒙古',
  '广西',
  '西藏',
  '宁夏',
  '新疆',
  '香港',
  '澳门',
]);

/** Prefecture-level city -> province, for city-prefixed hospital aliases (`武汉协和医院`). */
const CITY_PREFIXES: ReadonlyMap<string, string> = new Map([
  ['石家庄', '河北'],
  ['唐山', '河北'],
  ['保定', '河北'],
  ['邯郸', '河北'],
  ['沧州', '河北'],
  ['廊坊', '河北'],
  ['太原', '山西'],
  ['大同', '山西'],
  ['呼和浩特', '内蒙古'],
  ['包头', '内蒙古'],
  ['沈阳', '辽宁'],
  ['大连', '辽宁'],
  ['鞍山', '辽宁'],
  ['锦州', '辽宁'],
  ['长春', '吉林'],
  ['哈尔滨', '黑龙江'],
  ['齐齐哈尔', '黑龙江'],
  ['大庆', '黑龙江'],
  ['南京', '江苏'],
  ['苏州', '江苏'],
  ['无锡', '江苏'],
  ['常州', '江苏'],
  ['徐州', '江苏'],
  ['南通', '江苏'],
  ['扬州', '江苏'],
  ['镇江', '江苏'],
  ['杭州', '浙江'],
  ['宁波', '浙江'],
  ['温州', '浙江'],
  ['嘉兴', '浙江'],
  ['绍兴', '浙江'],
  ['金华', '浙江'],
  ['台州', '浙江'],
  ['合肥', '安徽'],
  ['芜湖', '安徽'],
  ['蚌埠', '安徽'],
  ['福州', '福建'],
  ['厦门', '福建'],
  ['泉州', '福建'],
  ['漳州', '福建'],
  ['南昌', '江西'],
  ['赣州', '江西'],
  ['济南', '山东'],
  ['青岛', '山东'],
  ['烟台', '山东'],
  ['潍坊', '山东'],
  ['临沂', '山东'],
  ['济宁', '山东'],
  ['郑州', '河南'],
  ['洛阳', '河南'],
  ['开封', '河南'],
  ['新乡', '河南'],
  ['南阳', '河南'],
  ['武汉', '湖北'],
  ['宜昌', '湖北'],
  ['襄阳', '湖北'],
  ['荆州', '湖北'],
  ['长沙', '湖南'],
  ['株洲', '湖南'],
  ['湘潭', '湖南'],
  ['衡阳', '湖南'],
  ['广州', '广东'],
  ['深圳', '广东'],
  ['珠海', '广东'],
  ['汕头', '广东'],
  ['佛山', '广东'],
  ['东莞', '广东'],
  ['中山', '广东'],
  ['惠州', '广东'],
  ['湛江', '广东'],
  ['江门', '广东'],
  ['南宁', '广西'],
  ['柳州', '广西'],
  ['桂林', '广西'],
  ['海口', '海南'],
  ['三亚', '海南'],
  ['成都', '四川'],
  ['绵阳', '四川'],
  ['泸州', '四川'],
  ['南充', '四川'],
  ['宜宾', '四川'],
  ['贵阳', '贵州'],
  ['遵义', '贵州'],
  ['昆明', '云南'],
  ['拉萨', '西藏'],
  ['西安', '陕西'],
  ['咸阳', '陕西'],
  ['宝鸡', '陕西'],
  ['兰州', '甘肃'],
  ['西宁', '青海'],
  ['银川', '宁夏'],
  ['乌鲁木齐', '新疆'],
]);

/**
 * Broad region words embedded in university names and the provincial regions
 * each covers (`华中` → 河南/湖北/湖南, `华东` → 上海/江苏/…). A university
 * prefix carrying one of these words names its broad region. When the short
 * name's province is outside that coverage, the shared hospital body belongs
 * to two different institutions; a province inside the coverage stays
 * location-neutral and may still be an alias (`华北` covers 北京). Keeping the
 * mapping explicit and auditable avoids a "second region anywhere" rule that
 * would break genuine branch hospitals such as
 * `晋江市医院（上海市第六人民医院福建医院）`.
 */
const MACRO_REGION_PROVINCES: ReadonlyMap<string, ReadonlySet<string>> = new Map([
  ['东北', new Set(['辽宁', '吉林', '黑龙江'])],
  ['华北', new Set(['北京', '天津', '河北', '山西', '内蒙古'])],
  ['华东', new Set(['上海', '江苏', '浙江', '安徽', '福建', '江西', '山东', '台湾'])],
  ['华中', new Set(['河南', '湖北', '湖南'])],
  ['华南', new Set(['广东', '广西', '海南', '香港', '澳门'])],
  ['西南', new Set(['四川', '贵州', '云南', '西藏', '重庆'])],
  ['西北', new Set(['陕西', '甘肃', '青海', '宁夏', '新疆'])],
  ['中南', new Set(['河南', '湖北', '湖南', '广东', '广西', '海南'])],
]);

/** Education affiliations that make a region prefix an optional qualifier. */
const AFFILIATION_MARKERS: readonly string[] = ['大学', '学院', '附属'];

/**
 * Blank out research-institute suffixes so their embedded `学院`/`大学` tokens
 * are not misread as education affiliations. `isAffiliationPrefix` already
 * excludes these from the region+affiliation alias rule; abbreviation detection
 * must agree. Without this, `广东省医学科学院` reads as the affiliation
 * `学院` with no body, letting `广东省177医院` match it at 1.0.
 */
function maskResearchInstitutes(text: string): string {
  return text.replace(/(科学院|研究院|研究所)/gu, (match) => '\u0000'.repeat(match.length));
}

/** Province/city core without the administrative suffix (`上海市` → `上海`). */
function regionCore(text: string): string {
  return text.replace(/(?:壮族自治区|回族自治区|维吾尔自治区|特别行政区|自治区|省|市)$/u, '');
}

/**
 * Province a Chinese region name belongs to, for region-prefixed aliases.
 *
 * A province-level name maps to itself; a listed prefecture-level city maps to
 * its province, so `武汉协和医院` is treated like `湖北协和医院` against
 * `华中科技大学同济医学院附属协和医院` — the same optional-prefix pattern the
 * province names already followed. Unknown names return `undefined` and fall
 * back to ordinary comparison.
 */
function regionProvince(name: string): string | undefined {
  const core = regionCore(name);
  if (REGION_PREFIXES.has(core)) return core;
  return CITY_PREFIXES.get(core);
}

function isAffiliationPrefix(remainder: string): boolean {
  // `中国医学科学院` ends in `学院` but is a research institute, not an
  // education affiliation; treating it as one made `北京肿瘤医院` match
  // `中国医学科学院肿瘤医院`.
  if (/(?:科学院|研究院|研究所)$/u.test(remainder)) return false;
  return AFFILIATION_MARKERS.some((marker) => remainder.endsWith(marker));
}

/** All letters and digits of the folded, legal-stripped name. */
function foldedWordChars(component: string): string[] {
  const folded = traditionalToSimplified(stripLegalForm(component).toLowerCase());
  return Array.from(folded).filter((ch) => /[\p{L}\p{N}]/u.test(ch));
}

/**
 * Character suffix match where only the prefix differs.
 *
 * The shared trailing part must cover at least two thirds of the shorter name
 * and at least three characters. A longer remainder that merely extends the
 * shorter remainder (`佛山市顺德区` extending `佛山市`) is a branch qualifier,
 * not a missing affiliation prefix, and is rejected; an abbreviation of the
 * prefix (`北京大学` extending `北大`) is accepted.
 */
const CJK_SCRIPT = /[\u3040-\u30ff\uac00-\ud7af\u4e00-\u9fff]/u;

function isSuffixDominant(short: string, long: string): boolean {
  if (!CJK_SCRIPT.test(short)) return false;
  if (short.length < 3) return false;
  let shared = 0;
  while (
    shared < short.length &&
    short[short.length - 1 - shared] === long[long.length - 1 - shared]
  ) {
    shared++;
  }
  if (shared < 3) return false;
  const shortRemainder = short.slice(0, short.length - shared);
  const longRemainder = long.slice(0, long.length - shared);
  // A provincial region prefix may carry an administrative suffix (`上海市`,
  // `浙江省`) that is a spelling variant of the bare region (`上海`, `浙江`).
  // It is not part of the distinctive body, so it must not dilute the suffix
  // coverage: `上海市胸科医院` must be judged like `上海胸科医院` (4/6, not
  // 4/7). Normalise only when the remainder is a recognised region core.
  const regionCoreRemainder = shortRemainder === '' ? '' : regionCore(shortRemainder);
  const coverageBase =
    regionProvince(shortRemainder) !== undefined &&
    regionCoreRemainder.length < shortRemainder.length
      ? short.length - (shortRemainder.length - regionCoreRemainder.length)
      : short.length;
  if (shared / coverageBase < SUFFIX_COVERAGE_MIN) return false;
  if (shortRemainder === '' || longRemainder === '') return true;
  // Adding or omitting a region before an affiliation is a real alias pattern
  // (`北京宣武医院` / `首都医科大学宣武医院`, `上海瑞金医院` /
  // `上海交通大学医学院附属瑞金医院`, and at city level `武汉协和医院` /
  // `华中科技大学同济医学院附属协和医院`); two different regions are not.
  // The empty-remainder case returned above, so the remainder is non-empty.
  const shortProvince = regionProvince(shortRemainder);
  if (shortProvince !== undefined && isAffiliationPrefix(longRemainder)) {
    // A university prefix can also name its own province/city explicitly
    // (`福建医科大学附属`, `广东药科大学`). When that named region differs
    // from the short name's region, the shared body belongs to two hospitals
    // in different cities, not one alias: `北京协和医院` is not
    // `福建医科大学附属协和医院`. "Two different regions are not" an alias.
    // Only explicit region names are checked — a province-free affiliation
    // (`首都医科大学`, `中山大学`) stays location-neutral.
    const longNamesDifferentRegion = [...REGION_PREFIXES].some(
      (region) => region !== shortProvince && longRemainder.includes(region),
    );
    // A broad region word in the university prefix carries location whenever
    // the short province falls outside its coverage. `华中科技大学` means
    // Wuhan, so a Beijing hospital is not 华中科技大学同济医学院附属协和医院.
    // A covered province (`湖北`/`河南` for 华中, `北京` for 华北) stays an alias.
    const longNamesDifferentMacroRegion = [...MACRO_REGION_PROVINCES].some(
      ([macro, provinces]) => longRemainder.includes(macro) && !provinces.has(shortProvince),
    );
    if (!longNamesDifferentRegion && !longNamesDifferentMacroRegion) return true;
  }
  // A remainder that extends the other is normally a hierarchical branch
  // qualifier. A single administrative region suffix is an orthographic
  // spelling variant instead (`上海市` is `上海`, `湖北省` is `湖北`) — the
  // same "one-character variant, not a branch" distinction the branch-conflict
  // rule makes — so it must not be rejected here. Without this, a plain
  // region+hospital name (`上海市肺科医院` / `上海肺科医院`) stalled at 0.8571
  // while the same variant carrying an ordinal or affiliation scored 1.0.
  // shortRemainder is always the shorter of the two (both subtract the same
  // shared suffix from names ordered by length), so it is the candidate base.
  if (
    (shortRemainder.startsWith(longRemainder) || longRemainder.startsWith(shortRemainder)) &&
    !isAdministrativeSuffixVariant(shortRemainder, longRemainder)
  ) {
    return false;
  }
  if (isSubsequence(Array.from(shortRemainder), Array.from(longRemainder))) return true;
  return false;
}

/**
 * Whether one remainder is the other plus only an administrative region
 * suffix (`上海` → `上海市`, `湖北` → `湖北省`).
 *
 * `regionCore` strips only provincial/administrative suffixes (省/市/自治区/
 * 特别行政区), never district names (区/县), and `REGION_PREFIXES` holds only
 * recognised regions. So a genuine branch remainder (`顺德区`, `浦东新区`) or
 * an unrecognised prefix (`甲市`) never qualifies — those stay branch
 * qualifiers, exactly as hasBranchQualifierConflict already decides.
 */
function isAdministrativeSuffixVariant(base: string, extended: string): boolean {
  // The caller passes the shorter remainder as `base` and has established
  // that `extended` starts with it.
  if (regionProvince(base) === undefined) return false;
  return regionCore(extended) === regionCore(base);
}

/** Characters that close an administrative subdivision inside a Chinese name. */
const ADMIN_SUBDIVISION_END = /[区县市旗镇乡]$/u;

/**
 * Whether one name inserts an administrative subdivision into the other
 * (`佛山市第一人民医院` vs `佛山市顺德区第一人民医院`).
 *
 * The two names share the trailing branch name and one city prefix extends the
 * other with a district or county. That is a sibling campus, not an alias, so
 * the shared syllables must not be read as moderate agreement.
 */
function hasBranchQualifierConflict(a: string, b: string): boolean {
  const charsA = foldedWordChars(a);
  const charsB = foldedWordChars(b);
  const [shorter, longer] = charsA.length <= charsB.length ? [charsA, charsB] : [charsB, charsA];
  let shared = 0;
  while (
    shared < shorter.length &&
    shorter[shorter.length - 1 - shared] === longer[longer.length - 1 - shared]
  ) {
    shared++;
  }
  if (shared < 3 || shared / shorter.length < SUFFIX_COVERAGE_MIN) return false;
  const shortRemainder = shorter.slice(0, shorter.length - shared).join('');
  const longRemainder = longer.slice(0, longer.length - shared).join('');
  if (shortRemainder === '' || longRemainder === '') return false;
  if (!longRemainder.startsWith(shortRemainder)) return false;
  const extra = longRemainder.slice(shortRemainder.length);
  // A one-character suffix (`上海` vs `上海市`) is an administrative spelling
  // variant, not a branch qualifier; a subdivision name is at least two
  // characters (`顺德区`, `临安区`).
  return extra.length >= 2 && ADMIN_SUBDIVISION_END.test(extra);
}

function cjkChars(text: string): string[] {
  const folded = traditionalToSimplified(text.toLowerCase());
  return Array.from(folded).filter((ch) => /[\u4e00-\u9fff]/u.test(ch));
}

function isSubsequence(short: readonly string[], long: readonly string[]): boolean {
  let i = 0;
  for (const ch of long) {
    if (i < short.length && short[i] === ch) i++;
  }
  return i === short.length;
}

/**
 * Whether two names share an organisation head (`医院`, `大学`, `中心`, …) but
 * differ in the two characters immediately before it.
 *
 * `上海交通大学医学院附属瑞金医院` and `...松江医院` share a long affiliation
 * prefix and the head; the only difference is the distinctive body. Bag
 * Jaccard stayed at 0.77 and matched two separate hospitals. The two
 * characters before the head are the body for the common `[region][affiliation]
 * [body][head]` pattern, so a mismatch is a contradiction. Abbreviations that
 * remove characters are recognised separately by {@link isAbbreviationOf},
 * which bypasses this cap only after checking ordinal, affiliation and body
 * consistency.
 */
function hasHeadTailConflict(a: string, b: string): boolean {
  const charsA = cjkChars(a);
  const charsB = cjkChars(b);
  const findHead = (chars: readonly string[]): string | undefined =>
    INSTITUTION_HEADS.find((head) => {
      const headChars = Array.from(head);
      if (chars.length <= headChars.length) return false;
      return headChars.every((ch, index) => chars[chars.length - headChars.length + index] === ch);
    });
  const headA = findHead(charsA);
  const headB = findHead(charsB);
  if (headA === undefined || headA !== headB) return false;
  const headLength = Array.from(headA).length;
  const coreA = charsA.slice(0, charsA.length - headLength);
  const coreB = charsB.slice(0, charsB.length - headLength);
  if (coreA.length < 2 || coreB.length < 2) return false;
  return coreA.slice(-2).join('') !== coreB.slice(-2).join('');
}

/** Characters that close an institution head. */
const INSTITUTION_HEAD_SUFFIX = /(?:医院|学院|大学|中心|研究所|研究院|委员会|学校|银行|院)$/u;

/** Chinese numerals that can appear in an abbreviated ordinal. */
const CHINESE_NUMERAL_CHARS = '零〇一二两三四五六七八九十百千';

/** `第<Chinese numeral>` markers in a full institution name. */
const CHINESE_ORDINAL_PATTERN = new RegExp(`第\\s*([${CHINESE_NUMERAL_CHARS}]+)`, 'gu');

/** Bare numerals next to an institution head or at a short name's end. */
const CHINESE_NUMERAL_PATTERN = new RegExp(`([${CHINESE_NUMERAL_CHARS}]+)(?=医?院|附|$)`, 'gu');

/** Affiliation tokens that mark a university/college hospital name. */
const AFFILIATION_TOKENS: readonly string[] = ['医科大学', '医学院', '大学', '学院', '医科'];

/** Generic characters an ordinal-only abbreviation may omit. */
const ORDINAL_SKIP_FILLER: ReadonlySet<string> = new Set([
  '市',
  '省',
  '区',
  '县',
  '第',
  '附',
  '属',
  '人',
  '民',
  '医',
  '院',
  '学',
  '大',
  '临',
  '床',
  '中',
  '西',
  '科',
]);

/** Greedy alignment of `short` inside `long`: matched indices and skipped chars. */
interface ShortAlignment {
  readonly positions: readonly number[];
  readonly skipped: readonly string[];
}

function alignShortInLong(short: readonly string[], long: readonly string[]): ShortAlignment {
  const positions: number[] = [];
  const skipped: string[] = [];
  let position = 0;
  for (let index = 0; index < long.length; index++) {
    const ch = long[index]!;
    if (position < short.length && short[position] === ch) {
      positions.push(index);
      position++;
    } else {
      skipped.push(ch);
    }
  }
  return { positions, skipped };
}

/** Generic characters in a hospital body that do not identify it. */
const BODY_FILLER: ReadonlySet<string> = new Set([
  '附',
  '属',
  '人',
  '民',
  '临',
  '床',
  '医',
  '学',
  '中',
  '西',
  '结',
  '合',
  '第',
]);

/** Ordinal values carried by a name, from `第N` or a bare abbreviated numeral. */
function chineseOrdinalValues(text: string): string[] {
  const folded = traditionalToSimplified(text.toLowerCase());
  const values = new Set<string>();
  for (const match of folded.matchAll(CHINESE_ORDINAL_PATTERN)) {
    values.add(parseChineseNumber(match[1]!));
  }
  for (const match of folded.matchAll(CHINESE_NUMERAL_PATTERN)) {
    values.add(parseChineseNumber(match[1]!));
  }
  return [...values];
}

/**
 * First distinctive character of the body after the last university affiliation.
 *
 * `北京大学肿瘤医院` has body `肿瘤`; `复旦大学附属肿瘤医院` has body
 * `肿瘤` after the `附属` marker. Comparing that first character stops
 * `北大医院` from matching every Peking University hospital whose body it
 * never mentions, while still accepting `复旦肿瘤医院` and inserted modifiers
 * such as `阜外心血管病医院` / `阜外医院`.
 */
function institutionBody(long: string): string | undefined {
  // Research institutes (`医学科学院`) are not education affiliations; their
  // embedded `学院` must not be treated as an affiliation boundary, otherwise
  // the body is empty and every same-region hospital passes as an abbreviation.
  const affiliationView = maskResearchInstitutes(long);
  let end = -1;
  for (const token of AFFILIATION_TOKENS) {
    const index = affiliationView.lastIndexOf(token);
    if (index >= 0) end = Math.max(end, index + token.length);
  }
  if (end < 0) return undefined;
  const rest = long
    .slice(end)
    .replace(/^附属/u, '')
    .replace(/(?:医院|中心|院)$/u, '');
  if (rest === '') return undefined;
  return Array.from(rest)
    .filter((ch) => !BODY_FILLER.has(ch))
    .join('');
}

/** Whether a short form names only a region plus an institution head. */
function isRegionOnly(short: string): boolean {
  return regionProvince(short.replace(INSTITUTION_HEAD_SUFFIX, '')) !== undefined;
}

/**
 * Whether `short` is a conventional abbreviation of `long`.
 *
 * Accepts only an ordered character subsequence that keeps the first and last
 * characters, is not a contiguous prefix/substring (the branch rule already
 * owns those), and either abbreviates a university-affiliated name or keeps
 * the long form's ordinal. A bare abbreviation of a region (`北京医院`) is
 * not an abbreviation of every Beijing hospital, a mismatched ordinal is a
 * different institution, and a body the short form never names rejects the
 * match.
 */
function isAbbreviationOf(a: string, b: string): boolean {
  const charsA = cjkChars(a);
  const charsB = cjkChars(b);
  if (charsA.length < 3 || charsB.length < 3) return false;
  const aIsShort = charsA.length <= charsB.length;
  const shortChars = aIsShort ? charsA : charsB;
  const longChars = aIsShort ? charsB : charsA;
  if (shortChars.length === longChars.length) return false;
  const shortText = traditionalToSimplified((aIsShort ? a : b).toLowerCase());
  const longText = traditionalToSimplified((aIsShort ? b : a).toLowerCase());
  if (shortChars[0] !== longChars[0]) return false;
  if (shortChars[shortChars.length - 1] !== longChars[longChars.length - 1]) {
    // A short alias may drop the institution head while keeping the body tail:
    // `复旦肿瘤` / `北大肿瘤` are the same abbreviations as the accepted
    // `复旦肿瘤医院` / `北大肿瘤医院`, with only the trailing `医院` omitted.
    // Accept only when the dropped suffix is a known institution head and the
    // short name's last character is the distinctive body's last character —
    // a generic body (`人民医院`) is all filler and is still refused by the
    // body guard below.
    const bodyWithoutHead = cjkChars(longText.replace(INSTITUTION_HEAD_SUFFIX, ''));
    if (
      bodyWithoutHead.length === longChars.length ||
      bodyWithoutHead.length === 0 ||
      shortChars[shortChars.length - 1] !== bodyWithoutHead[bodyWithoutHead.length - 1]
    ) {
      return false;
    }
  }
  const shortHanzi = shortChars.join('');
  if (longChars.join('').includes(shortHanzi)) return false;
  if (!isSubsequence(shortChars, longChars)) return false;
  const alignment = alignShortInLong(shortChars, longChars);
  // An institution abbreviation keeps its leading character close to the
  // second: `浙大二院` skips only the province name, not a modifier such as
  // `浙江中医药大学`.
  if (alignment.positions[1]! - alignment.positions[0]! > 3) return false;
  if (isRegionOnly(shortText)) return false;
  const shortOrdinals = chineseOrdinalValues(shortText);
  const longOrdinals = chineseOrdinalValues(longText);
  if (
    (shortOrdinals.length > 0 || longOrdinals.length > 0) &&
    !shortOrdinals.some((value) => longOrdinals.includes(value))
  ) {
    return false;
  }
  const affiliationView = maskResearchInstitutes(longText);
  const hasAffiliation = AFFILIATION_TOKENS.some((token) => affiliationView.includes(token));
  const ordinalMatched = shortOrdinals.some((value) => longOrdinals.includes(value));
  if (!hasAffiliation) {
    if (!ordinalMatched) return false;
    // Without a university affiliation to omit, the only characters an
    // ordinal abbreviation may drop are administrative and institution
    // fillers (`上海六院` omits `市`, `第`, `人民`, `医`).
    if (alignment.skipped.some((ch) => !ORDINAL_SKIP_FILLER.has(ch))) {
      return false;
    }
  } else {
    const longBody = institutionBody(longText);
    if (longBody !== undefined) {
      if (longBody === '') return false;
      const shortBody = institutionBody(shortText);
      if (shortBody !== undefined) {
        if (shortBody !== longBody) return false;
      } else if (!shortHanzi.includes(longBody[0]!)) {
        return false;
      }
    }
  }
  return true;
}

/**
 * Organisation similarity that bridges scripts, abbreviations and legal forms.
 *
 * `cjk_pinyin` is designed for names: it rewards edit distance on the whole
 * romanised key, which dilutes a long organisation against its short brand
 * (`上海凌云科技股份有限公司` vs `Shanghai Lingyun Keji` scored 0.53) and gives
 * two different companies sharing a city and prefix a moderate score. Legal
 * forms and script variants hide the actual identity — the brand core.
 *
 * This scorer strips common Chinese/Japanese/Korean and Latin legal forms,
 * romanises with the same tables as `cjk_pinyin`, splits parallel names
 * (`A、B`, `A,B`, `A；B`) and Hanzi parenthetical aliases, adds the parent
 * institution for a campus qualifier (`…东单院区`, `…总部一期`), and then:
 * - returns 1 when the brand-core keys are equal across scripts or spellings;
 * - returns 1 for a trailing abbreviation at unit boundaries (`联信信息` inside
 *   `广州联信信息`), for a region or education-affiliation prefix around a
 *   shared hospital brand (`北京宣武医院` / `首都医科大学宣武医院`), for a
 *   prefecture-city prefix around the same brand (`武汉协和医院` /
 *   `华中科技大学同济医学院附属协和医院`, city mapped to its province), and
 *   for a conventional abbreviation of a university or ordinal hospital name
 *   (`浙大一院`, `南京鼓楼医院`, `上海六院`);
 * - caps similarity when numbers/ordinals conflict, when two same-head
 *   organisations differ in their distinctive body, or when one name inserts a
 *   district/county branch (`佛山市顺德区第一人民医院` vs `佛山市第一人民医院`);
 * - otherwise returns multiset Jaccard over phonetic units, so a shared subset
 *   of syllables is not enough (`西安盛世建材` vs `西安盛世电子` scores 0.5).
 *
 * Like `cjk_pinyin`, the script context is symmetric: if either side carries
 * kana or Hangul, both sides are folded into the same canonical Latin spelling.
 */
export function cjkOrganizationSimilarity(a: unknown, b: unknown): number {
  if (a === null || a === undefined || b === null || b === undefined) return 0;
  // eslint-disable-next-line @typescript-eslint/no-base-to-string -- scorer contract accepts arbitrary field values
  const textA = String(a);
  // eslint-disable-next-line @typescript-eslint/no-base-to-string -- scorer contract accepts arbitrary field values
  const textB = String(b);
  // Identical non-empty values agree before trimming: the scorer contract
  // returns 1 for equal strings even when they consist only of whitespace.
  if (textA !== '' && textA === textB) return 1;
  const rawA = textA.trim();
  const rawB = textB.trim();
  if (rawA === '' || rawB === '') return 0;
  if (rawA === rawB) return 1;

  const folds = {
    japanese: hasKana(rawA) || hasKana(rawB),
    korean: hasHangul(rawA) || hasHangul(rawB),
  };
  const componentsA = organizationComponents(rawA);
  const componentsB = organizationComponents(rawB);
  // A contradicting code or ordinal on the full registered name cannot be
  // overruled by comparing a parenthetical alias component that omitted it
  // (`…第四人民医院（…西樵人民医院）` vs `…第三人民医院`).
  const rawNumericConflict = hasNumericConflict(numericMarkers(rawA), numericMarkers(rawB));
  let best = 0;
  for (const componentA of componentsA) {
    for (const componentB of componentsB) {
      const numericA = numericMarkers(componentA);
      const numericB = numericMarkers(componentB);
      const keysA = organizationKeys(componentA, folds);
      const keysB = organizationKeys(componentB, folds);
      if (keysA.length === 0 || keysB.length === 0) continue;
      const numericConflict = hasNumericConflict(numericA, numericB);
      const ordinalConflict = hasOrdinalInsertionConflict(componentA, componentB);
      const headTailConflict = hasHeadTailConflict(componentA, componentB);
      const branchConflict = hasBranchQualifierConflict(componentA, componentB);
      const hardConflict = numericConflict || ordinalConflict;
      if (!hardConflict) {
        const charsA = foldedWordChars(componentA);
        const charsB = foldedWordChars(componentB);
        const [shorter, longer] =
          charsA.length <= charsB.length ? [charsA, charsB] : [charsB, charsA];
        const shortKey = shorter.join('');
        const longKey = longer.join('');
        if (isSuffixDominant(shortKey, longKey) && !headTailConflict) {
          return 1;
        }
        if (!rawNumericConflict && !branchConflict && isAbbreviationOf(componentA, componentB)) {
          return 1;
        }
      }
      const conflictCap =
        hardConflict || rawNumericConflict
          ? NUMERIC_CONFLICT_CAP
          : headTailConflict || branchConflict
            ? HEAD_TAIL_CONFLICT_CAP
            : 1;
      for (const keyA of keysA) {
        for (const keyB of keysB) {
          // A matching key cannot overrule a conflicting ordinal or code
          // (`人民医院` vs `第二人民医院` share a suffix).
          if (!hardConflict) {
            if (keyA.concat === keyB.concat) return 1;
            if (isContainedAtBoundary(keyA, keyB) || isContainedAtBoundary(keyB, keyA)) {
              return 1;
            }
          }
          const baseScore = multisetJaccard(keyA.units, keyB.units);
          const score = Math.min(conflictCap, baseScore);
          if (score > best) best = score;
        }
      }
    }
  }
  return best;
}
