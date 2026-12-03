import type { Lang } from './i18n.ts';

/**
 * What a menu parameter is called under its menu. A caption names WHAT is chosen, so it reads with the
 * menu ("Voicing: Cool/Hot"); it is never the value. The catalog's own names (CHAR, MidFreq, S-Rate) are
 * the protocol's and stay as they are for the AI and MCP: this is only the faceplate's wording.
 */
interface Caption {
  readonly en: string;
  readonly pt: string;
}

const MODE: Caption = { en: 'Mode', pt: 'Modo' };
const VOICING: Caption = { en: 'Voicing', pt: 'Timbre' };
const MID_FREQ: Caption = { en: 'Mid frequency', pt: 'Freq. dos médios' };

/** Keyed `model|catalog param name` (the same model and parameter on the Pocket Master, Smart Box and Matribox share a row). */
export const MENU_CAPTIONS: Readonly<Record<string, Caption>> = {
  'Voks 30TB|Char': VOICING,
  'CHIME-30D|Char': VOICING,
  'A BassVT|MidFreq': MID_FREQ,
  'BASS-HD|Midrange': MID_FREQ,
  'Touch Wah|Mode': MODE,
  'AUTOWAH|Mode': MODE,
  'AC G|Mode': MODE,
  'AC SIM|Mode': MODE,
  'AMBR-D|Mode': { en: 'Filter type', pt: 'Tipo de filtro' },
  'CLR-D|Mode': MODE,
  'ROAR-D|Mode': MODE,
  'BASS-OD|Mode': VOICING,
  'CHOR-WIDE|Mode': MODE,
  'PHAS-S|Color': { en: 'Color', pt: 'Cor' },
  'PULS-V|Mode': MODE,
  'Smart Harmony|Key': { en: 'Key', pt: 'Tom' },
  'Smart Harmony|Mode': { en: 'Scale', pt: 'Escala' },
  'Smart Harmony|Interval 1': { en: 'Interval 1', pt: 'Intervalo 1' },
  'Smart Harmony|Interval 2': { en: 'Interval 2', pt: 'Intervalo 2' },
  'Pedal Shift|Range': { en: 'Shift range', pt: 'Faixa do shift' },
  'Rack Digital|Phase Reverse': { en: 'Phase reverse', pt: 'Inversão de fase' },
  'Rack Digital|Low Cut': { en: 'Low cut', pt: 'Corte de graves' },
  'Rack Digital|High Cut': { en: 'High cut', pt: 'Corte de agudos' },
};

/** A time or rate whose Sync is on is a list of tempo divisions: keyed by the catalog's name. */
export const SYNC_CAPTIONS: Readonly<Record<string, Caption>> = {
  Time: { en: 'Time (sync)', pt: 'Tempo (sync)' },
  'Time A': { en: 'Time A (sync)', pt: 'Tempo A (sync)' },
  'Time B': { en: 'Time B (sync)', pt: 'Tempo B (sync)' },
  Rate: { en: 'Rate (sync)', pt: 'Taxa (sync)' },
  'S-Rate': { en: 'Sweep rate (sync)', pt: 'Taxa do sweep (sync)' },
  'Sweep Rate': { en: 'Sweep rate (sync)', pt: 'Taxa do sweep (sync)' },
  'Flg Rate': { en: 'Flanger rate (sync)', pt: 'Taxa do flanger (sync)' },
  'Trm Rate': { en: 'Tremolo rate (sync)', pt: 'Taxa do tremolo (sync)' },
  'Phs Rate': { en: 'Phaser rate (sync)', pt: 'Taxa do phaser (sync)' },
  'Pan Rate': { en: 'Pan rate (sync)', pt: 'Taxa do pan (sync)' },
};

/** The caption under a menu: the model's own row, else the tempo-division row, else the catalog name. */
export function menuCaption(lang: Lang, model: string | undefined, name: string): string {
  const row = (model !== undefined ? MENU_CAPTIONS[`${model}|${name}`] : undefined) ?? SYNC_CAPTIONS[name];
  return row ? row[lang] : name;
}
