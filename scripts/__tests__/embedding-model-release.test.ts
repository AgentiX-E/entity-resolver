/** Embedding model release manifest builder. */
import { describe, it, expect } from 'vitest';
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  buildModelDescriptor,
  parseReleaseArgs,
  runReleaseCli,
  writeDescriptor,
} from '../embedding-model-release.js';

async function fixture(): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), 'er-release-'));
  await mkdir(join(dir, 'onnx'), { recursive: true });
  await writeFile(join(dir, 'config.json'), '{}');
  await writeFile(join(dir, 'onnx', 'model_quantized.onnx'), 'weights');
  return dir;
}

describe('embedding model release script', () => {
  it('builds a deterministic sorted manifest and excludes generated files', async () => {
    const dir = await fixture();
    try {
      await writeFile(join(dir, 'model-descriptor.json'), 'old');
      await writeFile(join(dir, '.verified.json'), 'old');
      const descriptor = await buildModelDescriptor(dir, {
        hfRevision: 'abc',
        exportedAt: '2026-01-01T00:00:00Z',
      });
      expect(descriptor.schema).toBe(1);
      expect(descriptor.model).toEqual({
        id: 'Xenova/bge-small-en-v1.5',
        hfRevision: 'abc',
        exportedAt: '2026-01-01T00:00:00Z',
      });
      expect(descriptor.files.map((f) => f.path)).toEqual([
        'config.json',
        'onnx/model_quantized.onnx',
      ]);
      const again = await buildModelDescriptor(dir, { hfRevision: 'abc', exportedAt: 't' });
      expect(again.files).toEqual(descriptor.files);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  it('rejects empty and missing model directories', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'er-release-'));
    try {
      await expect(buildModelDescriptor(dir)).rejects.toThrow(/empty/);
      await expect(buildModelDescriptor(join(dir, 'missing'))).rejects.toThrow();
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  it('parses CLI flags strictly', () => {
    expect(
      parseReleaseArgs([
        '--model-dir',
        '/m',
        '--descriptor',
        '/d.json',
        '--hf-revision',
        'rev',
        '--exported-at',
        't',
      ]),
    ).toEqual({ modelDir: '/m', descriptorPath: '/d.json', hfRevision: 'rev', exportedAt: 't' });
    expect(() => parseReleaseArgs(['--model-dir', '/m'])).toThrow(/required/);
    expect(() => parseReleaseArgs(['--model-dir'])).toThrow(/Missing value/);
    expect(() => parseReleaseArgs(['positional'])).toThrow(/Unexpected/);
    expect(() =>
      parseReleaseArgs(['--model-dir', '/m', '--descriptor', '/d', '--bogus', 'x']),
    ).toThrow(/Unknown flag/);
  });

  it('writes the manifest into the model directory and the repository copy', async () => {
    const dir = await fixture();
    try {
      const out = join(dir, 'nested', 'descriptor.json');
      const descriptor = await runReleaseCli([
        '--model-dir',
        dir,
        '--descriptor',
        out,
        '--hf-revision',
        'rev',
      ]);
      const text = await readFile(out, 'utf-8');
      expect(text.endsWith('\n')).toBe(true);
      expect(JSON.parse(text)).toEqual(descriptor);
      const inside = JSON.parse(await readFile(join(dir, 'model-descriptor.json'), 'utf-8'));
      expect(inside.files).toEqual(descriptor.files);
      const other = await mkdtemp(join(tmpdir(), 'er-release-out-'));
      try {
        await writeDescriptor(join(other, 'deep', 'd.json'), descriptor);
        expect(JSON.parse(await readFile(join(other, 'deep', 'd.json'), 'utf-8'))).toEqual(
          descriptor,
        );
      } finally {
        await rm(other, { recursive: true, force: true });
      }
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
});
