interface ClipboardEnv {
  readonly clipboard: Pick<Clipboard, 'writeText'> | undefined;
  readonly document: Document;
}

const browserEnv = (): ClipboardEnv => ({ clipboard: globalThis.navigator?.clipboard, document: globalThis.document });

/**
 * Puts text on the clipboard from a click. The Clipboard API is missing off a secure origin (the editor
 * opened by a LAN address) and refused where the permission is denied (the desktop app did not grant it), so
 * a selected, off-screen textarea and execCommand('copy') take over. Resolves false when neither copied.
 */
export async function copyText(text: string, env: ClipboardEnv = browserEnv()): Promise<boolean> {
  if (env.clipboard) {
    try {
      await env.clipboard.writeText(text);
      return true;
    } catch (error) {
      console.warn('Clipboard API refused the write; trying the selection fallback', error);
    }
  }
  const area = env.document.createElement('textarea');
  area.value = text;
  area.setAttribute('readonly', '');
  Object.assign(area.style, { position: 'fixed', top: '0', left: '-9999px', opacity: '0' });
  env.document.body.appendChild(area);
  try {
    area.select();
    return env.document.execCommand('copy');
  } catch (error) {
    console.error('clipboard write failed', error);
    return false;
  } finally {
    area.remove();
  }
}
