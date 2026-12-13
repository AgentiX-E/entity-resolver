import { describe, expect, it } from 'vitest';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import {
  buildExtractionPrompt,
  extractDocument,
  extractDocumentFromPages,
} from '../extract-document.js';
import { createLLMProvider, type LLMProvider } from '../providers.js';
import type { FieldSpec } from '../types.js';

const FIELDS: readonly FieldSpec[] = [
  {
    name: 'contact_name',
    type: 'person_name',
    description: 'Full name of the contact.',
    required: true,
  },
  { name: 'email', type: 'email', description: 'Primary email address.' },
  { name: 'phone', type: 'phone', description: 'Phone number.' },
  { name: 'company', type: 'organization', description: 'Employer name.' },
];

const DOC = [
  'INTAKE NOTE',
  '联系人：张三',
  '邮箱：zhang.san@example.com',
  '联系电话：138 0013 8000',
  '公司：示例科技有限公司',
].join('\n');

interface ScriptedResponse {
  readonly status: number;
  readonly body: string;
}

function startProvider(responses: ScriptedResponse[]): Promise<{
  server: Server;
  provider: LLMProvider;
  prompts: string[];
}> {
  const prompts: string[] = [];
  let index = 0;
  const server = createServer((request, response) => {
    const chunks: Buffer[] = [];
    request.on('data', (chunk: Buffer) => chunks.push(chunk));
    request.on('end', () => {
      const payload = JSON.parse(Buffer.concat(chunks).toString('utf8')) as {
        messages?: { content?: string }[];
      };
      prompts.push(payload.messages?.[1]?.content ?? '');
      const scripted = responses[Math.min(index, responses.length - 1)]!;
      index++;
      response.writeHead(scripted.status, { 'Content-Type': 'application/json' });
      response.end(scripted.body);
    });
  });
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      const address = server.address() as AddressInfo;
      resolve({
        server,
        prompts,
        provider: createLLMProvider({
          kind: 'custom',
          model: 'test-model',
          baseUrl: `http://127.0.0.1:${address.port}/v1`,
          maxRetries: 0,
          jsonMode: true,
        }),
      });
    });
  });
}

function completion(content: string, promptTokens = 100, completionTokens = 40): string {
  return JSON.stringify({
    choices: [{ message: { content } }],
    usage: { prompt_tokens: promptTokens, completion_tokens: completionTokens },
  });
}

describe('buildExtractionPrompt', () => {
  it('lists fields with their constraints', () => {
    const prompt = buildExtractionPrompt(
      [
        {
          name: 'tier',
          type: 'string',
          description: 'Customer tier.',
          enumValues: ['gold', 'silver'],
        },
        { name: 'phones', type: 'phone', description: 'Numbers.', multi: true },
      ],
      'Body text',
    );
    expect(prompt.user).toContain('tier');
    expect(prompt.user).toContain('one of: gold|silver');
    expect(prompt.user).toContain('array');
    expect(prompt.user).toContain('Body text');
    expect(prompt.system).toContain('JSON');
  });

  it('marks required fields', () => {
    const prompt = buildExtractionPrompt(FIELDS, 'x');
    expect(prompt.user).toContain('[required]');
    expect(prompt.user).toContain('[optional]');
  });

  it('shows an array in the shape example when a field is multi-valued', () => {
    // The shape example is the instruction models actually follow: with a
    // scalar example, multi-valued fields came back as one value and were
    // discarded as schema failures.
    const prompt = buildExtractionPrompt(
      [{ name: 'phones', type: 'phone', description: 'Numbers.', multi: true }],
      'x',
    );
    expect(prompt.user).toContain('string[]');
    expect(prompt.user).toContain('list every distinct value');
    expect(prompt.user).toContain('may be given as a bare string');
  });

  it('keeps the shape scalar when no field is multi-valued', () => {
    const prompt = buildExtractionPrompt(
      [{ name: 'email', type: 'email', description: 'One address.' }],
      'x',
    );
    expect(prompt.user).not.toContain('string[]');
    expect(prompt.user).toContain('single value');
  });

  it('uses the short label when provided', () => {
    const prompt = buildExtractionPrompt(
      [{ name: 'name', label: 'Name', type: 'person_name', description: 'Person.' }],
      'x',
    );
    expect(prompt.user).toContain('name (Name)');
  });
});

