import { useMemo, useState } from "react";
import type { MouseEvent } from "react";
import type { ArtGlyph, Track } from "../types";
import {
  ArtworkCover,
  BackIcon,
  CloseIcon,
  DragHandleIcon,
  HeartIcon,
} from "./WinIcons";

interface CollectionDetailPanelProps {
  backLabel: string;
  title: string;
  subtitle: string;
  artGlyph: ArtGlyph;
  artworkUrl?: string;
  tracks: Track[];
  allCatalogTracks?: Track[];
  currentTrackId: string;
  likedTrackIds: string[];
  isPlaylist?: boolean;
  onBack: () => void;
  onPlayTrack: (track: Track, contextTracks: Track[]) => void;
  onPlayCollection: (collectionTracks: Track[], shuffle: boolean) => void;
  onToggleLike: (trackId: string) => void;
  onAddTrack?: (trackId: string) => void;
  onRemoveTrack?: (trackId: string) => void;
  onReorderTrack?: (fromIndex: number, toIndex: number) => void;
  onRenamePlaylist?: () => void;
  onDeletePlaylist?: () => void;
  onDeleteFolder?: () => void;
  onSaveFolderAsPlaylist?: () => void;
  onTrackContextMenu: (
    e: MouseEvent,
    track: Track,
    index: number,
    collectionTracks: Track[],
  ) => void;
  onHeaderContextMenu?: (e: MouseEvent) => void;
}

