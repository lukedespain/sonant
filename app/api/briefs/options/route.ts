import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { isSiteAdmin } from '@/lib/admin';
import { readRights, validateRights } from '@/lib/handoff';
import { loadCatalogueBriefs, loadPracticeBriefs } from '@/lib/tc-briefs';
import { HOUSES } from '@/lib/houses';
import { CATALOG_PARTNERS } from '@/lib/partners';
import { readLibrary } from '@/lib/tracks';

export type BriefOption = {
  id: string;
  title: string;
  kind: 'catalog' | 'practice';
  house: string;
  mode: string;
  terms: string[];
  exclusive: boolean;
};

/** Briefs a track can be written for, for the upload steps' search. */
export async function GET() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Sign in first.' }, { status: 401 });

  const admin = createAdminClient();
  const [catalog, practice, library] = await Promise.all([
    loadCatalogueBriefs(admin),
    loadPracticeBriefs(admin, user.id),
    readLibrary(admin, user.id),
  ]);
  const partnerFor = (houseName?: string) => {
    const id = HOUSES.find((h) => h.name === houseName)?.partnerId;
    return id ? CATALOG_PARTNERS[id] : null;
  };
  const briefs: BriefOption[] = [
    ...catalog
      .filter((b) => !b.closed)
      .map((b) => {
        const p = partnerFor(b.house);
        return { id: b.id, title: b.title, kind: 'catalog' as const, house: b.house ?? '', mode: b.mode, terms: p?.terms ?? [], exclusive: !!p?.exclusive };
      }),
    ...practice.map((b) => ({ id: b.id, title: b.title, kind: 'practice' as const, house: 'Sonant', mode: b.mode, terms: [], exclusive: false })),
  ];
  return NextResponse.json({
    briefs,
    tracks: library.map((t) => ({ id: t.id, title: t.title })),
    profileReady: isSiteAdmin(user) || validateRights(readRights(user.user_metadata)) === null,
  });
}
