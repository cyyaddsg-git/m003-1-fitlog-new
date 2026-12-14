// Shared test harness: static server for the repo + a page with a fake Firebase (seeded data) and a fake Gemini.
// Needs Playwright (require('playwright')). No network, no real accounts.
const { chromium } = require('playwright');
const http = require('http'); const fs = require('fs'); const path = require('path');
const ROOT = path.resolve(__dirname, '../..');
const TYPES = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.png': 'image/png', '.json': 'application/json', '.webmanifest': 'application/json' };
function serve() {
  return new Promise((ok) => {
    const srv = http.createServer((q, r) => {
      let p = decodeURIComponent(q.url.split('?')[0]); if (p.endsWith('/')) p += 'index.html';
      const f = path.join(ROOT, p); if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
      r.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r);
    }).listen(0, () => ok(srv));
  });
}
const DAY = '2026-12-07'; const YDAY = '2026-12-06';
const it = (item, kcal, p, f, c) => ({ item, amount: 100, unit: 'g', kcal, p, f, c, su: 2, fb: 1 });
const ent = (id, at, name, items) => { const total = {}; ['kcal', 'p', 'f', 'c', 'su', 'fb'].forEach((k) => { total[k] = items.reduce((s, x) => s + x[k], 0); }); return { id, at, name, input: name, items, total, notes: ['test note'], confidence: 'high', model: 'food' }; };
const PROFILE = { sex: 'female', age: '40', height: '160', weight: '55', act: '1.375', goal: 'cut', planLog: { '2026-11-01': { goal: 'cut', prot: 'B', cyc: false } } };
// Full data set; the email is in IDEA_FREE so Smart suggestion and My recipes are on.
function richSeed() {
  return { email: 'cyy.add@gmail.com', docs: {
    v3Profile: { ...PROFILE, recSeeds: ['seed-nora-donut'] },
    v3Log: { [DAY]: [ent('e1', `${DAY}T08:10:00+08:00`, 'Oats and eggs', [it('oats 50g', 190, 7, 3, 33), it('2 eggs', 143, 12, 10, 1)]), ent('e2', `${DAY}T12:40:00+08:00`, 'Chicken rice', [it('chicken rice', 600, 30, 20, 70)])],
      [YDAY]: [ent('e3', `${YDAY}T19:00:00+08:00`, 'Fish soup', [it('fish soup', 400, 30, 8, 50)])] },
    v3Water: { [DAY]: 750 }, v3Weight: { [YDAY]: 55.2 }, v3Move: { [DAY]: [{ id: 'm1', name: 'Walk', min: 30, kcal: 120 }] },
    library: [{ id: 'k3f-a', item: 'Almond flour', brand: '', basis: '100', unit: 'g', serving: '100 g', kcal: 578, p: 26, f: 50, c: 16, su: 4, fb: 9 },
      { id: 'k3f-b', item: 'Protein bar', brand: 'X', basis: 'serving', unit: 'g', servingSize: 60, serving: '1 serving (60 g)', kcal: 220, p: 20, f: 8, c: 20, su: 3, fb: 5 }],
    v3Recipes: [{ id: 'r-x', name: 'Test cookies', makes: 10, unit: 'cookies', ings: [{ item: 'Almond flour', por: '100 g' }], steps: ['Mix.', 'Bake.'], calc: null },
      { id: 'r-y', name: 'Blondies', makes: 9, unit: 'pieces', steps: ['Blend.'], calc: { at: '2026-12-06T10:00:00Z' }, // amount typed at the end (2.5.94)
        ings: [{ item: 'Lakanto Monk Fruit Sweetener 77g (4g is 0kcal)', por: '', v: { kcal: 0, p: 0, f: 0, c: 77, su: 0, fb: 0 }, src: 'ai' },
          { item: 'Almond flour', por: '100 g', v: { kcal: 579, p: 21, f: 50, c: 22, su: 4, fb: 12 }, src: 'lib' }] }] } };
}
// AI stub: answers one item per numbered line it is asked for (recipes), else one rice item. Records each request.
function aiAnswer(body) {
  const txt = JSON.stringify(body.contents); const lines = (txt.match(/\\n\d+\. [^\\"]*/g) || []).map((l) => l.replace(/^\\n\d+\. /, ''));
  const items = lines.length ? lines.map((l, i) => ({ item: l, amount: 1, unit: 'g', kcal: 100 + i, p: 1, f: 5, c: 10, su: 1, fb: 0 }))
    : /NUTRITION LABEL ONLY/.test(txt) ? [{ item: 'Cirio Chick Peas (100g)', amount: 100, unit: 'g', kcal: 121, p: 7.7, f: 2.7, c: 11.2, su: 1.8, fb: 10.7 }]
    : /lakanto/i.test(txt) ? [{ item: 'Lakanto sweetener 77g', amount: 77, unit: 'g', kcal: 0, p: 0, f: 0, c: 77, su: 0, fb: 0, swt: 77 }] // sweetener, reported as swt
    : /erythritol/i.test(txt) ? [{ item: 'erythritol 50g', amount: 50, unit: 'g', kcal: 10, p: 0, f: 0, c: 50, su: 0, fb: 0 }] // no swt: the name protects it
    : /cirio/i.test(txt) ? [{ item: 'Cirio chickpeas 190g', amount: 190, unit: 'g', kcal: 229, p: 14.6, f: 5.1, c: 21.2, su: 3.4, fb: 20.3 }] // EU label: carbs without fibre
    : /badkcal/i.test(txt) ? [{ item: 'noodles 200g', amount: 200, unit: 'g', kcal: 600, p: 10, f: 5, c: 30, su: 2, fb: 2 }] // kcal far from its macros (~201)
    : [{ item: 'kimchi 70g', amount: 70, unit: 'g', kcal: 21, p: 1.1, f: 0.4, c: 3.5, su: 1.4, fb: 1.4 }];
  return { candidates: [{ content: { parts: [{ text: JSON.stringify({ name: 'Test meal', items, confidence: 'high', notes: [] }) }] } }] };
}
async function launch() { return chromium.launch(); }
async function openApp(browser, srv, { seed = richSeed(), time = `${DAY}T13:30:00+08:00`, width = 393, perms = [] } = {}) {
  const ctx = await browser.newContext({ viewport: { width, height: 852 }, timezoneId: 'Asia/Singapore', permissions: perms });
  const pg = await ctx.newPage(); pg.errs = []; pg.ai = [];
  pg.on('pageerror', (e) => pg.errs.push('pageerror: ' + e.message));
  pg.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) pg.errs.push('console: ' + m.text().slice(0, 200)); });
  pg.on('dialog', (d) => d.accept().catch(() => {}));
  await pg.clock.setFixedTime(new Date(time));
  await pg.addInitScript((s) => { window.__SEED = s; }, seed);
  await pg.route(/gstatic\.com/, (rt) => rt.request().url().includes('firebase-app') ? rt.fulfill({ contentType: 'text/javascript', body: fs.readFileSync(path.join(__dirname, 'stub-firebase.js'), 'utf8') }) : rt.fulfill({ contentType: 'text/javascript', body: '' }));
  await pg.route('**/api/gemini', async (rt) => { const body = JSON.parse(rt.request().postData()).body; pg.ai.push(body); await rt.fulfill({ contentType: 'application/json', body: JSON.stringify(aiAnswer(body)) }); });
  await pg.goto(`http://localhost:${srv.address().port}/app-kcal/`); await pg.waitForTimeout(800);
  return { ctx, pg };
}
const store = (pg, name) => pg.evaluate((n) => { const d = window.__STORE[n]; return d ? JSON.parse(d.payload) : undefined; }, name);
module.exports = { ROOT, DAY, YDAY, serve, launch, openApp, richSeed, store, PROFILE };
