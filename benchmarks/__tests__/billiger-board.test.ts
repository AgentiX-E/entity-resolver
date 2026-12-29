// The Billiger.de Products board loader: pair rows split into two offer
// tables and labelled pairs, with the WDC field names the arms read.
import { describe, it, expect } from 'vitest';
import { gzipSync } from 'node:zlib';
import { parseBilligerBoardGzip, parseBilligerPairs } from '../lib/billiger-board.js';

const ROW = (index: number, label: number) =>
  JSON.stringify({
    id_left: 100 + index,
    brand_left: 'RAUCH',
    name_left: 'Kleiderschrank Rasa',
    desc_left: 'Produktdetails',
    price_left: 499.9,
    product_id_left: 1,
    id_right: 200 + index,
    brand_right: 'rauch',
    name_right: 'Kleiderschrank »Rasa«',
    desc_right: 'Beschreibung',
    price_right: 519.0,
    product_id_right: 1,
    pair_id: index,
    label,
    is_hard_negative: label === 0,
  });

describe('parseBilligerPairs', () => {
  it('splits rows into unique offer tables and labelled pairs', () => {
    const text = [ROW(0, 1), ROW(0, 0), ROW(1, 0)].join('\n');
    const board = parseBilligerPairs(text);
    expect(board.left).toHaveLength(2);
    expect(board.right).toHaveLength(2);
    expect(board.pairs).toHaveLength(3);
    expect(board.pairs[0]).toEqual({ leftId: '100', rightId: '200', positive: true });
    expect(board.pairs[1]).toEqual({ leftId: '100', rightId: '200', positive: false });
    expect(board.left[0]).toEqual({
      id: '100',
      brand: 'RAUCH',
      title: 'Kleiderschrank Rasa',
      description: 'Produktdetails',
    });
  });

  it('drops empty offer fields', () => {
    const row = JSON.parse(ROW(0, 1)) as Record<string, unknown>;
    row.brand_left = '  ';
    row.desc_left = null;
    const board = parseBilligerPairs(JSON.stringify(row));
    expect(board.left[0]).toEqual({ id: '100', title: 'Kleiderschrank Rasa' });
  });

  it('reads a gzipped split', () => {
    const board = parseBilligerBoardGzip(gzipSync(Buffer.from(ROW(0, 1))));
    expect(board.pairs).toHaveLength(1);
  });

  it('rejects a row without ids', () => {
    expect(() => parseBilligerPairs('{"label":1}')).toThrow(/has no offer ids/);
  });

  it('rejects a row without a label', () => {
    expect(() => parseBilligerPairs('{"id_left":1,"id_right":2}')).toThrow(/has no label/);
  });

  it('rejects a malformed line and an empty split', () => {
    expect(() => parseBilligerPairs('not json')).toThrow(/not JSON/);
    expect(() => parseBilligerPairs('\n')).toThrow(/no labelled pairs/);
  });
});
