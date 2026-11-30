import countries from '../data/countries.json';
import { dateKey, marksFor } from '../game/daily.js';
import { dailyStreak, dayEntries } from '../game/stats.js';
import { summarize, fmtClock, fmtTime } from '../game/analytics.js';
import ShareButton from './ShareButton.jsx';

const byIso3 = Object.fromEntries(countries.map((c) => [c.iso3, c]));

function Stat({ label, value, sub }) {
  return (
    <div className="tile">
      <dt>{label}</dt>
      <dd>{value}{sub && <span className="tile-sub">{sub}</span>}</dd>
    </div>
  );
}

// How the game went: speed, what was slow, how each part of the world did.
function Analytics({ history }) {
  const a = summarize(history, byIso3);
  const timed = a.totalMs > 0;
  const longest = Math.max(1, ...history.map((h) => h.ms ?? 0));
  const nameOf = (h) => byIso3[h.iso3]?.name ?? h.iso3;
  return (
    <section className="analytics" aria-labelledby="an-h">
      <h2 id="an-h">How it went</h2>
      <dl className="tiles">
        {timed && <Stat label="Total time" value={fmtClock(a.totalMs)} />}
        {a.avgMs !== null && <Stat label="Average per question" value={fmtTime(a.avgMs)} />}
        {a.fastest && <Stat label="Fastest" value={fmtTime(a.fastest.ms)} sub={nameOf(a.fastest)} />}
        {a.slowest && a.slowest !== a.fastest && <Stat label="Slowest" value={fmtTime(a.slowest.ms)} sub={nameOf(a.slowest)} />}
        {a.avgRightMs !== null && a.avgWrongMs !== null && (
          <Stat label="Right vs missed" value={`${fmtTime(a.avgRightMs)} vs ${fmtTime(a.avgWrongMs)}`} sub="average time" />
        )}
        <Stat label="Hints used" value={a.hints} />
        <Stat label="Skipped" value={a.skipped} />
      </dl>

      {timed && history.length > 1 && (
        <>
          <h3>Time per question</h3>
          <ol className="timebars" aria-label="Time per question">
            {history.map((h, i) => (
              <li key={i} title={`${nameOf(h)}: ${fmtTime(h.ms ?? 0)}`}
                className={h.skipped ? 'skip' : h.allCorrect ? 'right' : 'wrong'}>
                <i style={{ height: `${Math.max(4, ((h.ms ?? 0) / longest) * 100)}%` }} />
              </li>
            ))}
          </ol>
          <p className="note">Green right, red missed, grey skipped. Taller means slower.</p>
        </>
      )}

      {a.byRegion.length > 1 && (
        <>
          <h3>By region</h3>
          <table className="regions">
            <thead><tr><th scope="col">Region</th><th scope="col">Right</th><th scope="col">Average time</th></tr></thead>
            <tbody>
              {a.byRegion.map((r) => (
                <tr key={r.region}>
                  <th scope="row">{r.region === 'Antarctic' ? 'Antarctica' : r.region}</th>
                  <td>{r.correct} of {r.count}</td>
                  <td>{r.avgMs ? fmtTime(r.avgMs) : 'none'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
    </section>
  );
}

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

      {answered && s.history.length > 0 && <Analytics history={s.history} />}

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
