import type { createAdminClient } from '@/lib/supabase/admin';
import { ADMIN_USER_ID } from '@/lib/admin-ids';
import { catalogPartnerFromBrief } from '@/lib/partners';
import type { BriefCard } from '@/components/BriefGrid';
import { briefArtText } from '@/lib/brief-art';
import { houseForBrief } from '@/lib/houses';
import { isOpenCatalog } from '@/lib/open-catalog';

type AdminClient = ReturnType<typeof createAdminClient>;

type Row = {
  id: string;
  mode: string | null;
  genres: string[] | null;
  moods: string[] | null;
  created_at: string;
  generated_content: {
    projectTitle?: string;
    codename?: string;
    logline?: string;
    project?: string;
    imageUrl?: string;
    homeFeatured?: boolean;
    houseFeatured?: boolean;
    vocals?: string;
    tempo?: string;
    references?: { track?: string }[];
  } | null;
};

const FIELDS = 'id, mode, genres, moods, created_at, generated_content';

/** Briefs describe vocals in free text; boil it down for the filter. */
export function vocalKind(raw: string | undefined): 'Instrumental' | 'Vocals' | 'Either' | null {
  if (!raw) return null;
  const t = raw.toLowerCase();
  if (/instrumental or vocal|either|optional/.test(t)) return 'Either';
  if (t.startsWith('instrumental') || /no (vocals|singing)/.test(t)) return 'Instrumental';
  if (/vocal|sung|singing|lyric/.test(t)) return 'Vocals';
  return null;
}

function toCard(row: Row, closed = false): BriefCard {
  const c = row.generated_content ?? {};
  return {
    id: row.id,
    title: c.projectTitle || c.codename || 'Untitled',
    logline: c.logline || c.project || '',
    imageUrl: c.imageUrl ?? null,
    artText: briefArtText(c),
    mode: row.mode ?? '',
    genres: row.genres ?? [],
    moods: row.moods ?? [],
    createdAt: row.created_at,
    closed,
    featured: !!c.homeFeatured,
    houseFeatured: !!c.houseFeatured,
    vocals: vocalKind(c.vocals),
    tempo: c.tempo ?? null,
    references: (c.references ?? []).map((r) => r.track ?? '').filter(Boolean),
  };
}

/** House catalog briefs, starred brief first, then newest. */
export async function loadCatalogueBriefs(admin: AdminClient): Promise<BriefCard[]> {
  const { data } = await admin
    .from('briefs')
    .select(FIELDS)
    .eq('user_id', ADMIN_USER_ID)
    .eq('brief_type', 'catalog')
    .order('created_at', { ascending: false })
    .returns<Row[]>();
  // Old Sonant-catalog briefs stay hidden while the Sonant catalog is unlisted.
  // Open catalogs are hidden requests only the Sonant team sends to.
  const rows = (data ?? []).filter((r) => catalogPartnerFromBrief(r.generated_content)?.id !== 'sonant' && !isOpenCatalog(r.generated_content));
  const starred = rows.filter((r) => r.generated_content?.homeFeatured);
  return [...starred, ...rows.filter((r) => !r.generated_content?.homeFeatured)].map((r) => ({
    ...toCard(r),
    house: houseForBrief(r.generated_content).name,
  }));
}

/**
 * Practice briefs for the Sonant house: everything composers generated, plus
 * catalog briefs moved down to practice. The viewer's own come first.
 */
export async function loadPracticeBriefs(admin: AdminClient, viewerId?: string | null): Promise<BriefCard[]> {
  const { data } = await admin
    .from('briefs')
    .select(`${FIELDS}, user_id`)
    .or(`user_id.neq.${ADMIN_USER_ID},brief_type.eq.community`)
    .neq('brief_type', 'client')
    .order('created_at', { ascending: false })
    .limit(80)
    .returns<(Row & { user_id: string | null })[]>();
  // Hidden by an admin: off the list for everyone but the composer who made it.
  const rows = (data ?? []).filter((r) => !(r.generated_content as { practiceHidden?: boolean } | null)?.practiceHidden || r.user_id === viewerId);
  const mine = viewerId ? rows.filter((r) => r.user_id === viewerId) : [];
  const rest = viewerId ? rows.filter((r) => r.user_id !== viewerId) : rows;
  return [...mine, ...rest].map((r) => ({ ...toCard(r), house: 'Sonant', mine: !!viewerId && r.user_id === viewerId }));
}
