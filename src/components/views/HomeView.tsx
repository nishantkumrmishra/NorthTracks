import { useEffect, useMemo, useRef, useState } from "react";
import type { MouseEvent } from "react";
import type {
  ArtGlyph,
  LibraryFolder,
  MainNavView,
  PlaylistStack,
  Track,
} from "../../types";
import CollectionDetailPanel from "../CollectionDetailPanel";
import {
  ArtworkCover,
  EqualizerBarsIcon,
  PlayGlyphIcon,
} from "../WinIcons";

interface HomeAlbumItem {
  id: string;
  title: string;
  artist: string;
  artGlyph: ArtGlyph;
  artworkUrl?: string;
  tracks: Track[];
  latestModifiedMs: number;
}

interface HomeViewProps {
  tracks: Track[];
  folders?: LibraryFolder[];
  playlists: PlaylistStack[];
  currentTrackId: string;
  isPlaying: boolean;
  likedTrackIds: string[];
  onPlayTrack: (track: Track, contextTracks?: Track[]) => void;
  onPlayCollection: (collectionTracks: Track[], shuffle: boolean) => void;
  onTogglePlay: () => void;
  onToggleLike: (trackId: string) => void;
  onAddTrackToPlaylist: (stackId: string, trackId: string) => void;
  onRemoveTrackFromPlaylist: (stackId: string, trackId: string) => void;
  onReorderPlaylistTrack: (stackId: string, fromIdx: number, toIdx: number) => void;
  onSaveAlbumAsPlaylist?: (
    title: string,
    subtitle: string,
    glyph: ArtGlyph,
    trackIds: string[],
  ) => void;
  onRequestRenamePlaylist: (stack: PlaylistStack) => void;
  onDeletePlaylist: (stackId: string) => void;
  onRequestDeleteAlbum?: (album: {
    title: string;
    artist: string;
    tracks: Track[];
  }) => void;
  onTrackContextMenu: (
    e: MouseEvent,
    track: Track,
    opts?: {
      playlistId?: string;
      index?: number;
      collectionTracks?: Track[];
    },
  ) => void;
  onPlaylistContextMenu: (e: MouseEvent, stack: PlaylistStack, index: number) => void;
  onNavigate: (view: MainNavView) => void;
}

type HomeFilter = "all" | "albums" | "songs" | "focus";

const FILTER_OPTIONS: { id: HomeFilter; label: string }[] = [
  { id: "all", label: "All" },
  { id: "albums", label: "Albums" },
  { id: "songs", label: "Songs" },
  { id: "focus", label: "Focus" },
];

function getAlbumGroupKey(track: Track): string {
  return (track.album || track.folderName || track.artist || "music")
    .trim()
    .toLowerCase();
}

function interleaveByAlbum(
  source: Track[],
  excludeIds?: Set<string>,
): Track[] {
  const filtered = excludeIds
    ? source.filter((t) => !excludeIds.has(t.id))
    : source;

  const buckets = new Map<string, Track[]>();
  for (const track of filtered) {
    const key = getAlbumGroupKey(track);
    const list = buckets.get(key);
    if (list) {
      list.push(track);
    } else {
      buckets.set(key, [track]);
    }
  }

  const groups = Array.from(buckets.values());
  const result: Track[] = [];
  let round = 0;
  let added = true;
  while (added) {
    added = false;
    for (const group of groups) {
      if (round < group.length) {
        result.push(group[round]);
        added = true;
      }
    }
    round += 1;
  }
  return result;
}

