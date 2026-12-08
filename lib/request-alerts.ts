import type { createAdminClient } from '@/lib/supabase/admin';
import { isSiteAdmin } from '@/lib/admin';
import { houseForBrief, readHiddenHouses } from '@/lib/houses';
import { addNotification } from '@/lib/notifications';
import { sendRequestMatchEmail } from '@/lib/email';
import { siteUrl } from '@/lib/site-url';
import { trackFit } from '@/lib/fit';
import { vocalKind } from '@/lib/tc-briefs';
import { listLibraryOwners, loadLibrary, readLibrary } from '@/lib/tracks';

type AdminClient = ReturnType<typeof createAdminClient>;

/**
 * Tell every composer whose tracks share tags with a new library request.
 * One alert and one email per composer, listing the tracks that fit.
 */
export async function alertMatchingTracks(admin: AdminClient, briefId: string): Promise<number> {
  const { data: brief } = await admin.from('briefs').select('id, genres, moods, generated_content').eq('id', briefId).maybeSingle();
  if (!brief) return 0;
  const c = (brief.generated_content ?? {}) as { projectTitle?: string; codename?: string; tempo?: string; vocals?: string };
  const request = {
    genres: (brief.genres as string[] | null) ?? [],
    moods: (brief.moods as string[] | null) ?? [],
    tempo: c.tempo ?? null,
    vocals: vocalKind(c.vocals),
  };
  const title = c.projectTitle || c.codename || 'A new request';
  const houseRecord = houseForBrief(brief.generated_content);
  const house = houseRecord.name;
  const url = `${siteUrl()}/briefs/${briefId}`;

  let alerted = 0;
  for (const userId of await listLibraryOwners(admin)) {
    const raw = await readLibrary(admin, userId);
    if (!raw.some((t) => trackFit(t, request).length > 0)) continue;
    const fits = (await loadLibrary(admin, userId)).filter(
      (t) => !t.lockedTo && !t.sent.some((s) => s.briefId === briefId) && trackFit(t, request).length > 0,
    );
    if (fits.length === 0) continue;
    const { data: u } = await admin.auth.admin.getUserById(userId);
    if (!u.user || isSiteAdmin(u.user)) continue;
    // They hid this house: no alerts from it.
    if (readHiddenHouses(u.user.app_metadata).includes(houseRecord.slug)) continue;

    const names = fits.map((t) => t.title);
    try {
      await addNotification(admin, userId, {
        type: 'request_match',
        title: `New ${house} request fits ${fits.length === 1 ? 'one of your tracks' : `${fits.length} of your tracks`}`,
        body: `${title}: ${names.slice(0, 3).join(', ')}`,
        href: fits.length === 1 ? `/tracks/${fits[0].id}` : `/briefs/${briefId}`,
      });
      if (u.user.email) await sendRequestMatchEmail({ to: u.user.email, houseName: house, requestTitle: title, trackTitles: names, url });
      alerted += 1;
    } catch (error) {
      console.error('Request match alert failed for', userId, error);
    }
  }
  return alerted;
}
