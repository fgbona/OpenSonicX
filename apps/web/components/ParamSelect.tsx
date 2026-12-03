'use client';

import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';

export interface ParamSelectOption {
  readonly value: string | number;
  readonly label: string;
}

interface Props {
  /** The parameter's name: the control's accessible name (the caption under it is drawn by the caller). */
  label: string;
  options: readonly ParamSelectOption[];
  /** The selected option's value; none of the options when the unit holds a value the list lacks. */
  value: string | number;
  /** Shown in the control when `value` is none of the options. */
  fallback?: string;
  disabled?: boolean;
  onChange: (value: string | number) => void;
}

/**
 * A list parameter on a block's faceplate: ONE themed control that shows the current choice inside
 * itself (no value chip above it) and opens its choices as a menu right under it. A select-only
 * combobox (ARIA 1.2): the button keeps focus, arrows move the highlight, Enter/Space pick, Esc closes.
 */
export function ParamSelect({ label, options, value, fallback = '', disabled = false, onChange }: Props) {
  const id = useId();
  const root = useRef<HTMLSpanElement>(null);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const selected = options.findIndex((o) => o.value === value);

  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => !root.current?.contains(e.target as Node) && setOpen(false);
    document.addEventListener('pointerdown', away);
    return () => document.removeEventListener('pointerdown', away);
  }, [open]);

  const show = () => {
    setActive(Math.max(selected, 0));
    setOpen(true);
  };
  const pick = (i: number) => {
    const o = options[i];
    if (o) onChange(o.value);
    setOpen(false);
  };
  const onKey = (e: KeyboardEvent) => {
    const last = options.length - 1;
    const move = (i: number) => {
      e.preventDefault();
      if (!open) show();
      else setActive(Math.min(last, Math.max(0, i)));
    };
    if (e.key === 'ArrowDown') move(active + 1);
    else if (e.key === 'ArrowUp') move(active - 1);
    else if (e.key === 'Home' && open) move(0);
    else if (e.key === 'End' && open) move(last);
    else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      if (open) pick(active);
      else show();
    } else if (e.key === 'Escape' && open) {
      e.preventDefault();
      e.stopPropagation();
      setOpen(false);
    } else if (e.key === 'Tab') setOpen(false);
  };

  return (
    <span className="param-select-wrap" ref={root}>
      <button
        type="button"
        role="combobox"
        className="param-select"
        aria-label={label}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={`${id}-list`}
        aria-activedescendant={open ? `${id}-${active}` : undefined}
        disabled={disabled}
        onClick={() => (open ? setOpen(false) : show())}
        onKeyDown={onKey}
        onBlur={(e) => !root.current?.contains(e.relatedTarget as Node | null) && setOpen(false)}
      >
        {options[selected]?.label ?? fallback}
      </button>
      {open && (
        <div className="param-menu" role="listbox" id={`${id}-list`} aria-label={label}>
          {options.map((o, i) => (
            // biome-ignore lint/a11y/useFocusableInteractive: focus stays on the combobox, which points at the option with aria-activedescendant
            // biome-ignore lint/a11y/useKeyWithClickEvents: the combobox handles the keys (onKeyDown above)
            <div
              key={o.value}
              id={`${id}-${i}`}
              role="option"
              aria-selected={i === selected}
              className={`param-option${i === active ? ' is-active' : ''}${i === selected ? ' is-selected' : ''}`}
              onPointerEnter={() => setActive(i)}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => pick(i)}
            >
              {o.label}
            </div>
          ))}
        </div>
      )}
    </span>
  );
}
