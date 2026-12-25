import React, { useEffect, useState } from 'react';

type Summary = { innings: number; team: string; highlights: string[] };

export function InningsSummary({ completed }: { completed: number }) {
  const [summary, setSummary] = useState<Summary | null>(null);
  useEffect(() => {
    if (!completed) { setSummary(null); return; }
    let active = true;
    fetch('/api/matches/demo/summary').then(r => r.json()).then(data => {
      if (active) setSummary(data.summary);
    }).catch(() => {});
    return () => { active = false; };
  }, [completed]);
  if (!summary) return null;
  return <section className="feed chatPanel" aria-label="Innings summary">
    <div className="eyebrow muted">INNINGS {summary.innings}</div>
    <h2>{summary.team} summary</h2>
    <ul>{summary.highlights.map(line => <li key={line}>{line}</li>)}</ul>
  </section>;
}

export function notifyWicket() {
  if (typeof Notification === 'undefined' || Notification.permission !== 'granted' ||
      localStorage.getItem('krikbuzz-wicket-alerts') !== 'on') return;
  const options = { body: 'A wicket just fell in the demo match.', tag: 'krikbuzz-wicket' };
  if ('serviceWorker' in navigator && navigator.serviceWorker.controller) {
    navigator.serviceWorker.ready.then(reg => reg.showNotification('Krikbuzz Live', options)).catch(() => {});
  } else {
    try { new Notification('Krikbuzz Live', options); } catch { /* Browser does not support this form. */ }
  }
}

export function WicketAlerts() {
  const [enabled, setEnabled] = useState(() => localStorage.getItem('krikbuzz-wicket-alerts') === 'on');
  const [notice, setNotice] = useState('');
  async function toggle() {
    if (enabled) {
      localStorage.setItem('krikbuzz-wicket-alerts', 'off');
      setEnabled(false);
      return;
    }
    if (typeof Notification === 'undefined') { setNotice('Notifications are unavailable in this browser.'); return; }
    const permission = await Notification.requestPermission();
    if (permission === 'granted') {
      localStorage.setItem('krikbuzz-wicket-alerts', 'on');
      setEnabled(true);
      setNotice('');
    } else setNotice('Notification permission was not granted.');
  }
  return <div className="alertControl">
    <button type="button" onClick={toggle} aria-pressed={enabled}>{enabled ? 'Turn off wicket alerts' : 'Enable wicket alerts'}</button>
    <span>Alerts work while the match page is open.</span>
    {notice && <p role="status">{notice}</p>}
  </div>;
}

type SpeechResult = { results: ArrayLike<ArrayLike<{ transcript: string }>> };
type SpeechInput = {
  lang: string;
  onresult: ((event: SpeechResult) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
};
type SpeechWindow = Window & {
  SpeechRecognition?: new () => SpeechInput;
  webkitSpeechRecognition?: new () => SpeechInput;
};

export function VoiceQuestion({ onText }: { onText: (text: string) => void }) {
  const [listening, setListening] = useState(false);
  const [notice, setNotice] = useState('');
  const Speech = (window as SpeechWindow).SpeechRecognition ?? (window as SpeechWindow).webkitSpeechRecognition;
  if (!Speech) return null;
  function listen() {
    if (!Speech) return;
    const input = new Speech();
    input.lang = 'en-IN';
    input.onresult = event => onText(event.results[0][0].transcript.slice(0, 300));
    input.onerror = () => { setNotice('Voice input was unavailable. You can type your question.'); setListening(false); };
    input.onend = () => setListening(false);
    try { input.start(); setListening(true); setNotice(''); }
    catch { setNotice('Voice input could not start.'); setListening(false); }
  }
  return <div>
    <button type="button" onClick={listen} disabled={listening}>{listening ? 'Listening…' : 'Use voice'}</button>
    <p className="chatHint">Your browser may send audio to its speech service. Review the text before asking.</p>
    {notice && <p role="status">{notice}</p>}
  </div>;
}
