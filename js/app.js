import * as L from './logic.js';
import { load, save, onExternalChange } from './store.js';

const view = document.querySelector('#view');
const live = document.querySelector('#live');

let today = L.currentDay(new Date());
let state = load(today);
let day = today;
let month = null;
let trendHabit = '';

/* ---------- Hjälpare ---------- */

function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v === undefined || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'level') el.style.setProperty('--level', v);
    else el.setAttribute(k, v === true ? '' : v);
  }
  el.append(...children.flat().filter((c) => c !== null && c !== undefined && c !== false));
  return el;
}

const PATHS = { left: 'M15 5l-7 7 7 7', right: 'M9 5l7 7-7 7', down: 'M5 9l7 7 7-7', plus: 'M12 5v14M5 12h14', minus: 'M5 12h14' };
function icon(name) {
  const t = document.createElement('template');
  t.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${PATHS[name]}"/></svg>`;
  return t.content.firstChild;
}

const fmt = (options) => { const f = new Intl.DateTimeFormat('sv-SE', options); return (key) => f.format(L.toDate(key)); };
const longDay = fmt({ weekday: 'long', day: 'numeric', month: 'long' });
const weekday = fmt({ weekday: 'long' });
const shortDay = fmt({ weekday: 'short', day: 'numeric', month: 'short' });
const shortDate = fmt({ day: 'numeric', month: 'short' });
const monthYear = fmt({ month: 'long', year: 'numeric' });
const monthName = fmt({ month: 'long' });
const cap = (s) => s[0].toUpperCase() + s.slice(1);
const amount = (habit, n) => `${n} ${L.unitFor(habit, n)}`;
const goalText = (habit, n) => (n === 0 ? 'Inget alls' : `${habit.kind === 'min' ? 'Minst' : 'Högst'} ${amount(habit, n)}`);
const periodWord = (habit, n) => (habit.period === 'day' ? (n === 1 ? 'dag' : 'dagar') : (n === 1 ? 'vecka' : 'veckor'));

function commit() {
  try {
    save(state);
  } catch {
    alert('Det gick inte att spara. Webbläsarens lagring är full eller avstängd.');
  }
}

function pager(title, label, canBack, canForward, step, extra) {
  const button = (name, text, enabled, n) => h('button', {
    class: 'icon-button', type: 'button', 'aria-label': text, disabled: !enabled, 'data-step': n, onclick: () => step(n),
  }, icon(name));
  return h('div', { class: 'pager' }, h('h1', {}, title), extra, h('div', { class: 'pager-buttons' },
    button('left', `Föregående ${label}`, canBack, -1), button('right', `Nästa ${label}`, canForward, 1)));
}

// Behåller tangentbordsfokus på bläddringsknappen när vyn ritas om.
function redrawPager(step) {
  route(false);
  (view.querySelector(`[data-step="${step}"]:enabled`) ?? view.querySelector('[data-step]:enabled'))?.focus();
}

/* ---------- Idag ---------- */

function statusText(habit, e) {
  const left = e.goal - e.count;
  let text;
  if (habit.kind === 'min') text = e.met ? 'Klart' : e.count === 0 ? goalText(habit, e.goal) : `${amount(habit, left)} kvar`;
  else if (e.count === 0) text = goalText(habit, e.goal);
  else if (left > 0) text = `${amount(habit, left)} kvar`;
  else text = left === 0 ? 'Gränsen är nådd' : `${amount(habit, -left)} över gränsen`;

  const run = day === today ? L.streak(state, habit, today) : 0;
  return run >= 2 ? `${text}, ${run} ${periodWord(habit, run)} i rad` : text;
}

