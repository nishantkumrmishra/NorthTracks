import { useEffect, useMemo, useRef, useState } from "react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { APP_CONFIG, NAV_ITEMS } from "../config/appConfig";
import type { MainNavView, Track } from "../types";
import {
  ArtworkCover,
  BackIcon,
  CloseIcon,
  ForwardIcon,
  FullScreenExpandIcon,
  MaximizeIcon,
  MinimizeIcon,
  MoonIcon,
  RestoreIcon,
  SearchIcon,
  SunIcon,
} from "./WinIcons";

export interface SearchJumpTarget {
  id: string;
  category: "Song" | "Page" | "Setting" | "Search";
  title: string;
  subtitle: string;
  artworkUrl?: string;
  glyph?: Track["artGlyph"];
  onSelect: () => void;
}

interface TitleBarProps {
  activeNav: MainNavView;
  searchQuery: string;
  onSearchQueryChange: (q: string) => void;
  onSubmitSearch: (q: string) => void;
  onNavigate: (view: MainNavView) => void;
  canGoBack: boolean;
  canGoForward: boolean;
  onBack: () => void;
  onForward: () => void;
  tracks: Track[];
  onPlayTrack: (track: Track) => void;
  isFullScreenLyrics: boolean;
  onExitFullScreen: () => void;
  resolvedTheme: "light" | "dark";
  onToggleTheme: () => void;
}

