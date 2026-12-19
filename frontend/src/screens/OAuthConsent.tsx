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

// What a connected MCP client can do, in plain language. This mirrors the tools
// registered in backend/src/mcp/server.ts; Supabase's OAuth scopes are only
// identity scopes (openid, email…), so they say nothing about data access.
const CAN_READ = 'Your full history: activity, meals, water, wellness, body composition, incidents, notes and targets.';
const CAN_WRITE = 'Plan and edit meals and workouts, log activity, water and body composition, write coaching notes, change targets, and record health incidents.';
const CAN_DELETE = 'Meals, activities and incidents.';
const CANNOT = 'Change how you sign in, or reach anything the app itself doesn\u2019t store.';

// Hosts that are expected to ask for access. Anything else still works, but the
// screen says so plainly.
const KNOWN_HOSTS = ['claude.ai', 'claude.com'];

function hostOf(uri: string): string {
  try {
    return new URL(uri).host;
  } catch {
    return uri;
  }
}

function isKnownHost(host: string): boolean {
  return KNOWN_HOSTS.some((h) => host === h || host.endsWith(`.${h}`));
}

function Row({ mark, label, children }: { mark: string; label: string; children: React.ReactNode }) {
  return (
    <div className="flex gap-3">
      <span aria-hidden="true" className="w-4 shrink-0 text-ink-tertiary text-sm leading-5">{mark}</span>
      <div className="min-w-0">
        <p className="text-xs font-semibold text-ink-primary">{label}</p>
        <p className="text-xs text-ink-secondary leading-relaxed">{children}</p>
      </div>
    </div>
  );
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

  const host = details ? hostOf(details.redirectUri) : '';
  const known = isKnownHost(host);

  return (
    <div className="min-h-screen flex items-center justify-center px-4 py-8 bg-surface-0">
      <div className="w-full max-w-sm space-y-6 animate-fade-up">
        <div className="flex items-center gap-2.5">
          <span className="w-8 h-8 rounded bg-brand-500 flex items-center justify-center shrink-0">
            <span className="text-surface-0 text-[11px] font-bold tracking-tighter leading-none">
              HMM
            </span>
          </span>
          <h1 className="text-lg font-semibold text-ink-primary tracking-wide">
            {details ? `Connect ${details.clientName}` : 'Authorise access'}
          </h1>
        </div>

        {error && <p className="text-sm text-red-400">{error}</p>}

        {!details && !error && (
          <div className="w-6 h-6 rounded-full border-2 border-brand-500 border-t-transparent animate-spin" />
        )}

        {details && (
          <div className="space-y-5">
            <div className="bg-surface-2 border border-white/[.09] rounded-xl p-5 space-y-4">
              <p className="text-sm text-ink-primary">
                <span className="font-semibold">{details.clientName}</span> is asking to use your
                Human Maintenance Manual. If you allow it, it can:
              </p>
              <div className="space-y-3">
                <Row mark="✓" label="Read">{CAN_READ}</Row>
                <Row mark="✎" label="Write">{CAN_WRITE}</Row>
                <Row mark="⌫" label="Delete">{CAN_DELETE}</Row>
                <Row mark="✗" label="It can't">{CANNOT}</Row>
              </div>

              <dl className="pt-3 border-t border-white/[.07] grid grid-cols-[auto,1fr] gap-x-3 gap-y-1.5 text-xs">
                <dt className="text-ink-tertiary">Signed in as</dt>
                <dd className="text-ink-primary break-all">{details.email}</dd>
                <dt className="text-ink-tertiary">Sends you back to</dt>
                <dd className="text-ink-primary font-semibold break-all">{host}</dd>
              </dl>

              {!known && (
                <p className="text-xs text-amber-400 leading-relaxed">
                  This app doesn't recognise {host}. Only allow access if you started this
                  connection yourself.
                </p>
              )}

              <details className="text-xs text-ink-tertiary">
                <summary className="cursor-pointer hover:text-ink-secondary select-none">Technical details</summary>
                <div className="mt-2 space-y-1.5">
                  <p className="break-all">Redirect URI: {details.redirectUri}</p>
                  <p>Scopes: {details.scopes.length > 0 ? details.scopes.join(' ') : 'none'}</p>
                </div>
              </details>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <button
                disabled={busy}
                onClick={() => decide(false)}
                className="py-3 rounded-xl bg-surface-2 border border-white/[.15] text-ink-primary text-sm font-semibold hover:bg-surface-3 active:scale-[.97] transition-all disabled:opacity-40"
              >
                Deny
              </button>
              <button
                disabled={busy}
                onClick={() => decide(true)}
                className="py-3 rounded-xl bg-surface-2 border border-brand-500/50 text-brand-500 text-sm font-semibold hover:bg-brand-500/10 active:scale-[.97] transition-all disabled:opacity-40"
              >
                Allow access
              </button>
            </div>
            <p className="text-xs text-ink-muted leading-relaxed">
              To disconnect later, remove the grant in your Supabase project's Authentication
              settings.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
