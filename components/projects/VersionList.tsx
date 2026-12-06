'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAudioPlayer } from '@/contexts/AudioPlayerContext';
import PlayPauseIcon from '@/components/PlayPauseIcon';
import Link from 'next/link';
import { StatusPill } from '@/components/ui';
import { composerStatus } from '@/lib/submission-status';
import { IconArrowUpRight, IconDownload, IconMore, IconTrash } from '@/components/shell/icons';
import type { ProjectVersion } from '@/lib/projects';
import DemoSheet from './DemoSheet';
import PlayOriginal from './PlayOriginal';
import DropMenu, { DROP_ITEM } from './DropMenu';

function when(iso: string) {
  return new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) +
    ' · ' +
    new Date(iso).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
}

const ACTIONS: { status: string; label: string }[] = [
  { status: 'sent_to_catalog', label: 'Sent to client' },
  { status: 'accepted', label: 'Client picked it' },
  { status: 'not_accepted', label: 'Not picked' },
  { status: 'received', label: 'Back to review' },
];

export default function VersionList({
  projectId,
  projectName,
  versions,
  admin = false,
  emptyText,
}: {
  projectId: string;
  projectName: string;
  versions: ProjectVersion[];
  admin?: boolean;
  emptyText: string;
}) {
  const router = useRouter();
  const { track, isPlaying, play, pause } = useAudioPlayer();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  // Deleted demos leave the list at once; the page catches up after.
  const [gone, setGone] = useState<string[]>([]);
  const opened = versions.find((v) => v.id === openId) ?? null;

  // Composers can take a demo back until the house sends it to the client.
  async function remove(v: ProjectVersion) {
    if (!window.confirm(`Delete ${v.trackName}? The house will not see it any more. The track stays in My music.`)) return;
    setError(null);
    // Gone from the list at once. It comes back if the delete fails.
    setGone((g) => [...g, v.id]);
    const putBack = (message: string) => {
      setGone((g) => g.filter((x) => x !== v.id));
      setError(message);
    };
    try {
      const res = await fetch(`/api/projects/${projectId}/versions`, {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ submissionId: v.id }),
        signal: AbortSignal.timeout(30000),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) putBack(data.error ?? 'Could not delete the demo.');
      else router.refresh();
    } catch {
      putBack('Could not delete the demo. Check your connection and try again.');
    }
  }

  async function setStatus(submissionId: string, status: string) {
    setBusy(submissionId);
    setError(null);
    let res: Response;
    try {
      res = await fetch(`/api/projects/${projectId}/status`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ submissionId, status }),
        signal: AbortSignal.timeout(30000),
      });
    } catch {
      setBusy(null);
      setError('It did not go through. Check your connection and try again.');
      return;
    }
    setBusy(null);
    if (!res.ok) {
      const j = (await res.json().catch(() => ({}))) as { error?: string };
      setError(j.error ?? 'Could not update that demo.');
      return;
    }
    router.refresh();
  }

  const shown = versions.filter((x) => !gone.includes(x.id));
  if (shown.length === 0) {
    return (
      <p className="rounded-2xl border border-dashed border-[var(--border-subtle)] px-5 py-8 text-center text-[14px] text-[var(--text-dim)]">
        {emptyText}
      </p>
    );
  }

  // Demos made from a My music track sit under that track, newest group first.
  const groups: { parent: ProjectVersion['fromTrack']; items: ProjectVersion[] }[] = [];
  for (const v of shown) {
    const g = v.fromTrack ? groups.find((x) => x.parent?.id === v.fromTrack!.id) : undefined;
    if (g) g.items.push(v);
    else groups.push({ parent: v.fromTrack, items: [v] });
  }
  const latestId = shown[0]?.id;

  const row = (v: ProjectVersion, nested: boolean) => {
    const playing = !!v.audioUrl && track?.url === v.audioUrl && isPlaying;
    const s = composerStatus({ status: v.status, briefType: 'client' });
    const moves = ACTIONS.filter((a) => a.status !== v.status && !(a.status === 'received' && v.status === 'pending'));
    return (
      <div
        key={v.id}
        className={`grid grid-cols-[auto_minmax(0,1fr)_auto] sm:flex items-center gap-x-3 gap-y-1.5 py-3 pr-3 ${
          nested ? 'pl-4 ml-[34px] border-l border-[var(--border-subtle)]' : 'px-4'
        }`}
      >
        <button
          type="button"
          disabled={!v.audioUrl}
          onClick={() =>
            playing ? pause() : v.audioUrl && play({ url: v.audioUrl, fileName: v.trackName, briefId: projectId, briefName: projectName })
          }
          aria-label={playing ? 'Pause' : `Play ${v.trackName}`}
          className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 transition-colors disabled:opacity-30 ${
            playing
              ? 'bg-[var(--signal)] text-[#0A0A0A]'
              : 'bg-[var(--bg-elevated)] border border-[var(--border-subtle)] hover:border-[var(--border-hover)]'
          }`}
        >
          <PlayPauseIcon playing={playing} size={10} />
        </button>
        <button type="button" onClick={() => setOpenId(v.id)} className="min-w-0 flex-1 text-left group">
          <span className="block text-[14px] font-medium truncate group-hover:underline underline-offset-4">
            {v.trackName}
            {v.id === latestId && shown.length > 1 && <span className="ml-2 text-[12px] font-normal text-[var(--signal)]">Latest</span>}
          </span>
          <span className="block text-[12px] text-[var(--text-dim)] tabular-nums truncate" suppressHydrationWarning>
            {when(v.createdAt)}
            {v.fromTrack && (v.isEdit ? ' · Edit' : ' · As it is')}
          </span>
        </button>
        {v.laybackUrl && (
          <a
            href={v.laybackUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="hidden sm:inline-flex items-center gap-1 text-[12px] text-[var(--signal)] hover:underline underline-offset-2 shrink-0"
          >
            Picture <IconArrowUpRight size={11} />
          </a>
        )}
        <div className="col-start-2 row-start-2 justify-self-start shrink-0">
        {admin ? (
          <DropMenu
            label={`Status: ${s.label}. Change it`}
            triggerClassName="shrink-0"
            trigger={
              <StatusPill tone={s.tone}>
                {busy === v.id ? 'Saving…' : s.label}
                <span aria-hidden="true" className="opacity-60">▾</span>
              </StatusPill>
            }
          >
            <p className="px-3 pt-1.5 pb-1 text-[12px] text-[var(--text-dim)]">Move it to</p>
            {moves.map((a) => (
              <button key={a.status} type="button" disabled={busy === v.id} onClick={() => void setStatus(v.id, a.status)} className={DROP_ITEM}>
                {a.label}
              </button>
            ))}
          </DropMenu>
        ) : (
          <StatusPill tone={s.tone} className="shrink-0">
            {s.label}
          </StatusPill>
        )}
        </div>
        <div className="col-start-3 row-start-1">
        <DropMenu
          label={`More for ${v.trackName}`}
          triggerClassName="w-8 h-8 shrink-0 rounded-full flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--accent-soft)] transition-colors"
          trigger={<IconMore size={16} />}
        >
          <button type="button" onClick={() => setOpenId(v.id)} className={DROP_ITEM}>
            Details
          </button>
          {v.laybackUrl && (
            <a href={v.laybackUrl} target="_blank" rel="noopener noreferrer" className={DROP_ITEM}>
              Watch it to picture <IconArrowUpRight size={12} />
            </a>
          )}
          {admin && v.downloadHref && (
            <a href={v.downloadHref} download className={DROP_ITEM}>
              <IconDownload size={14} /> Download
            </a>
          )}
          {!admin && v.status === 'received' && (
            <button type="button" onClick={() => void remove(v)} className={`${DROP_ITEM} text-[var(--signal)]`}>
              <IconTrash size={14} /> Delete demo
            </button>
          )}
        </DropMenu>
        </div>
      </div>
    );
  };

  return (
    <div className="rounded-2xl border border-[var(--border-card)] bg-[var(--bg-card)] divide-y divide-[var(--border-base)]">
      {groups.map((g) =>
        g.parent ? (
          <div key={`track-${g.parent.id}`} className="pb-1">
            <div className="px-4 pt-3 pb-1 flex items-center gap-2 text-[13px]">
              <span className="w-9 shrink-0" />
              <PlayOriginal original={g.parent} projectId={projectId} projectName={projectName} className="font-medium text-[var(--text-secondary)] truncate" />
              <span className="text-[var(--text-dim)] shrink-0">
                · Original · {g.items.length} {g.items.length === 1 ? 'demo' : 'demos'}
              </span>
              {!admin && (
                <Link href={`/tracks/${g.parent.id}`} className="text-[var(--text-dim)] hover:text-[var(--text-primary)] hover:underline underline-offset-4 shrink-0">
                  · Open in My music
                </Link>
              )}
            </div>
            {g.items.map((v) => row(v, true))}
          </div>
        ) : (
          row(g.items[0], false)
        ),
      )}
      {error && <p className="px-4 py-3 text-[13px] text-[var(--danger)]">{error}</p>}
      {opened && (
        <DemoSheet
          version={opened}
          projectId={projectId}
          projectName={projectName}
          viewer={admin ? 'house' : 'composer'}
          onClose={() => setOpenId(null)}
        />
      )}
    </div>
  );
}
