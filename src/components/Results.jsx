import countries from '../data/countries.json';
import { dateKey, marksFor } from '../game/daily.js';
import { dailyStreak, dayEntries } from '../game/stats.js';
import ShareButton from './ShareButton.jsx';

export default function Results({ session: s, stats, news, onReview, onAgain, onSettings }) {
  const missed = s.missed.map((id) => countries.find((c) => c.iso3 === id));
  const answered = s.maxScore > 0;
  const pct = answered ? Math.round((s.score / s.maxScore) * 100) : 0;
  const isDaily = !!s.daily && s.history.length === s.deck.length;
  const entry = isDaily ? dayEntries(stats, s.daily)[s.dailyMode] : null;

  return (
    <main className="results">
      <h1>{answered ? `${s.score} of ${s.maxScore}` : 'No answers yet'}</h1>
      <p className="lede">
        {answered ? `${pct}% correct. Best streak: ${s.bestStreak}.` : 'You ended the game before answering.'}
      </p>

      {isDaily && (
        <p className="daily-line"><span className="marks">{marksFor(s.history)}</span></p>
      )}
      {isDaily && <p className="note">Daily streak: {dailyStreak(stats, dateKey())} {dailyStreak(stats, dateKey()) === 1 ? 'day' : 'days'}.</p>}
      {news?.streak && <p className="badge">New best streak: {s.bestStreak} in a row</p>}
      {news?.score && <p className="badge">New personal best: {pct}% (was {news.previous}%)</p>}

      {missed.length > 0 && (
        <section aria-labelledby="missed-h">
          <h2 id="missed-h">To revisit ({missed.length})</h2>
          <ul className="missed">
            {missed.map((c) => (
              <li key={c.iso3}>
                {c.flag && <img src={`${import.meta.env.BASE_URL}${c.flag}`} alt="" />}
                <span className="m-name">{c.name}</span>
                <span className="m-cap">{c.capitals.join(' / ')}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="actions">
        {entry && <ShareButton day={s.daily} entry={entry} />}
        {missed.length > 0 && <button className={entry ? 'quiet' : 'primary'} onClick={onReview}>Replay {missed.length} missed</button>}
        {!s.daily && <button className={missed.length ? 'quiet' : 'primary'} onClick={onAgain}>Play again</button>}
        <button className="quiet" onClick={onSettings}>Home</button>
      </div>
    </main>
  );
}
