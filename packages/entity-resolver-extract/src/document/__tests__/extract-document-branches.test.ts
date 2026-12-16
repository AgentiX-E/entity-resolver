import { describe, expect, it } from 'vitest';
import { extractDocument, extractDocumentFromPages } from '../extract-document.js';
import type { LLMProvider, LLMRequest } from '../providers.js';
import type { FieldSpec } from '../types.js';

/**
 * Scripted model. It stands in for the remote LLM only: every other stage of
 * the pipeline (prompting, parsing, grounding, verification) runs for real.
 */
function scriptedProvider(responses: readonly (string | Error)[]): {
  provider: LLMProvider;
  prompts: string[];
} {
  const prompts: string[] = [];
  let call = 0;
  const provider: LLMProvider = {
    id: 'scripted',
    model: 'scripted-model',
    complete(request: LLMRequest) {
      prompts.push(request.user);
      const next = responses[Math.min(call, responses.length - 1)];
      call++;
      if (next instanceof Error) return Promise.reject(next);
      return Promise.resolve({
        content: next ?? '',
        usage: { promptTokens: 11, completionTokens: 7 },
        model: 'scripted-model',
      });
    },
  };
  return { provider, prompts };
}

interface Entry {
  readonly value: unknown;
  readonly evidence?: unknown;
  readonly confidence?: unknown;
}

function payload(fields: Record<string, Entry>): string {
  return JSON.stringify({ fields });
}

/** A document whose substrings back every evidence string used below. */
const DOC = ['NOTE', '42 true 123 7 12.5 9 李 5 A 3 purple red'].join('\n');

const ALL_TYPES: readonly FieldSpec[] = [
  { name: 'email', type: 'email', description: 'email' },
  { name: 'phone', type: 'phone', description: 'phone' },
  { name: 'signed_on', type: 'date', description: 'date' },
  { name: 'id', type: 'id', description: 'id' },
  { name: 'amount', type: 'number', description: 'number' },
  { name: 'contact_name', type: 'person_name', description: 'name' },
  { name: 'company', type: 'organization', description: 'org' },
  { name: 'website', type: 'url', description: 'url' },
  { name: 'note', type: 'string', description: 'note' },
  { name: 'color', type: 'string', description: 'color', enumValues: ['red', 'blue'] },
];

describe('extractDocument — value verification per field type', () => {
  it('marks a non-string email as invalid', async () => {
    const { provider } = scriptedProvider([payload({ email: { value: 42, evidence: '42' } })]);
    const result = await extractDocument(DOC, { fields: [ALL_TYPES[0]!], provider });
    expect(result.fields.email?.status).toBe('invalid');
    expect(result.fields.email?.missingReason).toBe('invalid email syntax');
  });

  it('marks a numeric phone as non-string', async () => {
    const { provider } = scriptedProvider([payload({ phone: { value: 123, evidence: '123' } })]);
    const result = await extractDocument('code 123', { fields: [ALL_TYPES[1]!], provider });
    expect(result.fields.phone?.status).toBe('invalid');
    expect(result.fields.phone?.missingReason).toBe('non-string phone');
  });

  it('rejects a phone with too few digits', async () => {
    const { provider } = scriptedProvider([
      payload({ phone: { value: '123456', evidence: '123456' } }),
    ]);
    const result = await extractDocument('code 123456', { fields: [ALL_TYPES[1]!], provider });
    expect(result.fields.phone?.missingReason).toBe('phone has too few digits');
  });

  it('normalizes a model-provided landline without inventing a country', async () => {
    const doc = 'call 01088886666 now';
    const { provider } = scriptedProvider([
      payload({ phone: { value: '01088886666', evidence: '01088886666' } }),
    ]);
    const result = await extractDocument(doc, { fields: [ALL_TYPES[1]!], provider });
    expect(result.fields.phone?.value).toBe('01088886666');
  });

  it('marks a non-string date as invalid', async () => {
    const { provider } = scriptedProvider([payload({ signed_on: { value: 7, evidence: '7' } })]);
    const result = await extractDocument(DOC, { fields: [ALL_TYPES[2]!], provider });
    expect(result.fields.signed_on?.missingReason).toBe('unparseable or impossible date');
  });

  it('marks a non-string identifier as invalid', async () => {
    const { provider } = scriptedProvider([payload({ id: { value: 123, evidence: '123' } })]);
    const result = await extractDocument('ref 123', { fields: [ALL_TYPES[3]!], provider });
    expect(result.fields.id?.missingReason).toBe('non-string identifier');
  });

  it('rejects an identifier that fails its checksum', async () => {
    const doc = 'code 91110000MA0000000X';
    const { provider } = scriptedProvider([
      payload({ id: { value: '91110000MA0000000X', evidence: '91110000MA0000000X' } }),
    ]);
    const result = await extractDocument(doc, { fields: [ALL_TYPES[3]!], provider });
    expect(result.fields.id?.missingReason).toBe('checksum failed');
  });

  it('parses a numeric field delivered as a string', async () => {
    const doc = 'total 128';
    const { provider } = scriptedProvider([payload({ amount: { value: '128', evidence: '128' } })]);
    const result = await extractDocument(doc, { fields: [ALL_TYPES[4]!], provider });
    expect(result.fields.amount?.value).toBe(128);
  });

  it('rejects a non-numeric string in a number field', async () => {
    const doc = 'total abc';
    const { provider } = scriptedProvider([payload({ amount: { value: 'abc', evidence: 'abc' } })]);
    const result = await extractDocument(doc, { fields: [ALL_TYPES[4]!], provider });
    expect(result.fields.amount?.missingReason).toBe('not numeric');
  });

  it('rejects a boolean in a number field at the schema layer', async () => {
    const { provider } = scriptedProvider([payload({ amount: { value: true, evidence: 'true' } })]);
    const result = await extractDocument('flag true', { fields: [ALL_TYPES[4]!], provider });
    expect(result.fields.amount?.status).toBe('invalid_schema');
  });

  it('marks a non-string person name as invalid', async () => {
    const { provider } = scriptedProvider([payload({ contact_name: { value: 9, evidence: '9' } })]);
    const result = await extractDocument(DOC, { fields: [ALL_TYPES[5]!], provider });
    expect(result.fields.contact_name?.missingReason).toBe('non-string name');
  });

  it('rejects a one-character person name', async () => {
    const { provider } = scriptedProvider([
      payload({ contact_name: { value: '李', evidence: '李' } }),
    ]);
    const result = await extractDocument('name 李', { fields: [ALL_TYPES[5]!], provider });
    expect(result.fields.contact_name?.missingReason).toBe('name too short');
  });

  it('marks a non-string organization as invalid', async () => {
    const { provider } = scriptedProvider([payload({ company: { value: 5, evidence: '5' } })]);
    const result = await extractDocument('no 5', { fields: [ALL_TYPES[6]!], provider });
    expect(result.fields.company?.missingReason).toBe('non-string organization');
  });

  it('rejects a one-character organization', async () => {
    const doc = 'org 北 branch';
    const { provider } = scriptedProvider([payload({ company: { value: '北', evidence: '北' } })]);
    const result = await extractDocument(doc, { fields: [ALL_TYPES[6]!], provider });
    expect(result.fields.company?.missingReason).toBe('organization too short');
  });

  it('coerces a numeric url to a string', async () => {
    const { provider } = scriptedProvider([payload({ website: { value: 3, evidence: '3' } })]);
    const result = await extractDocument('link 3', { fields: [ALL_TYPES[7]!], provider });
    expect(result.fields.website?.value).toBe('3');
    expect(result.fields.website?.confidence).toBeLessThan(1);
  });

  it('marks a boolean url as invalid', async () => {
    const { provider } = scriptedProvider([
      payload({ website: { value: true, evidence: 'true' } }),
    ]);
    const result = await extractDocument('flag true', { fields: [ALL_TYPES[7]!], provider });
    expect(result.fields.website?.missingReason).toBe('non-string value');
  });

  it('rejects a value that is not in the declared enum', async () => {
    const { provider } = scriptedProvider([
      payload({ color: { value: 'purple', evidence: 'purple' } }),
    ]);
    const result = await extractDocument('shade purple', { fields: [ALL_TYPES[9]!], provider });
    expect(result.fields.color?.status).toBe('invalid_schema');
    expect(result.fields.color?.missingReason).toBe('model payload violated the field schema');
  });

  it('accepts a value inside the declared enum', async () => {
    const { provider } = scriptedProvider([payload({ color: { value: 'red', evidence: 'red' } })]);
    const result = await extractDocument('shade red', { fields: [ALL_TYPES[9]!], provider });
    expect(result.fields.color?.value).toBe('red');
  });
});

