import { useState } from 'react';
import { BrowserRouter, Routes, Route, Navigate, useParams } from 'react-router-dom';
import { useAuth } from './hooks/useAuth.ts';
import { useNotificationActionHandler } from './hooks/useNotificationActionHandler.ts';
import { useSkyClock } from './lib/sky.ts';
import Shell from './shell/Shell.tsx';
import Today from './today/Today.tsx';
import Plan from './plan/Plan.tsx';
import Trends from './trends/Trends.tsx';
import Me from './me/Me.tsx';
import OAuthConsent from './consent/OAuthConsent.tsx';
import { PrimaryButton } from './ui/controls.tsx';
import { Mark } from './ui/Mark.tsx';

function SignIn() {
  const { signIn } = useAuth();
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      await signIn(email);
      setSent(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send the link.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex min-h-[100dvh] flex-col justify-center px-6 py-12">
      <div className="mx-auto w-full max-w-sm animate-rise">
        <Mark className="h-14 w-14" />
        <h1 className="mt-6 text-[2.4rem] font-semibold leading-[1.05]">Human Maintenance Manual</h1>
        <p className="mt-3 text-ink-soft">Your day, your signals and Claude's notes, in one place.</p>
        {sent ? (
          <div className="pebble mt-10 p-6 animate-rise">
            <p className="font-display text-xl font-semibold">Check your inbox</p>
            <p className="mt-1 text-sm text-ink-soft">
              A sign-in link is on its way to <span className="font-semibold text-ink">{email}</span>.
            </p>
            <button className="mt-4 text-sm font-semibold text-sun" onClick={() => setSent(false)}>
              Use a different email
            </button>
          </div>
        ) : (
          <form onSubmit={submit} className="mt-10 space-y-3">
            <label className="eyebrow block px-1" htmlFor="email">
              Email
            </label>
            <input
              id="email"
              type="email"
              required
              autoComplete="email"
              placeholder="you@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="field"
            />
            {error && <p className="px-1 text-sm text-alarm">{error}</p>}
            <PrimaryButton type="submit" disabled={busy}>
              {busy ? 'Sending…' : 'Send me a sign-in link'}
            </PrimaryButton>
          </form>
        )}
      </div>
    </div>
  );
}

function OldPlanRedirect() {
  const { date } = useParams();
  return <Navigate to={date ? `/plan/${date}` : '/plan'} replace />;
}

function AuthenticatedApp() {
  useNotificationActionHandler();
  return (
    <BrowserRouter>
      <Routes>
        {/* Supabase OAuth 2.1 consent: outside the app shell */}
        <Route path="/oauth/consent" element={<OAuthConsent />} />
        <Route element={<Shell />}>
          <Route index element={<Today />} />
          <Route path="/day/:date" element={<Today />} />
          <Route path="/plan" element={<Plan />} />
          <Route path="/plan/:date" element={<Plan />} />
          <Route path="/trends" element={<Trends />} />
          <Route path="/me" element={<Me />} />
          {/* Old addresses, kept for notification links and bookmarks */}
          <Route path="/hydration" element={<Navigate to="/" replace />} />
          <Route path="/activity" element={<OldPlanRedirect />} />
          <Route path="/nutrition" element={<OldPlanRedirect />} />
          <Route path="/progress" element={<Navigate to="/trends" replace />} />
          <Route path="/settings" element={<Navigate to="/me" replace />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}

export default function App() {
  useSkyClock();
  const { session, loading } = useAuth();
  if (loading) {
    return (
      <div className="grid min-h-[100dvh] place-items-center">
        <span className="animate-breathe">
          <Mark className="h-12 w-12" />
        </span>
      </div>
    );
  }
  return session ? <AuthenticatedApp /> : <SignIn />;
}
