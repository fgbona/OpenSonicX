'use client';

import { useEffect, useRef, useState } from 'react';
import { MB_CLONE_SLOTS, mbPresetLabel } from '@pocket-master/core';
import { type CloneTone, type CloneCopy, loadCloneCopy, saveCloneCopy } from '@/lib/cloneCopies';
import { loadCloneKind, saveCloneKind } from '@/lib/cloneKind';
import { loadCloneUsage } from '@/lib/cloneUsage';
import { isEmptyClone, pickToneModel } from '@/lib/cloneSource';
import { useCloneJob } from '@/lib/useCloneJob';
import type { MbCloneUser, Matribox } from '@/lib/useMatribox';
import type { useTone3000 } from '@/lib/useTone3000';
import { Dialog } from './Dialog';
import { FileButton } from './FileButton';
import { useI18n } from './I18n';
import { ProgressBar } from './ProgressBar';

interface Props {
  mb: Matribox;
  t3k: ReturnType<typeof useTone3000>;
  /** The CLONE slot (0-based) whose capture moves. */
  slot: number;
  /** The loaded preset has unsaved edits: nothing is read or written (reading every preset would discard them). */
  edited: boolean;
  onClose: () => void;
}

/** The index kept in this browser as the sheet's list: null before a first full scan. */
function usersFromIndex(names: readonly { name: string }[]): { users: readonly MbCloneUser[]; scannedAt: string } | null {
  const { presets, scannedAt } = loadCloneUsage();
  if (scannedAt === null) return null;
  const users = Object.entries(presets)
    .map(([k, clones]) => ({ index: Number(k), label: mbPresetLabel(Number(k)), name: names[Number(k)]?.name ?? '', clones }))
    .sort((a, b) => a.index - b.index);
  return { users, scannedAt };
}

/** A capture in hand: its bytes and, when it came from TONE3000, where (kept with the copy). */
interface Capture {
  readonly clo: Uint8Array;
  readonly tone?: CloneTone;
}

/** A capture this browser has no copy of: the person picks its .nam/.clo again, or downloads it again from TONE3000. */
function CloneSupply({ slot, name, tone, t3k, disabled, onReady }: { slot: number; name: string; tone?: CloneTone; t3k: Props['t3k']; disabled: boolean; onReady: (c: Capture) => void }) {
  const { t, te } = useI18n();
  const { job, run } = useCloneJob();
  const [problem, setProblem] = useState<string | null>(null);
  const take = async (bytes: Uint8Array, from?: CloneTone) => {
    setProblem(null);
    const result = await run(bytes);
    if (result === 'cancelled' || 'error' in result) return;
    if (!result.check.ok) return setProblem(t(`mbClone.refused.${result.check.problem ?? 'broken'}`));
    onReady({ clo: result.clo, ...(from ? { tone: from } : {}) });
  };
  const redownload = async (from: CloneTone) => {
    try {
      const model = pickToneModel(await t3k.models(from.toneId), from.modelId);
      await take(await t3k.download(model.url), { toneId: from.toneId, modelId: model.id });
    } catch (e) {
      setProblem(e instanceof Error ? e.message : String(e));
    }
  };
  const working = job.state === 'working';
  return (
    <div className="mb-move-supply">
      <p className="small">{t('mbMove.needFile', { slot: slot + 1, name })}</p>
      <div className="mb-head-actions">
        <FileButton
          className="btn btn-small"
          accept=".nam,.clo,application/json,application/octet-stream"
          pickLabel={t('mbMove.pick', { slot: slot + 1 })}
          disabled={disabled || working}
          onPick={(input) => {
            const file = input.files?.[0];
            input.value = '';
            if (file) void file.arrayBuffer().then((b) => take(new Uint8Array(b)));
          }}
        >
          {t('mbMove.choose')}
        </FileButton>
        {tone && t3k.signedIn && (
          <button type="button" className="btn btn-small" disabled={disabled || working} onClick={() => void redownload(tone)}>
            {t('mbMove.redownload')}
          </button>
        )}
      </div>
      {working && (
        <ProgressBar
          progress={{
            step: job.stage === 'download' ? 'Downloading' : job.stage === 'check' ? 'Verifying' : 'Converting',
            done: Math.round(job.fraction * 100),
            total: job.stage === 'convert' ? 100 : 0,
          }}
        />
      )}
      {(job.state === 'failed' ? job.error : problem) && (
        <p className="alert" role="alert">
          {te((job.state === 'failed' ? job.error : problem) ?? '')}
        </p>
      )}
    </div>
  );
}

