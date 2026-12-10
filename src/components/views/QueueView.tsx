import { useMemo, useState } from "react";
import type { MouseEvent } from "react";
import { formatSeconds } from "../../data/musicCatalog";
import type { Track } from "../../types";
import { ArtworkCover, CloseIcon, DragHandleIcon } from "../WinIcons";

interface QueueViewProps {
  currentTrack: Track;
  isPlaying: boolean;
  upNextTracks: Track[];
  onPlayTrack: (track: Track) => void;
  onRemoveFromQueue: (index: number) => void;
  onReorderQueue: (fromIndex: number, toIndex: number) => void;
  onClearQueue: () => void;
  onSaveAsPlaylist: () => void;
  onTrackContextMenu: (
    e: MouseEvent,
    track: Track,
    opts?: { queueIndex?: number; collectionTracks?: Track[] },
  ) => void;
}

export default function QueueView({
  currentTrack,
  isPlaying,
  upNextTracks,
  onPlayTrack,
  onRemoveFromQueue,
  onReorderQueue,
  onClearQueue,
  onSaveAsPlaylist,
  onTrackContextMenu,
}: QueueViewProps) {
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [dropIndex, setDropIndex] = useState<number | null>(null);

  const remainingDuration = useMemo(() => {
    const totalSec = upNextTracks.reduce((acc, t) => acc + t.durationSec, 0);
    const mins = Math.round(totalSec / 60);
    return mins > 0 ? `${mins} min` : formatSeconds(totalSec);
  }, [upNextTracks]);

  return (
    <section className="shell-view nt-view">
      <header className="nt-view-header">
        <div>
          <h2 className="view-title">Play Queue</h2>
          <p className="view-subtitle">
            {upNextTracks.length + 1} tracks · {remainingDuration} remaining up
            next
          </p>
        </div>

        <div className="nt-index-actions">
          <button
            type="button"
            className="nt-pill-secondary"
            onClick={onSaveAsPlaylist}
          >
            Save as Playlist
          </button>
          <button
            type="button"
            className="nt-pill-secondary"
            disabled={upNextTracks.length === 0}
            onClick={onClearQueue}
          >
            Clear
          </button>
        </div>
      </header>

      {/* Now Playing Card */}
      <section className="nt-section">
        <div className="nt-section-head">
          <h3 className="nt-section-title">Now Playing</h3>
        </div>
        <div
          className="fluent-card nt-queue-now-card"
          onContextMenu={(e) => {
            e.preventDefault();
            e.stopPropagation();
            onTrackContextMenu(e, currentTrack);
          }}
        >
          <div className="nt-track-row-left">
            <div className="nt-row-art art-grid is-accent">
              <ArtworkCover
                src={currentTrack.artworkUrl}
                alt={currentTrack.title}
                glyph={currentTrack.artGlyph}
                glyphSize={20}
              />
            </div>
            <div className="nt-card-copy">
              <div className="nt-queue-now-title-row">
                <span className="nt-card-title">{currentTrack.title}</span>
                <span className="pill-badge pill-accent">
                  {isPlaying ? "PLAYING" : "PAUSED"}
                </span>
              </div>
              <div className="nt-card-sub">
                {currentTrack.artist} · {currentTrack.album}
              </div>
            </div>
          </div>
          <span className="mono-sm nt-muted-label">
            {currentTrack.durationLabel}
          </span>
        </div>
      </section>

      {/* Up Next Track List */}
      <section className="nt-section">
        <div className="nt-section-head">
          <h3 className="nt-section-title">Up Next</h3>
          <span className="mono-sm nt-muted-label">
            {upNextTracks.length} queued · drag or right-click to move
          </span>
        </div>

        <div className="fluent-card nt-list-card">
          {upNextTracks.length === 0 ? (
            <div className="nt-empty-row">
              Queue is empty. Play any album, playlist, or song to populate Up
              Next.
            </div>
          ) : (
            upNextTracks.map((track, idx) => {
              const numLabel = String(idx + 1).padStart(2, "0");
              const isDragging = dragIndex === idx;
              const isDropTarget = dropIndex === idx && dragIndex !== idx;
              return (
                <div
                  key={`${track.id}-${idx}`}
                  draggable
                  onDragStart={() => setDragIndex(idx)}
                  onDragOver={(e) => {
                    e.preventDefault();
                    if (dropIndex !== idx) setDropIndex(idx);
                  }}
                  onDrop={() => {
                    if (dragIndex !== null && dragIndex !== idx) {
                      onReorderQueue(dragIndex, idx);
                    }
                    setDragIndex(null);
                    setDropIndex(null);
                  }}
                  onDragEnd={() => {
                    setDragIndex(null);
                    setDropIndex(null);
                  }}
                  className={`nt-queue-row ${isDragging ? "is-dragging" : ""} ${
                    isDropTarget ? "is-drop-target" : ""
                  }`}
                  role="button"
                  tabIndex={0}
                  onClick={() => onPlayTrack(track)}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    onTrackContextMenu(e, track, {
                      queueIndex: idx,
                      collectionTracks: upNextTracks,
                    });
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      onPlayTrack(track);
                    }
                  }}
                >
                  <div className="nt-track-row-left">
                    <span
                      className="nt-drag-handle"
                      title="Drag to reorder"
                      aria-hidden="true"
                    >
                      <DragHandleIcon />
                    </span>
                    <span className="mono-sm nt-col-num nt-muted-label">
                      {numLabel}
                    </span>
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

                  <div className="nt-track-row-right">
                    <div className="nt-queue-move-group">
                      <button
                        type="button"
                        className="nt-mini-btn"
                        aria-label={`Move ${track.title} up`}
                        disabled={idx === 0}
                        onClick={(e) => {
                          e.stopPropagation();
                          onReorderQueue(idx, idx - 1);
                        }}
                      >
                        ↑
                      </button>
                      <button
                        type="button"
                        className="nt-mini-btn"
                        aria-label={`Move ${track.title} down`}
                        disabled={idx === upNextTracks.length - 1}
                        onClick={(e) => {
                          e.stopPropagation();
                          onReorderQueue(idx, idx + 1);
                        }}
                      >
                        ↓
                      </button>
                    </div>
                    <span className="mono-sm nt-muted-label">
                      {track.durationLabel}
                    </span>
                    <button
                      type="button"
                      className="nt-remove-btn"
                      aria-label={`Remove ${track.title} from queue`}
                      title="Remove from queue"
                      onClick={(e) => {
                        e.stopPropagation();
                        onRemoveFromQueue(idx);
                      }}
                    >
                      <CloseIcon className="win-icon-sm" />
                    </button>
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
