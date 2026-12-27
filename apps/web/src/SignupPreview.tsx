import React, { FormEvent, useState } from 'react';

type User = {
  id: string;
  email: string;
  name: string;
  role: 'FAN' | 'ADMIN';
};

export function SignupPreview({ open, onClose, onAuthenticated }: {
  open: boolean;
  onClose: () => void;
  onAuthenticated: (user: User) => void;
}) {
  const [mode, setMode] = useState<'register' | 'login'>('register');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  if (!open) return null;

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      const response = await fetch(`/api/auth/${mode}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, email, password }),
      });
      const text = await response.text();
      const contentType = response.headers.get('content-type') ?? '';
      let data: { error?: string; user?: User } = {};
      if (contentType.includes('application/json')) {
        try { data = text ? JSON.parse(text) : {}; }
        catch { throw new Error('The server returned an invalid response.'); }
      } else if (text) {
        throw new Error(`Server returned non-JSON response (${response.status}).`);
      }
      if (!response.ok) throw new Error(data.error || 'Authentication failed.');
      if (!data.user) throw new Error('Authentication failed.');
      onAuthenticated(data.user);
      onClose();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Authentication failed.');
    } finally {
      setBusy(false);
    }
  }

  return <section className="signupPreview" aria-label="Account authentication">
    <div className="signupHeading">
      <div><div className="eyebrow muted">FAN CLUB</div><h2>{mode === 'register' ? 'Create your account' : 'Sign in'}</h2></div>
      <button type="button" className="previewClose" onClick={onClose} aria-label="Close account panel">×</button>
    </div>
    <div className="authTabs">
      <button type="button" className={mode === 'register' ? 'active' : ''} onClick={() => setMode('register')}>Create account</button>
      <button type="button" className={mode === 'login' ? 'active' : ''} onClick={() => setMode('login')}>Sign in</button>
    </div>
    <form onSubmit={submit} className="previewFields">
      {mode === 'register' && <label>Display name<input value={name} onChange={event => setName(event.target.value)} minLength={2} maxLength={50} required /></label>}
      <label>Email address<input type="email" value={email} onChange={event => setEmail(event.target.value)} required /></label>
      <label>Password<input type="password" value={password} onChange={event => setPassword(event.target.value)} minLength={8} maxLength={128} required /></label>
      {error && <div className="authError" role="alert">{error}</div>}
      <button type="submit" className="previewAction" disabled={busy}>{busy ? 'Please wait…' : mode === 'register' ? 'Create account' : 'Sign in'}</button>
    </form>
  </section>;
}
