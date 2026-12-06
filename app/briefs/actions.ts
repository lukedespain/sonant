'use server';

import { createClient } from '@/lib/supabase/server';
import { revalidatePath } from 'next/cache';
import { createAdminClient } from '@/lib/supabase/admin';
import { isSiteAdmin } from '@/lib/admin';
import { sendDecisionEmail, sendSubmissionReceivedEmail } from '@/lib/email';
import { addNotification } from '@/lib/notifications';
import { ADMIN_USER_ID } from '@/lib/admin';
import { announceNewBrief, briefDisplayName } from '@/lib/brief-announcements';
import { catalogPartnerById, catalogPartnerFromBrief } from '@/lib/partners';
import { readHandoffs } from '@/lib/handoff';
import { normalizeTagList, tagProblem, withTrackTags } from '@/lib/track-tags';
import { canManageBrief, staffHouseFor } from '@/lib/house-staff';
import { classifyBrief } from '@/lib/brief-kind';
import { houseForBrief } from '@/lib/houses';

type Mode = 'brand' | 'film' | 'games';

interface SaveBriefInput {
  mode: Mode;
  target: string;
  genres: string[];
  moods: string[];
  generatedContent: Record<string, unknown>;
  announce?: boolean;
  /** From the generator: always a practice brief, even when an admin makes it. */
  practice?: boolean;
}

export async function saveBrief(input: SaveBriefInput) {
  const supabase = await createClient();

  const { data: { user } } = await supabase.auth.getUser();

  if (!user) {
    return { error: 'You must be signed in to save briefs.' };
  }

  const { data, error } = await supabase
    .from('briefs')
    .insert({
      user_id: user.id,
      mode: input.mode,
      target: input.target,
      genres: input.genres,
      moods: input.moods,
      generated_content: input.generatedContent,
      status: 'saved',
      ...(input.practice ? { brief_type: 'community' } : {}),
    })
    .select()
    .single();

  if (error) {
    console.error('Save brief error:', error);
    return { error: 'Could not save brief. Please try again.' };
  }

  // Increment briefs_generated_this_month, resetting if we've rolled into a new month.
  try {
    const admin = createAdminClient();
    const now = new Date();

    const { data: profile } = await admin
      .from('profiles')
      .select('briefs_generated_this_month, monthly_reset_date')
      .eq('id', user.id)
      .single();

    const lastReset = profile?.monthly_reset_date ? new Date(profile.monthly_reset_date) : null;
    const shouldReset =
      !lastReset ||
      lastReset.getMonth() !== now.getMonth() ||
      lastReset.getFullYear() !== now.getFullYear();

    const updatePayload: Record<string, unknown> = {
      briefs_generated_this_month: shouldReset ? 1 : (profile?.briefs_generated_this_month ?? 0) + 1,
    };
    if (shouldReset) updatePayload.monthly_reset_date = now.toISOString();

    await admin.from('profiles').update(updatePayload).eq('id', user.id);
  } catch (counterErr) {
    // Counter failure is non-blocking — brief is already saved.
    console.error('Counter update error:', counterErr);
  }

  revalidatePath('/dashboard');
  revalidatePath('/briefs');

  if (input.announce === true && user.id === ADMIN_USER_ID) {
    try {
      const admin = createAdminClient();
      await announceNewBrief({
        admin,
        kind: 'featured',
        briefId: data.id,
        briefName: briefDisplayName(input.generatedContent as { codename?: string }),
      });
    } catch (error) {
      console.error('Featured brief announcement failed:', error);
    }
  }

  return { success: true, briefId: data.id };
}
export async function deleteBrief(briefId: string): Promise<{ error?: string; hasActivity?: boolean }> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: 'Sign in to delete briefs.' };
  if (!briefId) return { error: 'Missing brief.' };

  const admin = createAdminClient();
  const { data: brief } = await admin.from('briefs').select('user_id').eq('id', briefId).maybeSingle();
  if (!brief) return { error: 'Brief not found.' };
  if (!isSiteAdmin(user) && brief.user_id !== user.id) return { error: 'You can only delete your own briefs.' };

  // Tracks and submissions point at the brief, so deleting it would fail (or
  // orphan composers' work). Those briefs get moved to practice instead.
  const [{ count: subCount }, { count: trackCount }] = await Promise.all([
    admin.from('submissions').select('id', { count: 'exact', head: true }).eq('brief_id', briefId),
    admin.from('community_tracks').select('id', { count: 'exact', head: true }).eq('brief_id', briefId),
  ]);
  if ((subCount ?? 0) + (trackCount ?? 0) > 0) {
    return {
      error: 'Composers have tracks or submissions on this brief, so it cannot be deleted.',
      hasActivity: true,
    };
  }

  const { error } = await admin.from('briefs').delete().eq('id', briefId);
  if (error) {
    console.error('Delete brief error:', error);
    return { error: 'Could not delete this brief.' };
  }

  revalidatePath('/briefs');
  return {};
}

