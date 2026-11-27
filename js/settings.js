'use strict';
/* =====================================================================
   Réglages : nom, devise, thème, absences facturées, sauvegarde,
   restauration et export tableur.
   ===================================================================== */

function lastBackupText() {
  const t = state.settings.lastBackup;
  if (!t) return 'jamais';
  const d = Math.floor((Date.now() - t) / 864e5);
  return d === 0 ? "aujourd'hui" : d === 1 ? 'hier' : `il y a ${d} jours`;
}

function securityCard() {
  return `
    <div class="card">
      <h3>Code PIN</h3>
      ${pinData ? `
        <p class="hint">🔒 Activé : il est demandé à chaque ouverture de l'appli.</p>
        <div class="setting">
          <span>Verrouiller en arrière-plan</span>
          <select id="sLockDelay">
            ${LOCK_DELAYS.map((d) => `<option value="${d.value}" ${d.value === pinData.delay ? 'selected' : ''}>${d.label}</option>`).join('')}
          </select>
        </div>
        <div class="btn-col" style="margin-top:10px">
          <button class="btn ghost" id="sPinChange">🔑 Changer le code PIN</button>
          <button class="btn ghost" id="sPinOff">🔓 Désactiver le code PIN</button>
        </div>` : `
        <p class="hint">Protège les informations de tes élèves avec un code à ${PIN_LEN} chiffres.
          Attention : si tu l'oublies, il faudra effacer tes données (garde une sauvegarde).</p>
        <button class="btn primary" id="sPinOn" style="width:100%">🔒 Activer le code PIN</button>`}
    </div>`;
}

function renderSettings() {
  const s = state.settings;
  $('#tab-settings').innerHTML = `
    <h2 class="page-title">Réglages</h2>
    <div class="card">
      <h3>Toi</h3>
      <label class="field">Ton prénom (signé en bas des bilans)
        <input id="sName" value="${escapeHtml(s.teacherName)}" maxlength="40" placeholder="Ex. : M. Koné"></label>
      <div class="setting">
        <span>Devise</span>
        <select id="sCurrency">${CURRENCIES.map((c) => `<option ${c.symbol === s.currency ? 'selected' : ''}>${c.symbol}</option>`).join('')}</select>
      </div>
      <div class="setting">
        <span>Absence non prévenue<br><small class="muted">Faut-il la faire payer ?</small></span>
        <select id="sAbsent">
          <option value="no" ${s.absentBillable ? '' : 'selected'}>Non, gratuite</option>
          <option value="yes" ${s.absentBillable ? 'selected' : ''}>Oui, facturée</option>
        </select>
      </div>
      <div class="setting">
        <span>Thème</span>
        <select id="sTheme">
          ${[['auto', 'Comme le téléphone'], ['light', 'Clair'], ['dark', 'Sombre']]
            .map(([v, l]) => `<option value="${v}" ${v === s.theme ? 'selected' : ''}>${l}</option>`).join('')}
        </select>
      </div>
    </div>

    ${securityCard()}

    <div class="card">
      <h3>Sauvegarde</h3>
      <p class="hint">Les données de tes élèves restent uniquement sur ce téléphone. Fais une sauvegarde régulièrement.
        Dernière sauvegarde : <b>${lastBackupText()}</b>.</p>
      <div class="btn-col">
        <button class="btn ghost" id="sBackup">💾 Sauvegarder (fichier .json)</button>
        <button class="btn ghost" id="sRestore">📂 Restaurer une sauvegarde</button>
        <button class="btn ghost" id="sCsv">📄 Exporter séances et paiements (tableur)</button>
      </div>
    </div>

    <div class="card">
      <h3>Zone dangereuse</h3>
      <p class="hint">${state.students.length} élève(s), ${state.sessions.length} séance(s), ${state.payments.length} paiement(s).</p>
      <button class="btn danger" id="sReset" style="width:100%">Tout effacer</button>
    </div>`;
}

