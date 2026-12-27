/**
 * OpenSanctions Pairs board: entity projection, pair parsing, report rendering
 * and the zero-config pairwise scoring path on a synthetic sample.
 */
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { describe, expect, it } from 'vitest';
import { calibrateGatePolicy } from '../../packages/entity-resolver/dist/index.js';
import {
  OPEN_SANCTIONS_DATASET,
  OS_PUBLISHED_BASELINES,
  gateOptionsFromFlags,
  isPlaceholderEntity,
  parseOpenSanctionsPairs,
  partitionNamedPairs,
  projectOpenSanctionsEntity,
  renderOpenSanctionsMarkdown,
  scoreOpenSanctionsPairs,
} from '../suites/opensanctions.js';

describe('OpenSanctions Pairs board registry', () => {
  it('pins the Hugging Face dataset and records the published baselines', () => {
    expect(OPEN_SANCTIONS_DATASET).toBe('sanctions-er-anon/opensanctions_pairs');
    expect(OS_PUBLISHED_BASELINES.length).toBeGreaterThanOrEqual(6);
    const rule = OS_PUBLISHED_BASELINES.find((row) => !row.usesLLM);
    expect(rule?.name).toContain('nomenklatura');
    expect(rule?.f1).toBeCloseTo(0.858, 3);
    for (const row of OS_PUBLISHED_BASELINES) {
      expect(row.f1).toBeGreaterThan(0.5);
      expect(row.f1).toBeLessThanOrEqual(1);
    }
  });
});

describe('projectOpenSanctionsEntity', () => {
  it('merges name and alias into a bracket-list and joins other arrays', () => {
    const record = projectOpenSanctionsEntity({
      caption: 'ignored when a name exists',
      properties: {
        name: ['John Smith'],
        alias: ['J. Smith', 'Johnny Smith'],
        birthDate: ['1970-01-02'],
        nationality: ['us', 'gb'],
        topics: ['sanction'],
      },
    });
    expect(record.name).toBe("['John Smith', 'J. Smith', 'Johnny Smith']");
    expect(record.birthDate).toBe('1970-01-02');
    expect(record.nationality).toBe('us | gb');
    expect(record.topics).toBe('sanction');
  });

  it('falls back to caption, escapes quotes and drops empty values', () => {
    const record = projectOpenSanctionsEntity({
      caption: "O'Connor Holdings",
      properties: { alias: [], note: ['', null, undefined] as unknown[] },
    });
    expect(record.name).toBe("['O\\'Connor Holdings']");
    expect(record.note).toBeUndefined();
  });

  it('accepts scalar property values and misses name when nothing supplies one', () => {
    const record = projectOpenSanctionsEntity({ properties: { registrationNumber: 12345 } });
    expect(record.name).toBeUndefined();
    expect(record.registrationNumber).toBe('12345');
  });
});

describe('parseOpenSanctionsPairs', () => {
  it('keeps positive and negative rows and skips unsure or malformed lines', () => {
    const text = [
      JSON.stringify({
        left: { properties: { name: ['A'] } },
        right: { properties: { name: ['A'] } },
        judgement: 'positive',
      }),
      '',
      JSON.stringify({
        left: { properties: { name: ['B'] } },
        right: { properties: { name: ['C'] } },
        judgement: 'negative',
      }),
      JSON.stringify({ left: {}, right: {}, judgement: 'unsure' }),
      JSON.stringify({ judgement: 'positive' }),
    ].join('\n');
    const pairs = parseOpenSanctionsPairs(text);
    expect(pairs).toHaveLength(2);
    expect(pairs.map((pair) => pair.judgement)).toStrictEqual(['positive', 'negative']);
  });
});

