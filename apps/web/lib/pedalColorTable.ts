/**
 * The enclosure colour of the real pedal behind a model, keyed by the catalog's `basedOn` text
 * (Matribox models.json, and the Pocket Master's MODEL_INFO where its spelling differs). Colours are
 * facts read from retailer, manufacturer and reference pages, one source per gear; `hex` is the
 * enclosure as it looks, and pedalColors.ts nudges it per theme until it keeps 3:1 against the tile.
 *
 * Special cases:
 * - Black pedals (Marshall, Rat, Friedman, Vox, Dunlop, ISP, Mesa, Xotic EP) get a light-gray `dark`
 *   accent, the colour of their print, since black cannot be seen on a dark tile. On the light theme
 *   the black itself reads.
 * - White / cream pedals (OCD, RC Booster, Micro Amp) keep their off-white on the dark theme; on the
 *   light theme off-white cannot hold 3:1, so it is darkened to the lightest gray that does.
 * - Silver / chrome / gray (Ross, Keeley C4, JP95, Uni-Vibe, CE-1) are mid grays: used as they are,
 *   nudged only if a theme needs it.
 * - Yellow and pale colours darken on the light theme (the same nudge), so a yellow pedal is ochre there.
 *
 * Not listed, so the block keeps its module colour: rack / modeller gear (TC Electronic 2290, FAS BBD
 * Stereo), gear whose colour varies by version or has no source (Hermida Zendrive, Paul Cochrane
 * Timmy, EH Big Muff Pi, Sola Sound Tone Bender Mk II, Dallas-Arbiter Fuzz Face, EH Small Stone,
 * Voodoo Lab Micro Vibe, Demeter Tremulator, Keeley Compressor, Hotone Bass Press, Freebird
 * Monophonic PS), and every model with no `basedOn`.
 */
export interface GearColor {
  readonly hex: string;
  /** A page that gives the colour. */
  readonly src: string;
  /** The colour in words. */
  readonly note: string;
  /** The accent drawn on the dark / light theme, when the automatic nudge of `hex` is not the one wanted. */
  readonly dark?: string;
  readonly light?: string;
}

/** The accent of a black pedal on the dark theme: light gray, close to its print. */
const BLACK_PRINT = '#c4c7cc';
const R = 'https://reverb.com/item/';
const GPX = 'https://www.guitarpedalx.com/news/gpx-blog/pedal-design-101---pedal-primary-colour-wheel-and-which-pedals-own-a-particular-colour';
const ROSS = 'https://www.effectsdatabase.com/model/ross/audibles/compressor/gray';
const PROCO = 'https://en.wikipedia.org/wiki/Pro_Co_RAT';
const ISP = `${R}98276797-isp-technologies-deci-mate-noise-gate-2018-black`;
const CE1 = 'https://support.roland.com/hc/en-us/articles/201927539-CE-1-Technical-Specifications';
const TS808 = `${R}29011248-ibanez-ts808-tube-screamer-green`;

const gear = (hex: string, src: string, note: string): GearColor => ({ hex, src, note });
const black = (hex: string, src: string): GearColor => ({ hex, src, note: 'black', dark: BLACK_PRINT });

