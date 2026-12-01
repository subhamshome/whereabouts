import { useMemo } from 'react';
import { places as countries } from '../data/outlines.js';
import { playable } from '../game/deck.js';
import { DAILY_MODES, dateKey, dailyShareText } from '../game/daily.js';
import { dailyStreak, dayEntries } from '../game/stats.js';
import { fmtClock, fmtTime } from '../game/analytics.js';
import ShareButton from './ShareButton.jsx';

const CATEGORY_LABELS = [
  ['country', 'Countries'],
  ['disputed', 'Disputed or partly recognised'],
  ['territory', 'Territories and regions'],
];
const categoryCount = (c) => countries.filter((x) => x.category === c).length;

// [value in the data, label on the chip]. The filter matches the data's own region name.
const REGIONS = [
  ['Africa', 'Africa'], ['Americas', 'Americas'], ['Asia', 'Asia'], ['Europe', 'Europe'],
  ['Oceania', 'Oceania'], ['Antarctic', 'Antarctica'],
];

function Choice({ legend, value, options, onChange }) {
  return (
    <fieldset className="choice">
      <legend>{legend}</legend>
      <div className="segments">
        {options.map(([v, label]) => (
          <label key={v} className={value === v ? 'segment on' : 'segment'}>
            <input type="radio" name={legend} checked={value === v} onChange={() => onChange(v)} />
            {label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function DailyCard({ stats, onDaily, loading }) {
  const today = dateKey();
  const done = dayEntries(stats, today);
  const streak = dailyStreak(stats, today);
  return (
    <section className="daily" aria-labelledby="daily-h">
      <h2 id="daily-h">Daily challenge</h2>
      <p className="daily-line">Ten countries a day, the same for everyone. New sets at 00:00 UTC. Pick what you see.</p>
      <ul className="daily-modes">
        {DAILY_MODES.map(([mode, label]) => {
          const entry = done[mode];
          return (
            <li key={mode}>
              <span className="dm-name">{label}</span>
              {entry ? (
                <>
                  <span className="dm-result"><strong>{entry.score} of {entry.max}</strong>{entry.ms ? ` in ${fmtClock(entry.ms)}` : ''} <span className="marks">{entry.marks}</span>{entry.partial && <em className="note"> (unfinished)</em>}</span>
                  <ShareButton day={today} entry={entry} className="quiet small" />
                </>
              ) : (
                <button type="button" className="primary small" disabled={loading} onClick={() => onDaily(mode)}
                  aria-label={`Play today’s ${label} challenge`}>Play</button>
              )}
            </li>
          );
        })}
      </ul>
      {Object.keys(done).length > 0 && (
        <ShareButton text={dailyShareText(today, done, window.location.origin)} label="Share all results" className="quiet small" />
      )}
      <p className="note">{streak > 0
        ? `Daily streak: ${streak} ${streak === 1 ? 'day' : 'days'}.${Object.keys(done).length ? ' Come back tomorrow for new sets.' : ' Play today to keep it.'}`
        : 'Play any daily to start a streak.'}</p>
    </section>
  );
}

export default function Setup({ settings, onChange, onStart, stats, onDaily, loading = false }) {
  const set = (patch) => onChange({ ...settings, ...patch });
  const ready = useMemo(() => countries.filter((c) => playable(c, settings)).length, [settings]);
  // No region picked means the whole world, so "World" is on exactly when the list is empty.
  const toggleRegion = (r) =>
    set({ regions: settings.regions.includes(r) ? settings.regions.filter((x) => x !== r) : [...settings.regions, r] });

  return (
    <main className="setup">
      <h1>Whereabouts</h1>
      <p className="lede">Name the country or its capital from a shape or a flag.</p>
      {stats.bestStreak > 0 && <p className="best">Best streak: {stats.bestStreak} in a row</p>}
      {stats.life?.answered > 0 && (
        <p className="lifetime">
          {stats.life.answered} answered, {Math.round((stats.life.correct / stats.life.answered) * 100)}% right
          {stats.life.ms > 0 ? `, ${fmtTime(stats.life.ms / stats.life.answered)} on average` : ''}.
        </p>
      )}

      <DailyCard stats={stats} onDaily={onDaily} loading={loading} />
      <h2 className="free-h">Free play</h2>

      <Choice legend="Clue" value={settings.clue} onChange={(clue) => set({ clue })}
        options={[['outline', 'Outline'], ['flag', 'Flag'], ['both', 'Both']]} />
      <Choice legend="Identify" value={settings.guess} onChange={(guess) => set({ guess })}
        options={[['country', 'Country'], ['capital', 'Capital'], ['both', 'Both']]} />
      <Choice legend="Answer format" value={settings.input} onChange={(input) => set({ input })}
        options={[['type', 'Type'], ['choice', 'Multiple choice']]} />

      <fieldset className="choice">
        <legend>Where</legend>
        <div className="chips">
          <button type="button" aria-pressed={settings.regions.length === 0}
            className={settings.regions.length === 0 ? 'chip on' : 'chip'} onClick={() => set({ regions: [] })}>
            World
          </button>
          <span className="chip-sep" aria-hidden="true">|</span>
          {REGIONS.map(([r, label]) => (
            <button type="button" key={r} aria-pressed={settings.regions.includes(r)}
              className={settings.regions.includes(r) ? 'chip on' : 'chip'} onClick={() => toggleRegion(r)}>
              {label}
            </button>
          ))}
        </div>
      </fieldset>

      <fieldset className="choice">
        <legend>Include</legend>
        {CATEGORY_LABELS.map(([c, label]) => (
          <label key={c} className="check">
            <input type="checkbox" checked={settings.categories.includes(c)}
              onChange={(e) => set({ categories: e.target.checked
                ? [...settings.categories, c] : settings.categories.filter((x) => x !== c) })} />
            {label} <span className="note">({categoryCount(c)})</span>
          </label>
        ))}
      </fieldset>

      <div className="start-row">
        <button className="primary" disabled={ready === 0 || loading} onClick={onStart}>Start</button>
        <span className="count">{ready === 0 ? 'Nothing matches these settings.' : loading ? 'Loading maps…' : `${ready} places ready`}</span>
      </div>
    </main>
  );
}
