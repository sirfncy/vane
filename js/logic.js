// Ren logik utan DOM: datum, perioder, poäng och rapport.
// Dagar är alltid lokala datum som text, 'ÅÅÅÅ-MM-DD', så att de kan jämföras med < och >.

export const VERSION = 1;

export const DEFAULT_HABITS = [
  { id: 'vatten', name: 'Vatten', kind: 'min', period: 'day', goal: 6, unit: 'glas' },
  { id: 'maltider', name: 'Små måltider', kind: 'min', period: 'day', goal: 5, unit: 'måltider', unitOne: 'måltid' },
  { id: 'gym', name: 'Gym', kind: 'min', period: 'week', goal: 1, unit: 'pass' },
  { id: 'alkohol', name: 'Alkohol', kind: 'max', period: 'week', goal: 1, unit: 'glas' },
  { id: 'bubbeldryck', name: 'Bubbeldryck', kind: 'max', period: 'week', goal: 1, unit: 'burkar', unitOne: 'burk' },
  { id: 'fet-mat', name: 'Fet mat', kind: 'max', period: 'week', goal: 2, unit: 'måltider', unitOne: 'måltid' },
];

/* ---------- Datum ---------- */

const pad = (n) => String(n).padStart(2, '0');

export const dayKey = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

// Mitt på dagen, så att sommartidsskiften aldrig flyttar datumet.
export function toDate(key) {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d, 12);
}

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

export function newState(today) {
  return {
    version: VERSION,
    habits: DEFAULT_HABITS.map(({ goal, ...h }) => ({ ...h, since: today, goals: [{ from: today, value: goal }] })),
    log: {},
    seenReport: null,
  };
}

export const countOn = (state, habit, day) => state.log[habit.id]?.[day] ?? 0;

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

export function setGoal(habit, value, today) {
  const from = periodOf(habit, today).start;
  habit.goals = habit.goals.filter((g) => g.from < from);
  habit.goals.push({ from, value });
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

// Avslutade perioder som hör till månaden. En vecka hör till månaden den slutar i.
export function closedPeriods(state, habit, month, today) {
  const first = firstDay(state, habit);
  const out = [];
  let p = periodOf(habit, `${month}-01`);
  while (monthOf(p.end) === month && p.end < today) {
    if (p.end >= first) out.push(evaluate(state, habit, p));
    p = periodOf(habit, addDays(p.end, 1));
  }
  return out;
}

/* ---------- Rapport ---------- */

const mean = (xs) => xs.reduce((a, b) => a + b, 0) / xs.length;

export function monthReport(state, month, today) {
  const habits = state.habits
    .map((habit) => {
      const periods = closedPeriods(state, habit, month, today);
      return {
        habit,
        periods,
        missed: periods.filter((p) => !p.met),
        score: periods.length ? mean(periods.map((p) => p.score)) : null,
      };
    })
    .filter((r) => r.periods.length);
  return {
    month,
    habits,
    done: month < monthOf(today),
    score: habits.length ? mean(habits.map((r) => r.score)) : null,
  };
}

// Avrundar nedåt nära toppen, så att 100 % alltid betyder felfritt.
export function percent(x) {
  const p = Math.round(x * 100);
  return p === 100 && x < 1 ? 99 : p;
}

export function firstMonth(state, today) {
  return monthOf(state.habits.reduce((a, h) => { const f = firstDay(state, h); return f < a ? f : a; }, today));
}

// Antal klarade perioder i rad. Pågående period räknas bara om en nyttig vana redan är i mål,
// och bryter raden bara om en gräns redan är passerad.
export function streak(state, habit, today) {
  const first = firstDay(state, habit);
  const now = evaluate(state, habit, periodOf(habit, today));
  if (habit.kind === 'max' && !now.met) return 0;
  let n = habit.kind === 'min' && now.met ? 1 : 0;
  let p = periodOf(habit, addDays(now.start, -1));
  while (p.end >= first && evaluate(state, habit, p).met) {
    n++;
    p = periodOf(habit, addDays(p.start, -1));
  }
  return n;
}

/* ---------- Säkerhetskopia ---------- */

const isDay = (s) => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && dayKey(toDate(s)) === s;
const isCount = (n, min) => Number.isInteger(n) && n >= min && n <= 999;
const isText = (s) => typeof s === 'string' && s.trim() !== '';

// Bygger upp ett rent tillstånd ur okänd data, eller kastar om den inte går att använda.
export function parseState(raw) {
  if (raw?.version !== VERSION || !Array.isArray(raw.habits)) throw new Error('Filen är inte en säkerhetskopia från Vane.');
  const ids = new Set();
  const habits = raw.habits.map((h) => {
    const ok = isText(h?.id) && h.id !== '__proto__' && !ids.has(h.id) && isText(h.name) && isText(h.unit)
      && ['min', 'max'].includes(h.kind) && ['day', 'week'].includes(h.period) && isDay(h.since)
      && Array.isArray(h.goals) && h.goals.length > 0
      && h.goals.every((g) => isDay(g?.from) && isCount(g.value, h.kind === 'min' ? 1 : 0));
    if (!ok) throw new Error('Säkerhetskopian innehåller en vana som inte går att läsa.');
    ids.add(h.id);
    return {
      id: h.id, name: h.name, unit: h.unit, ...(isText(h.unitOne) && { unitOne: h.unitOne }),
      kind: h.kind, period: h.period, since: h.since,
      goals: h.goals.map(({ from, value }) => ({ from, value })).sort((a, b) => (a.from < b.from ? -1 : 1)),
    };
  });
  const log = {};
  for (const { id } of habits) {
    const days = Object.entries(raw.log?.[id] ?? {}).filter(([k, n]) => isDay(k) && isCount(n, 1));
    if (days.length) log[id] = Object.fromEntries(days);
  }
  return { version: VERSION, habits, log, seenReport: typeof raw.seenReport === 'string' ? raw.seenReport : null };
}