describe('extractDocument — model payload shapes', () => {
  const noteField: readonly FieldSpec[] = [
    { name: 'note', type: 'string', description: 'free text' },
  ];

  it('marks a null value as invalid rather than missing', async () => {
    const { provider } = scriptedProvider([payload({ note: { value: null, evidence: 'NOTE' } })]);
    const result = await extractDocument('NOTE here', { fields: noteField, provider });
    expect(result.fields.note?.status).toBe('missing');
    expect(result.fields.note?.missingReason).toBe('no grounded candidate');
  });

  it('does not report a null value as an answer, whatever the evidence', async () => {
    const { provider } = scriptedProvider([
      payload({ note: { value: null, evidence: [], confidence: 0.9 } }),
    ]);
    const result = await extractDocument('NOTE here', { fields: noteField, provider });
    expect(result.fields.note?.status).toBe('missing');
  });

  it('reports a schema violation even when the evidence list is empty', async () => {
    const { provider } = scriptedProvider([
      payload({ note: { value: { nested: true }, evidence: [], confidence: 0.9 } }),
    ]);
    const result = await extractDocument('NOTE here', {
      fields: noteField,
      provider,
      reaskOnInvalid: false,
    });
    expect(result.fields.note?.status).toBe('invalid_schema');
  });

  it('reports a value without evidence as unaligned, not as an absence', async () => {
    const { provider } = scriptedProvider([payload({ note: { value: 'here' } })]);
    const result = await extractDocument('NOTE here', { fields: noteField, provider });
    // The document does state the value; the model simply did not quote it.
    // Calling that "missing" would hide an unverifiable answer.
    expect(result.fields.note?.status).toBe('unaligned');
    expect(result.fields.note?.missingReason).toContain('not grounded');
  });

  it('penalizes evidence that does not support the value', async () => {
    const { provider } = scriptedProvider([
      payload({ note: { value: 'elsewhere', evidence: 'NOTE' } }),
    ]);
    const result = await extractDocument('NOTE here', { fields: noteField, provider });
    expect(result.fields.note?.status).toBe('unaligned');
    expect(result.fields.note?.confidence).toBe(0);
  });

  it('uses an explicit confidence when the model supplies one', async () => {
    const { provider } = scriptedProvider([
      payload({ note: { value: 'here', evidence: 'here', confidence: 0.42 } }),
    ]);
    const result = await extractDocument('NOTE here', { fields: noteField, provider });
    expect(result.fields.note?.status).toBe('abstained');
    expect(result.fields.note?.confidence).toBeCloseTo(0.42, 5);
  });

  it('joins an array value when checking whether the evidence supports it', async () => {
    const { provider } = scriptedProvider([
      payload({ tags: { value: ['alpha', 'beta'], evidence: 'alpha beta', confidence: 0.9 } }),
    ]);
    const result = await extractDocument('NOTE alpha beta', {
      fields: [{ name: 'tags', type: 'string', description: 'x', multi: true }],
      provider,
    });
    expect(result.fields.tags?.value).toStrictEqual(['alpha', 'beta']);
  });

  it('reads a field answered as a list of value/evidence entries', async () => {
    const { provider } = scriptedProvider([
      JSON.stringify({
        fields: {
          tags: [
            { value: 'alpha', evidence: 'alpha' },
            { value: 'beta', evidence: 'beta' },
          ],
        },
      }),
    ]);
    const result = await extractDocument('NOTE alpha beta', {
      fields: [{ name: 'tags', type: 'string', description: 'x', multi: true }],
      provider,
    });
    expect(result.fields.tags?.status).toBe('ok');
    expect(result.fields.tags?.value).toStrictEqual(['alpha', 'beta']);
  });

  it('reads a scalar field answered as a one-entry list', async () => {
    const { provider } = scriptedProvider([
      JSON.stringify({ fields: { note: [{ value: 'here', evidence: 'NOTE' }] } }),
    ]);
    const result = await extractDocument('NOTE here', { fields: noteField, provider });
    expect(result.fields.note?.status).toBe('ok');
    expect(result.fields.note?.value).toBe('here');
  });

  it('flags a schema violation instead of inventing a value', async () => {
    const { provider } = scriptedProvider([
      JSON.stringify({ fields: { note: { value: ['a'], evidence: 'NOTE' } }, extra: 1 }),
    ]);
    const result = await extractDocument('NOTE here', { fields: noteField, provider });
    expect(result.fields.note?.status).toBe('invalid_schema');
  });
});

describe('extractDocument — transport behaviour', () => {
  it('records a non-Error rejection without losing the message', async () => {
    const provider: LLMProvider = {
      id: 'bad',
      model: 'bad',
      // A bare-string rejection is what several HTTP clients produce; the
      // extractor must keep the message instead of dropping the attempt.
      // eslint-disable-next-line @typescript-eslint/prefer-promise-reject-errors
      complete: () => Promise.reject('socket closed'),
    };
    const result = await extractDocument('NOTE 42 here', {
      fields: [{ name: 'note', type: 'string', description: 'x' }],
      provider,
    });
    expect(result.fields.note?.status).toBe('missing');
    expect(result.fields.note?.missingReason).toBe('socket closed');
  });

  it('sends a repair request when the payload is unparseable', async () => {
    const { provider, prompts } = scriptedProvider([
      'not json at all',
      payload({ note: { value: 'here', evidence: 'here' } }),
    ]);
    const result = await extractDocument('NOTE here', {
      fields: [{ name: 'note', type: 'string', description: 'x' }],
      provider,
      maxTokensPerCall: 64,
      pricing: { inputPerMillionUsd: 1, outputPerMillionUsd: 2 },
    });
    expect(prompts).toHaveLength(2);
    expect(result.fields.note?.value).toBe('here');
    expect(result.cost.calls).toBe(2);
    expect(result.cost.estimatedUsd).toBeGreaterThan(0);
  });

  it('does not repair when re-asking is disabled', async () => {
    const { provider, prompts } = scriptedProvider(['not json at all']);
    const result = await extractDocument('NOTE here', {
      fields: [{ name: 'note', type: 'string', description: 'x' }],
      provider,
      reaskOnInvalid: false,
    });
    expect(prompts).toHaveLength(1);
    expect(result.fields.note?.status).toBe('invalid_schema');
  });
});

describe('extractDocument — chunk selection', () => {
  const longDoc = `${'a'.repeat(200)} contact zz@example.com ${'b'.repeat(200)}`;

  it('skips the model entirely when the chunk budget is zero', async () => {
    const { provider, prompts } = scriptedProvider([payload({})]);
    const result = await extractDocument(longDoc, {
      fields: [{ name: 'contact_name', type: 'person_name', description: 'x' }],
      provider,
      maxLlmChunks: 0,
    });
    expect(prompts).toHaveLength(0);
    expect(result.cost.calls).toBe(0);
  });

  it('keeps one oversized chunk rather than sending nothing', async () => {
    const { provider, prompts } = scriptedProvider([payload({})]);
    await extractDocument(longDoc, {
      fields: [{ name: 'contact_name', type: 'person_name', description: 'x' }],
      provider,
      maxLlmChars: 200,
    });
    expect(prompts).toHaveLength(1);
  });

  it('ranks chunks with an embedding provider when one is supplied', async () => {
    const { provider, prompts } = scriptedProvider([payload({})]);
    const embedded: string[][] = [];
    const result = await extractDocument(longDoc, {
      fields: [{ name: 'contact_name', type: 'person_name', description: 'x' }],
      provider,
      chunking: { maxChars: 120, overlapChars: 0 },
      maxLlmChunks: 1,
      embeddingProvider: {
        id: 'stub',
        model: 'stub',
        dimensions: 2,
        embed(texts) {
          embedded.push([...texts]);
          return Promise.resolve(texts.map(() => [1, 0]));
        },
      },
    });
    expect(embedded[0]?.length).toBeGreaterThan(2);
    expect(prompts).toHaveLength(1);
    expect(result.chunks).toBeGreaterThan(1);
  });

  it('stops calling the model once every field is grounded', async () => {
    const doc = ['first block zz@example.com', 'second block', 'third block'].join('\n\n');
    const { provider, prompts } = scriptedProvider([
      payload({ note: { value: 'second', evidence: 'second', confidence: 0.95 } }),
    ]);
    await extractDocument(doc, {
      fields: [{ name: 'note', type: 'string', description: 'x' }],
      provider,
      chunking: { maxChars: 20, overlapChars: 0 },
      maxLlmChunks: 5,
    });
    expect(prompts).toHaveLength(1);
  });

  it('keeps asking later chunks for a multi-valued field', async () => {
    // A multi-valued field is not complete after one value: a notice that names
    // two contacts states one in each paragraph, and the second lives in the
    // chunk the loop used to skip.
    const doc = ['first block alpha@example.com', 'second block beta@example.com'].join('\n\n');
    const { provider, prompts } = scriptedProvider([
      payload({
        emails: { value: ['alpha@example.com'], evidence: ['alpha@example.com'], confidence: 0.9 },
      }),
      payload({
        emails: { value: ['beta@example.com'], evidence: ['beta@example.com'], confidence: 0.9 },
      }),
    ]);
    const result = await extractDocument(doc, {
      fields: [
        {
          name: 'emails',
          type: 'email',
          description: 'every email',
          multi: true,
          threshold: 0.5,
        },
      ],
      provider,
      chunking: { maxChars: 25, overlapChars: 0 },
      maxLlmChunks: 5,
    });
    expect(prompts.length).toBeGreaterThan(1);
    expect(result.fields.emails?.value).toStrictEqual(['alpha@example.com', 'beta@example.com']);
  });
});

describe('extractDocument — model reply observer', () => {
  it('reports every reply verbatim, including one the pipeline rejects', async () => {
    const doc = ['first block alpha@example.com', 'second block beta@example.com'].join('\n\n');
    const scripted = payload({
      emails: { value: ['alpha@example.com'], evidence: ['alpha@example.com'], confidence: 0.9 },
    });
    const { provider } = scriptedProvider([scripted, 'not json at all']);
    const seen: { call: number; chunkIndex: number; content: string }[] = [];
    await extractDocument(doc, {
      fields: [
        { name: 'emails', type: 'email', description: 'every email', multi: true, threshold: 0.5 },
      ],
      provider,
      chunking: { maxChars: 25, overlapChars: 0 },
      maxLlmChunks: 5,
      onModelResponse: (event) => {
        seen.push({ call: event.call, chunkIndex: event.chunkIndex, content: event.content });
      },
    });
    // The unparseable reply is exactly the one a diagnosis needs to see, and
    // the contract-violation retry is a reply like any other.
    expect(seen[0]?.content).toBe(scripted);
    expect(seen[1]?.content).toBe('not json at all');
    expect(seen[2]?.content).toBe('not json at all');
    expect(seen.map((event) => event.call)).toEqual([1, 2, 3]);
  });
});

