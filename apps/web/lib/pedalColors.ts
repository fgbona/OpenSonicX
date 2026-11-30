import type { CSSProperties } from 'react';
import { GEAR_COLORS } from './pedalColorTable.ts';

/**
 * The enclosure colour of the real pedal a model is based on, as the tint of its block. The facts
 * live in pedalColorTable.ts; this turns one into a tint that stays legible in both themes.
 */

/** Worst-case surfaces a tint is drawn on (borders, LED, knob arcs): the dark tile/panel and the light tile. */
export const TINT_BG = { dark: '#1c1e22', light: '#e3e5e8' } as const;
/** WCAG non-text contrast. */
export const MIN_TINT_CONTRAST = 3;

type Rgb = readonly [number, number, number];
const parse = (hex: string): Rgb => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as unknown as Rgb;
const toHex = (c: Rgb) => `#${c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`;
const mix = (a: Rgb, b: Rgb, t: number): Rgb => [0, 1, 2].map((i) => a[i]! + (b[i]! - a[i]!) * t) as unknown as Rgb;

export function luminance(hex: string): number {
  const [r, g, b] = parse(hex)
    .map((v) => v / 255)
    .map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}

/** The pedal's colour for one theme: itself when it reads, else nudged toward white (dark) or black (light) until it does. */
export function legible(hex: string, theme: 'dark' | 'light'): string {
  const target = parse(theme === 'dark' ? '#ffffff' : '#000000');
  for (let t = 0; t <= 1; t += 0.02) {
    const c = toHex(mix(parse(hex), target, t));
    if (contrast(c, TINT_BG[theme]) >= MIN_TINT_CONTRAST + 0.1) return c;
  }
  return theme === 'dark' ? '#ffffff' : '#000000';
}

/** The real pedal's enclosure as it looks, for the drawing in its tile (undefined when the gear has no colour). */
export function gearHex(basedOn: string | undefined): string | undefined {
  return basedOn ? GEAR_COLORS[basedOn]?.hex : undefined;
}

/** The tint of a model's real pedal for each theme, or null when it has none (keeps the module's colour). */
export function gearTints(basedOn: string | undefined): { dark: string; light: string } | null {
  const gear = basedOn ? GEAR_COLORS[basedOn] : undefined;
  if (!gear?.hex) return null;
  return { dark: gear.dark ?? legible(gear.hex, 'dark'), light: gear.light ?? legible(gear.hex, 'light') };
}

/** The `--tint` value: a pair that follows the page's colour scheme (light-dark resolves per element, so theme and system choices both work). */
export function pedalTint(basedOn: string | undefined): string | null {
  const t = gearTints(basedOn);
  return t ? `light-dark(${t.light}, ${t.dark})` : null;
}

export function pedalStyle(tint: string | null | undefined): CSSProperties | undefined {
  return tint ? ({ '--tint': tint } as CSSProperties) : undefined;
}
