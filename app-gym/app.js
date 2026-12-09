// GYM APP — public guide, no account. Three levels, each a hash route so the iPhone back-swipe goes up one:
//   #                  full body (tap a muscle group)
//   #<group>           zoom-in: the body part + machine thumbnails with dotted lines to the area they build
//   #<group>/start     "No idea? Start here" — 3 machines in order
//   #<group>/<machine> machine page: animated picture, builds, set up, weight, sets × reps, steps, read aloud
// Spec: spec/gym.html.
import { GROUPS, CATEGORIES, ZOOM, GROUP_MACHINES, MACHINES } from './data.js';
import { BODY } from './art/bodymap.js';
import { thumbSVG, MACHINES as ART } from './art/thumbs.js';

const $view = document.getElementById('view');
const $dock = document.getElementById('dock');
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const ORDER = Object.keys(GROUPS);
let stopAnim = () => {};

// small category icons (stroke = currentColor)
const CAT_IC = {
  machine: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="6" y="3" width="12" height="18" rx="2"/><path d="M6 8h12M6 12h12M6 16h12"/></svg>',
  cable: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="5" r="3"/><path d="M12 8v9M7 19h10M7 17v4M17 17v4"/></svg>',
  free: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M8 12h8"/><rect x="3" y="8" width="3" height="8" rx="1"/><rect x="18" y="8" width="3" height="8" rx="1"/><rect x="6" y="9.5" width="2" height="5" rx=".6"/><rect x="16" y="9.5" width="2" height="5" rx=".6"/></svg>',
  cardio: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/></svg>',
};
const CAT_COL = { machine: '#52606d', cable: '#0a9c97', free: '#c2410c', cardio: '#e5484d' };
const SOFT_NAME = { 'front-deltoids': 'front shoulders', 'back-deltoids': 'rear shoulders', 'upper-back': 'upper back', 'lower-back': 'lower back', trapezius: 'traps',
  triceps: 'triceps', biceps: 'biceps', forearm: 'forearms', chest: 'chest', abs: 'abs', obliques: 'side abs', quadriceps: 'front thighs', abductors: 'inner thighs',
  hamstring: 'back thighs', gluteal: 'glutes', calves: 'calves', knees: 'knees' };

function setTheme(g) {
  const c = GROUPS[g] || { strong: '#0a9c97', tint: '#dcf4f2' };
  document.documentElement.style.setProperty('--strong', c.strong);
  document.documentElement.style.setProperty('--tint', c.tint);
}
function groupsOf(id) { return ORDER.filter(g => GROUP_MACHINES[g].list.some(([m]) => m === id)); }
function areaOf(g, id) { const e = GROUP_MACHINES[g].list.find(([m]) => m === id); return e && e[1]; }
function svgThumb(id, phase = .7) { return thumbSVG(id, phase, null).replace(/ width="null" height="null"/, ''); }

