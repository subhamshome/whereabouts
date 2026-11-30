import { buildIndex, checkAnswer, hintFor, suggest } from './matcher.js';
import { buildDeck } from './deck.js';

/**
 * Pure state machine: every function returns a new session object.
 * Scoring: 1 point per correct part (country / capital); 0.5 if a hint was used.
 */
export function createSession(allCountries, settings, rng = Math.random) {
  const deck = buildDeck(allCountries, settings, rng);
  return {
    settings,
    index: buildIndex(allCountries),
    deck,
    position: 0,
    score: 0,
    maxScore: 0,
    streak: 0,
    bestStreak: 0,
    hintUsed: false,
    missed: [],      // iso3 codes answered wrong or skipped
    history: [],     // one entry per answered question: { iso3, allCorrect, hinted }
    last: null,      // result of the last submitted answer
    finished: deck.length === 0,
  };
}

export const currentCountry = (s) => s.deck[s.position] ?? null;

export function fieldsToGuess(settings) {
  return settings.guess === 'both' ? ['country', 'capital'] : [settings.guess];
}

export function useHint(s) {
  return { ...s, hintUsed: true };
}

export function hints(s) {
  const c = currentCountry(s);
  return Object.fromEntries(fieldsToGuess(s.settings).map((f) => [f, hintFor(c, f)]));
}

// answers: { country?: string, capital?: string }
export function submit(s, answers) {
  const country = currentCountry(s);
  if (!country || s.last) return s;

  const parts = {};
  let points = 0;
  const fields = fieldsToGuess(s.settings);
  for (const f of fields) {
    parts[f] = checkAnswer(answers[f] ?? '', country, f, s.index);
    if (parts[f].correct) points += s.hintUsed ? 0.5 : 1;
  }
  const allCorrect = fields.every((f) => parts[f].correct);
  const streak = allCorrect ? s.streak + 1 : 0;

  return {
    ...s,
    score: s.score + points,
    maxScore: s.maxScore + fields.length,
    streak,
    bestStreak: Math.max(s.bestStreak, streak),
    missed: allCorrect ? s.missed : [...s.missed, country.iso3],
    history: [...s.history, { iso3: country.iso3, allCorrect, hinted: s.hintUsed }],
    last: { iso3: country.iso3, parts, allCorrect, points },
  };
}

export function skip(s) {
  const country = currentCountry(s);
  if (!country || s.last) return s;
  const fields = fieldsToGuess(s.settings);
  return {
    ...s,
    maxScore: s.maxScore + fields.length,
    streak: 0,
    missed: [...s.missed, country.iso3],
    history: [...s.history, { iso3: country.iso3, allCorrect: false, hinted: s.hintUsed, skipped: true }],
    last: { iso3: country.iso3, parts: {}, allCorrect: false, points: 0, skipped: true },
  };
}

// Adds the time taken (in ms, pauses excluded) to the answer just recorded.
export function stampTime(s, ms) {
  if (!s.last || !s.history.length) return s;
  const rounded = Math.round(ms);
  const history = s.history.slice();
  history[history.length - 1] = { ...history[history.length - 1], ms: rounded };
  return { ...s, history, last: { ...s.last, ms: rounded } };
}

export function next(s) {
  const position = s.position + 1;
  return { ...s, position, hintUsed: false, last: null, finished: position >= s.deck.length };
}

// New session containing only the countries missed last time.
export function reviewMissed(s, allCountries, rng = Math.random) {
  const ids = new Set(s.missed);
  const base = createSession(allCountries, s.settings, rng);
  const deck = base.deck.filter((c) => ids.has(c.iso3));
  return { ...base, deck, review: true, finished: deck.length === 0 };
}

// Near misses for the typed answers, per field: { country?: {iso3, label}, capital?: {...} }.
// Only for answers that are wrong, and never for a correct one.
export function suggestionsFor(s, answers) {
  const country = currentCountry(s);
  const out = {};
  for (const f of fieldsToGuess(s.settings)) {
    const typed = answers[f] ?? '';
    if (!typed.trim() || checkAnswer(typed, country, f, s.index).correct) continue;
    const hit = suggest(typed, f, s.index);
    if (hit) out[f] = hit;
  }
  return out;
}
