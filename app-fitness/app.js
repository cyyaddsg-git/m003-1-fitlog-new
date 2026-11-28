// FITNESS GUIDE APP — skeleton (2026-11-28). Menu → workout page; read-aloud via speechSynthesis.
(() => {
  const $ = (s) => document.querySelector(s);
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  let toastTimer;
  function toast(msg) {
    const t = $('#toast'); t.textContent = msg; t.hidden = false;
    clearTimeout(toastTimer); toastTimer = setTimeout(() => { t.hidden = true; }, 2600);
  }

  // ---------- menu ----------
  let equip = 'All';
  function render() {
    $('#equipChips').innerHTML = ['All', ...window.GUIDE_EQUIP].map((e) =>
      `<button class="chip" role="tab" type="button" data-e="${e}" aria-selected="${e === equip}">${e}</button>`).join('');
    const items = window.GUIDE.filter((x) => equip === 'All' || x.equip === equip);
    $('#list').innerHTML = window.GUIDE_GROUPS.map((g) => {
      const list = items.filter((x) => x.group === g);
      if (!list.length) return '';
      return `<div class="eyebrow">${g}</div><div class="tiles">${list.map((x) => `
        <button class="tile" type="button" data-id="${x.id}">
          <span class="thumb" aria-hidden="true">${esc(x.name.split(' ').map((w) => w[0]).join('').slice(0, 2))}</span>
          <span class="nm">${esc(x.name)}</span><span class="eq">${x.equip}</span>
        </button>`).join('')}</div>`;
    }).join('');
  }
  $('#equipChips').addEventListener('click', (e) => { const b = e.target.closest('.chip'); if (b) { equip = b.dataset.e; render(); } });
  $('#list').addEventListener('click', (e) => { const b = e.target.closest('.tile'); if (b) location.hash = b.dataset.id; });

  // ---------- workout page (hash route, so the phone's back gesture works) ----------
  let current = null;
  function route() {
    stopSpeech();
    current = window.GUIDE.find((x) => x.id === location.hash.slice(1)) || null;
    $('#menu').hidden = !!current; $('#detail').hidden = !current;
    if (current) {
      $('#dName').textContent = current.name;
      $('#dEquip').textContent = current.equip;
      $('#dPrimary').textContent = current.primary.join(', ').replace(/-/g, ' ');
      $('#dSecondary').textContent = current.secondary.join(', ').replace(/-/g, ' ') || '—';
      $('#dSteps').innerHTML = current.steps.map((s) => `<li>${esc(s)}</li>`).join('');
      $('#dTips').innerHTML = current.tips.map((s) => `<li>${esc(s)}</li>`).join('');
    }
    window.scrollTo(0, 0);
  }
  window.addEventListener('hashchange', route);
  $('#back').addEventListener('click', () => { if (history.length > 1) history.back(); else location.hash = ''; });

  // ---------- read aloud (must start from a tap on iOS) ----------
  const RATES = [1, 1.2, 0.8];
  let rateIdx = 0; let speaking = false;
  function stopSpeech() {
    speaking = false;
    if ('speechSynthesis' in window) speechSynthesis.cancel();
    $('#speakBtn').textContent = '▶ Read aloud';
    document.querySelectorAll('#dSteps li').forEach((li) => li.classList.remove('now'));
  }
  $('#speakBtn').addEventListener('click', () => {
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
  });
  $('#rateBtn').addEventListener('click', () => { rateIdx = (rateIdx + 1) % RATES.length; $('#rateBtn').textContent = RATES[rateIdx] + '×'; });

  render(); route();
})();
