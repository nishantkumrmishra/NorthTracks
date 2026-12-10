use base64::{engine::general_purpose::STANDARD as BASE64, Engine as _};
use cipher::{block_padding::Pkcs7, BlockDecryptMut, KeyInit};
use des::Des;
use reqwest::Client;
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::fs;
use std::path::{Path, PathBuf};

type DesEcbDec = ecb::Decryptor<Des>;

const SAAVN_API: &str = "https://www.jiosaavn.com/api.php";
const DES_KEY: &[u8; 8] = b"38346591";
const USER_AGENT: &str =
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36";

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct OnlineTrack {
    pub id: String,
    pub title: String,
    pub artist: String,
    pub album: String,
    pub album_id: String,
    pub year: u32,
    pub duration_sec: u64,
    pub language: String,
    pub has_320kbps: bool,
    pub has_lyrics: bool,
    pub stream_url: String,
    pub stream_url_160: String,
    pub stream_url_96: String,
    pub artwork_url: String,
    pub credits: String,
    pub is_single: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct OnlineAlbumItem {
    pub id: String,
    pub title: String,
    pub artist: String,
    pub year: u32,
    pub song_count: u32,
    pub language: String,
    pub artwork_url: String,
    pub is_single: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct OnlinePlaylistItem {
    pub id: String,
    pub title: String,
    pub subtitle: String,
    pub song_count: u32,
    pub language: String,
    pub artwork_url: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct OnlineArtistProfile {
    pub id: String,
    pub name: String,
    pub subtitle: String,
    pub follower_count: String,
    pub is_verified: bool,
    pub artwork_url: String,
    pub album_count: usize,
    pub song_count: usize,
    pub top_songs: Vec<OnlineTrack>,
    pub albums: Vec<OnlineAlbumItem>,
    pub playlists: Vec<OnlinePlaylistItem>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct OnlineSearchPayload {
    pub query: String,
    pub resolved_query: String,
    pub resolved_source: Option<String>,
    pub top_artist: Option<OnlineArtistProfile>,
    pub songs: Vec<OnlineTrack>,
    pub albums: Vec<OnlineAlbumItem>,
    pub playlists: Vec<OnlinePlaylistItem>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct OnlineCollectionDetails {
    pub id: String,
    pub kind: String,
    pub title: String,
    pub subtitle: String,
    pub artist: String,
    pub year: u32,
    pub artwork_url: String,
    pub songs: Vec<OnlineTrack>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DownloadTrackRequest {
    pub id: String,
    pub title: String,
    pub artist: String,
    pub album: String,
    pub stream_url: String,
    pub stream_url_160: String,
    pub stream_url_96: String,
    #[serde(default)]
    pub artwork_url: Option<String>,
    #[serde(default)]
    pub year: Option<u32>,
    #[serde(default)]
    pub album_artist: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DownloadedFileResult {
    pub file_path: String,
    pub folder_path: String,
    pub folder_name: String,
    pub file_name: String,
    pub bytes: u64,
    pub quality_label: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ResolvedImportItem {
    pub title: String,
    pub artist: String,
    pub album: String,
    pub duration_sec: u64,
    pub artwork_url: String,
    pub matched_track: Option<OnlineTrack>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ResolvedImportPayload {
    pub url: String,
    pub source_kind: String,
    pub title: String,
    pub folder_name: String,
    pub cover_url: String,
    pub tracks: Vec<ResolvedImportItem>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TrackLyricsLine {
    pub time: f64,
    pub text: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TrackLyricsPayload {
    pub synced: bool,
    pub source: String,
    pub lines: Vec<TrackLyricsLine>,
}

fn build_client() -> Result<Client, String> {
    Client::builder()
        .user_agent(USER_AGENT)
        .timeout(std::time::Duration::from_secs(25))
        .build()
        .map_err(|e| format!("HTTP client error: {e}"))
}

fn clean_html(raw: &str) -> String {
    raw.replace("&quot;", "\"")
        .replace("&amp;", "&")
        .replace("&#039;", "'")
        .replace("&apos;", "'")
        .replace("&lt;", "<")
        .replace("&gt;", ">")
        .replace("  ", " ")
        .trim()
        .to_string()
}

fn str_field(v: &Value, key: &str) -> String {
    v.get(key)
        .and_then(|x| x.as_str())
        .map(clean_html)
        .unwrap_or_default()
}

fn normalize_saavn_image(raw: &str) -> String {
    let trimmed = raw.trim();
    if trimmed.is_empty() {
        return String::new();
    }
    let https = if trimmed.starts_with("http://") {
        trimmed.replacen("http://", "https://", 1)
    } else {
        trimmed.to_string()
    };
    if https.contains("default-") || https.contains("placeholder") {
        return String::new();
    }
    https
        .replace("-50x50.", "-500x500.")
        .replace("_50x50.", "_500x500.")
        .replace("-150x150.", "-500x500.")
        .replace("_150x150.", "_500x500.")
}

fn extract_saavn_image(v: &Value) -> String {
    if let Some(s) = v.get("image").and_then(|x| x.as_str()) {
        let norm = normalize_saavn_image(s);
        if !norm.is_empty() {
            return norm;
        }
    }
    if let Some(arr) = v.get("image").and_then(|x| x.as_array()) {
        for item in arr.iter().rev() {
            if let Some(link) = item.get("link").and_then(|x| x.as_str()) {
                let norm = normalize_saavn_image(link);
                if !norm.is_empty() {
                    return norm;
                }
            }
            if let Some(url) = item.get("url").and_then(|x| x.as_str()) {
                let norm = normalize_saavn_image(url);
                if !norm.is_empty() {
                    return norm;
                }
            }
            if let Some(s) = item.as_str() {
                let norm = normalize_saavn_image(s);
                if !norm.is_empty() {
                    return norm;
                }
            }
        }
    }
    String::new()
}

fn u64_field(v: &Value, key: &str) -> u64 {
    if let Some(n) = v.get(key).and_then(|x| x.as_u64()) {
        return n;
    }
    if let Some(s) = v.get(key).and_then(|x| x.as_str()) {
        return s.trim().parse::<u64>().unwrap_or(0);
    }
    0
}

pub fn decrypt_saavn_media_url(encrypted: &str) -> Option<(String, String, String)> {
    let trimmed = encrypted.trim();
    if trimmed.is_empty() {
        return None;
    }
    let mut buf = BASE64.decode(trimmed).ok()?;
    let decryptor = DesEcbDec::new_from_slice(DES_KEY).ok()?;
    let decrypted = decryptor.decrypt_padded_mut::<Pkcs7>(&mut buf).ok()?;
    let base_url = String::from_utf8(decrypted.to_vec())
        .ok()?
        .trim()
        .to_string();
    if !base_url.starts_with("http") {
        return None;
    }

    let url_320 = base_url
        .replace("_96.mp4", "_320.mp4")
        .replace("_160.mp4", "_320.mp4");
    let url_160 = base_url
        .replace("_96.mp4", "_160.mp4")
        .replace("_320.mp4", "_160.mp4");
    let url_96 = base_url
        .replace("_320.mp4", "_96.mp4")
        .replace("_160.mp4", "_96.mp4");

    Some((url_320, url_160, url_96))
}

fn parse_song_value(v: &Value) -> Option<OnlineTrack> {
    let id = str_field(v, "id");
    let title = str_field(v, "title");
    if id.is_empty() || title.is_empty() {
        return None;
    }

    let more = v.get("more_info").unwrap_or(&Value::Null);
    let enc_url = str_field(more, "encrypted_media_url");
    let (url_320, url_160, url_96) = decrypt_saavn_media_url(&enc_url)?;

    let has_320 = more
        .get("320kbps")
        .and_then(|x| x.as_str())
        .map(|s| s == "true")
        .unwrap_or(true);

    let mut album = str_field(more, "album");
    if album.is_empty() {
        album = str_field(v, "album");
    }
    if album.is_empty() {
        album = title.clone();
    }
    let album_id = str_field(more, "album_id");

    let mut artist = String::new();
    if let Some(primary) = more
        .get("artistMap")
        .and_then(|am| am.get("primary_artists"))
        .and_then(|pa| pa.as_array())
    {
        let names: Vec<String> = primary
            .iter()
            .filter_map(|a| {
                let n = str_field(a, "name");
                if n.is_empty() {
                    None
                } else {
                    Some(n)
                }
            })
            .collect();
        if !names.is_empty() {
            artist = names.join(", ");
        }
    }
    if artist.is_empty() {
        artist = str_field(more, "music");
    }
    if artist.is_empty() {
        let sub = str_field(v, "subtitle");
        artist = sub
            .split(" - ")
            .next()
            .unwrap_or("Unknown Artist")
            .trim()
            .to_string();
    }
    if artist.is_empty() {
        artist = "Unknown Artist".to_string();
    }

    let year = u64_field(v, "year") as u32;
    let duration_sec = u64_field(more, "duration").max(30);
    let language = str_field(v, "language");
    let label = str_field(more, "label");
    let copyright = str_field(more, "copyright_text");
    let has_lyrics = str_field(more, "has_lyrics") == "true";
    let artwork_url = extract_saavn_image(v);

    let credits = if !label.is_empty() && !copyright.is_empty() {
        format!("{label} · {copyright}")
    } else if !label.is_empty() {
        format!("Label: {label}")
    } else {
        artist.clone()
    };

    Some(OnlineTrack {
        id,
        title: title.clone(),
        artist,
        album: album.clone(),
        album_id,
        year: if year > 0 { year } else { 2024 },
        duration_sec,
        language,
        has_320kbps: has_320,
        has_lyrics,
        stream_url: if has_320 {
            url_320.clone()
        } else {
            url_160.clone()
        },
        stream_url_160: url_160,
        stream_url_96: url_96,
        artwork_url,
        credits,
        is_single: album.eq_ignore_ascii_case(&title),
    })
}

fn parse_album_value(v: &Value, force_single: bool) -> Option<OnlineAlbumItem> {
    let id = str_field(v, "id");
    let title = str_field(v, "title");
    if id.is_empty() || title.is_empty() {
        return None;
    }

    let more = v.get("more_info").unwrap_or(&Value::Null);
    let mut artist = str_field(more, "music");
    if artist.is_empty() {
        artist = str_field(v, "music");
    }
    if artist.is_empty() {
        if let Some(primary) = more
            .get("artistMap")
            .and_then(|am| am.get("primary_artists"))
            .and_then(|pa| pa.as_array())
        {
            let names: Vec<String> = primary
                .iter()
                .filter_map(|a| {
                    let n = str_field(a, "name");
                    if n.is_empty() {
                        None
                    } else {
                        Some(n)
                    }
                })
                .collect();
            if !names.is_empty() {
                artist = names.join(", ");
            }
        }
    }
    if artist.is_empty() {
        artist = str_field(v, "subtitle");
    }
    if artist.is_empty() {
        artist = "Various Artists".to_string();
    }

    let mut year = u64_field(v, "year") as u32;
    if year == 0 {
        year = u64_field(more, "year") as u32;
    }
    let mut song_count = u64_field(more, "song_count") as u32;
    if song_count == 0 {
        let pids = str_field(more, "song_pids");
        if !pids.is_empty() {
            song_count = pids.split(',').count() as u32;
        }
    }
    if song_count == 0 {
        song_count = 1;
    }

    let mut language = str_field(more, "language");
    if language.is_empty() {
        language = str_field(v, "language");
    }

    let artwork_url = extract_saavn_image(v);

    Some(OnlineAlbumItem {
        id,
        title,
        artist,
        year: if year > 0 { year } else { 2024 },
        song_count,
        language,
        artwork_url,
        is_single: force_single || song_count == 1,
    })
}

fn parse_playlist_value(v: &Value) -> Option<OnlinePlaylistItem> {
    let id = str_field(v, "id");
    let title = str_field(v, "title");
    if id.is_empty() || title.is_empty() {
        return None;
    }
    let more = v.get("more_info").unwrap_or(&Value::Null);
    let song_count = u64_field(more, "song_count") as u32;
    let subtitle = {
        let s = str_field(v, "subtitle");
        if !s.is_empty() {
            s
        } else if song_count > 0 {
            format!("{song_count} Songs")
        } else {
            str_field(v, "description")
        }
    };
    let mut language = str_field(more, "language");
    if language.is_empty() {
        language = str_field(v, "language");
    }

    let artwork_url = extract_saavn_image(v);

    Some(OnlinePlaylistItem {
        id,
        title,
        subtitle,
        song_count,
        language,
        artwork_url,
    })
}

fn format_compact_count(raw: u64) -> String {
    if raw >= 1_000_000 {
        format!("{:.1}M", raw as f64 / 1_000_000.0)
    } else if raw >= 1_000 {
        format!("{:.1}K", raw as f64 / 1_000.0)
    } else if raw > 0 {
        raw.to_string()
    } else {
        "Verified".to_string()
    }
}

fn clean_external_title(raw: &str) -> String {
    let mut s = raw.to_string();
    for noise in [
        "(Official Video)",
        "(Official Music Video)",
        "[Official Video]",
        "(Official Audio)",
        "[Official Audio]",
        "(Lyrics)",
        "[Lyrics]",
        "(Lyric Video)",
        "(Full Video)",
        "(4K)",
        "| Official Video",
        "- YouTube",
        "| Spotify",
    ] {
        s = s.replace(noise, "");
    }
    s.split('|').next().unwrap_or(&s).trim().to_string()
}

async fn resolve_external_query(client: &Client, input: &str) -> (String, Option<String>) {
    let trimmed = input.trim();
    if trimmed.contains("open.spotify.com/") {
        if let Ok(resp) = client
            .get("https://open.spotify.com/oembed")
            .query(&[("url", trimmed)])
            .send()
            .await
        {
            if let Ok(json) = resp.json::<Value>().await {
                let title = str_field(&json, "title");
                let cleaned = clean_external_title(&title);
                if !cleaned.is_empty() {
                    return (cleaned, Some("Spotify".to_string()));
                }
            }
        }
    } else if trimmed.contains("youtube.com/") || trimmed.contains("youtu.be/") {
        if let Ok(resp) = client
            .get("https://www.youtube.com/oembed")
            .query(&[("url", trimmed), ("format", "json")])
            .send()
            .await
        {
            if let Ok(json) = resp.json::<Value>().await {
                let title = str_field(&json, "title");
                let author = str_field(&json, "author_name")
                    .replace(" - Topic", "")
                    .replace("VEVO", "")
                    .trim()
                    .to_string();
                let cleaned = clean_external_title(&title);
                if !cleaned.is_empty() {
                    let combined = if cleaned.contains('-') || author.is_empty() {
                        cleaned
                    } else {
                        format!("{cleaned} {author}")
                    };
                    return (combined, Some("YouTube".to_string()));
                }
            }
        }
    }
    (trimmed.to_string(), None)
}

pub async fn fetch_artist_profile(
    client: &Client,
    artist_id: &str,
) -> Result<OnlineArtistProfile, String> {
    let json: Value = client
        .get(SAAVN_API)
        .query(&[
            ("__call", "artist.getArtistPageDetails"),
            ("_format", "json"),
            ("_marker", "0"),
            ("api_version", "4"),
            ("ctx", "web6dot0"),
            ("artistId", artist_id),
        ])
        .send()
        .await
        .map_err(|e| format!("Artist lookup failed: {e}"))?
        .json()
        .await
        .map_err(|e| format!("Artist parse error: {e}"))?;

    let id = str_field(&json, "artistId");
    let name = str_field(&json, "name");
    if name.is_empty() {
        return Err("Artist profile not found".to_string());
    }

    let followers_num = u64_field(&json, "follower_count");
    let follower_count = format!("{} followers", format_compact_count(followers_num));
    let is_verified = json
        .get("isVerified")
        .and_then(|x| x.as_bool())
        .unwrap_or(false);

    let top_songs: Vec<OnlineTrack> = json
        .get("topSongs")
        .and_then(|x| x.as_array())
        .map(|arr| arr.iter().filter_map(parse_song_value).collect())
        .unwrap_or_default();

    let mut albums: Vec<OnlineAlbumItem> = json
        .get("topAlbums")
        .and_then(|x| x.as_array())
        .map(|arr| {
            arr.iter()
                .filter_map(|v| parse_album_value(v, false))
                .collect()
        })
        .unwrap_or_default();

    if let Some(singles) = json.get("singles").and_then(|x| x.as_array()) {
        for s in singles {
            if let Some(item) = parse_album_value(s, true) {
                if !albums.iter().any(|a| a.id == item.id) {
                    albums.push(item);
                }
            }
        }
    }

    let mut playlists: Vec<OnlinePlaylistItem> = Vec::new();
    for key in ["dedicated_artist_playlist", "featured_artist_playlist"] {
        if let Some(arr) = json.get(key).and_then(|x| x.as_array()) {
            for p in arr {
                if let Some(item) = parse_playlist_value(p) {
                    if !playlists.iter().any(|x| x.id == item.id) {
                        playlists.push(item);
                    }
                }
            }
        }
    }

    let mut artwork_url = extract_saavn_image(&json);
    if artwork_url.is_empty() {
        artwork_url = top_songs
            .first()
            .map(|s| s.artwork_url.clone())
            .filter(|u| !u.is_empty())
            .or_else(|| albums.first().map(|a| a.artwork_url.clone()))
            .unwrap_or_default();
    }

    Ok(OnlineArtistProfile {
        id: if id.is_empty() {
            artist_id.to_string()
        } else {
            id
        },
        name,
        subtitle: str_field(&json, "subtitle"),
        follower_count,
        is_verified,
        artwork_url,
        album_count: albums.len(),
        song_count: top_songs.len(),
        top_songs,
        albums,
        playlists,
    })
}

fn parse_spotify_url_parts(raw: &str) -> Option<(String, String)> {
    let lower = raw.trim().to_ascii_lowercase();
    let idx = lower.find("open.spotify.com/")?;
    let after = &raw.trim()[idx + "open.spotify.com/".len()..];
    let clean = after.split(['?', '#']).next().unwrap_or("");
    let parts: Vec<&str> = clean.split('/').filter(|s| !s.is_empty()).collect();
    let (kind, id) = if parts.len() >= 3 && parts[0].starts_with("intl-") {
        (parts[1], parts[2])
    } else if parts.len() >= 2 {
        (parts[0], parts[1])
    } else {
        return None;
    };
    let kind_lower = kind.to_ascii_lowercase();
    if matches!(kind_lower.as_str(), "track" | "album" | "playlist") && !id.is_empty() {
        Some((kind_lower, id.to_string()))
    } else {
        None
    }
}

fn extract_query_param(raw: &str, key: &str) -> Option<String> {
    let (_, query) = raw.split_once('?')?;
    let query_no_hash = query.split('#').next().unwrap_or(query);
    for pair in query_no_hash.split('&') {
        if let Some((k, v)) = pair.split_once('=') {
            if k == key && !v.is_empty() {
                return Some(v.to_string());
            }
        }
    }
    None
}

async fn search_best_saavn_match(client: &Client, title: &str, artist: &str) -> Option<OnlineTrack> {
    let primary_artist = artist.split(',').next().unwrap_or("").trim();
    let mut queries = Vec::new();
    if !primary_artist.is_empty() {
        queries.push(format!("{title} {primary_artist}"));
    }
    queries.push(title.to_string());

    for q in queries {
        let trimmed = q.trim();
        if trimmed.is_empty() {
            continue;
        }
        let Ok(resp) = client
            .get(SAAVN_API)
            .query(&[
                ("__call", "search.getResults"),
                ("_format", "json"),
                ("_marker", "0"),
                ("api_version", "4"),
                ("ctx", "web6dot0"),
                ("q", trimmed),
                ("n", "5"),
                ("p", "1"),
            ])
            .send()
            .await
        else {
            continue;
        };
        let Ok(json) = resp.json::<Value>().await else {
            continue;
        };
        let songs: Vec<OnlineTrack> = json
            .get("results")
            .and_then(|x| x.as_array())
            .map(|arr| arr.iter().filter_map(parse_song_value).collect())
            .unwrap_or_default();
        if let Some(first) = songs.into_iter().next() {
            return Some(first);
        }
    }
    None
}

fn extract_next_data_entity(html: &str) -> Option<Value> {
    let marker = html.find("__NEXT_DATA__")?;
    let start = html[marker..].find('>')? + marker + 1;
    let end = html[start..].find("</script>")? + start;
    let data: Value = serde_json::from_str(&html[start..end]).ok()?;
    data.pointer("/props/pageProps/state/data/entity").cloned()
}

fn extract_yt_initial_data(html: &str) -> Option<Value> {
    for needle in ["var ytInitialData = ", r#"window["ytInitialData"] = "#] {
        if let Some(idx) = html.find(needle) {
            let after = &html[idx + needle.len()..];
            if let Some(end) = after.find(";</script>") {
                if let Ok(v) = serde_json::from_str::<Value>(&after[..end]) {
                    return Some(v);
                }
            }
        }
    }
    None
}

fn collect_yt_playlist_videos(v: &Value, out: &mut Vec<(String, String, u64, String)>) {
    if out.len() >= 35 {
        return;
    }
    match v {
        Value::Object(map) => {
            if let Some(pvr) = map.get("playlistVideoRenderer") {
                let title = pvr
                    .pointer("/title/runs/0/text")
                    .and_then(|x| x.as_str())
                    .map(clean_external_title)
                    .unwrap_or_default();
                let artist = pvr
                    .pointer("/shortBylineText/runs/0/text")
                    .and_then(|x| x.as_str())
                    .unwrap_or("")
                    .replace(" - Topic", "")
                    .replace("VEVO", "")
                    .trim()
                    .to_string();
                let dur = pvr
                    .get("lengthSeconds")
                    .and_then(|x| x.as_str())
                    .and_then(|s| s.parse::<u64>().ok())
                    .unwrap_or(180);
                let thumb = pvr
                    .pointer("/thumbnail/thumbnails")
                    .and_then(|x| x.as_array())
                    .and_then(|arr| arr.last())
                    .and_then(|t| t.get("url"))
                    .and_then(|u| u.as_str())
                    .unwrap_or("")
                    .to_string();
                if !title.is_empty() {
                    out.push((title, artist, dur, thumb));
                }
                return;
            }
            for child in map.values() {
                collect_yt_playlist_videos(child, out);
            }
        }
        Value::Array(arr) => {
            for child in arr {
                collect_yt_playlist_videos(child, out);
            }
        }
        _ => {}
    }
}

pub async fn resolve_import_link(raw_url: &str) -> Result<ResolvedImportPayload, String> {
    let trimmed = raw_url.trim();
    if trimmed.is_empty() {
        return Err("Please paste a Spotify or YouTube link.".to_string());
    }
    let client = build_client()?;

    let mut source_kind = "Link".to_string();
    let mut collection_title = String::new();
    let mut cover_url = String::new();
    // (title, artist, album, duration_sec, fallback_artwork)
    let mut seed_items: Vec<(String, String, String, u64, String)> = Vec::new();

    if let Some((kind, id)) = parse_spotify_url_parts(trimmed) {
        source_kind = match kind.as_str() {
            "playlist" => "Spotify Playlist".to_string(),
            "album" => "Spotify Album".to_string(),
            _ => "Spotify Track".to_string(),
        };
        let embed_url = format!("https://open.spotify.com/embed/{kind}/{id}");
        if let Ok(resp) = client.get(&embed_url).send().await {
            if let Ok(html) = resp.text().await {
                if let Some(entity) = extract_next_data_entity(&html) {
                    collection_title = str_field(&entity, "name");
                    if collection_title.is_empty() {
                        collection_title = str_field(&entity, "title");
                    }
                    cover_url = entity
                        .pointer("/visualIdentity/image/0/url")
                        .and_then(|x| x.as_str())
                        .or_else(|| {
                            entity
                                .pointer("/coverArt/sources/0/url")
                                .and_then(|x| x.as_str())
                        })
                        .unwrap_or("")
                        .to_string();

                    if kind == "track" {
                        let artist = entity
                            .get("artists")
                            .and_then(|x| x.as_array())
                            .map(|arr| {
                                arr.iter()
                                    .filter_map(|a| a.get("name").and_then(|n| n.as_str()))
                                    .collect::<Vec<_>>()
                                    .join(", ")
                            })
                            .unwrap_or_default();
                        let dur = entity
                            .get("duration")
                            .and_then(|x| x.as_u64())
                            .map(|ms| (ms / 1000).max(30))
                            .unwrap_or(180);
                        if !collection_title.is_empty() {
                            seed_items.push((
                                collection_title.clone(),
                                artist,
                                collection_title.clone(),
                                dur,
                                cover_url.clone(),
                            ));
                        }
                    } else if let Some(track_list) = entity.get("trackList").and_then(|x| x.as_array()) {
                        let album_label = if kind == "album" {
                            collection_title.clone()
                        } else {
                            String::new()
                        };
                        for item in track_list.iter().take(35) {
                            let t = str_field(item, "title");
                            let a = str_field(item, "subtitle");
                            let dur = item
                                .get("duration")
                                .and_then(|x| x.as_u64())
                                .map(|ms| (ms / 1000).max(30))
                                .unwrap_or(180);
                            if !t.is_empty() {
                                seed_items.push((
                                    t,
                                    a,
                                    album_label.clone(),
                                    dur,
                                    cover_url.clone(),
                                ));
                            }
                        }
                    }
                }
            }
        }

        if seed_items.is_empty() {
            if let Ok(resp) = client
                .get("https://open.spotify.com/oembed")
                .query(&[("url", trimmed)])
                .send()
                .await
            {
                if let Ok(json) = resp.json::<Value>().await {
                    let t = clean_external_title(&str_field(&json, "title"));
                    let thumb = str_field(&json, "thumbnail_url");
                    if !t.is_empty() {
                        if collection_title.is_empty() {
                            collection_title = t.clone();
                        }
                        if cover_url.is_empty() {
                            cover_url = thumb.clone();
                        }
                        seed_items.push((t, String::new(), collection_title.clone(), 180, thumb));
                    }
                }
            }
        }
    } else if trimmed.contains("youtube.com/") || trimmed.contains("youtu.be/") {
        if let Some(list_id) = extract_query_param(trimmed, "list") {
            if !trimmed.contains("watch?v=") || trimmed.contains("/playlist") {
                source_kind = "YouTube Playlist".to_string();
                let pl_url = format!("https://www.youtube.com/playlist?list={list_id}");
                if let Ok(resp) = client.get(&pl_url).send().await {
                    if let Ok(html) = resp.text().await {
                        if let Some(yt_json) = extract_yt_initial_data(&html) {
                            collection_title = yt_json
                                .pointer("/metadata/playlistMetadataRenderer/title")
                                .and_then(|x| x.as_str())
                                .unwrap_or("YouTube Playlist")
                                .to_string();
                            let mut vids = Vec::new();
                            collect_yt_playlist_videos(&yt_json, &mut vids);
                            if let Some(first) = vids.first() {
                                cover_url = first.3.clone();
                            }
                            for (t, a, d, th) in vids {
                                seed_items.push((t, a, collection_title.clone(), d, th));
                            }
                        }
                    }
                }
            }
        }

        if seed_items.is_empty() {
            source_kind = "YouTube Video".to_string();
            if let Ok(resp) = client
                .get("https://www.youtube.com/oembed")
                .query(&[("url", trimmed), ("format", "json")])
                .send()
                .await
            {
                if let Ok(json) = resp.json::<Value>().await {
                    let title = clean_external_title(&str_field(&json, "title"));
                    let author = str_field(&json, "author_name")
                        .replace(" - Topic", "")
                        .replace("VEVO", "")
                        .trim()
                        .to_string();
                    let thumb = str_field(&json, "thumbnail_url");
                    if !title.is_empty() {
                        collection_title = title.clone();
                        cover_url = thumb.clone();
                        seed_items.push((title, author, "Singles".to_string(), 180, thumb));
                    }
                }
            }
        }
    } else {
        let search_res = search_online(trimmed).await?;
        collection_title = search_res.resolved_query.clone();
        cover_url = search_res
            .songs
            .first()
            .map(|s| s.artwork_url.clone())
            .unwrap_or_default();
        let folder_name = sanitize_path_part(&collection_title, "Imported Music");
        let tracks = search_res
            .songs
            .into_iter()
            .take(10)
            .map(|s| ResolvedImportItem {
                title: s.title.clone(),
                artist: s.artist.clone(),
                album: s.album.clone(),
                duration_sec: s.duration_sec,
                artwork_url: s.artwork_url.clone(),
                matched_track: Some(s),
            })
            .collect();
        return Ok(ResolvedImportPayload {
            url: trimmed.to_string(),
            source_kind: "Search".to_string(),
            title: collection_title,
            folder_name,
            cover_url,
            tracks,
        });
    }

    if seed_items.is_empty() {
        return Err("Could not read tracks from that URL. Check the link and try again.".to_string());
    }

    if collection_title.is_empty() {
        collection_title = seed_items[0].0.clone();
    }

    // Match each extracted track against Saavn in bounded parallel chunks
    let mut resolved_tracks: Vec<ResolvedImportItem> = Vec::with_capacity(seed_items.len());
    for chunk in seed_items.chunks(6) {
        let mut handles = Vec::with_capacity(chunk.len());
        for (title, artist, album, dur, fallback_art) in chunk {
            let c = client.clone();
            let t = title.clone();
            let a = artist.clone();
            let al = album.clone();
            let d = *dur;
            let fa = fallback_art.clone();
            handles.push(tokio::spawn(async move {
                let matched = search_best_saavn_match(&c, &t, &a).await;
                let artwork_url = matched
                    .as_ref()
                    .map(|m| m.artwork_url.clone())
                    .filter(|u| !u.is_empty())
                    .unwrap_or(fa);
                let final_album = if !al.is_empty() {
                    al
                } else {
                    matched
                        .as_ref()
                        .map(|m| m.album.clone())
                        .unwrap_or_else(|| "Single".to_string())
                };
                let final_artist = if !a.is_empty() {
                    a
                } else {
                    matched
                        .as_ref()
                        .map(|m| m.artist.clone())
                        .unwrap_or_else(|| "Unknown Artist".to_string())
                };
                let final_dur = matched.as_ref().map(|m| m.duration_sec).unwrap_or(d);
                ResolvedImportItem {
                    title: matched.as_ref().map(|m| m.title.clone()).unwrap_or(t),
                    artist: final_artist,
                    album: final_album,
                    duration_sec: final_dur,
                    artwork_url,
                    matched_track: matched,
                }
            }));
        }
        for handle in handles {
            if let Ok(item) = handle.await {
                resolved_tracks.push(item);
            }
        }
    }

    if cover_url.is_empty() {
        cover_url = resolved_tracks
            .iter()
            .find(|t| !t.artwork_url.is_empty())
            .map(|t| t.artwork_url.clone())
            .unwrap_or_default();
    }

    let folder_name = sanitize_path_part(&collection_title, "Imported Music");

    Ok(ResolvedImportPayload {
        url: trimmed.to_string(),
        source_kind,
        title: collection_title,
        folder_name,
        cover_url,
        tracks: resolved_tracks,
    })
}

pub async fn search_online(query: &str) -> Result<OnlineSearchPayload, String> {
    let client = build_client()?;
    let (resolved_query, resolved_source) = resolve_external_query(&client, query).await;

    let (auto_res, song_res) = tokio::join!(
        client
            .get(SAAVN_API)
            .query(&[
                ("__call", "autocomplete.get"),
                ("_format", "json"),
                ("_marker", "0"),
                ("cc", "in"),
                ("includeMetaTags", "1"),
                ("query", resolved_query.as_str()),
            ])
            .send(),
        client
            .get(SAAVN_API)
            .query(&[
                ("__call", "search.getResults"),
                ("_format", "json"),
                ("_marker", "0"),
                ("api_version", "4"),
                ("ctx", "web6dot0"),
                ("q", resolved_query.as_str()),
                ("n", "18"),
                ("p", "1"),
            ])
            .send()
    );

    let auto_json: Value = match auto_res {
        Ok(r) => r.json().await.unwrap_or(Value::Null),
        Err(_) => Value::Null,
    };

    let song_json: Value = song_res
        .map_err(|e| format!("Search request failed: {e}"))?
        .json()
        .await
        .map_err(|e| format!("Invalid search response: {e}"))?;

    let songs: Vec<OnlineTrack> = song_json
        .get("results")
        .and_then(|x| x.as_array())
        .map(|arr| arr.iter().filter_map(parse_song_value).collect())
        .unwrap_or_default();

    let albums: Vec<OnlineAlbumItem> = auto_json
        .get("albums")
        .and_then(|a| a.get("data"))
        .and_then(|d| d.as_array())
        .map(|arr| {
            arr.iter()
                .filter_map(|v| parse_album_value(v, false))
                .collect()
        })
        .unwrap_or_default();

    let playlists: Vec<OnlinePlaylistItem> = auto_json
        .get("playlists")
        .and_then(|p| p.get("data"))
        .and_then(|d| d.as_array())
        .map(|arr| arr.iter().filter_map(parse_playlist_value).collect())
        .unwrap_or_default();

    // Find top matching artist ID from autocomplete topquery or artists, or first song's artistMap
    let mut artist_id: Option<String> = None;
    let mut autocomplete_artist_image: Option<String> = None;
    if let Some(top_arr) = auto_json
        .get("topquery")
        .and_then(|t| t.get("data"))
        .and_then(|d| d.as_array())
    {
        for item in top_arr {
            if str_field(item, "type") == "artist" {
                let id = str_field(item, "id");
                if !id.is_empty() {
                    artist_id = Some(id);
                    let img = extract_saavn_image(item);
                    if !img.is_empty() {
                        autocomplete_artist_image = Some(img);
                    }
                    break;
                }
            }
        }
    }
    if artist_id.is_none() {
        if let Some(art_arr) = auto_json
            .get("artists")
            .and_then(|a| a.get("data"))
            .and_then(|d| d.as_array())
        {
            for item in art_arr {
                let id = str_field(item, "id");
                if !id.is_empty() {
                    artist_id = Some(id);
                    let img = extract_saavn_image(item);
                    if !img.is_empty() {
                        autocomplete_artist_image = Some(img);
                    }
                    break;
                }
            }
        }
    }
    if artist_id.is_none() {
        if let Some(first_song) = song_json
            .get("results")
            .and_then(|x| x.as_array())
            .and_then(|a| a.first())
        {
            if let Some(pa) = first_song
                .get("more_info")
                .and_then(|m| m.get("artistMap"))
                .and_then(|am| am.get("primary_artists"))
                .and_then(|arr| arr.as_array())
                .and_then(|arr| arr.first())
            {
                let id = str_field(pa, "id");
                if !id.is_empty() {
                    artist_id = Some(id);
                    let img = extract_saavn_image(pa);
                    if !img.is_empty() {
                        autocomplete_artist_image = Some(img);
                    }
                }
            }
        }
    }

    let top_artist = if let Some(aid) = artist_id {
        fetch_artist_profile(&client, &aid).await.ok().map(|mut p| {
            if p.artwork_url.is_empty() {
                if let Some(img) = autocomplete_artist_image {
                    p.artwork_url = img;
                }
            }
            p
        })
    } else {
        None
    };

    Ok(OnlineSearchPayload {
        query: query.to_string(),
        resolved_query,
        resolved_source,
        top_artist,
        songs,
        albums,
        playlists,
    })
}

pub async fn get_album_details(album_id: &str) -> Result<OnlineCollectionDetails, String> {
    let client = build_client()?;
    let json: Value = client
        .get(SAAVN_API)
        .query(&[
            ("__call", "content.getAlbumDetails"),
            ("_format", "json"),
            ("_marker", "0"),
            ("api_version", "4"),
            ("ctx", "web6dot0"),
            ("albumid", album_id),
        ])
        .send()
        .await
        .map_err(|e| format!("Album request failed: {e}"))?
        .json()
        .await
        .map_err(|e| format!("Invalid album JSON: {e}"))?;

    let title = str_field(&json, "title");
    let songs: Vec<OnlineTrack> = json
        .get("list")
        .and_then(|x| x.as_array())
        .map(|arr| arr.iter().filter_map(parse_song_value).collect())
        .unwrap_or_default();

    let year = u64_field(&json, "year") as u32;
    let artist = songs
        .first()
        .map(|s| s.artist.clone())
        .unwrap_or_else(|| str_field(&json, "subtitle"));
    let mut artwork_url = extract_saavn_image(&json);
    if artwork_url.is_empty() {
        artwork_url = songs
            .first()
            .map(|s| s.artwork_url.clone())
            .unwrap_or_default();
    }

    Ok(OnlineCollectionDetails {
        id: album_id.to_string(),
        kind: "album".to_string(),
        title: if title.is_empty() {
            "Album".to_string()
        } else {
            title
        },
        subtitle: format!(
            "{} · {} songs",
            if year > 0 {
                year.to_string()
            } else {
                "Album".to_string()
            },
            songs.len()
        ),
        artist,
        year,
        artwork_url,
        songs,
    })
}

pub async fn get_playlist_details(playlist_id: &str) -> Result<OnlineCollectionDetails, String> {
    let client = build_client()?;
    let json: Value = client
        .get(SAAVN_API)
        .query(&[
            ("__call", "playlist.getDetails"),
            ("_format", "json"),
            ("_marker", "0"),
            ("api_version", "4"),
            ("ctx", "web6dot0"),
            ("listid", playlist_id),
        ])
        .send()
        .await
        .map_err(|e| format!("Playlist request failed: {e}"))?
        .json()
        .await
        .map_err(|e| format!("Invalid playlist JSON: {e}"))?;

    let title = str_field(&json, "title");
    let songs: Vec<OnlineTrack> = json
        .get("list")
        .and_then(|x| x.as_array())
        .map(|arr| arr.iter().filter_map(parse_song_value).collect())
        .unwrap_or_default();

    let mut artwork_url = extract_saavn_image(&json);
    if artwork_url.is_empty() {
        artwork_url = songs
            .first()
            .map(|s| s.artwork_url.clone())
            .unwrap_or_default();
    }

    Ok(OnlineCollectionDetails {
        id: playlist_id.to_string(),
        kind: "playlist".to_string(),
        title: if title.is_empty() {
            "Playlist".to_string()
        } else {
            title
        },
        subtitle: format!("Saavn Playlist · {} songs", songs.len()),
        artist: str_field(&json, "subtitle"),
        year: 2025,
        artwork_url,
        songs,
    })
}

pub async fn get_artist_details(artist_id: &str) -> Result<OnlineArtistProfile, String> {
    let client = build_client()?;
    fetch_artist_profile(&client, artist_id).await
}

pub async fn get_song_lyrics(song_id: &str) -> Result<Vec<String>, String> {
    let client = build_client()?;
    let json: Value = client
        .get(SAAVN_API)
        .query(&[
            ("__call", "lyrics.getLyrics"),
            ("_format", "json"),
            ("_marker", "0"),
            ("api_version", "4"),
            ("ctx", "web6dot0"),
            ("lyrics_id", song_id),
        ])
        .send()
        .await
        .map_err(|e| format!("Lyrics request failed: {e}"))?
        .json()
        .await
        .map_err(|e| format!("Invalid lyrics JSON: {e}"))?;

    let raw = json
        .get("lyrics")
        .and_then(|x| x.as_str())
        .unwrap_or_default();

    let lines: Vec<String> = raw
        .replace("<br>", "\n")
        .replace("<br/>", "\n")
        .lines()
        .map(clean_html)
        .filter(|l| !l.is_empty())
        .collect();

    Ok(lines)
}

fn norm_lyric_match(raw: &str) -> String {
    raw.to_ascii_lowercase()
        .chars()
        .map(|c| if c.is_ascii_alphanumeric() { c } else { ' ' })
        .collect::<String>()
        .split_whitespace()
        .collect::<Vec<_>>()
        .join(" ")
}

pub fn clean_title_for_lyrics(raw: &str) -> String {
    let mut out = String::with_capacity(raw.len());
    let mut paren_depth = 0usize;
    let mut bracket_depth = 0usize;
    for ch in raw.chars() {
        match ch {
            '(' => paren_depth += 1,
            ')' => {
                if paren_depth > 0 {
                    paren_depth -= 1;
                }
            }
            '[' => bracket_depth += 1,
            ']' => {
                if bracket_depth > 0 {
                    bracket_depth -= 1;
                }
            }
            _ if paren_depth == 0 && bracket_depth == 0 => out.push(ch),
            _ => {}
        }
    }
    let trimmed = out
        .split(" - ")
        .next()
        .unwrap_or(&out)
        .split_whitespace()
        .collect::<Vec<_>>()
        .join(" ");
    if trimmed.is_empty() {
        raw.trim().to_string()
    } else {
        trimmed
    }
}

fn parse_lrc_timestamp(tag: &str) -> Option<f64> {
    let (m_str, s_raw) = tag.trim().split_once(':')?;
    if m_str.is_empty() || !m_str.chars().all(|c| c.is_ascii_digit()) {
        return None;
    }
    let mins: f64 = m_str.parse().ok()?;
    let s_normalized = s_raw.replacen(':', ".", 1);
    let secs: f64 = s_normalized.parse().ok()?;
    if !secs.is_finite() || secs < 0.0 || secs >= 60.0 {
        return None;
    }
    Some(mins * 60.0 + secs)
}

pub fn parse_lrc_text(raw: &str) -> Vec<TrackLyricsLine> {
    let mut lines: Vec<TrackLyricsLine> = Vec::new();
    let mut offset_sec: f64 = 0.0;

    for raw_line in raw.lines() {
        let mut rest = raw_line.trim();
        if rest.is_empty() {
            continue;
        }
        let mut timestamps: Vec<f64> = Vec::new();
        let mut is_metadata_tag = false;
        while rest.starts_with('[') {
            let Some(close_idx) = rest.find(']') else {
                break;
            };
            let tag = &rest[1..close_idx];
            if let Some(ts) = parse_lrc_timestamp(tag) {
                timestamps.push(ts);
            } else if let Some(off_val) = tag
                .strip_prefix("offset:")
                .or_else(|| tag.strip_prefix("OFFSET:"))
            {
                if let Ok(ms) = off_val.trim().parse::<f64>() {
                    offset_sec = ms / 1000.0;
                }
                is_metadata_tag = true;
            } else if matches!(
                tag.split(':').next().unwrap_or("").to_ascii_lowercase().as_str(),
                "ar" | "ti" | "al" | "au" | "by" | "length" | "re" | "ve" | "tool"
            ) {
                is_metadata_tag = true;
            } else {
                break;
            }
            rest = rest[close_idx + 1..].trim_start();
        }
        if is_metadata_tag && timestamps.is_empty() {
            continue;
        }
        let text = rest.trim();
        if !timestamps.is_empty() && !text.is_empty() {
            for ts in timestamps {
                let adj = ((ts - offset_sec).max(0.0) * 100.0).round() / 100.0;
                lines.push(TrackLyricsLine {
                    time: adj,
                    text: text.to_string(),
                });
            }
        }
    }

    lines.sort_by(|a, b| a.time.partial_cmp(&b.time).unwrap_or(std::cmp::Ordering::Equal));
    lines
}

fn plain_lines_payload(raw: &str, source: &str) -> Option<TrackLyricsPayload> {
    let parsed_lrc = parse_lrc_text(raw);
    if !parsed_lrc.is_empty() {
        return Some(TrackLyricsPayload {
            synced: true,
            source: source.to_string(),
            lines: parsed_lrc,
        });
    }
    let lines: Vec<TrackLyricsLine> = raw
        .replace("<br>", "
")
        .replace("<br/>", "
")
        .replace("<br />", "
")
        .lines()
        .map(clean_html)
        .filter(|l| !l.is_empty())
        .map(|text| TrackLyricsLine { time: 0.0, text })
        .collect();
    if lines.is_empty() {
        None
    } else {
        Some(TrackLyricsPayload {
            synced: false,
            source: source.to_string(),
            lines,
        })
    }
}

fn lrclib_entry_to_payload(entry: &Value) -> Option<TrackLyricsPayload> {
    if let Some(synced_raw) = entry
        .get("syncedLyrics")
        .and_then(|v| v.as_str())
        .filter(|s| !s.trim().is_empty())
    {
        let parsed = parse_lrc_text(synced_raw);
        if !parsed.is_empty() {
            return Some(TrackLyricsPayload {
                synced: true,
                source: "LRCLIB".to_string(),
                lines: parsed,
            });
        }
    }
    if let Some(plain_raw) = entry
        .get("plainLyrics")
        .and_then(|v| v.as_str())
        .filter(|s| !s.trim().is_empty())
    {
        return plain_lines_payload(plain_raw, "LRCLIB");
    }
    None
}

fn score_lrclib_candidate(
    entry: &Value,
    target_title_norm: &str,
    target_artist_norm: &str,
    duration_sec: Option<u64>,
) -> i32 {
    let has_synced = entry
        .get("syncedLyrics")
        .and_then(|v| v.as_str())
        .map(|s| !s.trim().is_empty())
        .unwrap_or(false);
    let has_plain = entry
        .get("plainLyrics")
        .and_then(|v| v.as_str())
        .map(|s| !s.trim().is_empty())
        .unwrap_or(false);
    if !has_synced && !has_plain {
        return -1000;
    }

    let mut score = if has_synced { 50 } else { 15 };
    let cand_title = norm_lyric_match(entry.get("trackName").and_then(|v| v.as_str()).unwrap_or(""));
    let cand_artist = norm_lyric_match(entry.get("artistName").and_then(|v| v.as_str()).unwrap_or(""));

    if !target_title_norm.is_empty() {
        if cand_title == target_title_norm {
            score += 40;
        } else if cand_title.contains(target_title_norm) || target_title_norm.contains(&cand_title) {
            score += 20;
        } else {
            score -= 25;
        }
    }

    if !target_artist_norm.is_empty() {
        let artist_tokens: Vec<&str> = target_artist_norm.split_whitespace().collect();
        if cand_artist == target_artist_norm || cand_artist.contains(target_artist_norm) {
            score += 35;
        } else if artist_tokens.iter().any(|tok| tok.len() >= 3 && cand_artist.contains(tok)) {
            score += 22;
        } else {
            score -= 30;
        }
    }

    if let Some(target_dur) = duration_sec.filter(|&d| d > 0) {
        if let Some(cand_dur) = entry.get("duration").and_then(|v| v.as_f64()) {
            let diff = (cand_dur - target_dur as f64).abs();
            if diff <= 3.0 {
                score += 30;
            } else if diff <= 10.0 {
                score += 15;
            } else if diff > 30.0 {
                score -= 25;
            }
        }
    }

    if entry.get("instrumental").and_then(|v| v.as_bool()).unwrap_or(false) {
        score -= 40;
    }
    score
}

async fn fetch_lrclib_lyrics(
    title: &str,
    artist: &str,
    album: &str,
    duration_sec: Option<u64>,
) -> Option<TrackLyricsPayload> {
    let client = Client::builder()
        .user_agent("NorthTracks/1.0.0 (desktop-music-player)")
        .timeout(std::time::Duration::from_secs(9))
        .build()
        .ok()?;

    let clean_title = clean_title_for_lyrics(title);
    let primary_artist = artist
        .split([',', '&', '/'])
        .next()
        .unwrap_or(artist)
        .trim();
    let artist_for_query = if primary_artist.is_empty()
        || primary_artist.eq_ignore_ascii_case("Unknown Artist")
    {
        ""
    } else {
        primary_artist
    };

    if !clean_title.is_empty() && !artist_for_query.is_empty() {
        let mut params: Vec<(&str, String)> = vec![
            ("track_name", clean_title.clone()),
            ("artist_name", artist_for_query.to_string()),
        ];
        if !album.trim().is_empty() && !album.trim().eq_ignore_ascii_case("Singles") {
            params.push(("album_name", clean_title_for_lyrics(album)));
        }
        if let Some(d) = duration_sec.filter(|&d| d > 0) {
            params.push(("duration", d.to_string()));
        }
        if let Ok(resp) = client
            .get("https://lrclib.net/api/get")
            .query(&params)
            .send()
            .await
        {
            if resp.status().is_success() {
                if let Ok(entry) = resp.json::<Value>().await {
                    if let Some(payload) = lrclib_entry_to_payload(&entry) {
                        if payload.synced {
                            return Some(payload);
                        }
                    }
                }
            }
        }
    }

    let title_norm = norm_lyric_match(&clean_title);
    let artist_norm = norm_lyric_match(artist_for_query);

    let mut search_batches: Vec<Vec<(&str, String)>> = Vec::new();
    if !clean_title.is_empty() && !artist_for_query.is_empty() {
        search_batches.push(vec![
            ("track_name", clean_title.clone()),
            ("artist_name", artist_for_query.to_string()),
        ]);
        search_batches.push(vec![("q", format!("{clean_title} {artist_for_query}"))]);
    } else if !clean_title.is_empty() {
        search_batches.push(vec![("q", clean_title.clone())]);
    }

    let mut best_candidate: Option<(i32, TrackLyricsPayload)> = None;
    for params in search_batches {
        let Ok(resp) = client
            .get("https://lrclib.net/api/search")
            .query(&params)
            .send()
            .await
        else {
            continue;
        };
        if !resp.status().is_success() {
            continue;
        }
        let Ok(arr) = resp.json::<Vec<Value>>().await else {
            continue;
        };
        for entry in arr.iter().take(12) {
            let score = score_lrclib_candidate(entry, &title_norm, &artist_norm, duration_sec);
            if score < 30 {
                continue;
            }
            if let Some(payload) = lrclib_entry_to_payload(entry) {
                match &best_candidate {
                    Some((best_score, _)) if *best_score >= score => {}
                    _ => best_candidate = Some((score, payload)),
                }
            }
        }
        if best_candidate
            .as_ref()
            .map(|(_, p)| p.synced)
            .unwrap_or(false)
        {
            break;
        }
    }

    best_candidate.map(|(_, p)| p)
}

pub async fn resolve_track_lyrics(
    title: &str,
    artist: &str,
    album: &str,
    duration_sec: Option<u64>,
    file_path: Option<&str>,
    online_id: Option<&str>,
) -> TrackLyricsPayload {
    if let Some(raw_fp) = file_path.map(str::trim).filter(|s| !s.is_empty()) {
        let path = Path::new(raw_fp);
        let lrc_path = path.with_extension("lrc");
        if lrc_path.exists() && lrc_path.is_file() {
            if let Ok(text) = fs::read_to_string(&lrc_path) {
                if let Some(payload) = plain_lines_payload(&text, "LRC File") {
                    return payload;
                }
            }
        }

        if let Some(embedded) = crate::metadata::extract_embedded_lyrics(path) {
            if let Some(payload) = plain_lines_payload(&embedded, "Embedded") {
                return payload;
            }
        }
    }

    if let Some(payload) = fetch_lrclib_lyrics(title, artist, album, duration_sec).await {
        return payload;
    }

    if let Some(sid) = online_id.map(str::trim).filter(|s| !s.is_empty()) {
        if let Ok(lines) = get_song_lyrics(sid).await {
            if !lines.is_empty() {
                return TrackLyricsPayload {
                    synced: false,
                    source: "JioSaavn".to_string(),
                    lines: lines
                        .into_iter()
                        .map(|text| TrackLyricsLine { time: 0.0, text })
                        .collect(),
                };
            }
        }
    }

    TrackLyricsPayload {
        synced: false,
        source: "None".to_string(),
        lines: Vec::new(),
    }
}


pub(crate) fn sanitize_path_part(raw: &str, fallback: &str) -> String {
    let cleaned: String = raw
        .chars()
        .map(|c| match c {
            '<' | '>' | ':' | '"' | '/' | '\\' | '|' | '?' | '*' => '_',
            c if c.is_control() => ' ',
            _ => c,
        })
        .collect();
    let trimmed = cleaned.trim().trim_end_matches('.').trim();
    if trimmed.is_empty() {
        fallback.to_string()
    } else {
        trimmed.chars().take(72).collect()
    }
}

pub async fn download_track_to_folder(
    track: DownloadTrackRequest,
    download_root: &Path,
    category_folder: Option<String>,
    collection_folder: Option<String>,
    track_index: Option<usize>,
) -> Result<DownloadedFileResult, String> {
    let client = build_client()?;

    let mut target_dir = PathBuf::from(download_root);
    if let Some(cat) = category_folder.filter(|s| !s.trim().is_empty()) {
        if cat != "__flat__" {
            target_dir.push(sanitize_path_part(&cat, "Downloads"));
        }
    } else {
        let primary_artist = track
            .artist
            .split(',')
            .next()
            .unwrap_or("Unknown Artist")
            .trim();
        target_dir.push(sanitize_path_part(primary_artist, "Unknown Artist"));
    }

    if let Some(col) = collection_folder.filter(|s| !s.trim().is_empty()) {
        target_dir.push(sanitize_path_part(&col, "Singles"));
    } else {
        let album_dir = if track.album.trim().is_empty() {
            "Singles"
        } else {
            track.album.trim()
        };
        target_dir.push(sanitize_path_part(album_dir, "Singles"));
    }

    fs::create_dir_all(&target_dir).map_err(|e| {
        format!(
            "Failed creating target folder {}: {e}",
            target_dir.display()
        )
    })?;

    let base_name = sanitize_path_part(&track.title, "Track");
    let file_name = if let Some(idx) = track_index {
        format!("{:02} - {}.m4a", idx + 1, base_name)
    } else {
        format!("{}.m4a", base_name)
    };
    let dest_path = target_dir.join(&file_name);

    let candidates = [
        (track.stream_url.as_str(), "320 kbps AAC"),
        (track.stream_url_160.as_str(), "160 kbps AAC"),
        (track.stream_url_96.as_str(), "96 kbps AAC"),
    ];

    let mut downloaded_bytes: Option<Vec<u8>> = None;
    let mut quality_label = "320 kbps AAC".to_string();

    for (url, label) in candidates {
        if url.trim().is_empty() {
            continue;
        }
        if let Ok(resp) = client.get(url).send().await {
            if resp.status().is_success() {
                if let Ok(bytes) = resp.bytes().await {
                    if !bytes.is_empty() {
                        downloaded_bytes = Some(bytes.to_vec());
                        quality_label = label.to_string();
                        break;
                    }
                }
            }
        }
    }

    let bytes = downloaded_bytes
        .ok_or_else(|| format!("Failed downloading \"{}\"", track.title))?;

    fs::write(&dest_path, &bytes)
        .map_err(|e| format!("Failed writing audio file {}: {e}", dest_path.display()))?;

    // Fetch track artwork bytes (and save folder cover.jpg if not yet saved)
    let cover_path = target_dir.join("cover.jpg");
    let mut art_bytes: Option<Vec<u8>> = None;
    if let Some(art_url) = track
        .artwork_url
        .as_deref()
        .map(str::trim)
        .filter(|u| u.starts_with("http"))
    {
        if let Ok(resp) = client.get(art_url).send().await {
            if resp.status().is_success() {
                if let Ok(img_bytes) = resp.bytes().await {
                    if img_bytes.len() > 256 {
                        let raw_vec = img_bytes.to_vec();
                        if !cover_path.exists() {
                            let _ = fs::write(&cover_path, &raw_vec);
                        }
                        art_bytes = Some(raw_vec);
                    }
                }
            }
        }
    }
    if art_bytes.is_none() && cover_path.exists() {
        if let Ok(existing) = fs::read(&cover_path) {
            if existing.len() > 256 {
                art_bytes = Some(existing);
            }
        }
    }

    // Embed title, artist, album, track number, year, and front cover directly inside the .m4a file
    let primary_artist = track
        .album_artist
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .or_else(|| track.artist.split(',').next().map(str::trim))
        .filter(|s| !s.is_empty());
    let _ = crate::metadata::embed_metadata_and_artwork(
        &dest_path,
        &track.title,
        &track.artist,
        &track.album,
        primary_artist,
        track.year,
        track_index.map(|i| (i + 1) as u32),
        art_bytes.as_deref(),
    );

    let total_len = fs::metadata(&dest_path)
        .map(|m| m.len())
        .unwrap_or(bytes.len() as u64);

    let folder_name = target_dir
        .file_name()
        .map(|s| s.to_string_lossy().to_string())
        .unwrap_or_else(|| "Music".to_string());

    Ok(DownloadedFileResult {
        file_path: dest_path.to_string_lossy().to_string(),
        folder_path: target_dir.to_string_lossy().to_string(),
        folder_name,
        file_name,
        bytes: total_len,
        quality_label,
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use cipher::BlockEncryptMut;

    type DesEcbEnc = ecb::Encryptor<Des>;

    #[test]
    fn test_decrypt_saavn_media_url_320_160_96() {
        let plain = b"https://aac.saavncdn.com/892/abc123_96.mp4";
        let mut buf = [0u8; 64];
        buf[..plain.len()].copy_from_slice(plain);
        let enc = DesEcbEnc::new_from_slice(DES_KEY)
            .unwrap()
            .encrypt_padded_mut::<Pkcs7>(&mut buf, plain.len())
            .unwrap();
        let b64 = BASE64.encode(enc);

        let (u320, u160, u96) = decrypt_saavn_media_url(&b64).expect("should decrypt");
        assert_eq!(u320, "https://aac.saavncdn.com/892/abc123_320.mp4");
        assert_eq!(u160, "https://aac.saavncdn.com/892/abc123_160.mp4");
        assert_eq!(u96, "https://aac.saavncdn.com/892/abc123_96.mp4");
    }

    #[test]
    fn test_parse_spotify_url_parts() {
        assert_eq!(
            parse_spotify_url_parts("https://open.spotify.com/playlist/37i9dQZF1DX4WYpdgoIcn6?si=abc"),
            Some(("playlist".to_string(), "37i9dQZF1DX4WYpdgoIcn6".to_string()))
        );
        assert_eq!(
            parse_spotify_url_parts("https://open.spotify.com/intl-en/track/5XeFesFbtLpXzIVDNQP22n"),
            Some(("track".to_string(), "5XeFesFbtLpXzIVDNQP22n".to_string()))
        );
    }

    #[test]
    fn test_clean_external_title() {
        assert_eq!(
            clean_external_title("Tum Hi Ho (Official Video) | Arijit Singh"),
            "Tum Hi Ho"
        );
        assert_eq!(
            clean_external_title("Blinding Lights (Official Audio) - YouTube"),
            "Blinding Lights"
        );
    }

    #[test]
    fn test_parse_lrc_text_handles_timestamps_and_metadata() {
        let sample = "[ti:Mehak]\n[ar:Kartik, ABS]\n[00:09.64] Hawaaon mein jo mehak teri\n[00:12.37] Khula hai ek sama vi thehra\n[02:27.19] \n";
        let lines = parse_lrc_text(sample);
        assert_eq!(lines.len(), 2);
        assert!((lines[0].time - 9.64).abs() < 0.01);
        assert_eq!(lines[0].text, "Hawaaon mein jo mehak teri");
        assert!((lines[1].time - 12.37).abs() < 0.01);
    }

    #[test]
    fn test_clean_title_for_lyrics() {
        assert_eq!(clean_title_for_lyrics("Ride It (Album Version)"), "Ride It");
        assert_eq!(clean_title_for_lyrics("Kesariya (From \"Brahmastra\")"), "Kesariya");
    }

    #[test]
    fn test_normalize_saavn_image() {
        assert_eq!(
            normalize_saavn_image("http://c.saavncdn.com/892/sample-150x150.jpg"),
            "https://c.saavncdn.com/892/sample-500x500.jpg"
        );
        assert_eq!(
            normalize_saavn_image("https://c.saavncdn.com/artists/Jay_Sean_50x50.jpg"),
            "https://c.saavncdn.com/artists/Jay_Sean_500x500.jpg"
        );
    }

    #[tokio::test]
    #[ignore]
    async fn test_live_saavn_search_and_download() {
        let payload = search_online("Arijit Singh")
            .await
            .expect("live search failed");
        assert!(!payload.songs.is_empty(), "expected songs from Saavn");
        assert!(payload.top_artist.is_some(), "expected artist profile");
        let artist = payload.top_artist.as_ref().unwrap();
        let first = &payload.songs[0];
        assert!(
            !first.artwork_url.is_empty(),
            "expected artwork URL on song"
        );

        let tmp_root = std::env::temp_dir().join("nt_live_smoke_test");
        let _ = fs::remove_dir_all(&tmp_root);

        let dl = download_track_to_folder(
            DownloadTrackRequest {
                id: first.id.clone(),
                title: first.title.clone(),
                artist: first.artist.clone(),
                album: first.album.clone(),
                stream_url: first.stream_url.clone(),
                stream_url_160: first.stream_url_160.clone(),
                stream_url_96: first.stream_url_96.clone(),
                artwork_url: Some(first.artwork_url.clone()),
                year: Some(first.year),
                album_artist: None,
            },
            &tmp_root,
            None,
            None,
            Some(0),
        )
        .await
        .expect("live CDN download failed");

        let data = fs::read(&dl.file_path).expect("downloaded file missing");
        assert!(data.len() > 100_000, "expected real audio payload");
        assert_eq!(&data[4..8], b"ftyp", "expected MP4/M4A ftyp box");

        let meta = crate::metadata::extract_audio_metadata(Path::new(&dl.file_path), None);
        assert!(meta.has_embedded_art, "expected embedded artwork inside .m4a");
        assert_eq!(meta.title.as_deref(), Some(first.title.as_str()));

        println!(
            "LIVE_OK artist='{}' albums={} playlists={} file='{}' bytes={} quality='{}'",
            artist.name,
            artist.album_count,
            artist.playlists.len(),
            dl.file_path,
            dl.bytes,
            dl.quality_label
        );
        let _ = fs::remove_dir_all(&tmp_root);
    }
}
