/**
 * Contract tests for the open-source extraction opponent scripts.
 *
 * The comparison is only as good as the file each opponent writes. These tests
 * pin the protocol every script shares — supported fields, zero-token local
 * inference, predictions, latency — and the chunking rule GLiNER needs to see a
 * document longer than its 384-word encoder window. The model itself is not
 * loaded here: a test suite that downloads a gigabyte to check a label map is
 * a test suite that stops running.
 */
import { describe, it, expect } from 'vitest';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const BENCHMARKS = resolve(new URL('..', import.meta.url).pathname);

function runPython(code: string): string {
  return execFileSync('python3', ['-c', code], {
    cwd: BENCHMARKS,
    encoding: 'utf-8',
  }).trim();
}

describe('opponent scripts — shared protocol', () => {
  const scripts = [
    ['presidio_extract.py', ['PERSON', 'ORGANIZATION', 'EMAIL_ADDRESS', 'PHONE_NUMBER']],
    ['spacy_extract.py', ['PERSON', 'ORG']],
    ['gliner_extract.py', ['person name', 'organization', 'email address', 'telephone number']],
  ] as const;

  for (const [file, markers] of scripts) {
    it(`${file} declares its supported fields and writes the external prediction file`, () => {
      const source = readFileSync(resolve(BENCHMARKS, file), 'utf-8');
      for (const marker of markers) expect(source).toContain(marker);
      expect(source).toContain('"supportedFields"');
      expect(source).toContain('"predictions"');
      expect(source).toContain('"latencyMs"');
      expect(source).toContain('"tokens"');
      // A competitor baseline is local inference; it must not spend a model key.
      expect(source).not.toContain('DEEPSEEK_API_KEY');
    });
  }
});

describe('presidio_extract.py — model parameter', () => {
  const source = readFileSync(resolve(BENCHMARKS, 'presidio_extract.py'), 'utf-8');

  it('names the spaCy model from the CLI and reports it in the tool string', () => {
    expect(source).toContain('parser.add_argument("--model"');
    expect(source).toContain('f"Presidio ({args.model})"');
    expect(source).toContain('engine = build_engine(args.model)');
  });
});

describe('gliner_extract.py — labels and windowing', () => {
  it('maps six labels to the six extraction fields', () => {
    const out = runPython(
      'import gliner_extract as g; print(",".join(sorted(g.LABEL_TO_FIELD.values())))',
    );
    expect(out).toBe('address,email,full_name,job_title,organization,phone');
    expect(runPython('import gliner_extract as g; print(",".join(g.SUPPORTED_FIELDS))')).toBe(
      'address,email,full_name,job_title,organization,phone',
    );
  });

  it('returns a short document untouched', () => {
    const out = runPython(
      'import gliner_extract as g; print(g.windows("short text") == ["short text"])',
    );
    expect(out).toBe('True');
  });

  it('covers the whole tail of a long document with overlapping windows', () => {
    const out = runPython(
      [
        'import gliner_extract as g',
        'text = "".join(str(i % 10) for i in range(2500))',
        'w = g.windows(text)',
        'assert all(len(c) <= g.CHUNK_CHARS for c in w), w',
        'assert w[0] == text[:g.CHUNK_CHARS]',
        'assert text.endswith(w[-1])',
        'step = g.CHUNK_CHARS - g.OVERLAP_CHARS',
        'assert all(w[i + 1][:g.OVERLAP_CHARS] == w[i][-g.OVERLAP_CHARS:] for i in range(len(w) - 1))',
        'assert sum(len(c) for c in w) >= len(text)',
        'print(len(w))',
      ].join('\n'),
    );
    expect(Number(out)).toBeGreaterThan(1);
  });
});
