import React from 'react';

export function SignupPreview({ open, onClose }: { open: boolean; onClose: () => void }) {
  if (!open) return null;
  return <section className="signupPreview" aria-label="Signup design preview">
    <div className="signupHeading">
      <div><div className="eyebrow muted">FAN CLUB · UI PREVIEW</div><h2>Create your account</h2></div>
      <button type="button" className="previewClose" onClick={onClose} aria-label="Close signup preview">×</button>
    </div>
    <p>Join the Krikbuzz match centre community.</p>
    <div className="previewFields">
      <div><span>Display name</span><div className="previewField">Your name</div></div>
      <div><span>Email address</span><div className="previewField">you@example.com</div></div>
      <div><span>Password</span><div className="previewField">••••••••</div></div>
    </div>
    <div className="previewAction">Sign up</div>
    <small>Design preview only. Account creation is unavailable here.</small>
  </section>;
}