export default function HomeView({
  tracks,
  folders = [],
  currentTrackId,
  isPlaying,
  likedTrackIds,
  onPlayTrack,
  onPlayCollection,
  onTogglePlay,
  onToggleLike,
  onSaveAlbumAsPlaylist,
  onRequestDeleteAlbum,
  onTrackContextMenu,
  onNavigate,
}: HomeViewProps) {
  const isTauri = "__TAURI_INTERNALS__" in window;
  const [filter, setFilter] = useState<HomeFilter>("all");
  const [openedAlbumId, setOpenedAlbumId] = useState<string | null>(null);
  const [showAllLiked, setShowAllLiked] = useState<boolean>(false);
  const viewRef = useRef<HTMLElement>(null);
  const [viewWidth, setViewWidth] = useState<number>(820);

  useEffect(() => {
    const el = viewRef.current;
    if (!el) return;
    const update = () => {
      if (el.clientWidth > 0) {
        const style = window.getComputedStyle(el);
        const padX =
          (parseFloat(style.paddingLeft) || 0) +
          (parseFloat(style.paddingRight) || 0);
        setViewWidth(Math.max(280, el.clientWidth - padX));
      }
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, [openedAlbumId]);

  const cols4 = Math.max(2, Math.floor((viewWidth + 10) / (190 + 10)));
  const cols6 = Math.max(2, Math.floor((viewWidth + 10) / (126 + 10)));

  // Home only surfaces downloaded/local tracks (never online streamed search tracks)
  const localTracks = useMemo(
    () => tracks.filter((t) => Boolean(t.isLocal)),
    [tracks],
  );
  const hasDownloadedMusic = localTracks.length > 0;

  const homePool = useMemo(() => {
    if (hasDownloadedMusic) return localTracks;
    if (isTauri) return [];
    return tracks.filter((t) => !t.isOnlineStream);
  }, [hasDownloadedMusic, isTauri, localTracks, tracks]);

  const filteredHomePool = useMemo(() => {
    if (!hasDownloadedMusic) {
      if (filter === "focus") {
        return homePool.filter(
          (t) =>
            t.mood === "Focus" ||
            t.mood === "Lo-Fi" ||
            t.mood === "Instrumental",
        );
      }
      if (filter === "songs") {
        return homePool.filter((t) => t.category !== "podcast");
      }
      return homePool;
    }
    return homePool;
  }, [hasDownloadedMusic, homePool, filter]);

  const downloadedAlbums = useMemo<HomeAlbumItem[]>(() => {
    const albumSource = hasDownloadedMusic ? localTracks : homePool;
    if (albumSource.length === 0) return [];

    const folderCoverByPath = new Map<string, string>();
    const folderCoverByName = new Map<string, string>();
    for (const f of folders) {
      const cov =
        f.artworkUrl ||
        f.trackIds
          .map((id) => albumSource.find((t) => t.id === id)?.artworkUrl)
          .find(Boolean);
      if (cov) {
        if (f.path) folderCoverByPath.set(f.path.toLowerCase(), cov);
        folderCoverByName.set(f.name.trim().toLowerCase(), cov);
      }
    }

    const groups = new Map<string, HomeAlbumItem>();
    for (const track of albumSource) {
      const key = getAlbumGroupKey(track);
      const existing = groups.get(key);
      const fallbackFolderCover =
        (track.folderPath
          ? folderCoverByPath.get(track.folderPath.toLowerCase())
          : undefined) ||
        (track.folderName
          ? folderCoverByName.get(track.folderName.trim().toLowerCase())
          : undefined);
      const cover = track.artworkUrl || fallbackFolderCover;
      const mtime = track.modifiedMs ?? 0;

      if (existing) {
        existing.tracks.push(track);
        if (!existing.artworkUrl && cover) existing.artworkUrl = cover;
        if (mtime > existing.latestModifiedMs) {
          existing.latestModifiedMs = mtime;
        }
      } else {
        const title = track.album?.trim() || track.folderName?.trim() || "Album";
        const slug = key.replace(/[^a-z0-9]+/g, "-") || "album";
        groups.set(key, {
          id: `home-album-${slug}`,
          title,
          artist: track.artist || "Local Artist",
          artGlyph: track.artGlyph,
          artworkUrl: cover,
          tracks: [track],
          latestModifiedMs: mtime,
        });
      }
    }

    return Array.from(groups.values()).sort((a, b) => {
      if (b.latestModifiedMs !== a.latestModifiedMs) {
        return b.latestModifiedMs - a.latestModifiedMs;
      }
      return b.tracks.length - a.tracks.length;
    });
  }, [hasDownloadedMusic, localTracks, homePool, folders]);

  const openedAlbum = useMemo(
    () =>
      openedAlbumId
        ? downloadedAlbums.find((a) => a.id === openedAlbumId) ?? null
        : null,
    [downloadedAlbums, openedAlbumId],
  );

  const quickResumeItems = useMemo(() => {
    if (!hasDownloadedMusic) {
      if (isTauri) return [];
      const definitions = [
        { id: "midnight-echoes", title: "Midnight Echoes", sub: "Electronic Mix" },
        { id: "rain-on-windowpane", title: "Monsoon Lo-Fi", sub: "Rainy Study" },
        { id: "solar-drift", title: "Solar Drift", sub: "Synthwave" },
        { id: "cedar-strings", title: "Acoustic Room", sub: "Unplugged" },
      ];
      const mapped = definitions
        .map((def) => {
          const track = filteredHomePool.find((t) => t.id === def.id);
          return track ? { ...def, track } : null;
        })
        .filter((x): x is { id: string; title: string; sub: string; track: Track } =>
          Boolean(x),
        );

      if (cols4 > mapped.length) {
        const usedIds = new Set(mapped.map((m) => m.id));
        for (const t of filteredHomePool) {
          if (mapped.length >= cols4) break;
          if (usedIds.has(t.id)) continue;
          usedIds.add(t.id);
          mapped.push({
            id: t.id,
            title: t.title,
            sub: t.folderName || t.album || t.artist,
            track: t,
          });
        }
      }
      return mapped.slice(0, cols4);
    }

    const diversified = interleaveByAlbum(filteredHomePool).slice(0, cols4);
    return diversified.map((t) => ({
      id: t.id,
      title: t.title,
      sub: t.album || t.folderName || t.artist,
      track: t,
    }));
  }, [filteredHomePool, hasDownloadedMusic, cols4]);

  const bestPicks = useMemo(() => {
    if (!hasDownloadedMusic) {
      if (isTauri) return [];
      const pickIds = [
        "deep-focus",
        "night-coding",
        "horizon-synth",
        "warm-strings",
        "morning-tea",
        "still-water",
      ];
      const used = new Set(pickIds);
      const matched = pickIds
        .map((id) => filteredHomePool.find((t) => t.id === id))
        .filter((t): t is Track => Boolean(t));

      if (cols6 > matched.length) {
        for (const t of filteredHomePool) {
          if (matched.length >= cols6) break;
          if (used.has(t.id)) continue;
          used.add(t.id);
          matched.push(t);
        }
      }
      return matched.slice(0, cols6);
    }

    const quickIds = new Set(quickResumeItems.map((q) => q.track.id));
    const picks = interleaveByAlbum(filteredHomePool, quickIds).slice(0, cols6);
    if (picks.length < cols6) {
      const chosen = new Set(picks.map((t) => t.id));
      for (const t of interleaveByAlbum(filteredHomePool)) {
        if (picks.length >= cols6) break;
        if (!chosen.has(t.id)) {
          chosen.add(t.id);
          picks.push(t);
        }
      }
    }
    return picks;
  }, [filteredHomePool, hasDownloadedMusic, cols6, quickResumeItems]);

  const likedSongs = useMemo(() => {
    const likedSet = new Set(likedTrackIds);
    return filteredHomePool.filter(
      (t) =>
        likedSet.has(t.id) ||
        t.folderName?.trim().toLowerCase() === "liked",
    );
  }, [filteredHomePool, likedTrackIds]);

  const visibleLikedSongs = useMemo(
    () => (showAllLiked ? likedSongs : likedSongs.slice(0, cols6)),
    [likedSongs, showAllLiked, cols6],
  );

  const freshMusic = useMemo(() => {
    if (!hasDownloadedMusic) {
      if (isTauri) return [];
      const freshIds = [
        "midnight-echoes",
        "rain-on-windowpane",
        "solar-drift",
        "cedar-strings",
        "paper-sky",
        "glass-horizon",
      ];
      const used = new Set(freshIds);
      const list = freshIds
        .map((id) => filteredHomePool.find((t) => t.id === id))
        .filter((t): t is Track => Boolean(t));

      if (cols6 > list.length) {
        for (const t of [...filteredHomePool].reverse()) {
          if (list.length >= cols6) break;
          if (used.has(t.id)) continue;
          used.add(t.id);
          list.push(t);
        }
      }
      return list.slice(0, cols6);
    }

    const hasMtimes = filteredHomePool.some((t) => (t.modifiedMs ?? 0) > 0);
    const newestFirst = hasMtimes
      ? [...filteredHomePool].sort(
          (a, b) => (b.modifiedMs ?? 0) - (a.modifiedMs ?? 0),
        )
      : [...filteredHomePool].reverse();

    const pickIds = new Set(bestPicks.map((t) => t.id));
    const recent = interleaveByAlbum(newestFirst, pickIds).slice(0, cols6);
    if (recent.length < cols6) {
      const chosen = new Set(recent.map((t) => t.id));
      for (const t of interleaveByAlbum(newestFirst)) {
        if (recent.length >= cols6) break;
        if (!chosen.has(t.id)) {
          chosen.add(t.id);
          recent.push(t);
        }
      }
    }
    return recent;
  }, [filteredHomePool, hasDownloadedMusic, cols6, bestPicks]);

  /* Opening a downloaded album from Home opens it right inside Home */
  if (openedAlbum) {
    return (
      <CollectionDetailPanel
        backLabel="Back to Home"
        title={openedAlbum.title}
        subtitle={`${openedAlbum.artist} · ${openedAlbum.tracks.length} songs`}
        artGlyph={openedAlbum.artGlyph}
        artworkUrl={openedAlbum.artworkUrl}
        tracks={openedAlbum.tracks}
        currentTrackId={currentTrackId}
        likedTrackIds={likedTrackIds}
        isPlaylist={false}
        onBack={() => setOpenedAlbumId(null)}
        onPlayTrack={(t, ctx) => onPlayTrack(t, ctx)}
        onPlayCollection={onPlayCollection}
        onToggleLike={onToggleLike}
        onSaveFolderAsPlaylist={
          onSaveAlbumAsPlaylist
            ? () =>
                onSaveAlbumAsPlaylist(
                  openedAlbum.title,
                  `${openedAlbum.artist} · Album`,
                  openedAlbum.artGlyph,
                  openedAlbum.tracks.map((t) => t.id),
                )
            : undefined
        }
        onDeleteFolder={
          onRequestDeleteAlbum
            ? () =>
                onRequestDeleteAlbum({
                  title: openedAlbum.title,
                  artist: openedAlbum.artist,
                  tracks: openedAlbum.tracks,
                })
            : undefined
        }
        onTrackContextMenu={(e, track, idx, ctx) =>
          onTrackContextMenu(e, track, {
            index: idx,
            collectionTracks: ctx,
          })
        }
      />
    );
  }

  const visibleAlbums =
    filter === "albums"
      ? downloadedAlbums
      : downloadedAlbums.slice(0, cols4);

  return (
    <section ref={viewRef} className="shell-view nt-view">
      {/* Header Row: Good Morning + Segmented Options [All | Albums | Songs | Focus] */}
      <header className="nt-view-header">
        <div>
          <h2 className="view-title">Good Morning</h2>
          <p className="view-subtitle">Pick up right where you left off.</p>
        </div>

        <div
          className="settings-segmented"
          role="tablist"
          aria-label="Home filter"
        >
          {FILTER_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              role="tab"
              aria-selected={filter === opt.id}
              className={`settings-seg-btn nt-home-seg-btn ${
                filter === opt.id ? "is-active" : ""
              }`}
              onClick={() => setFilter(opt.id)}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </header>

      {isTauri && !hasDownloadedMusic ? (
        <section className="fluent-card nt-index-panel">
          <div className="nt-card-copy">
            <h3 className="nt-section-title">No downloaded music yet</h3>
            <p className="card-desc">
              Your Music library is currently empty. Search and download tracks or add a Windows music folder in Library.
            </p>
          </div>
          <div className="nt-index-actions">
            <button
              type="button"
              className="nt-pill-primary"
              onClick={() => onNavigate("search")}
            >
              Search Online Music
            </button>
            <button
              type="button"
              className="nt-pill-secondary"
              onClick={() => onNavigate("library")}
            >
              Open Library
            </button>
          </div>
        </section>
      ) : (
        <>
      {/* Top 4 Quick-Resume Horizontal Cards */}
      {filter !== "albums" && quickResumeItems.length > 0 && (
        <div className="nt-grid-4">
          {quickResumeItems.map((item) => {
            const isCurrent = item.track.id === currentTrackId;
            return (
              <div
                key={item.id}
                role="button"
                tabIndex={0}
                className={`nt-resume-card ${isCurrent ? "is-active" : ""}`}
                onClick={() => {
                  if (isCurrent) {
                    onTogglePlay();
                  } else {
                    onPlayTrack(item.track, filteredHomePool);
                  }
                }}
                onContextMenu={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  onTrackContextMenu(e, item.track);
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    if (isCurrent) {
                      onTogglePlay();
                    } else {
                      onPlayTrack(item.track, filteredHomePool);
                    }
                  }
                }}
              >
                <div className="nt-resume-art art-grid">
                  <ArtworkCover
                    src={item.track.artworkUrl}
                    alt={item.title}
                    glyph={item.track.artGlyph}
                    glyphSize={17}
                  />
                </div>
                <div className="nt-card-copy">
                  <div className="nt-card-title">{item.title}</div>
                  <div className="nt-card-sub">
                    {isCurrent
                      ? `${isPlaying ? "Playing" : "Paused"} · ${item.track.artist}`
                      : item.sub}
                  </div>
                </div>
                <span
                  className={`nt-resume-play-btn ${
                    isCurrent ? "is-primary" : ""
                  }`}
                  aria-hidden="true"
                >
                  {isCurrent ? (
                    <EqualizerBarsIcon size={13} active={isPlaying} bpm={item.track.bpm} />
                  ) : (
                    <PlayGlyphIcon size={12} />
                  )}
                </span>
              </div>
            );
          })}
        </div>
      )}

      {/* Today's Best Picks (6-Column Square Cards across all downloaded albums) */}
      {filter !== "albums" && bestPicks.length > 0 && (
        <section className="nt-section">
          <div className="nt-section-head">
            <h3 className="nt-section-title">Today&apos;s Best Picks</h3>
            <span className="mono-sm nt-muted-label">
              {bestPicks.length} picks
            </span>
          </div>
          <div className="nt-grid-6">
            {bestPicks.map((track) => {
              const active = track.id === currentTrackId;
              const subLabel =
                hasDownloadedMusic && track.album && track.album !== track.artist
                  ? `${track.artist} · ${track.album}`
                  : track.artist;
              return (
                <button
                  key={track.id}
                  type="button"
                  className={`nt-square-card ${active ? "is-active" : ""}`}
                  onClick={() => onPlayTrack(track, bestPicks)}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    onTrackContextMenu(e, track);
                  }}
                >
                  <div className="nt-square-art art-grid">
                    <ArtworkCover
                      src={track.artworkUrl}
                      alt={track.title}
                      glyph={track.artGlyph}
                      glyphSize={22}
                      strokeWidth={1.5}
                    />
                  </div>
                  <div className="nt-card-copy">
                    <div className="nt-card-title">{track.title}</div>
                    <div className="nt-card-sub">{subLabel}</div>
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* Liked Songs (Responsive Row Fitting Screen Width) */}
      {filter !== "albums" && likedSongs.length > 0 && (
        <section className="nt-section">
          <div className="nt-section-head">
            <h3 className="nt-section-title">Liked Songs</h3>
            {likedSongs.length > cols6 ? (
              <button
                type="button"
                className="nt-link-btn"
                onClick={() => setShowAllLiked((v) => !v)}
              >
                {showAllLiked ? "Show less" : `View all (${likedSongs.length})`}
              </button>
            ) : (
              <span className="mono-sm nt-muted-label">
                {likedSongs.length} {likedSongs.length === 1 ? "song" : "songs"}
              </span>
            )}
          </div>
          <div className="nt-grid-6">
            {visibleLikedSongs.map((track) => {
              const active = track.id === currentTrackId;
              const subLabel =
                track.album && track.album !== track.artist
                  ? `${track.artist} · ${track.album}`
                  : track.artist;
              return (
                <button
                  key={`liked-home-${track.id}`}
                  type="button"
                  className={`nt-square-card ${active ? "is-active" : ""}`}
                  onClick={() => onPlayTrack(track, likedSongs)}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    onTrackContextMenu(e, track, { collectionTracks: likedSongs });
                  }}
                >
                  <div className="nt-square-art art-grid">
                    <ArtworkCover
                      src={track.artworkUrl}
                      alt={track.title}
                      glyph={track.artGlyph}
                      glyphSize={20}
                      strokeWidth={1.5}
                    />
                  </div>
                  <div className="nt-card-copy">
                    <div className="nt-card-title">{track.title}</div>
                    <div className="nt-card-sub">{subLabel}</div>
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* Albums (4-Column Stacked Cards — opens right inside Home) */}
      {filter !== "songs" && visibleAlbums.length > 0 && (
        <section className="nt-section">
          <div className="nt-section-head">
            <h3 className="nt-section-title">Albums</h3>
            <span className="nt-muted-label">Click to open</span>
          </div>
          <div className="nt-grid-4">
            {visibleAlbums.map((album) => (
              <button
                key={album.id}
                type="button"
                className="nt-home-stack-btn"
                onClick={() => setOpenedAlbumId(album.id)}
              >
                <div className="nt-home-stack-layer" />
                <div className="nt-home-stack-face">
                  <div className="nt-resume-art art-grid">
                    <ArtworkCover
                      src={album.artworkUrl}
                      alt={album.title}
                      glyph={album.artGlyph}
                      glyphSize={17}
                    />
                  </div>
                  <div className="nt-card-copy">
                    <div className="nt-card-title">{album.title}</div>
                    <div className="nt-card-sub mono-sm">
                      {album.artist} · {album.tracks.length}{" "}
                      {album.tracks.length === 1 ? "song" : "songs"}
                    </div>
                  </div>
                </div>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Fresh Songs (6-Column Square Cards — Strictly downloaded local tracks) */}
      {filter !== "albums" && freshMusic.length > 0 && (
        <section className="nt-section">
          <div className="nt-section-head">
            <h3 className="nt-section-title">Fresh Songs</h3>
            <span className="nt-muted-label">Songs &amp; Singles</span>
          </div>
          <div className="nt-grid-6">
            {freshMusic.map((track) => {
              const active = track.id === currentTrackId;
              const subLabel = `${track.artist} · ${
                track.isStandaloneSingle ? "Single" : track.durationLabel
              }`;
              return (
                <button
                  key={`fresh-${track.id}`}
                  type="button"
                  className={`nt-square-card ${active ? "is-active" : ""}`}
                  onClick={() => onPlayTrack(track, freshMusic)}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    onTrackContextMenu(e, track);
                  }}
                >
                  <div className="nt-square-art art-grid">
                    <ArtworkCover
                      src={track.artworkUrl}
                      alt={track.title}
                      glyph={track.artGlyph}
                      glyphSize={20}
                      strokeWidth={1.5}
                    />
                  </div>
                  <div className="nt-card-copy">
                    <div className="nt-card-title">{track.title}</div>
                    <div className="nt-card-sub">{subLabel}</div>
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      )}
        </>
      )}
    </section>
  );
}
