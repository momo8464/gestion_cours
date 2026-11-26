'use strict';
/* =====================================================================
   Socle commun : constantes, stockage, calculs et formatage.
   Chargé en premier : tous les autres fichiers l'utilisent.
   ===================================================================== */

const STORE_KEY = 'mes-cours.v1';

const DEFAULT_SETTINGS = {
  teacherName: '',      // signé en bas des bilans envoyés aux parents
  currency: '€',
  theme: 'auto',        // auto | light | dark
  absentBillable: false, // une absence non prévenue est-elle facturée ?
  lastBackup: 0,
};

const CURRENCIES = [
  { symbol: '€',    decimals: 2 },
  { symbol: 'FCFA', decimals: 0 },
  { symbol: '$',    decimals: 2 },
  { symbol: 'DH',   decimals: 2 },
  { symbol: 'DA',   decimals: 2 },
  { symbol: 'DT',   decimals: 3 },
  { symbol: 'CHF',  decimals: 2 },
  { symbol: '£',    decimals: 2 },
];

// Façons de facturer un élève
const RATE_TYPES = [
  { value: 'session', label: 'Par séance' },
  { value: 'hour',    label: "À l'heure" },
  { value: 'month',   label: 'Forfait mensuel' },
];

// État d'une séance
const STATUSES = {
  planned:   { label: 'Prévue',   icon: '🕑' },
  done:      { label: 'Faite',    icon: '✅' },
  absent:    { label: 'Absent',   icon: '🚫' },
  cancelled: { label: 'Annulée',  icon: '✖️' },
};

