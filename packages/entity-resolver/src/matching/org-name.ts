/**
 * Organization-name comparison core.
 *
 * Company registries write the same firm with and without its legal form and
 * with or without a parenthetical gloss: `Wistron Corporation` and `Wistron`,
 * `China Merchants Holdings (International)` and `China Merchants Holdings`,
 * `UPM (company)` and `UPM Kymmene`. Character similarity is diluted by the
 * suffix, so a pair that differs only in legal form falls several levels while
 * the brand core is identical.
 *
 * The functions here strip that framing without touching the stored values:
 * comparisons read the core, while the original string stays available for
 * blocking tokens and for display/fusion.
 */
import { comparisonTokens } from './tokenize.js';

/**
 * Legal-form tokens stripped from the trailing edge of an organization name.
 *
 * The list covers the corporate forms found in registry data across the
 * common jurisdictions (US, UK, EU, Japan, Korea, SEA, India). Single-letter
 * or two-letter forms (`sa`, `ag`, `nv`, `kk`, `oy`, `ab`, `as`, `se`) are
 * only removed when they are the final token of a multi-token name, which is
 * how they appear in registry strings; a person surname written alone is
 * never touched because stripping stops at one remaining token.
 */
const LEGAL_FORM_TOKENS: ReadonlySet<string> = new Set([
  'inc',
  'incorporated',
  'corp',
  'corporation',
  'co',
  'company',
  'companies',
  'ltd',
  'limited',
  'llc',
  'llp',
  'plc',
  'holdings',
  'holding',
  'group',
  'gmbh',
  'ag',
  'nv',
  'sa',
  'sas',
  'sarl',
  'srl',
  'spa',
  'bv',
  'pte',
  'pty',
  'kk',
  'oy',
  'ab',
  'as',
  'se',
  'kg',
  'ug',
  'bhd',
  'sdn',
  'tbk',
  'pjsc',
  'pcl',
]);

/**
 * Regex source for detecting an organization-shaped corpus.
 *
 * `detectFields` looks for legal-form tokens in the values of a name column:
 * a column in which a meaningful share of entries carries one is an
 * organization list, not a person list. The trailing `\.?` accepts the dotted
 * abbreviations (`Inc.`, `Ltd.`, `Co.`).
 */
export const ORGANIZATION_LEGAL_FORM_PATTERN =
  /\b(?:inc|incorporated|corp|corporation|co|company|companies|ltd|limited|llc|llp|plc|holdings?|group|gmbh|ag|nv|sa|sas|sarl|srl|spa|bv|pte|pty|kk|oy|ab|as|se|kg|ug|bhd|sdn|tbk|pjsc|pcl)\b\.?/i;

/**
 * Strip parenthetical glosses and trailing legal-form tokens, then return the
 * comparison-token core of an organization name.
 *
 * Parentheses are removed before tokenization because `(International)` is
 * often an alias rather than part of the registered name. Tokenization then
 * applies the shared comparison rule (case folding, diacritics, CJK bigrams),
 * so the core compares consistently across scripts. Returns an empty string
 * only when the value has no letters or digits at all.
 */
function stripParentheticals(value: string): string {
  const out: string[] = [];
  let i = 0;
  while (i < value.length) {
    if (value[i] === '(') {
      const close = value.indexOf(')', i + 1);
      if (close < 0) {
        out.push(value.slice(i));
        break;
      }
      out.push(' ');
      i = close + 1;
      continue;
    }
    out.push(value[i]!);
    i++;
  }
  return out.join('');
}

export function organizationCore(value: string): string {
  const withoutGloss = stripParentheticals(value);
  const tokens = comparisonTokens(withoutGloss);
  while (tokens.length > 1 && LEGAL_FORM_TOKENS.has(tokens[tokens.length - 1]!)) {
    tokens.pop();
  }
  return tokens.join(' ');
}
