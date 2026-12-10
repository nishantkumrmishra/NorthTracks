import { useEffect, useMemo, useRef, useState } from "react";
import type { MouseEvent } from "react";
import type {
  ArtGlyph,
  LibraryFolder,
  LinkImportSession,
  PlaylistStack,
  Track,
} from "../../types";
import CollectionDetailPanel from "../CollectionDetailPanel";
import {
  ArtworkCover,
  BackIcon,
  CheckIcon,
  ChevronDownIcon,
  DownloadIcon,
  FolderIcon,
  HeartIcon,
  LinkIcon,
  MusicNoteIcon,
  PlusIcon,
} from "../WinIcons";

type OpenedLibraryTarget =
  | { kind: "folder"; id: string }
  | { kind: "playlist"; id: string }
  | { kind: "import" }
  | null;

interface LibraryViewProps {
  tracks: Track[];
  folders: LibraryFolder[];
  playlists: PlaylistStack[];
  currentTrackId: string;
  searchQuery: string;
  likedTrackIds: string[];
  onPlayTrack: (track: Track, contextTracks?: Track[]) => void;
  onPlayCollection: (collectionTracks: Track[], shuffle: boolean) => void;
  onToggleLike: (trackId: string) => void;
  onAddTrackToPlaylist: (stackId: string, trackId: string) => void;
  onRemoveTrackFromPlaylist: (stackId: string, trackId: string) => void;
  onReorderPlaylistTrack: (stackId: string, fromIdx: number, toIdx: number) => void;
  onRequestCreatePlaylist: () => void;
  onRequestRenamePlaylist: (stack: PlaylistStack) => void;
  onDeletePlaylist: (stackId: string) => void;
  onRequestDeleteFolder?: (folder: LibraryFolder) => void;
  onSaveFolderAsPlaylist: (
    title: string,
    subtitle: string,
    glyph: ArtGlyph,
    trackIds: string[],
  ) => void;
  onImportFolderFiles: (files: FileList) => void;
  onImportAudioFiles: (files: FileList) => void;
  onPickAndAddMusicFolder?: () => void;
  onOpenSettings: () => void;
  linkImportSession: LinkImportSession;
  onStartLinkImport: (url: string) => void;
  onCancelLinkImport: () => void;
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
  onFolderContextMenu: (e: MouseEvent, folder: LibraryFolder) => void;
}

