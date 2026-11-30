import type { MbPreset } from '@pocket-master/core';

// The Matribox editor owns its preset deeper in the tree than the page's "Report a problem" button;
// it publishes the preset here and the report reads it once, when the dialog opens.
let loaded: MbPreset | null = null;
export const publishMatriboxPreset = (preset: MbPreset | null): void => {
  loaded = preset;
};
export const loadedMatriboxPreset = (): MbPreset | null => loaded;
