'use client';

import Link from 'next/link';
import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import { BackupsPanel } from '@/components/BackupsPanel';
import { ChainView } from '@/components/ChainView';
import { SaveDialog } from '@/components/SaveDialog';
import { CopyDialog } from '@/components/CopyDialog';
import { SmartBoxFootswitches } from '@/components/SmartBoxFootswitches';
import { SettingsDialog } from '@/components/SettingsDialog';
import { PRESET_FILE_ACCEPT, usePresetFiles } from '@/components/PresetFiles';
import { PresetActions } from '@/components/PresetActions';
import { PEDAL_NAMES, presetLabel, TESTED_FIRMWARE, USER_PRESETS, type PresetFile, type ToneHost } from '@pocket-master/core';
import { AssistantPanel } from '@/components/AssistantPanel';
import { RigSelect } from '@/components/RigSelect';
import { loadPlayRig, type PlayRig } from '@/lib/playRig';
import { useGear } from '@/lib/useGear';
import { pocketMasterAgent } from '@/lib/pocketAgent';
import { useUndoKeys } from '@/lib/useUndoKeys';
import { Dialog } from '@/components/Dialog';
import { PresetSidebar } from '@/components/PresetSidebar';
import { OrganizeDialog } from '@/components/OrganizeDialog';
import { SlotsPanel } from '@/components/SlotsPanel';
import { Tone3000Panel } from '@/components/Tone3000Panel';
import { MatriboxLog, SysexLog } from '@/components/SysexLog';
import { ReportProblem } from '@/components/ReportProblem';
import { Toolbar } from '@/components/Toolbar';
import { usePocketMaster } from '@/lib/usePocketMaster';
import { useI18n } from '@/components/I18n';
import { useIsDesktop } from '@/lib/desktop';
import { MatriboxEditor } from '@/components/MatriboxEditor';
import { AiConnectionPanel } from '@/components/AiConnectionPanel';
import { useAiAgent } from '@/lib/aiBridge';
import { SITE_TITLE } from '@/lib/seo';
import { usePocketDevice } from '@/lib/workstation/useDevice';
import { MidiPanel } from '@/components/MidiPanel';
import { PocketPractice } from '@/components/PocketPractice';
import { Dock, type DockTab } from '@/components/workstation/Dock';

const STEPS = ['empty.step1', 'empty.step2'] as const;
const LOG_KEY = 'pocket-master-editor.showLog';
// The desktop app grants MIDI itself: there is no permission to give.
const DESKTOP_STEPS = ['empty.step1'] as const;
const APP_NAME = 'OpenSonicX';

