import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { isAdminView } from '@/lib/admin-view';
import { isSiteAdmin } from '@/lib/admin';
import { canManageBrief, staffHouseFor } from '@/lib/house-staff';
import { classifyBrief } from '@/lib/brief-kind';
import {
  loadVersions,
  markThreadRead,
  matchComposers,
  readInvites,
  readThread,
  toProjectSummary,
  unreadFor,
} from '@/lib/projects';
import BriefDocument, { type Brief } from '@/components/BriefDocument';
import SubmitTrackModal from '@/components/SubmitTrackModal';
import { AdminMenu, DownloadBriefButton } from '@/components/BriefActions';
import CloseBriefButton from '@/components/CloseBriefButton';
import BriefArt from '@/components/BriefArt';
import DeleteBriefButton from '@/components/DeleteBriefButton';
import VersionList from '@/components/projects/VersionList';
import UseTrackModal from '@/components/projects/UseTrackModal';
import AddVersionMenu, { MENU_ITEM } from '@/components/projects/AddVersionMenu';
import { loadLibrary, usableForHouse } from '@/lib/tracks';
import ProjectThread from '@/components/projects/ProjectThread';
import InvitePanel from '@/components/projects/InvitePanel';
import Segmented from '@/components/Segmented';
import { AppPage, SectionHeader, StatusPill, btn, card } from '@/components/ui';
import { IconChevronLeft, IconLock } from '@/components/shell/icons';
import NdaGate from '@/components/projects/NdaGate';
import NdaDocument, { type NdaView } from '@/components/projects/NdaDocument';
import ProjectNdaSetting from '@/components/projects/ProjectNdaSetting';
import { houseForBrief } from '@/lib/houses';
import {
  ndaFileUrl,
  readHouseNda,
  readProjectNda,
  readSignatures,
  requiredNda,
  signatureFor,
  standardNda,
  type NdaDoc,
  type NdaSignature,
} from '@/lib/nda';

type View = 'workspace' | 'brief' | 'invite' | 'nda';

async function ndaView(admin: ReturnType<typeof createAdminClient>, doc: NdaDoc): Promise<NdaView> {
  if (doc.kind === 'standard') return { kind: 'standard', ...standardNda(doc.houseName) };
  return {
    kind: 'file',
    title: doc.scope === 'project' ? 'The client’s NDA for this project' : `${doc.houseName}’s NDA`,
    fileName: doc.fileName ?? 'NDA.pdf',
    url: doc.path ? await ndaFileUrl(admin, doc.path) : null,
  };
}

function signedDate(iso: string) {
  return new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}

function Fact({ label, value }: { label: string; value: string | null }) {
  if (!value) return null;
  return (
    <div className="flex items-baseline justify-between gap-4 py-2.5">
      <dt className="text-[13px] text-[var(--text-muted)]">{label}</dt>
      <dd className="text-[14px] text-right">{value}</dd>
    </div>
  );
}

