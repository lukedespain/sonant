import type { User } from '@supabase/supabase-js';
import type { createAdminClient } from '@/lib/supabase/admin';
import { isSiteAdmin } from '@/lib/admin';
import { staffHouseFor } from '@/lib/house-staff';
import { readSound } from '@/lib/sound';
import { listLibraryOwners } from '@/lib/tracks';
import { readBriefDownloads } from '@/lib/brief-downloads';
import { cleanSource } from '@/lib/signup-source';

type AdminClient = ReturnType<typeof createAdminClient>;

/** The steps a new composer takes, in the order we hope they take them. */
export const FUNNEL_STEPS = [
  { key: 'signedUp', label: 'Signed up', hint: 'Made an account.' },
  { key: 'confirmed', label: 'Confirmed email', hint: 'Tapped the link in the confirmation email.' },
  { key: 'sound', label: 'Picked a sound', hint: 'Told us the genres and moods they write.' },
  { key: 'downloaded', label: 'Downloaded a brief', hint: 'Downloaded a practice or library brief PDF. Counted from 8 Dec 2026.' },
  { key: 'practice', label: 'Made a practice brief', hint: 'Generated at least one practice brief.' },
  { key: 'uploaded', label: 'Uploaded a track', hint: 'Has a track in My music or sent one to a brief.' },
  { key: 'submitted', label: 'Sent to a brief', hint: 'Sent a track to a library brief or client project.' },
  { key: 'accepted', label: 'Accepted', hint: 'A house took one of their tracks.' },
] as const;

export type StepKey = (typeof FUNNEL_STEPS)[number]['key'];

export type FunnelPerson = {
  id: string;
  name: string;
  email: string;
  joinedAt: string;
  lastSeenAt: string | null;
  /** Signed in again at least a day after joining. */
  cameBack: boolean;
  steps: Record<StepKey, boolean>;
  /** The furthest step reached, by the order above. */
  furthest: StepKey;
  /** The ?from= tag they arrived with, like "tpe". */
  source: string | null;
};

export type Funnel = {
  people: FunnelPerson[];
  counts: Record<StepKey, number>;
  cameBack: number;
  /** Every source in the period, with how many signed up from it. "none" is no tag. */
  sources: { id: string; count: number }[];
};

async function allUsers(admin: AdminClient): Promise<User[]> {
  const out: User[] = [];
  for (let page = 1; ; page++) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) throw error;
    out.push(...data.users);
    if (data.users.length < 1000) return out;
  }
}

/**
 * Where composers who signed up since `sinceDays` ago got to. Sonant admins and
 * house staff are left out: they are not composers finding their way in.
 */
export async function loadFunnel(admin: AdminClient, sinceDays: number | null, source?: string | null): Promise<Funnel> {
  const cutoff = sinceDays ? Date.now() - sinceDays * 86_400_000 : 0;
  const users = (await allUsers(admin)).filter(
    (u) => !isSiteAdmin(u) && !staffHouseFor(u) && new Date(u.created_at).getTime() >= cutoff,
  );
  const ids = users.map((u) => u.id);

  const [{ data: practice }, { data: subs }, owners] = await Promise.all([
    ids.length
      ? admin.from('briefs').select('user_id').eq('brief_type', 'community').in('user_id', ids)
      : Promise.resolve({ data: [] as { user_id: string }[] }),
    ids.length
      ? admin.from('submissions').select('user_id, status').in('user_id', ids)
      : Promise.resolve({ data: [] as { user_id: string; status: string }[] }),
    listLibraryOwners(admin),
  ]);
  const madePractice = new Set((practice ?? []).map((b) => b.user_id));
  const submitted = new Set((subs ?? []).map((s) => s.user_id));
  const accepted = new Set((subs ?? []).filter((s) => s.status === 'accepted').map((s) => s.user_id));
  const hasLibrary = new Set(owners);

  const everyone: FunnelPerson[] = users.map((u) => {
    const steps: Record<StepKey, boolean> = {
      signedUp: true,
      confirmed: !!u.email_confirmed_at,
      sound: (() => {
        const s = readSound(u.user_metadata);
        return s.genres.length + s.moods.length > 0;
      })(),
      downloaded: (() => {
        const d = readBriefDownloads(u.app_metadata);
        return Object.keys(d.practice ?? {}).length + Object.keys(d.library ?? {}).length > 0;
      })(),
      practice: madePractice.has(u.id),
      uploaded: hasLibrary.has(u.id) || submitted.has(u.id),
      submitted: submitted.has(u.id),
      accepted: accepted.has(u.id),
    };
    const furthest = [...FUNNEL_STEPS].reverse().find((s) => steps[s.key])!.key;
    const joined = new Date(u.created_at).getTime();
    const seen = u.last_sign_in_at ? new Date(u.last_sign_in_at).getTime() : 0;
    const name = typeof u.user_metadata?.full_name === 'string' && u.user_metadata.full_name.trim() ? u.user_metadata.full_name.trim() : '';
    return {
      id: u.id,
      name,
      email: u.email ?? '',
      joinedAt: u.created_at,
      lastSeenAt: u.last_sign_in_at ?? null,
      cameBack: seen - joined > 86_400_000,
      steps,
      furthest,
      source: cleanSource(u.user_metadata?.signup_source),
    };
  });
  everyone.sort((a, b) => b.joinedAt.localeCompare(a.joinedAt));

  const tally = new Map<string, number>();
  for (const p of everyone) tally.set(p.source ?? 'none', (tally.get(p.source ?? 'none') ?? 0) + 1);
  const sources = [...tally].map(([id, count]) => ({ id, count })).sort((a, b) => b.count - a.count);
  const people = source ? everyone.filter((p) => (p.source ?? 'none') === source) : everyone;

  const counts = Object.fromEntries(FUNNEL_STEPS.map((s) => [s.key, people.filter((p) => p.steps[s.key]).length])) as Record<StepKey, number>;
  return { people, counts, cameBack: people.filter((p) => p.cameBack).length, sources };
}
