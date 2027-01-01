// Alla vanor i Vane. Här, och bara här, läggs vanor till och ändras.
//
// id       Får aldrig ändras eller återanvändas, loggen är kopplad till det.
// kind     'min' = nå minst målet, 'max' = håll dig inom gränsen.
// period   'day' nollställs kl. 03, 'week' på måndag kl. 03.
// goals    Nytt mål: lägg till en rad sist med datumet det börjar gälla (en måndag för
//          veckovanor). Ändra inte gamla rader, då skrivs äldre rapporter om.
// unitOne  Enhetens form när antalet är 1, om den skiljer sig.
//
// En ny vana börjar räknas den dag appen öppnas med den första gången.
// Tas en vana bort härifrån ligger loggen kvar och kommer tillbaka om vanan gör det.

export const HABITS = [
  { id: 'vatten', name: 'Vatten', kind: 'min', period: 'day', unit: 'glas', goals: [{ from: '2026-12-31', value: 6 }] },
  { id: 'maltider', name: 'Måltider', kind: 'min', period: 'day', unit: 'måltider', unitOne: 'måltid', goals: [{ from: '2026-12-31', value: 5 }] },
  { id: 'stretchning', name: 'Stretchning', kind: 'min', period: 'day', unit: 'gånger', unitOne: 'gång', goals: [{ from: '2026-12-31', value: 1 }] },
  { id: 'gym', name: 'Gym', kind: 'min', period: 'week', unit: 'pass', goals: [{ from: '2026-12-28', value: 1 }] },
  { id: 'alkohol', name: 'Alkohol', kind: 'max', period: 'week', unit: 'glas', goals: [{ from: '2026-12-28', value: 2 }] },
  { id: 'bubbeldryck', name: 'Kolsyrad dryck', kind: 'max', period: 'week', unit: 'burkar', unitOne: 'burk', goals: [{ from: '2026-12-28', value: 2 }] },
  { id: 'fet-mat', name: 'Onyttig mat', kind: 'max', period: 'week', unit: 'måltider', unitOne: 'måltid', goals: [{ from: '2026-12-28', value: 2 }] },
];
