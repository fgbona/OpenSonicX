import type { MenuItemConstructorOptions } from 'electron';

/** The standard menu with the app name (roles take it from app.name) and a View menu with Toggle Full Screen. */
export function menuTemplate(isMac: boolean): MenuItemConstructorOptions[] {
  return [...(isMac ? [{ role: 'appMenu' as const }] : [{ role: 'fileMenu' as const }]), { role: 'editMenu' }, { role: 'viewMenu' }, { role: 'windowMenu' }];
}
