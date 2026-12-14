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
      // Both turns, joined: since the contract moved into the system message,
      // an assertion about "what the model was asked" that reads only the user
      // turn would pass by looking at a message that no longer says anything.
      prompts.push(
        `${payload.messages?.[0]?.content ?? ''}\n${payload.messages?.[1]?.content ?? ''}`,
      );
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

describe('buildExtractionPrompt — explicit style', () => {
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
      'explicit',
    );
    expect(prompt.user).toContain('tier');
    expect(prompt.user).toContain('one of: gold|silver');
    expect(prompt.user).toContain('array');
    expect(prompt.user).toContain('Body text');
    expect(prompt.system).toContain('JSON');
  });

  it('marks required fields', () => {
    const prompt = buildExtractionPrompt(FIELDS, 'x', 'explicit');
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
      'explicit',
    );
    expect(prompt.user).toContain('string[]');
    expect(prompt.user).toContain('list every distinct value');
    expect(prompt.user).toContain('may be given as a bare string');
  });

  it('keeps the shape scalar when no field is multi-valued', () => {
    const prompt = buildExtractionPrompt(
      [{ name: 'email', type: 'email', description: 'One address.' }],
      'x',
      'explicit',
    );
    expect(prompt.user).not.toContain('string[]');
    expect(prompt.user).toContain('single value');
  });

  it('uses the short label when provided', () => {
    const prompt = buildExtractionPrompt(
      [{ name: 'name', label: 'Name', type: 'person_name', description: 'Person.' }],
      'x',
      'explicit',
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

  /**
   * One organization, two spellings.
   *
   * A document that prints its letterhead in capitals and signs in title case
   * gives the model two grounded spellings of one name. Both were kept, so the
   * second was billed as a value the document never contained twice.
   */
  it('collapses two grounded spellings of one multi-valued name', async () => {
    const content = JSON.stringify({
      fields: {
        organization: {
          value: ['HARWOOD & FENN LLP', 'Harwood & Fenn LLP'],
          evidence: ['HARWOOD & FENN LLP', 'Harwood & Fenn LLP'],
        },
      },
    });
    await withProvider(content, async (provider) => {
      const result = await extractDocument(
        'HARWOOD & FENN LLP\nSolicitors\n\nYours sincerely,\n\nHarwood & Fenn LLP',
        {
          fields: [{ name: 'organization', type: 'organization', description: 'x', multi: true }],
          provider,
        },
      );
      expect(result.fields.organization?.value).toEqual(['HARWOOD & FENN LLP']);
    });
  });

  /**
   * A trailing abbreviation period is punctuation, not a second company.
   *
   * The pattern layer emits `Kansai Trading Co., Ltd` (the convention strips a
   * terminal period) while the model copies the document's `Ltd.`. The merge
   * key kept both because it kept dots; the scorer canonicalizes punctuation,
   * so the duplicate was counted as a false positive.
   */
  it('collapses an organization spelling that differs only by a terminal period', async () => {
    const content = JSON.stringify({
      fields: {
        organization: {
          value: ['Kansai Trading Co., Ltd.'],
          evidence: ['Kansai Trading Co., Ltd.'],
        },
      },
    });
    await withProvider(content, async (provider) => {
      const result = await extractDocument('Kansai Trading Co., Ltd.\nTEL 06-6123-8890', {
        fields: [{ name: 'organization', type: 'organization', description: 'x', multi: true }],
        provider,
      });
      expect(result.fields.organization?.value).toEqual(['Kansai Trading Co., Ltd']);
    });
  });

  /**
   * A chat handle and its expanded name are one person.
   *
   * The pattern layer expands `priyanka.nair:` to `Priyanka Nair`; the model
   * copied the handle itself. Both were grounded, and the merge key saw two
   * values because one has a dot where the other has a space.
   */
  it('collapses a person handle and its expanded name', async () => {
    const content = JSON.stringify({
      fields: {
        full_name: {
          value: ['priyanka.nair'],
          evidence: ['priyanka.nair: reach me on 020 7946 0321'],
        },
      },
    });
    await withProvider(content, async (provider) => {
      const result = await extractDocument(
        'priyanka.nair: reach me on 020 7946 0321 or priyanka.nair@example.com',
        {
          fields: [{ name: 'full_name', type: 'person_name', description: 'x', multi: true }],
          provider,
          askAllFields: true,
        },
      );
      expect(result.fields.full_name?.value).toEqual(['Priyanka Nair']);
    });
  });

  it('keeps two addresses that differ by a hyphen', async () => {
    const content = JSON.stringify({
      fields: {
        address: {
          value: ['1-3 Main St, Leeds', '13 Main St, Leeds'],
          evidence: ['1-3 Main St, Leeds', '13 Main St, Leeds'],
        },
      },
    });
    await withProvider(content, async (provider) => {
      const result = await extractDocument('1-3 Main St, Leeds\n13 Main St, Leeds', {
        fields: [{ name: 'address', type: 'string', description: 'x', multi: true }],
        provider,
      });
      expect(result.fields.address?.value).toEqual(['1-3 Main St, Leeds', '13 Main St, Leeds']);
    });
  });

  /**
   * A value the model re-punctuated.
   *
   * The document splits an address across two lines; the model writes one line
   * with a comma. Same value, different separators, and the pipeline used to
   * refuse it while the scorer counted it correct.
   */
  it('accepts a value built from two lines with a comma between them', async () => {
    const content = JSON.stringify({
      fields: {
        address: {
          value: '14 rue des Lilas, 750 20 Paris',
          evidence: '14 rue des Lilas, 750 20 Paris',
        },
      },
    });
    await withProvider(content, async (provider) => {
      const result = await extractDocument('Studio Lumen\n14 rue des Lilas\n750 20 Paris', {
        fields: [{ name: 'address', type: 'string', description: 'x' }],
        provider,
      });
      expect(result.fields.address?.status).toBe('ok');
      expect(result.fields.address?.value).toBe('14 rue des Lilas, 750 20 Paris');
    });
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

describe('extractDocument — prompt style', () => {
  /** A provider that records the request verbatim and answers with one payload. */
  function recorder(payload: string): {
    provider: LLMProvider;
    requests: { system: string; user: string }[];
  } {
    const requests: { system: string; user: string }[] = [];
    return {
      requests,
      provider: {
        id: 'recorder:test',
        model: 'test',
        async complete(request: { system: string; user: string }) {
          requests.push({ system: request.system, user: request.user });
          return {
            content: payload,
            usage: { promptTokens: 1, completionTokens: 1 },
          };
        },
      } as unknown as LLMProvider,
    };
  }

  const TEXT = [
    '联系人：张三',
    '邮箱：zhang.san@example.com',
    '备用邮箱：alternate@example.com',
  ].join('\n');

  it('puts the contract in the system turn and the text alone in the user turn', () => {
    const compact = buildExtractionPrompt(FIELDS, 'Body text', 'compact');
    // The prefix has to be identical for every document or it cannot be cached:
    // the document itself is the only thing that may differ between calls.
    expect(compact.system).toContain('contact_name');
    expect(compact.system).toContain('Full name of the contact.');
    expect(compact.system).toContain('exact substring');
    expect(compact.user).toBe('TEXT:\n"""\nBody text\n"""');
    expect(compact.user).not.toContain('contact_name');
  });

  it('states the array flag in one word and keeps required and enum', () => {
    const compact = buildExtractionPrompt(
      [
        { name: 'tier', type: 'string', description: 'Tier.', enumValues: ['gold', 'silver'] },
        { name: 'names', type: 'person_name', description: 'People.', multi: true },
        { name: 'code', type: 'string', description: 'Code.', required: true },
      ],
      'x',
      'compact',
    );
    expect(compact.system).toContain('- tier (one of: gold|silver): Tier.');
    expect(compact.system).toContain('- names (many): People.');
    expect(compact.system).toContain('- code (required): Code.');
    // The verbose flag was 54 characters per field, which on a six-field
    // contract is a third of the field block spent repeating one instruction.
    expect(compact.system).not.toContain('list every distinct value in the text');
    expect(compact.system.length).toBeLessThan(
      buildExtractionPrompt(
        [
          { name: 'tier', type: 'string', description: 'Tier.', enumValues: ['gold', 'silver'] },
          { name: 'names', type: 'person_name', description: 'People.', multi: true },
          { name: 'code', type: 'string', description: 'Code.', required: true },
        ],
        'x',
        'explicit',
      ).system.length,
    );
  });

  it('does not ask for a confidence it does not use', () => {
    // The compact contract asks for value and evidence only. A self-reported
    // confidence is replaced by the grounding strength, which the verifier can
    // measure rather than take on trust.
    const compact = buildExtractionPrompt(FIELDS, 'x', 'compact');
    expect(compact.system).not.toContain('confidence');
    const explicit = buildExtractionPrompt(FIELDS, 'x', 'explicit');
    expect(explicit.user).toContain('confidence');
  });

  it('sends the compact request through the provider', async () => {
    const { provider, requests } = recorder(JSON.stringify({ fields: {} }));
    await extractDocument(TEXT, { fields: FIELDS, provider, promptStyle: 'compact' });
    expect(requests).toHaveLength(1);
    const [request] = requests;
    // The address resolved deterministically, so the request carries the two
    // fields the candidate layer could not answer — and the document.
    expect(request!.system).toContain('- phone: Phone number.');
    expect(request!.system).toContain('- company: Employer name.');
    expect(request!.user).toContain('zhang.san@example.com');
    expect(request!.user).not.toContain('Task: fill every listed field');
    expect(request!.user).not.toContain('Phone number.');
  });

  it('keeps the fields in the user turn when asked for the explicit style', async () => {
    const { provider, requests } = recorder(JSON.stringify({ fields: {} }));
    await extractDocument(TEXT, {
      fields: [{ name: 'department', type: 'string', description: 'Department name.' }],
      provider,
      promptStyle: 'explicit',
    });
    expect(requests[0]!.user).toContain('Department name.');
    expect(requests[0]!.system).not.toContain('Department name.');
  });

  it('derives confidence from grounding when the reply does not assert one', async () => {
    const { provider } = recorder(
      JSON.stringify({
        fields: {
          department: { value: 'Finance', evidence: '部门：Finance' },
        },
      }),
    );
    const result = await extractDocument('部门：Finance\n联系人：张三', {
      fields: [{ name: 'department', type: 'string', description: 'Department name.' }],
      provider,
      promptStyle: 'compact',
    });
    expect(result.fields.department?.status).toBe('ok');
    expect(result.fields.department?.confidence).toBeCloseTo(0.9, 5);
  });

  it('discounts a value the model did not quote', async () => {
    // One anchored quote and one value it does not cover: the value is still
    // found verbatim in the document, so it is real, but the answer is not the
    // one the model was asked for and its confidence says so.
    const { provider } = recorder(
      JSON.stringify({
        fields: {
          department: { value: ['Finance', 'Operations'], evidence: '部门：Finance' },
        },
      }),
    );
    const result = await extractDocument('部门：Finance；协作：Operations\n联系人：张三', {
      fields: [
        { name: 'department', type: 'string', description: 'Department name.', multi: true },
      ],
      provider,
      promptStyle: 'compact',
    });
    expect(result.fields.department?.value).toEqual(['Finance', 'Operations']);
    expect(result.fields.department?.confidence).toBeLessThan(0.9);
    expect(result.fields.department?.confidence).toBeGreaterThan(0.5);
  });
});

describe('extractDocument — resolved fields', () => {
  function recorder(payload: string): { provider: LLMProvider; users: string[] } {
    const users: string[] = [];
    return {
      users,
      provider: {
        id: 'recorder:test',
        model: 'test',
        async complete(request: { system: string; user: string }) {
          users.push(`${request.system}\n${request.user}`);
          return { content: payload, usage: { promptTokens: 1, completionTokens: 1 } };
        },
      } as unknown as LLMProvider,
    };
  }

  const TWO_MAILS = '联系人：张三\nzhang.san@example.com\nalternate@example.com';

  it('asks about a multi-hit email by default', async () => {
    // The old rule, kept as a guard: a second pattern hit goes to the model
    // unless the caller says otherwise, because that is what a caller who has
    // not thought about the difference will get.
    const { provider, users } = recorder(JSON.stringify({ fields: {} }));
    await extractDocument(TWO_MAILS, {
      fields: [
        { name: 'email', type: 'email', description: 'Every address.', multi: true },
        { name: 'department', type: 'string', description: 'Department name.' },
      ],
      provider,
    });
    expect(users[0]).toContain('Every address.');
  });

  it('skips an email the candidate layer already holds when asked to', async () => {
    const { provider, users } = recorder(JSON.stringify({ fields: {} }));
    await extractDocument(TWO_MAILS, {
      fields: [
        { name: 'email', type: 'email', description: 'Every address.', multi: true },
        { name: 'department', type: 'string', description: 'Department name.' },
      ],
      provider,
      askResolvedFields: false,
    });
    expect(users).toHaveLength(1);
    expect(users[0]).not.toContain('Every address.');
    expect(users[0]).toContain('Department name.');
  });

  it('still asks about a phone with two hits, because a pattern cannot veto itself', async () => {
    const { provider, users } = recorder(JSON.stringify({ fields: {} }));
    const result = await extractDocument('电话：010-12345678\n订单 20260315 金额 13800138000', {
      fields: [
        { name: 'phone', type: 'phone', description: 'Every number.', multi: true },
        { name: 'department', type: 'string', description: 'Department name.' },
      ],
      provider,
      askResolvedFields: false,
    });
    expect(users[0]).toContain('Every number.');
    // Both numbers are still in the field: without a model veto the pattern
    // layer's whole candidate list survives, which is exactly why this field is
    // not on the self-identifying list.
    expect(result.fields.phone?.value).toEqual(
      expect.arrayContaining(['01012345678', '+8613800138000']),
    );
  });

  it('resolves an email without a model call when nothing else is unresolved', async () => {
    const { provider, users } = recorder(JSON.stringify({ fields: {} }));
    const result = await extractDocument('zhang.san@example.com', {
      fields: [{ name: 'email', type: 'email', description: 'Every address.', multi: true }],
      provider,
      askResolvedFields: false,
    });
    expect(result.cost.calls).toBe(0);
    expect(users).toHaveLength(0);
    expect(result.fields.email?.value).toEqual(['zhang.san@example.com']);
  });
});

describe('the no-quote contract teaches the copy instead of buying it', () => {
  const field: FieldSpec = { name: 'address', type: 'string', description: 'Postal address.' };

  it('asks for a character-for-character copy when no evidence is wanted', () => {
    for (const style of ['compact', 'explicit'] as const) {
      const prompt = buildExtractionPrompt([field], 'x', { style, askEvidence: false });
      expect(`${prompt.system}\n${prompt.user}`).toContain('character for character');
    }
  });

  it('does not repeat the instruction when a quote already enforces it', () => {
    for (const style of ['compact', 'explicit'] as const) {
      const prompt = buildExtractionPrompt([field], 'x', { style });
      expect(`${prompt.system}\n${prompt.user}`).not.toContain('character for character');
    }
  });

  it('costs a dozen tokens in the cached prefix, not a quote per value', () => {
    const withQuote = buildExtractionPrompt([field], 'x');
    const without = buildExtractionPrompt([field], 'x', { askEvidence: false });
    expect(without.system.length).toBeLessThan(withQuote.system.length);
  });
});

describe('address extraction runs without the model', () => {
  const addressField: FieldSpec = {
    name: 'address',
    type: 'string',
    description: 'Every postal address, with street, city and postal code when present.',
    multi: true,
  };

  it('returns a normalized postal address from the pattern layer alone', async () => {
    const result = await extractDocument('14 Long Walk , Galway H91 T2F8', {
      fields: [addressField],
    });
    expect(result.cost.calls).toBe(0);
    expect(result.fields.address?.status).toBe('ok');
    expect(result.fields.address?.value).toEqual(['14 Long Walk, Galway H91 T2F8']);
    expect(result.fields.address?.extractor).toBe('pattern:address');
  });

  it('drops the consignee address when the shipper address is printed', async () => {
    const text = [
      'Shipper: Calderon Export SA',
      'Av. Principal 220, 46001 Valencia',
      '',
      'Consignee: Brightwell Retail Group',
      '18 Dock Road, Liverpool L3 4AA',
    ].join('\n');
    const result = await extractDocument(text, { fields: [addressField] });
    expect(result.fields.address?.value).toEqual(['Av. Principal 220, 46001 Valencia']);
  });

  it('drops the recipient address under a Rechnungsempfänger heading', async () => {
    const text = [
      'Bockmann Messtechnik GmbH',
      'Industriestraße 41, 44263 Dortmund',
      '',
      'Rechnungsempfänger:',
      'Hartwig Verfahrenstechnik AG',
      'Werkstraße 9, 47059 Duisburg',
    ].join('\n');
    const result = await extractDocument(text, { fields: [addressField] });
    expect(result.fields.address?.value).toEqual(['Industriestraße 41, 44263 Dortmund']);
  });
});