function habitBar(habit) {
  const fill = h('div', { class: 'fill' });
  const ticks = h('div', { class: 'ticks', 'aria-hidden': 'true' });
  const status = h('span', { class: 'add-status' });
  const count = h('span', { class: 'add-count', 'aria-hidden': 'true' });
  const add = h('button', { class: 'add', type: 'button', onclick: () => change(1) },
    h('span', { class: 'add-text' }, h('span', { class: 'add-name' }, habit.name), status), count, h('span', { class: 'plus' }, icon('plus')));
  const minus = h('button', { class: 'minus', type: 'button', 'aria-label': `Ta bort ett: ${habit.name}`, onclick: () => change(-1) }, icon('minus'));
  const el = h('li', { class: 'bar' }, fill, ticks, minus, add);

  function update() {
    const e = L.evaluate(state, habit, L.periodOf(habit, day));
    const level = e.goal ? Math.min(e.count / e.goal, 1) : Math.min(e.count, 1);
    fill.style.setProperty('--level', level);
    fill.toggleAttribute('data-empty', level === 0 || level === 1);
    el.dataset.tone = habit.kind === 'min' ? 'good' : e.met ? 'quota' : 'over';
    if (ticks.childElementCount !== e.goal) ticks.replaceChildren(...Array.from({ length: Math.min(e.goal, 20) }, () => h('i')));
    status.textContent = statusText(habit, e);
    count.replaceChildren(String(e.count), h('small', {}, ` av ${e.goal}`));
    if (minus.contains(document.activeElement) && e.count === 0) add.focus();
    minus.disabled = e.count === 0;
    add.setAttribute('aria-label', `Lägg till ett: ${habit.name}. ${e.count} av ${amount(habit, e.goal)}. ${status.textContent}.`);
    return e;
  }

  function change(n) {
    syncToday();
    if (!state.habits.includes(habit)) return;
    if (n > 0) L.addOne(state, habit, day);
    else L.removeOne(state, habit, day);
    commit();
    navigator.vibrate?.(12);
    const e = update();
    live.textContent = `${habit.name}: ${e.count} av ${e.goal}. ${status.textContent}.`;
  }

  update();
  return el;
}

function reportBanner() {
  const last = L.addMonths(L.monthOf(today), -1);
  if (state.seenReport !== null && state.seenReport >= last) return null;
  if (!hasLog(last)) return null;
  const report = L.monthReport(state, last, today);
  if (report.score === null) return null;
  return h('a', { class: 'banner', href: '#rapport', onclick: () => { month = last; } },
    `${cap(monthName(`${last}-01`))}s rapport är klar`, h('b', {}, `${L.percent(report.score)} %`));
}

function drawToday() {
  const title = day === today ? 'Idag' : day === L.addDays(today, -1) ? 'Igår' : cap(weekday(day));
  const daily = state.habits.filter((x) => x.period === 'day');
  const weekly = state.habits.filter((x) => x.period === 'week');
  const monday = L.weekStart(day);
  const group = (name, hint, habits) => habits.length > 0 && h('section', { class: 'group' },
    h('div', { class: 'group-head' }, h('h2', {}, name), h('span', {}, hint)), h('ul', { class: 'stack' }, habits.map(habitBar)));

  view.replaceChildren(...[
    pager(title, 'dag', true, day < today, (n) => { day = L.addDays(day, n); redrawPager(n); },
      day !== today && h('button', { class: 'button back-today', type: 'button', onclick: () => { day = today; route(); } }, 'Till idag')),
    day === today && reportBanner(),
    group(cap(longDay(day)), day === today ? `Nollställs kl. 0${L.DAY_BREAK}` : 'Du fyller i bakåt', daily),
    group(`Vecka ${L.weekNumber(day)}`, monday === L.weekStart(today) ? 'Nollställs på måndag' : `${shortDate(monday)} till ${shortDate(L.addDays(monday, 6))}`, weekly),
  ].filter(Boolean));
}

/* ---------- Rapport ---------- */

const hasLog = (m) => Object.values(state.log).some((days) => Object.keys(days).some((k) => L.monthOf(k) === m));

function verdict(p) {
  if (p === 100) return 'Felfri månad';
  if (p >= 90) return 'Riktigt stark månad';
  if (p >= 75) return 'Bra månad';
  if (p >= 50) return 'Godkänt, men det finns mer att hämta';
  return 'En tung månad';
}

function periodLabel(habit, p) {
  return habit.period === 'day' ? cap(shortDay(p.start)) : `Vecka ${L.weekNumber(p.start)}, ${shortDate(p.start)} till ${shortDate(p.end)}`;
}

function resultNote({ habit, periods, missed, unknown }) {
  const empty = `${unknown} ${periodWord(habit, unknown)} utan loggning`;
  if (!periods.length) return empty;
  return `Klarade ${periods.length - missed.length} av ${periods.length} ${periodWord(habit, periods.length)}${unknown ? `, ${empty}` : ''}`;
}