describe('extractDocument — verified model answers outrank pattern matches', () => {
  const phones: readonly FieldSpec[] = [
    { name: 'phones', type: 'phone', description: 'numbers', multi: true, threshold: 0.5 },
  ];
  const text = 'Invoice 2026-0417 total 8420\nTel: 0161 555 0134';

  it('does not pay for a model once the pattern leaves one real number', async () => {
    // The invoice number used to be a second candidate, so this field went to
    // the model on every document. With the lookalike filtered out the pattern
    // is unambiguous and the call costs nothing.
    const { provider, prompts } = scriptedProvider([
      payload({
        phones: { value: ['0161 555 0134'], evidence: ['0161 555 0134'], confidence: 0.9 },
      }),
    ]);
    const result = await extractDocument(text, { fields: phones, provider });
    expect(prompts).toHaveLength(0);
    expect(result.fields.phones?.value).toStrictEqual(['01615550134']);
    expect(result.fields.phones?.extractor).toBe('pattern:phone');
  });

  it('keeps only the pattern matches the model confirms', async () => {
    const twoNumbers = 'Tel: 0161 555 0134 or 020 7946 0321';
    const { provider, prompts } = scriptedProvider([
      payload({
        phones: { value: ['0161 555 0134'], evidence: ['0161 555 0134'], confidence: 0.9 },
      }),
    ]);
    const result = await extractDocument(twoNumbers, { fields: phones, provider });
    // Two candidates in the text: the model read the document and confirmed
    // one, and the unconfirmed one must not come back through the pattern
    // layer. The surviving value is still traced to the layer that produced its
    // span — the model vetoed, it did not supply the number.
    expect(prompts).toHaveLength(1);
    expect(result.fields.phones?.value).toStrictEqual(['01615550134']);
    expect(result.fields.phones?.extractor).toBe('pattern:phone');
  });

  it('rejects a mail domain offered as an organization name', async () => {
    // `calder-group.com` occurs verbatim in the letter, so grounding accepts
    // it; the organization field must still not hold an address fragment.
    const orgs: readonly FieldSpec[] = [
      { name: 'orgs', type: 'organization', description: 'names', multi: true, threshold: 0.5 },
    ];
    const text = 'Write to alison.reyes@calder-group.com about the filing.';
    const { provider } = scriptedProvider([
      payload({
        orgs: { value: ['calder-group.com'], evidence: 'calder-group.com', confidence: 0.9 },
      }),
    ]);
    const result = await extractDocument(text, { fields: orgs, provider });
    expect(result.fields.orgs?.status).not.toBe('ok');
    expect(result.fields.orgs?.value).toBeNull();
  });

  it('keeps a pattern organization the model did not mention', async () => {
    // A legal-name suffix is precise evidence; a model that omits one of two
    // organizations has not said the other is not there. The reasoning tier
    // dropped `Petrov Import LLC` this way, and the pattern layer had found it.
    const orgs: readonly FieldSpec[] = [
      { name: 'orgs', type: 'organization', description: 'names', multi: true, threshold: 0.5 },
    ];
    // The second name sits on a line of its own. Labelling it `Carrier:` would
    // hand it to the other party and the scope rule would remove it — the
    // manifest case below tests that on purpose, and what this test measures is
    // the pattern layer's recall, not the label.
    const text = 'Shipper: Petrov Import LLC\nNordwind Freight';
    const { provider } = scriptedProvider([
      payload({
        orgs: { value: ['Nordwind Freight'], evidence: 'Nordwind Freight', confidence: 0.9 },
      }),
    ]);
    const result = await extractDocument(text, { fields: orgs, provider });
    expect(result.fields.orgs?.value).toStrictEqual(['Petrov Import LLC', 'Nordwind Freight']);
  });

  it('keeps every pattern match when the model reports nothing', async () => {
    const result = await extractDocument(text, { fields: phones });
    expect(result.fields.phones?.status).toBe('ok');
    expect((result.fields.phones?.value as string[]).length).toBeGreaterThan(0);
    expect(result.fields.phones?.extractor).toBe('pattern:phone');
  });

  it('rejects a number the document labels as a patient identifier', async () => {
    // Two real numbers make the pattern layer consult the model. The weak tier
    // reads a third number straight off the page even though its line says
    // `Patient ID`; that span is not a phone and must not survive grounding.
    const labelled = [
      'Oakfield Dental Practice',
      'Appointment line: 0161 555 0170',
      'Out of hours: 07700 900123 (mobile)',
      'Patient ID: 07700 900456',
    ].join('\n');
    const { provider } = scriptedProvider([
      payload({
        phones: {
          value: ['0161 555 0170', '07700 900123', '07700 900456'],
          evidence: ['0161 555 0170', '07700 900123', 'Patient ID: 07700 900456'],
          confidence: 0.9,
        },
      }),
    ]);
    const result = await extractDocument(labelled, { fields: phones, provider });
    expect(result.fields.phones?.value).toStrictEqual(['01615550170', '07700900123']);
  });

  it('rejects Chinese identifier labels but keeps the telephone lines', async () => {
    const labelled = [
      '住院登记单',
      '患者：赵敏',
      '住院号：13957186620',
      '科室电话：0571 8888 2200',
      '总机：0571 8888 2201',
    ].join('\n');
    const { provider } = scriptedProvider([
      payload({
        phones: {
          value: ['13957186620', '0571 8888 2200', '0571 8888 2201'],
          evidence: ['住院号：13957186620', '0571 8888 2200', '0571 8888 2201'],
          confidence: 0.9,
        },
      }),
    ]);
    const result = await extractDocument(labelled, { fields: phones, provider });
    expect(result.fields.phones?.value).toStrictEqual(['057188882200', '057188882201']);
  });

  it('keeps a number that also occurs outside an identifier label', async () => {
    // `07700 900456` is a patient ID on one line and a dialled number on a
    // bare line. One non-identifier occurrence is enough to keep it: the veto
    // applies only when every occurrence is identifier-labelled.
    const mixed = ['Tel: 0161 555 0170', 'Patient ID: 07700 900456', '07700 900456'].join('\n');
    const { provider } = scriptedProvider([
      payload({
        phones: {
          value: ['0161 555 0170', '07700 900456'],
          evidence: ['0161 555 0170', '07700 900456'],
          confidence: 0.9,
        },
      }),
    ]);
    const result = await extractDocument(mixed, { fields: phones, provider });
    expect(result.fields.phones?.value).toStrictEqual(['01615550170', '07700900456']);
  });
});

