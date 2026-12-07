/**
 * A composer's "sound": the genres and moods they usually write. Briefs use it
 * to sort a For you view. Stored on the user's user_metadata.sound.
 */

export type Sound = { genres: string[]; moods: string[] };

export const GENRE_OPTIONS = [
  'Electronic', 'Hip-Hop', 'Pop', 'Rock', 'Indie', 'Alternative', 'R&B', 'Soul', 'Funk', 'Jazz', 'Blues',
  'Folk', 'Country', 'Orchestral', 'Cinematic', 'Neo-Classical', 'Ambient', 'Classical', 'Lo-Fi',
  'Synth Pop', 'Dream Pop', 'Punk', 'Trap', 'House', 'Dance', 'Drum & Bass', 'UK Garage', 'Afrobeat',
  'Latin', 'World', 'Experimental', 'Percussion',
];

export const MOOD_OPTIONS = [
  'Uplifting', 'Hopeful', 'Inspiring', 'Euphoric', 'Upbeat', 'Energetic', 'Driving', 'Confident', 'Bold',
  'Powerful', 'Epic', 'Dramatic', 'Playful', 'Quirky', 'Fun', 'Cool', 'Sleek', 'Futuristic', 'Moody',
  'Dark', 'Gritty', 'Tense', 'Suspenseful', 'Haunting', 'Mysterious', 'Emotional', 'Intimate',
  'Nostalgic', 'Melancholic', 'Bittersweet', 'Dreamy', 'Romantic', 'Aggressive', 'Rebellious', 'Calm',
  'Atmospheric', 'Curious',
];

/**
 * Brief tags are written freely. These fold the common variants into the
 * words above, so a tag on a card is always a tag you can filter by.
 */
const ALIASES: Record<string, string[]> = {
  'folk / acoustic': ['Folk'], acoustic: ['Folk'],
  'r&b / soul': ['R&B', 'Soul'], rnb: ['R&B'],
  'hip hop': ['Hip-Hop'], hiphop: ['Hip-Hop'], 'boom-bap': ['Hip-Hop'], 'boom bap': ['Hip-Hop'], 'jazz rap': ['Hip-Hop', 'Jazz'],
  'drum and bass': ['Drum & Bass'], dnb: ['Drum & Bass'], jungle: ['Drum & Bass'], breakbeat: ['Drum & Bass'],
  'uk rave': ['Dance'], club: ['Dance'], bass: ['Electronic'],
  lofi: ['Lo-Fi'], 'lo fi': ['Lo-Fi'], synthpop: ['Synth Pop'], 'synth-pop': ['Synth Pop'],
  'hybrid orchestral': ['Orchestral'], 'fantasy score': ['Orchestral', 'Cinematic'], 'cinematic electronic': ['Cinematic', 'Electronic'],
  'neoclassical': ['Neo-Classical'], 'neo classical': ['Neo-Classical'],
  'alternative pop': ['Alternative', 'Pop'], 'alt pop': ['Alternative', 'Pop'], 'punk-pop': ['Punk', 'Pop'], 'pop punk': ['Punk', 'Pop'], 'pop-punk': ['Punk', 'Pop'],
  'atmospheric pop': ['Pop'],
  'high-energy': ['Energetic'], 'high energy': ['Energetic'], adrenaline: ['Energetic'], dynamic: ['Energetic'], intense: ['Tense'],
  kinetic: ['Driving'], pulsing: ['Driving'], calming: ['Calm'], serene: ['Calm'], eerie: ['Haunting'], ominous: ['Dark'],
  empowering: ['Confident'], triumphant: ['Epic'], ethereal: ['Dreamy'], stylish: ['Sleek'], clean: ['Sleek'], edgy: ['Gritty'], raw: ['Gritty'],
  defiant: ['Rebellious'], underground: ['Gritty'], visceral: ['Aggressive'],
};

export const norm = (t: string) => t.trim().toLowerCase();
export const titleCase = (t: string) =>
  t.trim().replace(/(^|[\s-])([a-z])/g, (_, a: string, b: string) => a + b.toUpperCase());

function clean(list: unknown): string[] {
  if (!Array.isArray(list)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const v of list) {
    if (typeof v !== 'string') continue;
    const t = (CANON.get(norm(v)) ?? titleCase(v)).slice(0, 40);
    if (!t || seen.has(norm(t))) continue;
    seen.add(norm(t));
    out.push(t);
  }
  return out.slice(0, 12);
}

export function readSound(userMetadata: unknown): Sound {
  const raw = (userMetadata as { sound?: { genres?: unknown; moods?: unknown } } | null)?.sound;
  return { genres: clean(raw?.genres), moods: clean(raw?.moods) };
}

export function normalizeSound(input: unknown): Sound {
  const raw = (input ?? {}) as { genres?: unknown; moods?: unknown };
  return { genres: clean(raw.genres), moods: clean(raw.moods) };
}

/**
 * One tag list in the shared words: aliases folded, case evened out, repeats
 * dropped. Tags we have no word for pass through title-cased.
 */
export function canonTags(list: string[] | null | undefined): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of list ?? []) {
    const k = norm(raw);
    if (!k) continue;
    for (const t of ALIASES[k] ?? [CANON.get(k) ?? titleCase(raw)]) {
      if (seen.has(norm(t))) continue;
      seen.add(norm(t));
      out.push(t);
    }
  }
  return out;
}
const CANON = new Map([...GENRE_OPTIONS, ...MOOD_OPTIONS].map((t) => [norm(t), t]));

/** Tags on a brief that match the composer's sound, case-insensitively. */
export function soundMatches(sound: Sound, brief: { genres: string[]; moods?: string[] }) {
  const mine = new Set([...sound.genres, ...sound.moods].map(norm));
  const seen = new Set<string>();
  const out: string[] = [];
  for (const t of [...canonTags(brief.genres), ...canonTags(brief.moods)]) {
    const k = norm(t);
    if (mine.has(k) && !seen.has(k)) {
      seen.add(k);
      out.push(titleCase(t));
    }
  }
  return out;
}

/** The option list: the curated set plus any tag already used on a brief. */
export function mergeOptions(base: string[], extra: string[]) {
  const seen = new Set(base.map(norm));
  const out = [...base];
  for (const t of extra) {
    const k = norm(t);
    if (!k || seen.has(k)) continue;
    seen.add(k);
    out.push(titleCase(t));
  }
  return out;
}
