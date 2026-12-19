import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { supabase } from '../supabaseClient.ts';

interface ConsentDetails {
  authorizationId: string;
  clientName: string;
  redirectUri: string;
  scopes: string[];
  email: string;
}

// Authorization UI for Supabase's OAuth 2.1 server (Authentication → OAuth Server).
// MCP clients such as Claude are sent here with ?authorization_id=… and the user
// approves or denies. Supabase then returns the URL to send the client back to.
export default function OAuthConsent() {
  const [params] = useSearchParams();
  const authorizationId = params.get('authorization_id');

  const [details, setDetails] = useState<ConsentDetails | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!authorizationId) {
      setError('Missing authorization_id.');
      return;
    }
    let cancelled = false;
    (async () => {
      const { data, error: err } =
        await supabase.auth.oauth.getAuthorizationDetails(authorizationId);
      if (cancelled) return;
      if (err || !data) {
        setError(err?.message ?? 'Invalid or expired authorisation request.');
        return;
      }
      // Already consented: Supabase hands back the redirect straight away.
      if (!('authorization_id' in data)) {
        window.location.assign(data.redirect_url);
        return;
      }
      setDetails({
        authorizationId: data.authorization_id,
        clientName: data.client.name,
        redirectUri: data.redirect_uri,
        scopes: data.scope?.trim() ? data.scope.trim().split(/\s+/) : [],
        email: data.user.email,
      });
    })();
    return () => {
      cancelled = true;
    };
  }, [authorizationId]);

  async function decide(approve: boolean) {
    if (!details) return;
    setBusy(true);
    setError('');
    const { data, error: err } = approve
      ? await supabase.auth.oauth.approveAuthorization(details.authorizationId, {
          skipBrowserRedirect: true,
        })
      : await supabase.auth.oauth.denyAuthorization(details.authorizationId, {
          skipBrowserRedirect: true,
        });
    if (err || !data) {
      setError(err?.message ?? 'Something went wrong. Please try again.');
      setBusy(false);
      return;
    }
    window.location.assign(data.redirect_url);
  }

  return (
    <div className="min-h-screen flex items-center justify-center px-4 bg-surface-0">
      <div className="w-full max-w-sm space-y-6 animate-fade-up">
        <div className="flex items-center gap-2.5">
          <span className="w-8 h-8 rounded bg-brand-500 flex items-center justify-center shrink-0">
            <span className="text-surface-0 text-[11px] font-bold tracking-tighter leading-none">
              HMM
            </span>
          </span>
          <h1 className="text-lg font-semibold text-ink-primary tracking-wide">
            Authorise access
          </h1>
        </div>

        {error && <p className="text-sm text-red-400">{error}</p>}

        {!details && !error && (
          <div className="w-6 h-6 rounded-full border-2 border-brand-500 border-t-transparent animate-spin" />
        )}

        {details && (
          <div className="space-y-5">
            <div className="bg-surface-2 border border-white/[.09] rounded-xl p-5 space-y-3">
              <p className="text-sm text-ink-primary">
                <span className="font-semibold">{details.clientName}</span> wants
                to access your Human Maintenance Manual data as{' '}
                <span className="font-semibold">{details.email}</span>.
              </p>
              <p className="text-xs text-ink-tertiary break-all">
                Returns to: {details.redirectUri}
              </p>
              {details.scopes.length > 0 && (
                <div>
                  <p className="text-xs text-ink-secondary mb-1">Requested permissions</p>
                  <ul className="text-xs text-ink-tertiary list-disc pl-4 space-y-0.5">
                    {details.scopes.map((s) => (
                      <li key={s}>{s}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>

            <div className="flex gap-3">
              <button
                disabled={busy}
                onClick={() => decide(false)}
                className="flex-1 py-3 rounded-xl bg-surface-2 border border-white/[.09] text-ink-primary text-sm font-semibold active:scale-[.97] transition-all disabled:opacity-40"
              >
                Deny
              </button>
              <button
                disabled={busy}
                onClick={() => decide(true)}
                className="flex-1 py-3 rounded-xl bg-brand-500 text-surface-0 text-sm font-semibold hover:bg-brand-600 active:scale-[.97] transition-all disabled:opacity-40"
              >
                Approve
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
