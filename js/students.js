'use strict';
/* =====================================================================
   Élèves : liste, fiche (séances, paiements, progrès), ajout et paiements.
   ===================================================================== */

function avatar(st, size = '') {
  return `<span class="avatar ${size}" style="--c:${st.color || '#1f3c88'}">${escapeHtml(initials(st.name))}</span>`;
}

function balanceBadge(id) {
  const b = balanceFor(id);
  if (Math.abs(b) < 0.005) return '<span class="badge ok">À jour</span>';
  return b > 0 ? `<span class="badge due">Doit ${fmt(b)}</span>` : `<span class="badge ok">Avance ${fmt(-b)}</span>`;
}

/* ---------- Liste ---------- */

function renderStudents() {
  if (view.studentId && student(view.studentId)) { renderStudentPage(); return; }
  view.studentId = null;
  const list = state.students
    .filter((s) => s.active || view.showArchived)
    .sort((a, b) => a.name.localeCompare(b.name, 'fr'));
  const archived = state.students.filter((s) => !s.active).length;
  $('#tab-students').innerHTML = `
    <h2 class="page-title">Mes élèves</h2>
    ${list.length ? `<div class="sheet-list">${list.map((st) => {
      const next = sessionsOf(st.id).find((s) => s.status === 'planned' && s.date >= todayIso());
      return `
        <button class="student-row ${st.active ? '' : 'archived'}" data-student="${st.id}">
          ${avatar(st)}
          <span class="info">
            <b>${escapeHtml(st.name)}</b>
            <small>${[st.level, st.subjects.join(', ')].filter(Boolean).map(escapeHtml).join(' · ') || rateLabel(st)}</small>
            <small>${next ? `Prochain cours : ${longDate(next.date)} à ${next.start}` : st.active ? 'Aucun cours prévu' : 'Archivé'}</small>
          </span>
          ${balanceBadge(st.id)}
        </button>`;
    }).join('')}</div>`
      : `<div class="empty"><div>🎒</div>Aucun élève pour l'instant.<br>Touche <b>+</b> pour ajouter ton premier élève.</div>`}
    ${archived ? `<button class="link-btn center" data-action="toggle-archived">${view.showArchived ? 'Masquer' : 'Afficher'} les élèves archivés (${archived})</button>` : ''}`;
}

/* ---------- Fiche élève ---------- */

function gradeChart(sessions) {
  const graded = sessions.filter((s) => s.grade).slice(-12);
  if (graded.length < 2) {
    return '<p class="hint">La courbe de progrès apparaîtra après deux notes enregistrées dans les comptes rendus.</p>';
  }
  const W = 320, H = 130, padX = 16, top = 14, bottom = 22;
  // échelle resserrée autour des notes, pour bien voir les progrès
  const grades = graded.map((s) => s.grade);
  const lo = Math.max(0, Math.floor(Math.min(...grades)) - 2);
  const hi = Math.min(20, Math.ceil(Math.max(...grades)) + 2);
  const x = (i) => padX + (i * (W - padX * 2)) / (graded.length - 1);
  const y = (g) => top + (1 - (g - lo) / (hi - lo)) * (H - top - bottom);
  const points = graded.map((s, i) => `${x(i).toFixed(1)},${y(s.grade).toFixed(1)}`).join(' ');
  const avg = graded.reduce((m, s) => m + s.grade, 0) / graded.length;
  const ref = lo < 10 && hi > 10 ? `
      <line x1="${padX}" x2="${W - padX}" y1="${y(10)}" y2="${y(10)}" class="avg-line"/>
      <text x="${W - padX}" y="${y(10) - 4}" text-anchor="end" class="axis">10/20</text>` : '';
  return `
    <svg class="grades" viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Évolution des notes">
      ${ref}
      <text x="${padX}" y="${top - 4}" class="axis">${hi}/20</text>
      <polyline points="${points}" class="grade-line"/>
      ${graded.map((s, i) => `<g><title>${shortDate(s.date)} : ${s.grade}/20</title>
        <circle cx="${x(i).toFixed(1)}" cy="${y(s.grade).toFixed(1)}" r="4.5" class="grade-dot"/>
        <text x="${x(i).toFixed(1)}" y="${(y(s.grade) - 9).toFixed(1)}" text-anchor="middle" class="axis val">${String(s.grade).replace('.', ',')}</text></g>`).join('')}
      <text x="${padX}" y="${H - 6}" class="axis">${shortDate(graded[0].date)}</text>
      <text x="${W - padX}" y="${H - 6}" text-anchor="end" class="axis">${shortDate(graded[graded.length - 1].date)}</text>
    </svg>
    <p class="hint">Moyenne des ${graded.length} dernières notes : <b>${avg.toFixed(1).replace('.', ',')}/20</b>
      · dernière : <b>${String(graded[graded.length - 1].grade).replace('.', ',')}/20</b></p>`;
}

function renderStudentPage() {
  const st = student(view.studentId);
  const all = sessionsOf(st.id);
  const past = all.filter((s) => s.date <= todayIso() || s.status !== 'planned').reverse();
  const upcoming = all.filter((s) => s.status === 'planned' && s.date >= todayIso()).slice(0, 4);
  const series = state.series.filter((se) => se.studentId === st.id && !se.stopped);
  const payments = state.payments.filter((p) => p.studentId === st.id).sort((a, b) => b.date.localeCompare(a.date));
  const due = dueFor(st.id), paid = paidFor(st.id), bal = due - paid;
  const hours = all.filter((s) => s.status === 'done').reduce((m, s) => m + s.duration, 0);

  $('#tab-students').innerHTML = `
    <div class="subhead"><button class="link-btn" data-action="back">‹ Élèves</button></div>
    <div class="student-head">
      ${avatar(st, 'lg')}
      <div>
        <h2>${escapeHtml(st.name)}</h2>
        <small>${[st.level, st.subjects.join(', '), rateLabel(st)].filter(Boolean).map(escapeHtml).join(' · ')}</small>
      </div>
    </div>

    <div class="money card">
      <div><small>Dû au total</small><b>${fmt(due)}</b></div>
      <div><small>Payé</small><b>${fmt(paid)}</b></div>
      <div class="${bal > 0.005 ? 'due' : 'ok'}"><small>${bal > 0.005 ? 'Reste à payer' : bal < -0.005 ? 'Avance' : 'Solde'}</small><b>${fmt(Math.abs(bal))}</b></div>
    </div>

    <div class="btn-grid">
      <button class="btn primary" data-action="pay">💰 Paiement reçu</button>
      <button class="btn ghost" data-action="add-session">+ Séance</button>
      <button class="btn ghost" data-action="report">📨 Bilan parents</button>
      <button class="btn ghost" data-action="edit">✏️ Modifier</button>
    </div>

    <div class="card">
      <h3>Progrès</h3>
      ${gradeChart(all)}
      <p class="hint">${all.filter((s) => s.status === 'done').length} séance(s) faite(s) · ${fmtDuration(hours) || '0 min'} de cours</p>
    </div>

    ${series.length ? `<div class="card">
      <h3>Cours réguliers</h3>
      ${series.map((se) => `
        <div class="line-row">
          <span>🔁 Chaque <b>${WEEKDAYS[se.weekday]}</b> à ${se.start} · ${fmtDuration(se.duration)}${se.subject ? ` · ${escapeHtml(se.subject)}` : ''}</span>
          <button class="btn small danger" data-stop-series="${se.id}">Arrêter</button>
        </div>`).join('')}
    </div>` : ''}

    ${upcoming.length ? `<div class="card"><h3>Prochaines séances</h3>${upcoming.map((s) => sessionRow(s, { showDate: true })).join('')}</div>` : ''}

    <div class="card">
      <h3>Séances passées</h3>
      ${past.length ? past.slice(0, 30).map((s) => sessionRow(s, { showDate: true })).join('') : '<p class="hint">Aucune séance passée.</p>'}
    </div>

    <div class="card">
      <h3>Paiements</h3>
      ${payments.length ? payments.map((p) => `
        <div class="line-row">
          <span>${shortDate(p.date)} · ${escapeHtml(p.method || '')}${p.note ? ` · ${escapeHtml(p.note)}` : ''}</span>
          <b class="amount-in">${fmt(p.amount)}</b>
          <button class="icon-btn sm" data-del-payment="${p.id}" aria-label="Supprimer ce paiement">🗑</button>
        </div>`).join('') : '<p class="hint">Aucun paiement enregistré.</p>'}
    </div>

    ${st.parentName || st.parentPhone || st.notes ? `<div class="card">
      <h3>Contact et notes</h3>
      ${st.parentName || st.parentPhone ? `<p>${escapeHtml(st.parentName || 'Parent')}${st.parentPhone ? ` · <a href="tel:${escapeHtml(st.parentPhone)}">${escapeHtml(st.parentPhone)}</a>` : ''}</p>` : ''}
      ${st.notes ? `<p class="notes">${escapeHtml(st.notes)}</p>` : ''}
    </div>` : ''}`;
}

/* ---------- Ajouter / modifier ---------- */

function studentFields(st = {}) {
  return [
    { id: 'name', label: 'Nom de l\'élève', type: 'text', value: st.name, required: true, maxlength: 40 },
    { id: 'level', label: 'Classe ou niveau', type: 'text', value: st.level, maxlength: 30, placeholder: 'Ex. : 3e, Terminale, CM2' },
    { id: 'subjects', label: 'Matières (séparées par des virgules)', type: 'text', value: (st.subjects || []).join(', '),
      maxlength: 80, placeholder: 'Ex. : Maths, Physique' },
    { id: 'heading1', label: 'Tarif', type: 'heading' },
    { id: 'rateType', label: 'Facturation', type: 'select', value: st.rateType || 'session', options: RATE_TYPES },
    { id: 'rate', label: `Montant (${currency().symbol})`, type: 'amount', value: amountInput(st.rate), placeholder: '0' },
    { id: 'heading2', label: 'Parent à contacter', type: 'heading' },
    { id: 'parentName', label: 'Nom du parent', type: 'text', value: st.parentName, maxlength: 40 },
    { id: 'parentPhone', label: 'Téléphone (WhatsApp)', type: 'tel', value: st.parentPhone, maxlength: 20,
      placeholder: 'Avec l\'indicatif, ex. : +33 6 12 34 56 78' },
    { id: 'notes', label: 'Notes (adresse, difficultés, objectifs…)', type: 'textarea', value: st.notes, rows: 2, maxlength: 400 },
    { id: 'color', label: 'Couleur dans le planning', type: 'color', value: st.color },
  ];
}

function readStudent(v) {
  return {
    name: v.name, level: v.level, rateType: v.rateType, rate: v.rate || 0,
    subjects: v.subjects.split(',').map((x) => x.trim()).filter(Boolean),
    parentName: v.parentName, parentPhone: v.parentPhone, notes: v.notes, color: v.color,
  };
}

async function newStudent() {
  const v = await askDialog({ title: 'Nouvel élève', fields: studentFields({ color: STUDENT_COLORS[state.students.length % STUDENT_COLORS.length] }), ok: 'Ajouter' });
  if (!v) return;
  const st = { id: uid(), active: true, created: Date.now(), ...readStudent(v) };
  state.students.push(st);
  save();
  view.tab = 'students';
  view.studentId = st.id;
  render();
  toast(`${st.name} ajouté(e). Ajoute maintenant ses séances.`);
}

async function editStudent(id) {
  const st = student(id);
  if (!st) return;
  const fields = studentFields(st);
  fields.push({ id: 'archive', label: 'Archiver cet élève ?', type: 'select', value: st.active ? 'no' : 'yes',
    hint: 'Un élève archivé disparaît de la liste et du planning, mais son historique est gardé.',
    options: [{ value: 'no', label: 'Non, il est actif' }, { value: 'yes', label: 'Oui, archiver' }] });
  const v = await askDialog({ title: `Modifier ${st.name}`, fields, ok: 'Enregistrer' });
  if (!v) return;
  Object.assign(st, readStudent(v));
  const archive = v.archive === 'yes';
  if (archive && st.active) {
    // on arrête ses cours réguliers et on retire les séances prévues
    state.series.filter((se) => se.studentId === id).forEach((se) => { se.stopped = true; });
    state.sessions = state.sessions.filter((s) => !(s.studentId === id && s.status === 'planned' && s.date >= todayIso()));
  }
  st.active = !archive;
  save();
  render();
  toast(archive ? `${st.name} archivé(e)` : 'Élève modifié');
}

/* ---------- Paiements ---------- */

async function newPayment(studentId) {
  const st = student(studentId);
  const bal = balanceFor(studentId);
  const v = await askDialog({
    title: `Paiement ${deName(st.name)}`,
    text: bal > 0.005 ? `Reste à payer : ${fmt(bal)}` : 'Aucun montant en attente : ce paiement sera compté comme une avance.',
    fields: [
      { id: 'amount', label: `Montant reçu (${currency().symbol})`, type: 'amount', value: amountInput(bal > 0 ? Math.round(bal * 100) / 100 : ''), required: true },
      { id: 'date', label: 'Date', type: 'date', value: todayIso() },
      { id: 'method', label: 'Moyen de paiement', type: 'select', value: PAY_METHODS[0],
        options: PAY_METHODS.map((m) => ({ value: m, label: m })) },
      { id: 'note', label: 'Note (facultatif)', type: 'text', maxlength: 60, placeholder: 'Ex. : mois de novembre' },
    ],
    ok: 'Enregistrer',
    validate: (x) => (x.amount > 0 ? null : 'Entre un montant supérieur à 0'),
  });
  if (!v) return;
  state.payments.push({ id: uid(), studentId, amount: v.amount, date: v.date || todayIso(), method: v.method, note: v.note });
  save();
  render();
  const left = balanceFor(studentId);
  toast(left > 0.005 ? `Paiement enregistré · reste ${fmt(left)}` : 'Paiement enregistré · tout est réglé ✅');
}

async function deletePayment(id) {
  const p = state.payments.find((x) => x.id === id);
  if (!p) return;
  if (!(await askConfirm('Supprimer ce paiement ?', `${studentName(p.studentId)} · ${fmt(p.amount)} · ${shortDate(p.date)}`, 'Supprimer'))) return;
  state.payments = state.payments.filter((x) => x.id !== id);
  save();
  render();
  toast('Paiement supprimé');
}

function initStudents() {
  $('#tab-students').addEventListener('click', (e) => {
    const el = (attr) => e.target.closest(`[${attr}]`);
    let b;
    if ((b = el('data-student'))) { view.studentId = b.dataset.student; render(); window.scrollTo(0, 0); return; }
    if ((b = el('data-session'))) return editSession(b.dataset.session);
    if ((b = el('data-stop-series'))) return stopSeries(b.dataset.stopSeries);
    if ((b = el('data-del-payment'))) return deletePayment(b.dataset.delPayment);
    const action = el('data-action')?.dataset.action;
    if (action === 'back') { view.studentId = null; render(); }
    if (action === 'toggle-archived') { view.showArchived = !view.showArchived; render(); }
    if (action === 'pay') newPayment(view.studentId);
    if (action === 'add-session') newSession({ studentId: view.studentId });
    if (action === 'edit') editStudent(view.studentId);
    if (action === 'report') sendReport(view.studentId);
  });
}
