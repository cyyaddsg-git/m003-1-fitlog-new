#!/usr/bin/env node
// Release gate for the kcal app: node tests/kcal/run.js → prints ALL PASS or the failures (exit code 1).
const { serve, launch } = require('./harness'); const staticChecks = require('./static'); const flows = require('./flows'); const monkey = require('./monkey');
(async () => {
  const results = [staticChecks()]; const srv = await serve(); const browser = await launch();
  try {
    results.push(...await flows(browser, srv));
    if (!process.argv.includes('--quick')) results.push(await monkey(browser, srv, { label: 'midday' }));
  } finally { await browser.close(); srv.close(); }
  let bad = 0; for (const r of results) { console.log(`${r.fails.length ? 'FAIL' : 'pass'}  ${r.name}`); r.fails.forEach((f) => console.log('      - ' + f)); bad += r.fails.length ? 1 : 0; }
  console.log(bad ? `\n${bad} FAILED` : '\nALL PASS'); process.exit(bad ? 1 : 0);
})();
