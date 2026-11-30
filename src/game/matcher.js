import { normalize, levenshtein, allowedTypos, editDistance, suggestionLimit } from './normalize.js';

// Everything that counts as a correct answer for one field of one country.
export function acceptedAnswers(country, field) {
  if (field === 'country') return [country.name, ...country.altNames];
  return [...country.capitals, ...country.altCapitals];
}

// Maps normalized answer -> set of iso3 codes it is correct for, per field.
// Used to stop a typo from matching the wrong country ("Dominican" vs Dominica).
export function buildIndex(countries) {
  const index = { country: new Map(), capital: new Map(), suggest: { country: [], capital: [] } };
  for (const c of countries) {
    for (const field of ['country', 'capital']) {
      for (const a of acceptedAnswers(c, field)) {
        const key = normalize(a);
        if (!key) continue;
        if (!index[field].has(key)) index[field].set(key, new Set());
        index[field].get(key).add(c.iso3);

        // Spellings we may suggest, and the name to show for each one.
        const isPrimaryCapital = field === 'capital' && c.capitals.includes(a);
        const label = field === 'country' ? c.name : isPrimaryCapital ? a : c.capitals[0];
        index.suggest[field].push({ key, iso3: c.iso3, label });
        if (field === 'country') {
          // First word of a longer name, so "Cocos" can find "Cocos (Keeling) Islands".
          const first = normalize(a.replace(/\(.*?\)/g, '').trim().split(/[\s,\-]+/)[0]);
          if (first.length >= 4 && first !== key) index.suggest.country.push({ key: first, iso3: c.iso3, label });
        }
      }
    }
  }
  return index;
}

/**
 * Check a typed answer.
 * Returns { correct, close } - `close` means correct after forgiving a typo.
 */
export function checkAnswer(input, country, field, index) {
  const key = normalize(input);
  if (!key) return { correct: false, close: false };

  const owners = index[field].get(key);
  if (owners) {
    // Exact hit on a known answer: right only if it belongs to this country.
    return { correct: owners.has(country.iso3), close: false };
  }

  for (const a of acceptedAnswers(country, field)) {
    const target = normalize(a);
    // A prefix is not a typo: "Dominican" is not Dominica, "Guinea" not Guinea-Bissau.
    const isPrefix = target.startsWith(key) || key.startsWith(target);
    if (target && !isPrefix && levenshtein(key, target) <= allowedTypos(target.length)) {
      return { correct: true, close: true };
    }
  }
  return { correct: false, close: false };
}

// First-letter style hint, e.g. "T_____" for Tirana.
export function hintFor(country, field) {
  const answer = acceptedAnswers(country, field)[0] ?? '';
  return answer
    .split(' ')
    .map((w) => w[0] + '_'.repeat(Math.max(w.length - 1, 0)))
    .join(' ');
}

/**
 * A near miss for a wrong answer: { iso3, label } or null.
 * Looks at every country's names, not just the right one, so it never gives the
 * answer away. Stays quiet when the text is already a real name (even for another
 * country) and when two countries are equally close.
 */
export function suggest(input, field, index) {
  const key = normalize(input);
  if (key.length < 3 || index[field].has(key)) return null;

  let best = Infinity;
  let hits = [];
  for (const cand of index.suggest[field]) {
    const d = editDistance(key, cand.key);
    if (d > best || d > suggestionLimit(cand.key.length)) continue;
    if (d < best) { best = d; hits = []; }
    hits.push(cand);
  }
  if (hits.length === 0 || new Set(hits.map((h) => h.iso3)).size !== 1) return null;
  return { iso3: hits[0].iso3, label: hits[0].label };
}
