import { en, pt, type MessageKey } from './messages.ts';

export type Lang = 'en' | 'pt';
export type { MessageKey };
export const LANGS: readonly Lang[] = ['pt', 'en'];
export const MESSAGES: Readonly<Record<Lang, Record<MessageKey, string>>> = { en, pt };

export type Vars = Readonly<Record<string, string | number>>;

/** Message in a language with {placeholders} filled; an unknown placeholder stays visible. */
export function translate(lang: Lang, key: MessageKey, vars: Vars = {}): string {
  return MESSAGES[lang][key].replace(/\{(\w+)\}/g, (match, name: string) => (name in vars ? String(vars[name]) : match));
}

/** Portuguese when the browser's first preferred language is any pt locale, English otherwise. */
export function detectLang(languages: readonly string[]): Lang {
  return languages[0]?.toLowerCase().startsWith('pt') ? 'pt' : 'en';
}

/** The editor's own English messages, by exact text or by prefix with the rest as {reason}. */
const EXACT: ReadonlyArray<[string, MessageKey]> = [
  [en['error.noWebMidi'], 'error.noWebMidi'],
  [en['error.insecure'], 'error.insecure'],
  [en['error.blocked'], 'error.blocked'],
  [en['error.closedDuringSave'], 'error.closedDuringSave'],
  [en['error.storage'], 'error.storage'],
  [en['error.storageImport'], 'error.storageImport'],
  [en['error.mbTempoNotAccepted'], 'error.mbTempoNotAccepted'],
  // Raised by @pocket-master/core when a preset file is read.
  ['not a Pocket Master preset file', 'error.notPresetFile'],
  ['not a Pocket Master preset file (invalid JSON)', 'error.notPresetFile'],
  ['the preset file is damaged and cannot be read', 'error.damagedPresetFile'],
  ['not a Pocket Master .prst file', 'error.notPresetFile'],
  ['not a Smart Box preset file', 'smartBox.notPresetFile'],
  ['not a Smart Box .prst file', 'smartBox.prstNotFile'],
  ['this is a Smart Box .prst file, but the connected pedal is not a Smart Box', 'smartBox.prstWrongPedal'],
  ['the Smart Box .prst file has the wrong size', 'smartBox.prstSize'],
  ['the Pocket Master .prst file has the wrong size', 'pocketPrst.size'],
  ['the Pocket Master .prst file is damaged (checksum mismatch)', 'pocketPrst.checksum'],
  ['the Smart Box .prst file is damaged (checksum mismatch)', 'smartBox.prstChecksum'],
  // Raised by the core link for a write not on the Smart Box's allowlist (profile.ts SMART_BOX_WRITE_REFUSED).
  [en['smartBox.writeRefused'], 'smartBox.writeRefused'],
  [en['smartBox.copyBackup'], 'smartBox.copyBackup'],
  [en['smartBox.importBackup'], 'smartBox.importBackup'],
  ['the .prst file is damaged and cannot be read', 'error.damagedPresetFile'],
  // Connection and status messages raised by usePocketMaster, useMatribox and ble.ts.
  ...(
    [
      'error.bleDropped',
      'error.linkDead',
      'error.noWebBluetooth',
      'error.bleNoServices',
      'error.connectFirst',
      'error.pedalBusy',
      'error.editorBusy',
      'error.noPresetRead',
      'error.noReload',
      'error.cannotReadStored',
      'error.organizeUnsaved',
      'error.notKeptOne',
      'error.notKeptMany',
      'error.mbNotConnected',
      'mb.backupDeleteFailed',
      'error.notConnected',
      'error.editorBusyShort',
      'error.linkClosed',
      'error.closedDuringOp',
    ] as const
  ).map((key): [string, MessageKey] => [en[key], key]),
  // Raised by lib/matriboxPresetFile.ts when a picked file is read.
  ['not a Matribox II Pro preset file (.prst)', 'error.notMbPreset'],
  ['this is a Pocket Master .prst file, a different format: the Matribox II Pro cannot load it', 'error.pocketMasterPrst'],
];
/** The editor's English messages that end in a reason from below, which stays as it is. */
const PREFIXES: ReadonlyArray<[string, MessageKey]> = [
  ['Could not open the ports: ', 'error.openPorts'],
  ['Factory reset was not sent: ', 'error.factoryReset'],
  ['Could not connect over Bluetooth: ', 'error.bleConnect'],
  ['Bluetooth: ', 'error.ble'],
];

