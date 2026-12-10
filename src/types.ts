export type ThemePreference = "dark" | "light" | "system";
export type CornerStyle = "rounded" | "sharp";

export type PrimaryNavId = "home" | "search" | "library" | "playlists";
export type MainNavView =
  | PrimaryNavId
  | "lyrics"
  | "queue"
  | "equalizer"
  | "options"
  | "settings";

export interface NavItemMeta {
  id: PrimaryNavId;
  label: string;
  subtitle: string;
  icon: "home" | "search" | "library" | "playlists";
  keywords: string;
}

export interface AppSettings {
  theme: ThemePreference;
  cornerStyle: CornerStyle;
  alwaysOnTop: boolean;
}

export type OutputQuality = "lossless" | "high" | "balanced";

export interface PlayerSettings {
  outputQuality: OutputQuality;
  crossfadeEnabled: boolean;
  crossfadeDuration: number;
  gaplessEnabled: boolean;
  replayGainEnabled: boolean;
  showSyncedLyrics: boolean;
  hardwareAcceleration: boolean;
  wifiOnlyDownloads: boolean;
  downloadLocation: string;
  sidebarDefaultCollapsed: boolean;
  includeDefaultMusicFolder: boolean;
  musicFolders: { path: string; trackCount: number }[];
  cacheSizeMb: number;
}

export type ArtGlyph = "mountain" | "moon" | "sun";
export type TrackCategory = "album" | "playlist" | "podcast";
export type MoodTag =
  | "Focus"
  | "Lo-Fi"
  | "Acoustic"
  | "Electronic"
  | "Instrumental";

export interface LyricLine {
  time: number; // seconds
  text: string;
}

export interface TrackLyricsPayload {
  synced: boolean;
  source: string;
  lines: LyricLine[];
}

export interface SynthProfile {
  rootHz: number;
  chordOffsets: number[]; // semitones
  tempoBpm: number;
  wave: "sine" | "triangle" | "sawtooth";
  filterHz: number;
}

export interface Track {
  id: string;
  title: string;
  artist: string;
  album: string;
  year: number;
  durationSec: number;
  durationLabel: string;
  category: TrackCategory;
  mood: MoodTag;
  artGlyph: ArtGlyph;
  artworkUrl?: string;
  isStandaloneSingle?: boolean;
  bpm: number;
  codec: string;
  credits: string;
  lyrics: LyricLine[];
  synth: SynthProfile;
  localUrl?: string; // local file or Saavn CDN stream URL
  folderName?: string;
  folderPath?: string;
  filePath?: string;
  isLocal?: boolean;
  modifiedMs?: number;
  onlineId?: string;
  isOnlineStream?: boolean;
  hasLyrics?: boolean;
  streamUrl?: string;
  streamUrl160?: string;
  streamUrl96?: string;
}

export interface AlbumCollection {
  id: string;
  title: string;
  artist: string;
  year: number;
  trackCount: number;
  artGlyph: ArtGlyph;
  artworkUrl?: string;
  trackIds: string[];
  linkedStackId: string;
}

export interface LibraryFolder {
  id: string;
  name: string;
  path: string;
  subtitle: string;
  artGlyph: ArtGlyph;
  artworkUrl?: string;
  trackIds: string[];
  isLocalScanned?: boolean;
}

export interface PlaylistStack {
  id: string;
  title: string;
  subtitle: string;
  songCountLabel: string;
  artGlyph: ArtGlyph;
  artworkUrl?: string;
  trackIds: string[];
  isUserCreated?: boolean;
}

export type EqPresetId =
  | "flat"
  | "studio_warm"
  | "bass_boost"
  | "vocal_clarity"
  | "late_night"
  | "custom";

export type RepeatMode = "off" | "all" | "one";

export type SleepTimerMode =
  | "off"
  | "15m"
  | "30m"
  | "45m"
  | "1h"
  | "end_of_track";

