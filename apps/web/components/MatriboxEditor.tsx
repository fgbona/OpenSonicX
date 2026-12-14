'use client';

import { type ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { MB_CATALOG, MB_PRESET_COUNT, mbAssignments, mbPresetLabel, resolveMbPreset, type MbResolvedBlock, type MidiPort } from '@pocket-master/core';
import { ccChannelOf } from '@/lib/matriboxGlobals';
import { mbLookKey } from '@/lib/matriboxLook';
import { publishMatriboxFormat, publishMatriboxPreset } from '@/lib/reportContext';
import { useMatribox } from '@/lib/useMatribox';
import { useMatriboxHistory } from '@/lib/useMatriboxHistory';
import { MatriboxToneSearch } from './MatriboxToneSearch';
import { useTone3000 } from '@/lib/useTone3000';
import { useUndoKeys } from '@/lib/useUndoKeys';
import { useMatriboxDevice } from '@/lib/workstation/useDevice';
import { MidiPanel } from './MidiPanel';
import { Dock } from './workstation/Dock';
import { FootswitchStrip } from './workstation/FootswitchStrip';
import { chipRole } from '@/lib/workstation/banks';
import type { CloneSource } from '@/lib/cloneSource';
import { MatriboxAssistant } from './MatriboxAssistant';
import { MatriboxBackupAll } from './MatriboxBackupAll';
import { MatriboxBackupList } from './MatriboxBackupList';
import { CopyDialog } from './CopyDialog';
import { PresetActions } from './PresetActions';
import { TOOLBAR_ACTIONS_ID } from './Toolbar';
import { MB_PRESET_FILE_ACCEPT } from '@/lib/matriboxPresetFile';
import { MatriboxBlockPanel } from './MatriboxBlockPanel';
import { MatriboxChain } from './MatriboxChain';
import { type CloneProposal, MatriboxClones } from './MatriboxClones';
import { MatriboxControls } from './MatriboxControls';
import { MatriboxDrums } from './MatriboxDrums';
import { MatriboxExpression } from './MatriboxExpression';
import { MatriboxFormatNotice } from './MatriboxFormatNotice';
import { MatriboxFootswitches } from './MatriboxFootswitches';
import { MatriboxGlobals } from './MatriboxGlobals';
import { MatriboxHeader } from './MatriboxHeader';
import { MatriboxIrs } from './MatriboxIrs';
import { useMatriboxPresetFile } from './MatriboxPresetFile';
import { MatriboxPresets } from './MatriboxPresets';
import { MatriboxQuickKnobs } from './MatriboxQuickKnobs';
import { MatriboxSaveDialog } from './MatriboxSaveDialog';
import { OrganizeDialog } from './OrganizeDialog';
import { useI18n } from './I18n';

/** The Matribox II Pro editor, shown when the connected pedal is one. */
/** `footer`: shown at the end of the editor (the desktop app's AI connection). */
export function MatriboxEditor({ port, footer }: { port: MidiPort; footer?: ReactNode }) {
  const mb = useMatribox(port);
  const { t, te } = useI18n();
  const history = useMatriboxHistory(mb);
  const device = useMatriboxDevice(mb);
  useUndoKeys(history.undo, history.redo);
  const [saveOpen, setSaveOpen] = useState(false);
  const [organizeOpen, setOrganizeOpen] = useState(false);
  const [copyOpen, setCopyOpen] = useState(false);
  const files = useMatriboxPresetFile(mb);
  // The preset actions live in the page's toolbar, the same place as on the Pocket Master.
  const [toolbar, setToolbar] = useState<HTMLElement | null>(null);
  useEffect(() => setToolbar(document.getElementById(TOOLBAR_ACTIONS_ID)), []);
  // The assistant's save: the same dialog, filled in; it tells the assistant whether the person saved.
  const [proposal, setProposal] = useState<{ index: number; name: string; resolve: (r: 'saved' | 'cancelled') => void } | null>(null);
  const savedRef = useRef(false);
  const proposeSave = (index: number, name: string) =>
    new Promise<'saved' | 'cancelled'>((resolve) => {
      savedRef.current = false;
      mb.clearError();
      setProposal({ index, name, resolve });
      setSaveOpen(true);
    });
  const closeSave = () => {
    setSaveOpen(false);
    proposal?.resolve(savedRef.current ? 'saved' : 'cancelled');
    setProposal(null);
  };
  const save = async (index: number, name: string) => {
    const ok = await mb.save(index, name);
    savedRef.current ||= ok;
    return ok;
  };
  // The assistant's capture upload: the Clones panel, filled in; the person confirms the overwrite there.
  const t3k = useTone3000();
  const [cloneProposal, setCloneProposal] = useState<CloneProposal | null>(null);
  const proposeClone = (slot: number, name: string, source: CloneSource, gear = '') =>
    new Promise<'uploaded' | 'cancelled'>((resolve, reject) => setCloneProposal({ slot, name, source, gear, resolve, reject }));
  const unit = mb.unit;
  // The page's "Report a problem" reads the preset the unit plays now.
  const loadedPreset = unit?.preset ?? null;
  useEffect(() => {
    publishMatriboxPreset(loadedPreset);
    return () => publishMatriboxPreset(null);
  }, [loadedPreset]);
  // A unit is checked once it is read: no unit yet means not checked.
  const format = unit ? mb.formatReasons : undefined;
  useEffect(() => {
    publishMatriboxFormat(format);
    return () => publishMatriboxFormat(undefined);
  }, [format]);
  const unitNames = unit?.names;
  const presetNames = useMemo(() => unitNames?.map((n) => n.name) ?? [], [unitNames]);
  const chain = useMemo(() => (unit ? resolveMbPreset(unit.preset, MB_CATALOG).chain : []), [unit]);
  const assignments = useMemo(() => (unit ? mbAssignments(unit.preset) : null), [unit]);
  const disabled = mb.locked;
  const userSlot = (b: Pick<MbResolvedBlock, 'module' | 'fxid'>) => (b.module === 'IR' ? unit?.irNames : b.module === 'CLONE' ? unit?.cloneNames : undefined)?.[b.fxid & 0xff]?.trim() || undefined;

  // The block the panel edits, by storage slot (a move keeps it). The AMP until one is picked; a block just added is picked.
  const [selected, setSelected] = useState<number | null>(null);
  const seen = useRef<{ current: number; slots: readonly number[] } | null>(null);
  const current = unit?.current;
  const slots = chain.map((b) => b.slot).join(',');
  // biome-ignore lint/correctness/useExhaustiveDependencies: slots is the chain's identity here (which storage slots it uses)
  useEffect(() => {
    if (current === undefined) return;
    const now = chain.map((b) => b.slot);
    const before = seen.current;
    seen.current = { current, slots: now };
    if (!before || before.current !== current) return setSelected(null);
    const added = now.filter((slot) => !before.slots.includes(slot));
    if (added.length === 1 && now.length === before.slots.length + 1) setSelected(added[0] ?? null);
  }, [current, slots]);
  const block = chain.find((b) => b.slot === selected) ?? chain.find((b) => mbLookKey(b) === 'amp') ?? chain[0] ?? null;

  // The dock's open tab (null: folded). The assistant's capture upload opens the Clones tab.
  const [dock, setDock] = useState<string | null>(null);
  // Global options are the dock's Global & EQ tab; below the shell the button scrolls to them.
  const openGlobals = () => {
    if (dock === 'ws-global') return setDock(null);
    mb.clearError();
    setDock('ws-global');
    requestAnimationFrame(() => document.getElementById('ws-global')?.scrollIntoView({ block: 'start' }));
  };
  // While it asks, the Clones tab shows (its confirmation lives there); then the tab the person was on comes back.
  const before = useRef<string | null>(null);
  useEffect(() => {
    if (!cloneProposal) return;
    setDock((tab) => {
      before.current = tab;
      return 'ws-clones';
    });
    return () => setDock(before.current);
  }, [cloneProposal]);

  return (
    <div className={unit ? 'layout ws-shell' : 'layout layout-single'}>
      {unit && (
        <MatriboxPresets
          names={unit.names}
          current={unit.current}
          edited={device.edited}
          onLoad={(i) => void mb.select(i)}
          onOrganize={() => {
            mb.clearError();
            setOrganizeOpen(true);
          }}
        />
      )}
      {unit && organizeOpen && (
        <OrganizeDialog
          open
          onClose={() => setOrganizeOpen(false)}
          names={presetNames}
          label={mbPresetLabel}
          current={unit.current}
          blocked={mb.readOnly ? t('mb.formatUnknown') : device.edited ? t('organize.edited') : null}
          busy={mb.busy !== null}
          progress={mb.progress}
          error={mb.error}
          onApply={mb.organize}
        />
      )}
      <main className="main">
        <MatriboxFormatNotice mb={mb} />
        {mb.error && !saveOpen && (
          <p className="alert" role="alert">
            {te(mb.error)}
          </p>
        )}
        {!unit || !assignments ? (
          <p className="muted">{t(mb.busy ? 'status.reading' : 'mb.notRead')}</p>
        ) : (
          <>
            <section className="preset" aria-label={t('preset.aria')}>
              <MatriboxHeader
                label={mbPresetLabel(unit.current)}
                name={unit.preset.name}
                style={unit.preset.style.trim()}
                edited={device.edited}
                volume={assignments.volume}
                disabled={disabled}
                onVolume={mb.setVolume}
                device={device}
                role={chipRole(unit.preset.name, unit.current, 4)}
                bank={t('ws.bank', { n: Math.floor(unit.current / 4) + 1 })}
              />
              {toolbar &&
                createPortal(
                  <PresetActions
                    pedal="matribox"
                    canUndo={history.canUndo}
                    canRedo={history.canRedo}
                    onUndo={() => void history.undo()}
                    onRedo={() => void history.redo()}
                    readDisabled={mb.busy !== null}
                    onRead={() => void mb.refresh()}
                    edited={device.edited}
                    onRevert={() => {
                      mb.clearError();
                      void mb.revert();
                    }}
                    saveDisabled={disabled}
                    onSave={() => {
                      mb.clearError();
                      setSaveOpen(true);
                    }}
                    onCopy={() => {
                      mb.clearError();
                      setCopyOpen(true);
                    }}
                    onExport={() => void files.exportPreset()}
                    onPickFile={(input) => void files.pick(input)}
                    pickLabel={t('mb.importPick')}
                    pickAccept={MB_PRESET_FILE_ACCEPT}
                    onConvert={files.convertTo}
                    tuner={mb.tuner}
                    onTuner={(on) => void mb.setTuner(on)}
                    onOptions={openGlobals}
                    optionsOpen={dock === 'ws-global'}
                    locked={disabled}
                  />,
                  toolbar,
                )}
              {files.dialogs}
              <CopyDialog
                open={copyOpen}
                presetIndex={unit.current}
                names={presetNames}
                busy={mb.busy === 'Copying' ? { step: 'Loading', done: 0, total: 1 } : null}
                error={mb.error}
                onCopy={(destination, source) => mb.copyPreset(source, destination)}
                onClose={() => setCopyOpen(false)}
                slots={{ sources: MB_PRESET_COUNT, destinations: MB_PRESET_COUNT, label: mbPresetLabel }}
                noteKey="mb.copyNote"
              />
              <MatriboxChain
                chain={chain}
                selected={block?.slot ?? null}
                disabled={disabled}
                userSlot={userSlot}
                onSelect={setSelected}
                onOn={(s, on) => void history.setOn(s, on)}
                onMove={(a, b) => void history.moveBlock(a, b)}
                onAdd={(m, fxid) => void history.addBlock(chain.length, m, fxid)}
                dirty={device.dirtyBlocks}
              />
              {mb.overload && (
                <p className="alert mb-overload" role="alert">
                  {t(mb.overload === 'cpu' ? 'mb.overloadCpu' : 'mb.overloadMemory')}{' '}
                  <button type="button" className="btn btn-small" onClick={mb.clearOverload}>
                    {t('mb.overloadClose')}
                  </button>
                </p>
              )}
              <FootswitchStrip
                footswitches={assignments.footswitches}
                ctrl={assignments.ctrl}
                chain={chain}
                disabled={disabled}
                onToggle={(slots, on) => {
                  for (const slot of slots) void history.setOn(slot, on);
                }}
              />
              {block && (
                <MatriboxBlockPanel
                  block={block}
                  values={unit.preset.chain.find((b) => b.slot === block.slot)?.values ?? []}
                  bpm={assignments.tempo}
                  userSlot={userSlot}
                  disabled={disabled}
                  onParam={history.setParam}
                  onOn={(s, on) => void history.setOn(s, on)}
                  onModel={(s, m, f) => void history.changeModel(s, m, f)}
                  onRemove={(p) => void history.removeBlock(p)}
                  paramDirty={(id, value) => device.paramDirty(block.slot, id, value)}
                />
              )}
            </section>
            <MatriboxSaveDialog
              open={saveOpen}
              current={proposal?.index ?? unit.current}
              names={unit.names}
              loadedName={proposal?.name ?? unit.preset.name}
              busy={mb.busy === 'Saving'}
              error={mb.error}
              lastBackup={mb.backups[0] ?? null}
              storageWarning={mb.storageWarning}
              onSave={save}
              onClose={closeSave}
            />
            <Dock
              active={dock}
              onActive={setDock}
              tabs={[
                {
                  id: 'ws-clones',
                  label: 'ws.rack.clones',
                  content: (
                    <>
                      <MatriboxToneSearch mb={mb} t3k={t3k} onLoad={(slot, name, source, gear) => void proposeClone(slot, name, source, gear).catch(() => undefined)} />
                      <MatriboxClones mb={mb} t3k={t3k} proposal={cloneProposal} onProposalEnd={() => setCloneProposal(null)} />
                      <MatriboxIrs mb={mb} />
                    </>
                  ),
                },
                {
                  id: 'ws-controls',
                  label: 'ws.rack.controls',
                  content: (
                    <>
                      <MatriboxFootswitches
                        footswitches={assignments.footswitches}
                        ctrl={assignments.ctrl}
                        chain={chain}
                        disabled={disabled}
                        onFunction={(f, fn) => void mb.setFootswitchFunction(f, fn)}
                        onCtrl={(c, s, on) => void mb.assignCtrl(c, s, on)}
                      />
                      <MatriboxQuickKnobs quickKnobs={assignments.quickKnobs} chain={chain} disabled={disabled} onAssign={(k, target, p) => void mb.assignQuickKnob(k, target, p)} />
                      <MatriboxExpression
                        expression={assignments.expression}
                        chain={chain}
                        disabled={disabled}
                        onExpression={(a) => void mb.assignExpression(a)}
                        onClear={(entry) => void mb.clearExpression(entry)}
                      />
                      <MatriboxControls tempo={assignments.tempo} unitChannel={ccChannelOf(mb.globals)} onControl={(m) => void mb.control(m)} />
                      <MatriboxDrums mb={mb} />
                    </>
                  ),
                },
                {
                  id: 'ws-midi',
                  label: 'ws.rack.midi',
                  content: <MidiPanel pedal="matribox" />,
                },
                {
                  id: 'ws-assistant',
                  label: 'ws.rack.assistant',
                  content: (
                    <>
                      <MatriboxAssistant mb={mb} history={history} proposeSave={proposeSave} proposeClone={proposeClone} t3k={t3k} />
                      {footer}
                    </>
                  ),
                },
                {
                  id: 'ws-backups',
                  label: 'ws.rack.backups',
                  content: (
                    <>
                      <MatriboxBackupList mb={mb} />
                      <MatriboxBackupAll mb={mb} loaded={mbPresetLabel(unit.current)} />
                    </>
                  ),
                },
                {
                  id: 'ws-global',
                  label: 'ws.rack.global',
                  content: <MatriboxGlobals mb={mb} />,
                },
              ]}
            />
          </>
        )}
        {!unit && footer}
      </main>
    </div>
  );
}
