/**
 * Build the embedding model manifest and write it into the model directory.
 *
 * Used by `.github/workflows/model-release.yml` after fetching the published
 * Hugging Face snapshot, and by tests against a synthetic model directory.
 * The manifest shape must stay identical to the downloader's
 * `EmbeddingModelDescriptor`: schema 1, model metadata and one entry per file.
 */
import { createHash } from 'node:crypto';
import { readdir, readFile, stat, writeFile, mkdir } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

/** Model id shared with the runtime downloader. */
export const RELEASE_MODEL_ID = 'Xenova/bge-small-en-v1.5';
/** Files that are generated, never part of the manifest input. */
const GENERATED_FILES = new Set(['model-descriptor.json', '.verified.json']);

/** One manifest entry. */
export interface ReleaseDescriptorFile {
  readonly path: string;
  readonly sha256: string;
  readonly size: number;
}

/** Manifest written to `model-descriptor.json` and to the repository copy. */
export interface ReleaseDescriptor {
  readonly schema: 1;
  readonly model: {
    readonly id: string;
    readonly hfRevision?: string;
    readonly exportedAt?: string;
  };
  readonly files: readonly ReleaseDescriptorFile[];
}

async function listFiles(root: string, prefix = ''): Promise<string[]> {
  const entries = await readdir(join(root, prefix), { withFileTypes: true });
  const files: string[] = [];
  for (const entry of entries) {
    const rel = prefix === '' ? entry.name : `${prefix}/${entry.name}`;
    if (entry.isDirectory()) {
      files.push(...(await listFiles(root, rel)));
    } else if (entry.isFile() && !GENERATED_FILES.has(rel)) {
      files.push(rel);
    }
  }
  return files;
}

async function describeFile(root: string, rel: string): Promise<ReleaseDescriptorFile> {
  const full = join(root, rel);
  const data = await readFile(full);
  const info = await stat(full);
  if (!info.isFile()) throw new Error(`Not a regular file: ${full}`);
  return {
    path: rel,
    sha256: createHash('sha256').update(data).digest('hex'),
    size: info.size,
  };
}

/** Build a deterministic manifest for a model directory. */
export async function buildModelDescriptor(
  modelDir: string,
  options: { hfRevision?: string; exportedAt?: string; modelId?: string } = {},
): Promise<ReleaseDescriptor> {
  const files = await Promise.all(
    (await listFiles(modelDir)).sort().map((rel) => describeFile(modelDir, rel)),
  );
  if (files.length === 0) throw new Error(`Model directory is empty: ${modelDir}`);
  return {
    schema: 1,
    model: {
      id: options.modelId ?? RELEASE_MODEL_ID,
      ...(options.hfRevision !== undefined ? { hfRevision: options.hfRevision } : {}),
      ...(options.exportedAt !== undefined ? { exportedAt: options.exportedAt } : {}),
    },
    files,
  };
}

/** Write the manifest to disk with stable formatting and a trailing newline. */
export async function writeDescriptor(path: string, descriptor: ReleaseDescriptor): Promise<void> {
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, `${JSON.stringify(descriptor, null, 2)}\n`);
}

/** Parsed command-line options. */
export interface ReleaseCliArgs {
  readonly modelDir: string;
  readonly descriptorPath: string;
  readonly hfRevision?: string;
  readonly exportedAt?: string;
}

/** Parse `--key value` flags; unknown flags and missing values fail loudly. */
export function parseReleaseArgs(argv: readonly string[]): ReleaseCliArgs {
  let modelDir: string | undefined;
  let descriptorPath: string | undefined;
  let hfRevision: string | undefined;
  let exportedAt: string | undefined;
  for (let i = 0; i < argv.length; i++) {
    const flag = argv[i];
    const value = argv[i + 1];
    if (flag === undefined) continue;
    if (!flag.startsWith('--')) throw new Error(`Unexpected argument: ${flag}`);
    if (value === undefined) throw new Error(`Missing value for ${flag}`);
    i += 1;
    if (flag === '--model-dir') modelDir = value;
    else if (flag === '--descriptor') descriptorPath = value;
    else if (flag === '--hf-revision') hfRevision = value;
    else if (flag === '--exported-at') exportedAt = value;
    else throw new Error(`Unknown flag: ${flag}`);
  }
  if (modelDir === undefined || descriptorPath === undefined) {
    throw new Error('Both --model-dir and --descriptor are required');
  }
  return {
    modelDir,
    descriptorPath,
    ...(hfRevision !== undefined ? { hfRevision } : {}),
    ...(exportedAt !== undefined ? { exportedAt } : {}),
  };
}

/** Build and write both descriptor copies. */
export async function runReleaseCli(argv: readonly string[]): Promise<ReleaseDescriptor> {
  const args = parseReleaseArgs(argv);
  const descriptor = await buildModelDescriptor(args.modelDir, {
    ...(args.hfRevision !== undefined ? { hfRevision: args.hfRevision } : {}),
    ...(args.exportedAt !== undefined ? { exportedAt: args.exportedAt } : {}),
  });
  await writeDescriptor(join(args.modelDir, 'model-descriptor.json'), descriptor);
  await writeDescriptor(args.descriptorPath, descriptor);
  return descriptor;
}

if (process.argv[1] !== undefined && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  runReleaseCli(process.argv.slice(2))
    .then((descriptor) => {
      console.log(
        `Wrote ${descriptor.files.length} file entries for ${descriptor.model.id}@${descriptor.model.hfRevision ?? 'unknown'}`,
      );
    })
    .catch((error: unknown) => {
      console.error(error instanceof Error ? error.message : String(error));
      process.exitCode = 1;
    });
}
