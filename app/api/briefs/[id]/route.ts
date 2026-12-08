import { NextResponse } from 'next/server';
import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { canManageBrief } from '@/lib/house-staff';
import { classifyBrief } from '@/lib/brief-kind';
import { BRIEF_LIMITS, MAX_DIRECTION, type TextField } from '@/lib/brief-edit';
import { MAX_REFERENCES } from '@/lib/request-form';
import { youtubeIdFor } from '@/lib/youtube-lookup';
import { youtubeSearchUrlForTrack } from '@/lib/youtube-search';
import type { Brief, Reference } from '@/components/BriefDocument';

const TEXT_FIELDS: TextField[] = ['projectTitle', 'project', 'genrePalette', 'emotionalArc', 'tempo', 'key', 'length', 'vocals', 'story', 'ask'];
const ONE_LINE = new Set<string>(['projectTitle', 'genrePalette', 'emotionalArc', 'tempo', 'key', 'track']);

function clean(v: unknown, max: number, oneLine = false): string {
  if (typeof v !== 'string') return '';
  const s = oneLine ? v.replace(/\s*\n+\s*/g, ' ') : v.replace(/\r\n/g, '\n');
  return s.trim().slice(0, max);
}

/**
 * Save edits made on a library request's own page. Only the written parts
 * change: its id, date, cover, deal, and submissions stay as they are.
 */
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Sign in first.' }, { status: 401 });

  const admin = createAdminClient();
  const { data } = await admin.from('briefs').select('id, user_id, brief_type, generated_content').eq('id', id).maybeSingle();
  const row = data as { id: string; user_id: string | null; brief_type: string | null; generated_content: Brief & Record<string, unknown> } | null;
  if (!row || classifyBrief(row) !== 'catalog') return NextResponse.json({ error: 'Brief not found.' }, { status: 404 });
  if (!canManageBrief(user, row.generated_content, 'catalog')) return NextResponse.json({ error: 'You cannot edit this brief.' }, { status: 403 });

  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const old = row.generated_content;
  const next: Brief & Record<string, unknown> = { ...old };

  for (const f of TEXT_FIELDS) next[f] = clean(body[f], BRIEF_LIMITS[f], ONE_LINE.has(f));
  if (!next.projectTitle) return NextResponse.json({ error: 'Give the brief a title.' }, { status: 400 });
  next.codename = next.projectTitle;

  next.direction = (Array.isArray(body.direction) ? body.direction : [])
    .map((d) => clean(d, BRIEF_LIMITS.direction, true))
    .filter(Boolean)
    .slice(0, MAX_DIRECTION);

  // A reference keeps its video and uploaded file unless its name changed.
  const oldRefs = old.references ?? [];
  const draftRefs = (Array.isArray(body.references) ? body.references : []).slice(0, MAX_REFERENCES) as Record<string, unknown>[];
  next.references = (
    await Promise.all(
      draftRefs.map(async (d): Promise<Reference | null> => {
        const track = clean(d.track, BRIEF_LIMITS.track, true);
        if (!track) return null;
        const like = clean(d.like, BRIEF_LIMITS.like) || undefined;
        const avoid = clean(d.avoid, BRIEF_LIMITS.avoid) || undefined;
        const from = typeof d.from === 'number' ? oldRefs[d.from] : undefined;
        // An uploaded file stays with its reference even if the name is changed.
        if (from && (from.track === track || from.audioPath)) {
          // Signed links are added when the page loads and never saved.
          const { audioUrl: _a, downloadUrl: _d, why: _w, ...kept } = from;
          void _a;
          void _d;
          void _w;
          return { ...kept, track, like, avoid };
        }
        const youtubeId = await Promise.race([
          youtubeIdFor(admin, track).catch(() => null),
          new Promise<null>((resolve) => setTimeout(() => resolve(null), 6000)),
        ]);
        return youtubeId
          ? { track, like, avoid, youtubeId, url: `https://www.youtube.com/watch?v=${youtubeId}` }
          : { track, like, avoid, url: youtubeSearchUrlForTrack(track) };
      }),
    )
  ).filter((r): r is Reference => !!r);

  const { error } = await admin.from('briefs').update({ generated_content: next }).eq('id', id);
  if (error) {
    console.error('Saving brief edits failed', error);
    return NextResponse.json({ error: 'Could not save. Try again.' }, { status: 500 });
  }
  revalidatePath(`/briefs/${id}`);
  revalidatePath('/briefs');
  return NextResponse.json({ success: true });
}
