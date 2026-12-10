import { useCallback, useRef } from "react";
import { EQ_BAND_LABELS, EQ_PRESETS } from "../../data/musicCatalog";
import type { EqPresetId } from "../../types";

interface EqualizerViewProps {
  eqEnabled: boolean;
  eqPreset: EqPresetId;
  eqBands: number[];
  crossfadeEnabled: boolean;
  crossfadeDuration: number;
  gaplessEnabled: boolean;
  replayGainEnabled: boolean;
  onToggleEq: (enabled: boolean) => void;
  onSelectPreset: (preset: Exclude<EqPresetId, "custom">) => void;
  onChangeBand: (index: number, gainDb: number) => void;
  onResetEq: () => void;
  onToggleCrossfade: (enabled: boolean) => void;
  onToggleGapless: (enabled: boolean) => void;
  onToggleReplayGain: (enabled: boolean) => void;
}

const PRESET_ORDER: Exclude<EqPresetId, "custom">[] = [
  "flat",
  "studio_warm",
  "bass_boost",
  "vocal_clarity",
  "late_night",
];

function formatDb(db: number): string {
  if (db > 0) return `+${db}`;
  return String(db);
}

export default function EqualizerView({
  eqEnabled,
  eqPreset,
  eqBands,
  crossfadeEnabled,
  crossfadeDuration,
  gaplessEnabled,
  replayGainEnabled,
  onToggleEq,
  onSelectPreset,
  onChangeBand,
  onResetEq,
  onToggleCrossfade,
  onToggleGapless,
  onToggleReplayGain,
}: EqualizerViewProps) {
  const draggingBandRef = useRef<number | null>(null);

  const updateFromPointer = useCallback(
    (bandIndex: number, clientY: number, rect: DOMRect) => {
      const ratio = 1 - Math.max(0, Math.min(1, (clientY - rect.top) / rect.height));
      const db = Math.round(ratio * 24 - 12);
      onChangeBand(bandIndex, Math.max(-12, Math.min(12, db)));
    },
    [onChangeBand],
  );

  return (
    <section className="shell-view nt-view">
      <header className="nt-view-header">
        <div>
          <h2 className="view-title">Equalizer &amp; Audio</h2>
          <p className="view-subtitle">
            10-band parametric BiquadFilterNode curve applied live to playback.
          </p>
        </div>

        <label className="nt-eq-master-toggle">
          <span className="mono-sm">
            {eqEnabled ? "EQ Enabled" : "EQ Bypassed"}
          </span>
          <input
            type="checkbox"
            className="fluent-switch"
            aria-label="Enable Equalizer"
            checked={eqEnabled}
            onChange={(e) => onToggleEq(e.target.checked)}
          />
        </label>
      </header>

      {/* Preset Pills */}
      <div className="nt-eq-preset-row">
        <div className="nt-chip-row">
          {PRESET_ORDER.map((id) => (
            <button
              key={id}
              type="button"
              className={`nt-chip ${eqPreset === id ? "is-active" : ""}`}
              onClick={() => onSelectPreset(id)}
            >
              {EQ_PRESETS[id].label}
            </button>
          ))}
          {eqPreset === "custom" && (
            <span className="pill-badge pill-accent">Custom Curve</span>
          )}
        </div>
        <button
          type="button"
          className="nt-pill-secondary"
          onClick={onResetEq}
        >
          Reset
        </button>
      </div>

      {/* 10-Band Vertical Faders over Grid Canvas */}
      <div className={`fluent-card nt-eq-canvas art-grid ${eqEnabled ? "" : "is-bypassed"}`}>
        <div className="nt-eq-scale-marks mono-sm">
          <span>+12 dB</span>
          <span>0 dB</span>
          <span>−12 dB</span>
        </div>

        <div className="nt-eq-bands">
          {EQ_BAND_LABELS.map((freqLabel, idx) => {
            const db = eqBands[idx] ?? 0;
            const pct = ((db + 12) / 24) * 100;
            return (
              <div key={freqLabel} className="nt-eq-band-col">
                <span
                  className={`mono-sm nt-eq-db ${
                    db !== 0 && eqEnabled ? "nt-accent-label" : "nt-muted-label"
                  }`}
                >
                  {formatDb(db)}
                </span>

                <div
                  className="nt-eq-fader-track"
                  role="slider"
                  tabIndex={0}
                  aria-label={`${freqLabel} Hz gain`}
                  aria-valuemin={-12}
                  aria-valuemax={12}
                  aria-valuenow={db}
                  onPointerDown={(e) => {
                    draggingBandRef.current = idx;
                    e.currentTarget.setPointerCapture(e.pointerId);
                    updateFromPointer(
                      idx,
                      e.clientY,
                      e.currentTarget.getBoundingClientRect(),
                    );
                  }}
                  onPointerMove={(e) => {
                    if (draggingBandRef.current !== idx) return;
                    updateFromPointer(
                      idx,
                      e.clientY,
                      e.currentTarget.getBoundingClientRect(),
                    );
                  }}
                  onPointerUp={(e) => {
                    if (draggingBandRef.current === idx) {
                      draggingBandRef.current = null;
                      e.currentTarget.releasePointerCapture(e.pointerId);
                    }
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "ArrowUp") {
                      e.preventDefault();
                      onChangeBand(idx, Math.min(12, db + 1));
                    } else if (e.key === "ArrowDown") {
                      e.preventDefault();
                      onChangeBand(idx, Math.max(-12, db - 1));
                    }
                  }}
                >
                  <div className="nt-eq-zero-line" />
                  <div
                    className="nt-eq-fader-fill"
                    style={{
                      bottom: db >= 0 ? "50%" : `${pct}%`,
                      height: `${Math.abs(db) / 24 * 100}%`,
                    }}
                  />
                  <div
                    className="nt-eq-fader-thumb"
                    style={{ bottom: `calc(${pct}% - 7px)` }}
                  />
                </div>

                <span className="mono-sm nt-muted-label">{freqLabel}</span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Bottom Playback Engine Toggles */}
      <div className="nt-eq-engine-grid">
        <label className="fluent-card nt-engine-card settings-row-clickable">
          <div className="settings-row-copy">
            <span className="settings-row-title">Crossfade</span>
            <small className="settings-row-desc">
              {crossfadeEnabled
                ? `Smooth ${crossfadeDuration}s transition`
                : "Instant track transition"}
            </small>
          </div>
          <input
            type="checkbox"
            className="fluent-switch"
            checked={crossfadeEnabled}
            onChange={(e) => onToggleCrossfade(e.target.checked)}
          />
        </label>

        <label className="fluent-card nt-engine-card settings-row-clickable">
          <div className="settings-row-copy">
            <span className="settings-row-title">Gapless</span>
            <small className="settings-row-desc">
              Seamless album playback without silence
            </small>
          </div>
          <input
            type="checkbox"
            className="fluent-switch"
            checked={gaplessEnabled}
            onChange={(e) => onToggleGapless(e.target.checked)}
          />
        </label>

        <label className="fluent-card nt-engine-card settings-row-clickable">
          <div className="settings-row-copy">
            <span className="settings-row-title">ReplayGain</span>
            <small className="settings-row-desc">
              Normalize loudness across tracks
            </small>
          </div>
          <input
            type="checkbox"
            className="fluent-switch"
            checked={replayGainEnabled}
            onChange={(e) => onToggleReplayGain(e.target.checked)}
          />
        </label>
      </div>
    </section>
  );
}
