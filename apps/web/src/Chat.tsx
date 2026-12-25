import React, { useEffect, useState } from 'react';
import { profile } from './profile';
import './chat.css';

export type ChatMessage = { id: string; name: string; text: string; createdAt: string };

export function Chat({ messages, connected }: { messages: ChatMessage[]; connected: boolean }) {
  const [fanId] = useState(profile);
  const [name, setName] = useState(() => localStorage.getItem('krikbuzz-demo-name') ?? '');
  const [text, setText] = useState('');
  const [notice, setNotice] = useState('');
  const [sending, setSending] = useState(false);
  const [moderation, setModeration] = useState('');
  useEffect(() => {
    fetch('/api/matches/demo/chat').then(response => response.json()).then(data => setModeration(data.moderation)).catch(() => {});
  }, []);
  async function send(event: React.FormEvent) {
    event.preventDefault();
    if (!name.trim() || !text.trim()) return;
    setSending(true);
    setNotice('');
    try {
      const response = await fetch('/api/matches/demo/chat', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fanId, name: name.trim(), text: text.trim() })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? 'Could not send message.');
      localStorage.setItem('krikbuzz-demo-name', name.trim());
      setText('');
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Could not send message.');
    } finally { setSending(false); }
  }
  return <section id="chat" className="feed chatPanel" aria-label="Live fan chat">
    <div className="feedHeading"><div><div className="eyebrow muted">FAN ZONE</div><h2>Live fan chat</h2></div>
      <span className="feedStatus" role="status">{connected ? 'Live' : 'Connecting'}</span></div>
    <p className="chatHint">Join the match discussion. Up to 5 messages per 10 seconds.</p>
    {!connected && <p role="status">Chat is reconnecting. Sending will be available when the live connection returns.</p>}
    {moderation && <p className="chatHint">{moderation === 'Gemini' ? 'Messages and display names are sent to Gemini for moderation.' : 'Local word filtering is active.'}</p>}
    <div className="chatLog" role="log" aria-label="Chat messages" aria-live="polite">
      {messages.length ? messages.map(message => <div className="chatRow" key={message.id}>
        <strong>{message.name}</strong><span>{message.text}</span>
      </div>) : <p className="chatHint">No messages yet. Start the conversation.</p>}
    </div>
    <form className="chatForm" onSubmit={send}>
      <label className="nameLabel">Demo display name<input value={name} onChange={e => setName(e.target.value)} maxLength={30} required placeholder="Your name" /></label>
      <label className="nameLabel">Message<input value={text} onChange={e => setText(e.target.value)} maxLength={300} required placeholder="Write a message" /></label>
      <button disabled={!connected || sending || !name.trim() || !text.trim()}>Send message</button>
    </form>
    {notice && <p role="status">{notice}</p>}
  </section>;
}