export async function moveBriefToPractice(briefId: string): Promise<{ error?: string }> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!isSiteAdmin(user)) return { error: 'Not authorized.' };

  const admin = createAdminClient();
  const { data: brief } = await admin
    .from('briefs')
    .select('brief_type, generated_content')
    .eq('id', briefId)
    .maybeSingle();
  if (!brief) return { error: 'Brief not found.' };
  if (brief.brief_type === 'client') return { error: 'Client briefs cannot move to practice.' };

  const content = { ...((brief.generated_content ?? {}) as Record<string, unknown>) };
  delete content.catalogId;
  delete content.catalog;
  // Practice briefs have no hero image. Keep the URL so a move can be undone by hand.
  if (content.imageUrl) {
    content.archivedImageUrl = content.imageUrl;
    delete content.imageUrl;
  }

  const { error } = await admin
    .from('briefs')
    .update({ brief_type: 'community', generated_content: content })
    .eq('id', briefId);
  if (error) {
    console.error('Move to practice error:', error);
    return { error: 'Could not move this brief.' };
  }

  revalidatePath('/briefs');
  revalidatePath(`/briefs/${briefId}`);
  return {};
}
export async function submitTrack(briefId: string) {
  const supabase = await createClient();

  const { data: { user } } = await supabase.auth.getUser();

  if (!user) {
    return { error: 'You must be signed in to submit a track.' };
  }

  // Confirm the brief exists — admin client bypasses RLS so composers can
  // submit tracks to any brief in the catalog, not just their own.
  const admin = createAdminClient();
  const { data: brief, error: briefError } = await admin
    .from('briefs')
    .select('id, generated_content')
    .eq('id', briefId)
    .single();

  if (briefError || !brief) {
    return { error: 'Brief not found.' };
  }

  const { error } = await supabase
    .from('submissions')
    .insert({
      user_id: user.id,
      brief_id: briefId,
      status: 'received',
    });

  if (error) {
    console.error('Submit track error:', error);
    return { error: 'Could not record submission. Please try again.' };
  }

  // Send the "submission received" email — best-effort, never blocks.
  if (user.email) {
    const projectName =
      (brief as { generated_content?: { codename?: string } })
        ?.generated_content?.codename ?? 'your brief';
    await sendSubmissionReceivedEmail({
      to: user.email,
      projectName,
    });
  }

  revalidatePath(`/briefs/${briefId}`);
  return { success: true };
}

export async function getSubmissionStatus(briefId: string) {
  const supabase = await createClient();

  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;

  const { data } = await supabase
    .from('submissions')
    .select('status, created_at')
    .eq('brief_id', briefId)
    .eq('user_id', user.id)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  return data; // null if no submission, else { status, created_at }
}
export async function setDiscoPlaylistId(briefId: string, playlistId: string) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!isSiteAdmin(user)) return { error: 'Not authorized.' };

  const admin = createAdminClient();
  const { error } = await admin
    .from('briefs')
    .update({ disco_playlist_id: playlistId.trim() || null })
    .eq('id', briefId);

  if (error) return { error: error.message };

  revalidatePath(`/briefs/${briefId}`);
  return { success: true };
}

export async function setDiscoInboxUrl(briefId: string, inboxUrl: string) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!isSiteAdmin(user)) return { error: 'Not authorized.' };

  const trimmed = inboxUrl.trim() || null;
  if (trimmed) {
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
        return { error: 'That does not look like a Disco link.' };
      }
    } catch {
      return { error: 'That does not look like a Disco link.' };
    }
  }

  const admin = createAdminClient();
  const { error } = await admin
    .from('briefs')
    .update({ disco_inbox_url: trimmed })
    .eq('id', briefId);

  if (error) {
    if (/disco_inbox_url/i.test(error.message ?? '')) {
      return { error: 'Run the Disco delivery SQL in the dashboard first.' };
    }
    return { error: error.message };
  }

  revalidatePath(`/briefs/${briefId}`);
  return { success: true };
}

