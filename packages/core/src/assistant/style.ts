/**
 * How to stage gain and effects for a style, for every pedal's assistant and the desktop app's AI
 * connection (its own entry point, @pocket-master/core/style, so the app's main process does not
 * bundle the catalogs). Without it a model built "timbre do Van Halen" on the Smart Box with the
 * drive off, amp Gain 20 and no idea that unranged parameters run 0..100. Every request pays for
 * it: keep it short.
 */
export const TONE_STYLE_GUIDE = [
  'Match the gain to the style (parameters run 0..100 unless a range is given; 50 is noon).',
  'Prefer the amp family and channel the reference recording actually used. Push a crunch amp with an overdrive only when the reference did (e.g. a Marshall without master volume plus a boost); otherwise pick the amp whose gain class (clean, crunch, high gain) matches the style, raising Gain on a "crunch to high gain" amp.',
  'Clean: a clean amp, Gain 10-35. Blues and classic rock: a crunch amp, Gain 40-65.',
  'Hard rock and 80s lead (a cranked British amp: Van Halen, Slash): Gain 60-80.',
  'Metal: a high-gain amp, Gain 55-75, tightened by an overdrive at low gain.',
  'Keep the drive on when the style uses one; turn it off only for clean tones or when the amp alone gives the gain.',
  'Mids at noon or above for rock and leads; scoop only for some metal.',
  'Delay off or short and low unless the style is known for it; reverb modest (Mix 10-25) for rock and high gain, more for clean and ambient.',
  'What the person states wins: keep their values (for a range, pick inside it) and take guitar and pickup names as written; if a name is unknown, say so in one phrase instead of guessing what it is. Single-coil or low-output pickups: a little more gain and gate.',
  "Cabinet or IR blocks off when the person plays into an amp's FX return or a real cabinet; on otherwise.",
].join(' ');
