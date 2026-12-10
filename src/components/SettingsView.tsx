import { useRef, useState } from "react";
import { APP_CONFIG } from "../config/appConfig";
import type {
  AppSettings,
  CornerStyle,
  OutputQuality,
  PlayerSettings,
  ThemePreference,
} from "../types";
import CustomSelect from "./CustomSelect";
import { CloseIcon, FolderIcon, RefreshIcon } from "./WinIcons";

type SettingsTabId =
  | "appearance"
  | "audio"
  | "storage"
  | "shortcuts"
  | "about";

interface SettingsViewProps {
  settings: AppSettings;
  playerSettings: PlayerSettings;
  defaultMusicDir: string;
  defaultMusicTrackCount: number;
  localTrackCount: number;
  isScanning: boolean;
  onUpdateSettings: (next: AppSettings) => Promise<void>;
  onUpdatePlayerSettings: (next: PlayerSettings) => void;
  onImportAudioFiles: (files: FileList) => void;
  onRescanFolders: () => void;
  onAddMusicFolderPath: (path: string) => void;
  onPickAndAddMusicFolder: () => void;
  onRemoveMusicFolder: (path: string) => void;
  onPickDownloadLocation: () => void;
  onResetDownloadLocation: () => void;
  onClearCache: () => void;
  onOpenEqualizer: () => void;
}

const SECTION_TABS: { id: SettingsTabId; label: string }[] = [
  { id: "appearance", label: "Appearance" },
  { id: "audio", label: "Audio & Playback" },
  { id: "storage", label: "Storage & Library" },
  { id: "shortcuts", label: "Shortcuts" },
  { id: "about", label: "About" },
];

const KEYBOARD_SHORTCUTS = [
  { keys: "Space", action: "Play / Pause active track" },
  { keys: "← / →", action: "Seek backward / forward 5 seconds" },
  { keys: "↑ / ↓", action: "Increase / decrease master volume" },
  { keys: "E", action: "Open 10-band Equalizer & Audio" },
  { keys: "L", action: "Toggle Full Screen Now Playing & Lyrics" },
  { keys: "Ctrl + K", action: "Focus global search bar" },
];