export default function TitleBar({
  activeNav,
  searchQuery,
  onSearchQueryChange,
  onSubmitSearch,
  onNavigate,
  canGoBack,
  canGoForward,
  onBack,
  onForward,
  tracks,
  onPlayTrack,
  isFullScreenLyrics,
  onExitFullScreen,
  resolvedTheme,
  onToggleTheme,
}: TitleBarProps) {
  const [isMaximized, setIsMaximized] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [highlightedIndex, setHighlightedIndex] = useState(-1);
  const searchBoxRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const isTauri = "__TAURI_INTERNALS__" in window;

  useEffect(() => {
    if (!isTauri) return;
    const win = getCurrentWindow();
    win.isMaximized().then(setIsMaximized).catch(() => {});
  }, [isTauri]);

  useEffect(() => {
    setSearchOpen(false);
    setHighlightedIndex(-1);
  }, [activeNav]);

  useEffect(() => {
    setHighlightedIndex(-1);
  }, [searchQuery]);

  useEffect(() => {
    if (!searchOpen) return;
    const onDown = (e: MouseEvent) => {
      if (
        searchBoxRef.current &&
        !searchBoxRef.current.contains(e.target as Node)
      ) {
        setSearchOpen(false);
      }
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [searchOpen]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if ((e.ctrlKey || e.metaKey) && (k === "k" || k === "f")) {
        e.preventDefault();
        inputRef.current?.focus();
        inputRef.current?.select();
        setSearchOpen(true);
      }
    };
    window.addEventListener("keydown", onKey, { capture: true });
    return () => window.removeEventListener("keydown", onKey, { capture: true });
  }, []);

  const handleMinimize = () => {
    if (!isTauri) return;
    void getCurrentWindow().minimize();
  };

  const handleToggleMaximize = async () => {
    if (!isTauri) return;
    const win = getCurrentWindow();
    await win.toggleMaximize();
    setIsMaximized(await win.isMaximized());
  };

  const handleClose = () => {
    if (!isTauri) return;
    void getCurrentWindow().close();
  };

  const searchPlaceholder =
    activeNav === "library"
      ? "Filter your library..."
      : activeNav === "playlists"
        ? "Filter your playlists..."
        : activeNav === "settings"
          ? "Search settings or pages..."
          : APP_CONFIG.searchPlaceholder;

  const showQuickJumpPopover =
    searchOpen &&
    searchQuery.trim().length > 0 &&
    activeNav !== "search" &&
    activeNav !== "library" &&
    activeNav !== "playlists";

  const results = useMemo<SearchJumpTarget[]>(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];

    const items: SearchJumpTarget[] = [];
    const prioritizedTracks = [
      ...tracks.filter((t) => Boolean(t.isLocal)),
      ...tracks.filter((t) => !t.isLocal && !t.isOnlineStream),
    ];

    for (const track of prioritizedTracks) {
      const hay = `${track.title} ${track.artist} ${track.album}`.toLowerCase();
      if (hay.includes(q)) {
        items.push({
          id: `track:${track.id}`,
          category: "Song",
          title: track.title,
          subtitle: `${track.artist} · ${track.album}`,
          artworkUrl: track.artworkUrl,
          glyph: track.artGlyph,
          onSelect: () => {
            onPlayTrack(track);
            onSearchQueryChange("");
          },
        });
      }
      if (items.length >= 5) break;
    }

    for (const page of NAV_ITEMS) {
      const hay = `${page.label} ${page.subtitle} ${page.keywords}`.toLowerCase();
      if (hay.includes(q)) {
        items.push({
          id: `page:${page.id}`,
          category: "Page",
          title: page.label,
          subtitle: page.subtitle,
          onSelect: () => onNavigate(page.id),
        });
      }
    }

    const extraViews: {
      id: MainNavView;
      keywords: string;
      title: string;
      subtitle: string;
      cat: "Page" | "Setting";
    }[] = [
      {
        id: "equalizer",
        keywords: "eq equalizer audio bands bass boost studio warm crossfade",
        title: "Equalizer & Audio",
        subtitle: "10-band parametric EQ and playback engine",
        cat: "Page",
      },
      {
        id: "options",
        keywords: "sleep timer output device bluetooth speaker",
        title: "Sleep Timer & Output",
        subtitle: "Auto-pause timer and audio output selector",
        cat: "Page",
      },
      {
        id: "queue",
        keywords: "queue up next playing",
        title: "Play Queue",
        subtitle: "View and reorder upcoming tracks",
        cat: "Page",
      },
      {
        id: "settings",
        keywords: "theme dark light corners settings folders cache shortcuts",
        title: "Settings",
        subtitle: "Appearance, audio quality, folders, and shortcuts",
        cat: "Setting",
      },
    ];

    for (const ev of extraViews) {
      if (ev.keywords.includes(q) || ev.title.toLowerCase().includes(q)) {
        items.push({
          id: `view:${ev.id}`,
          category: ev.cat,
          title: ev.title,
          subtitle: ev.subtitle,
          onSelect: () => onNavigate(ev.id),
        });
      }
    }

    const capped = items.slice(0, 7);
    capped.push({
      id: `search-online:${q}`,
      category: "Search",
      title: `Search “${searchQuery.trim()}”`,
      subtitle: "Open Search tab to browse songs, albums, and artists",
      onSelect: () => onSubmitSearch(searchQuery),
    });

    return capped;
  }, [
    searchQuery,
    tracks,
    onPlayTrack,
    onSearchQueryChange,
    onSubmitSearch,
    onNavigate,
  ]);

  return (
    <header className="titlebar" data-tauri-drag-region>
      <div className="titlebar-left" data-tauri-drag-region>
        <h1 className="app-title" data-tauri-drag-region aria-label={APP_CONFIG.brandName}>
          <span className="app-title-strong" data-tauri-drag-region>North</span>
          <span className="app-title-light" data-tauri-drag-region>Tracks</span>
        </h1>

        {!isFullScreenLyrics && (
          <div className="history-nav-controls">
            <button
              type="button"
              className="history-nav-btn"
              aria-label="Back"
              title="Back"
              disabled={!canGoBack}
              onClick={onBack}
            >
              <BackIcon className="win-icon-sm" />
            </button>
            <button
              type="button"
              className="history-nav-btn"
              aria-label="Forward"
              title="Forward"
              disabled={!canGoForward}
              onClick={onForward}
            >
              <ForwardIcon className="win-icon-sm" />
            </button>
          </div>
        )}
      </div>

      {!isFullScreenLyrics && (
        <div className="titlebar-search-wrap" ref={searchBoxRef}>
          <SearchIcon className="titlebar-search-icon" aria-hidden="true" />
          <label htmlFor="app-top-search" className="sr-only">
            {searchPlaceholder}
          </label>
          <input
            ref={inputRef}
            id="app-top-search"
            name="nt-top-search"
            type="text"
            autoComplete="off"
            autoCorrect="off"
            autoCapitalize="off"
            spellCheck={false}
            className="titlebar-search-input"
            placeholder={searchPlaceholder}
            value={searchQuery}
            onFocus={() => setSearchOpen(true)}
            onChange={(e) => {
              onSearchQueryChange(e.target.value);
              setSearchOpen(true);
            }}
            onKeyDown={(e) => {
              if (e.key === "Escape") {
                setSearchOpen(false);
                setHighlightedIndex(-1);
                inputRef.current?.blur();
              } else if (
                showQuickJumpPopover &&
                results.length > 0 &&
                e.key === "ArrowDown"
              ) {
                e.preventDefault();
                setHighlightedIndex((prev) =>
                  prev < results.length - 1 ? prev + 1 : 0,
                );
              } else if (
                showQuickJumpPopover &&
                results.length > 0 &&
                e.key === "ArrowUp"
              ) {
                e.preventDefault();
                setHighlightedIndex((prev) =>
                  prev > 0 ? prev - 1 : results.length - 1,
                );
              } else if (e.key === "Enter") {
                e.preventDefault();
                if (
                  showQuickJumpPopover &&
                  highlightedIndex >= 0 &&
                  results[highlightedIndex]
                ) {
                  results[highlightedIndex].onSelect();
                  setSearchOpen(false);
                  setHighlightedIndex(-1);
                } else {
                  setSearchOpen(false);
                  setHighlightedIndex(-1);
                  onSubmitSearch(searchQuery);
                }
              }
            }}
          />
          {searchQuery.length > 0 && (
            <button
              type="button"
              className="titlebar-search-clear"
              aria-label="Clear search"
              onClick={() => {
                onSearchQueryChange("");
                inputRef.current?.focus();
              }}
            >
              <CloseIcon className="win-icon-sm" />
            </button>
          )}
          {showQuickJumpPopover && (
            <div className="titlebar-search-popover" role="listbox">
              {results.map((item, idx) => (
                <button
                  key={item.id}
                  type="button"
                  role="option"
                  aria-selected={highlightedIndex === idx}
                  className={`titlebar-search-item ${
                    highlightedIndex === idx ? "is-highlighted" : ""
                  }`}
                  onMouseEnter={() => setHighlightedIndex(idx)}
                  onClick={() => {
                    item.onSelect();
                    setSearchOpen(false);
                    setHighlightedIndex(-1);
                  }}
                >
                  {item.category === "Song" ? (
                    <span className="titlebar-search-thumb art-grid">
                      <ArtworkCover
                        src={item.artworkUrl}
                        alt={item.title}
                        glyph={item.glyph || "mountain"}
                        glyphSize={14}
                      />
                    </span>
                  ) : (
                    <span className="search-item-badge">{item.category}</span>
                  )}
                  <span className="search-item-copy">
                    <strong>{item.title}</strong>
                    <span>{item.subtitle}</span>
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      <div className="titlebar-right" data-tauri-drag-region>
        {isFullScreenLyrics && (
          <div className="fullscreen-top-actions">
            <button
              type="button"
              className="caption-btn"
              aria-label="Toggle color theme"
              title={resolvedTheme === "dark" ? "Light Mode" : "Dark Mode"}
              onClick={onToggleTheme}
            >
              {resolvedTheme === "dark" ? (
                <SunIcon className="caption-icon" />
              ) : (
                <MoonIcon className="caption-icon" />
              )}
            </button>
            <button
              type="button"
              className="exit-fullscreen-btn"
              onClick={onExitFullScreen}
            >
              <FullScreenExpandIcon active />
              <span>Exit Full Screen</span>
            </button>
          </div>
        )}

        <div className="caption-controls">
          <button
            type="button"
            className="caption-btn"
            aria-label="Minimize window"
            onClick={handleMinimize}
          >
            <MinimizeIcon className="caption-icon" />
          </button>
          <button
            type="button"
            className="caption-btn"
            aria-label={isMaximized ? "Restore window" : "Maximize window"}
            onClick={handleToggleMaximize}
          >
            {isMaximized ? (
              <RestoreIcon className="caption-icon" />
            ) : (
              <MaximizeIcon className="caption-icon" />
            )}
          </button>
          <button
            type="button"
            className="caption-btn caption-close"
            aria-label="Close window"
            onClick={handleClose}
          >
            <CloseIcon className="caption-icon" />
          </button>
        </div>
      </div>
    </header>
  );
}
