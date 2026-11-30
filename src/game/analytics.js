// Time formats and the numbers behind the results page. All pure, so they are easy to test.

// 4.2s under a minute, 1:05 beyond.
export function fmtTime(ms) {
  const s = Math.max(0, ms) / 1000;
  if (s < 60) return `${s.toFixed(1)}s`;
  return fmtClock(ms);
}

// Always minutes and seconds: 0:07, 12:30.
export function fmtClock(ms) {
  const total = Math.round(Math.max(0, ms) / 1000);
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}

const sum = (xs) => xs.reduce((a, b) => a + b, 0);
const mean = (xs) => (xs.length ? sum(xs) / xs.length : null);

export const totalMs = (history) => sum(history.map((h) => h.ms ?? 0));

/**
 * history: [{ iso3, allCorrect, hinted, skipped?, ms? }]; byIso3: iso3 -> country.
 * Speed figures ignore skipped questions (a skip is not an answer).
 */
export function summarize(history, byIso3) {
  const answered = history.filter((h) => !h.skipped);
  const right = answered.filter((h) => h.allCorrect);
  const wrong = answered.filter((h) => !h.allCorrect);
  const timed = answered.filter((h) => (h.ms ?? 0) > 0);
  const fastest = timed.length ? timed.reduce((a, b) => (b.ms < a.ms ? b : a)) : null;
  const slowest = timed.length ? timed.reduce((a, b) => (b.ms > a.ms ? b : a)) : null;

  const groups = new Map();
  for (const h of history) {
    const region = byIso3[h.iso3]?.region || 'Other';
    if (!groups.has(region)) groups.set(region, []);
    groups.get(region).push(h);
  }
  const byRegion = [...groups.entries()].map(([region, hs]) => ({
    region,
    count: hs.length,
    correct: hs.filter((h) => h.allCorrect).length,
    avgMs: mean(hs.filter((h) => !h.skipped).map((h) => h.ms ?? 0)),
  })).sort((a, b) => b.count - a.count || a.region.localeCompare(b.region));

  return {
    questions: history.length,
    totalMs: totalMs(history),
    avgMs: mean(timed.map((h) => h.ms)),
    avgRightMs: mean(right.map((h) => h.ms ?? 0).filter((m) => m > 0)),
    avgWrongMs: mean(wrong.map((h) => h.ms ?? 0).filter((m) => m > 0)),
    fastest, slowest,
    hints: history.filter((h) => h.hinted).length,
    skipped: history.filter((h) => h.skipped).length,
    byRegion,
  };
}
