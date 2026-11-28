#!/usr/bin/env node
/* KCAL — PROBE EVERY GEMINI MODEL IN THE CHAIN WITH THE REAL PROMPT (copied from Thai-Koala's).
 *
 *   GEMINI_API_KEY=... node scripts/probe-models.mjs          daily: 1 meal per model
 *   GEMINI_API_KEY=... node scripts/probe-models.mjs --full   weekly: 5 meals, timed, Google's list
 *
 * Sends the exact body the app sends (app-kcal/gemini-prompt.js) with the default food library as
 * LIBRARY_CONTEXT. A model passes a meal when it answers valid JSON with numeric items. Each meal
 * has a known reference kcal, so the run also reports ACCURACY drift (report only).
 * Prints PROMOTE (reorder the chain), RETIRED (replace a model), CANDIDATE (new flash model to add),
 * MISMATCH (chain not allowed by api/gemini.ts). Fails (red run) only when no model answers.
 * No key and no answer text is printed.
 */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
globalThis.window = globalThis;
new Function(readFileSync(join(root, 'app-kcal/gemini-prompt.js'), 'utf8'))();
new Function(readFileSync(join(root, 'lib/generated_libraries.js'), 'utf8'))();
const { MODELS: chain, buildBody, readAnswer, PROMPT_VERSION } = globalThis.KCAL_PROMPT;
const key = process.env.GEMINI_API_KEY;
if (!key) { console.error('GEMINI_API_KEY is not set.'); process.exit(2); }

// Same LIBRARY_CONTEXT format the app builds from the default library.
const r1 = (v) => Math.round(Number(v) * 10) / 10;
const memory = '\n\nLIBRARY_CONTEXT (item | serving | values per that serving):\n' +
  (globalThis.FITLOG_HOST_FOOD_LIBRARY_CSV || '').trim().split(/\r?\n/).slice(1).map((l) => {
    const [, item, size, kcal, p, f, c, su, fb] = l.split(',');
    return `${item} | ${size} | ${Math.round(+kcal)} kcal, P ${r1(p)}, F ${r1(f)}, C ${r1(c)}, Su ${r1(su)}, Fb ${r1(fb)}`;
  }).join('\n');

const FULL = process.argv.includes('--full');
// [meal text, reference kcal, allowed relative error] — reference values from standard food tables.
const MEALS = [
  ['1 can Coca-Cola 330ml', 139, 0.15],
  ['200g cooked white rice', 260, 0.2],
  ['2 large boiled eggs', 155, 0.25],
  ['150g grilled chicken breast, no skin', 248, 0.2],
  ['1 medium banana', 105, 0.25],
];
const INPUTS = FULL ? MEALS : MEALS.slice(0, 1);
const SLOW_MS = 15000;   // the app gives up at 60s; a person waits ~15s happily
const API = 'https://generativelanguage.googleapis.com/v1beta';

async function ask(model, text, legacy) {
  const res = await fetch(`${API}/models/${model}:generateContent`, {
    method: 'POST', headers: { 'content-type': 'application/json', 'x-goog-api-key': key },
    body: JSON.stringify(buildBody(text, [], memory, legacy)), signal: AbortSignal.timeout(60000),
  });
  return { res, json: await res.json().catch(() => null) };
}

async function probe(model) {
  let ok = 0; const fails = [], times = [], off = [];
  for (const [text, ref, tol] of INPUTS) {
    const t0 = Date.now();
    try {
      let { res, json } = await ask(model, text, false);
      if (res.status === 400) ({ res, json } = await ask(model, text, true)); // same retry as the app
      const ans = res.ok ? readAnswer(json) : null;
      if (!ans || !ans.items.every((i) => Number.isFinite(Number(i.kcal)))) { fails.push(res.status); continue; }
      ok += 1; times.push(Date.now() - t0);
      const kcal = ans.items.reduce((s, i) => s + Number(i.kcal), 0);
      if (Math.abs(kcal - ref) / ref > tol) off.push(`"${text}" ${Math.round(kcal)} vs ~${ref}`);
    } catch (e) { fails.push(e.name === 'TimeoutError' ? 'timeout' : e.message); }
  }
  const median = times.length ? times.sort((a, b) => a - b)[Math.floor(times.length / 2)] : null;
  console.log(`${model.padEnd(26)} ${ok}/${INPUTS.length}  ${median === null ? '   —  ' : String(median).padStart(6) + 'ms'}${fails.length ? '   failed: ' + fails.join(', ') : ''}`);
  if (off.length) console.log(`  ACCURACY: ${model} outside tolerance — ${off.join('; ')}`);
  return { model, ok, median };
}

console.log(`Kcal prompt ${PROMPT_VERSION}, ${FULL ? 'weekly full' : 'daily'} probe\n`);

// The chain must be callable through the proxy.
const proxy = readFileSync(join(root, 'api/gemini.ts'), 'utf8');
for (const m of chain) if (!proxy.includes(`'${m}'`)) console.log(`MISMATCH: ${m} is in MODELS but not in ALLOWED_MODELS in api/gemini.ts — the app cannot call it.`);

const results = [];
for (const model of chain) results.push(await probe(model));
const good = (r) => r.ok === INPUTS.length;

if (FULL) {
  const first = results[0];
  const fastest = results.filter(good).sort((a, b) => a.median - b.median)[0];
  const firstIsFine = good(first) && first.median <= SLOW_MS;
  console.log(fastest && !firstIsFine && fastest.model !== first.model
    ? `\nPROMOTE: ${fastest.model} (5/5, ${fastest.median}ms) — ${first.model} is ${good(first) ? `slow (${first.median}ms)` : `failing (${first.ok}/5)`}. Move it to the front of MODELS in app-kcal/gemini-prompt.js.`
    : '\nchain order stands.');

  const listed = [];
  try {
    let page = '';
    do {
      const r = await fetch(`${API}/models?pageSize=1000${page ? `&pageToken=${page}` : ''}`, { headers: { 'x-goog-api-key': key }, signal: AbortSignal.timeout(20000) });
      const j = await r.json();
      for (const m of j.models || []) if ((m.supportedGenerationMethods || []).includes('generateContent')) listed.push(m.name.replace(/^models\//, ''));
      page = j.nextPageToken || '';
    } while (page);
  } catch (e) { console.log(`\nmodel list unavailable: ${e.message}`); }
  if (listed.length) {
    for (const m of chain) if (!listed.includes(m)) console.log(`RETIRED: ${m} is no longer in Google's model list — replace it in MODELS (app-kcal/gemini-prompt.js) and ALLOWED_MODELS (api/gemini.ts).`);
    const candidates = listed.filter((m) => /^gemini-[\d.]+-flash(-lite)?(-preview)?$/.test(m) && !chain.includes(m))
      .sort((a, b) => parseFloat(b.split('-')[1]) - parseFloat(a.split('-')[1])).slice(0, 3);
    if (candidates.length) {
      console.log('\nnew flash models Google lists, tried with the real prompt:');
      for (const m of candidates) {
        const r = await probe(m);
        if (good(r) && (!fastest || r.median < fastest.median))
          console.log(`CANDIDATE: ${m} went 5/5 at ${r.median}ms, faster than anything in the chain — add it to MODELS and ALLOWED_MODELS.`);
      }
    } else console.log('\nno new flash models in Google\'s list.');
  }
}

// Red only when meals would actually fail: no model in the chain answered.
if (!results.some((r) => r.ok >= Math.max(1, INPUTS.length - 1))) {
  console.error('FAIL  no model in the chain answered — Kcal cannot analyse meals');
  process.exit(1);
}
