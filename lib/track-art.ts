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
/**
 * How a mood moves, and so the shape it paints:
 * wave (drifting, vibey), rise (lifting up), burst (in your face), shard (sharp),
 * drops (bouncing), glow (a soft light), shadow (weight pooling low).
 */
export type MoodShape = 'wave' | 'rise' | 'burst' | 'shard' | 'drops' | 'glow' | 'shadow';

type MoodTone = Tint & { lift: number; charge: number; shape: MoodShape };

const MOOD_TONES: Record<string, MoodTone> = {
  uplifting: { hue: 48, sat: 80, light: 66, lift: 6, charge: 4, shape: 'rise' },
  hopeful: { hue: 56, sat: 70, light: 70, lift: 5, charge: 0, shape: 'rise' },
  energetic: { hue: 18, sat: 88, light: 60, lift: 4, charge: 10, shape: 'burst' },
  confident: { hue: 30, sat: 78, light: 60, lift: 2, charge: 6, shape: 'burst' },
  playful: { hue: 330, sat: 80, light: 70, lift: 5, charge: 6, shape: 'drops' },
  cool: { hue: 196, sat: 60, light: 64, lift: 0, charge: -4, shape: 'wave' },
  moody: { hue: 262, sat: 40, light: 46, lift: -6, charge: -8, shape: 'wave' },
  dark: { hue: 268, sat: 35, light: 30, lift: -10, charge: -10, shape: 'shadow' },
  tense: { hue: 356, sat: 60, light: 42, lift: -6, charge: 0, shape: 'shard' },
  epic: { hue: 40, sat: 72, light: 58, lift: 2, charge: 8, shape: 'burst' },
  emotional: { hue: 218, sat: 60, light: 62, lift: -2, charge: 0, shape: 'wave' },
  nostalgic: { hue: 32, sat: 42, light: 64, lift: 0, charge: -10, shape: 'glow' },
  dreamy: { hue: 286, sat: 55, light: 76, lift: 4, charge: -8, shape: 'glow' },
  romantic: { hue: 342, sat: 62, light: 68, lift: 2, charge: 0, shape: 'glow' },
  melancholic: { hue: 224, sat: 40, light: 52, lift: -6, charge: -10, shape: 'wave' },
  aggressive: { hue: 4, sat: 85, light: 50, lift: -2, charge: 12, shape: 'shard' },
  quirky: { hue: 92, sat: 70, light: 64, lift: 4, charge: 4, shape: 'drops' },
  calm: { hue: 172, sat: 45, light: 66, lift: 0, charge: -10, shape: 'wave' },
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
  return { hue: hash(k) % 360, sat: 50, light: 60, lift: 0, charge: 0, shape: 'wave' };
}

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));
const hsla = (h: number, s: number, l: number, a: number) => `hsla(${Math.round((h + 360) % 360)}, ${Math.round(s)}%, ${Math.round(l)}%, ${a})`;

