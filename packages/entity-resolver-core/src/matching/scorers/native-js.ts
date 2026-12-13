/**
 * Native JS scorers — zero dependency alternatives.
 *
 * Used when WASM module is not available (e.g., browser
 * environments without COOP/COEP headers, or Node without
 * WASM support). Provides competitive performance via
 * `fastest-levenshtein` npm package.
 */
import { distance as levenshteinDist } from 'fastest-levenshtein';

export function jsJaroWinkler(a: string, b: string): number {
  if (a === b) return 1;
  if (!a || !b) return 0;
  const al = a.toLowerCase(),
    bl = b.toLowerCase();

  // Jaro similarity
  const matchDist = Math.floor(Math.max(al.length, bl.length) / 2) - 1;
  const am = new Array(al.length).fill(false);
  const bm = new Array(bl.length).fill(false);
  let m = 0;
  for (let i = 0; i < al.length; i++) {
    const lo = Math.max(0, i - matchDist),
      hi = Math.min(bl.length - 1, i + matchDist);
    for (let j = lo; j <= hi; j++) {
      if (!bm[j] && al[i] === bl[j]) {
        am[i] = true;
        bm[j] = true;
        m++;
        break;
      }
    }
  }
  if (m === 0) return 0;
  let t = 0,
    k = 0;
  for (let i = 0; i < al.length; i++) {
    if (am[i]) {
      while (!bm[k]) k++;
      if (al[i] !== bl[k]) t++;
      k++;
    }
  }
  const sim = (m / al.length + m / bl.length + (m - t / 2) / m) / 3;

  // Winkler's prefix bonus only applies to already-similar pairs (Jaro-Winkler
  // uses a 0.7 boost threshold) and is capped so the result stays a valid
  // similarity in [0, 1]. The previous version measured the prefix as the
  // leading letter run of `a` alone and added it unclamped, which produced
  // scores above 1 and therefore distorted every threshold comparison.
  if (sim <= 0.7) return sim;
  let prefix = 0;
  const limit = Math.min(4, al.length, bl.length);
  while (prefix < limit && al[prefix] === bl[prefix]) prefix++;
  // Winkler's boost is proportional to the remaining distance, so the score
  // approaches but never reaches 1 for a non-identical pair.
  return sim + 0.1 * prefix * (1 - sim);
}

export function jsLevenshteinSimilarity(a: string, b: string): number {
  if (a === b) return 1;
  if (!a || !b) return 0;
  const maxLen = Math.max(a.length, b.length);
  if (maxLen === 0) return 1;
  return 1 - levenshteinDist(a, b) / maxLen;
}

export function jsDice(a: string, b: string): number {
  if (a === b) return 1;
  if (!a || !b) return 0;
  const al = a.toLowerCase(),
    bl = b.toLowerCase();
  const bg = (s: string) => {
    const r: string[] = [];
    for (let i = 0; i < s.length - 1; i++) r.push(s.slice(i, i + 2));
    return r;
  };
  const ba = bg(al),
    bb = bg(bl);
  const inter = ba.filter((x) => bb.includes(x)).length;
  return (2 * inter) / (ba.length + bb.length);
}
