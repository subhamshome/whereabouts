import { describe, it, expect } from 'vitest';
import { loadCountries } from '../data/outlines.js';
import { fmtTime, fmtClock, summarize, totalMs } from './analytics.js';
import { createSession, submit, skip, stampTime, currentCountry, next } from './session.js';
import { emptyStats, recordGame } from './stats.js';
import { shareText } from './daily.js';

const countries = await loadCountries();

const by = Object.fromEntries(countries.map((c) => [c.iso3, c]));

describe('time formats', () => {
  it('shows tenths under a minute and minutes beyond', () => {
    expect(fmtTime(4200)).toBe('4.2s');
    expect(fmtTime(65000)).toBe('1:05');
    expect(fmtClock(7000)).toBe('0:07');
    expect(fmtClock(750000)).toBe('12:30');
  });
});

describe('summarize', () => {
  const h = [
    { iso3: 'FRA', allCorrect: true, hinted: false, ms: 2000 },
    { iso3: 'DEU', allCorrect: false, hinted: false, ms: 9000 },
    { iso3: 'JPN', allCorrect: true, hinted: true, ms: 4000 },
    { iso3: 'BRA', allCorrect: false, hinted: false, skipped: true, ms: 1000 },
  ];
  const a = summarize(h, by);
  it('totals time and averages only answered questions', () => {
    expect(a.totalMs).toBe(16000);
    expect(a.avgMs).toBe(5000); // skip left out
    expect(a.avgRightMs).toBe(3000);
    expect(a.avgWrongMs).toBe(9000);
  });
  it('finds fastest and slowest, and counts hints and skips', () => {
    expect(a.fastest.iso3).toBe('FRA');
    expect(a.slowest.iso3).toBe('DEU');
    expect(a.hints).toBe(1);
    expect(a.skipped).toBe(1);
  });
  it('groups by region', () => {
    const eu = a.byRegion.find((r) => r.region === 'Europe');
    expect(eu).toMatchObject({ count: 2, correct: 1 });
    expect(eu.avgMs).toBe(5500);
  });
  it('copes with no timing at all', () => {
    const b = summarize([{ iso3: 'FRA', allCorrect: true, hinted: false }], by);
    expect(b.avgMs).toBeNull();
    expect(b.fastest).toBeNull();
  });
});

describe('timing a session', () => {
  it('stamps the time onto the answer just given, and not onto later ones', () => {
    let s = createSession(countries, { clue: 'outline', guess: 'country', input: 'type', regions: ['Europe'], categories: ['country'] });
    s = stampTime(submit(s, { country: currentCountry(s).name }), 3456);
    expect(s.history[0].ms).toBe(3456);
    expect(s.last.ms).toBe(3456);
    s = next(s);
    s = stampTime(skip(s), 1000);
    expect(s.history[1]).toMatchObject({ ms: 1000, skipped: true });
    expect(totalMs(s.history)).toBe(4456);
  });
  it('ignores a stamp when nothing was answered', () => {
    const s = createSession(countries, { clue: 'outline', guess: 'country', input: 'type', regions: ['Europe'], categories: ['country'] });
    expect(stampTime(s, 500)).toBe(s);
  });
  it('adds to lifetime totals', () => {
    const history = [
      { iso3: 'FRA', allCorrect: true, ms: 2000 }, { iso3: 'DEU', allCorrect: false, ms: 4000 },
      { iso3: 'ITA', allCorrect: false, skipped: true, ms: 9000 },
    ];
    const r = recordGame(emptyStats(), { settings: {}, history, bestStreak: 1, score: 1, maxScore: 3, review: true });
    expect(r.stats.life).toEqual({ answered: 2, correct: 1, ms: 6000 });
  });
  it('puts the time in the share text', () => {
    expect(shareText('2026-11-30', { score: 8, max: 10, marks: '🟩', ms: 72000 })).toBe('Whereabouts 2026-11-30  8/10 in 1:12\n🟩');
  });
});
