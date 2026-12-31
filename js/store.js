// All data ligger i webbläsarens localStorage. Inget lämnar enheten.
import { newState, parseState } from './logic.js';

const KEY = 'vane:v1';

export function load(today) {
  const text = localStorage.getItem(KEY);
  if (!text) {
    const state = newState(today);
    save(state);
    return state;
  }
  try {
    return parseState(JSON.parse(text));
  } catch (error) {
    // Skriv aldrig över oläsbar data utan att spara undan den.
    localStorage.setItem(`${KEY}:trasig`, text);
    console.error('Vane kunde inte läsa sparad data. En kopia finns i localStorage.', error);
    const state = newState(today);
    save(state);
    return state;
  }
}

export function save(state) {
  localStorage.setItem(KEY, JSON.stringify(state));
}

export function onExternalChange(fn) {
  addEventListener('storage', (e) => { if (e.key === KEY) fn(); });
}
