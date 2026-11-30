import { useState } from 'react';
import countries from './data/countries.json';
import { createSession, reviewMissed } from './game/session.js';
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
      Flags: <a href="https://github.com/lipis/flag-icons" target="_blank" rel="noreferrer">flag-icons</a> (MIT).
      Some outlines &copy; OpenStreetMap contributors.
    </footer>
  );
}

export default function App() {
  const [settings, setSettings] = useState(DEFAULTS);
  const [session, setSession] = useState(null);

  const start = () => {
    setSession(createSession(countries, settings));
  };

  let screen;
  if (!session) screen = <Setup settings={settings} onChange={setSettings} onStart={start} />;
  else if (session.finished) {
    screen = <Results session={session} onSettings={() => setSession(null)}
      onAgain={() => setSession(createSession(countries, session.settings))}
      onReview={() => setSession(reviewMissed(session, countries))} />;
  } else {
    screen = <Play session={session} setSession={setSession} onQuit={() => setSession({ ...session, finished: true })} />;
  }
  return <>{screen}<Credits /></>;
}