// ---------------- full body ----------------
const POLY_GROUP = {
  anterior: { chest: 'chest', obliques: 'core', abs: 'core', biceps: 'arms', triceps: 'arms', forearm: 'arms', 'front-deltoids': 'shoulders',
    quadriceps: 'legs', abductors: 'legs', calves: 'legs', knees: 'legs' },
  posterior: { trapezius: 'back', 'upper-back': 'back', 'lower-back': 'back', 'back-deltoids': 'shoulders', triceps: 'arms', forearm: 'arms',
    gluteal: 'glutes', adductor: 'legs', hamstring: 'legs', calves: 'legs', knees: 'legs', 'left-soleus': 'legs', 'right-soleus': 'legs' },
};
function bodySVG(side) {
    let s = `<svg viewBox="-2 -2 104 224" role="img" aria-label="${side === 'anterior' ? 'Front' : 'Back'} of the body">`;
  for (const o of BODY[side]) {
    const g = POLY_GROUP[side][o.m];
    const fill = g ? GROUPS[g].strong : '#d5dfe0', op = g ? (o.m === 'knees' ? .35 : .78) : 1;
    for (const p of o.p) s += `<polygon points="${p}" fill="${fill}" fill-opacity="${op}" stroke="#fff" stroke-width=".8" stroke-linejoin="round"${g ? ` data-g="${g}"><title>${GROUPS[g].name}</title></polygon>` : '/>'}`;
  }
  return s + '</svg>';
}
function renderHome() {
  setTheme(null);
  const chips = ORDER.map(g => `<a class="chip" href="#${g}" style="--s:${GROUPS[g].strong};--t:${GROUPS[g].tint}"><i></i>${GROUPS[g].name}</a>`).join('');
  $view.innerHTML = `
  <div class="top"><span class="badge" style="background:#dcf4f2;color:#0a9c97">G</span><h1 class="title">Gym</h1></div>
  <section class="hero">
    <h2>What are you training?</h2>
    <div class="search"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>
      <input id="q" type="search" placeholder="Find a machine — row, press, curl…" autocomplete="off" enterkeyhint="search" aria-label="Find a machine"></div>
    <div class="results" id="res" hidden></div>
  </section>
  <section class="card">
    <p class="tip">Tap a muscle</p>
    <div class="bodies"><figure>${bodySVG('anterior')}<figcaption>Front</figcaption></figure><figure>${bodySVG('posterior')}<figcaption>Back</figcaption></figure></div>
    <div class="chips" style="margin-top:10px">${chips}</div>
  </section>
  <div class="eyebrow">New to the gym?</div>
  <section class="card">
    <div class="path">
      <div><span class="ic" style="background:#eef1f4;color:${CAT_COL.machine}">${CAT_IC.machine}</span><b>Machine</b><span>weeks 1–4<br>holds the path</span></div><span class="arr">›</span>
      <div><span class="ic" style="background:#dcf4f2;color:${CAT_COL.cable}">${CAT_IC.cable}</span><b>Cable</b><span>then add<br>you steady it</span></div><span class="arr">›</span>
      <div><span class="ic" style="background:#fdeee6;color:${CAT_COL.free}">${CAT_IC.free}</span><b>Free weight</b><span>then add<br>balance + skill</span></div>
    </div>
  </section>
  <p class="note">Anytime Fitness club · mostly Matrix machines · pictures are placeholders</p>`;
  $view.querySelectorAll('polygon[data-g]').forEach(p => p.addEventListener('click', () => { location.hash = p.dataset.g; }));
  const q = $view.querySelector('#q'), res = $view.querySelector('#res');
  q.addEventListener('input', () => {
    const t = q.value.trim().toLowerCase();
    if (!t) { res.hidden = true; return; }
    const hits = Object.entries(MACHINES).filter(([id, m]) => (m.name + ' ' + (m.model || '')).toLowerCase().includes(t)).slice(0, 8);
    res.hidden = false;
    res.innerHTML = hits.length ? hits.map(([id, m]) => { const g = groupsOf(id)[0];
      return `<a href="#${g}/${id}"><span class="mini" style="--c:${GROUPS[g].strong}">${svgThumb(id)}</span><span><b>${esc(m.name)}</b><span>${GROUPS[g].name} · ${CATEGORIES[m.cat].name}</span></span></a>`; }).join('')
      : `<div class="none">No machine called “${esc(q.value)}”. Try a muscle below.</div>`;
  });
}

