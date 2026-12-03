import { norm, titleCase } from '@/lib/sound';

/**
 * Whether a track in My music fits a catalog request. Strict on purpose: one
 * shared tag is not a fit. A track has to share a genre family, sit close to
 * the request's emotion, land in its tempo range, and match its vocals.
 */

export type FitTrack = { genres: string[]; moods: string[]; bpm?: number | null; vocals?: 'Instrumental' | 'Vocals' | null };
export type FitRequest = {
  genres: string[];
  moods?: string[];
  /** Free text from the brief, like "120-160 BPM" or "Slow, 55, 65 BPM". */
  tempo?: string | null;
  vocals?: 'Instrumental' | 'Vocals' | 'Either' | null;
};

/* ---------------- Genre families ---------------- */

const FAMILIES: Record<string, string[]> = {
  electronic: ['electronic', 'dance', 'house', 'club', 'edm', 'techno', 'bass', 'breakbeat', 'jungle', 'drum and bass', 'uk rave', 'synth pop', 'synthwave', 'cinematic electronic', 'electronica', 'dubstep', 'garage', 'uk garage'],
  hiphop: ['hip-hop', 'hip hop', 'trap', 'boom-bap', 'boom bap', 'jazz rap', 'urban', 'lo-fi', 'rap', 'drill'],
  pop: ['pop', 'synth pop', 'alternative pop', 'punk-pop', 'atmospheric pop', 'dream pop', 'indie pop', 'electropop'],
  rock: ['rock', 'alternative', 'indie', 'punk', 'punk-pop', 'garage rock', 'indie rock'],
  cinematic: ['cinematic', 'orchestral', 'neo-classical', 'classical', 'trailer', 'score', 'cinematic electronic'],
  ambient: ['ambient', 'atmospheric', 'atmospheric pop', 'drone', 'dream pop'],
  folk: ['folk', 'folk / acoustic', 'acoustic', 'country', 'americana', 'singer-songwriter'],
  soul: ['soul', 'funk', 'blues', 'r&b', 'gospel', 'motown'],
  jazz: ['jazz', 'jazz rap', 'swing', 'bossa nova'],
  world: ['world', 'afrobeat', 'latin', 'percussion', 'reggaeton', 'dancehall'],
};

const genreKey = (g: string) => norm(g).replace(/\s+/g, ' ');
const familiesOf = (g: string) => Object.keys(FAMILIES).filter((f) => FAMILIES[f].includes(genreKey(g)) || f === genreKey(g));

/** The request's genres the track covers: the same genre, or one from the same family. */
function genreOverlap(track: string[], request: string[]) {
  const mine = new Set(track.map(genreKey));
  const myFamilies = new Set(track.flatMap(familiesOf));
  return request.filter((g) => mine.has(genreKey(g)) || familiesOf(g).some((f) => myFamilies.has(f)));
}

/* ---------------- Emotion ---------------- */

/** Each mood word as [energy, feeling]: energy from calm (-1) to intense (1), feeling from dark (-1) to bright (1). */
const MOODS: Record<string, [number, number]> = {
  uplifting: [0.5, 0.8], hopeful: [0.1, 0.7], energetic: [0.8, 0.4], confident: [0.5, 0.5], playful: [0.5, 0.8],
  cool: [0.2, 0.2], moody: [-0.2, -0.4], dark: [0, -0.8], tense: [0.3, -0.6], epic: [0.8, 0.3], emotional: [-0.1, 0],
  nostalgic: [-0.3, 0.1], dreamy: [-0.5, 0.3], romantic: [-0.3, 0.6], melancholic: [-0.5, -0.6], aggressive: [0.9, -0.5],
  quirky: [0.3, 0.6], calm: [-0.8, 0.4], 'high-energy': [0.9, 0.2], 'high energy': [0.9, 0.2], intense: [0.8, -0.2],
  raw: [0.5, -0.1], underground: [0.4, -0.2], adrenaline: [0.9, 0.2], 'adrenaline-pumping': [0.9, 0.2], 'high-impact': [0.9, 0.1],
  anthemic: [0.7, 0.6], bright: [0.4, 0.8], catchy: [0.4, 0.6], party: [0.8, 0.8], rhythmic: [0.4, 0.2], swagger: [0.5, 0.4],
  upbeat: [0.6, 0.8], suspenseful: [0.2, -0.6], eerie: [-0.3, -0.7], futuristic: [0.2, 0.2], minimal: [-0.4, 0],
  dramatic: [0.4, -0.2], haunting: [-0.4, -0.6], intimate: [-0.6, 0.2], bittersweet: [-0.4, -0.1], rebellious: [0.7, -0.1],
  empowering: [0.6, 0.6], gritty: [0.5, -0.3], bold: [0.6, 0.3], euphoric: [0.8, 0.9], defiant: [0.6, -0.1], driving: [0.7, 0.1],
  warm: [-0.3, 0.6], calming: [-0.8, 0.5], adventurous: [0.5, 0.5], focused: [0.2, 0.1], ominous: [0.1, -0.8], powerful: [0.8, 0.2],
  sleek: [0.2, 0.2], serene: [-0.8, 0.5], ethereal: [-0.6, 0.3], inspiring: [0.4, 0.7], innovative: [0.3, 0.4], curious: [0, 0.2],
  clean: [0, 0.3], sophisticated: [-0.1, 0.3], dynamic: [0.6, 0.3], triumphant: [0.8, 0.7], pulsing: [0.5, 0.1], groovy: [0.5, 0.6],
  stylish: [0.3, 0.4], urban: [0.4, 0.1], edgy: [0.5, -0.3], visceral: [0.8, -0.1], alive: [0.6, 0.5], transcendent: [0.2, 0.6],
  kinetic: [0.8, 0.3], sad: [-0.5, -0.7], happy: [0.4, 0.9], fun: [0.6, 0.8], chill: [-0.6, 0.4], relaxed: [-0.7, 0.4],
  peaceful: [-0.8, 0.5], mysterious: [-0.2, -0.4], sinister: [0.1, -0.9], angry: [0.9, -0.7], fierce: [0.9, -0.2],
  heroic: [0.8, 0.6], inspirational: [0.4, 0.7], reflective: [-0.5, 0], sentimental: [-0.4, 0.4], tender: [-0.6, 0.5],
};

