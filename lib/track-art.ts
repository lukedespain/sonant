/**
 * A track's colours come from its DNA: genres set the colour fields, moods lay
 * washes of paint over them and nudge how bright or dark the whole thing feels. Two
 * tracks with the same tags look alike, so a list reads as vibes at a glance.
 * Pure functions, safe on server and client.
 */

// The genre wheel. Neighbours sound alike: loud and raw at red, groove and
// warmth through amber, roots in the yellows, calm in the greens and teals,
// score in the blues, electronic in the violets, pop and urban in the pinks.
export const GENRE_HUES: Record<string, number> = {
  rock: 4,
  punk: 0,
  metal: 356,
  trap: 14,
  percussion: 24,
  funk: 32,
  soul: 38,
  afrobeat: 44,
  latin: 50,
  world: 58,
  country: 68,
  folk: 80,
  indie: 105,
  'lo-fi': 145,
  ambient: 170,
  classical: 192,
  jazz: 204,
  orchestral: 216,
  cinematic: 228,
  electronic: 252,
  house: 266,
  techno: 258,
  'synth pop': 282,
  experimental: 300,
  pop: 322,
  'r&b': 334,
  'hip-hop': 346,
};

type Tint = { hue: number; sat: number; light: number };

// Each mood is a wash colour, plus how it pushes the whole tile:
// lift (brighter or darker) and charge (more or less saturated).
type MoodTone = Tint & { lift: number; charge: number };

const MOOD_TONES: Record<string, MoodTone> = {
  uplifting: { hue: 48, sat: 80, light: 66, lift: 6, charge: 4 },
  hopeful: { hue: 56, sat: 70, light: 70, lift: 5, charge: 0 },
  energetic: { hue: 18, sat: 88, light: 60, lift: 4, charge: 10 },
  confident: { hue: 30, sat: 78, light: 60, lift: 2, charge: 6 },
  playful: { hue: 330, sat: 80, light: 70, lift: 5, charge: 6 },
  cool: { hue: 196, sat: 60, light: 64, lift: 0, charge: -4 },
  moody: { hue: 262, sat: 40, light: 46, lift: -6, charge: -8 },
  dark: { hue: 268, sat: 35, light: 30, lift: -10, charge: -10 },
  tense: { hue: 356, sat: 60, light: 42, lift: -6, charge: 0 },
  epic: { hue: 40, sat: 72, light: 58, lift: 2, charge: 8 },
  emotional: { hue: 218, sat: 60, light: 62, lift: -2, charge: 0 },
  nostalgic: { hue: 32, sat: 42, light: 64, lift: 0, charge: -10 },
  dreamy: { hue: 286, sat: 55, light: 76, lift: 4, charge: -8 },
  romantic: { hue: 342, sat: 62, light: 68, lift: 2, charge: 0 },
  melancholic: { hue: 224, sat: 40, light: 52, lift: -6, charge: -10 },
  aggressive: { hue: 4, sat: 85, light: 50, lift: -2, charge: 12 },
  quirky: { hue: 92, sat: 70, light: 64, lift: 4, charge: 4 },
  calm: { hue: 172, sat: 45, light: 66, lift: 0, charge: -10 },
};

// Tags typed in by hand: match them to the nearest known mood by their words.
const MOOD_WORDS: [RegExp, string][] = [
  [/anthem|triumph|heroic|majestic|grand/, 'epic'],
  [/bright|happy|joy|sunny|upbeat|feel.?good|summer|optimis/, 'uplifting'],
  [/party|catchy|fun|bouncy|cheeky/, 'playful'],
  [/high.?energy|driving|hype|rhythmic|pumping|intense|power/, 'energetic'],
  [/swagger|bold|sassy|cocky|strut/, 'confident'],
  [/raw|gritty|angry|heavy|fierce/, 'aggressive'],
  [/suspense|ominous|thriller|anxious|urgent/, 'tense'],
  [/sad|somber|lonely|bittersweet|reflective/, 'melancholic'],
  [/chill|relax|peace|serene|gentle|soft/, 'calm'],
  [/ethereal|floaty|hazy|magical/, 'dreamy'],
  [/brooding|mysterious|noir|sultry/, 'moody'],
  [/sexy|love|tender|intimate|warm/, 'romantic'],
  [/inspir|uplift|positive/, 'hopeful'],
  [/sentimental|touching|heartfelt/, 'emotional'],
  [/retro|vintage|throwback/, 'nostalgic'],
  [/weird|odd|whimsical|silly/, 'quirky'],
  [/sleek|smooth|cool|laid.?back/, 'cool'],
];

// Typed genres: the nearest one on the wheel by its words.
const GENRE_WORDS: [RegExp, string][] = [
  [/dance|edm|club|disco|garage|dubstep|drum|dnb|bass/, 'house'],
  [/synth|wave|retro/, 'synth pop'],
  [/techno|trance|industrial/, 'techno'],
  [/hip|rap|drill|boom/, 'hip-hop'],
  [/r ?& ?b|rnb|neo.?soul/, 'r&b'],
  [/gospel|blues|motown/, 'soul'],
  [/punk|metal|grunge|garage rock|alt/, 'rock'],
  [/acoustic|singer|americana|bluegrass/, 'folk'],
  [/score|trailer|film|epic/, 'cinematic'],
  [/piano|chamber|strings|neo.?classical/, 'classical'],
  [/chill|downtempo|beats/, 'lo-fi'],
  [/drone|meditat|new age|soundscape/, 'ambient'],
  [/reggae|dancehall|amapiano|afro/, 'afrobeat'],
  [/salsa|reggaeton|bossa|cumbia/, 'latin'],
  [/drums|taiko|stomp/, 'percussion'],
  [/glitch|noise|avant/, 'experimental'],
];

