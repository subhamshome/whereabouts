import { marksFor } from './daily.js';

const KEY = 'whereabouts:stats:v1';

export const emptyStats = () => ({ bestStreak: 0, bests: {}, daily: {} });

// Saved in this browser only. Private windows or blocked storage just mean nothing is remembered.
export function loadStats() {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY));
    if (raw && typeof raw === 'object') return { ...emptyStats(), ...raw };
  } catch { /* fall through */ }
  return emptyStats();
}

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
  const out = { ...stats, bests: { ...stats.bests } };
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

export function recordDaily(stats, key, s) {
  if (stats.daily[key]) return stats; // the first result of the day stands
  return {
    ...stats,
    daily: { ...stats.daily, [key]: { score: s.score, max: s.maxScore, marks: marksFor(s.history) } },
  };
}

export function shiftDay(key, days) {
  const d = new Date(`${key}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

// Days in a row with a daily result. Today not played yet does not break a streak that is still alive.
export function dailyStreak(stats, today) {
  let day = stats.daily[today] ? today : shiftDay(today, -1);
  let n = 0;
  while (stats.daily[day]) { n++; day = shiftDay(day, -1); }
  return n;
}
