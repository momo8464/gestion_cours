'use strict';
/* =====================================================================
   Bilans aux parents (message WhatsApp, copie ou PDF) et relances de paiement.
   ===================================================================== */

// Numéro au format attendu par WhatsApp : uniquement des chiffres, avec l'indicatif
function waNumber(phone) {
  let d = String(phone || '').replace(/[^\d+]/g, '');
  if (d.startsWith('00')) d = d.slice(2);
  return d.replace(/\D/g, '');
}

function openWhatsApp(phone, text) {
  const n = waNumber(phone);
  window.open(`https://wa.me/${n}?text=${encodeURIComponent(text)}`, '_blank');
}

function monthSessions(studentId, month) {
  return sortSessions(state.sessions.filter((s) => s.studentId === studentId && s.date.startsWith(month)));
}

function reportText(studentId, month) {
  const st = student(studentId);
  const list = monthSessions(studentId, month);
  const done = list.filter((s) => s.status === 'done');
  const absent = list.filter((s) => s.status === 'absent');
  const minutes = done.reduce((m, s) => m + s.duration, 0);
  const subjects = [...new Set(done.map((s) => s.subject).filter(Boolean))];
  const topics = done.map((s) => s.topic).filter(Boolean);
  const grades = done.filter((s) => s.grade).map((s) => String(s.grade).replace('.', ','));
  const comments = done.map((s) => s.comment).filter(Boolean);
  const lastHomework = [...done].reverse().find((s) => s.homework);
  const due = dueFor(studentId, month);
  const balance = balanceFor(studentId);

  const lines = [];
  lines.push(`Bonjour${st.parentName ? ` ${st.parentName}` : ''},`);
  lines.push('');
  lines.push(`Voici le bilan des cours ${deName(st.name)} pour ${monthLabel(month)} :`);
  lines.push(`• ${done.length} séance${done.length > 1 ? 's' : ''}${minutes ? ` (${fmtDuration(minutes)})` : ''}${subjects.length ? ` en ${subjects.join(', ')}` : ''}`);
  if (absent.length) lines.push(`• ${absent.length} absence${absent.length > 1 ? 's' : ''}`);
  if (topics.length) lines.push(`• Travaillé : ${topics.join(' ; ')}`);
  if (grades.length) lines.push(`• Notes : ${grades.join(' – ')} (sur 20)`);
  if (comments.length) lines.push(`• Remarques : ${comments.join(' ; ')}`);
  if (lastHomework) lines.push(`• Devoirs en cours : ${lastHomework.homework}`);
  lines.push('');
  if (due) lines.push(`Montant du mois : ${fmt(due)}.`);
  if (balance > 0.005) lines.push(`Reste à régler : ${fmt(balance)}.`);
  else if (due) lines.push('Tout est réglé, merci !');
  lines.push('');
  lines.push(`Bonne journée${state.settings.teacherName ? `,\n${state.settings.teacherName}` : ' !'}`);
  return lines.join('\n');
}

async function sendReport(studentId) {
  const st = student(studentId);
  const now = monthKey(new Date());
  const prev = monthKey(new Date(new Date().getFullYear(), new Date().getMonth() - 1, 1));
  const v = await askDialog({
    title: `Bilan ${deName(st.name)}`,
    text: st.parentPhone ? `Il sera envoyé à ${st.parentName || 'son parent'} (${st.parentPhone}).`
      : "Aucun numéro de parent enregistré : tu choisiras le contact dans WhatsApp, ou ajoute-le avec « Modifier ».",
    fields: [
      { id: 'month', label: 'Mois', type: 'select', value: now,
        options: [{ value: now, label: monthLabel(now) }, { value: prev, label: monthLabel(prev) }] },
      { id: 'how', label: 'Envoyer comment ?', type: 'select', value: 'whatsapp',
        options: [
          { value: 'whatsapp', label: 'Message WhatsApp' },
          { value: 'copy', label: 'Copier le texte (SMS, e-mail…)' },
          { value: 'pdf', label: 'Document PDF (à imprimer ou partager)' },
        ] },
    ],
    ok: 'Préparer',
  });
  if (!v) return;
  if (v.how === 'pdf') return printReport(studentId, v.month);
  const text = reportText(studentId, v.month);
  if (v.how === 'copy') {
    try {
      await navigator.clipboard.writeText(text);
      toast('Bilan copié : colle-le dans ton message');
    } catch (_) {
      toast("Impossible de copier ici : choisis plutôt WhatsApp");
    }
    return;
  }
  openWhatsApp(st.parentPhone, text);
}

