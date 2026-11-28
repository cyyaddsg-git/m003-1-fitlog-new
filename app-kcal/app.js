// KCAL APP — skeleton (2026-11-28). Clickable layout only: no sign-in, no AI, no cloud.
// Profile, target and water are kept in this browser (localStorage) so the layout can be tried.
(() => {
  const $ = (s) => document.querySelector(s);
  const store = {
    get(k, d) { try { const v = localStorage.getItem('kcal.' + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
    set(k, v) { try { localStorage.setItem('kcal.' + k, JSON.stringify(v)); } catch { /* private mode */ } },
  };
  let toastTimer;
  function toast(msg) {
    const t = $('#toast'); t.textContent = msg; t.hidden = false;
    clearTimeout(toastTimer); toastTimer = setTimeout(() => { t.hidden = true; }, 2600);
  }

  // ---------- targets (spec/kcal-tracker.md) ----------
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
    return 10 * w + 6.25 * h - 5 * a + (p.sex === 'male' ? 5 : -161); // Mifflin–St Jeor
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

  // ---------- day ----------
  let dayOffset = 0;
  const dayDate = () => { const d = new Date(); d.setDate(d.getDate() + dayOffset); return d; };
  const dayKey = () => dayDate().toISOString().slice(0, 10);
  function renderDay() {
    const d = dayDate();
    $('#dayTitle').textContent = dayOffset === 0 ? 'Today' : dayOffset === -1 ? 'Yesterday'
      : d.toLocaleDateString(undefined, { weekday: 'long' });
    $('#dayLabel').textContent = d.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' });
    $('#dayNext').disabled = dayOffset >= 0;
    renderTarget(); renderWater();
  }
  $('#dayPrev').addEventListener('click', () => { dayOffset--; renderDay(); });
  $('#dayNext').addEventListener('click', () => { if (dayOffset < 0) { dayOffset++; renderDay(); } });

  function renderTarget() {
    const eaten = { kcal: 0, p: 0, f: 0, c: 0, su: 0, fb: 0 }; // phase 1: sum of the day's log
    const t = (targetsFor(profile) || []).find((g) => g.id === goalId);
    $('#goalLine').textContent = t ? `${t.name} · ${t.kcal.toLocaleString()} kcal` : 'No target yet — tap your avatar';
    $('#eaten').textContent = eaten.kcal.toLocaleString();
    $('#left').textContent = t ? (t.kcal - eaten.kcal).toLocaleString() : '—';
    const rows = [['P', 'p'], ['F', 'f'], ['C', 'c'], ['Su', 'su'], ['Fb', 'fb']];
    $('#macroBars').innerHTML = rows.map(([label, k]) => {
      const goal = t ? t[k] : null; const v = eaten[k];
      const cls = goal == null ? '' : k === 'fb' ? (v >= goal ? 'met' : '') : (v > goal ? 'over' : '');
      const pct = goal ? Math.min(100, (v / goal) * 100) : 0;
      return `<div class="mbar ${cls}"><span class="k">${label}</span><span class="track"><span class="fill" style="width:${pct}%"></span></span><span>${v} / ${goal ?? '—'} g</span></div>`;
    }).join('');
  }

  // ---------- composer: max 2 photos (previews only in the skeleton) ----------
  document.querySelectorAll('.shot input').forEach((inp) => inp.addEventListener('change', () => {
    const f = inp.files && inp.files[0]; const lab = inp.parentElement;
    if (!f) return;
    lab.style.backgroundImage = `url(${URL.createObjectURL(f)})`; lab.classList.add('has');
  }));
  $('#addBtn').addEventListener('click', () => {
    if (!document.querySelector('.shot.has') && !$('#mealText').value.trim()) { toast('Add a photo or a few words first'); return; }
    toast('AI estimate (P F C Su Fb) arrives in phase 1 — skeleton only');
  });

  // ---------- water: 250 ml per drop ----------
  const DROP = '<svg viewBox="0 0 24 30" aria-hidden="true"><path d="M12 2C8 9 4 13.5 4 19a8 8 0 0 0 16 0c0-5.5-4-10-8-17z"/></svg>';
  const waterGoal = () => { const w = +profile.weight; return w ? Math.max(1500, Math.round(w * 35 / 250) * 250) : 2000; };
  function renderWater() {
    const ml = store.get('water', {})[dayKey()] || 0; const goal = waterGoal();
    const n = Math.max(goal / 250, Math.ceil(ml / 250));
    $('#drops').innerHTML = Array.from({ length: n }, (_, i) =>
      `<button class="drop ${i < ml / 250 ? 'on' : ''}" type="button" data-i="${i}" aria-label="${(i + 1) * 250} ml">${DROP}</button>`).join('');
    $('#waterTxt').textContent = `${+(ml / 1000).toFixed(2)} / ${(goal / 1000).toFixed(1)} L`;
  }
  $('#drops').addEventListener('click', (e) => {
    const b = e.target.closest('.drop'); if (!b) return;
    const all = store.get('water', {}); const cur = all[dayKey()] || 0; const i = +b.dataset.i;
    all[dayKey()] = (i + 1) * 250 === cur ? i * 250 : (i + 1) * 250; // tap the last filled drop = undo one
    store.set('water', all); renderWater();
  });

  // ---------- profile sheet: sign-in + bio + target ----------
  const pf = { sex: '#pSex', age: '#pAge', height: '#pHeight', weight: '#pWeight', act: '#pAct' };
  function renderGoals() {
    const ts = targetsFor(profile);
    $('#goalOpts').innerHTML = ts ? ts.map((g) => `
      <button class="gopt" type="button" role="radio" data-g="${g.id}" aria-checked="${g.id === goalId}">
        <span>${g.name}</span><b>${g.kcal.toLocaleString()} kcal</b>
        <small>P ${g.p} g · F ${g.f} g · C ${g.c} g · Su ≤ ${g.su} g · Fb ≥ ${g.fb} g</small>
      </button>`).join('') : '<p class="muted">Fill in age, height and weight to see 3 suggested targets.</p>';
  }
  $('#profileBtn').addEventListener('click', () => {
    Object.entries(pf).forEach(([k, s]) => { $(s).value = profile[k]; });
    renderGoals(); $('#profileSheet').hidden = false;
  });
  Object.entries(pf).forEach(([k, s]) => $(s).addEventListener('input', () => {
    profile[k] = $(s).value; store.set('profile', profile); renderGoals(); renderTarget(); renderWater();
  }));
  $('#goalOpts').addEventListener('click', (e) => {
    const b = e.target.closest('.gopt'); if (!b) return;
    goalId = b.dataset.g; store.set('goal', goalId); renderGoals(); renderTarget();
  });
  $('#signInBtn').addEventListener('click', () => toast('Google sign-in arrives in phase 1'));
  $('#profileDone').addEventListener('click', () => { $('#profileSheet').hidden = true; });
  $('#profileSheet').addEventListener('click', (e) => { if (e.target.id === 'profileSheet') $('#profileSheet').hidden = true; });

  renderDay();
})();
