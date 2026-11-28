// FITLOG-KOALA v3 — skeleton (2026-11-28). Clickable layout only: no sign-in, no AI, no cloud.
// Profile, goal, water and theme are kept in this browser (localStorage) so the layout can be tried.
(() => {
  const $ = (s) => document.querySelector(s);
  const store = {
    get(k, d) { try { const v = localStorage.getItem('fl3.' + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
    set(k, v) { try { localStorage.setItem('fl3.' + k, JSON.stringify(v)); } catch { /* private mode */ } },
  };
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  let toastTimer;
  function toast(msg) {
    const t = $('#toast'); t.textContent = msg; t.hidden = false;
    clearTimeout(toastTimer); toastTimer = setTimeout(() => { t.hidden = true; }, 2600);
  }

  // ---------- colour option (tap the logo) ----------
  function applyTheme(name) {
    document.documentElement.dataset.theme = name;
    $('#themeTag').textContent = name === 'calm' ? 'Calm' : 'Power';
    store.set('theme', name);
  }
  applyTheme(store.get('theme', 'power'));
  $('#themeToggle').addEventListener('click', () => applyTheme(document.documentElement.dataset.theme === 'calm' ? 'power' : 'calm'));

  // ---------- tabs ----------
  function showTab(name) {
    document.querySelectorAll('.tab').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.tab === name)));
    $('#view-guide').hidden = name !== 'guide';
    $('#view-kcal').hidden = name !== 'kcal';
    $('#bioBtn').hidden = name !== 'kcal';
    if (name !== 'guide') stopSpeech();
    store.set('tab', name);
    window.scrollTo(0, 0);
  }
  document.querySelectorAll('.tab').forEach((b) => b.addEventListener('click', () => showTab(b.dataset.tab)));

  // ---------- Fitness Guide ----------
  let equip = 'All';
  function renderChips() {
    $('#equipChips').innerHTML = ['All', ...window.GUIDE_EQUIP].map((e) =>
      `<button class="chip" role="tab" type="button" data-e="${e}" aria-selected="${e === equip}">${e}</button>`).join('');
  }
  function renderGuide() {
    renderChips();
    const items = window.GUIDE.filter((x) => equip === 'All' || x.equip === equip);
    $('#guideList').innerHTML = window.GUIDE_GROUPS.map((g) => {
      const list = items.filter((x) => x.group === g);
      if (!list.length) return '';
      return `<div class="eyebrow">${g}</div><div class="tiles">${list.map((x) => `
        <button class="tile" type="button" data-id="${x.id}">
          <span class="thumb" aria-hidden="true">${esc(x.name.split(' ').map((w) => w[0]).join('').slice(0, 2))}</span>
          <span class="nm">${esc(x.name)}</span><span class="eq">${x.equip}</span>
        </button>`).join('')}</div>`;
    }).join('');
  }
  $('#equipChips').addEventListener('click', (e) => { const b = e.target.closest('.chip'); if (b) { equip = b.dataset.e; renderGuide(); } });
  $('#guideList').addEventListener('click', (e) => { const b = e.target.closest('.tile'); if (b) openWorkout(b.dataset.id); });

  let current = null;
  function openWorkout(id) {
    current = window.GUIDE.find((x) => x.id === id);
    if (!current) return;
    $('#dName').textContent = current.name;
    $('#dEquip').textContent = current.equip;
    $('#dPrimary').textContent = current.primary.join(', ').replace(/-/g, ' ');
    $('#dSecondary').textContent = current.secondary.join(', ').replace(/-/g, ' ') || '—';
    $('#dSteps').innerHTML = current.steps.map((s) => `<li>${esc(s)}</li>`).join('');
    $('#dTips').innerHTML = current.tips.map((s) => `<li>${esc(s)}</li>`).join('');
    $('#guideMenu').hidden = true; $('#guideDetail').hidden = false;
    window.scrollTo(0, 0);
  }
  $('#guideBack').addEventListener('click', () => { stopSpeech(); $('#guideDetail').hidden = true; $('#guideMenu').hidden = false; });

  // read-aloud: browser speechSynthesis (must start from a tap on iOS)
  const RATES = [1, 1.2, 0.8];
  let rateIdx = 0; let speaking = false;
  function stopSpeech() {
    speaking = false;
    if ('speechSynthesis' in window) speechSynthesis.cancel();
    $('#speakBtn').textContent = '▶ Read aloud';
    document.querySelectorAll('#dSteps li').forEach((li) => li.classList.remove('now'));
  }
  function speak() {
    if (!('speechSynthesis' in window)) { toast('Read-aloud is not supported in this browser'); return; }
    if (speaking) { stopSpeech(); return; }
    speechSynthesis.cancel();
    speaking = true; $('#speakBtn').textContent = '■ Stop';
    const lis = document.querySelectorAll('#dSteps li');
    const parts = [current.name, ...current.steps.map((s, i) => `Step ${i + 1}. ${s}`)];
    parts.forEach((text, i) => {
      const u = new SpeechSynthesisUtterance(text);
      u.lang = 'en-US'; u.rate = RATES[rateIdx];
      u.onstart = () => lis.forEach((li, j) => li.classList.toggle('now', j === i - 1));
      if (i === parts.length - 1) u.onend = stopSpeech;
      speechSynthesis.speak(u);
    });
  }
  $('#speakBtn').addEventListener('click', speak);
  $('#rateBtn').addEventListener('click', () => { rateIdx = (rateIdx + 1) % RATES.length; $('#rateBtn').textContent = RATES[rateIdx] + '×'; });

  // ---------- Kcal Tracker ----------
  const GOALS = [
    { id: 'build', name: 'Muscle build', kcal: (t) => t * 1.10, pPerKg: 2.0, fatPct: 0.25 },
    { id: 'maintain', name: 'Maintain', kcal: (t) => t, pPerKg: 1.6, fatPct: 0.30 },
    { id: 'cut', name: 'Fat loss', kcal: (t, bmr) => Math.max(bmr, t * 0.80), pPerKg: 2.2, fatPct: 0.25 },
  ];
  const profile = store.get('profile', { sex: 'male', age: '', height: '', weight: '', act: '1.375' });
  let goalId = store.get('goal', null);

  function bmrOf(p) {
    const w = +p.weight, h = +p.height, a = +p.age;
    if (!w || !h || !a) return null;
    return 10 * w + 6.25 * h - 5 * a + (p.sex === 'male' ? 5 : -161);
  }
  function targetsFor(p) {
    const bmr = bmrOf(p); if (!bmr) return null;
    const tdee = bmr * +p.act;
    return GOALS.map((g) => {
      const kcal = Math.round(g.kcal(tdee, bmr) / 10) * 10;
      const pG = Math.round(g.pPerKg * +p.weight);
      const fG = Math.round(kcal * g.fatPct / 9);
      const cG = Math.max(0, Math.round((kcal - pG * 4 - fG * 9) / 4));
      return { ...g, kcal, p: pG, f: fG, c: cG,
        su: Math.min(50, Math.round(tdee * 0.10 / 4 / 5) * 5), fb: p.sex === 'male' ? 38 : 25 };
    });
  }

  let dayOffset = 0;
  const dayKey = () => { const d = new Date(); d.setDate(d.getDate() + dayOffset); return d.toISOString().slice(0, 10); };
  function renderDay() {
    $('#dayLabel').textContent = dayOffset === 0 ? 'Today' : dayOffset === -1 ? 'Yesterday'
      : new Date(Date.now() + dayOffset * 864e5).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
    $('#dayNext').disabled = dayOffset >= 0;
    renderTarget(); renderWater();
  }
  $('#dayPrev').addEventListener('click', () => { dayOffset--; renderDay(); });
  $('#dayNext').addEventListener('click', () => { if (dayOffset < 0) { dayOffset++; renderDay(); } });

  function renderTarget() {
    const eaten = { kcal: 0, p: 0, f: 0, c: 0, su: 0, fb: 0 }; // phase 1: sum of the day's log
    const t = (targetsFor(profile) || []).find((g) => g.id === goalId);
    $('#goalLine').textContent = t ? `${t.name} · ${t.kcal.toLocaleString()} kcal` : 'No target yet — tap ⚙︎ Bio';
    $('#eaten').textContent = eaten.kcal.toLocaleString();
    $('#left').textContent = t ? (t.kcal - eaten.kcal).toLocaleString() : '—';
    const rows = [['P', 'p'], ['F', 'f'], ['C', 'c'], ['Su', 'su'], ['Fb', 'fb']];
    $('#macroBars').innerHTML = rows.map(([label, k]) => {
      const goal = t ? t[k] : null; const v = eaten[k];
      const isMin = k === 'fb';
      const cls = goal == null ? '' : isMin ? (v >= goal ? 'met' : '') : (v > goal ? 'over' : '');
      const pct = goal ? Math.min(100, (v / goal) * 100) : 0;
      return `<div class="mbar ${cls}"><span class="k">${label}</span><span class="track"><span class="fill" style="width:${pct}%"></span></span><span>${v} / ${goal ?? '—'} g</span></div>`;
    }).join('');
  }

  // composer — max 2 photos, previews only in the skeleton
  document.querySelectorAll('.shot input').forEach((inp) => inp.addEventListener('change', () => {
    const f = inp.files && inp.files[0]; const lab = inp.parentElement;
    if (!f) return;
    lab.style.backgroundImage = `url(${URL.createObjectURL(f)})`; lab.classList.add('has');
  }));
  $('#addBtn').addEventListener('click', () => {
    const hasPhoto = !!document.querySelector('.shot.has');
    if (!hasPhoto && !$('#mealText').value.trim()) { toast('Add a photo or a few words first'); return; }
    toast('AI estimate (P F C Su Fb) arrives in phase 1 — skeleton only');
  });

  // water — 250 ml per drop
  const DROP = '<svg viewBox="0 0 24 30" aria-hidden="true"><path d="M12 2C8 9 4 13.5 4 19a8 8 0 0 0 16 0c0-5.5-4-10-8-17z"/></svg>';
  function waterGoal() { const w = +profile.weight; return w ? Math.max(1500, Math.round(w * 35 / 250) * 250) : 2000; }
  function renderWater() {
    const all = store.get('water', {}); const ml = all[dayKey()] || 0; const goal = waterGoal();
    const n = Math.max(goal / 250, Math.ceil(ml / 250));
    $('#drops').innerHTML = Array.from({ length: n }, (_, i) =>
      `<button class="drop ${i < ml / 250 ? 'on' : ''}" type="button" data-i="${i}" aria-label="${(i + 1) * 250} ml">${DROP}</button>`).join('');
    $('#waterTxt').textContent = `${(ml / 1000).toFixed(2).replace(/0$/, '')} / ${(goal / 1000).toFixed(1)} L`;
  }
  $('#drops').addEventListener('click', (e) => {
    const b = e.target.closest('.drop'); if (!b) return;
    const all = store.get('water', {}); const cur = all[dayKey()] || 0; const i = +b.dataset.i;
    all[dayKey()] = (i + 1) * 250 === cur ? i * 250 : (i + 1) * 250; // tap last filled = undo one
    store.set('water', all); renderWater();
  });

  // bio sheet
  const pf = { sex: '#pSex', age: '#pAge', height: '#pHeight', weight: '#pWeight', act: '#pAct' };
  function renderGoals() {
    const ts = targetsFor(profile);
    $('#goalOpts').innerHTML = ts ? ts.map((g) => `
      <button class="gopt" type="button" role="radio" data-g="${g.id}" aria-checked="${g.id === goalId}">
        <span>${g.name}</span><b>${g.kcal.toLocaleString()} kcal</b>
        <small>P ${g.p} g · F ${g.f} g · C ${g.c} g · Su ≤ ${g.su} g · Fb ≥ ${g.fb} g</small>
      </button>`).join('') : '<p class="muted">Fill in age, height and weight to see your targets.</p>';
  }
  $('#bioBtn').addEventListener('click', () => {
    Object.entries(pf).forEach(([k, s]) => { $(s).value = profile[k]; });
    renderGoals(); $('#bioSheet').hidden = false;
  });
  Object.entries(pf).forEach(([k, s]) => $(s).addEventListener('input', () => {
    profile[k] = $(s).value; store.set('profile', profile); renderGoals(); renderTarget(); renderWater();
  }));
  $('#goalOpts').addEventListener('click', (e) => {
    const b = e.target.closest('.gopt'); if (!b) return;
    goalId = b.dataset.g; store.set('goal', goalId); renderGoals(); renderTarget();
  });
  $('#bioDone').addEventListener('click', () => { $('#bioSheet').hidden = true; });
  $('#bioSheet').addEventListener('click', (e) => { if (e.target.id === 'bioSheet') $('#bioSheet').hidden = true; });

  renderGuide(); renderDay();
  showTab(store.get('tab', 'guide'));
})();
