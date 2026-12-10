import { useEffect, useRef } from "react";
import { EQ_PRESETS, formatSeconds } from "../data/musicCatalog";
import type {
  EqPresetId,
  MainNavView,
  RepeatMode,
  SleepTimerMode,
  Track,
} from "../types";
import {
  ArtworkCover,
  CheckIcon,
  DownloadIcon,
  DownloadSpinnerIcon,
  EqualizerKnobsIcon,
  FullScreenExpandIcon,
  HeartIcon,
  LyricsIcon,
  MoreDotsIcon,
  NextTrackIcon,
  PauseGlyphIcon,
  PlayGlyphIcon,
  PrevTrackIcon,
  QueueIcon,
  RepeatIcon,
  ShuffleIcon,
  SleepTimerStopwatchIcon,
  VolumeIcon,
} from "./WinIcons";

interface PlayerBarProps {
  currentTrack: Track;
  isPlaying: boolean;
  elapsedSec: number;
  isLiked: boolean;
  isDownloaded: boolean;
  isDownloading: boolean;
  justDownloaded?: boolean;
  shuffle: boolean;
  repeat: RepeatMode;
  volume: number;
  muted: boolean;
  activeNav: MainNavView;
  eqEnabled: boolean;
  eqPreset: EqPresetId;
  sleepTimerMode: SleepTimerMode;
  sleepSecondsLeft: number | null;
  moreMenuOpen: boolean;
  onToggleMoreMenu: () => void;
  onCloseMoreMenu: () => void;
  onTogglePlay: () => void;
  onPrev: () => void;
  onNext: () => void;
  onSeek: (sec: number) => void;
  onToggleLike: () => void;
  onDownloadCurrentTrack: () => void;
  onToggleShuffle: () => void;
  onCycleRepeat: () => void;
  onVolumeChange: (v: number) => void;
  onToggleMute: () => void;
  onNavigate: (view: MainNavView) => void;
  onToggleFullScreen: () => void;
  onOpenAddToPlaylist: () => void;
  onGoToAlbum: () => void;
  onOpenTrackInfo: () => void;
  onSearchArtist: (artistName: string) => void;
}

