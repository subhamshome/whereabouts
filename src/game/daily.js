import { createSession } from './session.js';
import { fmtClock } from './analytics.js';

export const DAILY_LENGTH = 10;
// Everyone gets the same settings, so a score can be compared between friends.
export const DAILY_SETTINGS = {
  clue: 'outline', guess: 'country', input: 'type', regions: [], categories: ['country'],
};

// The UTC calendar day, e.g. "2026-11-30". Everyone gets the same set at the same moment,
// wherever they are; the new set arrives at 00:00 UTC.
export const dateKey = (d = new Date()) => d.toISOString().slice(0, 10);

// Small seeded random generator: the same text always gives the same sequence.
export function seededRng(text) {
  let h = 2166136261;
  for (const ch of text) { h ^= ch.codePointAt(0); h = Math.imul(h, 16777619); }
  let a = h >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// One daily set per kind of clue; each has its own places, result and share text.
export const DAILY_MODES = [['outline', 'Outline'], ['flag', 'Flag'], ['both', 'Outline and flag']];
export const modeLabel = (mode) => DAILY_MODES.find(([m]) => m === mode)?.[1] ?? 'Outline';

export function createDailySession(countries, key, mode = 'outline') {
  // Outline keeps its original seed, so the day's outline set did not change.
  const seed = mode === 'outline' ? `whereabouts:${key}` : `whereabouts:${key}:${mode}`;
  const s = createSession(countries, { ...DAILY_SETTINGS, clue: mode }, seededRng(seed));
  const deck = s.deck.slice(0, DAILY_LENGTH);
  return { ...s, deck, daily: key, dailyMode: mode, finished: deck.length === 0 };
}

// One square per question: green right, yellow right with a hint, red missed.
export const marksFor = (history, total = history.length) =>
  history.map((h) => (!h.allCorrect ? '🟥' : h.hinted ? '🟨' : '🟩')).join('') + '⬛'.repeat(Math.max(0, total - history.length));

export const shareText = (key, entry, url = '') =>
  `Whereabouts ${key}${entry.mode && entry.mode !== 'outline' ? ` (${modeLabel(entry.mode)})` : ''}  ${entry.score}/${entry.max}${entry.ms ? ` in ${fmtClock(entry.ms)}` : ''}\n${entry.marks}${url ? `\n${url}` : ''}`;

// One message for the whole day: every daily mode in order, with the ones not played left blank.
export const dailyShareText = (key, done, url = '') =>
  [`Whereabouts ${key}`,
    ...DAILY_MODES.map(([mode, label]) => {
      const e = done[mode];
      return e ? `${label}  ${e.score}/${e.max}${e.ms ? ` in ${fmtClock(e.ms)}` : ''}\n${e.marks}` : label;
    }),
    ...(url ? [url] : [])].join('\n\n');
