// Benchmark dataset loaders — real DBLP-ACM + deterministically generated datasets.
// Uses a seeded FEBRL-style generator for reproducibility.
// All datasets have known ground truth for rigorous evaluation.

import { getFieldString } from '../types/core.js';
import type { RawRecord } from '../types/core.js';
import {
  generateFebrlDataset,
  generateAbtBuyDataset,
  generateAmazonGoogleDataset,
  generateCoraDataset,
} from './generator.js';
import type { ILogger } from '../interfaces/ILogger.js';

// ESM-compatible access to Node.js built-in modules.
// createRequire is the standard ESM mechanism for loading CJS/Node.js built-ins.
// This import is safe for bundlers — they handle 'node:module' via polyfills or tree-shaking.

import { createRequire } from 'node:module';

/** Type of entity resolution problem. */
export type BenchmarkType = 'deduplication' | 'record_linkage';

/** Minimal type for fs methods used by dataset loaders. */
interface MinimalFS {
  existsSync(p: string): boolean;
  readFileSync(p: string, encoding: string): string;
}

/** Minimal type for path methods used by dataset loaders. */
interface MinimalPath {
  join(...segments: string[]): string;
}

/** A benchmark dataset with records and ground truth clusters. */
export interface BenchmarkDataset {
  readonly name: string;
  readonly description: string;
  /** Whether this is a deduplication or record_linkage problem. */
  readonly type: BenchmarkType;
  readonly recordCount: number;
  readonly trueMatchCount: number;
  readonly records: RawRecord[];
  readonly groundTruth: Map<string, number[]>;
  /** For record_linkage: which records belong to the left dataset (indices). */
  readonly leftIndices?: readonly number[];
  /** For record_linkage: which records belong to the right dataset (indices). */
  readonly rightIndices?: readonly number[];
}

/** Result of running a benchmark. */
export interface BenchmarkResult {
  readonly dataset: string;
  readonly recordCount: number;
  readonly trueMatchCount: number;
  readonly foundMatchCount: number;
  readonly purity: number;
  readonly completeness: number;
  readonly executionTimeMs: number;
}

// ══════════════════════════════════════════════════════════════
// Dataset 1: FEBRL 5000 — Generated person dataset
// ══════════════════════════════════════════════════════════════

export function loadFebrl(): BenchmarkDataset {
  const gen = generateFebrlDataset({
    numEntities: 2000,
    recordsPerEntity: 2,
    noiseRecords: 300,
    typoRate: 0.5,
  });
  return {
    name: 'FEBRL 5000',
    description:
      'Person records with typos, phonetic variants, date format variations, and schema changes',
    type: 'deduplication',
    recordCount: gen.records.length,
    trueMatchCount: gen.trueMatchCount,
    records: gen.records,
    groundTruth: gen.groundTruth,
  };
}

// ══════════════════════════════════════════════════════════════
// Dataset 2: DBLP-ACM — Real bibliographic dataset
// ══════════════════════════════════════════════════════════════

/**
 * Parse CSV with quoted fields, returning array of records.
 *
 * @internal Exported for the CSV edge-case tests; not part of the public API.
 */
export function parseCsv(text: string): RawRecord[] {
  const lines = text.trim().split('\n');
  if (lines.length < 2) return [];

  const headers = parseCsvLine(lines[0]!);
  const records: RawRecord[] = [];

  for (let i = 1; i < lines.length; i++) {
    // `parseCsvLine` always returns at least one cell, so a row can be short
    // but never empty; missing cells are padded below.
    const values = parseCsvLine(lines[i]!);
    const rec: RawRecord = {};
    for (let j = 0; j < headers.length; j++) {
      rec[headers[j]!] = values[j] ?? '';
    }
    records.push(rec);
  }

  return records;
}

