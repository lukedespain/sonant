import type { createAdminClient } from '@/lib/supabase/admin';
import type { House } from '@/lib/houses';
import type { BriefCard } from '@/components/BriefGrid';
import { readHouseProfile } from '@/lib/house-profile';
import { loadCatalogueBriefs } from '@/lib/tc-briefs';
import { loadProjects, type ProjectSummary } from '@/lib/projects';

type AdminClient = ReturnType<typeof createAdminClient>;

const WAITING = ['received', 'pending', 'in_review'];

export type HouseProgress = {
  profileDone: boolean;
  requests: BriefCard[];
  projects: ProjectSummary[];
  waiting: number;
  reviewed: number;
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
  const ids = requests.map((b) => b.id);
  if (ids.length) {
    const { data } = await admin.from('submissions').select('status').in('brief_id', ids);
    for (const row of (data ?? []) as { status: string | null }[]) {
      if (WAITING.includes(row.status ?? 'received')) waiting += 1;
      else reviewed += 1;
    }
  }
  return { profileDone: !!profile, requests, projects, waiting, reviewed };
}
