'use client';

import type { Instrument } from '@pocket-master/core';
import { useEffect, useState } from 'react';
import { INSTRUMENTS_CHANGED, gearFor, loadGearChoice, loadInstruments, saveGearChoice, saveInstruments } from './instruments';

export interface GearState {
  instruments: readonly Instrument[];
  /** '' none, or a saved instrument's id. */
  choice: string;
  /** What the assistant's state gets (the chosen instrument's line or ''). */
  gear: string;
  setChoice: (choice: string) => void;
  setInstruments: (list: readonly Instrument[]) => void;
}

/** The "My gear" choice of the assistant, shared by every pedal; kept per browser, and follows a backup restore. */
export function useGear(): GearState {
  const [instruments, setList] = useState<readonly Instrument[]>(loadInstruments);
  const [choice, setChoiceState] = useState(() => loadGearChoice(loadInstruments()));
  useEffect(() => {
    const reload = () => {
      const list = loadInstruments();
      setList(list);
      setChoiceState((c) => (c === '' || list.some((i) => i.id === c) ? c : ''));
    };
    window.addEventListener(INSTRUMENTS_CHANGED, reload);
    return () => window.removeEventListener(INSTRUMENTS_CHANGED, reload);
  }, []);
  return {
    instruments,
    choice,
    gear: gearFor(instruments, choice),
    setChoice: (next) => {
      setChoiceState(next);
      saveGearChoice(next);
    },
    setInstruments: (list) => saveInstruments(list),
  };
}
