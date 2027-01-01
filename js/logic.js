// Ren logik utan DOM: datum, perioder, poäng och rapport.
// Dagar är alltid lokala datum som text, 'ÅÅÅÅ-MM-DD', så att de kan jämföras med < och >.

import { HABITS } from './habits.js';

export const VERSION = 2;

/* ---------- Datum ---------- */

const pad = (n) => String(n).padStart(2, '0');

export const dayKey = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

// Mitt på dagen, så att sommartidsskiften aldrig flyttar datumet.
export function toDate(key) {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d, 12);
}

// Dygnet bryts kl. 03, så att det man loggar sent på kvällen hamnar på rätt dag.
export const DAY_BREAK = 3;
export const currentDay = (now) => (now.getHours() < DAY_BREAK ? addDays(dayKey(now), -1) : dayKey(now));

export function addDays(key, n) {
  const d = toDate(key);
  d.setDate(d.getDate() + n);
  return dayKey(d);
}

export const weekStart = (key) => addDays(key, -((toDate(key).getDay() + 6) % 7));

export function weekNumber(key) {
  const thursday = addDays(weekStart(key), 3);
  const jan4 = `${thursday.slice(0, 4)}-01-04`;
  const days = Math.round((toDate(weekStart(key)) - toDate(weekStart(jan4))) / 864e5);
  return days / 7 + 1;
}

export const monthOf = (key) => key.slice(0, 7);

export function addMonths(month, n) {
  const [y, m] = month.split('-').map(Number);
  const d = new Date(y, m - 1 + n, 1, 12);
  return monthOf(dayKey(d));
}

/* ---------- Tillstånd ---------- */

// Vanorna kommer från koden. Det enda som sparas om dem är vilken dag de började räknas.
const withHabits = (since, today) => HABITS.map((h) => ({ ...h, since: since[h.id] ?? today }));

export function newState(today) {
  return { habits: withHabits({}, today), log: {}, seenReport: null };
}

export function addOne(state, habit, day) {
  const days = (state.log[habit.id] ??= {});
  days[day] = (days[day] ?? 0) + 1;
}

// Tar i första hand bort från vald dag, annars från den senaste loggade dagen i samma period.
export function removeOne(state, habit, day) {
  const days = state.log[habit.id];
  if (!days) return false;
  const { start, end } = periodOf(habit, day);
  const target = days[day] ? day : Object.keys(days).filter((k) => k >= start && k <= end && days[k]).sort().at(-1);
  if (!target) return false;
  if (--days[target] <= 0) delete days[target];
  return true;
}

/* ---------- Mål ---------- */

// Målet som gällde när perioden började, så att ett ändrat mål aldrig skriver om historiken.
export function goalAt(habit, start) {
  return (habit.goals.findLast((g) => g.from <= start) ?? habit.goals[0]).value;
}

export const unitFor = (habit, n) => (n === 1 && habit.unitOne ? habit.unitOne : habit.unit);

/* ---------- Perioder ---------- */

export function periodOf(habit, day) {
  if (habit.period === 'day') return { start: day, end: day };
  const start = weekStart(day);
  return { start, end: addDays(start, 6) };
}

export function periodCount(state, habit, { start, end }) {
  const days = state.log[habit.id] ?? {};
  let sum = 0;
  for (const k in days) if (k >= start && k <= end) sum += days[k];
  return sum;
}

export const isMet = (kind, count, goal) => (kind === 'min' ? count >= goal : count <= goal);

// 0–1. Nyttiga vanor får delpoäng på vägen till målet. Begränsningar ger full poäng
// inom gränsen och sjunker sedan: dubbelt så mycket som gränsen ger hälften.
export function score(kind, count, goal) {
  if (isMet(kind, count, goal)) return 1;
  return kind === 'min' ? count / goal : goal / count;
}

export function evaluate(state, habit, period) {
  const goal = goalAt(habit, period.start);
  const count = periodCount(state, habit, period);
  return { ...period, goal, count, met: isMet(habit.kind, count, goal), score: score(habit.kind, count, goal) };
}

// Första dagen vanan räknas: när den skapades, eller tidigare om man fyllt i bakåt.
export function firstDay(state, habit) {
  return Object.keys(state.log[habit.id] ?? {}).reduce((a, b) => (b < a ? b : a), habit.since);
}

// Första perioden som räknas i rapporten. Dagen eller veckan man börjar mitt i räknas inte,
// om man inte själv har fyllt i den bakåt.
export function countedFrom(state, habit) {
  const first = firstDay(state, habit);
  if (habit.period === 'day') return first === habit.since ? addDays(first, 1) : first;
  const monday = weekStart(first);
  return monday === first ? monday : addDays(monday, 7);
}

// Om något alls är loggat under perioden, oavsett vana.
export function isLogged(state, { start, end }) {
  const logs = Object.values(state.log);
  for (let d = start; d <= end; d = addDays(d, 1)) if (logs.some((days) => days[d])) return true;
  return false;
}

