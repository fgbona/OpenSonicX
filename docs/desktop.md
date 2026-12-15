# Desktop app

The OpenSonicX desktop app (Electron) and its optional AI connection. The [README](../README.md) has the short version.

Each [release](https://github.com/fgbona/OpenSonicX/releases/latest)
attaches installers:

| System | File |
|---|---|
| macOS, Apple Silicon (M1 and later) | `OpenSonicX-<version>-mac-arm64.dmg` |
| macOS, Intel | `OpenSonicX-<version>-mac-x64.dmg` |
| Windows | `OpenSonicX-<version>-win-x64.exe` |
| Linux | `OpenSonicX-<version>-linux-x86_64.AppImage` |

The app runs the same editor without a browser or an internet connection; only TONE3000, the AI assistant and the first NAM
conversion (which downloads a reference file once) need the network.

- **Renamed in 1.0.0** from *Pocket Master Editor* to *OpenSonicX*. Installed copies update in
  place and keep their data (backups, keys, settings); on macOS an updated copy keeps its old
  name in Applications.
- **The app updates itself** on every system: a new version downloads in the
  background and installs when you choose *Restart now* (or the next time you
  open the app).
- **macOS** builds are ad-hoc signed (valid signature, no Apple Developer ID) and not notarized;
  see [Opening the app on macOS the first time](#opening-the-app-on-macos-the-first-time).
  Updates after that need nothing.
- Windows may show a SmartScreen warning for the unsigned installer: *More info >
  Run anyway*.

From the repository: `npm run start -w @pocket-master/desktop` builds and opens
it; `npm run dist -w @pocket-master/desktop` makes the installer for your
system in `apps/desktop/release`.

### Opening the app on macOS the first time

The app is not signed with a paid Apple Developer ID (it is open source and built by GitHub Actions
from this repository), so macOS blocks it the first time:

1. Open the app once; macOS blocks it.
2. Right away, open *System Settings > Privacy & Security* and scroll to the bottom: the OpenSonicX notice shows there for a short while, with an *Open Anyway* button. Click it and confirm.
3. Or run `xattr -dr com.apple.quarantine /Applications/OpenSonicX.app` in Terminal.

CI checks the signature of every macOS build (`scripts/verify-mac-signature.sh`:
`codesign --verify --deep --strict` and `Signature=adhoc`).

### AI connection (desktop app only)

The desktop app can let an AI client on the same computer (Claude Code, or any MCP client)
drive **the editor you have open**: the AI reads and changes the same preset you see, every
change shows on screen at once, and the editor's Undo takes it back. The app owns the MIDI port
alone, so you and the AI can work together (the stdio MCP server in [apps/mcp/README.md](../apps/mcp/README.md) opens its own port and
cannot share it with the editor).

1. Open the **AI connection** panel at the bottom of the editor and turn on *Allow an AI client
   on this computer to connect*. It is off until you turn it on, stays as you left it across
   restarts, and turning it off closes the server at once.
2. The panel shows the endpoint, `http://127.0.0.1:47830/mcp` (when port 47830 is taken the app
   uses a free port and shows it; that port changes on the next start), and the token, masked.
3. Click **Copy command** and run it once in a terminal. It is:

   ```sh
   claude mcp add --transport http opensonicx http://127.0.0.1:47830/mcp --header "Authorization: Bearer <token>"
   ```

   Then ask Claude Code something like "make the Pocket Master sound like the Black Album".

The tools are the tone assistant's: unprefixed for the Pocket Master and the Smart Box (`get_preset`, `list_presets`,
`list_models`, `edit_preset`, `undo_edit`, `revert_preset`, `select_preset` and `save_preset`), and with a `matribox_` prefix
for the Matribox II Pro (`get_preset`, `list_models`, `build_tone`, `edit_preset`, `get_controls`, `set_controls`, `undo_edit`,
`save_preset`, `list_presets`, `select_preset`, `list_clones`, `search_tone3000`, `upload_clone` and `set_drums`); `which_pedal` says which one is connected. With no pedal connected they
answer with an error saying so. They are the editor's own, so they follow its Rig option, My
instruments and the Matribox capture types: `get_preset` / `matribox_get_preset` add how you
play, your instrument and what each capture holds, and into an amp's FX return the tools refuse a
CAB/IR or a full-rig capture, as in the chat. `convert_preset` (converting a preset file of one pedal to the other offline) is
only in the stdio MCP server, see [apps/mcp/README.md](../apps/mcp/README.md).

**Security model.** The server listens on 127.0.0.1 only, never on the network. Every request
needs the bearer token (256 random bits, made when you first turn the connection on, kept in the
app's user data, compared in constant time; *Regenerate* makes the old one stop working at
once). Requests with a Host other than `127.0.0.1:<port>` or `localhost:<port>` are refused (DNS
rebinding), and so is any request with an `Origin` header, which every browser sends and MCP
clients do not: a web page cannot reach it. No CORS headers are sent, bodies over 1 MiB are
refused and requests are rate limited. A save to a slot needs `confirm` repeating the slot label
and then your **Allow** in an app dialog that names the slot; after that the editor's Save dialog
opens filled in, with its usual backup. Live edits need no dialog: you see them and can undo
them. The token is never logged. More in [SECURITY.md](../SECURITY.md).
