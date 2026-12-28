/**
 * Integration tests for `NodeDuckDBBackend` against a real in-memory DuckDB.
 *
 * No mocks: the backend talks to `@duckdb/node-api` exactly as it does in
 * production, so the appender/CSV load paths and SQL semantics are covered for
 * real.
 */
import { describe, it, expect, afterEach } from 'vitest';
import {
  cjkOrganizationSimilarity,
  cjkPinyinSimilarity,
  cjkStrokeSimilarity,
  organizationEnsembleSimilarity,
} from '../../index.js';
import { NodeDuckDBBackend } from '../duckdb-backend.js';

async function* iterate(
  records: readonly Record<string, unknown>[],
): AsyncGenerator<Record<string, unknown>> {
  for (const record of records) yield record;
}

const backends: NodeDuckDBBackend[] = [];

function create(): NodeDuckDBBackend {
  const backend = new NodeDuckDBBackend(':memory:');
  backends.push(backend);
  return backend;
}

afterEach(async () => {
  for (const backend of backends.splice(0)) await backend.close();
});

describe('NodeDuckDBBackend', () => {
  it('creates the instance lazily on the first statement', async () => {
    const backend = create();
    // Constructor must not open a connection; the first query does.
    await expect(backend.query('SELECT 1 AS one')).resolves.toStrictEqual([{ one: 1 }]);
  });

  it('reuses one connection across statements', async () => {
    const backend = create();
    await backend.exec('CREATE TABLE reused (v INTEGER)');
    await backend.exec('INSERT INTO reused VALUES (1), (2)');
    const rows = await backend.query('SELECT COUNT(*) AS cnt FROM reused');
    expect(Number(rows[0]?.cnt)).toBe(2);
  });

  it('executes DDL through exec without returning rows', async () => {
    const backend = create();
    await expect(backend.exec('CREATE TABLE t (a INTEGER)')).resolves.toBeUndefined();
  });

  it('creates and fills a small table with a single INSERT batch', async () => {
    const backend = create();
    await backend.createTempTable(
      [
        { name: 'Alice', city: 'NYC' },
        { name: 'Bob', city: 'LA' },
      ],
      { name: 'people' },
    );
    expect(await backend.rowCount('people')).toBe(2);
    const rows = await backend.query('SELECT name FROM people ORDER BY name');
    expect(rows.map((r) => r.name)).toStrictEqual(['Alice', 'Bob']);
  });

  it('does nothing when asked to create a table with no records', async () => {
    const backend = create();
    await backend.createTempTable([], { name: 'empty_tbl' });
    // The table was never created, so counting it fails rather than returning 0.
    await expect(backend.rowCount('empty_tbl')).rejects.toThrow();
  });

  it('honours explicit columns and ignores extra fields', async () => {
    const backend = create();
    await backend.createTempTable([{ a: 1, b: 2 }], { name: 'cols', columns: ['a'] });
    const rows = await backend.query('SELECT * FROM cols');
    expect(rows).toStrictEqual([{ a: '1' }]);
  });

  it('serialises a nested value instead of writing [object Object]', async () => {
    const backend = create();
    await backend.createTempTable(
      [{ meta: { city: 'Oslo', id: 3 } }, { meta: { city: 'Bern', id: 4 } }],
      { name: 'nested' },
    );
    const rows = await backend.query('SELECT meta FROM nested ORDER BY meta');
    // Two different objects must stay two different strings; the default
    // stringification would collapse both into the same cell value.
    expect(rows.map((r) => r.meta)).toStrictEqual([
      '{"city":"Bern","id":4}',
      '{"city":"Oslo","id":3}',
    ]);
  });

  it('refuses a value that has no text form', async () => {
    const backend = create();
    // A symbol cannot be stringified. Writing `Symbol(x)` into the cell would
    // make every symbol look like a different value that no SQL predicate can
    // match; refusing names the caller's mistake where it happens.
    await expect(
      backend.createTempTable([{ v: Symbol('unrepresentable') }], { name: 'symbols' }),
    ).rejects.toThrow(TypeError);
  });

  it('writes missing and null values as empty strings, not as text', async () => {
    const backend = create();
    // `String(value ?? '')` is the documented contract, and asserting only the
    // row count does not test it: `String(undefined)` writes the four letters
    // "undefined" and every count still matches.
    await backend.createTempTable(
      [{ name: 'kept', city: null, extra: undefined }, { name: 'other' }],
      { name: 'sparse' },
    );
    const rows = await backend.query("SELECT name, city, extra FROM sparse WHERE name = 'kept'");
    expect(rows).toStrictEqual([{ name: 'kept', city: '', extra: '' }]);
    const missing = await backend.query("SELECT city, extra FROM sparse WHERE name = 'other'");
    expect(missing).toStrictEqual([{ city: '', extra: '' }]);

    const bulk = Array.from({ length: 10000 }, (_, i) => ({
      id: String(i),
      note: i === 0 ? undefined : i === 1 ? null : 'x',
    }));
    await backend.createTempTable(bulk, { name: 'sparse_bulk' });
    expect(await backend.rowCount('sparse_bulk')).toBe(10000);
    const filled = await backend.query("SELECT note FROM sparse_bulk WHERE id IN ('0','1','2')");
    expect(filled.map((r) => r.note).sort()).toStrictEqual(['', '', 'x']);
  });

  it('escapes single quotes in inserted values', async () => {
    const backend = create();
    await backend.createTempTable([{ name: "O'Brien" }], { name: 'quoted' });
    const rows = await backend.query('SELECT name FROM quoted');
    expect(rows[0]?.name).toBe("O'Brien");
  });

  it('keeps commas, quotes and newlines intact past the bulk threshold', async () => {
    const backend = create();
    const records = Array.from({ length: 10000 }, (_, i) => ({
      id: String(i),
      title: i === 0 ? 'Smith, Jones and "Co"\nsecond line' : `title ${String(i)}`,
    }));
    await backend.createTempTable(records, { name: 'bulk' });

    expect(await backend.rowCount('bulk')).toBe(10000);
    const rows = await backend.query("SELECT title FROM bulk WHERE id = '0'");
    expect(rows[0]?.title).toBe('Smith, Jones and "Co"\nsecond line');
    const distinct = await backend.query('SELECT COUNT(DISTINCT id) AS cnt FROM bulk');
    expect(Number(distinct[0]?.cnt)).toBe(10000);
  });

  it('types every column as text whatever the row count', async () => {
    const backend = create();
    // The loader used to switch to `read_csv_auto` above 10K records, which
    // inferred BIGINT for a column of digits. The same records then had one
    // type below the threshold and another above it, so a query that sorted
    // `__row_id` lexicographically was correct on one dataset size and wrong on
    // the next. Both sizes must return strings now.
    const small = [{ id: '7' }, { id: '10' }];
    const large = Array.from({ length: 12_000 }, (_, i) => ({ id: String(i) }));
    await backend.createTempTable(small, { name: 'small_types' });
    await backend.createTempTable(large, { name: 'large_types' });

    for (const table of ['small_types', 'large_types']) {
      const rows = await backend.query(`SELECT id FROM ${table} ORDER BY id LIMIT 1`);
      expect(typeof rows[0]?.id).toBe('string');
    }
    // Lexicographic order is now the same on both: "10" sorts before "7".
    const ordered = await backend.query('SELECT id FROM small_types ORDER BY id');
    expect(ordered.map((r) => r.id)).toStrictEqual(['10', '7']);
  });

  it('carries control characters and non-Latin text through unchanged', async () => {
    const backend = create();
    const values = [
      'tab\there',
      'line\nbreak',
      'quo"te',
      "apos'trophe",
      'back\\slash',
      '李雷',
      '🙂',
    ];
    await backend.createTempTable(
      values.map((v) => ({ v })),
      { name: 'oddities' },
    );
    const rows = await backend.query('SELECT v FROM oddities');
    const seen = rows.map((r) => String(r.v)).sort();
    expect(seen).toStrictEqual([...values].sort());
  });

  it('writes every record across several stream batches', async () => {
    const backend = create();
    // A full batch, then a remainder: the appender is opened and closed per
    // flush, so a short final batch is the case that loses rows if the last
    // flush is skipped.
    const records = Array.from({ length: 5001 }, (_, i) => ({ v: String(i) }));
    await backend.streamToTable(iterate(records), { name: 'multi_batch' });
    expect(await backend.rowCount('multi_batch')).toBe(5001);
    const rows = await backend.query('SELECT COUNT(DISTINCT v) AS cnt FROM multi_batch');
    expect(Number(rows[0]?.cnt)).toBe(5001);
  });

  it('streams records into a table using the first record for the schema', async () => {
    const backend = create();
    await backend.streamToTable(iterate([{ name: 'Alice' }, { name: 'Bob' }]), {
      name: 'streamed',
    });
    expect(await backend.rowCount('streamed')).toBe(2);
  });

  it('streams records that omit declared values', async () => {
    const backend = create();
    await backend.streamToTable(iterate([{ a: 1 }, { b: 2 }]), { name: 'ragged' }, 1);
    expect(await backend.rowCount('ragged')).toBe(2);
  });

  it('flushes every batch while streaming', async () => {
    const backend = create();
    const records = Array.from({ length: 5 }, (_, i) => ({ v: String(i) }));
    await backend.streamToTable(iterate(records), { name: 'batched' }, 2);
    expect(await backend.rowCount('batched')).toBe(5);
  });

  it('creates an empty table for an empty stream when columns are declared', async () => {
    const backend = create();
    await backend.streamToTable(iterate([]), { name: 'declared', columns: ['name'] });
    expect(await backend.rowCount('declared')).toBe(0);
  });

  it('leaves no table behind for an empty stream without columns', async () => {
    const backend = create();
    await backend.streamToTable(iterate([]), { name: 'nothing' });
    await expect(backend.rowCount('nothing')).rejects.toThrow();
  });

  it('drops a table and tolerates dropping it twice', async () => {
    const backend = create();
    await backend.createTempTable([{ a: 1 }], { name: 'droppable' });
    await backend.dropTempTable('droppable');
    await expect(backend.dropTempTable('droppable')).resolves.toBeUndefined();
    await expect(backend.rowCount('droppable')).rejects.toThrow();
  });

  it('registers the ensemble macros as SQL functions', async () => {
    const backend = create();
    await backend.createFunction('ensemble_similarity', () => 0);
    const rows = await backend.query("SELECT ensemble_similarity('ann lee', 'lee ann') AS score");
    expect(Number(rows[0]?.score)).toBeGreaterThan(0.9);
  });

  it('computes token-sort similarity independently of word order', async () => {
    const backend = create();
    await backend.createFunction('ensemble_similarity', () => 0);
    const rows = await backend.query(
      "SELECT token_sort_similarity('bob smith', 'smith bob') AS score",
    );
    expect(Number(rows[0]?.score)).toBeCloseTo(1, 5);
  });

  it('computes a normalised Damerau-Levenshtein similarity in [0, 1]', async () => {
    const backend = create();
    await backend.createFunction('ensemble_similarity', () => 0);
    const rows = await backend.query("SELECT dl_normalized_similarity('abcd', 'abce') AS score");
    expect(Number(rows[0]?.score)).toBeCloseTo(0.75, 5);
  });

  it('ignores unknown function names', async () => {
    const backend = create();
    await expect(backend.createFunction('some_other_fn', () => 0)).resolves.toBeUndefined();
    await expect(backend.query('SELECT some_other_fn(1) AS v')).rejects.toThrow();
  });

  it('registers cjk_pinyin as a scalar SQL function over multiple rows', async () => {
    const backend = create();
    await backend.createFunction('cjk_pinyin', cjkPinyinSimilarity);
    await backend.createTempTable(
      [
        { id: 'zhangwei', l: '张伟', r: 'Zhang Wei' },
        { id: 'zhangwei-homophone', l: '张玮', r: '张伟' },
        { id: 'lina', l: '李娜', r: '张伟' },
        { id: 'empty', l: '', r: '张伟' },
      ],
      { name: 'pinyin_pairs' },
    );
    const rows = await backend.query('SELECT id, cjk_pinyin(l, r) AS score FROM pinyin_pairs');
    const byId = new Map(rows.map((row) => [String(row.id), row.score]));
    expect(Number(byId.get('zhangwei'))).toBe(1);
    expect(Number(byId.get('zhangwei-homophone'))).toBe(1);
    expect(Number(byId.get('lina'))).toBeCloseTo(0.125, 6);
    expect(Number(byId.get('empty'))).toBe(0);
    // SQL NULL propagates rather than throwing or turning into a number.
    const nullRow = await backend.query("SELECT cjk_pinyin(NULL, '张伟') AS score");
    expect(nullRow[0]?.score).toBeNull();
  });

  it('registers cjk_org as a scalar SQL function over multiple rows', async () => {
    const backend = create();
    await backend.createFunction('cjk_org', cjkOrganizationSimilarity);
    await backend.createTempTable(
      [
        { id: 'script', l: '上海凌云科技股份有限公司', r: 'Shanghai Lingyun Keji' },
        { id: 'abbrev', l: '广州联信信息有限责任公司', r: '联信信息' },
        { id: 'diacritic', l: '株式会社トヨタ', r: 'Toyota' },
        { id: 'different', l: '西安盛世建材', r: '西安盛世电子' },
        { id: 'empty', l: '', r: 'Acme' },
      ],
      { name: 'org_pairs' },
    );
    const rows = await backend.query('SELECT id, cjk_org(l, r) AS score FROM org_pairs');
    const byId = new Map(rows.map((row) => [String(row.id), row.score]));
    expect(Number(byId.get('script'))).toBe(1);
    expect(Number(byId.get('abbrev'))).toBe(1);
    expect(Number(byId.get('diacritic'))).toBe(1);
    expect(Number(byId.get('different'))).toBeCloseTo(0.5, 6);
    expect(Number(byId.get('empty'))).toBe(0);
    const nullRow = await backend.query("SELECT cjk_org(NULL, 'Acme') AS score");
    expect(nullRow[0]?.score).toBeNull();
  });

  it('registers cjk_stroke as a scalar SQL function over multiple rows', async () => {
    const backend = create();
    await backend.createFunction('cjk_stroke', cjkStrokeSimilarity);
    await backend.createTempTable(
      [
        { id: 'skeleton-tie', l: '未', r: '末' },
        { id: 'one-stroke', l: '侯', r: '候' },
        { id: 'ocr', l: '陈', r: '阵' },
        { id: 'unrelated', l: '张', r: '李' },
        { id: 'empty', l: '', r: '张' },
      ],
      { name: 'stroke_pairs' },
    );
    const rows = await backend.query('SELECT id, cjk_stroke(l, r) AS score FROM stroke_pairs');
    const byId = new Map(rows.map((row) => [String(row.id), row.score]));
    expect(Number(byId.get('skeleton-tie'))).toBe(1);
    expect(Number(byId.get('one-stroke'))).toBeCloseTo(0.9, 6);
    expect(Number(byId.get('ocr'))).toBeCloseTo(1 - 3 / 7, 6);
    expect(Number(byId.get('unrelated'))).toBeLessThan(0.5);
    expect(Number(byId.get('empty'))).toBe(0);
    const nullRow = await backend.query("SELECT cjk_stroke(NULL, '张') AS score");
    expect(nullRow[0]?.score).toBeNull();
  });

  it('registers org_ensemble as a scalar SQL function over multiple rows', async () => {
    const backend = create();
    await backend.createFunction('org_ensemble', organizationEnsembleSimilarity);
    await backend.createTempTable(
      [
        { id: 'suffix', l: 'Wistron Corporation', r: 'Wistron' },
        { id: 'gloss', l: 'UPM (company)', r: 'UPM Kymmene' },
        { id: 'distinct', l: 'Acme Inc', r: 'Globex Corp' },
        { id: 'empty', l: '', r: 'Acme' },
      ],
      { name: 'org_name_pairs' },
    );
    const rows = await backend.query('SELECT id, org_ensemble(l, r) AS score FROM org_name_pairs');
    const byId = new Map(rows.map((row) => [String(row.id), row.score]));
    expect(Number(byId.get('suffix'))).toBe(1);
    expect(Number(byId.get('gloss'))).toBeGreaterThan(0.8);
    expect(Number(byId.get('distinct'))).toBeLessThan(0.5);
    expect(Number(byId.get('empty'))).toBe(0);
    const nullRow = await backend.query("SELECT org_ensemble(NULL, 'Acme') AS score");
    expect(nullRow[0]?.score).toBeNull();
  });

  it('destroys registered scalar functions on close and allows re-registration', async () => {
    const backend = create();
    await backend.createFunction('cjk_pinyin', cjkPinyinSimilarity);
    const first = await backend.query("SELECT cjk_pinyin('张伟', 'Zhang Wei') AS score");
    expect(Number(first[0]?.score)).toBe(1);

    await backend.close();
    // The scalar belonged to the closed connection, so it is not silently
    // reused (or worse, left dangling) on the next one.
    await expect(
      backend.query("SELECT cjk_pinyin('张伟', 'Zhang Wei') AS score"),
    ).rejects.toThrow();

    await backend.createFunction('cjk_pinyin', cjkPinyinSimilarity);
    const again = await backend.query("SELECT cjk_pinyin('张伟', 'Zhang Wei') AS score");
    expect(Number(again[0]?.score)).toBe(1);
  });

  it('closes the connection and reopens on the next statement', async () => {
    const backend = create();
    await backend.exec('CREATE TABLE reopen (v INTEGER)');
    await backend.close();
    // A fresh connection has no tables; the backend still works.
    await expect(backend.query('SELECT 1 AS one')).resolves.toStrictEqual([{ one: 1 }]);
    await expect(backend.query('SELECT * FROM reopen')).rejects.toThrow();
  });

  it('supports a second close without throwing', async () => {
    const backend = create();
    await backend.query('SELECT 1 AS one');
    await backend.close();
    await expect(backend.close()).resolves.toBeUndefined();
  });
});
