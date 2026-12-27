import React, { useEffect, useState } from 'react';
import './predictions.css';

type AuthUser = {
  id: string;
  email: string;
  name: string;
};

type Target = {
  innings: number;
  over: number;
};

type Prediction = Target & {
  bucket: string;
  result: { points: number; void?: boolean } | null;
};

type PredictionState = {
  target: Target;
  buckets: string[];
  mine: Prediction[];
};

type Leader = {
  fanId: string;
  name: string;
  points: number;
  scored: number;
};

export function Predictions({
  sequence,
  authUser
}: {
  sequence: number;
  authUser: AuthUser | null;
}) {
  const [state, setState] = useState<PredictionState | null>(null);
  const [leaders, setLeaders] = useState<Leader[]>([]);
  const [bucket, setBucket] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [refresh, setRefresh] = useState(0);
  const [loadError, setLoadError] = useState(false);
  const [boardError, setBoardError] = useState(false);

  useEffect(() => {
    setState(null);
    setBucket('');
    setMessage('');
    setLoadError(false);
  }, [authUser?.id]);

  useEffect(() => {
    let active = true;

    fetch('/api/matches/demo/leaderboard')
      .then(r => {
        if (!r.ok) throw new Error();
        return r.json();
      })
      .then(data => {
        if (active) {
          setLeaders(data.leaderboard);
          setBoardError(false);
        }
      })
      .catch(() => {
        if (active) setBoardError(true);
      });

    if (authUser) {
      fetch('/api/matches/demo/predictions', {
        credentials: 'same-origin'
      })
        .then(r => {
          if (!r.ok) throw new Error();
          return r.json();
        })
        .then(data => {
          if (active) {
            setState(data);
            setLoadError(false);
          }
        })
        .catch(() => {
          if (active) setLoadError(true);
        });
    }

    return () => {
      active = false;
    };
  }, [authUser?.id, sequence, refresh]);

  const existing = state?.mine.find(
    p =>
      p.innings === state.target.innings &&
      p.over === state.target.over
  );

  async function submit(event: React.FormEvent) {
    event.preventDefault();

    if (!authUser || !state || !bucket || busy || existing) return;

    setBusy(true);
    setMessage('');

    try {
      const response = await fetch('/api/matches/demo/predictions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({
          ...state.target,
          bucket
        })
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error ?? 'Could not save prediction.');
      }

      setMessage('Prediction saved.');
      setBucket('');
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : 'Could not save prediction.'
      );
    } finally {
      setBusy(false);
      setRefresh(n => n + 1);
    }
  }

  return (
    <section
      id="predictions"
      className="feed predictionPanel"
      aria-label="Predictions and leaderboard"
    >
      <div className="feedHeading">
        <div>
          <div className="eyebrow muted">FAN ZONE</div>
          <h2>Predict the over</h2>
        </div>
      </div>

      <p className="empty">
        Pick the runs for the next over. Exact bucket earns
        10 points, an adjacent bucket earns 3.
      </p>

      {!authUser ? (
        <p className="empty">
          Please sign in to submit predictions.
        </p>
      ) : (
        <>
          {loadError && (
            <div role="status">
              <p>Predictions are temporarily unavailable.</p>
              <button
                type="button"
                onClick={() => setRefresh(n => n + 1)}
              >
                Retry
              </button>
            </div>
          )}

          {state ? (
            <>
              <p className="targetLabel">
                Innings {((state.target.innings - 1) % 2) + 1}
                {' · '}
                Over {state.target.over + 1}
              </p>

              {existing ? (
                <p>
                  Prediction locked in ·
                  <strong> {existing.bucket}</strong>
                </p>
              ) : (
                <form onSubmit={submit}>
                  <label className="nameLabel">
                    Signed in as
                    <input value={authUser.name} readOnly />
                  </label>

                  <fieldset>
                    <legend>Runs bucket</legend>

                    <div className="bucketOptions">
                      {state.buckets.map(value => (
                        <label key={value}>
                          <input
                            type="radio"
                            name="bucket"
                            value={value}
                            checked={bucket === value}
                            onChange={() => setBucket(value)}
                            required
                          />
                          {' '}{value}
                        </label>
                      ))}
                    </div>
                  </fieldset>

                  <button disabled={busy || !bucket || loadError}>
                    {busy ? 'Submitting...' : 'Submit prediction'}
                  </button>
                </form>
              )}
            </>
          ) : (
            !loadError && <p role="status">Loading predictions…</p>
          )}

          {message && <p role="status">{message}</p>}
        </>
      )}

      <h3>Leaderboard</h3>

      {boardError && (
        <p role="status">Leaderboard is temporarily unavailable.</p>
      )}

      {leaders.length ? (
        <ol className="leaderList">
          {leaders.map((leader, index) => (
            <li key={leader.fanId}>
              <span>
                {index + 1}. {leader.name}
                {leader.fanId === authUser?.id ? ' (you)' : ''}
              </span>
              <strong>{leader.points} pts</strong>
            </li>
          ))}
        </ol>
      ) : (
        !boardError && <p className="empty">No predictions yet.</p>
      )}
    </section>
  );
}