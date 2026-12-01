import { marksFor } from './daily.js';
import { totalMs } from './analytics.js';

const KEY = 'whereabouts:stats:v1';

export const emptyStats = () => ({ bestStreak: 0, bests: {}, daily: {}, life: { answered: 0, correct: 0, ms: 0 } });

// Saved in this browser only. Private windows or blocked storage just mean nothing is remembered.
export function loadStats() {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY));
    if (raw && typeof raw === 'object') return { ...emptyStats(), ...raw };
  } catch { /* fall through */ }
  return emptyStats();
}

// The stats as they are in storage right now, for when another tab may have saved since this one
// loaded. If storage is empty or blocked, the copy held in memory is kept instead.
export function freshStats(current) {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY));
    if (raw && typeof raw === 'object') return { ...emptyStats(), ...raw };
  } catch { /* fall through */ }
  return current;
}

// True when a `storage` event means the saved stats changed (or all storage was cleared).
export const isStatsEvent = (e) => e.key === null || e.key === KEY;

export function saveStats(stats) {
  try { localStorage.setItem(KEY, JSON.stringify(stats)); } catch { /* ignore */ }
}

// Same settings (ignoring the order of regions or categories) share one personal best.
export const settingsKey = (st) =>
  [st.clue, st.guess, st.input, [...(st.regions ?? [])].sort().join('+') || 'world',
    [...(st.categories ?? [])].sort().join('+')].join('|');

/**
 * Called once when a game ends. Returns the new stats and what is worth celebrating:
 * { streak: bool, score: bool, previous: number|undefined }.
 */
export function recordGame(stats, s) {
  const life = stats.life ?? emptyStats().life;
  const history = s.history ?? [];
  const out = {
    ...stats, bests: { ...stats.bests },
    life: {
      answered: life.answered + history.filter((h) => !h.skipped).length,
      correct: life.correct + history.filter((h) => h.allCorrect).length,
      ms: life.ms + totalMs(history.filter((h) => !h.skipped)),
    },
  };
  const news = { streak: false, score: false, previous: undefined };

  if (s.bestStreak > stats.bestStreak) {
    out.bestStreak = s.bestStreak;
    news.streak = s.bestStreak >= 3;
  }
  // Personal bests only for real full games: not the daily, not a replay of misses, not a handful of questions.
  if (!s.daily && !s.review && s.maxScore >= 10) {
    const pct = Math.round((s.score / s.maxScore) * 100);
    const key = settingsKey(s.settings);
    const prev = stats.bests[key];
    news.previous = prev;
    news.score = prev !== undefined && pct > prev;
    if (prev === undefined || pct > prev) out.bests[key] = pct;
  }
  return { stats: out, news };
}

// A day holds one result per clue: { outline?, flag?, both? }. Older saves held a single outline result.
export function dayEntries(stats, key) {
  const d = stats.daily[key];
  if (!d) return {};
  return 'score' in d ? { outline: { ...d, mode: 'outline' } } : d;
}

// Saved when a daily starts and after every answer, so quitting or refreshing counts as played:
// the day's set cannot be replayed with the answers already seen. A finished result is never replaced.
export function recordDaily(stats, key, s) {
  const mode = s.dailyMode ?? 'outline';
  const day = dayEntries(stats, key);
  if (day[mode] && !day[mode].partial) return stats; // the first complete result of the day stands
  const partial = s.history.length < s.deck.length;
  const entry = {
    mode, score: s.score, max: partial ? s.deck.length : s.maxScore,
    marks: marksFor(s.history, s.deck.length), ms: totalMs(s.history), ...(partial && { partial: true }),
  };
  return { ...stats, daily: { ...stats.daily, [key]: { ...day, [mode]: entry } } };
}

export function shiftDay(key, days) {
  const d = new Date(`${key}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

// Days in a row with any daily result. Today not played yet does not break a streak that is still alive.
export function dailyStreak(stats, today) {
  const played = (k) => Object.keys(dayEntries(stats, k)).length > 0;
  let day = played(today) ? today : shiftDay(today, -1);
  let n = 0;
  while (played(day)) { n++; day = shiftDay(day, -1); }
  return n;
}