export async function deleteCommunityTrack(trackId: string): Promise<{ error?: string }> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: 'Not authenticated' };

  const admin = createAdminClient();

  const { data: track } = await admin
    .from('community_tracks')
    .select('id, user_id, brief_id, storage_path')
    .eq('id', trackId)
    .single();

  if (!track) return { error: 'Track not found' };
  if (track.user_id !== user.id && !isSiteAdmin(user)) return { error: 'Not authorized' };

  // If this track was set as the brief's featured track, clear the denormalized URL
  // (featured_track_id will be nulled automatically by ON DELETE SET NULL)
  const { data: brief } = await admin
    .from('briefs')
    .select('featured_track_id')
    .eq('id', track.brief_id)
    .single();
  if (brief?.featured_track_id === trackId) {
    await admin.from('briefs').update({ featured_track_url: null }).eq('id', track.brief_id);
  }

  await admin.storage.from('community-tracks').remove([track.storage_path]);

  const { error } = await admin.from('community_tracks').delete().eq('id', trackId);
  if (error) return { error: error.message };

  revalidatePath(`/briefs/${track.brief_id}`);
  revalidatePath(`/profile/${track.user_id}`);
  revalidatePath('/briefs');
  return {};
}

export async function setFeaturedTrack(briefId: string, trackId: string | null): Promise<{ error?: string }> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!isSiteAdmin(user)) return { error: 'Not authorized.' };

  const admin = createAdminClient();

  let trackUrl: string | null = null;
  if (trackId) {
    const { data: track } = await admin
      .from('community_tracks')
      .select('file_url')
      .eq('id', trackId)
      .single();
    if (!track) return { error: 'Track not found.' };
    trackUrl = track.file_url;
  }

  const { error } = await admin
    .from('briefs')
    .update({ featured_track_id: trackId, featured_track_url: trackUrl })
    .eq('id', briefId);

  if (error) return { error: error.message };

  revalidatePath(`/briefs/${briefId}`);
  revalidatePath('/briefs');
  return {};
}

export async function setHomeFeatured(briefId: string, featured: boolean): Promise<{ error?: string }> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!isSiteAdmin(user)) return { error: 'Not authorized.' };

  const admin = createAdminClient();
  const { data: rows } = await admin
    .from('briefs')
    .select('id, generated_content')
    .eq('user_id', ADMIN_USER_ID)
    .neq('brief_type', 'client');

  // Only one brief is featured on the homepage at a time.
  for (const row of rows ?? []) {
    const content = (row.generated_content ?? {}) as Record<string, unknown>;
    const shouldFeature = featured && row.id === briefId;
    if (!!content.homeFeatured === shouldFeature) continue;
    const next = { ...content };
    if (shouldFeature) next.homeFeatured = true;
    else delete next.homeFeatured;
    const { error } = await admin.from('briefs').update({ generated_content: next }).eq('id', row.id);
    if (error) return { error: 'Could not update the homepage brief.' };
  }

  revalidatePath('/');
  revalidatePath('/briefs');
  revalidatePath(`/briefs/${briefId}`);
  return {};
}

/**
 * The library brief a house leads its page with. One per house: starring a
 * brief clears the star from that house's others. Sonant admins and the
 * house's own team can set it.
 */
export async function setHouseFeatured(briefId: string, featured: boolean): Promise<{ error?: string }> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  const admin = createAdminClient();
  const { data: target } = await admin.from('briefs').select('id, user_id, brief_type, generated_content').eq('id', briefId).maybeSingle();
  if (!target || classifyBrief(target) !== 'catalog') return { error: 'Brief not found.' };
  if (!canManageBrief(user, target.generated_content, 'catalog')) return { error: 'Not authorized.' };

  const house = houseForBrief(target.generated_content, 'catalog').slug;
  const { data: rows } = await admin.from('briefs').select('id, brief_type, generated_content').eq('brief_type', 'catalog');
  for (const row of rows ?? []) {
    if (houseForBrief(row.generated_content, 'catalog').slug !== house) continue;
    const content = (row.generated_content ?? {}) as Record<string, unknown>;
    const shouldFeature = featured && row.id === briefId;
    if (!!content.houseFeatured === shouldFeature) continue;
    const next = { ...content };
    if (shouldFeature) next.houseFeatured = true;
    else delete next.houseFeatured;
    const { error } = await admin.from('briefs').update({ generated_content: next }).eq('id', row.id);
    if (error) return { error: 'Could not update the featured brief.' };
  }

  revalidatePath(`/${house}`);
  revalidatePath('/admin');
  return {};
}

