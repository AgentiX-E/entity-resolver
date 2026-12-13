import { readFileSync } from 'node:fs';
import { it } from 'vitest';
import { extractDocument } from '../extract-document.js';

const corpus = readFileSync('/workspace/entity-resolver/benchmarks/datasets/doc-extract/corpus.jsonl', 'utf-8')
  .split('\n').filter((l) => l.trim()).map((l) => JSON.parse(l));

const fields = [
  { name: 'full_name', type: 'person_name', description: 'every contact name', multi: true, threshold: 0.5 },
  { name: 'organization', type: 'organization', description: 'every org', multi: true, threshold: 0.5 },
  { name: 'job_title', type: 'string', description: 'every role', multi: true, threshold: 0.5 },
  { name: 'email', type: 'email', description: 'every email', multi: true, threshold: 0.5 },
  { name: 'phone', type: 'phone', description: 'every phone', multi: true, threshold: 0.5 },
  { name: 'address', type: 'string', description: 'every address', multi: true, threshold: 0.5 },
] as const;

it('probe', async () => {
  for (const id of ['doc-002', 'doc-007', 'doc-012', 'doc-019']) {
    const doc = corpus.find((d: { id: string }) => d.id === id);
    let calls = 0;
    const provider = {
      id: 'stub', model: 'stub',
      complete() { calls++; return Promise.resolve({ content: '{"fields":{}}', usage: { promptTokens: 10, completionTokens: 5 }, model: 'stub' }); },
    };
    const r = await extractDocument(doc.text, { fields, provider, maxLlmChunks: 2, maxLlmChars: 4000 } as never);
    console.log(id, 'calls=', calls, 'chunks=', r.chunks, 'cost.calls=', r.cost.calls,
      Object.entries(r.fields).filter(([, v]) => v.status !== 'ok').map(([k, v]) => `${k}:${v.status}`).join(' '));
  }
});
