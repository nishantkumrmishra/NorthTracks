import { useMemo, useState } from "react";
import type { MouseEvent } from "react";
import { invoke } from "@tauri-apps/api/core";
import {
  ARTIST_ALBUMS,
  RELATED_ARTIST_PLAYLISTS,
  formatSeconds,
} from "../../data/musicCatalog";
import type {
  ArtGlyph,
  LibraryFolder,
  MoodTag,
  OnlineAlbumItem,
  OnlineArtistProfile,
  OnlineCollectionDetails,
  OnlinePlaylistItem,
  OnlineSearchPayload,
  OnlineTrack,
  PlaylistStack,
  Track,
} from "../../types";
import {
  ArtworkCover,
  ArtworkGlyph,
  BackIcon,
  CheckIcon,
  DownloadIcon,
  DownloadSpinnerIcon,
  HeartIcon,
  PlayGlyphIcon,
  TrashIcon,
} from "../WinIcons";

const GLYPH_CYCLE: ArtGlyph[] = ["mountain", "moon", "sun"];

export function onlineTrackToTrack(
  ot: OnlineTrack,
  idx = 0,
  preferredQuality: "lossless" | "high" | "balanced" = "high",
): Track {
  const glyph = GLYPH_CYCLE[idx % GLYPH_CYCLE.length];
  const chosenUrl =
    preferredQuality === "balanced"
      ? ot.streamUrl160 || ot.streamUrl || ot.streamUrl96
      : ot.streamUrl || ot.streamUrl160 || ot.streamUrl96;
  const dur = Math.max(1, ot.durationSec || 210);
  return {
    id: `saavn-${ot.id}`,
    onlineId: ot.id,
    title: ot.title,
    artist: ot.artist || "Unknown Artist",
    album: ot.album || ot.title,
    year: ot.year || new Date().getFullYear(),
    durationSec: dur,
    durationLabel: formatSeconds(dur),
    category: "album",
    mood: "Focus",
    artGlyph: glyph,
    artworkUrl: ot.artworkUrl || undefined,
    isStandaloneSingle: ot.isSingle,
    bpm: 100,
    codec: ot.has320kbps ? "AAC 320k" : "AAC 160k",
    credits: ot.credits || "320 kbps Audio",
    lyrics: [],
    synth: {
      rootHz: 220,
      chordOffsets: [0, 4, 7],
      tempoBpm: 100,
      wave: "sine",
      filterHz: 1400,
    },
    localUrl: chosenUrl,
    isOnlineStream: true,
    hasLyrics: ot.hasLyrics,
    streamUrl: ot.streamUrl,
    streamUrl160: ot.streamUrl160,
    streamUrl96: ot.streamUrl96,
  };
}

interface SearchViewProps {
  tracks: Track[];
  folders: LibraryFolder[];
  playlists: PlaylistStack[];
  searchQuery: string;
  currentTrackId: string;
  likedTrackIds: string[];
  downloadedTrackIds: string[];
  downloadedAlbumIds: string[];
  downloadingIds: string[];
  justDownloadedIds: string[];
  outputQuality: "lossless" | "high" | "balanced";
  onlineData: OnlineSearchPayload | null;
  artistProfile: OnlineArtistProfile | null;
  artistProfileOpen: boolean;
  openedCollection: OnlineCollectionDetails | null;
  showAllSongs: boolean;
  activeMood: MoodTag | null;
  isSearching: boolean;
  searchError: string | null;
  onSetActiveMood: (mood: MoodTag | null) => void;
  onSetShowAllSongs: (updater: (prev: boolean) => boolean) => void;
  onSetArtistProfileOpen: (open: boolean) => void;
  onSetOpenedCollection: (col: OnlineCollectionDetails | null) => void;
  onSetSearchError: (err: string | null) => void;
  onRunOnlineSearch: (rawQuery: string, force?: boolean) => Promise<void>;
  onSearchQueryChange: (q: string) => void;
  onPlayTrack: (track: Track, contextTracks?: Track[]) => void;
  onPlayCollection: (collectionTracks: Track[], shuffle: boolean) => void;
  onToggleLike: (trackId: string) => void;
  onDownloadOnlineTrack: (
    track: OnlineTrack,
    opts?: {
      categoryFolder?: string;
      collectionFolder?: string;
      trackIndex?: number;
    },
  ) => Promise<void>;
  onDownloadOnlineCollection: (details: OnlineCollectionDetails) => Promise<void>;
  onRequestDeleteOnlineTrack: (song: OnlineTrack) => void;
  onRequestDeleteOnlineCollection: (collection: {
    id: string;
    kind: "album" | "playlist";
    title: string;
    artist: string;
    songCount?: number;
    songIds?: string[];
    songTitles?: string[];
  }) => void;
  onToggleDownloadLocalTrack: (trackId: string) => void;
  onToggleDownloadLocalAlbum: (albumId: string) => void;
  onSaveOnlinePlaylist: (details: OnlineCollectionDetails) => void;
  onOpenStack: (stackId: string) => void;
  onOpenLibrary: () => void;
  onSelectMood: (mood: MoodTag) => void;
  onTrackContextMenu: (
    e: MouseEvent,
    track: Track,
    opts?: { index?: number; collectionTracks?: Track[] },
  ) => void;
}