function drawReport() {
  const current = L.monthOf(today);
  const first = L.firstMonth(state, today);
  month ??= L.reportMonth(state, today);
  if (month > current) month = current;
  const report = L.monthReport(state, month, today);
  const name = monthName(`${month}-01`);
  const parts = [pager(cap(monthYear(`${month}-01`)), 'månad', month > first, month < current, (n) => { month = L.addMonths(month, n); redrawPager(n); })];

  if (report.done && (state.seenReport ?? '') < month) {
    state.seenReport = month;
    commit();
  }

  if (report.score === null) {
    parts.push(h('div', { class: 'hero' }, h('h2', {}, report.done ? `Inget att visa för ${name}` : 'Rapporten börjar snart'),
      h('p', {}, report.done ? 'Det finns inga avslutade dagar eller veckor den här månaden.' : 'Första hela dagen räknas in när den är slut, och första hela veckan när söndagen är slut.')), trendSection(), backup());
    view.replaceChildren(...parts);
    return;
  }

  const p = L.percent(report.score);
  const previous = L.addMonths(month, -1);
  const before = L.monthReport(state, previous, today).score;
  const diff = before === null ? null : p - L.percent(before);
  const compare = diff === null ? '' : diff === 0 ? ` Samma som i ${monthName(`${previous}-01`)}.`
    : ` ${Math.abs(diff)} ${Math.abs(diff) === 1 ? 'procentenhet' : 'procentenheter'} ${diff > 0 ? 'bättre' : 'sämre'} än ${monthName(`${previous}-01`)}.`;

  parts.push(h('div', { class: 'hero' },
    h('p', { class: 'hero-number' }, String(p), h('small', {}, '%')),
    h('h2', {}, report.done ? verdict(p) : 'Så här långt'),
    h('p', {}, `${report.done ? 'Snittet av alla dina vanor.' : `Snittet av alla dina vanor. ${cap(name)} är inte slut än.`}${compare}`)));

  parts.push(trendSection());

  parts.push(h('section', { class: 'group' }, h('div', { class: 'group-head' }, h('h2', {}, 'Vana för vana')),
    h('ul', {}, report.habits.map((r) => h('li', { class: 'result' },
      h('span', { class: 'result-name' }, r.habit.name), h('span', { class: 'result-percent' }, r.score === null ? '–' : `${L.percent(r.score)} %`),
      h('div', { class: 'meter', 'aria-hidden': 'true' }, h('i', { level: r.score ?? 0 })),
      h('span', { class: 'result-note' }, resultNote(r)))))));

  const missed = report.habits.filter((r) => r.missed.length).sort((a, b) => a.score - b.score);
  parts.push(h('section', { class: 'group' }, h('div', { class: 'group-head' }, h('h2', {}, 'Det här missade du')),
    missed.length === 0 ? h('p', {}, 'Ingenting. Du klarade alla mål och höll alla gränser.')
      : h('div', { class: 'stack' }, missed.map((r, i) => h('details', { class: 'miss', open: i === 0 && r.missed.length <= 7 },
        h('summary', {}, h('b', {}, r.habit.name), h('span', { class: 'muted' }, `${r.missed.length} ${periodWord(r.habit, r.missed.length)}`), icon('down')),
        h('ul', {}, r.missed.map((x) => h('li', {}, h('span', {}, periodLabel(r.habit, x)),
          h('span', {}, r.habit.kind === 'min' ? `${x.count} av ${amount(r.habit, x.goal)}` : `${amount(r.habit, x.count)}, max ${x.goal}`)))))))));

  parts.push(h('p', { class: 'note group' }, 'Är du halvvägs till ett mål får du halva poängen. Går du över en gräns sjunker poängen ju mer det blir. Har du inte loggat något alls en vecka räknas den inte för gränserna. En vecka hör till månaden den slutar i.'), backup());
  view.replaceChildren(...parts);
}

const TREND_MIN = 3;