export default function EditorPage() {
  const pm = usePocketMaster();
  const device = usePocketDevice(pm);
  const { t, te } = useI18n();
  const desktop = useIsDesktop();
  const [saveOpen, setSaveOpen] = useState(false);
  const [copyOpen, setCopyOpen] = useState(false);
  const [organizeOpen, setOrganizeOpen] = useState(false);
  // The SysEx log is a diagnostic tool: hidden unless asked for, and the choice is remembered.
  const [showLog, setShowLog] = useState(false);
  useEffect(() => {
    try {
      setShowLog(localStorage.getItem(LOG_KEY) === '1');
    } catch {
      // storage blocked: the log stays hidden
    }
  }, []);
  const toggleLog = () => {
    const next = !showLog;
    setShowLog(next);
    try {
      localStorage.setItem(LOG_KEY, next ? '1' : '0');
    } catch {
      // storage blocked: the choice lasts for this page only
    }
  };
  const logToggle = (
    // A div: the report's <dialog> may not sit inside a <p> (the parser would move it and break hydration).
    <div className="page-tools">
      <button type="button" className="btn-link" onClick={toggleLog}>
        {t(showLog ? 'log.hide' : 'log.show')}
      </button>{' '}
      <ReportProblem
        source={{
          pedal: pm.pedal,
          transport: pm.transport,
          firmware: pm.firmware,
          log: pm.log,
          preset: pm.preset,
          presetName: pm.presetIndex !== null ? (pm.names?.[pm.presetIndex] ?? null) : null,
        }}
      />
    </div>
  );
  // The global settings are read once asked for (the ⚙ button or their tab), then kept on show.
  const [settingsOpen, setSettingsOpen] = useState(false);
  // The Smart Box's EXP/FS jack (Controls tab) reads the settings the first time that tab opens.
  const [controlsOpen, setControlsOpen] = useState(false);
  // The tone assistant loads and saves through the same confirmations a person sees.
  const [assistantLoad, setAssistantLoad] = useState<{ index: number; resolve: (loaded: boolean) => void } | null>(null);
  const [proposal, setProposal] = useState<{ target: number; name: string; resolve: (r: 'saved' | 'cancelled') => void } | null>(null);
  const savedRef = useRef(false);
  const { assistantBase, loadPresetNow, loadNames: readNames } = pm;
  // Where the person plays (the assistant's Rig option); the host reads it as it is when the chat asks.
  const [rig, setRig] = useState<PlayRig>(loadPlayRig);
  const rigRef = useRef(rig);
  rigRef.current = rig;
  const gearState = useGear();
  const gearRef = useRef(gearState.gear);
  gearRef.current = gearState.gear;
  const toneHost = useMemo<ToneHost>(
    () => ({
      ...assistantBase,
      rig: () => rigRef.current,
      gear: () => gearRef.current,
      selectPreset: async (index) => {
        if (assistantBase.snapshot().modified) {
          const discard = await new Promise<boolean>((resolve) => setAssistantLoad({ index, resolve }));
          if (!discard) return false;
        }
        if (!(await loadPresetNow(index))) throw new Error(`The pedal did not load ${presetLabel(index)}.`);
        return true;
      },
      proposeSave: (target, name) =>
        new Promise((resolve) => {
          savedRef.current = false;
          setProposal({ target, name, resolve });
          setSaveOpen(true);
          void readNames();
        }),
    }),
    [assistantBase, loadPresetNow, readNames],
  );
  const toneAgent = useMemo(() => pocketMasterAgent(toneHost), [toneHost]);
  const hasPreset = pm.preset !== null;
  const closeSave = () => {
    setSaveOpen(false);
    proposal?.resolve(savedRef.current ? 'saved' : 'cancelled');
    setProposal(null);
  };
  const linked = pm.status === 'connected' || pm.status === 'reading';
  // The Matribox II Pro has its own editor; everything below is the Pocket Master's.
  const matribox = linked && pm.pedal === 'matribox' ? pm.matribox : null;
  const connected = linked && !matribox;
  // The Smart Box speaks the Pocket Master's protocol and uses this editor; the core link sends it only
  // its allowlist (profile.ts), and the slot delete and factory reset only after their typed confirmation.
  const pocketPedal = pm.pedal === 'smart-box' ? 'smart-box' : 'pocket-master';
  // The desktop app's AI connection drives the same assistant tools once a preset is read.
  useAiAgent('pocket', connected && hasPreset ? toneAgent : null);
  // The Matribox editor has its own Undo (MatriboxEditor).
  useUndoKeys(pm.undo, pm.redo, !matribox);
  // The window (and the desktop app's title bar) names the connected pedal.
  const pedalName = linked && pm.pedal ? PEDAL_NAMES[pm.pedal] : null;
  // The sidebar lists every preset: read the names once the pedal answered with its preset (a pedal
  // silent at first is read again later, and its names follow then).
  const { names, loadNames } = pm;
  useEffect(() => {
    if (connected && hasPreset && names === null) void loadNames();
  }, [connected, hasPreset, names, loadNames]);
  // Organize lists the user slots (P01..P50); factory presets cannot be written.
  const userNames = useMemo(() => names?.slice(0, USER_PRESETS) ?? null, [names]);
  // The workstation shell: once a preset is read, the chain and its block fill the screen and the rest sits in the dock.
  const shell = connected && pm.preset !== null;
  const [dock, setDock] = useState<string | null>(null);
  // A preset file waiting for the import confirmation, picked in the header's Import or in Backups.
  const [importing, setImporting] = useState<PresetFile | null>(null);
  const files = usePresetFiles({
    connected,
    current: pm.preset,
    presetName: pm.presetIndex !== null ? (pm.names?.[pm.presetIndex] ?? null) : null,
    busy: pm.busy,
    error: pm.error,
    pending: importing,
    onPick: setImporting,
    onImport: pm.importPreset,
    onError: pm.showError,
    pedal: pocketPedal,
  });
  const backups = (
    <>
      {/* A Smart Box's slot backups are marked as its own; the core refuses to restore one into the other pedal. */}
      <BackupsPanel
        backups={pm.backups}
        connected={connected}
        busy={pm.busy}
        error={pm.error}
        flowBackups={pm.flowBackups}
        storageWarning={pm.storageWarning}
        onDownload={pm.downloadBackup}
        onImport={pm.importBackup}
        onDelete={pm.deleteBackup}
        onPreset={(file) => {
          pm.clearError();
          setImporting(file);
        }}
        onOtherPedal={(bytes) => {
          pm.clearError();
          return files.offerOtherPedal(bytes);
        }}
        onRestore={pm.restore}
        onBackupAll={pm.backupAll}
        onRestoreAll={pm.restoreAll}
        readSlot={pm.readSlot}
        pedal={pocketPedal}
        prstBatch={{ names: pm.names, onExport: pm.exportPrstSlots, onImport: pm.importPrstSlots }}
      />
    </>
  );
  // The same tabs in the same order on every pedal; the Smart Box adds Controls, with its footswitch blocks and EXP/FS jack.
  // Without a connected pedal only the backups show.
  const dockTabs: DockTab[] = connected
    ? [
        {
          id: 'ws-clones',
          label: 'ws.rack.clones',
          content: (
            <>
              <Tone3000Panel connected={connected} busy={pm.busy !== null} irNames={pm.irNames} profileNames={pm.profileNames} exclusive={pm.exclusive} error={pm.error} />
              <SlotsPanel
                connected={connected}
                busy={pm.busy !== null}
                captureHint={pocketPedal === 'smart-box'}
                irNames={pm.irNames}
                profileNames={pm.profileNames}
                exclusive={pm.exclusive}
                error={pm.error}
              />
            </>
          ),
        },
        { id: 'ws-practice', label: 'ws.rack.practice', content: <PocketPractice disabled={pm.busy !== null} onSend={(changes) => void pm.practice(changes)} /> },
        ...(pocketPedal === 'smart-box'
          ? [
              {
                id: 'ws-controls',
                label: 'ws.rack.controls',
                content: (
                  <>
                    {pm.preset?.footswitch && <SmartBoxFootswitches preset={pm.preset} editable={pm.busy === null} onEdit={pm.edit} onPress={(control) => void pm.press(control)} />}
                    <SettingsDialog
                      inline
                      section="expfs"
                      preset={pm.preset}
                      open={controlsOpen}
                      onOpen={() => setControlsOpen(true)}
                      firmware={pm.firmware}
                      onClose={() => setControlsOpen(false)}
                      exclusive={pm.exclusive}
                      writeGlobal={pm.writeGlobal}
                      busy={pm.busy !== null}
                      error={pm.error}
                      factoryReset={pm.factoryReset}
                      onReset={pm.reconnect}
                      pedal={pocketPedal}
                      readback={pm.globalsReadback}
                    />
                  </>
                ),
              } as const,
            ]
          : []),
        { id: 'ws-midi', label: 'ws.rack.midi', content: <MidiPanel pedal={pocketPedal} /> },
        ...(pm.preset
          ? [
              {
                id: 'ws-assistant',
                label: 'ws.rack.assistant',
                content: (
                  <>
                    <AssistantPanel agent={toneAgent} options={<RigSelect rig={rig} onChange={setRig} gear={gearState} />} />
                    <AiConnectionPanel />
                  </>
                ),
              } as const,
            ]
          : []),
        { id: 'ws-backups', label: 'ws.rack.backups', content: backups },
        {
          id: 'ws-global',
          // Only the Matribox has a global EQ, so its tab alone is called Global & EQ.
          label: 'ws.rack.globalOnly',
          content: (
            <SettingsDialog
              inline
              open={settingsOpen}
              onOpen={() => setSettingsOpen(true)}
              firmware={pm.firmware}
              onClose={() => {
                setSettingsOpen(false);
                setDock(null);
              }}
              exclusive={pm.exclusive}
              writeGlobal={pm.writeGlobal}
              busy={pm.busy !== null}
              error={pm.error}
              factoryReset={pm.factoryReset}
              onReset={pm.reconnect}
              pedal={pocketPedal}
              readback={pm.globalsReadback}
            />
          ),
        },
      ]
    : [{ id: 'ws-backups', label: 'ws.rack.backups', content: backups }];
  return (
    <>
      {/* React puts it in the head. It is the page's only <title> (a title in layout.tsx would come first and hide it); the exported HTML carries the search title. */}
      <title>{pedalName ? `${APP_NAME} · ${pedalName}` : SITE_TITLE}</title>
      <Toolbar
        status={pm.status}
        transport={pm.transport}
        pedal={pm.pedal}
        midiRefused={pm.midiRefused}
        onEnable={() => void pm.enable()}
        actions={
          pm.pedal === 'pocket-master' || pm.pedal === 'smart-box' ? (
            <PresetActions
              pedal={pocketPedal}
              canUndo={pm.canUndo}
              canRedo={pm.canRedo}
              onUndo={pm.undo}
              onRedo={pm.redo}
              readDisabled={pm.status === 'reading' || pm.busy !== null}
              onRead={pm.read}
              edited={pm.modified}
              onRevert={pm.revert}
              saveDisabled={pm.busy !== null || pm.preset === null}
              onSave={() => {
                pm.clearError();
                setSaveOpen(true);
                void pm.loadNames();
              }}
              onCopy={() => {
                pm.clearError();
                setCopyOpen(true);
                void pm.loadNames();
              }}
              onExport={pm.exportPreset}
              onPickFile={(input) => void files.pick(input)}
              pickLabel={t('act.pickPocket')}
              pickAccept={PRESET_FILE_ACCEPT}
              onConvert={files.convertTo}
              tuner={pm.tuner}
              onTuner={pm.setTuner}
              optionsOpen={dock === 'ws-global'}
              onOptions={() => {
                if (dock === 'ws-global') return setDock(null);
                pm.clearError();
                setSettingsOpen(true);
                setDock('ws-global');
                requestAnimationFrame(() => document.getElementById('ws-global')?.scrollIntoView({ block: 'start' }));
              }}
              locked={pm.busy !== null || pm.preset === null}
            />
          ) : undefined
        }
        onBluetooth={pm.connectBle}
      />
      {matribox ? (
        <>
          {pm.error && (
            <p className="alert" role="alert">
              {te(pm.error)}
            </p>
          )}
          <MatriboxEditor port={matribox} footer={<AiConnectionPanel />} />
          {showLog && <MatriboxLog />}
          {logToggle}
        </>
      ) : (
        <div className={shell ? 'layout ws-shell' : connected ? 'layout' : 'layout layout-single'}>
          {connected && (
            <PresetSidebar
              names={pm.names}
              current={pm.presetIndex}
              modified={pm.modified}
              disabled={pm.busy !== null}
              onReadNames={() => void pm.loadNames()}
              onLoad={pm.loadPreset}
              onOrganize={() => {
                pm.clearError();
                setOrganizeOpen(true);
              }}
            />
          )}
          {connected && userNames && organizeOpen && (
            <OrganizeDialog
              open
              onClose={() => setOrganizeOpen(false)}
              names={userNames}
              label={presetLabel}
              current={pm.presetIndex}
              blocked={pm.modified ? t('organize.edited') : null}
              busy={pm.busy !== null}
              progress={pm.busy}
              error={pm.error}
              onApply={pm.organize}
            />
          )}
          <main className="main">
            {pm.error && (
              <p className="alert" role="alert">
                {te(pm.error)}
              </p>
            )}
            {connected && pocketPedal === 'pocket-master' && pm.firmware && pm.firmware !== TESTED_FIRMWARE && (
              <p className="notice" role="status">
                {t('firmware.untested', { firmware: pm.firmware, tested: TESTED_FIRMWARE })}
              </p>
            )}
            {pm.preset ? (
              <ChainView
                preset={pm.preset}
                presetIndex={pm.presetIndex}
                presetName={pm.presetIndex !== null ? (pm.names?.[pm.presetIndex] ?? null) : null}
                editable={pm.busy === null}
                modified={pm.modified}
                onEdit={pm.edit}
                onTap={pm.tap}
                irNames={pm.irNames}
                profileNames={pm.profileNames}
                device={connected ? device : undefined}
              />
            ) : (
              <section className="empty">
                <h1>{t('empty.title')}</h1>
                <p className="muted">{t('empty.subtitle')}</p>
                <ol className="steps">
                  {(desktop ? DESKTOP_STEPS : STEPS).map((s) => (
                    <li key={s}>{t(s)}</li>
                  ))}
                </ol>
                <p className="muted small">{t(desktop ? 'empty.desktopNote' : 'empty.browsers')}</p>
                <p className="muted small">{t('empty.firmware')}</p>
                {!desktop && (
                  <p className="small">
                    <Link href="/about" className="btn-link">
                      {t('site.nav')}
                    </Link>
                  </p>
                )}
              </section>
            )}
            {shell ? (
              <Dock
                active={dock}
                onActive={(id) => {
                  // The settings are read the first time their tab opens.
                  if (id === 'ws-global') setSettingsOpen(true);
                  if (id === 'ws-controls') setControlsOpen(true);
                  setDock(id);
                }}
                tabs={dockTabs}
              />
            ) : (
              dockTabs.map((tab) => <Fragment key={tab.id}>{tab.content}</Fragment>)
            )}
            <Dialog
              open={assistantLoad !== null}
              title={t('presets.unsavedTitle')}
              onClose={() => {
                assistantLoad?.resolve(false);
                setAssistantLoad(null);
              }}
            >
              <p>{t('presets.unsaved', { current: pm.presetIndex === null ? '' : presetLabel(pm.presetIndex), next: assistantLoad ? presetLabel(assistantLoad.index) : '' })}</p>
              <div className="sheet-actions">
                <button
                  type="button"
                  className="btn"
                  onClick={() => {
                    assistantLoad?.resolve(false);
                    setAssistantLoad(null);
                  }}
                >
                  {t('action.cancel')}
                </button>
                <button
                  type="button"
                  className="btn btn-danger"
                  onClick={() => {
                    assistantLoad?.resolve(true);
                    setAssistantLoad(null);
                  }}
                >
                  {t('presets.discard')}
                </button>
              </div>
            </Dialog>
            {files.dialogs}
            <CopyDialog open={copyOpen} presetIndex={pm.presetIndex} names={pm.names} busy={pm.busy} error={pm.error} onCopy={pm.copyPreset} onClose={() => setCopyOpen(false)} />
            <SaveDialog
              open={saveOpen}
              presetIndex={pm.presetIndex}
              names={pm.names}
              busy={pm.busy}
              error={pm.error}
              flowBackups={pm.flowBackups}
              storageWarning={pm.storageWarning}
              onDownload={pm.downloadBackup}
              onSave={pm.save}
              onClose={closeSave}
              proposal={proposal}
              onSaved={() => {
                savedRef.current = true;
              }}
            />
          </main>
        </div>
      )}
      {/* The log and "Report a problem" sit under the editor for both pedals, not in a dock tab. */}
      {!matribox && showLog && <SysexLog log={pm.log} onClear={pm.clearLog} />}
      {!matribox && logToggle}
    </>
  );
}
