'use strict';
/* =====================================================================
   Séances : cours réguliers, planning de la semaine, ajout d'une séance
   et compte rendu (faite / absent / annulée, travail, devoirs, note).

   Un cours régulier (« série ») = { id, studentId, weekday, start, duration,
   subject, from, until, generatedUntil }. Ses séances sont créées dans le
   planning jusqu'à 5 semaines à l'avance, puis complétées une par une.
   ===================================================================== */

/* ---------- Cours réguliers ---------- */

function generateSeries() {
  const horizon = addDays(todayIso(), PLAN_AHEAD_DAYS);
  let added = 0;
  for (const se of state.series) {
    if (se.stopped) continue;
    let d = se.generatedUntil ? addDays(se.generatedUntil, 7) : se.from;
    let guard = 0;
    while (d <= horizon && (!se.until || d <= se.until) && guard++ < 400) {
      state.sessions.push({
        id: uid(), studentId: se.studentId, seriesId: se.id,
        date: d, start: se.start, duration: se.duration, subject: se.subject, status: 'planned',
      });
      se.generatedUntil = d;
      added++;
      d = addDays(d, 7);
    }
  }
  if (added) save();
  return added;
}

async function stopSeries(seriesId) {
  const se = state.series.find((x) => x.id === seriesId);
  if (!se) return;
  const future = state.sessions.filter((s) => s.seriesId === seriesId && s.status === 'planned' && s.date >= todayIso());
  const ok = await askConfirm(`Arrêter le cours du ${WEEKDAYS[se.weekday]} à ${se.start} ?`,
    `${studentName(se.studentId)} · ${future.length} séance(s) prévue(s) à venir seront retirées du planning. Les séances passées sont conservées.`,
    'Arrêter');
  if (!ok) return;
  se.stopped = true;
  state.sessions = state.sessions.filter((s) => !future.includes(s));
  save();
  render();
  toast('Cours régulier arrêté');
}

/* ---------- Nouvelle séance ---------- */

function subjectOptions(st) {
  const list = st && st.subjects.length ? st.subjects : [];
  return list;
}

async function newSession(preset = {}) {
  const students = activeStudents();
  if (!students.length) {
    toast("Ajoute d'abord un élève");
    view.tab = 'students';
    render();
    return;
  }
  const first = student(preset.studentId) || students[0];
  const v = await askDialog({
    title: 'Nouvelle séance',
    fields: [
      { id: 'studentId', label: 'Élève', type: 'select', value: first.id,
        options: students.map((s) => ({ value: s.id, label: s.name })) },
      { id: 'subject', label: 'Matière', type: 'text', value: preset.subject || subjectOptions(first)[0] || '', maxlength: 40,
        placeholder: 'Ex. : Maths' },
      { id: 'date', label: 'Date', type: 'date', value: preset.date || todayIso() },
      { id: 'start', label: 'Heure', type: 'time', value: preset.start || '17:00' },
      { id: 'duration', label: 'Durée', type: 'select', value: String(preset.duration || 60),
        options: DURATIONS.map((d) => ({ value: String(d), label: fmtDuration(d) })) },
      { id: 'repeat', label: 'Répéter', type: 'select', value: 'no',
        options: [{ value: 'no', label: 'Non, une seule fois' }, { value: 'weekly', label: 'Chaque semaine (cours régulier)' }] },
    ],
    ok: 'Ajouter',
    validate: (x) => (!x.date || !x.start ? 'Choisis la date et l\'heure' : null),
  });
  if (!v) return;
  const duration = Number(v.duration);
  if (v.repeat === 'weekly') {
    const weekday = parseIso(v.date).getDay();
    state.series.push({ id: uid(), studentId: v.studentId, weekday, start: v.start, duration, subject: v.subject, from: v.date });
    generateSeries();
    toast(`Cours régulier : chaque ${WEEKDAYS[weekday]} à ${v.start}`);
  } else {
    state.sessions.push({ id: uid(), studentId: v.studentId, date: v.date, start: v.start, duration, subject: v.subject, status: 'planned' });
    toast('Séance ajoutée');
  }
  save();
  view.week = weekStart(v.date);
  render();
}

/* ---------- Compte rendu d'une séance ---------- */

async function editSession(id) {
  const s = state.sessions.find((x) => x.id === id);
  if (!s) return;
  const st = student(s.studentId);
  const past = s.date <= todayIso();
  const v = await askDialog({
    title: `${st ? st.name : 'Séance'} · ${shortDate(s.date)} à ${s.start}`,
    fields: [
      { id: 'status', label: 'La séance a-t-elle eu lieu ?', type: 'select', value: s.status === 'planned' && past ? 'done' : s.status,
        options: Object.entries(STATUSES).map(([value, x]) => ({ value, label: `${x.icon} ${x.label}` })) },
      { id: 'subject', label: 'Matière', type: 'text', value: s.subject || '', maxlength: 40 },
      { id: 'topic', label: 'Ce qui a été travaillé', type: 'textarea', value: s.topic || '', rows: 2, maxlength: 300,
        placeholder: 'Ex. : fractions, exercices 4 à 9 p. 52' },
      { id: 'homework', label: 'Devoirs donnés', type: 'textarea', value: s.homework || '', rows: 2, maxlength: 300 },
      { id: 'grade', label: 'Note obtenue (sur 20, facultatif)', type: 'amount', value: amountInput(s.grade),
        placeholder: 'Ex. : 14', hint: "Une interro, un exercice noté… Elle apparaît sur la courbe de progrès de l'élève." },
      { id: 'comment', label: 'Remarque pour le bilan', type: 'textarea', value: s.comment || '', rows: 2, maxlength: 300,
        placeholder: 'Ex. : très concentré, progrès sur le calcul mental' },
      { id: 'heading', label: 'Horaire', type: 'heading' },
      { id: 'date', label: 'Date', type: 'date', value: s.date },
      { id: 'start', label: 'Heure', type: 'time', value: s.start },
      { id: 'duration', label: 'Durée', type: 'select', value: String(s.duration),
        options: DURATIONS.map((d) => ({ value: String(d), label: fmtDuration(d) })) },
      { id: 'remove', label: 'Supprimer cette séance ?', type: 'select', value: 'no',
        options: [{ value: 'no', label: 'Non' }, { value: 'yes', label: 'Oui, la supprimer' }] },
    ],
    ok: 'Enregistrer',
    validate: (x) => (x.grade && x.grade > 20 ? 'La note doit être sur 20' : null),
  });
  if (!v) return;
  if (v.remove === 'yes') {
    state.sessions = state.sessions.filter((x) => x.id !== id);
    save();
    render();
    toast('Séance supprimée');
    return;
  }
  Object.assign(s, {
    status: v.status, subject: v.subject, topic: v.topic, homework: v.homework, comment: v.comment,
    grade: v.grade || null, date: v.date || s.date, start: v.start || s.start, duration: Number(v.duration),
  });
  save();
  render();
  toast(v.status === 'done' && sessionPrice(s) ? `Séance enregistrée · ${fmt(sessionPrice(s))} à encaisser` : 'Séance enregistrée');
}