const moodKey = (m: string) => norm(m).replace(/[^a-z\s-]/g, '').trim();

function profile(moods: string[]): [number, number] | null {
  const known = moods.map((m) => MOODS[moodKey(m)]).filter(Boolean);
  if (!known.length) return null;
  return [known.reduce((n, v) => n + v[0], 0) / known.length, known.reduce((n, v) => n + v[1], 0) / known.length];
}

/** Largest gap allowed between the track's emotion and the request's. */
const MAX_ENERGY_GAP = 0.35;
const MAX_FEELING_GAP = 0.55;

/* ---------------- Tempo ---------------- */

/** The BPM range a brief asks for, or null when it does not say. */
export function tempoRange(text: string | null | undefined): [number, number] | null {
  if (!text) return null;
  const nums = (text.match(/\d{2,3}/g) ?? []).map(Number).filter((n) => n >= 30 && n <= 250).slice(0, 2);
  if (!nums.length) return null;
  return [Math.min(...nums), Math.max(...nums)];
}

/** In range, allowing a little slack and half-time or double-time feel. */
function tempoFits(bpm: number, range: [number, number]) {
  const [lo, hi] = range;
  const slack = Math.max(5, hi * 0.04);
  return [bpm, bpm / 2, bpm * 2].some((b) => b >= lo - slack && b <= hi + slack);
}

/* ---------------- The check ---------------- */

/**
 * The reasons a track fits a request, for showing as "Fits: Electronic, Cool".
 * Empty when it does not fit.
 */
export function trackFit(track: FitTrack, request: FitRequest): string[] {
  const genres = genreOverlap(track.genres, request.genres);
  if (!genres.length) return [];

  const requestMoods = request.moods ?? [];
  const mine = profile(track.moods);
  const theirs = profile(requestMoods);
  const sameMoods = requestMoods.filter((m) => track.moods.some((t) => moodKey(t) === moodKey(m)));
  if (mine && theirs) {
    if (Math.abs(mine[0] - theirs[0]) > MAX_ENERGY_GAP || Math.abs(mine[1] - theirs[1]) > MAX_FEELING_GAP) return [];
  } else if (!sameMoods.length && requestMoods.length) {
    // Moods we cannot place: only an exact shared mood counts.
    return [];
  }

  const range = tempoRange(request.tempo);
  if (range && track.bpm && !tempoFits(track.bpm, range)) return [];

  if (request.vocals === 'Instrumental' && track.vocals === 'Vocals') return [];
  if (request.vocals === 'Vocals' && track.vocals === 'Instrumental') return [];

  // Name the closest request mood when none is shared word for word.
  let moodsShown = sameMoods;
  if (!moodsShown.length && mine) {
    const nearest = requestMoods
      .map((m) => ({ m, v: MOODS[moodKey(m)] }))
      .filter((x) => x.v)
      .sort((a, b) => Math.hypot(a.v[0] - mine[0], a.v[1] - mine[1]) - Math.hypot(b.v[0] - mine[0], b.v[1] - mine[1]))[0];
    if (nearest) moodsShown = [nearest.m];
  }
  return [...new Set([...genres.slice(0, 2), ...moodsShown.slice(0, 2)].map(titleCase))];
}
