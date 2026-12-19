import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { supabase } from '../supabaseClient.ts';
import { Mark } from '../ui/Mark.tsx';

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
      <span aria-hidden="true" className="w-5 shrink-0 text-ink-faint text-base leading-6">{mark}</span>
      <div className="min-w-0">
        <p className="text-sm font-semibold">{label}</p>
        <p className="text-sm text-ink-soft leading-relaxed">{children}</p>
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
    <div className="min-h-[100dvh] flex items-center justify-center px-5 py-10">
      <div className="w-full max-w-sm space-y-6 animate-rise">
        <div className="flex items-center gap-2.5">
          <Mark className="h-11 w-11 shrink-0" />
          <h1 className="text-[1.75rem] font-semibold leading-tight">
            {details ? `Connect ${details.clientName}` : 'Authorise access'}
          </h1>
        </div>

        {error && <p className="text-sm text-alarm">{error}</p>}

        {!details && !error && (
          <div className="w-6 h-6 rounded-full border-2 border-sun border-t-transparent animate-spin" />
        )}

        {details && (
          <div className="space-y-5">
            <div className="pebble p-5 space-y-4">
              <p className="text-[15px]">
                <span className="font-semibold">{details.clientName}</span> is asking to use your
                Human Maintenance Manual. If you allow it, it can:
              </p>
              <div className="space-y-3">
                <Row mark="✓" label="Read">{CAN_READ}</Row>
                <Row mark="✎" label="Write">{CAN_WRITE}</Row>
                <Row mark="⌫" label="Delete">{CAN_DELETE}</Row>
                <Row mark="✗" label="It can't">{CANNOT}</Row>
              </div>

              <dl className="pt-4 border-t hairline grid grid-cols-[auto,1fr] gap-x-3 gap-y-1.5 text-sm">
                <dt className="text-ink-faint">Signed in as</dt>
                <dd className="break-all">{details.email}</dd>
                <dt className="text-ink-faint">Sends you back to</dt>
                <dd className="font-semibold break-all">{host}</dd>
              </dl>

              {!known && (
                <p className="rounded-2xl bg-alarm/10 p-3 text-sm text-alarm leading-relaxed">
                  This app doesn't recognise {host}. Only allow access if you started this
                  connection yourself.
                </p>
              )}

              <details className="text-xs text-ink-faint">
                <summary className="cursor-pointer hover:text-ink-soft select-none">Technical details</summary>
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
                className="press py-4 rounded-full bg-cloud border hairline shadow-lift text-base font-semibold disabled:opacity-40"
              >
                Deny
              </button>
              <button
                disabled={busy}
                onClick={() => decide(true)}
                className="press py-4 rounded-full bg-cloud border border-sun/60 shadow-lift text-base font-semibold text-sun disabled:opacity-40"
              >
                Allow access
              </button>
            </div>
            <p className="text-xs text-ink-faint leading-relaxed px-1">
              To disconnect later, remove the grant in your Supabase project's Authentication
              settings.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
