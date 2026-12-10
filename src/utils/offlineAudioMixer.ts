import { Scene2D, SceneActor2D } from '../types/studio2d';
import { StudioAudioManager } from './audioManager';
import { requestNeuralTtsWav, detectScriptLanguage, guessPersonaFromActor } from './dialogueScript';

export interface MixedExportAudioResult {
  mixedBuffer: AudioBuffer;
  sampleRate: number;
  numberOfChannels: number;
  /** Per-frame peak vocal amplitude (0..1, or -1 if no voice is speaking at that frame) */
  lipSyncByFrame: Float32Array;
  /** Which actor is actively speaking via audio buffer per frame (if not already set by DialogueTurn) */
  speakingActorIdByFrame: Array<string | null>;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

async function fetchAndDecodeBuffer(
  ctx: BaseAudioContext,
  url: string,
  cache: Map<string, AudioBuffer>
): Promise<AudioBuffer | null> {
  if (!url) return null;
  const hit = cache.get(url);
  if (hit) return hit;
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    const arr = await res.arrayBuffer();
    const decoded = await ctx.decodeAudioData(arr);
    cache.set(url, decoded);
    return decoded;
  } catch {
    return null;
  }
}

interface ScheduledVoiceEvent {
  actorId: string;
  buffer: AudioBuffer;
  startSec: number;
  endSec: number;
  playbackRate: number;
}

function scheduleProceduralPunchSfx(
  ctx: OfflineAudioContext,
  dest: AudioNode,
  whenSec: number,
  noiseBuf: AudioBuffer
): void {
  const safeT = Math.max(0.01, whenSec);
  // Deep body thud
  const osc = ctx.createOscillator();
  const oscGain = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(145, safeT);
  osc.frequency.exponentialRampToValueAtTime(42, safeT + 0.14);
  oscGain.gain.setValueAtTime(0.001, safeT);
  oscGain.gain.linearRampToValueAtTime(0.32, safeT + 0.008);
  oscGain.gain.exponentialRampToValueAtTime(0.001, safeT + 0.16);
  osc.connect(oscGain);
  oscGain.connect(dest);
  osc.start(safeT);
  osc.stop(safeT + 0.17);

  // Crisp snap burst
  const nSrc = ctx.createBufferSource();
  nSrc.buffer = noiseBuf;
  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = 1100;
  filter.Q.value = 1.6;
  const nGain = ctx.createGain();
  nGain.gain.setValueAtTime(0.24, safeT);
  nGain.gain.exponentialRampToValueAtTime(0.001, safeT + 0.085);
  nSrc.connect(filter);
  filter.connect(nGain);
  nGain.connect(dest);
  nSrc.start(safeT);
  nSrc.stop(safeT + 0.09);
}

function scheduleProceduralClapSfx(
  ctx: OfflineAudioContext,
  dest: AudioNode,
  whenSec: number,
  noiseBuf: AudioBuffer
): void {
  const safeT = Math.max(0.01, whenSec);
  const nSrc = ctx.createBufferSource();
  nSrc.buffer = noiseBuf;
  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = 1850;
  filter.Q.value = 1.2;
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.18, safeT);
  gain.gain.exponentialRampToValueAtTime(0.001, safeT + 0.065);
  nSrc.connect(filter);
  filter.connect(gain);
  gain.connect(dest);
  nSrc.start(safeT);
  nSrc.stop(safeT + 0.07);
}

function createWhiteNoiseBuffer(ctx: BaseAudioContext, durationSec = 0.25): AudioBuffer {
  const len = Math.max(1, Math.floor(ctx.sampleRate * durationSec));
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const ch = buf.getChannelData(0);
  for (let i = 0; i < len; i++) {
    ch[i] = Math.random() * 2 - 1;
  }
  return buf;
}

/**
 * Renders all DialogueTurns, Actor Voices/TTS, Scene Audio, BGM (looped with cross-fades),
 * and procedural combat/clap SFX into a single 48kHz stereo AudioBuffer using OfflineAudioContext
 * + DynamicsCompressorNode anti-clipping limiter, and computes exact 30 FPS lip-sync envelopes.
 */
