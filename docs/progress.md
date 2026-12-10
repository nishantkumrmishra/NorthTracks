# NorthTracks — Release Progress (`v0.1.0-beta`)

```text
 _   _            _   _   _____               _
| \ | | ___  _ __| |_| |_|_   _| __ __ _  ___| | _____
|  \| |/ _ \| '__| __| '_ \| || '__/ _` |/ __| |/ / __|
| |\  | (_) | |  | |_| | | | || | | (_| | (__|   <\__ \
|_| \_|\___/|_|   \__|_| |_|_||_|  \__,_|\___|_|\_\___/

Release : v0.1.0-beta (Windows x64 Public Beta)
License : MIT
Status  : Verified & Packaged
```

---

## Milestone Progress

```text
[01] Desktop Shell, Fluent UI & Custom Brand Icon   [##########] 100%
[02] 100% Local Library Scanner & Liked File Mover  [##########] 100%
[03] JioSaavn CDN Search & Artist Discographies     [##########] 100%
[04] Spotify & YouTube Music Link Resolver          [##########] 100%
[05] M4A (320k/160k AAC) Downloader & Tag Embedder  [##########] 100%
[06] Web Audio 10-Band EQ, ReplayGain & Crossfade   [##########] 100%
[07] Synced Lyrics (.lrc + Embedded + LRCLIB)       [##########] 100%
[08] Offline NSIS Setup (.exe + WebView2 + VC++)    [##########] 100%
------------------------------------------------------------------------
OVERALL v0.1.0-beta COMPLETION                      [##########] 100%
```

---

## Key Achievements in v0.1.0-beta

### Interface & Desktop Experience
- [x] Replaced initial icon with a cobalt-blue rounded squircle and beamed eighth-note symbol (`icons/icon.ico`, `32x32`, `128x128`, `128x128@2x`).
- [x] Removed cluttering `Full Screen` titlebar badge and refined active track highlight to crisp cobalt focus borders.
- [x] Added bidirectional equalizer bars expanding both up and down while playing and collapsing into 3 centered silent dots on pause.
- [x] Clickable artist names in the Player Bar and Lyrics view jump directly into artist search results.

### Local Library & File Operations
- [x] Separated local-first Home feed from online catalog browsing in Search.
- [x] Physical `Liked` folder routing: toggling Like moves audio files cleanly into and out of `Music\Liked\`.
- [x] Downloaded badges switch to permanent disk Delete controls with a clean confirmation dialog.
- [x] Custom Playlist creator, track reordering, context menu actions, and metadata inspector (`Codec`, `Tempo`, `Credits`).

![Playlists View](assets/playlists-view.png)
![Track Details Modal](assets/track-details-modal.png)

### Packaging & Verification

```text
Frontend TypeScript + Vite Build : [##########] PASS (0 errors)
Rust Unit & Integration Tests    : [##########] PASS (8 passed, 0 failed)
Windows NSIS Offline Installer   : [##########] PASS (287.38 MiB .exe)
```

For full feature specifications see [features.md](features.md), and for technical internals see [architecture.md](architecture.md).
