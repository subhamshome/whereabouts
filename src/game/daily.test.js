import { describe, it, expect } from 'vitest';
import countries from '../data/countries.json';
import { createDailySession, seededRng, dateKey, marksFor, shareText, DAILY_LENGTH } from './daily.js';
import { emptyStats, recordGame, recordDaily, dailyStreak, shiftDay, settingsKey } from './stats.js';
import { createSession, submit, skip, next, currentCountry } from './session.js';

describe('daily challenge', () => {
  it('gives the same ten places for the same day and a different set on another day', () => {
    const ids = (k) => createDailySession(countries, k).deck.map((c) => c.iso3);
    expect(ids('2026-11-30')).toHaveLength(DAILY_LENGTH);
    expect(ids('2026-11-30')).toEqual(ids('2026-11-30'));
    expect(ids('2026-12-01')).not.toEqual(ids('2026-11-30'));
  });
  it('only uses countries with an outline', () => {
    const d = createDailySession(countries, '2026-11-30');
    expect(d.deck.every((c) => c.category === 'country' && c.outline)).toBe(true);
    expect(d.daily).toBe('2026-11-30');
  });
  it('seeded numbers repeat', () => {
    const a = seededRng('x'); const b = seededRng('x');
    expect([a(), a(), a()]).toEqual([b(), b(), b()]);
  });
  it('formats the date and the share text', () => {
    expect(dateKey(new Date(2026, 10, 3))).toBe('2026-11-03');
    expect(shareText('2026-11-30', { score: 8, max: 10, marks: '🟩🟥' }, 'https://x.app'))
      .toBe('Whereabouts 2026-11-30  8/10\n🟩🟥\nhttps://x.app');
  });
});

describe('answer history and streaks', () => {
  const run = (s, steps) => {
    for (const step of steps) {
      if (step === 'ok') s = submit(s, { country: currentCountry(s).name });
      else if (step === 'hint') s = submit({ ...s, hintUsed: true }, { country: currentCountry(s).name });
      else s = skip(s);
      s = next(s);
    }
    return s;
  };
  it('records a mark for each answer', () => {
    const s = run(createDailySession(countries, '2026-11-30'), ['ok', 'hint', 'skip']);
    expect(marksFor(s.history)).toBe('🟩🟨🟥');
  });
  it('keeps the first daily result and counts days in a row', () => {
    let st = emptyStats();
    const fake = (score) => ({ score, maxScore: 10, history: [{ allCorrect: true, hinted: false }] });
    st = recordDaily(st, '2026-11-28', fake(5));
    st = recordDaily(st, '2026-11-29', fake(6));
    st = recordDaily(st, '2026-11-29', fake(9)); // second try is ignored
    expect(st.daily['2026-11-29'].score).toBe(6);
    expect(dailyStreak(st, '2026-11-30')).toBe(2); // today not played yet, still alive
    st = recordDaily(st, '2026-11-30', fake(7));
    expect(dailyStreak(st, '2026-11-30')).toBe(3);
    expect(dailyStreak(st, '2026-12-03')).toBe(0); // missed days break it
    expect(shiftDay('2026-12-01', -1)).toBe('2026-11-30');
  });
  it('flags a new best streak and a new best score, but not replays or the daily', () => {
    const base = { settings: { clue: 'outline', guess: 'country', input: 'type', regions: [], categories: ['country'] },
      score: 8, maxScore: 10, bestStreak: 5 };
    let st = emptyStats();
    let r = recordGame(st, base);
    expect(r.news.streak).toBe(true);
    expect(r.news.score).toBe(false); // first score has nothing to beat
    st = r.stats;
    r = recordGame(st, { ...base, score: 9, bestStreak: 5 });
    expect(r.news).toMatchObject({ streak: false, score: true, previous: 80 });
    expect(recordGame(st, { ...base, score: 10, review: true }).stats.bests).toEqual(st.bests);
    expect(recordGame(st, { ...base, score: 10, daily: '2026-11-30' }).stats.bests).toEqual(st.bests);
    expect(settingsKey({ ...base.settings, regions: ['Asia', 'Africa'] })).toBe(settingsKey({ ...base.settings, regions: ['Africa', 'Asia'] }));
  });
  it('marks a review session', () => {
    const s = createSession(countries, { clue: 'outline', guess: 'country', input: 'type', regions: ['Europe'], categories: ['country'] });
    expect(s.history).toEqual([]);
  });
});
