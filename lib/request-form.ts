/**
 * The library request form, in the house's own words. Saved on the brief as
 * `requestForm` so the house can come back and edit it.
 */
export type FormReference = {
  /** "Artist - Song", or a name for an uploaded file. */
  track: string;
  /** What to take from it, in the house's words. Optional. */
  note: string;
  /** A YouTube link the house pasted, if any. */
  link: string;
  /** An uploaded MP3 or WAV in storage. */
  audioPath: string | null;
  audioName: string | null;
};

export type RequestForm = {
  title: string;
  useFor: string;
  sound: string;
  vocals: '' | 'instrumental' | 'vocals' | 'either';
  tempo: string;
  length: string;
  avoid: string;
  notes: string;
  references: FormReference[];
};

export const MAX_REFERENCES = 5;
export const REFERENCE_PREFIX = 'references';

export const VOCAL_OPTIONS: { value: RequestForm['vocals']; label: string }[] = [
  { value: '', label: 'Not sure yet' },
  { value: 'instrumental', label: 'Instrumental only' },
  { value: 'vocals', label: 'Vocals wanted' },
  { value: 'either', label: 'Either works' },
];

export function emptyReference(): FormReference {
  return { track: '', note: '', link: '', audioPath: null, audioName: null };
}

export function emptyRequestForm(): RequestForm {
  return {
    title: '',
    useFor: '',
    sound: '',
    vocals: '',
    tempo: '',
    length: '',
    avoid: '',
    notes: '',
    references: [emptyReference(), emptyReference(), emptyReference()],
  };
}

/** The 11-character id from a YouTube link, or null. */
export function youtubeIdFrom(link: string): string | null {
  const s = link.trim();
  if (!s) return null;
  const m =
    /(?:youtube\.com\/(?:watch\?(?:.*&)?v=|shorts\/|embed\/|live\/)|youtu\.be\/|music\.youtube\.com\/watch\?(?:.*&)?v=)([\w-]{11})/i.exec(s);
  return m ? m[1] : null;
}

const str = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '');

/** Cleans what the browser sends. Anything unknown is dropped. */
export function cleanRequestForm(raw: unknown): RequestForm {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const refs = Array.isArray(r.references) ? r.references : [];
  const vocals = ['instrumental', 'vocals', 'either'].includes(r.vocals as string) ? (r.vocals as RequestForm['vocals']) : '';
  return {
    title: str(r.title, 120),
    useFor: str(r.useFor, 600),
    sound: str(r.sound, 3000),
    vocals,
    tempo: str(r.tempo, 60),
    length: str(r.length, 80),
    avoid: str(r.avoid, 800),
    notes: str(r.notes, 6000),
    references: refs
      .slice(0, MAX_REFERENCES)
      .map((x) => {
        const o = (x && typeof x === 'object' ? x : {}) as Record<string, unknown>;
        const audioPath = str(o.audioPath, 300);
        return {
          track: str(o.track, 160),
          note: str(o.note, 300),
          link: str(o.link, 300),
          // Only files uploaded through the reference upload can be attached.
          audioPath: audioPath.startsWith(`${REFERENCE_PREFIX}/`) && !audioPath.includes('..') ? audioPath : null,
          audioName: audioPath ? str(o.audioName, 160) || null : null,
        };
      })
      .map((ref) => ({ ...ref, track: ref.track || (ref.audioName ? ref.audioName.replace(/\.(mp3|wav)$/i, '') : '') }))
      .filter((ref) => ref.track || ref.audioPath),
  };
}

/** The form as notes for the brief writer, one labeled part per field. */
export function requestFormToSource(form: RequestForm): string {
  const vocals = VOCAL_OPTIONS.find((o) => o.value === form.vocals)?.label;
  return [
    form.useFor && `WHERE THE MUSIC IS USED:\n${form.useFor}`,
    form.sound && `THE SOUND THEY WANT:\n${form.sound}`,
    form.vocals && `VOCALS: ${vocals}`,
    form.tempo && `TEMPO: ${form.tempo}`,
    form.length && `LENGTH: ${form.length}`,
    form.avoid && `AVOID:\n${form.avoid}`,
    form.references.length > 0 &&
      `REFERENCES (keep exactly these, in this order):\n${form.references
        .map((r, i) => `${i + 1}. ${r.track}${r.audioPath && !r.link ? ' (an audio file the house uploaded)' : ''}${r.note ? `. What to take from it: ${r.note}` : ''}`)
        .join('\n')}`,
    form.notes && `MORE NOTES FROM THE HOUSE:\n${form.notes}`,
  ]
    .filter(Boolean)
    .join('\n\n');
}

type BriefLike = {
  requestForm?: unknown;
  projectTitle?: string;
  codename?: string;
  story?: string;
  ask?: string;
  direction?: string[];
  tempo?: string;
  length?: string;
  references?: { track: string; like?: string; why?: string; url?: string; youtubeId?: string; audioPath?: string; audioName?: string }[];
};

/** The answers to edit: the saved form, or for an older request, its brief read back into the fields. */
export function formFromBrief(brief: BriefLike): RequestForm {
  if (brief.requestForm) {
    const saved = cleanRequestForm(brief.requestForm);
    return { ...saved, references: saved.references.length ? saved.references : [emptyReference()] };
  }
  const refs = (brief.references ?? []).slice(0, MAX_REFERENCES).map((r) => ({
    track: r.track,
    note: r.like ?? r.why ?? '',
    link: r.youtubeId ? `https://www.youtube.com/watch?v=${r.youtubeId}` : r.url && youtubeIdFrom(r.url) ? r.url : '',
    audioPath: r.audioPath ?? null,
    audioName: r.audioName ?? null,
  }));
  const plain = (v: string | undefined, defaults: string[]) => (v && !defaults.includes(v) ? v : '');
  return {
    title: brief.projectTitle ?? brief.codename ?? '',
    useFor: brief.story ?? '',
    sound: brief.ask ?? '',
    vocals: '',
    tempo: plain(brief.tempo, ['Follow the references']),
    length: plain(brief.length, ['Full song, radio-ready']),
    avoid: '',
    notes: (brief.direction ?? []).join('\n'),
    references: refs.length ? refs : [emptyReference(), emptyReference(), emptyReference()],
  };
}
