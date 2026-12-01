import { acceptedAnswers } from './matcher.js';

export const CLUES = ['outline', 'flag', 'both'];
export const GUESSES = ['country', 'capital', 'both'];
export const CATEGORIES = ['country', 'disputed', 'territory'];

/**
 * settings: { clue, guess, regions: string[] (empty = all),
 *             categories: ('country'|'disputed'|'territory')[] }
 * A country is playable only if it has the clue AND every answer asked for.
 */
// Names-only entries (before the outlines have loaded) carry a flag; full entries carry the shape itself.
const hasOutline = (c) => (c.outline !== undefined ? !!c.outline : !!c.hasOutline);

export function playable(country, settings) {
  const { clue, guess, regions = [], categories = CATEGORIES } = settings;
  if ((clue === 'outline' || clue === 'both') && !hasOutline(country)) return false;
  if ((clue === 'flag' || clue === 'both') && !country.flag) return false;
  if ((guess === 'capital' || guess === 'both') && country.capitals.length === 0) return false;
  if (regions.length && !regions.includes(country.region)) return false;
  if (!categories.includes(country.category)) return false;
  return true;
}

export function shuffle(items, rng = Math.random) {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function buildDeck(countries, settings, rng = Math.random) {
  return shuffle(countries.filter((c) => playable(c, settings)), rng);
}

// 4 options (the answer + 3 distractors), preferring the same region so
// choices are not trivially different.
export function choicesFor(country, pool, field, n = 4, rng = Math.random) {
  const label = (c) => acceptedAnswers(c, field)[0];
  const others = pool.filter((c) => c.iso3 !== country.iso3 && label(c));
  const sameRegion = shuffle(others.filter((c) => c.region === country.region), rng);
  const rest = shuffle(others.filter((c) => c.region !== country.region), rng);
  const distractors = [...sameRegion, ...rest].slice(0, n - 1).map(label);
  return shuffle([label(country), ...distractors], rng);
}
