import React, { useEffect, useState } from 'react';
import './predictions.css';
import { profile } from './profile';

type Target = { innings: number; over: number };
type Prediction = Target & { bucket: string; result: { points: number; void?: boolean } | null };
type PredictionState = { target: Target; buckets: string[]; mine: Prediction[] };
type Leader = { fanId: string; name: string; points: number; scored: number };

export function Predictions({ sequence }: { sequence: number }) {
  const [fanId] = useState(profile);
  const [name, setName] = useState(() => localStorage.getItem('krikbuzz-demo-name') ?? '');
  const [state, setState] = useState<PredictionState | null>(null);
  const [leaders, setLeaders] = useState<Leader[]>([]);
  const [bucket, setBucket] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [refresh, setRefresh] = useState(0);
  const [loadError, setLoadError] = useState(false);
  useEffect(() => {
    let active = true;
    Promise.all([
      fetch(`/api/matches/demo/predictions?fanId=${encodeURIComponent(fanId)}`).then(r => { if (!r.ok) throw new Error(); return r.json(); }),
      fetch('/api/matches/demo/leaderboard').then(r => { if (!r.ok) throw new Error(); return r.json(); })
    ]).then(([data, board]) => {
      if (active) { setState(data); setLeaders(board.leaderboard); setLoadError(false); }
    }).catch(() => { if (active) setLoadError(true); });
    return () => { active = false; };
  }, [fanId, sequence, refresh]);
  const existing = state?.mine.find(p => p.innings === state.target.innings && p.over === state.target.over);
  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!state || !bucket || !name.trim()) return;
    setBusy(true);
    setMessage('');
    try {
      const response = await fetch('/api/matches/demo/predictions', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fanId, name: name.trim(), ...state.target, bucket })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? 'Could not save prediction.');
      localStorage.setItem('krikbuzz-demo-name', name.trim());
      setMessage('Prediction saved.');
      setBucket('');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Could not save prediction.');
    } finally { setBusy(false); setRefresh(n => n + 1); }
  }
  return <section id="predictions" className="feed predictionPanel" aria-label="Predictions and leaderboard">
    <div className="feedHeading"><div><div className="eyebrow muted">FAN ZONE</div><h2>Predict the over</h2></div></div>
    <p className="empty">Pick the runs for the next over. Exact bucket earns 10 points, an adjacent bucket earns 3.</p>
    {loadError && <div role="status"><p>Predictions are temporarily unavailable.</p><button type="button" onClick={() => setRefresh(n => n + 1)}>Retry</button></div>}
    {state ? <>
      <p className="targetLabel">Innings {((state.target.innings - 1) % 2) + 1} · Over {state.target.over + 1}</p>
      {existing ? <p>Prediction locked in · <strong>{existing.bucket}</strong></p> :
        <form onSubmit={submit}>
          <label className="nameLabel">Demo display name<input value={name} onChange={e => setName(e.target.value)} maxLength={30} required placeholder="Your name" /></label>
          <fieldset><legend>Runs bucket</legend><div className="bucketOptions">
            {state.buckets.map(value => <label key={value}><input type="radio" name="bucket" value={value} checked={bucket === value} onChange={() => setBucket(value)} required /> {value}</label>)}
          </div></fieldset>
          <button disabled={busy || !bucket || !name.trim()}>Submit prediction</button>
        </form>}
    </> : !loadError && <p role="status">Loading predictions…</p>}
    {message && <p role="status">{message}</p>}
    <h3>Leaderboard</h3>
    {leaders.length ? <ol className="leaderList">{leaders.map((leader, index) =>
      <li key={leader.fanId}><span>{index + 1}. {leader.name}{leader.fanId === fanId ? ' (you)' : ''}</span><strong>{leader.points} pts</strong></li>)}</ol>
      : <p className="empty">No predictions yet.</p>}
  </section>;
}
