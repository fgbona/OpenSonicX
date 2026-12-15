'use client';

import { useEffect, useRef, useState } from 'react';
import { checkMbCloneName, MB_CLONE_SLOTS, type MbCloneStep } from '@pocket-master/core';
import { type CloneTone, renameCloneCopy, saveCloneCopy } from '@/lib/cloneCopies';
import { CLONE_KINDS, type CloneKind, cloneKindFromGear, cloneKinds, loadCloneKind, saveCloneKind } from '@/lib/cloneKind';
import { cloneNameFromFile, type CloneSource, fetchCloneFile, firstEmptyClone, isEmptyClone, isNamFile, pickToneModel } from '@/lib/cloneSource';
import { useCloneJob } from '@/lib/useCloneJob';
import type { useTone3000 } from '@/lib/useTone3000';
import type { Matribox } from '@/lib/useMatribox';
import { FileButton } from './FileButton';
import { useI18n } from './I18n';
import { MatriboxCloneConfirm } from './MatriboxCloneConfirm';
import { MatriboxCloneMove } from './MatriboxCloneMove';
import { MatriboxSlotSheet } from './MatriboxSlotSheet';
import { ProgressBar } from './ProgressBar';
import { Tone3000SignIn } from './Tone3000SignIn';

/**
 * The assistant's proposal: load this source into this slot (0-based) under this name; the person confirms.
 * No slot (every one in use, from the TONE3000 search) means the person picks which one to overwrite.
 */
export interface CloneProposal {
  readonly slot: number | null;
  readonly name: string;
  readonly source: CloneSource;
  /** TONE3000's gear for the capture (sets its type), when known. */
  readonly gear?: string;
  readonly resolve: (result: 'uploaded' | 'cancelled') => void;
  readonly reject: (error: Error) => void;
}

interface Props {
  mb: Matribox;
  t3k: ReturnType<typeof useTone3000>;
  proposal: CloneProposal | null;
  /** The proposal is settled (the editor drops it). */
  onProposalEnd: () => void;
  /** The loaded preset has unsaved edits (a move reads every preset, which would discard them). */
  edited: boolean;
}

const validName = (name: string) => {
  try {
    checkMbCloneName(name);
    return true;
  } catch {
    return false; // the rule is shown in the UI language (mb.nameRule)
  }
};

/**
 * Turns a NAM capture (or takes a .clo) into a Matribox Clone capture and writes it to one of the 10
 * CLONE slots, after the person confirms the overwrite. The assistant can open it filled in.
 */
