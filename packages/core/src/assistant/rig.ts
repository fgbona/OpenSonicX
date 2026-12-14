/**
 * Where the person plays, what their CLONE captures hold and the guitar they play, for every surface
 * of the tone assistant: the editor's chat, the desktop app's AI connection and the stdio MCP server.
 * The editor keeps these per browser; the MCP server keeps its own (set_rig). The refusals here are
 * the ones the editor's tools apply, so an external client gets the same answers.
 */
import { mbDefaultCloneName } from '../matribox/clone.ts';
import { mbSameName } from '../matribox/edit.ts';
import { AMP_RETURN_CAB_ON, AMP_RETURN_NOTE, AMP_RETURN_REFUSAL, irOn, playerGearLine, type ToneHost } from './chat.ts';

/** 'full': headphones, a PA or an interface (the sound needs a CAB or IR); 'amp-return': into a real amp's FX return. */
export type PlayRig = 'full' | 'amp-return';

/** Anything read from storage or a client: amp-return only when it says so, else the default. */
export const asPlayRig = (v: unknown): PlayRig => (v === 'amp-return' ? 'amp-return' : 'full');

/** What a CLONE capture holds: the amp alone, a full rig (amp and cab), a pedal, or unknown (the unit cannot say). */
export type CloneKind = 'amp' | 'full-rig' | 'pedal' | 'unknown';

export const CLONE_KINDS: readonly CloneKind[] = ['amp', 'full-rig', 'pedal', 'unknown'];

/** TONE3000's gear for a capture as a kind; anything else (outboard, missing) is unknown. */
export const cloneKindFromGear = (gear: string | undefined): CloneKind => (gear === 'amp' || gear === 'full-rig' || gear === 'pedal' ? gear : 'unknown');

/** What the assistant is told after a filled slot's name; unknown says nothing. */
export const cloneKindNote = (kind: CloneKind | undefined): string => (kind === 'amp' ? 'amp only' : kind === 'full-rig' ? 'full rig: includes a cab' : kind === 'pedal' ? 'pedal' : '');

/** Why a Matribox chain change is refused when it plays a full-rig CLONE into an amp's FX return. */
export const AMP_RETURN_CLONE_REFUSAL =
  "the person plays into an amp's FX return (its power amp and speaker are the cabinet), and that CLONE holds a full-rig capture (amp and cab together): do not turn it on, add it or switch a CLONE to it; use an amp-only or unknown-type capture or an AMP model, and leave the rest of the change as it is.";

/** A Matribox block as the refusals see it: its module and model names, and whether it is on. */
export interface RigBlock {
  readonly module: string;
  readonly model?: string;
  readonly on: boolean;
}

const cabsOn = (chain: readonly RigBlock[]): number => chain.filter((b) => b.on && (b.module === 'CAB' || b.module === 'IR')).length;

/** The CLONE slot (0-based) a block plays ("Clone 3" is slot 2), or -1. */
const cloneSlot = (b: RigBlock): number => (b.module === 'CLONE' && b.model ? (Array.from({ length: 10 }, (_, i) => i).find((i) => mbSameName(b.model!, mbDefaultCloneName(i))) ?? -1) : -1);

/** For each full-rig CLONE slot, how many blocks of the chain are on and play it. */
function fullRigOn(kinds: readonly CloneKind[], chain: readonly RigBlock[]): ReadonlyMap<number, number> {
  const slots = chain.filter((b) => b.on).map(cloneSlot);
  return new Map(slots.filter((s) => kinds[s] === 'full-rig').map((s) => [s, slots.filter((x) => x === s).length]));
}

/**
 * The refusal for a Matribox chain going from `before` to `after` (build_tone: `before` is empty),
 * or null. Into an amp's FX return: no more CAB/IR on than before, no model swap of one that is on
 * (`swapsCabOn`), and no full-rig CLONE played more than before.
 */
export function mbRigRefusal(rig: PlayRig, kinds: readonly CloneKind[], before: readonly RigBlock[], after: readonly RigBlock[], swapsCabOn = false): string | null {
  if (rig !== 'amp-return') return null;
  if (swapsCabOn || cabsOn(after) > cabsOn(before)) return AMP_RETURN_REFUSAL;
  const had = fullRigOn(kinds, before);
  return [...fullRigOn(kinds, after)].some(([slot, n]) => n > (had.get(slot) ?? 0)) ? AMP_RETURN_CLONE_REFUSAL : null;
}

/** What a client that drives the pedal from outside the editor is told with the preset (it never sees the chat's state). */
export interface RigContext {
  readonly rig: PlayRig;
  /** The player's instrument or gear as text; cleaned here (playerGearLine). */
  readonly gear?: string;
  /** The loaded preset has a CAB or IR on. */
  readonly cabOn?: boolean;
  /** The filled CLONE slots (Matribox), 0-based. */
  readonly clones?: readonly { readonly slot: number; readonly name: string; readonly kind: CloneKind }[];
}

/** Where the editor's surfaces say these come from (the desktop app's AI connection). */
export const EDITOR_RIG_SOURCE =
  "The person sets these in the OpenSonicX editor (the assistant's Rig option, My instruments, the capture type in the Clones panel); the tools refuse what does not fit.";

const FULL_NOTE = 'How the person plays: full rig (headphones, a PA or an interface), so the chain ends with a matching CAB or IR.';

/** The rig, its warning, the player's gear and the captures with their kinds; `source` says where they are changed. */
export function rigReport(c: RigContext, source = ''): string {
  const intoAmp = c.rig === 'amp-return';
  const clone = (k: { slot: number; name: string; kind: CloneKind }) => {
    const note = [cloneKindNote(k.kind) || 'type unknown', intoAmp && k.kind === 'full-rig' ? "refused while playing into an amp's FX return" : ''].filter(Boolean).join('; ');
    return `- ${mbDefaultCloneName(k.slot)}: "${k.name}" (${note})`;
  };
  return [
    [intoAmp ? AMP_RETURN_NOTE : FULL_NOTE, intoAmp && c.cabOn ? AMP_RETURN_CAB_ON : '', source].filter(Boolean).join(' '),
    playerGearLine(c.gear) || "Player's gear: not given.",
    c.clones?.length ? `Your captures (CLONE slots):\n${c.clones.map(clone).join('\n')}` : '',
  ]
    .filter(Boolean)
    .join('\n');
}

/** The report for the Pocket Master and the Smart Box, from the editor's ToneHost. */
export const chatReport = (host: ToneHost, source = ''): string => rigReport({ rig: asPlayRig(host.rig?.()), gear: host.gear?.(), cabOn: irOn(host.snapshot().preset) > 0 }, source);
