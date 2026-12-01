import { useEffect, useMemo, useRef, useState } from 'react';
import { places as countries } from '../data/outlines.js';
import { playable } from '../game/deck.js';
import { currentCountry } from '../game/session.js';
import { fmtClock, totalMs } from '../game/analytics.js';
import Question from './Question.jsx';

// Times one question. Stops while paused or once the answer is in, and starts again
// from zero on the next question. getMs() can be read at any moment.
function useStopwatch(resetKey, running) {
  const acc = useRef(0);
  const since = useRef(null);
  const key = useRef(resetKey);
  const [, repaint] = useState(0);
  useEffect(() => {
    if (key.current !== resetKey) { key.current = resetKey; acc.current = 0; }
    let id;
    if (running) {
      since.current = performance.now();
      id = setInterval(() => repaint((n) => n + 1), 250);
    }
    return () => {
      if (since.current !== null) { acc.current += performance.now() - since.current; since.current = null; }
      clearInterval(id);
    };
  }, [resetKey, running]);
  return () => acc.current + (since.current !== null ? performance.now() - since.current : 0);
}

export default function Play({ session: s, setSession, onQuit }) {
  const pool = useMemo(() => countries.filter((c) => playable(c, s.settings)), [s.settings]);
  const country = currentCountry(s);
  const total = s.deck.length;
  const answered = !!s.last;
  const [paused, setPaused] = useState(false);
  const getMs = useStopwatch(s.position, !paused && !answered);

  // Switching to another tab or app pauses the clock, so time away is not counted.
  useEffect(() => {
    const onHide = () => { if (document.hidden) setPaused(true); };
    document.addEventListener('visibilitychange', onHide);
    return () => document.removeEventListener('visibilitychange', onHide);
  }, []);

  // History already holds the finished questions; add the one in progress.
  const elapsed = totalMs(s.history) + (answered ? 0 : getMs());

  return (
    <main className="play">
      <header className="bar">
        <span className="progress-text">{s.position + 1} of {total}</span>
        <span className="stat">Score {s.score}</span>
        <span className="stat">Streak {s.streak}</span>
        <span className="stat timer" role="timer" aria-label="Time played">{fmtClock(elapsed)}</span>
        <button type="button" className="quiet small" aria-pressed={paused} disabled={answered}
          onClick={() => setPaused((p) => !p)}>{paused ? 'Resume' : 'Pause'}</button>
        <button type="button" className="quiet" onClick={onQuit}>End game</button>
        <div className="progress" aria-hidden="true"><i style={{ width: `${(s.position / total) * 100}%` }} /></div>
      </header>
      <div className={paused ? 'play-body paused' : 'play-body'}>
        <Question key={`${s.position}-${country.iso3}`} s={s} setSession={setSession} pool={pool}
          country={country} isLast={s.position === total - 1} getMs={getMs} />
        {paused && (
          <div className="pause-cover" role="status">
            <p>Paused</p>
            <button type="button" className="primary" autoFocus onClick={() => setPaused(false)}>Resume</button>
          </div>
        )}
      </div>
    </main>
  );
}
