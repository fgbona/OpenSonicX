'use client';

import type { Instrument } from '@pocket-master/core';
import { useEffect, useState } from 'react';
import { INSTRUMENTS_CHANGED, gearFor, loadGearChoice, loadInstruments, saveGearChoice, saveInstruments } from './instruments';
import { loadPlayGear, savePlayGear } from './playRig';

export interface GearState {
  instruments: readonly Instrument[];
  /** '' none, GEAR_TEXT (the typed text) or an instrument id. */
  choice: string;
  text: string;
  /** What the assistant's state gets (the chosen instrument's line, the typed text or ''). */
  gear: string;
  setChoice: (choice: string) => void;
  setText: (text: string) => void;
  setInstruments: (list: readonly Instrument[]) => void;
}

/** The "My gear" choice of the assistant, shared by every pedal; kept per browser, and follows a backup restore. */
export function useGear(): GearState {
  const [instruments, setList] = useState<readonly Instrument[]>(loadInstruments);
  const [choice, setChoiceState] = useState(() => loadGearChoice(loadInstruments()));
  const [text, setTextState] = useState(loadPlayGear);
  useEffect(() => {
    const reload = () => {
      const list = loadInstruments();
      setList(list);
      setChoiceState((c) => (c === '' || c === '@text' || list.some((i) => i.id === c) ? c : ''));
    };
    window.addEventListener(INSTRUMENTS_CHANGED, reload);
    return () => window.removeEventListener(INSTRUMENTS_CHANGED, reload);
  }, []);
  return {
    instruments,
    choice,
    text,
    gear: gearFor(instruments, choice, text),
    setChoice: (next) => {
      setChoiceState(next);
      saveGearChoice(next);
    },
    setText: (next) => {
      setTextState(next);
      savePlayGear(next);
    },
    setInstruments: (list) => saveInstruments(list),
  };
}
