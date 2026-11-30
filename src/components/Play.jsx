import { useMemo } from 'react';
import countries from '../data/countries.json';
import { playable } from '../game/deck.js';
import { currentCountry } from '../game/session.js';
import Question from './Question.jsx';

export default function Play({ session: s, setSession, onQuit }) {
  const pool = useMemo(() => countries.filter((c) => playable(c, s.settings)), [s.settings]);
  const country = currentCountry(s);
  const total = s.deck.length;

  return (
    <main className="play">
      <header className="bar">
        <span className="progress-text">{s.position + 1} of {total}</span>
        <span className="stat">Score {s.score}</span>
        <span className="stat">Streak {s.streak}</span>
        <button type="button" className="quiet" onClick={onQuit}>End game</button>
        <div className="progress" aria-hidden="true"><i style={{ width: `${(s.position / total) * 100}%` }} /></div>
      </header>
      <Question key={`${s.position}-${country.iso3}`} s={s} setSession={setSession} pool={pool}
        country={country} isLast={s.position === total - 1} />
    </main>
  );
}