/** One mood, painted as a loose wash: a wavy band the renderer roughens like wet paint. */
/** One mood, painted as a soft shape. The renderer roughens and blurs them all together. */
export type Wash = {
  d: string;
  fill: string;
  opacity: number;
  rotate: number;
  /** A fade across the shape, in tile units: full at the start, gone at the end (or both ends for a band). */
  fade: { x1: number; y1: number; x2: number; y2: number; band: boolean } | null;
};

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
  // The first three of each lead, the way they were picked.
  const tones = moods.slice(0, 3).map(moodTone);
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

  // Each of the first three moods paints its own shape. They overlap near the
  // middle and the renderer blurs them together, so every mix is its own print.
  const tilt = between(-50, 50);
  const f = (n: number) => n.toFixed(1);
  const washes: Wash[] = tones.map((t, i, all) => {
    const fill = hsla(t.hue, Math.min(t.sat, sat + 16), t.light, 1);
    const spot = ((i + 1) / (all.length + 1)) * 100 + between(-8, 8);
    const rotate = Math.round(tilt + between(-24, 24));
    switch (t.shape) {
      case 'rise': {
        // A plume lifting from the bottom edge, thinning as it goes up.
        const cx = spot, w = between(22, 30), top = between(10, 28);
        return {
          d: `M ${f(cx - w)} 115 C ${f(cx - w * 1.2)} 75, ${f(cx - w * 0.3)} ${f(top + 30)}, ${f(cx + between(-6, 6))} ${f(top)} C ${f(cx + w * 0.3)} ${f(top + 30)}, ${f(cx + w * 1.2)} 75, ${f(cx + w)} 115 Z`,
          fill, opacity: 0.36, rotate: Math.round(between(-14, 14)),
          fade: { x1: 0, y1: 110, x2: 0, y2: top, band: false },
        };
      }
      case 'burst': {
        // A splash from near the centre: big, uneven points, up front.
        const cx = 50 + between(-10, 10), cy = 50 + between(-10, 10);
        const points = 5 + Math.floor(rand() * 3);
        const pts = Array.from({ length: points * 2 }, (_, k) => {
          const a = (k / (points * 2)) * Math.PI * 2 + between(-0.12, 0.12);
          const r = k % 2 === 0 ? between(30, 40) : between(20, 27);
          return `${f(cx + Math.cos(a) * r)} ${f(cy + Math.sin(a) * r)}`;
        });
        return { d: `M ${pts.join(' L ')} Z`, fill, opacity: 0.34, rotate, fade: null };
      }
      case 'shard': {
        // A sharp sliver cutting across.
        const cy = spot;
        return {
          d: `M -5 ${f(cy + between(-4, 4))} L 105 ${f(cy - between(8, 16))} L 100 ${f(cy + between(2, 8))} L 30 ${f(cy + between(6, 12))} Z`,
          fill, opacity: 0.4, rotate, fade: null,
        };
      }
      case 'drops': {
        // A few drops bouncing around the tile.
        const n = 3 + Math.floor(rand() * 3);
        const d = Array.from({ length: n }, () => {
          const r = between(7, 13), x = between(15, 85), y = between(15, 85);
          return `M ${f(x - r)} ${f(y)} a ${f(r)} ${f(r)} 0 1 0 ${f(r * 2)} 0 a ${f(r)} ${f(r)} 0 1 0 ${f(-r * 2)} 0`;
        }).join(' ');
        return { d, fill, opacity: 0.36, rotate: 0, fade: null };
      }
      case 'glow': {
        // A soft light somewhere off centre.
        const r = between(22, 32), x = 50 + between(-16, 16), y = 50 + between(-16, 16);
        return { d: `M ${f(x - r)} ${f(y)} a ${f(r)} ${f(r * 0.85)} 0 1 0 ${f(r * 2)} 0 a ${f(r)} ${f(r * 0.85)} 0 1 0 ${f(-r * 2)} 0`, fill, opacity: 0.38, rotate, fade: null };
      }
      case 'shadow': {
        // Weight pooling along the bottom.
        return { d: `M -20 ${f(between(62, 76))} C 20 ${f(between(52, 66))}, 70 ${f(between(66, 80))}, 120 ${f(between(56, 70))} L 120 125 L -20 125 Z`, fill, opacity: 0.5, rotate: Math.round(between(-12, 12)), fade: null };
      }
      default: {
        // wave: a band drifting across, coming in and fading out like a brush mark.
        const thick = between(16, 26);
        const wave = () => spot + between(-14, 14);
        const [a, b, c, d] = [wave(), wave(), wave(), wave()];
        const swell = () => thick * between(0.4, 1.5);
        return {
          d:
            `M -20 ${f(a)} C 15 ${f(b)}, 55 ${f(c)}, 120 ${f(d)} ` +
            `L 120 ${f(d + swell())} C 55 ${f(c + swell())}, 15 ${f(b + swell())}, -20 ${f(a + swell())} Z`,
          fill, opacity: 0.32, rotate,
          fade: { x1: Math.round(between(-10, 25)), y1: 0, x2: Math.round(between(75, 110)), y2: 0, band: true },
        };
      }
    }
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

export type DiamondLayers = { inner: string; innerBase: string; gloss: string } | null;

/**
 * The diamond idea: the moods blend inside a hard-edged diamond, like a soft
 * mesh of colour, while the genres stay as the field behind it. Null with no moods.
 */
export function diamondArt(moods: string[], seed = ''): DiamondLayers {
  const tones = moods.slice(0, 3).map(moodTone);
  if (tones.length === 0) return null;
  const rand = rng(hash(`${seed}|diamond|${moods.join(',')}`));
  const between = (lo: number, hi: number) => lo + rand() * (hi - lo);
  // Corners of the diamond the colours pool in: top, right, bottom, left.
  const spots: [number, number][] = [
    [50, 18],
    [82, 50],
    [50, 82],
    [18, 50],
  ];
  const start = Math.floor(rand() * 4);
  const blobs = tones.map((t, i) => {
    const [x, y] = spots[(start + i) % 4];
    return `radial-gradient(${between(55, 75).toFixed(0)}% ${between(55, 75).toFixed(0)}% at ${(x + between(-6, 6)).toFixed(0)}% ${(y + between(-6, 6)).toFixed(0)}%, ${hsla(t.hue, t.sat * 0.85, t.light, 0.95)} 0%, transparent 70%)`;
  });
  // A light core so a single mood still has depth.
  const lead = tones[0];
  blobs.unshift(`radial-gradient(35% 35% at ${between(40, 60).toFixed(0)}% ${between(40, 60).toFixed(0)}%, ${hsla(lead.hue, lead.sat * 0.6, Math.min(86, lead.light + 18), 0.6)} 0%, transparent 70%)`);
  return {
    inner: blobs.join(', '),
    innerBase: hsla(lead.hue, lead.sat * 0.5, Math.max(16, lead.light - 26), 1),
    gloss: 'linear-gradient(160deg, rgba(255,255,255,0.16) 0%, rgba(255,255,255,0) 45%)',
  };
}

/**
 * Tags read out of free text, for briefs that have no genre or mood tags: the
 * genres and moods it names, in the order it names them, three of each.
 */
export function tagsFromText(text: string): { genres: string[]; moods: string[] } {
  const t = text.toLowerCase();
  const found = (pairs: [RegExp, string][]) => {
    const hits: { at: number; tag: string }[] = [];
    for (const [re, tag] of pairs) {
      const m = re.exec(t);
      if (m) hits.push({ at: m.index, tag });
    }
    const seen = new Set<string>();
    return hits
      .sort((a, b) => a.at - b.at)
      .map((h) => h.tag)
      .filter((tag) => (seen.has(tag) ? false : (seen.add(tag), true)))
      .slice(0, 3);
  };
  const word = (k: string) => new RegExp(`\\b${k.replace(/[.*+?^${}()|[\]\\&]/g, '\\$&')}`);
  return {
    genres: found([...Object.keys(GENRE_HUES).map((k) => [word(k), k] as [RegExp, string]), ...GENRE_WORDS]),
    moods: found([...Object.keys(MOOD_TONES).map((k) => [word(k), k] as [RegExp, string]), ...MOOD_WORDS]),
  };
}