describe('extractDocument — evidence spans', () => {
  const roles: readonly FieldSpec[] = [
    { name: 'roles', type: 'string', description: 'job titles', multi: true, threshold: 0.5 },
  ];
  const twoRoles = 'Reception lead: Head of Ops.\nEscalations: Chief of Staff';

  it('accepts one quote per value when the values are in different sections', async () => {
    const { provider } = scriptedProvider([
      payload({
        roles: {
          value: ['Head of Ops', 'Chief of Staff'],
          evidence: ['Reception lead: Head of Ops', 'Escalations: Chief of Staff'],
          confidence: 0.9,
        },
      }),
    ]);
    const result = await extractDocument(twoRoles, { fields: roles, provider });
    expect(result.fields.roles?.status).toBe('ok');
    expect(result.fields.roles?.value).toStrictEqual(['Head of Ops', 'Chief of Staff']);
  });

  it('drops a value that no quote supports instead of failing the field', async () => {
    const { provider } = scriptedProvider([
      payload({
        roles: {
          value: ['Head of Ops', 'Chief of Staff', 'Chief Executive'],
          evidence: ['Reception lead: Head of Ops', 'Escalations: Chief of Staff'],
          confidence: 0.9,
        },
      }),
    ]);
    const result = await extractDocument(twoRoles, { fields: roles, provider });
    expect(result.fields.roles?.status).toBe('ok');
    expect(result.fields.roles?.value).toStrictEqual(['Head of Ops', 'Chief of Staff']);
    // Partial support is not full confidence.
    expect(result.fields.roles?.confidence).toBeLessThan(0.9);
  });

  it('accepts a value the model did not quote but the document states', async () => {
    const { provider } = scriptedProvider([
      payload({
        roles: {
          value: ['Head of Ops', 'Chief of Staff'],
          evidence: ['Reception lead: Head of Ops'],
          confidence: 0.9,
        },
      }),
    ]);
    const result = await extractDocument(twoRoles, { fields: roles, provider });
    expect(result.fields.roles?.status).toBe('ok');
    expect(result.fields.roles?.value).toStrictEqual(['Head of Ops', 'Chief of Staff']);
    // The second value is located in the text, not quoted, so it costs
    // confidence rather than being thrown away.
    expect(result.fields.roles?.confidence).toBeLessThan(0.9);
  });

  it('accepts a located value when the quote does not occur in the document', async () => {
    // A paraphrased quote is a bad quotation, not necessarily a bad value.
    // `Head of Ops` occurs verbatim in the document, so the value is located on
    // its own occurrence at the unquoted weight: 0.9 * 0.85.
    const { provider } = scriptedProvider([
      payload({
        roles: { value: ['Head of Ops'], evidence: ['not in the text'], confidence: 0.9 },
      }),
    ]);
    const result = await extractDocument(twoRoles, { fields: roles, provider });
    expect(result.fields.roles?.status).toBe('ok');
    expect(result.fields.roles?.value).toStrictEqual(['Head of Ops']);
    expect(result.fields.roles?.confidence).toBeCloseTo(0.765, 3);
  });

  it('keeps a single located string when the quote is paraphrased', async () => {
    const { provider } = scriptedProvider([
      payload({
        roles: { value: 'Head of Ops', evidence: 'a different sentence' },
      }),
    ]);
    const result = await extractDocument(twoRoles, { fields: roles, provider });
    expect(result.fields.roles?.status).toBe('ok');
    expect(result.fields.roles?.value).toStrictEqual(['Head of Ops']);
    // No confidence supplied: the grounding default (0.9) is discounted by the
    // unquoted weight (0.85).
    expect(result.fields.roles?.confidence).toBeCloseTo(0.765, 3);
  });

  it('scales a partly located multi-value answer when every quote is paraphrased', async () => {
    const { provider } = scriptedProvider([
      payload({
        roles: {
          value: ['Head of Ops', 'Chief of Staff', 'Chief Executive'],
          evidence: ['paraphrased'],
        },
      }),
    ]);
    const result = await extractDocument(twoRoles, { fields: roles, provider });
    expect(result.fields.roles?.status).toBe('ok');
    expect(result.fields.roles?.value).toStrictEqual(['Head of Ops', 'Chief of Staff']);
    expect(result.fields.roles?.confidence).toBeCloseTo(0.9 * 0.85 * (2 / 3), 3);
  });

  it('still reports unaligned when neither the quote nor the value is in the document', async () => {
    const { provider } = scriptedProvider([
      payload({
        roles: { value: ['Chief Executive'], evidence: ['not in the text'], confidence: 0.9 },
      }),
    ]);
    const result = await extractDocument(twoRoles, { fields: roles, provider });
    expect(result.fields.roles?.status).toBe('unaligned');
    expect(result.fields.roles?.confidence).toBe(0);
  });

  it('drops a value whose only occurrence is inside another field’s evidence', async () => {
    const { provider } = scriptedProvider([
      payload({
        roles: {
          value: ['Head of Ops', 'Chief of Staff'],
          evidence: ['Reception lead: Head of Ops'],
        },
        summary: {
          value: 'Escalations: Chief of Staff',
          evidence: 'Escalations: Chief of Staff',
        },
      }),
    ]);
    const result = await extractDocument(twoRoles, {
      fields: [roles[0]!, { name: 'summary', type: 'string', description: 'summary' }],
      provider,
    });
    expect(result.fields.roles?.value).toStrictEqual(['Head of Ops']);
    expect(result.fields.summary?.value).toBe('Escalations: Chief of Staff');
  });

  it('keeps a located value that also occurs outside the other field’s evidence', async () => {
    const text = `${twoRoles}\nChief of Staff chairs the review`;
    const { provider } = scriptedProvider([
      payload({
        roles: {
          value: ['Head of Ops', 'Chief of Staff'],
          evidence: ['Reception lead: Head of Ops'],
        },
        summary: {
          value: 'Escalations: Chief of Staff',
          evidence: 'Escalations: Chief of Staff',
        },
      }),
    ]);
    const result = await extractDocument(text, {
      fields: [roles[0]!, { name: 'summary', type: 'string', description: 'summary' }],
      provider,
    });
    expect(result.fields.roles?.value).toStrictEqual(['Head of Ops', 'Chief of Staff']);
  });

  it('keeps a phone inside another field’s contact-block quote', async () => {
    const text = 'Nadia Haddad | Stall Manager | Cedar Kitchen | 020 7946 0341';
    const { provider } = scriptedProvider([
      payload({
        contact_name: { value: 'Nadia Haddad', evidence: text },
        phones: { value: ['020 7946 0341'], evidence: 'not in the text' },
      }),
    ]);
    const result = await extractDocument(text, {
      fields: [
        { name: 'contact_name', type: 'person_name', description: 'name' },
        { name: 'phones', type: 'phone', description: 'phone', multi: true },
      ],
      provider,
    });
    expect(result.fields.phones?.value).toStrictEqual(['02079460341']);
  });

  it('drops purchase-order role labels from a job-title answer', async () => {
    const text = [
      '采购订单确认',
      '订货人：王芳',
      '收货人：刘洋',
      '供应商联系人：何静，客户经理',
    ].join('\n');
    const { provider } = scriptedProvider([
      payload({
        job_title: {
          value: ['订货人', '收货人', '客户经理'],
          evidence: ['订货人：王芳', '收货人：刘洋', '供应商联系人：何静，客户经理'],
        },
      }),
    ]);
    const result = await extractDocument(text, {
      fields: [{ name: 'job_title', type: 'string', description: 'job title', multi: true }],
      provider,
    });
    expect(result.fields.job_title?.value).toStrictEqual(['客户经理']);
  });
});

describe('extractDocument — a single value the pipeline refuses', () => {
  it('reports the verification failure, not a generic absence', async () => {
    // "12345" is in the text and grounded, but it is not a telephone number the
    // normalizer will accept: the caller must see why, not a generic absence.
    const { provider } = scriptedProvider([
      payload({ phone: { value: '12345', evidence: 'code 12345', confidence: 0.9 } }),
    ]);
    const result = await extractDocument('code 12345 here', {
      fields: [{ name: 'phone', type: 'phone', description: 'phone', threshold: 0.5 }],
      provider,
    });
    expect(result.fields.phone?.status).toBe('invalid');
    expect(result.fields.phone?.extractor).toBe('llm');
    expect(result.fields.phone?.missingReason).toBeDefined();
  });
});

describe('extractDocument — every option set at once', () => {
  it('runs with chunking, budget, pricing and an embedding ranker supplied', async () => {
    // Each option has a default; supplying all of them at once exercises the
    // other side of every default and is how the option surface is kept honest.
    const doc = ['alpha zz@example.com', 'beta yy@example.com'].join('\n\n');
    const { provider, prompts } = scriptedProvider([
      payload({ note: { value: 'beta', evidence: 'beta', confidence: 0.95 } }),
    ]);
    const result = await extractDocument(doc, {
      fields: [{ name: 'note', type: 'string', description: 'x' }],
      provider,
      chunking: { maxChars: 20, overlapChars: 0, minChars: 1 },
      maxLlmChunks: 2,
      maxLlmChars: 2000,
      minConfidence: 0.5,
      reaskOnInvalid: false,
      schemaVersion: '2.0.0',
      maxTokensPerCall: 512,
      pricing: { inputPerMillionUsd: 0.27, outputPerMillionUsd: 1.1 },
      embeddingProvider: {
        id: 'stub',
        model: 'stub',
        dimensions: 2,
        embed(texts) {
          return Promise.resolve(texts.map(() => [1, 0]));
        },
      },
      onModelResponse: () => undefined,
    });
    expect(result.schemaVersion).toBe('2.0.0');
    expect(result.cost.calls).toBeGreaterThan(0);
    expect(result.cost.estimatedUsd).toBeGreaterThan(0);
    expect(prompts.length).toBeGreaterThan(0);
    expect(result.chunks).toBeGreaterThan(1);
  });
});

describe('extractDocument — completion budget', () => {
  /** Provider that records the request so the cap can be asserted. */
  function recordingProvider(content: string): {
    provider: LLMProvider;
    calls: LLMRequest[];
  } {
    const calls: LLMRequest[] = [];
    return {
      calls,
      provider: {
        id: 'recording',
        model: 'recording',
        complete(request: LLMRequest) {
          calls.push(request);
          return Promise.resolve({
            content,
            usage: { promptTokens: 1, completionTokens: 1 },
            model: 'recording',
          });
        },
      },
    };
  }

  it('sizes the cap to the number of fields asked for', async () => {
    // A six-field answer with evidence spans does not fit in the provider's
    // 800-token default; a cut reply loses the whole document.
    const { provider, calls } = recordingProvider(payload({ tags: { value: [] } }));
    await extractDocument('some text here', {
      fields: [
        { name: 'tags', type: 'string', description: 'x' },
        { name: 'notes', type: 'string', description: 'y' },
      ],
      provider,
    });
    expect(calls[0]?.maxTokens).toBeGreaterThanOrEqual(700);
  });

  it('honours an explicit cap', async () => {
    const { provider, calls } = recordingProvider(payload({ tags: { value: [] } }));
    await extractDocument('some text here', {
      fields: [{ name: 'tags', type: 'string', description: 'x' }],
      provider,
      maxTokensPerCall: 123,
    });
    expect(calls[0]?.maxTokens).toBe(123);
  });
});

