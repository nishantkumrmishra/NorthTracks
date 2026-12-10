import { EQ_FREQUENCIES } from "../data/musicCatalog";
import type { SynthProfile, Track } from "../types";

/**
 * NorthTracks Web Audio Engine
 * - 10-band parametric BiquadFilterNode Equalizer (32 Hz – 16 kHz)
 * - ReplayGain / Dynamics normalization stage
 * - Master volume + crossfade/sleep-timer fade gain stage
 * - Supports both local audio files (MediaElementAudioSourceNode) and
 *   built-in polyphonic ambient synth playback so every track plays real audio.
 */
class NorthTracksAudioEngine {
  private ctx: AudioContext | null = null;
  private inputGain: GainNode | null = null;
  private filters: BiquadFilterNode[] = [];
  private compressor: DynamicsCompressorNode | null = null;
  private replayGainNode: GainNode | null = null;
  private fadeGain: GainNode | null = null;
  private analyser: AnalyserNode | null = null;
  private freqData: Uint8Array<ArrayBuffer> | null = null;
  private masterGain: GainNode | null = null;

  // Local HTMLAudioElement playback
  private audioEl: HTMLAudioElement | null = null;
  private mediaSource: MediaElementAudioSourceNode | null = null;

  // Built-in ambient synth playback
  private synthGain: GainNode | null = null;
  private synthTimer: number | null = null;
  private synthOscillators: OscillatorNode[] = [];
  private currentSynth: SynthProfile | null = null;
  private stepIndex = 0;

  // Config state
  private eqEnabled = true;
  private eqBands: number[] = [4, 3, 2, 0, -1, 0, 2, 3, 2, 1];
  private replayGain = false;
  private volume = 0.75;
  private muted = false;
  private fadeMultiplier = 1;
  private isPlaying = false;
  private usingLocalFile = false;

  private ensureContext(): AudioContext | null {
    if (typeof window === "undefined") return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) return null;

      this.ctx = new AudioCtx();
      this.inputGain = this.ctx.createGain();
      this.inputGain.gain.value = 1;

      // 10-band EQ chain
      this.filters = EQ_FREQUENCIES.map((freq, idx) => {
        const filter = this.ctx!.createBiquadFilter();
        if (idx === 0) {
          filter.type = "lowshelf";
        } else if (idx === EQ_FREQUENCIES.length - 1) {
          filter.type = "highshelf";
        } else {
          filter.type = "peaking";
          filter.Q.value = 1.4;
        }
        filter.frequency.value = freq;
        filter.gain.value = this.eqEnabled ? (this.eqBands[idx] ?? 0) : 0;
        return filter;
      });

      this.compressor = this.ctx.createDynamicsCompressor();
      this.compressor.threshold.value = -18;
      this.compressor.knee.value = 18;
      this.compressor.ratio.value = 3;
      this.compressor.attack.value = 0.01;
      this.compressor.release.value = 0.25;

      this.replayGainNode = this.ctx.createGain();
      this.replayGainNode.gain.value = this.replayGain ? 0.88 : 1.0;

      this.fadeGain = this.ctx.createGain();
      this.fadeGain.gain.value = this.fadeMultiplier;

      this.analyser = this.ctx.createAnalyser();
      this.analyser.fftSize = 64;
      this.analyser.smoothingTimeConstant = 0.72;
      this.freqData = new Uint8Array(
        new ArrayBuffer(this.analyser.frequencyBinCount),
      );

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : this.volume;

