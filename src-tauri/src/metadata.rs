use lofty::config::WriteOptions;
use lofty::file::{AudioFile, TaggedFileExt};
use lofty::picture::{MimeType, Picture, PictureType};
use lofty::probe::Probe;
use lofty::tag::{Accessor, ItemKey, Tag};
use std::fs;
use std::path::Path;

#[derive(Debug, Default, Clone)]
pub struct AudioMetadataInfo {
    pub title: Option<String>,
    pub artist: Option<String>,
    pub album: Option<String>,
    pub year: Option<u32>,
    pub duration_sec: Option<u64>,
    pub artwork_path: Option<String>,
    pub has_embedded_art: bool,
    pub has_title_tag: bool,
}

pub fn detect_image_mime(bytes: &[u8]) -> (MimeType, &'static str) {
    if bytes.len() >= 4 && bytes[..4] == [0x89, 0x50, 0x4E, 0x47] {
        (MimeType::Png, "png")
    } else if bytes.len() >= 12 && &bytes[..4] == b"RIFF" && &bytes[8..12] == b"WEBP" {
        (MimeType::Unknown("image/webp".to_string()), "webp")
    } else {
        (MimeType::Jpeg, "jpg")
    }
}

fn fnv1a_64(data: &[u8]) -> u64 {
    let mut hash: u64 = 0xcbf29ce484222325;
    for &b in data {
        hash ^= b as u64;
        hash = hash.wrapping_mul(0x100000001b3);
    }
    hash
}

pub fn clean_title_from_filename(stem: &str) -> (Option<u32>, String) {
    let trimmed = stem.trim();
    if let Some((prefix, rest)) = trimmed.split_once(" - ") {
        let digits = prefix.trim();
        if !digits.is_empty() && digits.len() <= 3 && digits.chars().all(|c| c.is_ascii_digit()) {
            if let Ok(num) = digits.parse::<u32>() {
                let clean = rest.trim();
                if !clean.is_empty() {
                    return (Some(num), clean.to_string());
                }
            }
        }
    }
    if let Some((prefix, rest)) = trimmed.split_once(". ") {
        let digits = prefix.trim();
        if !digits.is_empty() && digits.len() <= 3 && digits.chars().all(|c| c.is_ascii_digit()) {
            if let Ok(num) = digits.parse::<u32>() {
                let clean = rest.trim();
                if !clean.is_empty() {
                    return (Some(num), clean.to_string());
                }
            }
        }
    }
    (None, trimmed.to_string())
}

pub fn extract_embedded_lyrics(path: &Path) -> Option<String> {
    let opened = Probe::open(path).ok()?;
    let probed = opened.guess_file_type().ok()?;
    let tagged_file = probed.read().ok()?;
    for tag in tagged_file.tags() {
        if let Some(raw) = tag.get_string(&ItemKey::Lyrics) {
            let trimmed = raw.trim();
            if !trimmed.is_empty() {
                return Some(trimmed.to_string());
            }
        }
    }
    None
}

pub fn embed_metadata_and_artwork(
    path: &Path,
    title: &str,
    artist: &str,
    album: &str,
    album_artist: Option<&str>,
    year: Option<u32>,
    track_number: Option<u32>,
    artwork_bytes: Option<&[u8]>,
) -> Result<(), String> {
    let mut tagged_file = Probe::open(path)
        .map_err(|e| format!("Failed opening {} for tagging: {e}", path.display()))?
        .guess_file_type()
        .map_err(|e| format!("Failed detecting audio type for {}: {e}", path.display()))?
        .read()
        .map_err(|e| format!("Failed reading audio container {}: {e}", path.display()))?;

    let tag_type = tagged_file.primary_tag_type();
    if tagged_file.tag(tag_type).is_none() {
        tagged_file.insert_tag(Tag::new(tag_type));
    }

    let tag = tagged_file
        .tag_mut(tag_type)
        .ok_or_else(|| format!("No writable tag available for {}", path.display()))?;

    if !title.trim().is_empty() {
        tag.set_title(title.trim().to_string());
    }
    if !artist.trim().is_empty() {
        tag.set_artist(artist.trim().to_string());
    }
    if !album.trim().is_empty() {
        tag.set_album(album.trim().to_string());
    }
    if let Some(aa) = album_artist.map(str::trim).filter(|s| !s.is_empty()) {
        tag.insert_text(ItemKey::AlbumArtist, aa.to_string());
    }
    if let Some(y) = year.filter(|&y| y > 0) {
        tag.set_year(y);
    }
    if let Some(trk) = track_number.filter(|&t| t > 0) {
        tag.set_track(trk);
    }

    if let Some(img) = artwork_bytes.filter(|b| b.len() > 256) {
        let (mime, _) = detect_image_mime(img);
        tag.remove_picture_type(PictureType::CoverFront);
        tag.push_picture(Picture::new_unchecked(
            PictureType::CoverFront,
            Some(mime),
            None,
            img.to_vec(),
        ));
    }

    tagged_file
        .save_to_path(path, WriteOptions::default())
        .map_err(|e| format!("Failed writing tags/artwork to {}: {e}", path.display()))?;

    Ok(())
}