export default function PlayerBar({
  currentTrack,
  isPlaying,
  elapsedSec,
  isLiked,
  isDownloaded,
  isDownloading,
  justDownloaded = false,
  shuffle,
  repeat,
  volume,
  muted,
  activeNav,
  eqEnabled,
  eqPreset,
  sleepTimerMode,
  sleepSecondsLeft,
  moreMenuOpen,
  onToggleMoreMenu,
  onCloseMoreMenu,
  onTogglePlay,
  onPrev,
  onNext,
  onSeek,
  onToggleLike,
  onDownloadCurrentTrack,
  onToggleShuffle,
  onCycleRepeat,
  onVolumeChange,
  onToggleMute,
  onNavigate,
  onToggleFullScreen,
  onOpenAddToPlaylist,
  onGoToAlbum,
  onOpenTrackInfo,
  onSearchArtist,
}: PlayerBarProps) {
  const menuWrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!moreMenuOpen) return;
    const onDown = (e: MouseEvent) => {
      if (
        menuWrapRef.current &&
        !menuWrapRef.current.contains(e.target as Node)
      ) {
        onCloseMoreMenu();
      }
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [moreMenuOpen, onCloseMoreMenu]);

  const progressPct =
    currentTrack.durationSec > 0
      ? Math.min(100, Math.max(0, (elapsedSec / currentTrack.durationSec) * 100))
      : 0;

  const eqLabel = eqEnabled
    ? eqPreset === "custom"
      ? "Custom"
      : EQ_PRESETS[eqPreset].label.split(" ")[0]
    : "Off";

  const sleepBadge =
    sleepTimerMode === "off"
      ? "Off"
      : sleepTimerMode === "end_of_track"
        ? "Track"
        : sleepSecondsLeft !== null
          ? formatSeconds(sleepSecondsLeft)
          : sleepTimerMode;

  const sleepActive = sleepTimerMode !== "off";
  const showDownloadInsteadOfHeart = Boolean(
    currentTrack.isOnlineStream && !isDownloaded,
  );

  return (
    <footer className="player-bar">
      {/* Upper Tier: Full-width Progress Scrubber */}
      <div className="player-scrubber-row">
        <span className="mono-sm player-time">{formatSeconds(elapsedSec)}</span>
        <div className="player-range-wrap">
          <div className="player-range-track">
            <div
              className="player-range-fill"
              style={{ width: `${progressPct}%` }}
            />
          </div>
          <input
            type="range"
            aria-label="Seek playback position"
            className="player-range-input"
            min={0}
            max={Math.max(1, currentTrack.durationSec)}
            value={Math.min(currentTrack.durationSec, Math.floor(elapsedSec))}
            onChange={(e) => onSeek(Number(e.target.value))}
          />
        </div>
        <span className="mono-sm player-time">
          {formatSeconds(currentTrack.durationSec)}
        </span>
      </div>

      {/* Lower Tier: 3-column Controls */}
      <div className="player-controls-row">
        {/* Left: Artwork, Title, Artist·Album, Download (if streamed & unsaved) or Heart */}
        <div className="player-col-left">
          <button
            type="button"
            className="player-art-thumb art-grid"
            title="Open Now Playing & Lyrics"
            onClick={() => onNavigate("lyrics")}
          >
            <ArtworkCover
              src={currentTrack.artworkUrl}
              alt={currentTrack.title}
              glyph={currentTrack.artGlyph}
              glyphSize={18}
            />
          </button>
          <div className="player-track-meta">
            <button
              type="button"
              className="player-track-title"
              onClick={() => onNavigate("lyrics")}
              title={currentTrack.title}
            >
              {currentTrack.title}
            </button>
            <div className="player-track-sub" title={`${currentTrack.artist} · ${currentTrack.album}`}>
              {currentTrack.artist
                .split(",")
                .map((a) => a.trim())
                .filter(Boolean)
                .map((artistName, idx) => (
                  <span key={`${artistName}-${idx}`}>
                    {idx > 0 && ", "}
                    <button
                      type="button"
                      className="player-track-artist-btn"
                      title={`Search songs by ${artistName}`}
                      onClick={() => onSearchArtist(artistName)}
                    >
                      {artistName}
                    </button>
                  </span>
                ))}
              {currentTrack.album ? ` · ${currentTrack.album}` : ""}
            </div>
          </div>
          {isDownloading ? (
            <button
              type="button"
              aria-label="Saving track"
              disabled
              className="player-heart-btn is-downloading"
            >
              <DownloadSpinnerIcon size={18} />
            </button>
          ) : justDownloaded ? (
            <button
              type="button"
              aria-label="Downloaded"
              disabled
              className="player-heart-btn is-just-downloaded"
            >
              <CheckIcon style={{ width: 18, height: 18 }} />
            </button>
          ) : showDownloadInsteadOfHeart ? (
            <button
              type="button"
              aria-label="Download track"
              className="player-heart-btn"
              onClick={onDownloadCurrentTrack}
              title="Download 320 kbps AAC to Music folder"
            >
              <DownloadIcon style={{ width: 19, height: 19 }} />
            </button>
          ) : (
            <button
              type="button"
              aria-label="Like track"
              aria-pressed={isLiked}
              className={`player-heart-btn ${isLiked ? "is-liked" : ""}`}
              onClick={onToggleLike}
              title={isLiked ? "Unlike track" : "Like track"}
            >
              <HeartIcon filled={isLiked} size={20} />
            </button>
          )}
        </div>

        {/* Center: Transport Controls */}
        <div className="player-col-center">
          <button
            type="button"
            aria-label="Shuffle"
            aria-pressed={shuffle}
            title="Shuffle"
            className={`player-icon-btn ${shuffle ? "is-accent" : ""}`}
            onClick={onToggleShuffle}
          >
            <ShuffleIcon />
          </button>
          <button
            type="button"
            aria-label="Previous"
            title="Previous track"
            className="player-transport-btn"
            onClick={onPrev}
          >
            <PrevTrackIcon />
          </button>
          <button
            type="button"
            aria-label={isPlaying ? "Pause" : "Play"}
            title={isPlaying ? "Pause (Space)" : "Play (Space)"}
            className="player-play-btn"
            onClick={onTogglePlay}
          >
            {isPlaying ? <PauseGlyphIcon size={20} /> : <PlayGlyphIcon size={20} />}
          </button>
          <button
            type="button"
            aria-label="Next"
            title="Next track"
            className="player-transport-btn"
            onClick={onNext}
          >
            <NextTrackIcon />
          </button>
          <button
            type="button"
            aria-label="Repeat"
            aria-pressed={repeat !== "off"}
            title={
              repeat === "off"
                ? "Repeat Off"
                : repeat === "all"
                  ? "Repeat All"
                  : "Repeat One"
            }
            className={`player-icon-btn ${repeat !== "off" ? "is-accent" : ""}`}
            onClick={onCycleRepeat}
          >
            <RepeatIcon one={repeat === "one"} />
          </button>
        </div>

        {/* Right: Equalizer, Sleep Timer, Lyrics, Queue, Volume, More, Full Screen */}
        <div className="player-col-right" ref={menuWrapRef}>
          <button
            type="button"
            aria-label="Equalizer"
            aria-pressed={activeNav === "equalizer"}
            title="Equalizer & Audio"
            className={`player-tool-btn ${
              activeNav === "equalizer"
                ? "is-active"
                : eqEnabled
                  ? "has-indicator"
                  : ""
            }`}
            onClick={() =>
              onNavigate(activeNav === "equalizer" ? "home" : "equalizer")
            }
          >
            <EqualizerKnobsIcon />
          </button>

          <button
            type="button"
            aria-label="Sleep Timer"
            aria-pressed={activeNav === "options"}
            title={
              sleepActive
                ? `Sleep Timer (${sleepBadge})`
                : "Sleep Timer & Audio Output"
            }
            className={`player-tool-btn ${
              activeNav === "options"
                ? "is-active"
                : sleepActive
                  ? "is-accent"
                  : ""
            }`}
            onClick={() =>
              onNavigate(activeNav === "options" ? "home" : "options")
            }
          >
            <SleepTimerStopwatchIcon />
          </button>

          <button
            type="button"
            aria-label="Lyrics"
            aria-pressed={activeNav === "lyrics"}
            title="Now Playing & Lyrics"
            className={`player-tool-btn ${activeNav === "lyrics" ? "is-active" : ""}`}
            onClick={() =>
              onNavigate(activeNav === "lyrics" ? "home" : "lyrics")
            }
          >
            <LyricsIcon />
          </button>

          <button
            type="button"
            aria-label="Queue"
            aria-pressed={activeNav === "queue"}
            title="Play Queue"
            className={`player-tool-btn ${activeNav === "queue" ? "is-active" : ""}`}
            onClick={() => onNavigate(activeNav === "queue" ? "home" : "queue")}
          >
            <QueueIcon />
          </button>

          <div className="player-volume-wrap">
            <button
              type="button"
              aria-label={muted ? "Unmute" : "Mute"}
              title={muted ? "Unmute" : "Mute"}
              className="player-vol-btn"
              onClick={onToggleMute}
            >
              <VolumeIcon muted={muted || volume === 0} />
            </button>
            <div className="player-vol-slider-wrap">
              <div className="player-range-track">
                <div
                  className="player-vol-fill"
                  style={{ width: `${muted ? 0 : Math.round(volume * 100)}%` }}
                />
              </div>
              <input
                type="range"
                aria-label="Volume"
                className="player-range-input"
                min={0}
                max={100}
                value={muted ? 0 : Math.round(volume * 100)}
                onChange={(e) => onVolumeChange(Number(e.target.value) / 100)}
              />
            </div>
          </div>

          <button
            type="button"
            aria-label="More options"
            aria-expanded={moreMenuOpen}
            title="More options"
            className={`player-tool-btn ${moreMenuOpen ? "is-active" : ""}`}
            onClick={onToggleMoreMenu}
          >
            <MoreDotsIcon />
          </button>

          <button
            type="button"
            aria-label="Full screen player"
            aria-pressed={activeNav === "lyrics"}
            title={
              activeNav === "lyrics"
                ? "Exit Full Screen Player"
                : "Full Screen Player"
            }
            className={`player-tool-btn ${activeNav === "lyrics" ? "is-active" : ""}`}
            onClick={onToggleFullScreen}
          >
            <FullScreenExpandIcon active={activeNav === "lyrics"} />
          </button>

          {/* Anchored Three-Dots (...) Popover Menu */}
          {moreMenuOpen && (
            <div
              role="menu"
              aria-label="Track and player options"
              className="player-more-popover"
            >
              <button
                type="button"
                role="menuitem"
                className="more-menu-item"
                onClick={() => {
                  onCloseMoreMenu();
                  onNavigate("equalizer");
                }}
              >
                <span className="more-menu-left">
                  <EqualizerKnobsIcon />
                  <span>Equalizer &amp; Audio</span>
                </span>
                <span className="mono-sm more-menu-badge">{eqLabel}</span>
              </button>

              <button
                type="button"
                role="menuitem"
                className="more-menu-item"
                onClick={() => {
                  onCloseMoreMenu();
                  onNavigate("options");
                }}
              >
                <span className="more-menu-left">
                  <SleepTimerStopwatchIcon />
                  <span>Sleep Timer</span>
                </span>
                <span className="mono-sm more-menu-badge">{sleepBadge}</span>
              </button>

              <div className="more-menu-divider" />

              <button
                type="button"
                role="menuitem"
                className="more-menu-item"
                onClick={() => {
                  onCloseMoreMenu();
                  onOpenAddToPlaylist();
                }}
              >
                <span className="more-menu-left">
                  <svg
                    width="15"
                    height="15"
                    viewBox="0 0 20 20"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.5"
                    strokeLinecap="round"
                  >
                    <path d="M10 4.5v11M4.5 10h11" />
                  </svg>
                  <span>Add to Playlist</span>
                </span>
              </button>

              <button
                type="button"
                role="menuitem"
                className="more-menu-item"
                onClick={() => {
                  onCloseMoreMenu();
                  onGoToAlbum();
                }}
              >
                <span className="more-menu-left">
                  <svg
                    width="15"
                    height="15"
                    viewBox="0 0 20 20"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.5"
                    strokeLinecap="round"
                  >
                    <circle cx="10" cy="10" r="6.5" />
                    <circle cx="10" cy="10" r="2" />
                  </svg>
                  <span>Go to Album</span>
                </span>
              </button>

              <button
                type="button"
                role="menuitem"
                className="more-menu-item"
                onClick={() => {
                  onCloseMoreMenu();
                  onOpenTrackInfo();
                }}
              >
                <span className="more-menu-left">
                  <svg
                    width="15"
                    height="15"
                    viewBox="0 0 20 20"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.5"
                    strokeLinecap="round"
                  >
                    <circle cx="10" cy="10" r="6.5" />
                    <path d="M10 9v4M10 6.5h.01" />
                  </svg>
                  <span>Track Info &amp; Credits</span>
                </span>
              </button>
            </div>
          )}
        </div>
      </div>
    </footer>
  );
}
