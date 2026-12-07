/**
 * Desktop shell of the editor: serves the web app's static export over a privileged app://
 * scheme (a secure context, so Web MIDI, Web Bluetooth, workers and Cache Storage work), grants
 * MIDI to that origin only, picks the pedal for Web Bluetooth, and keeps itself up to date from
 * GitHub Releases: electron-updater on Windows and Linux, our own swap on macOS (mac-update.ts),
 * where it only announces the update when the app cannot replace itself.
 */
import { app, BrowserWindow, dialog, Menu, net, protocol, session, shell } from 'electron';
import electronUpdater from 'electron-updater';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { setupAiConnection } from './ai-connection.ts';
import { APP_ID, APP_NAME, userDataDir } from './app-identity.ts';
import { pickBluetoothDevice } from './bluetooth-pick.ts';
import { appBundle, canReplace, pickZip, prepare, startSwap } from './mac-update.ts';
import { menuTemplate } from './menu.ts';
import { grantsWithoutPrompt } from './permissions.ts';
import { resolveAppFile } from './serve.ts';

const ORIGIN = 'app://editor';
const RELEASES = 'https://github.com/fgbona/OpenSonicX/releases';
const BLUETOOTH_TIMEOUT_MS = 15_000;
const BLUETOOTH_SETTLE_MS = 2_000;

protocol.registerSchemesAsPrivileged([{ scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true } }]);

// The package name ("@pocket-master/desktop") would otherwise leak into the macOS app menu, the
// About panel and notifications in dev runs; packaged builds take productName.
app.setName(APP_NAME);
if (process.platform === 'win32') app.setAppUserModelId(APP_ID); // taskbar grouping and toast name; matches electron-builder's appId
// Renamed from "Pocket Master Editor" in 1.0.0. Electron names the data folder (backups, keys,
// settings) after the app name, so pin the old folder: nothing is lost or orphaned (app-identity.ts).
app.setPath('userData', userDataDir(app.getPath('appData')));

const pt = () => app.getLocale().toLowerCase().startsWith('pt');
const text = {
  available: (v: string) => (pt() ? `A versão ${v} do OpenSonicX está disponível.` : `OpenSonicX ${v} is available.`),
  download: () => (pt() ? 'Abrir página de download' : 'Open download page'),
  ready: (v: string) => (pt() ? `A versão ${v} foi baixada e será instalada ao reiniciar.` : `Version ${v} was downloaded and installs on restart.`),
  restart: () => (pt() ? 'Reiniciar agora' : 'Restart now'),
  later: () => (pt() ? 'Depois' : 'Later'),
};

let mainWindow: BrowserWindow | null = null;

function createWindow(): BrowserWindow {
  const win = new BrowserWindow({
    width: 1400,
    height: 900,
    minWidth: 360,
    minHeight: 600,
    // Freely resizable, maximizable and full-screen capable on every OS (no max size, no aspect ratio).
    resizable: true,
    maximizable: true,
    fullscreenable: true,
    title: 'OpenSonicX', // the page then names the connected pedal
    // The preload only exposes the AI connection's narrow bridge (preload.ts).
    webPreferences: { contextIsolation: true, sandbox: true, preload: join(app.getAppPath(), 'dist', 'preload.cjs') },
  });
  // Links (tone3000.com, release pages) open in the browser; the window stays on the editor.
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:/.test(url)) void shell.openExternal(url);
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (event, url) => {
    if (url.startsWith(ORIGIN)) return;
    event.preventDefault();
    if (/^https?:/.test(url)) void shell.openExternal(url);
  });
  // Chrome shows its own Bluetooth chooser; Electron leaves it to the app: take the first pedal.
  let pick: { done: (id: string) => void; timer: NodeJS.Timeout } | null = null;
  let latest: Parameters<typeof pickBluetoothDevice>[0] = [];
  let settling = false;
  win.webContents.on('select-bluetooth-device', (event, devices, callback) => {
    event.preventDefault();
    if (!pick) {
      const timer = setTimeout(() => {
        pick?.done('');
      }, BLUETOOTH_TIMEOUT_MS);
      pick = {
        timer,
        done: (id) => {
          clearTimeout(timer);
          pick = null;
          callback(id);
        },
      };
    }
    latest = devices;
    const id = pickBluetoothDevice(devices, false);
    if (id) return pick.done(id);
    // An unknown name: after a short settle, a lone device is taken (the event fires again as more appear).
    const current = pick;
    if (settling) return;
    settling = true;
    setTimeout(() => {
      settling = false;
      const late = pickBluetoothDevice(latest, true);
      if (pick === current && late) current.done(late);
    }, BLUETOOTH_SETTLE_MS);
  });
  void win.loadURL(`${ORIGIN}/`);
  return win;
}

