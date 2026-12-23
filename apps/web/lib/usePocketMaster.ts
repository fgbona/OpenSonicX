'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  applyEdit,
  applyStates,
  decodeCurrentPreset,
  decodeFirmware,
  fromHex,
  decodeNotification,
  describeChainNotice,
  decodePreset,
  describeEdits,
  diffPresets,
  editToCommands,
  editsNotTaken,
  refusedEdit,
  decodeGlobalWrite,
  globalsNotTaken,
  isFsTargetWrite,
  modelOf,
  syncTargetOf,
  parseFrame,
  type GlobalSetting,
  EditCommand,
  MessageType,
  Query,
  backupAllSlots,
  backupStoredSlot,
  loadIntoEditBuffer,
  presetFile,
  forPedal,
  pedalOfPort,
  presetLabel,
  readStoredPreset,
  restoreAllFromBackup,
  restoreFromBackup,
  reorderPresets,
  saveToSlot,
  type BackupFile,
  type Edit,
  type Frame,
  type Pedal,
  type Preset,
  type PresetFile,
  type Progress,
  type SaveResult,
  type SlotBackup,
  type PracticeControl,
  type SmartBoxControl,
  type SlotWrite,
} from '@pocket-master/core';
import type { MidiPort, PedalKind } from '@pocket-master/core';
import { tapPort } from './matriboxLog';
import { copyStoredPreset, LinkClosedError, linkPedal, PocketMasterLink, readProfileNames, readUserIrNames, type LogEntry } from '@pocket-master/core';
import { findPedal, openMidi, pedalPortsKey, webMidiPort, type FoundPedal } from './midi';
import { EMPTY_HISTORY, record, redo as redoStep, undo as undoStep, type History } from './history';
import { connectBluetooth } from './ble';
import { en } from './messages';

import type { SlotToday } from './restoreDiff';
import { batchBackup, prstFileName, prstWriter } from './prstBatch';
import { downloadBackup, downloadText, loadBackups, removeBackup, storeBackup } from './backupStore';

export const LOG_LIMIT = 2000;
/** After a model or chain change the pedal applies defaults; re-read once it settles. */
const SETTLE_MS = 250;

/** A Smart Box edit is read back once the editor has been quiet this long (a knob drag sends many). */
const VERIFY_MS = 400;

/** One pending Smart Box read-back check per thing an edit sets; a later edit of it replaces the earlier. */
const checkKey = (e: Edit) =>
  e.kind === 'param' ? `param:${e.module}:${e.alg}` : e.kind === 'on' || e.kind === 'model' ? `${e.kind}:${e.module}` : e.kind === 'footswitch' ? `footswitch:${e.footswitch}:${e.module}` : e.kind;

/** Names of the Smart Box settings in the "not applied" message. */
const GLOBAL_LABELS: Readonly<Record<GlobalSetting, string>> = {
  masterVolume: 'Master',
  inputLevel: 'Input',
  fxRecLevel: 'FX rec',
  monitorLevel: 'Monitor',
  btRecLevel: 'BT rec',
  mode: 'Recording',
  reamp: 'Re-amp',
  expFsType: 'EXP / FS type',
  backlight: 'Backlight',
  eco: 'ECO',
  bootProtection: 'Boot anti-touch protection',
  battOnly: 'Battery only',
};

/** True for an `11 11` setting write (the EXP/FS targets, 11 16 / 11 17, are not read back). */
/** Writes the settings re-read follows: settings, and footswitch targets so 08 04 moving with them is expected. */
const isSettingWrite = (bytes: Uint8Array) => decodeGlobalWrite(parseFrame(bytes).payload) !== null || isFsTargetWrite(bytes);

/** After a factory reset, look for the pedal again once it has had time to reboot. */
const REBOOT_MS = 5000;
/** A USB pedal that did not answer once opened: the pause between closing its ports and opening them again. */
const REOPEN_MS = 2000;

/** idle: no MIDI access (yet); ready: MIDI on, waiting for a pedal to be plugged in. */
export type Status = 'idle' | 'requesting' | 'ready' | 'connecting' | 'connected' | 'reading';

export interface PocketMasterState {
  readonly status: Status;
  /** How the pedal is connected, while it is: USB MIDI ports or Bluetooth LE MIDI. */
  readonly transport: 'usb' | 'ble' | null;
  readonly error: string | null;
  /** The browser refused MIDI access (or wants a click first): the toolbar offers to ask again. */
  readonly midiRefused: boolean;
  readonly preset: Preset | null;
  readonly presetIndex: number | null;
  /** Edit buffer as first read for this preset; Revert brings the pedal back to it. */
  readonly restorePoint: Preset | null;
  readonly log: readonly LogEntry[];
  /** A save or restore in progress; live edit and automatic re-reads pause meanwhile. */
  readonly busy: Progress | null;
  /** Preset names as last read from the pedal (index 0..99). */
  readonly names: readonly string[] | null;
  /** Backups kept in this browser, newest first. */
  readonly backups: readonly BackupFile[];
  /** Backups taken by the last save or restore, offered for download when it ends. */
  readonly flowBackups: readonly BackupFile[];
  /** Set when the browser could not keep a backup; the user must download it. */
  readonly storageWarning: string | null;
  /** Names the owner gave the five user IR slots, null for an empty slot. */
  readonly irNames: readonly (string | null)[] | null;
  /** Names of the five captured-profile slots, null for an empty slot. */
  readonly profileNames: readonly (string | null)[] | null;
  /** The pedal's own "edit buffer differs from the slot" flag (12 45), null until read. */
  readonly pedalModified: boolean | null;
  /** Live edits that Undo and Redo step through; cleared when another preset is read. */
  readonly history: History;
  /** Firmware version reported by the pedal ("V1.3.3"), null until read or when unknown. */
  readonly firmware: string | null;
  /** The tuner as the editor last set it; the pedal does not report it. */
  readonly tuner: boolean;
  /** Which pedal is connected, told by its port name; the Matribox has its own editor. */
  readonly pedal: PedalKind | null;
  /** The Matribox II Pro's open ports while it is the connected pedal (its editor drives them). */
  readonly matribox: MidiPort | null;
  /** The settings reply (12 10) a Smart Box read-back found differing from what was written: the open Global options show it. */
  readonly globalsReadback: Uint8Array | null;
}

const INITIAL: PocketMasterState = {
  transport: null,
  status: 'requesting',
  error: null,
  midiRefused: false, // the page asks for MIDI as it loads
  preset: null,
  presetIndex: null,
  restorePoint: null,
  log: [],
  busy: null,
  names: null,
  backups: [],
  flowBackups: [],
  storageWarning: null,
  irNames: null,
  profileNames: null,
  pedalModified: null,
  history: EMPTY_HISTORY,
  firmware: null,
  tuner: false,
  pedal: null,
  matribox: null,
  globalsReadback: null,
};

const message = (e: unknown) => (e instanceof Error ? e.message : String(e));

/** True when the pedal itself announced a preset change (footswitch or knob on the unit). */
const isPresetChange = (f: Frame) => f.payload[0] === MessageType.GET && f.payload[1] === Query.CURRENT_PRESET;
/** The pedal reports 12 45 01 after the first edit and 12 45 00 after a save or a preset load. */
const modifiedFlag = (f: Frame) => (f.payload[0] === MessageType.GET && f.payload[1] === Query.MODIFIED && f.payload.length >= 3 ? f.payload[2] !== 0 : null);

