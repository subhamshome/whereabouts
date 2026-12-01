import { CLUES, GUESSES, CATEGORIES } from './deck.js';

const KEY = 'whereabouts:settings:v1';
const INPUTS = ['type', 'choice'];
const REGION_NAMES = ['Africa', 'Americas', 'Asia', 'Europe', 'Oceania', 'Antarctic'];

export const DEFAULT_SETTINGS = {
  clue: 'outline', guess: 'country', input: 'type', regions: [],
  categories: ['country'],
};

const pick = (value, allowed, fallback) => (allowed.includes(value) ? value : fallback);
const pickList = (value, allowed, fallback) =>
  Array.isArray(value) ? allowed.filter((x) => value.includes(x)) : fallback;

// Whatever is stored is checked field by field, so an old, edited or damaged save can never
// put the home page into a state it cannot show. Anything unusable falls back to the default.
export function cleanSettings(raw) {
  const r = raw && typeof raw === 'object' ? raw : {};
  const d = DEFAULT_SETTINGS;
  return {
    clue: pick(r.clue, CLUES, d.clue),
    guess: pick(r.guess, GUESSES, d.guess),
    input: pick(r.input, INPUTS, d.input),
    regions: pickList(r.regions, REGION_NAMES, d.regions),
    categories: pickList(r.categories, CATEGORIES, d.categories),
  };
}

// Saved in this browser only, like the stats. Blocked storage just means nothing is remembered.
export function loadSettings() {
  try { return cleanSettings(JSON.parse(localStorage.getItem(KEY))); } catch { return cleanSettings(null); }
}

export function saveSettings(settings) {
  try { localStorage.setItem(KEY, JSON.stringify(settings)); } catch { /* ignore */ }
}
