import React, { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import './style.css';
import './accessibility.css';
import { Predictions } from './Predictions';
import { Chat, type ChatMessage } from './Chat';
import { MatchAssistant } from './MatchAssistant';
import { InningsSummary, WicketAlerts, notifyWicket } from './MatchExtras';
import './broadcast-theme.css';
import { currentPlayers } from './demoPlayers';
import { SignupPreview } from './SignupPreview';

type Ball = { seq: number; innings: number; over: number; runs: number; wicket: boolean; legal: boolean; commentary?: string };
type Connection = 'Connecting' | 'Live' | 'Reconnecting' | 'Offline';
type AuthUser = {
  id: string;
  email: string;
  name: string;
  role: 'FAN' | 'ADMIN';
};

function storedBalls(): Ball[] {
  try { return JSON.parse(localStorage.getItem('krikbuzz-scorecard') ?? '[]'); }
  catch { return []; }
}

function calculate(balls: Ball[]) {
  const innings = balls.at(-1)?.innings ?? 1;
  const current = balls.filter(ball => ball.innings === innings);
  const runs = current.reduce((sum, ball) => sum + ball.runs, 0);
  const wickets = current.filter(ball => ball.wicket).length;
  const legal = current.filter(ball => ball.legal).length;
  return { innings, current, runs, wickets, overs: `${Math.floor(legal / 6)}.${legal % 6}`, rate: legal ? (runs * 6 / legal).toFixed(2) : '0.00' };
}

function PitchArt() {
  return <svg className="pitchArt" viewBox="0 0 260 210" aria-hidden="true">
    <defs>
      <linearGradient id="stadiumWall" x2="0" y2="1">
        <stop stopColor="#668f96" /><stop offset=".42" stopColor="#315965" /><stop offset="1" stopColor="#112f40" />
      </linearGradient>
      <linearGradient id="stadiumRim" x2=".8" y2="1">
        <stop stopColor="#c0e4df" /><stop offset=".5" stopColor="#61999e" /><stop offset="1" stopColor="#315968" />
      </linearGradient>
      <linearGradient id="stadiumGrass" x2="1" y2="1">
        <stop stopColor="#4ab78e" /><stop offset="1" stopColor="#146951" />
      </linearGradient>
      <clipPath id="grassClip"><ellipse cx="130" cy="92" rx="83" ry="48" /></clipPath>
    </defs>
    <ellipse cx="130" cy="164" rx="112" ry="29" fill="#071d2b" opacity=".4" />
    <path d="M17 91 A113 68 0 0 0 243 91 L243 110 A113 68 0 0 1 17 110Z" fill="url(#stadiumWall)" />
    {Array.from({ length: 19 }, (_, i) => {
      const angle = Math.PI * (i + 1) / 20;
      const x = 130 + 112 * Math.cos(angle);
      const y = 91 + 68 * Math.sin(angle);
      return <path key={i} d={`M${x} ${y + 2}v15`} stroke="#9cc8c9" strokeOpacity=".4" strokeWidth="1.5" />;
    })}
    <ellipse cx="130" cy="91" rx="113" ry="68" fill="url(#stadiumRim)" />
    <ellipse cx="130" cy="91" rx="105" ry="61" fill="#315e69" />
    {[100, 94, 88].map((rx, i) => <ellipse key={rx} cx="130" cy="92" rx={rx} ry={57 - i * 4} fill="none" stroke="#81adb0" strokeWidth="1.5" strokeDasharray="2 3" />)}
    <ellipse cx="130" cy="92" rx="83" ry="48" fill="url(#stadiumGrass)" stroke="#a4d8bb" strokeWidth="1.5" />
    <g clipPath="url(#grassClip)" opacity=".17" fill="#b6f3a5">
      {[0, 1, 2, 3, 4].map(i => <path key={i} d={`M${45 + i * 36} 40l-42 110h18l42 -110Z`} />)}
    </g>
    <g transform="translate(130 92) skewX(-25) scale(1 .72)">
      <ellipse rx="57" ry="48" fill="none" stroke="#c2efd2" strokeOpacity=".65" strokeDasharray="3 3" />
      <rect x="-13" y="-48" width="26" height="96" rx="2" fill="#d9b879" stroke="#a78b55" />
      <path d="M-17 -38h34 M-17 38h34" stroke="#fff0c7" strokeWidth="2" />
      <path d="M-4 -41v6 M0 -41v6 M4 -41v6 M-4 35v6 M0 35v6 M4 35v6" stroke="#604b30" strokeWidth="2" />
    </g>
    <path d="M31 69 Q55 29 126 26" fill="none" stroke="#def4ec" strokeOpacity=".65" strokeWidth="2" strokeLinecap="round" />
  </svg>;
}

function App() {
  const [signupOpen, setSignupOpen] = useState(false);
  const [dashboardOpen, setDashboardOpen] = useState(false);
  const [authUser, setAuthUser] = useState<AuthUser | null>(null);
  const [balls, setBalls] = useState<Ball[]>(storedBalls);
  const [connection, setConnection] = useState<Connection>('Connecting');
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const lastSeq = useRef(balls.at(-1)?.seq ?? 0);
  useEffect(() => {
    fetch('/api/auth/me').then(response => response.ok ? response.json() : null).then(data => {
      if (data?.user) setAuthUser(data.user);
    }).catch(() => {});
  }, []);
  async function logout() {
    await fetch('/api/auth/logout', { method: 'POST' }).catch(() => {});
    setAuthUser(null);
  }
  useEffect(() => {
    try {
      const innings = balls.at(-1)?.innings;
      localStorage.setItem('krikbuzz-scorecard', JSON.stringify(balls.filter(ball => ball.innings === innings)));
    } catch { /* Storage may be unavailable. */ }
  }, [balls]);
  useEffect(() => {
    if (import.meta.env.PROD && 'serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
  }, []);
  useEffect(() => {
    let socket: WebSocket | undefined;
    let retry: ReturnType<typeof setTimeout>;
    let stopped = false;
    let replayComplete = false;
    function connect() {
      if (stopped) return;
      if (!navigator.onLine) { setConnection('Offline'); retry = setTimeout(connect, 1500); return; }
      replayComplete = false;
      const protocol = location.protocol === 'https:' ? 'wss:' : 'ws:';
      socket = new WebSocket(`${protocol}//${location.host}/ws?matchId=demo&since=${lastSeq.current}`);
      socket.onopen = () => setConnection('Live');
      socket.onmessage = event => {
        const message = JSON.parse(event.data);
        if (message.type === 'commentary') {
          setBalls(previous => previous.map(ball => ball.seq === message.seq ? { ...ball, commentary: message.commentary } : ball));
        } else if (message.type === 'chat_history') {
          replayComplete = true;
          setMessages(message.messages);
        } else if (message.type === 'chat') {
          setMessages(previous => [...previous.filter(item => item.id !== message.message.id), message.message].slice(-50));
        } else if (message.type === 'reset') {
          lastSeq.current = 0;
          setBalls([]);
        } else if (message.type === 'ball' && message.seq > lastSeq.current) {
          if (replayComplete && message.wicket) notifyWicket();
          lastSeq.current = message.seq;
          const ball: Ball = message;
          setBalls(previous => [...previous, ball]);
        }
      };
      socket.onclose = () => {
        if (!stopped) {
          setConnection(navigator.onLine ? 'Reconnecting' : 'Offline');
          retry = setTimeout(connect, 1500);
        }
      };
      socket.onerror = () => socket?.close();
    }
    connect();
    return () => { stopped = true; clearTimeout(retry); socket?.close(); };
  }, []);
  const score = calculate(balls);
  const homeBatting = score.innings % 2 === 1;
  const batting = homeBatting ? 'Mumbai Meteors' : 'Delhi Falcons';
  const fielding = homeBatting ? 'Delhi Falcons' : 'Mumbai Meteors';
  const players = currentPlayers(balls, score.innings);
  const recent = score.current.slice(-12).reverse();
  const completed = score.current.filter(ball => ball.legal).length >= 120 || score.wickets >= 10 ? score.innings : score.innings - 1;
  return <div className="shell">
    <a className="skipLink" href="#main">Skip to live score</a>
    <header className="topbar">
      <div className="brand"><span className="mark" aria-hidden="true">K</span> Krikbuzz <span className="brandLive">Live</span></div>
      <div className="headerActions"><span className="headerLabel"><span className="headerSignal" /> LIVE SCORE</span>
        <button className="signupToggle" type="button" aria-expanded={signupOpen} onClick={() => authUser ? logout() : setSignupOpen(!signupOpen)}>
          <svg className="signupIcon" viewBox="0 0 24 24" fill="none" aria-hidden="true"><circle cx="9" cy="7" r="3.5" /><path d="M2.5 20v-2a6.5 6.5 0 0 1 13 0v2 M19 7v7 M15.5 10.5h7" /></svg>
          <span>{authUser ? `${authUser.name} · Sign out` : 'Sign in'}</span>
        </button></div>
    </header>
    <main id="main">
      <SignupPreview open={signupOpen} onClose={() => setSignupOpen(false)} onAuthenticated={setAuthUser} />
      {authUser?.role === 'ADMIN' && dashboardOpen && <section className="adminOverview" aria-label="Admin overview preview">
        <div className="signupHeading"><div><div className="eyebrow muted">MATCH DASHBOARD · PREVIEW</div><h2>Admin overview</h2></div>
          <button type="button" className="previewClose" onClick={() => setDashboardOpen(false)} aria-label="Close admin overview">×</button></div>
        <div className="overviewMetrics">
          <div><span>Match status</span><strong>{connection}</strong></div>
          <div><span>Current score</span><strong>{score.runs}/{score.wickets}</strong></div>
          <div><span>Overs</span><strong>{score.overs}</strong></div>
          <div><span>Deliveries received</span><strong>{balls.length}</strong></div>
        </div>
        <small>Read-only overview of the demo match.</small>
      </section>}
      <div className="pageHeading">
        <div>
          <div className="eyebrow"><span className="dot" /> DEMO MATCH <span className="divider">/</span> T20</div>
          <h1>Match centre</h1>
          <p className="intro">Every delivery, score and fan moment in one place.</p>
        </div>
      </div>
      <nav className="sectionNav" aria-label="Match sections">
        <a href="#ask">Ask the Match</a><a href="#predictions">Predictions</a><a href="#chat">Fan chat</a>
        {authUser?.role === 'ADMIN' && (
  <button
    type="button"
    className="dashboardToggle"
    aria-expanded={dashboardOpen}
    onClick={() => setDashboardOpen(!dashboardOpen)}
  >
    Admin overview
  </button>
)}
      </nav>
      {connection === 'Reconnecting' && <p className="connectionNotice" role="status">Live connection lost. Reconnecting and recovering missed deliveries…</p>}
      {connection === 'Offline' && <p className="connectionNotice" role="status">Offline · Showing the last saved scorecard.</p>}
      <section className="scoreboard" aria-label="Live scoreboard">
        <PitchArt />
        <div className="scoreTop"><span className="liveBadge"><span className="dot" /> {connection}</span><span>T20 · Innings {((score.innings - 1) % 2) + 1}</span></div>
        <div className="teams">
          <div className="teamIdentity"><span className="teamCrest" aria-hidden="true">{homeBatting ? 'MM' : 'DF'}</span><div><div className="teamLabel">BATTING</div><h2>{batting}</h2></div></div>
          <div className="score">{score.runs}<span>/{score.wickets}</span></div>
        </div>
        <div className="metrics"><div><span>OVERS</span><strong>{score.overs} <small>/ 20</small></strong></div><div><span>RUN RATE</span><strong>{score.rate}</strong></div><div><span>FIELDING</span><strong className="opponent">{fielding}</strong></div></div>
      </section>
      <section className="playersPanel" aria-label="Players on the field">
        <div><span className="playerRole"><i className="strikerDot" /> STRIKER</span><strong>{players.striker.name} *</strong><small>{players.striker.runs} runs · {players.striker.balls} balls</small></div>
        <div><span className="playerRole">NON-STRIKER</span><strong>{players.nonStriker.name}</strong><small>{players.nonStriker.runs} runs · {players.nonStriker.balls} balls</small></div>
        <div><span className="playerRole">BOWLING · {fielding}</span><strong>{players.bowler}</strong><small>Current bowler</small></div>
      </section>
      <WicketAlerts />
      <InningsSummary completed={completed} />
      <section className="feed">
        <div className="feedHeading"><div><div className="eyebrow muted">MATCH EVENTS</div><h2>Ball by ball</h2></div><span className="feedStatus" role="status">{connection}</span></div>
        {recent.length === 0 ? <p className="empty">Waiting for the first delivery…</p> : <ol className="deliveries">
          {recent.map(ball => <li key={ball.seq}><span className={'ballIcon ' + (ball.wicket ? 'wicket' : ball.runs >= 4 ? 'boundary' : '')}>{ball.wicket ? 'W' : ball.legal ? ball.runs : 'WD'}</span><div><strong>{ball.wicket ? 'Wicket' : !ball.legal ? 'Wide ball' : ball.runs === 4 ? 'Four runs' : ball.runs === 6 ? 'Six runs' : ball.runs === 0 ? 'Dot ball' : `${ball.runs} run${ball.runs === 1 ? '' : 's'}`}</strong><span>Delivery #{ball.seq} · Over {ball.over + 1}</span>{ball.commentary && <span>{ball.commentary}</span>}</div></li>)}
        </ol>}
      </section>
      <MatchAssistant />
      <Predictions
  sequence={balls.at(-1)?.seq ?? 0}
  authUser={authUser}
/>
      <Chat
  messages={messages}
  connected={connection === 'Live'}
  authUser={authUser}
/>
    </main>
  </div>;
}
createRoot(document.getElementById('root')!).render(<App />);
