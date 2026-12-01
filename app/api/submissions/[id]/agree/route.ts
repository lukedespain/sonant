import { NextResponse, after } from 'next/server';
import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { catalogPartnerById } from '@/lib/partners';
import { sendHandoffEmail, sendSplitConfirmEmail } from '@/lib/email';
import { siteUrl } from '@/lib/site-url';
import { buildSplits, cleanSplitsInput, mergeCollaborators, writeSplits } from '@/lib/splits';
import { submissionFileName } from '@/lib/submission-files';
import { readLibrary, withdrawOtherSends, writeLibrary } from '@/lib/tracks';
import {
  normalizeRights,
  readHandoffs,
  readRights,
  validateRights,
  validateStemsUrl,
} from '@/lib/handoff';

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Sign in first.' }, { status: 401 });

  const body = (await req.json().catch(() => null)) as {
    stemsUrl?: string;
    noStems?: boolean;
    rights?: unknown;
    splits?: unknown;
    agreed?: boolean;
    humanMade?: boolean;
  } | null;
  if (!body?.agreed) return NextResponse.json({ error: 'Agree to the terms to continue.' }, { status: 400 });

  const noStems = body.noStems === true;
  const stemsUrl = noStems ? '' : (body.stemsUrl ?? '').trim();
  const stemsProblem = noStems ? null : validateStemsUrl(stemsUrl);
  if (stemsProblem) return NextResponse.json({ error: stemsProblem }, { status: 400 });

  const rights = normalizeRights(readRights({ rights: body.rights }));
  const rightsProblem = validateRights(rights);
  if (rightsProblem) return NextResponse.json({ error: rightsProblem }, { status: 400 });

  const splitsInput = cleanSplitsInput(body.splits, user.email);
  if ('error' in splitsInput) return NextResponse.json({ error: splitsInput.error }, { status: 400 });

  const admin = createAdminClient();
  const { data: submission } = await admin
    .from('submissions')
    .select('id, user_id, brief_id, status')
    .eq('id', id)
    .maybeSingle();
  if (!submission || submission.user_id !== user.id) {
    return NextResponse.json({ error: 'Submission not found.' }, { status: 404 });
  }
  if (submission.status !== 'accepted') {
    return NextResponse.json({ error: 'This track has not been accepted yet.' }, { status: 400 });
  }

  const { data: fresh } = await admin.auth.admin.getUserById(user.id);
  const handoffs = readHandoffs(fresh?.user?.app_metadata);
  const offer = handoffs[id];
  if (!offer) return NextResponse.json({ error: 'There is no offer on this track.' }, { status: 400 });
  if (offer.agreedAt) return NextResponse.json({ ok: true, agreedAt: offer.agreedAt });

  const partner = catalogPartnerById(offer.catalogId);
  if (partner?.humanMadeOnly && body.humanMade !== true) {
    return NextResponse.json({ error: `${partner.name} only accepts human-made tracks. Confirm the track is not AI-generated.` }, { status: 400 });
  }

  // Splits are saved before the handoff, so a signed track always has them.
  const trackName = await submissionFileName(admin, id);
  const splits = buildSplits({
    submissionId: id,
    composerId: user.id,
    composerEmail: user.email ?? null,
    trackTitle: trackName?.replace(/\.[^/.]+$/, '') || 'Untitled',
    houseName: partner?.name ?? 'Sonant',
    rights,
    ...splitsInput,
  });
  try {
    await writeSplits(admin, splits);
  } catch {
    return NextResponse.json({ error: 'Could not save the splits. Try again.' }, { status: 500 });
  }

  const agreedAt = new Date().toISOString();
  handoffs[id] = { ...offer, agreedAt, stemsUrl: stemsUrl || undefined, noStems, humanMade: body.humanMade === true };

  const { error } = await admin.auth.admin.updateUserById(user.id, {
    user_metadata: {
      ...fresh?.user?.user_metadata,
      rights,
      collaborators: mergeCollaborators(fresh?.user?.user_metadata?.collaborators, splitsInput.cowriters),
    },
    app_metadata: { ...fresh?.user?.app_metadata, handoffs },
  });
  if (error) return NextResponse.json({ error: 'Could not save. Try again.' }, { status: 500 });

  const [{ data: brief }, { data: profile }] = await Promise.all([
    admin.from('briefs').select('generated_content').eq('id', submission.brief_id).maybeSingle(),
    admin.from('profiles').select('full_name').eq('id', user.id).maybeSingle(),
  ]);
  const content = brief?.generated_content as { codename?: string; projectTitle?: string } | null;

  await sendHandoffEmail({
    composerName: (profile as { full_name?: string } | null)?.full_name ?? '',
    composerEmail: user.email ?? '',
    projectName: content?.projectTitle || content?.codename || 'Untitled',
    trackName,
    catalogName: partner?.name ?? 'Sonant',
    humanMade: body.humanMade === true,
    stemsUrl: stemsUrl || null,
    rights,
    splits,
  });

  // Each co-writer confirms their share from a link, no account needed.
  const composerName = (profile as { full_name?: string } | null)?.full_name?.trim() || rights.legalName;
  after(async () => {
    for (const w of splits.writers) {
      if (w.you || !w.email || !w.token) continue;
      await sendSplitConfirmEmail({
        to: w.email,
        cowriterName: w.name,
        composerName,
        trackTitle: splits.trackTitle,
        houseName: splits.houseName,
        share: w.share,
        url: `${siteUrl()}/splits/${id}?t=${w.token}`,
      });
    }
  });

  // The track in My music it came from gets the same stems, so it stops asking for them.
  const library = await readLibrary(admin, user.id);
  const source = library.find((t) => t.sent.some((s) => s.submissionId === id));
  if (source && !source.stemsUrl && !source.noStems) {
    const updated = { ...source, stemsUrl: stemsUrl || '', noStems: noStems || undefined };
    await writeLibrary(admin, user.id, library.map((t) => (t.id === source.id ? updated : t))).catch(() => {});
  }

  // Exclusive terms: the track cannot be taken anywhere else, so its other pending sends come out.
  const withdrawn = partner?.exclusive ? await withdrawOtherSends(admin, user.id, id) : [];

  revalidatePath('/dashboard');
  revalidatePath('/admin');
  return NextResponse.json({ ok: true, agreedAt, withdrawn: withdrawn.map((w) => ({ briefTitle: w.briefTitle, houseName: w.houseName })) });
}
