/**
 * Audio playback (Voiceover + Background Music), Web Audio lip-sync analyzer,
 * Text-to-Speech helper, microphone recorder, and export audio mixer.
 */

export class StudioAudioManager {
  private ctx: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private freqData: Uint8Array<ArrayBuffer> | null = null;
  private currentAudioEl: HTMLAudioElement | null = null;
  private currentSource: MediaElementAudioSourceNode | null = null;

  private bgmEl: HTMLAudioElement | null = null;
  private bgmSource: MediaElementAudioSourceNode | null = null;
  private bgmGain: GainNode | null = null;

  private exportDest: MediaStreamAudioDestinationNode | null = null;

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
      gain.gain.value = Math.max(0, Math.min(1, volume));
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
    onEnd?: () => void
  ): void {
    const clean = text.trim();
    if (!clean || typeof window === 'undefined' || !('speechSynthesis' in window)) {
      return;
    }
    try {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(clean);
      utter.rate = 1.0;
      utter.pitch = 1.08;
      utter.onstart = () => onStart?.();
      utter.onend = () => onEnd?.();
      utter.onerror = () => onEnd?.();
      window.speechSynthesis.speak(utter);
    } catch {
      onEnd?.();
    }
  }

  public stopTTS(): void {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore
      }
    }
  }

  public stopVoice(): void {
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
   * Returns -1 when no audio track is actively playing.
   */
  public getLipSyncAmplitude(): number {
    if (
      !this.currentAudioEl ||
      this.currentAudioEl.paused ||
      !this.analyser ||
      !this.freqData
    ) {
      return -1;
    }
    this.analyser.getByteFrequencyData(this.freqData);
    let sum = 0;
    const count = Math.min(24, this.freqData.length);
    for (let i = 1; i < count; i++) {
      sum += this.freqData[i];
    }
    const avg = sum / Math.max(1, count - 1);
    return Math.min(1, avg / 95);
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
