import countries from '../data/countries.json';

export default function Results({ session: s, onReview, onAgain, onSettings }) {
  const missed = s.missed.map((id) => countries.find((c) => c.iso3 === id));
  const answered = s.maxScore > 0;
  const pct = answered ? Math.round((s.score / s.maxScore) * 100) : 0;

  return (
    <main className="results">
      <h1>{answered ? `${s.score} of ${s.maxScore}` : 'No answers yet'}</h1>
      <p className="lede">
        {answered ? `${pct}% correct. Best streak: ${s.bestStreak}.` : 'You ended the game before answering.'}
      </p>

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
        {missed.length > 0 && <button className="primary" onClick={onReview}>Replay {missed.length} missed</button>}
        <button className={missed.length ? 'quiet' : 'primary'} onClick={onAgain}>Play again</button>
        <button className="quiet" onClick={onSettings}>Home</button>
      </div>
    </main>
  );
}
