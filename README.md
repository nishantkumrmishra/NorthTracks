# NorthTracks

A fastfast, 100% local100% local, privacy-first **Windows desktop music player** built with **Tauri 2 (Rust) + React 19 + TypeScript + Web Audio API**. Stream from online CDN, resolve Spotify and YouTube Music links, download tagged **M4A (AAC)** tracks with cover artwork into your Windows Music folder, and listen with synced lyrics and a 10-band equalizer.

[![Download for Windows](https://img.shields.io/badge/DOWNLOAD_FOR_WINDOWS-V0.1.0_BETA-0078D4?style=for-the-badge)](https://github.com/nishantkumrmishra/NorthTracks/releases/download/v0.1.0-beta/NorthTracks_0.1.0-beta_x64-setup.exe)
[![Release Notes](https://img.shields.io/badge/RELEASE_NOTES-V0.1.0_BETA-2b3b4e?style=for-the-badge)](https://github.com/nishantkumrmishra/NorthTracks/releases/tag/v0.1.0-beta)
[![License: MIT](https://img.shields.io/badge/LICENSE-MIT-16a34a?style=for-the-badge)](LICENSE)[![Download Setup](https://img.shields.io/badge/DOWNLOAD_SETUP-V0.1.0_BETA-0078D4?style=for-the-badge)](https://github.com/nishantkumrmishra/NorthTracks/releases/download/v0.1.0-beta/NorthTracks_0.1.0-beta_x64-setup.exe)
[![Portable EXE](https://img.shields.io/badge/PORTABLE_EXE-V0.1.0_BETA-0f766e?style=for-the-badge)](https://github.com/nishantkumrmishra/NorthTracks/releases/download/v0.1.0-beta/NorthTracks_0.1.0-beta_x64-portable.exe)
[![Offline Setup](https://img.shields.io/badge/OFFLINE_SETUP-WEBVIEW2_INCLUDED-334155?style=for-the-badge)](https://github.com/nishantkumrmishra/NorthTracks/releases/download/v0.1.0-beta/NorthTracks_0.1.0-beta_x64-offline-setup.exe)
[![Release Notes](https://img.shields.io/badge/RELEASE_NOTES-V0.1.0-1e293b?style=for-the-badge)](https://github.com/nishantkumrmishra/NorthTracks/releases/tag/v0.1.0-beta)
[![License: MIT](https://img.shields.io/badge/LICENSE-MIT-16a34a?style=for-the-badge)](LICENSE)

>> ****Windows 10 / 11 (x6410 / 11 (x64)** — Choose **Standard Setup** (small installer for modern PCs with WebView2), **Portable EXE** (single-file executable, no install), or **Offline Setup** (WebView2 Offline Installer + VC++ runtime bundled).
> Beta binaries are not yet code-signed — if Windows SmartScreen appears on first launch, click **More info -> Run anyway**.
> **Windows 7 Note:** Microsoft ended Evergreen WebView2 support after v109; Windows 7 SP1 requires WebView2 Runtime v109 installed separately.

**Tags:** `windows` `music-player` `tauri` `rust` `react` `offline-first` `m4a-audio` `equalizer` `synced-lyrics`
**Tags:** `windows` `music-player` `tauri` `rust` `react` `offline-first` `m4a-audio` `equalizer` `synced-lyrics`

---

## ScreenshotsDownloadVariants (`v0.1.0-beta`)

| Home & Quick Picks | Search & Discography |
| :---: | :---: |
| ![Home View](docs/assets/home-view.png) | ![Search View](docs/assets/search-view.png) |

| Album Tracks (`320k AAC`) & Downloads | Synced Lyrics (`LRCLIB` & `.lrc`) |
| :---: | :---: |
| ![Album Detail View](docs/assets/album-detail-view.png) | ![Synced Lyrics View](docs/assets/lyrics-view.png) |

| Library & Spotify / YouTube Link Import | Settings & Themes |
| :---: | :---: |
| ![Library and Link Import](docs/assets/library-import-view.png) | ![Settings View](docs/assets/settings-view.png) |
VariantFileBest For| **Standard Setup** | [NorthTracks_0.1.0-beta_x64-setup.exe](https://github.com/nishantkumrmishra/NorthTracks/releases/download/v0.1.0-beta/NorthTracks_0.1.0-beta_x64-setup.exe) | Modern Windows 10/11 PCs (compact installer, uses system WebView2) |
| **Portable Single-File** | [NorthTracks_0.1.0-beta_x64-portable.exe](https://github.com/nishantkumrmishra/NorthTracks/releases/download/v0.1.0-beta/NorthTracks_0.1.0-beta_x64-portable.exe) | Run directly without installing (~5.8 MiB standalone binary) |
| **Full Offline Setup** | [NorthTracks_0.1.0-beta_x64-offline-setup.exe](https://github.com/nishantkumrmishra/NorthTracks/releases/download/v0.1.0-beta/NorthTracks_0.1.0-beta_x64-offline-setup.exe) | PCs without WebView2 or internet (bundles WebView2 + VC++ runtime) |

---

## DocumentationHighlights

-- **100% Local & Private:** Zero telemetry, zero user accounts, and no data sent to tracking servers. Preferences, library folder indexes, playlists, and EQ presets stay strictly on your local disk.
- **JioSaavn CDN + Link Resolver:** Search artists, songs, singles, and albums directly, or paste a **Spotify** or **YouTube / YouTube Music** URL into the search bar to match and download tracks automatically.
- **M4A Audio Downloads (Not MP3 / Not Lossless):** Downloads save in **M4A (320 kbps / 160 kbps AAC)** with embedded ID3/MP4 tags and `cover.jpg` artwork, cleanly organized inside your Windows Music folder (`Artist\Album\`, `Playlists\Name\`, and `Liked\`). Local playback also supports `.mp3`, `.flac`, `.wav`, `.ogg`, `.m4a`, `.aac`, and `.opus`.
- **Smart File Control:** Liking a local track physically moves it into your `Liked\` folder; deleting a downloaded track or album removes files permanently from disk after confirmation.
- **Audio DSP & Synced Lyrics:** 10-band EQ (`32 Hz` to `16 kHz`), ReplayGain, crossfade, gapless playback, sleep timer, and auto-scrolling synced `.lrc` / LRCLIB lyrics.

---

## Screenshots

| Home & Quick Picks | Search & Discography |
| :---: | :---: |
| ![Home View](docs/assets/home-view.png) | ![Search View](docs/assets/search-view.png) |

| Album Tracks (`320k AAC`) & Downloads | Synced Lyrics (`LRCLIB` & `.lrc`) |
| :---: | :---: |
| ![Album Detail View](docs/assets/album-detail-view.png) | ![Synced Lyrics View](docs/assets/lyrics-view.png) |

| Library & Spotify / YouTube Link Import | Settings & Themes |
| :---: | :---: |
| ![Library and Link Import](docs/assets/library-import-view.png) | ![Settings View](docs/assets/settings-view.png) |

---

## Documentation

- [docs/progress.md](docs/progress.md) — Beta milestone progress bars and release verification status
- [docs/features.md](docs/features.md) — Detailed feature guide, audio format notice, and folder layout
- [docs/architecture.md](docs/architecture.md) — System architecture, Web Audio pipeline, and packaging notes
- [LICENSE](LICENSE) — MIT License

---

## Build From Source

```powershell
# Install frontend dependencies
npm.cmd install

# Build TypeScript + Vite bundle
npm.cmd run build

# Run Rust tests
cargo test --manifest-path src-tauri/Cargo.toml

# Build standard compactWindows NSIS setup (.exe)
cargo tauri build --bundles nsis
```

OutputOutputpaths:
- Standard Setup: `src-tauri/target/release/bundle/nsis/NorthTracks_0.1.0-beta_x64-setup.exe`
- Portable Binary: `src-tauri/target/release/northtracks.exe`