export default async function ProjectPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ view?: string; composer?: string }>;
}) {
  const { id } = await params;
  const { view: rawView, composer: rawComposer } = await searchParams;

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect(`/login?redirect=/projects/${id}`);

  const admin = createAdminClient();
  const { data: row } = await admin
    .from('briefs')
    .select('id, brief_type, user_id, created_at, genres, moods, generated_content')
    .eq('id', id)
    .maybeSingle();
  if (!row) notFound();
  if (classifyBrief(row) !== 'client') redirect(`/briefs/${id}`);

  // House staff run their own house's projects like an admin does.
  const staffHouse = staffHouseFor(user);
  const isAdmin = (await isAdminView(user)) || (!!staffHouse && canManageBrief(user, row.generated_content, 'client'));
  const project = toProjectSummary(row);
  const invites = readInvites(row.generated_content);
  const invited = invites.some((i) => i.composerId === user.id);

  if (!isAdmin && !invited) {
    return (
      <AppPage width="narrow">
        <div className="mt-10 rounded-3xl border border-[var(--border-card)] bg-[var(--bg-card)] px-6 py-14 md:py-20 text-center">
          <div className="mx-auto mb-6 w-12 h-12 rounded-full bg-[var(--signal-soft)] text-[var(--signal)] flex items-center justify-center">
            <IconLock size={18} />
          </div>
          <h1 className="text-[26px] md:text-[30px] font-semibold tracking-[-0.03em]">This project is invite only</h1>
          <p className="mt-3 text-[15px] text-[var(--text-muted)] leading-relaxed max-w-sm mx-auto">
            We send client projects to roster composers whose accepted tracks fit the job. Yours will show up in Client projects.
          </p>
          <Link href="/projects" className={btn('primary', 'md', 'mt-8')}>
            Go to Projects
          </Link>
        </div>
      </AppPage>
    );
  }

  // Invited composers sign the house's (or the client's) NDA before anything about the job shows.
  const nda = await requiredNda(admin, id, row.generated_content);
  const mySignature: NdaSignature | null = !isAdmin && nda ? signatureFor(await readSignatures(admin, user.id), nda) : null;
  if (!isAdmin && nda && !mySignature) {
    const { data: me } = await admin.from('profiles').select('full_name').eq('id', user.id).maybeSingle();
    return (
      <AppPage>
        <div className="no-print mb-6">
          <Link
            href="/projects"
            className="inline-flex items-center gap-1.5 h-8 pl-2 pr-3 -ml-2 rounded-full text-[13px] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--accent-soft)] transition-colors"
          >
            <IconChevronLeft size={14} /> All client projects
          </Link>
        </div>
        <NdaGate
          projectId={id}
          title={project.title}
          houseName={nda.houseName}
          facts={[project.deadline ? `Due ${project.deadline}` : null, project.demoFee ? `Demo fee ${project.demoFee}` : null].filter((x): x is string => !!x)}
          nda={await ndaView(admin, nda)}
          perProject={nda.scope === 'project'}
          defaultName={(me as { full_name?: string | null } | null)?.full_name?.trim() ?? ''}
        />
      </AppPage>
    );
  }

  const brief = row.generated_content as Brief;
  const baseHref = `/projects/${id}`;

  // Admins look at one composer's workspace at a time.
  const composerIds = invites.map((i) => i.composerId);
  const { data: profileRows } = composerIds.length
    ? await admin.from('profiles').select('id, full_name, email').in('id', composerIds)
    : { data: [] };
  const names = new Map(
    ((profileRows ?? []) as { id: string; full_name: string | null; email: string | null }[]).map((p) => [
      p.id,
      p.full_name?.trim() || p.email?.split('@')[0] || 'Composer',
    ]),
  );

  const allVersions = isAdmin ? await loadVersions(admin, id) : await loadVersions(admin, id, user.id);
  // A composer who has not sent anything yet starts on the brief; after that, the workspace.
  const view: View =
    rawView === 'brief'
      ? 'brief'
      : rawView === 'workspace'
        ? 'workspace'
        : rawView === 'invite' && isAdmin
          ? 'invite'
          : rawView === 'nda' && mySignature
            ? 'nda'
            : !isAdmin && allVersions.length === 0
              ? 'brief'
              : 'workspace';
  const threads = isAdmin
    ? new Map(await Promise.all(composerIds.map(async (cid) => [cid, await readThread(admin, id, cid)] as const)))
    : null;
  // The house sees who has signed, so it knows why someone has not opened the brief yet.
  const signedBy = isAdmin && nda
    ? new Map(await Promise.all(composerIds.map(async (cid) => [cid, signatureFor(await readSignatures(admin, cid), nda)] as const)))
    : null;
  let ndaSetting: { houseLabel: string | null; own: { fileName: string; url: string | null } | null } | null = null;
  if (isAdmin && view === 'invite') {
    const house = houseForBrief(row.generated_content, 'client');
    const houseNda = await readHouseNda(admin, house.slug);
    const own = readProjectNda(row.generated_content);
    ndaSetting = {
      houseLabel:
        houseNda.mode === 'off' ? null : houseNda.mode === 'custom' ? `${house.name}’s NDA` : `${house.name}’s standard NDA`,
      own: own ? { fileName: own.fileName, url: await ndaFileUrl(admin, own.path) } : null,
    };
  }

  const activeComposer = isAdmin
    ? (rawComposer && composerIds.includes(rawComposer) ? rawComposer : null) ??
      composerIds.find((cid) => threads && unreadFor(threads.get(cid)!, 'admin') > 0) ??
      composerIds.find((cid) => allVersions.some((v) => v.composerId === cid)) ??
      composerIds[0] ??
      null
    : user.id;

  let thread = activeComposer
    ? isAdmin
      ? threads!.get(activeComposer)!
      : await readThread(admin, id, activeComposer)
    : null;
  if (thread && activeComposer && view === 'workspace') {
    thread = await markThreadRead(admin, id, activeComposer, isAdmin ? 'admin' : 'composer');
  }
  const versions = activeComposer ? allVersions.filter((v) => v.composerId === activeComposer) : [];
  const versionNames = Object.fromEntries(versions.map((v) => [v.id, v.trackName]));
  const matches = view === 'invite' ? await matchComposers(admin, { genres: project.genres, moods: project.moods }, isSiteAdmin(user) ? null : staffHouse?.partnerId) : [];

  // Tracks in My music that can go on this house's project: not exclusive to another house.
  const projectHouse = houseForBrief(row.generated_content, 'client');
  const sourceTracks =
    !isAdmin && !project.closed
      ? (await loadLibrary(admin, user.id))
          .filter((t) => usableForHouse(t, projectHouse.slug))
          .map((t) => ({
            id: t.id,
            title: t.title,
            tags: [...t.genres, ...t.moods].slice(0, 3),
            signedTo: t.sentTo.find((s) => s.status === 'accepted' && !s.project)?.houseName ?? null,
          }))
      : [];
  // One button: upload a new track, or (when there is one that can go here) use a track from My music.
  const menuItem = (title: string, hint: string) => (
    <>
      <span className="font-medium">{title}</span>
      <span className="text-[12px] text-[var(--text-dim)]">{hint}</span>
    </>
  );
  const addLabel = versions.length > 0 ? 'Send a revision' : 'Submit a demo';
  const uploadButton =
    isAdmin || project.closed ? null : sourceTracks.length > 0 ? (
      <AddVersionMenu label={addLabel}>
        <SubmitTrackModal
          briefId={id}
          projectName={project.title}
          alreadySubmitted={versions.length > 0}
          mode="project"
          triggerLabel={menuItem(versions.length > 0 ? 'Upload a new file' : 'Upload a new track', versions.length > 0 ? 'An MP3 or WAV, after the notes' : 'An MP3 or WAV written for this project')}
          triggerClassName={MENU_ITEM}
        />
        <UseTrackModal
          projectId={id}
          projectName={project.title}
          tracks={sourceTracks}
          className={MENU_ITEM}
          label={menuItem('Use a track from My music', 'Send it as it is, or your edit of it')}
        />
      </AddVersionMenu>
    ) : (
      <SubmitTrackModal
        briefId={id}
        projectName={project.title}
        alreadySubmitted={versions.length > 0}
        mode="project"
        triggerLabel={addLabel}
        triggerClassName={btn('accent', 'md')}
      />
    );

  return (
    <AppPage>
      <div className="no-print flex items-center justify-between gap-3 mb-6">
        <Link
          href="/projects"
          className="inline-flex items-center gap-1.5 h-8 pl-2 pr-3 -ml-2 rounded-full text-[13px] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--accent-soft)] transition-colors"
        >
          <IconChevronLeft size={14} /> All client projects
        </Link>
        {isAdmin && (
          <AdminMenu>
            <CloseBriefButton briefId={id} closed={!!brief.closedAt} />
            <DeleteBriefButton briefId={id} redirectPath="/projects" />
          </AdminMenu>
        )}
      </div>

      <header className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 mb-8">
        <div className="flex items-start gap-5 min-w-0">
          <span className="hidden sm:block relative w-20 h-20 rounded-2xl overflow-hidden shrink-0">
            <BriefArt seed={project.id} text={project.artText} closed={project.closed} />
          </span>
          <div className="min-w-0">
            <div className="flex items-center gap-2 mb-2">
              <span className="text-[13px] text-[var(--text-muted)]">{[projectHouse.name, 'Client project', project.client].filter(Boolean).join(' · ')}</span>
              {project.closed ? <StatusPill tone="muted">Closed</StatusPill> : <StatusPill tone="live">Open</StatusPill>}
            </div>
            <h1 className="text-[28px] md:text-[36px] font-semibold tracking-[-0.03em] leading-[1.08] text-balance">{project.title}</h1>
            <p className="mt-2 text-[14px] text-[var(--text-muted)]">
              {[project.deadline ? `Due ${project.deadline}` : null, project.demoFee ? `Demo fee ${project.demoFee}` : null]
                .filter(Boolean)
                .join(' · ') || 'Private to you and Thought Collective'}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <DownloadBriefButton briefId={id} variant="secondary" size="md" />
          {/* Once a demo is in, the button moves into the workspace, next to the demos it adds to. */}
          {versions.length === 0 && uploadButton}
        </div>
      </header>

      <Segmented
        items={[
          { href: `${baseHref}?view=brief`, label: 'The brief', active: view === 'brief' },
          {
            href: `${baseHref}?view=workspace${activeComposer && isAdmin ? `&composer=${activeComposer}` : ''}`,
            label: 'Workspace',
            active: view === 'workspace',
          },
          ...(isAdmin ? [{ href: `${baseHref}?view=invite`, label: 'Invite composers', active: view === 'invite', count: invites.length || undefined }] : []),
        ]}
      />

      {view === 'nda' && nda && mySignature && (
        <div className="max-w-[720px] flex flex-col gap-4">
          <NdaDocument nda={await ndaView(admin, nda)} />
          <p className="text-[13px] text-[var(--text-muted)]">
            Signed by {mySignature.name} on {signedDate(mySignature.signedAt)}.
          </p>
        </div>
      )}

      {view === 'brief' && (
        <div className="max-w-[920px]">
          <BriefDocument brief={brief} artSeed={id} />
        </div>
      )}

      {view === 'invite' && (
        <div>
          <p className="mb-5 text-[14px] text-[var(--text-muted)] max-w-2xl leading-relaxed">
            Roster composers ranked by how well their accepted tracks fit this project
            {project.genres.length + project.moods.length > 0 ? ` (${[...project.genres, ...project.moods].join(', ')})` : ''}, then by
            placements. Invited composers get an email and see the project in their Projects tab.
          </p>
          {ndaSetting && <ProjectNdaSetting projectId={id} houseLabel={ndaSetting.houseLabel} own={ndaSetting.own} />}
          <InvitePanel projectId={id} matches={matches} invited={composerIds} />
        </div>
      )}

      {view === 'workspace' && isAdmin && (
        composerIds.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[var(--border-subtle)] px-6 py-14 text-center">
            <p className="text-[17px] font-semibold tracking-[-0.015em]">Nobody is invited yet</p>
            <p className="mt-2 text-[14px] text-[var(--text-muted)]">Pick the composers who fit this project. They get an email straight away.</p>
            <Link href={`${baseHref}?view=invite`} className={btn('accent', 'md', 'mt-6')}>
              Invite composers
            </Link>
          </div>
        ) : (
          <div className="grid lg:grid-cols-[260px_minmax(0,1fr)] gap-6 items-start">
            <nav className={`${card} p-2 lg:sticky lg:top-8`} aria-label="Composers on this project">
              {composerIds.map((cid) => {
                const count = allVersions.filter((v) => v.composerId === cid).length;
                const unread = threads ? unreadFor(threads.get(cid)!, 'admin') : 0;
                const active = cid === activeComposer;
                return (
                  <Link
                    key={cid}
                    href={`${baseHref}?composer=${cid}`}
                    className={`flex items-center gap-3 px-3 h-12 rounded-xl transition-colors ${
                      active ? 'bg-[var(--bg-elevated)] shadow-[inset_0_0_0_1px_var(--border-card)]' : 'hover:bg-[var(--accent-soft)]'
                    }`}
                  >
                    <span className="w-7 h-7 rounded-full bg-[var(--bg-base)] border border-[var(--border-subtle)] flex items-center justify-center text-[11px] font-semibold shrink-0">
                      {(names.get(cid) ?? 'C').slice(0, 1).toUpperCase()}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-[13px] font-medium truncate">{names.get(cid) ?? 'Composer'}</span>
                      <span className="block text-[11px] text-[var(--text-dim)]">
                        {count} {count === 1 ? 'demo' : 'demos'}
                        {signedBy && !signedBy.get(cid) ? ' · NDA not signed' : ''}
                      </span>
                    </span>
                    {unread > 0 && (
                      <span className="min-w-5 h-5 px-1.5 rounded-full bg-[var(--signal)] text-[#0A0A0A] text-[11px] font-semibold flex items-center justify-center">
                        {unread}
                      </span>
                    )}
                  </Link>
                );
              })}
            </nav>
            <div className="flex flex-col gap-8 min-w-0">
              <section>
                <SectionHeader title={`${names.get(activeComposer!) ?? 'Composer'}'s demos`} count={versions.length} />
                <VersionList
                  projectId={id}
                  projectName={project.title}
                  versions={versions}
                  admin
                  emptyText="No demos yet. They show up here the moment one is uploaded."
                />
              </section>
              <section>
                <SectionHeader title="Conversation" />
                <ProjectThread
                  key={activeComposer}
                  projectId={id}
                  composerId={activeComposer!}
                  composerName={names.get(activeComposer!) ?? 'the composer'}
                  viewer="admin"
                  messages={thread?.messages ?? []}
                  versionNames={versionNames}
                />
              </section>
            </div>
          </div>
        )
      )}

      {view === 'workspace' && !isAdmin && (
        <div className="grid xl:grid-cols-[minmax(0,1fr)_320px] gap-8 items-start">
          <div className="flex flex-col gap-8 min-w-0">
            <section>
              <SectionHeader
                title="Your demos"
                count={versions.length}
                actions={versions.length > 0 ? uploadButton : undefined}
              />
              <VersionList
                projectId={id}
                projectName={project.title}
                versions={versions}
                emptyText="Nothing uploaded yet. Submit a first demo when you have one. Rough is fine; early notes save time."
              />
            </section>
            <section>
              <SectionHeader title="Conversation" />
              <ProjectThread
                projectId={id}
                composerName="you"
                viewer="composer"
                messages={thread?.messages ?? []}
                versionNames={versionNames}
              />
            </section>
          </div>
          <aside className="flex flex-col gap-3 xl:sticky xl:top-8">
            <div className={`${card} p-5`}>
              <p className="text-[13px] text-[var(--text-muted)]">The job</p>
              <dl className="mt-2 divide-y divide-[var(--border-base)] border-y border-[var(--border-base)]">
                <Fact label="House" value={projectHouse.name} />
                <Fact label="Client" value={project.client || null} />
                <Fact label="Due" value={project.deadline} />
                <Fact label="Demo fee" value={project.demoFee} />
                <Fact label="If it wins" value={project.winFee ?? '70/30 your way'} />
              </dl>
              {(project.genres.length > 0 || project.moods.length > 0) && (
                <div className="mt-4 flex flex-wrap gap-1.5">
                  {[...project.genres, ...project.moods].slice(0, 8).map((t) => (
                    <span key={t} className="inline-flex items-center h-6 px-2.5 rounded-full bg-[var(--accent-soft)] text-[12px] text-[var(--text-secondary)]">
                      {t}
                    </span>
                  ))}
                </div>
              )}
              <Link href={`${baseHref}?view=brief`} className={btn('secondary', 'md', 'w-full mt-5')}>
                Read the full brief
              </Link>
              {mySignature && (
                <p className="mt-4 text-[12px] text-[var(--text-dim)] leading-relaxed">
                  NDA signed {signedDate(mySignature.signedAt)} as {mySignature.name}.{' '}
                  <Link href={`${baseHref}?view=nda`} className="underline underline-offset-2 hover:text-[var(--text-primary)]">
                    Read it
                  </Link>
                </p>
              )}
            </div>
            <div className={`${card} p-5`}>
              <p className="text-[14px] font-medium">How projects work</p>
              <ul className="mt-3 flex flex-col gap-2.5 text-[13px] text-[var(--text-muted)] leading-relaxed">
                <li>Send as many demos and revisions as you like.</li>
                <li>Our team replies here with notes, fast.</li>
                <li>Strong demos go to the client with a demo fee. If one wins, we split 70/30 your way.</li>
                <li>Not picked? It is still your track. Submit it to a house brief if it fits one.</li>
                <li>Private: please do not share the brief or references.</li>
              </ul>
            </div>
          </aside>
        </div>
      )}
    </AppPage>
  );
}