export const GEAR_COLORS: Readonly<Record<string, GearColor>> = {
  // DYN
  'Ross Compressor': gear('#9a9ea3', ROSS, 'gray'),
  'Keeley C4 4-knob compressor': gear('#c0c0c0', `${R}96869716-keeley-c4-4-knob-compressor-2010s-silver`, 'silver'),
  'MXR M133 Micro Amp': gear('#f2f2f2', 'https://www.zzounds.com/item--MXRM133', 'white (current reissue)'),
  'Xotic EP Booster': black('#1a1a1a', 'https://reverb.com/uk/p/xotic-ep-booster'),
  'Xotic AC Booster': gear('#f2c500', 'https://www.guitarcenter.com/Xotic-Effects/AC-Booster-V2-Effects-Pedal-Yellow-1500000459132.gc', 'yellow'),
  'Xotic BB Preamp': gear('#e2541b', `${R}23555167-xotic-bb-preamp-v1-5-overdrive-effects-pedal`, 'vermillion orange'),
  'Xotic RC Booster': gear('#f2f2f2', 'https://guitarcenter.com/Xotic-Effects/RC-Booster-Classic-Effects-Pedal.gc', 'white'),
  'Boss FA-1': gear('#5fb04a', `${R}94087471-boss-fet-fa-1-1984-lime-green`, 'lime green'),
  'Boss AC-2': gear('#f2d21b', `${R}98250729-boss-ac-2-acoustic-simulator-silver-label-1997-2006-yellow`, 'yellow'),
  'ISP Decimator': black('#1a1a1a', ISP),
  'ISP Decimator noise gate': black('#1a1a1a', ISP),
  // WAH
  'Vox V845': black('#111111', 'https://www.sweetwater.com/store/detail/V845--vox-v845-wah-pedal'),
  'Dunlop Cry Baby': black('#1a1a1a', `${R}50838352-dunlop-gcb95-cry-baby-wah-effect-pedal-2022-black`),
  'Dunlop JP95': gear('#8c8c8c', 'https://www.jimdunlop.com/john-petrucci-cry-baby-wah', 'smoked chrome'),
  // DRV
  'Ibanez TS808': gear('#3f9b3a', TS808, 'green'),
  'Ibanez TS-808 Tube Screamer': gear('#3f9b3a', TS808, 'green'),
  'Ibanez TS9': gear('#3e9b4f', `${R}70855240-ibanez-ts9-tube-screamer-overdrive-pedal-green`, 'green'),
  'Boss OD-1': gear('#f2c500', 'https://retrofret.com/products/boss-od-1-overdrive-effect-1980-12197', 'yellow'),
  'Providence SOV-2': gear('#c8202a', `${R}92086235-providence-stampede-od-sov-2-overdrive`, 'red'),
  'Boss SD-1 (MIJ)': gear('#f4c400', `${R}4891431-boss-sd-1-super-overdrive-pedal`, 'yellow'),
  'Boss BD-2': gear('#5ba4d8', `${R}95052114-boss-bd-2-blues-driver-blue`, 'blue'),
  'Fulltone OCD': gear('#efebdd', `${R}103288061-fulltone-ocd-v2-white`, 'white / cream'),
  'Marshall Bluesbreaker': black('#141414', 'https://www.marshall.com/kz/en/product/bluesbreaker-vintage-reissue-pedal'),
  'Marshall Drivemaster': black('#141414', 'https://www.marshall.com/us/en/product/drivemaster-vintage-reissue-pedal?pid=1007077'),
  "Marshall Guv' Nor": black('#141414', 'https://www.marshall.com/us/en/product/guvnor-vintage-reissue-pedal'),
  'Marshall Shred Master': black('#141414', 'https://www.marshall.com/tn/en/product/shredmaster-vintage-reissue-pedal'),
  'Boss DS-1 (MIJ)': gear('#f26b21', 'https://articles.boss.info/all-about-the-ds-1-the-benchmark-boss-distortion/', 'orange'),
  'ProCo The Rat (LM308 Ver.)': black('#151515', PROCO),
  'ProCo The Rat (early LM308 op-amp version)': black('#151515', PROCO),
  'MXR M104 Distortion+': gear('#f5d800', `${R}96767911-mxr-m104-distortion-1995-present-yellow`, 'yellow'),
  'MI Audio Crunch Box': gear('#b3262e', 'https://foundsound.com.au/products/31524', 'red'),
  'Suhr Riot': gear('#5b2a86', 'https://www.guitarcenter.com/Suhr/Riot-Purple-1500000321332.gc', 'purple'),
  'Friedman BE-OD': black('#1a1a1a', `${R}84251546-friedman-be-od-overdrive-2010s-black`),
  'Boss ODB-3': gear('#e8b800', `${R}98030496-boss-odb-3-bass-overdrive-silver-label-1994-present-yellow`, 'yellow'),
  // EQ
  'Mesa/Boogie 5-band graphic EQ': black('#1a1a1a', 'https://www.guitarcenter.com/Mesa-Boogie/Boogie-Five-Band-Graphic-Equalizer-Pedal-Black-1500000347408.gc'),
  // MOD
  'Boss CE-1 (Ch Mode)': gear('#9a9ea3', CE1, 'gray'),
  'Boss CE-1 (Vib Mode)': gear('#9a9ea3', CE1, 'gray'),
  'Boss DC-2': gear('#a98ad0', `${R}97968023-boss-dc-2-dimension-c-pedal`, 'lilac'),
  'Boss CE-2B': gear('#7a5230', 'https://reverb.com/p/boss-ce-2b-bass-chorus', 'brown'),
  'Arion SCH-1 Stereo Chorus': gear('#3f6fb5', `${R}83025025-arion-sch-1-stereo-chorus-1980s-blue`, 'blue (the commonest finish)'),
  'Boss VB-2': gear('#3f6fb5', `${R}96484793-boss-vb-2-vibrato-1982-blue`, 'blue'),
  'MXR Phase 90': gear('#e8731a', GPX, 'orange'),
  'MXR M101 Phase 90': gear('#e8731a', GPX, 'orange'),
  'Boss PH-1': gear('#3e9b4f', GPX, 'green'),
  'Shin-Ei Uni-Vibe': gear('#8a8d8f', `${R}2862567-shin-ei-univibe-1969-vintage-original`, 'gray'),
  // DLY
  'Boss DM-2': gear('#c2185b', GPX, 'cerise'),
  'Maxon AD999': gear('#e86aa6', 'https://reverb.com/p/maxon-ad999', 'pink'),
};
