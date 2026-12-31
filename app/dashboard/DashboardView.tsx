'use client';

import { useEffect, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { signOut } from '@/app/auth/actions';
import AlertsPanel from '@/app/profile/[id]/AlertsPanel';
import SubmissionHistory, { type SubmissionItem } from '@/components/SubmissionHistory';
import UploadTrackButton from '@/components/tracks/UploadTrackButton';
import type { RightsInfo } from '@/lib/handoff';
import MyInfoPanel from './MyInfoPanel';
import SoundPicker from '@/components/SoundPicker';
import type { Sound } from '@/lib/sound';
import OfferCard, { type Offer } from './OfferCard';
import type { AppNotification } from '@/lib/notifications';
import type { TrackInfo } from '@/lib/track-info';
import { AppHeader, AppPage, btn, card, fieldLabel, inputClass } from '@/components/ui';

type Panel = 'name' | 'email' | 'password' | 'delete' | null;

/** A track in My music, as the list shows it. */
import type { VersionsInfo } from '@/lib/track-versions';

export type LibraryRow = {
  id: string;
  title: string;
  tags: string[];
  fits: number;
  sentCount: number;
  lockedTo: string | null;
  /** Accepted on a library brief. A later demo on a client project does not change that. */
  inCatalog: boolean;
  latest: { house: string; status: string; briefId: string; briefTitle: string; at: string; project?: boolean } | null;
  createdAt: string;
  /** Versions this track was sent as, so they show once, under the track. */
  submissionIds: string[];
  /** Every version of the track, and where the next one can go. */
  versions: VersionsInfo;
  /** Everything about the track, for the side panel. */
  info: TrackInfo;
};
type Tab = 'music' | 'submissions' | 'profile';


export default function DashboardView({
  initialTab,
  rights: initialRights,
  offers,
  name: initialName,
  email: initialEmail,
  isAdmin,
  notifications = [],
  submissions,
  tracks = [],
  inReview,
  sentTracks,
  acceptedCount,
  sound,
  genreOptions,
  moodOptions,
}: {
  initialTab: Tab;
  rights: RightsInfo;
  offers: Offer[];
  name: string;
  email: string;
  isAdmin: boolean;
  notifications?: AppNotification[];
  submissions: SubmissionItem[];
  tracks?: LibraryRow[];
  inReview: number;
  sentTracks: number;
  acceptedCount: number;
  verified: boolean;
  verificationThreshold: number;
  sound: Sound;
  genreOptions: string[];
  moodOptions: string[];
}) {
  const router = useRouter();
  // Houses that have taken at least one track: library briefs and client projects, not practice.
  const houses = [...new Set(submissions.filter((s) => s.status === 'accepted' && s.briefType !== 'community' && s.houseName && s.houseName !== 'Sonant').map((s) => s.houseName!))];
  const [name, setName] = useState(initialName);
  const [email, setEmail] = useState(initialEmail);
  const [panel, setPanel] = useState<Panel>(null);
  const tabParam = useSearchParams().get('tab');
  const tab: Tab =
    tabParam === 'profile' || tabParam === 'info' || tabParam === 'settings'
      ? 'profile'
      : tabParam === 'submissions'
        ? 'submissions'
        : tabParam === null
          ? initialTab
          : 'music';

  // Older links point at offers and alerts on /dashboard: those live in Submissions now.
  useEffect(() => {
    if (tab !== 'music') return;
    const hash = window.location.hash;
    if (hash === '#offers' || hash === '#alerts' || hash === '#submissions') router.replace(`/dashboard?tab=submissions${hash}`);
  }, [tab, router]);
  const [rights, setRights] = useState(initialRights);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [nextName, setNextName] = useState(initialName);
  const [newEmail, setNewEmail] = useState('');
  const [emailPassword, setEmailPassword] = useState('');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [deletePassword, setDeletePassword] = useState('');
  const [deleteConfirm, setDeleteConfirm] = useState('');

  const displayName = name || 'Composer';

  function open(next: Panel) {
    setPanel((cur) => (cur === next ? null : next));
    setError(null);
    setMessage(null);
    if (next === 'name') setNextName(name);
  }

  async function saveName(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setMessage(null);
    const res = await fetch('/api/profile/update', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ full_name: nextName.trim() }),
    });
    const j = await res.json().catch(() => ({}));
    setSaving(false);
    if (!res.ok) {
      setError(j.error ?? 'Could not update name.');
      return;
    }
    setName(nextName.trim());
    setPanel(null);
    setMessage('Name updated.');
    router.refresh();
  }

  async function changeEmail(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setMessage(null);
    const res = await fetch('/api/profile/email', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: newEmail, password: emailPassword }),
    });
    const j = await res.json().catch(() => ({}));
    setSaving(false);
    if (!res.ok) {
      setError(j.error ?? 'Could not update email.');
      return;
    }
    setEmail(j.email ?? newEmail);
    setNewEmail('');
    setEmailPassword('');
    setPanel(null);
    setMessage('Check the new inbox to confirm the change.');
    router.refresh();
  }

  async function changePassword(e: React.FormEvent) {
    e.preventDefault();
    if (newPassword !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    setSaving(true);
    setError(null);
    setMessage(null);
    const res = await fetch('/api/profile/password', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ currentPassword, newPassword }),
    });
    const j = await res.json().catch(() => ({}));
    setSaving(false);
    if (!res.ok) {
      setError(j.error ?? 'Could not update password.');
      return;
    }
    setCurrentPassword('');
    setNewPassword('');
    setConfirmPassword('');
    setPanel(null);
    setMessage('Password updated.');
  }

  async function deleteAccount(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    const res = await fetch('/api/profile/delete', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password: deletePassword, confirm: deleteConfirm }),
    });
    const j = await res.json().catch(() => ({}));
    setSaving(false);
    if (!res.ok) {
      setError(j.error ?? 'Could not delete account.');
      return;
    }
    window.location.href = '/';
  }


  const firstName = name.trim().split(/\s+/)[0];

  if (tab === 'profile') {
    return (
      <AppPage width="narrow">
        <AppHeader title="Profile" description="Private. Only the Sonant team and the houses you submit to see this." />

        <section className="mb-10" id="rights">
          <h2 className="text-[15px] font-semibold tracking-[-0.01em] mb-1">Rights and royalties</h2>
          <p className="text-[13px] text-[var(--text-muted)] mb-4">Needed before you submit, so we can register and pay you.</p>
          <div className={`${card} p-6 md:p-8`}>
            <MyInfoPanel rights={rights} onSaved={setRights} />
          </div>
        </section>

        <section className="mb-10" id="sound">
          <h2 className="text-[15px] font-semibold tracking-[-0.01em] mb-1">Your sound</h2>
          <p className="text-[13px] text-[var(--text-muted)] mb-4">What you usually write. Briefs shows the best fits first.</p>
          <div className={`${card} p-6 md:p-8`}>
            <SoundPicker initial={sound} genreOptions={genreOptions} moodOptions={moodOptions} />
          </div>
        </section>

        <h2 className="text-[15px] font-semibold tracking-[-0.01em] mb-4">Account</h2>
        <div className={`${card} divide-y divide-[var(--border-base)]`}>
          <SettingRow label="Name" value={displayName} open={panel === 'name'} onToggle={() => open('name')}>
            <form onSubmit={saveName} className="flex flex-col gap-3">
              <Field label="Name" type="text" value={nextName} onChange={setNextName} autoComplete="name" />
              <SaveButton saving={saving}>Save name</SaveButton>
            </form>
          </SettingRow>

          <SettingRow label="Email" value={email || 'None'} open={panel === 'email'} onToggle={() => open('email')}>
            <form onSubmit={changeEmail} className="flex flex-col gap-3">
              <Field label="New email" type="email" value={newEmail} onChange={setNewEmail} autoComplete="email" />
              <Field
                label="Current password"
                type="password"
                value={emailPassword}
                onChange={setEmailPassword}
                autoComplete="current-password"
                minLength={1}
              />
              <SaveButton saving={saving}>Update email</SaveButton>
            </form>
          </SettingRow>

          <SettingRow label="Password" value="••••••••" open={panel === 'password'} onToggle={() => open('password')}>
            <form onSubmit={changePassword} className="flex flex-col gap-3">
              <Field
                label="Current password"
                type="password"
                value={currentPassword}
                onChange={setCurrentPassword}
                autoComplete="current-password"
                minLength={1}
              />
              <Field
                label="New password"
                type="password"
                value={newPassword}
                onChange={setNewPassword}
                autoComplete="new-password"
                minLength={8}
              />
              <Field
                label="Confirm new password"
                type="password"
                value={confirmPassword}
                onChange={setConfirmPassword}
                autoComplete="new-password"
                minLength={8}
              />
              <SaveButton saving={saving}>Update password</SaveButton>
            </form>
          </SettingRow>
        </div>

        {message && <p className="mt-4 text-[13px] text-[var(--positive)]">{message}</p>}
        {error && (
          <p role="alert" className="mt-4 text-[13px] text-[var(--danger)]">
            {error}
          </p>
        )}

        <div className="mt-6 flex items-center justify-between gap-4">
          <form action={signOut}>
            <button type="submit" className={btn('secondary', 'md')}>
              Sign out
            </button>
          </form>
          <button type="button" onClick={() => open('delete')} className={btn('ghost', 'sm')}>
            Delete account
          </button>
        </div>

        {panel === 'delete' && (
          <form onSubmit={deleteAccount} className="mt-6 rounded-2xl border border-[var(--danger-soft)] bg-[var(--bg-card)] p-6 flex flex-col gap-3">
            <p className="text-[14px] text-[var(--text-muted)] leading-relaxed">
              This permanently removes your account, tracks, and submissions. Type DELETE to confirm.
            </p>
            <Field label="Type DELETE" type="text" value={deleteConfirm} onChange={setDeleteConfirm} autoComplete="off" />
            <Field
              label="Password"
              type="password"
              value={deletePassword}
              onChange={setDeletePassword}
              autoComplete="current-password"
              minLength={1}
            />
            <div>
              <button type="submit" disabled={saving} className={btn('danger', 'md')}>
                {saving ? 'Deleting…' : 'Delete my account'}
              </button>
            </div>
          </form>
        )}
      </AppPage>
    );
  }

  if (tab === 'submissions') {
    return (
      <AppPage>
        <AppHeader
          eyebrow={firstName ? `Hi ${firstName}` : undefined}
          title="Submissions"
          description="Songs you sent to library briefs and client projects."
          actions={
            <Link href="/briefs" className={btn('secondary', 'md')}>
              Find a request
            </Link>
          }
        />

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-8">
          <Stat label="Submitted" value={String(sentTracks)} hint="Tracks you have sent" />
          <Stat label="In review" value={String(inReview)} hint="Waiting on a decision" />
          <Stat label="Accepted" value={String(acceptedCount)} hint="In a house catalog" />
          <Stat
            label="Houses"
            value={String(houses.length)}
            hint={houses.length ? `Have taken your music: ${houses.join(', ')}` : 'Get a track accepted to join a house'}
          />
        </div>

        {offers.length > 0 && (
          <section id="offers" className="mb-10 scroll-mt-24 flex flex-col gap-4">
            {offers.map((offer) => (
              <OfferCard key={offer.submissionId} offer={offer} rights={rights} onRightsSaved={setRights} />
            ))}
          </section>
        )}

        <section id="submissions" className="scroll-mt-24">
          <SubmissionHistory items={submissions} tracks={tracks} view="submissions" />
        </section>

        <section className="mt-12" id="alerts">
          <AlertsPanel initialItems={notifications} />
        </section>
      </AppPage>
    );
  }

  return (
    <AppPage>
      <AppHeader
        eyebrow={firstName ? `Hi ${firstName}` : undefined}
        title="My music"
        description="Every song you have uploaded."
        actions={
          <>
            <Link href="/briefs" className={btn('secondary', 'md')}>
              Find a request
            </Link>
            <UploadTrackButton />
          </>
        }
      />

      {offers.length > 0 && (
        <Link
          href="/dashboard?tab=submissions#offers"
          className="mb-6 flex items-center justify-between gap-4 rounded-2xl border border-[var(--signal-line)] bg-[var(--signal-soft)] px-5 py-3.5 text-[14px] hover:border-[var(--signal)] transition-colors"
        >
          <span>
            {offers.length} accepted {offers.length === 1 ? 'track is' : 'tracks are'} waiting for you to sign on
          </span>
          <span className="text-[var(--signal)] shrink-0">Open submissions →</span>
        </Link>
      )}

      <SubmissionHistory items={submissions} tracks={tracks} view="music" composerName={name} />
    </AppPage>
  );
}

