import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { goBackWithTransition, setNavDirection } from '../lib/nav.ts';
import { Icon } from '../ui/icons.tsx';
import { PrimaryButton, Segmented, Stepper, Toggle } from '../ui/controls.tsx';
import Provenance, { formatWhen } from '../ui/Provenance.tsx';
import { usePushNotifications } from '../hooks/usePushNotifications.ts';
import { usePlanContext, useUpdatePlanContext } from '../hooks/usePlanContext.ts';
import { useLatestWellness } from '../hooks/useLatestWellness.ts';
import { useCoachingNote } from '../hooks/useToday.ts';
import { useAuth } from '../hooks/useAuth.ts';
import { useWaterTarget } from '../lib/targets.ts';
import { forgetPlace, getPlace, getSkyPreference, locate, setSkyPreference, todaysSun, usePlace, type SkyPreference } from '../lib/sky.ts';
import { isDemoMode, setDemoMode } from '../demo/mode.ts';
import { dayLabel } from '../lib/dates.ts';
import { tick } from '../lib/haptics.ts';
import { askForTilt, getTiltPreference, setTiltPreference, tiltSupported } from '../lib/tilt.ts';

const isIosBrowser =
  typeof navigator !== 'undefined' &&
  /iPhone|iPad/i.test(navigator.userAgent) &&
  !(navigator as Navigator & { standalone?: boolean }).standalone;

export default function Me() {
  const navigate = useNavigate();
  return (
    <div>
      <header className="mb-6 flex items-center gap-3">
        <button
          onClick={() =>
            window.history.length > 1
              ? goBackWithTransition(() => navigate(-1), 'down')
              : (setNavDirection('down'), navigate('/', { viewTransition: true }))
          }
          className="press grid h-11 w-11 place-items-center rounded-full bg-cloud shadow-lift border hairline"
          aria-label="Back"
        >
          <Icon name="back" />
        </button>
        <h1 className="text-[2rem] font-semibold">Me</h1>
      </header>
      <div className="space-y-8 stagger">
        <Sources />
        <Appearance />
        <WaterTarget />
        <Reminders />
        <Demo />
        <Account />
      </div>
    </div>
  );
}

function Group({ title, children, footer }: { title: string; children: React.ReactNode; footer?: React.ReactNode }) {
  return (
    <section>
      <p className="eyebrow mb-2 px-1">{title}</p>
      <div className="pebble divide-y hairline">{children}</div>
      {footer && <div className="mt-2 px-1 text-xs text-ink-faint">{footer}</div>}
    </section>
  );
}

function Row({ title, detail, right }: { title: string; detail?: React.ReactNode; right?: React.ReactNode }) {
  return (
    <div className="flex items-center gap-4 px-5 py-4">
      <div className="min-w-0 flex-1">
        <p className="font-semibold">{title}</p>
        {detail && <div className="mt-0.5 text-sm text-ink-soft">{detail}</div>}
      </div>
      {right}
    </div>
  );
}

function Sources() {
  const { data: wellness } = useLatestWellness();
  const { data: note } = useCoachingNote();
  const [copied, setCopied] = useState(false);
  const base = (import.meta.env.VITE_API_URL as string | undefined) ?? '';
  const mcpUrl = base ? `${base.replace(/\/$/, '')}/mcp` : null;
  return (
    <Group
      title="Where your data comes from"
      footer="The app never plans or scores on its own: Claude reads your history over MCP and writes plans and notes back."
    >
      <Row
        title="Garmin, via intervals.icu"
        detail={
          <Provenance
            kind="wearable"
            label={wellness ? `Latest wellness: ${dayLabel(wellness.date).toLowerCase()}` : 'No wellness in the last 14 days'}
          />
        }
      />
      <Row
        title="Claude, over MCP"
        detail={<Provenance kind="claude" label={note ? `Today's note at ${formatWhen(note.generated_at)}` : 'No note today yet'} />}
        right={
          mcpUrl && (
            <button
              className="press rounded-full bg-mist px-3 py-2 text-xs font-semibold"
              onClick={() => {
                navigator.clipboard?.writeText(mcpUrl).then(() => {
                  tick();
                  setCopied(true);
                  setTimeout(() => setCopied(false), 1600);
                });
              }}
            >
              {copied ? 'Copied' : 'Copy MCP URL'}
            </button>
          )
        }
      />
      <Row title="You" detail={<Provenance kind="manual" label="Meals, water, weigh-ins and ticks you log here" />} />
    </Group>
  );
}