describe('scoreOpenSanctionsPairs', () => {
  const pairs = [
    {
      left: { name: "['John Smith']", birthDate: '1970-01-02', nationality: 'us' },
      right: { name: "['John Smith']", birthDate: '1970-01-02', nationality: 'us' },
      positive: true,
    },
    {
      left: { name: "['Mary Jones']", birthDate: '1981-03-04', nationality: 'us' },
      right: { name: "['Mary Jones']", birthDate: '1981-03-04', nationality: 'us' },
      positive: true,
    },
    {
      left: { name: "['Acme Corp']", registrationNumber: '111' },
      right: { name: "['Globex Ltd']", registrationNumber: '222' },
      positive: false,
    },
    {
      left: { name: "['Ivan Petrov']", birthDate: '1980-05-05', nationality: 'ru' },
      right: { name: "['Ivan Petrov']", birthDate: '1979-05-05', nationality: 'ru' },
      positive: false,
    },
  ];

  it('scores a synthetic sample with finite rankings and zero tokens', async () => {
    const reading = await scoreOpenSanctionsPairs(pairs, { randomPairs: 200 });
    expect(reading.pairs).toBe(4);
    expect(reading.positives).toBe(2);
    expect(reading.comparisons.some((name) => name.startsWith('name:'))).toBe(true);
    expect(reading.lambda).toBeGreaterThan(0);
    expect(reading.lambda).toBeLessThan(1);
    for (const value of [
      reading.bestF1,
      reading.bestPrecision,
      reading.bestRecall,
      reading.f1AtHalf,
      reading.precisionAtHalf,
      reading.recallAtHalf,
    ]) {
      expect(Number.isFinite(value)).toBe(true);
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThanOrEqual(1);
    }
    expect(reading.bestF1).toBeGreaterThanOrEqual(reading.f1AtHalf);
  });

  it('renders the markdown reading with the published baselines', async () => {
    const reading = await scoreOpenSanctionsPairs(pairs, { randomPairs: 200 });
    const markdown = renderOpenSanctionsMarkdown({ ...reading, sample: 'synthetic-4' });
    expect(markdown).toContain('Sample: synthetic-4');
    expect(markdown).toContain('| Best operating point (weight bits) |');
    expect(markdown).toContain('gpt-5.2-pro');
    expect(markdown).toContain('nomenklatura RegressionV1');
    expect(markdown).not.toContain('Bounded LLM gate');
  });
});

describe('named-entity subset', () => {
  it('flags only an entity whose caption equals its schema label', () => {
    expect(isPlaceholderEntity({ schema: 'Occupancy', caption: 'Occupancy' })).toBe(true);
    expect(isPlaceholderEntity({ schema: 'occupancy', caption: ' OCCUPANCY ' })).toBe(true);
    expect(isPlaceholderEntity({ schema: 'Person', caption: 'John Smith' })).toBe(false);
    expect(isPlaceholderEntity({ caption: 'Occupancy' })).toBe(false);
    expect(isPlaceholderEntity({ schema: 'Occupancy' })).toBe(false);
    expect(isPlaceholderEntity({ schema: 'Person', caption: '' })).toBe(false);
  });

  it('partitions pairs that touch a placeholder from named pairs', () => {
    const pairs = [
      {
        left: { schema: 'Occupancy', caption: 'Occupancy' },
        right: { schema: 'Occupancy', caption: 'Occupancy' },
        judgement: 'positive',
      },
      {
        left: { schema: 'Person', caption: 'Al Smith', properties: { name: ['Al Smith'] } },
        right: { schema: 'Person', caption: 'Al Smith', properties: { name: ['Al Smith'] } },
        judgement: 'positive',
      },
      {
        left: { schema: 'Person', caption: 'Al Smith', properties: { name: ['Al Smith'] } },
        right: { schema: 'Occupancy', caption: 'Occupancy' },
        judgement: 'negative',
      },
    ];
    const { named, excluded } = partitionNamedPairs(pairs);
    expect(named).toHaveLength(1);
    expect(excluded).toBe(2);
    expect(excluded).toBe(pairs.length - named.length);
  });

  it('renders the named subset section with the exclusion counts', async () => {
    const pairs = [
      {
        left: { name: "['John Smith']", birthDate: '1970-01-02' },
        right: { name: "['John Smith']", birthDate: '1970-01-02' },
        positive: true,
      },
      {
        left: { name: "['Mary Jones']", birthDate: '1981-03-04' },
        right: { name: "['Mary Jones']", birthDate: '1981-03-04' },
        positive: false,
      },
    ];
    const reading = await scoreOpenSanctionsPairs(pairs, { randomPairs: 200 });
    const markdown = renderOpenSanctionsMarkdown({
      ...reading,
      sample: 'synthetic-named',
      namedSubset: { ...reading, excludedPairs: 12, excludedPositives: 5 },
    });
    expect(markdown).toContain('### Named-entity subset');
    expect(markdown).toContain(
      '12 pairs touch a placeholder-caption entity (5 of the 1 positives)',
    );
    expect(markdown).toContain('| Best operating point (weight bits) |');
    expect(markdown).not.toContain('Bounded LLM gate');
  });
});