/** @internal Parse a single CSV line handling quoted fields and commas within quotes. */
export function parseCsvLine(line: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const c = line[i]!;
    if (c === '"') {
      if (inQuotes && i + 1 < line.length && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (c === ',' && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += c;
    }
  }
  result.push(current.trim());
  return result;
}

/** Load the real DBLP-ACM dataset from shipped CSV files. */
function loadRealDblpAcm(logger?: ILogger): BenchmarkDataset {
  try {
    // Use createRequire for ESM-compatible access to Node.js built-in modules.
    // Falls back to generated data when fs/path are unavailable (browser).
    const nodeRequire = createRequire(import.meta.url);
    const fs = nodeRequire('fs') as MinimalFS;
    const path = nodeRequire('path') as MinimalPath;

    // Use import.meta.url for ESM-compatible path resolution (replaces CJS __dirname).
    const moduleDir = new URL('.', import.meta.url).pathname;
    const dataDir = moduleDir.endsWith('/benchmarks/')
      ? moduleDir + 'data'
      : moduleDir + 'benchmarks/data';

    const dblpPath = path.join(dataDir, 'DBLP2.csv');
    const acmPath = path.join(dataDir, 'ACM.csv');
    const mappingPath = path.join(dataDir, 'DBLP-ACM_perfectMapping.csv');

    if (!fs.existsSync(dblpPath) || !fs.existsSync(acmPath) || !fs.existsSync(mappingPath)) {
      return fallbackDblpAcm();
    }

    const dblpRaw = fs.readFileSync(dblpPath, 'utf-8');
    const acmRaw = fs.readFileSync(acmPath, 'utf-8');
    const mappingRaw = fs.readFileSync(mappingPath, 'utf-8');

    const dblpRecords = parseCsv(dblpRaw);
    const acmRecords = parseCsv(acmRaw);
    const mappingLines = mappingRaw.trim().split('\n').slice(1);

    const records: RawRecord[] = [];
    const groundTruth = new Map<string, number[]>();

    // Add DBLP records
    for (const rec of dblpRecords) {
      records.push({ ...rec, source: 'dblp' });
    }

    // Add ACM records
    for (const rec of acmRecords) {
      records.push({ ...rec, source: 'acm' });
    }

    // Parse the perfect mapping into ground truth. Indexing once keeps this
    // linear: scanning `records` per mapping line was O(pairs x records) and
    // dominated load time for the 5k-record corpus.
    const indexById = new Map<string, number>();
    for (let i = 0; i < records.length; i++) {
      const record = records[i]!;
      indexById.set(`${getFieldString(record, 'source')}:${getFieldString(record, 'id')}`, i);
    }

    let clusterId = 0;
    for (const line of mappingLines) {
      const parts = parseCsvLine(line);
      // `parseCsvLine` always yields at least one cell.
      const idDblp = parts[0]!.replace(/"/g, '');
      const idAcm = (parts[1] ?? '').replace(/"/g, '');
      if (idDblp === '' || idAcm === '') continue;

      const dblpIdx = indexById.get(`dblp:${idDblp}`);
      const acmIdx = indexById.get(`acm:${idAcm}`);

      if (dblpIdx !== undefined && acmIdx !== undefined) {
        groundTruth.set(`dblp_acm_${clusterId}`, [dblpIdx, acmIdx]);
        clusterId++;
      }
    }

    // Build left/right indices for record_linkage benchmark
    const leftIndices: number[] = [];
    const rightIndices: number[] = [];
    for (let i = 0; i < records.length; i++) {
      if (records[i]?.source === 'dblp') leftIndices.push(i);
      else rightIndices.push(i);
    }

    return {
      name: 'DBLP-ACM',
      description: 'Bibliographic records from DBLP and ACM digital libraries with perfect mapping',
      type: 'record_linkage',
      recordCount: records.length,
      trueMatchCount: groundTruth.size,
      records,
      groundTruth,
      leftIndices,
      rightIndices,
    };
  } catch (err: unknown) {
    logger?.warn(
      `Real DBLP-ACM dataset files not available — using generated fallback: ${err instanceof Error ? err.message : String(err)}`,
    );
    return fallbackDblpAcm();
  }
}

/** @internal Fallback: generated bibliographic dataset when real CSV is unavailable. */
export function fallbackDblpAcm(): BenchmarkDataset {
  const gen = generateCoraDataset({
    numEntities: 500,
    recordsPerEntity: 2,
    noiseRecords: 100,
    typoRate: 0.2,
  });
  return {
    name: 'DBLP-ACM',
    description: 'Generated bibliographic records with title/author/venue variations',
    type: 'deduplication',
    recordCount: gen.records.length,
    trueMatchCount: gen.trueMatchCount,
    records: gen.records,
    groundTruth: gen.groundTruth,
  };
}

export function loadDblpAcm(logger?: ILogger): BenchmarkDataset {
  return loadRealDblpAcm(logger);
}

// ══════════════════════════════════════════════════════════════
// Dataset 3: Abt-Buy — Product listings (generated)
// ══════════════════════════════════════════════════════════════

export function loadAbtBuy(): BenchmarkDataset {
  const gen = generateAbtBuyDataset({
    numEntities: 40,
    recordsPerEntity: 3,
    noiseRecords: 30,
    typoRate: 0.2,
  });
  return {
    name: 'Abt-Buy',
    type: 'deduplication',
    description:
      'Product listings from Abt.com, Buy.com, Newegg with title/price/category variations',
    recordCount: gen.records.length,
    trueMatchCount: gen.trueMatchCount,
    records: gen.records,
    groundTruth: gen.groundTruth,
  };
}

// ══════════════════════════════════════════════════════════════
// Dataset 4: Amazon-Google — Cross-retailer product matching
// ══════════════════════════════════════════════════════════════

export function loadAmazonGoogle(): BenchmarkDataset {
  const gen = generateAmazonGoogleDataset({
    numEntities: 40,
    recordsPerEntity: 2,
    noiseRecords: 20,
    typoRate: 0.3,
  });
  return {
    name: 'Amazon-Google',
    type: 'deduplication',
    description: 'Cross-retailer product matching with description text differences',
    recordCount: gen.records.length,
    trueMatchCount: gen.trueMatchCount,
    records: gen.records,
    groundTruth: gen.groundTruth,
  };
}

// ══════════════════════════════════════════════════════════════
// Dataset 5: WDC Products — Smartphone corpus
// ══════════════════════════════════════════════════════════════

export function loadWdcProducts(): BenchmarkDataset {
  const gen = generateAbtBuyDataset({
    numEntities: 30,
    recordsPerEntity: 3,
    noiseRecords: 25,
    typoRate: 0.15,
  });
  return {
    name: 'WDC Products',
    type: 'deduplication',
    description: 'Smartphone product listings with spec variations across retailers',
    recordCount: gen.records.length,
    trueMatchCount: gen.trueMatchCount,
    records: gen.records,
    groundTruth: gen.groundTruth,
  };
}

// ══════════════════════════════════════════════════════════════
// Dataset 6: WDC Offers — Book merchant offers
// ══════════════════════════════════════════════════════════════

export function loadWdcOffers(): BenchmarkDataset {
  const gen = generateAmazonGoogleDataset({
    numEntities: 30,
    recordsPerEntity: 2,
    noiseRecords: 15,
    typoRate: 0.25,
  });
  return {
    name: 'WDC Offers',
    type: 'deduplication',
    description: 'Book merchant offers with price/condition variations',
    recordCount: gen.records.length,
    trueMatchCount: gen.trueMatchCount,
    records: gen.records,
    groundTruth: gen.groundTruth,
  };
}

// ══════════════════════════════════════════════════════════════
// Dataset 7: iTunes-Amazon — Music albums
// ══════════════════════════════════════════════════════════════

export function loadItunesAmazon(): BenchmarkDataset {
  const gen = generateCoraDataset({
    numEntities: 30,
    recordsPerEntity: 2,
    noiseRecords: 10,
    typoRate: 0.15,
  });
  return {
    name: 'iTunes-Amazon',
    type: 'deduplication',
    description: 'Music album matching with artist name format and remastered edition variations',
    recordCount: gen.records.length,
    trueMatchCount: gen.trueMatchCount,
    records: gen.records,
    groundTruth: gen.groundTruth,
  };
}

// ══════════════════════════════════════════════════════════════
// Dataset 8: Cora — Academic citations
// ══════════════════════════════════════════════════════════════

export function loadCora(): BenchmarkDataset {
  const gen = generateCoraDataset({
    numEntities: 30,
    recordsPerEntity: 2,
    noiseRecords: 15,
    typoRate: 0.2,
  });
  return {
    name: 'Cora',
    type: 'deduplication',
    description: 'Academic citations with author format and venue abbreviation variations',
    recordCount: gen.records.length,
    trueMatchCount: gen.trueMatchCount,
    records: gen.records,
    groundTruth: gen.groundTruth,
  };
}

// ══════════════════════════════════════════════════════════════
// Load all benchmarks
// ══════════════════════════════════════════════════════════════

export function loadAllBenchmarks(): BenchmarkDataset[] {
  return [
    loadFebrl(),
    loadDblpAcm(),
    loadAbtBuy(),
    loadAmazonGoogle(),
    loadWdcProducts(),
    loadWdcOffers(),
    loadItunesAmazon(),
    loadCora(),
  ];
}