/** Offers to restart now; otherwise (also when the box is closed) `install` runs when the app quits. */
async function offerRestart(version: string, install: (relaunch: boolean) => void): Promise<void> {
  const { response } = await dialog.showMessageBox({ type: 'info', message: text.ready(version), buttons: [text.restart(), text.later()], cancelId: 1 });
  if (response === 0) install(true);
  else app.once('will-quit', () => install(false));
}

/** macOS: download, verify and swap the bundle ourselves; announce the release when that is not possible. */
async function updateMac(version: string, files: readonly { url: string; sha512: string }[]): Promise<void> {
  const bundle = appBundle(process.execPath);
  const zip = pickZip(files, process.arch);
  if (zip && canReplace(bundle)) {
    try {
      const next = await prepare(zip, `${RELEASES}/download/v${version}/${zip.url}`, net.fetch);
      return offerRestart(version, (relaunch) => {
        startSwap(bundle, next, process.pid, relaunch);
        if (relaunch) app.quit();
      });
    } catch (error) {
      console.warn('self-update failed, announcing the release instead:', (error as Error).message);
    }
  }
  const { response } = await dialog.showMessageBox({ type: 'info', message: text.available(version), buttons: [text.download(), text.later()], cancelId: 1 });
  if (response === 0) void shell.openExternal(`${RELEASES}/tag/v${version}`);
}

function checkForUpdates(): void {
  const { autoUpdater } = electronUpdater;
  const mac = process.platform === 'darwin';
  autoUpdater.autoDownload = !mac;
  autoUpdater.on('update-available', (info) => {
    if (mac) void updateMac(info.version, info.files);
  });
  autoUpdater.on('update-downloaded', (info) => {
    // Later: electron-updater installs it when the app quits (autoInstallOnAppQuit).
    void offerRestart(info.version, (relaunch) => {
      if (relaunch) autoUpdater.quitAndInstall();
    });
  });
  autoUpdater.on('error', (error) => console.warn('update check failed:', error.message)); // offline is normal
  void autoUpdater.checkForUpdates().catch((error: Error) => console.warn('update check failed:', error.message));
}

void app.whenReady().then(() => {
  const root = join(app.getAppPath(), 'web');
  protocol.handle('app', (request) => net.fetch(pathToFileURL(resolveAppFile(root, request.url)).toString()));
  session.defaultSession.setPermissionRequestHandler((_wc, permission, done, details) => done(grantsWithoutPrompt(details.requestingUrl, permission)));
  // The check answers navigator.permissions.query too: "granted" lets the page open the pedal on load.
  session.defaultSession.setPermissionCheckHandler((_wc, permission, origin) => grantsWithoutPrompt(origin, permission));
  const ai = setupAiConnection({ userData: app.getPath('userData'), window: () => mainWindow, origin: ORIGIN, pt });
  Menu.setApplicationMenu(Menu.buildFromTemplate(menuTemplate(process.platform === 'darwin')));
  app.setAboutPanelOptions({ applicationName: APP_NAME, applicationVersion: app.getVersion(), copyright: 'MIT License' });
  mainWindow = createWindow();
  mainWindow.webContents.on('did-start-loading', () => ai.reset());
  mainWindow.on('closed', () => {
    mainWindow = null;
  });
  if (app.isPackaged) checkForUpdates();
});

app.on('window-all-closed', () => app.quit());
