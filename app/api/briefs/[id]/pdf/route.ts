import { createElement } from 'react';
import { after } from 'next/server';
import { recordBriefDownload } from '@/lib/brief-downloads';
import { renderToBuffer } from '@react-pdf/renderer';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { classifyBrief } from '@/lib/brief-kind';
import { isInvited } from '@/lib/projects';
import { canManageBrief } from '@/lib/house-staff';
import { ndaBlocks } from '@/lib/nda';
import { CATALOG_PARTNERS, catalogPartnerFromBrief } from '@/lib/partners';
import { readFile } from 'node:fs/promises';
import { briefKindLabel, type Brief } from '@/components/BriefDocument';
import BriefPdf, { SONANT_MARK_PATH, TC_MARK_PATH } from '@/lib/pdf/BriefPdf';
import { SONANT_HOUSE, houseForBrief } from '@/lib/houses';

export const runtime = 'nodejs';

function fileName(house: string, title: string) {
  const clean = title.replace(/[^\w\s&-]+/g, '').replace(/\s+/g, ' ').trim().slice(0, 80) || 'Brief';
  return `${house} - ${clean}.pdf`;
}

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const admin = createAdminClient();
  const { data: row } = await admin
    .from('briefs')
    .select('id, user_id, brief_type, generated_content')
    .eq('id', id)
    .maybeSingle();
  if (!row) return new Response('Brief not found.', { status: 404 });

  const kind = classifyBrief(row);
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  // Count practice and library downloads, so the admin Sign-ups view can see who is using briefs.
  if (user && (kind === 'community' || kind === 'catalog')) {
    after(() => recordBriefDownload(admin, user.id, id, kind === 'community' ? 'practice' : 'library'));
  }
  if (kind === 'client') {
    const manages = !!user && canManageBrief(user, row.generated_content, 'client');
    const allowed = manages || (!!user && isInvited(row.generated_content, user.id));
    if (!allowed) return new Response('Invited composers only.', { status: 403 });
    if (!manages && (await ndaBlocks(admin, user!.id, id, row.generated_content))) {
      return new Response('Sign the NDA on the project page first.', { status: 403 });
    }
  }

  const brief = row.generated_content as Brief;
  const partner = kind === 'catalog' ? catalogPartnerFromBrief(brief) ?? CATALOG_PARTNERS['thought-collective'] : null;
  const kindLabel = briefKindLabel(brief, kind === 'catalog');

  // The portal shows generated artwork instead of stored images, so the PDF goes without one.
  const image = null;
  const house = kind === 'community' ? SONANT_HOUSE : houseForBrief(brief, kind);
  const sonant = house.mark === 'sonant';
  const mark = await readFile(sonant ? SONANT_MARK_PATH : TC_MARK_PATH).catch(() => null);
  const site = house.site ? house.site.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '') : 'sonant.ac';
  const pdf = await renderToBuffer(
    createElement(BriefPdf, { brief, partner, kindLabel, image, mark, house: { name: house.name, site, sonant } }) as Parameters<
      typeof renderToBuffer
    >[0],
  );

  const title = brief.projectTitle || brief.codename || 'Brief';
  return new Response(new Uint8Array(pdf), {
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="${fileName(house.name, title)}"`,
      'Cache-Control': 'private, no-store',
    },
  });
}
