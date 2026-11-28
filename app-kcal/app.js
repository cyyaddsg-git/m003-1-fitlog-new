// KCAL APP (v3, live since 2.5.4) — personal calorie tracker, phone-first.
// Photos (max 2) and/or text → Gemini (via /api/gemini, Firebase ID token) → one log entry with
// kcal P F C Su Fb. Totals are summed HERE, never by the model. Data lives in Firestore at
// users/{uid}/data/{v3Profile|v3Log|v3Water} as { payload: JSON string } — same pattern as v2.5.2,
// new doc names so the old app's data is never overwritten. The user's v2 custom foods
// (users/{uid}/data/library) and the shared default library (lib/generated_libraries.js) are the
// food memory sent with each request.
(() => {
  const VERSION = '2.5.10';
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
  let myFoods = [];  // v2 custom foods from users/{uid}/data/library
  function loadCache(uid) {
    profile = { ...DEFAULT_PROFILE, ...local.get(uid + '.profile', {}) };
    log = local.get(uid + '.log', {});
    water = local.get(uid + '.water', {});
    weights = local.get(uid + '.weight', {});
  }

  // ---------- Firebase (same project as v2.5.2) ----------
  // Home-screen app (standalone): pop-ups do not work, and a redirect through firebaseapp.com loses
  // its result to Safari's storage partitioning. So there, sign-in goes by redirect through this
  // site's own /__/auth (vercel.json proxies it to firebaseapp.com). Needs
  // https://fitlog-koala.vercel.app/__/auth/handler in the Google OAuth client's redirect URIs.
  const STANDALONE = !!(navigator.standalone || (window.matchMedia && matchMedia('(display-mode: standalone)').matches));
  const OWN_AUTH = STANDALONE && location.hostname === 'fitlog-koala.vercel.app';
  firebase.initializeApp({
    apiKey: 'AIzaSyAkZEa4mnvTl2tW1__2JBLaEcWgQxD9qfU',
    authDomain: OWN_AUTH ? location.hostname : 'fitlog-koala.firebaseapp.com',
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
  const DOCS = { profile: 'v3Profile', log: 'v3Log', water: 'v3Water', weight: 'v3Weight' };
  const state = () => ({ profile, log, water, weight: weights });
  let mode = 'docs';          // 'docs' | 'settings'
  let settingsBase = {};      // the v2 settings payload, kept as it was
  const dirty = new Set(); let saveTimer = null; let saveWarned = false;
  const denied = (e) => e && (e.code === 'permission-denied' || /permission/i.test(e.message || ''));
  function save(which) {
    if (!user) return;
    local.set(user.uid + '.' + which, state()[which]);
    dirty.add(which);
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
          if (saveWarned) { saveWarned = false; toast('Saved to cloud ✓'); }
          return;
        } catch (e) { if (!denied(e)) throw e; mode = 'settings'; local.set(user.uid + '.mode', mode); }
      }
      await dataDoc('settings').set({ payload: JSON.stringify({ ...settingsBase, kcal3: state() }), updatedAt: stamp });
    } catch (e) {
      kinds.forEach((k) => dirty.add(k));
      console.error('[kcal] save failed', e);
      // Both places refused (e.g. expired Firestore rules): try the preferred docs again next time,
      // and say so once per session, not on every retry.
      if (denied(e)) { mode = 'docs'; local.set(user.uid + '.mode', mode); }
      if (!saveWarned) { saveWarned = true; toast('Not saved to cloud yet (' + (e.code || e.message) + ') — kept on this phone, retrying', 7000); }
      clearTimeout(saveTimer); saveTimer = setTimeout(flush, 30000);
      return;
    }
    if (saveWarned) { saveWarned = false; toast('Saved to cloud ✓'); }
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
      if (got.profile) profile = { ...DEFAULT_PROFILE, ...got.profile }; else save('profile');
      if (got.log) log = got.log; else save('log');
      if (got.water) water = got.water; else save('water');
      if (got.weight) weights = got.weight; else save('weight');
    };
    try {
      const [st, lib] = await Promise.all([read('settings').catch(() => undefined), read('library').catch(() => undefined)]);
      settingsBase = st && typeof st === 'object' ? { ...st } : {};
      const inSettings = settingsBase.kcal3; delete settingsBase.kcal3;
      myFoods = Array.isArray(lib) ? lib.filter((e) => e && e.item && !String(e.id || '').startsWith('seed-')) : [];
      if (local.get(user.uid + '.mode', 'docs') === 'settings' || inSettings) mode = 'settings';
      if (mode === 'docs') {
        try {
          const [p, l, w, wt] = await Promise.all([read(DOCS.profile), read(DOCS.log), read(DOCS.water), read(DOCS.weight)]);
          apply({ profile: p, log: l, water: w, weight: wt });
        } catch (e) {
          if (!denied(e)) throw e;
          mode = 'settings'; local.set(user.uid + '.mode', mode);
        }
      }
      if (mode === 'settings') apply(inSettings || {});
      ['profile', 'log', 'water', 'weight'].forEach((k) => local.set(user.uid + '.' + k, state()[k]));
    } catch (e) {
      console.error('[kcal] load failed', e);
      toast('Could not load from cloud (' + (e.code || e.message) + ') — showing this phone\'s copy', 6000);
    }
    renderAll();
  }

  auth.onAuthStateChanged((u) => {
    user = u || null;
    if (user) { loadCache(user.uid); renderAll(); loadCloud(); }
    else { profile = { ...DEFAULT_PROFILE }; log = {}; water = {}; weights = {}; myFoods = []; renderAll(); }
  });
  async function signIn() {
    const provider = new firebase.auth.GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });
    try {
      if (STANDALONE) { await auth.signInWithRedirect(provider); return; }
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
  const GOALS = [
    { id: 'build', name: 'Muscle build', kcal: (t) => t * 1.10, pPerKg: 2.0, fatPct: 0.25 },
    { id: 'maintain', name: 'Maintain', kcal: (t) => t, pPerKg: 1.6, fatPct: 0.30 },
    { id: 'cut', name: 'Fat loss', kcal: (t, bmr) => Math.max(bmr, t * 0.80), pPerKg: 2.2, fatPct: 0.25 },
  ];
  function targetsFor(p) {
    const w = +p.weight, h = +p.height, a = +p.age;
    if (!w || !h || !a) return null;
    const bmr = 10 * w + 6.25 * h - 5 * a + (p.sex === 'male' ? 5 : -161); // Mifflin–St Jeor
    const tdee = bmr * (+p.act || 1.2);
    return GOALS.map((g) => {
      const kcal = Math.round(g.kcal(tdee, bmr) / 10) * 10;
      const pG = Math.round(g.pPerKg * w);
      const fG = Math.round(kcal * g.fatPct / 9);
      const cG = Math.max(0, Math.round((kcal - pG * 4 - fG * 9) / 4));
      return { ...g, kcal, p: pG, f: fG, c: cG, su: Math.min(50, Math.round(tdee * 0.10 / 4 / 5) * 5), fb: p.sex === 'male' ? 38 : 25 };
    });
  }
  const currentTarget = () => (targetsFor(profile) || []).find((g) => g.id === profile.goal) || null;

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
    $('#dayTitle').textContent = dayOffset === 0 ? 'Today' : dayOffset === -1 ? 'Yesterday' : d.toLocaleDateString(undefined, { weekday: 'long' });
    $('#dayLabel').textContent = d.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' });
    $('#dayNext').disabled = dayOffset >= 0;
    $('#signinCard').hidden = !!user;
    const av = $('#profileBtn');
    if (user && user.photoURL) { av.style.backgroundImage = `url("${user.photoURL}")`; av.classList.add('img'); }
    else { av.style.backgroundImage = ''; av.classList.remove('img'); }
    renderTarget(); renderWater(); renderLog(); renderAgain(); renderWeek(); renderWeight(); renderGuide();
  }
  function renderGuide() {
    const hasTarget = !!currentTarget(); const hasMeal = Object.values(log).some((d) => d && d.length);
    $('#guide').hidden = !user || (hasTarget && hasMeal);
    $('#g1').classList.toggle('done', hasTarget); $('#g2').classList.toggle('done', hasMeal);
  }
  function renderTarget() {
    const eaten = dayTotals(); const t = currentTarget();
    const kcal = Math.round(eaten.kcal);
    $('#goalLine').textContent = t ? `${t.name} · ${t.kcal.toLocaleString()} kcal` : 'No target yet';
    $('#eaten').textContent = kcal.toLocaleString();
    $('#setTargetBtn').hidden = !!t || !user;
    const left = t ? t.kcal - kcal : null;
    $('#left').textContent = left == null ? kcal.toLocaleString() : Math.abs(left).toLocaleString();
    $('#leftLbl').textContent = left == null ? 'kcal eaten' : left < 0 ? 'kcal over' : 'kcal left';
    $('#ofLine').textContent = t ? `of ${t.kcal.toLocaleString()} kcal` : '';
    $('#hero').classList.toggle('over', left != null && left < 0);
    const pct = t ? Math.min(100, (kcal / t.kcal) * 100) : 0;
    $('#ringFill').setAttribute('stroke-dasharray', `${pct} 100`);
    $('#ringFill').style.opacity = pct > 0 ? 1 : 0;
    const rows = [['Protein', 'p'], ['Fat', 'f'], ['Carbs', 'c'], ['Sugar', 'su'], ['Fibre', 'fb']];
    $('#macroBars').innerHTML = rows.map(([label, k]) => {
      const goal = t ? t[k] : null; const v = Math.round(eaten[k]);
      const cls = goal == null ? '' : k === 'fb' ? (v >= goal ? 'met' : '') : (v > goal ? 'over' : '');
      const pct = goal ? Math.min(100, (v / goal) * 100) : 0;
      return `<div class="mac ${cls}"><span class="k">${label}</span><span class="v">${v}<small>${goal != null ? '/' + goal : ''}g</small></span><span class="track"><span class="fill" style="width:${pct}%"></span></span></div>`;
    }).join('');
  }
  let pending = null; // { key, label } while Gemini works
  function renderLog() {
    const list = (log[dayKey()] || []).slice().sort((a, b) => String(b.at).localeCompare(String(a.at)));
    const pend = pending && pending.key === dayKey()
      ? `<div class="entry pending"><span class="nm"><span class="tm">Analysing…</span>${esc(pending.label)}</span><span class="kc"></span><span class="mc">Gemini is working it out</span></div>` : '';
    $('#logList').innerHTML = pend + (list.length ? list.map((e) => {
      const t = e.total || {};
      const tm = e.at ? new Date(e.at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : '';
      return `<button class="entry" type="button" data-id="${esc(e.id)}">
        <span class="nm"><span class="tm">${tm}</span>${esc(e.name)}${e.confidence === 'low' ? '<span class="lo">rough</span>' : ''}</span>
        <span class="kc">${Math.round(num(t.kcal))} <small>kcal</small></span>
        <span class="mc">P ${r1(t.p)} · F ${r1(t.f)} · C ${r1(t.c)} · Su ${r1(t.su)} · Fb ${r1(t.fb)}</span></button>`;
    }).join('') : (pend ? '' : `<p class="muted empty">${user ? 'No meals yet — tap ＋ Log meal below.' : 'Sign in to see your meals.'}</p>`));
  }

  // ---------- water: +/- 250 ml ----------
  const waterGoal = () => { const w = +profile.weight; return w ? Math.max(1500, Math.round(w * 35 / 250) * 250) : 2000; };
  function renderWater() {
    const ml = water[dayKey()] || 0; const goal = waterGoal();
    $('#waterTxt').textContent = `${+(ml / 1000).toFixed(2)} of ${(goal / 1000).toFixed(1)} L${ml >= goal ? ' ✓' : ''}`;
    $('#waterBar').style.width = Math.min(100, (ml / goal) * 100) + '%';
    $('#waterMinus').disabled = !ml;
  }
  function addWater(d) {
    if (!user) { toast('Sign in first'); return; }
    water[dayKey()] = Math.max(0, (water[dayKey()] || 0) + d);
    save('water'); renderWater();
  }
  $('#waterPlus').addEventListener('click', () => addWater(250));
  $('#waterMinus').addEventListener('click', () => addWater(-250));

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
  }
  function clearDraft() { photos[0] = null; photos[1] = null; $('#mealText').value = ''; renderThumbs(); }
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
      const [, item, size, kcal, p, f, c, su, fb] = line.split(',');
      return { item, serving: size, kcal: num(kcal), p: num(p), f: num(f), c: num(c), su: num(su), fb: num(fb) };
    }).filter((e) => e.item);
  }
  const HOST_FOODS = parseHostCsv();
  const fmtFood = (e) => `${e.brand ? e.brand + ' ' : ''}${e.item} | ${e.serving || [e.qty, e.unit].filter(Boolean).join(' ') || '1 serving'} | ${Math.round(num(e.kcal))} kcal, P ${r1(e.p)}, F ${r1(e.f)}, C ${r1(e.c)}, Su ${r1(e.su)}, Fb ${r1(e.fb)}`;
  function foodMemory(text) {
    const words = String(text || '').toLowerCase().split(/[^a-z0-9฀-๿一-鿿]+/).filter((w) => w.length > 2);
    let mine = myFoods;
    if (mine.length > 60) {
      const scored = mine.map((e) => {
        const hay = `${e.brand || ''} ${e.item}`.toLowerCase();
        return { e, s: words.reduce((n, w) => n + (hay.includes(w) ? 1 : 0), 0) };
      });
      const hits = scored.filter((x) => x.s > 0).sort((a, b) => b.s - a.s).map((x) => x.e);
      mine = [...hits, ...mine.slice(-20).reverse()].filter((e, i, a) => a.indexOf(e) === i).slice(0, 60);
    }
    const lines = [...mine.map(fmtFood), ...HOST_FOODS.map(fmtFood)];
    return lines.length ? '\n\nLIBRARY_CONTEXT (item | serving | values per that serving):\n' + lines.join('\n') : '';
  }

  // ---------- Gemini ----------
  // Prompt, model chain and request body live in gemini-prompt.js (shared with the scheduled check).
  const { MODELS, PROMPT_VERSION, buildBody, readAnswer } = window.KCAL_PROMPT;
  const requestBody = (text, images, legacy) => buildBody(text, images, foodMemory(text), legacy);

  async function callModel(model, body) {
    const token = await user.getIdToken();
    const ctrl = new AbortController(); const timer = setTimeout(() => ctrl.abort(), 60000);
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
  async function estimate(text, images) {
    let lastErr;
    for (const model of MODELS) {
      for (const legacy of [false, true]) {
        try { return { ...(await callModel(model, requestBody(text, images, legacy))), model }; }
        catch (e) {
          lastErr = e;
          if (e.status === 401) throw e;
          if (e.status === 400 && !legacy) continue; // schema field rejected → retry with the other one
          break; // next model
        }
      }
    }
    throw lastErr || new Error('No model answered');
  }

  function toEntry(res, text) {
    const items = res.items.map((it) => {
      const o = { item: String(it.item || 'Item') };
      KEYS.forEach((k) => { o[k] = k === 'kcal' ? Math.round(num(it[k])) : r1(it[k]); });
      return o;
    });
    const total = {};
    KEYS.forEach((k) => { total[k] = k === 'kcal' ? items.reduce((s, it) => s + it.kcal, 0) : r1(items.reduce((s, it) => s + it[k], 0)); });
    const notes = (Array.isArray(res.notes) ? res.notes : []).map(String).filter(Boolean).slice(0, 3);
    const calc = 4 * total.p + 4 * total.c + 9 * total.f;
    if (total.kcal > 80 && Math.abs(calc - total.kcal) / total.kcal > 0.25) {
      notes.push(`Check: macros add up to ~${Math.round(calc)} kcal, not ${total.kcal}.`);
    }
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
  function recentMeals() {
    const all = Object.values(log).flat().filter((e) => e && e.name && e.total)
      .sort((a, b) => String(b.at).localeCompare(String(a.at)));
    const seen = new Set(); const out = [];
    for (const e of all) { const k = e.name.trim().toLowerCase(); if (!seen.has(k)) { seen.add(k); out.push(e); } if (out.length >= 10) break; }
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
    const copy = JSON.parse(JSON.stringify(src));
    Object.assign(copy, { id: newId(), at: new Date().toISOString(), again: src.id, notes: [] });
    delete copy.edited;
    closeSheets();
    addEntry(copy, dayKey(), `${copy.name} · ${Math.round(num(copy.total.kcal))} kcal (again)`);
  });

  // Analyse: the sheet closes at once and the meal shows as "Analysing…" in the list.
  $('#logBtn').addEventListener('click', () => {
    if (!user) { toast('Sign in first'); signIn(); return; }
    renderAgain(); $('#logSheet').hidden = false;
  });
  $('#addBtn').addEventListener('click', async () => {
    if (pending) { toast('Still analysing the last meal…'); return; }
    if (!user) { toast('Sign in first'); signIn(); return; }
    const text = $('#mealText').value.trim();
    const images = photos.filter(Boolean);
    if (!images.length && !text) { toast('Take a photo or type what you ate first'); return; }
    const key = dayKey(); // log to the day on screen (so yesterday can be back-filled)
    const draft = { text, photos: photos.slice() };
    pending = { key, label: text || (images.length > 1 ? '2 photos' : 'Photo') };
    clearDraft(); closeSheets(); renderLog();
    try {
      const entry = toEntry(await estimate(text, images), text);
      pending = null;
      addEntry(entry, key, `${entry.name} · ${entry.total.kcal} kcal`);
    } catch (e) {
      pending = null; renderLog();
      console.error('[kcal] estimate failed', e);
      // Put the draft back so nothing has to be retaken.
      photos[0] = draft.photos[0]; photos[1] = draft.photos[1]; $('#mealText').value = draft.text; renderThumbs();
      const s = e.status;
      toast(s === 429 ? 'Gemini is busy (quota) — try again in a minute'
        : s === 401 ? 'Session expired — sign in again'
        : e.name === 'AbortError' ? 'Gemini took too long — try again'
        : 'Could not analyse (' + e.message + ')', 9000, { label: 'Retry', fn: () => { $('#logSheet').hidden = false; } });
    }
  });

  // ---------- entry sheet ----------
  const EF = { kcal: '#eKcal', p: '#eP', f: '#eF', c: '#eC', su: '#eSu', fb: '#eFb' };
  let editing = null;
  let creating = false;
  function openManual(name = '') {
    if (!user) { toast('Sign in first'); return; }
    closeSheets();
    creating = true;
    editing = { id: newId(), name, input: '', items: [], notes: [], total: { kcal: 0, p: 0, f: 0, c: 0, su: 0, fb: 0 }, confidence: 'high', model: 'manual' };
    $('#eName').value = name;
    Object.values(EF).forEach((s) => { $(s).value = ''; });
    $('#eItemsHead').hidden = true; $('#eItems').hidden = true; $('#entryActions').hidden = true;
    $('#entryTitle').textContent = 'New meal';
    $('#entrySheet').hidden = false;
    setTimeout(() => (name ? $('#eKcal') : $('#eName')).focus(), 50);
  }
  $('#manualBtn').addEventListener('click', () => openManual($('#mealText').value.trim()));
  $('#logList').addEventListener('click', (e) => {
    const b = e.target.closest('.entry'); if (!b) return;
    editing = (log[dayKey()] || []).find((x) => x.id === b.dataset.id); if (!editing) return;
    creating = false;
    $('#eItemsHead').hidden = !(editing.items || []).length && !(editing.notes || []).length && !editing.input;
    $('#eItems').hidden = $('#eItemsHead').hidden; $('#entryActions').hidden = false;
    $('#entryTitle').textContent = 'Meal';
    $('#eName').value = editing.name;
    Object.entries(EF).forEach(([k, s]) => { $(s).value = editing.total?.[k] ?? 0; });
    $('#eItems').innerHTML = (editing.items || []).map((it) =>
      `<div class="it"><span>${esc(it.item)}</span><b>${it.kcal}</b><small>P ${it.p} · F ${it.f} · C ${it.c} · Su ${it.su} · Fb ${it.fb}</small></div>`).join('')
      + (editing.notes || []).map((n) => `<div class="note">${esc(n)}</div>`).join('')
      + (editing.input ? `<div class="note">You wrote: “${esc(editing.input)}”</div>` : '');
    $('#entrySheet').hidden = false;
  });
  $('#entrySave').addEventListener('click', () => {
    if (!editing) return;
    editing.name = $('#eName').value.trim() || editing.name || 'Meal';
    Object.entries(EF).forEach(([k, s]) => { editing.total[k] = k === 'kcal' ? Math.round(num($(s).value)) : r1($(s).value); });
    if (creating) {
      if (!editing.total.kcal) { toast('Enter kcal first'); return; }
      const entry = editing; entry.at = new Date().toISOString();
      if (entry.name === $('#mealText').value.trim()) clearDraft();
      closeSheets(); addEntry(entry, dayKey(), `${entry.name} · ${entry.total.kcal} kcal`);
      return;
    }
    editing.edited = true;
    save('log'); closeSheets(); renderAll();
  });
  $('#entryDel').addEventListener('click', () => {
    if (!editing || !confirm(`Delete “${editing.name}”?`)) return;
    log[dayKey()] = (log[dayKey()] || []).filter((x) => x !== editing);
    save('log'); closeSheets(); renderAll();
  });
  // Saves the entry (as now shown in the sheet) into the v2 custom-food library, so the next
  // estimate of the same meal reuses these numbers ("[lib]").
  $('#entryFav').addEventListener('click', async () => {
    if (!editing || !user) return;
    const food = { id: 'k3-' + editing.id, item: $('#eName').value.trim() || editing.name, brand: '', serving: '1 serving', qty: '1', unit: 'serving', addedAt: new Date().toISOString() };
    Object.entries(EF).forEach(([k, s]) => { food[k] = k === 'kcal' ? Math.round(num($(s).value)) : r1($(s).value); });
    try {
      const snap = await dataDoc('library').get();
      let lib = [];
      if (snap.exists) { try { lib = JSON.parse(snap.data().payload) || []; } catch { lib = []; } }
      lib = lib.filter((x) => x.id !== food.id); lib.push(food);
      await dataDoc('library').set({ payload: JSON.stringify(lib), updatedAt: firebase.firestore.FieldValue.serverTimestamp() });
      myFoods = lib.filter((e) => e && e.item && !String(e.id || '').startsWith('seed-'));
      toast(`Saved “${food.item}” to your foods`);
    } catch (e) { console.error(e); toast('Could not save food: ' + e.message); }
  });

  // ---------- last 7 days (ending on the day on screen); tap a day to open it ----------
  function renderWeek() {
    const t = currentTarget(); const days = [];
    for (let i = 6; i >= 0; i--) { const d = dayDate(); d.setDate(d.getDate() - i); days.push({ d, off: dayOffset - i, kcal: Math.round(dayTotals(keyOf(d)).kcal) }); }
    const max = Math.max(t ? t.kcal * 1.2 : 0, ...days.map((x) => x.kcal), 1);
    const logged = days.filter((x) => x.kcal > 0);
    const avg = logged.length ? Math.round(logged.reduce((s, x) => s + x.kcal, 0) / logged.length) : 0;
    $('#week').innerHTML = `<div class="bars">${days.map((x) => `
      <button type="button" class="wd${x.off === dayOffset ? ' on' : ''}${t && x.kcal > t.kcal ? ' over' : ''}" data-off="${x.off}" aria-label="${x.d.toDateString()}: ${x.kcal} kcal">
        <span class="v">${x.kcal ? (x.kcal >= 1000 ? (x.kcal / 1000).toFixed(1) + 'k' : x.kcal) : ''}</span>
        <span class="col"><span style="height:${(x.kcal / max) * 100}%"></span>${t ? `<i style="bottom:${(t.kcal / max) * 100}%"></i>` : ''}</span>
        <span class="dn">${x.d.toLocaleDateString(undefined, { weekday: 'narrow' })}</span></button>`).join('')}</div>
      <div class="muted small wsum">${logged.length ? `Average ${avg.toLocaleString()} kcal on ${logged.length} logged day${logged.length > 1 ? 's' : ''}${t ? ` · target ${t.kcal.toLocaleString()}` : ''}` : 'No days logged yet.'}</div>`;
  }
  $('#week').addEventListener('click', (e) => {
    const b = e.target.closest('.wd'); if (!b) return;
    const off = +b.dataset.off; if (off > 0) return;
    dayOffset = off; renderAll(); window.scrollTo({ top: 0, behavior: 'smooth' });
  });

  // ---------- weight: one number per day; the latest also becomes the profile weight ----------
  function renderWeight() {
    const keys = Object.keys(weights).filter((k) => num(weights[k]) > 0).sort();
    const today = weights[dayKey()];
    if (document.activeElement !== $('#wInput')) $('#wInput').value = today ?? '';
    const latestKey = keys[keys.length - 1];
    let stat = '';
    if (latestKey) {
      const latest = num(weights[latestKey]);
      const ref = new Date(latestKey + 'T12:00:00'); ref.setDate(ref.getDate() - 7);
      const older = keys.filter((k) => k <= keyOf(ref)).pop() || keys[0];
      const diff = r1(latest - num(weights[older]));
      stat = `<b>${latest} kg</b>${older !== latestKey ? `<span class="${diff > 0 ? 'up' : 'down'}">${diff > 0 ? '+' : ''}${diff} kg</span><span class="muted">since ${new Date(older + 'T12:00:00').toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}</span>` : ''}`;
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
      $('#weightTxt').textContent = `${latest} kg${gw > 0 ? (latest - gw > 0.05 ? ` · ${r1(latest - gw)} kg to go` : ' · goal reached') : ''}${weights[keyOf(new Date())] ? '' : ' · tap to log today'}`;
    } else $('#weightTxt').textContent = 'Tap to log your weight';
    $('#wStat').innerHTML = stat || `<span class="muted">${goalW > 0 ? `Goal ${goalW} kg — log today's weight.` : 'Log your weight to see the trend.'}</span>`;
    const pts = keys.slice(-30).map((k) => num(weights[k]));
    if (pts.length > 1) {
      const lo = Math.min(...pts), hi = Math.max(...pts), span = Math.max(hi - lo, 0.5);
      const xy = pts.map((v, i) => `${(i / (pts.length - 1)) * 296 + 2},${56 - ((v - lo) / span) * 52}`);
      $('#wSpark').innerHTML = `<polyline points="${xy.join(' ')}" fill="none" stroke="var(--accent)" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round" vector-effect="non-scaling-stroke"/>`;
      $('#wSpark').style.display = '';
    } else { $('#wSpark').innerHTML = ''; $('#wSpark').style.display = 'none'; }
  }
  $('#weightRow').addEventListener('click', () => { renderWeight(); $('#weightSheet').hidden = false; });
  $('#wSave').addEventListener('click', () => {
    if (!user) { toast('Sign in first'); return; }
    const kg = r1($('#wInput').value);
    if (!(kg >= 25 && kg <= 300)) { toast('Enter your weight in kg'); return; }
    weights[dayKey()] = kg; save('weight');
    const latestKey = Object.keys(weights).sort().pop();
    if (latestKey === dayKey() && String(profile.weight) !== String(kg)) { profile.weight = String(kg); save('profile'); }
    renderAll(); toast(`Weight ${kg} kg saved`);
  });

  // ---------- profile sheet ----------
  const PF = { sex: '#pSex', age: '#pAge', height: '#pHeight', weight: '#pWeight', goalWeight: '#pGoalW', act: '#pAct' };
  function renderProfile() {
    $('#accName').textContent = user ? (user.displayName || 'Signed in') : 'Not signed in';
    $('#accSub').textContent = user ? user.email : 'Sign in to save your log on every device.';
    $('#accBtn').textContent = user ? 'Sign out' : 'Sign in';
    $('#accBtn').classList.toggle('danger', !!user);
    const acc = $('#accAvatar');
    acc.style.backgroundImage = user && user.photoURL ? `url("${user.photoURL}")` : '';
    acc.classList.toggle('img', !!(user && user.photoURL));
    const ts = targetsFor(profile);
    $('#goalOpts').innerHTML = ts ? ts.map((g) => `
      <button class="gopt" type="button" role="radio" data-g="${g.id}" aria-checked="${g.id === profile.goal}">
        <span>${g.name}</span><b>${g.kcal.toLocaleString()} kcal</b>
        <small>P ${g.p} g · F ${g.f} g · C ${g.c} g · Su ≤ ${g.su} g · Fb ≥ ${g.fb} g</small>
      </button>`).join('') : '<p class="muted">Fill in age, height and weight to see 3 suggested targets.</p>';
    $('#verLine').textContent = `Kcal v${VERSION} · ${PROMPT_VERSION}`;
  }
  function openProfile() {
    Object.entries(PF).forEach(([k, s]) => { $(s).value = profile[k] ?? ''; });
    renderProfile(); $('#profileSheet').hidden = false;
  }
  $('#profileBtn').addEventListener('click', openProfile);
  $('#setTargetBtn').addEventListener('click', openProfile);
  Object.entries(PF).forEach(([k, s]) => $(s).addEventListener('input', () => {
    profile[k] = $(s).value; save('profile'); renderProfile(); renderTarget(); renderWater(); renderWeight();
  }));
  $('#goalOpts').addEventListener('click', (e) => {
    const b = e.target.closest('.gopt'); if (!b) return;
    profile.goal = b.dataset.g; save('profile'); renderProfile(); renderAll();
  });
  function closeSheets() { document.querySelectorAll('.sheet-bg').forEach((x) => { x.hidden = true; }); editing = null; creating = false; }
  document.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', closeSheets));
  document.querySelectorAll('.sheet-bg').forEach((bg) => bg.addEventListener('click', (e) => { if (e.target === bg) closeSheets(); }));

  renderAll();
})();