// ---------------- zoom-in ----------------
const W = 361, TW = 92, BX = 100, BY = 64, S = .8, PIC = 86;
function layout(g, items) { // items: [id, area]; returns [{id, area, side, y}]
  const Z = ZOOM[g], sides = { L: [], R: [] };
  for (const it of items) sides[Z.areas[it[1]].pref].push(it);
  const move = (from, to) => { // move the item whose other-side anchor is easiest
    sides[from].sort((a, b) => Z.areas[a[1]][from][1] - Z.areas[b[1]][from][1]);
    sides[to].push(sides[from].splice(sides[from].length > 1 ? 1 : 0, 1)[0]);
  };
  while (sides.L.length > 3) move('L', 'R');
  while (sides.R.length > 3) move('R', 'L');
  const SL = { 1: [128], 2: [52, 204], 3: [0, 128, 256] };
  const out = [];
  for (const side of ['L', 'R']) {
    const arr = sides[side].sort((a, b) => Z.areas[a[1]][side][1] - Z.areas[b[1]][side][1]);
    arr.forEach((it, i) => out.push({ id: it[0], area: it[1], side, y: SL[arr.length][i] }));
  }
  return out;
}
function zoomBody(g, only) {
  const Z = ZOOM[g];
  const parts = Object.entries(Z.areas).map(([k, a]) => `<g fill="${only && k !== only ? '#d5dfe0' : a.col}">${a.svg}</g>`).join('');
  return `<g transform="translate(0 ${Z.dy})"><g fill="#e3ebea">${Z.grey}</g>${parts}</g>`;
}
function fitStage(placed) { // trim empty space under short bodies / few thumbnails
  const st = $view.querySelector('.stage'), bd = st.querySelector('.bd'), ln = st.querySelector('.ln');
  const bb = bd.getBBox();
  const h = Math.ceil(Math.max(BY + (bb.y + bb.height) * S, ...placed.map(p => p.y + PIC + 34)) + 6);
  st.style.height = h + 'px';
  ln.setAttribute('viewBox', `0 0 ${W} ${h}`);
}
let filter = { g: null, cat: 'all' };
function renderGroup(g) {
  setTheme(g);
  if (filter.g !== g) filter = { g, cat: 'all' };
  const G = GROUPS[g], Z = ZOOM[g], GM = GROUP_MACHINES[g];
  const counts = {}; GM.list.forEach(([id]) => { const c = MACHINES[id].cat; counts[c] = (counts[c] || 0) + 1; });
  const cats = Object.keys(counts);
  const chosen = GM.list.filter(([id]) => filter.cat === 'all' || MACHINES[id].cat === filter.cat).slice(0, 6);
  const more = filter.cat === 'all' ? GM.list.length - chosen.length : 0;
  const placed = layout(g, chosen);
  let thumbs = '', lines = '';
  for (const p of placed) {
    const a = Z.areas[p.area], x = p.side === 'L' ? 0 : W - TW, m = MACHINES[p.id];
    thumbs += `<a class="th" href="#${g}/${p.id}" style="left:${x}px;top:${p.y}px;--c:${a.col}"><span class="thumb">${svgThumb(p.id)}<span class="cat" style="color:${CAT_COL[m.cat]}" title="${CATEGORIES[m.cat].name}">${CAT_IC[m.cat]}</span></span><b>${esc(m.name)}</b></a>`;
    const sx = p.side === 'L' ? (TW + PIC) / 2 : W - (TW + PIC) / 2, sy = p.y + PIC / 2;
    const [ax, ay] = a[p.side], ex = BX + ax * S, ey = BY + (ay + Z.dy) * S;
    lines += `<path d="M${sx} ${sy} L${ex.toFixed(1)} ${ey.toFixed(1)}" stroke="${a.col}"/><circle cx="${sx}" cy="${sy}" r="3" fill="${a.col}"/><circle cx="${ex.toFixed(1)}" cy="${ey.toFixed(1)}" r="4.5" fill="#fff" stroke="${a.col}" stroke-width="2.5"/>`;
  }
  const filters = cats.length > 1 ? `<div class="filters" role="group" aria-label="Equipment">
      <button type="button" data-cat="all" aria-pressed="${filter.cat === 'all'}">All <small>${GM.list.length}</small></button>
      ${['machine', 'cable', 'free', 'cardio'].filter(c => counts[c]).map(c => `<button type="button" data-cat="${c}" aria-pressed="${filter.cat === c}">${CAT_IC[c]}${CATEGORIES[c].name} <small>${counts[c]}</small></button>`).join('')}
    </div>` : '';
  const legend = Object.values(Z.areas).map(a => `<span><i style="background:${a.col}"></i>${esc(a.label)}</span>`).join('');
  const startSub = GM.startNote || GM.start.map(id => MACHINES[id].name).join(' → ') + ' · 3 × 10–12';
  $view.innerHTML = `
  <div class="top"><span class="badge">${G.name[0]}</span><h1 class="title">${G.name}</h1><a class="back" href="#">‹ Full body</a></div>
  <section class="card zcard">
    <p class="tip">Tap a machine you see in the gym</p>
    ${filters}
    <div class="stage"><svg class="bd" viewBox="0 0 200 260" style="left:${BX}px;top:${BY}px;width:${200 * S}px" aria-hidden="true">${zoomBody(g)}</svg>
      <svg class="ln" viewBox="0 0 ${W} 384" aria-hidden="true">${lines}</svg>${thumbs}</div>
    <div class="legend">${legend}</div>
    ${more > 0 ? `<p class="tip">+${more} more — tap a filter above</p>` : ''}
  </section>
  <a class="start" href="#${g}/start"><span class="go">▶</span><span><b>No idea? Start here</b><span class="sub">${esc(startSub)}</span></span></a>`;
  fitStage(placed);
  $view.querySelectorAll('.filters button').forEach(b => b.addEventListener('click', () => { filter.cat = b.dataset.cat; renderGroup(g); }));
}

