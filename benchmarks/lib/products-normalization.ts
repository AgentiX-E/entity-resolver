/**
 * Products value-normalisation arm for the MaDI-Bench board.
 *
 * MaDI-Bench separates value normalization from entity matching; this board's
 * baseline compares raw source values and therefore understates the pipeline
 * the published P2/P3 figures describe. The published products normalisation
 * rules (`usecases_synthetic/lib/products_normalization.py`, pinned commit)
 * mix generic cleaning with gold-specific aliases. This module keeps only the
 * deterministic, domain-generic rules an entity-resolution engine could ship
 * without reading any benchmark label:
 *
 * - text clean: NFKC, HTML unescape/tag strip, whitespace collapse;
 * - units: `TB -> GB` for HDD/SSD capacities below the 64 GB band,
 *   binary-gigabyte fold (`2048 -> 2000`), `kg -> g` for weights below 1,
 *   MB/s VRAM fold, GPU cm -> mm and drive-inch -> mm for dimensions;
 * - spelling: bus qualifiers (`6Gb/s`, `III`) dropped, trailing parentheses
 *   unwrapped, inch notation unified to `N.N-inch`.
 *
 * Every rule is a pure string/number function of one record (no cross-record
 * state, no dataset lookup) and lives on the benchmark side: the product
 * receives no benchmark-specific logic. The board reports the baseline and
 * the normalised arm side by side so an improvement can be attributed to the
 * normalisation stage rather than to a product change.
 */

/** Target-schema attributes whose text values are cleaned uniformly. */
const TEXT_FIELDS = [
  'title',
  'description',
  'brand',
  'product_type',
  'model',
  'model_number',
  'chipset_name',
  'bus_type',
  'interface_type',
  'memory_type',
  'storage_connection_type',
  'form_factor',
  'color',
  'priceCurrency',
] as const;

/** Numeric attributes written as plain decimal numbers by the sources. */
const NUMERIC_FIELDS = [
  'price',
  'vram_gb',
  'storage_gb',
  'read_speed_mb_s',
  'write_speed_mb_s',
  'width_mm',
  'length_mm',
  'height_mm',
  'weight_g',
] as const;