describe('extractDocument — deterministic mode', () => {
  it('extracts contacts without any model', async () => {
    const result = await extractDocument(DOC, { fields: FIELDS });
    expect(result.fields.email?.value).toBe('zhang.san@example.com');
    expect(result.fields.email?.status).toBe('ok');
    expect(result.fields.email?.extractor).toBe('pattern:email');
    expect(result.fields.phone?.value).toBe('+8613800138000');
    expect(result.fields.contact_name?.value).toBe('张三');
    expect(result.fields.company?.value).toContain('有限公司');
    expect(result.cost.calls).toBe(0);
    expect(result.cost.totalTokens).toBe(0);
  });

  it('reports character offsets that map back to the source', async () => {
    const result = await extractDocument(DOC, { fields: FIELDS });
    const email = result.fields.email!;
    expect(result.text.slice(email.provenance.charStart, email.provenance.charEnd)).toContain(
      'zhang.san@example.com',
    );
    expect(email.provenance.page).toBe(1);
  });

  it('reports a missing field explicitly', async () => {
    const result = await extractDocument('Nothing useful here.', { fields: FIELDS });
    expect(result.fields.email?.status).toBe('missing');
    expect(result.fields.email?.missingReason).toBeTruthy();
    expect(result.fields.email?.value).toBeNull();
  });

  it('marks a field with no candidate as missing rather than pattern', async () => {
    const result = await extractDocument('', { fields: FIELDS });
    for (const field of FIELDS) {
      expect(result.fields[field.name]?.status).toBe('missing');
      expect(result.fields[field.name]?.extractor).toBe('none');
    }
  });

  it('abstains below the confidence threshold', async () => {
    const result = await extractDocument(DOC, {
      fields: [{ name: 'email', type: 'email', description: 'x', threshold: 1.01 }],
    });
    expect(result.fields.email?.status).toBe('abstained');
    expect(result.fields.email?.confidence).toBeGreaterThan(0);
  });

  it('rejects an invalid email found in text', async () => {
    const result = await extractDocument('contact a@@b.com', { fields: FIELDS });
    expect(result.fields.email?.status).toBe('missing');
  });

  it('keeps a national landline national unless the caller names a country', async () => {
    const text = 'Call the Manchester office on 0161 555 0134.';
    const fields = [{ name: 'phone', type: 'phone' as const, description: 'Phone.' }];
    const withoutHint = await extractDocument(text, { fields });
    expect(withoutHint.fields.phone?.value).toBe('01615550134');

    const withHint = await extractDocument(text, { fields, defaultCountry: 'GB' });
    expect(withHint.fields.phone?.value).toBe('+441615550134');
  });

  it('collects multi-valued fields without duplicates', async () => {
    const result = await extractDocument('a@b.com\n\nA@B.COM\n\nc@d.com', {
      fields: [{ name: 'emails', type: 'email', description: 'x', multi: true }],
    });
    expect(result.fields.emails?.value).toEqual(['a@b.com', 'c@d.com']);
  });

  it('returns an empty multi result when nothing is found', async () => {
    const result = await extractDocument('nothing', {
      fields: [{ name: 'emails', type: 'email', description: 'x', multi: true }],
    });
    expect(result.fields.emails?.status).toBe('missing');
  });

  it('abstains a multi field below threshold', async () => {
    const result = await extractDocument('a@b.com', {
      fields: [{ name: 'emails', type: 'email', description: 'x', multi: true, threshold: 1.01 }],
    });
    expect(result.fields.emails?.status).toBe('abstained');
  });
});

