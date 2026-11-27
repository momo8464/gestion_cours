'use strict';
/* =====================================================================
   Fichier principal : affichage général, navigation et démarrage.
   Chargé en dernier, une fois toutes les fonctions définies.
   ===================================================================== */

const TABS = ['today', 'planning', 'students', 'settings'];

function applyTheme() {
  const root = document.documentElement;
  const t = state.settings.theme;
  if (t === 'light' || t === 'dark') root.dataset.theme = t; else delete root.dataset.theme;
  const paper = getComputedStyle(root).getPropertyValue('--paper').trim();
  document.querySelector('meta[name="theme-color"]').setAttribute('content', paper || '#fbfcfe');
}

function render() {
  applyTheme();
  for (const tab of TABS) $(`#tab-${tab}`).hidden = view.tab !== tab;
  document.querySelectorAll('.bottom button').forEach((b) => {
    const on = b.dataset.tab === view.tab;
    b.classList.toggle('active', on);
    if (on) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
  });
  $('#fab').hidden = view.tab === 'settings';
  $('#fab').setAttribute('aria-label', view.tab === 'students' && !view.studentId ? 'Ajouter un élève' : 'Ajouter une séance');
  if (view.tab === 'today') renderToday();
  if (view.tab === 'planning') renderPlanning();
  if (view.tab === 'students') renderStudents();
  if (view.tab === 'settings') renderSettings();
}

function initMain() {
  document.querySelector('.bottom').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-tab]');
    if (!b) return;
    view.tab = b.dataset.tab;
    if (view.tab === 'students') view.studentId = null;
    render();
    window.scrollTo(0, 0);
  });

  $('#fab').addEventListener('click', () => {
    if (view.tab === 'students' && !view.studentId) newStudent();
    else newSession({ studentId: view.studentId || undefined, date: view.tab === 'planning' && view.week > todayIso() ? view.week : undefined });
  });

  document.addEventListener('keydown', (e) => {
    if (!$('#lock').hidden) {
      if (/^[0-9]$/.test(e.key)) pressKey(e.key);
      if (e.key === 'Backspace') pressKey('del');
      return;
    }
    if (e.key !== 'Escape') return;
    if (!$('#dlg').hidden) return closeDialog(null);
    if (!$('#install').hidden) hideInstall();
  });

  // En revenant sur l'appli un autre jour : nouvelles séances des cours réguliers, page du jour à jour
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) return;
    generateSeries();
    if (!locked) render();
  });
}

/* ---------- Démarrage ---------- */

applyTheme();
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', applyTheme);

initDialog();
initToday();
initSessions();
initStudents();
initSettings();
initSecurity();
initInstall();
initMain();

generateSeries();
if (pinData) lockApp();
else render();

if (location.protocol.startsWith('http')) setTimeout(showInstall, 800);
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
