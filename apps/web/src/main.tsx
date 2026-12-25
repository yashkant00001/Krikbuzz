import React, { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import './style.css';
import './accessibility.css';
import { Predictions } from './Predictions';
import { Chat, type ChatMessage } from './Chat';
import { MatchAssistant } from './MatchAssistant';
import { InningsSummary, WicketAlerts, notifyWicket } from './MatchExtras';
import './broadcast-theme.css';

type Ball = { seq: number; innings: number; over: number; runs: number; wicket: boolean; legal: boolean; commentary?: string };
type Connection = 'Connecting' | 'Live' | 'Reconnecting' | 'Offline';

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
  return <svg className="pitchArt" viewBox="0 0 240 190" aria-hidden="true">
    <defs>
      <linearGradient id="field" x1="0" x2="1" y1="0" y2="1">
        <stop stopColor="#207d78" /><stop offset="1" stopColor="#114d55" />
      </linearGradient>
      <linearGradient id="strip" x1="0" x2="1">
        <stop stopColor="#d8b47b" /><stop offset="1" stopColor="#b79460" />
      </linearGradient>
    </defs>
    <g transform="rotate(-23 120 95)">
      <ellipse cx="120" cy="95" rx="108" ry="72" fill="url(#field)" stroke="#64aaa0" strokeWidth="2" />
      <ellipse cx="120" cy="95" rx="89" ry="58" fill="none" stroke="#83c2af" strokeOpacity=".48" />
      <ellipse cx="120" cy="95" rx="62" ry="40" fill="none" stroke="#83c2af" strokeOpacity=".4" strokeDasharray="4 5" />
      <path d="M35 65 Q120 101 205 65 M32 116 Q120 80 208 116" fill="none" stroke="#83c2af" strokeOpacity=".22" />
      <rect x="105" y="50" width="30" height="90" rx="3" fill="url(#strip)" />
      <path d="M101 59h38 M101 131h38 M109 54v10 M131 54v10 M109 126v10 M131 126v10" stroke="#f7e4b9" strokeWidth="2" />
      <path d="M116 57v6 M120 57v6 M124 57v6 M116 127v6 M120 127v6 M124 127v6" stroke="#765b37" strokeWidth="2" strokeLinecap="round" />
    </g>
  </svg>;
}

function App() {
  const [balls, setBalls] = useState<Ball[]>(storedBalls);
  const [connection, setConnection] = useState<Connection>('Connecting');
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const lastSeq = useRef(balls.at(-1)?.seq ?? 0);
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
  const recent = score.current.slice(-12).reverse();
  const completed = score.current.filter(ball => ball.legal).length >= 120 || score.wickets >= 10 ? score.innings : score.innings - 1;
  return <div className="shell">
    <a className="skipLink" href="#main">Skip to match centre</a>
    <header className="topbar">
      <div className="brand"><span className="mark" aria-hidden="true">K</span> Krikbuzz <span className="brandLive">Live</span></div>
      <span className="headerLabel"><span className="headerSignal" /> MATCH CENTRE</span>
    </header>
    <main id="main">
      <div className="pageHeading">
        <div>
          <div className="eyebrow"><span className="dot" /> DEMO MATCH <span className="divider">/</span> T20</div>
          <h1>Match centre</h1>
          <p className="intro">Every delivery, score and fan moment in one place.</p>
        </div>
      </div>
      <nav className="sectionNav" aria-label="Match sections">
        <a href="#ask">Ask the Match</a><a href="#predictions">Predictions</a><a href="#chat">Fan chat</a>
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
      <WicketAlerts />
      <InningsSummary completed={completed} />
      <section className="feed">
        <div className="feedHeading"><div><div className="eyebrow muted">MATCH EVENTS</div><h2>Ball by ball</h2></div><span className="feedStatus" role="status">{connection}</span></div>
        {recent.length === 0 ? <p className="empty">Waiting for the first delivery…</p> : <ol className="deliveries">
          {recent.map(ball => <li key={ball.seq}><span className={'ballIcon ' + (ball.wicket ? 'wicket' : ball.runs >= 4 ? 'boundary' : '')}>{ball.wicket ? 'W' : ball.legal ? ball.runs : 'WD'}</span><div><strong>{ball.wicket ? 'Wicket' : !ball.legal ? 'Wide ball' : ball.runs === 4 ? 'Four runs' : ball.runs === 6 ? 'Six runs' : ball.runs === 0 ? 'Dot ball' : `${ball.runs} run${ball.runs === 1 ? '' : 's'}`}</strong><span>Delivery #{ball.seq} · Over {ball.over + 1}</span>{ball.commentary && <span>{ball.commentary}</span>}</div></li>)}
        </ol>}
      </section>
      <MatchAssistant />
      <Predictions sequence={balls.at(-1)?.seq ?? 0} />
      <Chat messages={messages} connected={connection === 'Live'} />
    </main>
  </div>;
}
createRoot(document.getElementById('root')!).render(<App />);