// En tom period säger inget om en gräns har hållits. Ett mål utan loggning är däremot en miss.
const isUnknown = (state, habit, period) => habit.kind === 'max' && !isLogged(state, period);

// Avslutade perioder som hör till månaden. En vecka hör till månaden den slutar i.
export function closedPeriods(state, habit, month, today) {
  const first = countedFrom(state, habit);
  const out = [];
  let p = periodOf(habit, `${month}-01`);
  while (monthOf(p.end) === month && p.end < today) {
    if (p.start >= first) out.push({ ...evaluate(state, habit, p), unknown: isUnknown(state, habit, p) });
    p = periodOf(habit, addDays(p.end, 1));
  }
  return out;
}

/* ---------- Rapport ---------- */

const mean = (xs) => xs.reduce((a, b) => a + b, 0) / xs.length;

export function monthReport(state, month, today) {
  const habits = state.habits
    .map((habit) => {
      const all = closedPeriods(state, habit, month, today);
      const periods = all.filter((p) => !p.unknown);
      return {
        habit,
        periods,
        unknown: all.length - periods.length,
        missed: periods.filter((p) => !p.met),
        score: periods.length ? mean(periods.map((p) => p.score)) : null,
      };
    })
    .filter((r) => r.periods.length || r.unknown);
  const scores = habits.map((r) => r.score).filter((x) => x !== null);
  return {
    month,
    habits,
    done: month < monthOf(today),
    score: scores.length ? mean(scores) : null,
  };
}

// Avrundar nedåt nära toppen, så att 100 % alltid betyder felfritt.
export function percent(x) {
  const p = Math.round(x * 100);
  return p === 100 && x < 1 ? 99 : p;
}

export function firstMonth(state, today) {
  const months = state.habits.map((h) => monthOf(periodOf(h, countedFrom(state, h)).end));
  return [monthOf(today), ...months].sort()[0];
}

// Månaden rapporten öppnas på: förra månaden tills den nya har något att visa.
export function reportMonth(state, today) {
  const current = monthOf(today);
  const last = addMonths(current, -1);
  const has = (m) => monthReport(state, m, today).score !== null;
  return !has(current) && has(last) ? last : current;
}

// Poäng månad för månad fram till och med `last`, högst `max` månader. Utan `id` gäller alla vanor.
export function trend(state, today, last, id = '', max = 12) {
  const first = firstMonth(state, today);
  const out = [];
  for (let m = last; m >= first && out.length < max; m = addMonths(m, -1)) {
    const report = monthReport(state, m, today);
    const score = id ? report.habits.find((r) => r.habit.id === id)?.score ?? null : report.score;
    out.unshift({ month: m, score, done: report.done });
  }
  return out;
}

// Antal klarade perioder i rad. Pågående period räknas bara om en nyttig vana redan är i mål,
// och bryter raden bara om en gräns redan är passerad. Ologgade veckor hoppas över för gränser.
export function streak(state, habit, today) {
  const first = firstDay(state, habit);
  const now = evaluate(state, habit, periodOf(habit, today));
  if (habit.kind === 'max' && !now.met) return 0;
  let n = habit.kind === 'min' && now.met ? 1 : 0;
  let p = periodOf(habit, addDays(now.start, -1));
  while (p.end >= first && evaluate(state, habit, p).met) {
    if (!isUnknown(state, habit, p)) n++;
    p = periodOf(habit, addDays(p.start, -1));
  }
  return n;
}

/* ---------- Spara och läsa in ---------- */

const isDay = (s) => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && dayKey(toDate(s)) === s;
const isCount = (n) => Number.isInteger(n) && n >= 1 && n <= 999;
const isObject = (o) => typeof o === 'object' && o !== null && !Array.isArray(o);

export function serialize(state) {
  return {
    version: VERSION,
    since: Object.fromEntries(state.habits.map((h) => [h.id, h.since])),
    log: state.log,
    seenReport: state.seenReport,
  };
}

// Bygger upp ett rent tillstånd ur sparad data eller en säkerhetskopia, eller kastar om den
// inte går att använda. Version 1 sparade hela vanorna, därifrån tas bara startdatumen.
// Loggar för vanor som inte finns i koden behålls orörda.
export function parseState(raw, today) {
  const old = raw?.version === 1 && Array.isArray(raw.habits);
  if (!old && !(raw?.version === VERSION && isObject(raw.since))) throw new Error('Filen är inte en säkerhetskopia från Vane.');
  const since = Object.fromEntries((old ? raw.habits.map((h) => [h?.id, h?.since]) : Object.entries(raw.since)).filter(([, d]) => isDay(d)));
  const log = {};
  for (const [id, days] of Object.entries(isObject(raw.log) ? raw.log : {})) {
    const valid = Object.entries(days ?? {}).filter(([k, n]) => isDay(k) && isCount(n));
    if (valid.length) log[id] = Object.fromEntries(valid);
  }
  return { habits: withHabits(since, today), log, seenReport: typeof raw.seenReport === 'string' ? raw.seenReport : null };
}
