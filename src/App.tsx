import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { MouseEvent } from "react";
import { convertFileSrc, invoke } from "@tauri-apps/api/core";
import { audioEngine } from "./audio/audioEngine";
import ContextMenu, {
  type ContextMenuEntry,
  type ContextMenuState,
} from "./components/ContextMenu";
import PlayerBar from "./components/PlayerBar";
import SettingsView from "./components/SettingsView";
import TitleBar from "./components/TitleBar";
import EqualizerView from "./components/views/EqualizerView";
import HomeView from "./components/views/HomeView";
import LibraryView from "./components/views/LibraryView";
import LyricsView from "./components/views/LyricsView";
import OptionsView from "./components/views/OptionsView";
import PlaylistView from "./components/views/PlaylistView";
import QueueView from "./components/views/QueueView";
import SearchView, { onlineTrackToTrack } from "./components/views/SearchView";
import {
  ArrowDownIcon,
  ArrowLeftIcon,
  ArrowRightIcon,
  ArrowUpIcon,
  ArtworkCover,
  CloseIcon,
  CopyIcon,
  DownloadIcon,
  EditIcon,
  FolderIcon,
  HeartIcon,
  HomeIcon,
  InfoIcon,
  LibraryIcon,
  MoonIcon,
  PlayGlyphIcon,
  PlaylistsIcon,
  PlusIcon,
  QueueIcon,
  RefreshIcon,
  SearchIcon,
  SettingsIcon,
  ShuffleIcon,
  SidebarCollapseIcon,
  SunIcon,
  TrashIcon,
} from "./components/WinIcons";
import { NAV_ITEMS } from "./config/appConfig";
import {
  ARTIST_ALBUMS,
  AUDIO_OUTPUT_DEVICES,
  EQ_PRESETS,
  INITIAL_LIBRARY_FOLDERS,
  INITIAL_PLAYLIST_STACKS,
  INITIAL_TRACKS,
  formatSeconds,
} from "./data/musicCatalog";
import type {
  AppSettings,
  ArtGlyph,
  DefaultMusicPaths,
  DeleteFilesResult,
  DeleteTargetRequest,
  DownloadedFileResult,
  EqPresetId,
  LibraryFolder,
  LinkImportSession,
  MainNavView,
  MoveLikedTrackResult,
  MoodTag,
  NavItemMeta,
  OnlineArtistProfile,
  OnlineCollectionDetails,
  OnlineSearchPayload,
  OnlineTrack,
  PlayerSettings,
  PlaylistStack,
  RepeatMode,
  ResolvedImportPayload,
  RootFolderCount,
  SleepTimerMode,
  Track,
  TrackLyricsPayload,
} from "./types";

interface ScannedAudioFilePayload {
  title: string;
  artist?: string | null;
  album?: string | null;
  year?: number | null;
  durationSec?: number | null;
  artworkPath?: string | null;
  fileName: string;
  filePath: string;
  folderName: string;
  folderPath: string;
  codec: string;
  modifiedMs?: number | null;
}

interface ScannedFolderPayload {
  name: string;
  path: string;
  coverPath: string | null;
  files: ScannedAudioFilePayload[];
}

interface LocalMusicScanResult {
  defaultMusicDir: string;
  scannedRoots: string[];
  rootCounts: RootFolderCount[];
  folders: ScannedFolderPayload[];
}

interface DeleteConfirmState {
  kind: "collection" | "track";
  title: string;
  subtitle: string;
  artist: string;
  album: string;
  collectionKind?: "album" | "playlist" | null;
  collectionId?: string;
  songIds: string[];
  songTitles: string[];
  filePaths: string[];
  folderPaths: string[];
  trackIdsToRemove: string[];
  locationHint: string;
}

const DEFAULT_SETTINGS: AppSettings = {
  theme: "light",
  cornerStyle: "rounded",
  alwaysOnTop: false,
};

const DEFAULT_PLAYER_SETTINGS: PlayerSettings = {
  outputQuality: "lossless",
  crossfadeEnabled: false,
  crossfadeDuration: 5,
  gaplessEnabled: true,
  replayGainEnabled: false,
  showSyncedLyrics: true,
  hardwareAcceleration: true,
  wifiOnlyDownloads: true,
  downloadLocation: "",
  sidebarDefaultCollapsed: false,
  includeDefaultMusicFolder: true,
  musicFolders: [],
  cacheSizeMb: 284,
};

const LEGACY_PLACEHOLDER_PATHS = new Set([
  "c:\\users\\music",
  "c:\\users\\music\\northtracks offline",
  "d:\\audio\\lossless",
]);

const DEMO_TRACK_IDS = new Set(INITIAL_TRACKS.map((t) => t.id));
const DEMO_PLAYLIST_IDS = new Set(INITIAL_PLAYLIST_STACKS.map((p) => p.id));

function loadInitialPlayerSettings(): PlayerSettings {
  const saved = readJson<Partial<PlayerSettings>>(
    STORAGE_KEYS.playerSettings,
    {},
  );
  const rawDownload = saved.downloadLocation ?? "";
  const cleanDownload = LEGACY_PLACEHOLDER_PATHS.has(
    rawDownload.trim().toLowerCase(),
  )
    ? ""
    : rawDownload;

  const cleanFolders = Array.isArray(saved.musicFolders)
    ? saved.musicFolders.filter(
        (f) =>
          f &&
          typeof f.path === "string" &&
          f.path.trim().length > 0 &&
          !LEGACY_PLACEHOLDER_PATHS.has(f.path.trim().toLowerCase()),
      )
    : [];

  return {
    ...DEFAULT_PLAYER_SETTINGS,
    ...saved,
    downloadLocation: cleanDownload,
    includeDefaultMusicFolder: saved.includeDefaultMusicFolder ?? true,
    musicFolders: cleanFolders,
  };
}

const STORAGE_KEYS = {
  sidebarCollapsed: "northtracks_sidebar_collapsed_v1",
  themeFallback: "northtracks_theme_v1",
  playerSettings: "northtracks_player_settings_v1",
  activeTrackId: "northtracks_active_track_v1",
  likedTracks: "northtracks_liked_tracks_v1",
  likedOriginMap: "northtracks_liked_origin_map_v1",
  downloadedTracks: "northtracks_downloaded_tracks_v1",
  downloadedAlbums: "northtracks_downloaded_albums_v1",
  eqEnabled: "northtracks_eq_enabled_v1",
  eqPreset: "northtracks_eq_preset_v1",
  eqBands: "northtracks_eq_bands_v1",
  playlists: "northtracks_playlists_v2",
  volume: "northtracks_volume_v1",
  outputId: "northtracks_output_id_v1",
} as const;


const GLYPH_CYCLE: ArtGlyph[] = ["mountain", "moon", "sun"];

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJson(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore storage quota errors
  }
}

function renderNavIcon(icon: NavItemMeta["icon"]) {
  switch (icon) {
    case "home":
      return <HomeIcon className="nav-icon" />;
    case "search":
      return <SearchIcon className="nav-icon" />;
    case "library":
      return <LibraryIcon className="nav-icon" />;
    case "playlists":
      return <PlaylistsIcon className="nav-icon" />;
  }
}

const SLEEP_DURATION_MAP: Record<
  Exclude<SleepTimerMode, "off" | "end_of_track">,
  number
> = {
  "15m": 15 * 60,
  "30m": 30 * 60,
  "45m": 45 * 60,
  "1h": 60 * 60,
};

const EMPTY_IDLE_TRACK: Track = {
  id: "empty-idle",
  title: "No song playing",
  artist: "Search online or add local music",
  album: "NorthTracks",
  year: new Date().getFullYear(),
  durationSec: 1,
  durationLabel: "0:00",
  category: "album",
  mood: "Instrumental",
  artGlyph: "mountain",
  bpm: 90,
  codec: "Idle",
  credits: "NorthTracks Music Library",
  lyrics: [{ time: 0, text: "Search online or add music folders in Library." }],
  synth: {
    rootHz: 220,
    chordOffsets: [0, 4, 7],
    tempoBpm: 90,
    wave: "sine",
    filterHz: 1200,
  },
};