function remindPayment(studentId) {
  const st = student(studentId);
  const bal = balanceFor(studentId);
  const text = `Bonjour${st.parentName ? ` ${st.parentName}` : ''},\n\n`
    + `Petit rappel : il reste ${fmt(bal)} à régler pour les cours ${deName(st.name)}.\n`
    + 'Merci beaucoup !'
    + (state.settings.teacherName ? `\n\n${state.settings.teacherName}` : '');
  openWhatsApp(st.parentPhone, text);
}

/* ---------- Bilan PDF (via l'impression du navigateur → « Enregistrer en PDF ») ---------- */

function printReport(studentId, month) {
  const st = student(studentId);
  const list = monthSessions(studentId, month);
  const done = list.filter((s) => s.status === 'done');
  const minutes = done.reduce((m, s) => m + s.duration, 0);
  const due = dueFor(studentId, month);
  const paidMonth = paidFor(studentId, month);
  const balance = balanceFor(studentId);
  const teacher = state.settings.teacherName;

  $('#print').innerHTML = `
    <h1>Bilan ${escapeHtml(deName(st.name))}</h1>
    <p class="p-sub">${monthLabel(month)}${st.level ? ` · ${escapeHtml(st.level)}` : ''}${teacher ? ` · Cours de ${escapeHtml(teacher)}` : ''}</p>
    <table class="p-sum">
      <tr><td>Séances faites</td><td class="num">${done.length} (${fmtDuration(minutes) || '0 min'})</td></tr>
      <tr><td>Montant du mois</td><td class="num">${fmt(due)}</td></tr>
      <tr><td>Payé ce mois</td><td class="num">${fmt(paidMonth)}</td></tr>
      <tr class="strong"><td>${balance > 0.005 ? 'Reste à régler' : 'Solde'}</td><td class="num">${fmt(Math.max(0, balance))}</td></tr>
    </table>
    <h2>Détail des séances</h2>
    ${list.length ? `<table>
      <thead><tr><th>Date</th><th>Matière</th><th>Travail effectué</th><th>Devoirs</th><th class="num">Note</th></tr></thead>
      <tbody>${list.map((s) => `
        <tr class="${s.status}">
          <td>${parseIso(s.date).toLocaleDateString('fr-FR')}<br><small>${STATUSES[s.status].label}</small></td>
          <td>${escapeHtml(s.subject || '')}</td>
          <td>${escapeHtml(s.topic || '')}${s.comment ? `<br><em>${escapeHtml(s.comment)}</em>` : ''}</td>
          <td>${escapeHtml(s.homework || '')}</td>
          <td class="num">${s.grade ? `${String(s.grade).replace('.', ',')}/20` : ''}</td>
        </tr>`).join('')}</tbody>
    </table>` : '<p>Aucune séance ce mois-ci.</p>'}`;

  const title = document.title;
  document.title = `Bilan-${st.name.replace(/\s+/g, '-')}-${month}`;
  const restore = () => { document.title = title; window.removeEventListener('afterprint', restore); };
  window.addEventListener('afterprint', restore);
  setTimeout(restore, 3000);
  try { window.print(); } catch (_) { restore(); toast("L'impression n'est pas disponible ici"); }
}