export default function SettingsView({
  settings,
  playerSettings,
  defaultMusicDir,
  defaultMusicTrackCount,
  localTrackCount,
  isScanning,
  onUpdateSettings,
  onUpdatePlayerSettings,
  onImportAudioFiles,
  onRescanFolders,
  onAddMusicFolderPath,
  onPickAndAddMusicFolder,
  onRemoveMusicFolder,
  onPickDownloadLocation,
  onResetDownloadLocation,
  onClearCache,
  onOpenEqualizer,
}: SettingsViewProps) {
  const [activeTab, setActiveTab] = useState<SettingsTabId>("appearance");
  const [manualFolderInput, setManualFolderInput] = useState("");
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleAddManual = () => {
    const clean = manualFolderInput.trim();
    if (!clean) return;
    onAddMusicFolderPath(clean);
    setManualFolderInput("");
  };

  return (
    <section className="shell-view nt-view">
      <header className="view-header settings-view-header">
        <div>
          <h2 className="view-title">Settings</h2>
          <p className="view-subtitle">
            Appearance, audio engine, local folders, storage, and shortcuts.
          </p>
        </div>

        <div
          className="settings-segmented"
          role="tablist"
          aria-label="Settings sections"
        >
          {SECTION_TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={activeTab === tab.id}
              className={`settings-seg-btn ${activeTab === tab.id ? "is-active" : ""}`}
              onClick={() => setActiveTab(tab.id)}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </header>

      <div className="fluent-card settings-list-card" role="tabpanel">
        {activeTab === "appearance" && (
          <>
            <div className="settings-row">
              <div className="settings-row-copy">
                <label
                  htmlFor="shell-settings-theme"
                  className="settings-row-title"
                >
                  Color Theme
                </label>
                <small className="settings-row-desc">
                  Switch between Light Neutral, Dark Charcoal, or System
                  appearance.
                </small>
              </div>
              <div className="settings-row-control">
                <CustomSelect<ThemePreference>
                  id="shell-settings-theme"
                  ariaLabel="Color Theme"
                  value={settings.theme}
                  options={[
                    { value: "light", label: "Light (Neutral)" },
                    { value: "dark", label: "Dark (Charcoal)" },
                    { value: "system", label: "System Default" },
                  ]}
                  onChange={(theme) =>
                    void onUpdateSettings({ ...settings, theme })
                  }
                  className="settings-row-select"
                />
              </div>
            </div>

            <div className="settings-row">
              <div className="settings-row-copy">
                <label
                  htmlFor="shell-settings-corners"
                  className="settings-row-title"
                >
                  Window Corner Style
                </label>
                <small className="settings-row-desc">
                  Choose Windows 11 rounded corners or Windows 10 sharp
                  surfaces.
                </small>
              </div>
              <div className="settings-row-control">
                <CustomSelect<CornerStyle>
                  id="shell-settings-corners"
                  ariaLabel="Window Corner Style"
                  value={settings.cornerStyle}
                  options={[
                    { value: "rounded", label: "Windows 11 Rounded" },
                    { value: "sharp", label: "Windows 10 Sharp" },
                  ]}
                  onChange={(cornerStyle) =>
                    void onUpdateSettings({ ...settings, cornerStyle })
                  }
                  className="settings-row-select"
                />
              </div>
            </div>

            <label className="settings-row settings-row-clickable">
              <div className="settings-row-copy">
                <span className="settings-row-title">
                  Collapse Sidebar by Default
                </span>
                <small className="settings-row-desc">
                  Start NorthTracks in compact 64px icon-only rail mode.
                </small>
              </div>
              <div className="settings-row-control">
                <input
                  type="checkbox"
                  className="fluent-switch"
                  checked={playerSettings.sidebarDefaultCollapsed}
                  onChange={(e) =>
                    onUpdatePlayerSettings({
                      ...playerSettings,
                      sidebarDefaultCollapsed: e.target.checked,
                    })
                  }
                />
              </div>
            </label>

            <label className="settings-row settings-row-clickable">
              <div className="settings-row-copy">
                <span className="settings-row-title">
                  Always Keep Window on Top
                </span>
                <small className="settings-row-desc">
                  Pin {APP_CONFIG.brandName} above other desktop applications.
                </small>
              </div>
              <div className="settings-row-control">
                <input
                  type="checkbox"
                  className="fluent-switch"
                  checked={settings.alwaysOnTop}
                  onChange={(e) =>
                    void onUpdateSettings({
                      ...settings,
                      alwaysOnTop: e.target.checked,
                    })
                  }
                />
              </div>
            </label>
          </>
        )}

        {activeTab === "audio" && (
          <>
            <div className="settings-row">
              <div className="settings-row-copy">
                <label
                  htmlFor="nt-settings-quality"
                  className="settings-row-title"
                >
                  Output Quality
                </label>
                <small className="settings-row-desc">
                  Preferred streaming and local decode fidelity.
                </small>
              </div>
              <div className="settings-row-control">
                <CustomSelect<OutputQuality>
                  id="nt-settings-quality"
                  ariaLabel="Output Quality"
                  value={playerSettings.outputQuality}
                  options={[
                    { value: "lossless", label: "Lossless FLAC / AAC 320" },
                    { value: "high", label: "High (AAC 320 kbps)" },
                    { value: "balanced", label: "Balanced (AAC 160 kbps)" },
                  ]}
                  onChange={(outputQuality) =>
                    onUpdatePlayerSettings({
                      ...playerSettings,
                      outputQuality,
                    })
                  }
                  className="settings-row-select"
                />
              </div>
            </div>

            <div className="settings-row">
              <div className="settings-row-copy">
                <label
                  htmlFor="nt-settings-crossfade"
                  className="settings-row-title"
                >
                  Crossfade Duration
                </label>
                <small className="settings-row-desc">
                  Overlap duration when transitioning between songs.
                </small>
              </div>
              <div className="settings-row-control">
                <CustomSelect<string>
                  id="nt-settings-crossfade"
                  ariaLabel="Crossfade Duration"
                  value={String(playerSettings.crossfadeDuration)}
                  options={[
                    { value: "0", label: "Off (0 seconds)" },
                    { value: "3", label: "3 seconds" },
                    { value: "5", label: "5 seconds" },
                    { value: "8", label: "8 seconds" },
                    { value: "12", label: "12 seconds" },
                  ]}
                  onChange={(val) => {
                    const sec = Number(val);
                    onUpdatePlayerSettings({
                      ...playerSettings,
                      crossfadeDuration: sec,
                      crossfadeEnabled: sec > 0,
                    });
                  }}
                  className="settings-row-select"
                />
              </div>
            </div>

            <label className="settings-row settings-row-clickable">
              <div className="settings-row-copy">
                <span className="settings-row-title">Gapless Playback</span>
                <small className="settings-row-desc">
                  Eliminate silence gaps between consecutive album tracks.
                </small>
              </div>
              <div className="settings-row-control">
                <input
                  type="checkbox"
                  className="fluent-switch"
                  checked={playerSettings.gaplessEnabled}
                  onChange={(e) =>
                    onUpdatePlayerSettings({
                      ...playerSettings,
                      gaplessEnabled: e.target.checked,
                    })
                  }
                />
              </div>
            </label>

            <label className="settings-row settings-row-clickable">
              <div className="settings-row-copy">
                <span className="settings-row-title">ReplayGain</span>
                <small className="settings-row-desc">
                  Normalize perceived loudness across albums and singles.
                </small>
              </div>
              <div className="settings-row-control">
                <input
                  type="checkbox"
                  className="fluent-switch"
                  checked={playerSettings.replayGainEnabled}
                  onChange={(e) =>
                    onUpdatePlayerSettings({
                      ...playerSettings,
                      replayGainEnabled: e.target.checked,
                    })
                  }
                />
              </div>
            </label>

            <label className="settings-row settings-row-clickable">
              <div className="settings-row-copy">
                <span className="settings-row-title">
                  Hardware Acceleration
                </span>
                <small className="settings-row-desc">
                  Use low-latency Web Audio hardware mixing pipeline.
                </small>
              </div>
              <div className="settings-row-control">
                <input
                  type="checkbox"
                  className="fluent-switch"
                  checked={playerSettings.hardwareAcceleration}
                  onChange={(e) =>
                    onUpdatePlayerSettings({
                      ...playerSettings,
                      hardwareAcceleration: e.target.checked,
                    })
                  }
                />
              </div>
            </label>

            <div className="settings-row">
              <div className="settings-row-copy">
                <span className="settings-row-title">10-Band Equalizer</span>
                <small className="settings-row-desc">
                  Fine-tune 32 Hz – 16 kHz BiquadFilterNode frequency bands.
                </small>
              </div>
              <div className="settings-row-control">
                <button
                  type="button"
                  className="nt-pill-secondary"
                  onClick={onOpenEqualizer}
                >
                  Open Equalizer
                </button>
              </div>
            </div>
          </>
        )}

        {activeTab === "storage" && (
          <>
            {/* Default OS User Music Directory */}
            <label className="settings-row settings-row-clickable">
              <div className="settings-row-copy">
                <span className="settings-row-title">
                  Default OS Music Folder
                </span>
                <small className="settings-row-desc">
                  Always index{" "}
                  <span className="mono-sm">
                    {defaultMusicDir || "OS Music Directory"}
                  </span>{" "}
                  ({defaultMusicTrackCount} tracks found)
                </small>
              </div>
              <div className="settings-row-control">
                <input
                  type="checkbox"
                  className="fluent-switch"
                  checked={playerSettings.includeDefaultMusicFolder}
                  onChange={(e) =>
                    onUpdatePlayerSettings({
                      ...playerSettings,
                      includeDefaultMusicFolder: e.target.checked,
                    })
                  }
                />
              </div>
            </label>

            {/* Custom Music Library Folders */}
            <div className="settings-row settings-row-stack">
              <div className="settings-row-top-bar">
                <div className="settings-row-copy">
                  <span className="settings-row-title">
                    Additional Music Locations
                  </span>
                  <small className="settings-row-desc">
                    Folders added here are scanned recursively and grouped as
                    folder playlists ({localTrackCount} local tracks indexed).
                  </small>
                </div>
                <div className="settings-row-control">
                  <button
                    type="button"
                    className="nt-pill-secondary nt-icon-pill"
                    onClick={onPickAndAddMusicFolder}
                  >
                    <FolderIcon size={14} />
                    <span>Browse...</span>
                  </button>
                  <button
                    type="button"
                    className="nt-pill-secondary nt-icon-pill"
                    disabled={isScanning}
                    onClick={onRescanFolders}
                  >
                    <RefreshIcon size={14} />
                    <span>{isScanning ? "Scanning..." : "Rescan All"}</span>
                  </button>
                </div>
              </div>

              <div className="nt-settings-folder-list">
                {playerSettings.musicFolders.length === 0 ? (
                  <div className="nt-settings-folder-empty">
                    Only indexing the default OS Music folder. Click Browse... or
                    enter a folder path below to add another location.
                  </div>
                ) : (
                  playerSettings.musicFolders.map((folder) => (
                    <div key={folder.path} className="nt-settings-folder-row">
                      <div className="nt-settings-folder-path">
                        <FolderIcon size={14} />
                        <span className="mono-sm">{folder.path}</span>
                      </div>
                      <div className="nt-settings-folder-actions">
                        <span className="pill-badge">
                          {folder.trackCount} tracks
                        </span>
                        <button
                          type="button"
                          className="nt-remove-btn"
                          title={`Remove ${folder.path}`}
                          aria-label={`Remove ${folder.path}`}
                          onClick={() => onRemoveMusicFolder(folder.path)}
                        >
                          <CloseIcon className="win-icon-sm" />
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>

              <div className="nt-settings-folder-add-row">
                <input
                  type="text"
                  className="nt-text-input"
                  placeholder="Enter custom music folder path (e.g. D:\Audio\FLAC)..."
                  value={manualFolderInput}
                  onChange={(e) => setManualFolderInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") handleAddManual();
                  }}
                />
                <button
                  type="button"
                  className="nt-pill-secondary"
                  disabled={!manualFolderInput.trim()}
                  onClick={handleAddManual}
                >
                  Add Path
                </button>
              </div>
            </div>

            {/* Download Location (categorized music destination) */}
            <div className="settings-row settings-row-stack">
              <div className="settings-row-top-bar">
                <div className="settings-row-copy">
                  <span className="settings-row-title">
                    Music Download Location
                  </span>
                  <small className="settings-row-desc">
                    Downloads from Search &amp; Spotify/YouTube links save in
                    categorized subfolders (<span className="mono-sm">Artist\Album</span>{" "}
                    or <span className="mono-sm">Playlists\Name</span>) inside:
                  </small>
                </div>
                <div className="settings-row-control">
                  <button
                    type="button"
                    className="nt-pill-secondary nt-icon-pill"
                    onClick={onPickDownloadLocation}
                  >
                    <FolderIcon size={14} />
                    <span>Change Folder...</span>
                  </button>
                  {defaultMusicDir &&
                    playerSettings.downloadLocation !== defaultMusicDir && (
                      <button
                        type="button"
                        className="nt-pill-secondary"
                        onClick={onResetDownloadLocation}
                      >
                        Use Music Folder
                      </button>
                    )}
                </div>
              </div>
              <div className="nt-settings-path-box mono-sm">
                {playerSettings.downloadLocation || defaultMusicDir}
              </div>
            </div>

            {/* Quick File Import */}
            <div className="settings-row">
              <div className="settings-row-copy">
                <span className="settings-row-title">
                  Import Audio Files into Session
                </span>
                <small className="settings-row-desc">
                  Load individual MP3, M4A, FLAC, WAV, or OGG files immediately.
                </small>
              </div>
              <div className="settings-row-control">
                <input
                  ref={fileInputRef}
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
                <button
                  type="button"
                  className="primary-btn compact-btn"
                  onClick={() => fileInputRef.current?.click()}
                >
                  Import Audio Files
                </button>
              </div>
            </div>

            <label className="settings-row settings-row-clickable">
              <div className="settings-row-copy">
                <span className="settings-row-title">Wi-Fi Only Downloads</span>
                <small className="settings-row-desc">
                  Pause offline sync when connected on metered networks.
                </small>
              </div>
              <div className="settings-row-control">
                <input
                  type="checkbox"
                  className="fluent-switch"
                  checked={playerSettings.wifiOnlyDownloads}
                  onChange={(e) =>
                    onUpdatePlayerSettings({
                      ...playerSettings,
                      wifiOnlyDownloads: e.target.checked,
                    })
                  }
                />
              </div>
            </label>

            <div className="settings-row">
              <div className="settings-row-copy">
                <span className="settings-row-title">Offline Audio Cache</span>
                <small className="settings-row-desc">
                  Currently using {playerSettings.cacheSizeMb} MB of local disk
                  cache.
                </small>
              </div>
              <div className="settings-row-control">
                <button
                  type="button"
                  className="nt-pill-secondary"
                  disabled={playerSettings.cacheSizeMb === 0}
                  onClick={onClearCache}
                >
                  Clear Cache
                </button>
              </div>
            </div>
          </>
        )}

        {activeTab === "shortcuts" && (
          <>
            {KEYBOARD_SHORTCUTS.map((sc) => (
              <div key={sc.keys} className="settings-row">
                <div className="settings-row-copy">
                  <span className="settings-row-title">{sc.action}</span>
                </div>
                <div className="settings-row-control">
                  <span className="mono-chip">{sc.keys}</span>
                </div>
              </div>
            ))}
          </>
        )}

        {activeTab === "about" && (
          <>
            <div className="settings-row">
              <div className="settings-row-copy">
                <span className="settings-row-title">Application Name</span>
                <small className="settings-row-desc">
                  {APP_CONFIG.tagline}
                </small>
              </div>
              <div className="settings-row-control">
                <span className="mono-chip">{APP_CONFIG.brandName}</span>
              </div>
            </div>

            <div className="settings-row">
              <div className="settings-row-copy">
                <span className="settings-row-title">Version</span>
                <small className="settings-row-desc">
                  Built on Tauri 2 + React + TypeScript + Web Audio API.
                </small>
              </div>
              <div className="settings-row-control">
                <span className="mono-chip">v{APP_CONFIG.version}</span>
              </div>
            </div>

            <div className="settings-row">
              <div className="settings-row-copy">
                <span className="settings-row-title">Audio Engine</span>
                <small className="settings-row-desc">
                  10-band BiquadFilterNode EQ, DynamicsCompressor ReplayGain,
                  and 320 kbps streaming &amp; offline downloads.
                </small>
              </div>
              <div className="settings-row-control">
                <span className="pill-badge pill-accent">Web Audio Active</span>
              </div>
            </div>
          </>
        )}
      </div>
    </section>
  );
}
