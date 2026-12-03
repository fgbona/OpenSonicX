'use client';

import { useId, useState } from 'react';
import { clearUserIr, clearUserProfile, renameUserIr, renameUserProfile } from '@pocket-master/core';
import { Dialog } from './Dialog';
import { InstallDialog } from './InstallDialog';
import { useI18n } from './I18n';
import { NAME_MAX, type Exclusive, type InstallSource, type SlotKind } from '@/lib/install';
import { NOTE_MAX, noteFor, setSlotNote, useSlotNotes } from '@/lib/slotNotes';

interface Props {
  connected: boolean;
  busy: boolean;
  irNames: readonly (string | null)[] | null;
  profileNames: readonly (string | null)[] | null;
  exclusive: Exclusive;
  error: string | null;
  /** The Smart Box plays a capture from the AMP model list: say so under the capture slots. */
  captureHint?: boolean;
}

/** The pedal's captured-profile and user IR slots, with loading from a local .nam or WAV. */
export function SlotsPanel({ connected, busy, irNames, profileNames, exclusive, error, captureHint = false }: Props) {
  const { t } = useI18n();
  const [sources, setSources] = useState<InstallSource[] | null>(null);
  const [renaming, setRenaming] = useState<{ kind: SlotKind; slot: number; name: string } | null>(null);
  const [renameTried, setRenameTried] = useState(false);
  const notes = useSlotNotes();
  const [noting, setNoting] = useState<{ kind: SlotKind; slot: number; name: string; text: string } | null>(null);

  const rename = async () => {
    if (!renaming) return;
    const name = renaming.name.trim();
    const run = renaming.kind === 'ir' ? renameUserIr : renameUserProfile;
    setRenameTried(true);
    const ok = await exclusive('Renaming', (link) => run(link, renaming.slot, name));
    if (ok !== null) setRenaming(null); // a failure stays open with the hook's error below
  };
  const [deleting, setDeleting] = useState<{ kind: SlotKind; slot: number; name: string; typed: string } | null>(null);
  const [deleteTried, setDeleteTried] = useState(false);
  // The slot's label, typed to confirm (the MCP's delete_slot asks for the same one): IR2, PROFILE1.
  const deleteWord = deleting ? `${deleting.kind === 'ir' ? 'IR' : 'PROFILE'}${deleting.slot + 1}` : '';
  const remove = async () => {
    if (!deleting || deleting.typed !== deleteWord) return;
    setDeleteTried(true);
    const ok = await exclusive('Deleting', (link) => (deleting.kind === 'ir' ? clearUserIr : clearUserProfile)(link, deleting.slot));
    if (ok !== null) setDeleting(null);
  };
  const disabled = !connected || busy;
  const emptyHint = useId();

  const pick = (input: HTMLInputElement, kind: SlotKind) => {
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    setSources([{ kind, label: file.name, name: file.name, load: async () => new Uint8Array(await file.arrayBuffer()) }]);
  };

  const list = (kind: SlotKind, names: readonly (string | null)[] | null) => (
    <ol className="slots">
      {Array.from({ length: 5 }, (_, i) => (
        <li key={i} className={names?.[i] ? 'slot' : 'slot muted'}>
          <span className="slot-text">
            <span>
              <span className="slot-n">{i + 1}</span> {names?.[i] ?? t('slots.empty')}
            </span>
            {noteFor(notes, kind, i, names?.[i]) && <span className="slot-note">{noteFor(notes, kind, i, names?.[i])}</span>}
          </span>
          {names?.[i] && (
            <span className="slot-buttons">
              <button type="button" className="btn btn-small slot-rename" onClick={() => setNoting({ kind, slot: i, name: names[i]!, text: noteFor(notes, kind, i, names[i]) ?? '' })}>
                {t('slots.note')}
              </button>
              <button
                type="button"
                className="btn btn-small slot-rename"
                disabled={disabled}
                onClick={() => {
                  setRenameTried(false);
                  setRenaming({ kind, slot: i, name: names[i]! });
                }}
              >
                {t('slots.rename')}
              </button>
              <button
                type="button"
                className="btn btn-small slot-rename"
                disabled={disabled}
                onClick={() => {
                  setDeleteTried(false);
                  setDeleting({ kind, slot: i, name: names[i]!, typed: '' });
                }}
              >
                {t('slots.delete')}
              </button>
            </span>
          )}
          {!names?.[i] && (
            <span className="slot-buttons">
              {/* An empty slot has nothing to delete: the action shows, disabled, so its place is known. */}
              <button type="button" className="btn btn-small slot-rename" disabled aria-describedby={emptyHint}>
                {t('slots.delete')}
              </button>
            </span>
          )}
        </li>
      ))}
    </ol>
  );

  return (
    <section className="panel" aria-label={t('slots.title')}>
      <header className="panel-head">
        <h2>{t('slots.title')}</h2>
      </header>
      <div className="slots-grid">
        <div>
          <div className="slots-head">
            <h3>{t('slots.profiles')}</h3>
            <label className={`btn btn-small file-button${disabled ? ' is-disabled' : ''}`} aria-disabled={disabled}>
              {t('slots.loadNam')}
              <input type="file" title="" accept=".nam,application/json" disabled={disabled} onChange={(e) => pick(e.currentTarget, 'profile')} />
            </label>
          </div>
          {list('profile', profileNames)}
          {captureHint && <p className="muted small">{t('smartBox.captureHint')}</p>}
        </div>
        <div>
          <div className="slots-head">
            <h3>{t('slots.irs')}</h3>
            <label className={`btn btn-small file-button${disabled ? ' is-disabled' : ''}`} aria-disabled={disabled}>
              {t('slots.loadWav')}
              <input type="file" title="" accept=".wav,audio/wav" disabled={disabled} onChange={(e) => pick(e.currentTarget, 'ir')} />
            </label>
          </div>
          {list('ir', irNames)}
        </div>
      </div>
      <p id={emptyHint} className="muted small slots-hint">
        {t('slots.deleteHint')}
      </p>
      <Dialog open={renaming !== null} title={t('slots.renameTitle')} onClose={() => setRenaming(null)} locked={busy}>
        {renaming && (
          <>
            <label className="field">
              {t('install.name')}
              <input value={renaming.name} maxLength={NAME_MAX[renaming.kind]} onChange={(e) => setRenaming({ ...renaming, name: e.target.value.replace(/[^\x20-\x7e]/g, '') })} />
            </label>
            {renameTried && !busy && error && (
              <p className="alert" role="alert">
                {error}
              </p>
            )}
            <div className="sheet-actions">
              <button type="button" className="btn" onClick={() => setRenaming(null)} disabled={busy}>
                {t('action.cancel')}
              </button>
              <button type="button" className="btn btn-primary" onClick={() => void rename()} disabled={busy || renaming.name.trim() === ''}>
                {t('slots.renameSubmit')}
              </button>
            </div>
          </>
        )}
      </Dialog>
      <Dialog open={deleting !== null} title={deleting ? t('slots.deleteTitle', { name: deleting.name }) : ''} onClose={() => setDeleting(null)} locked={busy}>
        {deleting && (
          <>
            <p>{t('slots.deleteNote')}</p>
            <label className="field">
              {t('slots.deleteType', { word: deleteWord })}
              <input value={deleting.typed} placeholder={deleteWord} autoComplete="off" onChange={(e) => setDeleting({ ...deleting, typed: e.target.value })} />
            </label>
            {deleteTried && !busy && error && (
              <p className="alert" role="alert">
                {error}
              </p>
            )}
            <div className="sheet-actions">
              <button type="button" className="btn" onClick={() => setDeleting(null)} disabled={busy}>
                {t('action.cancel')}
              </button>
              <button type="button" className="btn btn-danger" onClick={() => void remove()} disabled={busy || deleting.typed !== deleteWord}>
                {t('slots.deleteSubmit')}
              </button>
            </div>
          </>
        )}
      </Dialog>
      <Dialog open={noting !== null} title={noting ? t('slots.noteTitle', { name: noting.name }) : ''} onClose={() => setNoting(null)}>
        {noting && (
          <form
            className="sheet-form"
            onSubmit={(e) => {
              e.preventDefault();
              setSlotNote(noting.kind, noting.slot, noting.name, noting.text);
              setNoting(null);
            }}
          >
            <label className="field">
              {t('slots.note')}
              <input value={noting.text} maxLength={NOTE_MAX} placeholder={t('slots.notePlaceholder')} autoFocus onChange={(e) => setNoting({ ...noting, text: e.target.value })} />
            </label>
            <p className="muted small">{t('slots.noteHint')}</p>
            <div className="sheet-actions">
              <button type="button" className="btn" onClick={() => setNoting(null)}>
                {t('action.cancel')}
              </button>
              <button type="submit" className="btn btn-primary">
                {t('slots.noteSave')}
              </button>
            </div>
          </form>
        )}
      </Dialog>
      <InstallDialog sources={sources} irNames={irNames} profileNames={profileNames} exclusive={exclusive} error={error} onClose={() => setSources(null)} />
    </section>
  );
}