function normalizeMatchKey(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function hashFilePath(path: string): string {
  const norm = path.trim().toLowerCase();
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < norm.length; i += 1) {
    const ch = norm.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= ch + i;
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  return `fs-${(h1 >>> 0).toString(16).padStart(8, "0")}${(h2 >>> 0).toString(16).padStart(8, "0")}`;
}

export default function App() {
  const isTauri = "__TAURI_INTERNALS__" in window;

  // Navigation & history stack
  const [history, setHistory] = useState<MainNavView[]>(["home"]);
  const [historyIndex, setHistoryIndex] = useState(0);
  const activeNav = history[historyIndex] ?? "home";
  const previousNonLyricsRef = useRef<MainNavView>("home");

  // Window & App Settings
  const [settings, setSettings] = useState<AppSettings>(() => {
    const savedTheme = readJson<AppSettings["theme"] | null>(
      STORAGE_KEYS.themeFallback,
      null,
    );
    return savedTheme
      ? { ...DEFAULT_SETTINGS, theme: savedTheme }
      : DEFAULT_SETTINGS;
  });
  const [playerSettings, setPlayerSettings] = useState<PlayerSettings>(
    loadInitialPlayerSettings,
  );
  const [defaultMusicDir, setDefaultMusicDir] = useState<string>("");
  const [defaultMusicTrackCount, setDefaultMusicTrackCount] =
    useState<number>(0);

  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(() => {
    try {
      const stored = localStorage.getItem(STORAGE_KEYS.sidebarCollapsed);
      if (stored !== null) return stored === "true";
    } catch {
      // ignore
    }
    return DEFAULT_PLAYER_SETTINGS.sidebarDefaultCollapsed;
  });
  const [systemDark, setSystemDark] = useState<boolean>(() =>
    window.matchMedia("(prefers-color-scheme: dark)").matches,
  );

  // Catalog, Indexed Folders & Playlists (never populated with online search cache in Tauri)
  const [tracks, setTracks] = useState<Track[]>(() =>
    "__TAURI_INTERNALS__" in window ? [] : INITIAL_TRACKS,
  );
  const [streamTracks, setStreamTracks] = useState<Record<string, Track>>({});
  const [libraryFolders, setLibraryFolders] = useState<LibraryFolder[]>(() =>
    "__TAURI_INTERNALS__" in window ? [] : INITIAL_LIBRARY_FOLDERS,
  );
  const [isScanningLibrary, setIsScanningLibrary] = useState<boolean>(false);
  const [playlists, setPlaylists] = useState<PlaylistStack[]>(() =>
    readJson<PlaylistStack[]>(STORAGE_KEYS.playlists, INITIAL_PLAYLIST_STACKS),
  );
  const [activeStackId, setActiveStackId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [tabFilterQuery, setTabFilterQuery] = useState<string>("");
  const [searchSubmitNonce, setSearchSubmitNonce] = useState<number>(0);

  // Persistent Online Search & Drill-down State (survives tab switches)
  const [searchOnlineData, setSearchOnlineData] =
    useState<OnlineSearchPayload | null>(null);
  const [searchArtistProfile, setSearchArtistProfile] =
    useState<OnlineArtistProfile | null>(null);
  const [searchArtistProfileOpen, setSearchArtistProfileOpen] =
    useState<boolean>(false);
  const [searchOpenedCollection, setSearchOpenedCollection] =
    useState<OnlineCollectionDetails | null>(null);
  const [searchShowAllSongs, setSearchShowAllSongs] = useState<boolean>(false);
  const [searchActiveMood, setSearchActiveMood] = useState<MoodTag | null>(null);
  const [isOnlineSearching, setIsOnlineSearching] = useState<boolean>(false);
  const [onlineSearchError, setOnlineSearchError] = useState<string | null>(
    null,
  );
  const lastOnlineSearchedRef = useRef<string>("");
  const lastSearchSubmitNonceRef = useRef<number>(0);

  const [linkImportSession, setLinkImportSession] = useState<LinkImportSession>(
    {
      url: "",
      sourceKind: "",
      title: "",
      folderName: "",
      targetFolderPath: "",
      status: "idle",
      error: null,
      items: [],
    },
  );
  const linkImportAbortRef = useRef<boolean>(false);

  // Playback State
  const [currentTrackId, setCurrentTrackId] = useState<string>(() =>
    readJson<string>(
      STORAGE_KEYS.activeTrackId,
      "__TAURI_INTERNALS__" in window ? "" : INITIAL_TRACKS[0].id,
    ),
  );
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [elapsedSec, setElapsedSec] = useState<number>(
    "__TAURI_INTERNALS__" in window ? 0 : 102,
  );
  const [upNextIds, setUpNextIds] = useState<string[]>(() =>
    "__TAURI_INTERNALS__" in window
      ? []
      : INITIAL_TRACKS.slice(1, 6).map((t) => t.id),
  );
  const [shuffle, setShuffle] = useState<boolean>(false);
  const [repeat, setRepeat] = useState<RepeatMode>("off");
  const [volume, setVolume] = useState<number>(() =>
    readJson<number>(STORAGE_KEYS.volume, 0.75),
  );
  const [muted, setMuted] = useState<boolean>(false);

  // Likes, Offline Downloads & Active Download Progress
  const [likedTrackIds, setLikedTrackIds] = useState<string[]>(() =>
    readJson<string[]>(
      STORAGE_KEYS.likedTracks,
      "__TAURI_INTERNALS__" in window
        ? []
        : ["midnight-echoes", "solar-drift", "deep-focus"],
    ),
  );
  const [likedOriginMap, setLikedOriginMap] = useState<Record<string, string>>(
    () => readJson<Record<string, string>>(STORAGE_KEYS.likedOriginMap, {}),
  );
  const [downloadedTrackIds, setDownloadedTrackIds] = useState<string[]>(() =>
    readJson<string[]>(STORAGE_KEYS.downloadedTracks, [
      "midnight-echoes",
      "monsoon-drift",
    ]),
  );
  const [downloadedAlbumIds, setDownloadedAlbumIds] = useState<string[]>(() =>
    readJson<string[]>(STORAGE_KEYS.downloadedAlbums, ["neon-tides"]),
  );
  const [downloadingIds, setDownloadingIds] = useState<string[]>([]);
  const [justDownloadedIds, setJustDownloadedIds] = useState<string[]>([]);

  const flashJustDownloaded = useCallback((id: string) => {
    setJustDownloadedIds((prev) => (prev.includes(id) ? prev : [...prev, id]));
    window.setTimeout(() => {
      setJustDownloadedIds((prev) => prev.filter((item) => item !== id));
    }, 1500);
  }, []);

  // Equalizer State
  const [eqEnabled, setEqEnabled] = useState<boolean>(() =>
    readJson<boolean>(STORAGE_KEYS.eqEnabled, true),
  );
  const [eqPreset, setEqPreset] = useState<EqPresetId>(() =>
    readJson<EqPresetId>(STORAGE_KEYS.eqPreset, "studio_warm"),
  );
  const [eqBands, setEqBands] = useState<number[]>(() =>
    readJson<number[]>(STORAGE_KEYS.eqBands, EQ_PRESETS.studio_warm.bands),
  );

  // Sleep Timer, Output & Popovers/Modals/Context Menu
  const [sleepTimerMode, setSleepTimerMode] = useState<SleepTimerMode>("off");
  const [sleepSecondsLeft, setSleepSecondsLeft] = useState<number | null>(null);
  const [selectedOutputId, setSelectedOutputId] = useState<string>(() =>
    readJson<string>(STORAGE_KEYS.outputId, AUDIO_OUTPUT_DEVICES[0].id),
  );
  const [moreMenuOpen, setMoreMenuOpen] = useState<boolean>(false);
  const [addToPlaylistTrack, setAddToPlaylistTrack] = useState<Track | null>(
    null,
  );
  const [newPlaylistName, setNewPlaylistName] = useState<string>("");
  const [playlistCreateMode, setPlaylistCreateMode] = useState<boolean>(false);
  const [renameModalStack, setRenameModalStack] =
    useState<PlaylistStack | null>(null);
  const [renameTitle, setRenameTitle] = useState<string>("");
  const [renameSub, setRenameSub] = useState<string>("");
  const [inspectedTrack, setInspectedTrack] = useState<Track | null>(null);
  const [deleteConfirmTarget, setDeleteConfirmTarget] =
    useState<DeleteConfirmState | null>(null);
  const [isDeletingFiles, setIsDeletingFiles] = useState(false);
  const [contextMenu, setContextMenu] = useState<ContextMenuState | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const toastTimerRef = useRef<number | null>(null);
  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToastMsg(null);
    }, 3000);
  }, []);

  const currentTrackIdRef = useRef(currentTrackId);
  currentTrackIdRef.current = currentTrackId;
  const isPlayingRef = useRef(isPlaying);
  isPlayingRef.current = isPlaying;

  const localOnlyTracks = useMemo(
    () => (isTauri ? tracks.filter((t) => Boolean(t.isLocal)) : tracks),
    [isTauri, tracks],
  );

  const allTrackLookup = useMemo(() => {
    const map = new Map<string, Track>();
    for (const t of tracks) map.set(t.id, t);
    for (const st of Object.values(streamTracks)) {
      if (!map.has(st.id)) map.set(st.id, st);
    }
    return map;
  }, [tracks, streamTracks]);

  const currentTrack = useMemo(() => {
    const found = allTrackLookup.get(currentTrackId);
    if (found) return found;
    return localOnlyTracks[0] ?? Object.values(streamTracks)[0] ?? EMPTY_IDLE_TRACK;
  }, [allTrackLookup, currentTrackId, localOnlyTracks, streamTracks]);

  const upNextTracks = useMemo(
    () =>
      upNextIds
        .map((id) => allTrackLookup.get(id))
        .filter((t): t is Track => Boolean(t)),
    [upNextIds, allTrackLookup],
  );

  const resolvedTheme: "dark" | "light" =
    settings.theme === "system"
      ? systemDark
        ? "dark"
        : "light"
      : settings.theme;

  useEffect(() => {
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const listener = (e: MediaQueryListEvent) => setSystemDark(e.matches);
    mq.addEventListener("change", listener);
    return () => mq.removeEventListener("change", listener);
  }, []);

  useEffect(() => {
    document.documentElement.dataset.theme = resolvedTheme;
    document.documentElement.classList.toggle("dark", resolvedTheme === "dark");
    document.documentElement.dataset.corners = settings.cornerStyle;
  }, [resolvedTheme, settings.cornerStyle]);

  useEffect(() => {
    if (!isTauri) return;
    invoke<AppSettings>("get_settings")
      .then((loaded) => setSettings({ ...DEFAULT_SETTINGS, ...loaded }))
      .catch(() => {});

    invoke<DefaultMusicPaths>("get_default_music_paths")
      .then((paths) => {
        setDefaultMusicDir(paths.musicDir);
        setPlayerSettings((prev) => ({
          ...prev,
          downloadLocation:
            prev.downloadLocation && prev.downloadLocation.trim().length > 0
              ? prev.downloadLocation
              : paths.defaultDownloadDir,
        }));
      })
      .catch(() => {});
  }, [isTauri]);

  /* Index dynamic OS user Music directory & configured folders via Tauri backend */
  const scanLocalMusicLibrary = useCallback(
    async (
      notify = false,
      overrideSettings?: {
        folders?: { path: string; trackCount: number }[];
        includeDefault?: boolean;
        downloadDir?: string;
      },
    ) => {
      if (!isTauri) {
        if (notify) {
          showToast("Use + Add Folder to index local music folders");
        }
        return;
      }
      setIsScanningLibrary(true);
      try {
        const foldersToUse =
          overrideSettings?.folders ?? playerSettings.musicFolders;
        const includeDefault =
          overrideSettings?.includeDefault ??
          playerSettings.includeDefaultMusicFolder;
        const dlDir =
          overrideSettings?.downloadDir ?? playerSettings.downloadLocation;

        const extraPaths = foldersToUse.map((f) => f.path);
        if (dlDir && dlDir.trim().length > 0) {
          extraPaths.push(dlDir.trim());
        }

        const result = await invoke<LocalMusicScanResult>("scan_local_music", {
          extraFolders: extraPaths,
          includeDefaultMusic: includeDefault,
          downloadRoot: dlDir && dlDir.trim().length > 0 ? dlDir.trim() : null,
        });

        setDefaultMusicDir(result.defaultMusicDir);

        const countByLower = new Map<string, number>();
        for (const rc of result.rootCounts) {
          countByLower.set(rc.path.toLowerCase(), rc.trackCount);
        }

        if (result.defaultMusicDir) {
          setDefaultMusicTrackCount(
            countByLower.get(result.defaultMusicDir.toLowerCase()) ?? 0,
          );
        }

        setPlayerSettings((prev) => {
          let changed = false;
          const updated = prev.musicFolders.map((mf) => {
            const nextCount =
              countByLower.get(mf.path.trim().toLowerCase()) ?? mf.trackCount;
            if (nextCount !== mf.trackCount) {
              changed = true;
              return { ...mf, trackCount: nextCount };
            }
            return mf;
          });
          if (
            !prev.downloadLocation &&
            result.defaultMusicDir &&
            result.defaultMusicDir !== prev.downloadLocation
          ) {
            return {
              ...prev,
              downloadLocation: result.defaultMusicDir,
              musicFolders: changed ? updated : prev.musicFolders,
            };
          }
          return changed ? { ...prev, musicFolders: updated } : prev;
        });

        const scannedTracks: Track[] = [];
        const scannedFolders: LibraryFolder[] = [];

        result.folders.forEach((folder, folderIdx) => {
          const glyph = GLYPH_CYCLE[folderIdx % GLYPH_CYCLE.length];
          const coverUrl = folder.coverPath
            ? convertFileSrc(folder.coverPath)
            : undefined;
          const trackIds: string[] = [];

          folder.files.forEach((file) => {
            const safeId = hashFilePath(file.filePath);
            const dur = file.durationSec && file.durationSec > 0 ? file.durationSec : 210;
            const fileArt = file.artworkPath ? convertFileSrc(file.artworkPath) : coverUrl;
            trackIds.push(safeId);
            scannedTracks.push({
              id: safeId,
              title: file.title,
              artist: file.artist?.trim() || folder.name,
              album: file.album?.trim() || folder.name,
              year: file.year && file.year > 0 ? file.year : new Date().getFullYear(),
              durationSec: dur,
              durationLabel: formatSeconds(dur),
              category: "album",
              mood: "Instrumental",
              artGlyph: glyph,
              artworkUrl: fileArt,
              bpm: 90,
              codec: file.codec,
              credits: `Local file: ${file.filePath}`,
              lyrics: [],
              synth: {
                rootHz: 220,
                chordOffsets: [0, 4, 7],
                tempoBpm: 90,
                wave: "sine",
                filterHz: 1200,
              },
              localUrl: convertFileSrc(file.filePath),
              folderName: folder.name,
              folderPath: folder.path,
              filePath: file.filePath,
              isLocal: true,
              modifiedMs: file.modifiedMs ?? undefined,
            });
          });

          scannedFolders.push({
            id: `folder-fs-${folderIdx}-${folder.name.toLowerCase().replace(/[^a-z0-9]/g, "-")}`,
            name: folder.name,
            path: folder.path,
            subtitle: `Local Folder · ${trackIds.length} tracks`,
            artGlyph: glyph,
            artworkUrl: coverUrl,
            trackIds,
            isLocalScanned: true,
          });
        });

        const likedRootBase = (
          (dlDir && dlDir.trim().length > 0 ? dlDir.trim() : result.defaultMusicDir) || ""
        )
          .replace(/[\\/]+$/, "")
          .toLowerCase();
        const likedDirLower = likedRootBase ? `${likedRootBase}\\liked` : "";
        const scannedIdSet = new Set(scannedTracks.map((t) => t.id));
        const inLikedFolderIds = scannedTracks
          .filter(
            (t) =>
              (likedDirLower && (t.folderPath || "").toLowerCase() === likedDirLower) ||
              t.folderName?.trim().toLowerCase() === "liked",
          )
          .map((t) => t.id);

        setLikedTrackIds((prev) => {
          const filtered = prev.filter(
            (id) =>
              !DEMO_TRACK_IDS.has(id) &&
              (!id.startsWith("fs-") || scannedIdSet.has(id)),
          );
          const nextSet = new Set([...filtered, ...inLikedFolderIds]);
          return Array.from(nextSet);
        });

        setPlaylists((prev) =>
          prev.filter(
            (pl) =>
              pl.isUserCreated ||
              !DEMO_PLAYLIST_IDS.has(pl.id) ||
              pl.trackIds.some((id) => !DEMO_TRACK_IDS.has(id)),
          ),
        );

        if (scannedTracks.length > 0) {
          setTracks((prev) => {
            const pickedLocal = prev.filter(
              (t) => t.id.startsWith("local-") && t.isLocal,
            );
            return [...scannedTracks, ...pickedLocal];
          });
          setLibraryFolders(scannedFolders);
          if (
            !isPlayingRef.current &&
            (!currentTrackIdRef.current ||
              DEMO_TRACK_IDS.has(currentTrackIdRef.current) ||
              (!scannedIdSet.has(currentTrackIdRef.current) &&
                currentTrackIdRef.current.startsWith("fs-")))
          ) {
            setCurrentTrackId(scannedTracks[0].id);
            setElapsedSec(0);
            setUpNextIds(scannedTracks.slice(1, 6).map((t) => t.id));
          } else {
            setUpNextIds((prev) =>
              prev.filter(
                (id) =>
                  !DEMO_TRACK_IDS.has(id) &&
                  (!id.startsWith("fs-") || scannedIdSet.has(id)),
              ),
            );
          }
        } else {
          setTracks((prev) =>
            prev.filter((t) => t.id.startsWith("local-") && t.isLocal),
          );
          setLibraryFolders(scannedFolders);
          if (
            !isPlayingRef.current &&
            currentTrackIdRef.current.startsWith("fs-")
          ) {
            setCurrentTrackId("");
            setElapsedSec(0);
          }
          setUpNextIds((prev) =>
            prev.filter(
              (id) => !DEMO_TRACK_IDS.has(id) && !id.startsWith("fs-"),
            ),
          );
        }

        if (notify) {
          showToast(
            scannedTracks.length === 0
              ? `Scanned ${result.scannedRoots.length} root(s) · No audio files found`
              : `Indexed ${scannedTracks.length} track(s) across ${scannedFolders.length} folder(s)`,
          );
        }
      } catch {
        if (notify) showToast("Could not scan local music folders");
      } finally {
        setIsScanningLibrary(false);
      }
    },
    [
      isTauri,
      playerSettings.musicFolders,
      playerSettings.includeDefaultMusicFolder,
      playerSettings.downloadLocation,
      showToast,
    ],
  );

  useEffect(() => {
    void scanLocalMusicLibrary(false);
    // Initial mount scan inside Tauri
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isTauri]);

  const runOnlineSearch = useCallback(
    async (rawQuery: string, force = false) => {
      const trimmed = rawQuery.trim();
      if (!trimmed) {
        setSearchOnlineData(null);
        setSearchArtistProfile(null);
        setSearchArtistProfileOpen(false);
        setSearchOpenedCollection(null);
        setOnlineSearchError(null);
        lastOnlineSearchedRef.current = "";
        return;
      }
      if (!isTauri) return;
      if (!force && trimmed === lastOnlineSearchedRef.current) return;
      lastOnlineSearchedRef.current = trimmed;

      setIsOnlineSearching(true);
      setOnlineSearchError(null);
      setSearchArtistProfileOpen(false);
      setSearchOpenedCollection(null);
      setSearchShowAllSongs(false);
      try {
        const payload = await invoke<OnlineSearchPayload>(
          "saavn_search",
          { query: trimmed },
        );
        setSearchOnlineData(payload);
        setSearchArtistProfile(payload.topArtist);
      } catch (err) {
        setOnlineSearchError(
          err instanceof Error ? err.message : String(err),
        );
      } finally {
        setIsOnlineSearching(false);
      }
    },
    [isTauri],
  );

  useEffect(() => {
    const trimmed = searchQuery.trim();
    if (!trimmed) {
      setSearchOnlineData(null);
      setSearchArtistProfile(null);
      setSearchArtistProfileOpen(false);
      setSearchOpenedCollection(null);
      setOnlineSearchError(null);
      lastOnlineSearchedRef.current = "";
      return;
    }
    if (!isTauri || trimmed.length < 2) return;
    const timer = window.setTimeout(() => {
      void runOnlineSearch(trimmed);
    }, 420);
    return () => window.clearTimeout(timer);
  }, [searchQuery, isTauri, runOnlineSearch]);

  useEffect(() => {
    if (
      searchSubmitNonce > lastSearchSubmitNonceRef.current &&
      searchQuery.trim().length > 0
    ) {
      lastSearchSubmitNonceRef.current = searchSubmitNonce;
      void runOnlineSearch(searchQuery, true);
    }
  }, [searchSubmitNonce, searchQuery, runOnlineSearch]);

  useEffect(() => {
    try {
      localStorage.setItem(
        STORAGE_KEYS.sidebarCollapsed,
        String(sidebarCollapsed),
      );
    } catch {
      // ignore
    }
  }, [sidebarCollapsed]);

  useEffect(() => {
    writeJson(STORAGE_KEYS.themeFallback, settings.theme);
  }, [settings.theme]);

  useEffect(() => {
    writeJson(STORAGE_KEYS.playerSettings, playerSettings);
  }, [playerSettings]);

  useEffect(() => {
    writeJson(STORAGE_KEYS.activeTrackId, currentTrackId);
  }, [currentTrackId]);

  useEffect(() => {
    writeJson(STORAGE_KEYS.likedTracks, likedTrackIds);
  }, [likedTrackIds]);

  useEffect(() => {
    writeJson(STORAGE_KEYS.likedOriginMap, likedOriginMap);
  }, [likedOriginMap]);

  useEffect(() => {
    writeJson(STORAGE_KEYS.downloadedTracks, downloadedTrackIds);
  }, [downloadedTrackIds]);

  useEffect(() => {
    writeJson(STORAGE_KEYS.downloadedAlbums, downloadedAlbumIds);
  }, [downloadedAlbumIds]);

  useEffect(() => {
    writeJson(STORAGE_KEYS.eqEnabled, eqEnabled);
  }, [eqEnabled]);

  useEffect(() => {
    writeJson(STORAGE_KEYS.eqPreset, eqPreset);
  }, [eqPreset]);

  useEffect(() => {
    writeJson(STORAGE_KEYS.eqBands, eqBands);
  }, [eqBands]);

  useEffect(() => {
    writeJson(STORAGE_KEYS.playlists, playlists);
  }, [playlists]);

  useEffect(() => {
    writeJson(STORAGE_KEYS.volume, volume);
  }, [volume]);

  useEffect(() => {
    writeJson(STORAGE_KEYS.outputId, selectedOutputId);
  }, [selectedOutputId]);

  useEffect(() => {
    audioEngine.setVolume(volume);
  }, [volume]);

  useEffect(() => {
    audioEngine.setMuted(muted);
  }, [muted]);

  useEffect(() => {
    audioEngine.setEq(eqEnabled, eqBands);
  }, [eqEnabled, eqBands]);

  useEffect(() => {
    audioEngine.setReplayGain(playerSettings.replayGainEnabled);
  }, [playerSettings.replayGainEnabled]);

  const navigateTo = useCallback(
    (next: MainNavView) => {
      if (next !== "lyrics") {
        previousNonLyricsRef.current = next;
      }
      setMoreMenuOpen(false);
      setContextMenu(null);
      setHistory((prev) => {
        if (prev[historyIndex] === next) return prev;
        const sliced = prev.slice(0, historyIndex + 1);
        return [...sliced, next];
      });
      setHistoryIndex((idx) => {
        const current = history[idx];
        return current === next ? idx : idx + 1;
      });
    },
    [history, historyIndex],
  );

  const canGoBack = historyIndex > 0;
  const canGoForward = historyIndex < history.length - 1;

  const handleBack = useCallback(() => {
    setMoreMenuOpen(false);
    setContextMenu(null);
    setHistoryIndex((i) => Math.max(0, i - 1));
  }, []);

  const handleForward = useCallback(() => {
    setMoreMenuOpen(false);
    setContextMenu(null);
    setHistoryIndex((i) => Math.min(history.length - 1, i + 1));
  }, [history.length]);

  useEffect(() => {
    setTabFilterQuery("");
  }, [activeNav]);

  const topSearchQuery = activeNav === "search" ? searchQuery : tabFilterQuery;

  const handleTopSearchQueryChange = useCallback(
    (nextQuery: string) => {
      if (activeNav === "search") {
        setSearchQuery(nextQuery);
      } else {
        setTabFilterQuery(nextQuery);
      }
    },
    [activeNav],
  );

  const handleExitFullScreen = useCallback(() => {
    const target = previousNonLyricsRef.current;
    navigateTo(target === "lyrics" ? "library" : target);
  }, [navigateTo]);

  const handleSearchArtist = useCallback(
    (artistName: string) => {
      const trimmed = artistName.trim();
      if (!trimmed) return;
      setSearchQuery(trimmed);
      setTabFilterQuery("");
      setSearchSubmitNonce((n) => n + 1);
      navigateTo("search");
    },
    [navigateTo],
  );

  const registerTracksInSession = useCallback((incoming: Track[]) => {
    if (incoming.length === 0) return;
    const onlineItems = incoming.filter((t) => Boolean(t.isOnlineStream));
    const localItems = incoming.filter((t) => !t.isOnlineStream && Boolean(t.isLocal));

    if (onlineItems.length > 0) {
      setStreamTracks((prev) => {
        let changed = false;
        const next = { ...prev };
        for (const item of onlineItems) {
          if (!next[item.id]) {
            next[item.id] = item;
            changed = true;
          }
        }
        return changed ? next : prev;
      });
    }

    if (localItems.length > 0) {
      setTracks((prev) => {
        const map = new Map(prev.map((t) => [t.id, t]));
        let changed = false;
        for (const item of localItems) {
          if (!map.has(item.id)) {
            map.set(item.id, item);
            changed = true;
          }
        }
        return changed ? Array.from(map.values()) : prev;
      });
    }
  }, []);

  const [lyricsStatusById, setLyricsStatusById] = useState<
    Record<string, "loading" | "ready" | "empty">
  >({});
  const [lyricsMetaById, setLyricsMetaById] = useState<
    Record<string, { synced: boolean; source: string }>
  >({});
  const lyricsLoadingIdsRef = useRef<Set<string>>(new Set());

  const loadLyricsForTrack = useCallback(
    async (track: Track, force = false) => {
      if (!isTauri || !track.id || track.id === "empty-idle") return;
      if (lyricsLoadingIdsRef.current.has(track.id)) return;
      if (
        !force &&
        (lyricsStatusById[track.id] === "ready" ||
          lyricsStatusById[track.id] === "empty" ||
          track.lyrics.length > 1)
      ) {
        return;
      }

      lyricsLoadingIdsRef.current.add(track.id);
      setLyricsStatusById((prev) => ({ ...prev, [track.id]: "loading" }));
      try {
        const payload = await invoke<TrackLyricsPayload>("get_track_lyrics", {
          title: track.title,
          artist: track.artist,
          album: track.album,
          durationSec: Math.round(track.durationSec) || null,
          filePath: track.filePath || null,
          onlineId: track.onlineId || null,
        });
        const lines = Array.isArray(payload?.lines) ? payload.lines : [];
        const synced = Boolean(payload?.synced) && lines.length > 0;
        const source = payload?.source || "None";

        setLyricsMetaById((prev) => ({
          ...prev,
          [track.id]: { synced, source },
        }));
        setLyricsStatusById((prev) => ({
          ...prev,
          [track.id]: lines.length > 0 ? "ready" : "empty",
        }));

        if (lines.length > 0) {
          setStreamTracks((prev) =>
            prev[track.id]
              ? { ...prev, [track.id]: { ...prev[track.id], lyrics: lines } }
              : prev,
          );
          setTracks((prev) =>
            prev.map((t) =>
              t.id === track.id ? { ...t, lyrics: lines } : t,
            ),
          );
        }
      } catch {
        setLyricsStatusById((prev) => ({ ...prev, [track.id]: "empty" }));
      } finally {
        lyricsLoadingIdsRef.current.delete(track.id);
      }
    },
    [isTauri, lyricsStatusById],
  );

  const playTrack = useCallback(
    (track: Track, contextTracks?: Track[]) => {
      const toRegister = contextTracks ? [track, ...contextTracks] : [track];
      registerTracksInSession(toRegister);

      const sameTrack = track.id === currentTrackId;
      setCurrentTrackId(track.id);
      if (!sameTrack) {
        setElapsedSec(0);
      }
      setIsPlaying(true);

      if (contextTracks && contextTracks.length > 0) {
        const idx = contextTracks.findIndex((t) => t.id === track.id);
        const upcoming =
          idx >= 0
            ? [
                ...contextTracks.slice(idx + 1),
                ...contextTracks.slice(0, idx),
              ]
            : contextTracks.filter((t) => t.id !== track.id);
        setUpNextIds(upcoming.map((t) => t.id));
      } else {
        setUpNextIds((prev) => {
          const filtered = prev.filter((id) => id !== track.id);
          if (filtered.length > 0) return filtered;
          return tracks.filter((t) => t.id !== track.id).map((t) => t.id);
        });
      }

      audioEngine.loadAndPlay(track, true, sameTrack ? elapsedSec : 0);
      if (!sameTrack && playerSettings.crossfadeEnabled) {
        audioEngine.triggerCrossfade(playerSettings.crossfadeDuration);
      }


    },
    [
      registerTracksInSession,
      currentTrackId,
      elapsedSec,
      tracks,
      playerSettings.crossfadeEnabled,
      playerSettings.crossfadeDuration,
    ],
  );

  const handlePlayCollection = useCallback(
    (collectionTracks: Track[], withShuffle: boolean) => {
      if (collectionTracks.length === 0) return;
      const ordered = [...collectionTracks];
      if (withShuffle) {
        for (let i = ordered.length - 1; i > 0; i -= 1) {
          const j = Math.floor(Math.random() * (i + 1));
          [ordered[i], ordered[j]] = [ordered[j], ordered[i]];
        }
        setShuffle(true);
      }
      playTrack(ordered[0], ordered);
    },
    [playTrack],
  );

  const handleTogglePlay = useCallback(() => {
    setIsPlaying((prev) => {
      const next = !prev;
      if (next) {
        audioEngine.loadAndPlay(currentTrack, true, elapsedSec);
      } else {
        audioEngine.setPlaying(false, currentTrack);
      }
      return next;
    });
  }, [currentTrack, elapsedSec]);

  const handleNext = useCallback(() => {
    if (repeat === "one") {
      setElapsedSec(0);
      audioEngine.loadAndPlay(currentTrack, true, 0);
      setIsPlaying(true);
      return;
    }

    if (upNextTracks.length > 0) {
      const nextTrack = shuffle
        ? upNextTracks[Math.floor(Math.random() * upNextTracks.length)]
        : upNextTracks[0];
      const remaining = upNextTracks.filter((t) => t.id !== nextTrack.id);
      setCurrentTrackId(nextTrack.id);
      setElapsedSec(0);
      setIsPlaying(true);
      setUpNextIds(
        repeat === "all"
          ? [...remaining.map((t) => t.id), currentTrack.id]
          : remaining.map((t) => t.id),
      );
      audioEngine.loadAndPlay(nextTrack, true, 0);
      if (playerSettings.crossfadeEnabled) {
        audioEngine.triggerCrossfade(playerSettings.crossfadeDuration);
      }
      return;
    }

    const pool = localOnlyTracks.length > 0 ? localOnlyTracks : Object.values(streamTracks);
    const idx = pool.findIndex((t) => t.id === currentTrack.id);
    const nextIdx =
      pool.length === 0
        ? 0
        : shuffle
          ? Math.floor(Math.random() * pool.length)
          : (idx + 1) % pool.length;
    const nextTrack = pool[nextIdx] ?? pool[0];
    if (nextTrack) {
      playTrack(nextTrack);
    }
  }, [
    repeat,
    upNextTracks,
    shuffle,
    currentTrack,
    tracks,
    playTrack,
    playerSettings.crossfadeEnabled,
    playerSettings.crossfadeDuration,
  ]);

  const handlePrev = useCallback(() => {
    if (elapsedSec > 4) {
      setElapsedSec(0);
      audioEngine.seek(0);
      return;
    }
    const pool = localOnlyTracks.length > 0 ? localOnlyTracks : Object.values(streamTracks);
    const idx = pool.findIndex((t) => t.id === currentTrack.id);
    const prevIdx = pool.length === 0 ? 0 : (idx - 1 + pool.length) % pool.length;
    const prevTrack = pool[prevIdx] ?? pool[0];
    if (prevTrack) {
      playTrack(prevTrack);
    }
  }, [elapsedSec, tracks, currentTrack.id, playTrack]);

  const handleSeek = useCallback(
    (sec: number) => {
      const clamped = Math.max(0, Math.min(currentTrack.durationSec, sec));
      setElapsedSec(clamped);
      audioEngine.seek(clamped);
    },
    [currentTrack.durationSec],
  );

  const handleNextRef = useRef(handleNext);
  handleNextRef.current = handleNext;

  useEffect(() => {
    if (!isPlaying) return;
    let lastTs = performance.now();
    const timer = window.setInterval(() => {
      const now = performance.now();
      const dt = (now - lastTs) / 1000;
      lastTs = now;

      const audioNow = audioEngine.getCurrentPlaybackTime();
      const audioEnded = audioEngine.isPlaybackEnded();
      setElapsedSec((prev) => {
        const next = audioNow !== null ? audioNow : prev + dt;
        if (audioEnded || next >= currentTrack.durationSec) {
          if (sleepTimerMode === "end_of_track") {
            setIsPlaying(false);
            audioEngine.setPlaying(false, currentTrack);
            setSleepTimerMode("off");
            setSleepSecondsLeft(null);
            showToast("Sleep timer paused playback at end of track");
            return currentTrack.durationSec;
          }
          window.setTimeout(() => handleNextRef.current(), 0);
          return 0;
        }
        return next;
      });
    }, 150);

    return () => window.clearInterval(timer);
  }, [isPlaying, currentTrack, sleepTimerMode, showToast]);

  useEffect(() => {
    if (
      sleepTimerMode === "off" ||
      sleepTimerMode === "end_of_track" ||
      sleepSecondsLeft === null
    ) {
      audioEngine.setFadeMultiplier(1);
      return;
    }

    if (sleepSecondsLeft <= 5) {
      audioEngine.setFadeMultiplier(Math.max(0.05, sleepSecondsLeft / 5));
    } else {
      audioEngine.setFadeMultiplier(1);
    }

    const timer = window.setInterval(() => {
      setSleepSecondsLeft((prev) => {
        if (prev === null) return null;
        if (prev <= 1) {
          setIsPlaying(false);
          audioEngine.setPlaying(false, currentTrack);
          audioEngine.setFadeMultiplier(1);
          setSleepTimerMode("off");
          showToast("Sleep timer paused playback");
          return null;
        }
        return prev - 1;
      });
    }, 1000);

    return () => window.clearInterval(timer);
  }, [sleepTimerMode, sleepSecondsLeft, currentTrack, showToast]);

  const handleSetSleepTimer = useCallback(
    (mode: SleepTimerMode) => {
      setSleepTimerMode(mode);
      if (mode === "off" || mode === "end_of_track") {
        setSleepSecondsLeft(null);
        audioEngine.setFadeMultiplier(1);
      } else {
        setSleepSecondsLeft(SLEEP_DURATION_MAP[mode]);
      }
      showToast(
        mode === "off"
          ? "Sleep timer turned off"
          : mode === "end_of_track"
            ? "Playback will pause after this track"
            : `Sleep timer set for ${mode}`,
      );
    },
    [showToast],
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName;
      if (
        tag === "INPUT" ||
        tag === "TEXTAREA" ||
        tag === "SELECT" ||
        target?.isContentEditable
      ) {
        return;
      }

      if (e.code === "Space") {
        e.preventDefault();
        handleTogglePlay();
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        handleSeek(elapsedSec + 5);
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        handleSeek(elapsedSec - 5);
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        setMuted(false);
        setVolume((v) => Math.min(1, +(v + 0.05).toFixed(2)));
      } else if (e.key === "ArrowDown") {
        e.preventDefault();
        setVolume((v) => Math.max(0, +(v - 0.05).toFixed(2)));
      } else if (e.key.toLowerCase() === "e" && !e.ctrlKey && !e.metaKey) {
        e.preventDefault();
        navigateTo(activeNav === "equalizer" ? "home" : "equalizer");
      } else if (e.key.toLowerCase() === "l" && !e.ctrlKey && !e.metaKey) {
        e.preventDefault();
        if (activeNav === "lyrics") {
          handleExitFullScreen();
        } else {
          navigateTo("lyrics");
        }
      }
    };
    const onDesktopGuardKeyDown = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      const mod = e.ctrlKey || e.metaKey;

      if (e.key === "F12" || e.key === "F5" || e.key === "F3" || e.key === "F7") {
        e.preventDefault();
        e.stopPropagation();
        return;
      }

      if (mod && e.shiftKey && (k === "i" || k === "j" || k === "c" || k === "k" || k === "e")) {
        e.preventDefault();
        e.stopPropagation();
        return;
      }

      if (
        mod &&
        !e.altKey &&
        (k === "u" ||
          k === "p" ||
          k === "s" ||
          k === "r" ||
          k === "g" ||
          k === "h" ||
          k === "d" ||
          k === "w" ||
          k === "t" ||
          k === "n")
      ) {
        e.preventDefault();
        e.stopPropagation();
        return;
      }

      if (mod && (e.key === "=" || e.key === "+" || e.key === "-" || e.key === "_" || e.key === "0")) {
        e.preventDefault();
        e.stopPropagation();
        return;
      }

      if (e.altKey && e.key === "ArrowLeft") {
        e.preventDefault();
        handleBack();
      } else if (e.altKey && e.key === "ArrowRight") {
        e.preventDefault();
        handleForward();
      }
    };

    const onDocContextMenu = (e: globalThis.MouseEvent) => {
      e.preventDefault();
    };

    const onDocDragStart = (e: DragEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target || target.tagName === "IMG" || !target.closest('[draggable="true"]')) {
        e.preventDefault();
      }
    };

    const onWheelZoom = (e: WheelEvent) => {
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
      }
    };

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keydown", onDesktopGuardKeyDown, { capture: true });
    window.addEventListener("wheel", onWheelZoom, { passive: false });
    document.addEventListener("contextmenu", onDocContextMenu);
    document.addEventListener("dragstart", onDocDragStart);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keydown", onDesktopGuardKeyDown, { capture: true });
      window.removeEventListener("wheel", onWheelZoom);
      document.removeEventListener("contextmenu", onDocContextMenu);
      document.removeEventListener("dragstart", onDocDragStart);
    };
  }, [
    handleTogglePlay,
    handleSeek,
    elapsedSec,
    navigateTo,
    activeNav,
    handleExitFullScreen,
    handleBack,
    handleForward,
  ]);

  const persistSettings = async (next: AppSettings) => {
    setSettings(next);
    if (!isTauri) return;
    try {
      const saved = await invoke<AppSettings>("save_settings", {
        newSettings: next,
      });
      setSettings(saved);
    } catch {
      // ignore in browser dev mode
    }
  };

  const handleToggleThemeQuick = () => {
    const nextTheme = resolvedTheme === "dark" ? "light" : "dark";
    void persistSettings({ ...settings, theme: nextTheme });
  };

  const findMatchingLocalTrackForTrack = useCallback(
    (candidate: Track): Track | undefined => {
      if (candidate.isLocal && candidate.filePath) return candidate;
      const titleKey = normalizeMatchKey(candidate.title);
      const artistKey = normalizeMatchKey(
        candidate.artist.split(",")[0] || candidate.artist,
      );
      const albumKey = normalizeMatchKey(candidate.album || "");
      return localOnlyTracks.find((t) => {
        if (!t.isLocal || !t.filePath) return false;
        if (normalizeMatchKey(t.title) !== titleKey) return false;
        const aOk = !artistKey || normalizeMatchKey(t.artist).includes(artistKey);
        const albOk = !albumKey || normalizeMatchKey(t.album) === albumKey;
        return aOk || albOk;
      });
    },
    [localOnlyTracks],
  );

  const toggleLikeTrack = useCallback(
    (trackId: string) => {
      if (!isTauri) {
        setLikedTrackIds((prev) =>
          prev.includes(trackId)
            ? prev.filter((id) => id !== trackId)
            : [...prev, trackId],
        );
        return;
      }

      const target = allTrackLookup.get(trackId);
      const localMatch = target
        ? findMatchingLocalTrackForTrack(target)
        : tracks.find((t) => t.id === trackId && t.isLocal && t.filePath);

      if (localMatch && localMatch.filePath) {
        const oldId = localMatch.id;
        const oldFilePath = localMatch.filePath;
        const inLikedNow =
          localMatch.folderName?.trim().toLowerCase() === "liked" ||
          likedTrackIds.includes(oldId) ||
          likedTrackIds.includes(trackId);
        const toLiked = !inLikedNow;

        void (async () => {
          const isCurrentFile =
            Boolean(currentTrack.filePath) &&
            currentTrack.filePath!.toLowerCase() === oldFilePath.toLowerCase();
          const wasPlaying = isCurrentFile && isPlayingRef.current;
          const resumeSec = isCurrentFile ? elapsedSec : 0;

          if (isCurrentFile) {
            audioEngine.releaseAudioSource();
          }

          try {
            const res = await invoke<MoveLikedTrackResult>(
              "toggle_track_liked_folder",
              {
                filePath: oldFilePath,
                toLiked,
                downloadRoot:
                  playerSettings.downloadLocation || defaultMusicDir || null,
                extraRoots: playerSettings.musicFolders.map((f) => f.path),
                restoreFolderPath:
                  likedOriginMap[oldFilePath.toLowerCase()] ?? null,
                artist: localMatch.artist,
                album: localMatch.album,
                title: localMatch.title,
              },
            );

            const newId = hashFilePath(res.newFilePath);
            const updatedTrack: Track = {
              ...localMatch,
              id: newId,
              filePath: res.newFilePath,
              folderPath: res.newFolderPath,
              folderName: res.newFolderName,
              localUrl: convertFileSrc(res.newFilePath),
            };

            setLikedOriginMap((prev) => {
              const next = { ...prev };
              delete next[oldFilePath.toLowerCase()];
              if (res.movedToLiked && res.previousFolderPath) {
                next[res.newFilePath.toLowerCase()] = res.previousFolderPath;
              }
              return next;
            });

            setTracks((prev) =>
              prev.map((t) => (t.id === oldId ? updatedTrack : t)),
            );

            if (oldId !== newId) {
              setPlaylists((prev) =>
                prev.map((pl) =>
                  pl.trackIds.includes(oldId)
                    ? {
                        ...pl,
                        trackIds: pl.trackIds.map((id) =>
                          id === oldId ? newId : id,
                        ),
                      }
                    : pl,
                ),
              );
              setUpNextIds((prev) =>
                prev.map((id) => (id === oldId ? newId : id)),
              );
              if (currentTrackIdRef.current === oldId || isCurrentFile) {
                setCurrentTrackId(newId);
              }
            }

            setLikedTrackIds((prev) => {
              const cleaned = prev.filter(
                (id) => id !== oldId && id !== newId && id !== trackId,
              );
              if (toLiked) {
                const extras = trackId !== newId ? [newId, trackId] : [newId];
                return [...cleaned, ...extras];
              }
              return cleaned;
            });

            if (isCurrentFile) {
              audioEngine.loadAndPlay(updatedTrack, wasPlaying, resumeSec);
            }

            showToast(
              res.movedToLiked
                ? `Moved "${localMatch.title}" to Liked folder`
                : `Removed "${localMatch.title}" from Liked folder`,
            );
            void scanLocalMusicLibrary(false);
          } catch (err) {
            if (isCurrentFile) {
              audioEngine.loadAndPlay(localMatch, wasPlaying, resumeSec);
            }
            showToast(
              err instanceof Error
                ? err.message
                : `Could not update Liked folder for "${localMatch.title}"`,
            );
          }
        })();
        return;
      }

      // Online-only stream track: liking downloads directly into Liked folder
      if (target && target.isOnlineStream && (target.streamUrl || target.localUrl)) {
        const currentlyLiked = likedTrackIds.includes(trackId);
        if (currentlyLiked) {
          setLikedTrackIds((prev) => prev.filter((id) => id !== trackId));
          return;
        }
        const songId = target.onlineId || target.id.replace(/^saavn-/, "");
        setLikedTrackIds((prev) =>
          prev.includes(trackId) ? prev : [...prev, trackId],
        );
        void (async () => {
          setDownloadingIds((prev) =>
            prev.includes(songId) ? prev : [...prev, songId],
          );
          try {
            await invoke<DownloadedFileResult>("download_saavn_track", {
              track: {
                id: songId,
                title: target.title,
                artist: target.artist,
                album: target.album,
                streamUrl: target.streamUrl || target.localUrl || "",
                streamUrl160: target.streamUrl160 || "",
                streamUrl96: target.streamUrl96 || "",
                artworkUrl: target.artworkUrl || null,
                year: target.year || null,
                albumArtist: target.artist.split(",")[0]?.trim() || null,
              },
              downloadRoot:
                playerSettings.downloadLocation || defaultMusicDir || null,
              categoryFolder: "__flat__",
              collectionFolder: "Liked",
              trackIndex: null,
            });
            setDownloadedTrackIds((prev) =>
              prev.includes(trackId) ? prev : [...prev, trackId],
            );
            flashJustDownloaded(trackId);
            showToast(`Saved "${target.title}" to Liked folder`);
            void scanLocalMusicLibrary(false);
          } catch (err) {
            setLikedTrackIds((prev) => prev.filter((id) => id !== trackId));
            showToast(
              err instanceof Error
                ? err.message
                : `Could not save "${target.title}" to Liked folder`,
            );
          } finally {
            setDownloadingIds((prev) => prev.filter((id) => id !== songId));
          }
        })();
        return;
      }

      setLikedTrackIds((prev) =>
        prev.includes(trackId)
          ? prev.filter((id) => id !== trackId)
          : [...prev, trackId],
      );
    },
    [
      isTauri,
      allTrackLookup,
      findMatchingLocalTrackForTrack,
      tracks,
      likedTrackIds,
      currentTrack.filePath,
      elapsedSec,
      playerSettings.downloadLocation,
      playerSettings.musicFolders,
      defaultMusicDir,
      likedOriginMap,
      scanLocalMusicLibrary,
      showToast,
      flashJustDownloaded,
    ],
  );

  const toggleDownloadTrack = (trackId: string) => {
    if (!downloadedTrackIds.includes(trackId)) {
      flashJustDownloaded(trackId);
    }
    setDownloadedTrackIds((prev) => {
      const exists = prev.includes(trackId);
      showToast(exists ? "Removed offline copy" : "Downloaded for offline use");
      return exists ? prev.filter((id) => id !== trackId) : [...prev, trackId];
    });
  };

  const toggleDownloadAlbum = (albumId: string) => {
    setDownloadedAlbumIds((prev) => {
      const exists = prev.includes(albumId);
      showToast(
        exists ? "Removed offline album" : "Album queued for offline playback",
      );
      return exists ? prev.filter((id) => id !== albumId) : [...prev, albumId];
    });
  };

  /* Real Saavn CDN Download into OS User Music / Configured Download Folder */
  const handleDownloadOnlineTrack = useCallback(
    async (
      song: OnlineTrack,
      opts?: {
        categoryFolder?: string;
        collectionFolder?: string;
        trackIndex?: number;
      },
    ) => {
      const trackId = `saavn-${song.id}`;
      registerTracksInSession([
        onlineTrackToTrack(song, 0, playerSettings.outputQuality),
      ]);

      if (!isTauri) {
        toggleDownloadTrack(trackId);
        return;
      }

      setDownloadingIds((prev) =>
        prev.includes(song.id) ? prev : [...prev, song.id],
      );
      try {
        const res = await invoke<DownloadedFileResult>("download_saavn_track", {
          track: {
            id: song.id,
            title: song.title,
            artist: song.artist,
            album: song.album,
            streamUrl: song.streamUrl,
            streamUrl160: song.streamUrl160,
            streamUrl96: song.streamUrl96,
            artworkUrl: song.artworkUrl || null,
            year: song.year || null,
            albumArtist: song.artist.split(",")[0]?.trim() || null,
          },
          downloadRoot:
            playerSettings.downloadLocation || defaultMusicDir || null,
          categoryFolder: opts?.categoryFolder ?? null,
          collectionFolder: opts?.collectionFolder ?? null,
          trackIndex: opts?.trackIndex ?? null,
        });

        setDownloadedTrackIds((prev) =>
          prev.includes(trackId) ? prev : [...prev, trackId],
        );
        flashJustDownloaded(trackId);
        showToast(
          `Saved "${song.title}" (${res.qualityLabel}) in ${res.folderName}`,
        );
        void scanLocalMusicLibrary(false);
      } catch (err) {
        showToast(
          err instanceof Error ? err.message : `Failed downloading ${song.title}`,
        );
      } finally {
        setDownloadingIds((prev) => prev.filter((id) => id !== song.id));
      }
    },
    [
      isTauri,
      playerSettings.outputQuality,
      playerSettings.downloadLocation,
      defaultMusicDir,
      flashJustDownloaded,
      registerTracksInSession,
      scanLocalMusicLibrary,
      showToast,
    ],
  );

  const handleCancelLinkImport = useCallback(() => {
    linkImportAbortRef.current = true;
    setLinkImportSession((prev) => ({
      ...prev,
      status: prev.items.length > 0 ? "done" : "idle",
    }));
  }, []);

  const handleStartLinkImport = useCallback(
    async (rawUrl: string) => {
      const trimmed = rawUrl.trim();
      if (!trimmed) return;
      linkImportAbortRef.current = false;

      setLinkImportSession({
        url: trimmed,
        sourceKind: trimmed.includes("spotify.com")
          ? "Spotify"
          : trimmed.includes("youtube.com") || trimmed.includes("youtu.be")
            ? "YouTube"
            : "Link",
        title: "",
        folderName: "",
        targetFolderPath: "",
        status: "resolving",
        error: null,
        items: [],
      });

      if (!isTauri) {
        setLinkImportSession((prev) => ({
          ...prev,
          status: "error",
          error: "Link downloading requires the desktop app.",
        }));
        return;
      }

      try {
        const resolved = await invoke<ResolvedImportPayload>(
          "resolve_import_link",
          { url: trimmed },
        );
        if (linkImportAbortRef.current) return;

        const baseDir = (
          playerSettings.downloadLocation ||
          defaultMusicDir ||
          "Music"
        ).replace(/[\\/]+$/, "");
        const targetFolderPath = `${baseDir}\\${resolved.folderName}\\`;

        const initialItems = resolved.tracks.map((t, i) => ({
          id: `imp-${Date.now()}-${i}`,
          title: t.title,
          artist: t.artist,
          album: t.album,
          artworkUrl: t.artworkUrl,
          durationSec: t.durationSec,
          stage: "queued" as const,
          progressPct: 0,
          matchedTrack: t.matchedTrack,
        }));

        setLinkImportSession({
          url: trimmed,
          sourceKind: resolved.sourceKind,
          title: resolved.title,
          folderName: resolved.folderName,
          targetFolderPath,
          status: "importing",
          error: null,
          items: initialItems,
        });

        let savedCount = 0;
        for (let i = 0; i < initialItems.length; i += 1) {
          if (linkImportAbortRef.current) break;
          const cur = initialItems[i];
          if (!cur.matchedTrack) {
            setLinkImportSession((prev) => ({
              ...prev,
              items: prev.items.map((it) =>
                it.id === cur.id
                  ? {
                      ...it,
                      stage: "failed",
                      error: "No matching track available",
                    }
                  : it,
              ),
            }));
            continue;
          }

          setLinkImportSession((prev) => ({
            ...prev,
            items: prev.items.map((it) =>
              it.id === cur.id
                ? { ...it, stage: "downloading", progressPct: 16 }
                : it,
            ),
          }));

          const tick = window.setInterval(() => {
            setLinkImportSession((prev) => ({
              ...prev,
              items: prev.items.map((it) =>
                it.id === cur.id && it.stage === "downloading"
                  ? { ...it, progressPct: Math.min(84, it.progressPct + 14) }
                  : it,
              ),
            }));
          }, 260);

          try {
            const song = cur.matchedTrack;
            const res = await invoke<DownloadedFileResult>(
              "download_saavn_track",
              {
                track: {
                  id: song.id,
                  title: song.title,
                  artist: song.artist,
                  album: song.album,
                  streamUrl: song.streamUrl,
                  streamUrl160: song.streamUrl160,
                  streamUrl96: song.streamUrl96,
                  artworkUrl: song.artworkUrl || cur.artworkUrl || null,
                  year: song.year || null,
                  albumArtist: song.artist.split(",")[0]?.trim() || null,
                },
                downloadRoot:
                  playerSettings.downloadLocation || defaultMusicDir || null,
                categoryFolder: "__flat__",
                collectionFolder: resolved.folderName,
                trackIndex: i,
              },
            );
            window.clearInterval(tick);

            setLinkImportSession((prev) => ({
              ...prev,
              items: prev.items.map((it) =>
                it.id === cur.id
                  ? { ...it, stage: "moving", progressPct: 94 }
                  : it,
              ),
            }));

            await new Promise((r) => window.setTimeout(r, 180));

            savedCount += 1;
            const trackId = `saavn-${song.id}`;
            setDownloadedTrackIds((prev) =>
              prev.includes(trackId) ? prev : [...prev, trackId],
            );

            setLinkImportSession((prev) => ({
              ...prev,
              items: prev.items.map((it) =>
                it.id === cur.id
                  ? {
                      ...it,
                      stage: "added",
                      progressPct: 100,
                      savedFilePath: res.filePath,
                    }
                  : it,
              ),
            }));
          } catch (err) {
            window.clearInterval(tick);
            setLinkImportSession((prev) => ({
              ...prev,
              items: prev.items.map((it) =>
                it.id === cur.id
                  ? {
                      ...it,
                      stage: "failed",
                      error:
                        err instanceof Error ? err.message : "Download failed",
                    }
                  : it,
              ),
            }));
          }
        }

        setLinkImportSession((prev) => ({
          ...prev,
          status: "done",
        }));
        if (savedCount > 0) {
          showToast(
            `Imported ${savedCount} track(s) into ${resolved.folderName}`,
          );
          void scanLocalMusicLibrary(false);
        }
      } catch (err) {
        setLinkImportSession((prev) => ({
          ...prev,
          status: "error",
          error:
            err instanceof Error
              ? err.message
              : "Could not resolve that link.",
        }));
      }
    },
    [isTauri, playerSettings.downloadLocation, defaultMusicDir, scanLocalMusicLibrary, showToast],
  );

  const handleDownloadOnlineCollection = useCallback(
    async (details: OnlineCollectionDetails) => {
      if (details.songs.length === 0) return;

      const batchKey = `col-${details.id}`;
      setDownloadingIds((prev) =>
        prev.includes(batchKey) ? prev : [...prev, batchKey],
      );

      registerTracksInSession(
        details.songs.map((s, idx) =>
          onlineTrackToTrack(s, idx, playerSettings.outputQuality),
        ),
      );

      if (!isTauri) {
        setDownloadedAlbumIds((prev) =>
          prev.includes(`saavn-col-${details.id}`)
            ? prev
            : [...prev, `saavn-col-${details.id}`],
        );
        flashJustDownloaded(batchKey);
        setDownloadingIds((prev) => prev.filter((id) => id !== batchKey));
        showToast(`Marked "${details.title}" as offline`);
        return;
      }

      const categoryFolder =
        details.kind === "playlist"
          ? "Playlists"
          : details.artist.split(",")[0]?.trim() || "Albums";

      let okCount = 0;
      const newTrackIds: string[] = [];

      for (let i = 0; i < details.songs.length; i += 1) {
        const song = details.songs[i];
        setDownloadingIds((prev) =>
          prev.includes(song.id) ? prev : [...prev, song.id],
        );

        try {
          await invoke<DownloadedFileResult>("download_saavn_track", {
            track: {
              id: song.id,
              title: song.title,
              artist: song.artist,
              album: song.album,
              streamUrl: song.streamUrl,
              streamUrl160: song.streamUrl160,
              streamUrl96: song.streamUrl96,
              artworkUrl: song.artworkUrl || null,
              year: song.year || null,
              albumArtist: details.artist.split(",")[0]?.trim() || song.artist.split(",")[0]?.trim() || null,
            },
            downloadRoot:
              playerSettings.downloadLocation || defaultMusicDir || null,
            categoryFolder,
            collectionFolder: details.title,
            trackIndex: i,
          });
          okCount += 1;
          const trackId = `saavn-${song.id}`;
          newTrackIds.push(trackId);
          setDownloadedTrackIds((prev) =>
            prev.includes(trackId) ? prev : [...prev, trackId],
          );
          flashJustDownloaded(trackId);
        } catch {
          // continue downloading remaining songs in album/playlist
        } finally {
          setDownloadingIds((prev) => prev.filter((id) => id !== song.id));
        }
      }

      setDownloadingIds((prev) => prev.filter((id) => id !== batchKey));

      if (newTrackIds.length > 0) {
        setDownloadedTrackIds((prev) =>
          Array.from(new Set([...prev, ...newTrackIds])),
        );
      }
      if (okCount > 0) {
        setDownloadedAlbumIds((prev) =>
          prev.includes(`saavn-col-${details.id}`)
            ? prev
            : [...prev, `saavn-col-${details.id}`],
        );
        flashJustDownloaded(batchKey);
        showToast(
          `Saved ${okCount}/${details.songs.length} songs into ${categoryFolder}\\${details.title}`,
        );
        void scanLocalMusicLibrary(false);
      } else {
        showToast(`Could not download tracks for "${details.title}"`);
      }
    },
    [
      isTauri,
      playerSettings.outputQuality,
      playerSettings.downloadLocation,
      defaultMusicDir,
      flashJustDownloaded,
      registerTracksInSession,
      scanLocalMusicLibrary,
      showToast,
    ],
  );

  /* Permanent Delete (Direct Windows File Deletion, No Recycle Bin) */

  const requestDeleteOnlineCollection = useCallback(
    (col: {
      id: string;
      kind: "album" | "playlist";
      title: string;
      artist: string;
      songCount?: number;
      songIds?: string[];
      songTitles?: string[];
    }) => {
      const targetKey = normalizeMatchKey(col.title);
      const primaryArtistKey = normalizeMatchKey(
        col.artist.split(",")[0] || col.artist,
      );
      const matchedLocalTracks = tracks.filter((t) => {
        if (!t.isLocal) return false;
        const fKey = normalizeMatchKey(t.folderName || "");
        const aKey = normalizeMatchKey(t.album || "");
        if (fKey === targetKey) return true;
        if (aKey === targetKey) {
          if (col.kind === "playlist" || !primaryArtistKey) return true;
          return normalizeMatchKey(t.artist).includes(primaryArtistKey);
        }
        return false;
      });
      const matchedFolders = libraryFolders.filter(
        (f) => f.isLocalScanned && normalizeMatchKey(f.name) === targetKey,
      );
      const folderPaths = Array.from(
        new Set([
          ...matchedFolders.map((f) => f.path),
          ...matchedLocalTracks
            .map((t) => t.folderPath)
            .filter((p): p is string => Boolean(p)),
        ]),
      );
      const filePaths = Array.from(
        new Set(
          matchedLocalTracks
            .map((t) => t.filePath)
            .filter((p): p is string => Boolean(p)),
        ),
      );
      const trackIdsToRemove = Array.from(
        new Set([
          ...(col.songIds ?? []).map((id) => `saavn-${id}`),
          ...matchedLocalTracks.map((t) => t.id),
        ]),
      );
      const baseRoot = (
        playerSettings.downloadLocation ||
        defaultMusicDir ||
        "Music"
      ).replace(/[\\/]+$/, "");
      const catFolder =
        col.kind === "playlist"
          ? "Playlists"
          : col.artist.split(",")[0]?.trim() || "Albums";
      const locationHint =
        folderPaths[0] || `${baseRoot}\\${catFolder}\\${col.title}`;
      const countLabel =
        col.songCount && col.songCount > 0
          ? ` · ${col.songCount} songs`
          : matchedLocalTracks.length > 0
            ? ` · ${matchedLocalTracks.length} songs`
            : "";

      setDeleteConfirmTarget({
        kind: "collection",
        title: col.title,
        subtitle: `${col.kind === "playlist" ? "Playlist" : "Album"}${countLabel}`,
        artist: col.artist,
        album: col.title,
        collectionKind: col.kind,
        collectionId: col.id,
        songIds: col.songIds ?? [],
        songTitles: col.songTitles ?? [],
        filePaths,
        folderPaths,
        trackIdsToRemove,
        locationHint,
      });
    },
    [tracks, libraryFolders, playerSettings.downloadLocation, defaultMusicDir],
  );

  const requestDeleteOnlineTrack = useCallback(
    (song: OnlineTrack) => {
      const titleKey = normalizeMatchKey(song.title);
      const primaryArtistKey = normalizeMatchKey(
        song.artist.split(",")[0] || song.artist,
      );
      const albumKey = normalizeMatchKey(song.album || "");
      const matchedLocalTracks = tracks.filter((t) => {
        if (!t.isLocal) return false;
        if (normalizeMatchKey(t.title) !== titleKey) return false;
        const artistMatches =
          !primaryArtistKey ||
          normalizeMatchKey(t.artist).includes(primaryArtistKey);
        const albumMatches =
          !albumKey || normalizeMatchKey(t.album) === albumKey;
        return artistMatches || albumMatches;
      });
      const filePaths = Array.from(
        new Set(
          matchedLocalTracks
            .map((t) => t.filePath)
            .filter((p): p is string => Boolean(p)),
        ),
      );
      const baseRoot = (
        playerSettings.downloadLocation ||
        defaultMusicDir ||
        "Music"
      ).replace(/[\\/]+$/, "");
      const primaryArtist = song.artist.split(",")[0]?.trim() || "Unknown Artist";
      const albumName = song.album?.trim() || "Singles";
      const locationHint =
        filePaths[0] || `${baseRoot}\\${primaryArtist}\\${albumName}\\${song.title}.m4a`;

      setDeleteConfirmTarget({
        kind: "track",
        title: song.title,
        subtitle: `${song.artist} · ${song.album}`,
        artist: song.artist,
        album: song.album,
        songIds: [song.id],
        songTitles: [song.title],
        filePaths,
        folderPaths: [],
        trackIdsToRemove: [
          `saavn-${song.id}`,
          ...matchedLocalTracks.map((t) => t.id),
        ],
        locationHint,
      });
    },
    [tracks, playerSettings.downloadLocation, defaultMusicDir],
  );

  const requestDeleteLocalTrack = useCallback((track: Track) => {
    setDeleteConfirmTarget({
      kind: "track",
      title: track.title,
      subtitle: `${track.artist} · ${track.folderName || track.album}`,
      artist: track.artist,
      album: track.album,
      songIds: track.onlineId ? [track.onlineId] : [],
      songTitles: [track.title],
      filePaths: track.filePath ? [track.filePath] : [],
      folderPaths: [],
      trackIdsToRemove: [
        track.id,
        ...(track.onlineId ? [`saavn-${track.onlineId}`] : []),
      ],
      locationHint: track.filePath || track.folderPath || "",
    });
  }, []);

  const requestDeleteLocalFolder = useCallback(
    (folder: LibraryFolder) => {
      const folderTracks = folder.trackIds
        .map((id) => tracks.find((t) => t.id === id))
        .filter((t): t is Track => Boolean(t));
      const filePaths = folderTracks
        .map((t) => t.filePath)
        .filter((p): p is string => Boolean(p));
      const firstArtist = folderTracks[0]?.artist || folder.name;
      setDeleteConfirmTarget({
        kind: "collection",
        title: folder.name,
        subtitle: `Folder · ${folderTracks.length} songs`,
        artist: firstArtist,
        album: folder.name,
        collectionKind: "album",
        songIds: [],
        songTitles: folderTracks.map((t) => t.title),
        filePaths,
        folderPaths: [folder.path],
        trackIdsToRemove: folder.trackIds,
        locationHint: folder.path,
      });
    },
    [tracks],
  );

  const requestDeleteHomeAlbum = useCallback(
    (album: { title: string; artist: string; tracks: Track[] }) => {
      const folderPaths = Array.from(
        new Set(
          album.tracks
            .map((t) => t.folderPath)
            .filter((p): p is string => Boolean(p)),
        ),
      );
      const filePaths = Array.from(
        new Set(
          album.tracks
            .map((t) => t.filePath)
            .filter((p): p is string => Boolean(p)),
        ),
      );
      setDeleteConfirmTarget({
        kind: "collection",
        title: album.title,
        subtitle: `Album · ${album.tracks.length} songs`,
        artist: album.artist,
        album: album.title,
        collectionKind: "album",
        songIds: [],
        songTitles: album.tracks.map((t) => t.title),
        filePaths,
        folderPaths,
        trackIdsToRemove: album.tracks.map((t) => t.id),
        locationHint: folderPaths[0] || filePaths[0] || "",
      });
    },
    [],
  );

  const handleConfirmPermanentDelete = useCallback(async () => {
    const target = deleteConfirmTarget;
    if (!target || isDeletingFiles) return;

    setIsDeletingFiles(true);
    try {
      const removeIdSet = new Set(target.trackIdsToRemove);
      const deletedFileSet = new Set(
        target.filePaths.map((p) => p.toLowerCase()),
      );
      const deletedFolderSet = new Set(
        target.folderPaths.map((p) => p.toLowerCase()),
      );

      // Release Windows file handle before deleting if currently loaded/playing
      const currentIsTargeted =
        removeIdSet.has(currentTrack.id) ||
        Boolean(
          currentTrack.filePath &&
            deletedFileSet.has(currentTrack.filePath.toLowerCase()),
        ) ||
        Boolean(
          currentTrack.folderPath &&
            deletedFolderSet.has(currentTrack.folderPath.toLowerCase()),
        );

      if (currentIsTargeted) {
        audioEngine.releaseAudioSource();
        setIsPlaying(false);
        setElapsedSec(0);
      }

      let deletedCount = 0;
      let actualDeletedFiles: string[] = [];
      if (isTauri) {
        const req: DeleteTargetRequest = {
          kind: target.kind,
          title: target.title,
          artist: target.artist,
          album: target.album,
          collectionKind: target.collectionKind ?? null,
          downloadRoot:
            playerSettings.downloadLocation || defaultMusicDir || null,
          extraRoots: playerSettings.musicFolders.map((f) => f.path),
          filePaths: target.filePaths,
          folderPaths: target.folderPaths,
          songTitles: target.songTitles,
        };
        const res = await invoke<DeleteFilesResult>("delete_downloaded_files", {
          request: req,
        });
        actualDeletedFiles = res.deletedFiles;
        deletedCount = res.deletedFiles.length;
        for (const fp of res.deletedFiles) {
          deletedFileSet.add(fp.toLowerCase());
        }
        for (const dp of res.deletedFolders) {
          deletedFolderSet.add(dp.toLowerCase());
        }
      }

      // Collect all matching track IDs (both saavn- and local fs- tracks)
      const matchedTrackIds = new Set<string>(removeIdSet);
      for (const t of tracks) {
        if (
          (t.filePath && deletedFileSet.has(t.filePath.toLowerCase())) ||
          (t.folderPath && deletedFolderSet.has(t.folderPath.toLowerCase()))
        ) {
          matchedTrackIds.add(t.id);
        }
        if (t.onlineId && target.songIds.includes(t.onlineId)) {
          matchedTrackIds.add(t.id);
        }
      }

      if (target.collectionId) {
        const colKey = `saavn-col-${target.collectionId}`;
        setDownloadedAlbumIds((prev) => prev.filter((id) => id !== colKey));
      }
      setDownloadedTrackIds((prev) =>
        prev.filter((id) => !matchedTrackIds.has(id)),
      );
      setLikedTrackIds((prev) =>
        prev.filter((id) => !matchedTrackIds.has(id)),
      );
      setUpNextIds((prev) => prev.filter((id) => !matchedTrackIds.has(id)));
      setPlaylists((prev) =>
        prev.map((pl) => {
          const nextIds = pl.trackIds.filter((id) => !matchedTrackIds.has(id));
          if (nextIds.length === pl.trackIds.length) return pl;
          return {
            ...pl,
            trackIds: nextIds,
            songCountLabel: `${nextIds.length} songs`,
          };
        }),
      );

      const remainingTracks = tracks.filter(
        (t) => !(t.isLocal && matchedTrackIds.has(t.id)),
      );
      if (currentIsTargeted) {
        const fallbackTrack =
          remainingTracks.find((t) => t.isLocal) ?? remainingTracks[0];
        setCurrentTrackId(fallbackTrack ? fallbackTrack.id : "");
      }

      setTracks(
        remainingTracks.length > 0
          ? remainingTracks
          : isTauri
            ? []
            : INITIAL_TRACKS,
      );
      setLibraryFolders((prev) =>
        prev
          .map((f) => ({
            ...f,
            trackIds: f.trackIds.filter((id) => !matchedTrackIds.has(id)),
          }))
          .filter(
            (f) =>
              !f.isLocalScanned ||
              (!deletedFolderSet.has(f.path.toLowerCase()) &&
                f.trackIds.length > 0),
          ),
      );

      setDeleteConfirmTarget(null);
      showToast(
        deletedCount > 0
          ? `Permanently deleted ${deletedCount} file${deletedCount === 1 ? "" : "s"} from Windows`
          : `Removed "${target.title}" from downloads`,
      );
      if (isTauri && actualDeletedFiles.length > 0) {
        void scanLocalMusicLibrary(false);
      }
    } catch (err) {
      showToast(
        err instanceof Error
          ? err.message
          : `Could not delete "${target.title}"`,
      );
    } finally {
      setIsDeletingFiles(false);
    }
  }, [
    deleteConfirmTarget,
    isDeletingFiles,
    currentTrack,
    isTauri,
    playerSettings.downloadLocation,
    playerSettings.musicFolders,
    defaultMusicDir,
    tracks,
    scanLocalMusicLibrary,
    showToast,
  ]);

  useEffect(() => {
    if (!deleteConfirmTarget || isDeletingFiles) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setDeleteConfirmTarget(null);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [deleteConfirmTarget, isDeletingFiles]);

  /* Settings & Library Folder Picker Handlers */
  const handleAddMusicFolderPath = useCallback(
    (rawPath: string) => {
      const clean = rawPath.trim();
      if (!clean) return;
      const exists = playerSettings.musicFolders.some(
        (f) => f.path.toLowerCase() === clean.toLowerCase(),
      );
      if (exists) {
        showToast(`Folder already indexed: ${clean}`);
        return;
      }
      const nextFolders = [
        ...playerSettings.musicFolders,
        { path: clean, trackCount: 0 },
      ];
      setPlayerSettings((prev) => ({
        ...prev,
        musicFolders: nextFolders,
      }));
      void scanLocalMusicLibrary(true, { folders: nextFolders });
    },
    [playerSettings.musicFolders, scanLocalMusicLibrary, showToast],
  );

  const handlePickAndAddMusicFolder = useCallback(async () => {
    if (!isTauri) {
      showToast("Use Library -> + Add Folder in browser preview");
      return;
    }
    const picked = await invoke<string | null>("pick_folder");
    if (picked) {
      handleAddMusicFolderPath(picked);
    }
  }, [isTauri, handleAddMusicFolderPath, showToast]);

  const handleRemoveMusicFolder = useCallback(
    (folderPath: string) => {
      const nextFolders = playerSettings.musicFolders.filter(
        (f) => f.path.toLowerCase() !== folderPath.toLowerCase(),
      );
      setPlayerSettings((prev) => ({
        ...prev,
        musicFolders: nextFolders,
      }));
      void scanLocalMusicLibrary(true, { folders: nextFolders });
    },
    [playerSettings.musicFolders, scanLocalMusicLibrary],
  );

  const handlePickDownloadLocation = useCallback(async () => {
    if (!isTauri) return;
    const picked = await invoke<string | null>("pick_folder");
    if (picked) {
      setPlayerSettings((prev) => ({
        ...prev,
        downloadLocation: picked,
      }));
      showToast(`Download location set to ${picked}`);
      void scanLocalMusicLibrary(false, { downloadDir: picked });
    }
  }, [isTauri, scanLocalMusicLibrary, showToast]);

  const handleResetDownloadLocation = useCallback(() => {
    const target = defaultMusicDir || "";
    setPlayerSettings((prev) => ({
      ...prev,
      downloadLocation: target,
    }));
    showToast(`Download location reset to ${target || "OS Music folder"}`);
    void scanLocalMusicLibrary(false, { downloadDir: target });
  }, [defaultMusicDir, scanLocalMusicLibrary, showToast]);

  /* Playlist CRUD + Reorder / Move Operations */
  const handleCreatePlaylist = (
    title: string,
    subtitle: string,
    glyph: ArtGlyph,
    initialTrackIds: string[] = [],
  ) => {
    const id = `pl-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const firstCover = initialTrackIds
      .map((tid) => tracks.find((t) => t.id === tid)?.artworkUrl)
      .find(Boolean);
    const nextStack: PlaylistStack = {
      id,
      title,
      subtitle,
      songCountLabel: `${initialTrackIds.length} songs`,
      artGlyph: glyph,
      artworkUrl: firstCover,
      trackIds: initialTrackIds,
      isUserCreated: true,
    };
    setPlaylists((prev) => [nextStack, ...prev]);
    setActiveStackId(id);
    showToast(`Created playlist "${title}"`);
  };

  const handleSaveOnlinePlaylist = (details: OnlineCollectionDetails) => {
    const converted = details.songs.map((s, idx) =>
      onlineTrackToTrack(s, idx, playerSettings.outputQuality),
    );
    registerTracksInSession(converted);
    handleCreatePlaylist(
      details.title,
      `${details.subtitle} · Saved from Search`,
      details.kind === "album" ? "mountain" : "moon",
      converted.map((t) => t.id),
    );
  };

  const handleDeletePlaylist = (stackId: string) => {
    setPlaylists((prev) => prev.filter((p) => p.id !== stackId));
    if (activeStackId === stackId) {
      setActiveStackId(null);
    }
    showToast("Playlist deleted");
  };

  const handleRenamePlaylist = (
    stackId: string,
    title: string,
    subtitle: string,
  ) => {
    const clean = title.trim();
    if (!clean) return;
    setPlaylists((prev) =>
      prev.map((pl) =>
        pl.id === stackId
          ? {
              ...pl,
              title: clean,
              subtitle: subtitle.trim() || pl.subtitle,
            }
          : pl,
      ),
    );
    showToast(`Renamed playlist to "${clean}"`);
  };

  const handleDuplicatePlaylist = (stack: PlaylistStack) => {
    const id = `pl-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const copy: PlaylistStack = {
      ...stack,
      id,
      title: `${stack.title} (Copy)`,
      isUserCreated: true,
    };
    setPlaylists((prev) => [copy, ...prev]);
    showToast(`Duplicated "${stack.title}"`);
  };

  const handleReorderPlaylists = (fromIdx: number, toIdx: number) => {
    setPlaylists((prev) => {
      if (
        fromIdx < 0 ||
        toIdx < 0 ||
        fromIdx >= prev.length ||
        toIdx >= prev.length
      ) {
        return prev;
      }
      const next = [...prev];
      const [moved] = next.splice(fromIdx, 1);
      next.splice(toIdx, 0, moved);
      return next;
    });
  };

  const handleAddTrackToPlaylist = (stackId: string, trackId: string) => {
    setPlaylists((prev) =>
      prev.map((pl) => {
        if (pl.id !== stackId) return pl;
        if (pl.trackIds.includes(trackId)) return pl;
        const nextIds = [...pl.trackIds, trackId];
        return {
          ...pl,
          trackIds: nextIds,
          songCountLabel: `${nextIds.length} songs`,
        };
      }),
    );
  };

  const handleRemoveTrackFromPlaylist = (stackId: string, trackId: string) => {
    setPlaylists((prev) =>
      prev.map((pl) => {
        if (pl.id !== stackId) return pl;
        const nextIds = pl.trackIds.filter((id) => id !== trackId);
        return {
          ...pl,
          trackIds: nextIds,
          songCountLabel: `${nextIds.length} songs`,
        };
      }),
    );
  };

  const handleReorderPlaylistTrack = (
    stackId: string,
    fromIdx: number,
    toIdx: number,
  ) => {
    setPlaylists((prev) =>
      prev.map((pl) => {
        if (pl.id !== stackId) return pl;
        if (
          fromIdx < 0 ||
          toIdx < 0 ||
          fromIdx >= pl.trackIds.length ||
          toIdx >= pl.trackIds.length
        ) {
          return pl;
        }
        const nextIds = [...pl.trackIds];
        const [moved] = nextIds.splice(fromIdx, 1);
        nextIds.splice(toIdx, 0, moved);
        return { ...pl, trackIds: nextIds };
      }),
    );
  };

  const handleMoveTrackBetweenPlaylists = (
    fromStackId: string,
    toStackId: string,
    trackId: string,
  ) => {
    if (fromStackId === toStackId) return;
    let targetName = "playlist";
    setPlaylists((prev) =>
      prev.map((pl) => {
        if (pl.id === fromStackId) {
          const nextIds = pl.trackIds.filter((id) => id !== trackId);
          return {
            ...pl,
            trackIds: nextIds,
            songCountLabel: `${nextIds.length} songs`,
          };
        }
        if (pl.id === toStackId) {
          targetName = pl.title;
          if (pl.trackIds.includes(trackId)) return pl;
          const nextIds = [...pl.trackIds, trackId];
          return {
            ...pl,
            trackIds: nextIds,
            songCountLabel: `${nextIds.length} songs`,
          };
        }
        return pl;
      }),
    );
    showToast(`Moved track to "${targetName}"`);
  };

  /* Queue Helpers */
  const handlePlayNext = (track: Track) => {
    registerTracksInSession([track]);
    setUpNextIds((prev) => [track.id, ...prev.filter((id) => id !== track.id)]);
    showToast(`"${track.title}" will play next`);
  };

  const handleAddToQueue = (track: Track) => {
    registerTracksInSession([track]);
    setUpNextIds((prev) => [...prev, track.id]);
    showToast(`Added "${track.title}" to Play Queue`);
  };

  const handleAddTracksToQueue = (list: Track[], label: string) => {
    if (list.length === 0) return;
    registerTracksInSession(list);
    setUpNextIds((prev) => [...prev, ...list.map((t) => t.id)]);
    showToast(`Added ${list.length} track(s) from "${label}" to queue`);
  };

  const handleRemoveFromQueue = (idx: number) => {
    setUpNextIds((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleReorderQueue = (fromIdx: number, toIdx: number) => {
    setUpNextIds((prev) => {
      if (
        fromIdx < 0 ||
        toIdx < 0 ||
        fromIdx >= prev.length ||
        toIdx >= prev.length
      ) {
        return prev;
      }
      const next = [...prev];
      const [moved] = next.splice(fromIdx, 1);
      next.splice(toIdx, 0, moved);
      return next;
    });
  };

  const handleSaveQueueAsPlaylist = () => {
    const ids = [currentTrack.id, ...upNextIds];
    const uniqueIds = Array.from(new Set(ids));
    const newId = `queue-${Date.now()}`;
    const nextStack: PlaylistStack = {
      id: newId,
      title: `Session Queue (${playlists.length + 1})`,
      subtitle: "Saved from Play Queue",
      songCountLabel: `${uniqueIds.length} songs`,
      artGlyph: currentTrack.artGlyph,
      trackIds: uniqueIds,
      isUserCreated: true,
    };
    setPlaylists((prev) => [nextStack, ...prev]);
    setActiveStackId(newId);
    showToast(`Saved "${nextStack.title}" to Playlists`);
  };

  const handleSelectEqPreset = (preset: Exclude<EqPresetId, "custom">) => {
    setEqEnabled(true);
    setEqPreset(preset);
    setEqBands([...EQ_PRESETS[preset].bands]);
  };

  const handleChangeEqBand = (index: number, gainDb: number) => {
    setEqEnabled(true);
    setEqPreset("custom");
    setEqBands((prev) => prev.map((v, i) => (i === index ? gainDb : v)));
  };

  const handleResetEq = () => {
    setEqPreset("flat");
    setEqBands([...EQ_PRESETS.flat.bands]);
  };

  /* Audio File & Folder Importers */
  const probeAudioDuration = (url: string): Promise<number> =>
    new Promise((resolve) => {
      const probe = new Audio(url);
      probe.addEventListener("loadedmetadata", () => {
        resolve(
          Number.isFinite(probe.duration) && probe.duration > 1
            ? Math.round(probe.duration)
            : 180,
        );
      });
      probe.addEventListener("error", () => resolve(180));
    });

  const handleImportAudioFiles = async (files: FileList) => {
    const imported: Track[] = [];
    for (const file of Array.from(files)) {
      if (
        file.type &&
        !file.type.startsWith("audio/") &&
        !/\.(mp3|flac|wav|ogg|m4a|aac|opus|webm)$/i.test(file.name)
      ) {
        continue;
      }
      const url = URL.createObjectURL(file);
      const cleanName = file.name.replace(/\.[^/.]+$/, "");
      const durationSec = await probeAudioDuration(url);

      imported.push({
        id: `local-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        title: cleanName,
        artist: "Local Audio File",
        album: "Imported Songs",
        year: new Date().getFullYear(),
        durationSec,
        durationLabel: formatSeconds(durationSec),
        category: "album",
        mood: "Instrumental",
        artGlyph: "mountain",
        bpm: 90,
        codec: file.type
          ? file.type.replace("audio/", "").toUpperCase()
          : "LOCAL",
        credits: `Imported local file: ${file.name}`,
        folderName: "Imported Songs",
        isLocal: true,
        lyrics: [],
        synth: {
          rootHz: 220,
          chordOffsets: [0, 4, 7],
          tempoBpm: 90,
          wave: "sine",
          filterHz: 1200,
        },
        localUrl: url,
      });
    }

    if (imported.length > 0) {
      setTracks((prev) => [...imported, ...prev]);
      playTrack(imported[0], [...imported, ...tracks]);
      showToast(`Indexed & playing ${imported.length} local track(s)`);
    }
  };

  const handleImportFolderFiles = async (files: FileList) => {
    const audioFiles = Array.from(files).filter(
      (file) =>
        (file.type && file.type.startsWith("audio/")) ||
        /\.(mp3|flac|wav|ogg|m4a|aac|opus|webm)$/i.test(file.name),
    );

    if (audioFiles.length === 0) {
      showToast("No supported audio files found in selected folder");
      return;
    }

    const folderBuckets = new Map<
      string,
      { name: string; path: string; tracks: Track[] }
    >();

    for (const file of audioFiles) {
      const rel = (file as File & { webkitRelativePath?: string })
        .webkitRelativePath;
      const parts = rel ? rel.split("/").filter(Boolean) : [];
      const folderPath =
        parts.length > 1 ? parts.slice(0, -1).join("/") : "Local Music";
      const folderName =
        parts.length > 1 ? parts[parts.length - 2] : "Local Music";

      const url = URL.createObjectURL(file);
      const cleanName = file.name.replace(/\.[^/.]+$/, "");
      const durationSec = await probeAudioDuration(url);
      const bucketIdx = folderBuckets.size;
      const glyph = GLYPH_CYCLE[bucketIdx % GLYPH_CYCLE.length];

      const track: Track = {
        id: `local-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        title: cleanName,
        artist: folderName,
        album: folderName,
        year: new Date().getFullYear(),
        durationSec,
        durationLabel: formatSeconds(durationSec),
        category: "album",
        mood: "Instrumental",
        artGlyph: glyph,
        bpm: 90,
        codec: file.type
          ? file.type.replace("audio/", "").toUpperCase()
          : "LOCAL",
        credits: `Local file: ${rel || file.name}`,
        folderName,
        folderPath,
        isLocal: true,
        lyrics: [],
        synth: {
          rootHz: 220,
          chordOffsets: [0, 4, 7],
          tempoBpm: 90,
          wave: "sine",
          filterHz: 1200,
        },
        localUrl: url,
      };

      const existing = folderBuckets.get(folderPath);
      if (existing) {
        existing.tracks.push(track);
      } else {
        folderBuckets.set(folderPath, {
          name: folderName,
          path: folderPath,
          tracks: [track],
        });
      }
    }

    const newTracks: Track[] = [];
    const newFolders: LibraryFolder[] = [];
    let idx = 0;

    folderBuckets.forEach((bucket) => {
      const glyph = GLYPH_CYCLE[idx % GLYPH_CYCLE.length];
      idx += 1;
      newTracks.push(...bucket.tracks);
      newFolders.push({
        id: `folder-picked-${Date.now()}-${idx}`,
        name: bucket.name,
        path: bucket.path,
        subtitle: `Local Folder · ${bucket.tracks.length} tracks`,
        artGlyph: glyph,
        trackIds: bucket.tracks.map((t) => t.id),
        isLocalScanned: true,
      });
    });

    setTracks((prev) => [...newTracks, ...prev]);
    setLibraryFolders((prev) => [...newFolders, ...prev]);
    showToast(
      `Indexed ${newTracks.length} track(s) across ${newFolders.length} folder(s)`,
    );
  };

  /* Context Menu Builders */
  const openTrackContextMenu = (
    e: MouseEvent,
    track: Track,
    opts?: {
      playlistId?: string;
      index?: number;
      collectionTracks?: Track[];
      queueIndex?: number;
    },
  ) => {
    registerTracksInSession([track]);
    const matchedLocalForLike = findMatchingLocalTrackForTrack(track);
    const isLiked =
      likedTrackIds.includes(track.id) ||
      Boolean(matchedLocalForLike && likedTrackIds.includes(matchedLocalForLike.id));
    const playlist = opts?.playlistId
      ? playlists.find((p) => p.id === opts.playlistId)
      : undefined;
    const plIdx = opts?.index ?? -1;
    const queueIdx = opts?.queueIndex ?? -1;

    const addToPlaylistChildren: ContextMenuEntry[] = [
      ...playlists.map((pl) => ({
        kind: "action" as const,
        id: `ctx-add-${pl.id}`,
        label: pl.title,
        hint: pl.trackIds.includes(track.id) ? "Added" : undefined,
        onSelect: () => {
          handleAddTrackToPlaylist(pl.id, track.id);
          showToast(`Added "${track.title}" to "${pl.title}"`);
        },
      })),
      { kind: "separator", id: "ctx-add-sep" },
      {
        kind: "action",
        id: "ctx-add-new",
        label: "New Playlist...",
        icon: <PlusIcon />,
        onSelect: () => {
          setAddToPlaylistTrack(track);
        },
      },
    ];

    const entries: ContextMenuEntry[] = [
      {
        kind: "header",
        id: `hdr-${track.id}`,
        label: track.title,
        sublabel: `${track.artist} · ${track.durationLabel}`,
      },
      {
        kind: "action",
        id: "ctx-play-now",
        label: "Play Now",
        icon: <PlayGlyphIcon size={14} />,
        onSelect: () => playTrack(track, opts?.collectionTracks),
      },
      {
        kind: "action",
        id: "ctx-play-next",
        label: "Play Next",
        icon: <ArrowUpIcon />,
        onSelect: () => handlePlayNext(track),
      },
      {
        kind: "action",
        id: "ctx-add-queue",
        label: "Add to Queue",
        icon: <QueueIcon size={14} />,
        onSelect: () => handleAddToQueue(track),
      },
      ...(track.isOnlineStream &&
      track.streamUrl &&
      !downloadedTrackIds.includes(track.id)
        ? [
            {
              kind: "action" as const,
              id: "ctx-dl-saavn",
              label: "Download 320 kbps AAC to Music Folder",
              icon: <DownloadIcon className="win-icon-sm" />,
              onSelect: () => {
                void handleDownloadOnlineTrack({
                  id: track.onlineId || track.id.replace(/^saavn-/, ""),
                  title: track.title,
                  artist: track.artist,
                  album: track.album,
                  albumId: "",
                  year: track.year,
                  durationSec: track.durationSec,
                  language: "",
                  has320kbps: true,
                  hasLyrics: Boolean(track.hasLyrics),
                  streamUrl: track.streamUrl || "",
                  streamUrl160: track.streamUrl160 || "",
                  streamUrl96: track.streamUrl96 || "",
                  artworkUrl: track.artworkUrl || "",
                  credits: track.credits,
                  isSingle: Boolean(track.isStandaloneSingle),
                });
              },
            },
          ]
        : []),
      ...((track.isLocal && track.filePath) ||
      downloadedTrackIds.includes(track.id)
        ? [
            {
              kind: "action" as const,
              id: "ctx-del-win",
              label: "Delete File from Windows",
              icon: <TrashIcon />,
              danger: true,
              onSelect: () => requestDeleteLocalTrack(track),
            },
          ]
        : []),
      { kind: "separator", id: "ctx-sep-1" },
      {
        kind: "submenu",
        id: "ctx-add-pl-sub",
        label: "Add to Playlist",
        icon: <PlusIcon />,
        children: addToPlaylistChildren,
      },
    ];

    if (playlist && plIdx >= 0) {
      const otherPlaylists = playlists.filter((p) => p.id !== playlist.id);
      entries.push(
        {
          kind: "action",
          id: "ctx-pl-move-up",
          label: "Move Up in Playlist",
          icon: <ArrowUpIcon />,
          disabled: plIdx === 0,
          onSelect: () =>
            handleReorderPlaylistTrack(playlist.id, plIdx, plIdx - 1),
        },
        {
          kind: "action",
          id: "ctx-pl-move-down",
          label: "Move Down in Playlist",
          icon: <ArrowDownIcon />,
          disabled: plIdx >= playlist.trackIds.length - 1,
          onSelect: () =>
            handleReorderPlaylistTrack(playlist.id, plIdx, plIdx + 1),
        },
        {
          kind: "action",
          id: "ctx-pl-move-top",
          label: "Move to Top",
          icon: <ArrowUpIcon />,
          disabled: plIdx === 0,
          onSelect: () => handleReorderPlaylistTrack(playlist.id, plIdx, 0),
        },
      );

      if (otherPlaylists.length > 0) {
        entries.push({
          kind: "submenu",
          id: "ctx-move-pl-sub",
          label: "Move to Playlist",
          icon: <ArrowRightIcon />,
          children: otherPlaylists.map((target) => ({
            kind: "action" as const,
            id: `ctx-move-to-${target.id}`,
            label: target.title,
            onSelect: () =>
              handleMoveTrackBetweenPlaylists(playlist.id, target.id, track.id),
          })),
        });
      }

      entries.push({
        kind: "action",
        id: "ctx-pl-remove",
        label: "Remove from Playlist",
        icon: <TrashIcon />,
        danger: true,
        onSelect: () => {
          handleRemoveTrackFromPlaylist(playlist.id, track.id);
          showToast(`Removed "${track.title}" from "${playlist.title}"`);
        },
      });
    }

    if (queueIdx >= 0) {
      entries.push(
        {
          kind: "action",
          id: "ctx-q-move-up",
          label: "Move Up in Queue",
          icon: <ArrowUpIcon />,
          disabled: queueIdx === 0,
          onSelect: () => handleReorderQueue(queueIdx, queueIdx - 1),
        },
        {
          kind: "action",
          id: "ctx-q-move-down",
          label: "Move Down in Queue",
          icon: <ArrowDownIcon />,
          disabled: queueIdx >= upNextTracks.length - 1,
          onSelect: () => handleReorderQueue(queueIdx, queueIdx + 1),
        },
        {
          kind: "action",
          id: "ctx-q-move-top",
          label: "Move to Top of Queue",
          icon: <ArrowUpIcon />,
          disabled: queueIdx === 0,
          onSelect: () => handleReorderQueue(queueIdx, 0),
        },
        {
          kind: "action",
          id: "ctx-q-remove",
          label: "Remove from Queue",
          icon: <TrashIcon />,
          danger: true,
          onSelect: () => handleRemoveFromQueue(queueIdx),
        },
      );
    }

    entries.push(
      { kind: "separator", id: "ctx-sep-2" },
      {
        kind: "action",
        id: "ctx-like",
        label: isLiked ? "Remove from Liked" : "Like Song",
        icon: <HeartIcon filled={isLiked} size={14} />,
        onSelect: () => toggleLikeTrack(track.id),
      },
      {
        kind: "action",
        id: "ctx-info",
        label: "Track Info & Credits",
        icon: <InfoIcon />,
        onSelect: () => setInspectedTrack(track),
      },
    );

    setContextMenu({ x: e.clientX, y: e.clientY, entries });
  };

  const openPlaylistContextMenu = (
    e: MouseEvent,
    stack: PlaylistStack,
    index: number,
  ) => {
    const stackTracks = stack.trackIds
      .map((id) => allTrackLookup.get(id))
      .filter((t): t is Track => Boolean(t));

    const entries: ContextMenuEntry[] = [
      {
        kind: "header",
        id: `hdr-pl-${stack.id}`,
        label: stack.title,
        sublabel: `${stackTracks.length} songs`,
      },
      {
        kind: "action",
        id: "ctx-pl-play",
        label: "Play Playlist",
        icon: <PlayGlyphIcon size={14} />,
        disabled: stackTracks.length === 0,
        onSelect: () => handlePlayCollection(stackTracks, false),
      },
      {
        kind: "action",
        id: "ctx-pl-shuffle",
        label: "Shuffle Play",
        icon: <ShuffleIcon />,
        disabled: stackTracks.length === 0,
        onSelect: () => handlePlayCollection(stackTracks, true),
      },
      {
        kind: "action",
        id: "ctx-pl-queue",
        label: "Add All to Queue",
        icon: <QueueIcon size={14} />,
        disabled: stackTracks.length === 0,
        onSelect: () => handleAddTracksToQueue(stackTracks, stack.title),
      },
      { kind: "separator", id: "ctx-pl-sep-1" },
      {
        kind: "action",
        id: "ctx-pl-move-left",
        label: "Move Earlier",
        icon: <ArrowLeftIcon />,
        disabled: index <= 0,
        onSelect: () => handleReorderPlaylists(index, index - 1),
      },
      {
        kind: "action",
        id: "ctx-pl-move-right",
        label: "Move Later",
        icon: <ArrowRightIcon />,
        disabled: index < 0 || index >= playlists.length - 1,
        onSelect: () => handleReorderPlaylists(index, index + 1),
      },
      { kind: "separator", id: "ctx-pl-sep-2" },
      {
        kind: "action",
        id: "ctx-pl-rename",
        label: "Rename Playlist",
        icon: <EditIcon />,
        onSelect: () => {
          setRenameModalStack(stack);
          setRenameTitle(stack.title);
          setRenameSub(stack.subtitle);
        },
      },
      {
        kind: "action",
        id: "ctx-pl-duplicate",
        label: "Duplicate Playlist",
        icon: <CopyIcon />,
        onSelect: () => handleDuplicatePlaylist(stack),
      },
      {
        kind: "action",
        id: "ctx-pl-create",
        label: "Create New Playlist",
        icon: <PlusIcon />,
        onSelect: () => {
          setPlaylistCreateMode(true);
          setActiveStackId(null);
          navigateTo("playlists");
        },
      },
      { kind: "separator", id: "ctx-pl-sep-3" },
      {
        kind: "action",
        id: "ctx-pl-delete",
        label: "Delete Playlist",
        icon: <TrashIcon />,
        danger: true,
        onSelect: () => handleDeletePlaylist(stack.id),
      },
    ];

    setContextMenu({ x: e.clientX, y: e.clientY, entries });
  };

  const openFolderContextMenu = (e: MouseEvent, folder: LibraryFolder) => {
    const folderTracks = folder.trackIds
      .map((id) => tracks.find((t) => t.id === id))
      .filter((t): t is Track => Boolean(t));

    const entries: ContextMenuEntry[] = [
      {
        kind: "header",
        id: `hdr-fld-${folder.id}`,
        label: folder.name,
        sublabel: `${folderTracks.length} songs · Folder`,
      },
      {
        kind: "action",
        id: "ctx-fld-play",
        label: "Play Folder",
        icon: <PlayGlyphIcon size={14} />,
        disabled: folderTracks.length === 0,
        onSelect: () => handlePlayCollection(folderTracks, false),
      },
      {
        kind: "action",
        id: "ctx-fld-shuffle",
        label: "Shuffle Play",
        icon: <ShuffleIcon />,
        disabled: folderTracks.length === 0,
        onSelect: () => handlePlayCollection(folderTracks, true),
      },
      {
        kind: "action",
        id: "ctx-fld-queue",
        label: "Add All to Queue",
        icon: <QueueIcon size={14} />,
        disabled: folderTracks.length === 0,
        onSelect: () => handleAddTracksToQueue(folderTracks, folder.name),
      },
      { kind: "separator", id: "ctx-fld-sep-1" },
      {
        kind: "action",
        id: "ctx-fld-save-pl",
        label: "Save Folder as Playlist",
        icon: <PlusIcon />,
        onSelect: () => {
          handleCreatePlaylist(
            folder.name,
            `Folder Playlist · ${folder.path}`,
            folder.artGlyph,
            folder.trackIds,
          );
        },
      },
    ];

    if (folder.isLocalScanned && isTauri) {
      entries.push({
        kind: "action",
        id: "ctx-fld-embed-art",
        label: "Embed Artwork & Metadata into Files",
        icon: <RefreshIcon />,
        onSelect: () => {
          void (async () => {
            try {
              const updated = await invoke<number>("embed_folder_metadata", {
                folderPath: folder.path,
              });
              showToast(
                updated > 0
                  ? `Updated artwork & metadata in ${updated} file(s)`
                  : "All files in this folder already have artwork & tags",
              );
              void scanLocalMusicLibrary(false);
            } catch (err) {
              showToast(
                err instanceof Error ? err.message : "Failed updating folder metadata",
              );
            }
          })();
        },
      });
    }

    if (folder.isLocalScanned) {
      entries.push(
        {
          kind: "action",
          id: "ctx-fld-remove",
          label: "Remove Folder from Library",
          icon: <TrashIcon />,
          onSelect: () => {
            setLibraryFolders((prev) => prev.filter((f) => f.id !== folder.id));
            showToast(`Removed folder "${folder.name}" from Library`);
          },
        },
        {
          kind: "action",
          id: "ctx-fld-delete-disk",
          label: "Delete Folder Files from Windows",
          icon: <TrashIcon />,
          danger: true,
          onSelect: () => requestDeleteLocalFolder(folder),
        },
      );
    }

    setContextMenu({ x: e.clientX, y: e.clientY, entries });
  };

  const openShellContextMenu = (e: MouseEvent) => {
    const entries: ContextMenuEntry[] = [
      {
        kind: "action",
        id: "ctx-shell-play",
        label: isPlaying ? "Pause Playback" : "Play Active Track",
        icon: <PlayGlyphIcon size={14} />,
        onSelect: handleTogglePlay,
      },
      {
        kind: "action",
        id: "ctx-shell-new-pl",
        label: "Create New Playlist",
        icon: <PlusIcon />,
        onSelect: () => {
          setPlaylistCreateMode(true);
          setActiveStackId(null);
          navigateTo("playlists");
        },
      },
      {
        kind: "action",
        id: "ctx-shell-save-queue",
        label: "Save Queue as Playlist",
        icon: <PlaylistsIcon />,
        onSelect: handleSaveQueueAsPlaylist,
      },
      { kind: "separator", id: "ctx-shell-sep" },
      {
        kind: "action",
        id: "ctx-shell-rescan",
        label: "Rescan Local Music",
        icon: <RefreshIcon />,
        onSelect: () => void scanLocalMusicLibrary(true),
      },
      {
        kind: "action",
        id: "ctx-shell-eq",
        label: "Equalizer & Audio",
        icon: <FolderIcon size={14} />,
        onSelect: () => navigateTo("equalizer"),
      },
      {
        kind: "action",
        id: "ctx-shell-theme",
        label:
          resolvedTheme === "dark" ? "Switch to Light Mode" : "Switch to Dark Mode",
        icon: resolvedTheme === "dark" ? <SunIcon /> : <MoonIcon />,
        onSelect: handleToggleThemeQuick,
      },
      {
        kind: "action",
        id: "ctx-shell-settings",
        label: "Settings",
        icon: <SettingsIcon />,
        onSelect: () => navigateTo("settings"),
      },
    ];

    setContextMenu({ x: e.clientX, y: e.clientY, entries });
  };

  const handleAddTargetToStack = (stackId: string) => {
    const target = addToPlaylistTrack ?? currentTrack;
    handleAddTrackToPlaylist(stackId, target.id);
    setAddToPlaylistTrack(null);
    showToast(`Added "${target.title}" to playlist`);
  };

  const handleCreatePlaylistAndAdd = () => {
    const target = addToPlaylistTrack ?? currentTrack;
    const trimmed = newPlaylistName.trim();
    if (!trimmed) return;
    const id = `custom-${Date.now()}`;
    const created: PlaylistStack = {
      id,
      title: trimmed,
      subtitle: "Custom Playlist",
      songCountLabel: "1 song",
      artGlyph: target.artGlyph,
      trackIds: [target.id],
      isUserCreated: true,
    };
    setPlaylists((prev) => [created, ...prev]);
    setNewPlaylistName("");
    setAddToPlaylistTrack(null);
    showToast(`Created "${trimmed}" with "${target.title}"`);
  };

  const handleGoToAlbum = () => {
    const matchedAlbum = ARTIST_ALBUMS.find(
      (a) =>
        a.title.toLowerCase() === currentTrack.album.toLowerCase() ||
        a.trackIds.includes(currentTrack.id),
    );
    const targetStack =
      playlists.find((p) => p.id === matchedAlbum?.linkedStackId) ??
      playlists[0];
    if (targetStack) {
      setActiveStackId(targetStack.id);
      navigateTo("playlists");
    } else {
      navigateTo("library");
    }
  };

  useEffect(() => {
    if (!isTauri || !currentTrack.id || currentTrack.id === "empty-idle") return;
    void loadLyricsForTrack(currentTrack);
  }, [isTauri, currentTrack, activeNav, loadLyricsForTrack]);

  const isFullScreenLyrics = activeNav === "lyrics";
  const localTrackCount = tracks.filter(
    (t) => Boolean(t.isLocal),
  ).length;

  return (
    <div
      className="app-shell"
      onContextMenu={(e) => {
        if (e.defaultPrevented) return;
        e.preventDefault();
        const target = e.target as HTMLElement | null;
        const tag = target?.tagName;
        if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") {
          return;
        }
        openShellContextMenu(e);
      }}
    >
      <TitleBar
        activeNav={activeNav}
        searchQuery={topSearchQuery}
        onSearchQueryChange={handleTopSearchQueryChange}
        onSubmitSearch={(q) => {
          const trimmed = q.trim();
          setSearchQuery(q);
          setTabFilterQuery("");
          if (trimmed) {
            setSearchSubmitNonce((n) => n + 1);
          }
          navigateTo("search");
        }}
        onNavigate={navigateTo}
        canGoBack={canGoBack}
        canGoForward={canGoForward}
        onBack={handleBack}
        onForward={handleForward}
        tracks={localOnlyTracks}
        onPlayTrack={(t) => playTrack(t)}
        isFullScreenLyrics={isFullScreenLyrics}
        onExitFullScreen={handleExitFullScreen}
        resolvedTheme={resolvedTheme}
        onToggleTheme={handleToggleThemeQuick}
      />

      <div className="shell-body">
        {!isFullScreenLyrics && (
          <aside
            className={`shell-sidebar ${sidebarCollapsed ? "is-collapsed" : ""}`}
            aria-label="Primary navigation"
          >
            <nav className="sidebar-nav-group">
              {NAV_ITEMS.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  title={item.label}
                  aria-current={activeNav === item.id ? "page" : undefined}
                  className={`sidebar-nav-btn ${
                    activeNav === item.id ? "is-active" : ""
                  }`}
                  onClick={() => {
                    if (item.id === "playlists" && activeNav === "playlists") {
                      setActiveStackId(null);
                      setPlaylistCreateMode(false);
                    }
                    navigateTo(item.id);
                  }}
                >
                  <span className="nav-indicator" aria-hidden="true" />
                  {renderNavIcon(item.icon)}
                  {!sidebarCollapsed && (
                    <span className="sidebar-label">{item.label}</span>
                  )}
                </button>
              ))}
            </nav>

            {/* Bottom Utility Controls: Collapse -> Dark Mode -> Settings */}
            <div className="sidebar-bottom-group">
              <button
                type="button"
                title={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
                aria-label={
                  sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"
                }
                aria-expanded={!sidebarCollapsed}
                className="sidebar-nav-btn"
                onClick={() => setSidebarCollapsed((c) => !c)}
              >
                <span className="nav-indicator" aria-hidden="true" />
                <SidebarCollapseIcon
                  className={`nav-icon collapse-svg ${
                    sidebarCollapsed ? "is-rotated" : ""
                  }`}
                />
                {!sidebarCollapsed && (
                  <span className="sidebar-label">Collapse</span>
                )}
              </button>

              <button
                type="button"
                title={
                  resolvedTheme === "dark"
                    ? "Switch to Light Mode"
                    : "Switch to Dark Mode"
                }
                aria-label="Toggle color theme"
                className="sidebar-nav-btn"
                onClick={handleToggleThemeQuick}
              >
                <span className="nav-indicator" aria-hidden="true" />
                {resolvedTheme === "dark" ? (
                  <SunIcon className="nav-icon" />
                ) : (
                  <MoonIcon className="nav-icon" />
                )}
                {!sidebarCollapsed && (
                  <span className="sidebar-label">
                    {resolvedTheme === "dark" ? "Light Mode" : "Dark Mode"}
                  </span>
                )}
              </button>

              <button
                type="button"
                title="Settings"
                aria-current={activeNav === "settings" ? "page" : undefined}
                className={`sidebar-nav-btn ${
                  activeNav === "settings" ? "is-active" : ""
                }`}
                onClick={() => navigateTo("settings")}
              >
                <span className="nav-indicator" aria-hidden="true" />
                <SettingsIcon className="nav-icon" />
                {!sidebarCollapsed && (
                  <span className="sidebar-label">Settings</span>
                )}
              </button>
            </div>
          </aside>
        )}

        <main className="shell-main">
          {activeNav === "home" && (
            <HomeView
              tracks={localOnlyTracks}
              folders={libraryFolders}
              playlists={playlists}
              currentTrackId={currentTrack.id}
              isPlaying={isPlaying}
              likedTrackIds={likedTrackIds}
              onPlayTrack={(t, ctx) => playTrack(t, ctx)}
              onPlayCollection={handlePlayCollection}
              onTogglePlay={handleTogglePlay}
              onToggleLike={toggleLikeTrack}
              onAddTrackToPlaylist={handleAddTrackToPlaylist}
              onRemoveTrackFromPlaylist={handleRemoveTrackFromPlaylist}
              onReorderPlaylistTrack={handleReorderPlaylistTrack}
              onRequestRenamePlaylist={(stack) => {
                setRenameModalStack(stack);
                setRenameTitle(stack.title);
                setRenameSub(stack.subtitle);
              }}
              onSaveAlbumAsPlaylist={(title, sub, glyph, trackIds) =>
                handleCreatePlaylist(title, sub, glyph, trackIds)
              }
              onDeletePlaylist={handleDeletePlaylist}
              onRequestDeleteAlbum={requestDeleteHomeAlbum}
              onTrackContextMenu={openTrackContextMenu}
              onPlaylistContextMenu={openPlaylistContextMenu}
              onNavigate={navigateTo}
            />
          )}

          {activeNav === "search" && (
            <SearchView
              tracks={localOnlyTracks}
              folders={libraryFolders}
              playlists={playlists}
              searchQuery={searchQuery}
              currentTrackId={currentTrack.id}
              likedTrackIds={likedTrackIds}
              downloadedTrackIds={downloadedTrackIds}
              downloadedAlbumIds={downloadedAlbumIds}
              downloadingIds={downloadingIds}
              justDownloadedIds={justDownloadedIds}
              outputQuality={playerSettings.outputQuality}
              onlineData={searchOnlineData}
              artistProfile={searchArtistProfile}
              artistProfileOpen={searchArtistProfileOpen}
              openedCollection={searchOpenedCollection}
              showAllSongs={searchShowAllSongs}
              activeMood={searchActiveMood}
              isSearching={isOnlineSearching}
              searchError={onlineSearchError}
              onSetActiveMood={setSearchActiveMood}
              onSetShowAllSongs={setSearchShowAllSongs}
              onSetArtistProfileOpen={setSearchArtistProfileOpen}
              onSetOpenedCollection={setSearchOpenedCollection}
              onSetSearchError={setOnlineSearchError}
              onRunOnlineSearch={runOnlineSearch}
              onSearchQueryChange={setSearchQuery}
              onPlayTrack={(t, ctx) => playTrack(t, ctx)}
              onPlayCollection={handlePlayCollection}
              onToggleLike={toggleLikeTrack}
              onDownloadOnlineTrack={handleDownloadOnlineTrack}
              onDownloadOnlineCollection={handleDownloadOnlineCollection}
              onRequestDeleteOnlineTrack={requestDeleteOnlineTrack}
              onRequestDeleteOnlineCollection={requestDeleteOnlineCollection}
              onToggleDownloadLocalTrack={toggleDownloadTrack}
              onToggleDownloadLocalAlbum={toggleDownloadAlbum}
              onSaveOnlinePlaylist={handleSaveOnlinePlaylist}
              onOpenStack={(stackId) => {
                setActiveStackId(stackId);
                navigateTo("playlists");
              }}
              onOpenLibrary={() => navigateTo("library")}
              onSelectMood={(mood) => {
                showToast(`Filtered by ${mood}`);
              }}
              onTrackContextMenu={(e, track, opts) =>
                openTrackContextMenu(e, track, opts)
              }
            />
          )}

          {activeNav === "library" && (
            <LibraryView
              tracks={localOnlyTracks}
              folders={libraryFolders}
              playlists={playlists}
              currentTrackId={currentTrack.id}
              searchQuery={tabFilterQuery}
              likedTrackIds={likedTrackIds}
              onPlayTrack={(t, ctx) => playTrack(t, ctx)}
              onPlayCollection={handlePlayCollection}
              onToggleLike={toggleLikeTrack}
              onAddTrackToPlaylist={handleAddTrackToPlaylist}
              onRemoveTrackFromPlaylist={handleRemoveTrackFromPlaylist}
              onReorderPlaylistTrack={handleReorderPlaylistTrack}
              onRequestCreatePlaylist={() => {
                setPlaylistCreateMode(true);
                setActiveStackId(null);
                navigateTo("playlists");
              }}
              onRequestRenamePlaylist={(stack) => {
                setRenameModalStack(stack);
                setRenameTitle(stack.title);
                setRenameSub(stack.subtitle);
              }}
              onDeletePlaylist={handleDeletePlaylist}
              onRequestDeleteFolder={requestDeleteLocalFolder}
              onSaveFolderAsPlaylist={(title, sub, glyph, trackIds) =>
                handleCreatePlaylist(title, sub, glyph, trackIds)
              }
              onImportFolderFiles={(files) => {
                void handleImportFolderFiles(files);
              }}
              onImportAudioFiles={(files) => {
                void handleImportAudioFiles(files);
              }}
              onPickAndAddMusicFolder={() => {
                void handlePickAndAddMusicFolder();
              }}
              onOpenSettings={() => navigateTo("settings")}
              linkImportSession={linkImportSession}
              onStartLinkImport={(url) => {
                void handleStartLinkImport(url);
              }}
              onCancelLinkImport={handleCancelLinkImport}
              onTrackContextMenu={openTrackContextMenu}
              onPlaylistContextMenu={openPlaylistContextMenu}
              onFolderContextMenu={openFolderContextMenu}
            />
          )}

          {activeNav === "playlists" && (
            <PlaylistView
              playlists={playlists}
              activeStackId={activeStackId}
              searchQuery={tabFilterQuery}
              createMode={playlistCreateMode}
              onSetCreateMode={setPlaylistCreateMode}
              tracks={localOnlyTracks}
              currentTrackId={currentTrack.id}
              likedTrackIds={likedTrackIds}
              onSelectStack={setActiveStackId}
              onCreatePlaylist={(title, sub, glyph, trackIds) =>
                handleCreatePlaylist(title, sub, glyph, trackIds)
              }
              onRequestRenamePlaylist={(stack) => {
                setRenameModalStack(stack);
                setRenameTitle(stack.title);
                setRenameSub(stack.subtitle);
              }}
              onDeletePlaylist={handleDeletePlaylist}
              onReorderPlaylists={handleReorderPlaylists}
              onAddTrackToPlaylist={handleAddTrackToPlaylist}
              onRemoveTrackFromPlaylist={handleRemoveTrackFromPlaylist}
              onReorderPlaylistTrack={handleReorderPlaylistTrack}
              onPlayTrack={playTrack}
              onPlayCollection={handlePlayCollection}
              onToggleLike={toggleLikeTrack}
              onTrackContextMenu={openTrackContextMenu}
              onPlaylistContextMenu={openPlaylistContextMenu}
            />
          )}

          {activeNav === "lyrics" && (
            <LyricsView
              track={currentTrack}
              elapsedSec={elapsedSec}
              syncedLyricsEnabled={playerSettings.showSyncedLyrics}
              isSynced={lyricsMetaById[currentTrack.id]?.synced}
              lyricsSource={lyricsMetaById[currentTrack.id]?.source}
              isLoading={lyricsStatusById[currentTrack.id] === "loading"}
              onSeek={handleSeek}
              onToggleSyncedLyrics={(synced) =>
                setPlayerSettings((prev) => ({
                  ...prev,
                  showSyncedLyrics: synced,
                }))
              }
              onSearchArtist={handleSearchArtist}
              onRetryLyrics={() => void loadLyricsForTrack(currentTrack, true)}
            />
          )}

          {activeNav === "queue" && (
            <QueueView
              currentTrack={currentTrack}
              isPlaying={isPlaying}
              upNextTracks={upNextTracks}
              onPlayTrack={(t) => playTrack(t)}
              onRemoveFromQueue={handleRemoveFromQueue}
              onReorderQueue={handleReorderQueue}
              onClearQueue={() => {
                setUpNextIds([]);
                showToast("Cleared Up Next queue");
              }}
              onSaveAsPlaylist={handleSaveQueueAsPlaylist}
              onTrackContextMenu={openTrackContextMenu}
            />
          )}

          {activeNav === "equalizer" && (
            <EqualizerView
              eqEnabled={eqEnabled}
              eqPreset={eqPreset}
              eqBands={eqBands}
              crossfadeEnabled={playerSettings.crossfadeEnabled}
              crossfadeDuration={playerSettings.crossfadeDuration}
              gaplessEnabled={playerSettings.gaplessEnabled}
              replayGainEnabled={playerSettings.replayGainEnabled}
              onToggleEq={setEqEnabled}
              onSelectPreset={handleSelectEqPreset}
              onChangeBand={handleChangeEqBand}
              onResetEq={handleResetEq}
              onToggleCrossfade={(enabled) =>
                setPlayerSettings((p) => ({ ...p, crossfadeEnabled: enabled }))
              }
              onToggleGapless={(enabled) =>
                setPlayerSettings((p) => ({ ...p, gaplessEnabled: enabled }))
              }
              onToggleReplayGain={(enabled) =>
                setPlayerSettings((p) => ({ ...p, replayGainEnabled: enabled }))
              }
            />
          )}

          {activeNav === "options" && (
            <OptionsView
              sleepTimerMode={sleepTimerMode}
              sleepSecondsLeft={sleepSecondsLeft}
              outputDevices={AUDIO_OUTPUT_DEVICES}
              selectedOutputId={selectedOutputId}
              onSetSleepTimer={handleSetSleepTimer}
              onSelectOutputDevice={(devId) => {
                setSelectedOutputId(devId);
                const dev = AUDIO_OUTPUT_DEVICES.find((d) => d.id === devId);
                if (dev) showToast(`Output switched to ${dev.name}`);
              }}
              onNavigate={navigateTo}
            />
          )}

          {activeNav === "settings" && (
            <SettingsView
              settings={settings}
              playerSettings={playerSettings}
              defaultMusicDir={defaultMusicDir}
              defaultMusicTrackCount={defaultMusicTrackCount}
              localTrackCount={localTrackCount}
              isScanning={isScanningLibrary}
              onUpdateSettings={persistSettings}
              onUpdatePlayerSettings={(next) => {
                const toggledDefault =
                  next.includeDefaultMusicFolder !==
                  playerSettings.includeDefaultMusicFolder;
                setPlayerSettings(next);
                if (toggledDefault) {
                  void scanLocalMusicLibrary(true, {
                    includeDefault: next.includeDefaultMusicFolder,
                    folders: next.musicFolders,
                    downloadDir: next.downloadLocation,
                  });
                }
              }}
              onImportAudioFiles={(files) => {
                void handleImportAudioFiles(files);
              }}
              onRescanFolders={() => {
                void scanLocalMusicLibrary(true);
              }}
              onAddMusicFolderPath={handleAddMusicFolderPath}
              onPickAndAddMusicFolder={() => {
                void handlePickAndAddMusicFolder();
              }}
              onRemoveMusicFolder={handleRemoveMusicFolder}
              onPickDownloadLocation={() => {
                void handlePickDownloadLocation();
              }}
              onResetDownloadLocation={handleResetDownloadLocation}
              onClearCache={() => {
                setPlayerSettings((p) => ({ ...p, cacheSizeMb: 0 }));
                showToast("Offline audio cache cleared");
              }}
              onOpenEqualizer={() => navigateTo("equalizer")}
            />
          )}
        </main>
      </div>

      {/* Persistent 2-Tier Music Player Bar */}
      <PlayerBar
        currentTrack={currentTrack}
        isPlaying={isPlaying}
        elapsedSec={elapsedSec}
        isLiked={
          likedTrackIds.includes(currentTrack.id) ||
          Boolean(
            findMatchingLocalTrackForTrack(currentTrack) &&
              likedTrackIds.includes(
                findMatchingLocalTrackForTrack(currentTrack)!.id,
              ),
          )
        }
        isDownloaded={downloadedTrackIds.includes(currentTrack.id)}
        isDownloading={Boolean(
          (currentTrack.onlineId &&
            downloadingIds.includes(currentTrack.onlineId)) ||
            downloadingIds.includes(currentTrack.id.replace(/^saavn-/, "")),
        )}
        justDownloaded={justDownloadedIds.includes(currentTrack.id)}
        shuffle={shuffle}
        repeat={repeat}
        volume={volume}
        muted={muted}
        activeNav={activeNav}
        eqEnabled={eqEnabled}
        eqPreset={eqPreset}
        sleepTimerMode={sleepTimerMode}
        sleepSecondsLeft={sleepSecondsLeft}
        moreMenuOpen={moreMenuOpen}
        onToggleMoreMenu={() => setMoreMenuOpen((o) => !o)}
        onCloseMoreMenu={() => setMoreMenuOpen(false)}
        onTogglePlay={handleTogglePlay}
        onPrev={handlePrev}
        onNext={handleNext}
        onSeek={handleSeek}
        onToggleLike={() => toggleLikeTrack(currentTrack.id)}
        onDownloadCurrentTrack={() => {
          const onlineId =
            currentTrack.onlineId || currentTrack.id.replace(/^saavn-/, "");
          void handleDownloadOnlineTrack({
            id: onlineId,
            title: currentTrack.title,
            artist: currentTrack.artist,
            album: currentTrack.album,
            albumId: "",
            year: currentTrack.year,
            durationSec: currentTrack.durationSec,
            language: "",
            has320kbps: true,
            hasLyrics: Boolean(currentTrack.hasLyrics),
            streamUrl: currentTrack.streamUrl || currentTrack.localUrl || "",
            streamUrl160: currentTrack.streamUrl160 || "",
            streamUrl96: currentTrack.streamUrl96 || "",
            artworkUrl: currentTrack.artworkUrl || "",
            credits: currentTrack.credits,
            isSingle: Boolean(currentTrack.isStandaloneSingle),
          });
        }}
        onToggleShuffle={() => setShuffle((s) => !s)}
        onCycleRepeat={() =>
          setRepeat((r) =>
            r === "off" ? "all" : r === "all" ? "one" : "off",
          )
        }
        onVolumeChange={(v) => {
          setMuted(false);
          setVolume(v);
        }}
        onToggleMute={() => setMuted((m) => !m)}
        onNavigate={navigateTo}
        onToggleFullScreen={() => {
          if (activeNav === "lyrics") {
            handleExitFullScreen();
          } else {
            navigateTo("lyrics");
          }
        }}
        onOpenAddToPlaylist={() => setAddToPlaylistTrack(currentTrack)}
        onGoToAlbum={handleGoToAlbum}
        onOpenTrackInfo={() => setInspectedTrack(currentTrack)}
        onSearchArtist={handleSearchArtist}
      />

      {/* Custom NorthTracks Right-Click Context Menu */}
      <ContextMenu menu={contextMenu} onClose={() => setContextMenu(null)} />

      {/* Add to Playlist Modal */}
      {addToPlaylistTrack && (
        <div
          className="nt-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Add to Playlist"
          onClick={() => setAddToPlaylistTrack(null)}
        >
          <div
            className="fluent-card nt-modal"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="nt-modal-head">
              <div>
                <h3 className="card-title">Add to Playlist</h3>
                <p className="card-desc">
                  Choose a playlist stack for “{addToPlaylistTrack.title}”
                </p>
              </div>
              <button
                type="button"
                className="caption-btn"
                aria-label="Close modal"
                onClick={() => setAddToPlaylistTrack(null)}
              >
                <CloseIcon className="win-icon-sm" />
              </button>
            </div>

            <div className="nt-modal-list">
              {playlists.map((pl) => {
                const alreadyIn = pl.trackIds.includes(addToPlaylistTrack.id);
                return (
                  <button
                    key={pl.id}
                    type="button"
                    className="nt-device-row"
                    onClick={() => handleAddTargetToStack(pl.id)}
                  >
                    <div className="nt-card-copy">
                      <div className="nt-card-title">{pl.title}</div>
                      <div className="nt-card-sub">
                        {pl.trackIds.length} songs
                      </div>
                    </div>
                    <span className="mono-sm nt-accent-label">
                      {alreadyIn ? "Added" : "+ Add"}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="nt-modal-create-row">
              <input
                type="text"
                className="nt-text-input"
                placeholder="New playlist name..."
                value={newPlaylistName}
                onChange={(e) => setNewPlaylistName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") handleCreatePlaylistAndAdd();
                }}
              />
              <button
                type="button"
                className="primary-btn compact-btn"
                onClick={handleCreatePlaylistAndAdd}
              >
                Create
              </button>
            </div>
          </div>
        </div>
      )}


      {/* Rename Playlist Modal */}
      {renameModalStack && (
        <div
          className="nt-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Rename Playlist"
          onClick={() => setRenameModalStack(null)}
        >
          <div
            className="fluent-card nt-modal"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="nt-modal-head">
              <div>
                <h3 className="card-title">Rename Playlist</h3>
                <p className="card-desc">
                  Update title or subtitle for “{renameModalStack.title}”
                </p>
              </div>
              <button
                type="button"
                className="caption-btn"
                aria-label="Close modal"
                onClick={() => setRenameModalStack(null)}
              >
                <CloseIcon className="win-icon-sm" />
              </button>
            </div>

            <input
              type="text"
              className="nt-text-input"
              placeholder="Playlist title"
              value={renameTitle}
              autoFocus
              onChange={(e) => setRenameTitle(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && renameTitle.trim()) {
                  handleRenamePlaylist(
                    renameModalStack.id,
                    renameTitle,
                    renameSub,
                  );
                  setRenameModalStack(null);
                }
              }}
            />
            <input
              type="text"
              className="nt-text-input"
              placeholder="Subtitle"
              value={renameSub}
              onChange={(e) => setRenameSub(e.target.value)}
            />

            <div className="nt-create-playlist-footer">
              <span />
              <button
                type="button"
                className="primary-btn compact-btn"
                disabled={!renameTitle.trim()}
                onClick={() => {
                  handleRenamePlaylist(
                    renameModalStack.id,
                    renameTitle,
                    renameSub,
                  );
                  setRenameModalStack(null);
                }}
              >
                Save Changes
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Track Info & Credits Modal */}
      {inspectedTrack && (
        <div
          className="nt-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Track Info and Credits"
          onClick={() => setInspectedTrack(null)}
        >
          <div
            className="fluent-card nt-modal"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="nt-modal-head">
              <div className="nt-track-row-left">
                <div className="nt-row-art art-grid is-accent">
                  <ArtworkCover
                    src={inspectedTrack.artworkUrl}
                    alt={inspectedTrack.title}
                    glyph={inspectedTrack.artGlyph}
                    glyphSize={18}
                  />
                </div>
                <div>
                  <h3 className="card-title">{inspectedTrack.title}</h3>
                  <p className="card-desc">
                    {inspectedTrack.artist} ·{" "}
                    {inspectedTrack.folderName || inspectedTrack.album}
                  </p>
                </div>
              </div>
              <button
                type="button"
                className="caption-btn"
                aria-label="Close modal"
                onClick={() => setInspectedTrack(null)}
              >
                <CloseIcon className="win-icon-sm" />
              </button>
            </div>

            <div className="nt-info-grid">
              <div className="nt-info-item">
                <span className="mono-sm nt-muted-label">Codec</span>
                <span>{inspectedTrack.codec}</span>
              </div>
              <div className="nt-info-item">
                <span className="mono-sm nt-muted-label">Tempo &amp; Mood</span>
                <span>
                  {inspectedTrack.bpm} BPM · {inspectedTrack.mood}
                </span>
              </div>
              <div className="nt-info-item">
                <span className="mono-sm nt-muted-label">
                  {inspectedTrack.folderPath ? "Folder Path" : "Release Year"}
                </span>
                <span>
                  {inspectedTrack.folderPath || inspectedTrack.year}
                </span>
              </div>
              <div className="nt-info-item">
                <span className="mono-sm nt-muted-label">Credits</span>
                <span>{inspectedTrack.credits}</span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Permanent Delete Confirmation Modal */}
      {deleteConfirmTarget && (
        <div
          className="nt-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Confirm Permanent Delete"
          onClick={() => !isDeletingFiles && setDeleteConfirmTarget(null)}
        >
          <div
            className="fluent-card nt-modal nt-confirm-modal"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="nt-modal-head">
              <div className="nt-confirm-title-wrap">
                <span className="nt-confirm-icon-badge" aria-hidden="true">
                  <TrashIcon size={15} />
                </span>
                <div>
                  <h3 className="card-title">
                    Delete “{deleteConfirmTarget.title}”?
                  </h3>
                  <p className="card-desc">{deleteConfirmTarget.subtitle}</p>
                </div>
              </div>
              <button
                type="button"
                className="caption-btn"
                aria-label="Close modal"
                disabled={isDeletingFiles}
                onClick={() => setDeleteConfirmTarget(null)}
              >
                <CloseIcon className="win-icon-sm" />
              </button>
            </div>

            <div className="nt-confirm-body">
              <p className="nt-confirm-text">
                {deleteConfirmTarget.kind === "track"
                  ? "This will permanently delete the actual audio file from Windows immediately. It will not go to the Recycle Bin."
                  : "This will permanently delete the downloaded audio files from Windows immediately. They will not go to the Recycle Bin."}
              </p>
              {deleteConfirmTarget.locationHint && (
                <div className="nt-settings-path-box mono-sm">
                  {deleteConfirmTarget.locationHint}
                </div>
              )}
            </div>

            <div className="nt-confirm-actions">
              <button
                type="button"
                className="nt-pill-secondary"
                disabled={isDeletingFiles}
                onClick={() => setDeleteConfirmTarget(null)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="nt-pill-danger"
                disabled={isDeletingFiles}
                onClick={() => void handleConfirmPermanentDelete()}
              >
                {isDeletingFiles ? "Deleting..." : "OK"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Subtle Floating Toast */}
      {toastMsg && (
        <div className="nt-toast" role="status" aria-live="polite">
          {toastMsg}
        </div>
      )}
    </div>
  );
}
