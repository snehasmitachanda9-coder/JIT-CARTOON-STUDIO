/**
 * Audio playback (Voiceover + Neural TTS WAV + Web Speech fallback + Background Music),
 * Web Audio lip-sync analyzer, microphone recorder, and export audio mixer.
 */

import { DialogueLanguage, DialogueTurn2D, VoicePersona } from '../types/studio2d';
import {
  buildTurnAudioSignature,
  detectScriptLanguage,
  requestNeuralTtsWav,
} from './dialogueScript';

export interface TtsSpeakOptions {
  language?: DialogueLanguage;
  persona?: VoicePersona;
  speed?: number;
  pitch?: number;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function pickWebSpeechVoice(
  voices: SpeechSynthesisVoice[],
  lang: DialogueLanguage,
  persona: VoicePersona
): { voice: SpeechSynthesisVoice | null; bcp47: string } {
  const bcpCandidates =
    lang === 'bn'
      ? ['bn-BD', 'bn-IN', 'bn']
      : lang === 'hi'
        ? ['hi-IN', 'hi']
        : ['en-IN', 'en-US', 'en-GB', 'en'];

  const matched = voices.filter((v) => {
    const vl = (v.lang || '').toLowerCase();
    return bcpCandidates.some((c) => vl.startsWith(c.toLowerCase()));
  });

  if (matched.length === 0) {
    return { voice: null, bcp47: bcpCandidates[0] };
  }

  const wantsFemale = persona === 'female' || persona === 'child';
  const wantsMale = persona === 'male' || persona === 'elder';

  const femaleHints = /female|woman|girl|lekha|tanisha|heera|kalpana|samantha|victoria|karen|veena|zira|google.*female/i;
  const maleHints = /male|man|boy|hemant|prabhat|bashkar|rishi|daniel|alex|david|google.*male/i;

  const gendered = matched.find((v) =>
    wantsFemale
      ? femaleHints.test(v.name)
      : wantsMale
        ? maleHints.test(v.name)
        : false
  );

  const chosen = gendered || matched[0];
  return { voice: chosen, bcp47: chosen.lang || bcpCandidates[0] };
}

export class StudioAudioManager {
  private ctx: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private freqData: Uint8Array<ArrayBuffer> | null = null;

  private currentAudioEl: HTMLAudioElement | null = null;
  private currentSource: MediaElementAudioSourceNode | null = null;

  private activeBufferSource: AudioBufferSourceNode | null = null;
  private activeBufferPlaying = false;
  private decodedBufferCache = new Map<string, AudioBuffer>();

  private bgmEl: HTMLAudioElement | null = null;
  private bgmSource: MediaElementAudioSourceNode | null = null;
  private bgmGain: GainNode | null = null;

  private exportDest: MediaStreamAudioDestinationNode | null = null;
  private speechEpoch = 0;