/** Edits of one control merge into one Undo step while it is being turned. */
const stepKey = (edits: readonly Edit[]): string | null => {
  const [e] = edits;
  if (edits.length !== 1 || !e) return null;
  if (e.kind === 'param') return `param:${e.module}:${e.alg}`;
  return e.kind === 'volume' || e.kind === 'bpm' ? e.kind : null;
};

const safeModified = (preset: Preset | null, restorePoint: Preset | null) => {
  if (!preset || !restorePoint) return false;
  try {
    return diffPresets(preset, restorePoint).length > 0;
  } catch (e) {
    console.error('could not compare with the restore point', e);
    return true;
  }
};

export function usePocketMaster() {
  const [state, setState] = useState<PocketMasterState>(INITIAL);
  const access = useRef<MIDIAccess | null>(null);
  const link = useRef<PocketMasterLink | null>(null);
  const connecting = useRef(false);
  /** Closes what the link runs over: the Bluetooth connection; nothing for USB ports. */
  const transportClose = useRef<(() => void) | null>(null);
  const settleTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Edits and Revert work on the latest values, not on a stale render.
  const presetRef = useRef<Preset | null>(null);
  const restoreRef = useRef<Preset | null>(null);
  // Written together with presetRef, so code running right after a read (the tone assistant's
  // tools) sees the new preset's index and modified flag before React renders the new state.
  const indexRef = useRef<number | null>(null);
  const pedalModifiedRef = useRef<boolean | null>(null);
  const historyRef = useRef<History>(EMPTY_HISTORY);
  /** The latest state, for the tone assistant's tool calls, which read it when they run. */
  const stateRef = useRef<PocketMasterState>(INITIAL);
  /** Bumped by every edit; a dump requested before the latest edit is stale. */
  const editGeneration = useRef(0);
  const notifyRef = useRef<(f: Frame) => void>(() => undefined);
  /** Smart Box: the edits sent since the last read-back, checked against the unit once it is quiet. */
  const pendingChecks = useRef<ReadonlyMap<string, Edit>>(new Map());
  const verifyTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const verifyRef = useRef<() => Promise<void>>(async () => undefined);
  /** Smart Box settings: the frames sent since the last check, the 12 10 reply from before the first, and the check's timer. */
  const pendingGlobals = useRef<readonly Uint8Array[]>([]);
  const globalsBase = useRef<Promise<Uint8Array> | null>(null);
  const globalsGeneration = useRef(0);
  const globalsTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const verifyGlobalsRef = useRef<() => Promise<void>>(async () => undefined);
  const busyRef = useRef(false);
  const backupsRef = useRef<BackupFile[]>([]);
  /** The USB ports the open connection runs over, to notice them being unplugged. */
  const usbPorts = useRef<{ input: string; output: string } | null>(null);
  /** The plugged-in pedal ports last seen (pedalPortsKey): a change is a plug or an unplug. */
  const seenPorts = useRef<string | null>(null);
  const syncRef = useRef<() => void>(() => undefined);
  /** The heartbeat's verdict (a link that went silent): the link it watched, and whether it ran over Bluetooth. */
  const deadRef = useRef<(dead: PocketMasterLink, ble: boolean) => void>(() => undefined);
  const rebootTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  /** Counts USB connection attempts; drop() bumps it so an attempt in flight gives up. */
  const attempts = useRef(0);
  const requestingMidi = useRef(false);
  /** The USB input port last closed and opened again because its pedal did not answer; one quick reopen per port. */
  const reopened = useRef<string | null>(null);
  /** connect()'s way to reopen ports, set once reopen exists (it needs drop, defined after connect). */
  const reopenRef = useRef<() => void>(() => undefined);

  const patch = useCallback((p: Partial<PocketMasterState>) => setState((s) => ({ ...s, ...p })), []);

  const appendLog = useCallback((entry: LogEntry) => setState((s) => ({ ...s, log: [...s.log.slice(-(LOG_LIMIT - 1)), entry] })), []);

  /** Opens a plugged-in pedal even when its ports did not change (after Bluetooth or a reset). */
  const lookAgain = useCallback(() => {
    seenPorts.current = null;
    syncRef.current();
  }, []);

  /** Asks for MIDI (the page does on load) and follows pedals being plugged in and out from then on. */
  const enable = useCallback(async () => {
    if (access.current || requestingMidi.current) return;
    requestingMidi.current = true;
    patch({ status: 'requesting', error: null, midiRefused: false });
    try {
      const midi = await openMidi();
      access.current = midi;
      midi.onstatechange = () => syncRef.current();
      patch({ status: 'ready' });
      syncRef.current();
    } catch (e) {
      patch({ status: 'idle', error: message(e), midiRefused: 'requestMIDIAccess' in navigator });
    } finally {
      requestingMidi.current = false;
    }
  }, [patch]);

  const scheduleReread = useCallback(() => {
    if (settleTimer.current) clearTimeout(settleTimer.current);
    if (busyRef.current) return; // a save or restore drives the pedal; it re-reads when done
    settleTimer.current = setTimeout(() => void readRef.current(), SETTLE_MS);
  }, []);

  /** Reads preset number and edit buffer. Resolves with the pedal's preset, or null if stale or failed. */
  /** `freshRestorePoint` makes this read the new restore point (after Revert reloads the slot). */
  /** `locked`: the caller holds the exclusive lock (busyRef) and reads as part of its operation. */
  const read = useCallback(
    async (options: { freshRestorePoint?: boolean; locked?: boolean } = {}): Promise<Preset | null> => {
      const current = link.current;
      if (!current || (busyRef.current && !options.locked)) return null;
      patch({ status: 'reading', error: null });
      try {
        await current.drained(); // never read while edits are still on their way
        const generation = editGeneration.current;
        const index = decodeCurrentPreset((await current.request(Query.CURRENT_PRESET)).payload);
        const preset = decodePreset((await current.request(Query.EDIT_BUFFER)).payload, current.profile.pedal);
        const pedalModified = modifiedFlag(await current.request(Query.MODIFIED));
        if (link.current !== current) return null;
        if (editGeneration.current !== generation) {
          // An edit went out while the dump was in flight: this dump is older than the screen.
          scheduleReread();
          return null;
        }
        // A new preset on the pedal gets a new restore point; the same preset keeps the first one.
        const keep = !options.freshRestorePoint && restoreRef.current !== null && indexRef.current === index;
        const restorePoint = keep ? restoreRef.current! : preset;
        restoreRef.current = restorePoint;
        indexRef.current = index;
        pedalModifiedRef.current = pedalModified;
        historyRef.current = keep ? historyRef.current : EMPTY_HISTORY;
        presetRef.current = preset;
        setState((s) => ({ ...s, status: 'connected', preset, presetIndex: index, restorePoint, pedalModified, history: historyRef.current }));
        return preset;
      } catch (e) {
        // A read from a link that was closed or replaced must not touch the current state.
        if (e instanceof LinkClosedError || link.current !== current) return null;
        console.error('read failed', e);
        patch({ status: 'connected', error: message(e) });
        return null;
      }
    },
    [patch, scheduleReread],
  );
  const readRef = useRef(read);
  readRef.current = read;

  /**
   * Smart Box: reads the edit buffer back and checks every edit sent since the last check took.
   * On a mismatch the screen takes what the unit holds and the error names what did not take;
   * nothing is sent again. A newer edit during the read means a later check covers it.
   */
  const verify = useCallback(async () => {
    const current = link.current;
    if (!current || pendingChecks.current.size === 0) return;
    if (busyRef.current) {
      verifyTimer.current = setTimeout(() => void verifyRef.current(), VERIFY_MS);
      return;
    }
    try {
      await current.drained();
      const generation = editGeneration.current;
      const readback = decodePreset((await current.request(Query.EDIT_BUFFER)).payload, current.profile.pedal);
      if (link.current !== current || editGeneration.current !== generation) return; // the newer edit's check follows
      const edits = [...pendingChecks.current.values()];
      pendingChecks.current = new Map();
      const left = editsNotTaken(readback, edits);
      // The screen takes the read-back even when every edit took: the unit can change more than was
      // written (a Sync switch turns Time into a tempo division, and back into ms).
      presetRef.current = readback;
      if (left.length === 0) patch({ preset: readback });
      else patch({ preset: readback, error: `Smart Box: the unit did not take ${describeEdits(left, readback)}. The screen shows what it holds now; nothing was sent again.` });
    } catch (e) {
      if (e instanceof LinkClosedError || link.current !== current) return;
      pendingChecks.current = new Map();
      patch({ error: `Smart Box: the edit could not be read back (${message(e)}); press Read to see what the unit holds.` });
    }
  }, [patch]);
  verifyRef.current = verify;

  /**
   * Smart Box settings: once the editor is quiet, re-reads the settings (12 10) and checks every
   * written setting took and no other record moved. On a mismatch the open Global options re-read
   * and the error names what did not apply; nothing is sent again.
   */
  const verifyGlobals = useCallback(async () => {
    const current = link.current;
    if (!current || pendingGlobals.current.length === 0) return;
    if (busyRef.current) {
      globalsTimer.current = setTimeout(() => void verifyGlobalsRef.current(), VERIFY_MS);
      return;
    }
    try {
      await current.drained();
      const generation = globalsGeneration.current;
      const before = await globalsBase.current;
      const after = (await current.request(Query.GLOBALS)).payload;
      if (link.current !== current || globalsGeneration.current !== generation) return; // the newer write's check follows
      const writes = pendingGlobals.current;
      pendingGlobals.current = [];
      globalsBase.current = null;
      const { notTaken, changedElsewhere } = globalsNotTaken(before ?? after, after, writes);
      if (notTaken.length === 0 && changedElsewhere.length === 0) return;
      const left = [...notTaken.map((k) => GLOBAL_LABELS[k]), ...(notTaken.length > 0 && changedElsewhere.length > 0 ? [`also changed on its own: ${changedElsewhere.join(', ')}`] : [])].join(', ');
      const error =
        notTaken.length > 0
          ? `Smart Box: not applied: ${left}. The screen shows what the unit holds now; nothing was sent again.`
          : `Smart Box: the unit also changed settings that were not written (${changedElsewhere.join(', ')}). The screen shows what it holds now.`;
      patch({ error, globalsReadback: after });
    } catch (e) {
      if (e instanceof LinkClosedError || link.current !== current) return;
      pendingGlobals.current = [];
      globalsBase.current = null;
      patch({ error: `Smart Box: the edit could not be read back (${message(e)}); press Read to see what the unit holds.` });
    }
  }, [patch]);
  verifyGlobalsRef.current = verifyGlobals;

  /**
   * Smart Box: after a preset load (or Revert), checks the unit is on `index` and its edit buffer
   * holds what the slot stores. Throws a message naming what differs; nothing is sent again.
   */
  const verifyLoaded = useCallback(async (current: PocketMasterLink, index: number) => {
    const pedal = linkPedal(current);
    const on = await pedal.readCurrentIndex();
    if (on !== index) throw new Error(`Smart Box: the unit did not load ${presetLabel(index)} (it is on ${presetLabel(on)}). Nothing was sent again.`);
    const buffer = decodePreset(await pedal.readEditBuffer(), current.profile.pedal);
    if (!pedal.readStoredPreset) throw new Error(en['error.cannotReadStored']);
    const stored = decodePreset(await pedal.readStoredPreset(index), current.profile.pedal);
    const left = diffPresets(buffer, stored);
    if (left.length > 0) throw new Error(`Smart Box: ${presetLabel(index)} loaded, but the unit's edit buffer differs from the stored preset (${describeEdits(left, stored)}).`);
  }, []);

  /** Shows why nothing was sent and returns it (send's result). */
  const refuse = useCallback(
    (reason: string): string => {
      patch({ error: reason });
      return reason;
    },
    [patch],
  );

  /** Smart Box: remembers what the edits set and reads the edit buffer back once the editor is quiet. */
  const expectReadback = useCallback((edits: readonly Edit[], preset: Preset) => {
    const next = new Map(pendingChecks.current);
    for (const e of edits) {
      // A model swap resets that block's parameters: the knob edits before it are no longer expected.
      if (e.kind === 'model') for (const k of next.keys()) if (k.startsWith(`param:${e.module}:`)) next.delete(k);
      // A sync switch makes the unit set what it controls (Time, Rate): an earlier edit of that is no longer expected.
      if (e.kind === 'param') {
        const block = preset.chain.find((b) => b.module === e.module);
        const model = block && modelOf(preset, block);
        const target = model && syncTargetOf(model, e.alg);
        if (target) next.delete(`param:${e.module}:${target.alg}`);
      }
      next.set(checkKey(e), e);
    }
    pendingChecks.current = next;
    if (verifyTimer.current) clearTimeout(verifyTimer.current);
    verifyTimer.current = setTimeout(() => void verifyRef.current(), VERIFY_MS);
  }, []);

  /**
   * Applies edits to the screen at once and queues them for the pedal. A new edit is recorded for
   * Undo; Undo and Redo pass the history they lead to instead. Returns why nothing was sent, or null.
   */
  const send = useCallback(
    (edits: readonly Edit[], history?: History): string | null => {
      const current = link.current;
      const preset = presetRef.current;
      if (!current || !preset) return en['error.notConnected'];
      if (busyRef.current) return en['error.editorBusyShort'];
      if (edits.length === 0) return null;
      try {
        // Validate and build everything first; queue only when the whole list is good.
        const { next, commands } = edits.reduce((acc, e) => ({ next: applyEdit(acc.next, e), commands: [...acc.commands, ...editToCommands(acc.next, e)] }), {
          next: preset,
          commands: [] as Uint8Array[],
        });
        // A pedal with an allowlist (the Smart Box) takes all of a step or none of it: Undo's
        // steps are checked whole, so a step that would need a blocked write sends nothing.
        // The refusal names the change, so the assistant can send the others again without it.
        if (!commands.every((bytes) => current.allows(bytes))) {
          const blocked = refusedEdit(preset, edits, (bytes) => current.allows(bytes));
          return refuse(`${current.profile.writes?.refused ?? 'Blocked.'}${blocked ? ` Refused: ${blocked}.` : ''}`);
        }
        commands.forEach((bytes) => current.edit(bytes));
        editGeneration.current += 1;
        if (current.profile.writes) expectReadback(edits, preset);
        presetRef.current = next;
        historyRef.current = history ?? record(historyRef.current, preset, stepKey(edits), Date.now());
        patch({ preset: next, error: null, history: historyRef.current });
        // A model or chain change is followed by a re-read, so the screen shows the pedal's values.
        if (edits.some((e) => e.kind === 'model' || e.kind === 'chain')) scheduleReread();
        return null;
      } catch (e) {
        if (e instanceof LinkClosedError) return en['error.linkClosed'];
        console.error('edit failed', e);
        patch({ error: message(e) });
        return message(e);
      }
    },
    [patch, scheduleReread, refuse, expectReadback],
  );

  const edit = useCallback(
    (e: Edit) => {
      send([e]);
    },
    [send],
  );

  /** Sends the pedal back (or forward) to the preset of the previous (next) step. */
  const step = useCallback(
    (back: boolean) => {
      const preset = presetRef.current;
      if (!preset || busyRef.current) return;
      const moved = (back ? undoStep : redoStep)(historyRef.current, preset);
      if (!moved) return;
      const edits = diffPresets(preset, moved.target);
      if (edits.length > 0) {
        send(edits, moved.history);
        return;
      }
      historyRef.current = moved.history; // nothing to send: the pedal already matches
      patch({ history: moved.history });
    },
    [send, patch],
  );
  const undo = useCallback(() => step(true), [step]);
  const redo = useCallback(() => step(false), [step]);

  /**
   * The editor as the tone assistant's tools see it (preset reads, edits, Undo, Revert). Loading and
   * saving need the page's dialogs, so the page completes it into a ToneHost.
   */
  /** Throws the reason the assistant cannot change the sound now, if there is one. */
  const ready = () => {
    if (busyRef.current) throw new Error(en['error.editorBusy']);
  };
  // biome-ignore lint/correctness/useExhaustiveDependencies: ready only reads busyRef, so the copy from any render gives the same answer
  const assistantBase = useMemo(
    () => ({
      snapshot: () => {
        const s = stateRef.current;
        const preset = presetRef.current;
        const index = indexRef.current;
        if (!preset || index === null) throw new Error(en['error.noPresetRead']);
        return {
          index,
          name: (s.names?.[index] ?? '').trim(),
          preset,
          slots: { irNames: s.irNames, profileNames: s.profileNames },
          modified: safeModified(preset, restoreRef.current) || pedalModifiedRef.current === true,
          names: s.names ?? [],
        };
      },
      async applyEdits(edits: readonly Edit[]) {
        ready();
        const failure = send(edits);
        if (failure) throw new Error(failure);
      },
      async undo() {
        ready();
        if (historyRef.current.past.length === 0) return false;
        undoRef.current();
        return true;
      },
      async revert() {
        ready();
        if (!(await revertRef.current())) throw new Error(en['error.noReload']);
      },
    }),
    [send],
  );

  /**
   * Reloads the preset from its slot, as switching presets on the unit does: the edit buffer goes
   * back to exactly what is saved (undecoded fields included), even if it was edited before connecting.
   */
  const undoRef = useRef(() => {});
  undoRef.current = undo;

  const revert = useCallback(async (): Promise<boolean> => {
    const current = link.current;
    const index = state.presetIndex;
    if (!current || index === null || busyRef.current) return false;
    busyRef.current = true;
    if (settleTimer.current) clearTimeout(settleTimer.current);
    patch({ busy: { step: 'Preparing', done: 0, total: 1 }, error: null });
    try {
      await current.drained();
      pendingChecks.current = new Map(); // Revert discards the edits those checks were for
      await linkPedal(current).selectPreset(index);
      if (current.profile.writes) await verifyLoaded(current, index);
    } catch (e) {
      busyRef.current = false;
      if (!(e instanceof LinkClosedError)) patch({ busy: null, error: message(e) });
      return false;
    }
    busyRef.current = false;
    patch({ busy: null });
    return (await read({ freshRestorePoint: true })) !== null;
  }, [state.presetIndex, read, patch, verifyLoaded]);
  const revertRef = useRef(revert);
  revertRef.current = revert;

  /** Re-reads the user IR and captured-profile slot names; they are only labels, so a failure is logged. */
  const refreshSlotNames = useCallback(async () => {
    const current = link.current;
    if (!current) return;
    try {
      const names = (slots: { name: string; empty: boolean }[]) => slots.map((s) => (s.empty || !s.name ? null : s.name));
      const irs = await readUserIrNames(current);
      const profiles = await readProfileNames(current);
      if (link.current === current) patch({ irNames: names(irs), profileNames: names(profiles) });
    } catch (e) {
      if (!(e instanceof LinkClosedError)) console.error('could not read the slot names', e);
    }
  }, [patch]);

  /** The firmware version, once per connection, from the settings reply; a failure leaves it unknown. */
  const readFirmware = useCallback(async () => {
    const current = link.current;
    if (!current) return;
    try {
      const firmware = decodeFirmware((await current.request(Query.GLOBALS)).payload);
      if (link.current === current) patch({ firmware });
    } catch (e) {
      if (!(e instanceof LinkClosedError)) console.warn('could not read the firmware version', e);
    }
  }, [patch]);

  /**
   * A link's first reads: the preset, then the slot names and firmware once the pedal answered.
   * Runs again on every answered heartbeat probe until a preset is read, so a pedal that did not
   * answer at first (seen on the Smart Box with the app opened after plugging it in) is read once it does.
   */
  const readFirst = useCallback(
    async (current: PocketMasterLink) => {
      if (link.current !== current || presetRef.current !== null) return;
      if (!(await read())) return;
      await refreshSlotNames();
      await readFirmware();
    },
    [read, refreshSlotNames, readFirmware],
  );

  /**
   * Opens a plugged-in pedal's USB ports and reads it; sync() picks the pedal. An attempt is
   * abandoned when drop() runs meanwhile (the pedal was unplugged while it was being opened).
   */
  const connect = useCallback(
    async ({ kind, input, output }: FoundPedal<MIDIInput, MIDIOutput>) => {
      if (connecting.current) return; // never a second link on the same ports
      connecting.current = true;
      const attempt = ++attempts.current;
      const stale = () => attempts.current !== attempt;
      link.current?.close();
      link.current = null;
      transportClose.current?.();
      transportClose.current = null;
      usbPorts.current = { input: input.id, output: output.id };
      restoreRef.current = null;
      presetRef.current = null;
      indexRef.current = null;
      pedalModifiedRef.current = null;
      historyRef.current = EMPTY_HISTORY;
      patch({ status: 'connecting', error: null, restorePoint: null, names: null, history: EMPTY_HISTORY, firmware: null, tuner: false, pedal: kind, matribox: null });
      try {
        await Promise.all([input.open(), output.open()]);
        if (stale()) return;
        const raw = webMidiPort(input, output);
        const port = kind === 'matribox' ? tapPort(raw) : raw;
        if (kind === 'matribox') {
          // The Matribox II Pro speaks another protocol: its own editor drives the ports.
          transportClose.current = () => port.listen(null);
          patch({ status: 'connected', transport: 'usb', matribox: port });
          return;
        }
        // The Smart Box shares the Pocket Master's protocol; its link sends read queries only for now.
        const usbLink = new PocketMasterLink(port, appendLog, (f) => notifyRef.current(f), kind === 'smart-box' ? 'smart-box' : 'pocket-master');
        link.current = usbLink;
        usbLink.startHeartbeat(
          () => deadRef.current(usbLink, false),
          () => !busyRef.current,
          () => void readFirst(usbLink),
        );
        patch({ status: 'connected', transport: 'usb', error: null, irNames: null, profileNames: null });
        await readFirst(usbLink);
        // No answer at all: close the ports and open them again once, as a replug does (a replug
        // reads a pedal the app found already plugged in at launch and could not read).
        if (link.current === usbLink && presetRef.current === null && reopened.current !== input.id) {
          reopened.current = input.id;
          reopenRef.current();
        }
      } catch (e) {
        if (stale()) return;
        console.error('connect failed', e);
        link.current = null;
        usbPorts.current = null;
        patch({ status: 'ready', pedal: null, error: `Could not open the ports: ${message(e)}` });
      } finally {
        if (!stale()) connecting.current = false;
      }
    },
    [patch, appendLog, readFirst],
  );

  /** Closes the connection and forgets the pedal's preset: the page goes back to waiting for one. */
  const drop = useCallback(() => {
    if (settleTimer.current) clearTimeout(settleTimer.current);
    if (verifyTimer.current) clearTimeout(verifyTimer.current);
    pendingChecks.current = new Map();
    attempts.current += 1;
    connecting.current = false;
    link.current?.close();
    link.current = null;
    transportClose.current?.();
    transportClose.current = null;
    usbPorts.current = null;
    restoreRef.current = null;
    presetRef.current = null;
    indexRef.current = null;
    pedalModifiedRef.current = null;
    historyRef.current = EMPTY_HISTORY;
    patch({
      status: access.current ? 'ready' : 'idle',
      transport: null,
      tuner: false,
      pedal: null,
      matribox: null,
      preset: null,
      presetIndex: null,
      restorePoint: null,
      pedalModified: null,
      history: EMPTY_HISTORY,
      names: null,
      firmware: null,
    });
  }, [patch]);

  /** Connects over Bluetooth LE MIDI instead of USB; the browser's chooser needs this click. */
  const connectBle = useCallback(async () => {
    if (connecting.current) return;
    connecting.current = true;
    link.current?.close();
    link.current = null;
    transportClose.current?.();
    transportClose.current = null;
    usbPorts.current = null;
    restoreRef.current = null;
    presetRef.current = null;
    indexRef.current = null;
    pedalModifiedRef.current = null;
    const idle = () => (access.current ? 'ready' : 'idle') as Status;
    historyRef.current = EMPTY_HISTORY;
    // preset and friends are cleared too: switching from a live USB link must not leave a preset the refs no longer hold.
    patch({
      status: 'connecting',
      error: null,
      restorePoint: null,
      names: null,
      history: EMPTY_HISTORY,
      firmware: null,
      tuner: false,
      pedal: 'pocket-master',
      matribox: null,
      preset: null,
      presetIndex: null,
      pedalModified: null,
    });
    try {
      const ble = await connectBluetooth(
        (e) => patch({ error: `Bluetooth: ${message(e)}` }),
        () => {
          // The shared drop path, like a USB unplug: the start screen, not a stale editor.
          drop();
          patch({ error: en['error.bleDropped'] });
          lookAgain();
        },
      );
      transportClose.current = ble.close;
      // "Smart Box BLE" advertises itself by name; any other BLE MIDI device is taken as a Pocket Master, as before.
      const blePedal = pedalOfPort(ble.name) === 'smart-box' ? 'smart-box' : 'pocket-master';
      const bleLink = new PocketMasterLink(ble.port, appendLog, (f) => notifyRef.current(f), blePedal);
      link.current = bleLink;
      bleLink.startHeartbeat(
        () => deadRef.current(bleLink, true),
        () => !busyRef.current,
        () => void readFirst(bleLink),
      );
      patch({ status: 'connected', transport: 'ble', pedal: blePedal, error: null, irNames: null, profileNames: null });
      await readFirst(bleLink);
    } catch (e) {
      // Closing the chooser without picking is not an error worth showing.
      const cancelled = e instanceof DOMException && e.name === 'NotFoundError';
      if (!cancelled) console.error('Bluetooth connect failed', e);
      link.current = null;
      transportClose.current?.();
      transportClose.current = null;
      patch({ status: idle(), error: cancelled ? null : `Could not connect over Bluetooth: ${message(e)}` });
    } finally {
      connecting.current = false;
      if (!link.current) lookAgain(); // a USB pedal still plugged in is opened again
    }
  }, [patch, appendLog, readFirst, lookAgain, drop]);

  /**
   * A device-wide setting write (setGlobal / setExpFsTarget bytes); queued like an edit. On the
   * Smart Box each setting is read back (12 10, compared with the reply from before the writes);
   * a footswitch target (11 16) is part of that check without its value being compared, the EXP
   * target (11 17) is sent and not checked.
   */
  const writeGlobal = useCallback(
    async (bytes: Uint8Array) => {
      const current = link.current;
      if (!current || busyRef.current) return;
      try {
        const checked = current.profile.writes !== null && isSettingWrite(bytes);
        if (checked) {
          globalsGeneration.current += 1;
          if (!globalsBase.current) globalsBase.current = current.request(Query.GLOBALS).then((f) => f.payload);
          await globalsBase.current;
        }
        current.edit(bytes);
        if (checked) {
          pendingGlobals.current = [...pendingGlobals.current, bytes];
          if (globalsTimer.current) clearTimeout(globalsTimer.current);
          globalsTimer.current = setTimeout(() => void verifyGlobalsRef.current(), VERIFY_MS);
        }
      } catch (e) {
        if (e instanceof LinkClosedError) return;
        console.error('global setting write failed', e);
        globalsBase.current = null;
        patch({ error: message(e) });
      }
    },
    [patch],
  );

  /**
   * Runs `run` alone on the link (no edits or automatic re-reads meanwhile), then re-reads the slot
   * names and the preset. Resolves with its result, or null when it failed (the error is shown).
   */
  const exclusive = useCallback(
    async <T>(step: string, run: (current: PocketMasterLink) => Promise<T>): Promise<T | null> => {
      const current = link.current;
      if (!current) {
        patch({ error: en['error.connectFirst'] });
        return null;
      }
      if (busyRef.current) {
        patch({ error: en['error.pedalBusy'] });
        return null;
      }
      busyRef.current = true;
      if (settleTimer.current) clearTimeout(settleTimer.current);
      patch({ busy: { step, done: 0, total: 1 }, error: null });
      let result: T | null = null;
      let failure: string | null = null;
      try {
        await current.drained();
        result = await run(current);
      } catch (e) {
        failure = e instanceof LinkClosedError ? en['error.closedDuringOp'] : message(e);
      }
      // The follow-up reads still hold the lock, so nothing else talks to the pedal in between.
      try {
        await refreshSlotNames();
        await read({ locked: true });
      } finally {
        busyRef.current = false;
        // read() clears the error, so the operation's own failure is shown after it.
        patch({ busy: null, ...(failure ? { error: failure } : {}) });
      }
      return failure ? null : result;
    },
    [patch, read, refreshSlotNames],
  );

  /**
   * Factory reset, then disconnect: the pedal reboots and drops the link, so there is nothing to
   * re-read (the exclusive() follow-up reads would only time out against it). True once sent.
   */
  const factoryReset = useCallback(async (): Promise<boolean> => {
    const current = link.current;
    if (!current || busyRef.current) return false;
    busyRef.current = true;
    if (settleTimer.current) clearTimeout(settleTimer.current);
    patch({ busy: { step: 'Factory reset', done: 0, total: 1 }, error: null });
    try {
      await current.factoryReset();
      return true;
    } catch (e) {
      console.error('factory reset failed', e);
      patch({ error: `Factory reset was not sent: ${message(e)}` });
      return false;
    } finally {
      busyRef.current = false;
      patch({ busy: null });
    }
  }, [patch]);

  /** Loads another preset, like turning the preset knob; unsaved edits on the pedal are lost. */
  /** True once the pedal loaded it (false when busy or the link failed). */
  const loadPreset = useCallback(
    async (index: number): Promise<boolean> => {
      return (
        (await exclusive('Loading', async (current) => {
          pendingChecks.current = new Map(); // the load discards the edits those checks were for
          await linkPedal(current).selectPreset(index);
          if (current.profile.writes) await verifyLoaded(current, index);
        })) !== null
      );
    },
    [exclusive, verifyLoaded],
  );

  /**
   * Follows the USB pedals (MIDIAccess statechange): drops the connection when its ports are
   * unplugged (a power cycle leaves dead port objects behind), and opens a pedal when one is
   * plugged in and nothing is connected. A connection that is up is kept even when a pedal of
   * higher priority is plugged in: switching would pull the editor away mid-edit.
   */
  const sync = useCallback(() => {
    const midi = access.current;
    if (!midi) return;
    const inputs = [...midi.inputs.values()];
    const outputs = [...midi.outputs.values()];
    const usb = usbPorts.current;
    const plugged = (port: MIDIPort | undefined) => port?.state === 'connected';
    if (usb && !(plugged(midi.inputs.get(usb.input)) && plugged(midi.outputs.get(usb.output)))) drop();
    // Only a plug or an unplug opens a pedal: opening ports fires statechange too, and a pedal that
    // failed to open is not retried in a loop.
    const seen = pedalPortsKey([...inputs, ...outputs]);
    if (seen === seenPorts.current) return;
    seenPorts.current = seen;
    if (connecting.current || link.current || transportClose.current) return;
    const found = findPedal(inputs, outputs);
    if (found) void connect(found);
  }, [drop, connect]);
  syncRef.current = sync;
  // A silently dead link takes the disconnect path of an unplug (USB) or a Bluetooth drop. A USB
  // pedal that answered before is opened again only by a plug, as after an unplug, so a dead port
  // cannot loop. One that never answered since it was opened (the app opened with the pedal already
  // plugged in) gets its ports closed and opened again after a pause, as a replug would.
  deadRef.current = (dead, ble) => {
    if (link.current !== dead) return;
    const neverRead = presetRef.current === null;
    // ponytail: a USB pedal that never answers is reopened about every 30 s (two missed probes + REOPEN_MS); only read queries go out.
    if (!ble && neverRead) reopenRef.current();
    else drop();
    patch({ error: en['error.linkDead'] });
    if (ble) lookAgain();
  };

  /** Drops the USB link, closes its ports and opens them again after REOPEN_MS, as a replug would. */
  const reopen = useCallback(() => {
    const ports = usbPorts.current;
    const midi = access.current;
    drop(); // keeps the error shown
    if (!ports || !midi) return;
    void Promise.allSettled([midi.inputs.get(ports.input)?.close(), midi.outputs.get(ports.output)?.close()]);
    if (rebootTimer.current) clearTimeout(rebootTimer.current);
    rebootTimer.current = setTimeout(lookAgain, REOPEN_MS);
  }, [drop, lookAgain]);
  reopenRef.current = reopen;

  /** After a factory reset: the pedal reboots; it is opened again when it comes back. */
  const reconnect = useCallback(() => {
    drop();
    if (rebootTimer.current) clearTimeout(rebootTimer.current);
    // ponytail: a fixed wait; if the unit drops its USB ports while rebooting, sync() reopens it sooner.
    rebootTimer.current = setTimeout(lookAgain, REBOOT_MS);
  }, [drop, lookAgain]);

  // Ask for MIDI on load, like the official app: silent when allowed before, the browser's prompt
  // the first time. Allowing it later in the site settings connects too, without a reload.
  useEffect(() => {
    void enable(); // without Web MIDI, this shows why USB is not available here
    let status: PermissionStatus | null = null;
    let cancelled = false;
    navigator.permissions
      ?.query({ name: 'midi', sysex: true } as unknown as PermissionDescriptor)
      .then((s) => {
        if (cancelled) return;
        status = s;
        s.onchange = () => {
          if (s.state === 'granted') void enable();
        };
      })
      .catch(() => undefined); // browsers without the MIDI permission name: the Allow button stays
    return () => {
      cancelled = true;
      if (status) status.onchange = null;
    };
  }, [enable]);

  useEffect(
    () => () => {
      if (settleTimer.current) clearTimeout(settleTimer.current);
      if (rebootTimer.current) clearTimeout(rebootTimer.current);
      link.current?.close();
      transportClose.current?.();
    },
    [],
  );

  // The pedal reports what is played on it. A preset switch is re-read so edits never land on a
  // preset the screen does not show; knobs and block switches update the screen directly.
  notifyRef.current = (f: Frame) => {
    if (busyRef.current) return; // a save or restore is driving the pedal
    const flag = modifiedFlag(f);
    if (flag !== null) {
      pedalModifiedRef.current = flag;
      patch({ pedalModified: flag });
      return;
    }
    if (isPresetChange(f)) {
      scheduleReread();
      return;
    }
    if (f.payload[0] === MessageType.GET && f.payload[1] === EditCommand.CHAIN) console.debug(describeChainNotice(f.payload));
    const preset = presetRef.current;
    const change = preset ? decodeNotification(f.payload, preset) : null;
    if (!change || !preset) return;
    if (change.kind === 'reread') {
      scheduleReread();
      return;
    }
    try {
      const next = change.kind === 'states' ? applyStates(preset, change.mask) : applyEdit(preset, change);
      editGeneration.current += 1; // a dump already in flight is older than this change
      presetRef.current = next;
      patch({ preset: next });
      if (change.kind === 'states') scheduleReread(); // shown at once, then checked against the unit
    } catch (e) {
      console.error('could not apply a change reported by the pedal; re-reading', e);
      scheduleReread();
    }
  };

  useEffect(() => {
    backupsRef.current = loadBackups();
    patch({ backups: backupsRef.current });
  }, [patch]);

  const keepBackup = useCallback((file: BackupFile) => {
    const { list, stored } = storeBackup(backupsRef.current, file);
    backupsRef.current = list;
    setState((s) => ({
      ...s,
      backups: list,
      flowBackups: [...s.flowBackups, file],
      storageWarning: stored ? s.storageWarning : en['error.storage'],
    }));
    return stored;
  }, []);

  /** Runs a save or restore flow with live edit paused; on success the saved preset is the new restore point. */
  const runFlow = useCallback(
    async (target: number, flow: (pedal: Pedal, onProgress: (p: Progress) => void) => Promise<SaveResult>) => {
      const current = link.current;
      if (!current || busyRef.current) return false;
      busyRef.current = true;
      if (settleTimer.current) clearTimeout(settleTimer.current);
      patch({ busy: { step: 'Preparing', done: 0, total: 1 }, error: null, flowBackups: [] });
      let failure: string | null = null;
      try {
        await current.drained();
        const pedal = linkPedal(current);
        const result = await flow(pedal, (busy) => patch({ busy }));
        const names = await pedal.readNames();
        editGeneration.current += 1;
        presetRef.current = result.saved;
        restoreRef.current = result.saved;
        indexRef.current = target;
        pedalModifiedRef.current = false;
        busyRef.current = false;
        // The slot now holds the edit buffer, so the pedal no longer counts it as modified.
        patch({ busy: null, preset: result.saved, presetIndex: target, restorePoint: result.saved, names, pedalModified: false });
        return true;
      } catch (e) {
        console.error('save flow failed', e);
        failure = e instanceof LinkClosedError ? en['error.closedDuringSave'] : message(e);
      }
      busyRef.current = false;
      // Re-sync the screen with the pedal first; the error is set after, so the read cannot clear it.
      if (link.current === current) await readRef.current();
      patch({ busy: null, error: failure });
      return false;
    },
    [patch],
  );

  const save = useCallback(
    (target: number, name: string, backup = true) =>
      // The Pocket Master's dialog saves without a backup (the owner's choice); the Smart Box always backs the target up first.
      runFlow(target, (pedal, onProgress) => saveToSlot(pedal, { target, name, backup: backup || pedal.pedal === 'smart-box', edited: presetRef.current, onProgress, onBackup: keepBackup })),
    [runFlow, keepBackup],
  );

  /** Copies a stored preset over a user slot (checked by reading both back); the loaded preset is untouched. */
  const copyPreset = useCallback(
    async (destination: number, source: number) => {
      const current = link.current;
      if (!current || busyRef.current) return false;
      busyRef.current = true;
      patch({ busy: { step: `Copying ${presetLabel(source)} to ${presetLabel(destination)}`, done: 0, total: 1 }, error: null });
      try {
        await current.drained();
        // A pedal on an allowlist (the Smart Box) backs the destination up first, as its save does.
        if (current.profile.writes && !keepBackup(await backupStoredSlot(linkPedal(current), destination))) {
          throw new Error(en['smartBox.copyBackup']);
        }
        await copyStoredPreset(current, destination, source);
        const names = await linkPedal(current).readNames();
        busyRef.current = false;
        patch({ busy: null, names });
        return true;
      } catch (e) {
        busyRef.current = false;
        if (e instanceof LinkClosedError) patch({ busy: null });
        else patch({ busy: null, error: message(e) });
        return false;
      }
    },
    [patch, keepBackup],
  );

  /** Reads the chosen user slots (12 4F, nothing is loaded) and downloads one .prst each ("P31-Creamy OD.prst"). */
  const exportPrstSlots = useCallback(
    async (indexes: readonly number[]) => {
      const current = link.current;
      if (!current || busyRef.current || indexes.length === 0) return false;
      busyRef.current = true;
      patch({ busy: { step: 'Preparing', done: 0, total: indexes.length }, error: null });
      try {
        await current.drained();
        const pedal = linkPedal(current);
        if (!pedal.readStoredPreset) throw new Error(en['error.cannotReadStored']);
        const write = prstWriter(pedal.pedal);
        const names = await pedal.readNames();
        const files: { bytes: Uint8Array<ArrayBuffer>; fileName: string }[] = [];
        for (const [done, index] of indexes.entries()) {
          patch({ busy: { step: `Reading ${presetLabel(index)}`, done, total: indexes.length } });
          const name = (names[index] ?? '').trim();
          files.push({ bytes: write(await pedal.readStoredPreset(index), name), fileName: prstFileName(index, name) });
        }
        // Every read is done: the downloads go out in one burst, so the browser asks once to allow several files.
        for (const { bytes, fileName } of files) downloadText(bytes, fileName, 'application/octet-stream');
        busyRef.current = false;
        patch({ busy: null });
        return true;
      } catch (e) {
        busyRef.current = false;
        patch({ busy: null, error: e instanceof LinkClosedError ? null : message(e) });
        return false;
      }
    },
    [patch],
  );

  /**
   * Writes several .prst presets into chosen user slots. The slots are backed up first (when the browser
   * will not keep the backup, nothing is written), then each is a checked restore; the pedal is re-read after.
   */
  const importPrstSlots = useCallback(
    async (items: readonly { slot: number; preset: PresetFile }[]) => {
      const current = link.current;
      if (!current || busyRef.current || items.length === 0) return false;
      busyRef.current = true;
      if (settleTimer.current) clearTimeout(settleTimer.current);
      patch({ busy: { step: 'Preparing', done: 0, total: 1 }, error: null, flowBackups: [] });
      try {
        await current.drained();
        const pedal = linkPedal(current);
        const held = [];
        for (const { slot } of items) held.push(await backupStoredSlot(pedal, slot));
        if (!keepBackup({ ...held[0]!, slots: held.flatMap((b) => b.slots) })) throw new Error(en['smartBox.importBackup']);
        await restoreAllFromBackup(pedal, batchBackup(items, pedal.pedal), { onProgress: (busy) => patch({ busy }), onBackup: keepBackup });
        busyRef.current = false;
        patch({ busy: null });
        await read({ freshRestorePoint: true });
        await refreshSlotNames();
        return true;
      } catch (e) {
        busyRef.current = false;
        patch({ busy: null, error: e instanceof LinkClosedError ? null : message(e) });
        return false;
      }
    },
    [patch, keepBackup, read, refreshSlotNames],
  );

  /** Backs up all 50 user presets (read without loading them), keeps it in the list and downloads the file. */
  const backupAll = useCallback(async () => {
    const current = link.current;
    if (!current || busyRef.current) return false;
    busyRef.current = true;
    patch({ busy: { step: 'Preparing', done: 0, total: 1 }, error: null, flowBackups: [] });
    try {
      await current.drained();
      const file = await backupAllSlots(linkPedal(current), { edited: presetRef.current, onProgress: (busy) => patch({ busy }), onBackup: keepBackup });
      downloadBackup(file);
      busyRef.current = false;
      patch({ busy: null });
      return true;
    } catch (e) {
      busyRef.current = false;
      patch({ busy: null, error: e instanceof LinkClosedError ? null : message(e) });
      return false;
    }
  }, [patch, keepBackup]);

  /** Writes a whole backup file back (after backing up the slots as they are now), then re-reads the pedal. */
  const restoreAll = useCallback(
    async (file: BackupFile) => {
      const current = link.current;
      if (!current || busyRef.current) return false;
      busyRef.current = true;
      patch({ busy: { step: 'Preparing', done: 0, total: 1 }, error: null, flowBackups: [] });
      try {
        await current.drained();
        await restoreAllFromBackup(linkPedal(current), file, { onProgress: (busy) => patch({ busy }), onBackup: keepBackup });
        busyRef.current = false;
        patch({ busy: null });
        await read({ freshRestorePoint: true });
        await refreshSlotNames();
        return true;
      } catch (e) {
        busyRef.current = false;
        patch({ busy: null, error: e instanceof LinkClosedError ? null : message(e) });
        return false;
      }
    },
    [patch, keepBackup, read, refreshSlotNames],
  );

  /**
   * Organize: puts user presets in other slots (planSetlist's writes). The slots that change are
   * backed up as one slot backup first; when the browser will not keep it, nothing is written. The
   * loaded preset is loaded again from its new slot. Refused over unsaved edits (each write loads a slot).
   */
  const organize = useCallback(
    async (writes: readonly SlotWrite[]) => {
      if (safeModified(presetRef.current, restoreRef.current) || pedalModifiedRef.current === true) {
        patch({ error: en['error.organizeUnsaved'] });
        return false;
      }
      patch({ flowBackups: [] });
      const done = await exclusive('Preparing', async (current) => {
        const pedal = linkPedal(current);
        const onBackup = (file: BackupFile) => {
          if (!keepBackup(file)) throw new Error(en['error.notKeptOne']);
        };
        await reorderPresets(pedal, writes, { onBackup, onProgress: (busy) => patch({ busy }) });
        patch({ names: await pedal.readNames() });
        return true;
      });
      return done === true;
    },
    [patch, exclusive, keepBackup],
  );

  /** Turns the pedal's tuner on or off. */
  const setTuner = useCallback(
    async (on: boolean) => {
      const current = link.current;
      if (!current) return;
      try {
        await current.setTuner(on);
        patch({ tuner: on });
      } catch (e) {
        if (!(e instanceof LinkClosedError)) patch({ error: message(e) });
      }
    },
    [patch],
  );

  /** Smart Box: a tap of the tempo, a press of FS1 / FS2 (what it changes comes back as the unit's own notices) or the footswitch mode. */
  const press = useCallback(
    async (control: SmartBoxControl) => {
      try {
        await link.current?.press(control);
      } catch (e) {
        if (!(e instanceof LinkClosedError)) patch({ error: message(e) });
      }
    },
    [patch],
  );

  /** The looper and the metronome: sent in order. The pedal does not answer. */
  const practice = useCallback(
    async (changes: readonly (readonly [PracticeControl, number])[]) => {
      try {
        for (const [control, value] of changes) await link.current?.practice(control, value);
      } catch (e) {
        if (!(e instanceof LinkClosedError)) patch({ error: message(e) });
      }
    },
    [patch],
  );

  /** Stable, so the memoised chain view does not re-render for it. */
  const tap = useCallback(() => void press('tap'), [press]);

  /**
   * What slot `index` holds today, for the restore dialogs (read-only): the loaded preset comes from the edit
   * buffer (unsaved edits included, `edited` says so), any other slot from the stored-preset read (12 4F), no load.
   * Null when the link cannot read it.
   */
  const readSlot = useCallback(
    async (index: number): Promise<SlotToday | null> => {
      const current = link.current;
      if (!current) return null;
      if (index === state.presetIndex && state.preset) {
        return { name: state.names?.[index] ?? '', preset: state.preset, edited: safeModified(presetRef.current, restoreRef.current) || pedalModifiedRef.current === true };
      }
      const stored = await readStoredPreset(current, index);
      return { name: stored.name, preset: stored.preset, edited: false };
    },
    [state.presetIndex, state.preset, state.names],
  );

  const restore = useCallback((slot: SlotBackup) => runFlow(slot.index, (pedal, onProgress) => restoreFromBackup(pedal, slot, { onProgress, onBackup: keepBackup })), [runFlow, keepBackup]);

  /** Re-reads the edit buffer from the pedal and hands it over as a preset file. */
  const exportPreset = useCallback(async () => {
    const current = link.current;
    if (!current || busyRef.current) return;
    try {
      await current.drained();
      const pedal = linkPedal(current);
      const [payload, index] = [await pedal.readEditBuffer(), await pedal.readCurrentIndex()];
      const names = await pedal.readNames();
      const name = (names[index] ?? '').trim();
      // The official Sonicake .prst ("P33-Flicker.prst"), what the pedal's own app opens.
      downloadText(prstWriter(current.profile.pedal)(payload, name), prstFileName(index, name), 'application/octet-stream');
    } catch (e) {
      if (!(e instanceof LinkClosedError)) patch({ error: message(e) });
    }
  }, [patch]);

  /** Loads a preset file into the edit buffer (nothing is saved); Revert still brings back the old one. */
  const importPreset = useCallback(
    async (file: PresetFile) => {
      const current = link.current;
      if (!current || busyRef.current) return false;
      busyRef.current = true;
      if (settleTimer.current) clearTimeout(settleTimer.current);
      patch({ busy: { step: 'Preparing', done: 0, total: 1 }, error: null });
      let failure: string | null = null;
      try {
        await current.drained();
        // Decoded as the pedal the file says; loadIntoEditBuffer refuses another pedal's preset and unknown models.
        const loaded = await loadIntoEditBuffer(linkPedal(current), decodePreset(fromHex(file.payload), file.pedal));
        editGeneration.current += 1;
        presetRef.current = loaded;
        busyRef.current = false;
        patch({ busy: null, preset: loaded });
        return true;
      } catch (e) {
        console.error('import failed', e);
        failure = e instanceof LinkClosedError ? en['error.closedDuringSave'] : message(e);
      }
      busyRef.current = false;
      if (link.current === current) await readRef.current();
      patch({ busy: null, error: failure });
      return false;
    },
    [patch],
  );

  const loadNames = useCallback(async () => {
    const current = link.current;
    if (!current || busyRef.current) return;
    try {
      patch({ names: await linkPedal(current).readNames() });
    } catch (e) {
      if (!(e instanceof LinkClosedError)) patch({ error: message(e) });
    }
  }, [patch]);

  const importBackup = useCallback(
    (file: BackupFile) => {
      const { list, stored } = storeBackup(backupsRef.current, file);
      backupsRef.current = list;
      patch({ backups: list, storageWarning: stored ? null : en['error.storageImport'] });
    },
    [patch],
  );

  const deleteBackup = useCallback(
    (file: BackupFile) => {
      const { list, stored } = removeBackup(backupsRef.current, file);
      backupsRef.current = list;
      patch({ backups: list, storageWarning: stored ? null : en['mb.backupDeleteFailed'] });
    },
    [patch],
  );

  const modified = useMemo(() => safeModified(state.preset, state.restorePoint) || state.pedalModified === true, [state.preset, state.restorePoint, state.pedalModified]);

  stateRef.current = state;
  return {
    ...state,
    assistantBase,
    modified,
    enable,
    connectBle: () => void connectBle(),
    reconnect,
    read,
    edit,
    revert: () => void revert(),
    undo,
    redo,
    canUndo: state.history.past.length > 0,
    canRedo: state.history.future.length > 0,
    save,
    copyPreset,
    backupAll,
    restoreAll,
    readSlot,
    organize,
    setTuner,
    press,
    practice,
    tap,
    restore,
    loadNames,
    loadPreset: (index: number) => void loadPreset(index),
    /** loadPreset that can be awaited (the tone assistant waits for the new preset). */
    loadPresetNow: loadPreset,
    exclusive,
    writeGlobal,
    factoryReset,
    refreshSlotNames,
    importBackup,
    deleteBackup,
    exportPreset: () => void exportPreset(),
    exportPrstSlots,
    importPrstSlots,
    importPreset,
    downloadBackup,
    clearLog: () => patch({ log: [] }),
    showError: (error: string) => patch({ error }),
    clearError: () => patch({ error: null }),
  };
}
