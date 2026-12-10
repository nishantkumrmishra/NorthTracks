import { useMemo, useState } from "react";
import type { MouseEvent } from "react";
import type { ArtGlyph, PlaylistStack, Track } from "../../types";
import CollectionDetailPanel from "../CollectionDetailPanel";
import {
  ArtworkCover,
  BackIcon,
  CheckIcon,
  PlusIcon,
  SearchIcon,
} from "../WinIcons";

interface PlaylistViewProps {
  playlists: PlaylistStack[];
  activeStackId: string | null;
  searchQuery?: string;
  createMode?: boolean;
  onSetCreateMode?: (open: boolean) => void;
  tracks: Track[];
  currentTrackId: string;
  likedTrackIds: string[];
  onSelectStack: (stackId: string | null) => void;
  onCreatePlaylist: (
    title: string,
    subtitle: string,
    glyph: ArtGlyph,
    initialTrackIds?: string[],
  ) => void;
  onRequestRenamePlaylist: (stack: PlaylistStack) => void;
  onDeletePlaylist: (stackId: string) => void;
  onReorderPlaylists: (fromIdx: number, toIdx: number) => void;
  onAddTrackToPlaylist: (stackId: string, trackId: string) => void;
  onRemoveTrackFromPlaylist: (stackId: string, trackId: string) => void;
  onReorderPlaylistTrack: (stackId: string, fromIdx: number, toIdx: number) => void;
  onPlayTrack: (track: Track, queueTracks?: Track[]) => void;
  onPlayCollection: (collectionTracks: Track[], shuffle: boolean) => void;
  onToggleLike: (trackId: string) => void;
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
}

const GLYPH_CYCLE: ArtGlyph[] = ["mountain", "moon", "sun"];