const SWATCH: Record<string, string> = {
  dawn: 'bg-[rgb(250_240_233)]',
  day: 'bg-[rgb(236_242_248)]',
  dusk: 'bg-[rgb(240_235_246)]',
  night: 'bg-[rgb(12_16_30)]',
};

function SkyFooter({ pref }: { pref: SkyPreference }) {
  const place = usePlace();
  const [asking, setAsking] = useState(false);
  const [refused, setRefused] = useState(false);
  if (pref !== 'clock') return null;
  if (!place) {
    return (
      <>
        Without your location this follows fixed hours: dawn 05–09, day 09–17, dusk 17–21, night after that.{' '}
        <button
          className="font-semibold text-sun disabled:opacity-50"
          disabled={asking}
          onClick={async () => {
            setAsking(true);
            setRefused(!(await locate()));
            setAsking(false);
          }}
        >
          Use my location for real sunrise and sunset
        </button>
        {refused && <span className="block mt-1">Location wasn't shared, so it stays on fixed hours. You can allow it in your browser's site settings.</span>}
      </>
    );
  }
  const sun = todaysSun();
  const t = (d: Date) => d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  return (
    <>
      {sun === 'polar-day'
        ? 'The sun doesn\'t set where you are today, so it stays light.'
        : sun === 'polar-night'
          ? 'The sun doesn\'t rise where you are today, so it stays dark.'
          : sun && (
              <>
                Where you are today: sunrise <span className="num">{t(sun.rise)}</span>, sunset <span className="num">{t(sun.set)}</span>. Dark from
                sunset to sunrise, with dawn and dusk either side of the day.
              </>
            )}{' '}
      Your rough location stays on this phone and updates as you travel.{' '}
      <button className="font-semibold text-ink-soft underline" onClick={forgetPlace}>
        Forget it
      </button>
    </>
  );
}

function Appearance() {
  const [pref, setPref] = useState<SkyPreference>(getSkyPreference);
  return (
    <Group title="Light" footer={<SkyFooter pref={pref} />}>
      <div className="space-y-4 px-5 py-4">
        <div className="flex gap-2" aria-hidden="true">
          {(['dawn', 'day', 'dusk', 'night'] as const).map((p) => (
            <div key={p} className="flex-1">
              <div className={`h-10 rounded-xl border hairline ${SWATCH[p]}`} />
              <p className="mt-1 text-center text-[11px] capitalize text-ink-faint">{p}</p>
            </div>
          ))}
        </div>
        <Segmented
          label="Light"
          value={pref}
          onChange={(v) => {
            setPref(v);
            setSkyPreference(v);
            if (v === 'clock' && !getPlace()) void locate();
          }}
          options={[
            { value: 'clock', label: 'Follow the sky' },
            { value: 'light', label: 'Light' },
            { value: 'dark', label: 'Dark' },
          ]}
        />
      </div>
    </Group>
  );
}

function WaterTarget() {
  const current = useWaterTarget();
  const { mutate, isPending } = useUpdatePlanContext();
  const [ml, setMl] = useState(current);
  const [tilt, setTilt] = useState(getTiltPreference);
  useEffect(() => {
    setMl(current);
  }, [current]);
  return (
    <Group title="Water target" footer="Claude can also change this. The glass on Today fills toward it.">
      <div className="space-y-4 px-5 py-5">
        <Stepper value={ml} onChange={setMl} step={250} min={500} max={6000} format={(v) => `${(v / 1000).toFixed(2)} L`} label="water target" />
        {ml !== current && (
          <PrimaryButton disabled={isPending} onClick={() => mutate({ key: 'hydration_target_ml', value: ml })}>
            Save target
          </PrimaryButton>
        )}
      </div>
      {tiltSupported() && (
        <Row
          title="Tilt and shake"
          detail="The water moves with your phone"
          right={
            <Toggle
              on={tilt}
              label="Tilt and shake"
              onChange={(on) => {
                setTiltPreference(on);
                setTilt(on);
                // Asks on iPhone; a no there switches it back off.
                if (on) void askForTilt().then(() => setTilt(getTiltPreference()));
              }}
            />
          }
        />
      )}
    </Group>
  );
}