describe('extractDocument — model mode', () => {
  async function withProvider(
    content: string,
    run: (provider: LLMProvider, prompts: string[]) => Promise<void>,
    options: { promptTokens?: number; completionTokens?: number } = {},
  ): Promise<void> {
    const started = await startProvider([
      {
        status: 200,
        body: completion(content, options.promptTokens ?? 100, options.completionTokens ?? 40),
      },
    ]);
    try {
      await run(started.provider, started.prompts);
    } finally {
      started.server.close();
    }
  }

  const departmentField: FieldSpec = {
    name: 'department',
    type: 'string',
    description: 'Department name.',
  };

  it('asks only about fields the deterministic layer could not resolve', async () => {
    const started = await startProvider([
      { status: 200, body: completion(JSON.stringify({ fields: {} })) },
    ]);
    try {
      const result = await extractDocument('票据编号 2026-0001\n签署人 Zhang San', {
        fields: [...FIELDS, { name: 'invoice_no', type: 'string', description: 'Invoice number.' }],
        provider: started.provider,
      });
      expect(result.cost.calls).toBe(1);
      const prompt = started.prompts[0]!;
      expect(prompt).not.toContain('zhang.san@example.com');
      expect(prompt).toContain('invoice_no');
    } finally {
      started.server.close();
    }
  });

  it('records token usage and cost', async () => {
    const content = JSON.stringify({
      fields: { department: { value: '销售部', evidence: '部门：销售部', confidence: 0.9 } },
    });
    await withProvider(content, async (provider) => {
      const result = await extractDocument('部门：销售部', {
        fields: [departmentField],
        provider,
        pricing: { inputPerMillionUsd: 1, outputPerMillionUsd: 2 },
      });
      expect(result.cost.calls).toBe(1);
      expect(result.cost.promptTokens).toBe(100);
      expect(result.cost.completionTokens).toBe(40);
      expect(result.cost.totalTokens).toBe(140);
      expect(result.cost.estimatedUsd).toBeGreaterThan(0);
    });
  });

  it('accepts a grounded value from the model', async () => {
    const content = JSON.stringify({
      fields: { department: { value: '销售部', evidence: '部门：销售部', confidence: 0.9 } },
    });
    await withProvider(content, async (provider) => {
      const result = await extractDocument('部门：销售部', {
        fields: [departmentField],
        provider,
      });
      expect(result.fields.department?.status).toBe('ok');
      expect(result.fields.department?.value).toBe('销售部');
      expect(result.fields.department?.extractor).toBe('llm');
      expect(result.fields.department?.evidence).toBe('部门：销售部');
      const provenance = result.fields.department?.provenance;
      expect(result.text.slice(provenance?.charStart, provenance?.charEnd)).toBe('部门：销售部');
    });
  });

  it('rejects a hallucinated evidence span', async () => {
    const content = JSON.stringify({
      fields: { contact_name: { value: '李四', evidence: '联系人：李四', confidence: 0.99 } },
    });
    await withProvider(content, async (provider) => {
      const result = await extractDocument('联系人：张三', {
        fields: [{ name: 'contact_name', type: 'person_name', description: 'x' }],
        provider,
        reaskOnInvalid: false,
      });
      // Grounding fails, so the deterministic candidate wins.
      expect(result.fields.contact_name?.value).toBe('张三');
      expect(result.fields.contact_name?.extractor).toBe('pattern:person-name');
    });
  });

  it('reports an ungrounded model answer as unaligned, not as a missing field', async () => {
    const content = JSON.stringify({
      fields: { department: { value: '销售部', evidence: 'not in the text', confidence: 0.9 } },
    });
    await withProvider(content, async (provider) => {
      const result = await extractDocument('document body only', {
        fields: [departmentField],
        provider,
        reaskOnInvalid: false,
      });
      expect(result.fields.department?.status).toBe('unaligned');
    });
  });

  it('flags an invalid model value', async () => {
    const content = JSON.stringify({
      fields: { email: { value: 'not-an-email', evidence: 'not-an-email', confidence: 0.9 } },
    });
    await withProvider(content, async (provider) => {
      const result = await extractDocument('not-an-email', {
        fields: [{ name: 'email', type: 'email', description: 'x' }],
        provider,
        reaskOnInvalid: false,
      });
      expect(result.fields.email?.status).toBe('invalid');
    });
  });

  it('retries once when the payload is not JSON', async () => {
    const started = await startProvider([
      { status: 200, body: completion('not json at all') },
      {
        status: 200,
        body: completion(
          JSON.stringify({
            fields: { department: { value: '销售部', evidence: '销售部', confidence: 0.9 } },
          }),
          50,
          20,
        ),
      },
    ]);
    try {
      const result = await extractDocument('销售部 wrote this note.', {
        fields: [departmentField],
        provider: started.provider,
      });
      expect(result.cost.calls).toBe(2);
      expect(result.fields.department?.status).toBe('ok');
      expect(started.prompts[1]).toContain('rejected');
    } finally {
      started.server.close();
    }
  });

  it('reports a transport failure without inventing values', async () => {
    const started = await startProvider([{ status: 500, body: '{"error":"down"}' }]);
    try {
      const result = await extractDocument('联系人：张三', {
        fields: [{ name: 'contact_name', type: 'person_name', description: 'x' }],
        provider: started.provider,
      });
      expect(result.fields.contact_name?.value).toBe('张三');
      expect(result.cost.calls).toBe(0);
    } finally {
      started.server.close();
    }
  });

  it('respects the chunk budget', async () => {
    const long = Array.from({ length: 40 }, (_, index) => `Paragraph ${index}. Filler text.`).join(
      '\n\n',
    );
    const started = await startProvider([
      { status: 200, body: completion(JSON.stringify({ fields: {} })) },
    ]);
    try {
      const result = await extractDocument(long, {
        fields: [{ name: 'notes', type: 'string', description: 'Notes.', required: true }],
        provider: started.provider,
        maxLlmChunks: 2,
        reaskOnInvalid: false,
        chunking: { maxChars: 60, overlapChars: 0 },
      });
      expect(result.cost.calls).toBeLessThanOrEqual(2);
    } finally {
      started.server.close();
    }
  });

  it('skips the model when every field is resolved deterministically', async () => {
    const started = await startProvider([
      { status: 200, body: completion(JSON.stringify({ fields: {} })) },
    ]);
    try {
      const result = await extractDocument(DOC, { fields: FIELDS, provider: started.provider });
      expect(result.cost.calls).toBe(0);
      expect(started.prompts).toHaveLength(0);
    } finally {
      started.server.close();
    }
  });

  it('honours an explicit max token budget', async () => {
    const content = JSON.stringify({
      fields: { department: { value: '销售部', evidence: '销售部', confidence: 0.9 } },
    });
    const started = await startProvider([{ status: 200, body: completion(content) }]);
    try {
      await extractDocument('销售部', {
        fields: [departmentField],
        provider: started.provider,
        maxTokensPerCall: 128,
      });
      expect(started.prompts).toHaveLength(1);
    } finally {
      started.server.close();
    }
  });
});

describe('extractDocumentFromPages', () => {
  it('extracts from positioned pages', async () => {
    const result = await extractDocumentFromPages(
      [
        {
          page: 1,
          width: 600,
          height: 800,
          items: [
            { text: '邮箱：a@b.com', bbox: { x0: 0, y0: 0, x1: 100, y1: 10 } },
            { text: '电话：010-12345678', bbox: { x0: 0, y0: 20, x1: 100, y1: 30 } },
          ],
        },
      ],
      {
        fields: [
          { name: 'email', type: 'email', description: 'x' },
          { name: 'phone', type: 'phone', description: 'x' },
        ],
      },
    );
    expect(result.fields.email?.value).toBe('a@b.com');
    expect(result.fields.phone?.value).toBe('01012345678');
    expect(result.chunks).toBe(1);
  });
});