describe('extractDocument — a reply cut at the token cap', () => {
  /** Provider whose first reply is truncated, then answers in full. */
  function truncatingProvider(): { provider: LLMProvider; caps: number[] } {
    const caps: number[] = [];
    let call = 0;
    const provider: LLMProvider = {
      id: 'truncating',
      model: 'truncating',
      complete(request: LLMRequest) {
        caps.push(request.maxTokens ?? 0);
        call++;
        if (call === 1) {
          return Promise.resolve({
            content: '',
            usage: { promptTokens: 40, completionTokens: 900 },
            model: 'truncating',
            finishReason: 'length',
          });
        }
        return Promise.resolve({
          content: payload({ tags: { value: ['kappa'], evidence: 'kappa', confidence: 0.9 } }),
          usage: { promptTokens: 40, completionTokens: 20 },
          model: 'truncating',
          finishReason: 'stop',
        });
      },
    };
    return { provider, caps };
  }

  it('buys more room and asks again instead of losing the document', async () => {
    const { provider, caps } = truncatingProvider();
    const result = await extractDocument('tag kappa', {
      fields: [{ name: 'tags', type: 'string', description: 'x', multi: true, threshold: 0.5 }],
      provider,
    });
    expect(caps).toHaveLength(2);
    expect(caps[1]).toBeGreaterThan(caps[0]!);
    expect(result.fields.tags?.value).toStrictEqual(['kappa']);
    // Both calls are paid for and reported.
    expect(result.cost.calls).toBe(2);
    expect(result.cost.completionTokens).toBe(920);
  });

  it('gives up after one roomier attempt rather than paying for a repair', async () => {
    const caps: number[] = [];
    const provider: LLMProvider = {
      id: 'always-truncated',
      model: 'always-truncated',
      complete(request: LLMRequest) {
        caps.push(request.maxTokens ?? 0);
        return Promise.resolve({
          content: '',
          usage: { promptTokens: 40, completionTokens: 900 },
          model: 'always-truncated',
          finishReason: 'length',
        });
      },
    };
    const result = await extractDocument('tag lambda', {
      fields: [{ name: 'tags', type: 'string', description: 'x', multi: true, threshold: 0.5 }],
      provider,
    });
    // An empty reply is escalated to the ceiling in one step, and then the
    // pipeline stops. Doubling a budget that was entirely spent on thinking
    // bought nothing (measured: three calls, three empty replies, one lost
    // document), and a repair round has no reply to repair.
    expect(caps).toEqual([450, 8192]);
    expect(result.cost.calls).toBe(2);
    expect(result.fields.tags?.status).toBe('missing');
    expect(result.fields.tags?.missingReason).toContain('completion budget exhausted');
  });
});

describe('extractDocument — payload edge shapes', () => {
  const tags: readonly FieldSpec[] = [
    { name: 'tags', type: 'string', description: 'labels', multi: true, threshold: 0.5 },
  ];

  it('upgrades a repeated value to its most confident answer', async () => {
    // Two chunks see the same tag; the second is surer of it. The store keeps
    // one entry and the higher confidence, not two rows.
    const { provider } = scriptedProvider([
      payload({ tags: { value: ['eta'], evidence: 'eta', confidence: 0.6 } }),
      payload({ tags: { value: ['eta'], evidence: 'eta', confidence: 0.95 } }),
    ]);
    const result = await extractDocument('first eta block\n\nsecond eta block', {
      fields: tags,
      provider,
      chunking: { maxChars: 20, overlapChars: 0 },
      maxLlmChunks: 3,
    });
    expect(result.fields.tags?.value).toStrictEqual(['eta']);
    expect(result.fields.tags?.confidence).toBeGreaterThanOrEqual(0.9);
  });

  it('defaults a missing confidence instead of discarding the answer', async () => {
    const { provider } = scriptedProvider([
      payload({ tags: { value: ['theta'], evidence: ['tag theta'] } }),
    ]);
    const result = await extractDocument('tag theta', {
      fields: tags,
      provider,
      minConfidence: 0.4,
    });
    expect(result.fields.tags?.status).toBe('ok');
    expect(result.fields.tags?.value).toStrictEqual(['theta']);
    // No confidence in the payload: the verifier falls back to the grounding
    // strength rather than to a prior. A model that quoted the value is at 0.9;
    // one that did not is discounted by the quote weight. The number is now
    // something the pipeline measured instead of something the model asserted.
    expect(result.fields.tags?.confidence).toBeCloseTo(0.9, 6);
  });

  it('treats an answer with no evidence at all as unaligned', async () => {
    // No span means nothing to anchor: the answer is unverifiable even when
    // the value happens to occur in the text.
    const { provider } = scriptedProvider([payload({ tags: { value: ['theta'], evidence: [] } })]);
    const result = await extractDocument('tag theta', {
      fields: tags,
      provider,
      minConfidence: 0.4,
    });
    expect(result.fields.tags?.status).toBe('unaligned');
  });

  it('reports a structurally invalid payload instead of an absence', async () => {
    const { provider } = scriptedProvider([payload({ tags: { value: { nested: true } } })]);
    const result = await extractDocument('tag iota', {
      fields: tags,
      provider,
      reaskOnInvalid: false,
    });
    expect(result.fields.tags?.status).toBe('invalid_schema');
    expect(result.fields.tags?.missingReason).toContain('schema');
  });
});

describe('extractDocument — multi-valued fields', () => {
  const multiField: readonly FieldSpec[] = [
    { name: 'tags', type: 'string', description: 'labels', multi: true },
  ];

  it('collects model-provided values and de-duplicates them', async () => {
    const { provider } = scriptedProvider([
      payload({ tags: { value: ['beta', 'beta'], evidence: 'beta', confidence: 0.95 } }),
    ]);
    const result = await extractDocument('tag beta', { fields: multiField, provider });
    expect(result.fields.tags?.value).toStrictEqual(['beta']);
    expect(result.fields.tags?.extractor).toBe('llm');
  });

  it('reads a scalar answer for a multi-valued field as a one-element list', async () => {
    const { provider } = scriptedProvider([
      payload({ tags: { value: 'gamma', evidence: 'gamma', confidence: 0.95 } }),
    ]);
    const result = await extractDocument('tag gamma', { fields: multiField, provider });
    expect(result.fields.tags?.status).toBe('ok');
    expect(result.fields.tags?.value).toStrictEqual(['gamma']);
  });

  it('abstains a multi field below the threshold', async () => {
    const { provider } = scriptedProvider([
      payload({ tags: { value: ['delta'], evidence: 'delta', confidence: 0.2 } }),
    ]);
    const result = await extractDocument('tag delta', {
      fields: multiField,
      provider,
      minConfidence: 0.9,
    });
    expect(result.fields.tags?.status).toBe('abstained');
    expect(result.fields.tags?.provenance).toStrictEqual({});
  });

  it('reports a multi value as missing when nothing is grounded', async () => {
    const { provider } = scriptedProvider([payload({})]);
    const result = await extractDocument('no labels here', { fields: multiField, provider });
    expect(result.fields.tags?.status).toBe('missing');
  });
});

describe('extractDocument — provenance on paged input', () => {
  it('reports the page for a model value', async () => {
    const { provider } = scriptedProvider([
      payload({ note: { value: 'second-page', evidence: 'second-page', confidence: 0.9 } }),
    ]);
    const result = await extractDocumentFromPages(
      [
        {
          page: 1,
          width: 600,
          height: 800,
          items: [{ text: 'first-page text', bbox: { x0: 0, y0: 0, x1: 100, y1: 10 } }],
        },
        {
          page: 2,
          width: 600,
          height: 800,
          items: [{ text: 'second-page text', bbox: { x0: 0, y0: 0, x1: 100, y1: 10 } }],
        },
      ],
      {
        fields: [{ name: 'note', type: 'string', description: 'x' }],
        provider,
      },
    );
    expect(result.fields.note?.value).toBe('second-page');
    expect(result.fields.note?.provenance.page).toBe(2);
  });
});

/**
 * The paths a document takes when something went wrong but not wrong enough to
 * lose it: a reply cut at the cap, a stop reason worth recording, one field of
 * six violating the schema, a pattern hit that fails verification.
 *
 * Each of these is a behaviour a caller depends on, and each was reachable in
 * production before it was reachable in a test.
 */
