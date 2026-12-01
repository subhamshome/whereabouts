import { describe, it, expect } from 'vitest';
import { loadCountries } from '../data/outlines.js';
import { normalize } from './normalize.js';
import { buildIndex, checkAnswer, hintFor } from './matcher.js';
import { buildDeck, choicesFor, playable } from './deck.js';
import { createSession, currentCountry, submit, skip, next, useHint, reviewMissed } from './session.js';

const countries = await loadCountries();
const by = (iso3) => countries.find((c) => c.iso3 === iso3);
const index = buildIndex(countries);
const ok = (input, iso3, field = 'country') => checkAnswer(input, by(iso3), field, index);

describe('normalize', () => {
  it('ignores case, accents, punctuation, spaces', () => {
    expect(normalize("  Côte d'Ivoire ")).toBe(normalize('cote divoire'));
    expect(normalize('Guinea-Bissau')).toBe(normalize('guinea bissau'));
    expect(normalize('St. Lucia')).toBe(normalize('Saint Lucia'));
    expect(normalize('The Gambia')).toBe(normalize('Gambia'));
  });
});

describe('checkAnswer', () => {
  it('accepts names, aliases and capitals', () => {
    expect(ok('germany', 'DEU').correct).toBe(true);
    expect(ok('Ivory Coast', 'CIV').correct).toBe(true);
    expect(ok('USA', 'USA').correct).toBe(true);
    expect(ok('Czech Republic', 'CZE').correct).toBe(true);
    expect(ok('Kiev', 'UKR', 'capital').correct).toBe(true);
    expect(ok('Cape Town', 'ZAF', 'capital').correct).toBe(true);
    expect(ok('Washington DC', 'USA', 'capital').correct).toBe(true);
  });
  it('forgives typos in long names, flags them as close', () => {
    const r = ok('Kazakstan', 'KAZ');
    expect(r).toEqual({ correct: true, close: true });
    expect(ok('Budapesht', 'HUN', 'capital').correct).toBe(true);
  });
  it('is strict on short names', () => {
    expect(ok('Mali', 'MLI').correct).toBe(true);
    expect(ok('Mali', 'MWI').correct).toBe(false);
    expect(ok('Chas', 'TCD').correct).toBe(false);
    expect(ok('Oman', 'IRN').correct).toBe(false);
  });
  it('never lets a typo match a different country', () => {
    expect(ok('Dominican', 'DMA').correct).toBe(false);
    expect(ok('Niger', 'NGA').correct).toBe(false);
    expect(ok('Guinea', 'GNB').correct).toBe(false);
    expect(ok('Sudan', 'SSD').correct).toBe(false);
  });
  it('rejects empty and wrong answers', () => {
    expect(ok('', 'FRA').correct).toBe(false);
    expect(ok('Spain', 'FRA').correct).toBe(false);
    expect(ok('Paris', 'FRA').correct).toBe(false); // capital typed in country field
  });
  it('builds hints', () => {
    expect(hintFor(by('HUN'), 'capital')).toBe('B_______');
  });
});

describe('deck', () => {
  const s = (o) => ({ clue: 'outline', guess: 'country', regions: [], categories: ['country', 'disputed', 'territory'], ...o });
  it('skips countries lacking the clue or answer', () => {
    const noOutline = { ...by('BVT'), outline: null };
    expect(playable(noOutline, s({}))).toBe(false);
    expect(playable(noOutline, s({ clue: 'flag' }))).toBe(true);
    expect(playable(by('ATA'), s({ clue: 'flag', guess: 'capital' }))).toBe(false); // no capital
  });
  it('clue "both" needs an outline and a flag', () => {
    expect(playable(by('FRA'), s({ clue: 'both' }))).toBe(true);
    expect(playable({ ...by('FRA'), outline: null }, s({ clue: 'both' }))).toBe(false);
    expect(playable({ ...by('FRA'), flag: null }, s({ clue: 'both' }))).toBe(false);
  });
  it('filters by region and territories', () => {
    const eu = buildDeck(countries, s({ regions: ['Europe'] }));
    expect(eu.every((c) => c.region === 'Europe')).toBe(true);
    const only = buildDeck(countries, s({ categories: ['country'] }));
    expect(only.every((c) => c.category === 'country')).toBe(true);
    expect(only.length).toBeLessThan(buildDeck(countries, s({})).length);
    const disputed = buildDeck(countries, s({ clue: 'flag', categories: ['disputed'] })).map((c) => c.name).sort();
    expect(disputed).toEqual(['Kosovo', 'Palestine', 'Taiwan', 'Western Sahara']);
  });
  it('makes unique 4-option choices including the answer', () => {
    const pool = buildDeck(countries, s({ clue: 'flag' }));
    const c = choicesFor(by('FRA'), pool, 'country');
    expect(c).toHaveLength(4);
    expect(new Set(c).size).toBe(4);
    expect(c).toContain('France');
  });
});