export async function setBriefClosed(briefId: string, closed: boolean): Promise<{ error?: string }> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!isSiteAdmin(user)) return { error: 'Not authorized.' };

  const admin = createAdminClient();
  const { data: brief } = await admin.from('briefs').select('generated_content').eq('id', briefId).maybeSingle();
  if (!brief) return { error: 'Brief not found.' };

  const content = { ...((brief.generated_content ?? {}) as Record<string, unknown>) };
  if (closed) content.closedAt = new Date().toISOString();
  else delete content.closedAt;

  const { error } = await admin.from('briefs').update({ generated_content: content }).eq('id', briefId);
  if (error) return { error: 'Could not update this brief.' };

  revalidatePath('/briefs');
  revalidatePath(`/briefs/${briefId}`);
  return {};
}

export type SubmissionDecision = 'sent_to_catalog' | 'accepted' | 'not_accepted';

export async function recordDecision(input: {
  submissionId: string;
  decision: SubmissionDecision;
  feedback: string;
  catalogId?: string;
  /** Genres and moods the track nails. Required when accepting. */
  tags?: { genres: string[]; moods: string[] };
}) {
  let params = input;
  const { submissionId, decision, feedback } = params;
  const tags = params.tags
    ? { genres: normalizeTagList(params.tags.genres), moods: normalizeTagList(params.tags.moods) }
    : null;

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  const admin = createAdminClient();
  // House staff can decide on submissions to their own house only, and only into their own catalog.
  const staffHouse = isSiteAdmin(user) ? null : staffHouseFor(user);
  if (!isSiteAdmin(user)) {
    if (!staffHouse) return { error: 'Not authorized.' };
    const { data: sub } = await admin.from('submissions').select('brief_id').eq('id', submissionId).maybeSingle();
    const { data: b } = sub
      ? await admin.from('briefs').select('user_id, brief_type, generated_content').eq('id', sub.brief_id).maybeSingle()
      : { data: null };
    if (!b || !canManageBrief(user, b.generated_content, classifyBrief(b))) return { error: 'Not authorized.' };
    if (staffHouse.partnerId) params = { ...params, catalogId: staffHouse.partnerId };
  }
  if (decision === 'accepted') {
    const problem = tags ? tagProblem(tags) : 'Tag the genres and moods this track nails first.';
    if (problem) return { error: problem };
  }

  const { data: before } = await admin
    .from('submissions')
    .select('status')
    .eq('id', submissionId)
    .maybeSingle();
  const wasSent = before?.status === 'sent_to_catalog';
  if (before?.status === 'withdrawn') {
    return { error: 'The composer signed this track to another house on exclusive terms, so it was withdrawn.' };
  }

  const { data: submission, error: updateError } = await admin
    .from('submissions')
    .update({ status: decision, feedback: feedback.trim() })
    .eq('id', submissionId)
    .select('brief_id, user_id')
    .single();

  if (updateError || !submission) {
    console.error('recordDecision update error:', updateError);
    return { error: 'Could not update submission.' };
  }

  const { data: brief } = await admin
    .from('briefs')
    .select('generated_content')
    .eq('id', submission.brief_id)
    .single();

  const { data: composer } = await admin.auth.admin.getUserById(submission.user_id);

  const content = brief?.generated_content as { codename?: string; projectTitle?: string } | null;
  const projectName = content?.projectTitle || content?.codename || 'your brief';
  // The catalog comes from the admin's pick, then any earlier pick stored on the
  // composer's handoff, then the brief itself. It can differ from the brief.
  const handoffs = readHandoffs(composer?.user?.app_metadata);
  const existing = handoffs[submissionId];
  const partner =
    catalogPartnerById(params.catalogId) ??
    catalogPartnerById(existing?.catalogId) ??
    catalogPartnerFromBrief(brief?.generated_content);
  const catalogName = partner?.name ?? 'Sonant';

  // One write for the handoff and the tags, so neither overwrites the other.
  let nextMeta: Record<string, unknown> | null = null;
  if (decision !== 'not_accepted' && composer?.user && !existing?.agreedAt) {
    const next = {
      ...existing,
      catalogId: partner?.id ?? 'sonant',
      offeredAt: decision === 'accepted' ? existing?.offeredAt || new Date().toISOString() : existing?.offeredAt ?? '',
    };
    if (next.catalogId !== existing?.catalogId || next.offeredAt !== existing?.offeredAt) {
      handoffs[submissionId] = next;
      nextMeta = { ...composer.user.app_metadata, handoffs };
    }
  }
  if (decision === 'accepted' && tags && composer?.user) {
    nextMeta = withTrackTags(nextMeta ?? composer.user.app_metadata, submissionId, tags);
  }
  if (nextMeta && composer?.user) {
    const { error: metaError } = await admin.auth.admin.updateUserById(submission.user_id, {
      app_metadata: nextMeta,
    });
    if (metaError) console.error('Could not save the catalog or tags for this submission:', metaError);
  }
  const composerEmail = composer?.user?.email;

  if (composerEmail) {
    await sendDecisionEmail({
      to: composerEmail,
      projectName,
      catalogName,
      decision,
      wasSent,
      feedback,
    });
  }

  const notification =
    decision === 'sent_to_catalog'
      ? { type: 'catalog_sent' as const, title: `Sent to ${catalogName}`, body: `${projectName} is with ${catalogName} for a decision.` }
      : decision === 'accepted'
        ? { type: 'catalog_accepted' as const, title: `Accepted by ${catalogName}`, body: `${projectName} was accepted by ${catalogName}.` }
        : {
            type: 'catalog_reviewed' as const,
            title: 'Not selected this time',
            body: feedback.trim() ? `Notes are ready on your track for ${projectName}.` : `Your track for ${projectName} was not selected this time.`,
          };

  try {
    await addNotification(admin, submission.user_id, { ...notification, href: decision === 'accepted' ? '/dashboard#offers' : `/dashboard#submission-${submissionId}` });
  } catch (error) {
    console.error('Catalog notification failed:', error);
  }

  revalidatePath('/admin');
  revalidatePath('/submissions-admin');
  revalidatePath('/submissions');
  revalidatePath('/dashboard');
  revalidatePath('/music');
  revalidatePath(`/profile/${submission.user_id}`);
  return { success: true };
}

