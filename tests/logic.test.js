import test from 'node:test';
import assert from 'node:assert/strict';
import * as L from '../js/logic.js';
import { HABITS } from '../js/habits.js';

// Fasta mål, så att testerna inte påverkas när målen ändras i koden.
const GOALS = { vatten: 6, maltider: 5, gym: 1, alkohol: 1, bubbeldryck: 1, 'fet-mat': 2 };

const make = (since = '2026-11-01') => {
  const s = L.newState(since);
  for (const x of s.habits) if (GOALS[x.id]) x.goals = [{ from: '2026-01-01', value: GOALS[x.id] }];
  return { s, h: Object.fromEntries(s.habits.map((x) => [x.id, x])) };
};
const add = (s, h, day, n = 1) => { for (let i = 0; i < n; i++) L.addOne(s, h, day); };

test('veckor börjar på måndag och numreras enligt ISO', () => {
  assert.equal(L.weekStart('2026-12-31'), '2026-12-28');
  assert.equal(L.weekStart('2027-01-03'), '2026-12-28');
  assert.equal(L.weekStart('2026-12-28'), '2026-12-28');
  assert.equal(L.weekNumber('2026-12-31'), 53);
  assert.equal(L.weekNumber('2027-01-03'), 53);
  assert.equal(L.weekNumber('2027-01-04'), 1);
  assert.equal(L.weekNumber('2026-07-01'), 27);
});

test('datum klarar sommartid, skottår och årsskifte', () => {
  assert.equal(L.addDays('2026-03-28', 2), '2026-03-30');
  assert.equal(L.addDays('2026-10-24', 2), '2026-10-26');
  assert.equal(L.addDays('2028-02-28', 1), '2028-02-29');
  assert.equal(L.addMonths('2026-12', 1), '2027-01');
  assert.equal(L.addMonths('2027-01', -1), '2026-12');
});

test('dagliga vanor nollställs nästa dag, veckovanor på måndag', () => {
  const { s, h } = make();
  add(s, h.vatten, '2026-12-05', 3);
  add(s, h.gym, '2026-12-05');
  const n = (x, d) => L.periodCount(s, x, L.periodOf(x, d));
  assert.equal(n(h.vatten, '2026-12-05'), 3);
  assert.equal(n(h.vatten, '2026-12-06'), 0);
  assert.equal(n(h.gym, '2026-12-06'), 1);
  assert.equal(n(h.gym, '2026-12-07'), 0);
});

test('poäng för mål och gränser', () => {
  assert.equal(L.score('min', 3, 6), 0.5);
  assert.equal(L.score('min', 9, 6), 1);
  assert.equal(L.score('max', 0, 1), 1);
  assert.equal(L.score('max', 1, 1), 1);
  assert.equal(L.score('max', 2, 1), 0.5);
  assert.equal(L.score('max', 1, 0), 0);
});

test('ta bort faller tillbaka på tidigare dag i samma vecka men aldrig förra veckan', () => {
  const { s, h } = make();
  add(s, h.gym, '2026-12-06');
  add(s, h.gym, '2026-12-08');
  assert.equal(L.removeOne(s, h.gym, '2026-12-10'), true);
  assert.equal(L.removeOne(s, h.gym, '2026-12-10'), false);
  assert.deepEqual(s.log.gym, { '2026-12-06': 1 });
});

test('veckan hör till månaden den slutar i, och varje vecka räknas en gång', () => {
  const { s, h } = make('2025-12-01');
  const ends = (m) => L.closedPeriods(s, h.gym, m, '2027-06-01').map((p) => p.end);
  assert.deepEqual(ends('2026-12'), ['2026-12-06', '2026-12-13', '2026-12-20', '2026-12-27']);
  assert.equal(ends('2027-01')[0], '2027-01-03');
  let total = 0;
  for (let m = '2026-01'; m <= '2026-12'; m = L.addMonths(m, 1)) total += ends(m).length;
  assert.equal(total, 52);
});

test('rapporten räknar avslutade perioder från första hela dagen och veckan', () => {
  const { s, h } = make('2026-12-10'); // en torsdag
  const days = () => L.closedPeriods(s, h.vatten, '2026-12', '2026-12-15').map((p) => p.end);
  assert.deepEqual(days(), ['2026-12-11', '2026-12-12', '2026-12-13', '2026-12-14']);
  assert.equal(L.monthReport(s, '2026-12', '2026-12-11').score, null);
  assert.deepEqual(L.closedPeriods(s, h.gym, '2026-12', '2026-12-25').map((p) => p.start), ['2026-12-14']);
  // Ifyllt bakåt räknas från den dagen.
  add(s, h.vatten, '2026-12-09');
  add(s, h.gym, '2026-12-07');
  assert.equal(days()[0], '2026-12-09');
  assert.equal(L.closedPeriods(s, h.gym, '2026-12', '2026-12-25')[0].start, '2026-12-07');
});