describe('session', () => {
  const settings = { clue: 'flag', guess: 'both', regions: ['Europe'], categories: ['country'] };
  const seeded = () => { let x = 1; return () => ((x = (x * 16807) % 2147483647) / 2147483647); };

  it('scores, tracks streaks and missed countries', () => {
    let st = createSession(countries, settings, seeded());
    const first = currentCountry(st);
    st = submit(st, { country: first.name, capital: first.capitals[0] });
    expect(st.score).toBe(2);
    expect(st.streak).toBe(1);
    st = next(st);
    st = submit(st, { country: 'zzz', capital: currentCountry(st).capitals[0] });
    expect(st.score).toBe(3);
    expect(st.streak).toBe(0);
    expect(st.bestStreak).toBe(1);
    expect(st.missed).toHaveLength(1);
  });
  it('halves points when a hint was used and ignores double submit', () => {
    let st = createSession(countries, { ...settings, guess: 'country' }, seeded());
    st = useHint(st);
    const name = currentCountry(st).name;
    st = submit(st, { country: name });
    expect(st.score).toBe(0.5);
    expect(submit(st, { country: name }).score).toBe(0.5);
  });
  it('skip counts as missed, and review replays only misses', () => {
    let st = createSession(countries, { ...settings, guess: 'country' }, seeded());
    const skipped = currentCountry(st).iso3;
    st = skip(st);
    expect(st.missed).toEqual([skipped]);
    st = next(st);
    const rv = reviewMissed(st, countries, seeded());
    expect(rv.deck.map((c) => c.iso3)).toEqual([skipped]);
    expect(rv.score).toBe(0);
  });
  it('finishes after the last country', () => {
    let st = createSession(countries, { ...settings, guess: 'country' }, seeded());
    const n = st.deck.length;
    for (let i = 0; i < n; i++) st = next(skip(st));
    expect(st.finished).toBe(true);
  });
});

import { promptFor } from './prompt.js';
describe('prompt', () => {
  const all = ['country', 'disputed', 'territory'];
  it('words the question for what is guessed', () => {
    expect(promptFor({ guess: 'country', categories: ['country'] })).toBe('Which country is this?');
    expect(promptFor({ guess: 'capital', categories: ['territory'] })).toBe('What is the capital of this territory?');
    expect(promptFor({ guess: 'both', categories: all })).toBe('Name this country or territory and its capital.');
    expect(promptFor({ guess: 'country', categories: ['disputed'] })).toBe('Which place is this?');
  });
});

describe('countries with several capitals', () => {
  it('accepts and lists every real capital', () => {
    for (const [iso3, names] of [['BOL', ['Sucre', 'La Paz']], ['NLD', ['Amsterdam', 'The Hague']],
      ['ZAF', ['Pretoria', 'Cape Town', 'Bloemfontein']], ['CIV', ['Yamoussoukro', 'Abidjan']]]) {
      expect(by(iso3).capitals).toEqual(names);
      for (const n of names) expect(ok(n, iso3, 'capital').correct, `${iso3} ${n}`).toBe(true);
    }
  });
  it('does not accept one country\'s capital for another', () => {
    expect(ok('La Paz', 'CHL', 'capital').correct).toBe(false);
    expect(ok('Sucre', 'ECU', 'capital').correct).toBe(false);
  });
  it('has no duplicate between shown and accepted-only capitals', () => {
    for (const c of countries) {
      expect(c.altCapitals.filter((a) => c.capitals.includes(a)), c.name).toEqual([]);
    }
  });
});

