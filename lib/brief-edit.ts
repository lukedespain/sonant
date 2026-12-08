import type { Reference } from '@/components/BriefDocument';
import { MAX_REFERENCES } from '@/lib/request-form';

/** What can be changed on a library request, and how long each part can be. */
export const BRIEF_LIMITS = {
  projectTitle: 120,
  project: 400,
  genrePalette: 160,
  emotionalArc: 160,
  tempo: 120,
  key: 120,
  length: 200,
  vocals: 200,
  story: 1500,
  ask: 1500,
  direction: 240,
  track: 140,
  like: 300,
  avoid: 300,
} as const;
export const MAX_DIRECTION = 8;

export type TextField = 'projectTitle' | 'project' | 'genrePalette' | 'emotionalArc' | 'tempo' | 'key' | 'length' | 'vocals' | 'story' | 'ask';

/** A reference being edited. `from` is where it sat when editing started, so its video and file carry over. */
export type DraftReference = { track: string; like: string; avoid: string; from: number | null };

export type BriefDraft = Record<TextField, string> & { direction: string[]; references: DraftReference[] };

/** The editable parts of a saved brief, as the editor starts them. */
export function draftFromBrief(b: {
  projectTitle?: string;
  codename?: string;
  project?: string;
  genrePalette?: string;
  emotionalArc?: string;
  tempo?: string;
  key?: string;
  length?: string;
  vocals?: string;
  story?: string;
  ask?: string;
  direction?: string[];
  references?: Reference[];
}): BriefDraft {
  return {
    projectTitle: b.projectTitle || b.codename || '',
    project: b.project ?? '',
    genrePalette: b.genrePalette ?? '',
    emotionalArc: b.emotionalArc ?? '',
    tempo: b.tempo ?? '',
    key: b.key ?? '',
    length: b.length ?? '',
    vocals: b.vocals ?? '',
    story: b.story ?? '',
    ask: b.ask ?? '',
    direction: b.direction ?? [],
    references: (b.references ?? []).slice(0, MAX_REFERENCES).map((r, i) => ({ track: r.track, like: r.like ?? r.why ?? '', avoid: r.avoid ?? '', from: i })),
  };
}
