import type { createAdminClient } from '@/lib/supabase/admin';
import { ADMIN_USER_ID } from '@/lib/admin-ids';
import { CATALOG_PARTNER_LIST, catalogPartnerById } from '@/lib/partners';
import { houseForPartner } from '@/lib/houses';

type AdminClient = ReturnType<typeof createAdminClient>;

/**
 * A house's open catalog: a hidden request the Sonant team can send any
 * scouted track to, when the house wants it but no request fits. Composers
 * never see it or submit to it. Turned on and off from Admin > Scout.
 */
export function isOpenCatalog(content: unknown) {
  return (content as { openCatalog?: unknown } | null)?.openCatalog === true;
}

export type OpenCatalog = { partnerId: string; houseName: string; briefId: string | null; open: boolean };

/** Every house that takes catalog tracks, with its open catalog's state. */
export async function loadOpenCatalogs(admin: AdminClient): Promise<OpenCatalog[]> {
  const { data } = await admin
    .from('briefs')
    .select('id, generated_content')
    .eq('user_id', ADMIN_USER_ID)
    .eq('brief_type', 'catalog');
  const rows = ((data ?? []) as { id: string; generated_content: Record<string, unknown> | null }[]).filter((r) =>
    isOpenCatalog(r.generated_content),
  );
  return CATALOG_PARTNER_LIST.filter((p) => p.listed).map((p) => {
    const row = rows.find((r) => r.generated_content?.catalogId === p.id);
    return { partnerId: p.id, houseName: houseForPartner(p).name, briefId: row?.id ?? null, open: !!row && !row.generated_content?.closedAt };
  });
}

/** Open or close a house's open catalog, making it the first time. */
export async function setOpenCatalog(admin: AdminClient, partnerId: string, open: boolean): Promise<{ error: string } | { briefId: string }> {
  const partner = catalogPartnerById(partnerId);
  if (!partner) return { error: 'Pick a house.' };
  const current = (await loadOpenCatalogs(admin)).find((c) => c.partnerId === partnerId);
  const houseName = houseForPartner(partner).name;

  if (current?.briefId) {
    const { data } = await admin.from('briefs').select('generated_content').eq('id', current.briefId).single();
    const content = { ...((data?.generated_content as Record<string, unknown> | null) ?? {}) };
    if (open) delete content.closedAt;
    else content.closedAt = new Date().toISOString();
    const { error } = await admin.from('briefs').update({ generated_content: content }).eq('id', current.briefId);
    return error ? { error: 'Could not save that.' } : { briefId: current.briefId };
  }
  if (!open) return { error: 'It is already off.' };

  const { data: saved, error } = await admin
    .from('briefs')
    .insert({
      user_id: ADMIN_USER_ID,
      mode: 'brand',
      target: houseName,
      genres: [],
      moods: [],
      status: 'saved',
      brief_type: 'catalog',
      generated_content: {
        openCatalog: true,
        catalogId: partner.id,
        projectTitle: 'Open catalog',
        codename: 'Open catalog',
        summary: `Tracks the Sonant team picked for ${houseName} outside any request.`,
        genres: [],
        moods: [],
      },
    })
    .select('id')
    .single();
  if (error || !saved) return { error: 'Could not turn it on.' };
  return { briefId: saved.id as string };
}