const INTERVALS = [
  { value: 0.5, label: '30 min' },
  { value: 1, label: '1 hour' },
  { value: 2, label: '2 hours' },
];

function Reminders() {
  const { subStatus, isEnabling, enableError, remindersEnabled, intervalHours, enable, disable, setIntervalHours } = usePushNotifications();
  const { data: mobOn } = usePlanContext<boolean>('mobility_reminders_enabled');
  const { data: mobTime } = usePlanContext<string>('mobility_reminder_time');
  const { mutate: update } = useUpdatePlanContext();
  const subscribed = subStatus === 'subscribed';
  const mobilityEnabled = (mobOn?.value as boolean | undefined) ?? false;

  return (
    <Group
      title="Nudges"
      footer={
        <>
          {subStatus === 'denied' && <p>Notifications are blocked for this site. Allow them in your browser settings.</p>}
          {isIosBrowser && !subscribed && <p>On iPhone or iPad, add the app to your Home Screen and open it from there first.</p>}
          {enableError && <p className="text-alarm">{enableError}</p>}
          {subStatus === 'unsupported' && <p>This browser can't receive push notifications.</p>}
        </>
      }
    >
      <Row
        title="Water"
        detail="A gentle nudge between 08:00 and 22:00"
        right={
          subStatus === 'default' || subStatus === 'subscribed' ? (
            <Toggle on={remindersEnabled && subscribed} onChange={(on) => (on ? enable() : disable())} disabled={isEnabling} label="Water reminders" />
          ) : (
            <span className="text-xs text-ink-faint">{subStatus === 'loading' ? '…' : subStatus === 'denied' ? 'Blocked' : 'Unavailable'}</span>
          )
        }
      />
      {subscribed && remindersEnabled && (
        <div className="px-5 py-4">
          <Segmented label="Every" value={intervalHours} onChange={setIntervalHours} options={INTERVALS} size="sm" />
        </div>
      )}
      <Row
        title="Mobility"
        detail="On mornings with a mobility session planned"
        right={
          subscribed ? (
            <Toggle on={mobilityEnabled} onChange={(on) => update({ key: 'mobility_reminders_enabled', value: on })} label="Mobility reminders" />
          ) : (
            <span className="text-xs text-ink-faint">Turn on water first</span>
          )
        }
      />
      {subscribed && mobilityEnabled && (
        <Row
          title="At"
          right={
            <input
              type="time"
              value={(mobTime?.value as string | undefined) ?? '08:00'}
              onChange={(e) => update({ key: 'mobility_reminder_time', value: e.target.value })}
              className="num rounded-full bg-mist px-3 py-2 text-sm font-semibold text-ink outline-none"
            />
          }
        />
      )}
    </Group>
  );
}

function Demo() {
  const [on, setOn] = useState(isDemoMode());
  return (
    <Group title="Demo data" footer="Swaps your data for a realistic sample, so you can explore or take screenshots. Reloads the app.">
      <Row
        title="Use sample data"
        right={
          <Toggle
            on={on}
            label="Demo data"
            onChange={(next) => {
              setDemoMode(next);
              setOn(next);
              window.location.reload();
            }}
          />
        }
      />
    </Group>
  );
}

function Account() {
  const { session, signOut } = useAuth();
  return (
    <Group title="Account">
      <Row
        title="Signed in"
        detail={session?.user.email ?? '—'}
        right={
          <button onClick={() => signOut()} className="press rounded-full bg-mist px-4 py-2 text-sm font-semibold text-alarm">
            Sign out
          </button>
        }
      />
    </Group>
  );
}