  private ensureContext(): AudioContext {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      this.ctx = new AudioCtx();
      this.analyser = this.ctx.createAnalyser();
      this.analyser.fftSize = 128;
      this.analyser.smoothingTimeConstant = 0.6;
      this.freqData = new Uint8Array(
        new ArrayBuffer(this.analyser.frequencyBinCount)
      );
      this.analyser.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  public getExportAudioStream(): MediaStream | null {
    const ctx = this.ensureContext();
    if (!this.exportDest && typeof ctx.createMediaStreamDestination === 'function') {
      const dest = ctx.createMediaStreamDestination();
      this.exportDest = dest;
      if (this.analyser) {
        this.analyser.connect(dest);
      }
      if (this.bgmGain) {
        this.bgmGain.connect(dest);
      }
    }
    return this.exportDest ? this.exportDest.stream : null;
  }

  public async decodeAudioUrl(url: string): Promise<AudioBuffer | null> {
    if (!url) return null;
    const cached = this.decodedBufferCache.get(url);
    if (cached) return cached;
    try {
      const ctx = this.ensureContext();
      const resp = await fetch(url);
      const arr = await resp.arrayBuffer();
      const decoded = await ctx.decodeAudioData(arr);
      if (this.decodedBufferCache.size > 48) {
        const firstKey = this.decodedBufferCache.keys().next().value;
        if (firstKey) this.decodedBufferCache.delete(firstKey);
      }
      this.decodedBufferCache.set(url, decoded);
      return decoded;
    } catch {
      return null;
    }
  }

  public async playVoiceBuffer(
    url: string,
    opts?: {
      startOffsetSec?: number;
      playbackRate?: number;
      onStart?: () => void;
      onEnd?: () => void;
    }
  ): Promise<boolean> {
    this.stopVoice();
    this.stopTTS();
    if (!url) return false;
    const epoch = ++this.speechEpoch;

    const buffer = await this.decodeAudioUrl(url);
    if (!buffer || epoch !== this.speechEpoch) {
      return false;
    }

    try {
      const ctx = this.ensureContext();
      const src = ctx.createBufferSource();
      src.buffer = buffer;
      if (opts?.playbackRate && Number.isFinite(opts.playbackRate)) {
        src.playbackRate.value = clamp(opts.playbackRate, 0.7, 1.4);
      }

      if (this.analyser) {
        src.connect(this.analyser);
      } else {
        src.connect(ctx.destination);
      }

      this.activeBufferSource = src;
      this.activeBufferPlaying = true;
      opts?.onStart?.();

      src.onended = () => {
        if (this.activeBufferSource === src) {
          this.activeBufferSource = null;
          this.activeBufferPlaying = false;
        }
        try {
          src.disconnect();
        } catch {
          // ignore
        }
        if (epoch === this.speechEpoch) {
          opts?.onEnd?.();
        }
      };

      const offset = Math.max(0, Math.min(buffer.duration - 0.05, opts?.startOffsetSec ?? 0));
      src.start(0, offset);
      return true;
    } catch {
      this.activeBufferPlaying = false;
      opts?.onEnd?.();
      return false;
    }
  }

  public playSceneAudio(url: string | null | undefined, startOffsetSec = 0): void {
    this.stopVoice();
    if (!url) return;

    try {
      const ctx = this.ensureContext();
      const audio = new Audio();
      audio.src = url;
      audio.crossOrigin = 'anonymous';
      audio.preload = 'auto';

      const source = ctx.createMediaElementSource(audio);
      if (this.analyser) {
        source.connect(this.analyser);
      } else {
        source.connect(ctx.destination);
      }

      if (startOffsetSec > 0 && Number.isFinite(startOffsetSec)) {
        audio.currentTime = startOffsetSec;
      }

      this.currentAudioEl = audio;
      this.currentSource = source;
      void audio.play().catch(() => {
        // Autoplay or interrupted playback handled gracefully
      });
    } catch {
      // Ignore audio errors if device has no audio output
    }
  }

  public playSceneBgm(
    url: string | null | undefined,
    volume = 0.35,
    startOffsetSec = 0
  ): void {
    this.stopBgm();
    if (!url) return;

    try {
      const ctx = this.ensureContext();
      const audio = new Audio();
      audio.src = url;
      audio.crossOrigin = 'anonymous';
      audio.preload = 'auto';
      audio.loop = true;

      const source = ctx.createMediaElementSource(audio);
      const gain = ctx.createGain();
      gain.gain.value = clamp(volume, 0, 1);
      source.connect(gain);
      gain.connect(ctx.destination);
      if (this.exportDest) {
        gain.connect(this.exportDest);
      }

      if (startOffsetSec > 0 && Number.isFinite(startOffsetSec)) {
        audio.currentTime = startOffsetSec;
      }

      this.bgmEl = audio;
      this.bgmSource = source;
      this.bgmGain = gain;
      void audio.play().catch(() => {
        // handled gracefully
      });
    } catch {
      // ignore
    }
  }

  public speakDialogueTTS(
    text: string,
    onStart?: () => void,
    onEnd?: () => void,
    options?: TtsSpeakOptions
  ): void {
    const clean = text.trim();
    if (!clean || typeof window === 'undefined' || !('speechSynthesis' in window)) {
      onEnd?.();
      return;
    }
    try {
      const epoch = ++this.speechEpoch;
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(clean);
      const lang = options?.language ?? detectScriptLanguage(clean, 'en');
      const persona = options?.persona ?? 'male';
      const voices = window.speechSynthesis.getVoices?.() || [];
      const { voice, bcp47 } = pickWebSpeechVoice(voices, lang, persona);

      utter.lang = bcp47;
      if (voice) {
        utter.voice = voice;
      }
      utter.rate = clamp(options?.speed ?? 1.0, 0.7, 1.4);
      utter.pitch = clamp(
        options?.pitch ??
          (persona === 'child'
            ? 1.34
            : persona === 'female'
              ? 1.15
              : persona === 'elder'
                ? 0.8
                : 0.94),
        0.55,
        1.65
      );
      utter.onstart = () => {
        if (epoch === this.speechEpoch) onStart?.();
      };
      utter.onend = () => {
        if (epoch === this.speechEpoch) onEnd?.();
      };
      utter.onerror = () => {
        if (epoch === this.speechEpoch) onEnd?.();
      };
      window.speechSynthesis.speak(utter);
    } catch {
      onEnd?.();
    }
  }

  /**
   * Plays a DialogueTurn2D using cached neural WAV if up-to-date, otherwise fetches
   * neural TTS (/api/ai/tts) for crystal-clear Bengali/Hindi/English & export capture,
   * seamlessly falling back to Web Speech API if offline or rate-limited.
   */
  public async speakDialogueTurn(
    turn: DialogueTurn2D,
    opts?: {
      startOffsetSec?: number;
      onStart?: () => void;
      onEnd?: () => void;
      onAudioCached?: (audioDataUrl: string, durationSec: number) => void;
    }
  ): Promise<void> {
    const clean = turn.text.trim();
    if (!clean) {
      opts?.onEnd?.();
      return;
    }

    const sig = buildTurnAudioSignature(turn);
    if (turn.audioUrl && turn.audioSignature === sig) {
      const ok = await this.playVoiceBuffer(turn.audioUrl, {
        startOffsetSec: opts?.startOffsetSec ?? 0,
        onStart: opts?.onStart,
        onEnd: opts?.onEnd,
      });
      if (ok) return;
    }

    // Check if browser has an instant native voice? Still prefer neural TTS so it captures into Export HD + works reliably in Bengali/Hindi.
    const epoch = ++this.speechEpoch;
    try {
      const { audioDataUrl } = await requestNeuralTtsWav({
        text: clean,
        language: turn.language,
        persona: turn.persona,
        speed: turn.speed,
        pitch: turn.pitch,
      });

      const decoded = await this.decodeAudioUrl(audioDataUrl);
      if (decoded) {
        opts?.onAudioCached?.(audioDataUrl, decoded.duration);
      }

      if (epoch !== this.speechEpoch) return;

      const played = await this.playVoiceBuffer(audioDataUrl, {
        startOffsetSec: opts?.startOffsetSec ?? 0,
        onStart: opts?.onStart,
        onEnd: opts?.onEnd,
      });
      if (played) return;
    } catch {
      // Cloud TTS unavailable -> fall through immediately to matched Web Speech API
    }

    if (epoch !== this.speechEpoch) return;
    this.speakDialogueTTS(clean, opts?.onStart, opts?.onEnd, {
      language: turn.language,
      persona: turn.persona,
      speed: turn.speed,
      pitch: turn.pitch,
    });
  }

  public stopTTS(): void {
    this.speechEpoch++;
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore
      }
    }
  }