/* ---------- Sauvegarde ---------- */

function backup() {
  state.settings.lastBackup = Date.now();
  save();
  download(`sauvegarde-cours-${todayIso()}.json`, JSON.stringify({ app: 'mes-cours', ...state }, null, 2), 'application/json');
  render();
  toast('Sauvegarde enregistrée dans tes téléchargements');
}

async function restore(file) {
  let data;
  try { data = JSON.parse(await file.text()); } catch (_) { data = null; }
  if (!data || !Array.isArray(data.students)) { toast("Ce fichier n'est pas une sauvegarde de cette appli"); return; }
  const next = normalize(data);
  const ok = await askConfirm('Restaurer cette sauvegarde ?',
    `Tes données actuelles seront remplacées (${next.students.length} élève(s), ${next.sessions.length} séance(s)).`, 'Restaurer');
  if (!ok) return;
  state = next;
  generateSeries();
  save();
  render();
  toast('Sauvegarde restaurée');
}

function exportCsv() {
  const q = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const num = (n) => String(Math.round(n * 100) / 100).replace('.', ',');
  const rows = [['Type', 'Date', 'Heure', 'Élève', 'Matière', 'Durée (min)', 'État', 'Travail', 'Devoirs', 'Note /20', 'Montant', 'Moyen']];
  for (const s of sortSessions([...state.sessions])) {
    rows.push(['Séance', s.date, s.start, studentName(s.studentId), s.subject, s.duration, STATUSES[s.status].label,
      s.topic, s.homework, s.grade ? num(s.grade) : '', sessionPrice(s) ? num(sessionPrice(s)) : '', '']);
  }
  for (const p of [...state.payments].sort((a, b) => a.date.localeCompare(b.date))) {
    rows.push(['Paiement', p.date, '', studentName(p.studentId), '', '', '', p.note, '', '', num(p.amount), p.method]);
  }
  const csv = rows.map((r) => r.map(q).join(';')).join('\r\n');
  download(`cours-${todayIso()}.csv`, '﻿' + csv, 'text/csv;charset=utf-8');
}

async function resetAll() {
  if (!(await askConfirm('Tout effacer ?', 'Élèves, séances et paiements seront supprimés définitivement. Tes réglages et ton code PIN sont conservés.', 'Tout effacer'))) return;
  state = normalize({ settings: state.settings });
  save();
  view.studentId = null;
  render();
  toast('Toutes les données ont été effacées');
}

function initSettings() {
  const tab = $('#tab-settings');
  tab.addEventListener('change', (e) => {
    const s = state.settings;
    if (e.target.id === 'sName') { s.teacherName = e.target.value.trim(); save(); toast('Enregistré'); }
    if (e.target.id === 'sCurrency') { s.currency = e.target.value; save(); render(); }
    if (e.target.id === 'sAbsent') { s.absentBillable = e.target.value === 'yes'; save(); toast('Enregistré'); }
    if (e.target.id === 'sTheme') { s.theme = e.target.value; save(); render(); }
    if (e.target.id === 'sLockDelay' && pinData) {
      pinData.delay = Number(e.target.value);
      localStorage.setItem(PIN_KEY, JSON.stringify(pinData));
      toast('Enregistré');
    }
  });
  tab.addEventListener('click', (e) => {
    const id = e.target.closest('button')?.id;
    if (id === 'sBackup') backup();
    if (id === 'sRestore') $('#importFile').click();
    if (id === 'sCsv') exportCsv();
    if (id === 'sReset') resetAll();
    if (id === 'sPinOn') setupPin();
    if (id === 'sPinChange') askCurrentPin(setupPin);
    if (id === 'sPinOff') disablePin();
  });
  $('#importFile').addEventListener('change', (e) => {
    if (e.target.files[0]) restore(e.target.files[0]);
    e.target.value = '';
  });
}
