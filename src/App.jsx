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

export default function App() {
  const [settings, setSettings] = useState(DEFAULTS);
  const [session, setSession] = useState(null);

  const start = () => {
    setSession(createSession(countries, settings));
  };

  if (!session) return <Setup settings={settings} onChange={setSettings} onStart={start} />;
  if (session.finished) {
    return <Results session={session} onSettings={() => setSession(null)}
      onAgain={() => setSession(createSession(countries, session.settings))}
      onReview={() => setSession(reviewMissed(session, countries))} />;
  }
  return <Play session={session} setSession={setSession} onQuit={() => setSession({ ...session, finished: true })} />;
}
