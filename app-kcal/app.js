// KCAL APP (v3, live since 2.5.4) — personal calorie tracker, phone-first.
// Photos (max 2) and/or text → Gemini (via /api/gemini, Firebase ID token) → one log entry with
// kcal P F C Su Fb. Totals are summed HERE, never by the model. Data lives in Firestore at
// users/{uid}/data/{v3Profile|v3Log|v3Water} as { payload: JSON string } — same pattern as v2.5.2,
// new doc names so the old app's data is never overwritten. The user's v2 custom foods
// (users/{uid}/data/library) and the shared default library (lib/generated_libraries.js) are the
// food memory sent with each request.
(() => {
  const VERSION = '2.5.116';
  const $ = (s) => document.querySelector(s);
  const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const num = (v) => { const n = Number(v); return Number.isFinite(n) ? n : 0; };
  const r1 = (v) => Math.round(num(v) * 10) / 10;
  const KEYS = ['kcal', 'p', 'f', 'c', 'su', 'fb'];

  let toastTimer;
  function toast(msg, ms = 2800, action = null) {
    const t = $('#toast');
    t.innerHTML = `<span>${esc(msg)}</span>${action ? `<button type="button">${esc(action.label)}</button>` : ''}`;
    if (action) t.querySelector('button').onclick = () => { t.hidden = true; action.fn(); };
    t.hidden = false;
    clearTimeout(toastTimer); toastTimer = setTimeout(() => { t.hidden = true; }, action ? Math.max(ms, 5000) : ms);
  }

  // ---------- local cache (per user; cloud is the source of truth once signed in) ----------
  const local = {
    get(k, d) { try { const v = localStorage.getItem('kcal3.' + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
    set(k, v) { try { localStorage.setItem('kcal3.' + k, JSON.stringify(v)); } catch { /* private mode */ } },
  };

  // ---------- state ----------
  const DEFAULT_PROFILE = { sex: 'male', age: '', height: '', weight: '', goalWeight: '', act: '1.375', goal: null };
  let user = null;
  let profile = { ...DEFAULT_PROFILE };
  let log = {};      // { 'YYYY-MM-DD': [entry] }
  let water = {};    // { 'YYYY-MM-DD': ml }
  let weights = {};  // { 'YYYY-MM-DD': kg }
  let moves = {};    // { 'YYYY-MM-DD': [{ id, at, name, min, kcal }] }
  let myFoods = [];  // v2 custom foods from users/{uid}/data/library
  function loadCache(uid) {
    profile = { ...DEFAULT_PROFILE, ...local.get(uid + '.profile', {}) };
    log = local.get(uid + '.log', {});
    water = local.get(uid + '.water', {});
    weights = local.get(uid + '.weight', {});
    moves = local.get(uid + '.move', {});
  }

  // ---------- Firebase (same project as v2.5.2) ----------
  // Sign-in works like the original FitLog: Google pop-up via firebaseapp.com. The home-screen icon opens
  // in Safari (no standalone manifest), where the pop-up works — no extra Google OAuth settings needed.
  firebase.initializeApp({
    apiKey: 'AIzaSyAkZEa4mnvTl2tW1__2JBLaEcWgQxD9qfU',
    authDomain: 'fitlog-koala.firebaseapp.com',
    projectId: 'fitlog-koala',
    storageBucket: 'fitlog-koala.firebasestorage.app',
    messagingSenderId: '245806267209',
    appId: '1:245806267209:web:d3c9ebc33876344a117898',
  });
  const auth = firebase.auth();
  const db = firebase.firestore();
  const dataDoc = (name) => db.collection('users').doc(user.uid).collection('data').doc(name);

  // Storage. Preferred: one doc per kind (v3Profile, v3Log, v3Water, v3Weight). If the project's
  // Firestore rules only allow the v2 doc names (permission-denied — seen 2026-11-28), everything
  // goes into the v2 'settings' doc under the key "kcal3", keeping the v2 settings beside it.
  // Saves are debounced, so typing in the profile is one write, not one per key.
  const DOCS = { profile: 'v3Profile', log: 'v3Log', water: 'v3Water', weight: 'v3Weight', move: 'v3Move' };
  const state = () => ({ profile, log, water, weight: weights, move: moves });
  let mode = 'docs';          // 'docs' | 'settings'
  let settingsBase = {};      // the v2 settings payload, kept as it was
  const dirty = new Set(); let saveTimer = null; let saveWarned = false;
  // Kinds changed on this phone but not yet confirmed in the cloud. Kept in localStorage so that
  // closing the app mid-write doesn't let the older cloud copy win on the next open.
  const pendingKey = () => user.uid + '.pending';
  function setPending(k, on) {
    const p = new Set(local.get(pendingKey(), []));
    if (on) p.add(k); else p.delete(k);
    local.set(pendingKey(), [...p]);
  }
  const denied = (e) => e && (e.code === 'permission-denied' || /permission/i.test(e.message || ''));
  function save(which) {
    if (!user) return;
    local.set(user.uid + '.' + which, state()[which]);
    dirty.add(which); setPending(which, true);
    clearTimeout(saveTimer); saveTimer = setTimeout(flush, 600);
  }
  async function flush() {
    if (!user || !dirty.size) return;
    const kinds = [...dirty]; dirty.clear();
    const stamp = firebase.firestore.FieldValue.serverTimestamp();
    try {
      if (mode === 'docs') {
        try {
          await Promise.all(kinds.map((k) => dataDoc(DOCS[k]).set({ payload: JSON.stringify(state()[k]), updatedAt: stamp })));
          kinds.forEach((k) => { if (!dirty.has(k)) setPending(k, false); });
          if (saveWarned) { saveWarned = false; toast('Synced ✓'); }
          return;
        } catch (e) { if (!denied(e)) throw e; mode = 'settings'; local.set(user.uid + '.mode', mode); }
      }
      await dataDoc('settings').set({ payload: JSON.stringify({ ...settingsBase, kcal3: state() }), updatedAt: stamp });
      kinds.forEach((k) => { if (!dirty.has(k)) setPending(k, false); });
    } catch (e) {
      kinds.forEach((k) => dirty.add(k));
      console.error('[kcal] save failed', e);
      // Both places refused (e.g. expired Firestore rules): try the preferred docs again next time,
      // and say so once per session, not on every retry.
      if (denied(e)) { mode = 'docs'; local.set(user.uid + '.mode', mode); }
      if (!saveWarned) { saveWarned = true; toast('Not synced (' + (e.code || e.message) + ')', 7000); }
      clearTimeout(saveTimer); saveTimer = setTimeout(flush, 30000);
      return;
    }
    if (saveWarned) { saveWarned = false; toast('Synced ✓'); }
  }
  window.addEventListener('pagehide', flush);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flush(); });

  async function loadCloud() {
    const read = async (name) => {
      const snap = await dataDoc(name).get();
      if (!snap.exists) return undefined;
      try { return JSON.parse(snap.data().payload); } catch { return undefined; }
    };
    const apply = (got) => {
      // Unsent changes on this phone beat the cloud copy, then get sent.
      const pend = new Set(local.get(pendingKey(), []));
      pend.forEach((k) => { got[k] = undefined; });
      if (got.profile) profile = { ...DEFAULT_PROFILE, ...got.profile }; else save('profile');
      if (got.log) log = got.log; else save('log');
      if (got.water) water = got.water; else save('water');
      if (got.weight) weights = got.weight; else save('weight');
      if (got.move) moves = got.move; else save('move');
    };
    try {
      const [st, lib] = await Promise.all([read('settings').catch(() => undefined), read('library').catch(() => undefined)]);
      settingsBase = st && typeof st === 'object' ? { ...st } : {};
      const inSettings = settingsBase.kcal3; delete settingsBase.kcal3;
      myFoods = Array.isArray(lib) ? lib.filter((e) => e && e.item && !String(e.id || '').startsWith('seed-')) : [];
      if (local.get(user.uid + '.mode', 'docs') === 'settings' || inSettings) mode = 'settings';
      if (mode === 'docs') {
        try {
          const [p, l, w, wt, mv] = await Promise.all([read(DOCS.profile), read(DOCS.log), read(DOCS.water), read(DOCS.weight), read(DOCS.move)]);
          apply({ profile: p, log: l, water: w, weight: wt, move: mv });
        } catch (e) {
          if (!denied(e)) throw e;
          mode = 'settings'; local.set(user.uid + '.mode', mode);
        }
      }
      if (mode === 'settings') apply(inSettings || {});
      ['profile', 'log', 'water', 'weight', 'move'].forEach((k) => local.set(user.uid + '.' + k, state()[k]));
    } catch (e) {
      console.error('[kcal] load failed', e);
      toast('Offline (' + (e.code || e.message) + ')', 6000);
    }
    renderAll();
  }

  auth.onAuthStateChanged((u) => {
    user = u || null;
    if (user) { loadCache(user.uid); renderAll(); loadCloud(); }
    else { profile = { ...DEFAULT_PROFILE }; log = {}; water = {}; weights = {}; moves = {}; myFoods = []; renderAll(); }
  });
  async function signIn() {
    const provider = new firebase.auth.GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });
    try {
      await auth.signInWithPopup(provider);
    } catch (e) {
      // Same fallback as Thai-Koala: no pop-ups allowed → go by redirect.
      if (/popup-blocked|operation-not-supported|web-storage/.test(e.code || '')) { await auth.signInWithRedirect(provider); return; }
      if (e.code !== 'auth/popup-closed-by-user' && e.code !== 'auth/cancelled-popup-request') toast('Sign-in failed: ' + (e.code || e.message), 8000);
    }
  }
  auth.getRedirectResult().catch((e) => toast('Sign-in failed: ' + (e.code || e.message), 10000));
  $('#signInBtn').addEventListener('click', signIn);
  $('#accBtn').addEventListener('click', () => { if (user) { auth.signOut(); closeSheets(); } else signIn(); });

  // ---------- targets (spec/kcal-tracker.md) ----------
  // Plan = goal × protein level (× carb cycling). Rules: spec/kcal-plan-rules.md.
  const GOALS = [
    { id: 'build', name: 'Muscle build', short: 'Build', kcal: (t) => t * 1.10, fatPct: 0.25, pct: '+10%' },
    { id: 'maintain', name: 'Maintain', short: 'Maintain', kcal: (t) => t, fatPct: 0.30, pct: '±0' },
    { id: 'cut', name: 'Fat loss', short: 'Fat loss', kcal: (t, bmr) => Math.max(bmr, t * 0.80), fatPct: 0.25, pct: '−20%' },
  ];
  // Mode guide (2.5.114): when = line on the Mode cards; the rest = first card of "How it works".
  const MODE_GUIDE = {
    cut: { ic: '🔥', when: 'To lose body fat', len: '8–12 weeks', pace: 'Lose up to 1% of body weight a week', next: 'Then a Maintain break, sooner if often tired, hungry or weaker' },
    maintain: { ic: '⚖️', when: 'Trips, holidays or a break from fat loss', len: 'Any length', pace: 'Weight stays about the same', next: 'Between fat loss rounds: 2–4 weeks' },
    build: { ic: '💪', when: 'If you lift weights 2–4 times a week', len: '4–6 months', pace: 'Gain up to 0.5% of body weight a week', next: 'Switch if your waist grows faster than your strength' },
  };
  const PROT = { cut: { E: 1.6, B: 2.0, H: 2.2 }, maintain: { E: 1.2, B: 1.6, H: 2.0 }, build: { E: 1.6, B: 2.0, H: 2.2 } };
  const PROT_NAME = { E: 'Easier', B: 'Balanced', H: 'High' };
  // targetsFor(profile, { goalId: level }) → the 3 goals for that body, each at its protein level (default Balanced).
  function targetsFor(p, lv = {}) {
    const w = +p.weight, h = +p.height, a = +p.age;
    if (!w || !h || !a) return null;
    const bmr = 10 * w + 6.25 * h - 5 * a + (p.sex === 'male' ? 5 : -161); // Mifflin–St Jeor
    const tdee = bmr * (+p.act || 1.2);
    return GOALS.map((g) => {
      const prot = lv[g.id] || 'B';
      const kcal = Math.round(g.kcal(tdee, bmr) / 10) * 10;
      const pG = Math.round(PROT[g.id][prot] * w);
      const fG = Math.round(kcal * g.fatPct / 9);
      const cG = Math.max(0, Math.round((kcal - pG * 4 - fG * 9) / 4));
      return { ...g, prot, pPerKg: PROT[g.id][prot], bmr: Math.round(bmr), tdee: Math.round(tdee), kcal, p: pG, f: fG, c: cG,
        su: Math.min(50, Math.round(tdee * 0.10 / 4 / 5) * 5), fb: p.sex === 'male' ? 38 : 25 };
    });
  }
  // Each day keeps its own plan. profile.planLog = { 'YYYY-MM-DD': { goal, prot, cyc, day1 } } means
  // "from this day on". Older data (profile.goalLog, goal only) still reads, as Balanced, no cycling.
  // A day's target also uses the weight logged up to that day, so past days don't shift later.
  const nextKey = (key) => { const d = new Date(key + 'T12:00:00'); d.setDate(d.getDate() + 1); return keyOf(d); };
  const latestOn = (log, key) => { const ks = Object.keys(log || {}).filter((k) => k <= key).sort(); return ks.length ? ks[ks.length - 1] : null; };
  function planOn(key) {
    const kp = latestOn(profile.planLog, key); const kg = latestOn(profile.goalLog, key);
    if (kp && (!kg || kp >= kg)) return { prot: 'B', cyc: false, day1: null, ...profile.planLog[kp] };
    const goal = kg ? profile.goalLog[kg] : profile.goal;
    return goal ? { goal, prot: 'B', cyc: false, day1: null } : null;
  }
  const goalOn = (key) => planOn(key)?.goal || null;
  function weightOn(key) {
    const ks = Object.keys(weights).filter((k) => k <= key && num(weights[k]) > 0).sort();
    return ks.length ? num(weights[ks[ks.length - 1]]) : num(profile.weight);
  }
  // Carb cycling: needs protein Balanced or High and activity not Sedentary.
  const CYCLE = ['H', 'M', 'L', 'H', 'M', 'L', 'M'];
  const DAYTYPE = { H: 'High', M: 'Medium', L: 'Low' };
  const cycAllowed = (prot) => (prot === 'B' || prot === 'H') && String(profile.act || '1.2') !== '1.2';
  // Weekly schedule: plan.wk = 7 letters, Mon…Sun. Older plans kept a Day 1 date (day1) or weekday (dow).
  const DEF_WK = 'HMLHMLM';
  const wkOk = (w) => typeof w === 'string' && /^[HML]{7}$/.test(w);
  function weekOf(plan) {
    if (wkOk(plan?.wk)) return plan.wk;
    const dow = plan?.day1 ? new Date(plan.day1 + 'T12:00:00').getDay() : plan?.dow;
    if (dow == null) return DEF_WK;
    return [1, 2, 3, 4, 5, 6, 0].map((d) => CYCLE[(d - dow + 7) % 7]).join('');
  }
  const monIdx = (key) => (new Date(key + 'T12:00:00').getDay() + 6) % 7;
  const addDays = (key, n) => { const d = new Date(key + 'T12:00:00'); d.setDate(d.getDate() + n); return keyOf(d); };
  const weekKeys = (key) => { const m = addDays(key, -monIdx(key)); return [0, 1, 2, 3, 4, 5, 6].map((i) => addDays(m, i)); };
  const schedDay = (plan, key) => weekOf(plan)[monIdx(key)];
  // profile.cycDay = { 'YYYY-MM-DD': 'H'|'M'|'L' } — swapped days (this week only; past ones stay as history).
  function cycleDay(plan, key) {
    if (!plan || !plan.cyc || !cycAllowed(plan.prot)) return null;
    if (!wkOk(plan.wk) && plan.day1 && key < plan.day1) return null;
    return profile.cycDay?.[key] || schedDay(plan, key);
  }
  const swapped = (key) => { const p = planOn(key); const c = profile.cycDay?.[key]; return !!(c && p?.cyc && c !== schedDay(p, key)); };
  function applyCycle(t, type) {
    if (!type || type === 'M') return { ...t, dayType: type || null };
    let c = Math.round(t.c * (type === 'H' ? 1.15 : 0.85));
    if (type === 'L') c = Math.max(c, 100, t.c - Math.floor((t.kcal - t.bmr) / 4)); // never below resting burn / 100 g
    return { ...t, c, kcal: t.kcal + 4 * (c - t.c), dayType: type };
  }
  function planTargets(plan, key) {
    return targetsFor({ ...profile, weight: weightOn(key) || profile.weight }, { [plan.goal]: plan.prot, ...prefsLevels() });
  }
  const prefsLevels = () => Object.fromEntries(Object.entries(profile.prefs || {}).map(([g, v]) => [g, v.prot || 'B']));
  function targetOn(key) {
    const plan = planOn(key); if (!plan) return null;
    const lv = { ...prefsLevels(), [plan.goal]: plan.prot };
    const t = (targetsFor({ ...profile, weight: weightOn(key) || profile.weight }, lv) || []).find((x) => x.id === plan.goal);
    return t ? applyCycle(t, cycleDay(plan, key)) : null;
  }
  const currentTarget = () => targetOn(dayKey());
  // Today (or later) → from that day on. A past day → that day only. Each goal remembers its level/cycling.
  function setPlan(plan, key) {
    const pl = { ...(profile.planLog || {}) };
    if (!Object.keys(pl).length) { const old = planOn('0000-01-01') || (profile.goal ? { goal: profile.goal, prot: 'B', cyc: false, day1: null } : null); if (old) pl['0000-01-01'] = old; }
    const today = keyOf(new Date());
    if (key < today) {
      const nk = nextKey(key);
      if (!(nk in pl)) { const prev = planOn(nk); if (prev) pl[nk] = prev; }
      plan = { ...plan, cyc: false, day1: null };
    } else {
      profile.goal = plan.goal;
      profile.prefs = { ...(profile.prefs || {}), [plan.goal]: { prot: plan.prot, cyc: plan.cyc, wk: plan.cyc ? weekOf(plan) : weekOf(profile.prefs?.[plan.goal]) } };
    }
    pl[key] = { goal: plan.goal, prot: plan.prot, cyc: !!plan.cyc, ...(plan.cyc ? { wk: weekOf(plan) } : {}) };
    profile.planLog = pl;
    save('profile'); renderAll();
  }
  const setGoal = (g, key) => { const pr = profile.prefs?.[g] || {}; setPlan({ goal: g, prot: pr.prot || 'B', cyc: false, day1: null }, key); };

  // ---------- day (local calendar date, not UTC) ----------
  let dayOffset = 0;
  const dayDate = () => { const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() + dayOffset); return d; };
  const keyOf = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const dayKey = () => keyOf(dayDate());
  $('#dayPrev').addEventListener('click', () => { dayOffset--; renderAll(); });
  $('#dayNext').addEventListener('click', () => { if (dayOffset < 0) { dayOffset++; renderAll(); } });

  // ---------- render ----------
  function dayTotals(key = dayKey()) {
    const t = { kcal: 0, p: 0, f: 0, c: 0, su: 0, fb: 0 };
    (log[key] || []).forEach((e) => KEYS.forEach((k) => { t[k] += num(e.total?.[k]); }));
    return t;
  }
  function renderAll() {
    const d = dayDate();
    $('#dayTitle').textContent = dayOffset === 0 ? 'Today' : dayOffset === -1 ? 'Yesterday' : d.toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
    $('#dayLabel').textContent = d.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' });
    $('#hello').textContent = user ? `Hi, ${(user.displayName || 'there').split(' ')[0]}` : 'Kcal';
    $('#dayNext').disabled = dayOffset >= 0;
    $('#signInBtn').hidden = !!user; $('.daypill').hidden = !user;
    const av = $('#avatarImg');
    if (user && user.photoURL) { av.style.backgroundImage = `url("${user.photoURL}")`; av.classList.add('img'); }
    else { av.style.backgroundImage = ''; av.classList.remove('img'); }
    renderTarget(); renderWater(); renderLog(); renderAgain(); renderWeek(); renderWeight(); renderMoves();
  }
  function renderTarget() {
    const eaten = dayTotals(); const t = currentTarget();
    const kcal = Math.round(eaten.kcal);
    $('#goalLine').textContent = t ? t.name + (t.dayType ? ` · ${DAYTYPE[t.dayType]} carb day` : '') : 'No target yet';
    $('#goalNum').textContent = t ? t.kcal.toLocaleString() : '—';
    $('#burned').textContent = Math.round((moves[dayKey()] || []).reduce((s, m) => s + num(m.kcal), 0)).toLocaleString();
    $('#eaten').textContent = kcal.toLocaleString();
    $('#setTargetBtn').hidden = !!t || !user;
    const left = t ? t.kcal - kcal : null;
    $('#left').textContent = left == null ? kcal.toLocaleString() : Math.abs(left).toLocaleString();
    $('#leftLbl').textContent = left == null ? 'kcal eaten' : left < 0 ? 'kcal over' : 'kcal left';
    $('#hero').classList.toggle('over', left != null && left < 0);
    const pct = t ? Math.min(100, (kcal / t.kcal) * 100) : 0;
    $('#ringFill').setAttribute('stroke-dasharray', `${pct} 100`);
    $('#ringFill').style.opacity = pct > 0 ? 1 : 0;
    const rows = [['Protein', 'p'], ['Fat', 'f'], ['Carbs', 'c'], ['Sugar', 'su'], ['Fibre', 'fb']];
    $('#macroBars').innerHTML = rows.map(([label, k]) => {
      const goal = t ? t[k] : null; const v = Math.round(eaten[k]);
      const cls = goal == null ? '' : k === 'fb' ? (v >= goal ? 'met' : '') : (v > goal ? 'over' : '');
      const pct = goal ? Math.min(100, (v / goal) * 100) : 0;
      return `<div class="mac ${cls}"><span class="k">${label}</span><span class="v"><b class="x">${v}</b><small>${goal != null ? '/' + goal : ''}g</small></span><span class="track"><span class="fill" style="width:${pct}%"></span></span></div>`;
    }).join('');
    renderNudge();
  }
  let pending = null; // { key, label } while Gemini works
  const findMeal = (id) => { for (const k of Object.keys(log)) { const e = (log[k] || []).find((x) => x.id === id); if (e) return { k, e }; } return null; };
  const timeOf = (e) => e.at ? new Date(e.at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : '';
  // One meal row, the same on Home and in All meals: time · name · kcal ›. Tap → Meal page.
  // Swipe left → ☆ save · ✎ edit · 🗑 delete (icons only).
  const IC = {
    save: '<svg viewBox="0 0 24 24"><path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9 6.8 19.6l1-5.8-4.3-4.1 5.9-.9z"/></svg>',
    edit: '<svg viewBox="0 0 24 24"><path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13.5 6.5l4 4"/></svg>',
    del: '<svg viewBox="0 0 24 24"><path d="M4 7h16M9 7V4.5h6V7M6.5 7l1 13h9l1-13M10 11v5.5M14 11v5.5"/></svg>' };
  const mealRow = (e) => `<div class="swr" data-meal="${esc(e.id)}"><div class="swa">${['save', 'edit', 'del'].map((a) => `<button type="button" class="${a}" data-act="${a}" aria-label="${{ save: 'Save', edit: 'Edit', del: 'Delete' }[a]}">${IC[a]}</button>`).join('')}</div>
    <button class="mrow" type="button"><span class="t">${timeOf(e)}</span><span class="n">${esc(e.name)}</span><b>${Math.round(num(e.total?.kcal))} <small>kcal</small></b><span class="c">›</span></button></div>`;
  let swOpen = null; let lastDrag = 0;
  const swW = (r) => r.querySelector('.swa').offsetWidth || 168;
  function swClose() { if (!swOpen) return; swOpen.classList.remove('open'); swOpen.querySelector('.mrow').style.transform = ''; swOpen = null; }
  // A tap outside an open row only closes it (a tap on another meal row doesn't also open that meal).
  document.addEventListener('pointerdown', (e) => { if (swOpen && !swOpen.contains(e.target)) { swClose(); lastDrag = Date.now(); } }, true);
  // Swipe-left rows (.swr > .swa actions + .mrow). onAct(act, row) for an action, onTap(row) for a plain tap.
  function bindSwipe(list, onAct, onTap) {
    let st = null;
    list.addEventListener('pointerdown', (e) => { const r = e.target.closest('.swr'); if (!r || e.target.closest('.swa')) return;
      st = { r, row: r.querySelector('.mrow'), x: e.clientX, y: e.clientY, w: swW(r), dx: 0, drag: false, dead: false }; st.base = r.classList.contains('open') ? -st.w : 0; });
    list.addEventListener('pointermove', (e) => {
      if (!st || st.dead) return; const dx = e.clientX - st.x, dy = e.clientY - st.y;
      if (!st.drag) {
        if (Math.abs(dy) > 8 && Math.abs(dy) >= Math.abs(dx)) { st.dead = true; return; }
        if (Math.abs(dx) < 8) return;
        st.drag = true; if (swOpen && swOpen !== st.r) swClose(); st.row.style.transition = 'none';
      }
      st.dx = dx; st.row.style.transform = `translateX(${Math.min(0, Math.max(-st.w - 24, st.base + dx))}px)`;
    });
    const end = () => { if (!st) return; const s = st; st = null; if (!s.drag) return;
      lastDrag = Date.now(); s.row.style.transition = ''; const open = s.base + s.dx < -s.w / 2;
      s.row.style.transform = open ? `translateX(-${s.w}px)` : ''; s.r.classList.toggle('open', open); swOpen = open ? s.r : null; };
    list.addEventListener('pointerup', end); list.addEventListener('pointercancel', end);
    list.addEventListener('click', (e) => {
      const r = e.target.closest('.swr'); if (!r) return;
      const act = e.target.closest('[data-act]');
      if (!act && Date.now() - lastDrag < 350) return; // the click that ends a drag
      if (act) { swClose(); onAct(act.dataset.act, r); return; }
      if (swOpen) { swClose(); return; }
      onTap(r);
    });
  }
  const bindMealList = (list, hist) => bindSwipe(list, (act, r) => mealAction(act, r.dataset.meal, hist), (r) => openMeal(r.dataset.meal, hist));
  function mealAction(act, id, hist) {
    const fm = findMeal(id); if (!fm) return;
    if (act === 'save') { backTo = hist ? { hist: true } : null; openSave(fm.e); return; }
    if (act === 'edit') { backTo = hist ? { hist: true } : null; openEntry(id); return; }
    const list = log[fm.k]; const i = list.indexOf(fm.e); list.splice(i, 1); save('log'); renderAll(); if (hist) renderHist();
    toast(`Deleted ${fm.e.name}`, 5000, { label: 'Undo', fn: () => {
      (log[fm.k] = log[fm.k] || []).splice(i, 0, fm.e); save('log'); renderAll(); if (!$('#histSheet').hidden) renderHist(); } });
  }
  // Home: latest 3 meals of the day on screen.
  function renderLog() {
    const list = (log[dayKey()] || []).slice().sort((a, b) => String(b.at).localeCompare(String(a.at)));
    const pend = pending && pending.key === dayKey()
      ? `<div class="mrow pending"><span class="t">…</span><span class="n">${esc(pending.label)}</span><span class="spin"></span></div>` : '';
    $('#allMeals').hidden = !Object.values(log).some((d) => d && d.length);
    $('#logList').innerHTML = pend + (list.length ? list.slice(0, 3).map(mealRow).join('')
      : (pend ? '' : `<p class="muted empty">${user ? 'No meals yet' : ''}</p>`));
  }
  bindMealList($('#logList'), false);

  // ---------- meal page: details only (items with macros, AI note, what you wrote). Actions live on the row (swipe). ----------
  let backTo = null; // { meal: id, hist: bool } — where Edit / Save return to
  let mealOpen = null; // { id, hist }
  function openMeal(id, fromHist) {
    const fm = findMeal(id); if (!fm) return;
    const e = fm.e; const t = e.total || {};
    mealOpen = { id, hist: !!fromHist };
    const day = fm.k === keyOf(new Date()) ? 'Today' : offsetOf(fm.k) === -1 ? 'Yesterday' : fmtDay(fm.k, { weekday: 'short', day: 'numeric', month: 'short' });
    const na = new Set(e.na || []); const est = new Set(e.est || []);
    const v = (o, k) => na.has(k) ? '–' : r1(o[k]) + (est.has(k) ? '<sup>*</sup>' : '');
    const chips = [['p', 'Protein'], ['f', 'Fat'], ['c', 'Carbs'], ['su', 'Sugar'], ['fb', 'Fibre']].map(([k, l]) => `<div><b>${v(t, k)}</b>${l}</div>`).join('');
    const items = (e.items || []).map((it, i) => `<div class="swr" data-i="${i}"><div class="swa">${['save', 'edit', 'del'].map((a) => `<button type="button" class="${a}" data-act="${a}" aria-label="${{ save: 'Save', edit: 'Edit', del: 'Delete' }[a]}">${IC[a]}</button>`).join('')}</div>
        <button class="mrow mit" type="button"><span class="n">${esc(itName(it))}${amtLabel(it) ? ` <span class="a">${amtLabel(it)}</span>` : ''}</span><b>${Math.round(num(it.kcal))}</b>
        <span class="m">${adjOn(it.adj) && it.adjBase ? `<span class="adl">Adjusted: ${adjLabel(it.adj)}</span> · was ${Math.round(num(it.adjBase.kcal))} · ` : ''}P ${r1(it.p)} · F ${r1(it.f)} · C ${r1(it.c)}${na.size ? '' : ` · Su ${v(it, 'su')} · Fb ${v(it, 'fb')}`}</span></button></div>`).join('');
    const adjNotes = (e.items || []).filter((it) => adjOn(it.adj)).map((it) => `<div class="anote"><i class="ade">*</i><span>${esc(cleanName(it.item))} adjusted by you (${adjLabel(it.adj)}): estimate.</span></div>`).join('');
    const notes = [...(e.notes || []), ...(e.input ? [`You wrote: “${e.input}”`] : [])];
    $('#mealBody').innerHTML = `<div class="mh"><h3>${esc(e.name)}</h3><div class="sub">${day} · ${timeOf(e)}</div>
        <div class="kc">${Math.round(num(t.kcal)).toLocaleString()} <small>kcal</small></div></div>
      <div class="chips">${chips}</div>
      ${items ? `<div class="eyebrow">Items</div><div class="card mits">${items}</div>` : ''}
      ${e.model === 'restaurant' ? (e.notes || []).map((n) => `<div class="anote"><i>${(e.est || []).length ? '*' : '✓'}</i><span>${esc(n)}</span></div>`).join('')
        : notes.map((n, i) => `<div class="anote">${i < (e.notes || []).length ? '<i>AI</i>' : '<i>✎</i>'}<span>${esc(n)}</span></div>`).join('')}${adjNotes}`;
    document.querySelectorAll('.sheet-bg').forEach((x) => { x.hidden = true; });
    $('#mealSheet').hidden = false;
  }
  // 2.5.97: pieces can be fractions (¼ piece); a food saved by the piece keeps its word (piece, cookie…)
  const rq = (x) => Math.round(num(x) * 100) / 100;
  const pcWord = (n, pc) => (pc ? (n === 1 ? pc : (PLUR[pc] || pc + 's')) : (n === 1 ? 'pc' : 'pcs'));
  const PC_TAIL = /\s+\d+(?:\.\d+)?\s+[a-z]+(?:\s*\([^)]*\))?\s*$/i;
  const itName = (it) => cleanName(it.pc ? String(it.item || '').replace(PC_TAIL, '') : it.item);
  const amtLabel = (it) => { const c = num(it.count); const pcs = c ? `${rq(c)} ${pcWord(c, it.pc)}` : '';
    return num(it.amount) ? `${pcs ? pcs + ' · ' : ''}${r1(it.amount)} ${it.unit || 'g'}` : pcs; };
  // An older item logged by the piece without its count ("Blondies 2 pieces"): read it from the name.
  const pcFromName = (t) => { const m = String(t || '').match(/\s(\d+(?:\.\d+)?)\s+([a-z]+)\s*$/i); if (!m) return null; const w = m[2].toLowerCase();
    return (PLUR[w] || Object.values(PLUR).includes(w) || /s$/.test(w)) && !/^(g|ml|kcal|pcs?)$/.test(w) ? { n: +m[1], pc: unitOne(w) } : null; };
  const sumItems = (items) => { const t = {}; KEYS.forEach((k) => { t[k] = k === 'kcal' ? items.reduce((s, it) => s + Math.round(num(it.kcal)), 0) : r1(items.reduce((s, it) => s + num(it[k]), 0)); }); return t; };
  bindSwipe($('#mealBody'), (act, r) => itemAction(act, +r.dataset.i), (r) => openItem(+r.dataset.i));
  function itemAction(act, i) {
    const m = mealOpen; const fm = m && findMeal(m.id); if (!fm || !fm.e.items[i]) return;
    if (act === 'edit') { openItem(i); return; }
    if (act === 'save') { backTo = { meal: m.id, hist: m.hist }; openSave(fm.e, fm.e.items.length > 1 ? i + 1 : 0); return; }
    const e = fm.e; const it = e.items[i]; const before = e.total;
    if (e.items.length === 1) { closeMeal(); mealAction('del', m.id, m.hist); return; }
    e.items.splice(i, 1); e.total = sumItems(e.items); e.edited = true; save('log'); renderAll(); if (m.hist) renderHist(); openMeal(m.id, m.hist);
    toast(`Removed ${cleanName(it.item)}`, 5000, { label: 'Undo', fn: () => {
      e.items.splice(i, 0, it); e.total = before; save('log'); renderAll(); if (mealOpen && mealOpen.id === m.id) openMeal(m.id, m.hist); } });
  }
  function closeMeal() { const m = mealOpen; mealOpen = null; closeSheets(); if (m && m.hist) { renderHist(); $('#histSheet').hidden = false; } }
  $('#mealClose').addEventListener('click', closeMeal);
  $('#mealSheet').addEventListener('click', (e) => { if (e.target.id === 'mealSheet') closeMeal(); });
  // After Edit / Save: back to the meal (still there) or to the list it came from.
  function maybeBack() {
    if (!backTo) return; const b = backTo; backTo = null;
    if (findMeal(b.meal || b.id)) openMeal(b.meal || b.id, b.hist);
    else if (b.hist) { renderHist(); $('#histSheet').hidden = false; }
  }

  // ---------- item editor: weight (and pieces, when the AI counted them) scale every number ----------
  let itEd = null; // { id, hist, i, orig, per (values per g|ml), perPc (g|ml per piece) }
  const IF = () => [...document.querySelectorAll('#itNums input')];
  function openItem(i) {
    const m = mealOpen; const fm = m && findMeal(m.id); const it = fm && fm.e.items[i]; if (!it) return;
    const amt = num(it.amount); let cnt = num(it.count); let pc = it.pc || null; const base = it.adjBase || it; // numbers below are before any Adjust
    if (!amt && !cnt) { const g = pcFromName(it.item); if (g) { cnt = g.n; pc = g.pc; } }
    itEd = { id: m.id, hist: m.hist, i, orig: JSON.parse(JSON.stringify(it)), per: amt ? scale(V(base), 1 / amt, true) : null, perPc: cnt && amt ? amt / cnt : null,
      perC: cnt && !amt ? scale(V(base), 1 / cnt, true) : null, pc, // by the piece, no grams known (2.5.97)
      adj: { f: 0, c: 0, por: 1, ...(it.adj || {}) } };
    $('#itName').textContent = itName(it);
    const byPc = !!(itEd.perPc || itEd.perC);
    $('#itAmt').hidden = false; $('#itAmt .itrow').hidden = !amt && !cnt; $('#itCountF').hidden = !byPc; $('#itWF').hidden = !amt; $('#itAmt').classList.toggle('two', !!itEd.perPc);
    $('#itUnit').textContent = it.unit || 'g'; $('#itCU').textContent = pc ? (PLUR[pc] || pc + 's') : 'pcs';
    $('#itW').value = amt ? r1(amt) : ''; $('#itC').value = cnt ? rq(cnt) : '';
    IF().forEach((x) => { x.value = x.dataset.k === 'kcal' ? Math.round(num(base.kcal)) : r1(base[x.dataset.k]); });
    $('#itWas').textContent = `Logged: ${amtLabel(it) ? amtLabel(it) + ' · ' : ''}${Math.round(num(it.kcal))} kcal${itEd.perPc ? ` · 1 ${pc || 'pc'} = ${r1(itEd.perPc)} ${it.unit || 'g'}` : ''}`;
    $('#itNums').hidden = !!(amt || itEd.perC); $('#itFold').hidden = !(amt || itEd.perC); $('#itFold').setAttribute('aria-expanded', 'false');
    renderItOut(); closeSheets(); $('#itSheet').hidden = false;
  }
  const itVals = () => { const o = {}; IF().forEach((x) => { o[x.dataset.k] = x.dataset.k === 'kcal' ? Math.round(num(x.value)) : r1(x.value); }); return o; };
  // Adjust (2.5.63): general one-tap changes on any item — less fat / less carbs / part portion. The numbers above
  // stay the base (official or analysed); the item keeps them in adjBase and is shown as "adjusted · estimate".
  const ADJ = [['f', 'Less fat', 'skin off, less oil', [[0.25, '−25%'], [0.5, '−50%']]], ['c', 'Less carbs', 'half bun / rice', [[0.25, '−25%'], [0.5, '−50%']]],
    ['por', 'Portion', 'ate part of it', [[0.75, '¾'], [0.5, '½']]]];
  const adjOn = (a) => !!a && (a.f > 0 || a.c > 0 || (a.por > 0 && a.por < 1));
  function applyAdj(v, a) {
    const por = a.por > 0 ? a.por : 1; const o = {}; KEYS.forEach((k) => { o[k] = num(v[k]) * por; });
    const fCut = o.f * (a.f || 0); const cCut = o.c * (a.c || 0);
    o.f -= fCut; o.c -= cCut; o.kcal = Math.max(0, o.kcal - 9 * fCut - 4 * cCut);
    KEYS.forEach((k) => { o[k] = k === 'kcal' ? Math.round(o[k]) : r1(o[k]); }); return o;
  }
  const adjLabel = (a) => [a.f > 0 && `less fat −${a.f * 100}%`, a.c > 0 && `less carbs −${a.c * 100}%`, a.por > 0 && a.por < 1 && `portion ${a.por === 0.5 ? '½' : '¾'}`].filter(Boolean).join(', ');
  function renderItOut() {
    const v = itVals(); const a = itEd && itEd.adj; const on = adjOn(a); const o = on ? applyAdj(v, a) : v;
    const d = (k) => (on && o[k] !== v[k] ? ` class="adn"` : '');
    $('#itOut').innerHTML = `<b>${on ? `<s>${v.kcal}</s> ` : ''}${o.kcal} kcal</b><div><span${d('p')}>P ${o.p}</span> · <span${d('f')}>F ${o.f}</span> · <span${d('c')}>C ${o.c}</span> · Su ${o.su} · Fb ${o.fb}</div>${on ? '<span class="adtag">Adjusted · estimate</span>' : ''}`;
    if (!a) return;
    $('#itAdj').innerHTML = `<div class="eyebrow adeb">Adjust<span>skin off, less sauce, half rice…</span></div><div class="card adj">${ADJ.map(([k, l, sub, opts]) => `<span><b>${l}</b><small>${sub}</small></span>
      <div class="adch">${opts.map(([x, t]) => `<button type="button" class="gcc${a[k] === x ? ' on' : ''}" data-adj="${k}" data-v="${x}">${t}</button>`).join('')}</div>`).join('')}</div>`;
  }
  $('#itAdj').addEventListener('click', (e) => {
    const b = e.target.closest('[data-adj]'); if (!b || !itEd) return; const k = b.dataset.adj; const x = +b.dataset.v;
    itEd.adj[k] = itEd.adj[k] === x ? (k === 'por' ? 1 : 0) : x; renderItOut();
  });
  function itScale() { // weight changed → every number follows
    const w = num($('#itW').value); if (!itEd.per) return;
    const v = scale(itEd.per, w); IF().forEach((x) => { x.value = v[x.dataset.k]; }); renderItOut();
  }
  $('#itW').addEventListener('input', () => { if (itEd.perPc) $('#itC').value = rq(num($('#itW').value) / itEd.perPc); itScale(); });
  $('#itC').addEventListener('input', () => {
    if (itEd.perPc) { $('#itW').value = r1(num($('#itC').value) * itEd.perPc); itScale(); return; }
    if (itEd.perC) { const v = scale(itEd.perC, num($('#itC').value)); IF().forEach((x) => { x.value = v[x.dataset.k]; }); renderItOut(); }
  });
  $('#itAmt').addEventListener('click', (e) => {
    const b = e.target.closest('[data-st]'); if (!b || !itEd) return;
    const d = +b.dataset.d;
    if (b.dataset.st === 'c') { // whole pieces above 1, quarters at 1 and below
      const c = num($('#itC').value); const n = d > 0 ? (c < 1 ? c + 0.25 : c + 1) : (c <= 1 ? c - 0.25 : c - 1);
      $('#itC').value = Math.max(0.25, rq(n)); $('#itC').dispatchEvent(new Event('input'));
    }
    else { const st = (itEd.orig.unit === 'ml' ? 25 : 10) * d; $('#itW').value = Math.max(0, Math.round((num($('#itW').value) + st) / Math.abs(st)) * Math.abs(st)); $('#itW').dispatchEvent(new Event('input')); }
  });
  // A number typed by hand becomes the new base for later weight changes.
  $('#itNums').addEventListener('input', () => {
    const w = num($('#itW').value); if (w && itEd.per) itEd.per = scale(itVals(), 1 / w, true);
    const c = num($('#itC').value); if (c && itEd.perC) itEd.perC = scale(itVals(), 1 / c, true);
    renderItOut();
  });
  $('#itFold').addEventListener('click', () => { const open = $('#itNums').hidden; $('#itNums').hidden = !open; $('#itFold').setAttribute('aria-expanded', String(open)); });
  function itDone() {
    if (!itEd) return; const ed = itEd; itEd = null;
    const fm = findMeal(ed.id); const e = fm && fm.e;
    if (e && e.items[ed.i]) {
      const w = num($('#itW').value);
      const base = itVals(); const upd = { ...ed.orig, ...base }; delete upd.kcalAI; delete upd.adj; delete upd.adjBase;
      if (adjOn(ed.adj)) { upd.adjBase = base; upd.adj = { ...ed.adj }; Object.assign(upd, applyAdj(base, ed.adj)); }
      if (num(ed.orig.amount) && w) upd.amount = r1(w);
      if (ed.perPc) upd.count = rq(num($('#itC').value));
      if (ed.perC) { const c = rq(num($('#itC').value)); upd.count = c; if (ed.pc) upd.pc = ed.pc;
        upd.item = `${String(ed.orig.item || '').replace(PC_TAIL, '')} ${c} ${pcWord(c, ed.pc)}`; }
      if (JSON.stringify(upd) !== JSON.stringify(ed.orig)) {
        const before = e.total; e.items[ed.i] = upd; e.total = sumItems(e.items); e.edited = true; save('log'); renderAll(); if (ed.hist) renderHist();
        toast(`${itName(upd)}${amtLabel(upd) ? ' · ' + amtLabel(upd) : ''}`, 5000, { label: 'Undo', fn: () => {
          e.items[ed.i] = ed.orig; e.total = before; save('log'); renderAll(); if (mealOpen && mealOpen.id === ed.id) openMeal(ed.id, ed.hist); } });
      }
    }
    $('#itSheet').hidden = true; openMeal(ed.id, ed.hist);
  }
  $('#itClose').addEventListener('click', itDone);
  $('#itSheet').addEventListener('click', (e) => { if (e.target.id === 'itSheet') itDone(); });

  // ---------- water: cup buttons add; ↶ undoes the last add ----------
  const waterGoal = () => { const w = +profile.weight; return w ? Math.max(1500, Math.round(w * 35 / 250) * 250) : 2000; };
  const waterUndo = [];
  function renderWater() {
    const ml = water[dayKey()] || 0; const goal = waterGoal();
    $('#waterTxt').textContent = `${ml.toLocaleString()} / ${goal.toLocaleString()} ml`;
    $('#waterBar').style.width = Math.min(100, (ml / goal) * 100) + '%';
    $('#waterMinus').disabled = !ml;
  }
  function addWater(d) {
    if (!user) { toast('Sign in first'); return; }
    water[dayKey()] = Math.max(0, (water[dayKey()] || 0) + d);
    save('water'); renderWater();
  }
  document.querySelectorAll('.cup[data-ml]').forEach((b) => b.addEventListener('click', () => { const ml = +b.dataset.ml; waterUndo.push(ml); addWater(ml); }));
  $('#waterMinus').addEventListener('click', () => addWater(-(waterUndo.pop() || 250)));

  // ---------- photos: downscale in the browser (long edge 1024 px, JPEG) ----------
  const photos = [null, null];
  async function downscale(file) {
    const url = URL.createObjectURL(file);
    try {
      const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url; });
      const s = Math.min(1, 1024 / Math.max(img.naturalWidth, img.naturalHeight));
      const c = document.createElement('canvas');
      c.width = Math.round(img.naturalWidth * s); c.height = Math.round(img.naturalHeight * s);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      const dataUrl = c.toDataURL('image/jpeg', 0.82);
      return { mimeType: 'image/jpeg', data: dataUrl.split(',')[1], preview: dataUrl };
    } finally { URL.revokeObjectURL(url); }
  }
  function renderThumbs() {
    $('#thumbs').innerHTML = photos.map((ph, i) => ph ? `<div class="thumb" style="background-image:url(${ph.preview})"><button type="button" data-rm="${i}" aria-label="Remove photo">×</button></div>` : '').join('');
    updateAddBtn();
  }
  function clearDraft() { photos[0] = null; photos[1] = null; $('#mealText').value = ''; basket = []; renderThumbs(); renderBasket(); }
  // Saved foods / recent meals picked in the Log sheet wait here as chips with their own numbers.
  // Only typed text and photos go to the AI; chips are added as they are.
  let basket = []; // [{ name, label, items, total, est?, na? }]
  function renderBasket() {
    $('#basket').innerHTML = basket.map((b, i) => `<span class="tokc">${esc(b.name)} <small>${b.label ? esc(b.label) + ' · ' : ''}${Math.round(num(b.total.kcal))}</small><button type="button" data-bk="${i}" aria-label="Remove">✕</button></span>`).join('');
    $('#basket').hidden = !basket.length;
    $('#mealText').placeholder = basket.length ? 'Add more…' : 'What did you eat?';
    updateAddBtn();
  }
  function updateAddBtn() {
    const only = basket.length && !typedText() && !photos.some(Boolean);
    $('#addBtn').textContent = only ? `Add · ${Math.round(basket.reduce((t, b) => t + num(b.total.kcal), 0)).toLocaleString()} kcal` : 'Analyse';
  }
  function toBasket(b) { basket.push(b); renderBasket(); }
  // Basket chips (+ an AI result for the typed part) → one meal.
  function withBasket(entry) {
    if (!basket.length) return entry;
    const parts = basket.map((b) => b.name);
    const e = entry || { id: newId(), at: new Date().toISOString(), input: '', items: [], notes: [], confidence: 'high', model: 'food' };
    e.items = [...basket.flatMap((b) => JSON.parse(JSON.stringify(b.items || []))), ...(e.items || [])];
    e.total = {}; KEYS.forEach((k) => { const v = e.items.reduce((t, it) => t + num(it[k]), 0); e.total[k] = k === 'kcal' ? Math.round(v) : r1(v); });
    e.name = [...parts, ...(entry ? [entry.name] : [])].join(' + ').slice(0, 120);
    const est = new Set([...(e.est || []), ...basket.flatMap((b) => b.est || [])]); if (est.size) e.est = [...est];
    const na = new Set([...(e.na || []), ...basket.flatMap((b) => b.na || [])]); if (na.size) e.na = [...na];
    return e;
  }
  ['#camInput', '#libInput'].forEach((sel) => $(sel).addEventListener('change', async (ev) => {
    const inp = ev.target; const f = inp.files && inp.files[0]; inp.value = '';
    if (!f) return;
    const slot = photos[0] ? (photos[1] ? 1 : 1) : 0; // max 2: a third replaces the second
    try { photos[slot] = await downscale(f); renderThumbs(); } catch { toast('Could not read that photo'); }
  }));
  $('#thumbs').addEventListener('click', (e) => {
    const b = e.target.closest('[data-rm]'); if (!b) return;
    photos[+b.dataset.rm] = null; if (!photos[0] && photos[1]) { photos[0] = photos[1]; photos[1] = null; }
    renderThumbs();
  });

  // ---------- food memory ----------
  function parseHostCsv() {
    const csv = window.FITLOG_HOST_FOOD_LIBRARY_CSV || '';
    return csv.trim().split(/\r?\n/).slice(1).map((line) => {
      const [cat, item, size, kcal, p, f, c, su, fb, portion, estd] = line.split(',');
      return { cat, item: (item || '').replace(/\u00a0/g, ' '), serving: size, portion: portion || '', kcal: num(kcal), p: num(p), f: num(f), c: num(c), su: num(su), fb: num(fb),
        suNA: su === '', fbNA: fb === '', est: (estd || '').split('|').filter(Boolean).map((x) => ({ Sugar: 'su', Fiber: 'fb' }[x])).filter(Boolean) };
    }).filter((e) => e.item);
  }
  const HOST_FOODS = parseHostCsv();
  // Raw foods (2.5.70): one generic row answers many names. Typing an alias shows the row under that name,
  // e.g. "siew pak choy" → "Siew pak choy (leafy greens)"; the AI gets the row as LIBRARY_CONTEXT too.
  const RAW_ALIAS = {
    'Raw leafy greens · USDA avg': ['spinach', 'baby spinach', 'bayam', 'siew pak choy', 'pak choy', 'bok choy', 'nai bai', 'choy sum', 'cai xin', 'kailan', 'kai lan', 'gai lan', 'kangkong', 'water spinach', 'lettuce', 'romaine', 'watercress', 'sweet potato leaves', 'greens'],
    'Raw berries · USDA avg': ['mixed berries', 'blueberry', 'blueberries', 'raspberry', 'raspberries', 'blackberry', 'blackberries', 'strawberry', 'strawberries'],
    'Raw capsicum · USDA avg': ['bell pepper', 'red pepper', 'green pepper', 'yellow pepper', 'peppers'],
    'Raw broccoli · USDA': ['brocolli', 'brocoli'], 'Raw carrot · USDA': ['carrots', 'lobak merah'], 'Raw tomato · USDA': ['tomatoes', 'cherry tomato', 'cherry tomatoes'],
    'Raw cucumber · USDA': ['cucumbers', 'timun', 'japanese cucumber', 'kyuri', 'timun jepun'], 'Raw mushroom · USDA': ['mushrooms', 'button mushroom', 'white mushroom'], 'Raw pumpkin · USDA': ['labu'],
    'Raw potato · USDA': ['potatoes', 'white potato', 'kentang'],
    'Raw sweet potato (orange flesh) · USDA': ['orange sweet potato', 'ubi keledek', 'keledek'],
    'Raw sweet potato (purple flesh) · Japan MEXT': ['purple sweet potato', 'ubi ungu', 'okinawan sweet potato', 'murasaki'],
    'Raw Japanese sweet potato (purple skin · yellow flesh) · Japan MEXT': ['satsumaimo', 'yellow sweet potato'], 'Chia seeds (dried) · USDA': ['chia'], 'Raw banana · USDA': ['bananas', 'pisang'],
    'Raw apple · USDA': ['apples'], 'Raw avocado · USDA': ['avocados', 'avo'], 'Raw egg · USDA': ['eggs', 'telur'],
  };
  const RAW_ROW = (item) => HOST_FOODS.findIndex((e) => e.item === item && /^Raw - /.test(e.cat));
  function rawAliasHits(q) { // typed segment → [{ i, alias }] (one alias per row)
    const t = String(q || '').trim().toLowerCase(); if (t.length < 3) return [];
    return Object.entries(RAW_ALIAS).map(([item, al]) => {
      const whole = al.find((x) => new RegExp(`(^|[^a-z])${x}([^a-z]|$)`).test(t)); const a = whole || al.find((x) => x.startsWith(t));
      return a ? { i: RAW_ROW(item), alias: a, whole: !!whole } : null;
    }).filter((x) => x && x.i >= 0);
  }
  const fmtFood = (e) => `${e.brand ? e.brand + ' ' : ''}${e.item} | ${e.serving || [e.qty, e.unit].filter(Boolean).join(' ') || '1 serving'}${e.portion ? ` (usual portion: ${e.portion})` : ''} | ${Math.round(num(e.kcal))} kcal, P ${r1(e.p)}, F ${r1(e.f)}, C ${r1(e.c)}, Su ${e.suNA ? '?' : r1(e.su) + ((e.est || []).includes('su') ? ' (est)' : '')}, Fb ${e.fbNA ? '?' : r1(e.fb) + ((e.est || []).includes('fb') ? ' (est)' : '')}`;
  // LIBRARY_CONTEXT: only the few saved / default foods whose names match the typed text (none for a
  // photo with no text). Picked foods are chips and never reach the AI, so this only covers foods typed by hand.
  const libWords = (t) => String(t || '').toLowerCase().split(/[^a-z0-9\u0E00-\u0E7F\u4E00-\u9FFF]+/).filter((w) => w.length > 2);
  function foodMemory(text) {
    const words = new Set(libWords(text));
    if (!words.size) return '';
    const hits = [...myFoods.slice().reverse(), ...HOST_FOODS].map((e) => {
      const nw = libWords(`${e.brand || ''} ${e.item}`); const m = nw.filter((w) => words.has(w)).length;
      return { e, m, s: nw.length ? m / nw.length : 0 };
    }).filter((x) => x.m && x.s >= 0.5).sort((a, b) => b.s - a.s || b.m - a.m).map((x) => x.e);
    const low = String(text).toLowerCase();
    Object.entries(RAW_ALIAS).forEach(([item, al]) => { const i = RAW_ROW(item);
      if (i >= 0 && !hits.includes(HOST_FOODS[i]) && al.some((x) => new RegExp(`(^|[^a-z])${x}([^a-z]|$)`).test(low))) hits.unshift(HOST_FOODS[i]); });
    hits.splice(10);
    return (hits.length ? '\n\nLIBRARY_CONTEXT (item | serving | values per that serving; ? = not published, estimate it):\n' + hits.map(fmtFood).join('\n') : '');
  }

  // ---------- Gemini ----------
  // Prompt, model chain and request body live in gemini-prompt.js (shared with the scheduled check).
  const { MODELS, PROMPT_VERSION, buildBody, readAnswer } = window.KCAL_PROMPT;
  // ALREADY_COUNTED (2.5.82): foods picked as chips are logged with exact amounts; the AI must not count them again from the photo.
  const countedBlock = (items) => (items && items.length ? '\n\nALREADY_COUNTED (picked by the user with exact amounts; already logged, do not return them):\n'
    + items.map((it) => `- ${it.item}${num(it.amount) && !/\d\s*(g|ml)\b/i.test(it.item) ? ` ${r1(it.amount)} ${it.unit || 'g'}` : ''}`).join('\n') : '');
  const requestBody = (text, images, legacy, model, think, counted) => buildBody(text, images, foodMemory(text) + countedBlock(counted), legacy, model, think);

  async function callModel(model, body) {
    const token = await user.getIdToken();
    const ctrl = new AbortController(); const timer = setTimeout(() => ctrl.abort(), 25000); // then the next model
    try {
      const res = await fetch('/api/gemini', {
        method: 'POST', signal: ctrl.signal,
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ model, body }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok) { const e = new Error(json?.error?.message || `HTTP ${res.status}`); e.status = res.status; throw e; }
      const parsed = readAnswer(json);
      if (!parsed) { const e = new Error('Unreadable answer'); e.status = 502; throw e; }
      return parsed;
    } finally { clearTimeout(timer); }
  }
  async function estimate(text, images, counted) {
    let lastErr;
    for (const model of MODELS) {
      // HTTP 400 = a config field rejected → the other schema field, then without the thinking setting.
      for (const [legacy, think] of [[false, true], [true, true], [false, false], [true, false]]) {
        try { return { ...(await callModel(model, requestBody(text, images, legacy, model, think, counted))), model }; }
        catch (e) {
          lastErr = e;
          if (e.status === 401) throw e;
          if (e.status === 400) continue;
          break; // next model
        }
      }
    }
    throw lastErr || new Error('No model answered');
  }

  const macroKcal = (o) => 4 * num(o.p) + 4 * num(o.c) - 2 * num(o.fb) + 9 * num(o.f);
  const SWEETENER = /erythritol|allulose|monk ?fruit|stevia|lakanto|sucralose|swerve|xylitol|zero[- ]?(?:kcal|cal(?:orie)?s?) sweetener/i;
  function toEntry(res, text) {
    const items = res.items.map((it) => {
      const o = { item: String(it.item || 'Item'), amount: num(it.amount) || null, unit: it.unit === 'ml' ? 'ml' : (num(it.amount) ? 'g' : null) };
      if (num(it.count) > 0 && o.amount) o.count = r1(it.count);
      KEYS.forEach((k) => { o[k] = k === 'kcal' ? Math.round(num(it[k])) : r1(it[k]); });
      // kcal must agree with the macros (Atwater: 4 P, 4 C − 2 per g fibre, 9 F, 7 alcohol).
      // More than 15% apart → the macros win. 2.5.93: EU / UK / AU / MY labels print carbs WITHOUT fibre
      // (kcal = 4 P + 4 C + 2 Fb + 9 F), so a kcal that fits that is kept (Cirio chickpeas: 229 was "corrected" to 150).
      // 2.5.94: zero-kcal sweeteners (erythritol, allulose, monk fruit, stevia…) are carbs with ~0 kcal: the AI reports their
      // grams as swt and they are left out; a sweetener named in the item is never "corrected" (Lakanto 77 g became ~300 kcal).
      const alc = Math.max(0, num(it.alc)); if (alc) o.alc = r1(alc);
      const swt = Math.min(Math.max(0, num(it.swt)), num(o.c)); if (swt) o.swt = r1(swt);
      const mk = macroKcal(o) + 7 * alc - 4 * swt; const mkNet = mk + 4 * num(o.fb);
      const off = (m) => Math.abs(o.kcal - m) / Math.max(o.kcal, m) > 0.15;
      if (!/^\[lib\]/i.test(o.item) && !SWEETENER.test(o.item) && mk > 20 && off(mk) && off(mkNet)) { o.kcalAI = o.kcal; o.kcal = Math.round(mk); }
      return o;
    });
    const total = {};
    KEYS.forEach((k) => { total[k] = k === 'kcal' ? items.reduce((s, it) => s + it.kcal, 0) : r1(items.reduce((s, it) => s + it[k], 0)); });
    const notes = (Array.isArray(res.notes) ? res.notes : []).map(String).filter(Boolean).slice(0, 3);
    if (items.some((it) => it.kcalAI != null)) notes.push('kcal corrected to match the macros.');
    return {
      id: newId(),
      at: new Date().toISOString(),
      name: String(res.name || items.map((i) => i.item).join(', ')).slice(0, 120),
      input: text, items, total, notes,
      confidence: ['high', 'medium', 'low'].includes(res.confidence) ? res.confidence : 'medium',
      model: res.model, prompt: PROMPT_VERSION,
    };
  }

  // Every new entry goes through here: AI, "again" chips and manual. Logs to the day on screen
  // (so yesterday can be back-filled) and offers Undo.
  function addEntry(entry, key, msg) {
    if (key !== keyOf(new Date())) { const d = new Date(key + 'T12:00:00'); entry.at = d.toISOString(); }
    (log[key] = log[key] || []).push(entry);
    save('log'); renderAll();
    toast(msg, 5000, { label: 'Undo', fn: () => {
      log[key] = (log[key] || []).filter((x) => x !== entry); save('log'); renderAll();
    } });
  }
  const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

  // ---------- log again: last distinct meals, one tap, no AI call ----------
  function recentMeals(max = 10) {
    const all = Object.values(log).flat().filter((e) => e && e.name && e.total)
      .sort((a, b) => String(b.at).localeCompare(String(a.at)));
    const seen = new Set(); const out = [];
    for (const e of all) { const k = e.name.trim().toLowerCase(); if (!seen.has(k)) { seen.add(k); out.push(e); } if (out.length >= max) break; }
    return out;
  }
  function renderAgain() {
    const list = user ? recentMeals() : [];
    $('#againWrap').hidden = !list.length;
    $('#again').innerHTML = list.length ? list.map((e, i) =>
      `<button class="chip" type="button" data-i="${i}">${esc(e.name.length > 28 ? e.name.slice(0, 27) + '…' : e.name)} <b>${Math.round(num(e.total.kcal))}</b></button>`).join('') : '';
  }
  $('#again').addEventListener('click', (ev) => {
    const b = ev.target.closest('.chip'); if (!b) return;
    const src = recentMeals()[+b.dataset.i]; if (!src) return;
    toBasket(mealChip(src));
  });
  const mealChip = (m) => ({ name: m.name, label: '', items: JSON.parse(JSON.stringify(m.items || [])), total: { ...m.total }, est: m.est, na: m.na });
  $('#basket').addEventListener('click', (e) => { const b = e.target.closest('[data-bk]'); if (!b) return; basket.splice(+b.dataset.bk, 1); renderBasket(); });
  $('#mealText').addEventListener('input', updateAddBtn);

  // Analyse: the sheet closes at once and the meal shows as "Analysing…" in the list.
  $('#logBtn').addEventListener('click', () => {
    if (!user) { toast('Sign in first'); signIn(); return; }
    renderAgain(); refreshTiles(); $('#suggest').hidden = true; $('#logSheet').hidden = false;
    if (recipes === null && recipesOn()) loadRecipes().then(refreshTiles, () => {}); // the count on the My recipes tile
  });
  // 2.5.96: three equal tiles under the photo buttons: ⭐ My foods · 📒 My recipes · 🍽 Restaurants
  function refreshTiles() {
    try {
      const n = myFoods.length; $('#foodsBtnN').textContent = n ? `${n} saved` : 'save once';
      $('#recBtnN').textContent = Array.isArray(recipes) ? `${recipes.length} saved` : 'home cooking';
      $('#restBtnN').textContent = `${RESTAURANTS.length} menus`;
    } catch { /* start-up: lists not set up yet */ }
  }
  $('#foodsBtn').addEventListener('click', () => { $('#mealText').blur(); openFoods(); });
  $('#addBtn').addEventListener('click', async () => {
    if (pending) { toast('Still analysing…'); return; }
    if (!user) { toast('Sign in first'); signIn(); return; }
    const text = typedText();
    const images = photos.filter(Boolean);
    const key = dayKey(); // log to the day on screen (so yesterday can be back-filled)
    if (!images.length && !text) {
      if (!basket.length) { toast('Add a photo or text'); return; }
      const entry = withBasket(null); clearDraft(); closeSheets(); // saved numbers only → no AI
      addEntry(entry, key, `${entry.name} · ${entry.total.kcal} kcal`); return;
    }
    const draft = { text, photos: photos.slice(), basket: basket.slice() };
    pending = { key, label: [...basket.map((b) => b.name), text || (images.length > 1 ? '2 photos' : 'Photo')].join(' + ') };
    clearDraft(); closeSheets(); renderLog();
    try {
      basket = draft.basket; const entry = withBasket(toEntry(await estimate(text, images, draft.basket.flatMap((x) => x.items || [])), text)); basket = [];
      pending = null;
      addEntry(entry, key, `${entry.name} · ${entry.total.kcal} kcal`);
    } catch (e) {
      pending = null; renderLog();
      console.error('[kcal] estimate failed', e);
      // Put the draft back so nothing has to be retaken.
      photos[0] = draft.photos[0]; photos[1] = draft.photos[1]; $('#mealText').value = draft.text; basket = draft.basket; renderThumbs(); renderBasket();
      const s = e.status;
      toast(s === 429 ? 'Busy — try again'
        : s === 401 ? 'Please sign in again'
        : e.name === 'AbortError' ? 'Timed out — try again'
        : 'Could not analyse', 9000, { label: 'Retry', fn: () => { $('#logSheet').hidden = false; } });
    }
  });

  // ---------- entry sheet: edits save on close (✕); a new manual meal has one "Add meal" ----------
  const EF = { kcal: '#eKcal', p: '#eP', f: '#eF', c: '#eC', su: '#eSu', fb: '#eFb' };
  let editing = null; let editingKey = null;
  let creating = false;
  function openManual(name = '') {
    if (!user) { toast('Sign in first'); return; }
    closeSheets();
    creating = true;
    editing = { id: newId(), name, input: '', items: [], notes: [], total: { kcal: 0, p: 0, f: 0, c: 0, su: 0, fb: 0 }, confidence: 'high', model: 'manual' };
    $('#eName').value = name; $('#eNums').hidden = false;
    Object.values(EF).forEach((s) => { $(s).value = ''; });
    formBase = null;
    $('#entryAdd').hidden = false;
    $('#entryTitle').textContent = 'New meal';
    $('#entrySheet').hidden = false;
    setTimeout(() => (name ? $('#eKcal') : $('#eName')).focus(), 50);
  }
  $('#manualBtn').addEventListener('click', () => openManual($('#mealText').value.trim()));
  function openEntry(id) {
    const fm = findMeal(id); if (!fm) return;
    document.querySelectorAll('.sheet-bg').forEach((x) => { x.hidden = true; });
    editing = fm.e; editingKey = fm.k;
    creating = false;
    $('#entryAdd').hidden = true;
    $('#entryTitle').textContent = 'Meal';
    $('#eName').value = editing.name; $('#eNums').hidden = !!(editing.items || []).length;
    Object.entries(EF).forEach(([k, s]) => { $(s).value = editing.total?.[k] ?? 0; });
    captureForm();
    $('#entrySheet').hidden = false;
  }
  // Edit sheet keeps kcal and macros in step: change P/F/C/fibre → kcal recalculates (any alcohol
  // kcal of the original is kept as an offset); change kcal → all macros scale by the same factor.
  let formBase = null; // { kcal, p, f, c, su, fb, extra } as the sheet opened
  function captureForm() {
    const b = {}; Object.entries(EF).forEach(([k, s]) => { b[k] = num($(s).value); });
    b.extra = Math.max(0, b.kcal - macroKcal(b)); formBase = b;
  }
  ['p', 'f', 'c', 'fb'].forEach((k) => $(EF[k]).addEventListener('input', () => {
    if (!formBase) captureForm();
    const v = {}; ['p', 'f', 'c', 'fb'].forEach((x) => { v[x] = num($(EF[x]).value); });
    $(EF.kcal).value = Math.round(macroKcal(v) + formBase.extra);
    captureForm();
  }));
  $(EF.kcal).addEventListener('input', () => {
    if (!formBase || !formBase.kcal) { captureForm(); return; }
    const f = num($(EF.kcal).value) / formBase.kcal;
    ['p', 'f', 'c', 'su', 'fb'].forEach((x) => { $(EF[x]).value = r1(formBase[x] * f); });
  });
  $(EF.kcal).addEventListener('change', captureForm);
  const readEntryForm = () => {
    const total = {};
    Object.entries(EF).forEach(([k, s]) => { total[k] = k === 'kcal' ? Math.round(num($(s).value)) : r1($(s).value); });
    return { name: $('#eName').value.trim(), total };
  };
  // Existing meal: whatever is in the form when the sheet closes is kept (only if something changed).
  function closeEntry() {
    if (editing && !creating) {
      const f = readEntryForm();
      const changed = (f.name && f.name !== editing.name) || KEYS.some((k) => f.total[k] !== num(editing.total?.[k]));
      if (changed) { editing.name = f.name || editing.name; editing.total = f.total; editing.edited = true; save('log'); }
    }
    closeSheets(); renderAll(); maybeBack();
  }
  $('#entryClose').addEventListener('click', closeEntry);
  $('#entrySheet').addEventListener('click', (e) => { if (e.target.id === 'entrySheet') closeEntry(); });
  $('#entryAdd').addEventListener('click', () => {
    if (!editing) return;
    const f = readEntryForm();
    if (!f.total.kcal) { toast('Enter kcal first'); $('#eKcal').focus(); return; }
    const entry = editing; entry.name = f.name || 'Meal'; entry.total = f.total; entry.at = new Date().toISOString();
    if (entry.name === $('#mealText').value.trim()) clearDraft();
    closeSheets(); addEntry(entry, dayKey(), `${entry.name} · ${entry.total.kcal} kcal`);
  });

  // ---------- last 7 days preview (the whole card opens Trends) ----------
  function renderWeek() {
    const t = currentTarget(); const days = [];
    for (let i = 6; i >= 0; i--) { const d = dayDate(); d.setDate(d.getDate() - i); days.push({ d, off: dayOffset - i, kcal: Math.round(dayTotals(keyOf(d)).kcal) }); }
    const max = Math.max(t ? t.kcal * 1.2 : 0, ...days.map((x) => x.kcal), 1);
    const logged = days.filter((x) => x.kcal > 0);
    const avg = logged.length ? Math.round(logged.reduce((s, x) => s + x.kcal, 0) / logged.length) : 0;
    $('#week').innerHTML = `<div class="wtitle">Last 7 days<span>Trends ›</span></div><div class="bars">${days.map((x) => `
      <span class="wd${x.off === dayOffset ? ' on' : ''}${(targetOn(keyOf(x.d))?.kcal || Infinity) < x.kcal ? ' over' : ''}">
        <span class="v">${x.kcal ? (x.kcal >= 1000 ? (x.kcal / 1000).toFixed(1) + 'k' : x.kcal) : ''}</span>
        <span class="col"><span style="height:${(x.kcal / max) * 100}%"></span>${t ? `<i style="bottom:${(t.kcal / max) * 100}%"></i>` : ''}</span>
        <span class="dn">${x.d.toLocaleDateString(undefined, { weekday: 'narrow' })}</span></span>`).join('')}</div>
      <div class="muted small wsum">${logged.length ? `Avg ${avg.toLocaleString()} kcal` : ''}</div>`;
  }
  $('#week').addEventListener('click', () => openTrends('kcal'));

  // ---------- date helpers ----------
  const offsetOf = (key) => { const a = new Date(key + 'T12:00:00'); const b = new Date(); b.setHours(12, 0, 0, 0); return Math.round((a - b) / 864e5); };
  const kcalOf = (key) => Math.round(dayTotals(key).kcal);
  const moveOf = (key) => Math.round((moves[key] || []).reduce((t, m) => t + num(m.kcal), 0));
  const fmtDay = (key, o = { weekday: 'short', day: 'numeric', month: 'short' }) => new Date(key + 'T12:00:00').toLocaleDateString(undefined, o);

  // ---------- calendar (tap the date pill) ----------
  let calMonth = null; // Date at the 1st of the shown month
  function openCal() { const d = dayDate(); calMonth = new Date(d.getFullYear(), d.getMonth(), 1); renderCal(); closeSheets(); $('#calSheet').hidden = false; }
  function renderCal() {
    const now = new Date(); const todayKey = keyOf(now); const sel = dayKey();
    $('#calMonth').textContent = calMonth.toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
    $('#calNext').disabled = calMonth.getFullYear() === now.getFullYear() && calMonth.getMonth() === now.getMonth();
    const first = new Date(calMonth); const lead = first.getDay();
    $('#calWk').innerHTML = ['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((w) => `<span>${w}</span>`).join('');
    const days = new Date(calMonth.getFullYear(), calMonth.getMonth() + 1, 0).getDate();
    let html = '<span></span>'.repeat(lead);
    for (let n = 1; n <= days; n++) {
      const key = keyOf(new Date(calMonth.getFullYear(), calMonth.getMonth(), n, 12));
      const k = kcalOf(key); const fut = key > todayKey;
      const tk = targetOn(key); const cls = ['cd', k ? 'has' : '', tk && k > tk.kcal ? 'over' : '', key === todayKey ? 'today' : '', key === sel ? 'sel' : ''].join(' ');
      html += `<button type="button" class="${cls}" data-k="${key}"${fut ? ' disabled' : ''}>${n}<i></i></button>`;
    }
    $('#calGrid').innerHTML = html;
  }
  $('#dayTitle').addEventListener('click', openCal);
  $('#calPrev').addEventListener('click', () => { calMonth.setMonth(calMonth.getMonth() - 1); renderCal(); });
  $('#calNext').addEventListener('click', () => { calMonth.setMonth(calMonth.getMonth() + 1); renderCal(); });
  $('#calGrid').addEventListener('click', (e) => { const b = e.target.closest('[data-k]'); if (!b || b.disabled) return; dayOffset = offsetOf(b.dataset.k); closeSheets(); renderAll(); });
  $('#calToday').addEventListener('click', () => { dayOffset = 0; closeSheets(); renderAll(); });

  // ---------- all meals (history by day) ----------
  let histDays = 14;
  function renderHist() {
    const keys = Object.keys(log).filter((k) => (log[k] || []).length).sort().reverse();
    const shown = keys.slice(0, histDays);
    $('#histMore').hidden = keys.length <= histDays;
    const todayKey = keyOf(new Date());
    $('#histList').innerHTML = shown.length ? shown.map((k) => {
      const list = log[k].slice().sort((a, b) => String(b.at).localeCompare(String(a.at)));
      const name = k === todayKey ? 'Today' : offsetOf(k) === -1 ? 'Yesterday' : fmtDay(k, { weekday: 'long', day: 'numeric', month: 'short' });
      return `<div class="hday"><div class="hhead">${name}<span>${kcalOf(k).toLocaleString()} kcal</span></div>
        <div class="card list">${list.map(mealRow).join('')}</div></div>`;
    }).join('') : '<p class="muted empty">No meals yet</p>';
  }
  function openHist() { histDays = 14; renderHist(); closeSheets(); $('#histSheet').hidden = false; }
  $('#allMeals').addEventListener('click', openHist);
  $('#histMore').addEventListener('click', () => { histDays += 14; renderHist(); });
  bindMealList($('#histList'), true);

  // ---------- trends: one metric at a time, week / month / year ----------
  const TR = {
    kcal: { label: 'kcal', color: '#0a9c97', day: kcalOf, goal: () => targetOn(keyOf(new Date()))?.kcal || null, agg: 'avg', fmt: (v) => Math.round(v).toLocaleString() },
    water: { label: 'ml', color: '#2a86d1', day: (k) => water[k] || 0, goal: () => waterGoal(), agg: 'avg', fmt: (v) => Math.round(v).toLocaleString() },
    move: { label: 'kcal burned', color: '#7a5af0', day: moveOf, goal: () => null, agg: 'sum', fmt: (v) => Math.round(v).toLocaleString() },
    weight: { label: 'kg', color: '#10201f', day: (k) => num(weights[k]) || 0, goal: () => num(profile.goalWeight) || null, agg: 'avg', fmt: (v) => r1(v).toFixed(1), line: true },
  };
  let trM = 'kcal'; let trR = 'week'; let trPts = [];
  function openTrends(m) { trM = m || trM; renderTrends(); closeSheets(); $('#trendSheet').hidden = false; }
  function trendPoints() {
    const def = TR[trM]; const now = new Date(); now.setHours(12, 0, 0, 0); const pts = [];
    if (trR === 'year') {
      for (let i = 11; i >= 0; i--) {
        const m0 = new Date(now.getFullYear(), now.getMonth() - i, 1, 12); const n = new Date(m0.getFullYear(), m0.getMonth() + 1, 0).getDate();
        const vals = []; for (let d = 1; d <= n; d++) { const v = def.day(keyOf(new Date(m0.getFullYear(), m0.getMonth(), d, 12))); if (v) vals.push(v); }
        const v = vals.length ? (def.agg === 'sum' ? vals.reduce((a, b) => a + b, 0) : vals.reduce((a, b) => a + b, 0) / vals.length) : 0;
        pts.push({ v, x: m0.toLocaleDateString(undefined, { month: 'narrow' }), title: m0.toLocaleDateString(undefined, { month: 'long', year: 'numeric' }) + (def.agg === 'sum' ? ' total' : ' · daily avg'), n: vals.length });
      }
    } else {
      const N = trR === 'week' ? 7 : 30;
      for (let i = N - 1; i >= 0; i--) {
        const d = new Date(now); d.setDate(d.getDate() - i); const k = keyOf(d);
        pts.push({ v: def.day(k), x: trR === 'week' ? d.toLocaleDateString(undefined, { weekday: 'narrow' }) : ((N - 1 - i) % 5 === 0 ? String(d.getDate()) : ''), title: fmtDay(k), key: k });
      }
    }
    return pts;
  }
  function renderTrends() {
    const def = TR[trM];
    document.querySelectorAll('#trMetric button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.t === trM)));
    document.querySelectorAll('#trRange button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.r === trR)));
    trPts = trendPoints(); const goal = trR === 'year' && def.agg === 'sum' ? null : def.goal();
    const W = 340, H = 190, L = 4, R = 4, T = 14, B = 22, ih = H - T - B, iw = W - L - R;
    const vals = trPts.map((p) => p.v).filter((v) => v);
    let lo = 0, hi = Math.max(goal || 0, ...vals, 1) * 1.12;
    if (def.line && vals.length) { lo = Math.min(...vals, goal || Infinity) - 1; hi = Math.max(...vals, goal || -Infinity) + 1; }
    const y = (v) => T + ih - ((v - lo) / (hi - lo)) * ih;
    const slot = iw / trPts.length; const bw = Math.max(3, slot - 2);
    let g = `<line x1="${L}" x2="${W - R}" y1="${T + ih}" y2="${T + ih}" stroke="#E3EAE9"/>`;
    if (def.line) {
      const pp = trPts.map((p, i) => p.v ? [L + slot * i + slot / 2, y(p.v)] : null).filter(Boolean);
      if (pp.length > 1) g += `<polyline points="${pp.map((q) => q.join(',')).join(' ')}" fill="none" stroke="${def.color}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>`;
      pp.forEach((q) => { g += `<circle cx="${q[0]}" cy="${q[1]}" r="4" fill="${def.color}" stroke="#fff" stroke-width="2"/>`; });
    } else {
      trPts.forEach((p, i) => {
        if (!p.v) return; const x = L + slot * i + (slot - bw) / 2; const top = y(p.v); const h = T + ih - top; const r = Math.min(4, bw / 2, h);
        const pg = p.key ? targetOn(p.key)?.kcal : goal; const over = trM === 'kcal' && pg && p.v > pg;
        g += `<path d="M${x},${T + ih}V${top + r}Q${x},${top} ${x + r},${top}H${x + bw - r}Q${x + bw},${top} ${x + bw},${top + r}V${T + ih}Z" fill="${over ? '#E5484D' : def.color}"/>`;
      });
    }
    if (goal) g += `<line x1="${L}" x2="${W - R}" y1="${y(goal)}" y2="${y(goal)}" stroke="#6B7C7A" stroke-dasharray="4 4" stroke-width="1"/><text class="gl" x="${W - R}" y="${y(goal) - 5}" text-anchor="end">${trM === 'weight' ? 'Goal ' : ''}${def.fmt(goal)}</text>`;
    trPts.forEach((p, i) => { if (p.x) g += `<text x="${L + slot * i + slot / 2}" y="${H - 6}" text-anchor="middle">${p.x}</text>`; });
    trPts.forEach((p, i) => { g += `<rect class="hit" x="${L + slot * i}" y="0" width="${slot}" height="${H}" data-i="${i}"/>`; });
    $('#trChart').innerHTML = g;
    // headline + stats
    const n = vals.length; const sum = vals.reduce((a, b) => a + b, 0);
    if (trM === 'weight') {
      const first = vals[0], last = vals[n - 1];
      $('#trSel').innerHTML = n ? `<b>${def.fmt(last)}</b> kg now` : 'No weight logged';
      $('#trStats').innerHTML = `<div><b>${n ? def.fmt(first) : '—'}</b>Start</div><div><b>${n ? (last - first > 0 ? '+' : '') + r1(last - first) : '—'}</b>Change kg</div><div><b>${goal ? def.fmt(goal) : '—'}</b>Goal</div>`;
    } else {
      const avg = n ? sum / n : 0;
      $('#trSel').innerHTML = n ? `<b>${def.fmt(avg)}</b> ${def.label} · avg/${trR === 'year' && def.agg === 'sum' ? 'month' : 'day'}` : 'Nothing logged';
      const third = trM === 'kcal' && goal ? [`${trPts.filter((p) => p.v && p.v <= (p.key ? targetOn(p.key)?.kcal || goal : goal)).length}/${n}`, trR === 'year' ? 'Months on goal' : 'Days on goal'] : trM === 'water' && goal ? [`${trPts.filter((p) => p.v >= goal).length}/${n}`, trR === 'year' ? 'Months on target' : 'Days on target'] : [def.fmt(Math.max(0, ...vals)), 'Best'];
      $('#trStats').innerHTML = `<div><b>${def.fmt(avg)}</b>Average</div><div><b>${n}</b>${trR === 'year' ? 'Months' : 'Days'} logged</div><div><b>${third[0]}</b>${third[1]}</div>`;
    }
  }
  $('#trMetric').addEventListener('click', (e) => { const b = e.target.closest('[data-t]'); if (b) { trM = b.dataset.t; renderTrends(); } });
  $('#trRange').addEventListener('click', (e) => { const b = e.target.closest('[data-r]'); if (b) { trR = b.dataset.r; renderTrends(); } });
  $('#trChart').addEventListener('click', (e) => {
    const h = e.target.closest('[data-i]'); if (!h) return; const p = trPts[+h.dataset.i]; const def = TR[trM];
    $('#trSel').innerHTML = `${esc(p.title)} · <b>${p.v ? def.fmt(p.v) : '—'}</b> ${p.v ? def.label : ''}`;
  });

  // ---------- weight: one number per day; the latest also becomes the profile weight ----------
  function renderWeight() {
    const keys = Object.keys(weights).filter((k) => num(weights[k]) > 0).sort();
    const today = weights[dayKey()];
    if (document.activeElement !== $('#wInput')) $('#wInput').value = today ?? '';
    $('#wInput').placeholder = keys.length ? String(num(weights[keys[keys.length - 1]])) : (profile.weight || '--');
    const latestKey = keys[keys.length - 1];
    let stat = '';
    if (latestKey) {
      const latest = num(weights[latestKey]);
      const ref = new Date(latestKey + 'T12:00:00'); ref.setDate(ref.getDate() - 7);
      const older = keys.filter((k) => k <= keyOf(ref)).pop() || keys[0];
      const diff = r1(latest - num(weights[older]));
      stat = `${older !== latestKey ? `<span class="${diff > 0 ? 'up' : 'down'}">${diff > 0 ? '+' : ''}${diff} kg</span><span class="muted">since ${new Date(older + 'T12:00:00').toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}</span>` : ''}`;
    }
    const goalW = num(profile.goalWeight);
    if (latestKey && goalW > 0) {
      const latest = num(weights[latestKey]); const start = num(weights[keys[0]]);
      const left = r1(latest - goalW);
      const done = start !== goalW ? Math.max(0, Math.min(1, (start - latest) / (start - goalW))) : 1;
      stat += `<span class="goalw">${Math.abs(left) < 0.05 ? 'Goal reached 🎉' : left > 0 ? `${left} kg to go · goal ${goalW}` : `${-left} kg under goal ${goalW}`}</span>`;
      $('#wGoal').hidden = false; $('#wGoal').firstElementChild.style.width = (done * 100) + '%';
    } else $('#wGoal').hidden = true;
    if (latestKey) {
      const latest = num(weights[latestKey]); const gw = num(profile.goalWeight);
      $('#weightTxt').textContent = num(today) > 0 ? `${num(today)} kg` : 'No log yet'; // this day only (2.5.95)
    } else $('#weightTxt').textContent = 'No log yet';
    $('#wStat').innerHTML = stat || `<span class="muted">${goalW > 0 ? `Goal ${goalW} kg — log today's weight.` : 'Log your weight to see the trend.'}</span>`;
    const pts = keys.slice(-30).map((k) => num(weights[k]));
    if (pts.length > 1) {
      const lo = Math.min(...pts), hi = Math.max(...pts), span = Math.max(hi - lo, 0.5);
      const xy = pts.map((v, i) => `${(i / (pts.length - 1)) * 296 + 2},${56 - ((v - lo) / span) * 52}`);
      $('#wSpark').innerHTML = `<polyline points="${xy.join(' ')}" fill="none" stroke="var(--accent)" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round" vector-effect="non-scaling-stroke"/>`;
      $('#wSpark').style.display = '';
    } else { $('#wSpark').innerHTML = ''; $('#wSpark').style.display = 'none'; }
  }
  // Weight sheet: − / + steppers or type; every change saves itself (debounced). No Save button.
  let wTimer = null;
  const latestWeight = () => { const k = Object.keys(weights).filter((x) => num(weights[x]) > 0).sort().pop(); return k ? num(weights[k]) : num(profile.weight); };
  function setWeight(kg) {
    if (!user) { toast('Sign in first'); return; }
    kg = r1(kg);
    if (!(kg >= 25 && kg <= 300)) return;
    weights[dayKey()] = kg;
    const latestKey = Object.keys(weights).sort().pop();
    if (latestKey === dayKey() && String(profile.weight) !== String(kg)) profile.weight = String(kg);
    clearTimeout(wTimer); wTimer = setTimeout(() => { save('weight'); save('profile'); }, 500);
    renderAll();
  }
  function setGoalWeight(kg) {
    kg = r1(kg); profile.goalWeight = kg > 0 ? String(kg) : '';
    clearTimeout(wTimer); wTimer = setTimeout(() => save('profile'), 500);
    renderAll();
  }
  $('#weightRow').addEventListener('click', () => {
    renderWeight(); $('#wGoalInput').value = profile.goalWeight || '';
    $('#wDayLbl').textContent = dayOffset === 0 ? 'Today' : dayDate().toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'short' });
    $('#weightSheet').hidden = false;
  });
  document.querySelectorAll('#weightSheet [data-w]').forEach((b) => b.addEventListener('click', () => {
    const cur = num($('#wInput').value) || latestWeight() || 60;
    const next = r1(cur + Number(b.dataset.w)); $('#wInput').value = next; setWeight(next);
  }));
  $('#wInput').addEventListener('input', () => { const v = num($('#wInput').value); if (v >= 25) setWeight(v); });
  document.querySelectorAll('#weightSheet [data-g]').forEach((b) => b.addEventListener('click', () => {
    const cur = num($('#wGoalInput').value) || Math.round(latestWeight() || 60);
    const next = r1(cur + Number(b.dataset.g)); $('#wGoalInput').value = next; setGoalWeight(next);
  }));
  $('#wGoalInput').addEventListener('input', () => setGoalWeight(num($('#wGoalInput').value)));

  // ---------- exercise: name + minutes and/or kcal; kcal estimated from minutes when left blank ----------
  const METS = [[/run|jog/, 9], [/hiit|circuit|crossfit/, 8], [/swim/, 7], [/cycl|bike|spin/, 7], [/badminton|tennis|football|basketball/, 6.5],
    [/gym|weight|lift|strength/, 5], [/hike/, 6], [/walk/, 3.5], [/yoga|pilates|stretch/, 3]];
  const estimateKcal = (name, min) => {
    const met = (METS.find(([re]) => re.test(String(name).toLowerCase())) || [null, 5])[1];
    return Math.round(met * 3.5 * (num(profile.weight) || 60) / 200 * min);
  };
  function renderMoves() {
    const list = (moves[dayKey()] || []).slice().sort((a, b) => String(b.at).localeCompare(String(a.at)));
    const total = list.reduce((t, m) => t + num(m.kcal), 0);
    $('#moveList').innerHTML = list.length ? list.map((m) => `<button class="entry" type="button" data-mid="${esc(m.id)}">
      <span class="nm">${esc(m.name)}</span><span class="kc">${Math.round(num(m.kcal))} <small>kcal</small></span>
      <span class="mc">${m.min ? m.min + ' min' : ''}</span></button>`).join('') : '<p class="muted empty">No exercise yet</p>';
  }
  function recentMoves() {
    const seen = new Set(); const out = [];
    Object.values(moves).flat().sort((a, b) => String(b.at).localeCompare(String(a.at))).forEach((m) => {
      const k = m.name.toLowerCase(); if (!seen.has(k) && out.length < 6) { seen.add(k); out.push(m); }
    });
    return out;
  }
  $('#moveBtn').addEventListener('click', () => {
    if (!user) { toast('Sign in first'); signIn(); return; }
    $('#mName').value = ''; $('#mMin').value = ''; $('#mKcal').value = '';
    const r = recentMoves();
    $('#movePresets').innerHTML = r.map((m, i) => `<button class="chip" type="button" data-i="${i}">${esc(m.name)}${m.min ? ' · ' + m.min + ' min' : ''}</button>`).join('');
    $('#moveSheet').hidden = false;
  });
  $('#movePresets').addEventListener('click', (e) => {
    const b = e.target.closest('.chip'); if (!b) return;
    const m = recentMoves()[+b.dataset.i]; if (!m) return;
    $('#mName').value = m.name; $('#mMin').value = m.min || ''; $('#mKcal').value = m.kcal || '';
  });
  $('#mMin').addEventListener('input', () => { if (!$('#mKcal').dataset.typed && num($('#mMin').value) > 0) $('#mKcal').placeholder = '≈ ' + estimateKcal($('#mName').value, num($('#mMin').value)); });
  $('#mKcal').addEventListener('input', () => { $('#mKcal').dataset.typed = $('#mKcal').value ? '1' : ''; });
  $('#moveAdd').addEventListener('click', () => {
    const name = $('#mName').value.trim() || 'Exercise'; const min = Math.round(num($('#mMin').value));
    const kcal = Math.round(num($('#mKcal').value)) || (min ? estimateKcal(name, min) : 0);
    if (!kcal) { toast('Enter minutes or kcal'); return; }
    const m = { id: newId(), at: new Date().toISOString(), name, min: min || null, kcal };
    const key = dayKey();
    (moves[key] = moves[key] || []).push(m); save('move');
    closeSheets(); renderMoves(); renderTarget();
    toast(`${name} · ${kcal} kcal`, 5000, { label: 'Undo', fn: () => { moves[key] = (moves[key] || []).filter((x) => x !== m); save('move'); renderMoves(); renderTarget(); } });
  });
  $('#moveList').addEventListener('click', (e) => {
    const b = e.target.closest('[data-mid]'); if (!b) return;
    const m = (moves[dayKey()] || []).find((x) => x.id === b.dataset.mid); if (!m || !confirm(`Delete “${m.name}”?`)) return;
    moves[dayKey()] = moves[dayKey()].filter((x) => x !== m); save('move'); renderMoves(); renderTarget();
  });

  // ---------- saved foods: one standard basis each — per 100 g|ml, or per serving (size g|ml) ----------
  const V = (o) => { const v = {}; KEYS.forEach((k) => { v[k] = num(o[k]); }); return v; };
  const scale = (v, f, raw) => { const o = {}; KEYS.forEach((k) => { o[k] = raw ? v[k] * f : (k === 'kcal' ? Math.round(v[k] * f) : r1(v[k] * f)); }); return o; };
  const cleanName = (t) => String(t || '').replace(/^\[lib\]\s*/i, '').replace(/\s*\((?:[^)]*\d+(?:\.\d+)?\s*(?:g|ml)[^)]*)\)/ig, '').replace(/\s+\d+(?:\.\d+)?\s*(?:g|ml)\b.*$/i, '').trim() || String(t || 'Food');
  const amountOf = (it) => {
    if (num(it.amount) > 0) return { amt: num(it.amount), unit: it.unit === 'ml' ? 'ml' : 'g' };
    const m = String(it.item || '').match(/(\d+(?:\.\d+)?)\s*(g|ml)\b/i);
    return m ? { amt: +m[1], unit: m[2].toLowerCase() } : { amt: null, unit: 'g' };
  };
  // Any library entry (v2 custom food, default library row, or one saved here) → one shape:
  //   perG = values per 1 g|ml (when the weight is known), perP = values per 1 portion,
  //   pName / pW = the natural logging unit ("slice", 30) — from the row's Portion, or its Size.
  const SING = { pcs: 'piece', pc: 'piece', pieces: 'piece', serv: 'serving', servings: 'serving', slices: 'slice', biscuits: 'biscuit', cookies: 'cookie', scoops: 'scoop', sachets: 'sachet', packs: 'pack', cans: 'can', bottles: 'bottle', glasses: 'glass', cups: 'cup', bags: 'bag' };
  const PLUR = { piece: 'pieces', serving: 'servings', slice: 'slices', biscuit: 'biscuits', cookie: 'cookies', scoop: 'scoops', sachet: 'sachets', pack: 'packs', can: 'cans', bottle: 'bottles', glass: 'glasses', cup: 'cups', bag: 'bags', tbsp: 'tbsp', tomato: 'tomatoes', potato: 'potatoes' };
  function parseSize(str) { // "100g" · "1 can (250ml)" · "3 pcs" · "1 sachet (2 pcs)" · "1 serv (28g)"
    const t = String(str || '').trim(); const o = {};
    let m = t.match(/^(\d+(?:\.\d+)?)\s*(g|ml)$/i); if (m) return { w: +m[1], unit: m[2].toLowerCase() };
    m = t.match(/\((\d+(?:\.\d+)?)\s*(g|ml)\)/i); if (m) { o.w = +m[1]; o.unit = m[2].toLowerCase(); }
    m = t.match(/^(\d+(?:\.\d+)?)\s*([A-Za-z]+)/);
    if (m && !/^(g|ml)$/i.test(m[2])) { o.count = +m[1]; const n = m[2].toLowerCase(); o.name = SING[n] || n; }
    return o;
  }
  function normFood(e, i) {
    const v = V(e);
    const base = { id: e.id || 'host-' + i, name: e.item, mine: !!e.id && !String(e.id).startsWith('seed-') };
    let sz, por;
    if (e.basis === '100') { sz = { w: 100, unit: e.unit === 'ml' ? 'ml' : 'g' }; por = num(e.servingSize) ? { name: 'serving', w: num(e.servingSize) } : {}; }
    else if (e.basis === 'serving') { sz = { count: 1, name: 'serving', w: num(e.servingSize) || undefined, unit: e.unit === 'ml' ? 'ml' : 'g' }; por = {}; }
    else { sz = parseSize(e.serving || [e.qty, e.unit].filter(Boolean).join(' ')); por = parseSize(e.portion); }
    const unit = sz.unit || por.unit || 'g';
    const perG = sz.w ? scale(v, 1 / sz.w, true) : null;
    let pName = por.name || sz.name || null; let pW = por.w || (sz.name && sz.w && sz.count ? sz.w / sz.count : null);
    let perP = null;
    if (pName && sz.name === pName && sz.count) perP = scale(v, 1 / sz.count, true);
    else if (pName && perG && pW) perP = scale(perG, pW, true);
    else if (pName && sz.count && !sz.w && !por.w) perP = scale(v, 1 / sz.count, true); // "1 serv" ≙ "1 scoop", "3 pcs" ≙ "1 cookie" ×3
    if (!perP) { pName = null; pW = null; }
    const label = pName ? `1 ${pName}${pW ? ` (${r1(pW)} ${unit})` : ''}` : `100 ${unit}`;
    const labelKcal = Math.round(pName ? perP.kcal : (perG ? perG.kcal * 100 : v.kcal));
    return { ...base, unit, perG, perP, pName, pW, label, labelKcal, v };
  }
  const basisLabel = (f) => f.label;

  // Save sheet
  let sf = null; // { cands, i, basis }
  function openSave(entry, pick = 0) {
    const items = entry.items || [];
    const amts = items.map(amountOf);
    const sameUnit = amts.length && amts.every((a) => a.amt && a.unit === amts[0].unit);
    const whole = { label: 'Whole meal', name: cleanName(entry.name), v: V(entry.total || {}),
      amt: sameUnit ? amts.reduce((t, a) => t + a.amt, 0) : null, unit: sameUnit ? amts[0].unit : 'g' };
    const cands = [whole];
    if (items.length > 1) items.forEach((it, k) => cands.push({ label: cleanName(it.item), name: cleanName(it.item), v: V(it), amt: amts[k].amt, unit: amts[k].unit }));
    sf = { cands, i: 0, basis: null, repOn: true };
    $('#sfPick').innerHTML = cands.length > 1 ? cands.map((c, k) => `<button class="chip" type="button" data-k="${k}">${esc(c.label)}</button>`).join('') : '';
    pickCand(Math.min(pick, cands.length - 1)); closeSheets(); $('#foodSheet').hidden = false;
  }
  function pickCand(k) {
    sf.i = k; const c = sf.cands[k];
    sf.basis = c.amt ? '100' : 'serving';
    $('#sfName').value = c.name; $('#sfSize').value = c.amt || '';
    renderSave(); renderSim();
  }
  function renderSave() {
    const c = sf.cands[sf.i];
    document.querySelectorAll('#sfPick .chip').forEach((b) => b.setAttribute('aria-pressed', String(+b.dataset.k === sf.i)));
    $('#sf100').textContent = `Per 100 ${c.unit}`; $('#sf100').disabled = !c.amt;
    document.querySelectorAll('#sfBasis button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.b === sf.basis)));
    $('#sfSizeRow').hidden = sf.basis !== 'serving'; $('#sfSizeUnit').textContent = c.unit;
    const size = num($('#sfSize').value);
    const per = sf.basis === '100' ? scale(c.v, 100 / c.amt) : (c.amt && size ? scale(c.v, size / c.amt) : scale(c.v, 1));
    $('#sfVals').innerHTML = [['kcal', 'kcal'], ['p', 'Protein g'], ['f', 'Fat g'], ['c', 'Carbs g'], ['su', 'Sugar g'], ['fb', 'Fibre g']]
      .map(([k, l]) => `<div><b>${per[k]}</b>${l}</div>`).join('');
    $('#sfEq').textContent = sf.basis === '100'
      ? `This meal: ${c.amt} ${c.unit} = ${Math.round(c.v.kcal)} kcal`
      : (size ? `= ${Math.round(per.kcal * 100 / size)} kcal per 100 ${c.unit}` : '');
    sf.per = per; sf.size = size;
  }
  $('#sfPick').addEventListener('click', (e) => { const b = e.target.closest('[data-k]'); if (b) pickCand(+b.dataset.k); });
  $('#sfBasis').addEventListener('click', (e) => { const b = e.target.closest('[data-b]'); if (b && !b.disabled) { sf.basis = b.dataset.b; renderSave(); } });
  $('#sfSize').addEventListener('input', renderSave);
  // A near-duplicate name already in My foods → Replace (default) or Keep both.
  function renderSim() {
    const name = $('#sfName').value.trim();
    sf.sim = myFoods.slice().reverse().find((x) => x.item.toLowerCase() !== name.toLowerCase() && similarName(x.item, name)) || null;
    $('#sfSim').hidden = !sf.sim; if (!sf.sim) return;
    $('#sfSimTx').innerHTML = `Similar: <b>${esc(sf.sim.item)}</b> · ${normFood(sf.sim).labelKcal} kcal`;
    document.querySelectorAll('#sfSimTg button').forEach((b) => b.setAttribute('aria-pressed', String((b.dataset.r === '1') === sf.repOn)));
  }
  $('#sfName').addEventListener('input', renderSim);
  $('#sfSimTg').addEventListener('click', (e) => { const b = e.target.closest('[data-r]'); if (b) { sf.repOn = b.dataset.r === '1'; renderSim(); } });
  async function writeLibrary(mutate) {
    const snap = await dataDoc('library').get();
    let lib = [];
    if (snap.exists) { try { lib = JSON.parse(snap.data().payload) || []; } catch { lib = []; } }
    lib = mutate(lib);
    await dataDoc('library').set({ payload: JSON.stringify(lib), updatedAt: firebase.firestore.FieldValue.serverTimestamp() });
    myFoods = lib.filter((x) => x && x.item && !String(x.id || '').startsWith('seed-'));
  }
  $('#sfSave').addEventListener('click', async () => {
    const c = sf.cands[sf.i];
    const name = $('#sfName').value.trim() || c.name;
    // Per 100 g|ml still remembers the portion it came from (e.g. 1 piece = 60 g) so servings work later.
    const size = sf.basis === 'serving' ? (num($('#sfSize').value) || null) : (c.amt || null);
    const food = { id: 'k3f-' + newId(), item: name, brand: '', basis: sf.basis, unit: c.unit, servingSize: size,
      serving: sf.basis === '100' ? `100 ${c.unit}` : (size ? `1 serving (${size} ${c.unit})` : '1 serving'),
      ...sf.per, addedAt: new Date().toISOString() };
    try {
      const drop = sf.sim && sf.repOn ? sf.sim.id : null;
      await writeLibrary((lib) => [...lib.filter((x) => x.id !== drop && (String(x.item || '').toLowerCase() !== name.toLowerCase() || String(x.id || '').startsWith('seed-'))), food]);
      closeSheets(); toast(`☆ ${name} saved`); maybeBack();
    } catch (e) { console.error(e); toast('Could not save (' + (e.code || e.message) + ')'); }
  });

  // My foods in the Log meal sheet; search also finds the default library.
  const allFoods = () => {
    const mine = myFoods.map(normFood).reverse();
    const host = HOST_FOODS.map((e, i) => normFood(e, i));
    return { mine, host };
  };
  // Type-ahead under "What did you eat?": recent meals (one tap re-logs) + My foods + default library
  // (tap → amount). Empty box on focus = My foods. It floats over the sheet, nothing below moves.
  let sugView = [];
  // ";" (or a new line) ends an item: the type-ahead only looks at the text after the last one, and
  // picking a saved food removes just that part ("banana; wh" → pick Whey → chip + "banana; ").
  const SEP = /[;\n]/;
  function typedText() { return $('#mealText').value.replace(/^[\s;]+|[\s;]+$/g, ''); }
  const lastSeg = () => $('#mealText').value.split(SEP).pop();
  function dropSeg() {
    const v = $('#mealText').value; const m = v.match(/^([\s\S]*)[;\n]/);
    const head = m ? m[1].replace(/[\s;]+$/, '') : '';
    $('#mealText').value = head ? head + '; ' : '';
  }
  // 2.5.96: where a typed result comes from
  const REST_CAT = /^(McDonald's|Ya Kun|Subway|Stuff'd|Grains & Co|Krua Thai|Colie Cafe|Starbucks) - /;
  const srcTag = (f) => { const h = /^host-(\d+)$/.exec(f.id || ''); const cat = h ? String((HOST_FOODS[+h[1]] || {}).cat || '') : '';
    return !h ? '<i class="stag m">My food</i>' : REST_CAT.test(cat) ? '<i class="stag r">Restaurant</i>' : '<i class="stag">Library</i>'; };
  function renderSuggest() {
    const q = lastSeg().trim().toLowerCase();
    const { mine, host } = allFoods();
    if (!q) sugView = []; // 2.5.96: the ⭐ My foods tile replaces the dropdown on an empty box
    else {
      const words = q.split(/\s+/).filter(Boolean);
      const hit = (name) => words.every((w) => name.toLowerCase().includes(w));
      const named = [...mine, ...host].filter((f) => hit(f.name));
      const rawFirst = named.some((f) => /^host-\d+$/.test(f.id) && /^Raw - /.test(HOST_FOODS[+f.id.slice(5)].cat || '') && f.name.toLowerCase().replace(/^raw /, '').startsWith(q));
      const raw = rawAliasHits(q).filter((a) => !named.includes(host[a.i]) && (a.whole || !rawFirst)).map((a) => ({ ...host[a.i], name: `${cap(a.alias)} · ${host[a.i].name.charAt(0).toLowerCase()}${host[a.i].name.slice(1)}` }));
      const isRaw = (f) => /^host-\d+$/.test(f.id) && /^Raw - /.test(HOST_FOODS[+f.id.slice(5)].cat || '');
      const starts = (f) => (f.name.toLowerCase().replace(/^raw /, '').startsWith(q) ? 0 : 1);
      const rawNamed = named.filter(isRaw).sort((a, b) => starts(a) - starts(b));
      const foods = [...raw, ...rawNamed, ...named.filter((f) => !isRaw(f))].slice(0, 8).map((f) => ({ kind: 'food', f }));
      // "grains" / "g&c" → the bowl form; "subway" → the sub builder (not their single components)
      const RX = [{ kind: 'gc', only: /^(g\s*&\s*c|gnc|grains?( (&|and|n) ?(co)?)?)\.?$/, word: 'grains & co', pre: /^Grains & Co / },
        { kind: 'sw', only: /^subway$/, word: 'subway', pre: /^Subway / },
        { kind: 'sb', only: /^(starbucks|sbux)$/, word: 'starbucks', pre: /^Starbucks / },
        { kind: 'mc', only: /^(mcd|macs?|mcdonald'?s?|mcdonalds)$/, word: "mcdonald's", pre: /^McDonald's / },
        { kind: 'sf', only: /^(stuff'?d|stuffed)$/, word: "stuff'd", pre: /^Stuff'd / },
        { kind: 'yk', only: /^(ya ?kun)$/, word: 'ya kun', pre: /^Ya Kun / }];
      const only = RX.find((r) => r.only.test(q));
      const also = only ? [] : RX.filter((r) => q.length >= 3 && r.word.startsWith(q));
      sugView = only ? [{ kind: only.kind }]
        : [...also.map((r) => ({ kind: r.kind })), ...foods.filter((f) => !also.some((r) => r.pre.test(f.f.name)))];
      // 2.5.94: a name not in My foods yet → "＋ Save … as my food" (New food, read its label once)
      const nm = newFoodName(lastSeg()); if (!only && nm.length >= 3 && !mine.some((f) => f.name.toLowerCase() === nm.toLowerCase())) sugView.push({ kind: 'new', name: nm });
    }
    $('#suggest').innerHTML = sugView.map((x, i) => x.kind === 'gc'
      ? `<button class="frow" type="button" data-s="${i}"><span><b>🥗 Grains &amp; Co bowl</b><small>Tick what's in your bowl</small></span><span class="plus1">›</span></button>`
      : x.kind === 'sw'
      ? `<button class="frow" type="button" data-s="${i}"><span><b>🥖 Subway</b><small>Build your sub</small></span><span class="plus1">›</span></button>`
      : x.kind === 'sb'
      ? `<button class="frow" type="button" data-s="${i}"><span><b>☕ Starbucks</b><small>Breakfast, bakery, pies, cakes</small></span><span class="plus1">›</span></button>`
      : x.kind === 'mc'
      ? `<button class="frow" type="button" data-s="${i}"><span><b>🍟 McDonald's</b><small>Burgers, fries, drinks</small></span><span class="plus1">›</span></button>`
      : x.kind === 'sf'
      ? `<button class="frow" type="button" data-s="${i}"><span><b>🥙 Stuff'd</b><small>Build your kebab, burrito or bowl</small></span><span class="plus1">›</span></button>`
      : x.kind === 'yk'
      ? `<button class="frow" type="button" data-s="${i}"><span><b>🫖 Ya Kun</b><small>Kopi, teh, Milo · pick cup and sugar</small></span><span class="plus1">›</span></button>`
      : x.kind === 'new' ? newFoodRow(x.name, `data-s="${i}"`)
      : `<button class="frow" type="button" data-s="${i}"><span><b>${esc(x.f.name)}</b><small>${srcTag(x.f)}${x.f.label} · ${x.f.labelKcal} kcal</small></span><span class="plus1">›</span></button>`).join('');
    $('#suggest').hidden = !sugView.length || document.activeElement !== $('#mealText');
  }
  $('#mealText').addEventListener('input', renderSuggest);
  $('#mealText').addEventListener('focus', renderSuggest);
  // A row is picked on the finger lifting (pointerup), not on "click": after iOS's Cut / Paste menu the
  // next click can be swallowed. A finger that moved (scrolling the list) picks nothing.
  let sgDown = null; let sgPicked = 0;
  $('#mealText').addEventListener('blur', () => setTimeout(() => { if (!sgDown) $('#suggest').hidden = true; }, 250));
  $('#suggest').addEventListener('pointerdown', (e) => { e.preventDefault(); sgDown = { x: e.clientX, y: e.clientY }; }); // keep focus while tapping a row
  $('#suggest').addEventListener('pointercancel', () => { sgDown = null; });
  $('#suggest').addEventListener('pointerup', (e) => {
    const d = sgDown; sgDown = null;
    if (!d || Math.hypot(e.clientX - d.x, e.clientY - d.y) > 10) return;
    sgPicked = Date.now(); pickSuggest(e.target);
  });
  $('#suggest').addEventListener('click', (e) => { if (Date.now() - sgPicked > 700) pickSuggest(e.target); });
  function pickSuggest(t) {
    if (t.closest('[data-manage]')) { $('#suggest').hidden = true; $('#mealText').blur(); openFoods(); return; }
    const b = t.closest('[data-s]'); if (!b) return; const x = sugView[+b.dataset.s];
    $('#suggest').hidden = true; $('#mealText').blur();
    if (x.kind === 'new') { openNewFood(x.name, { from: 'log' }); return; } // the typed text stays until the food is saved
    dropSeg(); updateAddBtn();
    if (x.kind === 'gc') { openGC(); return; }
    if (x.kind === 'sw') { openSW(); return; }
    if (x.kind === 'sb') { openMenu('sb'); return; }
    if (x.kind === 'mc') { openMC(); return; }
    if (x.kind === 'sf') { openSF(); return; }
    if (x.kind === 'yk') { openYK(); return; }
    openAmount(x.f);
  }

  // Amount sheet: portions (slices, glasses, scoops…) or grams/ml → scaled values → Add
  let af = null; // { f, mode: 'p' | 'w' }
  const cap = (t) => t.charAt(0).toUpperCase() + t.slice(1);
  function openAmount(f) {
    af = { f, mode: f.perP ? 'p' : 'w' };
    $('#amtName').textContent = f.name;
    $('#amtW').textContent = f.unit === 'ml' ? 'ml' : 'Grams';
    const pb = $('#amtMode').querySelector('[data-m="s"]'); pb.dataset.m = 's'; pb.textContent = f.pName ? cap(PLUR[f.pName] || f.pName + 's') : 'Servings';
    $('#amtMode').hidden = !(f.perP && f.perG);
    $('#amtDel').hidden = !f.mine;
    setMode(af.mode); closeSheets(); $('#amtSheet').hidden = false;
  }
  function setMode(m) {
    af.mode = m === 's' ? 'p' : m; const f = af.f;
    document.querySelectorAll('#amtMode button').forEach((b) => b.setAttribute('aria-pressed', String((b.dataset.m === 's' ? 'p' : b.dataset.m) === af.mode)));
    $('#amtVal').value = af.mode === 'w' ? (f.pW ? r1(f.pW) : 100) : 1;
    renderAmount();
  }
  const amtVals = () => {
    const f = af.f; const n = num($('#amtVal').value);
    return af.mode === 'w' ? scale(f.perG, n) : scale(f.perP, n);
  };
  const pLabel = (n, f) => `${n} ${n === 1 ? f.pName : (PLUR[f.pName] || f.pName + 's')}`;
  function renderAmount() {
    const f = af.f; const n = num($('#amtVal').value);
    $('#amtUnit').textContent = af.mode === 'w' ? f.unit : (n === 1 ? f.pName : (PLUR[f.pName] || f.pName + 's'));
    const quick = af.mode === 'w' ? (f.pW ? [f.pW, f.pW * 2, f.pW * 3].map(r1) : [50, 100, 150, 200]) : [0.5, 1, 2, 3];
    $('#amtQuick').innerHTML = quick.map((q) => `<button type="button" data-q="${q}" aria-pressed="${q === n}">${af.mode === 'w' ? `${q} ${f.unit}` : q}</button>`).join('');
    const o = amtVals();
    const w = af.mode === 'p' && f.pW ? ` · ${r1(n * f.pW)} ${f.unit}` : '';
    $('#amtOut').innerHTML = `<b>${o.kcal}</b> kcal · P ${o.p} · F ${o.f} · C ${o.c}${w}`;
  }
  $('#amtMode').addEventListener('click', (e) => { const b = e.target.closest('[data-m]'); if (b) setMode(b.dataset.m); });
  $('#amtQuick').addEventListener('click', (e) => { const b = e.target.closest('[data-q]'); if (b) { $('#amtVal').value = b.dataset.q; renderAmount(); } });
  $('#amtVal').addEventListener('input', renderAmount);
  document.querySelectorAll('#amtSheet [data-a]').forEach((b) => b.addEventListener('click', () => {
    const step = af.mode === 'w' ? (af.f.unit === 'ml' ? 50 : 10) : (num($('#amtVal').value) < 1 ? 0.5 : 1);
    $('#amtVal').value = Math.max(0, r1(num($('#amtVal').value) + Number(b.dataset.a) * step)); renderAmount();
  }));
  $('#amtAdd').addEventListener('click', () => {
    const f = af.f; const n = num($('#amtVal').value); if (!(n > 0)) { toast('Enter an amount'); return; }
    const o = amtVals();
    const qty = af.mode === 'w' ? `${n} ${f.unit}` : pLabel(n, f) + (f.pW ? ` (${r1(n * f.pW)} ${f.unit})` : '');
    const amt = af.mode === 'w' ? n : (f.pW ? r1(n * f.pW) : null);
    const label = af.mode === 'w' ? `${n} ${f.unit}` : pLabel(n, f);
    const pcs = af.mode === 'p' && f.pName ? { count: n, pc: f.pName } : {}; // 2.5.97: editable by the piece later
    toBasket({ name: f.name, label, items: [{ item: `${f.name} ${qty}`, amount: amt, unit: f.unit, ...pcs, ...o }], total: { ...o } });
    closeSheets(); $('#logSheet').hidden = false;
  });
  $('#amtDel').addEventListener('click', async () => {
    const f = af.f; if (!f.mine || !confirm(`Remove “${f.name}” from My foods?`)) return;
    try { await writeLibrary((lib) => lib.filter((x) => x.id !== f.id)); closeSheets(); toast('Removed'); }
    catch (e) { toast('Could not remove (' + (e.code || e.message) + ')'); }
  });

  // ---------- My foods: all saved foods, newest first; swipe → edit / delete ----------
  const nameWords = (n) => String(n || '').toLowerCase().replace(/\([^)]*\)/g, ' ').split(/[^a-z0-9]+/).filter(Boolean);
  function similarName(a, b) {
    const A = nameWords(a), B = nameWords(b); if (!A.length || !B.length) return false;
    if (A.join(' ') === B.join(' ')) return true;
    const [sh, lg] = A.length <= B.length ? [A, B] : [B, A];
    return sh.length >= 2 && sh.every((w) => lg.includes(w));
  }
  function openFoods() { closeSheets(); $('#foodsQ').value = ''; renderFoods(); $('#foodsSheet').hidden = false; }
  function renderFoods() {
    refreshTiles();
    const all = myFoods.slice().reverse();
    const words = nameWords($('#foodsQ').value);
    const shown = words.length ? all.filter((x) => words.every((w) => String(x.item).toLowerCase().includes(w))) : all;
    $('#foodsCnt').textContent = words.length ? `${shown.length} of ${all.length} foods` : `${all.length} food${all.length === 1 ? '' : 's'}`;
    $('#foodsList').innerHTML = shown.length ? shown.map((x) => {
      const f = normFood(x); const sim = all.some((y) => y !== x && similarName(x.item, y.item));
      return `<div class="swr" data-food="${esc(x.id)}"><div class="swa">${['edit', 'del'].map((a) => `<button type="button" class="${a}" data-act="${a}" aria-label="${a === 'edit' ? 'Edit' : 'Delete'}">${IC[a]}</button>`).join('')}</div>
        <button class="mrow" type="button"><span class="n">${esc(x.item)}${sim ? '<span class="sim">similar</span>' : ''}<small>${esc(f.label)}</small></span><b>${f.labelKcal} <small>kcal</small></b></button></div>`;
    }).join('') : `<p class="muted empty">${all.length ? 'No match' : 'No saved foods yet'}</p>`;
    $('#foodsList').hidden = false;
  }
  $('#foodsQ').addEventListener('input', renderFoods);
  $('#foodsBack').addEventListener('click', () => { $('#foodsSheet').hidden = true; $('#logSheet').hidden = false; });
  bindSwipe($('#foodsList'), (act, r) => (act === 'edit' ? openFed(r.dataset.food) : delFood(r.dataset.food)), (r) => openFed(r.dataset.food));
  async function delFood(id) {
    const food = myFoods.find((x) => x.id === id); if (!food) return;
    try {
      let at = 0; await writeLibrary((lib) => { at = lib.findIndex((x) => x.id === id); return lib.filter((x) => x.id !== id); });
      renderFoods();
      toast(`Deleted ${food.item}`, 5000, { label: 'Undo', fn: async () => {
        try { await writeLibrary((lib) => { const l = lib.slice(); l.splice(at < 0 ? l.length : Math.min(at, l.length), 0, food); return l; }); if (!$('#foodsSheet').hidden) renderFoods(); }
        catch (e) { toast('Could not undo (' + (e.code || e.message) + ')'); }
      } });
    } catch (e) { toast('Could not delete (' + (e.code || e.message) + ')'); }
  }
  // Edit: name, basis, serving size and the six numbers. Saves on ✕ (or a tap outside); renaming keeps the same food.
  let fed = null; // { id, raw, basis: '100' | 'serving' | null (older foods: values for their own serving), unit }
  const fedVals = () => { const o = {}; document.querySelectorAll('#fedVals input').forEach((i) => { o[i.dataset.k] = i.dataset.k === 'kcal' ? Math.round(num(i.value)) : r1(i.value); }); return o; };
  function openFed(id) {
    const raw = myFoods.find((x) => x.id === id); if (!raw) return;
    const basis = raw.basis === '100' || raw.basis === 'serving' ? raw.basis : null;
    fed = { id, raw, basis, unit: basis ? (raw.unit === 'ml' ? 'ml' : 'g') : normFood(raw).unit };
    $('#fedTtl').textContent = 'Edit food'; $('#fedScan').hidden = true; $('#fedSave').hidden = true;
    $('#fedName').value = raw.item; $('#fedSize').value = num(raw.servingSize) || '';
    const v = V(raw); document.querySelectorAll('#fedVals input').forEach((i) => { i.value = i.dataset.k === 'kcal' ? Math.round(v.kcal) : r1(v[i.dataset.k]); });
    $('#fedBasis').hidden = !basis; $('#fedSizeRow').hidden = !basis;
    $('#fedServ').hidden = !!basis; $('#fedServ').textContent = basis ? '' : `Values for ${raw.serving || [raw.qty, raw.unit].filter(Boolean).join(' ') || '1 serving'}`;
    renderFed(); closeSheets(); $('#fedSheet').hidden = false;
  }
  function renderFed() {
    if (!fed) return; const u = fed.unit;
    $('#fed100').textContent = `Per 100 ${u}`; $('#fedSizeUnit').textContent = u;
    document.querySelectorAll('#fedBasis button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.b === fed.basis)));
    const size = num($('#fedSize').value); const k = num(fedVals().kcal);
    $('#fedEq').textContent = !fed.basis || !size ? '' : fed.basis === '100' ? `1 serving = ${Math.round(k * size / 100)} kcal` : `= ${Math.round(k * 100 / size)} kcal per 100 ${u}`;
  }
  $('#fedBasis').addEventListener('click', (e) => {
    const b = e.target.closest('[data-b]'); if (!b || !fed || b.dataset.b === fed.basis) return;
    const empty = [...document.querySelectorAll('#fedVals input')].every((i) => i.value === '');
    if (!fed.id && empty) { fed.basis = b.dataset.b; renderFed(); return; } // a new food with no numbers yet: just switch
    const size = num($('#fedSize').value); if (!size) { toast('Enter the serving size first'); $('#fedSize').focus(); return; }
    const f = b.dataset.b === '100' ? 100 / size : size / 100;
    document.querySelectorAll('#fedVals input').forEach((i) => { i.value = i.dataset.k === 'kcal' ? Math.round(num(i.value) * f) : r1(num(i.value) * f); });
    fed.basis = b.dataset.b; renderFed();
  });
  $('#fedSize').addEventListener('input', renderFed);
  $('#fedVals').addEventListener('input', renderFed);
  $('#fedClose').addEventListener('click', () => (fed && !fed.id ? nfBack(null) : fedDone()));
  async function fedDone() {
    if (!fed) return; const { id, raw, basis, unit } = fed; fed = null;
    const upd = { ...raw, item: $('#fedName').value.trim() || raw.item, ...fedVals() };
    if (basis) {
      const size = num($('#fedSize').value) || null;
      Object.assign(upd, { basis, unit, servingSize: size, serving: basis === '100' ? `100 ${unit}` : (size ? `1 serving (${size} ${unit})` : '1 serving') });
    }
    const changed = JSON.stringify(upd) !== JSON.stringify(raw);
    if (changed) myFoods = myFoods.map((x) => (x.id === id ? upd : x));
    $('#fedSheet').hidden = true; renderFoods(); $('#foodsSheet').hidden = false;
    if (!changed) return;
    try { await writeLibrary((lib) => lib.map((x) => (x.id === id ? upd : x))); if (!$('#foodsSheet').hidden) renderFoods(); }
    catch (e) { toast('Could not save (' + (e.code || e.message) + ')'); }
  }

  // ---------- New food (2.5.94): from My foods "＋ New", or a name typed in Log meal / a recipe ingredient ----------
  // The Edit food sheet with no food yet: read the label (photo → AI, numbers kept as printed) or type them, then Save.
  // Back where it came from: Log meal → the amount sheet for the new food; a recipe row → that row now uses it.
  let nf = null; // { from: 'foods' | 'log' | 'rec', rec: { inp, x } }
  const newFoodName = (t) => cap(splitLine(String(t || '').trim()).item.replace(/\s+/g, ' ').trim());
  const newFoodRow = (name, attr) => `<button class="frow newf" type="button" ${attr}><span><b>＋ Save “${esc(name)}” as my food</b><small>Read its label once · exact every time after</small></span><span class="plus1">›</span></button>`;
  function openNewFood(name, opt) {
    nf = opt || { from: 'foods' }; fed = { id: null, raw: null, basis: '100', unit: 'g' };
    $('#fedTtl').textContent = 'New food'; $('#fedScan').hidden = false; $('#fedSave').hidden = false;
    $('#fedName').value = name || ''; $('#fedSize').value = '';
    document.querySelectorAll('#fedVals input').forEach((i) => { i.value = ''; });
    $('#fedBasis').hidden = false; $('#fedSizeRow').hidden = false; $('#fedServ').hidden = true;
    document.querySelectorAll('.sheet-bg').forEach((x) => { x.hidden = true; }); $('#recSug').hidden = true;
    renderFed(); $('#fedSheet').hidden = false;
  }
  function nfBack(food) {
    const o = nf || { from: 'foods' }; nf = null; fed = null; $('#fedSheet').hidden = true;
    if (o.from === 'log') {
      $('#logSheet').hidden = false;
      if (food) { dropSeg(); updateAddBtn(); const f = allFoods().mine.find((y) => y.id === food.id); if (f) openAmount(f); }
    } else if (o.from === 'rec') {
      $('#recSheet').hidden = false; const s = o.rec;
      if (food && s && s.inp.isConnected) {
        s.x.por = s.x.por || ingParts(s.x).por; s.x.item = food.item; s.x.fid = food.id; s.x.v = null; s.x.src = null;
        s.inp.value = ingLine(s.x); grow(s.inp); recChanged();
      }
    } else { renderFoods(); $('#foodsSheet').hidden = false; }
  }
  $('#foodsNew').addEventListener('click', () => openNewFood('', { from: 'foods' }));
  $('#fedSave').addEventListener('click', async () => {
    if (!fed || fed.id) return;
    const name = $('#fedName').value.trim(); if (!name) { toast('Enter a name'); $('#fedName').focus(); return; }
    const v = fedVals(); if (!Object.values(v).some((x) => x > 0)) { toast('Read the label or enter the numbers'); return; }
    const { basis, unit } = fed; const size = num($('#fedSize').value) || null;
    const food = { id: 'k3f-' + newId(), item: name, brand: '', basis, unit, servingSize: size,
      serving: basis === '100' ? `100 ${unit}` : (size ? `1 serving (${size} ${unit})` : '1 serving'), ...v, addedAt: new Date().toISOString() };
    // 2.5.96: saved here first and back at once; the cloud write follows (it used to wait for it, which could look like a hang)
    const same = (x) => String(x.item || '').toLowerCase() === name.toLowerCase() && !String(x.id || '').startsWith('seed-');
    const prev = myFoods; myFoods = [...myFoods.filter((x) => !same(x)), food];
    toast(`☆ ${name} saved`); nfBack(food);
    try { await writeLibrary((lib) => [...lib.filter((x) => !same(x)), food]); }
    catch (e) { console.error(e); myFoods = prev.filter((x) => x.id !== food.id); toast('Could not save ' + name + ' (' + (e.code || e.message) + ')', 6000); refreshTiles(); }
  });
  $('#fedScanIn').addEventListener('change', async (e) => {
    const file = e.target.files && e.target.files[0]; e.target.value = ''; if (!file || !fed || fed.id) return;
    if (!user) { toast('Sign in first'); return; }
    const box = $('#fedScan'); box.classList.add('busy'); box.querySelector('b').textContent = 'Reading the label…';
    try {
      const img = await downscale(file);
      const text = 'NUTRITION LABEL ONLY, not a meal. Return exactly ONE item: this product per 100 g (per 100 ml for a drink), copied from the label\'s per-100 column. '
        + 'If the label has no per-100 column, return one serving as printed, with the serving weight as amount. "item" = the product name only, without the amount. Copy every number as printed, kcal included.';
      const res = await estimate(text, [{ mimeType: img.mimeType, data: img.data }]);
      const it = (res.items || [])[0]; if (!it) throw new Error('no label found');
      const amt = num(it.amount); fed.unit = it.unit === 'ml' ? 'ml' : 'g'; fed.basis = !amt || amt === 100 ? '100' : 'serving';
      $('#fedSize').value = fed.basis === 'serving' ? amt : '';
      const got = String(it.item || '').replace(/\s*\([^)]*\)\s*$/, '').trim(); const typed = $('#fedName').value.trim();
      if (got && (!typed || got.toLowerCase().includes(typed.toLowerCase()))) $('#fedName').value = got;
      document.querySelectorAll('#fedVals input').forEach((i) => { const x = num(it[i.dataset.k]); i.value = i.dataset.k === 'kcal' ? Math.round(x) : r1(x); });
      renderFed(); toast('Read from the label · check the numbers, then Save');
    } catch (err) { console.error(err); toast('Could not read the label (' + (err.message || err) + ')'); }
    finally { box.classList.remove('busy'); box.querySelector('b').textContent = '📷 Read the label'; }
  });

  // ---------- mode sheet: goal → protein level → carb cycling ----------
  // ---------- carb cycling week: weekly schedule (slide) + this-week swaps ----------
  // Setup edits a draft (cycDraft); nothing is saved until Done. Cancel (or ✕) leaves the saved plan as it was.
  let cycSetup = false; let cycPick = []; let cycDraft = null; let cycG = null;
  const rotWk = (wk, n) => { n = ((n % 7) + 7) % 7; return wk.slice(7 - n) + wk.slice(0, 7 - n); };
  const wdShort = (k) => fmtDay(k, { weekday: 'short' });
  // A new schedule applies from today; swaps on today and later days are dropped (they were for the old one).
  function setSchedule(wk) {
    const today = keyOf(new Date()); const plan = planOn(modeKey);
    const cd = { ...(profile.cycDay || {}) }; Object.keys(cd).forEach((k) => { if (k >= today) delete cd[k]; });
    profile.cycDay = cd;
    setPlan({ ...plan, cyc: true, wk }, modeKey);
  }
  function setCycDay(prev) { profile.cycDay = prev; save('profile'); renderAll(); if (!$('#modeSheet').hidden) renderMode(); }
  function swapDays(a, b) {
    const prev = { ...(profile.cycDay || {}) }; const cd = { ...prev };
    const ta = cycleDay(planOn(a), a); const tb = cycleDay(planOn(b), b);
    const put = (k, t) => { if (t === schedDay(planOn(k), k)) delete cd[k]; else cd[k] = t; };
    put(a, tb); put(b, ta); cycPick = [];
    setCycDay(cd);
    const [x, y] = [a, b].sort();
    toast(`${wdShort(x)} ⇄ ${wdShort(y)}`, 2800, { label: 'Undo', fn: () => setCycDay(prev) });
  }
  function resetSwaps() {
    const today = keyOf(new Date()); const prev = { ...(profile.cycDay || {}) }; const cd = { ...prev };
    weekKeys(today).forEach((k) => { if (k >= today) delete cd[k]; });
    cycPick = []; setCycDay(cd);
    toast('Swap reset', 2800, { label: 'Undo', fn: () => setCycDay(prev) });
  }
  // The pattern band: the draft week three times in a row; the middle copy sits under M…S, so a drag
  // either way always shows bars (endless). The day letters above it never move.
  function cycTrackHtml() {
    const cols = [...cycDraft].map((type) => ({ type, t: applyCycle(cycG, type) }));
    const mx = Math.max(...cols.map((x) => x.t.c), 1);
    const cell = (x) => `<div class="cd2"><span class="bar"><i class="t${x.type}" style="height:${(x.t.c / mx) * 100}%"></i></span><b>${DAYTYPE[x.type].replace('Medium', 'Med')}</b><small>${x.t.c} g</small><small>${x.t.kcal.toLocaleString()}</small></div>`;
    return [...cols, ...cols, ...cols].map(cell).join('');
  }
  function cycWeekHtml(g, plan) {
    const bar = (type, c, mx) => `<span class="bar"><i class="t${type || 'M'}" style="height:${(c / mx) * 100}%"></i></span>`;
    const label = (type) => (type ? DAYTYPE[type].replace('Medium', 'Med') : '—');
    if (cycSetup) {
      cycG = g; if (!wkOk(cycDraft)) cycDraft = weekOf(plan);
      return `<div class="lb2">Weekly schedule</div>
        <div class="csetup"><div class="chead">${[...'MTWTFSS'].map((d) => `<span>${d}</span>`).join('')}</div>
        <div class="cband" id="cycBand"><div class="ctrack" id="cycTrack">${cycTrackHtml()}</div></div></div>
        <div class="cact"><button type="button" class="nb" data-sh="-1" aria-label="Move pattern left">‹</button><button type="button" class="clink" id="cycCancel">Cancel</button><button type="button" class="cpill" id="cycDone">Done</button><button type="button" class="nb" data-sh="1" aria-label="Move pattern right">›</button></div>`;
    }
    const today = keyOf(new Date()); const ks = weekKeys(today);
    const cols = ks.map((k) => { const t = k >= today ? applyCycle(g, cycleDay(plan, k)) : targetOn(k); return { k, t, type: t?.dayType || null }; });
    const mx = Math.max(...cols.map((x) => x.t?.c || 0), 1);
    cycPick = cycPick.filter((k) => k >= today && ks.includes(k));
    const anySw = ks.some((k) => k >= today && swapped(k));
    const sum = cols.reduce((x, c) => x + (c.t?.kcal || 0), 0);
    const acts = cycPick.length === 2
      ? '<button type="button" class="cpill" id="cycSwap">⇄ Swap</button>'
      : `${anySw ? '<button type="button" class="clink" id="cycReset">Reset swap</button><span class="cdot">·</span>' : ''}<button type="button" class="clink" id="cycEdit">Change weekly schedule</button>`;
    return `<div class="lb2">${wdShort(ks[0])} ${+ks[0].slice(8)}${ks[0].slice(5, 7) !== ks[6].slice(5, 7) ? ' ' + fmtDay(ks[0], { month: 'short' }) : ''} – ${wdShort(ks[6])} ${+ks[6].slice(8)} ${fmtDay(ks[6], { month: 'short' })}</div>
      <div class="strip" id="cycStrip">${cols.map((x, i) => `<button type="button" class="cd2${x.k === today ? ' today' : ''}${x.k < today ? ' past' : ''}${cycPick.includes(x.k) ? ' pick' : ''}" data-day="${x.k}"${x.k < today ? ' disabled' : ''}>
        ${swapped(x.k) ? '<span class="sw">⇄</span>' : ''}<span class="w2">${'MTWTFSS'[i]}</span><span class="dn">${+x.k.slice(8)}</span>${bar(x.type, x.t?.c || 0, mx)}<b>${label(x.type)}</b><small>${x.t?.c ?? '–'} g</small><small>${x.t ? x.t.kcal.toLocaleString() : '–'}</small></button>`).join('')}</div>
      <div class="cact">${acts}</div>
      <div class="avg">Week average <b>${Math.round(sum / 7).toLocaleString()} kcal</b></div>`;
  }
  let modeKey = null;
  function openMode(key = dayKey()) {
    if (!targetsFor(profile)) { openProfile(); return; }
    modeKey = key; cycSetup = false; cycDraft = null; cycPick = []; renderMode(); closeSheets(); $('#modeSheet').hidden = false;
  }
  function renderMode() {
    const key = modeKey; const today = keyOf(new Date()); const past = key < today;
    const plan = planOn(key) || { goal: 'cut', prot: 'B', cyc: false };
    const lv = { ...prefsLevels(), [plan.goal]: plan.prot };
    const ts = targetsFor({ ...profile, weight: weightOn(key) || profile.weight }, lv);
    $('#modeFor').textContent = past ? fmtDay(key, { weekday: 'long', day: 'numeric', month: 'short' }) + ' only' : 'From today';
    $('#modeOpts').innerHTML = ts.map((g) => {
      if (g.id !== plan.goal) return `<button class="gcard" type="button" data-g="${g.id}"><span>${g.name}<small class="mgw">${MODE_GUIDE[g.id].when}</small></span><b>${g.kcal.toLocaleString()} kcal</b></button>`;
      const levels = ['E', 'B', 'H'].map((L) => {
        const tg = targetsFor({ ...profile, weight: weightOn(key) || profile.weight }, { [g.id]: L }).find((x) => x.id === g.id);
        const dis = (plan.cyc || cycSetup) && cycAllowed(plan.prot) && !past && L === 'E';
        return `<button type="button" class="pl${L === plan.prot ? ' on' : ''}" data-p="${L}"${dis ? ' disabled' : ''}><b>${tg.p} g</b>${PROT_NAME[L]}</button>`;
      }).join('');
      let cyc = '';
      if (!past) {
        const allowed = cycAllowed(plan.prot); const on = (plan.cyc || cycSetup) && allowed;
        cyc = `<div class="cycrow${allowed ? '' : ' off'}"><span>Carb cycling</span><button type="button" class="tog${on ? ' on' : ''}" id="cycTog" role="switch" aria-checked="${on}"${allowed ? '' : ' disabled'}></button></div>`;
        if (on) cyc += cycWeekHtml(g, plan);
      }
      return `<div class="gcard on"><div class="gtop"><span>${g.name}<small class="mgw">${MODE_GUIDE[g.id].when}</small></span><b>${g.kcal.toLocaleString()} kcal</b></div>
        <div class="plab">Protein</div><div class="pls">${levels}</div>${cyc}</div>`;
    }).join('');
  }
  $('#goalLine').addEventListener('click', () => openMode());
  $('#modeOpts').addEventListener('click', (e) => {
    const key = modeKey; const plan = planOn(key) || { goal: 'cut', prot: 'B', cyc: false };
    const gb = e.target.closest('[data-g]');
    if (gb) { const pr = profile.prefs?.[gb.dataset.g] || {}; const g = gb.dataset.g;
      const prot = pr.prot || 'B'; const cyc = !!pr.cyc && cycAllowed(prot) && key >= keyOf(new Date());
      cycSetup = false; cycDraft = null;
      setPlan({ goal: g, prot, cyc, wk: weekOf(pr) }, key); renderMode(); return; }
    const pb = e.target.closest('[data-p]');
    if (pb && !pb.disabled) { const prot = pb.dataset.p; setPlan({ ...plan, prot, cyc: plan.cyc && cycAllowed(prot) }, key); renderMode(); return; }
    if (e.target.closest('#cycTog') && !e.target.closest('#cycTog').disabled) {
      cycPick = [];
      if (cycSetup && !plan.cyc) { cycSetup = false; cycDraft = null; } // switched on, then off again before Done
      else if (plan.cyc) { cycSetup = false; cycDraft = null; setPlan({ ...plan, cyc: false }, key); }
      else { cycSetup = true; cycDraft = weekOf(profile.prefs?.[plan.goal]); } // saved only on Done
      renderMode(); return;
    }
    const sh = e.target.closest('[data-sh]');
    if (sh) { cycSlide(+sh.dataset.sh); return; }
    if (e.target.closest('#cycCancel')) { cycSetup = false; cycDraft = null; renderMode(); return; }
    if (e.target.closest('#cycDone')) {
      const wk = cycDraft; cycSetup = false; cycDraft = null;
      const changed = !plan.cyc || wk !== weekOf(plan);
      if (changed) { setSchedule(wk); toast('Weekly schedule saved'); }
      renderMode(); return;
    }
    if (e.target.closest('#cycEdit')) { cycSetup = true; cycDraft = weekOf(plan); cycPick = []; renderMode(); return; }
    if (e.target.closest('#cycSwap') && cycPick.length === 2) { swapDays(...cycPick); return; }
    if (e.target.closest('#cycReset')) { resetSwaps(); return; }
    const db = e.target.closest('[data-day]');
    if (db && !db.disabled) {
      const k = db.dataset.day;
      cycPick = cycPick.includes(k) ? cycPick.filter((x) => x !== k) : [...cycPick, k].slice(-2);
      renderMode();
    }
  });
  // Slide the weekly schedule: only the bar band moves; it snaps to whole days and wraps without end.
  // Moving by whole days while the finger is still down re-centres the band, so the drag never runs out.
  let cycDrag = null; let cycBusy = false;
  const cycMove = (px, anim) => { const tr = $('#cycTrack'); if (!tr) return; tr.classList.toggle('anim', !!anim); tr.style.transform = `translateX(calc(-100% / 3 + ${px}px))`; };
  const cycShift = (n) => { if (!n) return; cycDraft = rotWk(cycDraft, n); $('#cycTrack').innerHTML = cycTrackHtml(); };
  function cycSlide(n) { // ‹ › buttons: glide one day, then settle
    if (cycBusy || !$('#cycTrack')) return; cycBusy = true;
    const w = $('#cycBand').offsetWidth / 7; cycMove(n * w, true);
    setTimeout(() => { cycShift(n); cycMove(0, false); cycBusy = false; }, 160);
  }
  $('#modeOpts').addEventListener('pointerdown', (e) => {
    const band = e.target.closest('#cycBand'); if (!band || cycBusy) return;
    try { band.setPointerCapture(e.pointerId); } catch { /* old Safari */ }
    cycDrag = { x: e.clientX, w: band.offsetWidth / 7, dx: 0 };
  });
  $('#modeOpts').addEventListener('pointermove', (e) => {
    if (!cycDrag) return; const d = cycDrag;
    d.dx = e.clientX - d.x;
    const k = Math.trunc(d.dx / d.w);
    if (k) { cycShift(k); d.x += k * d.w; d.dx -= k * d.w; }
    cycMove(d.dx, false);
  });
  const cycDragEnd = () => {
    if (!cycDrag) return; const d = cycDrag; cycDrag = null;
    const n = Math.round(d.dx / d.w);
    cycBusy = true; cycMove(n * d.w, true);
    setTimeout(() => { cycShift(n); cycMove(0, false); cycBusy = false; }, 160);
  };
  $('#modeOpts').addEventListener('pointerup', cycDragEnd);
  $('#modeOpts').addEventListener('pointercancel', cycDragEnd);

  // ---------- info card: how your goal is made → your choices → safety ----------
  function openInfo(key = modeKey || keyOf(new Date())) {
    const plan = planOn(key); const t = targetOn(key);
    if (!plan || !t) return;
    const act = $('#pAct').querySelector(`option[value="${profile.act}"]`)?.textContent.split(' —')[0] || 'Activity';
    const pk = t.p * 4, fk = t.f * 9, ck = t.c * 4;
    const base = targetsFor({ ...profile, weight: weightOn(key) || profile.weight }, { [plan.goal]: plan.prot }).find((x) => x.id === plan.goal);
    const levels = ['E', 'B', 'H'].map((L) => { const g = targetsFor({ ...profile, weight: weightOn(key) || profile.weight }, { [plan.goal]: L }).find((x) => x.id === plan.goal);
      return `<span class="${L === plan.prot ? 'on' : ''}"><b>${g.p} g</b>${PROT_NAME[L]}</span>`; }).join('');
    const goals = GOALS.slice().reverse().map((g) => `<span class="${g.id === plan.goal ? 'on' : ''}"><b>${g.pct}</b>${g.short}</span>`).join('');
    const wk = CYCLE.map((c) => applyCycle(base, c)); const mx = Math.max(...wk.map((x) => x.c));
    const guide = GOALS.slice().reverse().map((g) => { const m = MODE_GUIDE[g.id];
      return `<div class="mgrow"><i>${m.ic}</i><b>${g.name}</b><em>${m.len}</em><small>${m.when}<br>${m.pace}<br>${m.next}</small></div>`; }).join('');
    $('#infoBody').innerHTML = `
      <div class="card"><h3>Which mode, and for how long</h3>${guide}</div>
      <div class="card"><h3>Your daily goal</h3>
        <div class="flow">
          <div class="fstep"><span class="dot">1</span><span>Body at rest<small>sex, age, height, weight</small></span><b>${t.bmr.toLocaleString()}</b></div>
          <div class="arrow"><span>× ${esc(act)} activity</span></div>
          <div class="fstep"><span class="dot">2</span><span>You burn per day</span><b>${t.tdee.toLocaleString()}</b></div>
          <div class="arrow"><span>${t.name} ${t.pct}</span></div>
          ${t.dayType && t.dayType !== 'M' ? `<div class="fstep"><span class="dot">3</span><span>Week goal</span><b>${base.kcal.toLocaleString()}</b></div>
          <div class="arrow"><span>${DAYTYPE[t.dayType]} carb day ${t.kcal > base.kcal ? '+' : '−'}${Math.abs(t.kcal - base.kcal)}</span></div>` : ''}
          <div class="fstep goal"><span class="dot">✓</span><span><b>${t.dayType && t.dayType !== 'M' ? 'Today' : 'Your goal'}</b></span><b class="big">${t.kcal.toLocaleString()} kcal</b></div>
        </div>
        <div class="split"><i style="flex:${pk};background:#0a9c97"></i><i style="flex:${fk};background:#d08700"></i><i style="flex:${ck};background:#7a5af0"></i></div>
        <div class="lbls" style="grid-template-columns:${pk}fr ${fk}fr ${ck}fr"><div><b>${t.p} g</b><span>Protein</span></div><div><b>${t.f} g</b><span>Fat</span></div><div><b>${t.c} g</b><span>Carbs · the rest</span></div></div>
      </div>
      <div class="card"><h3>Your choices</h3>
        <div class="choice"><div class="ch"><b>Goal</b><span>changes calories</span></div><div class="ipills">${goals}</div></div>
        <div class="choice"><div class="ch"><b>Protein</b><span>carbs fill the rest</span></div><div class="ipills">${levels}</div></div>
        <div class="choice"><div class="ch"><b>Carb cycling</b><span>same week total</span></div>
          <div class="wk">${wk.map((x, i) => `<i class="t${CYCLE[i]}" style="height:${(x.c / mx) * 100}%"></i>`).join('')}</div>
          <div class="wl">${CYCLE.map((c) => `<span>${c}</span>`).join('')}</div>
          <div class="need">High +15% · Low −15% carbs · needs <b>Balanced or High</b> protein and not Sedentary</div>
          <ul class="cyc"><li><b>Short or over? Let it go.</b> Don't carry it to tomorrow; the week evens out.</li>
            <li><b>Exercise is expected on High days.</b> Set your weekly schedule so High lands on training days.</li></ul>
          <div class="cyct"><span class="h">Day</span><span class="h">Training</span><span class="h">Active kcal</span>
            <b class="tH">High</b><span>Hardest session: weights or intervals</span><span>300–500</span>
            <b class="tM">Med</b><span>Light session or steady cardio</span><span>200–300</span>
            <b class="tL">Low</b><span>Rest or a walk</span><span>under 150</span></div></div>
      </div>
      ${healthyDay(t)}
      <div class="card safe"><span class="ic">✓</span><span>Never below <b>${t.bmr.toLocaleString()} kcal</b> or <b>100 g</b> carbs<small>on any day, in any mode</small></span></div>`;
    $('#infoSheet').hidden = false;
  }
  // 2.5.104: how the numbers work together, in order of what matters most (fat floor: 20% of kcal).
  function healthyDay(t) {
    const floor = Math.round((t.kcal * 0.2) / 9); const row = (n, b, s, v) => `<div class="hrow"><span class="dot">${n}</span><span><b>${b}</b><small>${s}</small></span><em>${v}</em></div>`;
    return `<div class="card"><h3>A healthy day · in order</h3>
        ${row(1, 'Calories', 'judge by the week, not one day', `±10% of ${t.kcal.toLocaleString()}`)}
        ${row(2, 'Protein', `over is good, up to ~${Math.round(t.p * 1.2)} g`, `${t.p} g or more`)}
        ${row(3, 'Fat', 'under is fine, not below the low end · keep sat fat low', `${Math.min(floor, t.f)}–${t.f} g`)}
        ${row(4, 'Fibre', 'fills you up, eases night cravings', `${t.fb || 25} g or more`)}
        ${row(5, 'Carbs', `fill the rest, clean first${t.su ? ` · sugar under ${t.su} g` : ''}`, 'the rest')}
        <ul class="cyc"><li><b>Under on kcal?</b> 5–10% is fine. Big gaps day after day bring muscle loss and night cravings.</li>
          <li><b>Fat left over?</b> 1 g fat ≈ 2¼ g carbs: spend it on clean carb within your kcal. On Low days, veg or berries.</li></ul></div>`;
  }
  $('#modeInfo').addEventListener('click', () => openInfo(modeKey));
  $('#infoBtn').addEventListener('click', () => openInfo(keyOf(new Date())));

  // ---------- Tick-list menus (Grains & Co bowl, Starbucks food) → logged straight away, no AI ----------
  // Items live in lib/food_library.csv as "<Restaurant> - <Section>". Each section picks how a tap works (2.5.64):
  // 'one' = pick one (tap another to switch), 'on' = tick on/off, 'x2' = on → ×2 → off (only where doubling is real).
  const MENUS = {
    gc: { title: 'Grains & Co', pre: 'Grains & Co', add: 'Add bowl', sections: [['Base', 'Bases', 'on'], ['Protein', 'Proteins · tap again for double', 'x2'], ['Supplement', 'Supplements', 'on'], ['Dressing', 'Dressings', 'on']],
      name: () => 'Grains & Co bowl', notes: ['Grains & Co published values; sugar and fibre are Koala estimates.'], est: ['su', 'fb'] },
    sb: { title: 'Starbucks', pre: 'Starbucks', add: 'Add', rows: true, sections: [['Breakfast', 'Breakfast sets · with Tall brewed coffee · pick one', 'one'], ['Morning', 'Also in the morning', 'on'],
      ['Bakery', 'Bakery', 'on'], ['Lunch', 'Sandwiches & light bites', 'on'], ['Pies', 'Pies & quiche', 'on'], ['Desserts', 'Cakes & cookies', 'on']],
      name: (picked) => 'Starbucks ' + picked.map((x) => x.label + (x.n > 1 ? ` ×${x.n}` : '')).join(' + '),
      notes: ['Starbucks Singapore published values; Starbucks does not publish sugar.'], na: ['su'] },
    // 2.5.84: Krua Thai Mookata — owner-supplied estimates (not published), rows "Krua Thai - …" in lib/food_library.csv.
    kt: { title: 'Krua Thai Mookata*', intro: '*Estimated from menu photos, for a healthy way of ordering and eating.', pre: 'Krua Thai', add: 'Add', rows: true, sections: [['Salad', 'Salads', 'on', 'no peanuts · dressing left'],
      ['BBQ', 'BBQ', 'on', '¼ dip · no skin'], ['Noodle', 'Noodles', 'on', '50 ml soup · ¼ dip · less oil · no skin'],
      ['Single Plate', 'Single plate', 'on', 'less oil · ¼ dip · no skin, crispy kept'], ['Soup', 'Soup', 'on', '100 ml broth · herbs left · real order']],
      name: (picked) => 'Krua Thai ' + picked.map((x) => x.label + (x.n > 1 ? ` ×${x.n}` : '')).join(' + '),
      notes: ['Krua Thai Mookata estimates (not published).', 'Salads: no peanuts, leftover dressing not eaten.', 'BBQ: ¼ of the dipping sauce, skin not eaten.',
        'Noodles: 50 ml of soup, ¼ of any dipping sauce, less oil, no meat or crispy pork skin; ~g = cooked noodles only.',
        'Single plate: ~g = cooked rice; less oil; ¼ of any dipping sauce; separable skin skipped (e.g. R18 chicken), crispy pork and catfish kept (R01-2, R02-1, R03-2, R19); seafood = three 25 g prawns; R17: skin and fat layer skipped, clinging gravy only.',
        'Soup (from a real order): 130 g skinless chicken thigh/leg, 60 g mushrooms, 100 ml broth; 90 g aromatics, tomato and chili not eaten.'], est: ['kcal', 'p', 'f', 'c', 'su', 'fb'] },
    // 2.5.99: Colie Cafe (Malaysia) — build-your-own bowl from the owner's real order (weighed: chicken, broccoli, edamame).
    // A 5th section field gives the pick limits; 'half' = on → ½ → off (dressing on the side).
    cc: { title: 'Colie Cafe*', intro: '*Estimated from a real order, for a healthy way of ordering and eating.', pre: 'Colie Cafe', add: 'Add bowl',
      sections: [['Base', 'Base', 'one', '', { min: 1 }], ['Protein', 'Protein · pick 1', 'one', 'weighed', { min: 1 }], ['Side', 'Sides · pick 1–3', 'on', '', { min: 1, max: 3 }],
        ['Topping', 'Toppings · up to 5', 'on', '', { max: 5 }], ['Dressing', 'Dressing · tap again for ½', 'half', 'on the side', { max: 1 }]],
      name: (picked) => `Colie Cafe ${((picked.find((x) => x.sec === 'Protein') || {}).label || '').replace(/\s*\(.*$/, '')} bowl`.replace(/\s+/g, ' '),
      notes: ['Colie Cafe estimates (not published), from a real order: chicken, broccoli and edamame weighed; greens, cabbage and toppings estimated from the photo.',
        'Dressing: balsamic orange, ~25 ml cup (½ = half the cup).'], est: ['kcal', 'p', 'f', 'c', 'su', 'fb'] },
  };
  let menu = null; let menuPick = {}; let menuFrom = 'log'; // where ‹ goes back to
  const menuItems = (m, sec) => HOST_FOODS.filter((e) => e.cat === `${m.pre} - ${sec}`);
  const menuName = (m, e) => e.item.replace(new RegExp(`^${m.pre.replace(/[&]/g, '\\$&')}\\s+`), '');
  function renderMenu() {
    const m = menu;
    $('#gcTitle').textContent = m.title; $('#gcUse').textContent = m.add;
    $('#gcBody').innerHTML = (m.intro ? `<div class="sfnote">${esc(m.intro)}</div>` : '') + m.sections.map(([sec, label, , note]) => `<div class="eyebrow">${esc(label)}${note ? `<span class="secnote"> · ${esc(note)}</span>` : ''}</div>
      <div class="gcchips${m.rows ? ' rows' : ''}">${menuItems(m, sec).map((e) => { const n = menuPick[e.item] || 0;
        return `<button type="button" class="gcc${n ? ' on' : ''}" data-gc="${esc(e.item)}" data-sec="${esc(sec)}">${esc(menuName(m, e))}<small>${Math.round(e.kcal * (n === 0.5 ? 0.5 : 1))}</small>${n > 1 ? `<i>×${n}</i>` : n === 0.5 ? '<i>½</i>' : ''}</button>`; }).join('')}</div>`).join('');
    const t = { kcal: 0, p: 0, f: 0, c: 0 }; let count = 0;
    m.sections.forEach(([sec]) => menuItems(m, sec).forEach((e) => { const n = menuPick[e.item] || 0; count += n; ['kcal', 'p', 'f', 'c'].forEach((k) => { t[k] += n * e[k]; }); }));
    $('#gcTotal').innerHTML = count ? `<b>${Math.round(t.kcal)}</b> kcal · P ${r1(t.p)} · F ${r1(t.f)} · C ${r1(t.c)}` : 'Tap to add';
    $('#gcUse').disabled = !count;
  }
  function openMenu(id, from = 'log') { menu = MENUS[id]; menuFrom = from; menuPick = {}; renderMenu();
    $('#logSheet').hidden = true; $('#restSheet').hidden = true; $('#gcSheet').hidden = false; $('#gcSheet .sheet').scrollTop = 0; }
  const openGC = (from) => openMenu('gc', from);
  // Restaurants: each one opens its own menu builder.
  const RESTAURANTS = [{ id: 'gc', name: 'Grains & Co', sub: 'Custom bowl', emoji: '🥗', open: () => openMenu('gc', 'rest') },
    { id: 'sw', name: 'Subway', sub: 'Subs, wraps · breakfast · cookies', emoji: '🥖', open: () => openSW('rest') },
    { id: 'sb', name: 'Starbucks', sub: 'Breakfast, bakery, pies, cakes', emoji: '☕', open: () => openMenu('sb', 'rest') },
    { id: 'mc', name: "McDonald's", sub: 'Burgers, fries, drinks · all day', emoji: '🍟', open: () => openMC('rest') },
    { id: 'sf', name: "Stuff'd", sub: 'Kebab, burrito, quesadilla, daily bowl', emoji: '🥙', open: () => openSF('rest') },
    { id: 'yk', name: 'Ya Kun', sub: 'Kopi, teh, Milo · drinks', emoji: '🫖', open: () => openYK('rest') },
    { id: 'kt', name: 'Krua Thai Mookata*', sub: 'Salads, BBQ, noodles, rice plates, soup · *estimated', emoji: '🌶️', open: () => openMenu('kt', 'rest') },
    { id: 'cc', name: 'Colie Cafe*', sub: 'Build your own bowl · *estimated', emoji: '🥬', open: () => openMenu('cc', 'rest') }];
  $('#restBtn').addEventListener('click', () => {
    $('#restList').innerHTML = RESTAURANTS.map((r) => `<button class="frow" type="button" data-r="${r.id}"><span><b>${r.emoji} ${esc(r.name)}</b><small>${esc(r.sub)}</small></span><span class="plus1">›</span></button>`).join('');
    $('#logSheet').hidden = true; $('#restSheet').hidden = false;
  });
  $('#restList').addEventListener('click', (e) => { const b = e.target.closest('[data-r]'); if (b) RESTAURANTS.find((r) => r.id === b.dataset.r)?.open(); });
  $('#restBack').addEventListener('click', () => { $('#restSheet').hidden = true; $('#logSheet').hidden = false; });
  // ---------- McDonald's (Singapore): category → short rows, versions / sizes as chips → cart ----------
  // 2.5.55: tapping an item adds 1 to the cart and returns to the menu; "View cart" → − / + → Add to log.
  // Numbers: lib/food_library.csv "McDonald's - …" (mcdonalds.com.sg item pages, current as of Dec 2023).
  // Sugar isn't published: drinks use carbs − fibre (estimate), food shows "–". Sets/Happy Meals left out.
  // Row = [title, 'Label:Item|Label:Item'] (Item without "McDonald's "); one item without a label = a plain row.
  const MC = [
    { id: 'beef', e: '🍔', name: 'Beef burgers', sub: 'Big Mac, Quarter Pounder, Cheeseburger', groups: [['', [
      ['Hamburger', 'Hamburger'], ['Cheeseburger', 'Single:Cheeseburger|Double:Double Cheeseburger|Triple:Triple Cheeseburger'],
      ['Big Mac', 'Big Mac'], ['Quarter Pounder with Cheese', 'Single:Quarter Pounder with Cheese|Double:Double Quarter Pounder with Cheese']]]] },
    { id: 'chick', e: '🐔', name: 'Chicken & fish burgers', short: 'Chicken & fish', sub: 'McChicken, McSpicy, Filet-O-Fish', groups: [['', [
      ['McChicken', 'Regular:McChicken|Cheese:McChicken with Cheese|B.L.T:McChicken BLT'],
      ['McSpicy', 'Regular:McSpicy|Cheese:McSpicy with Cheese|B.L.T:McSpicy BLT|Double:Double McSpicy|Double cheese:Double McSpicy with Cheese'],
      ['Buttermilk Crispy Chicken', 'Buttermilk Crispy Chicken'], ['Filet-O-Fish', 'Single:Filet-O-Fish|Double:Double Filet-O-Fish']]]] },
    { id: 'pieces', e: '🍗', name: 'Nuggets, wings & McCrispy', short: 'Nuggets & McCrispy', sub: 'McNuggets, McWings, McCrispy fried chicken', groups: [['', [
      ['Chicken McNuggets', '6 pc:Chicken McNuggets (6pc)|9 pc:Chicken McNuggets (9pc)|20 pc:Chicken McNuggets (20pc)'],
      ['McWings 4 pc', 'McWings (4pc)'], ['McCrispy 2 pc', 'Signature:McCrispy Signature (2pc)|Spicy:McCrispy Spicy (2pc)'],
      ['McCrispy 6 pc (sharing)', 'Signature:McCrispy Signature (6pc)|Spicy:McCrispy Spicy (6pc)|Mix:McCrispy Mix (6pc)']]]] },
    { id: 'wrap', e: '🌯', name: 'Wraps & salads', sub: 'McWrap, Buttermilk Chicken Salad', groups: [['', [
      ['McWrap', 'Spicy chicken:Spicy Chicken McWrap|Buttermilk:Buttermilk Chicken McWrap'], ['Buttermilk Chicken Salad', 'Buttermilk Chicken Salad']]]] },
    { id: 'bf', e: '🍳', name: 'Breakfast', sub: 'McMuffins, hotcakes, Big Breakfast', groups: [['', [
      ['Egg McMuffin', 'Egg McMuffin'],
      ['Sausage McMuffin', 'Single:Sausage McMuffin|+ Egg:Sausage McMuffin with Egg|Double:Double Sausage McMuffin|Double + Egg:Double Sausage McMuffin with Egg'],
      ['Chicken Muffin', 'Plain:Chicken Muffin|+ Egg:Chicken Muffin with Egg'],
      ['Scrambled Egg Burger', 'Chicken:Scrambled Egg Burger with Chicken|Sausage:Scrambled Egg Burger with Sausage'],
      ['Breakfast Wrap', 'Chicken ham:Breakfast Wrap Chicken Ham|Chicken sausage:Breakfast Wrap Chicken Sausage'],
      ['Big Breakfast', 'Regular:Big Breakfast|Deluxe:Breakfast Deluxe'], ['Hotcakes', 'Plain:Hotcakes|+ Sausage:Hotcakes with Sausage']]]] },
    { id: 'sides', e: '🍟', name: 'Sides', sub: 'Fries, corn, hash brown, side salad', groups: [['', [
      ['French Fries', 'S:French Fries (Small)|M:French Fries (Medium)|L:French Fries (Large)'], ['Corn', 'Jr:Corn (Jr)|Regular:Corn (Regular)'],
      ['Hash Brown', 'Hash Brown'], ['Garden Side Salad', 'Garden Side Salad']]]] },
    { id: 'drinks', e: '🥤', name: 'Drinks', sub: 'Coke, Sprite, tea, MILO, McCafé', groups: [
      ['Soft drinks & tea', [
        ['Coca-Cola Less Sugar', 'S:Coca-Cola Less Sugar (Small)|M:Coca-Cola Less Sugar (Medium)|L:Coca-Cola Less Sugar (Large)'],
        ['Coca-Cola Zero Sugar', 'S:Coca-Cola Zero Sugar (Small)|M:Coca-Cola Zero Sugar (Medium)|L:Coca-Cola Zero Sugar (Large)'],
        ['Sprite', 'S:Sprite (Small)|M:Sprite (Medium)|L:Sprite (Large)'],
        ['Iced Lemon Tea', 'S:Iced Lemon Tea (Small)|M:Iced Lemon Tea (Medium)'], ['Jasmine Green Tea', 'S:Jasmine Green Tea (Small)|M:Jasmine Green Tea (Medium)'],
        ['Iced MILO', 'S:Iced MILO (Small)|M:Iced MILO (Medium)'], ['Kiyo Grape Juice', 'Kiyo Grape Juice'], ['Low-Fat Hi-Calcium Milk', 'Low-Fat Hi-Calcium Milk'],
        ['Oatside oat milk', 'Original:Oatside Original Oat Milk|Chocolate:Oatside Chocolate Oat Milk'], ['Ice Mountain Water', 'Ice Mountain Water']]],
      ['McCafé & hot', [
        ['Coffee', 'Premium roast:Premium Roast Coffee|Americano:Americano|Iced Americano:Iced Americano'], ['Latte', 'Hot:Latte|Iced:Iced Latte'],
        ['Cappuccino', 'Cappuccino'], ['Hot MILO', 'Hot MILO'], ['Hot Tea', 'Hot Tea'],
        ['Frappé (medium)', 'Caramel:Caramel Frappe (Medium)|Mocha:Mocha Frappe (Medium)|Double choc:Double Chocolate Frappe (Medium)']]]] },
    { id: 'dess', e: '🍦', name: 'Desserts', sub: 'Cones, sundaes, McFlurry, apple pie', groups: [['', [
      ['Cone', 'Vanilla:Vanilla Cone|Strawberry:Strawberry Cone'], ['ChocoCone', 'Classic:ChocoCone|Strawberry:Strawberry ChocoCone'],
      ['Sundae', 'Strawberry:Strawberry Sundae|Strawberry Bliss:Strawberry Bliss Sundae'], ['Hot Fudge Sundae', 'Classic:Hot Fudge Sundae|Strawberry:Strawberry Hot Fudge Sundae'],
      ['McFlurry', 'OREO:OREO McFlurry|Strawberry OREO:Strawberry OREO McFlurry'], ['Apple Pie', 'Apple Pie']]]] },
    { id: 'sauce', e: '🥫', name: 'Sauces & extras', sub: 'BBQ, curry, honey mustard, syrup, butter', groups: [['', [
      ['Sauces & dressing', 'BBQ:Barbeque Sauce|Curry:Curry Sauce|Honey mustard:Honey Mustard Sauce|Sesame dressing:Roasted Sesame Dressing'],
      ['Hotcake extras', 'Syrup:Hotcake Syrup|Butter:Whipped Butter']]]] },
  ];
  const MCF = {}; HOST_FOODS.filter((e) => /^McDonald's - /.test(e.cat || '')).forEach((e) => { MCF[e.item.replace(/^McDonald's /, '')] = e; });
  const mcVars = (spec) => spec.split('|').map((x) => { const i = x.indexOf(':'); return i < 0 ? { label: '', item: x } : { label: x.slice(0, i), item: x.slice(i + 1) }; }).filter((v) => MCF[v.item]);
  let mcView = 'cats'; let mcPrev = 'cats'; let mcPick = {}; let mcFrom = 'log'; let mcQ = '';
  const mcItems = () => Object.keys(mcPick).filter((k) => mcPick[k] && MCF[k]);
  function mcTotal() {
    const t = { kcal: 0, p: 0, f: 0, c: 0, su: 0, fb: 0 }; let n = 0;
    mcItems().forEach((k) => { const q = mcPick[k]; n += q; KEYS.forEach((x) => { t[x] += num(MCF[k][x]) * q; }); });
    return { t, n };
  }
  const mcCount = (cat) => cat.groups.reduce((a, [, rows]) => a + rows.reduce((b, [, spec]) => b + mcVars(spec).reduce((c, v) => c + (mcPick[v.item] || 0), 0), 0), 0);
  function mcRow([title, spec]) {
    const vs = mcVars(spec); if (!vs.length) return '';
    const m = (e) => `P ${r1(e.p)} · F ${r1(e.f)} · C ${r1(e.c)}`;
    if (vs.length === 1 && !vs[0].label) {
      const e = MCF[vs[0].item]; const q = mcPick[vs[0].item] || 0;
      return `<button type="button" class="mci one${q ? ' on' : ''}" data-mc="${esc(vs[0].item)}"><span><b>${esc(title)}</b>${q ? `<small>${m(e)}</small>` : ''}</span><em>${Math.round(e.kcal)} kcal</em>${q > 1 ? `<i>×${q}</i>` : ''}</button>`;
    }
    const ks = vs.map((v) => Math.round(MCF[v.item].kcal)); const lo = Math.min(...ks); const hi = Math.max(...ks);
    const on = vs.filter((v) => mcPick[v.item]);
    return `<div class="mci"><div class="mch"><b>${esc(title)}</b><em>${lo === hi ? lo : lo + '–' + hi} kcal</em></div>
      <div class="gcchips">${vs.map((v) => { const q = mcPick[v.item] || 0;
        return `<button type="button" class="gcc${q ? ' on' : ''}" data-mc="${esc(v.item)}">${esc(v.label)}<small>${Math.round(MCF[v.item].kcal)}</small>${q > 1 ? `<i>×${q}</i>` : ''}</button>`; }).join('')}</div>
      ${on.map((v) => `<small class="mcm">${esc(v.label)} · ${m(MCF[v.item])}</small>`).join('')}</div>`;
  }
  function renderMC() {
    const cat = MC.find((c) => c.id === mcView);
    $('#mcTitle').textContent = mcView === 'review' ? 'Your cart' : cat ? (cat.short || cat.name) : "McDonald's";
    const { t, n } = mcTotal();
    let h = '';
    if (mcView === 'review') {
      h = `<div class="card flist">${mcItems().map((k) => { const e = MCF[k]; const q = mcPick[k];
        return `<div class="frow mcline"><span><b>${esc(k)}</b><small>${Math.round(e.kcal * q)} kcal · P ${r1(e.p * q)} · F ${r1(e.f * q)} · C ${r1(e.c * q)}</small></span><span class="mcq"><button type="button" data-mcq="-1" data-k="${esc(k)}" aria-label="One less">${q > 1 ? '−' : '✕'}</button><b>${q}</b><button type="button" data-mcq="1" data-k="${esc(k)}" aria-label="One more">+</button></span></div>`; }).join('')
        || '<div class="frow"><span class="muted">Your cart is empty</span></div>'}</div>
        <div class="naim mctot"><span>kcal<b>${Math.round(t.kcal)}</b></span><span>Protein<b>${r1(t.p)} g</b></span><span>Fat<b>${r1(t.f)} g</b></span><span>Carbs<b>${r1(t.c)} g</b></span></div>`;
    } else if (cat) {
      h = cat.groups.map(([g, rows]) => (g ? `<div class="eyebrow">${esc(g)}</div>` : '') + rows.map(mcRow).join('')).join('');
    } else {
      const q = mcQ.trim().toLowerCase();
      h = `<label class="search"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="m16 16 4 4"/></svg><input id="mcQ" type="search" placeholder="Search McDonald's" autocomplete="off" value="${esc(mcQ)}"></label>`;
      if (q) {
        const words = q.split(/\s+/);
        const rows = MC.flatMap((c) => c.groups.flatMap(([, rs]) => rs)).filter(([title, spec]) => { const s = (title + ' ' + spec).toLowerCase(); return words.every((w) => s.includes(w)); });
        h += `<div id="mcRes">${rows.map(mcRow).join('') || '<div class="muted small" style="text-align:center;padding:12px">No match</div>'}</div>`;
      } else {
        h += `<div id="mcRes"><div class="card flist">${MC.map((c) => { const k = mcCount(c);
          return `<button class="frow mccat" type="button" data-mccat="${c.id}"><span class="mce">${c.e}</span><span class="mcn"><b>${esc(c.name)}</b><small>${esc(c.sub)}</small></span>${k ? `<span class="mcb">${k}</span>` : ''}<span class="chev">›</span></button>`; }).join('')}</div>
          <div class="nfoot">McDonald's Singapore published values (Dec 2023). Sugar isn't published: drinks are estimated from carbs.</div></div>`;
      }
    }
    if (mcView === 'cats' && $('#mcQ') && document.activeElement === $('#mcQ')) { // typing: keep the box (and keyboard), redraw the results only
      const tmp = document.createElement('div'); tmp.innerHTML = h; $('#mcRes').replaceWith(tmp.querySelector('#mcRes'));
    } else $('#mcBody').innerHTML = h;
    $('#mcTray').innerHTML = mcView === 'review'
      ? `<button class="btn primary big" type="button" id="mcAdd"${n ? '' : ' disabled'}>Add to log · ${Math.round(t.kcal).toLocaleString()} kcal</button>`
      : n ? `<button type="button" class="mctray" id="mcOpen"><span><b>${n} item${n > 1 ? 's' : ''} · ${Math.round(t.kcal).toLocaleString()} kcal</b><small>P ${r1(t.p)} · F ${r1(t.f)} · C ${r1(t.c)}</small></span><span class="mcgo">View cart ›</span></button>`
        : '<div class="mctray empty">Tap an item to add it to your cart</div>';
  }
  function openMC(from = 'log') { mcFrom = from; mcView = 'cats'; mcPick = {}; mcQ = ''; renderMC(); closeSheets(); $('#mcSheet').hidden = false; }
  $('#mcBody').addEventListener('click', (e) => {
    const c = e.target.closest('[data-mccat]'); if (c) { mcView = c.dataset.mccat; renderMC(); $('#mcSheet .sheet').scrollTop = 0; return; }
    const x = e.target.closest('[data-mcq]'); // cart: − / +, − on the last one removes it
    if (x) { const k = x.dataset.k; mcPick[k] = Math.min(9, (mcPick[k] || 0) + Number(x.dataset.mcq)); if (mcPick[k] <= 0) delete mcPick[k]; renderMC(); return; }
    const b = e.target.closest('[data-mc]'); if (!b) return;
    // Tap an item = 1 more in the cart, then back to the McDonald's menu (like the McDonald's app).
    const k = b.dataset.mc; mcPick[k] = Math.min(9, (mcPick[k] || 0) + 1);
    mcView = 'cats'; mcQ = ''; renderMC(); $('#mcSheet .sheet').scrollTop = 0;
    toast(`Added ${k}${mcPick[k] > 1 ? ` · ×${mcPick[k]}` : ''}`, 1600);
  });
  $('#mcBody').addEventListener('input', (e) => { if (e.target.id === 'mcQ') { mcQ = e.target.value; renderMC(); } });
  $('#mcTray').addEventListener('click', (e) => {
    if (e.target.closest('#mcOpen')) { mcPrev = mcView; mcView = 'review'; renderMC(); return; }
    if (!e.target.closest('#mcAdd')) return;
    const keys = mcItems(); if (!keys.length) return;
    const items = []; const total = { kcal: 0, p: 0, f: 0, c: 0, su: 0, fb: 0 };
    keys.forEach((k) => { const e = MCF[k]; const q = mcPick[k]; const it = { item: k + (q > 1 ? ` ×${q}` : '') };
      KEYS.forEach((x) => { it[x] = x === 'kcal' ? Math.round(e[x] * q) : r1(e[x] * q); total[x] += e[x] * q; }); items.push(it); });
    KEYS.forEach((x) => { total[x] = x === 'kcal' ? Math.round(total[x]) : r1(total[x]); });
    const drinks = keys.some((k) => MCF[k].cat === "McDonald's - Drinks"); const food = keys.some((k) => MCF[k].cat !== "McDonald's - Drinks");
    const name = "McDonald's " + keys.map((k) => k + (mcPick[k] > 1 ? ` ×${mcPick[k]}` : '')).join(' + ');
    const entry = { id: newId(), at: new Date().toISOString(), name, input: '', items, total, confidence: 'high', model: 'restaurant',
      notes: ["McDonald's Singapore published values (Dec 2023). Sugar isn't published" + (drinks ? '; drink sugar is estimated from carbs.' : '.')] };
    // Food sugar is unknown: show "–" unless a sweet drink gives an estimate (then it counts the drinks only).
    if (drinks && total.su > 0) { entry.est = ['su']; if (food) entry.notes.push('Sugar counts the drinks only.'); } else entry.na = ['su'];
    closeSheets(); addEntry(entry, dayKey(), `${name} · ${total.kcal} kcal`);
  });
  $('#mcBack').addEventListener('click', () => {
    if (mcView === 'review') { mcView = mcPrev === 'review' ? 'cats' : mcPrev; renderMC(); return; }
    if (mcView !== 'cats') { mcView = 'cats'; renderMC(); return; }
    if (Object.values(mcPick).some((n) => n > 0) && !confirm('Leave without adding? Your cart will be cleared.')) return;
    $('#mcSheet').hidden = true; $(mcFrom === 'rest' ? '#restSheet' : '#logSheet').hidden = false;
  });
  $('#gcBody').addEventListener('click', (e) => {
    const b = e.target.closest('[data-gc]'); if (!b) return; const k = b.dataset.gc; const n = menuPick[k] || 0;
    const sec = menu.sections.find(([x]) => x === b.dataset.sec); const how = (sec && sec[2]) || 'on';
    const max = sec && sec[4] && sec[4].max; const inSec = () => menuItems(menu, sec[0]).filter((x) => menuPick[x.item]).length;
    if (how === 'one') { menuItems(menu, sec[0]).forEach((x) => { delete menuPick[x.item]; }); if (!n) menuPick[k] = 1; } // tap the picked one again to clear
    else if (!n && max && inSec() >= max) { toast(`Up to ${max} · tap one to remove it first`); return; }
    else if (how === 'x2') menuPick[k] = (n + 1) % 3;
    else if (how === 'half') menuPick[k] = n === 1 ? 0.5 : n ? 0 : 1; // 2.5.99: full → ½ → off
    else menuPick[k] = n ? 0 : 1;
    renderMenu();
  });
  // Add: published numbers, added up here — logged straight away, no AI call.
  $('#gcUse').addEventListener('click', () => {
    const m = menu; const items = []; const picked = []; const total = { kcal: 0, p: 0, f: 0, c: 0, su: 0, fb: 0 };
    const short = m.sections.find(([sec, , , , lim]) => lim && lim.min && menuItems(m, sec).filter((e) => menuPick[e.item]).length < lim.min);
    if (short) { toast(short[4].min === 1 && short[2] === 'one' ? `Pick a ${short[0].toLowerCase()}` : `Pick at least ${short[4].min} ${short[0].toLowerCase()}`); return; }
    m.sections.forEach(([sec]) => menuItems(m, sec).filter((e) => menuPick[e.item]).forEach((e) => {
      const n = menuPick[e.item]; const label = menuName(m, e); picked.push({ label, n, sec });
      const w = parseSize(e.serving).w; const it = { item: label + (n > 1 ? ` ×${n}` : n === 0.5 ? ' ½' : '') };
      if (w) { it.amount = r1(w * n); it.unit = parseSize(e.serving).unit === 'ml' ? 'ml' : 'g'; }
      KEYS.forEach((k) => { it[k] = k === 'kcal' ? Math.round(e[k] * n) : r1(e[k] * n); total[k] += e[k] * n; });
      items.push(it);
    }));
    if (!items.length) return;
    KEYS.forEach((k) => { total[k] = k === 'kcal' ? Math.round(total[k]) : r1(total[k]); });
    const name = m.name(picked); const est = new Set(m.est || []); const notes = m.notes.slice();
    // A few items have no published fibre (2.5.65): their fibre is our estimate, said per item.
    const estFb = m.sections.flatMap(([sec]) => menuItems(m, sec).filter((e) => menuPick[e.item] && e.est.includes('fb')).map((e) => menuName(m, e)));
    if (estFb.length) { est.add('fb'); notes.push(`Fibre for ${estFb.join(', ')} is an estimate (not published).`); }
    const entry = { id: newId(), at: new Date().toISOString(), name, input: '', items, total,
      notes, confidence: 'high', model: 'restaurant', est: [...est] };
    if (m.na) entry.na = m.na.slice();
    closeSheets(); addEntry(entry, dayKey(), `${name} · ${total.kcal} kcal`);
  });
  $('#gcBack').addEventListener('click', () => { if (Object.values(menuPick).some((n) => n > 0) && !confirm('Leave without adding? Your picks will be cleared.')) return; $('#gcSheet').hidden = true; $(menuFrom === 'rest' ? '#restSheet' : '#logSheet').hidden = false; });

  // ---------- Subway builder (Subway Singapore published values) → logged straight away ----------
  // Components live in lib/food_library.csv ("Subway - …"); a sub = bread + filling + cheese + sauces + veggies.
  // Footlong = everything ×2 (Subway's own rule). Sauce "Little" = half of each chosen sauce.
  const SW = {}; HOST_FOODS.filter((e) => /^Subway - /.test(e.cat || '')).forEach((e) => { SW[e.item.replace(/^Subway /, '')] = e; });
  const swList = (cat) => HOST_FOODS.filter((e) => e.cat === 'Subway - ' + cat).map((e) => e.item.replace(/^Subway /, ''));
  const STD = ['Lettuce', 'Tomato', 'Cucumber', 'Onion', 'Green Pepper'];
  const sub = (n, fill, sa = [], o = {}) => ({ n, fill, sa, ch: o.ch === undefined ? 'Cheese Slice' : o.ch, veg: [...(o.vb || STD), ...(o.veg || [])], br: o.br || 'Wheat Bread', nb: !!o.nb, vmax: o.vmax || 0 });
  // 2.5.106: Wondersub (Subway Singapore, Oct 2026, limited time): no bread, 2 chicken breast patties, cheese slice, up to 3 veggies, a sauce. One size.
  const SW_SUBS = {
    bf: [sub('Loaded Breakfast', { 'Rotisserie-Style Chicken': 1, 'Egg Omelette Patty': 1 }, [], { vb: ['Lettuce', 'Tomato'], veg: ['Mushroom'] }),
      sub('Chicken Avo', { 'Roasted Chicken Breast Patty': 1 }, [], { vb: ['Lettuce', 'Tomato'], veg: ['Avocado'] }),
      sub('Omelette & Cheese', { 'Egg Omelette Patty': 1 }, [], { vb: ['Lettuce', 'Tomato'] }),
      sub('Chicken Ham & Cheese', { 'Chicken Ham': 1 }, [], { vb: ['Lettuce', 'Tomato'] }),
      sub('Mushroom & Omelette', { 'Egg Omelette Patty': 1 }, [], { vb: ['Lettuce', 'Tomato'], veg: ['Mushroom'] })],
    day: [sub('Wondersub', { 'Roasted Chicken Breast Patty': 2 }, [], { nb: true, vb: ['Lettuce', 'Tomato', 'Cucumber'], vmax: 3 }),
      sub('Beef Brisket', { 'Beef Brisket': 1 }, ['Chipotle Southwest']),
      sub('Cheesy Chicken BLT', { 'Chicken Bacon': 2, 'Cheese Slice': 1 }),
      sub('Chicken Bacon Ranch', { 'Roasted Chicken Breast Patty': 1, 'Chicken Bacon': 1 }, ['Ranch'], { veg: ['Pickle'] }),
      sub('Chicken Chorizo', { 'Chicken Chorizo': 1 }, ['Chipotle Southwest']),
      sub('Chicken Delite', { 'Chicken Strips': 1 }, ['Chipotle Southwest']),
      sub('Chicken Ham', { 'Chicken Ham': 1 }, ['Honey Mustard']),
      sub('Chicken Teriyaki', { 'Chicken Teriyaki': 1 }, [], { br: 'Honey Oat Bread' }),
      sub('Cold Cut Trio', { 'Cold Cut Trio Meats': 1 }, ['Mayonnaise']),
      sub('Egg Mayo', { 'Egg Mayo': 1 }),
      sub('Falafel', { Falafel: 1 }, ['Ranch'], { ch: '' }),
      sub('Fiery Rotisserie-Style Chicken', { 'Fiery Rotisserie-Style Chicken': 1 }, ['Spicy Mayo', 'Chipotle Southwest'], { veg: ['Corn', 'Jalapeno'] }),
      sub('Italian B.M.T.', { 'Italian B.M.T. Meats': 1 }, ['Chipotle Southwest']),
      sub('Mushroom Delite', {}, ['Caesar Dressing'], { ch: '', veg: ['Mushroom'] }),
      sub('Roasted Chicken Breast', { 'Roasted Chicken Breast Patty': 1 }),
      sub('Roasted Chicken Thigh', { 'Roasted Chicken Thigh': 1 }, ['Ranch']),
      sub('Rotisserie-Style Chicken', { 'Rotisserie-Style Chicken': 1 }, ['Chipotle Southwest'], { ch: 'Mozzarella', veg: ['Pickle'], br: 'Parmesan Oregano Bread' }),
      sub('Spicy Beef Taco', { 'Spicy Beef Taco': 1 }),
      sub('Subway Melt', { 'Melt Meats': 1 }, ['Yellow Mustard']),
      sub('Tuna Mayo', { 'Tuna Mayo': 1 }),
      sub('Veggie Delite', {}, ['Sweet Onion'], { ch: '', veg: ['Mixed Greens', 'Corn', 'Olive', 'Jalapeno', 'Pickle'] })],
  };
  const SIZES = [['6', '6-inch'], ['12', 'Footlong'], ['wrap', 'Wrap']];
  let sw = {}; let swFrom = 'log';
  // One build → item rows ({item, amount, unit, kcal…}) + total. b: { mode, sub, size, bread, cheese, sauces:Set, little, veg:Set }
  function swRows(b) {
    const s = SW_SUBS[b.mode].find((x) => x.n === b.sub); if (!s) return null;
    const m = !s.nb && b.size === '12' ? 2 : 1; const rows = [];
    const add = (label, name, n) => { const e = SW[name]; if (!e || !n) return; const r = { item: label, n, e }; rows.push(r); };
    if (!s.nb) add(b.size === 'wrap' ? 'Wheat Wrap' : `${b.bread} (${b.size === '12' ? 'footlong' : '6-inch'})`, b.size === 'wrap' ? 'Wheat Wrap' : b.bread, m);
    Object.entries(s.fill).forEach(([k, n]) => add(k + (n * m > 1 ? ` ×${n * m}` : ''), k, n * m));
    if (b.cheese) add(b.cheese + (m > 1 ? ' ×2' : ''), b.cheese, m);
    swList('Sauce').filter((k) => b.sauces.has(k)).forEach((k) => add(k + (b.little ? ' (little)' : ''), k, m * (b.little ? 0.5 : 1)));
    const out = rows.map(({ item, n, e }) => { const it = { item, amount: r1((parseSize(e.serving).w || 0) * n), unit: 'g' };
      KEYS.forEach((k) => { it[k] = e[k] * n; }); return it; });
    const vs = swList('Veggie').filter((k) => b.veg.has(k));
    if (vs.length) { const it = { item: 'Veggies: ' + vs.join(', ').toLowerCase(), amount: 0, unit: 'g' }; KEYS.forEach((k) => { it[k] = 0; });
      vs.forEach((k) => { const e = SW[k]; it.amount += (parseSize(e.serving).w || 0) * m; KEYS.forEach((x) => { it[x] += e[x] * m; }); });
      it.amount = r1(it.amount); out.push(it); }
    const total = {}; KEYS.forEach((k) => { total[k] = out.reduce((a, it) => a + it[k], 0); });
    out.forEach((it) => KEYS.forEach((k) => { it[k] = k === 'kcal' ? Math.round(it[k]) : r1(it[k]); }));
    KEYS.forEach((k) => { total[k] = k === 'kcal' ? Math.round(total[k]) : r1(total[k]); });
    return { items: out, total, s };
  }
  const swDefault = (s) => ({ cheese: s.ch, sauces: new Set(s.sa), veg: new Set(s.veg), bread: s.br });
  // 2.5.107: Cookies, à la carte (Subway Singapore Aug 2026 guide; Cookie & Cream from its Oct 2025 product guide). Tap adds one, up to 3, then off.
  function ckRows(b) {
    const items = swList('Cookie').filter((k) => b.ck[k]).map((k) => { const e = SW[k]; const n = b.ck[k]; const it = { item: k + (n > 1 ? ` ×${n}` : ''), amount: 45 * n, unit: 'g' };
      KEYS.forEach((x) => { it[x] = x === 'kcal' ? Math.round(e[x] * n) : r1(e[x] * n); }); return it; });
    if (!items.length) return null;
    const total = {}; KEYS.forEach((x) => { const v = items.reduce((a, it) => a + it[x], 0); total[x] = x === 'kcal' ? Math.round(v) : r1(v); });
    return { items, total };
  }
  function renderSW() {
    const b = sw;
    if (b.mode === 'ck') {
      const seg0 = '<div class="seg three"><button type="button" data-swm="bf" aria-pressed="false">Breakfast</button><button type="button" data-swm="day" aria-pressed="false">All day</button><button type="button" data-swm="ck" aria-pressed="true">Cookies</button></div>';
      $('#swBody').innerHTML = seg0 + `<div class="eyebrow">Cookies<span> · 45 g each · tap again for more</span></div><div class="gcchips">${swList('Cookie').map((k) => { const n = b.ck[k] || 0;
        return `<button type="button" class="gcc${n ? ' on' : ''}" data-swk="${esc(k)}">${esc(k.replace(/ Cookie$/, ''))}${n > 1 ? ` ×${n}` : ''}<small>${Math.round(SW[k].kcal)}</small></button>`; }).join('')}</div>`
        + '<p class="small muted swnb">Each has 5–6 g sat fat. Cookie &amp; Cream was a limited item.</p>';
      const r = ckRows(b); $('#swTotal').innerHTML = r ? `<b>${r.total.kcal}</b> kcal · P ${r.total.p} · F ${r.total.f} · C ${r.total.c}` : 'Pick a cookie'; $('#swUse').disabled = !r; return;
    } const cur = SW_SUBS[b.mode].find((x) => x.n === b.sub); const nb = !!cur?.nb; const m = !nb && b.size === '12' ? 2 : 1; const amt = m * (b.little ? 0.5 : 1);
    const chip = (attr, v, on, label, kc) => `<button type="button" class="gcc${on ? ' on' : ''}" ${attr}="${esc(v)}">${esc(label)}${kc === '' ? '' : `<small>${Math.round(kc)}</small>`}</button>`;
    const seg = (attr, opts, cur, cls = '') => `<div class="seg ${cls}">${opts.map(([v, l, dis]) => `<button type="button" ${attr}="${v}" aria-pressed="${v === cur}"${dis ? ' disabled' : ''}>${l}</button>`).join('')}</div>`;
    const subs = SW_SUBS[b.mode].map((s) => { const r = swRows({ ...b, sub: s.n, ...swDefault(s), little: false, bread: b.size === 'wrap' ? '' : s.br });
      return chip('data-sws', s.n, b.sub === s.n, s.n, r.total.kcal); }).join('');
    $('#swBody').innerHTML = seg('data-swm', [['bf', 'Breakfast'], ['day', 'All day'], ['ck', 'Cookies']], b.mode, 'three')
      + `<div class="eyebrow">Sub</div><div class="gcchips">${subs}</div>`
      + (nb ? '<p class="small muted swnb">No bread: 2 chicken breast patties hold it together · one size</p>' : `<div class="eyebrow">Size</div>` + seg('data-swz', SIZES.map(([v, l]) => [v, l, b.mode === 'bf' && v !== 'wrap']), b.size, 'three'))
      + (b.size === 'wrap' || nb ? '' : `<div class="eyebrow">Bread</div><div class="gcchips">${swList('Bread').filter((k) => k !== 'Wheat Wrap').map((k) => chip('data-swb', k, b.bread === k, k.replace(/ Bread$/, ''), SW[k].kcal * m)).join('')}</div>`)
      + `<div class="eyebrow">Cheese</div><div class="gcchips">${chip('data-swc', '', !b.cheese, 'None', '')}${swList('Cheese').map((k) => chip('data-swc', k, b.cheese === k, k, SW[k].kcal * m)).join('')}</div>`
      + `<div class="eyebrow">Sauces</div><div class="gcchips">${swList('Sauce').map((k) => chip('data-swa', k, b.sauces.has(k), k, SW[k].kcal * amt)).join('')}</div>`
      + `<div class="eyebrow swamt">Sauce amount<span>applies to all sauces</span></div>` + seg('data-swl', [['1', 'Little (½)'], ['0', 'Normal']], b.little ? '1' : '0')
      + `<div class="eyebrow">Veggies${cur?.vmax ? `<span> · up to ${cur.vmax}</span>` : ''}</div><div class="gcchips">${swList('Veggie').map((k) => chip('data-swv', k, b.veg.has(k), k, SW[k].kcal * m)).join('')}</div>`;
    const r = swRows(b);
    $('#swTotal').innerHTML = r ? `<b>${r.total.kcal}</b> kcal · P ${r.total.p} · F ${r.total.f} · C ${r.total.c}` : 'Pick a sub';
    $('#swUse').disabled = !r;
  }
  function swMode(mode) { if (mode === 'ck') { sw = { mode, ck: {} }; return; } sw = { mode, sub: null, size: mode === 'bf' ? 'wrap' : '6', bread: 'Wheat Bread', cheese: 'Cheese Slice', sauces: new Set(), little: false, veg: new Set(mode === 'bf' ? ['Lettuce', 'Tomato'] : STD) }; }
  function openSW(from = 'log') { swFrom = from; swMode(new Date().getHours() < 11 ? 'bf' : 'day'); renderSW();
    $('#logSheet').hidden = true; $('#restSheet').hidden = true; $('#swSheet').hidden = false; $('#swSheet .sheet').scrollTop = 0; }
  $('#swBody').addEventListener('click', (e) => {
    const t = e.target.closest('button'); if (!t || t.disabled) return; const d = t.dataset;
    if (d.swm) { if (d.swm !== sw.mode) swMode(d.swm); }
    else if (d.swk) { const n = (sw.ck[d.swk] || 0) + 1; sw.ck = { ...sw.ck, [d.swk]: n > 3 ? 0 : n }; }
    else if (d.sws) { const s = SW_SUBS[sw.mode].find((x) => x.n === d.sws); sw.sub = s.n; Object.assign(sw, swDefault(s)); }
    else if (d.swz) { sw.size = d.swz; const s = SW_SUBS[sw.mode].find((x) => x.n === sw.sub); if (sw.size !== 'wrap' && !SW[sw.bread]) sw.bread = s ? s.br : 'Wheat Bread'; }
    else if (d.swb) sw.bread = d.swb;
    else if (d.swc !== undefined) sw.cheese = d.swc;
    else if (d.swa) { sw.sauces.has(d.swa) ? sw.sauces.delete(d.swa) : sw.sauces.add(d.swa); }
    else if (d.swl) sw.little = d.swl === '1';
    else if (d.swv) { const s = SW_SUBS[sw.mode].find((x) => x.n === sw.sub);
      if (sw.veg.has(d.swv)) sw.veg.delete(d.swv); else if (s?.vmax && sw.veg.size >= s.vmax) { toast(`Up to ${s.vmax} veggies · tap one to remove it first`); return; } else sw.veg.add(d.swv); }
    else return;
    renderSW();
  });
  $('#swUse').addEventListener('click', () => {
    if (sw.mode === 'ck') { const c = ckRows(sw); if (!c) return; const n = Object.values(sw.ck).reduce((a, x) => a + x, 0);
      const name = n === 1 ? `Subway ${c.items[0].item}` : `Subway cookies ×${n}`;
      closeSheets(); addEntry({ id: newId(), at: new Date().toISOString(), name, input: '', items: c.items, total: c.total, notes: ['Subway Singapore published values.'], confidence: 'high', model: 'restaurant', est: [] }, dayKey(), `${name} · ${c.total.kcal} kcal`); return; }
    const r = swRows(sw); if (!r) return;
    const name = r.s.nb ? `Subway ${sw.sub}` : `Subway ${sw.sub} (${SIZES.find((z) => z[0] === sw.size)[1]})`;
    const entry = { id: newId(), at: new Date().toISOString(), name, input: '', items: r.items, total: r.total,
      notes: ['Subway Singapore published values.'], confidence: 'high', model: 'restaurant', est: [] };
    closeSheets(); addEntry(entry, dayKey(), `${name} · ${r.total.kcal} kcal`);
  });
  $('#swBack').addEventListener('click', () => { $('#swSheet').hidden = true; $(swFrom === 'rest' ? '#restSheet' : '#logSheet').hidden = false; });

  // ---------- Stuff'd builder (2.5.59): kebab / burrito / quesadilla / daily bowl from official per-part values ----------
  // Numbers: lib/food_library.csv "Stuff'd - …" (stuffd.com/sg/nutrition calculator). Limits follow Stuff'd's own
  // ordering app: wrap 1, main 1, salad ≤ 5 (all ticked by default), toppings ≤ 5, sauces ≤ 2 (same one twice OK), add-ons ≤ 3 in total
  // (chicken / beef / cheese / guacamole / hummus; tap again for ×2, ×3). Add-on chicken / beef = one main portion.
  // Nacho Chips (side, not in their nutrition table): Koala estimate = ~50 g tortilla chips + their salsa and sour cream.
  // "Meal it" set left out.
  const SF = {}; HOST_FOODS.filter((e) => /^Stuff'd - /.test(e.cat || '')).forEach((e) => { SF[e.item.replace(/^Stuff'd /, '')] = e; });
  SF['Nacho Chips'] = { kcal: 300, p: 4.5, f: 16.5, c: 35, su: 1.5, fb: 3 }; // estimate, not Stuff'd's
  const SF_SAL = ['Iceberg Lettuce', 'Cabbage', 'Tomatoes', 'Cucumbers', 'Onions'];
  const SF_SAL2 = ['Iceberg Lettuce', 'Tomato Salsa', 'Sour Cream'];
  const SF_MAIN = ['Chicken', 'Beef', 'Ultimate (Chicken & Beef)', 'Beef Birria'];
  const SF_SAUCE = ['Yuzu Sesame', 'Wasabi Mayo', 'Habanero', 'Honey Mustard', 'Sweet Thai Sauce', 'Smoky BBQ', 'Mayo Cucumber', 'Mayonnaise', 'Roasted Sesame'];
  const SF_ADD = ['Chicken', 'Beef', 'Cheese', 'Guacamole', 'Hummus'];
  const SF_TYPES = {
    kebab: { name: 'Kebab', wrap: ['10-inch Tortilla', '10-inch Wholemeal Tortilla'], main: SF_MAIN, sal: SF_SAL, top: [], add: SF_ADD },
    burrito: { name: 'Burrito', wrap: ['12-inch Tortilla', '12-inch Wholemeal Tortilla'], main: [...SF_MAIN, 'Vegetarian Guacamole', 'Vegetarian Hummus'], sal: SF_SAL2,
      top: ['Cilantro Rice', 'Black Beans', 'Butter Corn', 'Mashed Potato', 'Couscous'], add: SF_ADD },
    quesadilla: { name: 'Quesadilla', wrap: ['12-inch Tortilla', '12-inch Wholemeal Tortilla'], fixed: ['Cheese'], main: SF_MAIN, sal: SF_SAL2, top: [], add: SF_ADD },
    bowl: { name: 'Daily Bowl', wrap: [], main: ['Chicken', 'Beef', 'Salmon', 'Beef Birria', 'Ultimate (Chicken & Beef)', 'Vegetarian Guacamole', 'Vegetarian Hummus'], sal: SF_SAL,
      top: ['Broccoli', 'Edamame', 'Sautéed Brussels Sprouts', 'Beetroot', 'Black Pepper Quinoa', 'Cranberry Macaroni', 'Seaweed Salad', 'Smoky Egg Mayo', 'Soba', 'Butter Corn', 'Mashed Potato', 'Couscous', 'Black Beans', 'Cilantro Rice'], add: SF_ADD },
  };
  const SF_MAX = { sal: 5, top: 5, sauce: 2, add: 3 };
  const SF_WORD = { sal: 'salad items', top: 'toppings', sauce: 'sauces', add: 'add-ons' };
  let stf = {}; let sfFrom = 'log';
  function sfType(type) { const T = SF_TYPES[type]; stf = { type, wrap: T.wrap[0] || '', main: '', sal: [...T.sal], top: [], sauce: {}, add: {}, nacho: false }; }
  function sfRows(b) {
    const T = SF_TYPES[b.type]; if (!b.main) return null; const rows = [];
    const add = (label, name, n = 1) => { const e = SF[name]; if (!e) return; const it = { item: label }; KEYS.forEach((k) => { it[k] = e[k] * n; }); rows.push(it); };
    if (b.wrap) add(b.wrap, b.wrap);
    (T.fixed || []).forEach((k) => add(k + ' (included)', k));
    add(b.main, b.main);
    const sal = T.sal.filter((k) => b.sal.includes(k));
    if (sal.length) { const it = { item: 'Salad: ' + sal.join(', ').toLowerCase() }; KEYS.forEach((k) => { it[k] = sal.reduce((a, s) => a + SF[s][k], 0); }); rows.push(it); }
    b.top.forEach((k) => add(k, k));
    Object.entries(b.sauce).forEach(([k, n]) => add(k + (n > 1 ? ' ×2' : ''), k, n));
    Object.entries(b.add).forEach(([k, n]) => add(`Add-on ${k}${n > 1 ? ` ×${n}` : ''}`, k, n));
    if (b.nacho) add('Nacho Chips (estimate)', 'Nacho Chips');
    const total = {}; KEYS.forEach((k) => { total[k] = rows.reduce((a, it) => a + it[k], 0); });
    rows.forEach((it) => KEYS.forEach((k) => { it[k] = k === 'kcal' ? Math.round(it[k]) : r1(it[k]); }));
    KEYS.forEach((k) => { total[k] = k === 'kcal' ? Math.round(total[k]) : r1(total[k]); });
    return { items: rows, total };
  }
  function renderSF() {
    const b = stf; const T = SF_TYPES[b.type];
    const chip = (attr, v, on, kc, badge = '') => `<button type="button" class="gcc${on ? ' on' : ''}" ${attr}="${esc(v)}">${esc(v)}<small>${Math.round(kc)}</small>${badge}</button>`;
    const cnt = (o) => Object.values(o).reduce((a, n) => a + n, 0);
    const counted = (key, list, label) => `<div class="eyebrow">${label} · tap again for more<span class="sfmax">${cnt(b[key])} / ${SF_MAX[key]}</span></div><div class="gcchips">${list.map((k) => chip('data-sf' + key, k, b[key][k], SF[k].kcal, b[key][k] > 1 ? `<i>×${b[key][k]}</i>` : '')).join('')}</div>`;
    const many = (key, list, label) => (list.length ? `<div class="eyebrow">${label}<span class="sfmax">${b[key].length} / ${SF_MAX[key]}</span></div><div class="gcchips">${list.map((k) => chip('data-sf' + key, k, b[key].includes(k), SF[k].kcal)).join('')}</div>` : '');
    $('#sfBody').innerHTML = `<div class="seg four">${Object.entries(SF_TYPES).map(([k, t]) => `<button type="button" data-sft="${k}" aria-pressed="${k === b.type}">${t.name.replace('Daily ', '')}</button>`).join('')}</div>`
      + (T.wrap.length ? `<div class="eyebrow">Wrap</div><div class="gcchips">${T.wrap.map((k) => chip('data-sfw', k, b.wrap === k, SF[k].kcal)).join('')}</div>` : '')
      + (T.fixed ? `<div class="sfnote">Cheese is included in a quesadilla (${Math.round(SF.Cheese.kcal)} kcal).</div>` : '')
      + `<div class="eyebrow">Main</div><div class="gcchips">${T.main.map((k) => chip('data-sfm', k, b.main === k, SF[k].kcal)).join('')}</div>`
      + many('sal', T.sal, 'Salad') + many('top', T.top, 'Toppings') + counted('sauce', SF_SAUCE, 'Sauces') + counted('add', T.add, 'Add-ons')
      + `<div class="eyebrow">Nachos</div><div class="gcchips">${chip('data-sfn', 'Nacho Chips', b.nacho, SF['Nacho Chips'].kcal, '<i class="est">est.</i>')}</div>`
      + `<div class="sfnote">Stuff'd published values. Estimates: Nacho Chips (not published), and Yuzu Sesame fibre and Soba sugar (typos on their table).</div>`;
    const r = sfRows(b);
    $('#sfTotal').innerHTML = r ? `<b>${r.total.kcal}</b> kcal · P ${r.total.p} · F ${r.total.f} · C ${r.total.c}` : 'Pick a main';
    $('#sfUse').textContent = 'Add ' + T.name.replace('Daily ', '').toLowerCase(); $('#sfUse').disabled = !r;
  }
  function openSF(from = 'log') { sfFrom = from; sfType(stf.type || 'bowl'); renderSF();
    $('#logSheet').hidden = true; $('#restSheet').hidden = true; $('#sfSheet').hidden = false; $('#sfSheet .sheet').scrollTop = 0; }
  $('#sfBody').addEventListener('click', (e) => {
    const t = e.target.closest('button'); if (!t) return; const d = t.dataset;
    const multi = ['sal', 'top'].find((k) => d['sf' + k] !== undefined);
    if (d.sft) { if (d.sft !== stf.type) sfType(d.sft); }
    else if (d.sfw) stf.wrap = d.sfw;
    else if (d.sfn) stf.nacho = !stf.nacho;
    else if (d.sfm) stf.main = stf.main === d.sfm ? '' : d.sfm;
    else if (d.sfadd || d.sfsauce) { const key = d.sfadd ? 'add' : 'sauce'; const k = d.sfadd || d.sfsauce; const o = stf[key]; const n = o[k] || 0;
      const tot = Object.values(o).reduce((a, x) => a + x, 0); const max = SF_MAX[key];
      if (n && (tot >= max || n >= max)) delete o[k]; else if (tot >= max) { toast(`Up to ${max} ${SF_WORD[key]}`); return; } else o[k] = n + 1; }
    else if (multi) { const v = d['sf' + multi]; const l = stf[multi]; const i = l.indexOf(v);
      if (i >= 0) l.splice(i, 1); else if (l.length >= SF_MAX[multi]) { toast(`Up to ${SF_MAX[multi]} ${SF_WORD[multi]}`); return; } else l.push(v); }
    else return;
    renderSF();
  });
  $('#sfUse').addEventListener('click', () => {
    const r = sfRows(stf); if (!r) return; const T = SF_TYPES[stf.type];
    const main = stf.main.replace(/ \(Chicken & Beef\)/, '').replace(/^Vegetarian /, 'Veg ');
    const name = `Stuff'd ${main} ${T.name}`;
    const est = []; if (stf.sauce['Yuzu Sesame']) est.push('fb'); if (stf.top.includes('Soba')) est.push('su');
    if (stf.nacho) KEYS.forEach((k) => { if (!est.includes(k)) est.push(k); });
    const entry = { id: newId(), at: new Date().toISOString(), name, input: '', items: r.items, total: r.total,
      notes: ["Stuff'd published values (stuffd.com/sg/nutrition)."], confidence: 'high', model: 'restaurant', est };
    const typo = [stf.sauce['Yuzu Sesame'] && 'Yuzu Sesame fibre', stf.top.includes('Soba') && 'Soba sugar'].filter(Boolean);
    if (typo.length) entry.notes.push(`${typo.join(' and ')}: estimated (their table looks wrong).`);
    if (stf.nacho) entry.notes.push('Nacho Chips: Koala estimate (Stuff\'d publishes no values), ~300 kcal.');
    closeSheets(); addEntry(entry, dayKey(), `${name} · ${r.total.kcal} kcal`);
  });
  $('#sfBack').addEventListener('click', () => { $('#sfSheet').hidden = true; $(sfFrom === 'rest' ? '#restSheet' : '#logSheet').hidden = false; });

  // ---------- Ya Kun (2.5.66): drink → milk → cup → sugar, logged straight away, no AI ----------
  // Numbers: lib/food_library.csv "Ya Kun - …" = Ya Kun's nutrition sheet (per 100 mL, HPB Siew Dai initiative) × the full cup.
  // Iced: about 2/3 of the cup is drink, the rest ice (estimate; their values are per 100 mL of drink).
  // Left out: ginger tea, ginger water, soya series, hot honey lemon (their kcal doesn't match their own macros), canister, food (none published).
  // Siew dai / kosong = estimate: added sugar = total sugar minus the milk's own share (condensed ~22%, evaporated ~30%);
  // siew dai takes out half of it, kosong all of it. Kosong only for O and C (plain kopi's sugar is in the condensed milk).
  const YK = {}; HOST_FOODS.filter((e) => /^Ya Kun - /.test(e.cat || '')).forEach((e) => { YK[e.item.replace(/^Ya Kun /, '')] = e; });
  const YK_DRINKS = ['Kopi', 'Teh', 'Yuan Yang', 'Milo', 'Horlicks', 'Lemon Tea', 'Barley', 'Silkyz Barley', 'Honey Lemon'];
  const YK_CUP = ['Hot 6oz', 'Hot 8oz', 'Hot 12oz', 'Iced 12oz', 'Iced 22oz'];
  const YK_SUGAR = [['', 'Normal'], ['siew dai', 'Siew dai'], ['kosong', 'Kosong']];
  const ykMilk = (d) => YK_DRINKS.indexOf(d) < 5;
  const ykSugar = (d) => ['Kopi', 'Teh', 'Yuan Yang'].includes(d);
  let yk = { d: 'Kopi', m: '', cup: 'Hot 8oz', s: '' }; let ykFrom = 'log';
  const ykKey = (b, cup = b.cup) => `${b.d}${b.m ? ' ' + b.m : ''} (${cup})`;
  function ykFix(b) { // keep the choices valid for this drink
    if (!ykMilk(b.d)) b.m = '';
    if (!ykSugar(b.d) || (b.s === 'kosong' && !b.m)) b.s = '';
    if (!YK[ykKey(b)]) b.cup = YK_CUP.find((c) => YK[ykKey(b, c)]) || b.cup;
    return b;
  }
  function ykVal(b) {
    const e = YK[ykKey(b)]; if (!e) return null; const v = {}; KEYS.forEach((k) => { v[k] = e[k]; });
    if (b.s) { const cut = e.su * { '': 0.78, C: 0.7, O: 1 }[b.m] * (b.s === 'kosong' ? 1 : 0.5); v.su -= cut; v.c -= cut; v.kcal -= 4 * cut; }
    KEYS.forEach((k) => { v[k] = k === 'kcal' ? Math.max(0, Math.round(v[k])) : r1(Math.max(0, v[k])); });
    return { e, v };
  }
  const ykKcal = (o) => { const r = ykVal(ykFix({ ...yk, ...o })); return r ? r.v.kcal : ''; };
  const ykName = (b) => `${b.d}${b.m ? ' ' + b.m : ''}${b.s ? ' ' + b.s : ''}`;
  function renderYK() {
    const b = ykFix(yk); const r = ykVal(b);
    const chip = (attr, val, on, label, kc) => `<button type="button" class="gcc${on ? ' on' : ''}" ${attr}="${esc(val)}">${esc(label)}<small>${kc}</small></button>`;
    $('#ykBody').innerHTML = `<div class="eyebrow">Drink</div><div class="gcchips">${YK_DRINKS.map((d) => chip('data-ykd', d, b.d === d, d, d === b.d ? r.v.kcal : ykKcal({ d }))).join('')}</div>`
      + (ykMilk(b.d) ? `<div class="eyebrow">Milk · plain = condensed milk, C = evaporated, O = none</div><div class="gcchips">${['', 'C', 'O'].map((m) => chip('data-ykm', m, b.m === m, `${b.d}${m ? ' ' + m : ''}`, ykKcal({ m }))).join('')}</div>` : '')
      + `<div class="eyebrow">Cup</div><div class="gcchips">${YK_CUP.filter((c) => YK[ykKey(b, c)]).map((c) => chip('data-ykc', c, b.cup === c, c, ykKcal({ cup: c }))).join('')}</div>`
      + (ykSugar(b.d) ? `<div class="eyebrow">Sugar</div><div class="gcchips">${YK_SUGAR.filter(([s]) => s !== 'kosong' || b.m).map(([s, l]) => chip('data-yks', s, b.s === s, l, ykKcal({ s }))).join('')}</div>` : '')
      + `<div class="sfnote">Ya Kun published values (per 100 mL) × the cup. Iced: about ⅔ of the cup counted as drink (estimate).${ykSugar(b.d) ? ' Siew dai and kosong are estimates (less of the added sugar).' : ''}</div>`;
    $('#ykTotal').innerHTML = `<b>${r.v.kcal}</b> kcal · P ${r.v.p} · F ${r.v.f} · C ${r.v.c} · sugar ${r.v.su} g`;
  }
  function openYK(from = 'log') { ykFrom = from; renderYK();
    $('#logSheet').hidden = true; $('#restSheet').hidden = true; $('#ykSheet').hidden = false; $('#ykSheet .sheet').scrollTop = 0; }
  $('#ykBody').addEventListener('click', (e) => {
    const t = e.target.closest('button'); if (!t) return; const d = t.dataset;
    if (d.ykd !== undefined) yk.d = d.ykd; else if (d.ykm !== undefined) yk.m = d.ykm;
    else if (d.ykc !== undefined) yk.cup = d.ykc; else if (d.yks !== undefined) yk.s = d.yks; else return;
    renderYK();
  });
  $('#ykUse').addEventListener('click', () => {
    const r = ykVal(ykFix(yk)); if (!r) return;
    const label = `${ykName(yk)} (${yk.cup.toLowerCase()})`; const name = `Ya Kun ${label}`;
    const ml = +((r.e.serving.match(/(\d+)\s*ml/i) || [])[1] || 0);
    const it = { item: label, ...r.v }; if (ml) { it.amount = ml; it.unit = 'ml'; }
    const entry = { id: newId(), at: new Date().toISOString(), name, input: '', items: [it], total: { ...r.v },
      notes: ['Ya Kun published values (per 100 mL).'], confidence: 'high', model: 'restaurant', est: [], na: ['fb'] };
    if (/^Iced/.test(yk.cup)) { entry.est = ['kcal', 'p', 'f', 'c', 'su']; entry.notes.push(`Iced: about ⅔ of the cup counted as drink, ${ml} mL (estimate).`); }
    if (yk.s) { entry.est = [...new Set([...entry.est, 'kcal', 'c', 'su'])]; entry.notes.push(`${yk.s === 'kosong' ? 'Kosong' : 'Siew dai'}: estimate, ${yk.s === 'kosong' ? 'all' : 'half'} of the added sugar taken out.`); }
    closeSheets(); addEntry(entry, dayKey(), `${name} · ${r.v.kcal} kcal`);
  });
  $('#ykBack').addEventListener('click', () => { $('#ykSheet').hidden = true; $(ykFrom === 'rest' ? '#restSheet' : '#logSheet').hidden = false; });

  // ---------- profile sheet ----------
  const PF = { sex: '#pSex', age: '#pAge', height: '#pHeight', weight: '#pWeight', act: '#pAct' };
  function renderProfile() {
    $('#accName').textContent = user ? (user.displayName || 'Signed in') : 'Not signed in';
    $('#accSub').textContent = user ? user.email : '';
    $('#accBtn').textContent = user ? 'Sign out' : 'Sign in';
    $('#accBtn').classList.toggle('danger', !!user); $('#infoBtn').hidden = !targetsFor(profile);
    const acc = $('#accAvatar');
    acc.style.backgroundImage = user && user.photoURL ? `url("${user.photoURL}")` : '';
    acc.classList.toggle('img', !!(user && user.photoURL));
    const tk = keyOf(new Date()); const pl = planOn(tk); const tt = targetOn(tk);
    $('#goalOpts').innerHTML = !targetsFor(profile) ? '<p class="muted">Fill in age, height and weight.</p>'
      : `<button class="gopt planrow" type="button" id="planRow"><span>${tt ? tt.name : 'Choose a goal'}${pl ? ` · ${PROT_NAME[pl.prot]}${pl.cyc && cycAllowed(pl.prot) ? ' · Carb cycling' : ''}` : ''}</span><b>${tt ? tt.kcal.toLocaleString() + ' kcal' : ''} ›</b></button>`;
    $('#verLine').textContent = `Kcal v${VERSION} · ${PROMPT_VERSION}`;
    renderIdeaCard();
  }
  function openProfile() {
    Object.entries(PF).forEach(([k, s]) => { $(s).value = profile[k] ?? ''; });
    renderProfile(); $('#profileSheet').hidden = false;
  }
  $('#profileBtn').addEventListener('click', openProfile);
  // ---------- Smart suggestion v3 (2.5.67): worked out here from what's left, no AI call ----------
  // Goal: help decide what to eat next. Re-read after every log, today only: one fact about the day so far (at most one),
  // then ideas or snack picks only when they help. No meal slots and no per-meal kcal: the bar shows eaten / left,
  // ideas are sized to what's left. Tone: states and offers, never grades or instructs. Order of the checks in smartPlan().
  // Tapping an idea puts it in the Log basket; nothing is logged until Add.
  const hourOf = (d) => d.getHours() + d.getMinutes() / 60;
  // [name, kcal, P, F, C, Su, Fb, hawker, morning] — complete meals, typical portions, Koala estimates. At most one hawker dish per list.
  // Muscle build (2.5.73): fuller plates, only offered when the day's goal is muscle build. Estimates.
  const EAT_OUT_BUILD = [
    ['Steamed chicken rice, regular + egg', 680, 38, 22, 80, 2, 1, 1], ['Sliced fish soup + rice + extra fish', 600, 48, 9, 72, 2, 2, 1],
    ['Yong tau foo dry, 8 pcs + noodles', 620, 32, 16, 80, 6, 5, 1], ['Teriyaki chicken don, full rice', 690, 36, 14, 100, 12, 2, 0],
    ['Salmon poke bowl, full rice', 640, 34, 18, 82, 7, 4, 0],
  ];
  const EAT_OUT = [
    ['Sliced fish soup + rice', 480, 33, 7, 70, 2, 2, 1], ['Sliced fish soup + half rice', 360, 32, 7, 42, 2, 2, 1],
    ['Yong tau foo clear soup, 6 pcs + bee hoon', 430, 24, 10, 55, 4, 4, 1], ['Steamed chicken rice, skin off, less rice', 450, 32, 11, 55, 1, 1, 1],
    ['Herbal chicken soup + half rice', 440, 34, 14, 40, 2, 1, 1], ['Thunder tea rice (lei cha)', 550, 18, 20, 75, 3, 9, 1],
    ['Grilled chicken salad, dressing on the side', 380, 38, 18, 15, 5, 5, 0], ['Teriyaki chicken don, half rice', 520, 32, 12, 68, 10, 2, 0],
    ['Salmon poke bowl, half rice', 480, 30, 16, 50, 6, 4, 0], ['Konjac noodle soup with chicken and veg', 300, 30, 8, 20, 4, 6, 0],
    ['Greek yogurt + oats + berries', 300, 22, 5, 40, 14, 5, 0, 1], ['2 eggs on wholemeal toast', 330, 18, 14, 30, 4, 5, 0, 1],
  ];
  // Restaurant builds from their published parts (lib/food_library.csv): [name, parts, what to ask for].
  const SW_VEG = ['Subway Lettuce', 'Subway Tomato', 'Subway Cucumber', 'Subway Onion', 'Subway Yellow Mustard'];
  const COMBOS = [
    ['Grains & Co: rosemary chicken, quinoa, broccoli', ['Grains & Co Rosemary Chicken', 'Grains & Co Garlic Quinoa', 'Grains & Co Roasted Broccoli'], 'No dressing'],
    ['Grains & Co: rosemary chicken, quinoa, broccoli, mango vinaigrette', ['Grains & Co Rosemary Chicken', 'Grains & Co Garlic Quinoa', 'Grains & Co Roasted Broccoli', 'Grains & Co Spicy Mango Vinaigrette'], ''],
    ['Grains & Co: yuzu salmon, quinoa, broccoli, edamame', ['Grains & Co Yuzu Salmon', 'Grains & Co Garlic Quinoa', 'Grains & Co Roasted Broccoli', 'Grains & Co Edamame'], 'No dressing'],
    ['Grains & Co: paprika chicken, spinach, broccoli, cauliflower, egg', ['Grains & Co Paprika Chicken', 'Grains & Co Baby Spinach', 'Grains & Co Roasted Broccoli', 'Grains & Co Charred Cauliflower', 'Grains & Co Hard Boiled Egg'], 'No dressing'],
    ['Subway 6-inch wheat, double chicken breast, veg', ['Subway Wheat Bread', 'Subway Roasted Chicken Breast Patty', 'Subway Roasted Chicken Breast Patty', ...SW_VEG], 'Mustard, no mayo'],
    ['Subway wheat wrap, chicken breast, veg', ['Subway Wheat Wrap', 'Subway Roasted Chicken Breast Patty', ...SW_VEG], 'Mustard, no mayo'],
    ['Subway salad, double chicken breast, egg', ['Subway Roasted Chicken Breast Patty', 'Subway Roasted Chicken Breast Patty', 'Subway Egg Omelette Patty', 'Subway Mixed Greens', ...SW_VEG], 'Mustard, no mayo'],
  ];
  // Snack picks (estimates): light = when little room is left; fine = when there's room to spare.
  const SNACKS = {
    light: [['Cucumber sticks, 1 cup', 16, 0.7, 0.1, 3.8, 1.7, 0.5], ['Plain tea or Teh O kosong', 2, 0, 0, 0.4, 0, 0], ['Boiled egg ×1', 75, 6.3, 5.3, 0.6, 0.6, 0]],
    fine: [['Boiled eggs ×2', 150, 12.6, 10.6, 1.2, 1.2, 0], ['Unsweetened soy milk, 1 bottle', 110, 9, 5, 6, 1, 2], ['Apple + 10 almonds', 150, 3, 6.3, 24, 17, 5]],
    // Muscle build (2.5.73): bigger snacks, ~250 kcal.
    build: [['Greek yoghurt 170 g + granola 30 g', 265, 20, 9, 26, 12, 2], ['Milk 250 ml + banana', 265, 9.6, 9.3, 39, 26, 3], ['Peanut butter toast, 2 slices', 235, 11, 10, 27, 4, 5]],
  };
  const TIPS = ['A protein-rich breakfast keeps you full for longer.', 'Start fresh with a glass of water.', "Eggs, yogurt or tofu in the morning make the day's protein easier."];
  const LIB_CATS = ['Protein Whey', 'Dairy', 'Ready-to-Eat', 'Superfoods'];
  const MC_OUT = /^McDonald's - (Beef|Chicken|Nuggets|Wraps)/;
  // Subscription (2.5.54): unlocked with a code in Profile (only its SHA-256 is here), then a switch turns it on/off.
  // Kept in the profile, so it follows the account. Some accounts are included without a code.
  const IDEA_CODE = '3e57126d5ea44862158f32c94f1c47b9fcbfd76356a8e0c30e188c666ea1f184';
  const IDEA_FREE = ['cyy.add@gmail.com'];
  const ideaFree = () => !!(user && IDEA_FREE.includes(String(user.email || '').toLowerCase()));
  // Subscriptions (2.5.74): each has its own code (only its SHA-256 is here) and its own switch, grouped in Profile.
  const REC_CODE = 'e51da0dda6c3c09e3f53c678140e4001832f273c1e73314557fa199e0cf4151e';
  const SUBS = [
    { k: 'idea', name: 'Smart suggestion', where: 'a hint on the Today card', pitch: 'Ideas for your next meal, sized to the kcal and protein you have left.', hash: IDEA_CODE, sub: 'ideaSub', on: 'ideaOn' },
    { k: 'rec', name: 'My recipes', where: 'in Log a meal', pitch: 'Save your own recipes and get the kcal per piece.', hash: REC_CODE, sub: 'recSub', on: 'recOn' },
  ];
  const subbed = (s) => ideaFree() || !!profile[s.sub];
  const ideaSubbed = () => subbed(SUBS[0]);
  const ideasOn = () => !!user && ideaSubbed() && profile.ideaOn !== false;
  const recipesOn = () => !!user && subbed(SUBS[1]) && profile.recOn !== false;
  async function sha256(t) { const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t)); return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join(''); }
  function renderIdeaCard() {
    const el = $('#ideaCard'); if (!el) return;
    if (!user) { el.innerHTML = '<p class="muted small">Sign in to subscribe.</p>'; return; }
    el.innerHTML = SUBS.map((s) => { const on = profile[s.on] !== false;
      return subbed(s)
        ? `<div class="subrow"><div class="cycrow ideatop"><span>${s.name}<small>${ideaFree() ? 'Included with your account' : 'Subscribed'} · ${s.where}</small></span><button type="button" class="tog${on ? ' on' : ''}" id="${s.k}Tog" data-tog="${s.k}" role="switch" aria-checked="${on}"></button></div></div>`
        : `<div class="subrow"><p class="small ideatxt"><b>${s.name}</b> · ${s.pitch}</p>
          <div class="ideasub"><input id="${s.k}Code" data-code="${s.k}" type="text" placeholder="Code" autocomplete="off" autocapitalize="characters" spellcheck="false"><button class="btn primary" type="button" id="${s.k}Go" data-go="${s.k}">Subscribe</button></div></div>`; }).join('');
  }
  async function subscribe(k) {
    const s = SUBS.find((x) => x.k === k); const v = ($(`#${k}Code`)?.value || '').trim().toUpperCase(); if (!v) { toast('Enter your code'); return; }
    if (await sha256(v) !== s.hash) { toast('That code is not valid'); return; }
    profile[s.sub] = { at: new Date().toISOString() }; profile[s.on] = true; save('profile');
    renderIdeaCard(); renderNudge(); toast(`Subscribed · ${s.name} is on`);
  }
  $('#ideaCard').addEventListener('click', (e) => {
    const g = e.target.closest('[data-go]'); if (g) { subscribe(g.dataset.go); return; }
    const t = e.target.closest('[data-tog]'); if (t) { const s = SUBS.find((x) => x.k === t.dataset.tog); profile[s.on] = profile[s.on] === false; save('profile'); renderIdeaCard(); renderNudge(); }
  });
  $('#ideaCard').addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.dataset.code) subscribe(e.target.dataset.code); });
  // ---------- day + week status (2.5.115): one rule for every mode; spec/kcal-tracker.md "Day and week status" ----------
  // Average of the 7 days ending on key, each against its own goal. Days with nothing logged are left out; null under 4 days.
  function weekAvg(key) {
    let n = 0; let eat = 0; let goal = 0;
    for (let i = 0; i < 7; i++) { const k = addDays(key, -i); const t = targetOn(k); const v = dayTotals(k).kcal; if (t && v > 0) { n++; eat += v; goal += t.kcal; } }
    return n < 4 ? null : { diff: (eat - goal) / n, over: eat > goal * 1.10, low: eat < goal * 0.85 };
  }
  // The nutrient furthest from its goal, if any is far enough to name. Fibre and protein only once the day is nearly done.
  const DAY_OFF = {
    f: { name: 'Fat', hint: 'fat high', lim: 1.25, tip: 'with one rich dish at most' },
    su: { name: 'Sugar', hint: 'sugar high', lim: 1.25, tip: 'with plain drinks, and fruit instead of dessert' },
    fb: { name: 'Fibre', hint: 'fibre low', lim: 0.6, tip: 'with veg or fruit added' },
    p: { name: 'Protein', hint: 'protein low', lim: 0.8, tip: 'with protein first' },
  };
  function dayOff(t, e, done) {
    const l = Object.entries(DAY_OFF).filter(([k]) => t[k]).map(([k, d]) => ({ ...d, k, high: d.lim > 1, r: e[k] / t[k] }))
      .filter((o) => (o.high ? o.r > o.lim : done && o.r < o.lim)).sort((a, b) => Math.abs(b.r - 1) - Math.abs(a.r - 1));
    return l[0] || null;
  }
  // ago: 0 = today, 1 = yesterday… done = the day is nearly over (evening, or a past day).
  function dayStatus(t, e, g, key, ago, done) {
    const q = e.kcal / t.kcal - 1; const d = Math.round(e.kcal - t.kcal); const w = weekAvg(key); const off = dayOff(t, e, done);
    const over = q > 0.10; const under = q < -0.10;
    const size = q > 0.25 ? 'Well over' : over ? 'A bit over' : q < -0.25 ? 'Well under' : under ? 'A bit under' : 'On target';
    const head = ago ? size : `${size} today`;
    const half = w?.over ? (over ? 'week over too' : 'week still over') : w?.low ? 'week running low'
      : g === 'build' && size === 'A bit over' ? 'fine for building' : over || under ? (w ? 'week on track' : '') : off ? off.hint : '';
    // three lines: the day · the week · one next step
    const a = Math.abs(d).toLocaleString();
    const day = [over ? `${a} kcal over${g === 'cut' && e.kcal < t.tdee ? ', still under what you burn' : ''}.` : under ? `${a} kcal under.` : 'Close to your goal.'];
    if (off) day.push(`${off.name} was ${off.high ? 'furthest over' : 'low'}, ${Math.round(e[off.k])} of ${t[off.k]} g.`);
    const wr = w ? Math.round(Math.abs(w.diff) / 10) * 10 : 0;
    const week = !w ? '' : wr < 20 ? 'Right around your goal.' : `About ${wr.toLocaleString()} kcal ${w.diff > 0 ? 'over' : 'under'} a day${w.over ? '' : w.low ? ', from what you logged' : ', on track'}.`;
    const when = ago ? 'today' : 'tomorrow'; const tip = off ? `, ${off.tip}` : ''; let next = '';
    if (ago < 2) {
      if (w?.low && !over) next = `Eat up to your goal ${when}${tip}. Big gaps day after day cost muscle.`;
      else if (over) next = `${done ? 'Usual goal' : 'Light bites only if hungry, then your usual goal'} ${when}${tip}. ${w?.over ? 'No need to eat less to make up for it.' : 'Nothing to make up for.'}`;
      else next = `Usual goal ${when}${tip}.`;
      if (g === 'cut' && w?.over) next += ' On a trip or holiday? Maintain fits better.';
    }
    return { ic: under || (w?.low && !over) ? '🍽️' : over ? '🌱' : '😊', tone: w?.over || w?.low ? 'amber' : 'teal', hint: head + (half ? ` · ${half}` : ''), head,
      lines: [[ago ? 'That day' : 'Today', day.join(' ')], [ago ? 'That week' : 'Last 7 days', week], ['Next', next]].filter((l) => l[1]) };
  }
  // The one message for today so far: first check that applies wins. Ideas / snacks are functions (worked out on tap).
  function smartPlan() {
    const t = currentTarget(); if (!user || !t || dayOffset > 0 || !ideasOn()) return null;
    const e = dayTotals(); const now = new Date(); const h = hourOf(now);
    const R = {}; KEYS.forEach((k) => { R[k] = t[k] - e[k]; });
    const fr = (k) => (t[k] ? e[k] / t[k] : 0);
    const left = Math.max(0, Math.round(R.kcal)); const late = h >= 20;
    const day = (log[dayKey()] || []).filter((x) => x.at).sort((a, b) => String(a.at).localeCompare(String(b.at)));
    const last = day[day.length - 1]; const since = last ? (now - new Date(last.at)) / 36e5 : null;
    // Goal (2.5.73): fat loss keeps the original wording; maintain / muscle build get their own where it matters.
    const g = goalOn(dayKey()) || 'cut'; const B = g === 'build';
    // 2.5.103: evening = 8 pm on, or dinner already logged (150+ kcal from 5 pm). Then no meal-sized ideas, only bites.
    const eve = late || day.some((m) => hourOf(new Date(m.at)) >= 17 && num(m.total?.kcal) >= 150);
    const x = { t, e, R, h, left, fr, g, B, eve };
    // 2.5.81: hint = the pill on Home; head + sub = the coloured card in the sheet. tone: amber watch · teal good / room · coral over.
    const say = (ic, tone, hint, head, sub, more = {}) => Object.assign(x, { ic, tone, hint, head, sub }, more);
    const ideas = (mode, ih) => ({ ideas: () => mealIdeas(x, mode), ih });
    const snacks = (kind, sh) => ({ snacks: () => snackPicks(x, kind), sh });
    const pLeft = Math.round(R.p); const kLeft = `${n0(left)} kcal left`;
    const status = (ago, done) => { const s = dayStatus(t, e, g, dayKey(), ago, done); return say(s.ic, s.tone, s.hint, s.head, '', { lines: s.lines }); };
    if (dayOffset < 0) { x.past = true; return e.kcal > 0 ? status(-dayOffset, true) : null; } // a past day keeps its message (2.5.115)
    if (!e.kcal && !day.length) {
      if (h < 12) { const tip = TIPS[Math.floor(now / 864e5) % TIPS.length]; return say('🌅', 'teal', tip, 'Good morning', tip, ideas('am', 'Protein-rich breakfast ideas')); }
      return say('🍽️', 'teal', 'Nothing logged yet today', 'Nothing logged yet', 'Had something? Log it when you can 🙂', { logBtn: true });
    }
    if (R.kcal <= 50) return status(0, eve); // goal reached or passed: today + the week (2.5.115)
    if (h >= 19 && since != null && since >= 6) return say('🍽️', 'amber', `Nothing logged since ${timeOf(last)}`, `Nothing logged since ${timeOf(last)}`, `Had something since? Log it to keep today right. ${kLeft}.`, { logBtn: true });
    if (late && R.kcal > t.kcal * 0.1 && weekAvg(addDays(dayKey(), -1))?.low) return say('🍽️', 'amber', 'Room to spare · week running low', 'Week running low', `${kLeft} · eat up to your goal if you can. Big gaps day after day cost muscle.`, snacks('', 'Snack ideas'));
    if (left < 250 && B) return say('🥛', 'teal', `${left} kcal to go · protein snack`, `${left} kcal still to go`, 'A protein snack finishes the day well.', snacks('p', 'Protein-rich snacks'));
    if (left < 250) return say('🍃', 'amber', 'Light bites if hungry later', "Most of today's room is used", `${kLeft} · light bites below if you're hungry later.`, snacks('light', "Light bites, if you're hungry later"));
    // Fat / carbs "mostly used": ≥ 85%, or ≥ 65% with less left than a normal meal has (fat 12 g, carbs 40 g). The fuller one wins.
    const used = (k, lim) => t[k] && (fr(k) >= 0.85 || (fr(k) >= 0.65 && R[k] < lim));
    const fc = ['f', 'c'].filter((k) => used(k, k === 'f' ? 12 : 40)).sort((a, b) => fr(b) - fr(a))[0];
    const most = (k) => (fr(k) >= 1 ? 'used up' : 'mostly used');
    const gLeft = (k, w) => `${w} ${Math.max(0, Math.round(R[k]))} g left`;
    if (fc === 'f') return say('🥗', 'amber', `Fat ${most('f')} · lean ideas`, `Fat ${most('f')}`, `${gLeft('f', 'Fat')} · grilled, steamed or soup picks fit later.`, late ? {} : ideas('f', 'Lean ideas for later'));
    if (fc === 'c') return say('🍚', 'amber', `Carbs ${most('c')} · lighter-carb ideas`, `Carbs ${most('c')}`, `${gLeft('c', 'Carbs')} · konjac rice or noodles are an easy swap.`, late ? {} : ideas('c', 'Ideas lighter on carbs'));
    if (t.su && fr('su') >= 0.85) return say('🍵', 'amber', 'Sugar mostly used today', 'Sugar mostly used', 'Kopi O kosong or plain tea are nice swaps for drinks later.');
    if (fr('p') < fr('kcal') - 0.15 && R.p > 15) return late
      ? say('🍗', 'teal', 'Protein a bit behind · snack ideas', 'Protein a bit behind', `${pLeft} g to go · a protein-rich snack helps.`, snacks('p', 'Protein-rich snacks, if you fancy one'))
      : say('🍗', 'teal', 'Protein a bit behind · ideas', 'Protein a bit behind', `${pLeft} g to go · protein-rich ideas below.`, ideas('p', 'Protein-rich ideas for later'));
    if (!B && last && since < 3 && num(last.total?.kcal) >= t.kcal * 0.5) return say('🍽️', 'amber', 'A hearty one · lighter ideas', 'That was a hearty one', `${kLeft} · lighter ideas below.`, late ? {} : ideas('', 'Lighter ideas for later'));
    if (h >= 18 && t.fb && fr('fb') < 0.5) return say('🥦', 'amber', 'Fibre a bit low today', 'Fibre a bit low', 'Veg or fruit later is an easy way to add some.');
    if (late && B) return say('🥛', 'teal', `${n0(left)} kcal still to eat`, `${n0(left)} kcal still to eat`, 'Muscle needs the food: a snack before bed helps.', snacks('', 'Snack ideas'));
    if (late && g === 'maintain') return say('🙂', 'teal', 'Room to spare today', 'Room to spare', `${kLeft} · a snack is fine if you're hungry.`, snacks('', 'If you fancy a snack'));
    if (late) return say('🙂', 'teal', 'Room to spare today', 'Room to spare', `${kLeft} · no need to use it.`, snacks('', 'If you fancy a snack'));
    if (h >= 15 && fr('kcal') < 0.45) return B ? say('🍽️', 'teal', 'Plenty still to eat', 'Plenty still to eat', `${kLeft} · a proper meal later gets you there.`, ideas('', 'Ideas for later'))
      : say('🙂', 'teal', 'Plenty of room left', 'Plenty of room left', `${kLeft} · a proper meal later fits easily.`, ideas('', 'Ideas for later'));
    const pNote = pLeft > 0 ? `protein ${pLeft} g to go` : 'protein goal reached';
    if (fr('p') >= fr('kcal') + 0.1 && e.p >= 20) return say('💪', 'teal', 'Great protein so far', 'Great protein so far', `${kLeft} · ${pNote}.`);
    return say('👍', 'teal', 'Nicely balanced so far', 'Nicely balanced', `${kLeft} · ${pNote}.`);
  }
  const n0 = (v) => Math.round(v).toLocaleString();
  // Which kind of eat-out pick fits best: fat or carbs nearly used → lean / lighter-carb; protein behind → protein-rich.
  const fr0 = (x) => (x.t.f && x.fr('f') >= 0.75 ? 'f' : x.t.c && x.fr('c') >= 0.8 ? 'c' : x.fr('p') < x.fr('kcal') - 0.1 ? 'p' : '');
  function renderNudge() {
    $('#recBtn').hidden = !recipesOn();
    const x = smartPlan(); const el = $('#nudge');
    if (!x) { el.hidden = true; return; }
    el.hidden = false; el.className = 'nudge on';
    el.innerHTML = `<span>${x.ic} ${esc(x.hint)}</span><b>›</b>`;
  }
  document.addEventListener('visibilitychange', () => { if (!document.hidden) renderNudge(); });
  const estIdea = ([name, kcal, p, f, c, su, fb, hawker, am]) => { const v = { kcal, p, f, c, su, fb };
    return { src: 'est', name, v, hawker: !!hawker, am: !!am, pick: () => toBasket({ name, label: 'est.', items: [{ item: name, ...v }], total: { ...v }, est: ['kcal', 'p', 'f', 'c', 'su', 'fb'] }) }; };
  function comboIdea([name, parts, ask]) {
    const rows = parts.map((p) => HOST_FOODS.find((e) => e.item === p)); if (rows.some((r) => !r)) return null;
    const items = []; rows.forEach((r) => { const it = items.find((i) => i.src === r.item); if (it) { it.n++; return; } items.push({ src: r.item, n: 1, r }); });
    const its = items.map(({ r, n }) => { const it = { item: r.item + (n > 1 ? ` ×${n}` : '') }; KEYS.forEach((k) => { it[k] = k === 'kcal' ? Math.round(r[k] * n) : r1(r[k] * n); }); return it; });
    const v = {}; KEYS.forEach((k) => { v[k] = rows.reduce((a, r) => a + num(r[k]), 0); });
    const total = {}; KEYS.forEach((k) => { total[k] = k === 'kcal' ? Math.round(v[k]) : r1(v[k]); });
    return { src: 'off', name, v, ask, pick: () => toBasket({ name, label: '', items: its, total }) };
  }
  function ideaPool(B) {
    const out = []; const seen = new Set();
    const add = (o) => { if (!o) return; const k = o.name.trim().toLowerCase(); if (seen.has(k) || !(o.v.kcal > 0)) return; seen.add(k); out.push(o); };
    recentMeals(30).forEach((m) => add({ src: 'mine', name: m.name, v: V(m.total), am: !!m.at && hourOf(new Date(m.at)) < 11, pick: () => toBasket(mealChip(m)) }));
    myFoods.map(normFood).reverse().forEach((f) => { const v = f.perP || (f.perG ? scale(f.perG, 100, true) : f.v); add({ src: 'mine', name: f.name, v, food: f, part: true }); }); // a single food, not a meal
    COMBOS.forEach((c) => add(comboIdea(c)));
    (B ? [...EAT_OUT_BUILD, ...EAT_OUT] : EAT_OUT).forEach((r) => add(estIdea(r)));
    HOST_FOODS.forEach((e, i) => {
      const am = e.cat === 'Starbucks - Breakfast' || e.cat === "McDonald's - Breakfast";
      const src = am || MC_OUT.test(e.cat || '') ? 'off' : LIB_CATS.includes(e.cat) ? 'lib' : null; if (!src) return;
      const f = normFood(e, i); const v = f.perP || (f.perG ? scale(f.perG, 100, true) : f.v);
      add({ src, name: f.name, v, am, food: f, cat: e.cat });
    });
    return out;
  }
  const dens = (v) => (v.kcal ? (v.p * 4) / v.kcal : 0); // share of kcal from protein
  // Meal ideas sized to what's left (not to a meal slot). mode: 'am' breakfast · 'f' lean · 'c' lighter carbs · 'p' protein-rich.
  function mealIdeas(x, mode, out) { // out (2.5.103): eat-out picks only, none of your own foods
    const pool = ideaPool(x.B); const today = new Set((log[dayKey()] || []).map((e) => String(e.name || '').trim().toLowerCase()));
    const hi = Math.min(x.left * 1.1 + 20, mode === 'am' ? (x.B ? 700 : 500) : (x.B ? 1000 : 750)); const lo = mode === 'am' ? 150 : Math.max(200, Math.min(hi * 0.45, 250));
    const T = Math.min(x.left, x.B ? 900 : 600) * 0.85; const R = x.R;
    const ok = (o) => { const v = o.v; if (o.src === 'lib' || o.part || (out && o.src === 'mine') || v.kcal < lo || v.kcal > hi || today.has(o.name.trim().toLowerCase())) return false;
      if (o.src !== 'mine' && v.f * 9 > v.kcal * (mode === 'am' ? 0.35 : 0.45)) return false; // nothing where fat is most of the kcal (morning: stricter)
      if (mode === 'am') return !!o.am;
      if (o.am && o.src !== 'mine') return false; // breakfast-only restaurant items stay in the morning
      if (mode === 'f') return v.f <= Math.max(R.f, 4) + 3;
      if (mode === 'c') return v.c <= Math.max(R.c, 10) + 5;
      if (mode === 'p') return dens(v) >= 0.28;
      return true; };
    const score = (o) => { const v = o.v; return 2 * dens(v) + Math.min(v.p, Math.max(R.p, 0)) / Math.max(R.p, 20) - (x.B ? 2 : 1) * Math.abs(v.kcal - T) / Math.max(T, 200)
      - Math.max(0, v.f - Math.max(R.f, 0)) / 15 - Math.max(0, v.c - Math.max(R.c, 0)) / 30 + (o.src === 'mine' ? 0.4 : o.src === 'off' ? 0.25 : 0); };
    const list = pool.filter(ok).map((o) => ({ ...o, s: score(o) })).sort((a, b) => b.s - a.s);
    const r = []; let hawk = 0; const per = {};
    for (const o of list) { if (r.length >= 3) break; if ((o.hawker && hawk) || (per[o.src] || 0) >= 2) continue; if (o.hawker) hawk++; per[o.src] = (per[o.src] || 0) + 1; r.push(o); }
    return r;
  }
  // Snack picks: 'light' (little room) · '' (room to spare) · 'p' (protein-rich). Your own small foods first.
  function snackPicks(x, kind) {
    if (kind === 'light') return SNACKS.light.map(estIdea);
    const cap = Math.min(x.B ? 400 : 250, x.left); const pool = ideaPool(x.B); const pr = (v) => kind !== 'p' || dens(v) >= 0.3;
    const own = pool.filter((o) => ((o.src === 'mine' && !o.part) || o.src === 'lib') && o.v.kcal >= 50 && o.v.kcal <= cap && pr(o.v)).sort((a, b) => dens(b.v) - dens(a.v));
    const fixed = [...(x.B ? SNACKS.build : []), ...SNACKS.fine].map(estIdea).filter((o) => o.v.kcal <= cap && pr(o.v));
    return [...own.filter((o) => o.src === 'mine').slice(0, 1), ...(kind === 'p' ? own.filter((o) => o.src === 'lib').slice(0, 1) : []), ...fixed].slice(0, 3);
  }
  // 2.5.101: the brief under the card — one protein idea, one fat swap, one eat-out pick; a different one each open.
  // Protein foods as eaten (cooked), per 100 g|ml: [emoji, name, protein, kcal, fat, most in one go, unit].
  const P_IDEAS = [['🦐', 'prawns', 24, 99, 0.3, 250], ['🐟', 'sliced fish', 23, 105, 1.2, 250], ['🥩', 'lean pork', 26, 143, 3.5, 200],
    ['🍗', 'chicken breast', 30, 160, 3.6, 200], ['🥛', 'plain Greek yogurt (0% fat)', 10, 59, 0.4, 400], ['🥚', 'eggs', 12.6, 143, 9.5, 150],
    ['🍳', 'egg whites', 11, 52, 0.2, 300], ['🫘', 'firm tofu', 15, 130, 8, 300], ['🫛', 'edamame', 12, 121, 5.2, 200], ['🧃', 'unsweetened soy milk', 3.3, 33, 1.8, 500, 'ml']];
  const P_BITE = { 'plain Greek yogurt (0% fat)': 200, 'egg whites': 150, edamame: 100, 'unsweetened soy milk': 300 }; // 2.5.103: evening bites, with a bite-sized most
  const F_TIPS = [['clear soup', 'instead of curry or laksa', 'curry gravy alone can be 15–20 g'], ['skin off', 'chicken or duck', 'the skin holds most of the fat'],
    ['dressing on the side', 'use half', 'saves about 4–7 g'], ['steamed or grilled', 'instead of fried', 'frying adds about 5–15 g'],
    ['Kopi O or teh O', 'instead of with milk', 'condensed milk adds 3–5 g a cup'], ['less oil', 'when ordering a stir-fry', 'a ladle of oil is about 10 g']];
  const rotGet = () => { try { return JSON.parse(localStorage.getItem('kcalRot') || '{}') || {}; } catch { return {}; } };
  const rotSet = (o) => { try { localStorage.setItem('kcalRot', JSON.stringify(o)); } catch { /* private mode: no rotation memory */ } };
  // From the one shown last time (or the next one, on a fresh open), the first that fits.
  const rotPick = (n, last, step, fits) => { for (let k = 0; k < n; k++) { const i = (((last ?? -1) + step + k) % n + n) % n; if (fits(i)) return i; } return -1; };
  function briefHtml(x, rot, step) {
    const out = { html: '', rot: { ...rot } }; const R = x.R; const pLeft = Math.round(R.p); const fLeft = Math.round(R.f);
    const rows = [];
    if (pLeft > 5) {
      const most = (i) => (x.eve ? P_BITE[P_IDEAS[i][1]] || 0 : P_IDEAS[i][5]);
      const amt0 = (i) => Math.min(most(i), Math.max(50, Math.round(pLeft / P_IDEAS[i][2] * 10) * 10));
      const fit = (i) => { const [, , , k, f] = P_IDEAS[i]; const a = amt0(i);
        return most(i) > 0 && a * k / 100 <= x.left * 1.1 && a * f / 100 <= Math.max(R.f, 2) + 2; };
      const i = rotPick(P_IDEAS.length, rot.p, step, fit);
      if (i >= 0) { out.rot.p = i; const [ic, name, p, k, f, , u = 'g'] = P_IDEAS[i];
        const a = amt0(i); const got = Math.round(a * p / 100); const fat = a * f / 100;
        const amt = name === 'eggs' ? `~${Math.round(a / 50)} eggs` : `~${a} ${u} ${esc(name)}`;
        rows.push(['5', ic, `Protein ${pLeft} g to go · ${x.eve ? 'a bite:' : 'e.g.'} <span class="w">${amt}</span>`, `about ${Math.round(a * k / 100)} kcal · ${fat < 1 ? 'almost no fat' : `${r1(fat)} g fat`}${got < pLeft - 3 ? ` · covers ${got} g` : ''}`, 'Protein']); }
    }
    if (x.t.f && !x.eve && x.fr('f') >= 0.75) { // 2.5.103: only when fat is what's tight, and a meal is still ahead
      const i = rotPick(F_TIPS.length, rot.f, step, () => true); out.rot.f = i; const [b, rest, sub] = F_TIPS[i];
      rows.push(['4', '🥑', `${fLeft >= 0 ? `Fat ${fLeft} g left` : `Fat ${-fLeft} g over`} · idea: <span class="w">${esc(b)}</span>, ${esc(rest)}`, esc(sub), 'Fat']);
    }
    if (rows.length) out.html = `<div class="nbr">${rows.map(([ft, ic, t, sub, lab]) => `<button class="nbrr" type="button" data-ft="${ft}"><span class="ic">${ic}</span><span><b>${t}</b><small>${sub}</small></span><span class="fl">${lab} ›</span></button>`).join('')}</div>`;
    return out;
  }
  let ideaView = [];
  function openNext(e) {
    const fresh = !!(e && e.type === 'click' && e.currentTarget && e.currentTarget.id === 'nudge'); // a new open moves on; back from Healthy facts keeps what was shown
    const x = smartPlan(); if (!x) return;
    const T = x.t.kcal; const E = x.e.kcal; const W = Math.max(T, E) || 1; const pc = (v) => `${Math.max(0, (v / W) * 100).toFixed(1)}%`;
    const over = E > T; const okOver = x.tone === 'teal'; // amber only when the week is over too (2.5.115)
    const bar = over ? `<i class="ne" style="width:${pc(T)}"></i><i class="${okOver ? 'nl' : 'nv'}" style="width:${pc(E - T)}"></i>` : `<i class="ne" style="width:${pc(E)}"></i><i class="ns" style="width:${pc(T - E)}"></i>`;
    const lg = over ? `<span style="--c:#0f4f4c">Goal ${n0(T)}</span><span style="--c:${okOver ? '#5cbfb9' : '#e8a33d'}">Over ${n0(E - T)}</span>`
      : `<span style="--c:#0f4f4c">Eaten ${n0(E)}</span><span style="--c:#a7e3de">Left ${n0(T - E)}</span>`;
    ideaView = [];
    const tag = (o) => (o.src === 'mine' ? '<i class="itag you">Yours</i>' : o.src === 'est' ? '<i class="itag est">Estimate</i>' : '<i class="itag off">Official</i>');
    const row = (o) => { ideaView.push(o); const v = o.v;
      return `<button class="frow irow" type="button" data-idea="${ideaView.length - 1}"><span><b class="inm">${esc(o.name)}</b><small class="imt"><b>${Math.round(v.kcal)} kcal</b> · P ${Math.round(v.p)} · F ${Math.round(v.f)} · C ${Math.round(v.c)}</small><small class="int">${tag(o)}${o.ask ? `<em>${esc(o.ask)}</em>` : ''}</small></span><span class="plus1">＋</span></button>`; };
    const list = (title, l) => (l.length ? `<div class="eyebrow">${esc(title)}</div><div class="card flist">${l.map(row).join('')}</div>` : '');
    const rot = rotGet(); const step = fresh ? 1 : 0; let brief = ''; let eo = '';
    if (x.e.kcal > 0 && x.left > 50 && !x.logBtn && !x.past) {
      const b = briefHtml(x, rot, step); brief = b.html; Object.assign(rot, b.rot);
      // eat-out: one restaurant pick, a different one each open; only while a meal is still ahead (2.5.103: not your own foods, not in the evening)
      const opts = x.eve || x.left < 250 ? [] : mealIdeas(x, fr0(x), true);
      if (opts.length) { const i = rotPick(opts.length, rot.eo, step, () => true); rot.eo = i; eo = list('Eat out options', [opts[i]]); }
      rotSet(rot);
    }
    const more = list(x.ih, x.ideas ? x.ideas() : []) + list(x.sh, x.snacks ? x.snacks() : []);
    $('#nextBody').innerHTML = `<div class="nst ${x.tone}"><div class="nhd"><i>${x.ic}</i><b>${esc(x.head)}</b></div>${x.lines ? `<div class="nln">${x.lines.map(([k, v]) => `<p><b>${k}</b>${esc(v)}</p>`).join('')}</div>` : `<p class="nsub">${esc(x.sub)}</p>`}<div class="nbar">${bar}</div><div class="nlg">${lg}</div>${x.logBtn ? '<button class="btn primary" type="button" id="nextLog">Log a meal</button>' : ''}</div>`
      + brief + eo + (brief && more ? `<button class="nmore" type="button" id="nextMore">More ideas ›</button><div id="nextMoreL" hidden>${more}</div>` : more)
      + '<button class="ftile" type="button" id="factsBtn"><span><b>Healthy facts</b><small>Protein · Oils · Grains · Sugars · Fruit · Vitamins</small><span class="ftem"><i>🍗</i><i>🫒</i><i>🌾</i><i>🍬</i><i>🫐</i><i>💊</i></span></span><em>›</em></button>'
      + (x.past ? '' : '<div class="nfoot">No AI · from what\'s left today · nothing logged until you tap ＋</div>');
    closeSheets(); $('#nextSheet').hidden = false;
  }
  $('#nudge').addEventListener('click', openNext);
  $('#nextBody').addEventListener('click', (e) => {
    if (e.target.closest('#nextLog')) { closeSheets(); $('#logBtn').click(); return; }
    if (e.target.closest('#factsBtn')) { openFacts(); return; }
    const fb = e.target.closest('.nbrr'); if (fb) { openFacts(+fb.dataset.ft); return; } // the brief links to its Healthy facts tab
    if (e.target.closest('#nextMore')) { $('#nextMoreL').hidden = false; e.target.closest('#nextMore').remove(); return; }
    const b = e.target.closest('[data-idea]'); if (!b) return; const o = ideaView[+b.dataset.idea]; if (!o) return;
    if (o.food) { openAmount(o.food); return; } // amount sheet → basket → Log meal
    o.pick(); closeSheets(); renderAgain(); $('#suggest').hidden = true; $('#logSheet').hidden = false;
  });

  // ---------- My recipes (2.5.74): own subscription. Name · optional photo · Makes · Ingredients · Process · Kcal.
  // Stored in users/{uid}/data/v3Recipes (with a small thumbnail); the full photo in v3RecipePhoto-<id>.
  // Kcal: ingredients picked from the library / My foods (or named exactly like one) with a weight or count are worked
  // out on the phone ("Library"); the rest go to the AI in one call, one item per line ("AI estimate").
  let recipes = null; let rec = null; let recDirty = false; let recPhotoNew; // undefined = unchanged, null = removed, dataURL = new
  const recDoc = () => dataDoc('v3Recipes'); const recPhotoDoc = (id) => dataDoc('v3RecipePhoto-' + id);
  // Starter recipes (2.5.77): added once to everyone with My recipes; deleting one keeps it gone (profile.recSeeds).
  // Healthy Donut: photo Bango Renders (CC0, Wikimedia Commons), sprinkles recoloured pink; files in /app-kcal/recipes/.
  const DONUT_GLAZE_OLD = 'After 30–40 min cooling, glaze with melted dark chocolate.';
  const DONUT_GLAZE = 'After 30–40 min cooling, glaze with melted dark chocolate, then top with pink sprinkles.';
  // 2.5.78: the original recipe (coconut oil), written like a recipe ("1 cup almond flour").
  const DONUT_INGS = [['Almond flour', '1 cup'], ['Oat flour', '1/4 cup'], ['Baking powder', '1.5 tsp'], ['Baking soda', '1/4 tsp'], ['Salt', '1 pinch'], ['Cinnamon', '1/2 tsp'],
    ['Eggs', '2'], ['Maple syrup', '3 tbsp'], ['Coconut oil', '3 tbsp'], ['Lactose-free milk', '1/4 cup'], ['Vanilla extract', '1 tsp'],
    ['Apple cider vinegar', '1 tsp'], ['Dark chocolate 70% (glaze)', '60 g'], ['Pink sprinkles (topping)', '1 tbsp']];
  const REC_SEEDS = [{ id: 'seed-nora-donut', seedV: 3, name: 'Healthy Donut', makes: 8, unit: 'donuts',
    thumb: '/app-kcal/recipes/healthy-donut-thumb.jpg', photoUrl: '/app-kcal/recipes/healthy-donut.jpg',
    ings: DONUT_INGS.map(([item, por]) => ({ item: item.toLowerCase(), por })),
    steps: ['Preheat oven to 180 °C. Lightly grease the donut pan.', 'Whisk the dry ingredients in one bowl.', 'Whisk the wet ingredients in another until smooth and slightly frothy.',
      "Combine and mix until just smooth (don't overmix). Thick but pourable.", 'Spoon or pipe into the pan, about ¾ full.', 'Bake 10–12 min, until golden and springy.',
      'Cool 5 min before removing.', DONUT_GLAZE], calc: null }];
  // A saved copy from an older seed gets the new parts it doesn't have yet (photo, sprinkles, glaze step; 2.5.78 coconut oil, lower case).
  function seedUp(r) {
    if (r.id !== 'seed-nora-donut' || (r.seedV || 1) >= 3) return r;
    const n = { ...r, seedV: 3 }; const sd = REC_SEEDS[0];
    if ((r.seedV || 1) < 2) {
      if (n.name === 'Gut-friendly donuts (nora.dora99)') n.name = sd.name;
      if (!n.thumb && !n.photo) { n.thumb = sd.thumb; n.photoUrl = sd.photoUrl; }
      if (!(n.ings || []).some((x) => /sprinkle/i.test(x.item))) n.ings = [...(n.ings || []), { item: 'Pink sprinkles (topping)', por: '1 tbsp' }];
      n.steps = (n.steps || []).map((t) => (t === DONUT_GLAZE_OLD ? DONUT_GLAZE : t));
    }
    const names = new Set(DONUT_INGS.map(([i]) => i));
    n.ings = (n.ings || []).map((x) => (x.item === 'Olive oil (instead of coconut oil)' ? { item: 'coconut oil', por: x.por || '3 tbsp' }
      : names.has(x.item) ? { ...x, item: x.item.toLowerCase() } : x));
    return n;
  }
  async function loadRecipes() {
    if (recipes) return recipes;
    const snap = await recDoc().get(); let r = [];
    if (snap.exists) { try { r = JSON.parse(snap.data().payload) || []; } catch { r = []; } }
    recipes = Array.isArray(r) ? r : [];
    if (recipes.some((y) => seedUp(y) !== y)) await writeRecipes((l) => l.map(seedUp));
    const done = profile.recSeeds || [];
    const add = REC_SEEDS.filter((x) => !done.includes(x.id) && !recipes.some((y) => y.id === x.id));
    if (add.length) {
      await writeRecipes((l) => [...l, ...add.map((x) => ({ ...JSON.parse(JSON.stringify(x)), updated: new Date().toISOString() }))]);
      profile.recSeeds = [...done, ...add.map((x) => x.id)]; save('profile');
    }
    return recipes;
  }
  async function writeRecipes(mutate) {
    const snap = await recDoc().get(); let r = [];
    if (snap.exists) { try { r = JSON.parse(snap.data().payload) || []; } catch { r = []; } }
    recipes = mutate(Array.isArray(r) ? r : []);
    await recDoc().set({ payload: JSON.stringify(recipes), updatedAt: firebase.firestore.FieldValue.serverTimestamp() });
  }
  const recTotal = (r) => { const t = {}; KEYS.forEach((k) => { t[k] = r.ings.reduce((s, x) => s + (x.v ? num(x.v[k]) : 0), 0); }); return t; };
  const recMakes = (r) => Math.max(1, num(r.makes) || 1);
  const recUnit = (r) => String(r.unit || '').trim() || 'pieces';
  const unitOne = (u) => { const t = u.toLowerCase(); return SING[t] || (t.endsWith('ies') ? t.slice(0, -3) + 'y' : t.endsWith('s') && !t.endsWith('ss') ? t.slice(0, -1) : t); };
  const recReady = (r) => r.calc && r.ings.some((x) => x.v);
  const recPcG = (r) => (num(r.yieldG) > 0 ? r1(num(r.yieldG) / recMakes(r)) : null); // 2.5.97: grams per piece, from the weight after cooking
  const recLine = (r) => (recReady(r) ? `${n0(recMakes(r))} ${recUnit(r)} · ${Math.round(recTotal(r).kcal / recMakes(r))} kcal each` : 'Kcal not calculated yet');

  async function openRecipes() {
    closeSheets(); $('#recListSheet').hidden = false;
    if (!recipes) $('#recList').innerHTML = '<div class="rempty">Loading…</div>';
    try { await loadRecipes(); renderRecipes(); } catch (e) { console.error(e); $('#recList').innerHTML = `<div class="rempty">Could not load (${esc(e.code || e.message)})</div>`; }
  }
  function renderRecipes() {
    refreshTiles();
    const l = (recipes || []).slice().sort((a, b) => String(b.updated || '').localeCompare(String(a.updated || '')));
    $('#recList').innerHTML = l.length ? l.map((r) => `<button class="rrow" type="button" data-rid="${esc(r.id)}">${r.thumb ? `<img class="rth" src="${esc(r.thumb)}" alt="">` : `<span class="rth">${esc((r.name || '?').trim().charAt(0).toUpperCase() || '?')}</span>`}<span><b>${esc(r.name || 'Untitled')}</b><small>${esc(recLine(r))}</small></span><span class="go">›</span></button>`).join('')
      : '<div class="rempty">No recipes yet. Tap ＋ to add your first.</div>';
  }
  $('#recBtn').addEventListener('click', openRecipes);
  $('#recListBack').addEventListener('click', () => { closeSheets(); $('#logSheet').hidden = false; });
  $('#recNew').addEventListener('click', () => openRecipe(null));
  $('#recList').addEventListener('click', (e) => { const b = e.target.closest('[data-rid]'); if (b) openRecipe(b.dataset.rid); });

  // 2.5.78: a recipe opens read-only (View); Edit is its own mode. Each ingredient is one line typed like the recipe
  // ("1 cup almond flour"); the amount at the start is split off as `por`. The method is one box: Enter starts the next step.
  let recMode = 'view'; let recSaved = null; let recHero = null;
  const clone = (o) => JSON.parse(JSON.stringify(o));
  const REC_UNITS = 'g|gr|grams?|kg|mg|ml|l|litres?|liters?|cl|dl|oz|lbs?|cups?|c|tbsp|tbs|tablespoons?|tsp|teaspoons?|servings?|pinch(?:es)?|dash(?:es)?|cloves?|slices?|pieces?|pcs|pc|cans?|handfuls?|scoops?|sticks?|packets?|packs?|bunch(?:es)?|sprigs?|drops?';
  const REC_Q = '(?:\\d+\\/\\d+|\\d+(?:[.,]\\d+)?(?:\\s*[¼½¾⅓⅔⅛]|\\s+\\d+\\/\\d+)?|[¼½¾⅓⅔⅛])';
  const REC_AMT = new RegExp(`^(${REC_Q}(?:\\s*(?:-|–|to)\\s*${REC_Q})?(?:\\s*(?:${REC_UNITS})\\b\\.?)?)\\s*(?:of\\s+)?(.*)$`, 'i');
  const LIST_MARK = /^\s*(?:[-•*·▪●◦–]|\d+\s*[.)]|step\s*\d+\s*[.:)-]?)\s+/i;
  function splitLine(t) {
    const s = String(t || '').replace(LIST_MARK, '').trim(); const m = s.match(REC_AMT);
    return m && m[2].trim() ? { por: m[1].trim(), item: m[2].trim() } : { por: '', item: s };
  }
  const ingLine = (x) => [x.por, x.item].map((v) => String(v || '').trim()).filter(Boolean).join(' ');
  // 2.5.94: an amount typed at the END ("CED peanut butter 65g", "Lakanto 77g (4g is 0 kcal)") is shown first like the others and
  // used for the saved-food match; what was typed is stored unchanged.
  const REC_TAIL = new RegExp(`^(.*?\\S)[\\s,]+(${REC_Q}(?:\\s*(?:-|–|to)\\s*${REC_Q})?\\s*(?:${REC_UNITS})\\b\\.?)\\s*(\\([^)]*\\))?$`, 'i');
  function ingParts(x) {
    const por = String(x.por || '').trim(); const item = String(x.item || '').trim();
    const m = por ? null : item.match(REC_TAIL);
    return m ? { por: m[2].trim(), item: m[1].trim(), note: (m[3] || '').trim() } : { por, item, note: '' };
  }
  const cleanLines = (t) => String(t || '').split(/\r?\n/).map((s) => s.replace(LIST_MARK, '').trim())
    .filter((s) => s && !/^(ingredients?|method|directions?|instructions?|steps?)\s*:?$/i.test(s));
  const FRAC = { '¼': 0.25, '½': 0.5, '¾': 0.75, '⅓': 1 / 3, '⅔': 2 / 3, '⅛': 0.125 };
  const qtyNum = (s) => String(s).trim().replace(',', '.').replace(/(\d)([¼½¾⅓⅔⅛])/g, '$1 $2').split(/\s+/)
    .reduce((a, p) => a + (FRAC[p] !== undefined ? FRAC[p] : p.includes('/') ? p.split('/').reduce((x, y) => x / y) : +p), 0);

  // 2.5.108: cups and spoons ↔ grams. Grams per US cup (240 mL; tbsp = 1/16, tsp = 1/48), standard USDA / baking tables.
  // First match wins, so specific names come first. 0 = do not guess (e.g. sugar-free syrups are thinner than real ones).
  const GPC = [[/(zero|sugar[- ]?free|keto|no[- ]sugar|lakanto).*syrup|syrup.*(zero|sugar[- ]?free|keto|no[- ]sugar)/, 0],
    [/almond (flour|meal)/, 96], [/coconut flour/, 112], [/(tapioca|cassava) (flour|starch)/, 120], [/oat flour/, 92], [/brown rice flour/, 158], [/rice flour/, 158],
    [/corn ?(flour|starch)|cornstarch|potato starch/, 128], [/whole ?(wheat|meal) flour/, 120], [/bread flour/, 127], [/(plain|all[- ]purpose|wheat|cake|self[- ]raising|\bap) flour|^flour$/, 125],
    [/rolled oats|oats\b|oatmeal/, 81], [/coconut sugar|palm sugar/, 192], [/brown sugar/, 220], [/(icing|powdered|confectioner'?s?) sugar/, 120],
    [/erythritol|monk ?fruit|lakanto|allulose|stevia blend/, 192], [/(white|caster|castor|granulated)? ?sugar$|^sugar/, 200],
    [/honey/, 340], [/maple syrup/, 315], [/peanut butter/, 258], [/(almond|cashew) butter|tahini/, 256], [/buttermilk/, 245], [/butter/, 227], [/ghee/, 205],
    [/\boil\b/, 218], [/cocoa powder|cacao powder|\bcocoa\b/, 86], [/chocolate chips?|choc chips?|cacao nibs/, 170],
    [/baking powder/, 220], [/baking soda|bicarbonate/, 220], [/salt/, 288], [/cinnamon/, 125], [/ginger (powder|ground)|ground ginger/, 86], [/nutmeg/, 106],
    [/vanilla (extract|essence)/, 208], [/greek yogh?urt|yogh?urt/, 245], [/(heavy|whipping|thickened) cream/, 238], [/coconut milk/, 240],
    [/(almond|soy|oat|skim|whole|fresh|full[- ]cream|low[- ]fat)? ?milk$/, 245], [/water/, 240], [/soy sauce/, 255], [/lemon juice|lime juice/, 244], [/vinegar/, 240],
    [/ground flax|flax ?(seed)? ?meal/, 112], [/walnuts?/, 117], [/almonds?$/, 143], [/raisins/, 145], [/mashed banana/, 225],
    [/(uncooked|raw|dry)? ?(white )?rice$/, 185], [/quinoa/, 170]];
  const gpcOf = (item) => { const raw = String(item || '').toLowerCase(); if (GPC[0][0].test(raw)) return null; const s = raw.replace(/\([^)]*\)/g, '').trim(); const h = GPC.find(([re]) => re.test(s)); return h && h[1] ? h[1] : null; };
  const VOL = { cup: 1, cups: 1, c: 1, tbsp: 1 / 16, tbs: 1 / 16, tablespoon: 1 / 16, tablespoons: 1 / 16, tsp: 1 / 48, teaspoon: 1 / 48, teaspoons: 1 / 48, ml: 1 / 240 };
  const NICE = [[0, ''], [0.25, '¼'], [1 / 3, '⅓'], [0.5, '½'], [2 / 3, '⅔'], [0.75, '¾'], [1, '']];
  const niceQ = (v) => { const w = Math.floor(v); const [f, s] = NICE.reduce((a, b) => (Math.abs(v - w - b[0]) < Math.abs(v - w - a[0]) ? b : a)); const n = w + (s ? 0 : f);
    return (n ? String(n) : '') + s || '0'; };
  const fmtCup = (cups) => (cups >= 0.23 ? `${niceQ(cups)} cup` : cups * 16 >= 0.9 ? `${niceQ(cups * 16)} tbsp` : `${niceQ(Math.max(cups * 48, 0.25))} tsp`);
  const fmtG = (g) => (g < 10 ? String(r1(g)) : String(Math.round(g))) + ' g';
  // An ingredient's grams: { g, sure (from the table or typed), typed: 'g' | 'vol' | 'n', cup (the cup / spoon text) }.
  function ingGrams(x) {
    const pt = ingParts(x); const m = pt.por.toLowerCase().match(/^([\d.,/¼½¾⅓⅔⅛ ]+?)\s*([a-z]*)\.?$/); if (!m) return null;
    const n = qtyNum(m[1]); const u = m[2]; if (!(n > 0)) return null;
    const gpc = gpcOf(pt.item); const ai = x.src === 'ai' && x.v && num(x.v.g) > 0 ? num(x.v.g) : null;
    if (['g', 'gr', 'gram', 'grams', 'kg'].includes(u)) { const g = n * (u === 'kg' ? 1000 : 1); return { g, sure: true, typed: 'g', cup: gpc ? fmtCup(g / gpc) : '' }; }
    if (VOL[u]) { const cup = u === 'ml' ? '' : pt.por; return gpc ? { g: n * VOL[u] * gpc, sure: true, typed: 'vol', cup } : ai ? { g: ai, sure: false, typed: 'vol', cup } : null; }
    if (!u || /^(large|medium|whole)$/.test(u)) { const e = /egg whites?/.test(pt.item.toLowerCase()) ? 33 : /egg yolks?/.test(pt.item.toLowerCase()) ? 17 : /\beggs?\b/i.test(pt.item) ? 50 : 0;
      if (e) return { g: n * e, sure: true, typed: 'n', cup: '' }; }
    return null;
  }
  const ingHint = (x) => { const r = ingGrams(x); if (!r) return '';
    return r.typed === 'g' ? (r.cup ? `≈ ${r.cup}` : '') : `${r.sure ? '≈' : '~'} ${fmtG(r.g)}`; };

  function openRecipe(id) {
    const src = id && (recipes || []).find((r) => r.id === id);
    rec = src ? clone(src) : { id: 'r-' + newId(), name: '', makes: '', unit: '', ings: [{ item: '', por: '' }, { item: '', por: '' }, { item: '', por: '' }], steps: [''], calc: null, isNew: true };
    if (!rec.ings.length) rec.ings.push({ item: '', por: '' }); if (!rec.steps.length) rec.steps.push('');
    recSaved = src ? clone(src) : null; recDirty = false; recPhotoNew = undefined; recHero = null;
    closeSheets(); $('#recSheet').hidden = false;
    recSetMode(src ? 'view' : 'edit');
    if (rec.photo) {
      const showThumb = () => { if (rec && rec.id === id && !recHero && rec.thumb) { recHero = rec.thumb; if (recMode === 'view') renderHero(); } };
      recPhotoDoc(rec.id).get().then((s) => { if (!(rec && rec.id === id)) return; if (!s.exists) return showThumb(); try { recHero = JSON.parse(s.data().payload); if (recMode === 'view') renderHero(); } catch { showThumb(); } }).catch(showThumb);
    }
  }
  function recSetMode(m) {
    recMode = m; const ed = m === 'edit';
    $('#recView').hidden = ed; $('#recEditor').hidden = !ed; $('#recEdit').hidden = ed; $('#recDone').hidden = !ed;
    $('#recTtl').textContent = ed ? (rec.isNew ? 'New recipe' : 'Edit recipe') : '';
    $('#recSug').hidden = true;
    if (ed) {
      $('#recName').value = rec.name || ''; $('#recMakes').value = rec.makes || ''; $('#recUnit').value = rec.unit || ''; $('#recYield').value = rec.yieldG || '';
      $('#recDel').hidden = !!rec.isNew;
      renderRecPhoto(recPhotoNew === undefined ? rec.thumb || rec.photoUrl || null : recPhotoNew ? recPhotoNew.thumb : null);
      renderIngs(); renderSteps();
      requestAnimationFrame(() => $('#recEditor').querySelectorAll('textarea').forEach(grow)); // heights once it is on screen
    } else renderRecView();
    $('#recSheet .sheet').scrollTop = 0;
  }
  const toList = () => { $('#recSug').hidden = true; closeSheets(); renderRecipes(); $('#recListSheet').hidden = false; };

  // ----- View
  function renderHero() { const url = recHero || rec.photoUrl || null; $('#recHero').hidden = !url; if (url) $('#recHero').src = url; else $('#recHero').removeAttribute('src'); }
  function renderRecView() {
    renderHero();
    const ings = rec.ings.filter((x) => ingLine(x)); const steps = rec.steps.map((t) => t.trim()).filter(Boolean);
    const ready = recReady(rec); const stale = ready && ings.some((x) => !x.v);
    $('#recVName').textContent = rec.name || 'Untitled';
    $('#recChips').innerHTML = [num(rec.makes) ? `<span>Makes <b>${n0(recMakes(rec))} ${esc(recUnit(rec))}</b></span>` : '',
      ready && !stale ? `<span><b>${Math.round(recTotal(rec).kcal / recMakes(rec))}</b> kcal each</span>` : '',
      recPcG(rec) ? `<span><b>${recPcG(rec)} g</b> each</span>` : (() => { const gs = ings.map(ingGrams); return num(rec.makes) && ings.length && gs.every(Boolean) && gs.some((r) => r.typed !== 'g' || r.cup)
        ? `<span><b>≈ ${Math.round(gs.reduce((a, r) => a + r.g, 0) / recMakes(rec))} g</b> each, raw</span>` : ''; })(),
      `<span>${ings.length} ingredient${ings.length === 1 ? '' : 's'}</span>`].join('');
    const { mine } = recFoods(); const shown = ings.some((x) => x.v);
    const tag = (x, pt) => (x.src === 'ai' ? '<small class="ai">AI</small>' : `<small>${mine.some((f) => (x.fid ? f.id === x.fid : f.name.toLowerCase() === pt.item.toLowerCase())) ? 'My foods' : 'Library'}</small>`);
    $('#recVIngs').className = 'rbl' + (shown ? ' ikc' : '');
    // 2.5.109: one switch: off = as typed (cups, spoons, grams mixed), on = grams wherever known
    const gs = ings.map(ingGrams); const any = gs.some((r) => r && r.typed !== 'g'); const um = any && local.get('recUnits', '') === 'g' ? 'g' : '';
    $('#recUnits').hidden = !any; $('#recUnits').setAttribute('aria-checked', String(um === 'g'));
    const amt = (pt, r) => (um === 'g' && r ? `<b>${esc(`${r.sure ? '' : '~'}${fmtG(r.g)}`)}</b> ` : pt.por ? `<b>${esc(pt.por)}</b> ` : '');
    const dough = gs.every(Boolean) ? gs.reduce((a, r) => a + r.g, 0) : 0;
    $('#recDough').hidden = !any; $('#recDough').innerHTML = (dough ? `Raw total ≈ ${Math.round(dough)} g${num(rec.makes) ? ` → ≈ ${Math.round(dough / recMakes(rec))} g each` : ''}<br>` : '')
      + '<b>≈</b> standard cup weight · <b>~</b> AI estimate · cup flour can be ±15–20%: weigh when it matters';
    $('#recVIngs').innerHTML = ings.length ? ings.map((x, k) => { const pt = ingParts(x); const r = gs[k];
      return `<li>${amt(pt, r)}${esc(pt.item)}${pt.note ? ` <span class="inote">${esc(pt.note)}</span>` : ''}${shown && x.v ? `<span class="ikv">${tag(x, pt)}${Math.round(num(x.v.kcal))}</span>` : ''}</li>`; }).join('') : '<li class="no">No ingredients yet · tap Edit</li>';
    $('#recKey').hidden = !shown;
    $('#recVSteps').innerHTML = steps.length ? steps.map((t) => `<li>${esc(t)}</li>`).join('') : '<li class="no">No steps yet · tap Edit</li>';
    renderRecKcal();
  }
  function renderRecKcal() {
    const ings = rec.ings.filter((x) => ingLine(x)); const ready = recReady(rec); const stale = ready && ings.some((x) => !x.v);
    const t = recTotal(rec); const m = recMakes(rec); const u = esc(unitOne(recUnit(rec))); const uG = u + (recPcG(rec) ? ` (${recPcG(rec)} g)` : '');
    const box = $('#recKcal'); box.className = 'rkc' + (stale ? ' stale' : '');
    box.innerHTML = (ready ? `<div class="top"><b>${Math.round(t.kcal / m)}</b><span>kcal per ${uG}</span><em>batch ${n0(t.kcal)} kcal</em></div><div class="m">P ${r1(t.p / m)} · F ${r1(t.f / m)} · C ${r1(t.c / m)} per ${u}</div>`
      : `<div class="none">${ings.length ? `Tap Calculate kcal to get the kcal per ${u}.` : 'Tap Edit to add the ingredients.'}</div>`)
      + (stale ? '<div class="warn">Ingredients changed · tap Update kcal</div>' : '')
      + `<div class="rrow2"><button class="p" type="button" id="recCalc"${ings.length ? '' : ' disabled'}>${rec.calc ? 'Update kcal' : 'Calculate kcal'}</button><button class="w" type="button" id="recFood"${!ready || stale ? ' disabled' : ''}>Save to My foods</button></div>`;
  }
  $('#recUnits').addEventListener('click', () => { local.set('recUnits', $('#recUnits').getAttribute('aria-checked') === 'true' ? '' : 'g'); renderRecView(); });
  $('#recKcal').addEventListener('click', (e) => { if (e.target.closest('#recCalc')) recCalc(); else if (e.target.closest('#recFood')) recFood(); });

  // ----- Edit
  function renderRecPhoto(url) {
    $('#recPhoto').querySelectorAll(':scope > :not(input)').forEach((n) => n.remove());
    $('#recPhoto').insertAdjacentHTML('beforeend', url ? `<img src="${esc(url)}" alt=""><span class="t">📷 Change photo<small><button class="rm" type="button" id="recPhotoRm">Remove photo</button></small></span>`
      : '<span class="rpadd">📷</span><span class="t">Add photo<small>optional</small></span>');
  }
  const recChanged = () => { recDirty = true; };
  $('#recName').addEventListener('input', () => { rec.name = $('#recName').value; recChanged(); });
  $('#recMakes').addEventListener('input', () => { rec.makes = $('#recMakes').value; recChanged(); });
  $('#recUnit').addEventListener('input', () => { rec.unit = $('#recUnit').value; recChanged(); });
  $('#recYield').addEventListener('input', () => { rec.yieldG = $('#recYield').value; recChanged(); });
  function grow(t) { t.style.height = 'auto'; t.style.height = t.scrollHeight + 'px'; }
  window.addEventListener('resize', () => { if (recMode === 'edit' && !$('#recSheet').hidden) $('#recEditor').querySelectorAll('textarea').forEach(grow); });

  // Ingredients: one row per line.
  const ingRowHtml = (x, i) => `<div class="rir" data-i="${i}"><button class="grip" type="button" aria-label="Drag to move">⠿</button><textarea rows="1" placeholder="${i ? 'e.g. 2 eggs' : 'e.g. 1 cup almond flour'}" autocomplete="off" enterkeyhint="next">${esc(ingLine(x))}</textarea><span class="rgh">${esc(ingHint(x))}</span><button class="x" type="button" aria-label="Remove">✕</button></div>`;
  const ingTas = () => [...$('#recIngs').querySelectorAll('textarea')];
  function renderIngs() { $('#recIngs').innerHTML = rec.ings.map(ingRowHtml).join(''); ingTas().forEach(grow); }
  const reindexIngs = () => $('#recIngs').querySelectorAll('.rir').forEach((r, i) => { r.dataset.i = i; });
  function setIng(ta) { // the row's text → its ingredient
    const x = rec.ings[+ta.closest('.rir').dataset.i]; const p = splitLine(ta.value);
    if (p.item === x.item && p.por === x.por) return x;
    if (x.fid && p.item !== x.item) delete x.fid;
    x.item = p.item; x.por = p.por; x.v = null; x.src = null; recChanged(); return x;
  }
  function addIngRows(after, lines, focus) { // new rows after row `after` (-1 = at the top); focus the last one
    const xs = lines.map(splitLine); rec.ings.splice(after + 1, 0, ...xs);
    const html = xs.map((x) => ingRowHtml(x, 1)).join(''); const ref = $('#recIngs').children[after];
    if (ref) ref.insertAdjacentHTML('afterend', html); else $('#recIngs').insertAdjacentHTML('afterbegin', html);
    reindexIngs(); const tas = ingTas().slice(after + 1, after + 1 + xs.length); tas.forEach(grow); recChanged();
    const last = tas[tas.length - 1]; if (focus && last) { last.focus(); const p = focus === 'start' ? 0 : last.value.length; last.setSelectionRange(p, p); }
    return last;
  }
  $('#recIngs').addEventListener('input', (e) => {
    const ta = e.target; if (ta.tagName !== 'TEXTAREA') return; const i = +ta.closest('.rir').dataset.i;
    if (ta.value.includes('\n')) { const ls = ta.value.split(/\r?\n/); ta.value = ls[0]; setIng(ta); grow(ta); addIngRows(i, ls.slice(1).length ? ls.slice(1) : [''], 'end'); return; }
    const x = setIng(ta); grow(ta); recSuggest(ta, x); ta.closest('.rir').querySelector('.rgh').textContent = ingHint(x);
  });
  $('#recIngs').addEventListener('keydown', (e) => {
    const ta = e.target; if (ta.tagName !== 'TEXTAREA' || e.isComposing) return; const i = +ta.closest('.rir').dataset.i;
    if (e.key === 'Enter') { // next ingredient (the text after the cursor moves down with it)
      e.preventDefault(); $('#recSug').hidden = true; const a = ta.value.slice(ta.selectionEnd); ta.value = ta.value.slice(0, ta.selectionStart); setIng(ta); grow(ta); addIngRows(i, [a], 'start');
    } else if (e.key === 'Backspace' && !ta.value && i > 0) { // an empty line: remove it, back to the line above
      e.preventDefault(); const prev = ingTas()[i - 1]; prev.focus(); prev.setSelectionRange(prev.value.length, prev.value.length);
      rec.ings.splice(i, 1); ta.closest('.rir').remove(); reindexIngs(); recChanged();
    }
  });
  $('#recIngs').addEventListener('paste', (e) => {
    const ta = e.target; if (ta.tagName !== 'TEXTAREA') return; const ls = cleanLines((e.clipboardData || window.clipboardData).getData('text'));
    if (ls.length < 2) return; e.preventDefault();
    const i = +ta.closest('.rir').dataset.i; const before = ta.value.slice(0, ta.selectionStart); const after = ta.value.slice(ta.selectionEnd);
    ta.value = before + ls[0]; setIng(ta); grow(ta); const rest = ls.slice(1); rest[rest.length - 1] += after; addIngRows(i, rest, 'end');
  });
  $('#recIngs').addEventListener('focusin', (e) => { if (e.target.tagName === 'TEXTAREA') recSuggest(e.target, rec.ings[+e.target.closest('.rir').dataset.i]); });
  $('#recIngs').addEventListener('focusout', () => setTimeout(() => { const f = document.activeElement; if (!recSugDown && !(f && f.tagName === 'TEXTAREA' && f.closest('#recIngs'))) $('#recSug').hidden = true; }, 200));
  $('#recIngs').addEventListener('click', (e) => {
    const b = e.target.closest('.x'); if (!b) return; const row = b.closest('.rir'); rec.ings.splice(+row.dataset.i, 1); row.remove(); $('#recSug').hidden = true;
    if (!rec.ings.length) { rec.ings.push({ item: '', por: '' }); renderIngs(); } else reindexIngs(); recChanged();
  });
  // Drag the ⠿ handle to move an ingredient (2.5.95).
  let ingDrag = null;
  $('#recIngs').addEventListener('pointerdown', (e) => {
    const g = e.target.closest('.grip'); if (!g || ingDrag) return; e.preventDefault();
    const row = g.closest('.rir'); $('#recSug').hidden = true; if (document.activeElement && document.activeElement.closest('#recIngs')) document.activeElement.blur();
    ingDrag = { row, y0: e.clientY }; try { g.setPointerCapture(e.pointerId); } catch { /* old browsers */ } row.classList.add('drag');
  });
  $('#recIngs').addEventListener('pointermove', (e) => {
    const d = ingDrag; if (!d) return; e.preventDefault();
    const at = () => d.row.offsetTop; const before = at(); const dy = e.clientY - d.y0;
    const c = before + dy + d.row.offsetHeight / 2; const prev = d.row.previousElementSibling; const next = d.row.nextElementSibling;
    if (next && c > next.offsetTop + next.offsetHeight / 2) next.after(d.row); else if (prev && c < prev.offsetTop + prev.offsetHeight / 2) prev.before(d.row);
    d.y0 += at() - before; d.row.style.transform = `translateY(${e.clientY - d.y0}px)`;
  });
  const ingDrop = () => {
    const d = ingDrag; if (!d) return; ingDrag = null; d.row.classList.remove('drag'); d.row.style.transform = '';
    const order = [...$('#recIngs').querySelectorAll('.rir')].map((r) => +r.dataset.i);
    if (order.some((v, k) => v !== k)) { rec.ings = order.map((k) => rec.ings[k]); reindexIngs(); recChanged(); }
  };
  $('#recIngs').addEventListener('pointerup', ingDrop); $('#recIngs').addEventListener('pointercancel', ingDrop);
  $('#recAddIng').addEventListener('click', () => addIngRows(rec.ings.length - 1, [''], 'end'));
  $('#recPaste').addEventListener('click', async () => {
    let t = ''; try { t = await navigator.clipboard.readText(); } catch { t = ''; }
    const ls = cleanLines(t);
    if (!ls.length) { // no clipboard access: paste into an empty line by hand
      let i = rec.ings.findIndex((x) => !ingLine(x));
      if (i < 0) addIngRows(rec.ings.length - 1, [''], 'end'); else { const ta = ingTas()[i]; ta.focus(); }
      toast('Copy the list first, then long-press the empty line and tap Paste', 4500); return;
    }
    rec.ings = rec.ings.filter((x) => ingLine(x)); renderIngs(); addIngRows(rec.ings.length - 1, ls, false);
    toast(`Added ${ls.length} ingredient${ls.length === 1 ? '' : 's'}`);
  });

  // Method: one box, a numbered line per step.
  const stepRowHtml = (t, i) => `<div class="rms"><b>${i + 1}.</b><textarea rows="1" placeholder="${i ? '' : 'First step'}">${esc(t)}</textarea></div>`;
  const stepTas = () => [...$('#recSteps').querySelectorAll('textarea')];
  function renderSteps() { if (!rec.steps.length) rec.steps = ['']; $('#recSteps').innerHTML = rec.steps.map(stepRowHtml).join(''); stepTas().forEach(grow); }
  const syncSteps = () => { rec.steps = stepTas().map((t) => t.value); };
  const renumber = () => $('#recSteps').querySelectorAll('.rms b').forEach((b, i) => { b.textContent = `${i + 1}.`; });
  function addSteps(ta, lines, caret) { // new steps after `ta`; focus the last one
    let ref = ta.closest('.rms'); let last = null;
    lines.forEach((t) => { ref.insertAdjacentHTML('afterend', stepRowHtml(t, 1)); ref = ref.nextElementSibling; last = ref.querySelector('textarea'); grow(last); });
    renumber(); syncSteps(); recChanged();
    if (last) { last.focus(); const p = caret === 'start' ? 0 : last.value.length; last.setSelectionRange(p, p); }
  }
  $('#recSteps').addEventListener('keydown', (e) => {
    const ta = e.target; if (ta.tagName !== 'TEXTAREA' || e.isComposing) return;
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault(); const a = ta.value.slice(ta.selectionEnd); ta.value = ta.value.slice(0, ta.selectionStart); grow(ta); addSteps(ta, [a], 'start');
    } else if (e.key === 'Backspace' && ta.selectionStart === 0 && ta.selectionEnd === 0) {
      const tas = stepTas(); const i = tas.indexOf(ta); if (i < 1) return;
      e.preventDefault(); const prev = tas[i - 1]; const L = prev.value.length; prev.value += ta.value; prev.focus(); prev.setSelectionRange(L, L);
      ta.closest('.rms').remove(); grow(prev); renumber(); syncSteps(); recChanged();
    }
  });
  $('#recSteps').addEventListener('input', (e) => {
    const ta = e.target; if (ta.tagName !== 'TEXTAREA') return;
    if (ta.value.includes('\n')) { const ls = ta.value.split(/\r?\n/); ta.value = ls[0]; grow(ta); addSteps(ta, ls.slice(1), 'end'); return; }
    grow(ta); syncSteps(); recChanged();
  });
  $('#recSteps').addEventListener('paste', (e) => {
    const ta = e.target; if (ta.tagName !== 'TEXTAREA') return; const ls = cleanLines((e.clipboardData || window.clipboardData).getData('text'));
    if (ls.length < 2) return; e.preventDefault();
    const before = ta.value.slice(0, ta.selectionStart); const after = ta.value.slice(ta.selectionEnd);
    ta.value = before + ls[0]; grow(ta); const rest = ls.slice(1); rest[rest.length - 1] += after; addSteps(ta, rest, 'end');
  });
  $('#recSteps').addEventListener('click', (e) => { if (e.target === $('#recSteps')) { const t = stepTas().pop(); if (t) { t.focus(); t.setSelectionRange(t.value.length, t.value.length); } } });

  // Type-ahead for an ingredient: raw foods (with their other names), My foods, and the grocery part of the library.
  let recSugView = []; let recSugFor = null; let recSugDown = false;
  function recFoods() {
    const { mine, host } = allFoods();
    const isRaw = (f) => /^host-\d+$/.test(f.id) && /^Raw - /.test(HOST_FOODS[+f.id.slice(5)].cat || '');
    const grocery = host.filter((f) => isRaw(f) || LIB_CATS.includes(HOST_FOODS[+f.id.slice(5)].cat));
    return { mine, host, grocery };
  }
  function recSuggest(inp, x) {
    const q = ingParts(splitLine(inp.value)).item.toLowerCase(); const box = $('#recSug');
    if (q.length < 2 || x.fid) { box.hidden = true; return; }
    const { mine, host, grocery } = recFoods(); const words = q.split(/\s+/);
    const hit = (n) => words.every((w) => n.toLowerCase().includes(w));
    const raw = rawAliasHits(q).map((a) => ({ ...host[a.i], name: `${cap(a.alias)} · ${host[a.i].name.charAt(0).toLowerCase()}${host[a.i].name.slice(1)}`, pick: cap(a.alias) }));
    const seen = new Set(raw.map((f) => f.id));
    recSugView = [...raw, ...[...mine, ...grocery].filter((f) => hit(f.name) && !seen.has(f.id))].slice(0, 6);
    const nm = newFoodName(ingParts(splitLine(inp.value)).item); const canNew = !recSugView.length && nm.length >= 3 && !mine.some((f) => f.name.toLowerCase() === nm.toLowerCase());
    if (!recSugView.length && !canNew) { box.hidden = true; return; }
    recSugFor = { inp, x };
    box.innerHTML = recSugView.map((f, i) => `<button class="frow" type="button" data-s="${i}"><span><b>${esc(f.name)}</b><small>${esc(f.label)} · ${f.labelKcal} kcal</small></span><span class="plus1">＋</span></button>`).join('')
      + (canNew ? newFoodRow(nm, 'data-new') : '');
    box.hidden = false; placeSug();
  }
  // Under the row, or above it when the keyboard leaves no room below; follows the sheet as it scrolls.
  function placeSug() {
    const box = $('#recSug'); if (box.hidden || !recSugFor || !recSugFor.inp.isConnected) return;
    const r = recSugFor.inp.getBoundingClientRect(); const vh = window.visualViewport ? window.visualViewport.height : innerHeight;
    const h = Math.min(box.scrollHeight, 240); const below = r.bottom + 4 + h <= vh || r.top - 4 - h < 0;
    Object.assign(box.style, { left: r.left + 'px', width: r.width + 'px', right: 'auto', top: (below ? r.bottom + 4 : r.top - 4 - h) + 'px' });
  }
  if (window.visualViewport) window.visualViewport.addEventListener('resize', placeSug);
  $('#recSug').addEventListener('pointerdown', (e) => { e.preventDefault(); recSugDown = true; });
  $('#recSug').addEventListener('click', (e) => {
    recSugDown = false; const s = recSugFor;
    if (e.target.closest('[data-new]') && s) { $('#recSug').hidden = true; openNewFood(newFoodName(ingParts(splitLine(s.inp.value)).item), { from: 'rec', rec: s }); return; }
    const b = e.target.closest('[data-s]'); $('#recSug').hidden = true; if (!b || !s) return;
    const f = recSugView[+b.dataset.s]; s.x.item = f.pick || f.name; s.x.fid = f.id; s.x.v = null; s.x.src = null;
    s.inp.value = ingLine(s.x); grow(s.inp); s.inp.focus(); s.inp.setSelectionRange(s.inp.value.length, s.inp.value.length);
    recChanged();
  });
  $('#recSheet .sheet').addEventListener('scroll', placeSug);

  // A row worked out on the phone: a library food + "120 g" / "250 ml" / "2" / "2 eggs" (its portion name).
  function recLocal(x) {
    const { mine, host } = recFoods(); const all = [...mine, ...host];
    let f = x.fid ? all.find((y) => y.id === x.fid) : null;
    const pt = ingParts(x); const name = pt.item.toLowerCase();
    if (!f) f = all.find((y) => y.name.toLowerCase() === name);
    if (!f) { const a = rawAliasHits(name).find((h) => h.whole && RAW_ALIAS[HOST_FOODS[h.i].item].includes(name)); if (a) f = host[a.i]; }
    if (!f) return null;
    const m = pt.por.toLowerCase().match(/^([\d.,/¼½¾⅓⅔⅛ ]+?)\s*([a-z]*)\.?$/);
    if (!m) return null;
    const n = qtyNum(m[1]); const u = m[2];
    if (!(n > 0)) return null;
    if (['g', 'gram', 'grams', 'ml', 'kg', 'l'].includes(u) && f.perG) return scale(f.perG, n * (u === 'kg' || u === 'l' ? 1000 : 1));
    if (VOL[u] && u !== 'ml' && f.perG) { const gpc = gpcOf(pt.item); if (gpc) return scale(f.perG, n * VOL[u] * gpc); }
    if (f.perP && (!u || u === f.pName || SING[u] === f.pName || unitOne(u) === f.pName)) return scale(f.perP, n);
    return null;
  }
  // The stored recipe (photo changes are applied by Done).
  const recOut = () => ({ id: rec.id, name: String(rec.name || '').trim(), makes: num(rec.makes) || '', unit: String(rec.unit || '').trim(), yieldG: num(rec.yieldG) || '',
    ings: rec.ings.filter((x) => ingLine(x)).map((x) => ({ item: x.item.trim(), por: String(x.por || '').trim(), ...(x.fid ? { fid: x.fid } : {}), ...(x.v ? { v: x.v, src: x.src } : {}) })),
    steps: rec.steps.map((t) => t.trim()).filter(Boolean), calc: rec.calc || null,
    thumb: recPhotoNew === undefined ? rec.thumb || null : recPhotoNew ? recPhotoNew.thumb : null,
    photo: recPhotoNew === undefined ? !!rec.photo : !!recPhotoNew, photoUrl: recPhotoNew === undefined ? rec.photoUrl || null : null,
    ...(rec.seedV ? { seedV: rec.seedV } : {}), updated: new Date().toISOString() });
  async function recStore() { const out = recOut(); await writeRecipes((l) => [...l.filter((r) => r.id !== out.id), out]); rec = clone(out); recSaved = clone(out); return out; }

  // Calculate / Update kcal (in the View); the result is saved with the recipe.
  async function recCalc() {
    const rows = rec.ings.filter((x) => ingLine(x)); if (!rows.length) { toast('Add an ingredient first'); return; }
    rows.forEach((x) => { const v = recLocal(x); if (v) { x.v = v; x.src = 'lib'; } else if (x.src === 'lib') { x.v = null; x.src = null; } });
    const ask = rows.filter((x) => !x.v);
    const btn = $('#recCalc');
    if (ask.length) {
      if (!user) { toast('Sign in first'); return; }
      btn.disabled = true; btn.textContent = 'Calculating…';
      const text = `RECIPE INGREDIENTS (raw, before cooking or baking). Return exactly ${ask.length} item${ask.length === 1 ? '' : 's'}, one for each line below, in the same order, each for the full amount given:\n`
        + ask.map((x, i) => `${i + 1}. ${ingLine(x)}`).join('\n');
      try {
        const res = await estimate(text, []); const its = toEntry(res, text).items;
        const words = (t) => new Set(libWords(t));
        ask.forEach((x, i) => {
          let it = its.length === ask.length ? its[i] : null;
          if (!it) { const w = words(x.item); it = its.map((y) => ({ y, s: [...words(y.item)].filter((z) => w.has(z)).length })).sort((a, b) => b.s - a.s)[0]; it = it && it.s ? it.y : null; }
          if (it) { x.v = {}; KEYS.forEach((k) => { x.v[k] = num(it[k]); }); if (it.unit !== 'ml' && num(it.amount) > 0) x.v.g = r1(num(it.amount)); x.src = 'ai'; }
        });
      } catch (e) { console.error(e); toast('Could not calculate (' + (e.message || e) + ')'); }
    }
    const miss = rows.filter((x) => !x.v);
    if (miss.length) toast(`Could not work out: ${miss.map((x) => ingLine(x)).join(', ')}`, 5000);
    if (rows.some((x) => x.v)) rec.calc = { at: new Date().toISOString() };
    try { await recStore(); } catch (e) { console.error(e); toast('Could not save (' + (e.code || e.message) + ')'); }
    if (recMode === 'view') renderRecView();
  }
  // Photo: shrunk on the phone. Thumbnail 160 px (in the list), photo 900 px (its own doc).
  function shrink(file, max, square) {
    return new Promise((ok, bad) => {
      const img = new Image(); const url = URL.createObjectURL(file);
      img.onload = () => { URL.revokeObjectURL(url);
        let sw = img.naturalWidth, sh = img.naturalHeight, sx = 0, sy = 0;
        if (square) { const s = Math.min(sw, sh); sx = (sw - s) / 2; sy = (sh - s) / 2; sw = sh = s; }
        const k = Math.min(1, max / Math.max(sw, sh)); const c = document.createElement('canvas'); c.width = Math.round(sw * k); c.height = Math.round(sh * k);
        c.getContext('2d').drawImage(img, sx, sy, sw, sh, 0, 0, c.width, c.height); ok(c.toDataURL('image/jpeg', square ? 0.7 : 0.74)); };
      img.onerror = () => { URL.revokeObjectURL(url); bad(new Error('Not an image')); }; img.src = url;
    });
  }
  $('#recPhotoIn').addEventListener('change', async (e) => {
    const f = e.target.files && e.target.files[0]; e.target.value = ''; if (!f) return;
    try { recPhotoNew = { photo: await shrink(f, 900), thumb: await shrink(f, 160, true) }; renderRecPhoto(recPhotoNew.thumb); recChanged(); }
    catch { toast('Could not read that photo'); }
  });
  $('#recPhoto').addEventListener('click', (e) => { if (e.target.closest('#recPhotoRm')) { e.preventDefault(); recPhotoNew = null; renderRecPhoto(null); recChanged(); } });

  $('#recEdit').addEventListener('click', () => recSetMode('edit'));
  // Done: save, then back to the View.
  $('#recDone').addEventListener('click', async () => {
    $('#recSug').hidden = true; syncSteps();
    rec.name = $('#recName').value.trim(); if (!rec.name) { toast('Give the recipe a name'); $('#recName').focus(); return; }
    if (!recDirty && !rec.isNew) { recSetMode('view'); return; }
    const btn = $('#recDone'); btn.disabled = true;
    try {
      if (recPhotoNew) await recPhotoDoc(rec.id).set({ payload: JSON.stringify(recPhotoNew.photo), updatedAt: firebase.firestore.FieldValue.serverTimestamp() });
      else if (recPhotoNew === null && rec.photo) await recPhotoDoc(rec.id).delete().catch(() => {});
      const hero = recPhotoNew === undefined ? recHero : recPhotoNew ? recPhotoNew.photo : null;
      const out = await recStore(); recHero = hero; recPhotoNew = undefined; recDirty = false;
      toast(`📒 ${out.name} saved`); recSetMode('view');
    } catch (e) { console.error(e); toast('Could not save (' + (e.code || e.message) + ')'); }
    btn.disabled = false;
  });
  $('#recBack').addEventListener('click', () => {
    if (recMode === 'edit') {
      if (recDirty && !confirm(rec.isNew ? 'Leave without saving?' : 'Discard your changes?')) return;
      if (rec.isNew || !recSaved) { toList(); return; }
      rec = clone(recSaved); recPhotoNew = undefined; recDirty = false; recSetMode('view'); return;
    }
    toList();
  });
  $('#recDel').addEventListener('click', async () => {
    if (!confirm(`Delete “${rec.name || 'this recipe'}”?`)) return;
    try { const id = rec.id; if (rec.photo) await recPhotoDoc(id).delete().catch(() => {});
      await writeRecipes((l) => l.filter((r) => r.id !== id)); recDirty = false; toast('Deleted'); toList(); }
    catch (e) { toast('Could not delete (' + (e.code || e.message) + ')'); }
  });
  // Save to My foods: one piece, so typing the name in Log a meal finds it ("1 cookie").
  async function recFood() {
    const name = String(rec.name || '').trim(); if (!name) { toast('Give the recipe a name'); return; }
    const m = recMakes(rec); const t = recTotal(rec); const one = unitOne(recUnit(rec));
    const per = {}; KEYS.forEach((k) => { per[k] = k === 'kcal' ? Math.round(t[k] / m) : r1(t[k] / m); });
    const g = recPcG(rec); // with the weight after cooking, the food can be logged in grams too
    const food = { id: 'k3f-' + newId(), item: name, brand: '', serving: `1 ${one}${g ? ` (${g} g)` : ''}`, ...per, recipe: rec.id, addedAt: new Date().toISOString() };
    try {
      await writeLibrary((lib) => [...lib.filter((x) => String(x.item || '').toLowerCase() !== name.toLowerCase() || String(x.id || '').startsWith('seed-')), food]);
      toast(`☆ ${name} saved to My foods · 1 ${one}${g ? ` (${g} g)` : ''} = ${per.kcal} kcal`, 4000);
    } catch (e) { console.error(e); toast('Could not save (' + (e.code || e.message) + ')'); }
  }

  // ---------- Healthy facts (2.5.105): tabs by what you swap; every row gets the same 3 checks with fixed rules.
  // USDA FoodData Central, SR Legacy unless noted. Meat & seafood per 100 g raw (2.5.92): breast 05746, thigh 05096, pork tenderloin 10060,
  // pork belly 10005, beef top sirloin 23625, beef 80/20 23572, lamb 17001, salmon 15236, mackerel 15046, shrimp 15270, squid 15175, octopus 15166;
  // egg, firm tofu 172475, plain non-fat Greek yogurt. Rice cooked: brown 169704, white 168878 (a bowl = 150 g). Flours per 30 g: almond + oat
  // Foundation 2261420 / 2261421, whole wheat Foundation 790085, chickpea 174288, plain white 169761; green banana flour: a pack label (Branded 2387534).
  // Oils per tbsp: canola, olive, avocado, peanut, palm, coconut; butter 173410; ghee (butter oil) 173412. Fruit: guava, apple, banana, berries
  // 171711 / 167755 / 173946. Sugars per 4 g (1 tsp): white, brown, molasses; coconut sugar from labels. GI: University of Sydney.
  // Row: e emoji, n name, sub, k kcal, p protein, fb fibre, c carbs, f fat, s sat fat (g, per the tab's portion), g grams in the portion.
  const FR = (e, n, sub, g, k, p, fb, c, f, s, more = {}) => ({ e, n, sub, g, k, p, fb, c, f, s, ...more });
  const FACTS = {
    protein: [FR('🐔', 'Chicken breast', 'no skin', 100, 120, 22.5, 0, 0, 2.6, 0.6), FR('🐷', 'Pork lean', 'tenderloin', 100, 109, 21, 0, 0, 2.2, 0.7),
      FR('🦐', 'Prawn', '', 100, 85, 20.1, 0, 0, 0.5, 0.1), FR('🫘', 'Tofu', 'firm', 100, 144, 17.3, 2.3, 2.8, 8.7, 1.3),
      FR('🦑', 'Squid', '', 100, 92, 15.6, 0, 3.1, 1.4, 0.4), FR('🐙', 'Octopus', '', 100, 82, 14.9, 0, 2.2, 1.0, 0.2),
      FR('🥛', 'Greek yogurt', 'plain, 0% fat', 100, 59, 10.2, 0, 3.6, 0.4, 0.1), FR('🐄', 'Beef lean', 'sirloin', 100, 135, 21.9, 0, 0, 4.6, 1.7),
      FR('🐟', 'Salmon', 'farmed', 100, 208, 20.4, 0, 0, 13.4, 3.1), FR('🐔', 'Chicken thigh', 'no skin', 100, 121, 19.7, 0, 0, 4.1, 1.1),
      FR('🐟', 'Mackerel', '', 100, 205, 18.6, 0, 0, 13.9, 3.3), FR('🥚', 'Eggs', '2 eggs', 100, 143, 12.6, 0, 0.7, 9.5, 3.1),
      FR('🥩', 'Mince', '20% fat*', 100, 254, 17.2, 0, 0, 20, 7.6), FR('🐑', 'Lamb', '', 100, 267, 16.9, 0, 0, 21.6, 9.5),
      FR('🐷', 'Pork belly', '', 100, 518, 9.3, 0, 0, 53, 19.3)],
    oils: [FR('🌼', 'Canola', '', 14, 124, 0, 0, 0, 14, 1.0), FR('🫒', 'Olive', '', 13.5, 119, 0, 0, 0, 13.5, 1.9),
      FR('🥑', 'Avocado oil', '', 14, 124, 0, 0, 0, 14, 1.6), FR('🥜', 'Peanut oil', '', 13.5, 119, 0, 0, 0, 13.5, 2.3),
      FR('🌴', 'Palm', '', 13.6, 120, 0, 0, 0, 13.6, 6.7), FR('🧈', 'Butter', '', 14.2, 102, 0.1, 0, 0, 11.5, 7.3),
      FR('🧈', 'Ghee', '', 12.8, 112, 0, 0, 0, 12.7, 7.9), FR('🥥', 'Coconut oil', '', 13.6, 117, 0, 0, 0, 13.5, 11.2)],
    rice: [FR('🍚', 'Brown rice', '', 150, 185, 4.1, 2.4, 38.4, 1.5, 0.4), FR('🍚', 'White rice', '', 150, 195, 4.0, 0.6, 42.3, 0.4, 0.1)],
    flours: [FR('🫘', 'Chickpea', 'besan', 30, 116, 6.7, 3.2, 17.3, 2.0, 0.2), FR('🌾', 'Whole wheat', '', 30, 111, 4.5, 3.2, 21.4, 0.8, 0.1),
      FR('🌾', 'Oat', '', 30, 116, 4.0, 3.2, 21.0, 1.9, 0.4), FR('🍌', 'Green banana', 'label*', 30, 100, 1.0, 3.0, 24, 0, 0),
      FR('🌰', 'Almond', '', 30, 173, 7.9, 2.8, 4.9, 15.1, 1.1), FR('🥖', 'Plain white', '', 30, 109, 3.1, 0.8, 22.9, 0.3, 0.1)],
    sugars: [FR('🌿', 'Allulose', '', 4, 2, 0, 0, 4, 0, 0, { gi: 0, x: '0.7× as sweet · bloating if a lot' }),
      FR('🍈', 'Monk fruit', '', 4, 0, 0, 0, 0, 0, 0, { gi: 0, x: 'packs are mostly erythritol' }),
      FR('🌱', 'Stevia', '', 4, 0, 0, 0, 0, 0, 0, { gi: 0, x: 'bitter aftertaste' }),
      FR('🧊', 'Erythritol', '', 4, 1, 0, 0, 4, 0, 0, { gi: 0, x: 'a clotting study, still debated' }),
      FR('🫙', 'Molasses', '', 4, 12, 0, 0, 3, 0, 0, { gi: 55, x: 'GI 55 · a little iron, potassium' }),
      FR('🥥', 'Coconut sugar', '', 4, 15, 0, 0, 4, 0, 0, { gi: 54, x: 'GI 54 · still sugar' }),
      FR('🟫', 'Brown sugar', '', 4, 15, 0, 0, 3.9, 0, 0, { gi: 64, x: 'GI 64' }),
      FR('🍬', 'White sugar', '', 4, 15, 0, 0, 4, 0, 0, { gi: 65, x: 'GI 65' }),
      FR('🧪', 'Dextrose', '', 4, 16, 0, 0, 4, 0, 0, { gi: 100, x: 'GI 100 · filler in many "0 kcal" packets' })],
    fruit: [FR('🍈', 'Guava', '', 100, 68, 2.6, 5.4, 14.3, 1.0, 0.3, { su: 8.9 }), FR('raspberry', 'Raspberry', '', 100, 52, 1.2, 6.5, 11.9, 0.7, 0, { su: 4.4 }),
      FR('blackberry', 'Blackberry', '', 100, 43, 1.4, 5.3, 9.6, 0.5, 0, { su: 4.9 }), FR('blueberry', 'Blueberry', '', 100, 57, 0.7, 2.4, 14.5, 0.3, 0, { su: 10 }),
      FR('🍎', 'Apple', '', 100, 52, 0.3, 2.4, 13.8, 0.2, 0, { su: 10.4 }), FR('🍌', 'Banana', '', 100, 89, 1.1, 2.6, 22.8, 0.3, 0.1, { su: 12.2 })],
    benefits: { cols: ['Vit C|immunity', 'Vit K|bones', 'Manganese|metabolism', 'Anthocyanin|antioxidant'], best: ['hi', 'hi', 'hi', 'hi'], unit: [' mg', ' µg', ' mg', ' mg'],
      rows: [['blueberry', 'Blue', [9.7, 19.3, 0.34, 163]], ['raspberry', 'Rasp', [26.2, 7.8, 0.67, 49]], ['blackberry', 'Black', [21, 19.8, 0.65, 101]]] },
    vitamins: [ // letter, photo, food, amount, % daily, what it does, also in
      ['A', 'sweet-potato', 'Sweet potato, baked', '961 µg', 107, 'Eyes, skin', 'Also: carrot, pumpkin'],
      ['B3', 'chicken', 'Chicken breast, cooked', '13.7 mg', 86, 'Turns food into energy', 'Also: tuna, peanuts'],
      ['C', 'guava', 'Guava', '228 mg', 253, 'Immunity, iron uptake', 'Also: red capsicum, kiwi'],
      ['D', 'salmon', 'Salmon, cooked', '13.1 µg', 66, 'Bones, muscles', 'Also: egg yolk, sardines'],
      ['E', 'almonds', 'Almonds', '25.6 mg', 171, 'Protects cells', 'Also: sunflower seeds, peanuts'],
    ],
    // Fats (2.5.72), for high LDL: saturated fat per usual portion, USDA SR Legacy. Portion weights: oil tbsp 13.6 g, butter 14.2 g,
    // ghee 12.8 g, desiccated coconut 2 tbsp 10 g, coconut water 1 cup 240 g, egg 50 g. Day's limit 13 g (≈6% of 2,000 kcal, AHA).
    // [name, portion, saturated fat g, cholesterol mg, total fat g (2.5.102: SR Legacy, e.g. tofu 172475, thigh with skin 172385,
    // eye of round 171761, coconut water 170174, dark chocolate 170273, desiccated coconut 170170, butter 173410, ghee 173412, santan 170172)]
    fats: [['Prawns', '100 g', 0.1, 161, 0.5], ['Coconut water', '1 cup', 0.4, 0, 0.5], ['Chicken breast, no skin', '100 g', 0.6, 73, 2.6], ['Canola oil', '1 tbsp', 1.0, 0, 14],
      ['Tofu, firm', '100 g', 1.3, 0, 8.7], ['Lean pork (tenderloin)', '100 g', 0.7, 65, 2.2], ['Lean beef (eye of round)', '100 g', 1.0, 62, 2.5], ['Egg', '1 egg', 1.6, 186, 4.8], ['Olive oil', '1 tbsp', 1.9, 0, 13.5],
      ['Salmon', '100 g', 3.1, 55, 13.4], ['Milk chocolate', '20 g', 3.7, 5, 5.9], ['Chicken thigh, with skin', '100 g', 4.5, 98, 16.6],
      ['Dark chocolate 70–85%', '20 g', 4.9, 1, 8.5], ['Desiccated coconut', '2 tbsp', 5.7, 0, 6.5], ['Palm oil', '1 tbsp', 6.7, 0, 13.6], ['Butter', '1 tbsp', 7.3, 31, 11.5],
      ['Beef mince, 20% fat', '100 g', 7.6, 71, 20], ['Ghee', '1 tbsp', 7.9, 38, 12.7], ['Coconut oil', '1 tbsp', 11.2, 0, 13.5], ['Pork belly', '100 g', 19.3, 72, 53],
      ['Santan (coconut milk)', '100 ml', 21.1, 0, 23.8]],
  };
  // The 3 checks (2.5.105). ok ✓ · mid – · no ! · na (nothing to judge).
  // Fat loss: fills you per kcal = protein + fibre per 100 kcal (8+ ✓, under 4 !), or almost no kcal (5 or less ✓); over 4 kcal a gram = kcal-dense !.
  // LDL: sat fat 1 g or less, or 20% of the fat or less ✓; 4 g+ (FDA "high", 20% of daily) or 2 g+ at over 40% of the fat !.
  // Blood sugar: sweeteners by GI (0 ✓, any sugar !); under 1 g carbs n/a; 5 g or less ✓; else carbs per 1 g fibre (10 or less ✓, over 20 !).
  const ckFat = (r) => { const fill = ((r.p + r.fb) / Math.max(r.k, 1)) * 100;
    return r.k <= 5 ? 'ok' : r.k / r.g > 4 || fill < 4 ? 'no' : fill >= 8 ? 'ok' : 'mid'; };
  const ckLdl = (r) => (r.s <= 1 || r.s <= r.f * 0.2 ? 'ok' : r.s >= 4 || (r.s >= 2 && r.s > r.f * 0.4) ? 'no' : 'mid');
  const ckSug = (r) => { if (r.gi != null) return r.gi === 0 ? 'ok' : 'no'; if (r.c < 1) return 'na'; if (r.c <= 5) return 'ok';
    const x = r.fb ? r.c / r.fb : 99; return x <= 10 ? 'ok' : x <= 20 ? 'mid' : 'no'; };
  const CKV = { ok: '✓', mid: '–', no: '!' };
  function checkTable(unit, list, nums) {
    const rows = list.map((r, i) => ({ ...r, i, v: [ckFat(r), ckLdl(r), ckSug(r)] }));
    const cnt = (r, x) => r.v.filter((y) => y === x).length; const rate = (r) => cnt(r, 'ok') / Math.max(1, 3 - cnt(r, 'na'));
    rows.sort((a, b) => rate(b) - rate(a) || cnt(a, 'no') - cnt(b, 'no') || a.i - b.i); // most ✓ first, then fewest !
    const pic = (k) => (/^\p{Extended_Pictographic}/u.test(k) ? `<span class="fem">${k}</span>` : `<img src="${FACT_IMG(k)}" alt="" loading="lazy">`);
    return `<table class="ftab ck"><tr><th>${unit}</th><th>kcal</th><th>🔥<br>Fat<br>loss</th><th>❤️<br>LDL</th><th>🩸<br>Blood<br>sugar</th></tr>${rows.map((r) => `<tr><td><div class="cnm">${pic(r.e)}<span>${esc(r.n)}${r.sub ? ` <small>${esc(r.sub)}</small>` : ''}</span></div>`
      + `<div class="cnum">${nums(r)}${r.f >= 1 ? `<span class="cfb" style="width:${Math.max(4, Math.min(44, Math.round(r.f * 2.9)))}px"><i style="width:${Math.round((r.s / r.f) * 100)}%"></i></span><b>${r1(r.f)} g</b>` : ''}</div></td>`
      + `<td class="ckk">${r.k}</td>${r.v.map((x) => (x === 'na' ? '<td class="cna">n/a</td>' : `<td><span class="cv ${x}">${CKV[x]}</span></td>`)).join('')}</tr>`).join('')}</table>`;
  }
  const hiB = (v, lim, u = '') => `<b${v >= lim ? ' class="hi"' : ''}>${r1(v)}${u}</b>`; // FDA "good source" per portion: protein 5 g, fibre 2.8 g
  const nPF = (r) => `<span>P ${hiB(r.p, 5)}</span><span>Fibre ${hiB(r.fb, 2.8)}</span><span>Carb <b>${r1(r.c)}</b></span>`;
  function ckFoot(sugarRule, bars = true) {
    const fat = '<span class="cfl"><i class="s"></i>sat fat</span><span class="cfl"><i></i>other fat, mostly mono + poly</span>';
    return `<div class="crules">${bars ? `<div class="clg">${fat}</div>` : ''}<table>
      <tr><td>🔥 Fat loss</td><td>✓ protein + fibre 8 g+ per 100 kcal · ! under 4, or kcal-dense</td></tr>
      <tr><td>❤️ LDL</td><td>✓ sat fat 1 g or less, or ≤ 20% of the fat · ! 4 g+</td></tr>
      <tr><td>🩸 Sugar</td><td>${sugarRule || '✓ up to 10 g carbs per 1 g fibre · ! over 20'}</td></tr></table></div>`;
  }
  const FACT_IMG = (k) => `/app-kcal/facts/${k}.jpg`;
  let factTab = 5; // 2.5.105: tabs Protein · Oils · Grains · Sugars · Fruit · Vitamins (data-ft = the page below)
  function factTable(t, noKcal) { // noKcal (2.5.73): not fat loss, so lowest kcal isn't marked best
    const best = t.cols.map((_, j) => { if (noKcal && t.cols[j] === 'kcal') return NaN; const v = t.rows.map((r) => r[2][j]).filter((x) => typeof x === 'number'); return t.best[j] === 'hi' ? Math.max(...v) : Math.min(...v); });
    const pic = (k) => (!k ? '' : /^\p{Extended_Pictographic}/u.test(k) ? `<span class="fem">${k}</span>` : `<img src="${FACT_IMG(k)}" alt="" loading="lazy">`);
    const cell = (v, j) => (v == null ? '—' : typeof v === 'string' ? esc(v) : `${v.toLocaleString()}${t.unit[j]}`);
    return `<table class="ftab"><tr><th></th>${t.cols.map((c) => `<th>${c.split('|').map(esc).join('<br>')}</th>`).join('')}</tr>${t.rows.map((r) => `<tr><td><span class="fnm">${pic(r[0])}${esc(r[1])}</span></td>${r[2].map((v, j) => `<td${v === best[j] ? ' class="fb"' : ''}>${cell(v, j)}</td>`).join('')}</tr>`).join('')}</table>`;
  }
  function renderFacts() {
    document.querySelectorAll('#factTabs button').forEach((b) => b.classList.toggle('on', +b.dataset.ft === factTab));
    const h = (t, s) => `<div class="fhd">${t}<small>${s}</small></div>`;
    const src = (s) => `<div class="fsrc">${s}</div>`;
    const story = (ic, s) => `<div class="cstory"><i>${ic}</i><span>${s}</span></div>`;
    $('#factsBody').innerHTML = [
      () => h('Grains &amp; flours', 'rice per bowl (150 g cooked) · flour per 30 g (¼ cup)')
        + story('🌾', 'Chickpea flour passes all three. Almond flour is low carb, but mostly fat: watch the portion. Brown rice beats white on blood sugar.')
        + `<div class="card">${checkTable('Rice · 1 bowl', FACTS.rice, nPF)}</div>`
        + `<div class="card">${checkTable('Flour · 30 g', FACTS.flours, nPF)}${ckFoot()}${src('Rice fills you little for its kcal: half a bowl and more veg helps. * Green banana flour: from a pack label, brands vary; its resistant starch acts like fibre. Source: USDA FoodData Central; carbs to fibre 10:1, Harvard School of Public Health.')}</div>`,
      () => h('Fruit', 'per 100 g, fresh')
        + story('🍈', 'All six are fine for LDL and blood sugar. For fat loss, guava and raspberry or blackberry fill you most.')
        + `<div class="card">${checkTable('Fruit · 100 g', FACTS.fruit, (r) => `<span>Fibre ${hiB(r.fb, 2.8)}</span><span>Carb <b>${r1(r.c)}</b></span><span>Sugar <b>${r1(r.su)}</b></span>`)}${ckFoot(undefined, false)}</div>`
        + h('Benefits', '') + `<div class="card">${factTable(FACTS.benefits)}${src('Anthocyanins: the purple-blue pigments, measured antioxidants. Source: USDA.<br>Photos, Wikimedia Commons: Vaccinium corymbosum(01) (CC BY-SA 3.0); raspberries Dominique Lyon (CC0); blackberries Ivar Leidus (CC BY-SA 4.0).')}</div>`,
      () => h('Vitamin stars', 'best everyday food for each, per 100 g') + `<div class="vgrid">${FACTS.vitamins.map((v, i) => `<div class="vcard${i === 4 ? ' wide' : ''}"><img src="${FACT_IMG(v[1])}" alt="${esc(v[2])}" loading="lazy"><div><span class="vl">${v[0]}</span><b>${esc(v[2])}</b><p><em>${v[3]}</em> · ${v[4]}% of daily</p><small>${esc(v[5])}</small><small>${esc(v[6])}</small></div></div>`).join('')}</div>`
        + src('Daily values: A 900 µg, B3 16 mg, C 90 mg, D 20 µg, E 15 mg. Source: USDA.<br>Photos, Wikimedia Commons: sweet potato SarKaLay (CC0); chicken Infrogmation of New Orleans, salmon Petar Milošević, almonds Ivar Leidus (CC BY-SA 4.0); guava Sakurai Midori (CC BY-SA 3.0).'),
      () => h('Sugars &amp; sweeteners', 'per 4 g (1 tsp of sugar), or as sweet')
        + story('🍬', 'Every sugar is sugar, even coconut and brown. The 0-kcal ones pass all three: see what to watch.')
        + `<div class="card">${checkTable('Per tsp', FACTS.sugars, (r) => `<span>${esc(r.x)}</span>`)}${ckFoot('✓ GI 0, no rise in blood sugar · ! any real sugar', false)}${src('Monk fruit and stevia: pure extract. Under 5 kcal a packet can say 0. WHO 2023: no sweetener helps long-term weight loss. Sources: USDA, FDA, WHO, University of Sydney GI database, Nature Medicine 2023.')}</div>`,
      () => h('Oils &amp; fats', 'per 1 tbsp')
        + story('🫒', 'Every oil is about 120 kcal a tbsp, so none is light. Pick by the red part of the bar.')
        + `<div class="card">${checkTable('Oil · 1 tbsp', FACTS.oils, (r) => `<span>sat <b class="${r.s >= 4 ? 'bad' : 'hi'}">${r1(r.s)} g</b></span>`)}${ckFoot()}</div>`
        + h('Hidden sat fat · for high LDL', 'per usual portion · lowest first · bar: share of a day\'s limit (13 g)')
        + `<div class="card"><table class="ftab fats"><tr><th></th><th>Fat</th><th>Sat fat</th><th>Of day</th><th>Chol.*<br>mg</th></tr>${FACTS.fats.slice().sort((a, b) => a[2] - b[2]).map((r, i) => {
          const pc = Math.round((r[2] / 13) * 100); const bad = pc > 50;
          return `<tr><td><span class="fnm"><span class="rk${bad ? ' bad' : ''}">${i + 1}</span><span>${esc(r[0])}<small>${esc(r[1])}</small></span></span></td><td class="ft">${r[4]} g</td><td class="${bad ? 'no' : pc < 10 ? 'fb' : ''}">${r[2]} g</td><td><span class="fbar"><i class="${bad ? 'r' : ''}" style="width:${Math.min(pc, 100) * 0.22}px"></i><em>${pc}%</em></span></td><td>${r[3]}</td></tr>`; }).join('')}</table>`
        + src('* Cholesterol in food does not directly become LDL. Saturated fat is the main thing that raises LDL: keep it under ~6% of kcal (13 g on 2,000 kcal). Chicken: the skin holds the fat. Egg white has none. Coconut and palm have no cholesterol but still raise LDL. Chocolate: look for cocoa butter, not vegetable fat. Processed meats: keep rare.<br>Sources: USDA, American Heart Association.') + '</div>',
      () => h('Protein · meat, seafood &amp; more', 'per 100 g raw (tofu, yogurt: as sold)')
        + story('🍗', 'Lean meat, seafood, tofu and Greek yogurt pass. Fatty cuts: see the red part of the bar.')
        + `<div class="card">${checkTable('Protein · 100 g', FACTS.protein, (r) => `<span>P ${hiB(r.p, 10)}</span>`)}${ckFoot()}${src('Cooked meat weighs about 25% less (water cooks out): 100 g cooked ≈ 130 g raw, so cooked chicken breast ≈ 30 g protein per 100 g. * Mince: pork or beef, varies by shop. Omega-3: salmon, mackerel. For LDL, saturated fat matters more than cholesterol. Source: USDA SR Legacy.')}</div>`,
    ][factTab]();
    $('#factsBody').scrollTop = 0;
  }
  function openFacts(tab) { if (Number.isInteger(tab)) factTab = tab; closeSheets(); renderFacts(); $('#factsSheet').hidden = false; }
  $('#factTabs').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; factTab = +b.dataset.ft; renderFacts(); });
  $('#factsBack').addEventListener('click', openNext);
  $('#setTargetBtn').addEventListener('click', openProfile);
  Object.entries(PF).forEach(([k, s]) => $(s).addEventListener('input', () => {
    profile[k] = $(s).value; save('profile'); renderProfile(); renderTarget(); renderWater(); renderWeight();
  }));
  $('#goalOpts').addEventListener('click', (e) => { if (e.target.closest('#planRow')) openMode(keyOf(new Date())); });
  function closeSheets() { document.querySelectorAll('.sheet-bg').forEach((x) => { x.hidden = true; }); editing = null; creating = false; }
  // Called when a sheet the full list opened is dismissed: go back to the list.
  document.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', () => {
    if (!$('#infoSheet').hidden) { $('#infoSheet').hidden = true; return; } // back to the profile under it
    const fromSave = !$('#foodSheet').hidden; const fromAmt = !$('#amtSheet').hidden; closeSheets();
    if (fromAmt) { $('#logSheet').hidden = false; return; }
    if (fromSave) maybeBack(); else backTo = null;
  }));
  document.querySelectorAll('.sheet-bg').forEach((bg) => bg.addEventListener('click', (e) => { if (e.target !== bg) return; if (bg.id === 'fedSheet') { if (fed && !fed.id) return; fedDone(); return; } closeSheets(); }));

  renderAll();
})();