/** Core messages with values inside, by pattern; the named groups fill the placeholders. */
const PATTERNS: ReadonlyArray<[RegExp, MessageKey]> = [
  // Core link (link.ts #requestNow): a query the pedal never answered, after every retry.
  [/^The pedal did not answer query 12 (?<kind>[0-9A-F]{2}) after (?<tries>\d+) tries\.$/, 'error.noAnswer'],
  [/^saved, but (?<slot>P\d\d) is named "(?<got>.*)" instead of "(?<want>.*)"$/, 'error.savedOtherName'],
  [/^Matribox II PRO did not confirm the write \((?<what>[^)]*)\) within (?<ms>\d+) ms\. Is it on, and is the official editor closed\?$/, 'error.mbNoConfirm'],
  [/^Matribox II PRO took the write for parameter (?<got>\d+) instead of (?<want>\d+) \(slot (?<slot>\d+)\): the block's model has no such parameter\.$/, 'error.mbWrongParam'],
  [/^The Matribox did not take every edit \((?<left>.*)\)\.$/s, 'error.mbNotTaken'],
  [/^Smart Box: the unit did not take (?<left>.*)\. The screen shows what it holds now; nothing was sent again\.$/s, 'smartBox.notTaken'],
  [/^Smart Box: the unit did not load (?<want>[PF]\d\d) \(it is on (?<got>[PF]\d\d)\)\. Nothing was sent again\.$/, 'smartBox.notLoaded'],
  [/^Smart Box: (?<slot>[PF]\d\d) loaded, but the unit's edit buffer differs from the stored preset \((?<left>.*)\)\.$/s, 'smartBox.loadDiffers'],
  [/^Smart Box: the edit could not be read back \((?<reason>.*)\); press Read to see what the unit holds\.$/s, 'smartBox.noReadback'],
  [/^Smart Box: not applied: (?<left>.*)\. The screen shows what the unit holds now; nothing was sent again\.$/s, 'smartBox.globalsNotTaken'],
  [/^Smart Box: the unit also changed settings that were not written \((?<left>.*)\)\. The screen shows what it holds now\.$/s, 'smartBox.globalsMoved'],
  [/^saved, but (?<slot>P\d\d) differs from what was edited$/, 'error.savedDiffers'],
  [/^copied, but (?<dest>P\d\d) does not hold the same preset as (?<src>[PF]\d\d)$/, 'error.copyNotSame'],
  [/^the pedal reported that the copy failed; (?<slot>P\d\d) was not changed$/, 'error.copyFailed'],
  [/^(?<fs>FS\d) already controls (?<max>\d+) blocks \(the Smart Box maximum\); nothing was sent$/, 'smartBox.fsFullSent'],
  [/^Smart Box: saved, but the stored (?<slot>P\d\d) differs from the edit buffer \((?<left>.*)\)\.$/s, 'smartBox.storedDiffers'],
  [/^(?<slot>P\d\d) is a backup of a (?<pedal>Smart Box|Pocket Master), not of this pedal; nothing was restored\.$/, 'smartBox.otherPedalBackup'],
  [/^this is a (?<from>Smart Box|Pocket Master) preset; convert it to the (?<to>Smart Box|Pocket Master) first \(Convert preset to…\)$/, 'smartBox.otherPedalPreset'],
  [/^the pedal did not take every edit \((?<left>.*)\); nothing was saved$/s, 'error.pedalNotTaken'],
  [/^Could not download the reference DI for the conversion \(HTTP (?<status>\d+)\)\.$/, 'error.cloneDi'],
];

/** A failed write as matriboxOps.ts names it, and its rollback: their reasons are translated in turn. */
const COMPOSED: ReadonlyArray<[RegExp, MessageKey]> = [
  [/^(?<reason>.*) Nothing was applied: the Matribox is back as it was\.$/s, 'error.mbRolledBack'],
  [/^(?<reason>.*) The change stopped part way and could not be undone \((?<rollback>.*)\): the screen shows what the Matribox holds now\.$/s, 'error.mbNotUndone'],
  [/^Block (?<n>\d+) \((?<block>.*?)\), (?<change>[^:]+): (?<reason>.*)$/s, 'error.mbWriteBlock'],
  // usePocketMaster: a write the pedal refuses, with the change that needed it.
  [/^(?<reason>.*) Refused: (?<change>[^.]*)\.$/s, 'error.refusedChange'],
];
/** What a failed write was changing (matriboxOps.ts describeOp); a parameter's "Low Cut = 80" stays as it is. */
const CHANGES: ReadonlyArray<[RegExp, MessageKey]> = [
  [/^on$/, 'mb.change.on'],
  [/^off$/, 'mb.change.off'],
  [/^add$/, 'mb.change.add'],
  [/^remove$/, 'mb.change.remove'],
  [/^model change$/, 'mb.change.model'],
  [/^move to (?<to>\d+)$/, 'mb.change.move'],
];

function translateChange(lang: Lang, change: string): string {
  for (const [pattern, key] of CHANGES) {
    const match = pattern.exec(change);
    if (match) return translate(lang, key, match.groups ?? {});
  }
  return change;
}

/** Translates errors raised by the web layer; protocol and decoder errors stay as they are. */
export function translateError(lang: Lang, text: string): string {
  for (const [pattern, key] of COMPOSED) {
    const groups = pattern.exec(text)?.groups;
    if (!groups) continue;
    const vars = Object.fromEntries(
      Object.entries(groups).map(([name, value]) => [name, name === 'reason' || name === 'rollback' ? translateError(lang, value) : name === 'change' ? translateChange(lang, value) : value]),
    );
    return translate(lang, key, vars);
  }
  const exact = EXACT.find(([source]) => source === text);
  if (exact) return translate(lang, exact[1]);
  for (const [pattern, key] of PATTERNS) {
    const groups = pattern.exec(text)?.groups;
    if (groups) return translate(lang, key, groups);
  }
  const prefixed = PREFIXES.find(([prefix]) => text.startsWith(prefix));
  if (prefixed) return translate(lang, prefixed[1], { reason: translateError(lang, text.slice(prefixed[0].length)) });
  return text;
}

/** Core and the editor report progress in English ("Backing up P03"); this maps it to the UI language. */
const STEPS: ReadonlyArray<[RegExp, MessageKey]> = [
  [/^Backing up (\S+)$/, 'progress.backingUp'],
  [/^Saving (\S+)$/, 'progress.saving'],
  [/^Checking (\S+)$/, 'progress.checking'],
  [/^Saved (\S+)$/, 'progress.saved'],
  [/^Copying (\S+ to \S+)$/, 'progress.copying'],
  [/^Restoring (\S+)$/, 'progress.restoring'],
  [/^Writing (\S+|CLONE \d+)$/, 'progress.writing'],
  [/^Preparing$/, 'progress.preparing'],
  [/^Loading$/, 'progress.loading'],
  [/^Renaming$/, 'progress.renaming'],
  [/^Deleting$/, 'progress.deleting'],
  [/^Uploading$/, 'progress.uploading'],
  [/^Downloading$/, 'progress.downloading'],
  [/^Converting$/, 'progress.converting'],
  [/^Verifying$/, 'progress.verifying'],
  [/^Reading settings$/, 'progress.readingSettings'],
  [/^Reading (\S+)$/, 'progress.reading'],
  [/^Factory reset$/, 'progress.factoryReset'],
];

export function progressText(lang: Lang, step: string): string {
  for (const [pattern, key] of STEPS) {
    const match = pattern.exec(step);
    if (match) return translate(lang, key, { slot: match[1] ?? '' });
  }
  return step;
}