describe('extractDocument — recovery and reporting', () => {
  function replies(list: readonly { content: string; finishReason?: string }[]): {
    provider: LLMProvider;
    requests: LLMRequest[];
  } {
    const requests: LLMRequest[] = [];
    let call = 0;
    const provider: LLMProvider = {
      id: 'scripted',
      model: 'scripted-model',
      complete(request: LLMRequest) {
        requests.push(request);
        const next = list[Math.min(call, list.length - 1)]!;
        call++;
        return Promise.resolve({
          content: next.content,
          usage: { promptTokens: 9, completionTokens: 5 },
          model: 'scripted-model',
          ...(next.finishReason === undefined ? {} : { finishReason: next.finishReason }),
        });
      },
    };
    return { provider, requests };
  }

  const noteField: FieldSpec = { name: 'note', type: 'string', description: 'note' };

  it('raises the cap to the ceiling when a reply is cut with nothing in it', async () => {
    const { provider, requests } = replies([
      { content: '', finishReason: 'length' },
      { content: payload({ note: { value: 'ok', evidence: 'ok' } }), finishReason: 'stop' },
    ]);
    const result = await extractDocument('ok', { fields: [noteField], provider });
    expect(result.fields.note?.value).toBe('ok');
    // The first call spent its whole budget without producing a character, which
    // is what a reasoning model does when it thinks past the cap: doubling the
    // budget would buy the same silence twice as expensively.
    expect(requests).toHaveLength(2);
    expect(requests[1]?.maxTokens).toBe(8192);
  });

  it('doubles the cap when a reply with content was cut at it', async () => {
    // The opposite call to the one above: a reply that was producing an answer
    // needs a little more room, not the ceiling.
    const { provider, requests } = replies([
      { content: '{"fields":{"note":{"value":"o', finishReason: 'length' },
      { content: payload({ note: { value: 'ok', evidence: 'ok' } }), finishReason: 'stop' },
    ]);
    await extractDocument('ok', { fields: [noteField], provider });
    const first = requests[0]?.maxTokens ?? 0;
    expect(requests[1]?.maxTokens).toBe(first * 2);
  });

  it('reports a transport failure as the reason, not as an empty document', async () => {
    const provider: LLMProvider = {
      id: 'scripted',
      model: 'scripted-model',
      complete() {
        return Promise.reject(new Error('socket hang up'));
      },
    };
    const result = await extractDocument('nothing extractable here', {
      fields: [noteField],
      provider,
    });
    expect(result.fields.note?.status).toBe('missing');
    expect(result.fields.note?.missingReason).toContain('socket hang up');
  });

  it('keeps one value per chunk when two chunks name two different things', async () => {
    // Two chunks, two answers, one field: the second must not overwrite the
    // first, and the field must not be answered twice with the same value.
    const filler = 'The parties confirm the arrangement described above. '.repeat(28);
    const document = `${filler}\nACME Ltd\n\n${filler}\nBeta GmbH`;
    const { provider } = replies([
      { content: payload({ company: { value: 'ACME Ltd', evidence: 'ACME Ltd' } }) },
      { content: payload({ company: { value: 'Beta GmbH', evidence: 'Beta GmbH' } }) },
    ]);
    const result = await extractDocument(document, {
      fields: [{ name: 'company', type: 'organization', description: 'x', multi: true }],
      provider,
    });
    expect(result.fields.company?.value).toEqual(expect.arrayContaining(['ACME Ltd', 'Beta GmbH']));
  });

  it('passes the stop reason to the observer', async () => {
    const { provider } = replies([
      { content: payload({ note: { value: 'ok', evidence: 'ok' } }), finishReason: 'stop' },
    ]);
    const seen: { finishReason?: string }[] = [];
    await extractDocument('ok', {
      fields: [noteField],
      provider,
      onModelResponse: (event) => seen.push(event),
    });
    expect(seen[0]?.finishReason).toBe('stop');
  });

  it('marks only the field that violated the schema', async () => {
    const { provider } = replies([
      { content: payload({ note: { value: 'ok', evidence: 'ok' }, colour: { value: 7 } }) },
    ]);
    const result = await extractDocument('ok', {
      fields: [
        noteField,
        { name: 'colour', type: 'string', description: 'x', enumValues: ['red'] },
      ],
      provider,
    });
    expect(result.fields.note?.status).toBe('ok');
    expect(result.fields.colour?.status).toBe('invalid_schema');
  });

  it('reports an answer it could not place as unaligned, with no confidence', async () => {
    const { provider } = replies([
      {
        content: payload({
          note: { value: 'invented', evidence: 'nowhere in the text', confidence: 0.8 },
        }),
      },
    ]);
    const result = await extractDocument('a document about other things', {
      fields: [noteField],
      provider,
    });
    // The model said 0.8; the verifier could not find the value in the text, so
    // the result carries no confidence at all. An unplaced answer is worse than
    // an absent one, and reporting the model's own number would say otherwise.
    expect(result.fields.note?.status).toBe('unaligned');
    expect(result.fields.note?.confidence).toBe(0);
  });

  it('abstains without evidence when the contract asked for none', async () => {
    // Below the threshold and unquoted: the result must not carry an `evidence`
    // key that the contract never asked the model for.
    const { provider } = replies([{ content: payload({ note: { value: 'ok' } }) }]);
    const result = await extractDocument('ok', {
      fields: [{ ...noteField, threshold: 1.01 }],
      provider,
      askEvidence: false,
    });
    expect(result.fields.note?.status).toBe('abstained');
    expect(result.fields.note?.evidence).toBeUndefined();
  });

  it('reads a bare string as a one-element list for a multi-valued field', async () => {
    const { provider } = replies([
      { content: payload({ notes: { value: 'only one', evidence: 'only one' } }) },
    ]);
    const result = await extractDocument('only one', {
      fields: [{ name: 'notes', type: 'string', description: 'x', multi: true }],
      provider,
    });
    expect(result.fields.notes?.value).toEqual(['only one']);
  });

  it('drops a pattern candidate that fails verification', async () => {
    // `123` matches the phone pattern and is not a phone number; the model is
    // not asked, so the field must come back missing rather than as `123`.
    const { provider } = replies([{ content: payload({}) }]);
    const result = await extractDocument('reference 123', {
      fields: [{ name: 'phone', type: 'phone', description: 'phone' }],
      provider,
    });
    expect(result.fields.phone?.value).toBeNull();
    expect(result.fields.phone?.status).not.toBe('ok');
  });
});