function Stat({ label, value, hint, highlight = false }: { label: string; value: string; hint: string; highlight?: boolean }) {
  return (
    <div className={`${card} p-4 md:p-5`}>
      <p className="text-[13px] text-[var(--text-muted)] flex items-center gap-2">
        {highlight && <span className="w-1.5 h-1.5 rounded-full bg-[var(--signal)]" />}
        {label}
      </p>
      <p className="mt-2 text-[28px] md:text-[32px] font-semibold tracking-[-0.03em] leading-none tabular-nums">{value}</p>
      <p className="mt-2 text-[12px] text-[var(--text-dim)] leading-snug">{hint}</p>
    </div>
  );
}

function SettingRow({
  label,
  value,
  open,
  onToggle,
  children,
}: {
  label: string;
  value: string;
  open: boolean;
  onToggle: () => void;
  children: ReactNode;
}) {
  return (
    <div className="px-5 md:px-6 py-4">
      <div className="flex items-center justify-between gap-4 min-h-10">
        <div className="min-w-0">
          <p className="text-[13px] text-[var(--text-muted)]">{label}</p>
          <p className="text-[14px] text-[var(--text-primary)] truncate">{value}</p>
        </div>
        <button type="button" onClick={onToggle} className={btn(open ? 'ghost' : 'secondary', 'sm')}>
          {open ? 'Cancel' : 'Change'}
        </button>
      </div>
      {open && <div className="mt-4 pb-1 max-w-md">{children}</div>}
    </div>
  );
}

function SaveButton({ saving, children }: { saving: boolean; children: ReactNode }) {
  return (
    <div className="pt-1">
      <button type="submit" disabled={saving} className={btn('primary', 'md')}>
        {saving ? 'Saving…' : children}
      </button>
    </div>
  );
}

function Field({
  label,
  type,
  value,
  onChange,
  autoComplete,
  minLength,
}: {
  label: string;
  type: string;
  value: string;
  onChange: (value: string) => void;
  autoComplete?: string;
  minLength?: number;
}) {
  const id = label.toLowerCase().replace(/\s+/g, '-');
  return (
    <div>
      <label htmlFor={id} className={fieldLabel}>
        {label}
      </label>
      <input
        id={id}
        type={type}
        required
        value={value}
        autoComplete={autoComplete}
        minLength={minLength}
        onChange={(e) => onChange(e.target.value)}
        className={inputClass}
      />
    </div>
  );
}