const key = (t: string) => t.trim().toLowerCase();

function hash(input: string) {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function rng(seed: number) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function genreHue(genre: string): number {
  const k = key(genre);
  if (k in GENRE_HUES) return GENRE_HUES[k];
  const near = GENRE_WORDS.find(([re]) => re.test(k));
  return near ? GENRE_HUES[near[1]] : hash(k) % 360;
}

export function moodTone(mood: string): MoodTone {
  const k = key(mood);
  if (k in MOOD_TONES) return MOOD_TONES[k];
  const near = MOOD_WORDS.find(([re]) => re.test(k));
  if (near) return MOOD_TONES[near[1]];
  return { hue: hash(k) % 360, sat: 50, light: 60, lift: 0, charge: 0 };
}

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));
const hsla = (h: number, s: number, l: number, a: number) => `hsla(${Math.round((h + 360) % 360)}, ${Math.round(s)}%, ${Math.round(l)}%, ${a})`;

/** One mood, painted as a loose wash: a wavy band the renderer roughens like wet paint. */
export type Wash = { d: string; fill: string; edge: string; rotate: number; from: number; to: number };

export type TrackArtLayers = { base: string; fields: string; washes: Wash[]; grain: number; sheen: string; empty: boolean };

/**
 * The picture for a track. `seed` (its id) only jitters the layout, so tracks
 * with the same tags share a palette but are not identical.
 */
export function trackArt(genres: string[], moods: string[], seed = ''): TrackArtLayers {
  const rand = rng(hash(`${seed}|${genres.join(',')}|${moods.join(',')}`));
  const between = (lo: number, hi: number) => lo + rand() * (hi - lo);

  // The first genres lead: they are the ones a composer or house picked first.
  const hues = genres.slice(0, 3).map(genreHue);
  const tones = moods.slice(0, 6).map(moodTone);
  const empty = hues.length === 0 && tones.length === 0;

  // Moods tilt the whole tile, averaged so one tag cannot swing it far.
  const lift = tones.length ? tones.reduce((n, t) => n + t.lift, 0) / tones.length : 0;
  const charge = tones.length ? tones.reduce((n, t) => n + t.charge, 0) / tones.length : 0;
  // Kept muted on purpose: colour is a hint, not the loudest thing on the page.
  // Warm hues go brown when they are dark, so they get a little more light and colour.
  const lead = hues[0] ?? tones[0]?.hue ?? 220;
  const warm = lead >= 14 && lead <= 80 ? 1 : 0;
  const sat = empty ? 0 : clamp(52 + charge + warm * 8, 26, 74);
  const light = clamp(46 + lift + warm * 7, 30, 62);

  // With no genre, the leading mood sets the field colour.
  const fieldHues = hues.length ? hues : tones.length ? [tones[0].hue] : [220];
  const field = (i: number, l: number, a: number) => hsla(fieldHues[i % fieldHues.length] + between(-8, 8), sat, l, a);

  const blobs: string[] = [
    `radial-gradient(${between(22, 32).toFixed(0)}% ${between(26, 40).toFixed(0)}% at ${between(20, 80).toFixed(0)}% ${between(25, 75).toFixed(0)}%, ${field(0, light + 18, 0.7)} 0%, transparent 70%)`,
  ];
  const count = Math.max(3, fieldHues.length + 1) + warm;
  for (let i = 0; i < count; i++) {
    blobs.push(
      `radial-gradient(${between(45, 80).toFixed(0)}% ${between(50, 90).toFixed(0)}% at ${between(0, 100).toFixed(0)}% ${between(0, 100).toFixed(0)}%, ${field(i, light + between(-6, 6), 0.85)} 0%, transparent 68%)`,
    );
  }

  // Up to three moods become washes: soft bands of paint that drift across the
  // tile at slightly different angles, like colour bleeding on wet paper.
  const tilt = between(-50, 50);
  const washes: Wash[] = tones.slice(0, 3).map((t, i, all) => {
    const centre = ((i + 1) / (all.length + 1)) * 100 + between(-8, 8);
    const thick = between(16, 26);
    const wave = () => centre + between(-14, 14);
    const [a, b, c, d] = [wave(), wave(), wave(), wave()];
    const swell = () => thick * between(0.4, 1.5);
    const path =
      `M -20 ${a.toFixed(1)} C 15 ${b.toFixed(1)}, 55 ${c.toFixed(1)}, 120 ${d.toFixed(1)} ` +
      `L 120 ${(d + swell()).toFixed(1)} C 55 ${(c + swell()).toFixed(1)}, 15 ${(b + swell()).toFixed(1)}, -20 ${(a + swell()).toFixed(1)} Z`;
    const s2 = Math.min(t.sat, sat + 16);
    return {
      d: path,
      fill: hsla(t.hue, s2, t.light, 1),
      // Pigment pools at the edge of a wash, a shade darker.
      edge: hsla(t.hue, s2, Math.max(18, t.light - 20), 1),
      rotate: Math.round(tilt + between(-24, 24)),
      // Where the stroke comes in and fades out, so it reads as a brush mark, not a band.
      from: Math.round(between(-10, 25)),
      to: Math.round(between(75, 110)),
    };
  });

  return {
    base: hsla(fieldHues[0], empty ? 0 : 28, 8 + warm * 5, 1),
    fields: blobs.join(', '),
    washes,
    grain: Math.floor(rand() * 1000),
    sheen: `linear-gradient(${Math.round(tilt + 90)}deg, transparent 30%, ${hsla(fieldHues[0], sat, 88, 0.12)} 50%, transparent 70%)`,
    empty,
  };
}