describe('extractDocument — field scope', () => {
  const MULTI: readonly FieldSpec[] = [
    { name: 'email', type: 'email', description: 'email', multi: true },
    { name: 'phone', type: 'phone', description: 'phone', multi: true },
    { name: 'company', type: 'organization', description: 'org', multi: true },
  ];

  const LETTER = [
    'From: Marcus Ilori',
    'marcus.illori@dunmorefreight.com',
    'Dunmore Freight Systems',
    'To: bookings@northkeytravel.example',
    '收件人：刘敏  139 2287 6651',
    '电话：138 6742 1180',
  ].join('\n');

  it('keeps the sender and drops the address the letter was sent to', async () => {
    const { provider } = scriptedProvider([
      payload({
        email: {
          value: ['marcus.illori@dunmorefreight.com', 'bookings@northkeytravel.example'],
          evidence: 'marcus.illori@dunmorefreight.com',
        },
      }),
    ]);
    const result = await extractDocument(LETTER, { fields: MULTI, provider });
    expect(result.fields.email?.value).toEqual(['marcus.illori@dunmorefreight.com']);
  });

  it('scopes a phone number before it is normalised to E.164', async () => {
    // The recipient's number is on a `收件人：` line and the sender's is on
    // `电话：`. Both are grounded; only one belongs to the document's subject.
    // The decision has to be made on the string the model read, because the
    // E.164 form of either number no longer occurs in the text.
    const { provider } = scriptedProvider([
      payload({
        phone: { value: ['138 6742 1180', '139 2287 6651'], evidence: '138 6742 1180' },
      }),
    ]);
    const result = await extractDocument(LETTER, { fields: MULTI, provider });
    // The pipeline reports E.164; the recipient's number is the one that is
    // gone, which is what this test is about.
    expect(result.fields.phone?.value).toEqual(['+8613867421180']);
  });

  it('keeps both when scope is turned off', async () => {
    const { provider } = scriptedProvider([
      payload({
        email: {
          value: ['marcus.illori@dunmorefreight.com', 'bookings@northkeytravel.example'],
          evidence: 'marcus.illori@dunmorefreight.com',
        },
      }),
    ]);
    const result = await extractDocument(LETTER, { fields: MULTI, provider, scope: false });
    expect(result.fields.email?.value).toEqual([
      'marcus.illori@dunmorefreight.com',
      'bookings@northkeytravel.example',
    ]);
  });

  it('keeps a recipient value that the document offers nowhere else', async () => {
    const { provider } = scriptedProvider([
      payload({
        email: {
          value: 'bookings@northkeytravel.example',
          evidence: 'bookings@northkeytravel.example',
        },
      }),
    ]);
    const result = await extractDocument('To: bookings@northkeytravel.example', {
      fields: MULTI,
      provider,
    });
    expect(result.fields.email?.value).toEqual(['bookings@northkeytravel.example']);
  });

  it('keeps a second address on the sender\u2019s own domain', async () => {
    const text = [
      'From: Ruth Okonkwo',
      'To: accounts@lindenandpark.co.uk',
      'ruth@lindenandpark.co.uk',
    ].join('\n');
    const { provider } = scriptedProvider([
      payload({
        email: {
          value: ['accounts@lindenandpark.co.uk', 'ruth@lindenandpark.co.uk'],
          evidence: 'ruth@lindenandpark.co.uk',
        },
      }),
    ]);
    const result = await extractDocument(text, { fields: MULTI, provider });
    expect(result.fields.email?.value).toEqual([
      'accounts@lindenandpark.co.uk',
      'ruth@lindenandpark.co.uk',
    ]);
  });

  it('drops the consignee of a manifest', async () => {
    const text = [
      'Shipper: Transandes Cargo SA, Av. Libertador 1445, Santiago',
      'Consignee: Meridian Tooling GmbH, Essen',
    ].join('\n');
    const { provider } = scriptedProvider([
      payload({
        company: {
          value: ['Meridian Tooling GmbH', 'Transandes Cargo SA'],
          evidence: 'Transandes Cargo SA',
        },
      }),
    ]);
    const result = await extractDocument(text, { fields: MULTI, provider });
    expect(result.fields.company?.value).toEqual(['Transandes Cargo SA']);
  });

  it('keeps the consignee and drops the carrier of a manifest', async () => {
    const text = [
      'SHIPPING MANIFEST - CONSIGNMENT 88421',
      'Carrier: Nordwind Freight',
      'Consignee: Petrov Import LLC',
      'Delivery contact: Ilya Petrov, +7 812 555 0177',
    ].join('\n');
    const { provider } = scriptedProvider([
      payload({
        company: {
          value: ['Nordwind Freight', 'Petrov Import LLC'],
          evidence: 'Consignee: Petrov Import LLC',
        },
      }),
    ]);
    const result = await extractDocument(text, { fields: MULTI, provider });
    expect(result.fields.company?.value).toEqual(['Petrov Import LLC']);
  });

  it('folds a letterhead name over the legal suffix the model returned', async () => {
    const text = [
      'GREYSTONE ARCHITECTS',
      '',
      'We write about the drawings.',
      '',
      'Greystone Architects LLP',
      '12 Colmore Row, Birmingham B3 2BJ',
    ].join('\n');
    const { provider } = scriptedProvider([
      payload({
        company: {
          value: ['Greystone Architects LLP'],
          evidence: 'Greystone Architects LLP',
        },
      }),
    ]);
    const result = await extractDocument(text, { fields: MULTI, provider });
    expect(result.fields.company?.value).toEqual(['Greystone Architects']);
  });

  it('derives the organization from a role mailbox domain when the model names none', async () => {
    const text = [
      'Thanks for your enquiry.',
      'Both teams sit at 155 Water Street, New York, NY 10038.',
      'For commercial questions our sales desk (sales@lumen-analytics.com) will respond.',
    ].join('\n');
    const { provider } = scriptedProvider([payload({ company: { value: null, evidence: '' } })]);
    const result = await extractDocument(text, { fields: MULTI, provider });
    expect(result.fields.company?.value).toEqual(['Lumen Analytics']);
  });

  it('does not add a domain-derived organization when the model names one', async () => {
    const text = 'Welcome to Luminary Labs. Queries: sales@lumen-analytics.com';
    const { provider } = scriptedProvider([
      payload({
        company: { value: ['Luminary Labs'], evidence: 'Luminary Labs' },
      }),
    ]);
    const result = await extractDocument(text, { fields: MULTI, provider });
    expect(result.fields.company?.value).toEqual(['Luminary Labs']);
  });

  it('prefers a single-value model answer over a domain fallback', async () => {
    const text = 'Welcome to Luminary Labs. Queries: sales@lumen-analytics.com';
    const { provider } = scriptedProvider([
      payload({
        company: { value: 'Luminary Labs', evidence: 'Luminary Labs' },
      }),
    ]);
    const result = await extractDocument(text, {
      fields: [{ name: 'company', type: 'organization', description: 'org' }],
      provider,
    });
    expect(result.fields.company?.value).toBe('Luminary Labs');
  });

  it('uses a single-value domain fallback when the model names no organization', async () => {
    const text = 'Queries: sales@lumen-analytics.com';
    const { provider } = scriptedProvider([payload({ company: { value: null, evidence: '' } })]);
    const result = await extractDocument(text, {
      fields: [{ name: 'company', type: 'organization', description: 'org' }],
      provider,
    });
    expect(result.fields.company?.value).toBe('Lumen Analytics');
  });

  it('keeps the addressee organization beside the sender', async () => {
    const text = [
      'To the team at Brightwater Foods,',
      '',
      'We have completed the audit of your cold-chain records.',
      '',
      'Veritas Audit Services',
      '30 Deansgate, Manchester M3 2BW',
    ].join('\n');
    const { provider } = scriptedProvider([
      payload({
        company: { value: ['Veritas Audit Services'], evidence: 'Veritas Audit Services' },
      }),
    ]);
    const result = await extractDocument(text, { fields: MULTI, provider });
    expect(result.fields.company?.value).toEqual(['Brightwater Foods', 'Veritas Audit Services']);
  });

  it('drops a patient named in a referral heading when the signatory is named', async () => {
    const text = [
      'Referral — Ms. H. Duarte, left knee',
      '',
      'I have seen Ms. Duarte twice for post-operative rehabilitation.',
      '',
      'Iris Kavanagh',
      'Senior Physiotherapist',
      'Brightwater Physiotherapy',
    ].join('\n');
    const { provider } = scriptedProvider([
      payload({
        contact_name: { value: ['Iris Kavanagh'], evidence: 'Iris Kavanagh' },
      }),
    ]);
    const result = await extractDocument(text, {
      fields: [{ name: 'contact_name', type: 'person_name', description: 'name', multi: true }],
      provider,
    });
    expect(result.fields.contact_name?.value).toEqual(['Iris Kavanagh']);
  });

  it('drops the recipient when the sender names themselves too', async () => {
    // A courier label names both parties, and the sender is the document's
    // subject. The label table could not see `寄件人：` — only `收件人：` — so
    // the only name in the election belonged to the other party and the
    // fall-back rule, correctly, kept it. The fall-back is about the document,
    // so the document has to be readable on both sides of the transaction.
    const text = ['寄件人：周建国', '电话：138 6742 1180', '', '收件人：刘敏  139 2287 6651'].join(
      '\n',
    );
    const { provider } = scriptedProvider([
      payload({
        company: { value: '杭州顺捷供应链有限公司', evidence: '杭州顺捷供应链有限公司' },
      }),
    ]);
    const result = await extractDocument(text, {
      fields: [
        { name: 'company', type: 'organization', description: 'org', multi: true },
        { name: 'full_name', type: 'person_name', description: 'name', multi: true },
        { name: 'phone', type: 'phone', description: 'phone', multi: true },
      ],
      provider,
    });
    expect(result.fields.full_name?.value).toEqual(['周建国']);
  });

  it('drops a workflow role even when it is the only name on the page', async () => {
    // `开票人` and `复核` are the document's own record keeping: they are names
    // on an invoice, and they never carry a way to reach anyone. The corpus
    // labels an invoice with no contacts at all, so both belong to no field.
    const text = ['购买方：苏州恒昌精密制造有限公司', '开票人：周敏  复核：李强'].join('\n');
    const { provider } = scriptedProvider([
      payload({
        company: { value: '苏州恒昌精密制造有限公司', evidence: '苏州恒昌精密制造有限公司' },
        full_name: { value: ['周敏', '李强'], evidence: '周敏' },
      }),
    ]);
    const result = await extractDocument(text, {
      fields: [
        { name: 'company', type: 'organization', description: 'org', multi: true },
        { name: 'full_name', type: 'person_name', description: 'name', multi: true },
      ],
      provider,
    });
    expect(result.fields.full_name?.value).toBeNull();
  });

  it('keeps a workflow role that the same line gives a way to reach', async () => {
    // The rule is "a role with no contact details is not a contact", not "a
    // role is never a contact": an issuer who wrote their own mobile on the
    // line is reachable, and deleting them would lose a real answer.
    const text = ['开票人：周敏  138 6742 1180'].join('\n');
    const { provider } = scriptedProvider([
      payload({ full_name: { value: '周敏', evidence: '周敏' } }),
    ]);
    const result = await extractDocument(text, {
      fields: [{ name: 'full_name', type: 'person_name', description: 'name', multi: true }],
      provider,
    });
    expect(result.fields.full_name?.value).toEqual(['周敏']);
  });

  it('reports a masked number as absent instead of as its surviving digits', async () => {
    // `138****1234` is the shape of a phone number with four digits withheld.
    // Stripping the mask left `1381234`, which is seven digits and passed the
    // length guard, so the field answered with a number the document never
    // wrote. A mask is a statement that the value is unknown.
    const text = ['客户姓名：赵敏', '联系电话：138****1234'].join('\n');
    const { provider } = scriptedProvider([
      payload({ phone: { value: '138****1234', evidence: '138****1234' } }),
    ]);
    const result = await extractDocument(text, {
      fields: [{ name: 'phone', type: 'phone', description: 'phone', multi: true }],
      provider,
    });
    expect(result.fields.phone?.value).toBeNull();
  });

  it('reports the head of a bilingual organization, not both scripts', async () => {
    const text = ['前海衡远资本  HENGYUAN CAPITAL', '孙立群', '投资总监'].join('\n');
    const { provider } = scriptedProvider([
      payload({
        company: {
          value: '前海衡远资本  HENGYUAN CAPITAL',
          evidence: '前海衡远资本  HENGYUAN CAPITAL',
        },
      }),
    ]);
    const result = await extractDocument(text, {
      fields: [{ name: 'company', type: 'organization', description: 'org', multi: true }],
      provider,
    });
    expect(result.fields.company?.value).toEqual(['前海衡远资本']);
  });

  it('keeps one of two values when they are the two scripts of one name', async () => {
    // A model reading `Riverside Gardens Management Office / 江畔花园管理处`
    // answered with two values, because the line contains two. They are one
    // organization: the halves are separated by nothing but a slash, and the
    // corpus labels the half written first.
    const text = [
      'Riverside Gardens Management Office / 江畔花园管理处',
      'Lift maintenance notice',
    ].join('\n');
    const { provider } = scriptedProvider([
      payload({
        company: {
          value: ['Riverside Gardens Management Office', '江畔花园管理处'],
          evidence: 'Riverside Gardens Management Office / 江畔花园管理处',
        },
      }),
    ]);
    const result = await extractDocument(text, {
      fields: [{ name: 'company', type: 'organization', description: 'org', multi: true }],
      provider,
    });
    expect(result.fields.company?.value).toEqual(['Riverside Gardens Management Office']);
  });

  it('keeps the script the document wrote first', async () => {
    const text = ['江畔花园管理处 / Riverside Gardens Management Office', 'Notice'].join('\n');
    const { provider } = scriptedProvider([
      payload({
        company: {
          value: ['江畔花园管理处', 'Riverside Gardens Management Office'],
          evidence: '江畔花园管理处 / Riverside Gardens Management Office',
        },
      }),
    ]);
    const result = await extractDocument(text, {
      fields: [{ name: 'company', type: 'organization', description: 'org', multi: true }],
      provider,
    });
    expect(result.fields.company?.value).toEqual(['江畔花园管理处']);
  });

  it('keeps the value the document wrote first regardless of candidate order', async () => {
    // Pattern candidates arrive before model candidates, so the array can hold
    // the second half first. The collapse reads the positions, not the array:
    // the value written earlier in the document is the one kept.
    const text = ['江畔花园管理处 / Riverside Gardens Management Office', 'Notice'].join('\n');
    const { provider } = scriptedProvider([
      payload({
        company: {
          value: ['Riverside Gardens Management Office', '江畔花园管理处'],
          evidence: '江畔花园管理处 / Riverside Gardens Management Office',
        },
      }),
    ]);
    const result = await extractDocument(text, {
      fields: [{ name: 'company', type: 'organization', description: 'org', multi: true }],
      provider,
    });
    expect(result.fields.company?.value).toEqual(['江畔花园管理处']);
  });

  it('keeps two organizations that are not separated by a slash', async () => {
    // Two names on two lines are two organizations until something says
    // otherwise. The collapse is about one line, not about two scripts.
    const text = ['Acme Robotics', 'Northwind Ltd'].join('\n');
    const { provider } = scriptedProvider([
      payload({
        company: { value: ['Acme Robotics', 'Northwind Ltd'], evidence: 'Acme Robotics' },
      }),
    ]);
    const result = await extractDocument(text, {
      fields: [{ name: 'company', type: 'organization', description: 'org', multi: true }],
      provider,
    });
    const values = (result.fields.company?.value ?? []) as readonly string[];
    expect([...values].sort()).toEqual(['Acme Robotics', 'Northwind Ltd']);
  });

  it('keeps the first half of a bilingual letterhead printed on two lines', async () => {
    // hb-006 prints the English name at the start of one line and the Chinese
    // name at the start of the next, each followed by its own sentence. The
    // slash rule cannot see a pair across a sentence, but the shape is still
    // one letterhead written twice, and the corpus labels the half written
    // first.
    const text = [
      'Admissions Open Day / 招生开放日',
      'Westgate International School invites families to visit our campus.',
      '上海西华国际学校诚邀家庭于 5 月 9 日到校参观。',
      'admissions@westgate-intl.org',
    ].join('\n');
    const { provider } = scriptedProvider([
      payload({
        company: {
          value: ['Westgate International School', '上海西华国际学校'],
          evidence: 'Westgate International School',
        },
      }),
    ]);
    const result = await extractDocument(text, {
      fields: [{ name: 'company', type: 'organization', description: 'org', multi: true }],
      provider,
    });
    expect(result.fields.company?.value).toEqual(['Westgate International School']);
  });

  it('does not collapse a bilingual pair separated by a paragraph break', async () => {
    const text = [
      'Westgate International School invites families.',
      '',
      '上海西华国际学校诚邀家庭。',
    ].join('\n');
    const { provider } = scriptedProvider([
      payload({
        company: {
          value: ['Westgate International School', '上海西华国际学校'],
          evidence: 'Westgate International School',
        },
      }),
    ]);
    const result = await extractDocument(text, {
      fields: [{ name: 'company', type: 'organization', description: 'org', multi: true }],
      provider,
    });
    const values = (result.fields.company?.value ?? []) as readonly string[];
    expect([...values].sort()).toEqual(['Westgate International School', '上海西华国际学校']);
  });

  it('keeps two labelled parties even when their names are in two scripts', async () => {
    // A contract names two organizations in two languages; each sits after its
    // own label and neither begins a line, so nothing says they are one name.
    const text = ['甲方：Acme Robotics Ltd', '乙方：北京星火科技有限公司'].join('\n');
    const { provider } = scriptedProvider([
      payload({
        company: {
          value: ['Acme Robotics Ltd', '北京星火科技有限公司'],
          evidence: '甲方：Acme Robotics Ltd',
        },
      }),
    ]);
    const result = await extractDocument(text, {
      fields: [{ name: 'company', type: 'organization', description: 'org', multi: true }],
      provider,
    });
    const values = (result.fields.company?.value ?? []) as readonly string[];
    expect([...values].sort()).toEqual(['Acme Robotics Ltd', '北京星火科技有限公司']);
  });

  it('rejects a workplace nickname as a full name', async () => {
    // `客服小周` is a desk nickname, not the full name the field asks for; the
    // model answers with it because the chat log prints it beside a phone.
    const text = [
      '09:16 客服小周：收到。有问题可以打我手机 137 6442 9981。',
      '09:20 张伟：新的渠道经理是陈思远，邮箱 chensiyuan@hongtu-logistics.com。',
    ].join('\n');
    const { provider } = scriptedProvider([
      payload({
        person: {
          value: ['陈思远', '客服小周'],
          evidence: '新的渠道经理是陈思远，邮箱 chensiyuan@hongtu-logistics.com',
          confidence: 0.9,
        },
      }),
    ]);
    const result = await extractDocument(text, {
      fields: [{ name: 'person', type: 'person_name', description: 'name', multi: true }],
      provider,
    });
    expect(result.fields.person?.value).toEqual(['陈思远']);
  });

  it('refuses a desk word or a department as a job title', async () => {
    const text = [
      '09:16 客服小周：收到。有问题可以打我手机 137 6442 9981。',
      '09:20 张伟：新的渠道经理是陈思远，邮箱 chensiyuan@hongtu-logistics.com。',
      '卡尔德集团（中国）采购部 王磊 先生',
    ].join('\n');
    const { provider } = scriptedProvider([
      payload({
        job_title: {
          value: ['客服', '渠道经理', '采购部'],
          evidence: '新的渠道经理是陈思远',
        },
      }),
    ]);
    const english = [
      'Carrier: Nordwind Freight',
      'Consignee: Petrov Import LLC',
      'Delivery contact: Ilya Petrov, +7 812 555 0177',
    ].join('\n');
    const englishRun = scriptedProvider([
      payload({ job_title: { value: ['Delivery contact'], evidence: 'Delivery contact' } }),
    ]);
    const englishResult = await extractDocument(english, {
      fields: [{ name: 'job_title', type: 'string', description: 'role', multi: true }],
      provider: englishRun.provider,
    });
    expect(englishResult.fields.job_title?.value ?? []).toEqual([]);
    const result = await extractDocument(text, {
      fields: [{ name: 'job_title', type: 'string', description: 'role', multi: true }],
      provider,
    });
    expect(result.fields.job_title?.value).toEqual(['渠道经理']);
  });

  it('reports the head of a bilingual organization joined by a slash', async () => {
    const text = [
      'Riverside Gardens Management Office / 江畔花园管理处',
      'Lift maintenance notice',
    ].join('\n');
    const { provider } = scriptedProvider([
      payload({
        company: {
          value: 'Riverside Gardens Management Office / 江畔花园管理处',
          evidence: 'Riverside Gardens Management Office / 江畔花园管理处',
        },
      }),
    ]);
    const result = await extractDocument(text, {
      fields: [{ name: 'company', type: 'organization', description: 'org', multi: true }],
      provider,
    });
    expect(result.fields.company?.value).toEqual(['Riverside Gardens Management Office']);
  });
});