// Boutons rapides : marquer une séance passée comme faite / absente / annulée
function quickStatus(id, status) {
  const s = state.sessions.find((x) => x.id === id);
  if (!s) return;
  s.status = status;
  save();
  render();
  toast(`${studentName(s.studentId)} : ${STATUSES[status].label.toLowerCase()}`);
}

/* ---------- Affichage d'une séance ---------- */

function sessionRow(s, { showDate = false, quick = false } = {}) {
  const st = student(s.studentId) || { name: 'Élève supprimé', color: '#888' };
  const status = STATUSES[s.status];
  const details = [s.subject, fmtDuration(s.duration)];
  if (s.grade) details.push(`${String(s.grade).replace('.', ',')}/20`);
  return `
    <div class="session ${s.status}" style="--c:${st.color || '#1f3c88'}">
      <button class="session-main" data-session="${s.id}">
        <span class="time">${showDate ? `<small>${shortDate(s.date)}</small>` : ''}${s.start}<small>${endTime(s.start, s.duration)}</small></span>
        <span class="info">
          <b>${escapeHtml(st.name)}</b>
          <small>${details.filter(Boolean).map(escapeHtml).join(' · ')}</small>
          ${s.topic ? `<small class="topic">${escapeHtml(s.topic)}</small>` : ''}
        </span>
        <span class="status" title="${status.label}">${s.status === 'planned' ? '' : status.label}</span>
      </button>
      ${quick ? `<div class="quick">
        <button class="btn small primary" data-quick="done" data-id="${s.id}">✅ Faite</button>
        <button class="btn small ghost" data-quick="absent" data-id="${s.id}">Absent</button>
        <button class="btn small ghost" data-quick="cancelled" data-id="${s.id}">Annulée</button>
      </div>` : ''}
    </div>`;
}

/* ---------- Planning de la semaine ---------- */

function renderPlanning() {
  const start = view.week;
  const days = Array.from({ length: 7 }, (_, i) => addDays(start, i));
  const end = days[6];
  const list = sortSessions(state.sessions.filter((s) => s.date >= start && s.date <= end));
  const done = list.filter((s) => s.status === 'done');
  const minutes = done.reduce((m, s) => m + s.duration, 0);
  const earned = done.reduce((m, s) => m + sessionPrice(s), 0);
  const isThisWeek = start === weekStart(todayIso());

  $('#tab-planning').innerHTML = `
    <div class="week-nav">
      <button class="icon-btn" data-week="-1" aria-label="Semaine précédente">‹</button>
      <div><b>${isThisWeek ? 'Cette semaine' : `Semaine du ${shortDate(start)}`}</b>
        <small>${shortDate(start)} – ${shortDate(end)} · ${list.length} séance${list.length > 1 ? 's' : ''}</small></div>
      <button class="icon-btn" data-week="1" aria-label="Semaine suivante">›</button>
    </div>
    ${isThisWeek ? '' : '<button class="link-btn center" data-week="0">Revenir à cette semaine</button>'}
    ${days.map((d) => {
      const items = list.filter((s) => s.date === d);
      const isToday = d === todayIso();
      return `
        <section class="day-block ${isToday ? 'today' : ''} ${items.length ? '' : 'empty-day'}">
          <h3>${longDate(d)}${isToday ? ' <em>aujourd\'hui</em>' : ''}</h3>
          ${items.length ? items.map((s) => sessionRow(s)).join('') : `<button class="add-slot" data-add-date="${d}">+ Ajouter une séance</button>`}
        </section>`;
    }).join('')}
    <p class="week-sum">Séances faites : <b>${done.length}</b> · ${fmtDuration(minutes) || '0 min'} · ${fmt(earned)}</p>`;
}

function initSessions() {
  $('#tab-planning').addEventListener('click', (e) => {
    const w = e.target.closest('[data-week]');
    if (w) {
      const n = Number(w.dataset.week);
      view.week = n === 0 ? weekStart(todayIso()) : addDays(view.week, 7 * n);
      render();
      return;
    }
    const add = e.target.closest('[data-add-date]');
    if (add) return newSession({ date: add.dataset.addDate });
    const s = e.target.closest('[data-session]');
    if (s) editSession(s.dataset.session);
  });
}