export function MatriboxClones({ mb, t3k, proposal, onProposalEnd, edited }: Props) {
  const { t, te } = useI18n();
  const names = mb.unit?.cloneNames ?? [];
  const { job, run, cancel, reset } = useCloneJob();
  const [bytes, setBytes] = useState<Uint8Array | null>(null);
  const [fileName, setFileName] = useState('');
  const [name, setName] = useState('');
  const [slot, setSlot] = useState(() => firstEmptyClone(names));
  const [loading, setLoading] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [step, setStep] = useState<MbCloneStep | null>(null);
  const [done, setDone] = useState<{ slot: number; name: string } | null>(null);
  const section = useRef<HTMLElement>(null);
  const active = useRef<CloneProposal | null>(null);
  const gear = useRef<string | undefined>(undefined); // TONE3000's gear of what is loaded; none for a file the person picked
  const tone = useRef<CloneTone | undefined>(undefined); // the TONE3000 model loaded, kept with the copy to download it again
  const [moving, setMoving] = useState<number | null>(null);
  const [slotsOpen, setSlotsOpen] = useState(false);
  const moveOpener = useRef<HTMLElement | null>(null); // the move dialog is unmounted open, so the browser cannot hand focus back
  const [, setKindsSaved] = useState(0);
  const [renaming, setRenaming] = useState<{ slot: number; name: string } | null>(null);
  const kinds = cloneKinds(names);

  const settle = (result: 'uploaded' | 'cancelled' | Error) => {
    const p = active.current;
    if (!p) return;
    active.current = null;
    if (result instanceof Error) p.reject(result);
    else p.resolve(result);
    onProposalEnd();
  };
  const busy = mb.locked || job.state === 'working' || loading;
  const ready = job.state === 'ready' ? job : null;
  const refusal = ready && !ready.check.ok ? (ready.check.problem ?? 'broken') : null;
  const canWrite = ready?.check.ok === true && validName(name) && !busy && slot !== null;

  const load = async (source: CloneSource): Promise<Uint8Array> => {
    if ('url' in source) return fetchCloneFile(source.url);
    const model = pickToneModel(await t3k.models(source.toneId), source.modelId);
    tone.current = { toneId: source.toneId, modelId: model.id };
    return t3k.download(model.url);
  };
  const convert = async (data: Uint8Array) => {
    setProblem(null);
    const result = await run(data);
    if (result === 'cancelled') return result;
    if ('error' in result) return result;
    return result.check.ok ? result : { error: `the converted capture was refused (${result.check.problem ?? 'broken'}) and was not offered` };
  };

  // The assistant's proposal: fill in, load, convert; the person confirms below (or cancels).
  // biome-ignore lint/correctness/useExhaustiveDependencies: it runs once per proposal
  useEffect(() => {
    if (!proposal) return;
    active.current = proposal;
    gear.current = proposal.gear;
    tone.current = undefined;
    section.current?.scrollIntoView?.({ block: 'center' });
    mb.clearError();
    setDone(null);
    setProblem(null);
    setBytes(null);
    setName(proposal.name);
    setSlot(proposal.slot);
    setFileName('url' in proposal.source ? proposal.source.url : `TONE3000 #${proposal.source.toneId}`);
    reset();
    void (async () => {
      try {
        setLoading(true);
        const data = await load(proposal.source);
        if (active.current !== proposal) return;
        setBytes(data);
        setLoading(false);
        const result = await convert(data);
        if (active.current !== proposal) return;
        if (result === 'cancelled') return settle('cancelled');
        if ('error' in result) return settle(new Error(result.error));
        // A proposal with a slot goes straight to the confirmation (it names what is overwritten); with none (every slot in
        // use, from the TONE3000 search) the person picks the slot first and presses Write.
        if (proposal.slot !== null) setConfirming(true);
      } catch (e) {
        if (active.current !== proposal) return;
        setLoading(false);
        setProblem(e instanceof Error ? e.message : String(e));
        settle(e instanceof Error ? e : new Error(String(e)));
      }
    })();
  }, [proposal]);
  // biome-ignore lint/correctness/useExhaustiveDependencies: on unmount only (settle reads refs)
  useEffect(() => () => settle('cancelled'), []);

  const pick = async (input: HTMLInputElement) => {
    const chosen = input.files?.[0];
    input.value = '';
    if (!chosen) return;
    settle('cancelled'); // the person went their own way
    gear.current = undefined;
    tone.current = undefined;
    reset();
    setDone(null);
    mb.clearError();
    setFileName(chosen.name);
    setName(cloneNameFromFile(chosen.name));
    setSlot(firstEmptyClone(names));
    const data = new Uint8Array(await chosen.arrayBuffer());
    setBytes(data);
    if (!isNamFile(data)) void convert(data); // a .clo is only checked: no wait to speak of
  };

  const write = async () => {
    if (!ready || slot === null) return;
    const ok = await mb.uploadClone(slot, ready.clo, name, setStep);
    setStep(null);
    if (!ok) return;
    saveCloneKind(slot, name, cloneKindFromGear(gear.current));
    saveCloneCopy(slot, name, ready.clo, tone.current); // to move it to another slot later: the unit cannot send it back
    setConfirming(false);
    setDone({ slot: slot + 1, name });
    setBytes(null);
    setFileName('');
    reset();
    settle('uploaded');
  };
  const rename = async () => {
    if (!renaming || !validName(renaming.name)) return;
    const { slot: at } = renaming;
    const next = renaming.name.trim();
    const kind = loadCloneKind(at, names[at] ?? '');
    if (!(await mb.renameClone(at, next))) return;
    saveCloneKind(at, next, kind); // the capture stays: so does its type
    renameCloneCopy(at, names[at] ?? '', next); // and this browser's copy of it
    setRenaming(null);
  };
  const closeConfirm = () => {
    setConfirming(false);
    settle('cancelled');
  };
  const dismiss = () => {
    cancel();
    setLoading(false);
    settle('cancelled');
  };

  return (
    <section className="panel" aria-label={t('mbClone.title')} ref={section}>
      <div className="panel-head">
        <h2>{t('mbClone.title')}</h2>
      </div>
      <div className="mb-body">
        <p className="muted small">{t('mbClone.note')}</p>
        <div className="mb-slots-summary">
          <span>{t('mbClone.summary', { used: names.filter((n, i) => !isEmptyClone(i, n ?? '')).length, total: MB_CLONE_SLOTS })}</span>
          <button type="button" className="btn" onClick={() => setSlotsOpen(true)}>
            {t('mbClone.open')}
          </button>
        </div>
        {proposal && (
          <p className="small" role="status">
            {proposal.slot === null ? t('mbClone.proposalPick', { name: proposal.name }) : t('mbClone.proposal', { name: proposal.name, slot: proposal.slot + 1 })}{' '}
            <button type="button" className="btn-link" onClick={dismiss}>
              {t('mbClone.dismiss')}
            </button>
          </p>
        )}
        <div className="mb-head-actions">
          <FileButton className="btn" accept=".nam,.clo,application/json,application/octet-stream" pickLabel={t('mbClone.pick')} disabled={busy} onPick={(input) => void pick(input)}>
            {t('mbClone.choose')}
          </FileButton>
          {fileName && <span className="small">{fileName}</span>}
        </div>
        {fileName && (
          <div className="mb-clone-form">
            <label className="field">
              <span>{t('save.name')}</span>
              <input
                value={name}
                maxLength={16}
                onChange={(e) => setName(e.target.value)}
                aria-invalid={!validName(name)}
                aria-describedby="mb-clone-name-error"
                autoComplete="off"
                spellCheck={false}
                disabled={busy}
              />
            </label>
            <label className="field">
              <span>{t('save.slot')}</span>
              {/* Choosable while the capture converts: the slot is only used when it is written. */}
              <select value={slot ?? ''} onChange={(e) => setSlot(Number(e.target.value))} disabled={mb.locked} aria-invalid={slot === null}>
                {slot === null && (
                  <option value="" disabled>
                    {t('mbClone.pickSlot')}
                  </option>
                )}
                {Array.from({ length: MB_CLONE_SLOTS }, (_, i) => (
                  <option key={i} value={i}>
                    CLONE {i + 1} · {isEmptyClone(i, names[i] ?? '') ? t('mbClone.empty') : (names[i] ?? '').trim()}
                  </option>
                ))}
              </select>
            </label>
          </div>
        )}
        {fileName && !validName(name) && name.length > 0 && (
          <p className="field-error" id="mb-clone-name-error">
            {t('mb.nameRule')}
          </p>
        )}
        {bytes && isNamFile(bytes) && (job.state === 'idle' || job.state === 'failed') && !loading && (
          <div className="mb-head-actions">
            <button type="button" className="btn btn-primary" disabled={busy} onClick={() => void convert(bytes)}>
              {t('mbClone.convert')}
            </button>
          </div>
        )}
        {loading && (
          <p className="muted small" role="status">
            {t('mbClone.loading')}
          </p>
        )}
        {job.state === 'working' && (
          <>
            <ProgressBar
              progress={{
                step: job.stage === 'download' ? 'Downloading' : job.stage === 'check' ? 'Verifying' : 'Converting',
                done: Math.round(job.fraction * 100),
                total: job.stage === 'convert' ? 100 : 0,
              }}
            />
            <div className="mb-head-actions">
              <button type="button" className="btn" onClick={cancel}>
                {t('action.cancel')}
              </button>
            </div>
          </>
        )}
        {ready && !refusal && (
          <>
            <p className="small" role="status">
              {t('mbClone.ready', { rms: ready.check.rmsDb.toFixed(1), peak: ready.check.peak.toFixed(2) })}
            </p>
            <div className="mb-head-actions">
              <button type="button" className="btn btn-danger" disabled={!canWrite} onClick={() => setConfirming(true)}>
                {slot === null ? t('mbClone.pickSlot') : t('mbClone.write', { slot: slot + 1 })}
              </button>
            </div>
          </>
        )}
        {refusal && (
          <p className="alert" role="alert">
            {t(`mbClone.refused.${refusal}`)}
          </p>
        )}
        {(job.state === 'failed' ? job.error : problem) && (
          <p className="alert" role="alert">
            {te((job.state === 'failed' ? job.error : problem) ?? '')}
          </p>
        )}
        {done && (
          <p className="small" role="status">
            {t('mbClone.done', { slot: done.slot, name: done.name })}
          </p>
        )}
        <Tone3000SignIn t3k={t3k} />
      </div>
      <MatriboxSlotSheet
        open={slotsOpen}
        title={t('mbClone.slots')}
        onClose={() => {
          setRenaming(null);
          setSlotsOpen(false);
        }}
        count={MB_CLONE_SLOTS}
        withKind
        error={mb.error}
        label={(i) => `CLONE ${i + 1}`}
        caption={(from, to) => t('mbClone.range', { from, to })}
        cells={(i) => {
          const filled = !isEmptyClone(i, names[i] ?? '');
          if (renaming?.slot === i) {
            return {
              name: (
                <>
                  <form
                    className="mb-rename"
                    onSubmit={(e) => {
                      e.preventDefault();
                      void rename();
                    }}
                  >
                    <input
                      value={renaming.name}
                      maxLength={16}
                      aria-label={t('mbClone.renameField', { slot: i + 1 })}
                      aria-invalid={!validName(renaming.name)}
                      aria-describedby="mb-clone-rename-error"
                      autoComplete="off"
                      spellCheck={false}
                      // biome-ignore lint/a11y/noAutofocus: the field the person just asked for
                      autoFocus
                      onChange={(e) => setRenaming({ slot: i, name: e.target.value })}
                      onKeyDown={(e) => {
                        if (e.key !== 'Escape') return;
                        e.preventDefault(); // cancels the rename, not the sheet
                        setRenaming(null);
                      }}
                    />
                    <button type="submit" className="btn btn-small btn-primary" disabled={busy || !validName(renaming.name)}>
                      {t('mbClone.rename')}
                    </button>
                    <button type="button" className="btn btn-small" onClick={() => setRenaming(null)}>
                      {t('action.cancel')}
                    </button>
                  </form>
                  {renaming.name.length > 0 && !validName(renaming.name) && (
                    <p className="field-error" id="mb-clone-rename-error">
                      {t('mb.nameRule')}
                    </p>
                  )}
                </>
              ),
              kind: null,
              actions: null,
            };
          }
          return {
            name: filled ? <span title={(names[i] ?? '').trim()}>{(names[i] ?? '').trim()}</span> : <span className="muted">{t('mbClone.empty')}</span>,
            kind: filled ? (
              <select
                className="mb-clone-kind"
                aria-label={t('mbClone.kindFor', { slot: i + 1 })}
                value={kinds[i] ?? 'unknown'}
                onChange={(e) => {
                  saveCloneKind(i, names[i] ?? '', e.target.value as CloneKind);
                  setKindsSaved((n) => n + 1);
                }}
              >
                {CLONE_KINDS.map((k) => (
                  <option key={k} value={k}>
                    {t(`mbClone.kind.${k}`)}
                  </option>
                ))}
              </select>
            ) : null,
            actions: filled ? (
              <>
                <button
                  type="button"
                  className="btn btn-icon mb-clone-rename"
                  disabled={busy}
                  aria-label={t('mbClone.renameAria', { slot: i + 1 })}
                  title={t('mbClone.renameAria', { slot: i + 1 })}
                  onClick={() => {
                    mb.clearError();
                    setRenaming({ slot: i, name: (names[i] ?? '').trim() });
                  }}
                >
                  <span aria-hidden="true">✎</span>
                </button>
                <button
                  type="button"
                  className="btn btn-icon mb-clone-rename"
                  disabled={busy}
                  aria-label={t('mbMove.aria', { slot: i + 1 })}
                  title={t('mbMove.aria', { slot: i + 1 })}
                  onClick={(e) => {
                    mb.clearError();
                    moveOpener.current = e.currentTarget;
                    setMoving(i);
                  }}
                >
                  <span aria-hidden="true">⇄</span>
                </button>
              </>
            ) : null,
          };
        }}
      />
      {moving !== null && (
        <MatriboxCloneMove
          mb={mb}
          t3k={t3k}
          slot={moving}
          edited={edited}
          onClose={() => {
            setMoving(null);
            requestAnimationFrame(() => moveOpener.current?.focus());
          }}
        />
      )}
      <MatriboxCloneConfirm
        open={confirming && slot !== null}
        slot={(slot ?? 0) + 1}
        name={name}
        current={slot === null || isEmptyClone(slot, names[slot] ?? '') ? null : (names[slot] ?? '').trim()}
        busy={mb.busy === 'Uploading'}
        step={step}
        error={mb.error}
        onConfirm={() => void write()}
        onClose={closeConfirm}
      />
    </section>
  );
}