describe('extractDocument — employer-history job titles', () => {
  it('refuses a CV role that only appears on a dated employer-first experience line', async () => {
    const text = [
      'MARCUS DEVEREAUX',
      'Senior Backend Engineer',
      'marcus.devereaux@gmail.com | (206) 555-0117 | Seattle, WA',
      'SUMMARY',
      'Eight years building payment infrastructure. Currently at Tidewater Financial.',
      'EXPERIENCE',
      'Tidewater Financial, Seattle - Staff Engineer, 2021 to present',
      'Kestrel Payments, Portland - Backend Engineer, 2018 to 2021',
    ].join('\n');
    // The model quotes the headline, not the experience line. This is the
    // evidence selection that let the cross-field veto slip in the strong run:
    // the role must still be refused from the document structure alone.
    const { provider } = scriptedProvider([
      payload({
        job_title: {
          value: ['Senior Backend Engineer', 'Staff Engineer'],
          evidence: 'Senior Backend Engineer',
        },
      }),
    ]);
    const result = await extractDocument(text, {
      fields: [{ name: 'job_title', type: 'string', description: 'role', multi: true }],
      provider,
    });
    expect(result.fields.job_title?.value).toEqual(['Senior Backend Engineer']);
  });

  it('keeps a title-first current role whose only occurrence is not employer-prefixed', async () => {
    const text = [
      'CURRICULUM VITAE',
      'NATHALIE PROULX',
      'nathalie.proulx@protonmail.com | +1 (514) 555-0156 | Montreal, QC',
      'EXPERIENCE',
      'Senior Data Scientist, Lumen Analytics (2022–present)',
      'Built the platform team and the internal data catalogue.',
    ].join('\n');
    const { provider } = scriptedProvider([
      payload({
        job_title: {
          value: ['Senior Data Scientist'],
          evidence: 'Senior Data Scientist, Lumen Analytics (2022–present)',
        },
      }),
    ]);
    const result = await extractDocument(text, {
      fields: [{ name: 'job_title', type: 'string', description: 'role', multi: true }],
      provider,
    });
    expect(result.fields.job_title?.value).toEqual(['Senior Data Scientist']);
  });

  it('keeps a role repeated on the headline even when an experience line also carries it', async () => {
    const text = [
      'NATHALIE PROULX',
      'Senior Data Engineer',
      'nathalie.proulx@protonmail.com | Montreal, QC',
      'PROFILE',
      'Currently leads the platform team at Borealis Clearing Corp.',
      'EXPERIENCE',
      'Borealis Clearing Corp, Montreal — Senior Data Engineer, 2022 to present',
      'Kestrel Payments, Toronto — Data Engineer, 2019 to 2022',
    ].join('\n');
    const { provider } = scriptedProvider([
      payload({
        job_title: { value: ['Senior Data Engineer'], evidence: 'Senior Data Engineer' },
      }),
    ]);
    const result = await extractDocument(text, {
      fields: [{ name: 'job_title', type: 'string', description: 'role', multi: true }],
      provider,
    });
    expect(result.fields.job_title?.value).toEqual(['Senior Data Engineer']);
  });
});
