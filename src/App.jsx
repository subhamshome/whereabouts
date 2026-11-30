import { useState } from 'react';
import countries from './data/countries.json';
import { createSession, reviewMissed } from './game/session.js';
import { createDailySession, dateKey } from './game/daily.js';
import { loadStats, saveStats, recordGame, recordDaily, dayEntries } from './game/stats.js';
import Setup from './components/Setup.jsx';
import Play from './components/Play.jsx';
import Results from './components/Results.jsx';

// Every visit starts from these. Choices carry over while the page stays open (Home,
// Play again) but are not saved, so a refresh resets them.
const DEFAULTS = {
  clue: 'outline', guess: 'country', input: 'type', regions: [],
  categories: ['country'],
};

function Credits() {
  return (
    <footer className="credits">
      Map data: Eurostat GISCO (&copy; EuroGeographics), geoBoundaries and Natural Earth.
      Names and capitals: <a href="https://github.com/mledoze/countries" target="_blank" rel="noreferrer">mledoze/countries</a> (ODbL).
      Flags: <a href="https://github.com/hampusborgos/country-flags" target="_blank" rel="noreferrer">country-flags</a> (Wikimedia Commons, public domain).
      Some outlines &copy; OpenStreetMap contributors.
    </footer>
  );
}

export default function App() {
  const [settings, setSettings] = useState(DEFAULTS);
  const [session, setSession] = useState(null);
  const [stats, setStats] = useState(loadStats);
  const [news, setNews] = useState(null); // what was new about the game that just ended

  // Every session change goes through here, so a game is counted exactly once, when it ends.
  const update = (next) => {
    if (next?.finished && session && !session.finished) {
      const done = recordGame(stats, next);
      let st = done.stats;
      if (next.daily) st = recordDaily(st, next.daily, next);
      saveStats(st);
      setStats(st);
      setNews(done.news);
    } else if (next?.daily && !next.finished) {
      // A daily counts as played the moment it starts, and progress is kept as you answer.
      const st = recordDaily(stats, next.daily, next);
      if (st !== stats) { saveStats(st); setStats(st); }
    }
    setSession(next);
  };

  const start = () => update(createSession(countries, settings));
  const startDaily = (mode) => {
    const key = dateKey();
    if (dayEntries(stats, key)[mode]) return; // already played (or started) today
    update(createDailySession(countries, key, mode));
  };

  let screen;
  if (!session) {
    screen = <Setup settings={settings} onChange={setSettings} onStart={start}
      stats={stats} onDaily={startDaily} />;
  } else if (session.finished) {
    screen = <Results session={session} stats={stats} news={news} onSettings={() => update(null)}
      onAgain={() => update(createSession(countries, session.settings))}
      onReview={() => update(reviewMissed(session, countries))} />;
  } else {
    screen = <Play session={session} setSession={update} onQuit={() => update({ ...session, finished: true })} />;
  }
  return <>{screen}<Credits /></>;
}