  public stopVoice(): void {
    this.speechEpoch++;
    if (this.activeBufferSource) {
      try {
        this.activeBufferSource.onended = null;
        this.activeBufferSource.stop();
        this.activeBufferSource.disconnect();
      } catch {
        // ignore
      }
      this.activeBufferSource = null;
    }
    this.activeBufferPlaying = false;

    if (this.currentAudioEl) {
      try {
        this.currentAudioEl.pause();
        this.currentAudioEl.src = '';
      } catch {
        // ignore
      }
      this.currentAudioEl = null;
    }
    if (this.currentSource) {
      try {
        this.currentSource.disconnect();
      } catch {
        // ignore
      }
      this.currentSource = null;
    }
  }

  public stopBgm(): void {
    if (this.bgmEl) {
      try {
        this.bgmEl.pause();
        this.bgmEl.src = '';
      } catch {
        // ignore
      }
      this.bgmEl = null;
    }
    if (this.bgmSource) {
      try {
        this.bgmSource.disconnect();
      } catch {
        // ignore
      }
      this.bgmSource = null;
    }
    if (this.bgmGain) {
      try {
        this.bgmGain.disconnect();
      } catch {
        // ignore
      }
      this.bgmGain = null;
    }
  }

  public stop(): void {
    this.stopVoice();
    this.stopBgm();
    this.stopTTS();
  }