export default function CollectionDetailPanel({
  backLabel,
  title,
  subtitle,
  artGlyph,
  artworkUrl,
  tracks,
  allCatalogTracks = [],
  currentTrackId,
  likedTrackIds,
  isPlaylist = false,
  onBack,
  onPlayTrack,
  onPlayCollection,
  onToggleLike,
  onAddTrack,
  onRemoveTrack,
  onReorderTrack,
  onRenamePlaylist,
  onDeletePlaylist,
  onDeleteFolder,
  onSaveFolderAsPlaylist,
  onTrackContextMenu,
  onHeaderContextMenu,
}: CollectionDetailPanelProps) {
  const [addSongsOpen, setAddSongsOpen] = useState(false);
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [dropIndex, setDropIndex] = useState<number | null>(null);

  const availableTracksToAdd = useMemo(() => {
    if (!isPlaylist || !onAddTrack) return [];
    const currentIds = new Set(tracks.map((t) => t.id));
    return allCatalogTracks.filter((t) => !currentIds.has(t.id));
  }, [isPlaylist, onAddTrack, tracks, allCatalogTracks]);

  const canReorder = Boolean(isPlaylist && onReorderTrack && tracks.length > 1);
  const headerArtwork = artworkUrl || tracks.find((t) => t.artworkUrl)?.artworkUrl;

  return (
    <section className="shell-view nt-view">
      <header className="nt-view-header">
        <div className="nt-playlist-breadcrumb">
          <button
            type="button"
            className="nt-pill-secondary"
            onClick={() => {
              setAddSongsOpen(false);
              onBack();
            }}
          >
            <BackIcon className="win-icon-sm" />
            <span>{backLabel}</span>
          </button>
        </div>

        <div className="nt-index-actions">
          {isPlaylist && onAddTrack && (
            <button
              type="button"
              className="nt-pill-secondary"
              onClick={() => setAddSongsOpen((o) => !o)}
            >
              {addSongsOpen ? "Done Adding" : "+ Add Songs"}
            </button>
          )}
          {isPlaylist && onRenamePlaylist && (
            <button
              type="button"
              className="nt-pill-secondary"
              onClick={onRenamePlaylist}
            >
              Rename
            </button>
          )}
          {isPlaylist && onDeletePlaylist && (
            <button
              type="button"
              className="nt-pill-secondary nt-danger-pill"
              onClick={onDeletePlaylist}
            >
              Delete
            </button>
          )}
          {!isPlaylist && onSaveFolderAsPlaylist && (
            <button
              type="button"
              className="nt-pill-secondary"
              onClick={onSaveFolderAsPlaylist}
            >
              + Save as Playlist
            </button>
          )}
          {!isPlaylist && onDeleteFolder && (
            <button
              type="button"
              className="nt-pill-secondary nt-danger-pill"
              onClick={onDeleteFolder}
            >
              Delete
            </button>
          )}
        </div>
      </header>

      <section className="fluent-card nt-index-panel">
        <div
          className="nt-index-header"
          onContextMenu={(e) => {
            if (onHeaderContextMenu) {
              e.preventDefault();
              e.stopPropagation();
              onHeaderContextMenu(e);
            }
          }}
        >
          <div className="nt-index-title-wrap">
            <div className="nt-stack-art art-grid is-accent">
              <ArtworkCover
                src={headerArtwork}
                alt={title}
                glyph={artGlyph}
                glyphSize={20}
              />
            </div>
            <div className="nt-card-copy">
              <span className="nt-index-kicker">{subtitle}</span>
              <h2 className="nt-index-title">{title}</h2>
            </div>
          </div>

          <div className="nt-index-actions">
            <button
              type="button"
              className="nt-pill-primary"
              disabled={tracks.length === 0}
              onClick={() => onPlayCollection(tracks, false)}
            >
              Play
            </button>
            <button
              type="button"
              className="nt-pill-secondary"
              disabled={tracks.length === 0}
              onClick={() => onPlayCollection(tracks, true)}
            >
              Shuffle
            </button>
          </div>
        </div>

        {addSongsOpen && isPlaylist && onAddTrack && (
          <div className="nt-add-songs-drawer">
            <div className="nt-section-head">
              <span className="mono-sm nt-accent-label">
                Add songs to “{title}”
              </span>
              <span className="mono-sm nt-muted-label">
                {availableTracksToAdd.length} available
              </span>
            </div>
            {availableTracksToAdd.length === 0 ? (
              <div className="nt-empty-row">
                All indexed tracks are already in this playlist.
              </div>
            ) : (
              <div className="nt-add-songs-grid">
                {availableTracksToAdd.map((track) => (
                  <button
                    key={`add-${track.id}`}
                    type="button"
                    className="nt-add-song-chip"
                    onClick={() => onAddTrack(track.id)}
                  >
                    <span className="nt-card-title">+ {track.title}</span>
                    <span className="nt-card-sub">{track.artist}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        <div className="nt-index-cols mono-sm">
          <div className="nt-index-cols-left">
            <span className="nt-col-num">#</span>
            <span>Title &amp; Artist</span>
          </div>
          <div className="nt-index-cols-right">
            <span>Time</span>
            <span className="nt-col-like">Like</span>
          </div>
        </div>

        <div className="nt-index-rows">
          {tracks.length === 0 ? (
            <div className="nt-empty-row">
              {isPlaylist
                ? "This playlist is empty. Click “+ Add Songs” or right-click to add tracks."
                : "No playable tracks found in this folder."}
            </div>
          ) : (
            tracks.map((track, idx) => {
              const isCurrent = track.id === currentTrackId;
              const isLiked = likedTrackIds.includes(track.id);
              const numLabel = String(idx + 1).padStart(2, "0");
              const isDragging = dragIndex === idx;
              const isDropTarget = dropIndex === idx && dragIndex !== idx;

              return (
                <div
                  key={`${title}-${track.id}-${idx}`}
                  draggable={canReorder}
                  onDragStart={() => {
                    if (canReorder) setDragIndex(idx);
                  }}
                  onDragOver={(e) => {
                    if (!canReorder) return;
                    e.preventDefault();
                    if (dropIndex !== idx) setDropIndex(idx);
                  }}
                  onDrop={() => {
                    if (
                      canReorder &&
                      onReorderTrack &&
                      dragIndex !== null &&
                      dragIndex !== idx
                    ) {
                      onReorderTrack(dragIndex, idx);
                    }
                    setDragIndex(null);
                    setDropIndex(null);
                  }}
                  onDragEnd={() => {
                    setDragIndex(null);
                    setDropIndex(null);
                  }}
                  className={`nt-index-row ${isCurrent ? "is-active" : ""} ${
                    isDragging ? "is-dragging" : ""
                  } ${isDropTarget ? "is-drop-target" : ""}`}
                  role="button"
                  tabIndex={0}
                  onClick={() => onPlayTrack(track, tracks)}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    onTrackContextMenu(e, track, idx, tracks);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      onPlayTrack(track, tracks);
                    }
                  }}
                >
                  <div className="nt-index-row-left">
                    {canReorder && (
                      <span
                        className="nt-drag-handle"
                        title="Drag or right-click to move"
                        aria-hidden="true"
                      >
                        <DragHandleIcon />
                      </span>
                    )}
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
                        src={track.artworkUrl}
                        alt={track.title}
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
                        {track.title}
                      </div>
                      <div className="nt-card-sub">
                        {track.artist} · {track.folderName || track.album}
                      </div>
                    </div>
                  </div>

                  <div className="nt-index-row-right">
                    <span className="mono-sm nt-muted-label">
                      {track.durationLabel}
                    </span>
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
                    {isPlaylist && onRemoveTrack && (
                      <button
                        type="button"
                        aria-label={`Remove ${track.title} from playlist`}
                        title="Remove from playlist"
                        className="nt-remove-btn"
                        onClick={(e) => {
                          e.stopPropagation();
                          onRemoveTrack(track.id);
                        }}
                      >
                        <CloseIcon className="win-icon-sm" />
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
