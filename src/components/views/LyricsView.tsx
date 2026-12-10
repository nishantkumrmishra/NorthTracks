import { useEffect, useMemo, useRef, useState } from "react";
import { formatSeconds } from "../../data/musicCatalog";
import type { Track } from "../../types";
import { ArtworkCover } from "../WinIcons";

interface LyricsViewProps {
  track: Track;
  elapsedSec: number;
  syncedLyricsEnabled: boolean;
  isSynced?: boolean;
  lyricsSource?: string;
  isLoading?: boolean;
  onSeek: (sec: number) => void;
  onToggleSyncedLyrics: (synced: boolean) => void;
  onSearchArtist: (artistName: string) => void;
  onRetryLyrics?: () => void;
}

export default function LyricsView({
  track,
  elapsedSec,
  syncedLyricsEnabled,
  isSynced,
  lyricsSource,
  isLoading = false,
  onSeek,
  onToggleSyncedLyrics,
  onSearchArtist,
  onRetryLyrics,
}: LyricsViewProps) {
  const [offsetSec, setOffsetSec] = useState<number>(0);
  const scrollWrapRef = useRef<HTMLDivElement>(null);
  const lineRefs = useRef<(HTMLButtonElement | null)[]>([]);

  useEffect(() => {
    setOffsetSec(0);
    lineRefs.current = [];
  }, [track.id]);

  const hasSyncedLines = useMemo(() => {
    if (typeof isSynced === "boolean") return isSynced && track.lyrics.length > 0;
    return track.lyrics.some((line) => line.time > 0);
  }, [isSynced, track.lyrics]);

  const effectiveTime = Math.max(0, elapsedSec + offsetSec);

  const activeIndex = useMemo(() => {
    if (!hasSyncedLines || track.lyrics.length === 0) return -1;
    if (effectiveTime < track.lyrics[0].time) return -1;
    let idx = 0;
    for (let i = 0; i < track.lyrics.length; i += 1) {
      if (effectiveTime >= track.lyrics[i].time) {
        idx = i;
      } else {
        break;
      }
    }
    return idx;
  }, [hasSyncedLines, track.lyrics, effectiveTime]);

  const isSyncedDisplay = syncedLyricsEnabled && hasSyncedLines;

  useEffect(() => {
    if (!isSyncedDisplay || activeIndex < 0) return;
    const container = scrollWrapRef.current;
    const activeEl = lineRefs.current[activeIndex];
    if (!container || !activeEl) return;

    const containerRect = container.getBoundingClientRect();
    const elRect = activeEl.getBoundingClientRect();
    const targetScrollTop =
      container.scrollTop +
      (elRect.top - containerRect.top) -
      container.clientHeight * 0.36 +
      elRect.height * 0.5;

    container.scrollTo({
      top: Math.max(0, targetScrollTop),
      behavior: "smooth",
    });
  }, [activeIndex, isSyncedDisplay]);

  const artistList = useMemo(
    () =>
      track.artist
        .split(",")
        .map((a) => a.trim())
        .filter(Boolean),
    [track.artist],
  );

  const formattedOffset = `${offsetSec >= 0 ? "+" : ""}${offsetSec.toFixed(1)}s`;

  return (
    <section className="shell-view nt-lyrics-view">
      <div className="nt-lyrics-stage">
        {/* Left: Album Cover + Clickable Track/Artist Info */}
        <aside className="nt-lyrics-left">
          <div className="nt-lyrics-cover art-grid">
            <ArtworkCover
              src={track.artworkUrl}
              alt={track.title}
              glyph={track.artGlyph}
              glyphSize={44}
              strokeWidth={1.5}
              emptyCaption="ALBUM ARTWORK"
            />
          </div>

          <div className="nt-lyrics-meta">
            <div className="nt-lyrics-title-row">
              <h2 className="nt-lyrics-track-title">{track.title}</h2>
              {track.lyrics.length > 0 && (
                <span className="pill-badge pill-accent nt-lrc-badge">
                  {hasSyncedLines ? "LRC" : "TXT"}
                </span>
              )}
            </div>
            <p className="nt-lyrics-track-sub">
              {artistList.length > 0 ? (
                artistList.map((artistName, idx) => (
                  <span key={`${artistName}-${idx}`}>
                    {idx > 0 && ", "}
                    <button
                      type="button"
                      className="nt-lyrics-artist-btn"
                      title={`Search songs by ${artistName}`}
                      onClick={() => onSearchArtist(artistName)}
                    >
                      {artistName}
                    </button>
                  </span>
                ))
              ) : (
                <span>{track.artist}</span>
              )}
              {track.album ? ` · ${track.album}` : ""}
            </p>
          </div>
        </aside>

        {/* Right: Clean Unboxed Synchronized / Plain Lyrics */}
        <div className="nt-lyrics-right">
          <div className="nt-lyrics-panel-head">
            <span className="mono-sm nt-lyrics-kicker">
              {isSyncedDisplay ? "SYNCED LYRICS" : "PLAIN LYRICS"}
              {lyricsSource && lyricsSource !== "None"
                ? ` · ${lyricsSource.toUpperCase()}`
                : ""}
            </span>

            <div className="nt-lyrics-controls">
              {isSyncedDisplay && (
                <div
                  className="nt-lyrics-offset-wrap"
                  title="Adjust lyrics sync timing"
                >
                  <button
                    type="button"
                    className="nt-lyrics-offset-btn"
                    aria-label="Delay lyrics by 0.5 seconds"
                    onClick={() =>
                      setOffsetSec((prev) => +(prev - 0.5).toFixed(1))
                    }
                  >
                    −
                  </button>
                  <button
                    type="button"
                    className="mono-sm nt-lyrics-offset-val"
                    title="Reset lyrics timing offset"
                    onClick={() => setOffsetSec(0)}
                  >
                    {formattedOffset}
                  </button>
                  <button
                    type="button"
                    className="nt-lyrics-offset-btn"
                    aria-label="Advance lyrics by 0.5 seconds"
                    onClick={() =>
                      setOffsetSec((prev) => +(prev + 0.5).toFixed(1))
                    }
                  >
                    +
                  </button>
                </div>
              )}

              <div
                className="nt-lyrics-mode-toggle"
                role="tablist"
                aria-label="Lyrics display mode"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={syncedLyricsEnabled}
                  className={`nt-lyrics-mode-btn ${
                    syncedLyricsEnabled ? "is-active" : ""
                  }`}
                  onClick={() => onToggleSyncedLyrics(true)}
                >
                  Synced
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={!syncedLyricsEnabled}
                  className={`nt-lyrics-mode-btn ${
                    !syncedLyricsEnabled ? "is-active" : ""
                  }`}
                  onClick={() => onToggleSyncedLyrics(false)}
                >
                  Plain
                </button>
              </div>
            </div>
          </div>

          <div className="nt-lyrics-scroll" ref={scrollWrapRef}>
            {isLoading && track.lyrics.length === 0 ? (
              <div className="nt-empty-row">Searching for lyrics...</div>
            ) : track.lyrics.length === 0 ? (
              <div className="nt-lyrics-empty-state">
                <div className="nt-empty-row">
                  No lyrics found for this track.
                </div>
                {onRetryLyrics && track.id !== "empty-idle" && (
                  <button
                    type="button"
                    className="nt-pill-secondary"
                    onClick={onRetryLyrics}
                  >
                    Search Lyrics Again
                  </button>
                )}
              </div>
            ) : (
              track.lyrics.map((line, idx) => {
                const isActive = isSyncedDisplay && idx === activeIndex;
                return (
                  <button
                    key={`${track.id}-${line.time}-${idx}`}
                    ref={(el) => {
                      lineRefs.current[idx] = el;
                    }}
                    type="button"
                    disabled={!hasSyncedLines}
                    className={`nt-lyric-line ${isActive ? "is-active" : ""} ${
                      !isSyncedDisplay ? "is-plain" : ""
                    }`}
                    onClick={() => {
                      if (hasSyncedLines) {
                        onSeek(Math.max(0, line.time - offsetSec));
                      }
                    }}
                  >
                    <span className="nt-lyric-text">{line.text}</span>
                    {isActive && (
                      <span className="mono-sm nt-lyric-ts">
                        {formatSeconds(Math.floor(line.time)).padStart(5, "0")}
                      </span>
                    )}
                  </button>
                );
              })
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