  /**
   * Returns normalized 0..1 vocal amplitude for real-time lip-sync.
   * Returns -1 when no audio track or TTS buffer is actively playing.
   */
  public getLipSyncAmplitude(): number {
    const isMediaPlaying = Boolean(this.currentAudioEl && !this.currentAudioEl.paused);
    const isBufferPlaying = Boolean(this.activeBufferSource && this.activeBufferPlaying);
    if ((!isMediaPlaying && !isBufferPlaying) || !this.analyser || !this.freqData) {
      return -1;
    }
    this.analyser.getByteFrequencyData(this.freqData);
    let sum = 0;
    const count = Math.min(24, this.freqData.length);
    for (let i = 1; i < count; i++) {
      sum += this.freqData[i];
    }
    const avg = sum / Math.max(1, count - 1);
    return Math.min(1, avg / 90);
  }

  public dispose(): void {
    this.stop();
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }
}

export interface MicRecordingSession {
  stop: () => Promise<{ url: string; durationSec: number }>;
  cancel: () => void;
  getLevel: () => number;
}

export async function startMicRecording(): Promise<MicRecordingSession> {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext })
      .webkitAudioContext;
  const ctx = new AudioCtx();
  const source = ctx.createMediaStreamSource(stream);
  const analyser = ctx.createAnalyser();
  analyser.fftSize = 64;
  source.connect(analyser);
  const data = new Uint8Array(new ArrayBuffer(analyser.frequencyBinCount));

  const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
    ? 'audio/webm;codecs=opus'
    : MediaRecorder.isTypeSupported('audio/webm')
      ? 'audio/webm'
      : '';

  const recorder = mimeType
    ? new MediaRecorder(stream, { mimeType })
    : new MediaRecorder(stream);
  const chunks: BlobPart[] = [];
  const startedAt = performance.now();

  recorder.ondataavailable = (ev) => {
    if (ev.data && ev.data.size > 0) {
      chunks.push(ev.data);
    }
  };

  recorder.start(100);

  const cleanup = () => {
    stream.getTracks().forEach((t) => t.stop());
    void ctx.close();
  };

  return {
    getLevel: () => {
      analyser.getByteFrequencyData(data);
      let sum = 0;
      for (let i = 0; i < data.length; i++) sum += data[i];
      return Math.min(1, sum / (data.length * 90));
    },
    stop: () =>
      new Promise((resolve) => {
        recorder.onstop = () => {
          const blob = new Blob(chunks, { type: recorder.mimeType || 'audio/webm' });
          const url = URL.createObjectURL(blob);
          const durationSec = Math.max(0.5, (performance.now() - startedAt) / 1000);
          cleanup();
          resolve({ url, durationSec });
        };
        if (recorder.state !== 'inactive') {
          recorder.stop();
        } else {
          cleanup();
          resolve({ url: '', durationSec: 0 });
        }
      }),
    cancel: () => {
      recorder.onstop = null;
      if (recorder.state !== 'inactive') {
        recorder.stop();
      }
      cleanup();
    },
  };
}