test('börjar man en måndag räknas hela veckan', () => {
  const { s, h } = make('2026-12-07');
  assert.equal(L.closedPeriods(s, h.gym, '2026-12', '2026-12-14').length, 1);
});

test('ologgade veckor ger inga poäng för gränser men är en miss för mål', () => {
  const { s, h } = make('2027-01-01');
  const by = () => Object.fromEntries(L.monthReport(s, '2027-01', '2027-02-01').habits.map((x) => [x.habit.id, x]));
  assert.equal(L.monthReport(s, '2027-01', '2027-02-01').score, 0);
  assert.deepEqual([by().alkohol.score, by().alkohol.unknown, by().gym.missed.length], [null, 4, 4]);
  add(s, h.vatten, '2027-01-13');
  assert.deepEqual([by().alkohol.score, by().alkohol.periods.length, by().alkohol.unknown], [1, 1, 3]);
  assert.equal(L.streak(s, h.alkohol, '2027-02-01'), 1);
});

test('rapporten öppnas på förra månaden tills den nya har något', () => {
  const { s } = make('2026-12-10');
  assert.equal(L.reportMonth(s, '2027-01-01'), '2026-12');
  assert.equal(L.reportMonth(s, '2027-01-02'), '2027-01');
  const fresh = make('2026-12-31').s;
  assert.equal(L.reportMonth(fresh, '2027-01-01'), '2027-01');
  assert.equal(L.firstMonth(fresh, '2027-01-01'), '2027-01');
});

test('månadsrapport med procent och missar', () => {
  const { s, h } = make('2026-11-30');
  // Fast urval, så att totalen inte ändras när nya vanor läggs till i koden.
  s.habits = [h.vatten, h.maltider, h.gym, h.alkohol, h.bubbeldryck, h['fet-mat']];
  for (let d = 1; d <= 31; d++) {
    const k = `2026-12-${String(d).padStart(2, '0')}`;
    add(s, h.vatten, k, d <= 10 ? 3 : 6);
    add(s, h.maltider, k, 5);
  }
  add(s, h.gym, '2026-12-02');
  add(s, h.gym, '2026-12-09');
  add(s, h.alkohol, '2026-12-18', 2);
  const r = L.monthReport(s, '2026-12', '2027-01-01');
  const by = Object.fromEntries(r.habits.map((x) => [x.habit.id, x]));
  assert.equal(r.done, true);
  assert.equal(by.vatten.periods.length, 31);
  assert.equal(by.vatten.missed.length, 10);
  assert.equal(L.percent(by.vatten.score), 84);
  assert.equal(L.percent(by.gym.score), 50);
  assert.equal(L.percent(by['fet-mat'].score), 100);
  assert.deepEqual(by.alkohol.missed.map((p) => [p.start, p.count, p.goal]), [['2026-12-14', 2, 1]]);
  assert.equal(L.percent(r.score), 87);
});

test('100 % kräver felfritt', () => {
  assert.equal(L.percent(0.999), 99);
  assert.equal(L.percent(1), 100);
});

test('nytt mål gäller från sitt datum och rör inte historiken', () => {
  const { s, h } = make('2026-12-01');
  h.vatten.goals = [{ from: '2026-12-31', value: 6 }, { from: '2027-01-10', value: 8 }];
  assert.equal(L.goalAt(h.vatten, '2026-12-05'), 6);
  assert.equal(L.goalAt(h.vatten, '2027-01-09'), 6);
  assert.equal(L.goalAt(h.vatten, '2027-01-10'), 8);
});

test('vanorna i koden är giltiga', () => {
  assert.equal(new Set(HABITS.map((x) => x.id)).size, HABITS.length);
  for (const x of HABITS) {
    assert.ok(x.name && x.unit && ['min', 'max'].includes(x.kind) && ['day', 'week'].includes(x.period), x.id);
    assert.ok(x.goals.length && x.goals.every((g) => g.value >= (x.kind === 'min' ? 1 : 0)), x.id);
    assert.deepEqual(x.goals.map((g) => g.from), x.goals.map((g) => g.from).toSorted(), x.id);
    if (x.period === 'week') assert.ok(x.goals.every((g) => L.weekStart(g.from) === g.from), `${x.id} ska börja på en måndag`);
  }
});