export async function renderOfflineProjectAudio(opts: {
  scenes: Scene2D[];
  totalDuration: number;
  fps?: number;
  sampleRate?: number;
  audioManager?: StudioAudioManager | null;
  shouldCancel?: () => boolean;
}): Promise<MixedExportAudioResult> {
  const fps = opts.fps ?? 30;
  const sampleRate = opts.sampleRate ?? 48_000;
  const channels = 2;
  const safeDur = Math.max(0.5, opts.totalDuration);
  const totalSamples = Math.max(1, Math.ceil(safeDur * sampleRate));
  const totalFrames = Math.max(1, Math.ceil(safeDur * fps));

  const offlineCtx = new OfflineAudioContext(channels, totalSamples, sampleRate);

  // Master Dynamics Compressor + Gain Limiter to guarantee zero clipping
  const limiter = offlineCtx.createDynamicsCompressor();
  limiter.threshold.value = -3;
  limiter.knee.value = 6;
  limiter.ratio.value = 12;
  limiter.attack.value = 0.002;
  limiter.release.value = 0.08;

  const masterGain = offlineCtx.createGain();
  masterGain.gain.value = 0.96;

  limiter.connect(masterGain);
  masterGain.connect(offlineCtx.destination);

  const decodeCache = new Map<string, AudioBuffer>();
  const noiseBuf = createWhiteNoiseBuffer(offlineCtx, 0.25);
  const voiceEvents: ScheduledVoiceEvent[] = [];

  // Optional: resolve TTS URLs for any Talk (Lip-Sync) actors without turns or audio
  const actorStepAudioUrlCache = new Map<string, string>();
  const fetchVoiceUrlCached = async (
    text: string,
    actor: SceneActor2D
  ): Promise<string | null> => {
    const clean = text.trim();
    if (!clean) return null;
    const lang = detectScriptLanguage(clean, 'en');
    const persona = guessPersonaFromActor(actor);
    const cacheKey = `${lang}|${persona}|${clean}`;
    const existing = actorStepAudioUrlCache.get(cacheKey);
    if (existing) return existing;
    try {
      const { audioDataUrl } = await requestNeuralTtsWav({
        text: clean,
        language: lang,
        persona,
        speed: 1,
        pitch: 1,
      });
      actorStepAudioUrlCache.set(cacheKey, audioDataUrl);
      return audioDataUrl;
    } catch {
      return null;
    }
  };

  let sceneStartSec = 0;
  for (const sc of opts.scenes) {
    if (opts.shouldCancel?.()) break;
    const scDur = Math.max(1, sc.duration);
    const scEndSec = Math.min(safeDur, sceneStartSec + scDur);

    // 1. Background Music (looped cleanly over scene duration with smooth fade-in/out)
    if (sc.bgm?.url) {
      const bgmBuf = await fetchAndDecodeBuffer(offlineCtx, sc.bgm.url, decodeCache);
      if (bgmBuf) {
        const bgmSrc = offlineCtx.createBufferSource();
        bgmSrc.buffer = bgmBuf;
        bgmSrc.loop = true;

        const bgmGain = offlineCtx.createGain();
        const targetVol = clamp(sc.bgmVolume ?? 0.35, 0, 1);
        const fadeInEnd = Math.min(scEndSec, sceneStartSec + 0.25);
        const fadeOutStart = Math.max(sceneStartSec, scEndSec - 0.35);

        bgmGain.gain.setValueAtTime(0.001, sceneStartSec);
        bgmGain.gain.linearRampToValueAtTime(targetVol, fadeInEnd);
        if (fadeOutStart > fadeInEnd) {
          bgmGain.gain.setValueAtTime(targetVol, fadeOutStart);
        }
        bgmGain.gain.linearRampToValueAtTime(0.001, scEndSec);

        bgmSrc.connect(bgmGain);
        bgmGain.connect(limiter);
        bgmSrc.start(sceneStartSec);
        bgmSrc.stop(scEndSec);
      }
    }

    // 2. Scene narration / uploaded scene master audio
    if (sc.audio?.url) {
      const scBuf = await fetchAndDecodeBuffer(offlineCtx, sc.audio.url, decodeCache);
      if (scBuf) {
        const src = offlineCtx.createBufferSource();
        src.buffer = scBuf;
        const g = offlineCtx.createGain();
        g.gain.value = 0.92;
        src.connect(g);
        g.connect(limiter);
        const playDur = Math.min(scDur, scBuf.duration);
        src.start(sceneStartSec, 0, playDur);
      }
    }

    // 3. Organized Turn-by-Turn Dialogue Voices
    const turns = sc.dialogueTurns || [];
    if (turns.length > 0) {
      for (const turn of turns) {
        if (!turn.text.trim() || !turn.audioUrl) continue;
        const turnBuf = await fetchAndDecodeBuffer(offlineCtx, turn.audioUrl, decodeCache);
        if (!turnBuf) continue;

        const absStart = sceneStartSec + clamp(turn.startTime, 0, scDur);
        const rate = clamp(turn.speed || 1, 0.7, 1.4);
        const availDur = Math.max(0.05, scEndSec - absStart);
        const effectiveAudioDur = Math.min(availDur, turnBuf.duration / rate);

        const src = offlineCtx.createBufferSource();
        src.buffer = turnBuf;
        src.playbackRate.value = rate;
        const vGain = offlineCtx.createGain();
        vGain.gain.value = 1.05;
        src.connect(vGain);
        vGain.connect(limiter);
        src.start(absStart, 0, Math.min(turnBuf.duration, availDur * rate));

        voiceEvents.push({
          actorId: turn.actorId,
          buffer: turnBuf,
          startSec: absStart,
          endSec: absStart + effectiveAudioDur,
          playbackRate: rate,
        });
      }
    } else {
      // 4. Actor-level uploaded audio or Talk (Lip-Sync) step dialogue
      for (const actor of sc.actors) {
        if (actor.audio?.url) {
          const aBuf = await fetchAndDecodeBuffer(offlineCtx, actor.audio.url, decodeCache);
          if (aBuf) {
            const absStart = sceneStartSec + clamp(actor.startTime ?? 0, 0, scDur);
            const avail = Math.max(0.05, scEndSec - absStart);
            const src = offlineCtx.createBufferSource();
            src.buffer = aBuf;
            const g = offlineCtx.createGain();
            g.gain.value = 1.0;
            src.connect(g);
            g.connect(limiter);
            src.start(absStart, 0, Math.min(aBuf.duration, avail));

            voiceEvents.push({
              actorId: actor.id,
              buffer: aBuf,
              startSec: absStart,
              endSec: absStart + Math.min(avail, aBuf.duration),
              playbackRate: 1,
            });
          }
        } else if (actor.steps && actor.steps.length > 0) {
          for (const st of actor.steps) {
            if (st.activity !== 'Talk (Lip-Sync)' || !st.dialogue?.trim()) continue;
            const url = await fetchVoiceUrlCached(st.dialogue, actor);
            if (!url) continue;
            const stBuf = await fetchAndDecodeBuffer(offlineCtx, url, decodeCache);
            if (!stBuf) continue;
            const absStart = sceneStartSec + clamp(st.startTime, 0, scDur);
            const avail = Math.max(0.05, Math.min(scDur, st.endTime) - st.startTime);
            const src = offlineCtx.createBufferSource();
            src.buffer = stBuf;
            src.connect(limiter);
            src.start(absStart, 0, Math.min(stBuf.duration, avail));

            voiceEvents.push({
              actorId: actor.id,
              buffer: stBuf,
              startSec: absStart,
              endSec: absStart + Math.min(avail, stBuf.duration),
              playbackRate: 1,
            });
          }
        } else if (actor.activity === 'Talk (Lip-Sync)' && actor.dialogue?.trim()) {
          const url = await fetchVoiceUrlCached(actor.dialogue, actor);
          if (url) {
            const dBuf = await fetchAndDecodeBuffer(offlineCtx, url, decodeCache);
            if (dBuf) {
              const absStart = sceneStartSec + clamp(actor.startTime ?? 0, 0, scDur);
              const avail = Math.max(0.05, scEndSec - absStart);
              const src = offlineCtx.createBufferSource();
              src.buffer = dBuf;
              src.connect(limiter);
              src.start(absStart, 0, Math.min(dBuf.duration, avail));

              voiceEvents.push({
                actorId: actor.id,
                buffer: dBuf,
                startSec: absStart,
                endSec: absStart + Math.min(avail, dBuf.duration),
                playbackRate: 1,
              });
            }
          }
        }
      }
    }

    // 5. Subtle Procedural Combat / Clap SFX aligned with active phases
    const scheduledCombatTimes = new Set<number>();
    const scheduledClapTimes = new Set<number>();
    for (const actor of sc.actors) {
      if (actor.actorType !== 'character') continue;
      const phases =
        actor.steps && actor.steps.length > 0
          ? actor.steps
          : [
              {
                startTime: actor.startTime ?? 0,
                endTime: actor.endTime ?? scDur,
                activity: actor.activity,
              },
            ];

      for (const ph of phases) {
        if (ph.activity === 'Fight / Punch') {
          const s0 = Math.max(0, ph.startTime);
          const s1 = Math.min(scDur, ph.endTime);
          for (let t = s0 + 0.22; t < s1 - 0.1; t += 0.42) {
            const bucket = Math.round((sceneStartSec + t) * 5);
            if (!scheduledCombatTimes.has(bucket)) {
              scheduledCombatTimes.add(bucket);
              scheduleProceduralPunchSfx(offlineCtx, limiter, sceneStartSec + t, noiseBuf);
            }
          }
        } else if (ph.activity === 'Clap') {
          const s0 = Math.max(0, ph.startTime);
          const s1 = Math.min(scDur, ph.endTime);
          for (let t = s0 + 0.18; t < s1 - 0.08; t += 0.34) {
            const bucket = Math.round((sceneStartSec + t) * 5);
            if (!scheduledClapTimes.has(bucket)) {
              scheduledClapTimes.add(bucket);
              scheduleProceduralClapSfx(offlineCtx, limiter, sceneStartSec + t, noiseBuf);
            }
          }
        }
      }
    }

    sceneStartSec += scDur;
  }

  const mixedBuffer = await offlineCtx.startRendering();

  // Compute exact per-frame vocal amplitude envelope (0..1) from voiceEvents for frame-locked lip-sync
  const lipSyncByFrame = new Float32Array(totalFrames);
  lipSyncByFrame.fill(-1);
  const speakingActorIdByFrame: Array<string | null> = new Array(totalFrames).fill(null);

  if (voiceEvents.length > 0) {
    const windowHalfSec = 1 / (fps * 1.4);
    for (let f = 0; f < totalFrames; f++) {
      const tSec = f / fps;
      const hit = voiceEvents.find((ev) => tSec >= ev.startSec && tSec <= ev.endSec);
      if (!hit) continue;

      speakingActorIdByFrame[f] = hit.actorId;
      const bufTime = (tSec - hit.startSec) * hit.playbackRate;
      const centerSample = Math.floor(bufTime * hit.buffer.sampleRate);
      const halfSamples = Math.max(128, Math.floor(windowHalfSec * hit.buffer.sampleRate));
      const chData = hit.buffer.getChannelData(0);
      const iStart = Math.max(0, centerSample - halfSamples);
      const iEnd = Math.min(chData.length, centerSample + halfSamples);

      if (iEnd > iStart) {
        let sumSq = 0;
        for (let i = iStart; i < iEnd; i++) {
          const s = chData[i];
          sumSq += s * s;
        }
        const rms = Math.sqrt(sumSq / (iEnd - iStart));
        lipSyncByFrame[f] = clamp(rms * 4.2, 0.06, 1);
      }
    }
  }

  return {
    mixedBuffer,
    sampleRate,
    numberOfChannels: channels,
    lipSyncByFrame,
    speakingActorIdByFrame,
  };
}

