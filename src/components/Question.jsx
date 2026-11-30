import { useEffect, useMemo, useRef, useState } from 'react';
import Outline from './Outline.jsx';
import Locator from './Locator.jsx';
import { choicesFor } from '../game/deck.js';
import { promptFor } from '../game/prompt.js';
import { normalize } from '../game/normalize.js';
import { acceptedAnswers } from '../game/matcher.js';
import { submit, skip, next, stampTime, useHint as applyHint, hints, fieldsToGuess, suggestionsFor } from '../game/session.js';
import { fmtTime } from '../game/analytics.js';

const LABEL = { country: 'Country', capital: 'Capital' };
const correctText = (country, field) =>
  (field === 'country' ? [country.name] : country.capitals).join(' / ');

export default function Question({ s, setSession, pool, country, isLast, getMs = () => 0 }) {
  const { clue, input } = s.settings;
  const fields = fieldsToGuess(s.settings);
  const [answers, setAnswers] = useState({});
  const [showMap, setShowMap] = useState(false); // location globe, hidden for each new question
  const [offer, setOffer] = useState({}); // "Did you mean" suggestions currently on screen, per field
  const asked = useRef(new Set());       // typed answers we have already offered help for
  const choices = useMemo(
    () => (input === 'choice' ? Object.fromEntries(fields.map((f) => [f, choicesFor(country, pool, f)])) : {}),
    [], // eslint-disable-line react-hooks/exhaustive-deps -- fixed per mounted question
  );
  const last = s.last;
  const flagSrc = `${import.meta.env.BASE_URL}${country.flag}`;
  const nextRef = useRef(null);
  const firstRef = useRef(null);

  useEffect(() => { firstRef.current?.focus(); }, []);
  useEffect(() => { if (last) nextRef.current?.focus(); }, [last]);

  // Record the answer together with how long it took (pauses not counted).
  const record = (session) => setSession(stampTime(session, getMs()));

  const clearOffer = (field) => setOffer((o) => Object.fromEntries(Object.entries(o).filter(([f]) => f !== field)));

  const onSubmit = (e) => {
    e.preventDefault();
    if (last) {
      setSession(next(s));
      return;
    }
    if (input === 'type') {
      // A near miss pauses once: show "Did you mean ...?" instead of marking it wrong.
      // Checking the same text again goes ahead, so nobody is nagged twice.
      const found = suggestionsFor(s, answers);
      const keyOf = (f) => `${f}:${normalize(answers[f])}`;
      const fresh = Object.keys(found).filter((f) => !asked.current.has(keyOf(f)));
      if (fresh.length) {
        fresh.forEach((f) => asked.current.add(keyOf(f)));
        setOffer(found);
        return;
      }
    }
    record(submit(s, answers));
  };

  // Clicking a suggestion fixes the spelling; the player still presses Check.
  const accept = (field) => {
    setAnswers((a) => ({ ...a, [field]: offer[field].label }));
    clearOffer(field);
    document.getElementById(`in-${field}`)?.focus();
  };

  const pick = (field, value) => {
    const a = { ...answers, [field]: value };
    setAnswers(a);
    if (fields.every((f) => a[f])) record(submit(s, a));
  };

  const hintText = s.hintUsed ? hints(s) : null;

  return (
    <form className="question" onSubmit={onSubmit}>
      <div className="visual" key={country.iso3}>
        <div className="stage">
          {clue === 'flag' ? (
            <img className="flag" src={flagSrc} alt="Flag to identify" />
          ) : (
            <Outline geometry={country.outline} albersUsa={country.iso3 === 'USA'} />
          )}
        </div>
        {clue === 'both' && <img className="flag-below" src={flagSrc} alt="Flag to identify" />}
        {showMap && country.outline && <Locator geometry={country.outline} />}
      </div>

      <div className="answer">
        <h2 className="prompt">{promptFor(s.settings)}</h2>
        {fields.map((f, i) => {
          const part = last?.parts[f];
          const state = !last ? '' : part?.correct ? 'good' : 'bad';
          return (
            <div key={f} className={`field ${state}`}>
              <label htmlFor={`in-${f}`} id={`lbl-${f}`}>{LABEL[f]}</label>
              {input === 'type' ? (
                <input id={`in-${f}`} ref={i === 0 ? firstRef : null} value={answers[f] ?? ''} readOnly={!!last}
                  onChange={(e) => { setAnswers({ ...answers, [f]: e.target.value }); clearOffer(f); }}
                  autoComplete="off" autoCapitalize="off" autoCorrect="off" spellCheck={false} maxLength={60}
                  placeholder={hintText ? hintText[f] : ''} />
              ) : (
                <div className="options" role="group" aria-labelledby={`lbl-${f}`}>
                  {choices[f].map((opt, j) => {
                    const isRight = !!last && acceptedAnswers(country, f).includes(opt) && opt === acceptedAnswers(country, f)[0];
                    const isPicked = answers[f] === opt;
                    const cls = last ? (isRight ? 'option right' : isPicked ? 'option wrong' : 'option')
                      : isPicked ? 'option picked' : 'option';
                    return (
                      <button type="button" key={opt} ref={i === 0 && j === 0 ? firstRef : null}
                        className={cls} disabled={!!last} aria-pressed={isPicked}
                        onClick={() => pick(f, opt)}>{opt}</button>
                    );
                  })}
                </div>
              )}
              {input === 'type' && (
                <div className="suggest" aria-live="polite">
                  {!last && offer[f] && (
                    <p>
                      Did you mean{' '}
                      <button type="button" className="suggest-btn" onClick={() => accept(f)}>{offer[f].label}</button>?
                    </p>
                  )}
                </div>
              )}
              {last && !last.skipped && part?.correct && part.close && (
                <p className="note">Counted as correct. Spelled “{correctText(country, f)}”.</p>
              )}
              {last && !part?.correct && input === 'type' && (
                <p className="reveal">{correctText(country, f)}</p>
              )}
            </div>
          );
        })}

        {last && (
          <p className={`verdict ${last.allCorrect ? 'good' : 'bad'}`} role="status">
            {last.allCorrect ? 'Correct' : last.skipped ? 'Skipped' : 'Not quite'}
            <span className="whole"> {country.name}{country.capitals.length ? `, ${country.capitals.join(' / ')}` : ''}</span>
            {last.ms > 0 && <span className="took"> {fmtTime(last.ms)}</span>}
          </p>
        )}

        <div className="actions">
          {last ? (
            <button type="submit" className="primary" ref={nextRef}>{isLast ? 'See results' : 'Next'}</button>
          ) : (
            <>
              {input === 'type' && <button type="submit" className="primary">Check</button>}
              {input === 'type' && !s.hintUsed && (
                <button type="button" className="quiet" onClick={() => setSession(applyHint(s))}>Hint (half points)</button>
              )}
              <button type="button" className="quiet" onClick={() => record(skip(s))}>Skip</button>
            </>
          )}
          {country.outline && (
            <button type="button" className="quiet" aria-pressed={showMap} onClick={() => setShowMap((v) => !v)}>
              {showMap ? 'Hide location' : 'Show location'}
            </button>
          )}
        </div>
      </div>
    </form>
  );
}