// ---------------- start here ----------------
function renderStart(g) {
  setTheme(g);
  const G = GROUPS[g], GM = GROUP_MACHINES[g];
  const items = GM.start.map((id, i) => { const m = MACHINES[id], a = ZOOM[g].areas[areaOf(g, id)];
    const dose = m.time ? m.time : `${m.sets} × ${m.reps}`;
    return `${i ? '<div class="vline"></div>' : ''}<a class="sitem" href="#${g}/${id}"><span class="n">${i + 1}</span><span class="thumb" style="--c:${a.col}">${svgThumb(id)}</span><span><b>${esc(m.name)}</b><span class="sub">${esc(dose)} · ${esc(a.label)}</span></span><span class="chev">›</span></a>`; }).join('');
  $view.innerHTML = `
  <div class="top"><span class="badge">${G.name[0]}</span><h1 class="title sm">Start here</h1><a class="back" href="#${g}">‹ ${G.name}</a></div>
  <section class="card"><div class="steplist">${items}</div></section>
  <section class="card small">${g === 'cardio' ? 'Easy pace: you can still talk. Drink water.' : 'Rest 60–90 s between sets. About 20 minutes in all. If the last 2 reps feel easy, go one weight up next time.'}</section>`;
}

// ---------------- machine page ----------------
function renderMachine(g, id) {
  setTheme(g);
  const G = GROUPS[g], m = MACHINES[id], art = ART.find(x => x.id === id), areaKey = areaOf(g, id), area = ZOOM[g].areas[areaKey];
  const helpers = (art?.soft || []).map(k => SOFT_NAME[k]).filter(Boolean);
  const loadTxt = m.load === 'pin' ? 'pin weights' : m.load === 'plate' ? 'plates' : '';
  const nx = m.next && MACHINES[m.next] ? m.next : null, nxG = nx ? (groupsOf(nx).includes(g) ? g : groupsOf(nx)[0]) : null;
  const doseTile = m.time ? `<div class="tile"><div class="k">Time</div><div class="v">${esc(m.time)}</div></div>`
    : `<div class="tile"><div class="k">Sets × reps</div><div class="v">${m.sets} × ${esc(m.reps)}</div></div>`;
  $view.innerHTML = `
  <div class="top"><span class="badge">${G.name[0]}</span><h1 class="title sm">${esc(m.name)}</h1><a class="back" href="#${g}">‹ ${G.name}</a></div>
  <section class="card artcard">
    <div class="art" id="art">${svgThumb(id, 0)}</div>
    <div class="meta"><span class="pill" style="color:${CAT_COL[m.cat]}">${CAT_IC[m.cat]}${CATEGORIES[m.cat].name}${loadTxt ? ' · ' + loadTxt : ''}</span>
      <button class="playbtn" id="play" type="button">❚❚ Pause</button></div>
    <p class="note" style="margin:0">${esc(m.model || '')}</p>
  </section>
  <section class="card builds">
    <svg viewBox="0 0 200 260" aria-hidden="true">${zoomBody(g, areaKey)}</svg>
    <div><div class="k">Builds</div><div class="v" style="color:${area.col}">${esc(area.label)}</div>${helpers.length ? `<div class="also">Helps: ${esc(helpers.join(', '))}</div>` : ''}</div>
  </section>
  <section class="card"><h3><span class="n">1</span>Set up</h3><div class="rows">${m.setup.map(([k, v]) => `<div class="row"><span class="k">${esc(k)}</span><span>${esc(v)}</span></div>`).join('')}</div></section>
  <div class="tiles">${doseTile}<div class="tile"><div class="k">${m.cat === 'cardio' ? 'Pace' : 'Weight'}</div><div class="s">${esc(m.weight)}</div></div></div>
  <section class="card"><h3><span class="n">2</span>How to</h3><ol class="steps">${m.steps.map(s => `<li><span>${esc(s)}</span></li>`).join('')}</ol></section>
  <section class="card"><h3><span class="n">3</span>Tips</h3><ul class="tips">${m.tips.map(s => `<li><span>${esc(s)}</span></li>`).join('')}</ul></section>
  ${nx ? `<a class="card next" href="#${nxG}/${nx}"><span class="thumb" style="--c:${GROUPS[nxG].strong}">${svgThumb(nx)}</span><span><span class="k">Next step · ${CATEGORIES[MACHINES[nx].cat].name}</span><b>${esc(MACHINES[nx].name)}</b></span><span class="chev">›</span></a>` : ''}
  <p class="note">Picture is a placeholder. General guidance — stop if anything hurts, ask the club staff if unsure.</p>`;

  // animate the move (muscle pulses, machine part moves)
  const $art = document.getElementById('art'), $play = document.getElementById('play');
  let raf = 0, last = 0, t0 = performance.now(), playing = !matchMedia('(prefers-reduced-motion: reduce)').matches;
  const tick = t => { if (t - last > 50) { last = t; $art.innerHTML = svgThumb(id, .5 - .5 * Math.cos((t - t0) / 2200 * 2 * Math.PI)); } raf = requestAnimationFrame(tick); };
  const setPlay = on => { playing = on; cancelAnimationFrame(raf); if (on) raf = requestAnimationFrame(tick); else $art.innerHTML = svgThumb(id, .7); $play.textContent = on ? '❚❚ Pause' : '▶ Play'; };
  $play.addEventListener('click', () => setPlay(!playing));
  setPlay(playing);
  stopAnim = () => cancelAnimationFrame(raf);

  // read aloud (speechSynthesis must start from a tap on iOS)
  const text = [m.name + '.', 'Set up. ' + m.setup.map(([k, v]) => `${k}: ${v}.`).join(' '), (m.time ? `Time: ${m.time}.` : `${m.sets} sets of ${m.reps}.`) + ' ' + m.weight,
    'How to. ' + m.steps.map((s, i) => `Step ${i + 1}. ${s}`).join(' '), 'Tips. ' + m.tips.join(' ')].join(' ').replace(/–/g, ' to ').replace(/×/g, 'by');
  if ('speechSynthesis' in window) {
    document.body.classList.add('docked'); $dock.hidden = false;
    $dock.innerHTML = '<button class="btn" id="say" type="button"><span>🔊</span> Read aloud</button>';
    const $say = document.getElementById('say');
    $say.addEventListener('click', () => {
      if (speechSynthesis.speaking) { speechSynthesis.cancel(); return; }
      const u = new SpeechSynthesisUtterance(text); u.lang = 'en-GB'; u.rate = .95;
      u.onstart = () => { $say.classList.add('on'); $say.innerHTML = '<span>■</span> Stop'; };
      u.onend = u.onerror = () => { $say.classList.remove('on'); $say.innerHTML = '<span>🔊</span> Read aloud'; };
      speechSynthesis.speak(u);
    });
  }
}

// ---------------- router ----------------
function route() {
  stopAnim(); stopAnim = () => {};
  if ('speechSynthesis' in window) speechSynthesis.cancel();
  $dock.hidden = true; $dock.innerHTML = ''; document.body.classList.remove('docked');
  const [g, sub] = decodeURIComponent(location.hash.slice(1)).split('/');
  if (g && GROUPS[g] && sub === 'start') renderStart(g);
  else if (g && GROUPS[g] && sub && MACHINES[sub] && groupsOf(sub).includes(g)) renderMachine(g, sub);
  else if (g && GROUPS[g]) renderGroup(g);
  else renderHome();
  window.scrollTo(0, 0);
  document.title = g && GROUPS[g] ? (sub && MACHINES[sub] ? `${MACHINES[sub].name} · Gym` : `${GROUPS[g].name} · Gym`) : 'Gym';
}
addEventListener('hashchange', route);
route();
