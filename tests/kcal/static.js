// Static checks: syntax, duplicate function names in the one-scope app.js, element ids.
const fs = require('fs'); const path = require('path'); const { execFileSync } = require('child_process');
const { ROOT } = require('./harness');
module.exports = function staticChecks() {
  const fails = []; const K = path.join(ROOT, 'app-kcal');
  for (const f of ['app.js', 'gemini-prompt.js']) { try { execFileSync(process.execPath, ['--check', path.join(K, f)]); } catch (e) { fails.push(`${f}: syntax error`); } }
  const js = fs.readFileSync(path.join(K, 'app.js'), 'utf8'); const html = fs.readFileSync(path.join(K, 'index.html'), 'utf8');
  const fn = {}; for (const m of js.matchAll(/^\s*(?:async\s+)?function\s+([A-Za-z0-9_$]+)/gm)) fn[m[1]] = (fn[m[1]] || 0) + 1;
  Object.entries(fn).filter(([, n]) => n > 1).forEach(([k]) => fails.push(`function ${k} is declared twice (one replaces the other)`));
  const ids = [...html.matchAll(/id="([^"]+)"/g)].map((m) => m[1]); const seen = new Set();
  ids.forEach((i) => { if (seen.has(i)) fails.push(`duplicate id #${i}`); seen.add(i); });
  const made = new Set([...js.matchAll(/id="([^"$]+)"/g)].map((m) => m[1]));
  for (const m of js.matchAll(/\$\('#([A-Za-z0-9_-]+)/g)) if (!seen.has(m[1]) && !made.has(m[1])) fails.push(`$('#${m[1]}') has no element`);
  const v = (re, f) => (fs.readFileSync(path.join(ROOT, f), 'utf8').match(re) || [])[1];
  const ver = [v(/const VERSION = '([^']+)'/, 'app-kcal/app.js'), v(/"version": "([^"]+)"/, 'version.json'), ...[...html.matchAll(/\?v=([\d.]+)/g)].map((m) => m[1])];
  if (new Set(ver).size !== 1) fails.push(`versions differ: ${[...new Set(ver)].join(', ')}`);
  // The Gemini chain is written in 4 places; same models, same order (2.5.110).
  const chain = (re, f) => ((fs.readFileSync(path.join(ROOT, f), 'utf8').match(re) || [])[1] || '').match(/gemini-[\w.-]+/g) || [];
  const main = chain(/const MODELS = \[([^\]]*)\]/, 'app-kcal/gemini-prompt.js').join(' ');
  if (!main) fails.push('no Gemini models found in gemini-prompt.js');
  [[/ALLOWED_MODELS = new Set\(\[([^\]]*)\]/, 'api/gemini.ts'], [/SUPPORTED_MODELS = \[([^\]]*)\]/, 'app.js'], [/FALLBACK_PRIORITY = \[([^\]]*)\]/, 'app.js']]
    .forEach(([re, f]) => { if (chain(re, f).join(' ') !== main) fails.push(`Gemini models in ${f} differ from gemini-prompt.js: ${re.source.split(' ')[0]}`); });
  return { name: 'static checks', fails: [...new Set(fails)] };
};