export default function SearchView({
  tracks,
  folders,
  playlists,
  searchQuery,
  currentTrackId,
  likedTrackIds,
  downloadedTrackIds,
  downloadedAlbumIds,
  downloadingIds,
  justDownloadedIds,
  outputQuality,
  onlineData,
  artistProfile,
  artistProfileOpen,
  openedCollection,
  isSearching,
  searchError,
  onSetArtistProfileOpen,
  onSetOpenedCollection,
  onSetSearchError,
  onPlayTrack,
  onPlayCollection,
  onToggleLike,
  onDownloadOnlineTrack,
  onDownloadOnlineCollection,
  onRequestDeleteOnlineTrack,
  onRequestDeleteOnlineCollection,
  onToggleDownloadLocalTrack,
  onToggleDownloadLocalAlbum,
  onSaveOnlinePlaylist,
  onOpenStack,
  onOpenLibrary,
  onTrackContextMenu,
}: SearchViewProps) {
  const isTauri = "__TAURI_INTERNALS__" in window;
  const [loadingCollection, setLoadingCollection] = useState(false);
  const [pendingCollectionIds, setPendingCollectionIds] = useState<string[]>(
    [],
  );

  const handleOpenAlbumInline = async (album: OnlineAlbumItem) => {
    if (!isTauri) return;
    setLoadingCollection(true);
    onSetSearchError(null);
    try {
      const details = await invoke<OnlineCollectionDetails>(
        "saavn_get_album_details",
        { albumId: album.id },
      );
      onSetOpenedCollection(details);
    } catch (err) {
      onSetSearchError(
        err instanceof Error ? err.message : "Failed to load album tracks",
      );
    } finally {
      setLoadingCollection(false);
    }
  };

  const handleOpenPlaylistInline = async (playlist: OnlinePlaylistItem) => {
    if (!isTauri) return;
    setLoadingCollection(true);
    onSetSearchError(null);
    try {
      const details = await invoke<OnlineCollectionDetails>(
        "saavn_get_playlist_details",
        { playlistId: playlist.id },
      );
      onSetOpenedCollection(details);
    } catch (err) {
      onSetSearchError(
        err instanceof Error ? err.message : "Failed to load playlist tracks",
      );
    } finally {
      setLoadingCollection(false);
    }
  };

  const handleDownloadAlbumDirect = async (album: OnlineAlbumItem) => {
    if (!isTauri) return;
    setPendingCollectionIds((prev) =>
      prev.includes(album.id) ? prev : [...prev, album.id],
    );
    try {
      const details = await invoke<OnlineCollectionDetails>(
        "saavn_get_album_details",
        { albumId: album.id },
      );
      await onDownloadOnlineCollection(details);
    } catch {
      // handled cleanly
    } finally {
      setPendingCollectionIds((prev) => prev.filter((id) => id !== album.id));
    }
  };

  const handleDownloadPlaylistDirect = async (playlist: OnlinePlaylistItem) => {
    if (!isTauri) return;
    setPendingCollectionIds((prev) =>
      prev.includes(playlist.id) ? prev : [...prev, playlist.id],
    );
    try {
      const details = await invoke<OnlineCollectionDetails>(
        "saavn_get_playlist_details",
        { playlistId: playlist.id },
      );
      await onDownloadOnlineCollection(details);
    } catch {
      // handled cleanly
    } finally {
      setPendingCollectionIds((prev) =>
        prev.filter((id) => id !== playlist.id),
      );
    }
  };

  const q = searchQuery.trim().toLowerCase();
  const localOnlyTracks = useMemo(
    () => tracks.filter((t) => Boolean(t.isLocal)),
    [tracks],
  );
  const hasRealMusic = localOnlyTracks.length > 0;

  const isOnlineTrackLiked = (track: Track) => {
    if (likedTrackIds.includes(track.id)) return true;
    const tKey = track.title.trim().toLowerCase();
    const aKey = (track.artist.split(",")[0] || track.artist).trim().toLowerCase();
    return localOnlyTracks.some(
      (lt) =>
        (likedTrackIds.includes(lt.id) ||
          lt.folderName?.trim().toLowerCase() === "liked") &&
        lt.title.trim().toLowerCase() === tKey &&
        (!aKey || lt.artist.toLowerCase().includes(aKey)),
    );
  };

  const localMatchingTracks = useMemo(() => {
    const list = hasRealMusic
      ? localOnlyTracks
      : isTauri
        ? []
        : tracks.filter((t) => !t.isOnlineStream);
    if (q) {
      return list.filter(
        (t) =>
          t.title.toLowerCase().includes(q) ||
          t.artist.toLowerCase().includes(q) ||
          t.album.toLowerCase().includes(q),
      );
    }
    return list;
  }, [hasRealMusic, localOnlyTracks, tracks, q]);

  const localMatchingAlbums = useMemo(() => {
    if (hasRealMusic || isTauri) return [];
    if (!q) return ARTIST_ALBUMS;
    const filtered = ARTIST_ALBUMS.filter(
      (a) =>
        a.title.toLowerCase().includes(q) || a.artist.toLowerCase().includes(q),
    );
    return filtered.length > 0 ? filtered : ARTIST_ALBUMS;
  }, [q, hasRealMusic]);

  const showingOnline = Boolean(onlineData && q.length > 0);
  const activeArtist = artistProfile ?? onlineData?.topArtist ?? null;

  const displayedOnlineSongs = useMemo(() => {
    if (!onlineData) return [];
    if (onlineData.songs.length > 0) return onlineData.songs;
    return activeArtist?.topSongs ?? [];
  }, [onlineData, activeArtist]);

  const visibleOnlineSongs = displayedOnlineSongs;
  const visibleLocalTracks = localMatchingTracks;

  const displayedOnlineAlbums = useMemo(() => {
    if (!onlineData) return [];
    const seen = new Set<string>();
    const combined: OnlineAlbumItem[] = [];
    for (const a of [
      ...(activeArtist?.albums ?? []),
      ...onlineData.albums,
    ]) {
      if (!seen.has(a.id)) {
        seen.add(a.id);
        combined.push(a);
      }
    }
    return combined;
  }, [onlineData, activeArtist]);

  const displayedOnlinePlaylists = useMemo(() => {
    if (!onlineData) return [];
    const seen = new Set<string>();
    const combined: OnlinePlaylistItem[] = [];
    for (const p of [
      ...(activeArtist?.playlists ?? []),
      ...onlineData.playlists,
    ]) {
      if (!seen.has(p.id)) {
        seen.add(p.id);
        combined.push(p);
      }
    }
    return combined;
  }, [onlineData, activeArtist]);

  /* ==============================================================
     MODE C: INLINE ALBUM OR PLAYLIST DETAIL VIEW INSIDE SEARCH
     ============================================================== */
  if (openedCollection) {
    const playableTracks = openedCollection.songs.map((s, idx) =>
      onlineTrackToTrack(s, idx, outputQuality),
    );
    const isAlbum = openedCollection.kind === "album";
    const collectionDownloaded = downloadedAlbumIds.includes(
      `saavn-col-${openedCollection.id}`,
    );
    const isBatchDownloading =
      pendingCollectionIds.includes(openedCollection.id) ||
      downloadingIds.includes(`col-${openedCollection.id}`);

    return (
      <section className="shell-view nt-view">
        <header className="nt-view-header">
          <div className="nt-playlist-breadcrumb">
            <button
              type="button"
              className="nt-pill-secondary"
              onClick={() => onSetOpenedCollection(null)}
            >
              <BackIcon className="win-icon-sm" />
              <span>
                {artistProfileOpen && activeArtist
                  ? `Back to ${activeArtist.name}`
                  : "Back to Search"}
              </span>
            </button>
            <span className="pill-badge pill-accent">
              {isAlbum ? "Album" : "Playlist"}
            </span>
          </div>

          <div className="nt-index-actions">
            <button
              type="button"
              className="nt-pill-secondary"
              onClick={() => onSaveOnlinePlaylist(openedCollection)}
            >
              + Save as Playlist
            </button>
          </div>
        </header>

        <section className="fluent-card nt-index-panel">
          <div className="nt-index-header">
            <div className="nt-index-title-wrap">
              <div className="nt-stack-art art-grid is-accent">
                <ArtworkCover
                  src={
                    openedCollection.artworkUrl ||
                    openedCollection.songs[0]?.artworkUrl
                  }
                  alt={openedCollection.title}
                  glyph={isAlbum ? "mountain" : "moon"}
                  glyphSize={20}
                />
              </div>
              <div className="nt-card-copy">
                <span className="nt-index-kicker">
                  {openedCollection.subtitle}
                </span>
                <h2 className="nt-index-title">{openedCollection.title}</h2>
              </div>
            </div>

            <div className="nt-index-actions">
              <button
                type="button"
                className="nt-pill-primary"
                disabled={playableTracks.length === 0}
                onClick={() => onPlayCollection(playableTracks, false)}
              >
                Play
              </button>
              <button
                type="button"
                className="nt-pill-secondary"
                disabled={playableTracks.length === 0}
                onClick={() => onPlayCollection(playableTracks, true)}
              >
                Shuffle
              </button>
              <button
                type="button"
                aria-label={
                  isBatchDownloading
                    ? "Saving tracks"
                    : collectionDownloaded
                      ? `Delete ${openedCollection.title}`
                      : `Download ${isAlbum ? "Album" : "Playlist"}`
                }
                className={`nt-pill-secondary nt-icon-pill ${
                  isBatchDownloading ? "is-downloading" : ""
                } ${collectionDownloaded ? "nt-danger-pill" : ""}`}
                disabled={
                  isBatchDownloading ||
                  (!collectionDownloaded && playableTracks.length === 0)
                }
                onClick={() => {
                  if (collectionDownloaded) {
                    onRequestDeleteOnlineCollection({
                      id: openedCollection.id,
                      kind: openedCollection.kind,
                      title: openedCollection.title,
                      artist: openedCollection.artist,
                      songCount: openedCollection.songs.length,
                      songIds: openedCollection.songs.map((s) => s.id),
                      songTitles: openedCollection.songs.map((s) => s.title),
                    });
                  } else {
                    void onDownloadOnlineCollection(openedCollection);
                  }
                }}
                title={
                  collectionDownloaded
                    ? "Delete downloaded files from Windows"
                    : "Download all tracks in 320 kbps AAC to Music folder"
                }
              >
                {isBatchDownloading ? (
                  <DownloadSpinnerIcon size={15} />
                ) : collectionDownloaded ? (
                  <>
                    <TrashIcon size={14} />
                    <span>Delete</span>
                  </>
                ) : (
                  <>
                    <DownloadIcon className="win-icon-sm" />
                    <span>
                      Download {isAlbum ? "Album" : "Playlist"} (
                      {openedCollection.songs.length})
                    </span>
                  </>
                )}
              </button>
            </div>
          </div>

          <div className="nt-index-cols mono-sm">
            <div className="nt-index-cols-left">
              <span className="nt-col-num">#</span>
              <span>Title &amp; Artist</span>
            </div>
            <div className="nt-index-cols-right">
              <span>Time</span>
              <span className="nt-col-action">Save</span>
            </div>
          </div>

          <div className="nt-index-rows">
            {openedCollection.songs.length === 0 ? (
              <div className="nt-empty-row">
                No tracks returned for this collection.
              </div>
            ) : (
              openedCollection.songs.map((song, idx) => {
                const track = playableTracks[idx];
                const isCurrent = track.id === currentTrackId;
                const isLiked = isOnlineTrackLiked(track);
                const isDownloaded = downloadedTrackIds.includes(track.id);
                const isDownloading = downloadingIds.includes(song.id);
                const justDownloaded = justDownloadedIds.includes(track.id);
                const numLabel = String(idx + 1).padStart(2, "0");

                return (
                  <div
                    key={`${openedCollection.id}-${song.id}-${idx}`}
                    className={`nt-index-row ${isCurrent ? "is-active" : ""}`}
                    role="button"
                    tabIndex={0}
                    onClick={() => onPlayTrack(track, playableTracks)}
                    onContextMenu={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      onTrackContextMenu(e, track, {
                        index: idx,
                        collectionTracks: playableTracks,
                      });
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        onPlayTrack(track, playableTracks);
                      }
                    }}
                  >
                    <div className="nt-index-row-left">
                      <span
                        className={`mono-sm nt-col-num ${
                          isCurrent ? "nt-accent-label" : "nt-muted-label"
                        }`}
                      >
                        {numLabel}
                      </span>
                      <div
                        className={`nt-row-art-sm art-grid ${
                          isCurrent ? "is-accent" : ""
                        }`}
                      >
                        <ArtworkCover
                          src={song.artworkUrl}
                          alt={song.title}
                          glyph={track.artGlyph}
                          glyphSize={14}
                        />
                      </div>
                      <div className="nt-card-copy">
                        <div
                          className={`nt-card-title ${
                            isCurrent ? "nt-accent-label" : ""
                          }`}
                        >
                          {song.title}
                        </div>
                        <div className="nt-card-sub">
                          {song.artist} · {song.album} ·{" "}
                          {song.has320kbps ? "320k AAC" : "160k AAC"}
                        </div>
                      </div>
                    </div>

                    <div className="nt-index-row-right">
                      <span className="mono-sm nt-muted-label">
                        {track.durationLabel}
                      </span>
                      {isDownloading ? (
                        <button
                          type="button"
                          aria-label={`Saving ${song.title}`}
                          disabled
                          className="nt-download-btn-sm is-downloading"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <DownloadSpinnerIcon size={13} />
                        </button>
                      ) : justDownloaded ? (
                        <button
                          type="button"
                          aria-label={`Saved ${song.title}`}
                          disabled
                          className="nt-download-btn-sm is-just-downloaded"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <CheckIcon className="win-icon-sm" />
                        </button>
                      ) : isDownloaded ? (
                        <>
                          <button
                            type="button"
                            aria-label={`Like ${song.title}`}
                            aria-pressed={isLiked}
                            className={`nt-row-like-btn ${isLiked ? "is-liked" : ""}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              onToggleLike(track.id);
                            }}
                          >
                            <HeartIcon filled={isLiked} size={16} />
                          </button>
                          <button
                            type="button"
                            aria-label={`Delete ${song.title}`}
                            title="Delete downloaded file from Windows"
                            className="nt-download-btn-sm nt-danger-icon-btn"
                            onClick={(e) => {
                              e.stopPropagation();
                              onRequestDeleteOnlineTrack(song);
                            }}
                          >
                            <TrashIcon size={13} />
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          aria-label={`Download ${song.title}`}
                          title="Download 320 kbps AAC to Music folder"
                          className="nt-download-btn-sm"
                          onClick={(e) => {
                            e.stopPropagation();
                            void onDownloadOnlineTrack(song, {
                              categoryFolder: isAlbum ? undefined : "Playlists",
                              collectionFolder: openedCollection.title,
                              trackIndex: idx,
                            });
                          }}
                        >
                          <DownloadIcon className="win-icon-sm" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </section>
      </section>
    );
  }

  /* ==============================================================
     MODE B: INLINE ARTIST / SINGER PROFILE VIEW INSIDE SEARCH
     ============================================================== */
  if (artistProfileOpen && activeArtist) {
    const artistPlayableSongs = activeArtist.topSongs.map((s, idx) =>
      onlineTrackToTrack(s, idx, outputQuality),
    );
    const artistTopBatchKey = `col-artist-${activeArtist.id}`;
    const isDownloadingArtistTop = downloadingIds.includes(artistTopBatchKey);
    const artistTopDownloaded = downloadedAlbumIds.includes(
      `saavn-col-artist-${activeArtist.id}`,
    );

    return (
      <section className="shell-view nt-view">
        <header className="nt-view-header">
          <div className="nt-playlist-breadcrumb">
            <button
              type="button"
              className="nt-pill-secondary"
              onClick={() => onSetArtistProfileOpen(false)}
            >
              <BackIcon className="win-icon-sm" />
              <span>Back to Search</span>
            </button>
            <span className="pill-badge pill-accent">
              Artist Profile{activeArtist.isVerified ? " · Verified" : ""}
            </span>
          </div>

          <div className="nt-index-actions">
            {loadingCollection && (
              <span className="mono-sm nt-muted-label">Loading tracks...</span>
            )}
          </div>
        </header>

        <section className="fluent-card nt-artist-hero-card">
          <div className="nt-index-title-wrap">
            <div className="nt-artist-avatar art-grid is-accent">
              <ArtworkCover
                src={activeArtist.artworkUrl}
                alt={activeArtist.name}
                glyph="mountain"
                glyphSize={24}
              />
            </div>
            <div className="nt-card-copy">
              <span className="nt-index-kicker">
                {activeArtist.followerCount} · {activeArtist.songCount} top songs
                · {activeArtist.albumCount} releases ·{" "}
                {activeArtist.playlists.length} playlists
              </span>
              <h2 className="nt-index-title">{activeArtist.name}</h2>
            </div>
          </div>

          <div className="nt-index-actions">
            <button
              type="button"
              className="nt-pill-primary"
              disabled={artistPlayableSongs.length === 0}
              onClick={() => onPlayCollection(artistPlayableSongs, false)}
            >
              Play Top Songs
            </button>
            <button
              type="button"
              className="nt-pill-secondary"
              disabled={artistPlayableSongs.length === 0}
              onClick={() => onPlayCollection(artistPlayableSongs, true)}
            >
              Shuffle
            </button>
            <button
              type="button"
              aria-label={
                isDownloadingArtistTop
                  ? "Saving top songs"
                  : artistTopDownloaded
                    ? "Downloaded"
                    : "Download Top Songs"
              }
              className={`nt-pill-secondary nt-icon-pill ${
                isDownloadingArtistTop ? "is-downloading" : ""
              } ${artistTopDownloaded ? "is-downloaded" : ""}`}
              disabled={
                artistPlayableSongs.length === 0 || isDownloadingArtistTop
              }
              onClick={() =>
                void onDownloadOnlineCollection({
                  id: `artist-${activeArtist.id}`,
                  kind: "album",
                  title: "Top Songs",
                  subtitle: `${activeArtist.name} Top Songs`,
                  artist: activeArtist.name,
                  year: new Date().getFullYear(),
                  artworkUrl: activeArtist.artworkUrl,
                  songs: activeArtist.topSongs,
                })
              }
            >
              {isDownloadingArtistTop ? (
                <DownloadSpinnerIcon size={15} />
              ) : artistTopDownloaded ? (
                <>
                  <CheckIcon className="win-icon-sm" />
                  <span>Downloaded</span>
                </>
              ) : (
                <>
                  <DownloadIcon className="win-icon-sm" />
                  <span>Download Top ({activeArtist.topSongs.length})</span>
                </>
              )}
            </button>
          </div>
        </section>

        {/* Artist Songs */}
        <section className="nt-section">
          <div className="nt-section-head">
            <h3 className="nt-section-title">
              Popular Songs by {activeArtist.name}
            </h3>
            <span className="mono-sm nt-muted-label">
              {activeArtist.topSongs.length} tracks
            </span>
          </div>
          <div className="fluent-card nt-list-card">
            {activeArtist.topSongs.map((song, idx) => {
              const track = artistPlayableSongs[idx];
              const active = track.id === currentTrackId;
              const isLiked = isOnlineTrackLiked(track);
              const downloaded = downloadedTrackIds.includes(track.id);
              const downloading = downloadingIds.includes(song.id);
              const justDownloaded = justDownloadedIds.includes(track.id);
              return (
                <div
                  key={`art-song-${song.id}-${idx}`}
                  className={`nt-track-list-row ${active ? "is-active" : ""}`}
                  onClick={() => onPlayTrack(track, artistPlayableSongs)}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    onTrackContextMenu(e, track, {
                      index: idx,
                      collectionTracks: artistPlayableSongs,
                    });
                  }}
                  role="button"
                  tabIndex={0}
                >
                  <div className="nt-track-row-left">
                    <span className="mono-sm nt-col-num nt-muted-label">
                      {String(idx + 1).padStart(2, "0")}
                    </span>
                    <div
                      className={`nt-row-art art-grid ${
                        active ? "is-accent" : ""
                      }`}
                    >
                      <ArtworkCover
                        src={song.artworkUrl}
                        alt={song.title}
                        glyph={track.artGlyph}
                        glyphSize={15}
                      />
                    </div>
                    <div className="nt-card-copy">
                      <div className="nt-card-title">{song.title}</div>
                      <div className="nt-card-sub">
                        {song.artist} · {song.album}
                      </div>
                    </div>
                  </div>
                  <div className="nt-track-row-right">
                    <span className="pill-badge">
                      {song.has320kbps ? "320k" : "160k"}
                    </span>
                    <span className="mono-sm nt-muted-label">
                      {track.durationLabel}
                    </span>
                    {downloading ? (
                      <button
                        type="button"
                        aria-label={`Saving ${song.title}`}
                        className="nt-download-btn is-downloading"
                        disabled
                        onClick={(e) => e.stopPropagation()}
                      >
                        <DownloadSpinnerIcon size={14} />
                      </button>
                    ) : justDownloaded ? (
                      <button
                        type="button"
                        aria-label={`Saved ${song.title}`}
                        className="nt-download-btn is-just-downloaded"
                        disabled
                        onClick={(e) => e.stopPropagation()}
                      >
                        <CheckIcon className="win-icon-sm" />
                      </button>
                    ) : downloaded ? (
                      <>
                        <button
                          type="button"
                          aria-label={`Like ${song.title}`}
                          aria-pressed={isLiked}
                          className={`nt-row-like-btn ${isLiked ? "is-liked" : ""}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            onToggleLike(track.id);
                          }}
                        >
                          <HeartIcon filled={isLiked} size={16} />
                        </button>
                        <button
                          type="button"
                          aria-label={`Delete ${song.title}`}
                          title="Delete downloaded file from Windows"
                          className="nt-download-btn-sm nt-danger-icon-btn"
                          onClick={(e) => {
                            e.stopPropagation();
                            onRequestDeleteOnlineTrack(song);
                          }}
                        >
                          <TrashIcon size={13} />
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        aria-label={`Download ${song.title}`}
                        className="nt-download-btn"
                        onClick={(e) => {
                          e.stopPropagation();
                          void onDownloadOnlineTrack(song);
                        }}
                      >
                        <DownloadIcon className="win-icon-sm" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Artist Albums & Singles */}
        {activeArtist.albums.length > 0 && (
          <section className="nt-section">
            <div className="nt-section-head">
              <h3 className="nt-section-title">
                Albums &amp; Singles by {activeArtist.name}
              </h3>
              <span className="mono-sm nt-muted-label">
                {activeArtist.albums.length} releases
              </span>
            </div>
            <div className="nt-grid-6">
              {activeArtist.albums.map((album, idx) => {
                const downloaded = downloadedAlbumIds.includes(
                  `saavn-col-${album.id}`,
                );
                const isDownloading =
                  pendingCollectionIds.includes(album.id) ||
                  downloadingIds.includes(`col-${album.id}`);
                return (
                  <article
                    key={`art-alb-${album.id}`}
                    className="nt-album-card"
                    onClick={() => void handleOpenAlbumInline(album)}
                    role="button"
                    tabIndex={0}
                  >
                    <div
                      className={`nt-square-art art-grid ${
                        idx === 0 ? "is-accent" : ""
                      }`}
                    >
                      <ArtworkCover
                        src={album.artworkUrl}
                        alt={album.title}
                        glyph={GLYPH_CYCLE[idx % GLYPH_CYCLE.length]}
                        glyphSize={20}
                      />
                    </div>
                    <div className="nt-album-meta-row">
                      <div className="nt-card-copy">
                        <div className="nt-card-title">{album.title}</div>
                        <div className="mono-sm nt-muted-label">
                          {album.year} ·{" "}
                          {album.isSingle ? "Single" : `${album.songCount} tracks`}
                        </div>
                      </div>
                      <button
                        type="button"
                        aria-label={
                          downloaded
                            ? `Delete ${album.title}`
                            : `Download ${album.title}`
                        }
                        title={
                          downloaded
                            ? "Delete downloaded files from Windows"
                            : "Download album to Music folder"
                        }
                        disabled={isDownloading}
                        className={`nt-download-btn-sm ${
                          downloaded ? "nt-danger-icon-btn" : ""
                        } ${isDownloading ? "is-downloading" : ""}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          if (downloaded) {
                            onRequestDeleteOnlineCollection({
                              id: album.id,
                              kind: "album",
                              title: album.title,
                              artist: album.artist,
                              songCount: album.songCount,
                            });
                          } else {
                            void handleDownloadAlbumDirect(album);
                          }
                        }}
                      >
                        {isDownloading ? (
                          <DownloadSpinnerIcon size={13} />
                        ) : downloaded ? (
                          <TrashIcon size={13} />
                        ) : (
                          <DownloadIcon className="win-icon-sm" />
                        )}
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          </section>
        )}

        {/* Artist Playlists */}
        {activeArtist.playlists.length > 0 && (
          <section className="nt-section">
            <div className="nt-section-head">
              <h3 className="nt-section-title">
                Playlists by &amp; Featuring {activeArtist.name}
              </h3>
              <span className="mono-sm nt-muted-label">
                {activeArtist.playlists.length} playlists
              </span>
            </div>
            <div className="nt-grid-4">
              {activeArtist.playlists.map((pl, idx) => {
                const downloaded = downloadedAlbumIds.includes(
                  `saavn-col-${pl.id}`,
                );
                const isDownloading =
                  pendingCollectionIds.includes(pl.id) ||
                  downloadingIds.includes(`col-${pl.id}`);
                return (
                  <div
                    key={`art-pl-${pl.id}`}
                    role="button"
                    tabIndex={0}
                    className="nt-compact-card"
                    onClick={() => void handleOpenPlaylistInline(pl)}
                  >
                    <div
                      className={`nt-compact-art art-grid ${
                        idx === 0 ? "is-accent" : ""
                      }`}
                    >
                      <ArtworkCover
                        src={pl.artworkUrl}
                        alt={pl.title}
                        glyph={GLYPH_CYCLE[idx % GLYPH_CYCLE.length]}
                        glyphSize={18}
                      />
                    </div>
                    <div className="nt-card-copy">
                      <div className="nt-card-title">{pl.title}</div>
                      <div className="mono-sm nt-muted-label">
                        {pl.songCount > 0 ? `${pl.songCount} songs` : pl.subtitle}
                      </div>
                    </div>
                    <button
                      type="button"
                      aria-label={
                        downloaded
                          ? `Delete playlist ${pl.title}`
                          : `Download playlist ${pl.title}`
                      }
                      title={
                        downloaded
                          ? "Delete downloaded files from Windows"
                          : "Download playlist to Music/Playlists folder"
                      }
                      disabled={isDownloading}
                      className={`nt-download-btn-sm ${
                        downloaded ? "nt-danger-icon-btn" : ""
                      } ${isDownloading ? "is-downloading" : ""}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        if (downloaded) {
                          onRequestDeleteOnlineCollection({
                            id: pl.id,
                            kind: "playlist",
                            title: pl.title,
                            artist: pl.subtitle || "Playlists",
                            songCount: pl.songCount,
                          });
                        } else {
                          void handleDownloadPlaylistDirect(pl);
                        }
                      }}
                    >
                      {isDownloading ? (
                        <DownloadSpinnerIcon size={13} />
                      ) : downloaded ? (
                        <TrashIcon size={13} />
                      ) : (
                        <DownloadIcon className="win-icon-sm" />
                      )}
                    </button>
                  </div>
                );
              })}
            </div>
          </section>
        )}
      </section>
    );
  }

  /* ==============================================================
     MODE A: MAIN SEARCH & BROWSE VIEW (uses global TitleBar search)
     ============================================================== */
  const hasStatusStrip = Boolean(
    onlineData?.resolvedSource || loadingCollection || searchError,
  );

  const primaryLocalFolder = folders[0] ?? null;

  return (
    <section className="shell-view nt-view">
      {hasStatusStrip && (
        <div className="nt-search-status-row">
          {onlineData?.resolvedSource && (
            <span className="pill-badge pill-accent">
              Resolved from {onlineData.resolvedSource} → “
              {onlineData.resolvedQuery}”
            </span>
          )}
          {loadingCollection && (
            <span className="mono-sm nt-muted-label">
              Opening collection inside Search...
            </span>
          )}
          {searchError && (
            <span className="mono-sm nt-error-label">{searchError}</span>
          )}
        </div>
      )}

      {/* Top Result + Songs & Singles (default 3 rows to align with Top Result card) */}
      <div className="nt-search-top-grid">
        <section className="nt-section nt-search-top-result">
          <div className="nt-section-head">
            <h2 className="view-title">Top Result</h2>
          </div>

          {showingOnline && activeArtist ? (
            <article
              className="fluent-card nt-top-result-card is-clickable"
              onClick={() => onSetArtistProfileOpen(true)}
            >
              <div className="nt-top-result-row">
                <div className="nt-artist-avatar art-grid is-accent">
                  <ArtworkCover
                    src={activeArtist.artworkUrl}
                    alt={activeArtist.name}
                    glyph="mountain"
                    glyphSize={24}
                  />
                </div>
                <span className="mono-sm nt-muted-label nt-nowrap">
                  {activeArtist.albumCount} albums ·{" "}
                  {activeArtist.playlists.length} playlists
                </span>
              </div>
              <div className="nt-top-result-bottom">
                <div className="nt-card-copy">
                  <div className="nt-top-artist-name">{activeArtist.name}</div>
                  <span className="pill-badge pill-accent">
                    Artist · {activeArtist.followerCount}
                  </span>
                </div>
                <button
                  type="button"
                  className="nt-pill-primary"
                  onClick={(e) => {
                    e.stopPropagation();
                    const songs = (
                      displayedOnlineSongs.length > 0
                        ? displayedOnlineSongs
                        : activeArtist.topSongs
                    ).map((song, i) =>
                      onlineTrackToTrack(song, i, outputQuality),
                    );
                    if (songs.length > 0) {
                      onPlayCollection(songs, false);
                    } else {
                      onSetArtistProfileOpen(true);
                    }
                  }}
                >
                  <PlayGlyphIcon size={11} />
                  <span>Play Artist</span>
                </button>
              </div>
            </article>
          ) : hasRealMusic || isTauri ? (
            <article
              className="fluent-card nt-top-result-card is-clickable"
              onClick={onOpenLibrary}
            >
              <div className="nt-top-result-row">
                <div className="nt-artist-avatar art-grid is-accent">
                  <ArtworkCover
                    src={
                      primaryLocalFolder?.artworkUrl ||
                      localMatchingTracks[0]?.artworkUrl
                    }
                    alt={primaryLocalFolder?.name || "Local Music"}
                    glyph={primaryLocalFolder?.artGlyph || "mountain"}
                    glyphSize={24}
                  />
                </div>
                <span className="mono-sm nt-muted-label nt-nowrap">
                  {folders.length} folders · {localOnlyTracks.length} songs
                </span>
              </div>
              <div className="nt-top-result-bottom">
                <div className="nt-card-copy">
                  <div className="nt-top-artist-name">
                    {localMatchingTracks[0]?.artist ||
                      primaryLocalFolder?.name ||
                      "Local Music"}
                  </div>
                  <span className="pill-badge pill-accent">
                    Local Library Index
                  </span>
                </div>
                <button
                  type="button"
                  className="nt-pill-primary"
                  onClick={(e) => {
                    e.stopPropagation();
                    if (localMatchingTracks.length > 0) {
                      onPlayCollection(localMatchingTracks, false);
                    } else {
                      onOpenLibrary();
                    }
                  }}
                >
                  <PlayGlyphIcon size={11} />
                  <span>Play Songs</span>
                </button>
              </div>
            </article>
          ) : isTauri ? (
            <article className="fluent-card nt-top-result-card is-clickable" onClick={onOpenLibrary}>
              <div className="nt-top-result-row">
                <div className="nt-artist-avatar art-grid">
                  <ArtworkGlyph glyph="mountain" size={24} />
                </div>
                <span className="mono-sm nt-muted-label nt-nowrap">
                  {folders.length} folders · 0 songs
                </span>
              </div>
              <div className="nt-top-result-bottom">
                <div className="nt-card-copy">
                  <div className="nt-top-artist-name">Search Online Music</div>
                  <span className="pill-badge pill-accent">
                    Type a song, singer, or paste a Spotify/YouTube link above
                  </span>
                </div>
              </div>
            </article>
          ) : (
            <article className="fluent-card nt-top-result-card">
              <div className="nt-top-result-row">
                <div className="nt-artist-avatar art-grid">
                  <ArtworkGlyph glyph="mountain" size={24} />
                </div>
                <span className="mono-sm nt-muted-label nt-nowrap">
                  12 albums · 48 songs
                </span>
              </div>
              <div className="nt-top-result-bottom">
                <div className="nt-card-copy">
                  <div className="nt-top-artist-name">
                    {localMatchingTracks[0]?.artist.split(",")[0].trim() ||
                      "Aarav Sen"}
                  </div>
                  <span className="pill-badge pill-accent">
                    Artist · 1.2M monthly listeners
                  </span>
                </div>
                <button
                  type="button"
                  className="nt-pill-primary"
                  onClick={() => {
                    if (localMatchingTracks.length > 0) {
                      onPlayCollection(localMatchingTracks, false);
                    } else {
                      onOpenStack("focus");
                    }
                  }}
                >
                  <PlayGlyphIcon size={11} />
                  <span>Play Artist</span>
                </button>
              </div>
            </article>
          )}
        </section>

        <section className="nt-section nt-search-songs">
          <div className="nt-section-head">
            <h2 className="view-title">Songs &amp; Singles</h2>
<span className="mono-sm nt-muted-label">
              {isSearching
                ? "Searching..."
                : showingOnline
                  ? `${displayedOnlineSongs.length} songs · Scroll`
                  : `${localMatchingTracks.length} songs · Scroll`}
            </span>
          </div>

          <div className="fluent-card nt-list-card nt-search-songs-scroll">
            {showingOnline ? (
              displayedOnlineSongs.length === 0 ? (
                <div className="nt-empty-row">
                  No online songs matched “{searchQuery.trim()}”.
                </div>
              ) : (
                (() => {
                  const playableList = visibleOnlineSongs.map((s, idx) =>
                    onlineTrackToTrack(s, idx, outputQuality),
                  );
                  return visibleOnlineSongs.map((song, idx) => {
                    const track = playableList[idx];
                    const active = track.id === currentTrackId;
                    const isLiked = isOnlineTrackLiked(track);
                    const downloaded = downloadedTrackIds.includes(track.id);
                    const downloading = downloadingIds.includes(song.id);
                    const justDownloaded = justDownloadedIds.includes(track.id);
                    return (
                      <div
                        key={`onl-song-${song.id}-${idx}`}
                        className={`nt-track-list-row ${active ? "is-active" : ""}`}
                        onClick={() => onPlayTrack(track, playableList)}
                        onContextMenu={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          onTrackContextMenu(e, track, {
                            index: idx,
                            collectionTracks: playableList,
                          });
                        }}
                        role="button"
                        tabIndex={0}
                      >
                        <div className="nt-track-row-left">
                          <div
                            className={`nt-row-art art-grid ${
                              active ? "is-accent" : ""
                            }`}
                          >
                            <ArtworkCover
                              src={song.artworkUrl}
                              alt={song.title}
                              glyph={track.artGlyph}
                              glyphSize={16}
                            />
                          </div>
                          <div className="nt-card-copy">
                            <div className="nt-card-title">{song.title}</div>
                            <div className="nt-card-sub">
                              {song.artist} · {song.album}
                            </div>
                          </div>
                        </div>

                        <div className="nt-track-row-right">
                          <span className="mono-sm nt-muted-label">
                            {track.durationLabel}
                          </span>
                          {downloading ? (
                            <button
                              type="button"
                              aria-label={`Saving ${song.title}`}
                              disabled
                              className="nt-download-btn is-downloading"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <DownloadSpinnerIcon size={14} />
                            </button>
                          ) : justDownloaded ? (
                            <button
                              type="button"
                              aria-label={`Saved ${song.title}`}
                              disabled
                              className="nt-download-btn is-just-downloaded"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <CheckIcon className="win-icon-sm" />
                            </button>
                          ) : downloaded ? (
                            <>
                              <button
                                type="button"
                                aria-label={`Like ${song.title}`}
                                aria-pressed={isLiked}
                                className={`nt-row-like-btn ${isLiked ? "is-liked" : ""}`}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onToggleLike(track.id);
                                }}
                              >
                                <HeartIcon filled={isLiked} size={16} />
                              </button>
                              <button
                                type="button"
                                aria-label={`Delete ${song.title}`}
                                title="Delete downloaded file from Windows"
                                className="nt-download-btn-sm nt-danger-icon-btn"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onRequestDeleteOnlineTrack(song);
                                }}
                              >
                                <TrashIcon size={13} />
                              </button>
                            </>
                          ) : (
                            <button
                              type="button"
                              aria-label={`Download ${song.title}`}
                              title="Download 320 kbps AAC to Music folder"
                              className="nt-download-btn"
                              onClick={(e) => {
                                e.stopPropagation();
                                void onDownloadOnlineTrack(song);
                              }}
                            >
                              <DownloadIcon className="win-icon-sm" />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  });
                })()
              )
            ) : visibleLocalTracks.length === 0 ? (
              <div className="nt-empty-row">
                {searchQuery.trim()
                  ? `No tracks matched “${searchQuery.trim()}”.`
                  : "Type above to search online songs, albums, or singers."}
              </div>
            ) : (
              visibleLocalTracks.map((track, idx) => {
                const active = track.id === currentTrackId;
                const isLiked = isOnlineTrackLiked(track);
                const downloaded = downloadedTrackIds.includes(track.id);
                const justDownloaded = justDownloadedIds.includes(track.id);
                return (
                  <div
                    key={track.id}
                    className={`nt-track-list-row ${active ? "is-active" : ""}`}
                    onClick={() => onPlayTrack(track, localMatchingTracks)}
                    onContextMenu={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      onTrackContextMenu(e, track, {
                        index: idx,
                        collectionTracks: localMatchingTracks,
                      });
                    }}
                    role="button"
                    tabIndex={0}
                  >
                    <div className="nt-track-row-left">
                      <div
                        className={`nt-row-art art-grid ${
                          active ? "is-accent" : ""
                        }`}
                      >
                        <ArtworkCover
                          src={track.artworkUrl}
                          alt={track.title}
                          glyph={track.artGlyph}
                          glyphSize={16}
                        />
                      </div>
                      <div className="nt-card-copy">
                        <div className="nt-card-title">{track.title}</div>
                        <div className="nt-card-sub">
                          {track.artist} · {track.album}
                        </div>
                      </div>
                    </div>

                    <div className="nt-track-row-right">
                      <span className="mono-sm nt-muted-label">
                        {track.durationLabel}
                      </span>
                      {justDownloaded ? (
                        <button
                          type="button"
                          aria-label={`Saved ${track.title}`}
                          disabled
                          className="nt-download-btn is-just-downloaded"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <CheckIcon className="win-icon-sm" />
                        </button>
                      ) : downloaded || track.isLocal ? (
                        <button
                          type="button"
                          aria-label={`Like ${track.title}`}
                          aria-pressed={isLiked}
                          className={`nt-row-like-btn ${isLiked ? "is-liked" : ""}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            onToggleLike(track.id);
                          }}
                        >
                          <HeartIcon filled={isLiked} size={16} />
                        </button>
                      ) : (
                        <button
                          type="button"
                          aria-label={`Download ${track.title}`}
                          className="nt-download-btn"
                          onClick={(e) => {
                            e.stopPropagation();
                            onToggleDownloadLocalTrack(track.id);
                          }}
                        >
                          <DownloadIcon className="win-icon-sm" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </section>
      </div>

      {/* Albums / Folders Grid (Online, Local Folders, or Sample Albums) */}
      <section className="nt-section">
        <div className="nt-section-head">
          <h3 className="nt-section-title">
            {showingOnline
              ? activeArtist
                ? `Albums & Singles by ${activeArtist.name}`
                : "Albums & Releases"
              : hasRealMusic || isTauri
                ? "Indexed Music Folders"
                : "Albums by Aarav Sen"}
          </h3>
          <span className="mono-sm nt-muted-label">
            {showingOnline
              ? `${displayedOnlineAlbums.length} releases`
              : hasRealMusic || isTauri
                ? `${folders.length} folders`
                : `${localMatchingAlbums.length} albums`}
          </span>
        </div>

        <div className="nt-grid-6">
          {showingOnline
            ? displayedOnlineAlbums.slice(0, 12).map((album, idx) => {
                const downloaded = downloadedAlbumIds.includes(
                  `saavn-col-${album.id}`,
                );
                const isDownloading =
                  pendingCollectionIds.includes(album.id) ||
                  downloadingIds.includes(`col-${album.id}`);
                return (
                  <article
                    key={`onl-alb-${album.id}`}
                    className="nt-album-card"
                    onClick={() => void handleOpenAlbumInline(album)}
                    role="button"
                    tabIndex={0}
                  >
                    <div
                      className={`nt-square-art art-grid ${
                        idx === 0 ? "is-accent" : ""
                      }`}
                    >
                      <ArtworkCover
                        src={album.artworkUrl}
                        alt={album.title}
                        glyph={GLYPH_CYCLE[idx % GLYPH_CYCLE.length]}
                        glyphSize={20}
                      />
                    </div>
                    <div className="nt-album-meta-row">
                      <div className="nt-card-copy">
                        <div className="nt-card-title">{album.title}</div>
                        <div className="mono-sm nt-muted-label">
                          {album.year} ·{" "}
                          {album.isSingle ? "Single" : `${album.songCount} tracks`}
                        </div>
                      </div>
                      <button
                        type="button"
                        aria-label={
                          downloaded
                            ? `Delete ${album.title}`
                            : `Download ${album.title}`
                        }
                        title={
                          downloaded
                            ? "Delete downloaded files from Windows"
                            : "Download album to Music folder"
                        }
                        disabled={isDownloading}
                        className={`nt-download-btn-sm ${
                          downloaded ? "nt-danger-icon-btn" : ""
                        } ${isDownloading ? "is-downloading" : ""}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          if (downloaded) {
                            onRequestDeleteOnlineCollection({
                              id: album.id,
                              kind: "album",
                              title: album.title,
                              artist: album.artist,
                              songCount: album.songCount,
                            });
                          } else {
                            void handleDownloadAlbumDirect(album);
                          }
                        }}
                      >
                        {isDownloading ? (
                          <DownloadSpinnerIcon size={13} />
                        ) : downloaded ? (
                          <TrashIcon size={13} />
                        ) : (
                          <DownloadIcon className="win-icon-sm" />
                        )}
                      </button>
                    </div>
                  </article>
                );
              })
            : hasRealMusic || isTauri
              ? folders.length === 0
                ? (
                    <div className="fluent-card nt-empty-row">
                      No local folders with songs yet.
                    </div>
                  )
                : folders.slice(0, 12).map((folder, idx) => {
                  const firstTrack = tracks.find(
                    (t) => t.id === folder.trackIds[0],
                  );
                  return (
                    <article
                      key={`search-folder-${folder.id}`}
                      className="nt-album-card"
                      onClick={() => {
                        if (firstTrack) {
                          const fTracks = folder.trackIds
                            .map((id) => tracks.find((t) => t.id === id))
                            .filter((t): t is Track => Boolean(t));
                          onPlayTrack(firstTrack, fTracks);
                        } else {
                          onOpenLibrary();
                        }
                      }}
                      role="button"
                      tabIndex={0}
                    >
                      <div
                        className={`nt-square-art art-grid ${
                          idx === 0 ? "is-accent" : ""
                        }`}
                      >
                        <ArtworkCover
                          src={folder.artworkUrl}
                          alt={folder.name}
                          glyph={folder.artGlyph}
                          glyphSize={20}
                        />
                      </div>
                      <div className="nt-card-copy">
                        <div className="nt-card-title">{folder.name}</div>
                        <div className="mono-sm nt-muted-label">
                          {folder.trackIds.length} tracks
                        </div>
                      </div>
                    </article>
                  );
                })
              : localMatchingAlbums.map((album, idx) => {
                  const downloaded = downloadedAlbumIds.includes(album.id);
                  return (
                    <article
                      key={album.id}
                      className="nt-album-card"
                      onClick={() => onOpenStack(album.linkedStackId)}
                      role="button"
                      tabIndex={0}
                    >
                      <div
                        className={`nt-square-art art-grid ${
                          idx === 0 ? "is-accent" : ""
                        }`}
                      >
                        <ArtworkCover
                          src={album.artworkUrl}
                          alt={album.title}
                          glyph={album.artGlyph}
                          glyphSize={20}
                        />
                      </div>
                      <div className="nt-album-meta-row">
                        <div className="nt-card-copy">
                          <div className="nt-card-title">{album.title}</div>
                          <div className="mono-sm nt-muted-label">
                            {album.year} · {album.trackCount}
                          </div>
                        </div>
                        <button
                          type="button"
                          aria-label={`Download ${album.title}`}
                          aria-pressed={downloaded}
                          className={`nt-download-btn-sm ${
                            downloaded ? "is-downloaded" : ""
                          }`}
                          onClick={(e) => {
                            e.stopPropagation();
                            onToggleDownloadLocalAlbum(album.id);
                          }}
                        >
                          {downloaded ? (
                            <CheckIcon className="win-icon-sm" />
                          ) : (
                            <DownloadIcon className="win-icon-sm" />
                          )}
                        </button>
                      </div>
                    </article>
                  );
                })}
        </div>
      </section>

      {/* Related Playlists (Online or Local) */}
      <section className="nt-section">
        <div className="nt-section-head">
          <h3 className="nt-section-title">
            {showingOnline
              ? activeArtist
                ? `Playlists by & Featuring ${activeArtist.name}`
                : "Matched Playlists"
              : hasRealMusic || isTauri
                ? "Your Playlists"
                : "Related Artist Playlists"}
          </h3>
          <span className="mono-sm nt-muted-label">
            {showingOnline
              ? `${displayedOnlinePlaylists.length} playlists`
              : hasRealMusic || isTauri
                ? `${playlists.length} playlists`
                : "4 playlists"}
          </span>
        </div>

        <div className="nt-grid-4">
          {showingOnline ? (
            displayedOnlinePlaylists.length === 0 ? (
              <div className="fluent-card nt-empty-row">
                No playlists found for this query.
              </div>
            ) : (
              displayedOnlinePlaylists.slice(0, 8).map((pl, idx) => {
                const downloaded = downloadedAlbumIds.includes(
                  `saavn-col-${pl.id}`,
                );
                const isDownloading =
                  pendingCollectionIds.includes(pl.id) ||
                  downloadingIds.includes(`col-${pl.id}`);
                return (
                  <div
                    key={`onl-pl-${pl.id}`}
                    role="button"
                    tabIndex={0}
                    className="nt-compact-card"
                    onClick={() => void handleOpenPlaylistInline(pl)}
                  >
                    <div
                      className={`nt-compact-art art-grid ${
                        idx === 0 ? "is-accent" : ""
                      }`}
                    >
                      <ArtworkCover
                        src={pl.artworkUrl}
                        alt={pl.title}
                        glyph={GLYPH_CYCLE[idx % GLYPH_CYCLE.length]}
                        glyphSize={18}
                      />
                    </div>
                    <div className="nt-card-copy">
                      <div className="nt-card-title">{pl.title}</div>
                      <div className="mono-sm nt-muted-label">
                        {pl.songCount > 0 ? `${pl.songCount} songs` : pl.subtitle}
                      </div>
                    </div>
                    <button
                      type="button"
                      aria-label={
                        downloaded
                          ? `Delete ${pl.title}`
                          : `Download ${pl.title}`
                      }
                      title={
                        downloaded
                          ? "Delete downloaded files from Windows"
                          : "Download playlist to Music/Playlists folder"
                      }
                      disabled={isDownloading}
                      className={`nt-download-btn-sm ${
                        downloaded ? "nt-danger-icon-btn" : ""
                      } ${isDownloading ? "is-downloading" : ""}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        if (downloaded) {
                          onRequestDeleteOnlineCollection({
                            id: pl.id,
                            kind: "playlist",
                            title: pl.title,
                            artist: pl.subtitle || "Playlists",
                            songCount: pl.songCount,
                          });
                        } else {
                          void handleDownloadPlaylistDirect(pl);
                        }
                      }}
                    >
                      {isDownloading ? (
                        <DownloadSpinnerIcon size={13} />
                      ) : downloaded ? (
                        <TrashIcon size={13} />
                      ) : (
                        <DownloadIcon className="win-icon-sm" />
                      )}
                    </button>
                  </div>
                );
              })
            )
          ) : hasRealMusic ? (
            playlists.length === 0 ? (
              <div className="fluent-card nt-empty-row">
                Search songs or singers above to explore and download music.
              </div>
            ) : (
              playlists.slice(0, 8).map((pl, idx) => {
                const plCover =
                  pl.artworkUrl ||
                  pl.trackIds
                    .map((id) => tracks.find((t) => t.id === id)?.artworkUrl)
                    .find(Boolean);
                return (
                  <button
                    key={pl.id}
                    type="button"
                    className="nt-compact-card"
                    onClick={() => onOpenStack(pl.id)}
                  >
                    <div
                      className={`nt-compact-art art-grid ${
                        idx === 0 ? "is-accent" : ""
                      }`}
                    >
                      <ArtworkCover
                        src={plCover}
                        alt={pl.title}
                        glyph={pl.artGlyph}
                        glyphSize={18}
                      />
                    </div>
                    <div className="nt-card-copy">
                      <div className="nt-card-title">{pl.title}</div>
                      <div className="mono-sm nt-muted-label">
                        {pl.songCountLabel}
                      </div>
                    </div>
                  </button>
                );
              })
            )
          ) : (
            RELATED_ARTIST_PLAYLISTS.map((pl, idx) => (
              <button
                key={pl.id}
                type="button"
                className="nt-compact-card"
                onClick={() => onOpenStack(pl.stackId)}
              >
                <div
                  className={`nt-compact-art art-grid ${
                    idx === 0 ? "is-accent" : ""
                  }`}
                >
                  <ArtworkGlyph glyph={pl.glyph} size={18} />
                </div>
                <div className="nt-card-copy">
                  <div className="nt-card-title">{pl.title}</div>
                  <div className="mono-sm nt-muted-label">{pl.countLabel}</div>
                </div>
              </button>
            ))
          )}
        </div>
      </section>
    </section>
  );
}
