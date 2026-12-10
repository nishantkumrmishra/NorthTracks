import { formatSeconds } from "../../data/musicCatalog";
import type { AudioOutputDevice, MainNavView, SleepTimerMode } from "../../types";
import { CheckIcon, EqualizerKnobsIcon, SleepTimerStopwatchIcon } from "../WinIcons";

interface OptionsViewProps {
  sleepTimerMode: SleepTimerMode;
  sleepSecondsLeft: number | null;
  outputDevices: AudioOutputDevice[];
  selectedOutputId: string;
  onSetSleepTimer: (mode: SleepTimerMode) => void;
  onSelectOutputDevice: (deviceId: string) => void;
  onNavigate: (view: MainNavView) => void;
}

const SLEEP_PRESETS: { mode: SleepTimerMode; label: string; sub: string }[] = [
  { mode: "15m", label: "15 min", sub: "Short nap" },
  { mode: "30m", label: "30 min", sub: "Half hour" },
  { mode: "45m", label: "45 min", sub: "Deep wind-down" },
  { mode: "1h", label: "1 hour", sub: "Full session" },
  { mode: "end_of_track", label: "End of track", sub: "Stop after current" },
  { mode: "off", label: "Off", sub: "Continuous playback" },
];

export default function OptionsView({
  sleepTimerMode,
  sleepSecondsLeft,
  outputDevices,
  selectedOutputId,
  onSetSleepTimer,
  onSelectOutputDevice,
  onNavigate,
}: OptionsViewProps) {
  const statusLabel =
    sleepTimerMode === "off"
      ? "Timer Off"
      : sleepTimerMode === "end_of_track"
        ? "Stops at track end"
        : sleepSecondsLeft !== null
          ? `${formatSeconds(sleepSecondsLeft)} remaining`
          : sleepTimerMode;

  return (
    <section className="shell-view nt-view">
      <header className="nt-view-header">
        <div>
          <h2 className="view-title">Sleep Timer &amp; Output</h2>
          <p className="view-subtitle">
            Schedule gentle fade-out auto-pause and choose your active audio
            device.
          </p>
        </div>

        <button
          type="button"
          className="nt-pill-secondary"
          onClick={() => onNavigate("equalizer")}
        >
          <EqualizerKnobsIcon />
          <span>Open Equalizer</span>
        </button>
      </header>

      <div className="nt-options-grid">
        {/* Sleep Timer Card */}
        <section className="fluent-card nt-options-card">
          <div className="nt-options-card-head">
            <div className="nt-options-title-wrap">
              <span className="nt-options-icon-box">
                <SleepTimerStopwatchIcon />
              </span>
              <div>
                <h3 className="card-title">Sleep Timer</h3>
                <p className="card-desc">
                  Gently fades volume over the final 5 seconds before pausing.
                </p>
              </div>
            </div>

            <span
              className={`pill-badge ${
                sleepTimerMode !== "off" ? "pill-accent" : "mono-chip"
              }`}
            >
              {statusLabel}
            </span>
          </div>

          <div className="nt-sleep-preset-grid">
            {SLEEP_PRESETS.map((preset) => {
              const active = sleepTimerMode === preset.mode;
              return (
                <button
                  key={preset.mode}
                  type="button"
                  aria-pressed={active}
                  className={`nt-sleep-tile ${active ? "is-active" : ""}`}
                  onClick={() => onSetSleepTimer(preset.mode)}
                >
                  <span className="nt-sleep-label">{preset.label}</span>
                  <span className="nt-sleep-sub">{preset.sub}</span>
                </button>
              );
            })}
          </div>
        </section>

        {/* Audio Output Device Selector */}
        <section className="fluent-card nt-options-card">
          <div className="nt-options-card-head">
            <div>
              <h3 className="card-title">Audio Output Device</h3>
              <p className="card-desc">
                Select playback route for NorthTracks audio engine.
              </p>
            </div>
            <span className="mono-sm nt-muted-label">
              {outputDevices.length} devices
            </span>
          </div>

          <div className="nt-device-list">
            {outputDevices.map((dev) => {
              const selected = dev.id === selectedOutputId;
              return (
                <button
                  key={dev.id}
                  type="button"
                  aria-pressed={selected}
                  className={`nt-device-row ${selected ? "is-selected" : ""}`}
                  onClick={() => onSelectOutputDevice(dev.id)}
                >
                  <div className="nt-card-copy">
                    <div className="nt-card-title">{dev.name}</div>
                    <div className="nt-card-sub">{dev.detail}</div>
                  </div>
                  <div className="nt-device-right">
                    {selected ? (
                      <span className="pill-badge pill-accent">
                        <CheckIcon className="win-icon-sm" />
                        <span>Active</span>
                      </span>
                    ) : (
                      <span className="mono-sm nt-muted-label">Switch</span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      </div>
    </section>
  );
}
