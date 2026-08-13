(() => {
  'use strict';
  const $ = (s, root = document) => root.querySelector(s);
  const $$ = (s, root = document) => [...root.querySelectorAll(s)];
  const safeStorage = { get(k){ try{return localStorage.getItem(k)}catch(e){return null}}, set(k,v){try{localStorage.setItem(k,v)}catch(e){}} };

  // Shared print controls
  $$('[data-print]').forEach(btn => btn.addEventListener('click', () => window.print()));

  // Thank-you print handoff
  if (location.pathname.endsWith('thank-you.html')) {
    const download = $('#downloadGuide');
    if (download) download.addEventListener('click', () => safeStorage.set('summitPrintRequested','1'));
    return;
  }

  // Reveal and reading-position observers
  const sections = $$('.page');
  const reveals = $$('.reveal');
  const dots = $$('.page-dots a');
  const pageLabel = $('#pageLabel');
  const readProgress = $('#readProgress');
  if ('IntersectionObserver' in window) {
    const revealObserver = new IntersectionObserver(entries => entries.forEach(entry => {
      if (entry.isIntersecting) entry.target.classList.add('visible');
    }), {threshold:.08});
    reveals.forEach(el => revealObserver.observe(el));
    const pageObserver = new IntersectionObserver(entries => entries.forEach(entry => {
      if (!entry.isIntersecting) return;
      const n = Number(entry.target.dataset.page);
      dots.forEach((d,i) => d.classList.toggle('active', i === n-1));
      if (pageLabel) pageLabel.textContent = `${String(n).padStart(2,'0')} / 07`;
      if (readProgress) readProgress.style.width = `${n/7*100}%`;
      if (n === 7 && !safeStorage.get('summitLeadCaptured')) setTimeout(openModal, 650);
    }), {threshold:.48});
    sections.forEach(el => pageObserver.observe(el));
  } else reveals.forEach(el => el.classList.add('visible'));

  // Checklist state and progress
  const checkButtons = $$('[data-check]');
  const savedChecks = JSON.parse(safeStorage.get('summitChecklist') || '[]');
  checkButtons.forEach((btn,i) => {
    if (savedChecks.includes(i)) { btn.classList.add('verified'); btn.setAttribute('aria-pressed','true'); }
    else btn.setAttribute('aria-pressed','false');
    btn.addEventListener('click', () => {
      btn.classList.toggle('verified');
      btn.setAttribute('aria-pressed', String(btn.classList.contains('verified')));
      updateChecklist();
    });
  });
  function updateChecklist(){
    const complete = checkButtons.reduce((a,b) => a + (b.classList.contains('verified') ? 1 : 0), 0);
    const checked = checkButtons.map((b,i) => b.classList.contains('verified') ? i : null).filter(v => v !== null);
    safeStorage.set('summitChecklist', JSON.stringify(checked));
    $('#checkCount').textContent = `${complete}/10`;
    $('#progressPercent').textContent = `${complete*10}%`;
    $('#checkBar').style.width = `${complete*10}%`;
    $('#progressDial').style.setProperty('--progress', complete*10);
    if (complete === 10 && !safeStorage.get('summitLeadCaptured')) setTimeout(openModal, 450);
  }
  updateChecklist();

  // Build scorecard
  const criteria = ['Batch / Lot ID','COA available','Independent testing','HPLC verification','LC-MS confirmation','Purity reporting','Test date','Batch traceability','Supporting documents','Research-use restriction'];
  const scorecard = $('#scorecard');
  const savedScores = JSON.parse(safeStorage.get('summitScores') || '{}');
  if (scorecard) {
    scorecard.innerHTML = criteria.map((name,i) => `<div class="score-row"><span>${String(i+1).padStart(2,'0')}</span><b>${name}</b><div class="score-options" role="radiogroup" aria-label="${name}">
      <label title="Verified"><input type="radio" name="score-${i}" value="verified" ${savedScores[i]==='verified'?'checked':''}><i>✓</i></label>
      <label title="Unclear"><input type="radio" name="score-${i}" value="unclear" ${savedScores[i]==='unclear'?'checked':''}><i>?</i></label>
      <label title="Missing"><input type="radio" name="score-${i}" value="missing" ${savedScores[i]==='missing'?'checked':''}><i>×</i></label></div></div>`).join('');
    scorecard.addEventListener('change', updateScore);
  }
  function updateScore(){
    const state = {}, selected = $$('input[type=radio]:checked', scorecard || document);
    selected.forEach(input => state[input.name.split('-')[1]] = input.value);
    safeStorage.set('summitScores', JSON.stringify(state));
    const score = Object.values(state).filter(v => v === 'verified').length;
    const category = score >= 9 ? 'Strong Documentation' : score >= 6 ? 'Review Further' : 'Documentation Gaps';
    $('#scoreValue').textContent = score;
    $('#scoreCategory').textContent = category;
    $('#scoreBar').style.width = `${score*10}%`;
  }
  updateScore();

  // Lead modal and destination behavior
  const modal = $('#leadModal');
  let pendingDestination = '';
  function openModal(destination=''){
    if (!modal || safeStorage.get('summitLeadCaptured')) {
      if (destination) location.href = destination;
      return;
    }
    pendingDestination = destination;
    modal.hidden = false;
    document.body.classList.add('modal-open');
    setTimeout(() => $('#firstName')?.focus(), 50);
  }
  function closeModal(){ if(!modal)return; modal.hidden=true; document.body.classList.remove('modal-open'); pendingDestination=''; }
  $$('[data-open-modal]').forEach(b => b.addEventListener('click', () => openModal()));
  $$('[data-close-modal]').forEach(b => b.addEventListener('click', closeModal));
  $$('.modal-trigger').forEach(a => a.addEventListener('click', e => {
    if (!safeStorage.get('summitLeadCaptured')) { e.preventDefault(); openModal(a.dataset.destination || a.href); }
  }));
  document.addEventListener('keydown', e => { if(e.key === 'Escape' && modal && !modal.hidden) closeModal(); });

  const form = $('#leadForm');
  if (form) form.addEventListener('submit', e => {
    e.preventDefault();
    const first = $('#firstName'), email = $('#email');
    const firstOk = first.value.trim().length >= 1;
    const emailOk = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.value.trim());
    first.closest('label').classList.toggle('invalid', !firstOk);
    email.closest('label').classList.toggle('invalid', !emailOk);
    if (!firstOk) { first.focus(); return; }
    if (!emailOk) { email.focus(); return; }
    safeStorage.set('summitLeadCaptured', JSON.stringify({firstName:first.value.trim(),email:email.value.trim(),capturedAt:new Date().toISOString(),demo:true}));
    $('#formStatus').textContent = 'Guide unlocked. Redirecting…';
    const next = pendingDestination ? `thank-you.html?next=${encodeURIComponent(pendingDestination)}` : 'thank-you.html';
    setTimeout(() => location.href = next, 350);
  });
  $$('input', form || document).forEach(input => input.addEventListener('input', () => input.closest('label')?.classList.remove('invalid')));

  // Print when returning from thank-you print handoff or ?print=1.
  const query = new URLSearchParams(location.search);
  if (query.get('print') === '1' || safeStorage.get('summitPrintRequested') === '1') {
    safeStorage.set('summitPrintRequested','0');
    setTimeout(() => window.print(), 700);
  }
})();
