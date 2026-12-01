// @vitest-environment jsdom
import { describe, it, expect, afterEach } from 'vitest';
import { useState } from 'react';
import { render, screen, cleanup } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { loadCountries } from './data/outlines.js';
import Question from './components/Question.jsx';
import { createSession } from './game/session.js';

const countries = await loadCountries();

afterEach(cleanup);
const by = (iso3) => countries.find((c) => c.iso3 === iso3);
const base = { clue: 'flag', guess: 'country', input: 'type', regions: [], categories: ['country', 'disputed', 'territory'] };

// One question about a chosen country, so the typed answer is predictable.
function Harness({ iso3, settings = base }) {
  const [s, setS] = useState(() => ({ ...createSession(countries, settings), deck: [by(iso3)], position: 0 }));
  return (
    <>
      <Question s={s} setSession={setS} pool={countries} country={by(iso3)} isLast />
      <output data-testid="score">{s.score}</output>
    </>
  );
}
const status = () => document.querySelector('p.verdict')?.textContent ?? '';
const offerBtn = () => document.querySelector('.suggest-btn');

describe('did you mean, on screen', () => {
  it('cicis -> offers Cocos before marking anything, and clicking fixes the spelling', async () => {
    const user = userEvent.setup();
    render(<Harness iso3="CCK" />);
    const box = screen.getByLabelText('Country');
    await user.type(box, 'cicis{Enter}');
    expect(status()).toBe('');                                        // nothing is marked yet
    expect(offerBtn().textContent).toBe('Cocos (Keeling) Islands');
    expect(box.value).toBe('cicis');                                  // clicking has not happened
    await user.click(offerBtn());
    expect(box.value).toBe('Cocos (Keeling) Islands');                // spelling changed
    expect(document.activeElement).toBe(box);                         // ready to press Check
    expect(offerBtn()).toBeNull();
    expect(status()).toBe('');                                        // still not submitted
    await user.keyboard('{Enter}');
    expect(status()).toMatch(/^Correct/);
    expect(screen.getByTestId('score').textContent).toBe('1');        // no penalty
  });

  it('checking the same typo again locks it in as wrong: no nagging twice', async () => {
    const user = userEvent.setup();
    render(<Harness iso3="CCK" />);
    await user.type(screen.getByLabelText('Country'), 'cicis{Enter}');
    expect(offerBtn()).toBeTruthy();
    await user.keyboard('{Enter}');
    expect(status()).toMatch(/^Not quite/);
    expect(screen.getByTestId('score').textContent).toBe('0');
  });

  it('editing the text clears the offer and a new near miss gets its own', async () => {
    const user = userEvent.setup();
    render(<Harness iso3="CCK" />);
    const box = screen.getByLabelText('Country');
    await user.type(box, 'cicis{Enter}');
    expect(offerBtn()).toBeTruthy();
    await user.type(box, 'x');                                        // edit -> offer disappears
    expect(offerBtn()).toBeNull();
    await user.clear(box);
    await user.type(box, 'cocas{Enter}');                             // a different typo is helped too
    expect(offerBtn().textContent).toBe('Cocos (Keeling) Islands');
  });

  it('a far-off answer is marked wrong straight away', async () => {
    const user = userEvent.setup();
    render(<Harness iso3="CCK" />);
    await user.type(screen.getByLabelText('Country'), 'zzzzzz{Enter}');
    expect(status()).toMatch(/^Not quite/);
    expect(offerBtn()).toBeNull();
  });

  it('never gives the answer away: a near miss of ANOTHER country suggests that country', async () => {
    const user = userEvent.setup();
    render(<Harness iso3="FRA" />);
    await user.type(screen.getByLabelText('Country'), 'Spian{Enter}');
    expect(offerBtn().textContent).toBe('Spain');
    await user.click(offerBtn());
    await user.keyboard('{Enter}');
    expect(status()).toMatch(/^Not quite/);                           // Spain is still wrong for France
  });

  it('an already-forgiven typo is simply correct, no question asked', async () => {
    const user = userEvent.setup();
    render(<Harness iso3="KAZ" />);
    await user.type(screen.getByLabelText('Country'), 'Kazakstan{Enter}');
    expect(offerBtn()).toBeNull();
    expect(status()).toMatch(/^Correct/);
  });

  it('both mode: suggestions for each field, fixed one at a time', async () => {
    const user = userEvent.setup();
    render(<Harness iso3="HUN" settings={{ ...base, guess: 'both' }} />);
    await user.type(screen.getByLabelText('Country'), 'Hunagry');
    await user.type(screen.getByLabelText('Capital'), 'Budapsht{Enter}');
    expect(status()).toBe('');
    const labels = [...document.querySelectorAll('.suggest-btn')].map((b) => b.textContent);
    expect(labels).toEqual(['Hungary', 'Budapest']);
    await user.click(document.querySelectorAll('.suggest-btn')[0]);
    expect(screen.getByLabelText('Country').value).toBe('Hungary');
    expect(document.querySelectorAll('.suggest-btn')).toHaveLength(1); // the other is still offered
    await user.click(offerBtn());
    await user.keyboard('{Enter}');
    expect(status()).toMatch(/^Correct/);
    expect(screen.getByTestId('score').textContent).toBe('2');
  });

  it('capital mode suggests capitals', async () => {
    const user = userEvent.setup();
    render(<Harness iso3="FRA" settings={{ ...base, guess: 'capital' }} />);
    await user.type(screen.getByLabelText('Capital'), 'Pariss{Enter}');
    expect(offerBtn().textContent).toBe('Paris');
  });

  it('choosing mode has no typing, so no suggestions', () => {
    render(<Harness iso3="FRA" settings={{ ...base, input: 'choice' }} />);
    expect(document.querySelector('.suggest')).toBeNull();
  });

  it('the suggestion is announced politely to screen readers', async () => {
    const user = userEvent.setup();
    render(<Harness iso3="CCK" />);
    expect(document.querySelector('.suggest[aria-live="polite"]')).toBeTruthy();
    await user.type(screen.getByLabelText('Country'), 'cicis{Enter}');
    expect(document.querySelector('.suggest[aria-live="polite"]').textContent).toMatch(/Did you mean/);
  });
});
