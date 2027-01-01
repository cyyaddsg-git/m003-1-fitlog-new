// Key user flows with assertions. Each flow gets a fresh page; any page error also fails it.
// Add a flow here for every bug fixed (name it after the version).
const { openApp, store, DAY, richSeed, PROFILE } = require('./harness');
const txt = async (pg, s) => ((await pg.textContent(s)) || '').replace(/\s+/g, ' ').trim();
const FLOWS = {
  async 'home renders'(pg, ok) {
    ok(await pg.isVisible('#logBtn'), 'Log meal button visible');
    ok(/\d/.test(await txt(pg, '#left')) && /\d/.test(await txt(pg, '#goalNum')), 'ring and goal show numbers');
  },
  async 'pick a library food → amount → log (2.5.80)'(pg, ok) {
    await pg.click('#logBtn'); await pg.click('#mealText'); await pg.keyboard.type('almond fl'); await pg.waitForTimeout(250);
    await pg.click('#suggest [data-s="0"]'); await pg.waitForTimeout(250);
    ok(await pg.isVisible('#amtSheet'), 'amount sheet opens');
    await pg.click('#amtAdd'); await pg.waitForTimeout(250);
    ok(/Almond flour/.test(await txt(pg, '#basket')), 'chip in basket');
    await pg.click('#addBtn'); await pg.waitForTimeout(1000); // saves are sent 0.6 s after a change
    const day = (await store(pg, 'v3Log'))[DAY]; ok(day.length === 3 && /Almond flour/.test(day[2].name), 'logged without AI');
    ok(pg.ai.length === 0, 'no AI call for chips only');
  },
  async 'chips + text: AI is told what is already counted (2.5.82)'(pg, ok) {
    await pg.click('#logBtn'); await pg.click('#mealText'); await pg.keyboard.type('protein bar'); await pg.waitForTimeout(250);
    await pg.click('#suggest [data-s="0"]'); await pg.waitForTimeout(250); await pg.click('#amtAdd'); await pg.waitForTimeout(200);
    await pg.click('#mealText'); await pg.keyboard.type('kimchi 70g'); await pg.click('#addBtn'); await pg.waitForTimeout(1200);
    const sys = pg.ai[0] ? pg.ai[0].systemInstruction.parts[0].text : '';
    ok(/ALREADY_COUNTED \(/.test(sys) && /Protein bar/.test(sys.slice(sys.indexOf('ALREADY_COUNTED ('))), 'chip listed as ALREADY_COUNTED');
    const e = (await store(pg, 'v3Log'))[DAY][2]; ok(e && e.items.length === 2, 'entry = chip + AI item');
  },
  async 'text only: no ALREADY_COUNTED block'(pg, ok) {
    await pg.click('#logBtn'); await pg.click('#mealText'); await pg.keyboard.type('kimchi 70g'); await pg.click('#addBtn'); await pg.waitForTimeout(700);
    ok(pg.ai.length === 1 && !/ALREADY_COUNTED \(/.test(pg.ai[0].systemInstruction.parts[0].text), 'no block without chips');
  },
  async 'recipe view → calculate → edit → done (2.5.78)'(pg, ok) {
    await pg.click('#logBtn'); await pg.click('#recBtn'); await pg.waitForTimeout(300);
    await pg.click('#recList [data-rid="r-x"]'); await pg.waitForTimeout(300);
    ok(await pg.isVisible('#recView') && !(await pg.isVisible('#recEditor')), 'opens read-only');
    ok(/100 g Almond flour/.test(await txt(pg, '#recVIngs')), 'ingredient as a line');
    await pg.click('#recCalc'); await pg.waitForTimeout(800);
    ok(/kcal per cookie/.test(await txt(pg, '#recKcal')), 'kcal per piece shown');
    ok((await store(pg, 'v3Recipes')).find((r) => r.id === 'r-x').calc, 'calculation saved');
    await pg.click('#recEdit'); await pg.waitForTimeout(200);
    const ta = await pg.$('#recIngs textarea'); await ta.click(); await pg.keyboard.press('End'); await pg.keyboard.press('Enter'); await pg.keyboard.type('2 eggs');
    const st = await pg.$('#recSteps textarea'); await st.click(); await pg.keyboard.press('End'); await pg.keyboard.press('Enter'); await pg.keyboard.type('Cool.');
    await pg.click('#recDone'); await pg.waitForTimeout(300);
    ok(/2 eggs/.test(await txt(pg, '#recVIngs')) && (await pg.$$('#recVSteps li')).length === 3, 'edits shown in view');
    ok(/Ingredients changed/.test(await txt(pg, '#recKcal')), 'kcal marked stale');
    await pg.click('#recBack'); await pg.click('#recNew'); await pg.waitForTimeout(200);
    ok(await pg.isVisible('#recEditor'), 'new recipe opens in edit');
    await pg.fill('#recName', 'New one'); await pg.click('#recDone'); await pg.waitForTimeout(300);
    ok((await store(pg, 'v3Recipes')).some((r) => r.name === 'New one'), 'new recipe saved');
  },
  async 'smart suggestion brief: protein idea, fat swap, one eat-out pick, rotating (2.5.101)'(pg, ok) {
    await pg.click('#nudge'); await pg.waitForTimeout(200);
    const rows = await pg.$$eval('#nextBody .nbrr', (r) => r.map((x) => x.textContent));
    ok(rows.length === 2 && /Protein 61 g to go · e\.g\. ~250 g prawns/.test(rows[0]) && /Fat 3 g left · idea: clear soup/.test(rows[1]), 'protein idea + fat swap');
    ok(/Eat out options/.test(await txt(pg, '#nextBody')) && (await pg.$$('#nextBody .eyebrow + .flist .irow')).length >= 1, 'eat out options shown');
    ok(await pg.isVisible('#nextMore'), 'older lists behind More ideas');
    await pg.click('#nextBody .nbrr[data-ft="5"]'); await pg.waitForTimeout(200);
    ok(await pg.isVisible('#factsSheet') && (await txt(pg, '#factTabs .on')) === 'Protein', 'Protein opens Healthy facts on Protein');
    await pg.click('#factsBack'); await pg.waitForTimeout(200);
    ok(/prawns/.test(await txt(pg, '#nextBody .nbrr')), 'back from facts: same idea');
    await pg.click('#nextSheet [data-close]'); await pg.click('#nudge'); await pg.waitForTimeout(200);
    const again = await pg.$$eval('#nextBody .nbrr', (r) => r.map((x) => x.textContent));
    ok(/sliced fish/.test(again[0]) && /skin off/.test(again[1]), 'next open: a different food and tip');
  },
  async 'goal info card shows the healthy day guide (2.5.104)'(pg, ok) {
    await pg.evaluate(() => { const b = document.querySelector('#infoBtn'); b.hidden = false; b.click(); }); await pg.waitForTimeout(200);
    const t = await txt(pg, '#infoBody');
    ok(/A healthy day · in order/.test(t) && (await pg.$$('#infoBody .hrow')).length === 5, 'five rows');
    ok(/±10% of 1,310/.test(t) && /110 g or more/.test(t) && /29–36 g/.test(t) && /Fat left over\?/.test(t), 'numbers from your goal');
  },
  async 'mode guide: a line per mode, and the guide card (2.5.114)'(pg, ok) {
    await pg.click('#goalLine'); await pg.waitForTimeout(200);
    ok((await pg.$$('#modeOpts .mgw')).length === 3, 'one line per mode');
    await pg.click('#modeInfo'); await pg.waitForTimeout(200);
    ok((await pg.$$('#infoBody .mgrow')).length === 3 && /8–12 weeks/.test(await txt(pg, '#infoBody .mgrow')), 'three modes, fat loss first');
  },
  async 'Subway Wondersub: no bread, 2 patties, up to 3 veggies (2.5.106)'(pg, ok) {
    await pg.click('#logBtn'); await pg.click('#restBtn'); await pg.click('[data-r="sw"]'); await pg.waitForTimeout(150);
    if (!(await pg.isVisible('[data-swm="day"][aria-pressed="true"]'))) await pg.click('[data-swm="day"]');
    await pg.click('[data-sws="Wondersub"]'); await pg.waitForTimeout(100);
    ok(!(await pg.$('[data-swz]')) && !(await pg.$('[data-swb]')), 'no size or bread');
    ok(/^217 kcal · P 34 /.test(await txt(pg, '#swTotal')), 'default: 2 patties + cheese + 3 veg = 217 kcal');
    await pg.click('[data-swv="Onion"]'); await pg.waitForTimeout(100);
    ok(!(await pg.isVisible('[data-swv="Onion"].on')), 'a 4th veggie is refused');
    await pg.click('#swUse'); await pg.waitForTimeout(1200);
    const m = (await store(pg, 'v3Log'))[DAY].find((e) => e.name === 'Subway Wondersub');
    ok(m && m.total.kcal === 217 && !m.items.some((i) => /Bread|Wrap/.test(i.item)), 'logged without bread');
  },
  async 'Subway cookies à la carte (2.5.107)'(pg, ok) {
    await pg.click('#logBtn'); await pg.click('#restBtn'); await pg.click('[data-r="sw"]'); await pg.waitForTimeout(150);
    await pg.click('[data-swm="ck"]'); await pg.waitForTimeout(100);
    ok((await pg.$$('[data-swk]')).length === 5 && (await pg.isDisabled('#swUse')), 'five cookies, nothing picked yet');
    await pg.click('[data-swk="Chocolate Chip Cookie"]'); await pg.click('[data-swk="Chocolate Chip Cookie"]'); await pg.click('[data-swk="Raspberry Cheesecake Cookie"]'); await pg.waitForTimeout(100);
    ok(/^660 kcal/.test(await txt(pg, '#swTotal')), '2 chocolate chip + 1 raspberry = 660 kcal');
    await pg.click('#swUse'); await pg.waitForTimeout(1200);
    const m = (await store(pg, 'v3Log'))[DAY].find((e) => e.name === 'Subway cookies ×3');
    ok(m && m.total.kcal === 660 && m.items.length === 2, 'logged as one entry');
  },
  async 'smart suggestion opens with a coloured card (2.5.81)'(pg, ok) {
    ok(await pg.isVisible('#nudge'), 'nudge visible'); await pg.click('#nudge'); await pg.waitForTimeout(200);
    ok(await pg.isVisible('.nst .nhd b') && (await txt(pg, '.nst .nsub')).length > 5, 'headline + short line');
    await pg.click('#factsBtn'); await pg.waitForTimeout(200); ok(await pg.isVisible('#factsSheet'), 'Healthy facts opens');
    for (let i = 0; i < 6; i++) { await pg.click(`#factTabs [data-ft="${i}"]`); await pg.waitForTimeout(80); ok((await pg.$$('#factsBody .card, #factsBody .vcard')).length > 0, `facts tab ${i} renders`); }
    ok((await pg.$$('#factsBody .ftab.ck tr')).length === 16, 'Protein tab: 15 foods + header (2.5.105)');
    ok((await pg.$$eval('#factTabs button', (b) => b.map((x) => x.textContent).join(' '))) === 'Protein Oils Grains Sugars Fruit Vitamins', 'tab order (2.5.105)');
    ok((await pg.$$eval('#factsBody .ftab.ck tr', (r) => r.slice(1, 4).map((x) => x.querySelector('.cnm > span:last-child').textContent.trim()))).join('|') === 'Chicken breast no skin|Pork lean tenderloin|Prawn', 'Protein: most ✓ first');
    const row = async (n) => pg.$$eval('#factsBody .ftab.ck tr', (r, n) => { const x = r.find((y) => y.querySelector('.cnm')?.textContent.includes(n)); return x ? [...x.querySelectorAll('td')].slice(2).map((d) => d.textContent.trim()).join(' ') : ''; }, n);
    ok((await row('Pork belly')) === '! ! n/a', 'pork belly: ! fat loss, ! LDL, n/a sugar');
    await pg.click('#factTabs [data-ft="0"]'); await pg.waitForTimeout(80);
    ok((await row('Almond')) === '! ✓ ✓' && (await row('Chickpea')) === '✓ ✓ ✓' && (await row('Plain white')) === '! ✓ !', 'flours: almond is kcal-dense, chickpea passes all');
    await pg.click('#factTabs [data-ft="4"]'); await pg.waitForTimeout(80);
    ok((await row('Olive')) === '! ✓ n/a' && (await row('Coconut oil')) === '! ! n/a' && /Hidden sat fat/.test(await txt(pg, '#factsBody')), 'oils: olive ✓ LDL, coconut !, hidden sat fat list kept');
    await pg.click('#factTabs [data-ft="3"]'); await pg.waitForTimeout(80);
    ok((await row('Allulose')) === '✓ ✓ ✓' && (await row('Coconut sugar')) === '! ✓ !', 'sugars: coconut sugar is still sugar');
    await pg.click('#factTabs [data-ft="5"]'); await pg.waitForTimeout(80);
    ok(/100 g cooked ≈ 130 g raw/.test(await txt(pg, '#factsBody')), 'raw vs cooked line');
  },
  async 'restaurants open and come back'(pg, ok) {
    await pg.click('#logBtn'); await pg.click('#restBtn'); await pg.waitForTimeout(150);
    for (const r of ['gc', 'sw', 'sb', 'mc', 'sf', 'yk', 'kt']) {
      await pg.click(`[data-r="${r}"]`); await pg.waitForTimeout(150);
      const back = { gc: '#gcBack', sb: '#gcBack', kt: '#gcBack', sw: '#swBack', mc: '#mcBack', sf: '#sfBack', yk: '#ykBack' }[r];
      ok(await pg.isVisible(back), `${r} opens`); await pg.click(back); await pg.waitForTimeout(150);
      ok(await pg.isVisible('#restList'), `${r} back to list`);
    }
  },
  async 'McDonald\'s: add then leave asks first'(pg, ok) {
    let asked = 0; pg.on('dialog', () => { asked++; });
    await pg.click('#logBtn'); await pg.click('#restBtn'); await pg.click('[data-r="mc"]'); await pg.click('[data-mccat="beef"]'); await pg.click('[data-mc="Big Mac"]'); await pg.waitForTimeout(150);
    await pg.click('#mcBack'); await pg.waitForTimeout(150); ok(asked === 1, 'confirm shown before clearing the cart');
  },
  async 'Krua Thai: salad + BBQ → one entry (2.5.84)'(pg, ok) {
    await pg.click('#logBtn'); await pg.click('#restBtn'); await pg.click('[data-r="kt"]'); await pg.waitForTimeout(150);
    ok((await pg.$$('#gcBody .gcc')).length === 41, '5 salads + 5 BBQ + 12 noodles + 18 single plates + 1 soup listed');
    await pg.click('[data-gc^="Krua Thai SA01"]'); await pg.click('[data-gc^="Krua Thai Q05"]'); await pg.waitForTimeout(100);
    ok(/285/.test(await txt(pg, '#gcTotal')), 'total 140 + 145 = 285 kcal');
    await pg.click('#gcUse'); await pg.waitForTimeout(1200);
    const e = (await store(pg, 'v3Log'))[DAY].find((x) => /^Krua Thai/.test(x.name || ''));
    ok(e && e.total.kcal === 285 && e.items.length === 2, 'logged as one entry with 2 items, 285 kcal');
    ok(e.items.some((x) => /Chicken Wing/.test(x.item) && x.amount === 60 && x.unit === 'g'), 'wing logged with its 60 g weight');
  },
  async 'Colie Cafe: build a bowl, limits, ½ dressing (2.5.99)'(pg, ok) {
    await pg.click('#logBtn'); await pg.click('#restBtn'); await pg.click('[data-r="cc"]'); await pg.waitForTimeout(150);
    ok((await pg.$$('#gcBody .gcc')).length === 11, '1 base + 1 protein + 3 sides + 5 toppings + 1 dressing');
    await pg.click('[data-gc^="Colie Cafe Garden"]'); await pg.click('[data-gc^="Colie Cafe Slow"]'); await pg.click('#gcUse'); await pg.waitForTimeout(200);
    ok(!(await store(pg, 'v3Log'))[DAY].some((x) => /^Colie Cafe/.test(x.name || '')), 'no side yet → not added');
    for (const x of ['Edamame', 'Broccoli', 'Pickled', 'Sesame', 'Black Olive', 'Furikake', 'Seaweed', 'Ebiko']) await pg.click(`[data-gc^="Colie Cafe ${x}"]`);
    await pg.click('[data-gc^="Colie Cafe Balsamic"]'); await pg.click('[data-gc^="Colie Cafe Balsamic"]'); await pg.waitForTimeout(100);
    ok(/½/.test(await txt(pg, '[data-gc^="Colie Cafe Balsamic"]')) && /299/.test(await txt(pg, '#gcTotal')), 'dressing ½: 339 − 40 = 299 kcal');
    await pg.click('#gcUse'); await pg.waitForTimeout(1200);
    const e = (await store(pg, 'v3Log'))[DAY].find((x) => /^Colie Cafe/.test(x.name || ''));
    ok(e && e.name === 'Colie Cafe Slow-Cooked Chicken bowl' && e.total.kcal === 299 && e.items.length === 11, 'one entry, 11 items, 299 kcal');
    ok(e.items.some((x) => x.item === 'Balsamic Orange (~25ml cup) ½' && x.kcal === 40 && x.amount === 12.5 && x.unit === 'ml'), 'dressing logged as ½ cup (12.5 ml)');
  },
  async 'label kcal kept: EU-style carbs without fibre (2.5.93)'(pg, ok) {
    await pg.click('#logBtn'); await pg.click('#mealText'); await pg.keyboard.type('cirio chickpeas 1 serving'); await pg.click('#addBtn'); await pg.waitForTimeout(1200);
    const e = (await store(pg, 'v3Log'))[DAY].find((x) => /Cirio/.test(JSON.stringify(x.items)));
    ok(e && e.items[0].kcal === 229 && e.items[0].kcalAI == null, 'label 229 kcal kept, not "corrected" to ~150');
  },
  async 'kcal far from its macros is still corrected'(pg, ok) {
    await pg.click('#logBtn'); await pg.click('#mealText'); await pg.keyboard.type('badkcal noodles'); await pg.click('#addBtn'); await pg.waitForTimeout(1200);
    const e = (await store(pg, 'v3Log'))[DAY].find((x) => /noodles 200g/.test(JSON.stringify(x.items)));
    ok(e && e.items[0].kcalAI === 600 && e.items[0].kcal === 201, '600 → 201 from the macros');
  },
  async 'recipe view: amount first + kcal per ingredient (2.5.94)'(pg, ok) {
    await pg.click('#logBtn'); await pg.click('#recBtn'); await pg.waitForTimeout(300); await pg.click('#recList [data-rid="r-y"]'); await pg.waitForTimeout(300);
    const li = await pg.$$eval('#recVIngs li', (ls) => ls.map((l) => ({ b: (l.querySelector('b') || {}).textContent, t: l.textContent, k: !!l.querySelector('.ikv'), n: (l.querySelector('.inote') || {}).textContent })));
    ok(li[0] && li[0].b === '77g' && /Lakanto Monk Fruit Sweetener/.test(li[0].t) && li[0].n === '(4g is 0kcal)', 'trailing amount shown first, note kept');
    ok(li.length === 2 && li.every((x) => x.k) && /AI/.test(li[0].t), 'kcal and source on every ingredient');
    ok(await pg.isVisible('#recKey'), 'key line shown');
  },
  async 'recipe cups ↔ grams: hint while typing, Grams switch (2.5.109)'(pg, ok) {
    await pg.click('#logBtn'); await pg.click('#recBtn'); await pg.waitForTimeout(300); await pg.click('#recNew'); await pg.waitForTimeout(200);
    await pg.fill('#recName', 'Cookies'); await pg.fill('#recMakes', '8');
    const tas = await pg.$$('#recIngs textarea');
    await tas[0].type('1.5 cup almond flour'); await tas[1].type('48g coconut sugar'); await tas[2].type('3 tbsp butter (melted)'); await pg.waitForTimeout(100);
    const h = await pg.$$eval('#recIngs .rgh', (s) => s.map((x) => x.textContent));
    ok(h[0] === '≈ 144 g' && h[1] === '≈ ¼ cup' && h[2] === '≈ 43 g', 'other unit shows while typing: ' + h.join(' | '));
    await pg.keyboard.press('Enter'); await pg.keyboard.type('1 egg'); await pg.waitForTimeout(100);
    await pg.keyboard.press('Enter'); await pg.keyboard.type('2 tbsp maple syrup (zero sugar)'); await pg.waitForTimeout(100);
    const h2 = await pg.$$eval('#recIngs .rgh', (s) => s.map((x) => x.textContent));
    ok(h2[3] === '≈ 50 g' && h2[4] === '', 'egg = 50 g; sugar-free syrup not guessed');
    await pg.click('#recDone'); await pg.waitForTimeout(400);
    const li = () => pg.$$eval('#recVIngs li', (ls) => ls.map((l) => l.textContent.replace(/\s+/g, ' ').trim()));
    ok(await pg.isVisible('#recUnits'), 'unit switch shown');
    let l = await li(); ok(/^1\.5 cup almond flour/.test(l[0]) && /^48g coconut sugar/.test(l[1]) && !/·/.test(l[0]), 'off: as typed');
    ok(!/each, raw/.test(await txt(pg, '#recChips')) && !/Raw total/.test(await txt(pg, '#recDough')), 'no raw total while one line has no grams');
    await pg.click('#recUnits'); l = await li(); ok(/^144 g almond flour/.test(l[0]) && /^48 g coconut sugar/.test(l[1]) && /^43 g butter/.test(l[2]) && /^2 tbsp maple/.test(l[4]), 'on: grams where known');
    ok((await pg.getAttribute('#recUnits', 'aria-checked')) === 'true' && (await pg.evaluate(() => localStorage.getItem('kcal3.recUnits'))) === '"g"', 'switch on, remembered');
    await pg.click('#recUnits'); ok(/^1\.5 cup almond flour/.test((await li())[0]), 'off again');
  },
  async 'Log meal: three tiles, tagged results, instant New food save (2.5.96)'(pg, ok) {
    await pg.click('#logBtn'); await pg.waitForTimeout(150);
    ok(await pg.isVisible('#foodsBtn') && await pg.isVisible('#recBtn') && await pg.isVisible('#restBtn'), 'My foods · My recipes · Restaurants tiles');
    ok((await txt(pg, '#foodsBtnN')) === '2 saved' && /menus$/.test(await txt(pg, '#restBtnN')), 'counts on the tiles');
    await pg.click('#mealText'); await pg.waitForTimeout(200); ok(!(await pg.isVisible('#suggest')), 'empty box: no dropdown over the tiles');
    await pg.keyboard.type('a'); await pg.keyboard.press('Backspace'); await pg.keyboard.type('almond'); await pg.waitForTimeout(250);
    ok(/My food/.test(await txt(pg, '#suggest')), 'my food tagged');
    await pg.fill('#mealText', ''); await pg.keyboard.type('big mac'); await pg.waitForTimeout(250);
    ok(/Restaurant/.test(await txt(pg, '#suggest')), 'restaurant item tagged');
    await pg.fill('#mealText', ''); await pg.keyboard.type('crisps buckwheat'); await pg.waitForTimeout(250); await pg.click('#suggest .newf'); await pg.waitForTimeout(150);
    await pg.fill('#fedVals [data-k="kcal"]', '377');
    await pg.evaluate(() => { window.__slow = true; }); // a stalled network must not hold the sheet
    await pg.click('#fedSave'); await pg.waitForTimeout(100);
    ok(await pg.isVisible('#amtSheet') && !(await pg.isVisible('#fedSheet')), 'Save goes on at once');
    await pg.waitForTimeout(1200); ok((await store(pg, 'library')).some((x) => x.item === 'Crisps buckwheat'), 'and is saved');
  },
  async 'recipe weight after cooking → grams per piece in My foods (2.5.97)'(pg, ok) {
    await pg.click('#logBtn'); await pg.click('#recBtn'); await pg.waitForTimeout(300); await pg.click('#recList [data-rid="r-y"]'); await pg.waitForTimeout(300);
    await pg.click('#recEdit'); await pg.waitForTimeout(150); await pg.fill('#recYield', '405'); await pg.click('#recDone'); await pg.waitForTimeout(1300);
    ok(/45 g each/.test(await txt(pg, '#recChips')), '405 g / 9 pieces = 45 g each');
    ok((await store(pg, 'v3Recipes')).find((r) => r.id === 'r-y').yieldG === 405, 'weight saved with the recipe');
    await pg.click('#recFood'); await pg.waitForTimeout(1300);
    ok((await store(pg, 'library')).some((x) => x.item === 'Blondies' && x.serving === '1 piece (45 g)'), 'My food: 1 piece (45 g)');
    await pg.click('#recBack'); await pg.waitForTimeout(150); await pg.click('#recListBack'); await pg.click('#mealText'); await pg.keyboard.type('blondies'); await pg.waitForTimeout(250);
    await pg.click('#suggest [data-s="0"]'); await pg.waitForTimeout(250);
    ok(await pg.isVisible('#amtMode') && /45 g/.test(await txt(pg, '#amtOut')), 'log by pieces or grams');
  },
  async 'logged recipe food: edit by the piece, down to ¼ (2.5.97)'(pg, ok) {
    await pg.click('#logBtn'); await pg.click('#recBtn'); await pg.waitForTimeout(300); await pg.click('#recList [data-rid="r-y"]'); await pg.waitForTimeout(300);
    await pg.click('#recFood'); await pg.waitForTimeout(1300); await pg.click('#recBack'); await pg.waitForTimeout(150); await pg.click('#recListBack');
    await pg.click('#mealText'); await pg.keyboard.type('blondies'); await pg.waitForTimeout(250); await pg.click('#suggest [data-s="0"]'); await pg.waitForTimeout(250);
    await pg.click('#amtAdd'); await pg.waitForTimeout(200); await pg.click('#addBtn'); await pg.waitForTimeout(1200);
    const e = (await store(pg, 'v3Log'))[DAY].find((x) => /Blondies/.test(x.name)); ok(e && e.items[0].count === 1 && e.items[0].pc === 'piece', 'logged with its piece count');
    await pg.click(`[data-meal="${e.id}"] .mrow`); await pg.waitForTimeout(250); await pg.click('#mealBody .mit'); await pg.waitForTimeout(250);
    ok(await pg.isVisible('#itCountF') && !(await pg.isVisible('#itWF')), 'pieces field, no grams (none known)');
    await pg.click('#itCountF [data-d="-1"]'); await pg.waitForTimeout(100);
    ok((await pg.inputValue('#itC')) === '0.75' && /48 kcal/.test(await txt(pg, '#itOut')), '− from 1 → ¾ piece = 48 kcal');
    await pg.click('#itClose'); await pg.waitForTimeout(1200);
    const it = (await store(pg, 'v3Log'))[DAY].find((x) => x.id === e.id).items[0];
    ok(it.count === 0.75 && it.kcal === 48 && /0.75 pieces$/.test(it.item), 'saved as 0.75 piece, 48 kcal');
  },
  async 'drag an ingredient to a new place (2.5.95)'(pg, ok) {
    await pg.click('#logBtn'); await pg.click('#recBtn'); await pg.waitForTimeout(300); await pg.click('#recList [data-rid="r-x"]'); await pg.waitForTimeout(300);
    await pg.click('#recEdit'); await pg.waitForTimeout(200); await pg.click('#recAddIng'); await pg.keyboard.type('2 eggs'); await pg.keyboard.press('Enter'); await pg.keyboard.type('50 g butter'); await pg.click('#recName'); await pg.waitForTimeout(300);
    const g = await pg.$$('#recIngs .grip'); ok(g.length === 3, 'a handle on every row');
    const a = await g[2].boundingBox(); const t = await g[0].boundingBox();
    await pg.mouse.move(a.x + a.width / 2, a.y + a.height / 2); await pg.mouse.down();
    for (let k = 1; k <= 8; k++) await pg.mouse.move(a.x + a.width / 2, a.y + a.height / 2 + (t.y - a.y - 6) * k / 8);
    await pg.mouse.up(); await pg.waitForTimeout(150);
    ok((await pg.$$eval('#recIngs textarea', (x) => x.map((e) => e.value))).join('|') === '50 g butter|100 g Almond flour|2 eggs', 'butter moved to the top');
    await pg.click('#recDone'); await pg.waitForTimeout(1300);
    ok((await store(pg, 'v3Recipes')).find((r) => r.id === 'r-x').ings.map((x) => x.item).join('|') === 'butter|Almond flour|eggs', 'new order saved');
  },
  async 'weight row: this day only, no "kg to go" (2.5.95)'(pg, ok) {
    ok((await txt(pg, '#weightTxt')) === 'No log yet', 'no weight today → "No log yet"');
    await pg.click('#weightRow'); await pg.waitForTimeout(200); await pg.fill('#wInput', '55.4'); await pg.waitForTimeout(200);
    ok((await txt(pg, '#weightTxt')) === '55.4 kg', 'logged → just the weight');
  },
  async 'sweetener stays 0 kcal (2.5.94)'(pg, ok) {
    await pg.click('#logBtn'); await pg.click('#mealText'); await pg.keyboard.type('lakanto 77g'); await pg.click('#addBtn'); await pg.waitForTimeout(1200);
    await pg.click('#logBtn'); await pg.click('#mealText'); await pg.keyboard.type('erythritol 50g'); await pg.click('#addBtn'); await pg.waitForTimeout(1200);
    const its = (await store(pg, 'v3Log'))[DAY].flatMap((e) => e.items || []);
    const lk = its.find((x) => /Lakanto/.test(x.item)); const er = its.find((x) => /erythritol/.test(x.item));
    ok(lk && lk.kcal === 0 && lk.kcalAI == null, 'Lakanto (swt 77) kept at 0, not ~308');
    ok(er && er.kcal === 10 && er.kcalAI == null, 'erythritol by name kept at 10, not ~200');
  },
  async 'New food from Log meal → amount (2.5.94)'(pg, ok) {
    await pg.click('#logBtn'); await pg.click('#mealText'); await pg.keyboard.type('lakanto'); await pg.waitForTimeout(250);
    ok(await pg.isVisible('#suggest .newf'), '"＋ Save as my food" row shown');
    await pg.click('#suggest .newf'); await pg.waitForTimeout(200);
    ok(await pg.isVisible('#fedSheet') && (await txt(pg, '#fedTtl')) === 'New food' && (await pg.inputValue('#fedName')) === 'Lakanto', 'New food with the typed name');
    await pg.fill('#fedVals [data-k="c"]', '100'); await pg.click('#fedSave'); await pg.waitForTimeout(1200);
    ok((await store(pg, 'library')).some((x) => x.item === 'Lakanto' && x.c === 100 && x.kcal === 0), 'saved in My foods');
    ok(await pg.isVisible('#amtSheet'), 'straight to the amount sheet');
  },
  async 'New food: read the label (2.5.94)'(pg, ok) {
    await pg.click('#logBtn'); await pg.click('#foodsBtn'); await pg.waitForTimeout(250);
    await pg.click('#foodsNew'); await pg.waitForTimeout(150);
    const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
    await pg.setInputFiles('#fedScanIn', { name: 'label.png', mimeType: 'image/png', buffer: png }); await pg.waitForTimeout(800);
    ok((await pg.inputValue('#fedVals [data-k="kcal"]')) === '121' && (await pg.inputValue('#fedName')) === 'Cirio Chick Peas', 'label read: 121 kcal as printed, name filled');
    await pg.click('#fedSave'); await pg.waitForTimeout(1200);
    ok(await pg.isVisible('#foodsSheet') && /Cirio Chick Peas/.test(await txt(pg, '#foodsList')), 'back in My foods with the new food');
  },
  async 'recipe ingredient → New food (2.5.94)'(pg, ok) {
    await pg.click('#logBtn'); await pg.click('#recBtn'); await pg.waitForTimeout(300); await pg.click('#recList [data-rid="r-x"]'); await pg.waitForTimeout(300);
    await pg.click('#recEdit'); await pg.waitForTimeout(200); await pg.click('#recAddIng'); await pg.waitForTimeout(150);
    await pg.keyboard.type('monk sweetener 20g'); await pg.waitForTimeout(250);
    ok(await pg.isVisible('#recSug [data-new]'), '"＋ Save as my food" under the ingredient');
    await pg.click('#recSug [data-new]'); await pg.waitForTimeout(200);
    ok((await pg.inputValue('#fedName')) === 'Monk sweetener', 'name without the amount');
    await pg.fill('#fedVals [data-k="c"]', '100'); await pg.click('#fedSave'); await pg.waitForTimeout(1200);
    const vals = await pg.$$eval('#recIngs textarea', (t) => t.map((x) => x.value));
    ok(await pg.isVisible('#recSheet') && vals.includes('20g Monk sweetener'), 'back in the recipe, row uses the saved food');
  },
  async 'day back / forward and open a meal'(pg, ok) {
    await pg.click('#dayPrev'); await pg.waitForTimeout(150); ok(/Fish soup/.test(await txt(pg, 'body')), 'yesterday shows its meal');
    await pg.click('#dayNext'); await pg.waitForTimeout(150); ok(/Chicken rice/.test(await txt(pg, 'body')), 'today again');
  },
};
// Different times / goals: the Smart suggestion card must render without errors.
const SCENES = [['cut', '07:30', 0], ['cut', '21:30', 1], ['build', '21:30', 1], ['maintain', '15:30', 1]];
// 2.5.103: evening, dinner logged, protein done, fat not tight: light bites only (no fat tip, no eat-out, no own-food 'eat out').
async function eveningCase(browser, srv) {
  const D = DAY; const it = (kcal, p, f, c) => ({ item: 'x', kcal, p, f, c, su: 0, fb: 0 });
  const ent = (id, hm, name, i) => ({ id, at: `${D}T${hm}:00+08:00`, name, items: [i], total: { ...i } });
  const seed = richSeed(); seed.docs.v3Move = {};
  seed.docs.v3Log = { [D]: [ent('a', '08:10', 'Breakfast', it(400, 40, 8, 40)), ent('b', '12:13', 'Shake', it(180, 34, 2, 14)), ent('c', '14:27', 'Pretzels', it(39, 1, 0, 8)), ent('d', '19:44', 'Pumpkin stir-fry', it(450, 38, 10, 50))] };
  const { ctx, pg } = await openApp(browser, srv, { seed, time: `${D}T20:01:00+08:00` }); const fails = []; const ok = (c, w) => { if (!c) fails.push(w); };
  try {
    await pg.click('#nudge'); await pg.waitForTimeout(200); const t = await txt(pg, '#nextBody');
    ok(/Most of today's room is used/.test(t) && /Light bites/.test(t), 'light bites card');
    ok(!(await pg.$('#nextBody .nbrr')), 'no protein / fat brief');
    ok(!/Eat out options/.test(t) && !(await pg.isVisible('#nextMore')), 'no eat-out pick, bites shown directly');
  } catch (e) { fails.push('threw: ' + e.message.split('\n')[0]); }
  if (pg.errs.length) fails.push(...new Set(pg.errs)); await ctx.close();
  return { name: 'smart suggestion evening: light bites only (2.5.103)', fails };
}
// 2.5.115: day + week status. Made-up days; each row = % of that day's goal (0 = nothing logged), the last one is the day shown.
async function statusCases(browser, srv) {
  const G = { cut: 1310, maintain: 1640, build: 1800 }; const M = { cut: [110, 36, 40], maintain: [88, 55, 40], build: [110, 50, 45] }; const out = [];
  const plan = (goal) => ({ goal, prot: 'B', cyc: false });
  const back = (n) => { const d = new Date(`${DAY}T12:00:00Z`); d.setUTCDate(d.getUTCDate() - n); return d.toISOString().slice(0, 10); };
  for (const [name, g, pct, want, o = {}] of [
    ['one rich day, normal week', 'cut', [95, 100, 98, 102, 95, 100, 120], /^🌱 A bit over today · week on track/, { card: /still under what you burn.*on track.*Nothing to make up for/ }],
    ['well over, normal week', 'maintain', [95, 100, 90, 100, 95, 100, 140], /^🌱 Well over today · week on track/],
    ['well over, week over', 'maintain', [120, 120, 110, 115, 120, 110, 156], /^🌱 Well over today · week over too/, { card: /Last 7 days ?About .* kcal over a day\..*No need to eat less/, not: /Maintain fits/ }],
    ['fat loss, week over', 'cut', [120, 120, 120, 120, 120, 120, 120], /^🌱 A bit over today · week over too/, { card: /Maintain fits better/ }],
    ['mode changed yesterday: week still counts', 'maintain', [130, 130, 130, 130, 130, 120, 120], /week over too/, { from: 'cut' }],
    ['on target, week over', 'cut', [130, 130, 130, 130, 130, 130, 105], /^😊 On target today · week still over/],
    ['on target, all fine', 'cut', [100, 100, 100, 100, 100, 100, 100], /^😊 On target today›$/],
    ['on target, fat high', 'cut', [100, 100, 100, 100, 100, 100, 100], /^😊 On target today · fat high/, { f: 1.6, card: /Fat was furthest over.*one rich dish at most/ }],
    ['on target, fibre low', 'cut', [100, 100, 100, 100, 100, 100, 100], /^😊 On target today · fibre low/, { fb: 0.3 }],
    ['fibre not judged at noon', 'cut', [100, 100, 100, 100, 100, 100, 100], /^😊 On target today›$/, { fb: 0.3, hm: '12:30', at: '12:00' }],
    ['only 3 logged days', 'cut', [0, 0, 0, 0, 130, 130, 130], /^🌱 Well over today›$/, { not: /Last 7 days/ }],
    ['build, a bit over', 'build', [100, 100, 100, 100, 100, 100, 115], /^🌱 A bit over today · fine for building/],
    ['week running low', 'cut', [70, 70, 70, 70, 70, 70, 100], /^🍽️ On target today · week running low/, { card: /Eat up to your goal tomorrow/ }],
    ['low week, late, room left', 'cut', [70, 70, 70, 70, 70, 70, 60], /^🍽️ Room to spare · week running low/, { f: 0.5 }],
    ['yesterday keeps its message', 'maintain', [120, 120, 110, 115, 120, 156, 0], /^🌱 Well over · week over too/, { ago: 1, card: /That day.*That week.*Usual goal today/, not: /nothing logged until/ }],
    ['yesterday under: no food ideas', 'cut', [100, 100, 100, 100, 100, 85, 0], /^🍽️ A bit under · week on track/, { ago: 1, not: /Eat out options|to go/ }],
    ['older day: no next step', 'cut', [100, 100, 100, 100, 130, 0, 0], /^🌱 Well over · week on track/, { ago: 2, not: /Next/ }]]) {
    const seed = richSeed(); seed.docs.v3Weight = {}; seed.docs.v3Log = {}; seed.docs.v3Move = {};
    seed.docs.v3Profile = { ...seed.docs.v3Profile, goal: g, planLog: o.from ? { '2026-11-01': plan(o.from), [back(1)]: plan(g) } : { '2026-11-01': plan(g) } };
    pct.forEach((q, i) => { if (!q) return; const n = pct.length - 1 - i; const k = o.from && n > 1 ? o.from : g; const last = n === (o.ago || 0);
      const total = { kcal: Math.round(G[k] * q / 100), p: M[k][0], f: Math.round(M[k][1] * (last && o.f || 1)), c: 100, su: 20, fb: Math.round(25 * (last && o.fb || 1)) };
      seed.docs.v3Log[back(n)] = [{ id: 'd' + n, at: `${back(n)}T${o.at || '19:30'}:00+08:00`, name: 'Day', items: [], total }]; });
    const { ctx, pg } = await openApp(browser, srv, { seed, time: `${DAY}T${o.hm || '20:30'}:00+08:00` }); const fails = [];
    try {
      for (let i = 0; i < (o.ago || 0); i++) await pg.click('#dayPrev');
      const h = await txt(pg, '#nudge'); if (!want.test(h)) fails.push(`pill: ${h}`);
      await pg.click('#nudge'); await pg.waitForTimeout(150); const c = await txt(pg, '#nextBody');
      if (o.card && !o.card.test(c)) fails.push(`card: ${c.slice(0, 260)}`); if (o.not && o.not.test(c)) fails.push(`should not show ${o.not}`);
      if (/okay/i.test(h + c)) fails.push('says okay');
    } catch (e) { fails.push('threw: ' + e.message.split('\n')[0]); }
    if (pg.errs.length) fails.push(...new Set(pg.errs)); out.push({ name: `status: ${name} (2.5.115)`, fails }); await ctx.close();
  }
  return out;
}
module.exports = async function flows(browser, srv) {
  const out = [];
  for (const [name, fn] of Object.entries(FLOWS)) {
    const { ctx, pg } = await openApp(browser, srv); const fails = [];
    try { await fn(pg, (c, what) => { if (!c) fails.push(what); }); } catch (e) { fails.push('threw: ' + e.message.split('\n')[0]); }
    if (pg.errs.length) fails.push(...new Set(pg.errs)); out.push({ name, fails }); await ctx.close();
  }
  for (const [goal, hm, meals] of SCENES) {
    const seed = richSeed(); seed.docs.v3Profile = { ...seed.docs.v3Profile, goal, planLog: { '2026-11-01': { goal, prot: 'B', cyc: false } } };
    if (!meals) seed.docs.v3Log = {};
    const { ctx, pg } = await openApp(browser, srv, { seed, time: `${DAY}T${hm}:00+08:00` }); const fails = [];
    try { if (await pg.isVisible('#nudge')) { await pg.click('#nudge'); await pg.waitForTimeout(200); if (!(await pg.isVisible('.nst'))) fails.push('no card'); } else fails.push('no nudge'); } catch (e) { fails.push('threw: ' + e.message.split('\n')[0]); }
    if (pg.errs.length) fails.push(...new Set(pg.errs)); out.push({ name: `smart suggestion ${goal} ${hm}${meals ? '' : ' (empty day)'}`, fails }); await ctx.close();
  }
  out.push(await eveningCase(browser, srv)); out.push(...await statusCases(browser, srv));
  return out;
};
