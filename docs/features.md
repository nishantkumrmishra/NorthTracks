# NorthTracks — Features & Audio Format Guide

## 1. 100% Local & Privacy-First
- **Zero telemetry or accounts:** No user data, listening history, or analytics ever leave your machine.
- **On-disk persistence:** Settings, library folder paths, equalizer profiles, and playlists are saved strictly locally (`tauri-plugin-store` and local folders).
- **Portable files:** Downloaded tracks are standard `.m4a` files stored directly inside your Windows Music library, playable in any external player.

---

## 2. Audio Format & Download Engine (Important Notice)
- **Downloaded Format:** NorthTracks downloads audio in **M4A (AAC inside `.m4a`)** at **320 kbps** (High) or **160 kbps** (Balanced) sourced directly from the JioSaavn CDN.
- **Not MP3 / Not Lossless:** Online downloads do **not** output `.mp3` or lossless `.flac`/`.wav` streams. Local file playback, however, natively supports `.mp3`, `.flac`, `.wav`, `.ogg`, `.m4a`, `.aac`, `.opus`, and `.webm`.
- **Metadata & Artwork Embedding:** Rust (`lofty`) automatically embeds Title, Artist, Album, Album Artist, Year, Track Number, and Cover Artwork inside every `.m4a` file and saves `cover.jpg` in the album directory.

### Windows Music Folder Organization
```text
Music\
 +-- Artist Name\
 |    +-- Album Name\
 |         +-- 01 - Track Title.m4a
 |         +-- cover.jpg
 +-- Playlists\
 |    +-- Playlist Name\
 |         +-- 01 - Track Title.m4a
 +-- Liked\
      +-- Track Title.m4a   (physical file moved here on Like)
```

---

## 3. Search, Link Importer & File Controls
- **Online Catalog Search:** Top Result artist profile, scrollable Songs & Singles list, and discography albums/singles grid (`Search`).
- **Spotify & YouTube Music Links:** Paste a Spotify track/album/playlist URL or YouTube / YouTube Music link into the top search bar; `resolve_import_link` resolves track metadata and maps matches to JioSaavn CDN streams for instant playback or `.m4a` download.
- **Instant Permanent Delete:** Downloaded items show a Delete action that prompts once and deletes files directly from Windows storage without cluttering the Recycle Bin.

![Library & Link Import](assets/library-import-view.png)

---

## 4. Playback DSP & Synced Lyrics
- **10-Band Equalizer:** `32 Hz` to `16 kHz` Web Audio `BiquadFilterNode` filters with presets and live toggles.
- **Playback Pipeline:** ReplayGain loudness normalization, configurable crossfade (`0-12s`), gapless transitions, sleep timer, and reorderable queue.
- **Synced Lyrics Engine:** Resolves lyrics in priority order: local `.lrc` sidecar -> embedded `ItemKey::Lyrics` tag -> LRCLIB synced API -> JioSaavn fallback, with real-time auto-scroll and `+/- 0.5s` sync calibration.

![Synced Lyrics View](assets/lyrics-view.png)
