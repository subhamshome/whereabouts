import { useState } from 'react';
import { shareText } from '../game/daily.js';

// Opens the phone's share sheet where there is one, otherwise copies the text.
export default function ShareButton({ day, entry, className = 'primary' }) {
  const [done, setDone] = useState('');
  const share = async () => {
    const text = shareText(day, entry, window.location.origin);
    try {
      if (navigator.share) { await navigator.share({ text }); return; }
    } catch (e) {
      if (e?.name === 'AbortError') return; // closed the share sheet
    }
    try {
      await navigator.clipboard.writeText(text);
      setDone('Copied. Paste it to your friends.');
    } catch {
      setDone(text);
    }
  };
  return (
    <>
      <button type="button" className={className} onClick={share}>Share result</button>
      {done && <p className="note share-note" role="status">{done}</p>}
    </>
  );
}
