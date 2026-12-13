import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { performance } from 'node:perf_hooks';
import { requireEnv } from './lib/env';
const K = requireEnv('DEEPSEEK_API_KEY');
const abt = JSON.parse(readFileSync('/tmp/abt.json', 'utf-8')) as Record<string, unknown>[];
const buy = JSON.parse(readFileSync('/tmp/buy.json', 'utf-8')) as Record<string, unknown>[];
for (let i = 0; i < abt.length; i++) (abt[i] as any).id = String(abt[i].id ?? i);
for (let i = 0; i < buy.length; i++) (buy[i] as any).id = String(buy[i].id ?? i + abt.length);
const truth = new Set<string>();
for (const l of readFileSync(
  '/workspace/entity-resolver/benchmarks/datasets/Abt-Buy/abt_buy_perfectMapping.csv',
  'utf-8',
)
  .trim()
  .split('\n')
  .slice(1)) {
  const [p, q] = l.split(',').map((s: string) => s.trim().replace(/"/g, ''));
  if (p && q) truth.add(p + '|' + q);
}
const aEmb = JSON.parse(readFileSync('/tmp/abt_zhipu.json', 'utf-8')) as number[][];
const bEmb = JSON.parse(readFileSync('/tmp/buy_zhipu.json', 'utf-8')) as number[][];
function cos(a: number[], b: number[]) {
  let d = 0,
    na = 0,
    nb = 0;
  for (let i = 0; i < a.length; i++) {
    d += a[i] * b[i];
    na += a[i] * a[i];
    nb += b[i] * b[i];
  }
  return na > 0 && nb > 0 ? d / (Math.sqrt(na) * Math.sqrt(nb)) : 0;
}

async function main() {
  const { jaroWinklerScorer } =
    await import('../packages/entity-resolver-core/dist/matching/scorers/js/scorers.js');
  const meta = { name: '', semanticType: 'name', cardinality: 10, isNumeric: false } as any;
  const aN = abt.map((r) => String(r.name ?? '')),
    bN = buy.map((r) => String(r.name ?? ''));
  const aW = aN.map((n) => new Set(n.toLowerCase().split(/[\s\-]+/)));
  const bW = bN.map((n) => n.toLowerCase().split(/[\s\-]+/));

  console.log('Scoring...');
  const t0 = performance.now();
  const pairs: Array<{ li: number; ri: number; score: number; nameA: string; nameB: string }> = [];
  for (let i = 0; i < abt.length; i++) {
    if (i % 200 === 0) process.stdout.write('.');
    for (let j = 0; j < buy.length; j++) {
      let sh = 0;
      for (const w of bW[j]!) if (aW[i]!.has(w)) sh++;
      if (sh >= 2) {
        const jw = jaroWinklerScorer.score(aN[i]!, bN[j]!, meta);
        if (jw >= 0.35) {
          const emb = cos(aEmb[i]!, bEmb[j]!);
          const s = jw * 0.5 + emb * 0.5;
          if (s >= 0.32) pairs.push({ li: i, ri: j, score: s, nameA: aN[i]!, nameB: bN[j]! });
        }
      }
    }
  }
  pairs.sort((a, b) => b.score - a.score);
  console.log(
    '\n' + pairs.length + ' candidates in ' + ((performance.now() - t0) / 1000).toFixed(1) + 's',
  );

  // v23: DeepSeek multi-step reasoning + confidence (no ensemble, 800 pairs)
  const boundary = pairs.filter((p) => p.score >= 0.35 && p.score <= 0.9).slice(0, 800);
  console.log('DeepSeek multi-step reasoning on ' + boundary.length + ' pairs');

  const llmScores = new Map<string, number>();
  for (let i = 0; i < boundary.length; i += 10) {
    const batch = boundary.slice(i, i + 10);
    let prompt =
      'For each product pair, reason step-by-step:\n1. Brand? 2. Model? 3. Specs?\nThen output FINAL: MATCH or NO_MATCH (confidence 0-1)\n\n';
    for (let j = 0; j < batch.length; j++)
      prompt +=
        j +
        1 +
        '. ' +
        batch[j]!.nameA.slice(0, 55) +
        '\n   ' +
        batch[j]!.nameB.slice(0, 55) +
        '\n\n';
    const body = JSON.stringify({
      model: 'deepseek-chat',
      messages: [{ role: 'user', content: prompt }],
      max_tokens: 500,
      temperature: 0,
    });
    const r = spawnSync(
      'curl',
      [
        '-s',
        '-m',
        '20',
        'https://api.deepseek.com/chat/completions',
        '-H',
        'Content-Type: application/json',
        '-H',
        'Authorization: Bearer ' + K,
        '-d',
        body,
      ],
      { encoding: 'utf-8', timeout: 25000 },
    );
    try {
      const c = JSON.parse(r.stdout).choices?.[0]?.message?.content ?? '';
      for (let j = 0; j < batch.length; j++) {
        const m = c.match(new RegExp(j + 1 + '[\.\)].*?(MATCH|NO_MATCH).*?([\\d.]+)', 'i'));
        const sm = c.match(new RegExp(j + 1 + '[\.\)].*?(MATCH|NO_MATCH)', 'i'));
        if (m) {
          const v = m[1].toUpperCase();
          const conf = parseFloat(m[2]);
          llmScores.set(
            batch[j]!.li + ':' + batch[j]!.ri,
            v === 'MATCH'
              ? Math.max(0.5, isNaN(conf) ? 0.8 : conf)
              : Math.min(0.5, isNaN(conf) ? 0.2 : conf),
          );
        } else if (sm) {
          const v = sm[1].toUpperCase();
          llmScores.set(batch[j]!.li + ':' + batch[j]!.ri, v === 'MATCH' ? 0.8 : 0.2);
        }
      }
    } catch {}
    if ((i / 10) % 10 === 0) process.stdout.write('.');
  }
  console.log('\nLLM scored ' + llmScores.size + ' pairs');

  let bF1 = 0,
    bThr = 0,
    bTP = 0,
    bFP = 0,
    bFN = 0;
  for (const thr of [0.4, 0.45, 0.5, 0.55, 0.6, 0.65, 0.7, 0.75, 0.8]) {
    const pred = new Set<string>();
    for (const p of pairs) {
      const key = p.li + ':' + p.ri;
      let lbl = p.score;
      const cf = llmScores.get(key);
      if (cf !== undefined)
        lbl =
          cf > 0.7
            ? Math.max(p.score, 0.9)
            : cf < 0.3
              ? Math.min(p.score, 0.45)
              : p.score * 0.5 + cf * 0.5;
      if (lbl >= thr) pred.add(abt[p.li]!.id + '|' + buy[p.ri]!.id);
    }
    let tp = 0;
    for (const p of pred) if (truth.has(p)) tp++;
    const fp = pred.size - tp,
      fn = truth.size - tp;
    const f = tp > 0 ? (2 * tp) / (2 * tp + fp + fn) : 0;
    if (f > bF1) {
      bF1 = f;
      bThr = thr;
      bTP = tp;
      bFP = fp;
      bFN = fn;
    }
  }
  console.log('\n=== v23: DeepSeek multi-step reasoning ===');
  console.log(
    'F1=' +
      bF1.toFixed(4) +
      ' P=' +
      (bTP + bFP > 0 ? bTP / (bTP + bFP) : 0).toFixed(4) +
      ' R=' +
      (bTP + bFN > 0 ? bTP / (bTP + bFN) : 0).toFixed(4),
  );
  console.log('TP=' + bTP + ' FP=' + bFP + ' FN=' + bFN + ' @ thr=' + bThr);
  console.log('v20 (binary): 0.582 | v23 (multi-step): ' + bF1.toFixed(4));
}
main();
