/**
 * CSV loading for the benchmark suites.
 *
 * The Leipzig downloads are latin-1 encoded, contain embedded newlines inside
 * quoted fields, and use inconsistent quoting. pandas parses all three
 * correctly, so the harness delegates parsing rather than carrying its own
 * state machine that would silently disagree with the published rows.
 */
import { execSync } from 'node:child_process';

/**
 * Stdout buffer of the python CSV reader.
 *
 * WDC Block medium ships a 200,000-row table whose JSON form is well above
 * the 1 MB default and above the old 100 MB cap; a smaller buffer aborts the
 * spawn with ENOBUFS before a single row reaches the arm.
 */
export const CSV_MAX_BUFFER_BYTES = 1024 * 1024 * 1024;

/** Load a CSV file into an array of string-valued records. */
export function loadCsvViaPython(
  path: string,
  encoding: string,
  renames?: Record<string, string>,
): Array<Record<string, string>> {
  let code = `import pandas as pd,json; d=pd.read_csv('${path}',encoding='${encoding}',dtype=str).fillna('')`;
  if (renames) {
    for (const [k, v] of Object.entries(renames)) {
      code += `; d=d.rename(columns={'${k}':'${v}'})`;
    }
  }
  code += `; recs=[{k:str(v) for k,v in r.items()} for _,r in d.iterrows()]; print(json.dumps(recs))`;
  const output = execSync(`python3 -c "${code}"`, {
    encoding: 'utf-8',
    maxBuffer: CSV_MAX_BUFFER_BYTES,
  }).trim();
  return JSON.parse(output) as Array<Record<string, string>>;
}

/**
 * Give every record an id that survives the row order.
 *
 * The F1 search keys pairs by the dataset's own id when it has one (DBLP-ACM
 * publishes `id`), and by position otherwise. Assigning here once keeps both
 * the accuracy suite and the ablation suite scoring against the same keys.
 */
export function ensureIds(
  leftRecords: Array<Record<string, string>>,
  rightRecords: Array<Record<string, string>>,
): { leftIds: string[]; rightIds: string[] } {
  for (let i = 0; i < leftRecords.length; i++) {
    if (leftRecords[i]!.id === undefined) {
      leftRecords[i]!.id = String(i);
    }
  }
  for (let i = 0; i < rightRecords.length; i++) {
    if (rightRecords[i]!.id === undefined) {
      rightRecords[i]!.id = String(leftRecords.length + i);
    }
  }
  return {
    leftIds: leftRecords.map((r) => String(r.id ?? '')),
    rightIds: rightRecords.map((r) => String(r.id ?? '')),
  };
}