/**
 * Encodes an AudioBuffer into standard 16-bit interleaved PCM WAV bytes.
 */
export function audioBufferToWavUint8(buffer: AudioBuffer): Uint8Array {
  const numChannels = Math.min(2, Math.max(1, buffer.numberOfChannels));
  const sampleRate = buffer.sampleRate;
  const numFrames = buffer.length;
  const dataSize = numFrames * numChannels * 2;
  const out = new ArrayBuffer(44 + dataSize);
  const view = new DataView(out);

  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // PCM format
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * numChannels * 2, true);
  view.setUint16(32, numChannels * 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, dataSize, true);

  const ch0 = buffer.getChannelData(0);
  const ch1 = numChannels > 1 ? buffer.getChannelData(1) : ch0;

  let offset = 44;
  for (let i = 0; i < numFrames; i++) {
    const s0 = clamp(ch0[i], -1, 1);
    view.setInt16(offset, s0 < 0 ? s0 * 0x8000 : s0 * 0x7fff, true);
    offset += 2;
    if (numChannels > 1) {
      const s1 = clamp(ch1[i], -1, 1);
      view.setInt16(offset, s1 < 0 ? s1 * 0x8000 : s1 * 0x7fff, true);
      offset += 2;
    }
  }

  return new Uint8Array(out);
}
