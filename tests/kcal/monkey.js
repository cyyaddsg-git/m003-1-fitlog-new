// Tap-everything smoke test: every Home control on a fresh page, then every visible control in what it opens.
// Fails on any page error or console error. Hidden swipe actions that can't be tapped are skipped, not failures.
const { openApp } = require('./harness');
const SKIP = /signInBtn|accBtn/; // real Google sign-in / sign-out
const tag = (pg) => pg.evaluate(() => {
  const open = [...document.querySelectorAll('.sheet-bg')].filter((x) => !x.hidden); const root = open.length ? open[open.length - 1] : document.body;
  const els = [...root.querySelectorAll('button, [data-s], [data-idea], [data-rid], [role=button]')];
  return els.filter((e) => { const r = e.getBoundingClientRect(); return r.width > 2 && r.height > 2 && !e.disabled && !e.closest('[hidden]') && getComputedStyle(e).visibility !== 'hidden'; })
    .map((e, i) => { e.setAttribute('data-mk', String(i)); return { i, d: ((e.id ? '#' + e.id + ' ' : '') + (e.textContent || e.getAttribute('aria-label') || '').trim().replace(/\s+/g, ' ')).slice(0, 50) }; });
});
async function tap(pg, d) { const now = await tag(pg); const m = now.find((x) => x.d === d); if (!m) return false;
  try { await pg.click(`[data-mk="${m.i}"]`, { timeout: 1200 }); } catch { return false; } await pg.waitForTimeout(150); return true; }
module.exports = async function monkey(browser, srv, opts = {}) {
  const fails = []; const first = await openApp(browser, srv, opts); const top = await tag(first.pg); await first.ctx.close();
  for (const t of top) {
    if (SKIP.test(t.d)) continue;
    const { ctx, pg } = await openApp(browser, srv, opts);
    if (await tap(pg, t.d)) for (const c of (await tag(pg)).slice(0, 50)) { if (SKIP.test(c.d)) continue; await tap(pg, c.d); if (pg.errs.length) fails.push(`${t.d} → ${c.d}: ${[...new Set(pg.errs.splice(0))].join(' | ')}`); }
    if (pg.errs.length) fails.push(`${t.d}: ${[...new Set(pg.errs.splice(0))].join(' | ')}`);
    await ctx.close();
  }
  return { name: `tap-everything (${opts.label || 'default'}, ${top.length} Home controls)`, fails };
};
