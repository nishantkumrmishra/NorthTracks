# NorthTracks — System Architecture & Packaging

## 1. Architecture Overview

```text
+-------------------------------------------------------------------+
|                   React 19 + TypeScript Frontend                  |
|  TitleBar | Sidebar | Home | Search | Library | Playlists | Lyrics|
+---------------------------------+---------------------------------+
                                  |
                                  v
+-------------------------------------------------------------------+
|                      Web Audio DSP Pipeline                       |
|  <audio> -> 10-Band EQ (32Hz..16kHz) -> ReplayGain -> Destination |
+---------------------------------+---------------------------------+
                                  | Tauri IPC
                                  v
+-------------------------------------------------------------------+
|                        Rust Core (src-tauri)                      |
|  saavn.rs     : Search, DES CDN URLs, Spotify/YT link resolver    |
|  metadata.rs  : M4A tagging, cover art extraction/embedding       |
|  lib.rs       : Recursive Music scanner, Liked mover, hard delete |
|  settings.rs  : Local JSON persistence                            |
+-------------------------------------------------------------------+
```

---

## 2. Module Breakdown

### Rust Backend (`src-tauri/src/`)
- `lib.rs` — Tauri command surface, recursive local audio scanner, `Liked\` physical file mover, permanent file/folder deletion, and Windows folder picker (`rfd`).
- `saavn.rs` — JioSaavn search/album/playlist/artist endpoints, local DES-ECB stream URL decryption, LRCLIB + `.lrc` lyrics resolver, Spotify & YouTube Music URL parser (`resolve_import_link`), and `.m4a` downloader.
- `metadata.rs` — Tag reader/writer (`lofty`) extracting embedded art & lyrics and writing MP4/M4A metadata + front cover images.
- `settings.rs` — Persists theme, corner radius preset, always-on-top state, and custom music folder paths.

### Frontend (`src/`)
- `audio/audioEngine.ts` — HTML5 `<audio>` + Web Audio `AudioContext` graph (`BiquadFilterNode` 10-band EQ, `DynamicsCompressorNode` ReplayGain, volume, crossfade timing, live `currentTime` ticks).
- `components/` — Frameless custom `TitleBar`, `PlayerBar`, `SettingsView`, `ContextMenu`, `CollectionDetailPanel`, and bespoke SVG icons (`WinIcons`).
- `components/views/` — `HomeView`, `SearchView`, `LibraryView`, `PlaylistView`, `LyricsView`, `EqualizerView`, `QueueView`, and `OptionsView`.

---

## 3. Windows Packaging & Compatibility
- **Installer Artifact:** `NorthTracks_0.1.0-beta_x64-setup.exe` (NSIS `currentUser` setup, no admin UAC prompt required).
- **Self-Contained Dependencies:**
  - `webviewInstallMode: offlineInstaller` embeds `MicrosoftEdgeWebView2RuntimeInstallerX64.exe` directly inside the setup executable.
  - `bundleVCRuntime: true` embeds Visual C++ runtime DLLs alongside `northtracks.exe`.
- **SmartScreen Notice:** Beta builds are not yet code-signed (`More info -> Run anyway` if prompted by Windows SmartScreen).
- **Windows 7 Note:** Evergreen WebView2 installers target Windows 10/11 (Microsoft ended Windows 7 support after WebView2 v109). Windows 7 SP1 users must install WebView2 Runtime v109 separately before launching.
