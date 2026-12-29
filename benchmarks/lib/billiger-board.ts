// Billiger.de Products board loader (bilingual German/English entity matching
// benchmark, arXiv:2609.37713, v1.1).
//
// The benchmark publishes its test split as gzipped JSON lines, one labelled
// pair per line with both offers inline: `id_left`/`brand_left`/`name_left`/
// `desc_left`/`price_left`/`product_id_left` and the `_right` mirror, plus
// `pair_id`, `label` and `is_hard_negative`. The two-round and per-pair arms
// want two offer tables and a pair list, so this module splits the rows into
// unique left offers, unique right offers and the labelled pairs keyed by the
// offer ids. `name` becomes `title` and `desc` becomes `description`, the
// field names the WDC boards already use, so the arms read the board without
// a per-dataset field map.
import { gunzipSync } from 'node:zlib';

/** One labelled row of a Billiger.de split file. */
export interface BilligerRow {
  readonly id_left?: number | string;
  readonly brand_left?: string | null;
  readonly name_left?: string | null;
  readonly desc_left?: string | null;
  readonly price_left?: number | string | null;
  readonly id_right?: number | string;
  readonly brand_right?: string | null;
  readonly name_right?: string | null;
  readonly desc_right?: string | null;
  readonly price_right?: number | string | null;
  readonly pair_id?: number | string;
  readonly label?: number | boolean;
}

export interface BilligerBoard {
  readonly left: Record<string, string>[];
  readonly right: Record<string, string>[];
  readonly pairs: { leftId: string; rightId: string; positive: boolean }[];
}

function offerRecord(
  id: number | string,
  brand: string | null | undefined,
  name: string | null | undefined,
  desc: string | null | undefined,
): Record<string, string> {
  const record: Record<string, string> = { id: String(id) };
  if (typeof brand === 'string' && brand.trim().length > 0) record.brand = brand.trim();
  if (typeof name === 'string' && name.trim().length > 0) record.title = name.trim();
  if (typeof desc === 'string' && desc.trim().length > 0) record.description = desc.trim();
  return record;
}

/** Parse a Billiger.de JSON-lines split into two offer tables and labelled pairs. */
export function parseBilligerPairs(text: string): BilligerBoard {
  const left: Record<string, string>[] = [];
  const right: Record<string, string>[] = [];
  const leftSeen = new Set<string>();
  const rightSeen = new Set<string>();
  const pairs: { leftId: string; rightId: string; positive: boolean }[] = [];
  let lineNumber = 0;
  for (const line of text.split('\n')) {
    lineNumber++;
    const trimmed = line.trim();
    if (trimmed.length === 0) continue;
    let row: BilligerRow;
    try {
      row = JSON.parse(trimmed) as BilligerRow;
    } catch (error) {
      throw new Error(
        `billiger board: line ${lineNumber} is not JSON (${error instanceof Error ? error.message : String(error)})`,
      );
    }
    if (row.id_left === undefined || row.id_right === undefined) {
      throw new Error(`billiger board: line ${lineNumber} has no offer ids`);
    }
    if (row.label === undefined) {
      throw new Error(`billiger board: line ${lineNumber} has no label`);
    }
    const leftId = String(row.id_left);
    const rightId = String(row.id_right);
    if (!leftSeen.has(leftId)) {
      leftSeen.add(leftId);
      left.push(offerRecord(row.id_left, row.brand_left, row.name_left, row.desc_left));
    }
    if (!rightSeen.has(rightId)) {
      rightSeen.add(rightId);
      right.push(offerRecord(row.id_right, row.brand_right, row.name_right, row.desc_right));
    }
    pairs.push({ leftId, rightId, positive: row.label === 1 || row.label === true });
  }
  if (pairs.length === 0) throw new Error('billiger board: the split has no labelled pairs');
  return { left, right, pairs };
}

/** Parse a gzipped Billiger.de split file. */
export function parseBilligerBoardGzip(compressed: Uint8Array): BilligerBoard {
  return parseBilligerPairs(gunzipSync(compressed).toString('utf8'));
}
