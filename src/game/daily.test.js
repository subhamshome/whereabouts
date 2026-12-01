import { describe, it, expect } from 'vitest';
import { loadCountries } from '../data/outlines.js';
import { createDailySession, seededRng, dateKey, marksFor, shareText, dailyShareText, DAILY_LENGTH } from './daily.js';
import { emptyStats, recordGame, recordDaily, dailyStreak, dayEntries, shiftDay, settingsKey } from './stats.js';
import { createSession, submit, skip, next, currentCountry } from './session.js';

const countries = await loadCountries();

describe('daily challenge', () => {
  it('gives the same ten places for the same day and a different set on another day', () => {
    const ids = (k) => createDailySession(countries, k).deck.map((c) => c.iso3);
    expect(ids('2026-11-30')).toHaveLength(DAILY_LENGTH);
    expect(ids('2026-11-30')).toEqual(ids('2026-11-30'));
    expect(ids('2026-12-01')).not.toEqual(ids('2026-11-30'));
  });
  it('has separate sets for each clue, each with the right settings', () => {
    const f = createDailySession(countries, '2026-11-30', 'flag');
    const b = createDailySession(countries, '2026-11-30', 'both');
    const o = createDailySession(countries, '2026-11-30', 'outline');
    expect(f.settings.clue).toBe('flag');
    expect(b.settings.clue).toBe('both');
    expect(f.dailyMode).toBe('flag');
    expect(f.deck).toHaveLength(DAILY_LENGTH);
    expect(b.deck.every((c) => c.outline && c.flag)).toBe(true);
    const ids = (s) => s.deck.map((c) => c.iso3);
    expect(ids(f)).not.toEqual(ids(o));
    expect(ids(createDailySession(countries, '2026-11-30', 'flag'))).toEqual(ids(f));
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
    expect(dateKey(new Date(Date.UTC(2026, 10, 3, 23, 30)))).toBe('2026-11-03');
    expect(shareText('2026-11-30', { score: 8, max: 10, marks: '🟩🟥' }, 'https://x.app'))
      .toBe('Whereabouts 2026-11-30  8/10\n🟩🟥\nhttps://x.app');
    expect(shareText('2026-11-30', { mode: 'flag', score: 8, max: 10, marks: '🟩' }))
      .toBe('Whereabouts 2026-11-30 (Flag)  8/10\n🟩');
  });
});

describe('daily share text', () => {
  it('lists all three modes and leaves unplayed ones blank', () => {
    const done = { outline: { score: 8, max: 10, marks: '🟩🟥', ms: 72000 }, both: { score: 5, max: 10, marks: '🟨' } };
    expect(dailyShareText('2026-11-30', done, 'https://x.app')).toBe(
      'Whereabouts 2026-11-30\n\nOutline  8/10 in 1:12\n🟩🟥\n\nFlag\n\nOutline and flag  5/10\n🟨\n\nhttps://x.app');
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
    const fake = (score) => ({ score, maxScore: 10, deck: [1], history: [{ allCorrect: true, hinted: false }] });
    st = recordDaily(st, '2026-11-28', fake(5));
    st = recordDaily(st, '2026-11-29', fake(6));
    st = recordDaily(st, '2026-11-29', fake(9)); // second try is ignored
    expect(dayEntries(st, '2026-11-29').outline.score).toBe(6);
    st = recordDaily(st, '2026-11-29', { ...fake(4), dailyMode: 'flag' }); // another clue is its own result
    expect(dayEntries(st, '2026-11-29').flag.score).toBe(4);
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

describe('daily is recorded when it starts', () => {
  it('counts a started daily as played and keeps progress, then replaces it with the full result', () => {
    const s = createDailySession(countries, '2026-11-30', 'outline');
    let st = recordDaily(emptyStats(), '2026-11-30', s);
    expect(dayEntries(st, '2026-11-30').outline).toMatchObject({ partial: true, score: 0, max: 10, marks: '⬛'.repeat(10) });
    const done = { ...s, history: s.deck.map(() => ({ allCorrect: true, ms: 1000 })), score: 10, maxScore: 10, finished: true };
    st = recordDaily(st, '2026-11-30', done);
    expect(dayEntries(st, '2026-11-30').outline.partial).toBeUndefined();
    expect(dayEntries(st, '2026-11-30').outline.score).toBe(10);
    expect(recordDaily(st, '2026-11-30', s)).toBe(st); // a finished day is never overwritten
  });
});
