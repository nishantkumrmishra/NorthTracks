# NorthTracks

A fast, 100% local, privacy-first **Windows desktop music player** built with **Tauri 2 (Rust) + React 19 + TypeScript + Web Audio API**. Stream from online CDN, resolve Spotify and YouTube Music links, download tagged **M4A (AAC)** tracks with cover artwork into your Windows Music folder, and listen with synced lyrics and a 10-band equalizer.

[![Download Setup](https://img.shields.io/badge/DOWNLOAD_SETUP-V0.1.0_BETA-0078D4?style=for-the-badge)](https://github.com/nishantkumrmishra/NorthTracks/releases/download/v0.1.0-beta/NorthTracks_0.1.0-beta_x64-setup.exe)
[![Portable EXE](https://img.shields.io/badge/PORTABLE_EXE-V0.1.0_BETA-0f766e?style=for-the-badge)](https://github.com/nishantkumrmishra/NorthTracks/releases/download/v0.1.0-beta/NorthTracks_0.1.0-beta_x64-portable.exe)
[![Offline Setup](https://img.shields.io/badge/OFFLINE_SETUP-WEBVIEW2_INCLUDED-334155?style=for-the-badge)](https://github.com/nishantkumrmishra/NorthTracks/releases/download/v0.1.0-beta/NorthTracks_0.1.0-beta_x64-offline-setup.exe)
[![Website](https://img.shields.io/badge/WEBSITE-GITHUB_PAGES-0369a1?style=for-the-badge)](https://nishantkumrmishra.github.io/NorthTracks/)
[![License: MIT](https://img.shields.io/badge/LICENSE-MIT-16a34a?style=for-the-badge)](LICENSE)

> **Windows 10 / 11 (x64)** — Choose **Standard Setup** (small installer for modern PCs with WebView2), **Portable EXE** (single-file executable, no install), or **Offline Setup** (WebView2 Offline Installer + VC++ runtime bundled).
> **Windows 7 Note:** Microsoft ended Evergreen WebView2 support after v109; Windows 7 SP1 requires WebView2 Runtime v109 installed separately.

**Website:** https://nishantkumrmishra.github.io/NorthTracks/
**Tags:** `windows` `music-player` `tauri` `rust` `react` `offline-first` `m4a-audio` `equalizer` `synced-lyrics`

---

## Download Variants (`v0.1.0-beta`)

| Variant | File | Size | Best For |
| --- | --- | --- | --- |
| **Standard Setup** | [NorthTracks_0.1.0-beta_x64-setup.exe](https://github.com/nishantkumrmishra/NorthTracks/releases/download/v0.1.0-beta/NorthTracks_0.1.0-beta_x64-setup.exe) | `2.67 MiB` | Modern Windows 10/11 PCs (compact installer, uses system WebView2) |
| **Portable Single-File** | [NorthTracks_0.1.0-beta_x64-portable.exe](https://github.com/nishantkumrmishra/NorthTracks/releases/download/v0.1.0-beta/NorthTracks_0.1.0-beta_x64-portable.exe) | `5.79 MiB` | Run directly without installing |
| **Full Offline Setup** | [NorthTracks_0.1.0-beta_x64-offline-setup.exe](https://github.com/nishantkumrmishra/NorthTracks/releases/download/v0.1.0-beta/NorthTracks_0.1.0-beta_x64-offline-setup.exe) | `287.38 MiB` | PCs without WebView2 or internet (bundles WebView2 + VC++ runtime) |

---

## First-Time Launch: Windows SmartScreen & Security Transparency

### 1. How to Open Past the Blue "Windows protected your PC" Screen
Because `v0.1.0-beta` is an early open-source beta without a paid commercial Authenticode code-signing certificate yet, Windows shows a blue SmartScreen popup the first time you run the installer or `.exe`:

1. Look below the message on the left side and click the underlined **`More info`** link.
2. Verify the file name (`NorthTracks_0.1.0-beta_x64-setup.exe`), then click **`Run anyway`** at the bottom right.

![Windows SmartScreen Step-by-Step Guide](docs/assets/smartscreen-guide.png)

### 2. VirusTotal Scan Report & SHA-256 Checksums
Full report for `NorthTracks_0.1.0-beta_x64-setup.exe`:
[View VirusTotal Analysis (SHA-256: 542dbc86...)](https://www.virustotal.com/gui/file/542dbc86b64b4a821e2cf29b17c8b4d2b49526f385d53731d91a4b5852446e11/detection)

![VirusTotal Detection Report](docs/assets/virustotal-scan.png)

- **65/68 security vendors report `Undetected`** — including **Microsoft Defender**, **CrowdStrike Falcon**, **SentinelOne**, **BitDefender**, **Kaspersky**, **ESET-NOD32**, **Malwarebytes**, **Avast**, **AVG**, **Sophos**, **Symantec**, and **Google**.
- **Why 3 static ML engines (`Arctic Wolf`, `DeepInstinct`, `SecureAge`) show generic flags:** Tauri wraps Windows installers using **NSIS 3.13 (`lzma,solid`)** without a paid signing certificate. Creating the app executable, registering Start Menu/Uninstall entries, and loading Windows Restart Manager (`RstrtMgr.DLL`) during setup triggers generic static machine-learning heuristics on unsigned NSIS archives.
- **Full source transparency:** NorthTracks is 100% open source under the MIT License and can also be compiled directly from source (see [Build From Source](#build-from-source) below).

#### Release SHA-256 Checksums
```text
542dbc86b64b4a821e2cf29b17c8b4d2b49526f385d53731d91a4b5852446e11  NorthTracks_0.1.0-beta_x64-setup.exe
fe8e24df9e1fd4dd7a04cb98ec3ed5c3a2e47ea7d42c41eed73a4f51bcb04e46  NorthTracks_0.1.0-beta_x64-portable.exe
442c84375b0fac09ef8254f9920eb7bdbff890cbb74805f0f85125d042d3048a  NorthTracks_0.1.0-beta_x64-offline-setup.exe
```

---

## Highlights

- **100% Local & Private:** Zero telemetry, zero user accounts, and no data sent to tracking servers. Preferences, library folder indexes, playlists, and EQ presets stay strictly on your local disk.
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

# Build standard compact Windows NSIS setup (.exe)
cargo tauri build --bundles nsis
```

Output paths:
- Standard Setup: `src-tauri/target/release/bundle/nsis/NorthTracks_0.1.0-beta_x64-setup.exe`
- Portable Binary: `src-tauri/target/release/northtracks.exe`