function trendSection() {
  const current = L.monthOf(today);
  // Följer med bakåt när man tittar på en månad som är äldre än ett år.
  const last = month < L.addMonths(current, -11) ? L.addMonths(month, 11) : current;
  const head = h('div', { class: 'group-head' }, h('h2', {}, 'Utveckling'));
  if (L.trend(state, today, last).filter((m) => m.score !== null).length < TREND_MIN) {
    return h('section', { class: 'group' }, head, h('p', { class: 'note' }, 'Här ser du månaderna bredvid varandra när det finns tre att jämföra.'));
  }

  const columns = h('ol', { class: 'trend' });
  const draw = () => columns.replaceChildren(...L.trend(state, today, last, trendHabit).map((m) => {
    const name = monthName(`${m.month}-01`);
    const value = m.score === null ? 'inget att visa' : `${L.percent(m.score)} %${m.done ? '' : ' hittills'}`;
    return h('li', {}, h('button', {
      type: 'button', 'aria-label': `${cap(monthYear(`${m.month}-01`))}: ${value}`, 'aria-current': m.month === month && 'true', 'data-month': m.month,
      onclick: () => { month = m.month; route(false); view.querySelector(`[data-month="${month}"]`)?.focus({ preventScroll: true }); },
    },
      h('span', { class: 'trend-value' }, m.score === null ? '–' : `${L.percent(m.score)} %`),
      h('span', { class: 'trend-track' }, m.score !== null && h('i', { level: m.score, 'data-open': !m.done })),
      h('span', { class: 'trend-month' }, name.slice(0, 3))));
  }));
  const select = h('select', { 'aria-label': 'Visa utveckling för', onchange: () => { trendHabit = select.value; draw(); } },
    h('option', { value: '' }, 'Alla vanor'), state.habits.map((x) => h('option', { value: x.id, selected: x.id === trendHabit }, x.name)));
  head.append(h('div', { class: 'select' }, select, icon('down')));
  draw();
  return h('section', { class: 'group' }, head, columns);
}

/* ---------- Säkerhetskopia ---------- */

const backup = () => h('section', { class: 'group' }, h('h2', {}, 'Säkerhetskopia'),
  h('p', { class: 'note' }, 'Allt sparas bara i den här webbläsaren. Rensar du den eller byter telefon försvinner historiken, så ladda ner en kopia då och då.'),
  h('div', { class: 'actions' },
    h('button', { class: 'button', type: 'button', onclick: exportFile }, 'Ladda ner kopia'),
    h('button', { class: 'button', type: 'button', onclick: importFile }, 'Läs in kopia')));

function exportFile() {
  const url = URL.createObjectURL(new Blob([JSON.stringify(L.serialize(state), null, 2)], { type: 'application/json' }));
  h('a', { href: url, download: `vane-${today}.json` }).click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

function importFile() {
  const input = h('input', { type: 'file', accept: 'application/json,.json' });
  input.addEventListener('change', async () => {
    try {
      const next = L.parseState(JSON.parse(await input.files[0].text()), today);
      if (!confirm('Vill du ersätta allt i Vane med säkerhetskopian? Det går inte att ångra.')) return;
      state = next;
      commit();
      route();
      live.textContent = 'Säkerhetskopian är inläst.';
    } catch (error) {
      alert(error instanceof SyntaxError ? 'Filen är inte en säkerhetskopia från Vane.' : error.message);
    }
  });
  input.click();
}

/* ---------- Flöde ---------- */

const VIEWS = { '#idag': drawToday, '#rapport': drawReport };

function route(scroll = true) {
  const hash = VIEWS[location.hash] ? location.hash : '#idag';
  for (const a of document.querySelectorAll('.tabs a')) {
    if (a.getAttribute('href') === hash) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  }
  document.body.dataset.view = hash.slice(1);
  VIEWS[hash]();
  if (scroll) {
    scrollTo(0, 0);
    view.scrollTop = 0;
  }
}

// Byter dag om dygnet har brutits sedan senast. Returnerar true om något ändrades.
function syncToday() {
  const now = L.currentDay(new Date());
  if (now === today) return false;
  if (day === today || day > now) day = now;
  month = null;
  today = now;
  // Rita om efter pågående händelse, så att den hinner sparas på rätt dag.
  queueMicrotask(() => route(false));
  return true;
}

addEventListener('hashchange', () => { route(); view.focus({ preventScroll: true }); });
document.addEventListener('visibilitychange', () => { if (!document.hidden) syncToday(); });
addEventListener('pageshow', syncToday);
setInterval(syncToday, 20000);
onExternalChange(() => { state = load(today); route(false); });

route();

// Be webbläsaren att inte rensa datan vid platsbrist.
navigator.storage?.persist?.();
if ('serviceWorker' in navigator && location.hostname !== 'localhost') {
  navigator.serviceWorker.register('sw.js').catch((error) => console.warn('Offline-läget kunde inte startas.', error));
}
