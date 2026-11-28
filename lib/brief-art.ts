/**
 * Generated brief artwork: soft, blurred colour fields, unique to each brief.
 * The same brief always gets the same picture (seeded by its id), and its
 * genre and mood pick the colour family. Pure functions, safe on server and client.
 */

type Family = { hues: [number, number]; sat: [number, number] };

// Checked in order; the first two families a brief matches set its colours.
const FAMILIES: { words: RegExp; family: Family }[] = [
  { words: /jungle|drum ?(and|&|n) ?bass|dnb|breakbeat|punk|rock|hype|aggressive|energetic|euphoric|sport|anthem|driving/, family: { hues: [4, 36], sat: [78, 92] } },
  { words: /tense|dark|thriller|suspense|horror|ominous|menacing|trailer|epic|dramatic|brooding/, family: { hues: [238, 290], sat: [55, 75] } },
  { words: /ambient|chill|calm|dreamy|lo-?fi|peaceful|serene|meditat|ethereal|melanchol|sad|reflective/, family: { hues: [178, 228], sat: [50, 72] } },
  { words: /soul|funk|jazz|hip ?hop|r ?& ?b|rnb|swagger|groove|disco|gospel/, family: { hues: [22, 48], sat: [72, 88] } },
  { words: /electronic|synth|house|techno|future|edm|club|garage|wave|cyber/, family: { hues: [282, 322], sat: [65, 85] } },
  { words: /happy|pop|fun|playful|quirky|upbeat|bright|joyful|summer|feel-?good/, family: { hues: [334, 368], sat: [72, 90] } },
  { words: /folk|acoustic|piano|warm|nostalg|documentary|country|organic|intimate|cinematic/, family: { hues: [30, 58], sat: [45, 65] } },
  { words: /orchestral|strings|classical|hopeful|inspiring|uplifting|triumphant/, family: { hues: [40, 210], sat: [45, 70] } },
];

const FALLBACKS: Family[] = [
  { hues: [8, 30], sat: [75, 90] },
  { hues: [200, 250], sat: [55, 75] },
  { hues: [290, 330], sat: [60, 80] },
  { hues: [160, 190], sat: [50, 70] },
];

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

/** The words a brief's colours come from. Use the same input everywhere a brief is shown. */
export function briefArtText(content: unknown): string {
  const c = (content ?? {}) as Record<string, unknown>;
  return ['genrePalette', 'emotionalArc', 'mode', 'sonicPalette', 'tone']
    .map((k) => (typeof c[k] === 'string' ? (c[k] as string) : ''))
    .join(' ')
    .toLowerCase();
}

export type BriefArtLayers = { base: string; fields: string; sheen: string };

export function briefArt(seed: string, text = ''): BriefArtLayers {
  const rand = rng(hash(seed || 'brief'));
  const between = (lo: number, hi: number) => lo + rand() * (hi - lo);

  const matched = FAMILIES.filter((f) => f.words.test(text)).map((f) => f.family);
  const families = matched.length > 0 ? matched.slice(0, 2) : [FALLBACKS[Math.floor(rand() * FALLBACKS.length)]];

  const colour = (i: number, light: [number, number], alpha: number) => {
    const f = families[i % families.length];
    const hue = (between(f.hues[0], f.hues[1]) + 360) % 360;
    return `hsla(${hue.toFixed(0)}, ${between(f.sat[0], f.sat[1]).toFixed(0)}%, ${between(light[0], light[1]).toFixed(0)}%, ${alpha})`;
  };

  const blobs: string[] = [];
  // A small bright core, then three or four broad fields of colour.
  blobs.push(
    `radial-gradient(${between(18, 30).toFixed(0)}% ${between(22, 38).toFixed(0)}% at ${between(15, 85).toFixed(0)}% ${between(20, 80).toFixed(0)}%, ${colour(0, [68, 80], 0.75)} 0%, transparent 70%)`,
  );
  const count = 3 + Math.floor(rand() * 2);
  for (let i = 0; i < count; i++) {
    blobs.push(
      `radial-gradient(${between(40, 75).toFixed(0)}% ${between(45, 90).toFixed(0)}% at ${between(0, 100).toFixed(0)}% ${between(0, 100).toFixed(0)}%, ${colour(i + 1, [38, 58], 0.85)} 0%, transparent 68%)`,
    );
  }

  const baseHue = families[0].hues[0];
  const angle = between(0, 180).toFixed(0);
  return {
    base: `hsl(${baseHue}, 30%, 7%)`,
    fields: blobs.join(', '),
    // A faint band of light across the colour, so no two feel flat in the same way.
    sheen: `linear-gradient(${angle}deg, transparent ${between(25, 40).toFixed(0)}%, ${colour(0, [80, 90], 0.16)} 50%, transparent ${between(60, 75).toFixed(0)}%)`,
  };
}