const firstEmptyOther = (names: readonly string[], slot: number) => Array.from({ length: MB_CLONE_SLOTS }, (_, i) => i).find((i) => i !== slot && isEmptyClone(i, names[i] ?? '')) ?? null;

/**
 * Move or swap a CLONE capture (docs/matribox.md, "Move and swap CLONE slots"): to an empty slot the
 * capture is written there (the source keeps it: the unit has no clone delete we send); to a filled
 * one both captures change places. Either way the presets that play a moved capture are found by
 * reading every preset, then backed up, rewritten and read back (core mbMoveClone). Every capture
 * written comes from this browser's copy or from the file the person gives again.
 */
export function MatriboxCloneMove({ mb, t3k, slot, edited, onClose }: Props) {
  const { t, te } = useI18n();
  const names = mb.unit?.cloneNames ?? [];
  const nameOf = (i: number) => (names[i] ?? '').trim();
  const [target, setTarget] = useState<number | null>(() => firstEmptyOther(names, slot));
  const [found, setFound] = useState(() => usersFromIndex(mb.unit?.names ?? []));
  const users = found?.users ?? null;
  const [skipped, setSkipped] = useState<readonly number[]>([]);
  const [supplied, setSupplied] = useState<ReadonlyMap<number, Capture>>(new Map());
  const [confirmed, setConfirmed] = useState(false);
  const [done, setDone] = useState<{ to: number; name: string; n: number } | null>(null);
  const blocked = edited || mb.readOnly;

  // Which presets play which capture: the index kept in this browser; only the first time (or on "Scan again") every preset is read (nothing is written).
  const scan = async () => {
    mb.clearError();
    if (await mb.findCloneUsers()) setFound(usersFromIndex(mb.unit?.names ?? []));
  };
  const scanned = useRef(false); // once, also under React's strict mode (it runs effects twice in development)
  // biome-ignore lint/correctness/useExhaustiveDependencies: once per opening
  useEffect(() => {
    if (blocked || scanned.current || found) return;
    scanned.current = true;
    void scan();
  }, []);

  const swap = target !== null && !isEmptyClone(target, names[target] ?? '');
  const moving = target === null ? [] : swap ? [slot, target] : [slot];
  const copies = new Map<number, CloneCopy | null>(moving.map((i) => [i, loadCloneCopy(i, nameOf(i))]));
  const captureOf = (i: number): Capture | null => {
    const kept = copies.get(i);
    return supplied.get(i) ?? (kept?.clo ? { clo: kept.clo, ...(kept.tone ? { tone: kept.tone } : {}) } : null);
  };
  const affected = users?.filter((u) => u.clones.some((c) => moving.includes(c))) ?? [];
  const ready = target !== null && users !== null && moving.every((i) => captureOf(i) !== null);
  const busy = mb.busy !== null;
  const writing = mb.busy === 'Moving'; // the target and the files can be chosen while the presets are read
  const slots = moving
    .map((i) => (i === slot ? (target ?? 0) : slot) + 1)
    .map((n) => `CLONE ${n}`)
    .join(t('mbMove.and'));

  const apply = async () => {
    if (target === null || !ready) return;
    const from = { slot, name: nameOf(slot), kind: loadCloneKind(slot, nameOf(slot)), capture: captureOf(slot) as Capture };
    const to = swap ? { slot: target, name: nameOf(target), kind: loadCloneKind(target, nameOf(target)), capture: captureOf(target) as Capture } : null;
    const uploads = [{ slot: target, name: from.name, clo: from.capture.clo }, ...(to ? [{ slot, name: to.name, clo: to.capture.clo }] : [])];
    const map = new Map([[slot, target], ...(to ? [[target, slot] as const] : [])]);
    const left = await mb.moveClone({ uploads, map, presets: affected.map((u) => u.index) });
    if (!left) {
      setFound(usersFromIndex(mb.unit?.names ?? [])); // a failed move forgets the index
      return;
    }
    // The copies and the capture types follow their captures.
    saveCloneCopy(target, from.name, from.capture.clo, from.capture.tone);
    saveCloneKind(target, from.name, from.kind);
    if (to) {
      saveCloneCopy(slot, to.name, to.capture.clo, to.capture.tone);
      saveCloneKind(slot, to.name, to.kind);
    }
    setDone({ to: target + 1, name: from.name, n: affected.length - left.length });
    setSkipped(left);
    setFound(usersFromIndex(mb.unit?.names ?? []));
    setConfirmed(false);
  };

  return (
    <Dialog open title={t('mbMove.title', { slot: slot + 1 })} onClose={onClose} locked={busy}>
      <div className="sheet-form mb-move">
        <p className="muted small">{t('mbMove.note', { slot: slot + 1 })}</p>
        {blocked && (
          <p className="notice" role="status">
            {mb.readOnly ? t('mb.formatUnknown') : t('mbMove.edited')}
          </p>
        )}
        {done ? (
          <>
            <p className="notice" role="status">
              {t('mbMove.done', done)}
            </p>
            {skipped.length > 0 && (
              <p className="small" role="status">
                {t('mbMove.skipped', { list: skipped.map(mbPresetLabel).join(', ') })}
              </p>
            )}
          </>
        ) : (
          !blocked && (
            <>
              <label className="field">
                <span>{t('mbMove.target')}</span>
                <select
                  value={target ?? ''}
                  disabled={writing}
                  onChange={(e) => {
                    setTarget(Number(e.target.value));
                    setConfirmed(false);
                  }}
                >
                  {target === null && (
                    <option value="" disabled>
                      {t('mbClone.pickSlot')}
                    </option>
                  )}
                  {Array.from({ length: MB_CLONE_SLOTS }, (_, i) => i)
                    .filter((i) => i !== slot)
                    .map((i) => (
                      <option key={i} value={i}>
                        CLONE {i + 1} · {isEmptyClone(i, names[i] ?? '') ? t('mbClone.empty') : nameOf(i)}
                      </option>
                    ))}
                </select>
              </label>
              {target !== null && (
                <p className="small">
                  {swap
                    ? t('mbMove.summarySwap', { from: slot + 1, name: nameOf(slot), to: target + 1, other: nameOf(target) })
                    : t('mbMove.summaryMove', { from: slot + 1, name: nameOf(slot), to: target + 1 })}
                </p>
              )}
              {moving.map((i) =>
                captureOf(i) ? (
                  <p key={i} className="small">
                    {t(supplied.has(i) ? 'mbMove.supplied' : 'mbMove.copy', { slot: i + 1, name: nameOf(i) })}
                  </p>
                ) : (
                  <CloneSupply key={i} slot={i} name={nameOf(i)} tone={copies.get(i)?.tone} t3k={t3k} disabled={writing} onReady={(c) => setSupplied((s) => new Map([...s, [i, c]]))} />
                ),
              )}
              {busy && mb.progress && <ProgressBar progress={mb.progress} />}
              {!blocked && (found || !busy) && (
                <p className="muted small">
                  {found && <span>{t('mbMove.scanned', { when: new Date(found.scannedAt).toLocaleString() })}</span>}{' '}
                  <button type="button" className="btn btn-small" disabled={busy} onClick={() => void scan()}>
                    {t('mbMove.rescan')}
                  </button>
                </p>
              )}
              {users !== null && target !== null && (
                <div className="changes">
                  <h3>{affected.length > 0 ? t('mbMove.presets', { n: affected.length }) : t('mbMove.presetsNone')}</h3>
                  {affected.length > 0 && (
                    <>
                      <ul aria-label={t('mbMove.presets', { n: affected.length })}>
                        {affected.map((u) => (
                          <li key={u.index}>
                            <span>
                              {u.label} {u.name.trim()}
                            </span>
                            <span className="changes-values">{u.clones.map((c) => `CLONE ${c + 1}`).join(', ')}</span>
                          </li>
                        ))}
                      </ul>
                      <p className="small">{t('mbMove.backup')}</p>
                    </>
                  )}
                </div>
              )}
              {ready && (
                <label className="mb-confirm">
                  <input type="checkbox" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} disabled={busy} />
                  <span>{t('mbMove.confirm', { slots, n: affected.length })}</span>
                </label>
              )}
            </>
          )
        )}
        {mb.error && (
          <p className="alert" role="alert">
            {te(mb.error)}
          </p>
        )}
        <div className="sheet-actions">
          <button type="button" className="btn" onClick={onClose} disabled={busy}>
            {t(done ? 'organize.close' : 'action.cancel')}
          </button>
          {!done && (
            <button type="button" className="btn btn-danger" disabled={blocked || busy || !ready || !confirmed} onClick={() => void apply()}>
              {t(swap ? 'mbMove.swap' : 'mbMove.move')}
            </button>
          )}
        </div>
      </div>
    </Dialog>
  );
}
