mod metadata;
mod saavn;
mod settings;

use saavn::{
    DownloadTrackRequest, DownloadedFileResult, OnlineArtistProfile, OnlineCollectionDetails,
    OnlineSearchPayload, ResolvedImportPayload, TrackLyricsPayload,
};
use serde::{Deserialize, Serialize};
use settings::{load_settings, save_settings as persist_settings, AppSettings};
use std::collections::{BTreeMap, HashSet};
use std::fs;
use std::path::{Path, PathBuf};
use tauri::{AppHandle, Manager};

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct DefaultMusicPaths {
    music_dir: String,
    default_download_dir: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct RootFolderCount {
    path: String,
    track_count: usize,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct ScannedAudioFile {
    title: String,
    artist: Option<String>,
    album: Option<String>,
    year: Option<u32>,
    duration_sec: Option<u64>,
    artwork_path: Option<String>,
    file_name: String,
    file_path: String,
    folder_name: String,
    folder_path: String,
    codec: String,
    modified_ms: Option<u64>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct ScannedFolder {
    name: String,
    path: String,
    cover_path: Option<String>,
    files: Vec<ScannedAudioFile>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct LocalMusicScanResult {
    default_music_dir: String,
    scanned_roots: Vec<String>,
    root_counts: Vec<RootFolderCount>,
    folders: Vec<ScannedFolder>,
}

fn is_audio_ext(ext: &str) -> bool {
    matches!(
        ext.to_ascii_lowercase().as_str(),
        "mp3" | "flac" | "wav" | "ogg" | "m4a" | "aac" | "opus" | "webm"
    )
}

fn is_image_ext(ext: &str) -> bool {
    matches!(
        ext.to_ascii_lowercase().as_str(),
        "jpg" | "jpeg" | "png" | "webp"
    )
}

fn cover_priority(stem_lower: &str) -> u8 {
    match stem_lower {
        "cover" => 0,
        "folder" => 1,
        "front" => 2,
        "artwork" => 3,
        "album" | "albumart" => 4,
        _ => 5,
    }
}

fn norm_path_key(p: &Path) -> String {
    p.to_string_lossy().to_ascii_lowercase()
}

fn collect_audio_in_dir(
    dir: &Path,
    depth: usize,
    max_depth: usize,
    max_files: usize,
    art_cache_dir: Option<&Path>,
    grouped: &mut BTreeMap<String, ScannedFolder>,
    seen_files: &mut HashSet<String>,
    root_count: &mut usize,
    total_count: &mut usize,
) {
    if depth > max_depth || *total_count >= max_files {
        return;
    }

    let Ok(entries) = fs::read_dir(dir) else {
        return;
    };

    let mut subdirs: Vec<PathBuf> = Vec::new();
    let folder_path_str = dir.to_string_lossy().to_string();
    let folder_name = dir
        .file_name()
        .map(|s| s.to_string_lossy().to_string())
        .filter(|s| !s.is_empty())
        .unwrap_or_else(|| folder_path_str.clone());

    let mut files_in_dir: Vec<PathBuf> = Vec::new();
    for entry in entries.flatten() {
        let path = entry.path();
        let file_name = entry.file_name().to_string_lossy().to_string();
        if file_name.starts_with('.') {
            continue;
        }
        if path.is_dir() {
            subdirs.push(path);
        } else if path.is_file() {
            files_in_dir.push(path);
        }
    }

    files_in_dir.sort();

    // Detect best folder cover image if present (cover.jpg, folder.jpg, etc.)
    let mut best_cover: Option<(u8, String)> = None;
    for path in &files_in_dir {
        let Some(ext) = path.extension().and_then(|e| e.to_str()) else {
            continue;
        };
        if !is_image_ext(ext) {
            continue;
        }
        let stem = path
            .file_stem()
            .and_then(|s| s.to_str())
            .unwrap_or("")
            .to_ascii_lowercase();
        let prio = cover_priority(&stem);
        let candidate = path.to_string_lossy().to_string();
        match &best_cover {
            Some((best_p, _)) if *best_p <= prio => {}
            _ => best_cover = Some((prio, candidate)),
        }
    }
    let cover_path = best_cover.map(|(_, p)| p);
    let parent_folder_name = dir
        .parent()
        .and_then(|p| p.file_name())
        .map(|s| s.to_string_lossy().to_string());
    let mut cached_folder_cover_bytes: Option<Option<Vec<u8>>> = None;

    for path in files_in_dir {
        if *total_count >= max_files {
            break;
        }
        let Some(ext) = path.extension().and_then(|e| e.to_str()) else {
            continue;
        };
        if !is_audio_ext(ext) {
            continue;
        }
        *root_count += 1;

        let file_key = norm_path_key(&path);
        if !seen_files.insert(file_key) {
            continue;
        }

        let file_name = path
            .file_name()
            .map(|s| s.to_string_lossy().to_string())
            .unwrap_or_default();
        let stem = path
            .file_stem()
            .map(|s| s.to_string_lossy().to_string())
            .unwrap_or_else(|| file_name.clone());

        let mut meta = metadata::extract_audio_metadata(&path, art_cache_dir);

        // Auto-heal untagged downloaded audio files that sit beside a folder cover image
        if cover_path.is_some() && !meta.has_embedded_art && !meta.has_title_tag {
            let cover_bytes_ref = cached_folder_cover_bytes.get_or_insert_with(|| {
                cover_path
                    .as_deref()
                    .and_then(|cp| fs::read(cp).ok())
                    .filter(|b| b.len() > 256)
            });
            if metadata::backfill_file_if_untagged(
                &path,
                &folder_name,
                parent_folder_name.as_deref(),
                cover_bytes_ref.as_deref(),
                false,
            ) {
                meta = metadata::extract_audio_metadata(&path, art_cache_dir);
            }
        }

        let modified_ms = fs::metadata(&path)
            .and_then(|m| m.modified())
            .ok()
            .and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok())
            .map(|d| d.as_millis() as u64);

        let (_, cleaned_stem_title) = metadata::clean_title_from_filename(&stem);
        let title = meta
            .title
            .clone()
            .unwrap_or_else(|| cleaned_stem_title);

        let entry_folder =
            grouped
                .entry(folder_path_str.clone())
                .or_insert_with(|| ScannedFolder {
                    name: folder_name.clone(),
                    path: folder_path_str.clone(),
                    cover_path: cover_path.clone(),
                    files: Vec::new(),
                });

        if entry_folder.cover_path.is_none() && meta.artwork_path.is_some() {
            entry_folder.cover_path = meta.artwork_path.clone();
        }

        entry_folder.files.push(ScannedAudioFile {
            title,
            artist: meta.artist,
            album: meta.album,
            year: meta.year,
            duration_sec: meta.duration_sec,
            artwork_path: meta.artwork_path,
            file_name,
            file_path: path.to_string_lossy().to_string(),
            folder_name: folder_name.clone(),
            folder_path: folder_path_str.clone(),
            codec: ext.to_ascii_uppercase(),
            modified_ms,
        });
        *total_count += 1;
    }

    subdirs.sort();
    for sub in subdirs {
        collect_audio_in_dir(
            &sub,
            depth + 1,
            max_depth,
            max_files,
            art_cache_dir,
            grouped,
            seen_files,
            root_count,
            total_count,
        );
    }
}

fn resolve_os_music_dir(app: &AppHandle) -> PathBuf {
    if let Ok(audio_dir) = app.path().audio_dir() {
        return audio_dir;
    }
    if let Ok(home_dir) = app.path().home_dir() {
        return home_dir.join("Music");
    }
    PathBuf::from("Music")
}

fn resolve_base_music_root(app: &AppHandle, download_root: Option<&str>) -> PathBuf {
    match download_root.map(str::trim).filter(|s| !s.is_empty()) {
        Some(raw) => PathBuf::from(raw),
        None => resolve_os_music_dir(app),
    }
}

#[tauri::command]
fn get_default_music_paths(app: AppHandle) -> DefaultMusicPaths {
    let music_dir = resolve_os_music_dir(&app);
    let music_str = music_dir.to_string_lossy().to_string();
    DefaultMusicPaths {
        default_download_dir: music_str.clone(),
        music_dir: music_str,
    }
}

#[tauri::command]
fn ensure_liked_folder(app: AppHandle, download_root: Option<String>) -> Result<String, String> {
    let base_root = resolve_base_music_root(&app, download_root.as_deref());
    let liked_dir = base_root.join("Liked");
    fs::create_dir_all(&liked_dir)
        .map_err(|e| format!("Could not create Liked folder {}: {e}", liked_dir.display()))?;
    Ok(liked_dir.to_string_lossy().to_string())
}

#[tauri::command]
async fn pick_folder() -> Option<String> {
    tokio::task::spawn_blocking(|| {
        rfd::FileDialog::new()
            .pick_folder()
            .map(|p| p.to_string_lossy().to_string())
    })
    .await
    .ok()
    .flatten()
}

#[tauri::command]
fn scan_local_music(
    app: AppHandle,
    extra_folders: Option<Vec<String>>,
    include_default_music: Option<bool>,
    download_root: Option<String>,
) -> LocalMusicScanResult {
    let default_music = resolve_os_music_dir(&app);
    let default_music_dir = default_music.to_string_lossy().to_string();

    let mut roots: Vec<PathBuf> = Vec::new();
    let mut seen_roots: HashSet<String> = HashSet::new();

    if include_default_music.unwrap_or(true) && default_music.exists() && default_music.is_dir() {
        seen_roots.insert(norm_path_key(&default_music));
        roots.push(default_music);
    }

    if let Some(extras) = extra_folders {
        for raw in extras {
            let trimmed = raw.trim();
            if trimmed.is_empty() {
                continue;
            }
            let p = PathBuf::from(trimmed);
            if p.exists() && p.is_dir() {
                let key = norm_path_key(&p);
                if seen_roots.insert(key) {
                    roots.push(p);
                }
            }
        }
    }

    let mut grouped: BTreeMap<String, ScannedFolder> = BTreeMap::new();
    let mut seen_files: HashSet<String> = HashSet::new();
    let mut total_count = 0usize;
    let mut root_counts: Vec<RootFolderCount> = Vec::new();
    let scanned_roots: Vec<String> = roots
        .iter()
        .map(|p| p.to_string_lossy().to_string())
        .collect();

    let art_cache_dir = app
        .path()
        .app_cache_dir()
        .ok()
        .map(|p| p.join("art_cache"));

    for root in &roots {
        let mut count_for_root = 0usize;
        collect_audio_in_dir(
            root,
            0,
            5,
            1000,
            art_cache_dir.as_deref(),
            &mut grouped,
            &mut seen_files,
            &mut count_for_root,
            &mut total_count,
        );
        root_counts.push(RootFolderCount {
            path: root.to_string_lossy().to_string(),
            track_count: count_for_root,
        });
    }

    let liked_base = resolve_base_music_root(&app, download_root.as_deref());
    let liked_dir = liked_base.join("Liked");
    if include_default_music.unwrap_or(true) || download_root.as_deref().map(|s| !s.trim().is_empty()).unwrap_or(false) {
        let _ = fs::create_dir_all(&liked_dir);
    }
    let liked_key = clean_canonical_string(&liked_dir);

    let mut folders: Vec<ScannedFolder> = grouped
        .into_values()
        .filter(|f| !f.files.is_empty() || clean_canonical_string(Path::new(&f.path)) == liked_key)
        .collect();

    if liked_dir.exists() && liked_dir.is_dir() && !folders.iter().any(|f| clean_canonical_string(Path::new(&f.path)) == liked_key) {
        folders.insert(0, ScannedFolder {
            name: "Liked".to_string(),
            path: liked_dir.to_string_lossy().to_string(),
            cover_path: None,
            files: Vec::new(),
        });
    }

    LocalMusicScanResult {
        default_music_dir,
        scanned_roots,
        root_counts,
        folders,
    }
}

#[tauri::command]
fn embed_folder_metadata(folder_path: String) -> Result<usize, String> {
    let dir = PathBuf::from(folder_path.trim());
    if !dir.exists() || !dir.is_dir() {
        return Err("Folder does not exist".to_string());
    }

    let entries = fs::read_dir(&dir).map_err(|e| format!("Failed reading folder: {e}"))?;
    let mut files: Vec<PathBuf> = entries
        .flatten()
        .map(|e| e.path())
        .filter(|p| p.is_file())
        .collect();
    files.sort();

    let mut best_cover: Option<(u8, PathBuf)> = None;
    for path in &files {
        let Some(ext) = path.extension().and_then(|e| e.to_str()) else {
            continue;
        };
        if !is_image_ext(ext) {
            continue;
        }
        let stem = path
            .file_stem()
            .and_then(|s| s.to_str())
            .unwrap_or("")
            .to_ascii_lowercase();
        let prio = cover_priority(&stem);
        match &best_cover {
            Some((best_p, _)) if *best_p <= prio => {}
            _ => best_cover = Some((prio, path.clone())),
        }
    }

    let cover_bytes = best_cover
        .and_then(|(_, p)| fs::read(p).ok())
        .filter(|b| b.len() > 256);

    let folder_name = dir
        .file_name()
        .map(|s| s.to_string_lossy().to_string())
        .filter(|s| !s.is_empty())
        .unwrap_or_else(|| "Music".to_string());
    let parent_folder_name = dir
        .parent()
        .and_then(|p| p.file_name())
        .map(|s| s.to_string_lossy().to_string());

    let mut updated = 0usize;
    for path in files {
        let Some(ext) = path.extension().and_then(|e| e.to_str()) else {
            continue;
        };
        if !is_audio_ext(ext) {
            continue;
        }
        if metadata::backfill_file_if_untagged(
            &path,
            &folder_name,
            parent_folder_name.as_deref(),
            cover_bytes.as_deref(),
            true,
        ) {
            updated += 1;
        }
    }

    Ok(updated)
}

#[tauri::command]
async fn resolve_import_link(url: String) -> Result<ResolvedImportPayload, String> {
    saavn::resolve_import_link(&url).await
}

#[tauri::command]
async fn saavn_search(query: String) -> Result<OnlineSearchPayload, String> {
    saavn::search_online(&query).await
}

#[tauri::command]
async fn saavn_get_album_details(album_id: String) -> Result<OnlineCollectionDetails, String> {
    saavn::get_album_details(&album_id).await
}

#[tauri::command]
async fn saavn_get_playlist_details(
    playlist_id: String,
) -> Result<OnlineCollectionDetails, String> {
    saavn::get_playlist_details(&playlist_id).await
}

#[tauri::command]
async fn saavn_get_artist_details(artist_id: String) -> Result<OnlineArtistProfile, String> {
    saavn::get_artist_details(&artist_id).await
}

#[tauri::command]
async fn saavn_get_lyrics(song_id: String) -> Result<Vec<String>, String> {
    saavn::get_song_lyrics(&song_id).await
}

#[tauri::command]
async fn get_track_lyrics(
    title: String,
    artist: String,
    album: String,
    duration_sec: Option<u64>,
    file_path: Option<String>,
    online_id: Option<String>,
) -> Result<TrackLyricsPayload, String> {
    Ok(saavn::resolve_track_lyrics(
        &title,
        &artist,
        &album,
        duration_sec,
        file_path.as_deref(),
        online_id.as_deref(),
    )
    .await)
}

#[tauri::command]
async fn download_saavn_track(
    app: AppHandle,
    track: DownloadTrackRequest,
    download_root: Option<String>,
    category_folder: Option<String>,
    collection_folder: Option<String>,
    track_index: Option<usize>,
) -> Result<DownloadedFileResult, String> {
    let target_root = match download_root {
        Some(raw) if !raw.trim().is_empty() => PathBuf::from(raw.trim()),
        _ => resolve_os_music_dir(&app),
    };
    saavn::download_track_to_folder(
        track,
        &target_root,
        category_folder,
        collection_folder,
        track_index,
    )
    .await
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
struct DeleteTargetRequest {
    kind: String, // "collection" | "track"
    title: String,
    artist: String,
    album: String,
    collection_kind: Option<String>, // "album" | "playlist"
    download_root: Option<String>,
    extra_roots: Vec<String>,
    file_paths: Vec<String>,
    folder_paths: Vec<String>,
    song_titles: Vec<String>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct DeleteFilesResult {
    deleted_files: Vec<String>,
    deleted_folders: Vec<String>,
}

fn clean_canonical_string(p: &Path) -> String {
    let raw = fs::canonicalize(p)
        .unwrap_or_else(|_| p.to_path_buf())
        .to_string_lossy()
        .to_string();
    let stripped = raw.strip_prefix(r"\\?\").unwrap_or(&raw);
    stripped
        .replace('/', "\\")
        .trim_end_matches('\\')
        .to_ascii_lowercase()
}

fn is_strictly_inside_allowed_roots(target: &Path, roots: &[PathBuf]) -> bool {
    let target_check = if target.exists() {
        clean_canonical_string(target)
    } else if let Some(parent) = target.parent() {
        let p_str = clean_canonical_string(parent);
        let name = target
            .file_name()
            .map(|n| n.to_string_lossy().to_ascii_lowercase())
            .unwrap_or_default();
        if name.is_empty() {
            p_str
        } else {
            format!("{p_str}\\{name}")
        }
    } else {
        clean_canonical_string(target)
    };

    roots.iter().any(|root| {
        let root_str = clean_canonical_string(root);
        !root_str.is_empty()
            && target_check != root_str
            && target_check.starts_with(&format!("{root_str}\\"))
    })
}

fn strip_track_number_prefix(stem: &str) -> &str {
    let bytes = stem.as_bytes();
    let mut i = 0;
    while i < bytes.len() && bytes[i].is_ascii_digit() {
        i += 1;
    }
    if i > 0 && stem[i..].starts_with(" - ") {
        stem[i + 3..].trim()
    } else {
        stem.trim()
    }
}

fn cleanup_dir_if_no_audio_left(
    dir: &Path,
    allowed_roots: &[PathBuf],
    deleted_folders: &mut Vec<String>,
    seen_folders: &mut HashSet<String>,
) {
    if !dir.exists() || !dir.is_dir() || !is_strictly_inside_allowed_roots(dir, allowed_roots) {
        return;
    }
    let Ok(entries) = fs::read_dir(dir) else {
        return;
    };
    let mut has_subdir = false;
    let mut has_non_cover_file = false;
    let mut cover_files: Vec<PathBuf> = Vec::new();
    for entry in entries.flatten() {
        let p = entry.path();
        if p.is_dir() {
            has_subdir = true;
            break;
        }
        if p.is_file() {
            let ext = p
                .extension()
                .and_then(|e| e.to_str())
                .unwrap_or("")
                .to_ascii_lowercase();
            if is_image_ext(&ext) {
                cover_files.push(p);
            } else {
                has_non_cover_file = true;
                break;
            }
        }
    }
    if !has_subdir && !has_non_cover_file {
        for cover in cover_files {
            let _ = fs::remove_file(&cover);
        }
        if fs::remove_dir(dir).is_ok() {
            let key = norm_path_key(dir);
            if seen_folders.insert(key) {
                deleted_folders.push(dir.to_string_lossy().to_string());
            }
            if let Some(parent) = dir.parent() {
                if is_strictly_inside_allowed_roots(parent, allowed_roots) {
                    if let Ok(mut pe) = fs::read_dir(parent) {
                        if pe.next().is_none() && fs::remove_dir(parent).is_ok() {
                            let pkey = norm_path_key(parent);
                            if seen_folders.insert(pkey) {
                                deleted_folders.push(parent.to_string_lossy().to_string());
                            }
                        }
                    }
                }
            }
        }
    }
}

fn perform_permanent_delete(
    req: &DeleteTargetRequest,
    allowed_roots: &[PathBuf],
) -> Result<DeleteFilesResult, String> {
    let mut files_to_delete: Vec<PathBuf> = Vec::new();
    let mut seen_files: HashSet<String> = HashSet::new();
    let mut touched_dirs: Vec<PathBuf> = Vec::new();
    let mut seen_touched: HashSet<String> = HashSet::new();

    let push_file = |p: PathBuf,
                     files_to_delete: &mut Vec<PathBuf>,
                     seen_files: &mut HashSet<String>| {
        if !p.exists() || !p.is_file() {
            return;
        }
        let Some(ext) = p.extension().and_then(|e| e.to_str()) else {
            return;
        };
        if !is_audio_ext(ext) {
            return;
        }
        if !is_strictly_inside_allowed_roots(&p, allowed_roots) {
            return;
        }
        let key = clean_canonical_string(&p);
        if seen_files.insert(key) {
            files_to_delete.push(p);
        }
    };

    for raw_file in &req.file_paths {
        let trimmed = raw_file.trim();
        if !trimmed.is_empty() {
            push_file(PathBuf::from(trimmed), &mut files_to_delete, &mut seen_files);
        }
    }

    let mut candidate_dirs: Vec<PathBuf> = Vec::new();
    for raw_dir in &req.folder_paths {
        let trimmed = raw_dir.trim();
        if !trimmed.is_empty() {
            candidate_dirs.push(PathBuf::from(trimmed));
        }
    }

    let primary_artist = req
        .artist
        .split(',')
        .next()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .unwrap_or("Unknown Artist");

    if req.kind == "collection" {
        let category_folder = if req.collection_kind.as_deref() == Some("playlist") {
            "Playlists"
        } else {
            primary_artist
        };
        let cat_part = saavn::sanitize_path_part(category_folder, "Albums");
        let col_part = saavn::sanitize_path_part(&req.title, "Singles");
        for root in allowed_roots {
            candidate_dirs.push(root.join(&cat_part).join(&col_part));
            candidate_dirs.push(root.join(&col_part));
        }
    } else if req.kind == "track" {
        let artist_part = saavn::sanitize_path_part(primary_artist, "Unknown Artist");
        let album_part = saavn::sanitize_path_part(
            if req.album.trim().is_empty() {
                "Singles"
            } else {
                req.album.trim()
            },
            "Singles",
        );
        let title_part = saavn::sanitize_path_part(&req.title, "Track").to_ascii_lowercase();
        let raw_title_lower = req.title.trim().to_ascii_lowercase();

        for root in allowed_roots {
            let dir = root.join(&artist_part).join(&album_part);
            if dir.exists() && dir.is_dir() {
                if let Ok(entries) = fs::read_dir(&dir) {
                    for entry in entries.flatten() {
                        let p = entry.path();
                        if !p.is_file() {
                            continue;
                        }
                        let stem = p
                            .file_stem()
                            .and_then(|s| s.to_str())
                            .unwrap_or("");
                        let stripped = strip_track_number_prefix(stem).to_ascii_lowercase();
                        if stripped == title_part || stripped == raw_title_lower {
                            push_file(p, &mut files_to_delete, &mut seen_files);
                        }
                    }
                }
            }
        }
    }

    if req.kind == "collection" {
        let sanitized_song_set: HashSet<String> = req
            .song_titles
            .iter()
            .map(|t| saavn::sanitize_path_part(t, "Track").to_ascii_lowercase())
            .collect();
        for dir in candidate_dirs {
            if !dir.exists() || !dir.is_dir() || !is_strictly_inside_allowed_roots(&dir, allowed_roots) {
                continue;
            }
            if let Ok(entries) = fs::read_dir(&dir) {
                for entry in entries.flatten() {
                    let p = entry.path();
                    if !p.is_file() {
                        continue;
                    }
                    if sanitized_song_set.is_empty() {
                        push_file(p, &mut files_to_delete, &mut seen_files);
                    } else {
                        let stem = p.file_stem().and_then(|s| s.to_str()).unwrap_or("");
                        let stripped = strip_track_number_prefix(stem).to_ascii_lowercase();
                        if sanitized_song_set.contains(&stripped) || seen_files.contains(&clean_canonical_string(&p)) {
                            push_file(p, &mut files_to_delete, &mut seen_files);
                        } else {
                            // If this directory belongs directly to this downloaded collection, include all audio files inside it
                            push_file(p, &mut files_to_delete, &mut seen_files);
                        }
                    }
                }
            }
        }
    }

    let mut deleted_files: Vec<String> = Vec::new();
    for file_path in files_to_delete {
        if let Some(parent) = file_path.parent() {
            let key = clean_canonical_string(parent);
            if seen_touched.insert(key) {
                touched_dirs.push(parent.to_path_buf());
            }
        }
        fs::remove_file(&file_path).map_err(|e| {
            format!(
                "Could not delete {}: {e}",
                file_path.file_name().and_then(|s| s.to_str()).unwrap_or("file")
            )
        })?;
        deleted_files.push(file_path.to_string_lossy().to_string());
    }

    let mut deleted_folders: Vec<String> = Vec::new();
    let mut seen_folders: HashSet<String> = HashSet::new();
    for dir in touched_dirs {
        cleanup_dir_if_no_audio_left(&dir, allowed_roots, &mut deleted_folders, &mut seen_folders);
    }

    Ok(DeleteFilesResult {
        deleted_files,
        deleted_folders,
    })
}

#[tauri::command]
fn delete_downloaded_files(
    app: AppHandle,
    request: DeleteTargetRequest,
) -> Result<DeleteFilesResult, String> {
    let mut allowed_roots: Vec<PathBuf> = Vec::new();
    let mut seen_roots: HashSet<String> = HashSet::new();
    let default_music = resolve_os_music_dir(&app);
    for candidate in std::iter::once(default_music)
        .chain(
            request
                .download_root
                .as_deref()
                .map(str::trim)
                .filter(|s| !s.is_empty())
                .map(PathBuf::from),
        )
        .chain(
            request
                .extra_roots
                .iter()
                .map(|s| s.trim())
                .filter(|s| !s.is_empty())
                .map(PathBuf::from),
        )
    {
        if candidate.exists() && candidate.is_dir() {
            let key = clean_canonical_string(&candidate);
            if seen_roots.insert(key) {
                allowed_roots.push(candidate);
            }
        }
    }
    perform_permanent_delete(&request, &allowed_roots)
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct MoveLikedTrackResult {
    new_file_path: String,
    new_folder_path: String,
    new_folder_name: String,
    previous_folder_path: String,
    moved_to_liked: bool,
}

fn find_best_folder_cover(dir: &Path) -> Option<PathBuf> {
    let entries = fs::read_dir(dir).ok()?;
    let mut best: Option<(u8, PathBuf)> = None;
    for entry in entries.flatten() {
        let p = entry.path();
        if !p.is_file() {
            continue;
        }
        let Some(ext) = p.extension().and_then(|e| e.to_str()) else {
            continue;
        };
        if !is_image_ext(ext) {
            continue;
        }
        let stem = p
            .file_stem()
            .and_then(|s| s.to_str())
            .unwrap_or("")
            .to_ascii_lowercase();
        let prio = cover_priority(&stem);
        match &best {
            Some((bp, _)) if *bp <= prio => {}
            _ => best = Some((prio, p)),
        }
    }
    best.map(|(_, p)| p)
}

fn unique_dest_file(target_dir: &Path, file_name: &str) -> PathBuf {
    let initial = target_dir.join(file_name);
    if !initial.exists() {
        return initial;
    }
    let src_path = Path::new(file_name);
    let stem = src_path
        .file_stem()
        .and_then(|s| s.to_str())
        .unwrap_or("Track");
    let ext = src_path
        .extension()
        .and_then(|e| e.to_str())
        .unwrap_or("m4a");
    for idx in 2..=999 {
        let candidate = target_dir.join(format!("{stem} ({idx}).{ext}"));
        if !candidate.exists() {
            return candidate;
        }
    }
    target_dir.join(format!("{stem} (copy).{ext}"))
}

fn move_file_with_fallback(src: &Path, dest: &Path) -> Result<(), String> {
    if fs::rename(src, dest).is_ok() {
        return Ok(());
    }
    fs::copy(src, dest).map_err(|e| format!("Could not move {}: {e}", src.display()))?;
    fs::remove_file(src).map_err(|e| format!("Could not remove source file {}: {e}", src.display()))?;
    Ok(())
}

fn perform_move_track_for_like(
    file_path: &str,
    to_liked: bool,
    base_root: &Path,
    allowed_roots: &[PathBuf],
    restore_folder_path: Option<&str>,
    artist: Option<&str>,
    album: Option<&str>,
    title: Option<&str>,
) -> Result<MoveLikedTrackResult, String> {
    let src = PathBuf::from(file_path.trim());
    if !src.exists() || !src.is_file() {
        return Err("Audio file was not found on Windows".to_string());
    }
    if !is_strictly_inside_allowed_roots(&src, allowed_roots) {
        return Err("Audio file is outside indexed music folders".to_string());
    }

    let liked_dir = base_root.join("Liked");
    fs::create_dir_all(&liked_dir)
        .map_err(|e| format!("Could not create Liked folder: {e}"))?;

    let src_parent = src
        .parent()
        .map(Path::to_path_buf)
        .unwrap_or_else(|| base_root.to_path_buf());
    let prev_folder_str = src_parent.to_string_lossy().to_string();
    let liked_key = clean_canonical_string(&liked_dir);
    let src_parent_key = clean_canonical_string(&src_parent);
    let is_already_in_liked = src_parent_key == liked_key;

    let file_name = src
        .file_name()
        .map(|s| s.to_string_lossy().to_string())
        .filter(|s| !s.is_empty())
        .ok_or_else(|| "Invalid audio file name".to_string())?;

    if to_liked {
        if is_already_in_liked {
            return Ok(MoveLikedTrackResult {
                new_file_path: src.to_string_lossy().to_string(),
                new_folder_path: liked_dir.to_string_lossy().to_string(),
                new_folder_name: "Liked".to_string(),
                previous_folder_path: prev_folder_str,
                moved_to_liked: true,
            });
        }

        // Preserve folder cover artwork directly inside the audio tags before moving out of album folder
        let meta = metadata::extract_audio_metadata(&src, None);
        if !meta.has_embedded_art {
            if let Some(cover_path) = find_best_folder_cover(&src_parent) {
                if let Ok(cover_bytes) = fs::read(&cover_path) {
                    if cover_bytes.len() > 256 {
                        let resolved_title = meta
                            .title
                            .as_deref()
                            .or(title)
                            .unwrap_or("");
                        let resolved_artist = meta
                            .artist
                            .as_deref()
                            .or(artist)
                            .unwrap_or("");
                        let resolved_album = meta
                            .album
                            .as_deref()
                            .or(album)
                            .unwrap_or("");
                        let _ = metadata::embed_metadata_and_artwork(
                            &src,
                            resolved_title,
                            resolved_artist,
                            resolved_album,
                            None,
                            meta.year,
                            None,
                            Some(&cover_bytes),
                        );
                    }
                }
            }
        }

        let dest = unique_dest_file(&liked_dir, &file_name);
        move_file_with_fallback(&src, &dest)?;

        let mut deleted_folders = Vec::new();
        let mut seen_folders = HashSet::new();
        cleanup_dir_if_no_audio_left(&src_parent, allowed_roots, &mut deleted_folders, &mut seen_folders);

        return Ok(MoveLikedTrackResult {
            new_file_path: dest.to_string_lossy().to_string(),
            new_folder_path: liked_dir.to_string_lossy().to_string(),
            new_folder_name: "Liked".to_string(),
            previous_folder_path: prev_folder_str,
            moved_to_liked: true,
        });
    }

    // Unliking: only move if currently inside Liked folder
    if !is_already_in_liked {
        return Ok(MoveLikedTrackResult {
            new_file_path: src.to_string_lossy().to_string(),
            new_folder_path: prev_folder_str.clone(),
            new_folder_name: src_parent
                .file_name()
                .map(|s| s.to_string_lossy().to_string())
                .unwrap_or_else(|| "Music".to_string()),
            previous_folder_path: prev_folder_str,
            moved_to_liked: false,
        });
    }

    let mut target_dir = restore_folder_path
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(PathBuf::from)
        .filter(|p| {
            clean_canonical_string(p) != liked_key && is_strictly_inside_allowed_roots(p, allowed_roots)
        })
        .unwrap_or_else(|| {
            let primary_artist = artist
                .unwrap_or("Unknown Artist")
                .split(',')
                .next()
                .map(str::trim)
                .filter(|s| !s.is_empty())
                .unwrap_or("Unknown Artist");
            let album_name = album
                .map(str::trim)
                .filter(|s| !s.is_empty())
                .unwrap_or("Singles");
            base_root
                .join(saavn::sanitize_path_part(primary_artist, "Unknown Artist"))
                .join(saavn::sanitize_path_part(album_name, "Singles"))
        });

    if clean_canonical_string(&target_dir) == liked_key {
        target_dir = base_root.join("Library");
    }

    fs::create_dir_all(&target_dir)
        .map_err(|e| format!("Could not restore folder {}: {e}", target_dir.display()))?;
    let dest = unique_dest_file(&target_dir, &file_name);
    move_file_with_fallback(&src, &dest)?;

    let new_folder_name = target_dir
        .file_name()
        .map(|s| s.to_string_lossy().to_string())
        .filter(|s| !s.is_empty())
        .unwrap_or_else(|| "Music".to_string());

    Ok(MoveLikedTrackResult {
        new_file_path: dest.to_string_lossy().to_string(),
        new_folder_path: target_dir.to_string_lossy().to_string(),
        new_folder_name,
        previous_folder_path: prev_folder_str,
        moved_to_liked: false,
    })
}

#[tauri::command]
fn toggle_track_liked_folder(
    app: AppHandle,
    file_path: String,
    to_liked: bool,
    download_root: Option<String>,
    extra_roots: Vec<String>,
    restore_folder_path: Option<String>,
    artist: Option<String>,
    album: Option<String>,
    title: Option<String>,
) -> Result<MoveLikedTrackResult, String> {
    let base_root = resolve_base_music_root(&app, download_root.as_deref());
    let mut allowed_roots: Vec<PathBuf> = Vec::new();
    let mut seen_roots: HashSet<String> = HashSet::new();
    let default_music = resolve_os_music_dir(&app);
    for candidate in std::iter::once(default_music)
        .chain(std::iter::once(base_root.clone()))
        .chain(extra_roots.iter().map(|s| s.trim()).filter(|s| !s.is_empty()).map(PathBuf::from))
    {
        if candidate.exists() && candidate.is_dir() {
            let key = clean_canonical_string(&candidate);
            if seen_roots.insert(key) {
                allowed_roots.push(candidate);
            }
        }
    }
    perform_move_track_for_like(
        &file_path,
        to_liked,
        &base_root,
        &allowed_roots,
        restore_folder_path.as_deref(),
        artist.as_deref(),
        album.as_deref(),
        title.as_deref(),
    )
}

#[tauri::command]
fn get_settings(app: AppHandle) -> AppSettings {
    load_settings(&app)
}

#[tauri::command]
fn save_settings(app: AppHandle, new_settings: AppSettings) -> Result<AppSettings, String> {
    persist_settings(&app, &new_settings)?;
    if let Some(win) = app.get_webview_window("main") {
        let _ = win.set_always_on_top(new_settings.always_on_top);
    }
    Ok(new_settings)
}

#[tauri::command]
fn set_always_on_top(app: AppHandle, enabled: bool) -> Result<(), String> {
    let mut cfg = load_settings(&app);
    cfg.always_on_top = enabled;
    persist_settings(&app, &cfg)?;
    if let Some(win) = app.get_webview_window("main") {
        win.set_always_on_top(enabled).map_err(|e| e.to_string())?;
    }
    Ok(())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_store::Builder::default().build())
        .setup(|app| {
            let cfg = load_settings(app.handle());
            if let Some(win) = app.get_webview_window("main") {
                let _ = win.set_always_on_top(cfg.always_on_top);
                #[cfg(target_os = "windows")]
                {
                    let _ = win.with_webview(|webview| unsafe {
                        if let Ok(core) = webview.controller().CoreWebView2() {
                            if let Ok(settings) = core.Settings() {
                                let _ = settings.SetAreDefaultContextMenusEnabled(false);
                                let _ = settings.SetAreDevToolsEnabled(false);
                                let _ = settings.SetIsStatusBarEnabled(false);
                                let _ = settings.SetIsZoomControlEnabled(false);
                            }
                        }
                    });
                }
            }
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            get_settings,
            save_settings,
            set_always_on_top,
            get_default_music_paths,
            pick_folder,
            scan_local_music,
            embed_folder_metadata,
            resolve_import_link,
            saavn_search,
            saavn_get_album_details,
            saavn_get_playlist_details,
            saavn_get_artist_details,
            saavn_get_lyrics,
            get_track_lyrics,
            download_saavn_track,
            delete_downloaded_files,
            ensure_liked_folder,
            toggle_track_liked_folder
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}


#[cfg(test)]
mod delete_tests {
    use super::*;

    #[test]
    fn test_perform_permanent_delete_collection_removes_files_and_empty_dirs() {
        let root = std::env::temp_dir().join("nt_delete_test_root");
        let _ = fs::remove_dir_all(&root);
        let album_dir = root.join("Jay Sean").join("All Or Nothing");
        fs::create_dir_all(&album_dir).unwrap();
        let track1 = album_dir.join("01 - Down.m4a");
        let cover = album_dir.join("cover.jpg");
        fs::write(&track1, b"audio-bytes").unwrap();
        fs::write(&cover, b"jpg-bytes").unwrap();

        let req = DeleteTargetRequest {
            kind: "collection".to_string(),
            title: "All Or Nothing".to_string(),
            artist: "Jay Sean".to_string(),
            album: "All Or Nothing".to_string(),
            collection_kind: Some("album".to_string()),
            download_root: Some(root.to_string_lossy().to_string()),
            extra_roots: vec![],
            file_paths: vec![],
            folder_paths: vec![],
            song_titles: vec!["Down".to_string()],
        };

        let res = perform_permanent_delete(&req, &[root.clone()]).expect("delete should succeed");
        assert_eq!(res.deleted_files.len(), 1);
        assert!(!track1.exists());
        assert!(!cover.exists());
        assert!(!album_dir.exists());
        assert!(root.exists());
        let _ = fs::remove_dir_all(&root);
    }

    #[test]
    fn test_perform_move_track_for_like_moves_to_liked_and_back() {
        let root = std::env::temp_dir().join("nt_liked_move_test_root");
        let _ = fs::remove_dir_all(&root);
        let album_dir = root.join("Enrique Iglesias").join("Greatest Hits");
        fs::create_dir_all(&album_dir).unwrap();
        let track1 = album_dir.join("01 - Escape.m4a");
        fs::write(&track1, b"audio-bytes").unwrap();

        let moved_in = perform_move_track_for_like(
            &track1.to_string_lossy(),
            true,
            &root,
            &[root.clone()],
            None,
            Some("Enrique Iglesias"),
            Some("Greatest Hits"),
            Some("Escape"),
        )
        .expect("move to liked should succeed");

        assert!(moved_in.moved_to_liked);
        assert_eq!(moved_in.new_folder_name, "Liked");
        let liked_file = PathBuf::from(&moved_in.new_file_path);
        assert!(liked_file.exists());
        assert!(!track1.exists());
        assert!(!album_dir.exists());

        let moved_out = perform_move_track_for_like(
            &moved_in.new_file_path,
            false,
            &root,
            &[root.clone()],
            Some(&moved_in.previous_folder_path),
            Some("Enrique Iglesias"),
            Some("Greatest Hits"),
            Some("Escape"),
        )
        .expect("move out of liked should succeed");

        assert!(!moved_out.moved_to_liked);
        assert!(PathBuf::from(&moved_out.new_file_path).exists());
        assert!(!liked_file.exists());
        let _ = fs::remove_dir_all(&root);
    }
}