export interface AudioOutputDevice {
  id: string;
  name: string;
  detail: string;
  connected: boolean;
}

export interface DefaultMusicPaths {
  musicDir: string;
  defaultDownloadDir: string;
}

export interface RootFolderCount {
  path: string;
  trackCount: number;
}

export interface OnlineTrack {
  id: string;
  title: string;
  artist: string;
  album: string;
  albumId: string;
  year: number;
  durationSec: number;
  language: string;
  has320kbps: boolean;
  hasLyrics: boolean;
  streamUrl: string;
  streamUrl160: string;
  streamUrl96: string;
  artworkUrl: string;
  credits: string;
  isSingle: boolean;
}

export interface OnlineAlbumItem {
  id: string;
  title: string;
  artist: string;
  year: number;
  songCount: number;
  language: string;
  artworkUrl: string;
  isSingle: boolean;
}

export interface OnlinePlaylistItem {
  id: string;
  title: string;
  subtitle: string;
  songCount: number;
  language: string;
  artworkUrl: string;
}

export interface OnlineArtistProfile {
  id: string;
  name: string;
  subtitle: string;
  followerCount: string;
  isVerified: boolean;
  artworkUrl: string;
  albumCount: number;
  songCount: number;
  topSongs: OnlineTrack[];
  albums: OnlineAlbumItem[];
  playlists: OnlinePlaylistItem[];
}

export interface OnlineSearchPayload {
  query: string;
  resolvedQuery: string;
  resolvedSource: string | null;
  topArtist: OnlineArtistProfile | null;
  songs: OnlineTrack[];
  albums: OnlineAlbumItem[];
  playlists: OnlinePlaylistItem[];
}

export interface OnlineCollectionDetails {
  id: string;
  kind: "album" | "playlist";
  title: string;
  subtitle: string;
  artist: string;
  year: number;
  artworkUrl: string;
  songs: OnlineTrack[];
}

export interface DownloadTrackRequest {
  id: string;
  title: string;
  artist: string;
  album: string;
  streamUrl: string;
  streamUrl160: string;
  streamUrl96: string;
  artworkUrl?: string;
}

export interface DownloadedFileResult {
  filePath: string;
  folderPath: string;
  folderName: string;
  fileName: string;
  bytes: number;
  qualityLabel: string;
}

export interface DeleteTargetRequest {
  kind: "collection" | "track";
  title: string;
  artist: string;
  album: string;
  collectionKind?: "album" | "playlist" | null;
  downloadRoot?: string | null;
  extraRoots: string[];
  filePaths: string[];
  folderPaths: string[];
  songTitles: string[];
}

export interface DeleteFilesResult {
  deletedFiles: string[];
  deletedFolders: string[];
}

export interface MoveLikedTrackResult {
  newFilePath: string;
  newFolderPath: string;
  newFolderName: string;
  previousFolderPath: string;
  movedToLiked: boolean;
}

export interface ResolvedImportItem {
  title: string;
  artist: string;
  album: string;
  durationSec: number;
  artworkUrl: string;
  matchedTrack: OnlineTrack | null;
}

export interface ResolvedImportPayload {
  url: string;
  sourceKind: string;
  title: string;
  folderName: string;
  coverUrl: string;
  tracks: ResolvedImportItem[];
}

export type ImportTrackStage =
  | "queued"
  | "downloading"
  | "moving"
  | "added"
  | "failed";

export interface ImportTrackProgressItem {
  id: string;
  title: string;
  artist: string;
  album: string;
  artworkUrl: string;
  durationSec: number;
  stage: ImportTrackStage;
  progressPct: number;
  savedFilePath?: string;
  error?: string;
  matchedTrack: OnlineTrack | null;
}

export interface LinkImportSession {
  url: string;
  sourceKind: string;
  title: string;
  folderName: string;
  targetFolderPath: string;
  status: "idle" | "resolving" | "importing" | "done" | "error";
  error: string | null;
  items: ImportTrackProgressItem[];
}