pub fn extract_audio_metadata(path: &Path, art_cache_dir: Option<&Path>) -> AudioMetadataInfo {
    let Ok(opened) = Probe::open(path) else {
        return AudioMetadataInfo::default();
    };
    let Ok(probed) = opened.guess_file_type() else {
        return AudioMetadataInfo::default();
    };
    let Ok(tagged_file) = probed.read() else {
        return AudioMetadataInfo::default();
    };

    let dur = tagged_file.properties().duration().as_secs();
    let duration_sec = if dur > 0 { Some(dur) } else { None };

    let tag = tagged_file
        .primary_tag()
        .or_else(|| tagged_file.first_tag());
    let Some(tag) = tag else {
        return AudioMetadataInfo {
            duration_sec,
            ..AudioMetadataInfo::default()
        };
    };

    let title = tag
        .title()
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty());
    let artist = tag
        .artist()
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty());
    let album = tag
        .album()
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty());
    let year = tag.year().filter(|&y| y > 0);

    let pic = tag
        .get_picture_type(PictureType::CoverFront)
        .or_else(|| tag.pictures().first());
    let has_embedded_art = pic.is_some();

    let artwork_path = pic.and_then(|p| {
        let cache_dir = art_cache_dir?;
        let data = p.data();
        if data.len() <= 256 {
            return None;
        }
        let (_, ext) = detect_image_mime(data);
        let hash = fnv1a_64(data);
        if fs::create_dir_all(cache_dir).is_err() {
            return None;
        }
        let dest = cache_dir.join(format!("{hash:016x}.{ext}"));
        if !dest.exists() {
            if fs::write(&dest, data).is_err() {
                return None;
            }
        }
        Some(dest.to_string_lossy().to_string())
    });

    AudioMetadataInfo {
        has_title_tag: title.is_some(),
        title,
        artist,
        album,
        year,
        duration_sec,
        artwork_path,
        has_embedded_art,
    }
}

pub fn backfill_file_if_untagged(
    path: &Path,
    folder_name: &str,
    parent_folder_name: Option<&str>,
    cover_bytes: Option<&[u8]>,
    force_update: bool,
) -> bool {
    let Ok(opened) = Probe::open(path) else {
        return false;
    };
    let Ok(probed) = opened.guess_file_type() else {
        return false;
    };
    let Ok(tagged_file) = probed.read() else {
        return false;
    };

    let tag = tagged_file
        .primary_tag()
        .or_else(|| tagged_file.first_tag());
    let has_art = tag.map(|t| !t.pictures().is_empty()).unwrap_or(false);
    let existing_title = tag
        .and_then(|t| t.title().map(|s| s.trim().to_string()))
        .filter(|s| !s.is_empty());
    let existing_artist = tag
        .and_then(|t| t.artist().map(|s| s.trim().to_string()))
        .filter(|s| !s.is_empty());
    let existing_album = tag
        .and_then(|t| t.album().map(|s| s.trim().to_string()))
        .filter(|s| !s.is_empty());
    let existing_year = tag.and_then(|t| t.year()).filter(|&y| y > 0);
    let existing_track = tag.and_then(|t| t.track()).filter(|&n| n > 0);

    if !force_update {
        // Automatic backfill only runs when folder cover exists AND the file lacks both cover art and title tag
        if cover_bytes.is_none() || has_art || existing_title.is_some() {
            return false;
        }
    } else if has_art
        && existing_title.is_some()
        && existing_artist.is_some()
        && existing_album.is_some()
    {
        return false;
    }

    let stem = path.file_stem().and_then(|s| s.to_str()).unwrap_or("Track");
    let (parsed_trk, parsed_title) = clean_title_from_filename(stem);

    let title = existing_title.unwrap_or(parsed_title);
    let inferred_artist = parent_folder_name
        .map(str::trim)
        .filter(|s| {
            !s.is_empty()
                && !s.eq_ignore_ascii_case("Music")
                && !s.eq_ignore_ascii_case("Playlists")
                && !s.eq_ignore_ascii_case("Downloads")
        })
        .unwrap_or("Unknown Artist");
    let artist = existing_artist.unwrap_or_else(|| inferred_artist.to_string());
    let album = existing_album.unwrap_or_else(|| folder_name.to_string());
    let track_num = existing_track.or(parsed_trk);
    let art_to_embed = if !has_art { cover_bytes } else { None };

    embed_metadata_and_artwork(
        path,
        &title,
        &artist,
        &album,
        Some(artist.split(',').next().unwrap_or(&artist).trim()),
        existing_year,
        track_num,
        art_to_embed,
    )
    .is_ok()
}
