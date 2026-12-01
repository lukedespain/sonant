import type { createAdminClient } from '@/lib/supabase/admin';
import type { House } from '@/lib/houses';
import type { BriefCard } from '@/components/BriefGrid';
import { readHouseProfile } from '@/lib/house-profile';
import { loadCatalogueBriefs } from '@/lib/tc-briefs';
import { loadProjects, type ProjectSummary } from '@/lib/projects';
import { readCatalogLinks } from '@/lib/catalog-links';

type AdminClient = ReturnType<typeof createAdminClient>;

const WAITING = ['received', 'pending', 'in_review'];

export type HouseProgress = {
  profileDone: boolean;
  requests: BriefCard[];
  projects: ProjectSummary[];
  waiting: number;
  reviewed: number;
  /** Accepted tracks without a link to them in the house catalog yet. */
  needsLink: number;
};

/** Where a house's own team stands: what they have set up and what is waiting on them. */
export async function loadHouseProgress(admin: AdminClient, house: House): Promise<HouseProgress> {
  const [profile, catalog, allProjects] = await Promise.all([
    readHouseProfile(admin, house.slug),
    loadCatalogueBriefs(admin),
    loadProjects(admin),
  ]);
  const requests = catalog.filter((b) => b.house === house.name);
  const projects = allProjects.filter((p) => p.houseSlug === house.slug);

  let waiting = 0;
  let reviewed = 0;
  let needsLink = 0;
  const ids = requests.map((b) => b.id);
  if (ids.length) {
    const { data } = await admin.from('submissions').select('id, status').in('brief_id', ids);
    const rows = (data ?? []) as { id: string; status: string | null }[];
    for (const row of rows) {
      if (row.status === 'withdrawn') continue;
      if (WAITING.includes(row.status ?? 'received')) waiting += 1;
      else reviewed += 1;
    }
    const accepted = rows.filter((r) => r.status === 'accepted').map((r) => r.id);
    const links = await readCatalogLinks(admin, accepted);
    needsLink = accepted.filter((id) => !links[id]).length;
  }
  return { profileDone: !!profile, requests, projects, waiting, reviewed, needsLink };
}