      // Connect graph
      let prev: AudioNode = this.inputGain;
      for (const f of this.filters) {
        prev.connect(f);
        prev = f;
      }
      prev.connect(this.compressor);
      this.compressor.connect(this.replayGainNode);
      this.replayGainNode.connect(this.fadeGain);
      this.fadeGain.connect(this.analyser);
      this.analyser.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);

      // Synth sub-bus
      this.synthGain = this.ctx.createGain();
      this.synthGain.gain.value = 0.22;
      this.synthGain.connect(this.inputGain);
    }

    if (this.ctx.state === "suspended") {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  private stopSynthNodes() {
    if (this.synthTimer !== null) {
      window.clearInterval(this.synthTimer);
      this.synthTimer = null;
    }
    for (const osc of this.synthOscillators) {
      try {
        osc.stop();
        osc.disconnect();
      } catch {
        // ignore stopped oscillators
      }
    }
    this.synthOscillators = [];
  }

  private triggerSynthStep(profile: SynthProfile) {
    const ctx = this.ctx;
    const bus = this.synthGain;
    if (!ctx || !bus || !this.isPlaying || this.usingLocalFile) return;

    const now = ctx.currentTime;
    const stepMs = (60 / profile.tempoBpm) * 1000 * 2; // half-note pulse
    const durSec = Math.min(3.5, (stepMs / 1000) * 1.15);

    // Cycle chord tones gently
    const offset =
      profile.chordOffsets[this.stepIndex % profile.chordOffsets.length] ?? 0;
    const bassFreq = profile.rootHz * 0.5;
    const noteFreq = profile.rootHz * Math.pow(2, offset / 12);
    this.stepIndex += 1;

    const voiceFilter = ctx.createBiquadFilter();
    voiceFilter.type = "lowpass";
    voiceFilter.frequency.setValueAtTime(profile.filterHz, now);
    voiceFilter.Q.value = 0.7;

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(0.28, now + 0.14);
    env.gain.exponentialRampToValueAtTime(0.001, now + durSec);

    voiceFilter.connect(env);
    env.connect(bus);

    const oscMain = ctx.createOscillator();
    oscMain.type = profile.wave;
    oscMain.frequency.setValueAtTime(noteFreq, now);
    oscMain.connect(voiceFilter);
    oscMain.start(now);
    oscMain.stop(now + durSec + 0.05);

    const oscBass = ctx.createOscillator();
    oscBass.type = "sine";
    oscBass.frequency.setValueAtTime(bassFreq, now);
    const bassEnv = ctx.createGain();
    bassEnv.gain.setValueAtTime(0.0001, now);
    bassEnv.gain.linearRampToValueAtTime(0.2, now + 0.08);
    bassEnv.gain.exponentialRampToValueAtTime(0.001, now + durSec);
    oscBass.connect(bassEnv);
    bassEnv.connect(bus);
    oscBass.start(now);
    oscBass.stop(now + durSec + 0.05);

    this.synthOscillators.push(oscMain, oscBass);
    if (this.synthOscillators.length > 16) {
      this.synthOscillators = this.synthOscillators.slice(-8);
    }
  }

  private startSynth(profile: SynthProfile) {
    this.stopSynthNodes();
    this.currentSynth = profile;
    const ctx = this.ensureContext();
    if (!ctx) return;

    this.triggerSynthStep(profile);
    const intervalMs = Math.max(450, Math.round((60 / profile.tempoBpm) * 1000 * 2));
    this.synthTimer = window.setInterval(() => {
      if (this.currentSynth && this.isPlaying && !this.usingLocalFile) {
        this.triggerSynthStep(this.currentSynth);
      }
    }, intervalMs);
  }

  public loadAndPlay(track: Track, shouldPlay: boolean, seekSec = 0) {
    this.isPlaying = shouldPlay;
    this.stopSynthNodes();

    if (track.localUrl) {
      this.usingLocalFile = true;
      const ctx = this.ensureContext();
      if (!this.audioEl) {
        this.audioEl = new Audio();
        this.audioEl.crossOrigin = "anonymous";
        if (ctx && this.inputGain) {
          this.mediaSource = ctx.createMediaElementSource(this.audioEl);
          this.mediaSource.connect(this.inputGain);
        }
      }
      if (this.audioEl.src !== track.localUrl) {
        this.audioEl.src = track.localUrl;
      }
      this.audioEl.currentTime = seekSec;
      if (shouldPlay) {
        void this.audioEl.play().catch(() => {});
      } else {
        this.audioEl.pause();
      }
      return;
    }

    this.usingLocalFile = false;
    if (this.audioEl) {
      this.audioEl.pause();
    }
    this.currentSynth = track.synth;
    if (shouldPlay) {
      this.startSynth(track.synth);
    }
  }

  public setPlaying(playing: boolean, track: Track) {
    this.isPlaying = playing;
    if (track.localUrl && this.audioEl) {
      this.ensureContext();
      if (playing) {
        void this.audioEl.play().catch(() => {});
      } else {
        this.audioEl.pause();
      }
      return;
    }

    if (playing) {
      this.startSynth(track.synth);
    } else {
      this.stopSynthNodes();
    }
  }

  public releaseAudioSource() {
    this.isPlaying = false;
    this.usingLocalFile = false;
    this.stopSynthNodes();
    if (this.audioEl) {
      this.audioEl.pause();
      this.audioEl.removeAttribute("src");
      this.audioEl.load();
    }
  }

  public seek(sec: number) {
    if (this.usingLocalFile && this.audioEl) {
      this.audioEl.currentTime = Math.max(0, sec);
    }
  }

  public getCurrentPlaybackTime(): number | null {
    if (this.usingLocalFile && this.audioEl && this.audioEl.readyState >= 1) {
      const t = this.audioEl.currentTime;
      return Number.isFinite(t) ? t : null;
    }
    return null;
  }

  public isPlaybackEnded(): boolean {
    return Boolean(this.usingLocalFile && this.audioEl && this.audioEl.ended);
  }

  public setVolume(vol: number) {
    this.volume = Math.max(0, Math.min(1, vol));
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(
        this.muted ? 0 : this.volume,
        this.ctx.currentTime,
        0.02,
      );
    }
  }

  public setMuted(muted: boolean) {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(
        this.muted ? 0 : this.volume,
        this.ctx.currentTime,
        0.02,
      );
    }
  }

  public setEq(enabled: boolean, bands: number[]) {
    this.eqEnabled = enabled;
    this.eqBands = [...bands];
    if (!this.ctx) return;
    this.filters.forEach((filter, idx) => {
      const targetDb = enabled ? (bands[idx] ?? 0) : 0;
      filter.gain.setTargetAtTime(targetDb, this.ctx!.currentTime, 0.02);
    });
  }

  public setReplayGain(enabled: boolean) {
    this.replayGain = enabled;
    if (this.replayGainNode && this.ctx) {
      this.replayGainNode.gain.setTargetAtTime(
        enabled ? 0.88 : 1.0,
        this.ctx.currentTime,
        0.03,
      );
    }
  }

  public getVisualizerLevels(): [number, number, number, number] {
    if (!this.isPlaying || !this.analyser || !this.freqData) {
      return [0, 0, 0, 0];
    }
    this.analyser.getByteFrequencyData(this.freqData);
    const data = this.freqData;
    const len = data.length;
    if (len < 12) return [0, 0, 0, 0];

    const avgRange = (start: number, end: number) => {
      let sum = 0;
      const hi = Math.min(len, end);
      const count = Math.max(1, hi - start);
      for (let i = start; i < hi; i += 1) {
        sum += data[i];
      }
      return Math.min(1, sum / (count * 215));
    };

    const low = avgRange(1, 5);
    const mid = avgRange(5, 12);
    const high = avgRange(12, 24);
    const energy = Math.min(1, low * 0.5 + mid * 0.35 + high * 0.15);
    return [low, mid, high, energy];
  }

  public setFadeMultiplier(mult: number) {
    this.fadeMultiplier = Math.max(0, Math.min(1, mult));
    if (this.fadeGain && this.ctx) {
      this.fadeGain.gain.setTargetAtTime(
        this.fadeMultiplier,
        this.ctx.currentTime,
        0.05,
      );
    }
  }

  public triggerCrossfade(durationSec: number) {
    if (!this.fadeGain || !this.ctx || durationSec <= 0) return;
    const now = this.ctx.currentTime;
    this.fadeGain.gain.cancelScheduledValues(now);
    this.fadeGain.gain.setValueAtTime(0.15, now);
    this.fadeGain.gain.linearRampToValueAtTime(
      this.fadeMultiplier,
      now + Math.min(2.0, durationSec * 0.4),
    );
  }
}

export const audioEngine = new NorthTracksAudioEngine();
