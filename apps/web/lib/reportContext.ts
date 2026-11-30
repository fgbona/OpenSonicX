import type { MbPreset } from '@pocket-master/core';

// The Matribox editor owns its preset deeper in the tree than the page's "Report a problem" button;
// it publishes the preset here and the report reads it once, when the dialog opens.
let loaded: MbPreset | null = null;
export const publishMatriboxPreset = (preset: MbPreset | null): void => {
  loaded = preset;
};
export const loadedMatriboxPreset = (): MbPreset | null => loaded;

// The firmware-format check's result: undefined until checked, null when it matches V1.2.2, else the reasons.
let format: readonly string[] | null | undefined;
export const publishMatriboxFormat = (reasons: readonly string[] | null | undefined): void => {
  format = reasons;
};
export const loadedMatriboxFormat = (): readonly string[] | null | undefined => format;