export default function PlaylistView({
  playlists,
  activeStackId,
  searchQuery = "",
  createMode,
  onSetCreateMode,
  tracks,
  currentTrackId,
  likedTrackIds,
  onSelectStack,
  onCreatePlaylist,
  onRequestRenamePlaylist,
  onDeletePlaylist,
  onReorderPlaylists,
  onAddTrackToPlaylist,
  onRemoveTrackFromPlaylist,
  onReorderPlaylistTrack,
  onPlayTrack,
  onPlayCollection,
  onToggleLike,
  onTrackContextMenu,
  onPlaylistContextMenu,
}: PlaylistViewProps) {
  const [localCreatingOpen, setLocalCreatingOpen] = useState(false);
  const creatingOpen = createMode ?? localCreatingOpen;
  const setCreatingOpen = onSetCreateMode ?? setLocalCreatingOpen;

  const [newTitle, setNewTitle] = useState("");
  const [newSubtitle, setNewSubtitle] = useState("");
  const [newGlyph, setNewGlyph] = useState<ArtGlyph>("mountain");
  const [selectedTrackIds, setSelectedTrackIds] = useState<string[]>([]);
  const [songQuery, setSongQuery] = useState("");
  const [dragStackIdx, setDragStackIdx] = useState<number | null>(null);
  const [dropStackIdx, setDropStackIdx] = useState<number | null>(null);

  const openedStack = useMemo(
    () =>
      activeStackId
        ? playlists.find((p) => p.id === activeStackId) ?? null
        : null,
    [playlists, activeStackId],
  );

  const stackTracks = useMemo(() => {
    if (!openedStack) return [];
    return openedStack.trackIds
      .map((id) => tracks.find((t) => t.id === id))
      .filter((t): t is Track => Boolean(t));
  }, [openedStack, tracks]);

  const filteredCreateSongs = useMemo(() => {
    const q = songQuery.trim().toLowerCase();
    if (!q) return tracks;
    return tracks.filter(
      (t) =>
        t.title.toLowerCase().includes(q) ||
        t.artist.toLowerCase().includes(q) ||
        t.album.toLowerCase().includes(q),
    );
  }, [tracks, songQuery]);

  const previewCoverUrl = useMemo(() => {
    for (const id of selectedTrackIds) {
      const found = tracks.find((t) => t.id === id);
      if (found?.artworkUrl) return found.artworkUrl;
    }
    return undefined;
  }, [selectedTrackIds, tracks]);

  const toggleSelectSong = (trackId: string) => {
    setSelectedTrackIds((prev) =>
      prev.includes(trackId)
        ? prev.filter((id) => id !== trackId)
        : [...prev, trackId],
    );
  };

  const resetCreateForm = () => {
    setNewTitle("");
    setNewSubtitle("");
    setNewGlyph("mountain");
    setSelectedTrackIds([]);
    setSongQuery("");
  };

  const handleSubmitCreate = () => {
    const cleanTitle = newTitle.trim();
    if (!cleanTitle) return;
    onCreatePlaylist(
      cleanTitle,
      newSubtitle.trim() || "Custom Playlist · Offline Ready",
      newGlyph,
      selectedTrackIds,
    );
    resetCreateForm();
    setCreatingOpen(false);
  };

  /* Dedicated Create Playlist View */
  if (creatingOpen) {
    return (
      <section className="shell-view nt-view">
        <div className="nt-create-header">
          <div className="nt-import-header">
            <button
              type="button"
              className="nt-import-back-btn"
              onClick={() => {
                resetCreateForm();
                setCreatingOpen(false);
              }}
            >
              <BackIcon className="win-icon-sm" />
              <span>Playlists</span>
            </button>
            <h2 className="nt-import-title">Create Playlist</h2>
          </div>

          <button
            type="button"
            className="nt-pill-secondary nt-pl-create-btn"
            disabled={!newTitle.trim()}
            onClick={handleSubmitCreate}
          >
            <PlusIcon size={14} />
            <span>Create</span>
          </button>
        </div>

        <div className="fluent-card nt-create-hero-card">
          <button
            type="button"
            className="nt-create-hero-art art-grid"
            title="Cycle cover icon"
            onClick={() => {
              const nextIdx =
                (GLYPH_CYCLE.indexOf(newGlyph) + 1) % GLYPH_CYCLE.length;
              setNewGlyph(GLYPH_CYCLE[nextIdx]);
            }}
          >
            <ArtworkCover
              src={previewCoverUrl}
              alt={newTitle || "Playlist cover"}
              glyph={newGlyph}
              glyphSize={24}
            />
          </button>

          <div className="nt-create-hero-fields">
            <input
              type="text"
              autoComplete="off"
              spellCheck={false}
              className="nt-create-title-input"
              placeholder="Playlist name (e.g. Evening Drive)"
              value={newTitle}
              autoFocus
              onChange={(e) => setNewTitle(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && newTitle.trim()) {
                  e.preventDefault();
                  handleSubmitCreate();
                }
              }}
            />
            <input
              type="text"
              autoComplete="off"
              spellCheck={false}
              className="nt-create-note-input"
              placeholder="Optional note..."
              value={newSubtitle}
              onChange={(e) => setNewSubtitle(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && newTitle.trim()) {
                  e.preventDefault();
                  handleSubmitCreate();
                }
              }}
            />
          </div>
        </div>

        <div className="fluent-card nt-create-songs-card">
          <div className="nt-create-songs-head">
            <div className="nt-create-songs-head-left">
              <strong>Add Songs</strong>
              <span className="mono-sm nt-muted-label">
                {selectedTrackIds.length} selected
              </span>
            </div>

            <div className="nt-create-songs-search-wrap">
              <SearchIcon className="nt-create-songs-search-icon" aria-hidden="true" />
              <input
                type="text"
                autoComplete="off"
                spellCheck={false}
                className="nt-create-songs-search-input"
                placeholder="Search songs to add..."
                value={songQuery}
                onChange={(e) => setSongQuery(e.target.value)}
              />
            </div>
          </div>

          <div className="nt-create-songs-list">
            {filteredCreateSongs.length === 0 ? (
              <div className="nt-empty-row">
                {songQuery.trim()
                  ? `No songs match "${songQuery.trim()}".`
                  : "No songs in your library yet."}
              </div>
            ) : (
              filteredCreateSongs.map((track) => {
                const isAdded = selectedTrackIds.includes(track.id);
                return (
                  <div
                    key={`create-song-${track.id}`}
                    className={`nt-track-row nt-create-song-row ${
                      isAdded ? "is-selected" : ""
                    }`}
                    onClick={() => toggleSelectSong(track.id)}
                  >
                    <div className="nt-track-row-left">
                      <div className="nt-row-art-sm art-grid">
                        <ArtworkCover
                          src={track.artworkUrl}
                          alt={track.title}
                          glyph={track.artGlyph}
                          glyphSize={14}
                        />
                      </div>
                      <div className="nt-card-copy">
                        <div className="nt-card-title">{track.title}</div>
                        <div className="nt-card-sub">
                          {track.artist} · {track.album}
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      className={`nt-create-add-btn ${isAdded ? "is-added" : ""}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        toggleSelectSong(track.id);
                      }}
                    >
                      {isAdded ? (
                        <>
                          <CheckIcon className="win-icon-sm" />
                          <span>Added</span>
                        </>
                      ) : (
                        <>
                          <PlusIcon size={13} />
                          <span>Add</span>
                        </>
                      )}
                    </button>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </section>
    );
  }

  /* Inside Playlist Detail View */
  if (openedStack) {
    const stackIndex = playlists.findIndex((p) => p.id === openedStack.id);
    return (
      <CollectionDetailPanel
        backLabel="All Playlists"
        title={openedStack.title}
        subtitle={openedStack.subtitle}
        artGlyph={openedStack.artGlyph}
        artworkUrl={openedStack.artworkUrl}
        tracks={stackTracks}
        allCatalogTracks={tracks}
        currentTrackId={currentTrackId}
        likedTrackIds={likedTrackIds}
        isPlaylist
        onBack={() => onSelectStack(null)}
        onPlayTrack={(t, ctx) => onPlayTrack(t, ctx)}
        onPlayCollection={onPlayCollection}
        onToggleLike={onToggleLike}
        onAddTrack={(trackId) => onAddTrackToPlaylist(openedStack.id, trackId)}
        onRemoveTrack={(trackId) =>
          onRemoveTrackFromPlaylist(openedStack.id, trackId)
        }
        onReorderTrack={(fromIdx, toIdx) =>
          onReorderPlaylistTrack(openedStack.id, fromIdx, toIdx)
        }
        onRenamePlaylist={() => onRequestRenamePlaylist(openedStack)}
        onDeletePlaylist={() => {
          onDeletePlaylist(openedStack.id);
          onSelectStack(null);
        }}
        onTrackContextMenu={(e, track, idx, ctx) =>
          onTrackContextMenu(e, track, {
            playlistId: openedStack.id,
            index: idx,
            collectionTracks: ctx,
          })
        }
        onHeaderContextMenu={(e) =>
          onPlaylistContextMenu(
            e,
            openedStack,
            stackIndex >= 0 ? stackIndex : 0,
          )
        }
      />
    );
  }

  const q = searchQuery.trim().toLowerCase();
  const visiblePlaylists = q
    ? playlists.filter(
        (p) =>
          p.title.toLowerCase().includes(q) ||
          p.subtitle.toLowerCase().includes(q),
      )
    : playlists;

  /* Clean Minimal Playlist Stacks Grid View */
  return (
    <section className="shell-view nt-view">
      <div className="nt-pl-topbar">
        <button
          type="button"
          className="nt-pill-secondary nt-pl-create-btn"
          onClick={() => {
            resetCreateForm();
            setCreatingOpen(true);
          }}
        >
          <PlusIcon size={14} />
          <span>Create Playlist</span>
        </button>
      </div>

      {visiblePlaylists.length === 0 ? (
        <div className="fluent-card nt-empty-row">
          {q
            ? `No playlists match "${searchQuery.trim()}".`
            : "No playlists yet. Click + Create Playlist to create one."}
        </div>
      ) : (
        <div className="nt-stack-grid">
          {visiblePlaylists.map((stack) => {
            const idx = playlists.findIndex((p) => p.id === stack.id);
            const isFiltered = q.length > 0;
            const isDragging = !isFiltered && dragStackIdx === idx;
            const isDropTarget =
              !isFiltered && dropStackIdx === idx && dragStackIdx !== idx;
            const stackCover =
              stack.artworkUrl ||
              stack.trackIds
                .map((id) => tracks.find((t) => t.id === id)?.artworkUrl)
                .find(Boolean);
            return (
              <button
                key={stack.id}
                type="button"
                draggable={!isFiltered}
                onDragStart={() => {
                  if (!isFiltered) setDragStackIdx(idx);
                }}
                onDragOver={(e) => {
                  if (isFiltered) return;
                  e.preventDefault();
                  if (dropStackIdx !== idx) setDropStackIdx(idx);
                }}
                onDrop={() => {
                  if (!isFiltered && dragStackIdx !== null && dragStackIdx !== idx) {
                    onReorderPlaylists(dragStackIdx, idx);
                  }
                  setDragStackIdx(null);
                  setDropStackIdx(null);
                }}
                onDragEnd={() => {
                  setDragStackIdx(null);
                  setDropStackIdx(null);
                }}
                className={`nt-stack-btn ${isDragging ? "is-dragging" : ""} ${
                  isDropTarget ? "is-drop-target" : ""
                }`}
                onClick={() => onSelectStack(stack.id)}
                onContextMenu={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  onPlaylistContextMenu(e, stack, idx);
                }}
              >
                <div className="nt-stack-layer nt-stack-layer-top" />
                <div className="nt-stack-layer nt-stack-layer-mid" />
                <div className="nt-stack-face">
                  <div
                    className={`nt-stack-art art-grid ${
                      idx === 0 ? "is-accent" : ""
                    }`}
                  >
                    <ArtworkCover
                      src={stackCover}
                      alt={stack.title}
                      glyph={stack.artGlyph}
                      glyphSize={18}
                    />
                  </div>
                  <div className="nt-card-copy">
                    <div className="nt-stack-title">{stack.title}</div>
                    <div className="mono-sm nt-muted-label">
                      {stack.trackIds.length} songs
                    </div>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
}