export default function LibraryView({
  tracks,
  folders,
  playlists,
  currentTrackId,
  searchQuery,
  likedTrackIds,
  onPlayTrack,
  onPlayCollection,
  onToggleLike,
  onAddTrackToPlaylist,
  onRemoveTrackFromPlaylist,
  onReorderPlaylistTrack,
  onRequestCreatePlaylist,
  onRequestRenamePlaylist,
  onDeletePlaylist,
  onRequestDeleteFolder,
  onSaveFolderAsPlaylist,
  onImportFolderFiles,
  onImportAudioFiles,
  onPickAndAddMusicFolder,
  onOpenSettings,
  linkImportSession,
  onStartLinkImport,
  onCancelLinkImport,
  onTrackContextMenu,
  onPlaylistContextMenu,
  onFolderContextMenu,
}: LibraryViewProps) {
  const isTauri = "__TAURI_INTERNALS__" in window;
  const [openedTarget, setOpenedTarget] = useState<OpenedLibraryTarget>(null);
  const [addMenuOpen, setAddMenuOpen] = useState(false);
  const [linkUrlInput, setLinkUrlInput] = useState(linkImportSession.url || "");
  const [showAllSongs, setShowAllSongs] = useState(false);

  const folderInputRef = useRef<HTMLInputElement>(null);
  const filesInputRef = useRef<HTMLInputElement>(null);
  const addMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (linkImportSession.url && !linkUrlInput) {
      setLinkUrlInput(linkImportSession.url);
    }
  }, [linkImportSession.url, linkUrlInput]);

  useEffect(() => {
    if (!addMenuOpen) return;
    const onDown = (e: globalThis.MouseEvent) => {
      if (addMenuRef.current && !addMenuRef.current.contains(e.target as Node)) {
        setAddMenuOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setAddMenuOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [addMenuOpen]);

  const handleAddFolderAction = () => {
    setAddMenuOpen(false);
    if (isTauri && onPickAndAddMusicFolder) {
      onPickAndAddMusicFolder();
    } else {
      folderInputRef.current?.click();
    }
  };

  const q = searchQuery.trim().toLowerCase();

  const filteredFolders = useMemo(() => {
    if (!q) return folders;
    return folders.filter(
      (f) =>
        f.name.toLowerCase().includes(q) ||
        f.path.toLowerCase().includes(q) ||
        f.subtitle.toLowerCase().includes(q),
    );
  }, [folders, q]);

  const filteredPlaylists = useMemo(() => {
    if (!q) return playlists;
    return playlists.filter(
      (p) =>
        p.title.toLowerCase().includes(q) || p.subtitle.toLowerCase().includes(q),
    );
  }, [playlists, q]);

  const filteredTracks = useMemo(() => {
    if (!q) return tracks;
    return tracks.filter(
      (t) =>
        t.title.toLowerCase().includes(q) ||
        t.artist.toLowerCase().includes(q) ||
        t.album.toLowerCase().includes(q) ||
        (t.folderName && t.folderName.toLowerCase().includes(q)),
    );
  }, [tracks, q]);

  const visibleTracks = useMemo(
    () => (showAllSongs ? filteredTracks : filteredTracks.slice(0, 6)),
    [filteredTracks, showAllSongs],
  );

  const openedFolder = useMemo(() => {
    if (openedTarget?.kind !== "folder") return null;
    return folders.find((f) => f.id === openedTarget.id) ?? null;
  }, [openedTarget, folders]);

  const openedPlaylist = useMemo(() => {
    if (openedTarget?.kind !== "playlist") return null;
    return playlists.find((p) => p.id === openedTarget.id) ?? null;
  }, [openedTarget, playlists]);

  /* Inline Import from Link View inside Library */
  if (openedTarget?.kind === "import") {
    const items = linkImportSession.items;
    const totalCount = items.length;
    const addedCount = items.filter((i) => i.stage === "added").length;
    const movingCount = items.filter((i) => i.stage === "moving").length;
    const downloadingCount = items.filter((i) => i.stage === "downloading").length;
    const failedCount = items.filter((i) => i.stage === "failed").length;
    const overallPct =
      totalCount > 0
        ? Math.min(
            100,
            Math.round(
              items.reduce((acc, item) => {
                if (item.stage === "added" || item.stage === "failed") return acc + 100;
                return acc + item.progressPct;
              }, 0) / totalCount,
            ),
          )
        : 0;
    const isBusy =
      linkImportSession.status === "resolving" ||
      linkImportSession.status === "importing";

    const summaryParts: string[] = [];
    summaryParts.push(`${addedCount} of ${totalCount} added`);
    if (movingCount > 0) summaryParts.push(`${movingCount} moving`);
    if (downloadingCount > 0) summaryParts.push(`${downloadingCount} downloading`);
    if (failedCount > 0) summaryParts.push(`${failedCount} unavailable`);

    return (
      <section className="shell-view nt-view">
        <div className="nt-import-header">
          <button
            type="button"
            className="nt-import-back-btn"
            onClick={() => setOpenedTarget(null)}
          >
            <BackIcon className="win-icon-sm" />
            <span>Library</span>
          </button>
          <h2 className="nt-import-title">Import from Link</h2>
        </div>

        <form
          className="fluent-card nt-import-url-card"
          onSubmit={(e) => {
            e.preventDefault();
            if (isBusy) return;
            const trimmed = linkUrlInput.trim();
            if (!trimmed) return;
            onStartLinkImport(trimmed);
          }}
        >
          <div className="nt-import-input-row">
            <div className="nt-import-input-wrap">
              <LinkIcon size={15} className="nt-import-link-icon" />
              <input
                type="url"
                autoComplete="off"
                spellCheck={false}
                className="nt-import-url-input"
                placeholder="https://open.spotify.com/... or https://youtube.com/..."
                value={linkUrlInput}
                onChange={(e) => setLinkUrlInput(e.target.value)}
                autoFocus
                required
              />
            </div>

            {isBusy ? (
              <button
                type="button"
                className="nt-pill-secondary nt-import-submit-btn"
                onClick={onCancelLinkImport}
              >
                <span>Cancel</span>
              </button>
            ) : (
              <button
                type="submit"
                className="nt-pill-secondary nt-import-submit-btn"
                disabled={!linkUrlInput.trim()}
              >
                <DownloadIcon className="win-icon-sm" />
                <span>Download &amp; Import</span>
              </button>
            )}
          </div>

          {(linkImportSession.status !== "idle" || linkImportSession.error) && (
            <div className="nt-import-meta-row">
              <div className="nt-import-meta-left">
                {linkImportSession.sourceKind && (
                  <span className="nt-import-source-badge">
                    {linkImportSession.sourceKind}
                  </span>
                )}
                <span className="nt-import-meta-title">
                  {linkImportSession.status === "resolving"
                    ? "Looking up tracks from link..."
                    : linkImportSession.error
                      ? linkImportSession.error
                      : `${linkImportSession.title} · ${totalCount} ${
                          totalCount === 1 ? "track" : "tracks"
                        }`}
                </span>
              </div>
              {linkImportSession.targetFolderPath && !linkImportSession.error && (
                <span className="mono-sm nt-import-meta-path">
                  {linkImportSession.targetFolderPath}
                </span>
              )}
            </div>
          )}
        </form>

        {totalCount > 0 && (
          <div className="fluent-card nt-import-progress-card">
            <div className="nt-import-progress-head">
              <div className="nt-import-progress-copy">
                <strong>Live Import Progress</strong>
                <span className="nt-muted-label">
                  {summaryParts.join(" · ")}
                </span>
              </div>
              <span className="mono-sm nt-import-progress-pct">
                {overallPct}%
              </span>
            </div>
            <div className="nt-import-progress-track">
              <div
                className="nt-import-progress-fill"
                style={{ width: `${overallPct}%` }}
              />
            </div>
          </div>
        )}

        {totalCount > 0 && (
          <div className="fluent-card nt-list-card nt-import-queue-card">
            {items.map((item, idx) => {
              const glyph =
                idx % 3 === 0 ? "mountain" : idx % 3 === 1 ? "moon" : "sun";
              const subtitleText =
                item.stage === "added" && item.savedFilePath
                  ? `Saved → ${item.savedFilePath}`
                  : item.stage === "moving"
                    ? `Saving & embedding artwork → ${linkImportSession.targetFolderPath}`
                    : item.stage === "downloading"
                      ? `${item.artist} · ${item.album} · Downloading...`
                      : item.stage === "failed"
                        ? item.error || "Track unavailable"
                        : `${item.artist} · ${item.album}`;

              return (
                <div
                  key={item.id}
                  className={`nt-track-row nt-import-row ${
                    item.stage === "added" ? "is-added" : ""
                  }`}
                >
                  <div className="nt-track-row-left">
                    <span className="mono-sm nt-col-num nt-muted-label">
                      {String(idx + 1).padStart(2, "0")}
                    </span>
                    <div className="nt-row-art-sm art-grid">
                      <ArtworkCover
                        src={item.artworkUrl}
                        alt={item.title}
                        glyph={glyph}
                        glyphSize={14}
                      />
                    </div>
                    <div className="nt-card-copy">
                      <div className="nt-card-title">{item.title}</div>
                      <div className="nt-card-sub">{subtitleText}</div>
                    </div>
                  </div>

                  <div className="nt-import-row-status">
                    {item.stage === "added" && (
                      <span className="nt-import-badge is-added">
                        <CheckIcon className="win-icon-sm" />
                        <span>Added to Library</span>
                      </span>
                    )}
                    {item.stage === "moving" && (
                      <span className="nt-import-badge is-moving">
                        <FolderIcon size={13} />
                        <span>Moving to folder...</span>
                      </span>
                    )}
                    {item.stage === "downloading" && (
                      <div className="nt-import-mini-progress">
                        <div className="nt-import-mini-track">
                          <div
                            className="nt-import-mini-fill"
                            style={{ width: `${item.progressPct}%` }}
                          />
                        </div>
                        <span className="mono-sm nt-muted-label">
                          {item.progressPct}%
                        </span>
                      </div>
                    )}
                    {item.stage === "queued" && (
                      <span className="nt-import-badge is-queued">Queued</span>
                    )}
                    {item.stage === "failed" && (
                      <span className="nt-import-badge is-failed">
                        Unavailable
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    );
  }

  /* Opened Folder / Playlist View inside Library */
  if (openedFolder) {
    const folderTracks = openedFolder.trackIds
      .map((id) => tracks.find((t) => t.id === id))
      .filter((t): t is Track => Boolean(t));

    return (
      <CollectionDetailPanel
        backLabel="Back to Library"
        title={openedFolder.name}
        subtitle={`${openedFolder.path} · ${folderTracks.length} songs`}
        artGlyph={openedFolder.artGlyph}
        artworkUrl={openedFolder.artworkUrl}
        tracks={folderTracks}
        currentTrackId={currentTrackId}
        likedTrackIds={likedTrackIds}
        isPlaylist={false}
        onBack={() => setOpenedTarget(null)}
        onPlayTrack={(t, ctx) => onPlayTrack(t, ctx)}
        onPlayCollection={onPlayCollection}
        onToggleLike={onToggleLike}
        onSaveFolderAsPlaylist={() =>
          onSaveFolderAsPlaylist(
            openedFolder.name,
            `Folder Playlist · ${openedFolder.path}`,
            openedFolder.artGlyph,
            openedFolder.trackIds,
          )
        }
        onDeleteFolder={
          onRequestDeleteFolder && openedFolder.isLocalScanned
            ? () => onRequestDeleteFolder(openedFolder)
            : undefined
        }
        onTrackContextMenu={(e, track, idx, ctx) =>
          onTrackContextMenu(e, track, { index: idx, collectionTracks: ctx })
        }
        onHeaderContextMenu={(e) => onFolderContextMenu(e, openedFolder)}
      />
    );
  }

  if (openedPlaylist) {
    const plTracks = openedPlaylist.trackIds
      .map((id) => tracks.find((t) => t.id === id))
      .filter((t): t is Track => Boolean(t));
    const stackIndex = playlists.findIndex((p) => p.id === openedPlaylist.id);

    return (
      <CollectionDetailPanel
        backLabel="Back to Library"
        title={openedPlaylist.title}
        subtitle={openedPlaylist.subtitle}
        artGlyph={openedPlaylist.artGlyph}
        artworkUrl={openedPlaylist.artworkUrl}
        tracks={plTracks}
        allCatalogTracks={tracks}
        currentTrackId={currentTrackId}
        likedTrackIds={likedTrackIds}
        isPlaylist
        onBack={() => setOpenedTarget(null)}
        onPlayTrack={(t, ctx) => onPlayTrack(t, ctx)}
        onPlayCollection={onPlayCollection}
        onToggleLike={onToggleLike}
        onAddTrack={(trackId) => onAddTrackToPlaylist(openedPlaylist.id, trackId)}
        onRemoveTrack={(trackId) =>
          onRemoveTrackFromPlaylist(openedPlaylist.id, trackId)
        }
        onReorderTrack={(fromIdx, toIdx) =>
          onReorderPlaylistTrack(openedPlaylist.id, fromIdx, toIdx)
        }
        onRenamePlaylist={() => onRequestRenamePlaylist(openedPlaylist)}
        onDeletePlaylist={() => {
          onDeletePlaylist(openedPlaylist.id);
          setOpenedTarget(null);
        }}
        onTrackContextMenu={(e, track, idx, ctx) =>
          onTrackContextMenu(e, track, {
            playlistId: openedPlaylist.id,
            index: idx,
            collectionTracks: ctx,
          })
        }
        onHeaderContextMenu={(e) =>
          onPlaylistContextMenu(
            e,
            openedPlaylist,
            stackIndex >= 0 ? stackIndex : 0,
          )
        }
      />
    );
  }

  return (
    <section className="shell-view nt-view">
      {/* Hidden Folder & Audio File Pickers */}
      <input
        ref={folderInputRef}
        type="file"
        multiple
        {...({ webkitdirectory: "", directory: "" } as Record<string, string>)}
        className="sr-only"
        onChange={(e) => {
          if (e.target.files && e.target.files.length > 0) {
            onImportFolderFiles(e.target.files);
            e.target.value = "";
          }
        }}
      />
      <input
        ref={filesInputRef}
        type="file"
        accept="audio/*"
        multiple
        className="sr-only"
        onChange={(e) => {
          if (e.target.files && e.target.files.length > 0) {
            onImportAudioFiles(e.target.files);
            e.target.value = "";
          }
        }}
      />

      {/* Minimal Top Bar with + Add Music Dropdown */}
      <div className="nt-lib-topbar">
        <div className="nt-add-music-wrap" ref={addMenuRef}>
          <button
            type="button"
            className={`nt-pill-secondary nt-add-music-btn ${
              addMenuOpen ? "is-open" : ""
            }`}
            aria-haspopup="menu"
            aria-expanded={addMenuOpen}
            onClick={() => setAddMenuOpen((prev) => !prev)}
          >
            <PlusIcon size={14} />
            <span>Add Music</span>
            <ChevronDownIcon className="win-icon-sm" />
          </button>

          {addMenuOpen && (
            <div className="fluent-card nt-add-menu" role="menu">
              <button
                type="button"
                role="menuitem"
                className="nt-add-menu-item"
                onClick={handleAddFolderAction}
              >
                <span className="nt-add-menu-icon is-accent">
                  <FolderIcon size={15} />
                </span>
                <span className="nt-add-menu-copy">
                  <span className="nt-add-menu-title">Add Windows Folder</span>
                  <span className="nt-add-menu-sub">
                    Music, Downloads, Drive
                  </span>
                </span>
              </button>

              <button
                type="button"
                role="menuitem"
                className="nt-add-menu-item"
                onClick={() => {
                  setAddMenuOpen(false);
                  filesInputRef.current?.click();
                }}
              >
                <span className="nt-add-menu-icon">
                  <MusicNoteIcon size={15} />
                </span>
                <span className="nt-add-menu-copy">
                  <span className="nt-add-menu-title">Add Audio Files</span>
                  <span className="nt-add-menu-sub">.mp3, .flac, .wav, .m4a</span>
                </span>
              </button>

              <button
                type="button"
                role="menuitem"
                className="nt-add-menu-item"
                onClick={() => {
                  setAddMenuOpen(false);
                  setOpenedTarget({ kind: "import" });
                }}
              >
                <span className="nt-add-menu-icon">
                  <LinkIcon size={15} />
                </span>
                <span className="nt-add-menu-copy">
                  <span className="nt-add-menu-title">Import from Link</span>
                  <span className="nt-add-menu-sub">Spotify or YouTube URL</span>
                </span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Folders Section */}
      <section className="nt-section">
        <div className="nt-section-head">
          <h3 className="nt-section-title">Folders</h3>
          <button
            type="button"
            className="nt-link-btn"
            onClick={onOpenSettings}
          >
            Settings
          </button>
        </div>

        {filteredFolders.length === 0 ? (
          <div className="fluent-card nt-empty-row">
            No music folders indexed yet.
          </div>
        ) : (
          <div className="nt-lib-folders-grid">
            {filteredFolders.map((folder, idx) => {
              const folderCover =
                folder.artworkUrl ||
                folder.trackIds
                  .map((id) => tracks.find((t) => t.id === id)?.artworkUrl)
                  .find(Boolean);
              return (
                <button
                  key={folder.id}
                  type="button"
                  className="nt-compact-card"
                  onClick={() => setOpenedTarget({ kind: "folder", id: folder.id })}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    onFolderContextMenu(e, folder);
                  }}
                >
                  <div
                    className={`nt-compact-art art-grid ${
                      idx === 0 || folder.isLocalScanned ? "is-accent" : ""
                    }`}
                  >
                    {folderCover ? (
                      <ArtworkCover
                        src={folderCover}
                        alt={folder.name}
                        glyph={folder.artGlyph}
                        glyphSize={17}
                      />
                    ) : (
                      <FolderIcon size={17} />
                    )}
                  </div>
                  <div className="nt-card-copy">
                    <div className="nt-card-title">{folder.name}</div>
                    <div className="nt-card-sub mono-sm">
                      {folder.path} · {folder.trackIds.length}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </section>

      {/* Playlists Section */}
      <section className="nt-section">
        <div className="nt-section-head">
          <h3 className="nt-section-title">Playlists</h3>
          <button
            type="button"
            className="nt-link-btn"
            onClick={onRequestCreatePlaylist}
          >
            + New Playlist
          </button>
        </div>

        {filteredPlaylists.length === 0 ? (
          <div className="fluent-card nt-empty-row">
            No playlists yet. Click + New Playlist to create one.
          </div>
        ) : (
          <div className="nt-grid-4">
            {filteredPlaylists.map((pl, idx) => {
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
                  onClick={() => setOpenedTarget({ kind: "playlist", id: pl.id })}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    onPlaylistContextMenu(e, pl, idx);
                  }}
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
                      glyphSize={17}
                    />
                  </div>
                  <div className="nt-card-copy">
                    <div className="nt-card-title">{pl.title}</div>
                    <div className="nt-card-sub mono-sm">
                      {pl.trackIds.length} songs
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </section>

      {/* Individual Songs Section */}
      <section className="nt-section">
        <div className="nt-section-head">
          <h3 className="nt-section-title">Individual Songs</h3>
          {filteredTracks.length > 6 && (
            <button
              type="button"
              className="nt-link-btn"
              onClick={() => setShowAllSongs((prev) => !prev)}
            >
              {showAllSongs
                ? "Show less"
                : `View all ${filteredTracks.length} songs`}
            </button>
          )}
        </div>

        <div className="fluent-card nt-list-card">
          {visibleTracks.length === 0 ? (
            <div className="nt-empty-row">
              {q ? `No tracks match “${searchQuery.trim()}”.` : "No songs indexed yet."}
            </div>
          ) : (
            visibleTracks.map((track, idx) => {
              const isCurrent = track.id === currentTrackId;
              const isLiked = likedTrackIds.includes(track.id);
              return (
                <div
                  key={`lib-song-${track.id}`}
                  role="button"
                  tabIndex={0}
                  className={`nt-track-row ${isCurrent ? "is-active" : ""}`}
                  onClick={() => onPlayTrack(track, filteredTracks)}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    onTrackContextMenu(e, track, {
                      index: idx,
                      collectionTracks: filteredTracks,
                    });
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      onPlayTrack(track, filteredTracks);
                    }
                  }}
                >
                  <div className="nt-track-row-left">
                    <span className="mono-sm nt-col-num nt-muted-label">
                      {String(idx + 1).padStart(2, "0")}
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
                        {track.artist} · {track.album}
                      </div>
                    </div>
                  </div>

                  <div className="nt-track-row-right">
                    <span className="mono-sm nt-muted-label">
                      {track.durationLabel}
                    </span>
                    <button
                      type="button"
                      aria-label={`Like ${track.title}`}
                      className={`nt-row-like-btn ${isLiked ? "is-liked" : ""}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        onToggleLike(track.id);
                      }}
                    >
                      <HeartIcon filled={isLiked} size={15} />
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