const DURATIONS = [30, 45, 60, 75, 90, 120, 150, 180];
const PAY_METHODS = ['Espèces', 'Mobile money', 'Virement', 'Chèque', 'Autre'];
const STUDENT_COLORS = ['#1f3c88', '#c0392b', '#1e7a4c', '#8e44ad', '#b9770e', '#117a8b', '#6d4c41', '#d35400'];
const CAT_COLORS = STUDENT_COLORS; // utilisé par le champ « couleur » de js/dialog.js
const WEEKDAYS =['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
const PLAN_AHEAD_DAYS = 35; // les cours réguliers sont créés dans le planning 5 semaines à l'avance

/* ---------- Petits outils ---------- */

const $ = (sel) => document.querySelector(sel);
const pad = (n) => String(n).padStart(2, '0');
const isoDate = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const monthKey = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
const todayIso = () => isoDate(new Date());
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const arr = (v) => (Array.isArray(v) ? v : []);

function escapeHtml(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function parseIso(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d);
}

function addDays(iso, n) {
  const d = parseIso(iso);
  d.setDate(d.getDate() + n);
  return isoDate(d);
}

// Lundi de la semaine contenant cette date
function weekStart(iso) {
  const d = parseIso(iso);
  const shift = (d.getDay() + 6) % 7;
  d.setDate(d.getDate() - shift);
  return isoDate(d);
}

function parseAmount(str) {
  const clean = String(str ?? '').replace(/\s/g, '').replace(',', '.');
  if (!/^\d*\.?\d*$/.test(clean) || clean === '' || clean === '.') return NaN;
  return parseFloat(clean);
}

const amountInput = (n) => (n ? String(n).replace('.', ',') : '');

/* ---------- Stockage ---------- */

function normalize(raw) {
  raw = raw && typeof raw === 'object' ? raw : {};
  return {
    students: arr(raw.students).filter((s) => s && s.id && s.name)
      .map((s) => ({ active: true, subjects: [], rateType: 'session', rate: 0, ...s })),
    sessions: arr(raw.sessions).filter((s) => s && s.id && s.studentId && s.date),
    series: arr(raw.series).filter((s) => s && s.id && s.studentId),
    payments: arr(raw.payments).filter((p) => p && p.id && p.studentId && typeof p.amount === 'number'),
    settings: { ...DEFAULT_SETTINGS, ...(raw.settings || {}) },
  };
}

function load() {
  try {
    return normalize(JSON.parse(localStorage.getItem(STORE_KEY)));
  } catch (_) {
    return normalize({});
  }
}

function save() {
  localStorage.setItem(STORE_KEY, JSON.stringify(state));
}

let state = load();

// Ce qui est affiché à l'écran (non enregistré)
const view = {
  tab: 'today',          // today | planning | students | settings
  week: weekStart(todayIso()),
  studentId: null,       // fiche élève ouverte
  showArchived: false,
};

/* ---------- Formatage ---------- */

function currency() {
  return CURRENCIES.find((c) => c.symbol === state.settings.currency) || CURRENCIES[0];
}

function fmt(n) {
  const c = currency();
  const s = new Intl.NumberFormat('fr-FR', { minimumFractionDigits: c.decimals, maximumFractionDigits: c.decimals })
    .format(Math.abs(n));
  return `${n < 0 ? '−' : ''}${s} ${c.symbol}`;
}

function fmtDuration(min) {
  const h = Math.floor(min / 60);
  const m = min % 60;
  if (!h) return `${m} min`;
  return m ? `${h} h ${pad(m)}` : `${h} h`;
}

function longDate(iso) {
  return parseIso(iso).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
}

function shortDate(iso) {
  const d = parseIso(iso);
  const opts = { day: 'numeric', month: 'short' };
  if (d.getFullYear() !== new Date().getFullYear()) opts.year = 'numeric';
  return d.toLocaleDateString('fr-FR', opts).replace('.', '');
}

function monthLabel(key) {
  const [y, m] = key.split('-').map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' });
}

function endTime(start, duration) {
  const [h, m] = start.split(':').map(Number);
  const t = h * 60 + m + duration;
  return `${pad(Math.floor(t / 60) % 24)}:${pad(t % 60)}`;
}

/* ---------- Élèves et séances ---------- */

const student = (id) => state.students.find((s) => s.id === id);
const studentName = (id) => (student(id) || { name: 'Élève supprimé' }).name;
const activeStudents = () => state.students.filter((s) => s.active).sort((a, b) => a.name.localeCompare(b.name, 'fr'));

function sortSessions(list) {
  return list.sort((a, b) => a.date.localeCompare(b.date) || (a.start || '').localeCompare(b.start || ''));
}

function sessionsOf(studentId) {
  return sortSessions(state.sessions.filter((s) => s.studentId === studentId));
}

// Une séance compte pour le paiement si elle a eu lieu (ou absence facturée, selon le réglage)
function billable(s) {
  return s.status === 'done' || (s.status === 'absent' && state.settings.absentBillable);
}

/* ---------- Argent ---------- */

// Prix d'une séance pour un élève facturé à la séance ou à l'heure
function sessionPrice(s) {
  const st = student(s.studentId);
  if (!st || !billable(s)) return 0;
  if (st.rateType === 'hour') return Math.round(st.rate * (s.duration / 60) * 100) / 100;
  if (st.rateType === 'session') return st.rate;
  return 0; // forfait mensuel : compté par mois, voir dueFor()
}

// Montant dû par un élève (sur une période ou depuis le début)
function dueFor(studentId, month = null) {
  const st = student(studentId);
  if (!st) return 0;
  const list = state.sessions.filter((s) => s.studentId === studentId && (!month || s.date.startsWith(month)));
  if (st.rateType === 'month') {
    // forfait : dû pour chaque mois où au moins une séance a eu lieu
    const months = new Set(list.filter(billable).map((s) => s.date.slice(0, 7)));
    return months.size * st.rate;
  }
  return list.reduce((sum, s) => sum + sessionPrice(s), 0);
}

function paidFor(studentId, month = null) {
  return state.payments
    .filter((p) => p.studentId === studentId && (!month || p.date.startsWith(month)))
    .reduce((sum, p) => sum + p.amount, 0);
}

// Positif = reste à payer ; négatif = l'élève a payé d'avance
const balanceFor = (studentId) => dueFor(studentId) - paidFor(studentId);

function rateLabel(st) {
  if (!st.rate) return 'Tarif non défini';
  return { session: `${fmt(st.rate)} la séance`, hour: `${fmt(st.rate)} de l'heure`, month: `${fmt(st.rate)} par mois` }[st.rateType];
}

/* ---------- Messages et fichiers ---------- */

let toastTimer;
function toast(msg) {
  const el = $('#toast');
  el.textContent = msg;
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.hidden = true; }, 2600);
}

function download(filename, content, type) {
  const blob = new Blob([content], { type });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
}

// « de Yanis » mais « d'Aïcha » : élision devant une voyelle
function deName(name) {
  return /^[aeiouyhàâäéèêëîïôöùûü]/i.test(name) ? `d'${name}` : `de ${name}`;
}

function initials(name) {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join('');
}
