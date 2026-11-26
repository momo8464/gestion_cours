'use strict';
/* =====================================================================
   Accueil : la page du jour, comme une page de cahier.
   Séances du jour, séances passées à confirmer, le mois en chiffres,
   impayés et cours de demain.
   ===================================================================== */

function nowTime() {
  const d = new Date();
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

// Séances passées (ou terminées aujourd'hui) encore marquées « prévues »
function toConfirm() {
  const today = todayIso();
  const now = nowTime();
  return sortSessions(state.sessions.filter((s) => s.status === 'planned'
    && (s.date < today || (s.date === today && endTime(s.start, s.duration) <= now))));
}

function monthStats(month) {
  const list = state.sessions.filter((s) => s.date.startsWith(month) && s.status === 'done');
  const minutes = list.reduce((m, s) => m + s.duration, 0);
  const billed = state.students.reduce((m, st) => m + dueFor(st.id, month), 0);
  const received = state.payments.filter((p) => p.date.startsWith(month)).reduce((m, p) => m + p.amount, 0);
  return { count: list.length, minutes, billed, received };
}

function unpaid() {
  return state.students
    .map((st) => ({ st, bal: balanceFor(st.id) }))
    .filter((x) => x.bal > 0.005)
    .sort((a, b) => b.bal - a.bal);
}

function renderToday() {
  const today = todayIso();
  const name = state.settings.teacherName;
  const dateText = parseIso(today).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

  if (!state.students.length) {
    $('#tab-today').innerHTML = `
      <div class="page">
        <p class="page-date">${dateText}</p>
        <h2>Bienvenue${name ? `, ${escapeHtml(name)}` : ''} !</h2>
        <ol class="steps">
          <li><b>Ajoute tes élèves</b> avec leur tarif et le téléphone d'un parent.</li>
          <li><b>Planifie leurs cours</b>, une fois ou chaque semaine.</li>
          <li>Après chaque cours, <b>note ce qui a été fait</b> et les paiements reçus.</li>
        </ol>
        <button class="btn primary" data-action="new-student">+ Ajouter mon premier élève</button>
      </div>`;
    return;
  }

  const todays = sortSessions(state.sessions.filter((s) => s.date === today));
  const pending = toConfirm().filter((s) => s.date < today);
  const tomorrow = sortSessions(state.sessions.filter((s) => s.date === addDays(today, 1) && s.status === 'planned'));
  const month = monthKey(new Date());
  const m = monthStats(month);
  const debts = unpaid();
  const debtTotal = debts.reduce((s, x) => s + x.bal, 0);
  const now = nowTime();

  $('#tab-today').innerHTML = `
    <div class="page">
      <p class="page-date">${dateText}</p>
      <h2>${todays.length ? `${todays.length} cours aujourd'hui` : "Pas de cours aujourd'hui"}</h2>
      ${todays.length ? todays.map((s) => sessionRow(s, {
        quick: s.status === 'planned' && endTime(s.start, s.duration) <= now,
      })).join('') : '<p class="page-note">Profites-en pour préparer les prochaines séances.</p>'}
    </div>

    ${pending.length ? `<div class="card attention">
      <h3>À compléter (${pending.length})</h3>
      <p class="hint">Ces cours sont passés : indique s'ils ont bien eu lieu.</p>
      ${pending.slice(0, 8).map((s) => sessionRow(s, { showDate: true, quick: true })).join('')}
      ${pending.length > 8 ? `<p class="hint">… et ${pending.length - 8} autre(s) dans le planning.</p>` : ''}
    </div>` : ''}

    <div class="stats">
      <div><small>Cours faits en ${monthLabel(month).split(' ')[0]}</small><b>${m.count}</b><small>${fmtDuration(m.minutes) || '0 min'}</small></div>
      <div><small>À facturer ce mois</small><b>${fmt(m.billed)}</b><small>selon les cours faits</small></div>
      <div><small>Encaissé ce mois</small><b class="ok">${fmt(m.received)}</b></div>
      <div><small>Impayés en tout</small><b class="${debtTotal ? 'due' : 'ok'}">${fmt(debtTotal)}</b><small>${debts.length} élève${debts.length > 1 ? 's' : ''}</small></div>
    </div>

    ${debts.length ? `<div class="card">
      <h3>Qui doit encore payer</h3>
      ${debts.map(({ st, bal }) => `
        <div class="line-row">
          <button class="link-row" data-open-student="${st.id}">${avatar(st, 'sm')}<span>${escapeHtml(st.name)}</span></button>
          <b class="amount-due">${fmt(bal)}</b>
          <button class="btn small ghost" data-remind="${st.id}">Relancer</button>
        </div>`).join('')}
    </div>` : ''}

    ${tomorrow.length ? `<div class="card"><h3>Demain</h3>${tomorrow.map((s) => sessionRow(s)).join('')}</div>` : ''}`;
}

function initToday() {
  $('#tab-today').addEventListener('click', (e) => {
    const el = (attr) => e.target.closest(`[${attr}]`);
    let b;
    if ((b = el('data-quick'))) return quickStatus(b.dataset.id, b.dataset.quick);
    if ((b = el('data-session'))) return editSession(b.dataset.session);
    if ((b = el('data-open-student'))) { view.tab = 'students'; view.studentId = b.dataset.openStudent; render(); window.scrollTo(0, 0); return; }
    if ((b = el('data-remind'))) return remindPayment(b.dataset.remind);
    if (el('data-action')?.dataset.action === 'new-student') newStudent();
  });
}