test('rad av klarade perioder', () => {
  const { s, h } = make('2026-12-01');
  for (const d of ['07', '08', '09']) add(s, h.vatten, `2026-12-${d}`, 6);
  assert.equal(L.streak(s, h.vatten, '2026-12-10'), 3);
  add(s, h.vatten, '2026-12-10', 6);
  assert.equal(L.streak(s, h.vatten, '2026-12-10'), 4);
  assert.equal(L.streak(s, h.alkohol, '2026-12-22'), 1); // bara en av veckorna har loggning
  for (const d of ['02', '15']) add(s, h.maltider, `2026-12-${d}`);
  assert.equal(L.streak(s, h.alkohol, '2026-12-22'), 3);
  add(s, h.alkohol, '2026-12-22', 2);
  assert.equal(L.streak(s, h.alkohol, '2026-12-22'), 0);
});

const T = '2027-01-15';
const copy = (x) => JSON.parse(JSON.stringify(x));

test('sparad data går runt och skräp avvisas', () => {
  const s = L.newState('2026-11-01');
  add(s, s.habits.find((x) => x.id === 'gym'), '2026-12-05');
  assert.deepEqual(L.parseState(copy(L.serialize(s)), T), s);
  for (const bad of [null, {}, [], { version: 2 }, { version: 9, since: {} }]) assert.throws(() => L.parseState(bad, T));
  const dirty = copy(L.serialize(s));
  dirty.log.gym['2026-02-31'] = 4;
  dirty.log.gym['2026-12-06'] = -2;
  assert.deepEqual(L.parseState(dirty, T).log.gym, { '2026-12-05': 1 });
});

test('version 1 följer med: logg och startdag behålls', () => {
  const v1 = {
    version: 1, seenReport: null, log: { vatten: { '2026-12-31': 4 } },
    habits: [{ id: 'vatten', name: 'Vatten', since: '2026-12-31', goals: [{ from: '2026-12-31', value: 9 }] }],
  };
  const s = L.parseState(v1, T);
  assert.equal(s.habits[0].since, '2026-12-31');
  assert.equal(L.goalAt(s.habits[0], T), 6);
  assert.deepEqual(s.log, v1.log);
});

test('ny vana i koden börjar idag, och loggen för en borttagen vana ligger kvar', () => {
  const saved = { version: 2, since: { vatten: '2026-12-31' }, log: { borttagen: { '2027-01-02': 1 } }, seenReport: null };
  const s = L.parseState(saved, T);
  assert.equal(s.habits.find((x) => x.id === 'gym').since, T);
  assert.deepEqual(L.serialize(s).log, saved.log);
});

test('dygnet bryts kl. 03, även över månad, år och sommartid', () => {
  const at = (...a) => L.currentDay(new Date(...a));
  assert.equal(at(2027, 0, 1, 2, 59), '2026-12-31');
  assert.equal(at(2027, 0, 1, 3, 0), '2027-01-01');
  assert.equal(at(2027, 0, 1, 23, 59), '2027-01-01');
  assert.equal(at(2027, 2, 28, 1, 59), '2027-03-27');
  assert.equal(at(2027, 2, 28, 3, 0), '2027-03-28');
  assert.equal(at(2027, 9, 31, 2, 30), '2027-10-30');
});

test('utveckling per månad, för alla vanor eller en', () => {
  const { s, h } = make('2026-11-01');
  for (let d = '2026-12-01'; d <= '2026-12-31'; d = L.addDays(d, 1)) add(s, h.vatten, d, 3);
  const t = L.trend(s, '2027-01-01', '2027-01', 'vatten');
  assert.deepEqual(t, [
    { month: '2026-11', score: 0, done: true },
    { month: '2026-12', score: 0.5, done: true },
    { month: '2027-01', score: null, done: false },
  ]);
  assert.equal(L.trend(s, '2027-01-01', '2027-01')[1].score, L.monthReport(s, '2026-12', '2027-01-01').score);
  assert.equal(L.trend(s, '2028-06-01', '2028-06').length, 12);
  assert.equal(L.trend(s, '2028-06-01', '2028-06')[0].month, '2027-07');
});