function cleanText(value: string): string {
  return value
    .normalize('NFKC')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&(?:amp|lt|gt|quot|#39|nbsp);/g, ' ')
    .replace(/\u00a0|\u202f|\u2009/g, ' ')
    .replace(/[\u200b-\u200d\ufeff]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function parseNumeric(value: string): number | undefined {
  const trimmed = value.trim().replace(/[\s\u00a0]/g, '');
  if (trimmed === '') return undefined;
  // Scientific notation from JSON imports (`2.06655E4`) parses natively.
  if (/^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(trimmed)) {
    const n = Number(trimmed);
    return Number.isFinite(n) ? n : undefined;
  }
  // Thousands/decimal separators: the right-most separator is the decimal one
  // when it is followed by one or two digits (`1.099,99`, `1,099.99`).
  const lastComma = trimmed.lastIndexOf(',');
  const lastDot = trimmed.lastIndexOf('.');
  let normalized = trimmed;
  if (lastComma > lastDot) {
    normalized = trimmed.replace(/\./g, '').replace(',', '.');
  } else if (lastDot > lastComma) {
    normalized = trimmed.replace(/,/g, '');
  }
  if (!/^[+-]?\d*(?:\.\d+)?$/.test(normalized)) return undefined;
  const n = Number(normalized);
  return Number.isFinite(n) ? n : undefined;
}

function formatNumber(n: number): string {
  // Avoid floating noise (`3840.0000000000005`) while keeping integers plain.
  return String(Number(n.toFixed(6)));
}

function canonicalInch(value: string): string {
  let t = value.replace(/,/g, '.').trim();
  // `2.5P` is a 2.5-inch drive shorthand in the sources.
  t = t.replace(/^(\d(?:\.\d+)?)\s*P$/i, '$1-inch');
  // `3.5 X 1/3h` is a drive-height description of a 3.5-inch form factor.
  t = t.replace(/^(\d(?:\.\d+)?)\s*[xX]\s*1\/3h$/, '$1-inch');
  // `2.5"`, `3.5”`, `2.5''`, `-Inch`, ` inch`, ` in` suffixes.
  const m = /^(\d(?:\.\d+)?)\s*(?:"|”|''|-?\s*inch(?:es)?|-?\s*in\b)(.*)$/i.exec(t);
  if (m) t = `${m[1]}-inch${m[2]}`;
  // A lone drive-size number (`3.5`) is an inch measure.
  if (/^[1-5](?:\.\d+)?$/.test(t)) t = `${t}-inch`;
  return t;
}

function canonicalBus(value: string): string {
  let t = value.replace(/\s*\([^()]*\)\s*$/, '').trim();
  // Speed qualifiers: 6Gb/s, 12 Gbps, -6GBPS, 6 Gb/s.
  t = t.replace(/[\s-]*\d+(?:\.\d+)?\s*G\s*b(?:ps|\/s)?\b/gi, '');
  // Generation roman numerals after a protocol name.
  t = t.replace(/\s+(?:III|II|IV)\b/g, '');
  t = t.replace(/\s{2,}/g, ' ').trim();
  // A protocol family alone is the stable key (`PCI Express 3.0` -> `PCI Express`).
  t = t.replace(/^(PCI[\s-]?Express|PCIe)\s+\d+(?:\.\d+)?$/i, '$1');
  t = t.replace(/^PCIe$/i, 'PCI Express');
  return t;
}

function canonicalFormFactor(value: string): string {
  let t = canonicalInch(value.replace(/\s*\(([^()]*)\)\s*$/, ' $1'));
  // `M.2-2280` and `M.2 2280`: keep one space between the interface and length.
  t = t.replace(/^M\.2[\s-]+(\d{3,4})$/i, 'M.2 $1');
  t = t.replace(/^([A-Za-z]+)-([A-Za-z]+)$/, '$1 $2');
  return t;
}

/**
 * Normalise one projected products record in place-free fashion.
 *
 * Returns a new record; `id` and fields outside the normalized set pass
 * through unchanged. Records whose numeric attribute cannot be parsed keep
 * the raw text so an encoding quirk is never silently turned into an empty
 * value.
 */
export function normalizeProductRecord(
  record: Readonly<Record<string, string>>,
): Record<string, string> {
  const out: Record<string, string> = { ...record };
  for (const field of TEXT_FIELDS) {
    const raw = out[field];
    if (raw === undefined) continue;
    out[field] = cleanText(raw);
  }
  for (const field of NUMERIC_FIELDS) {
    const raw = out[field];
    if (raw === undefined) continue;
    const n = parseNumeric(raw);
    if (n === undefined) continue;
    out[field] = formatNumber(n);
  }

  const productType = (out['product_type'] ?? '').toUpperCase();
  const storage = parseNumeric(out['storage_gb'] ?? '');
  if (storage !== undefined && storage > 0) {
    let v = storage;
    // A capacity in the HDD/SSD band below 64 is terabytes.
    if ((productType === 'HDD' || productType === 'SSD') && v < 64) v *= 1000;
    // A binary-gigabyte figure (2048, 4096) denotes the same marketed
    // decimal capacity as 2000, 4000.
    if (v >= 1024 && v % 1024 === 0) v = (v / 1024) * 1000;
    out['storage_gb'] = formatNumber(v);
  }
  const vram = parseNumeric(out['vram_gb'] ?? '');
  if (vram !== undefined && vram >= 512 && vram % 1024 === 0) {
    out['vram_gb'] = formatNumber(vram / 1024);
  }
  const weight = parseNumeric(out['weight_g'] ?? '');
  if (weight !== undefined && weight > 0 && weight < 1) {
    out['weight_g'] = formatNumber(weight * 1000);
  }
  for (const field of ['width_mm', 'length_mm', 'height_mm'] as const) {
    const d = parseNumeric(out[field] ?? '');
    if (d === undefined || d <= 0) continue;
    if (productType === 'GPU') {
      const limit = field === 'length_mm' ? 60 : 20;
      if (d < limit) out[field] = formatNumber(d * 10);
    } else if (productType === 'HDD' || productType === 'SSD' || productType === 'USB_STICK') {
      if (d < 2) out[field] = formatNumber(d * 25.4);
    }
  }
  if (out['bus_type'] !== undefined) out['bus_type'] = canonicalBus(out['bus_type']);
  if (out['form_factor'] !== undefined) {
    out['form_factor'] = canonicalFormFactor(out['form_factor']);
  }
  return out;
}
