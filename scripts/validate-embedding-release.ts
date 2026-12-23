/**
 * End-to-end validation of a built embedding model release archive.
 *
 * Serves the zip over 127.0.0.1, downloads it through the public custom-source
 * path, builds an offline provider and embeds one text with the real ONNX
 * runtime. Fails loudly if the dimension or norm is wrong or the cached reuse
 * would re-download.
 */
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createLocalEmbeddingProvider } from '../packages/entity-resolver/src/node/embedding/local-provider.js';

/** Result summary printed by CI and asserted in the workflow. */
export interface ValidationSummary {
  readonly dimensions: number;
  readonly norm: number;
  readonly cached: boolean;
  readonly files: number;
  readonly modelId: string;
}

/** Download, verify, load offline and embed one sentence. */
export async function validateReleaseArchive(
  zipPath: string,
  workDir: string,
): Promise<ValidationSummary> {
  const zip = await readFile(zipPath);
  const server = createServer((req, res) => {
    if (req.url === '/model.zip') {
      res.writeHead(200, { 'content-length': String(zip.length) });
      res.end(zip);
      return;
    }
    res.writeHead(404);
    res.end();
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const port = (server.address() as AddressInfo).port;
  try {
    const cacheDir = join(workDir, 'cache');
    const url = `http://127.0.0.1:${String(port)}/model.zip`;
    const first = await createLocalEmbeddingProvider({ cacheDir, source: 'custom', url, env: {} });
    const vectors = await first.provider.embed(['entity resolution']);
    const vector = vectors[0];
    if (vectors.length !== 1 || vector === undefined) {
      throw new Error(`Expected one embedding, got ${vectors.length}`);
    }
    const norm = Math.sqrt(vector.reduce((sum, value) => sum + value * value, 0));
    if (vector.length !== 384 || !Number.isFinite(norm) || norm <= 0) {
      throw new Error(`Unexpected embedding shape ${vector.length} or norm ${norm}`);
    }
    const second = await createLocalEmbeddingProvider({ cacheDir, source: 'custom', url, env: {} });
    if (!second.asset.cached) {
      throw new Error('Second run did not reuse the verified cache');
    }
    return {
      dimensions: vector.length,
      norm,
      cached: second.asset.cached,
      files: first.asset.descriptor.files.length,
      modelId: first.asset.modelId,
    };
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
}

import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

async function main(argv: readonly string[]): Promise<void> {
  const zipFlag = argv.indexOf('--zip');
  const zipPath = zipFlag === -1 ? undefined : argv[zipFlag + 1];
  if (zipPath === undefined)
    throw new Error('Usage: validate-embedding-release.ts --zip <archive>');
  const workDir = await mkdtemp(join(tmpdir(), 'er-release-validate-'));
  try {
    const summary = await validateReleaseArchive(zipPath, workDir);
    console.log(JSON.stringify(summary));
  } finally {
    await rm(workDir, { recursive: true, force: true });
  }
}

if (process.argv[1] !== undefined && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).catch((error: unknown) => {
    console.error(error instanceof Error ? error.stack : String(error));
    process.exitCode = 1;
  });
}
