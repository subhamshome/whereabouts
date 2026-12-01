import { useEffect, useState } from 'react';
import { places, loadCountries, loadedCountries } from './data/outlines.js';
import { createSession, reviewMissed } from './game/session.js';
import { createDailySession, dateKey } from './game/daily.js';
import { loadStats, freshStats, isStatsEvent, saveStats, recordGame, recordDaily, dayEntries } from './game/stats.js';
import { loadSettings, saveSettings } from './game/settings.js';
import Setup from './components/Setup.jsx';
import Play from './components/Play.jsx';
import Results from './components/Results.jsx';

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
  const [settings, setSettings] = useState(loadSettings);
  const [session, setSession] = useState(null);
  const [stats, setStats] = useState(loadStats);
  const [news, setNews] = useState(null); // what was new about the game that just ended
  // Names are in the page at once; the outlines arrive a moment later. Games start once they have.
  const [countries, setCountries] = useState(() => loadedCountries() ?? places);
  const loading = countries === places;

  useEffect(() => {
    let live = true;
    loadCountries().then((all) => { if (live) setCountries(all); });
    return () => { live = false; };
  }, []);

  // The home-page choices are remembered between visits.
  const changeSettings = (next) => { setSettings(next); saveSettings(next); };

  // Another tab may have saved since this one loaded; pick that up when it happens.
  useEffect(() => {
    const onStorage = (e) => { if (isStatsEvent(e)) setStats((cur) => freshStats(cur)); };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  // Every session change goes through here, so a game is counted exactly once, when it ends.
  // Each save starts from what is in storage now, so two tabs never overwrite each other's results.
  const update = (next) => {
    if (next?.finished && session && !session.finished) {
      const done = recordGame(freshStats(stats), next);
      let st = done.stats;
      if (next.daily) st = recordDaily(st, next.daily, next);
      saveStats(st);
      setStats(st);
      setNews(done.news);
    } else if (next?.daily && !next.finished) {
      // A daily counts as played the moment it starts, and progress is kept as you answer.
      const base = freshStats(stats);
      const st = recordDaily(base, next.daily, next);
      if (st !== base) saveStats(st);
      setStats(st);
    }
    setSession(next);
  };

  const start = () => { if (!loading) update(createSession(countries, settings)); };
  const startDaily = (mode) => {
    if (loading) return;
    const key = dateKey();
    const now = freshStats(stats); // a daily started in another tab counts here too
    if (dayEntries(now, key)[mode]) { setStats(now); return; } // already played (or started) today
    setStats(now);
    update(createDailySession(countries, key, mode));
  };

  let screen;
  if (!session) {
    screen = <Setup settings={settings} onChange={changeSettings} onStart={start}
      stats={stats} onDaily={startDaily} loading={loading} />;
  } else if (session.finished) {
    screen = <Results session={session} stats={stats} news={news} onSettings={() => update(null)}
      onAgain={() => update(createSession(countries, session.settings))}
      onReview={() => update(reviewMissed(session, countries))} />;
  } else {
    screen = <Play session={session} setSession={update} onQuit={() => update({ ...session, finished: true })} />;
  }
  return <>{screen}<Credits /></>;
}
