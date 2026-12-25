import React, { useState } from 'react';
import { VoiceQuestion } from './MatchExtras';

export function MatchAssistant() {
  const [question, setQuestion] = useState('');
  const [answers, setAnswers] = useState<{ question: string; answer: string }[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function ask(event: React.FormEvent) {
    event.preventDefault();
    if (!question.trim() || busy) return;
    const asked = question.trim();
    setBusy(true);
    setError('');
    try {
      const response = await fetch('/api/matches/demo/ask', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ question: asked })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? 'Could not answer.');
      setAnswers(previous => [...previous, { question: asked, answer: data.answer }].slice(-5));
      setQuestion('');
    } catch (err) { setError(err instanceof Error ? err.message : 'Could not answer.'); }
    finally { setBusy(false); }
  }
  return <section id="ask" className="feed chatPanel" aria-label="Ask the Match">
    <div className="feedHeading"><div><div className="eyebrow muted">MATCH ASSISTANT</div><h2>Ask the Match</h2></div></div>
    <p className="chatHint">Ask about the recorded score, wickets, overs, run rate or latest delivery. Questions may be sent to Gemini when configured.</p>
    <form className="chatForm" onSubmit={ask}>
      <label className="nameLabel">Your question<input value={question} onChange={e => setQuestion(e.target.value)} maxLength={300} required placeholder="What is the current score?" /></label>
      <VoiceQuestion onText={setQuestion} />
      <button disabled={busy || !question.trim()}>{busy ? 'Asking…' : 'Ask match'}</button>
    </form>
    {error && <p role="status">{error}</p>}
    <div role="log" aria-live="polite">{answers.map((item, index) => <div className="chatRow" key={index}><strong>{item.question}</strong><span>{item.answer}</span></div>)}</div>
  </section>;
}
