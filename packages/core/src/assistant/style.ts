/**
 * How to build a tone for a style: the one text behind every pedal's chat assistant
 * (instructions.ts), the standalone MCP server and the desktop app's AI connection (its own entry
 * point, @pocket-master/core/style, so the app's main process does not bundle the catalogs).
 * Styles and gear classes only: nothing here states what an artist used. Every request pays for it:
 * keep it short.
 */

/** The pedals an assistant builds tones on. */
export type TonePedal = 'pocket-master' | 'smart-box' | 'matribox';

/** The Pocket Master and the Smart Box abbreviate what the Matribox spells out. */
const WORDS = {
  full: { volume: 'Volume', feedback: 'Feedback' },
  short: { volume: 'Vol', feedback: 'F.Back' },
} as const;

/** Where each effect goes: the Matribox orders its chain freely, the other two have fixed blocks. */
const ORDER = {
  free: 'Order: wah, compressor, gate, drive, amp, then EQ, chorus or detune, delay, reverb. Phaser, flanger or uni-vibe before the amp only if the reference did.',
  fixed: 'Order: FX1 is before the amp, FX2 after it. FX1 takes compressor, wah and, only if the reference did, phaser, flanger or vibe; FX2 takes chorus and detune.',
} as const;

/** What changes with where the person plays. The rig itself is in the state of every request, not here. */
const RIG = {
  matribox:
    "Into an amp's FX return: also no Power Amp Sat; amp Bass 35-50, Presence 35-50, Volume 45-60. Otherwise (full rig): end with a CAB or IR matching the amp; with distortion, CAB Low Cut 80-100 Hz and High Cut 6500-9000 Hz.",
  pocket: "Into an amp's FX return: amp Bass 35-50, Pres 35-50, Vol 45-60. Otherwise (full rig): IR on, with the cabinet matching the amp.",
  any: "Into an amp's FX return or a real cabinet: no CAB or IR (on the Matribox no Power Amp Sat either); amp Bass 35-50, Presence 35-50, Volume 45-60. Otherwise a CAB or IR matching the amp; with distortion on the Matribox, CAB Low Cut 80-100 Hz and High Cut 6500-9000 Hz.",
} as const;

/**
 * The tone rules, one a line, in the words of `pedal`'s own blocks and parameters; without a pedal,
 * the text for a client that drives any of them (the MCP server, the desktop AI connection).
 */
export function toneStyleLines(pedal?: TonePedal): readonly string[] {
  const pocket = pedal === 'pocket-master' || pedal === 'smart-box';
  const w = pocket ? WORDS.short : WORDS.full;
  return [
    'Parameters run 0..100 unless a range is given; 50 is noon.',
    "Amp by the reference's family and gain class. Gain: clean 10-35 (clean amp); blues, classic rock 40-65 (crunch amp); hard rock, 80s lead 60-80 (cranked British amp); metal 55-75 (high-gain amp).",
    `Drive as the reference used it: a boost (Gain 0-25, ${w.volume} 70-95) or the distortion itself (Gain 45-75, ${w.volume} near 50); off for clean tones.`,
    `Lead: moderate gate, boost, amp Middle 55-70, chorus or detune after the amp if the era calls for it, delay 300-450 ms (Mix 15-25, ${w.feedback} 20-30), reverb Mix 12-22.`,
    'Rhythm: firmer gate, tight boost, delay off or a short slap.',
    'Clean, ambient: compressor before a clean amp; fuller modulation, delay and reverb.',
    'Lead or rhythm unsaid: infer it (solo, lead, base, riff); if unclear, build for rhythm and say so.',
    pocket ? ORDER.fixed : ORDER.free,
    "Shape the tone with the amp's own controls first (mids at noon or above for rock and leads, scooped only for some metal); an EQ block only for small corrections, bands within ±12.",
    pedal === undefined ? RIG.any : pocket ? RIG.pocket : RIG.matribox,
    'What the person states wins: their values (inside a range they give), guitar and pickup names as written; an unknown name: say so, do not guess. Single coils or low output: a little more gain and gate.',
  ];
}

/** What to do, and to say, when the pedal has no model of the gear a reference used. */
export const TONE_APPROXIMATION = "No model of the reference's gear: pick the closest by family and gain class and tell the person it is an approximation, naming what stands in for what.";

/** The whole guide as one text, for a client that drives any pedal. */
export const TONE_STYLE_GUIDE = [...toneStyleLines(), TONE_APPROXIMATION].join(' ');