describe('bounded LLM gate on the pairwise board', () => {
  const pairs = [
    {
      left: { name: "['John Smith']", birthDate: '1970-01-02', city: 'Boston' },
      right: { name: "['John Smith']", birthDate: '1970-01-02', city: 'Boston' },
      positive: true,
    },
    {
      left: { name: "['Mary Jones']", birthDate: '1981-03-04', city: 'Austin' },
      right: { name: "['Mary Jones']", birthDate: '1981-03-04', city: 'Austin' },
      positive: true,
    },
    {
      left: { name: "['Acme Corp']", registrationNumber: '111', city: 'Boston' },
      right: { name: "['Globex Ltd']", registrationNumber: '222', city: 'Boston' },
      positive: false,
    },
    {
      left: { name: "['Ivan Petrov']", birthDate: '1980-05-05', city: 'Moscow' },
      right: { name: "['Ivan Petrov']", birthDate: '1979-05-05', city: 'Moscow' },
      positive: false,
    },
  ];

  async function withFakeProvider(
    score: number,
    run: (baseUrl: string) => Promise<void>,
  ): Promise<void> {
    const server = createServer((request, response) => {
      request.resume();
      request.on('end', () => {
        response.writeHead(200, { 'content-type': 'application/json' });
        response.end(
          JSON.stringify({
            choices: [
              { message: { content: JSON.stringify({ score, reasoning: 'synthetic verdict' }) } },
            ],
            usage: { prompt_tokens: 17, completion_tokens: 5 },
          }),
        );
      });
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const port = (server.address() as AddressInfo).port;
    try {
      await run(`http://127.0.0.1:${port}`);
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  }

  it('removes rejected boundary pairs and reports the measured token cost', async () => {
    await withFakeProvider(0.1, async (baseUrl) => {
      const reading = await scoreOpenSanctionsPairs(pairs, {
        randomPairs: 200,
        gate: { apiKey: 'test-key', apiBaseUrl: baseUrl, pairsPerRun: 2, threshold: 0.5 },
      });
      expect(reading.gate).toBeDefined();
      const gate = reading.gate!;
      expect(gate.threshold).toBe(0.5);
      expect(gate.pairsPerRun).toBe(2);
      expect(gate.evaluated).toBeGreaterThan(0);
      expect(gate.evaluated).toBeLessThanOrEqual(2);
      expect(gate.rejected).toBe(gate.evaluated);
      expect(gate.accepted).toBe(0);
      expect(gate.promptTokens).toBe(gate.evaluated * 17);
      expect(gate.completionTokens).toBe(gate.evaluated * 5);
      expect(gate.costUSD).toBeGreaterThan(0);
      expect(gate.gatedPairs).toBe(reading.pairs - gate.rejected);
      expect(gate.gatedBestF1).toBeLessThanOrEqual(reading.bestF1);
      const markdown = renderOpenSanctionsMarkdown({ ...reading, sample: 'synthetic-gate' });
      expect(markdown).toContain('Bounded LLM gate');
      expect(markdown).toContain('Gate cost:');
    });
  });

  it('keeps rejections the calibrated policy overrules and counts them', async () => {
    // One rejection stratum covering every above-cut base: 34 of 40 audit
    // rejections are true matches, so the policy keeps the boundary rejects.
    const policy = calibrateGatePolicy(
      Array.from({ length: 40 }, (_, i) => ({ base: 0.8, verdict: 0.1, positive: i < 34 })),
      { rejectionEdges: [0.5] },
    );
    await withFakeProvider(0.1, async (baseUrl) => {
      const reading = await scoreOpenSanctionsPairs(pairs, {
        randomPairs: 200,
        gate: {
          apiKey: 'test-key',
          apiBaseUrl: baseUrl,
          pairsPerRun: 2,
          threshold: 0.5,
          secondOpinion: true,
          policy,
        },
      });
      const gate = reading.gate!;
      expect(gate.evaluated).toBeGreaterThan(0);
      expect(gate.policyOverruledRejections).toBe(gate.evaluated);
      expect(gate.policyOverruledAcceptances).toBe(0);
      expect(gate.gatedPairs).toBe(reading.pairs);
      expect(gate.secondOpinionEvaluated).toBe(0);
      const markdown = renderOpenSanctionsMarkdown({ ...reading, sample: 'synthetic-policy' });
      expect(markdown).toContain(
        `the calibrated policy overruled ${gate.evaluated} rejection(s) and 0 acceptance(s)`,
      );
    });
  });

  it('routes above-cut rejections through the independent reviewer and reports its recovery', async () => {
    const server = createServer((request, response) => {
      let body = '';
      request.on('data', (chunk: Buffer) => {
        body += chunk.toString();
      });
      request.on('end', () => {
        const score = body.includes('CONFLICTS, not similarities') ? 0.95 : 0.1;
        response.writeHead(200, { 'content-type': 'application/json' });
        response.end(
          JSON.stringify({
            choices: [
              { message: { content: JSON.stringify({ score, reasoning: 'synthetic verdict' }) } },
            ],
            usage: { prompt_tokens: 17, completion_tokens: 5 },
          }),
        );
      });
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const port = (server.address() as AddressInfo).port;
    try {
      const reading = await scoreOpenSanctionsPairs(pairs, {
        randomPairs: 200,
        gate: {
          apiKey: 'test-key',
          apiBaseUrl: `http://127.0.0.1:${port}/v1`,
          pairsPerRun: 2,
          threshold: 0.5,
          reviewer: true,
          reviewerApiKey: 'reviewer-key',
          reviewerBaseUrl: `http://127.0.0.1:${port}/v1`,
          reviewerBaseFloor: 0,
        },
      });
      const gate = reading.gate!;
      expect(gate.rejected).toBeGreaterThan(0);
      expect(gate.reviewerEvaluated).toBe(gate.rejected);
      expect(gate.reviewerRecovered).toBe(gate.evaluated);
      expect(gate.reviewerThreshold).toBe(0.5);
      expect(gate.reviewerBaseFloor).toBe(0);
      // Every rejection recovered: the gated ranking is the unfiltered one.
      expect(gate.gatedPairs).toBe(reading.pairs);
      const markdown = renderOpenSanctionsMarkdown({ ...reading, sample: 'synthetic-reviewer' });
      expect(markdown).toContain('reviewed by an independent model');
      expect(markdown).toContain(`${gate.reviewerRecovered} recovered at verdict >= 0.5`);
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });

  it('reports a neutral reviewer read with its cause in the markdown', async () => {
    const server = createServer((request, response) => {
      let body = '';
      request.on('data', (chunk: Buffer) => {
        body += chunk.toString();
      });
      request.on('end', () => {
        const score = body.includes('CONFLICTS, not similarities') ? 0.5 : 0.1;
        response.writeHead(200, { 'content-type': 'application/json' });
        response.end(
          JSON.stringify({
            choices: [
              { message: { content: JSON.stringify({ score, reasoning: 'synthetic verdict' }) } },
            ],
            usage: { prompt_tokens: 17, completion_tokens: 5 },
          }),
        );
      });
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const port = (server.address() as AddressInfo).port;
    try {
      const reading = await scoreOpenSanctionsPairs(pairs, {
        randomPairs: 200,
        gate: {
          apiKey: 'test-key',
          apiBaseUrl: `http://127.0.0.1:${port}/v1`,
          pairsPerRun: 2,
          threshold: 0.5,
          reviewer: true,
          reviewerApiKey: 'reviewer-key',
          reviewerBaseUrl: `http://127.0.0.1:${port}/v1`,
          reviewerBaseFloor: 0,
        },
      });
      const gate = reading.gate!;
      expect(gate.reviewerEvaluated).toBe(gate.rejected);
      expect(gate.reviewerRecovered).toBe(0);
      expect(gate.reviewerDeclined).toBe(gate.reviewerEvaluated);
      expect(gate.reviewerUnparseable).toBe(0);
      expect(gate.reviewerCircuitOpen).toBe(0);
      expect(gate.reviewerRequestFailed).toBe(0);
      const markdown = renderOpenSanctionsMarkdown({
        ...reading,
        sample: 'synthetic-reviewer-neutral',
      });
      expect(markdown).toContain(
        `${gate.reviewerEvaluated} neutral: ${gate.reviewerEvaluated} declined`,
      );
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });

  it('keeps accepted boundary pairs unchanged', async () => {
    await withFakeProvider(0.95, async (baseUrl) => {
      const reading = await scoreOpenSanctionsPairs(pairs, {
        randomPairs: 200,
        gate: { apiKey: 'test-key', apiBaseUrl: baseUrl, pairsPerRun: 2, threshold: 0.5 },
      });
      const gate = reading.gate!;
      expect(gate.evaluated).toBeGreaterThan(0);
      expect(gate.accepted).toBe(gate.evaluated);
      expect(gate.rejected).toBe(0);
      expect(gate.gatedPairs).toBe(reading.pairs);
      expect(gate.gatedBestF1).toBeCloseTo(reading.bestF1, 10);
    });
  });

  it('attaches the labelled audit only when it is asked for', async () => {
    await withFakeProvider(0.95, async (baseUrl) => {
      const optIn = await scoreOpenSanctionsPairs(pairs, {
        randomPairs: 200,
        gate: {
          apiKey: 'test-key',
          apiBaseUrl: baseUrl,
          pairsPerRun: 2,
          threshold: 0.5,
          audit: true,
        },
      });
      const audit = optIn.gate!.audit!;
      expect(audit).toBeDefined();
      expect(audit.rows).toHaveLength(optIn.pairs);
      const populationPairs = audit.populations.reduce((sum, p) => sum + p.pairs, 0);
      expect(populationPairs).toBe(optIn.pairs);
      expect(audit.populations.find((p) => p.population === 'above-accepted')!.pairs).toBe(
        optIn.gate!.accepted,
      );
      const markdown = renderOpenSanctionsMarkdown({ ...optIn, sample: 'synthetic-audit' });
      expect(markdown).toContain('#### Gate audit (labelled populations)');
      expect(markdown).toContain('| Gate audit population | Pairs | Positives |');
      const off = await scoreOpenSanctionsPairs(pairs, {
        randomPairs: 200,
        gate: { apiKey: 'test-key', apiBaseUrl: baseUrl, pairsPerRun: 2, threshold: 0.5 },
      });
      expect(off.gate!.audit).toBeUndefined();
    });
  });

  it('promotes a below-cut pair when the model confirms it', async () => {
    // Balanced fixture: four exact copies and four distinct negatives, so the
    // EM prior leaves a real below-0.5 tail for the below half to read.
    const twoSided = [
      {
        left: { name: "['John Smith']", birthDate: '1970-01-02', city: 'Boston' },
        right: { name: "['John Smith']", birthDate: '1970-01-02', city: 'Boston' },
        positive: true,
      },
      {
        left: { name: "['Mary Jones']", birthDate: '1981-03-04', city: 'Austin' },
        right: { name: "['Mary Jones']", birthDate: '1981-03-04', city: 'Austin' },
        positive: true,
      },
      {
        left: { name: "['Ivan Petrov']", birthDate: '1980-05-05', city: 'Moscow' },
        right: { name: "['Ivan Petrov']", birthDate: '1980-05-05', city: 'Moscow' },
        positive: true,
      },
      {
        left: { name: "['Bob Chen']", birthDate: '1990-07-07', city: 'Seattle' },
        right: { name: "['Bob Chen']", birthDate: '1990-07-07', city: 'Seattle' },
        positive: true,
      },
      {
        left: { name: "['Acme Corp']", registrationNumber: '111', city: 'Boston' },
        right: { name: "['Globex Ltd']", registrationNumber: '222', city: 'Boston' },
        positive: false,
      },
      {
        left: { name: "['Zebra Holdings']", birthDate: '1901-01-01', city: 'Lagos' },
        right: { name: "['Quantum Widgets']", birthDate: '1999-12-31', city: 'Oslo' },
        positive: false,
      },
      {
        left: { name: "['Delta LLC']", birthDate: '1955-06-06', city: 'Lima' },
        right: { name: "['Omega Inc']", birthDate: '2001-02-02', city: 'Tokyo' },
        positive: false,
      },
      {
        left: { name: "['Nova Partners']", birthDate: '1944-04-04', city: 'Cairo' },
        right: { name: "['Pioneer Group']", birthDate: '2010-10-10', city: 'Paris' },
        positive: false,
      },
    ];
    await withFakeProvider(0.95, async (baseUrl) => {
      const reading = await scoreOpenSanctionsPairs(twoSided, {
        randomPairs: 200,
        gate: {
          apiKey: 'test-key',
          apiBaseUrl: baseUrl,
          pairsPerRun: 1,
          belowPairs: 2,
          threshold: 0.5,
        },
      });
      const gate = reading.gate!;
      expect(gate.belowPairs).toBe(2);
      expect(gate.evaluated).toBe(3);
      expect(gate.belowEvaluated).toBe(2);
      expect(gate.promoted).toBe(2);
      expect(gate.gatedPairs).toBe(twoSided.length);
      const markdown = renderOpenSanctionsMarkdown({ ...reading, sample: 'synthetic-twosided' });
      expect(markdown).toContain('2 below-cut pairs read and 2 promoted');
    });
  });

  it('keeps beyond-margin pairs when the model cannot reject them confidently', async () => {
    await withFakeProvider(0.4, async (baseUrl) => {
      const reading = await scoreOpenSanctionsPairs(pairs, {
        randomPairs: 200,
        gate: {
          apiKey: 'test-key',
          apiBaseUrl: baseUrl,
          pairsPerRun: 1,
          beyondPairs: 2,
          beyondRejectBelow: 0.25,
          threshold: 0.5,
        },
      });
      const gate = reading.gate!;
      expect(gate.pairsPerRun).toBe(1);
      expect(gate.beyondPairs).toBe(2);
      expect(gate.evaluated).toBe(3);
      expect(gate.beyondEvaluated).toBe(2);
      expect(gate.accepted).toBe(0);
      expect(gate.rejected).toBe(1);
      expect(gate.uncertain).toBe(2);
      expect(gate.gatedPairs).toBe(pairs.length - 1);
      const markdown = renderOpenSanctionsMarkdown({ ...reading, sample: 'synthetic-beyond' });
      expect(markdown).toContain('2 beyond-margin pairs read (2 kept on an unsure rejection)');
    });
  });

  it('drops beyond-margin pairs only when the rejection is confident', async () => {
    await withFakeProvider(0.1, async (baseUrl) => {
      const reading = await scoreOpenSanctionsPairs(pairs, {
        randomPairs: 200,
        gate: {
          apiKey: 'test-key',
          apiBaseUrl: baseUrl,
          pairsPerRun: 1,
          beyondPairs: 2,
          beyondRejectBelow: 0.25,
          threshold: 0.5,
        },
      });
      const gate = reading.gate!;
      expect(gate.evaluated).toBe(3);
      expect(gate.beyondEvaluated).toBe(2);
      expect(gate.rejected).toBe(3);
      expect(gate.uncertain).toBe(0);
      expect(gate.gatedPairs).toBe(pairs.length - 3);
      const markdown = renderOpenSanctionsMarkdown({ ...reading, sample: 'synthetic-beyond' });
      expect(markdown).toContain('2 beyond-margin pairs read (0 kept on an unsure rejection)');
    });
  });

  it('reads several pairs per prompt when pairsPerPrompt is set', async () => {
    let requests = 0;
    const server = createServer((request, response) => {
      request.resume();
      request.on('end', () => {
        requests += 1;
        response.writeHead(200, { 'content-type': 'application/json' });
        response.end(
          JSON.stringify({
            choices: [
              {
                message: {
                  content: JSON.stringify([
                    { pair: 1, score: 0.9, reasoning: 'same person' },
                    { pair: 2, score: 0.2, reasoning: 'different person' },
                  ]),
                },
              },
            ],
            usage: { prompt_tokens: 17, completion_tokens: 5 },
          }),
        );
      });
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const port = (server.address() as AddressInfo).port;
    try {
      const reading = await scoreOpenSanctionsPairs(pairs, {
        randomPairs: 200,
        gate: {
          apiKey: 'test-key',
          apiBaseUrl: `http://127.0.0.1:${port}`,
          pairsPerRun: 4,
          pairsPerPrompt: 2,
          threshold: 0.5,
        },
      });
      const gate = reading.gate!;
      expect(requests).toBe(2);
      expect(gate.evaluated).toBe(4);
      expect(gate.accepted).toBe(2);
      expect(gate.rejected).toBe(2);
      expect(gate.promptTokens).toBe(34);
      expect(gate.completionTokens).toBe(10);
      expect(gate.costUSD).toBeGreaterThan(0);
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });

  it('refuses a gated run without an API key', async () => {
    await expect(
      scoreOpenSanctionsPairs(pairs, {
        randomPairs: 200,
        gate: { apiKey: '', pairsPerRun: 2 },
      }),
    ).rejects.toThrow(/apiKey/);
  });
});

describe('gateOptionsFromFlags', () => {
  const read = (values: Record<string, string>) => (name: string) => values[name];
  const env = { DEEPSEEK_API_KEY: 'test-key' };

  it('returns undefined when the gate switch is absent or disabled', () => {
    expect(gateOptionsFromFlags(read({}), env)).toBeUndefined();
    for (const value of ['0', 'false', 'no', ' FALSE ']) {
      expect(gateOptionsFromFlags(read({ gate: value }), {})).toBeUndefined();
    }
  });

  it('rejects an unrecognised gate value', () => {
    expect(() => gateOptionsFromFlags(read({ gate: 'maybe' }), env)).toThrow(/--gate/);
  });

  it('requires the API key only when the gate is enabled', () => {
    expect(() => gateOptionsFromFlags(read({ gate: '1' }), {})).toThrow(/DEEPSEEK_API_KEY/);
    expect(() => gateOptionsFromFlags(read({ gate: 'true' }), { DEEPSEEK_API_KEY: '' })).toThrow(
      /DEEPSEEK_API_KEY/,
    );
  });

  it('parses every gate flag and trims text values', () => {
    const options = gateOptionsFromFlags(
      read({
        gate: 'YES',
        'gate-provider': ' deepseek ',
        'gate-model': ' deepseek-chat ',
        'gate-base-url': ' http://127.0.0.1:8080/v1 ',
        'gate-pairs': '400',
        'gate-below': '200',
        'gate-beyond': '150',
        'gate-beyond-reject-below': '0.25',
        'gate-promotion-threshold': ' 0.9 ',
        'gate-second-opinion': ' true ',
        'gate-second-opinion-threshold': ' 0.6 ',
        'gate-second-opinion-floor': ' 0.999 ',
        'gate-batch': '5',
        'gate-audit': ' true ',
        'gate-budget': '600000',
        'gate-max-tokens': '600',
        'gate-threshold': '0.65',
      }),
      env,
    );
    expect(options).toStrictEqual({
      apiKey: 'test-key',
      provider: 'deepseek',
      model: 'deepseek-chat',
      apiBaseUrl: 'http://127.0.0.1:8080/v1',
      pairsPerRun: 400,
      belowPairs: 200,
      beyondPairs: 150,
      beyondRejectBelow: 0.25,
      promotionThreshold: 0.9,
      secondOpinion: true,
      secondOpinionThreshold: 0.6,
      secondOpinionBaseFloor: 0.999,
      pairsPerPrompt: 5,
      audit: true,
      tokenBudget: 600000,
      maxTokensPerPair: 600,
      threshold: 0.65,
    });
  });

  it('accepts a zero beyond band as the explicit off switch', () => {
    expect(
      gateOptionsFromFlags(read({ gate: '1', 'gate-beyond': '0', 'gate-batch': '1' }), env),
    ).toStrictEqual({ apiKey: 'test-key', beyondPairs: 0, pairsPerPrompt: 1 });
  });

  it('leaves omitted limits to the shipped defaults', () => {
    expect(gateOptionsFromFlags(read({ gate: '1' }), env)).toStrictEqual({ apiKey: 'test-key' });
  });

  it('turns the audit off explicitly and rejects a typo', () => {
    expect(gateOptionsFromFlags(read({ gate: '1', 'gate-audit': 'no' }), env)).toStrictEqual({
      apiKey: 'test-key',
      audit: false,
    });
    expect(() => gateOptionsFromFlags(read({ gate: '1', 'gate-audit': 'maybe' }), env)).toThrow(
      /--gate-audit/,
    );
  });

  it('parses the independent reviewer flags and resolves its own vendor key', () => {
    const options = gateOptionsFromFlags(
      read({
        gate: '1',
        'gate-reviewer': ' true ',
        'gate-reviewer-provider': ' zhipu ',
        'gate-reviewer-model': ' glm-4.7-flash ',
        'gate-reviewer-base-url': ' https://review.invalid/v4 ',
        'gate-reviewer-threshold': ' 0.6 ',
        'gate-reviewer-floor': ' 0.95 ',
      }),
      { DEEPSEEK_API_KEY: 'first-key', ZHIPU_API_KEY: 'zhipu-key' },
    );
    expect(options).toStrictEqual({
      apiKey: 'first-key',
      reviewer: true,
      reviewerProvider: 'zhipu',
      reviewerModel: 'glm-4.7-flash',
      reviewerApiKey: 'zhipu-key',
      reviewerBaseUrl: 'https://review.invalid/v4',
      reviewerThreshold: 0.6,
      reviewerBaseFloor: 0.95,
    });
  });

  it('defaults the reviewer to Zhipu and demands its own key only when it is on', () => {
    expect(
      gateOptionsFromFlags(read({ gate: '1', 'gate-reviewer': '1' }), {
        DEEPSEEK_API_KEY: 'first-key',
        ZHIPU_API_KEY: 'zhipu-key',
      }),
    ).toStrictEqual({ apiKey: 'first-key', reviewer: true, reviewerApiKey: 'zhipu-key' });
    expect(() =>
      gateOptionsFromFlags(read({ gate: '1', 'gate-reviewer': '1' }), { DEEPSEEK_API_KEY: 'k' }),
    ).toThrow(/ZHIPU_API_KEY/);
    expect(gateOptionsFromFlags(read({ gate: '1', 'gate-reviewer': 'false' }), env)).toStrictEqual({
      apiKey: 'test-key',
      reviewer: false,
    });
  });

  it('reads the reviewer key from the chosen provider’s environment variable', () => {
    const reviewerEnv = {
      DEEPSEEK_API_KEY: 'first-key',
      OPENAI_API_KEY: 'openai-key',
      ANTHROPIC_API_KEY: 'anthropic-key',
    };
    expect(
      gateOptionsFromFlags(
        read({ gate: '1', 'gate-reviewer': '1', 'gate-reviewer-provider': 'deepseek' }),
        reviewerEnv,
      ),
    ).toStrictEqual({
      apiKey: 'first-key',
      reviewer: true,
      reviewerProvider: 'deepseek',
      reviewerApiKey: 'first-key',
    });
    expect(
      gateOptionsFromFlags(
        read({ gate: '1', 'gate-reviewer': '1', 'gate-reviewer-provider': 'openai' }),
        reviewerEnv,
      ),
    ).toStrictEqual({
      apiKey: 'first-key',
      reviewer: true,
      reviewerProvider: 'openai',
      reviewerApiKey: 'openai-key',
    });
    expect(
      gateOptionsFromFlags(
        read({ gate: '1', 'gate-reviewer': '1', 'gate-reviewer-provider': 'anthropic' }),
        reviewerEnv,
      ),
    ).toStrictEqual({
      apiKey: 'first-key',
      reviewer: true,
      reviewerProvider: 'anthropic',
      reviewerApiKey: 'anthropic-key',
    });
    expect(() =>
      gateOptionsFromFlags(
        read({ gate: '1', 'gate-reviewer': '1', 'gate-reviewer-provider': 'ollama' }),
        reviewerEnv,
      ),
    ).toThrow(/no key variable/);
  });

  it('rejects malformed numeric limits and empty text flags', () => {
    for (const [name, value] of [
      ['gate-pairs', '0'],
      ['gate-pairs', '1.5'],
      ['gate-pairs', 'abc'],
      ['gate-budget', '-1'],
      ['gate-max-tokens', '0'],
      ['gate-below', '-1'],
      ['gate-below', '1.5'],
      ['gate-beyond', '-1'],
      ['gate-beyond', '1.5'],
      ['gate-beyond', 'abc'],
      ['gate-beyond-reject-below', '-0.1'],
      ['gate-beyond-reject-below', '1.1'],
      ['gate-beyond-reject-below', 'NaN'],
      ['gate-promotion-threshold', '-0.1'],
      ['gate-promotion-threshold', '1.1'],
      ['gate-promotion-threshold', 'NaN'],
      ['gate-promotion-threshold', 'abc'],
      ['gate-second-opinion', 'maybe'],
      ['gate-second-opinion-threshold', '-0.1'],
      ['gate-second-opinion-threshold', '1.1'],
      ['gate-second-opinion-threshold', 'NaN'],
      ['gate-second-opinion-threshold', 'abc'],
      ['gate-second-opinion-floor', '-0.1'],
      ['gate-second-opinion-floor', '1.1'],
      ['gate-second-opinion-floor', 'NaN'],
      ['gate-second-opinion-floor', 'abc'],
      ['gate-batch', '0'],
      ['gate-batch', '1.5'],
      ['gate-audit', 'maybe'],
      ['gate-reviewer', 'maybe'],
      ['gate-reviewer-threshold', '-0.1'],
      ['gate-reviewer-threshold', '1.1'],
      ['gate-reviewer-threshold', 'NaN'],
      ['gate-reviewer-threshold', 'abc'],
      ['gate-reviewer-floor', '-0.1'],
      ['gate-reviewer-floor', '1.1'],
      ['gate-reviewer-floor', 'NaN'],
      ['gate-reviewer-floor', 'abc'],
    ] as const) {
      expect(() => gateOptionsFromFlags(read({ gate: '1', [name]: value }), env)).toThrow(
        new RegExp(`--${name}`),
      );
    }
    for (const value of ['-0.1', '1.1', 'NaN']) {
      expect(() => gateOptionsFromFlags(read({ gate: '1', 'gate-threshold': value }), env)).toThrow(
        /--gate-threshold/,
      );
    }
    for (const name of [
      'gate-provider',
      'gate-model',
      'gate-base-url',
      'gate-reviewer-provider',
      'gate-reviewer-model',
      'gate-reviewer-base-url',
    ]) {
      expect(() => gateOptionsFromFlags(read({ gate: '1', [name]: '  ' }), env)).toThrow(
        new RegExp(`--${name}`),
      );
    }
  });
});