export async function setTrackVisibility(trackId: string, isPublic: boolean): Promise<{ error?: string }> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: 'Not authenticated' };

  const admin = createAdminClient();
  const { data: track } = await admin
    .from('community_tracks')
    .select('id, user_id, brief_id')
    .eq('id', trackId)
    .single();

  if (!track) return { error: 'Track not found' };
  if (track.user_id !== user.id && !isSiteAdmin(user)) return { error: 'Not authorized' };

  const { setTrackPublic } = await import('@/lib/track-privacy');
  try {
    await setTrackPublic(trackId, isPublic);
  } catch (err) {
    return { error: err instanceof Error ? err.message : 'Could not update visibility' };
  }

  revalidatePath(`/briefs/${track.brief_id}`);
  revalidatePath(`/profile/${track.user_id}`);
  return {};
}
/** Hide a practice brief from the Practice list, or show it again. The link keeps working. */
export async function setPracticeHidden(briefId: string, hidden: boolean): Promise<{ error?: string }> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!isSiteAdmin(user)) return { error: 'Not authorized.' };

  const admin = createAdminClient();
  const { data: brief } = await admin.from('briefs').select('generated_content').eq('id', briefId).maybeSingle();
  if (!brief) return { error: 'Brief not found.' };
  const content = { ...((brief.generated_content ?? {}) as Record<string, unknown>) };
  if (hidden) content.practiceHidden = true;
  else delete content.practiceHidden;
  const { error } = await admin.from('briefs').update({ generated_content: content }).eq('id', briefId);
  if (error) return { error: 'Could not save that.' };
  revalidatePath('/practice');
  revalidatePath(`/briefs/${briefId}`);
  return {};
}