import { suggest } from './matcher.js';
import { suggestionsFor } from './session.js';
import { editDistance } from './normalize.js';


describe('did you mean', () => {
  const sug = (typed, field = 'country') => suggest(typed, field, index)?.label ?? null;

  it('finds the case that started it: cicis -> Cocos', () => {
    expect(sug('cicis')).toBe('Cocos (Keeling) Islands');
  });
  it('finds typos in short and long names, capitals too', () => {
    expect(sug('Spian')).toBe('Spain');
    expect(sug('Frnace')).toBe('France');            // swapped letters count as one edit
    expect(sug('Pariss', 'capital')).toBe('Paris');
    expect(sug('Londin', 'capital')).toBe('London');
    expect(sug('Kazakhstn')).toBe('Kazakhstan');
  });
  it('suggests the main name even when the typo is near an alias', () => {
    expect(sug('Cote divore')).toBe('Ivory Coast');
    expect(sug('Czech Repuplic')).toBe('Czechia');
  });
  it('uses the first word of a long name', () => {
    expect(sug('Dominican')).toBe('Dominican Republic');
    expect(sug('Cokos')).toBe('Cocos (Keeling) Islands');
  });
  it('says nothing for a real name, even one that is wrong, or for junk', () => {
    expect(sug('Guinea')).toBeNull();                // a real country (and a prefix of another)
    expect(sug('Mali')).toBeNull();
    expect(sug('xyzxyz')).toBeNull();
    expect(sug('')).toBeNull();
    expect(sug('ab')).toBeNull();
  });
  it('says nothing when two countries are equally close', () => {
    expect(sug('saint')).toBeNull();
    expect(sug('republic')).toBeNull();
  });
  it('shows a capital for a capital, and never the wrong field', () => {
    expect(sug('Budapesht', 'capital')).toBe('Budapest');
    expect(sug('Budapesht', 'country')).toBeNull();
  });
  it('counts a swap as one edit but a plain change as one too', () => {
    expect(editDistance('france', 'frnace')).toBe(1);
    expect(editDistance('cicis', 'cocos')).toBe(2);
  });

  describe('in a session', () => {
    const base = { clue: 'flag', guess: 'country', input: 'type', regions: [], categories: ['country', 'disputed', 'territory'] };
    const at = (iso3, settings = base) => {
      const s = createSession(countries, settings);
      return { ...s, deck: [by(iso3)], position: 0 };
    };
    it('suggests for a near miss on the right country', () => {
      expect(suggestionsFor(at('CCK'), { country: 'cicis' }).country.label).toBe('Cocos (Keeling) Islands');
    });
    it('does not give the answer away: a near miss of another country suggests that one', () => {
      const out = suggestionsFor(at('FRA'), { country: 'Spian' });
      expect(out.country.label).toBe('Spain');
      expect(out.country.iso3).not.toBe('FRA');
    });
    it('never suggests for a correct or auto-accepted answer', () => {
      expect(suggestionsFor(at('FRA'), { country: 'france' })).toEqual({});
      expect(suggestionsFor(at('KAZ'), { country: 'Kazakstan' })).toEqual({});   // already forgiven
    });
    it('ignores empty answers and works per field in both mode', () => {
      const both = at('HUN', { ...base, guess: 'both' });
      expect(suggestionsFor(both, { country: '', capital: 'Budapesht' })).toEqual({});   // forgiven already
      // "Hunagry" is a swap: one edit for suggestions, but beyond automatic forgiveness.
      const out = suggestionsFor(both, { country: 'Hunagry', capital: 'Budapast' });
      expect(out.country.label).toBe('Hungary');
      expect(out.capital).toBeUndefined();                                               // Budapast is forgiven
    });
  });
});

describe('nicknames', () => {
  it('accepts TNT for Trinidad and Tobago, in any case and with a trailing space', () => {
    expect(ok('TNT', 'TTO').correct).toBe(true);
    expect(ok('tnt ', 'TTO').correct).toBe(true);
  });
});
