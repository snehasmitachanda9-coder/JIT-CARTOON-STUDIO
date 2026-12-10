import { ArrayBufferTarget, Muxer } from 'mp4-muxer';
import {
  AspectRatioMode,
  ExportProgress,
  Scene2D,
} from '../types/studio2d';
import { renderSceneAtTime } from '../canvas2d/stageRenderer';
import { preloadCustomBackgroundImage } from '../canvas2d/backgrounds2d';
import { preloadCustomSpriteImage } from '../canvas2d/characters2d';
import { findActiveDialogueTurn } from './dialogueScript';
import { StudioAudioManager } from './audioManager';
import {
  audioBufferToWavUint8,
  MixedExportAudioResult,
  renderOfflineProjectAudio,
} from './offlineAudioMixer';

export const EXPORT_FPS = 30;

export function buildExportSlug(projectName: string): string {
  return (
    (projectName || 'jit-cartoon')
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'jit-cartoon'
  );
}

export function getEvenExportDimensions(
  ratio: AspectRatioMode,
  tier: '1080p' | '720p' = '1080p'
): { width: number; height: number } {
  let rawW = 1920;
  let rawH = 1080;
  if (tier === '1080p') {
    if (ratio === '9:16') {
      rawW = 1080;
      rawH = 1920;
    } else if (ratio === '1:1') {
      rawW = 1440;
      rawH = 1440;
    }
  } else {
    if (ratio === '9:16') {
      rawW = 720;
      rawH = 1280;
    } else if (ratio === '1:1') {
      rawW = 1080;
      rawH = 1080;
    } else {
      rawW = 1280;
      rawH = 720;
    }
  }
  return {
    width: rawW & ~1,
    height: rawH & ~1,
  };
}

interface ResolvedVideoCodec {
  codec: string;
  width: number;
  height: number;
  bitrate: number;
  hardwareAcceleration: HardwareAcceleration;
  tierLabel: '1080p' | '720p';
}

interface ResolvedAudioCodec {
  codec: string;
  sampleRate: number;
  numberOfChannels: number;
  bitrate: number;
}

async function resolveWebCodecsVideoConfig(
  ratio: AspectRatioMode
): Promise<ResolvedVideoCodec | null> {
  if (typeof VideoEncoder === 'undefined' || typeof VideoFrame === 'undefined') {
    return null;
  }

  const attempts: Array<{
    tier: '1080p' | '720p';
    codecs: string[];
    bitrate: number;
  }> = [
    {
      tier: '1080p',
      codecs: ['avc1.4d002a', 'avc1.640028', 'avc1.420028'],
      bitrate: 8_500_000,
    },
    {
      tier: '720p',
      codecs: ['avc1.4d001f', 'avc1.42001f', 'avc1.42001E'],
      bitrate: 5_000_000,
    },
  ];

  const hwModes: HardwareAcceleration[] = ['no-preference', 'prefer-software'];

  for (const attempt of attempts) {
    const { width, height } = getEvenExportDimensions(ratio, attempt.tier);
    for (const hw of hwModes) {
      for (const codec of attempt.codecs) {
        try {
          const support = await VideoEncoder.isConfigSupported({
            codec,
            width,
            height,
            bitrate: attempt.bitrate,
            framerate: EXPORT_FPS,
            hardwareAcceleration: hw,
            latencyMode: 'quality',
            avc: { format: 'avc' },
          } as VideoEncoderConfig);

          if (support.supported) {
            return {
              codec,
              width,
              height,
              bitrate: attempt.bitrate,
              hardwareAcceleration: hw,
              tierLabel: attempt.tier,
            };
          }
        } catch {
          // try next codec profile
        }
      }
    }
  }
  return null;
}

async function resolveWebCodecsAudioConfig(): Promise<ResolvedAudioCodec | null> {
  if (typeof AudioEncoder === 'undefined' || typeof AudioData === 'undefined') {
    return null;
  }

  const candidates: Array<{ sampleRate: number; bitrate: number }> = [
    { sampleRate: 48_000, bitrate: 192_000 },
    { sampleRate: 48_000, bitrate: 128_000 },
    { sampleRate: 44_100, bitrate: 192_000 },
    { sampleRate: 44_100, bitrate: 128_000 },
  ];

  for (const c of candidates) {
    try {
      const support = await AudioEncoder.isConfigSupported({
        codec: 'mp4a.40.2',
        numberOfChannels: 2,
        sampleRate: c.sampleRate,
        bitrate: c.bitrate,
      });
      if (support.supported) {
        return {
          codec: 'mp4a.40.2',
          numberOfChannels: 2,
          sampleRate: c.sampleRate,
          bitrate: c.bitrate,
        };
      }
    } catch {
      // try next AAC config
    }
  }
  return null;
}

async function preloadAllSceneAssets(scenes: Scene2D[]): Promise<void> {
  const waiters: Array<Promise<void>> = [];

  const waitImg = (
    trigger: (cb: () => void) => HTMLImageElement | null
  ): Promise<void> =>
    new Promise((resolve) => {
      let settled = false;
      const done = () => {
        if (!settled) {
          settled = true;
          resolve();
        }
      };
      const img = trigger(done);
      if (img && img.complete && img.naturalWidth > 0) {
        done();
        return;
      }
      window.setTimeout(done, 2500);
    });

  for (const sc of scenes) {
    if (sc.customBackground?.url) {
      const url = sc.customBackground.url;
      waiters.push(waitImg((cb) => preloadCustomBackgroundImage(url, cb)));
    }
    for (const actor of sc.actors) {
      if (actor.customImageUrl) {
        const url = actor.customImageUrl;
        waiters.push(waitImg((cb) => preloadCustomSpriteImage(url, cb)));
      }
      if (actor.handItem?.customImageUrl) {
        const url = actor.handItem.customImageUrl;
        waiters.push(waitImg((cb) => preloadCustomSpriteImage(url, cb)));
      }
    }
  }

  if (waiters.length > 0) {
    await Promise.all(waiters);
  }
}

function resolveSceneFramePosition(
  scenes: Scene2D[],
  tSec: number
): { sceneIndex: number; scene: Scene2D; sceneLocalTime: number } {
  let acc = 0;
  for (let i = 0; i < scenes.length; i++) {
    const sc = scenes[i];
    const dur = Math.max(0.5, sc.duration);
    if (tSec < acc + dur || i === scenes.length - 1) {
      return {
        sceneIndex: i,
        scene: sc,
        sceneLocalTime: Math.max(0, Math.min(dur, tSec - acc)),
      };
    }
    acc += dur;
  }
  const fallback = scenes[scenes.length - 1];
  return {
    sceneIndex: Math.max(0, scenes.length - 1),
    scene: fallback,
    sceneLocalTime: 0,
  };
}

function renderExportFrameAtIndex(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  scenes: Scene2D[],
  frameIndex: number,
  mixedAudio: MixedExportAudioResult
): number {
  const tSec = frameIndex / EXPORT_FPS;
  const { sceneIndex, scene, sceneLocalTime } = resolveSceneFramePosition(
    scenes,
    tSec
  );

  const turns = scene.dialogueTurns || [];
  const activeTurn =
    turns.length > 0 ? findActiveDialogueTurn(turns, sceneLocalTime) : null;

  const lipSyncFromAudio = mixedAudio.lipSyncByFrame[frameIndex] ?? -1;
  const speakingActorFromAudio =
    mixedAudio.speakingActorIdByFrame[frameIndex] ?? null;

  const speakingActorId =
    speakingActorFromAudio ||
    (activeTurn && activeTurn.text.trim() ? activeTurn.actorId : null);

  let lipSyncAmplitude = lipSyncFromAudio;
  if (lipSyncAmplitude < 0 && speakingActorId) {
    lipSyncAmplitude = 0.28 + Math.abs(Math.sin(tSec * 12.5)) * 0.48;
  }

  renderSceneAtTime(ctx, width, height, scene, sceneLocalTime, {
    isEditing: false,
    selectedActorId: null,
    lipSyncAmplitude,
    isTtsSpeakingActorId: speakingActorId,
    effectTime: tSec,
  });

  return sceneIndex;
}

async function encodeAudioBufferViaWebCodecs(
  encoder: AudioEncoder,
  buffer: AudioBuffer,
  shouldCancel: () => boolean
): Promise<void> {
  const sampleRate = buffer.sampleRate;
  const totalSamples = buffer.length;
  const ch0 = buffer.getChannelData(0);
  const ch1 = buffer.numberOfChannels > 1 ? buffer.getChannelData(1) : ch0;
  const chunkFrames = 1024;

  for (let offset = 0; offset < totalSamples; offset += chunkFrames) {
    if (shouldCancel()) break;
    const count = Math.min(chunkFrames, totalSamples - offset);
    const planar = new Float32Array(count * 2);
    planar.set(ch0.subarray(offset, offset + count), 0);
    planar.set(ch1.subarray(offset, offset + count), count);

    const timestampUs = Math.round((offset * 1_000_000) / sampleRate);
    const audioData = new AudioData({
      format: 'f32-planar',
      sampleRate,
      numberOfFrames: count,
      numberOfChannels: 2,
      timestamp: timestampUs,
      data: planar,
    });

    while (encoder.encodeQueueSize > 12) {
      await new Promise((r) => window.setTimeout(r, 4));
      if (shouldCancel()) break;
    }

    encoder.encode(audioData);
    audioData.close();
  }
}

async function loadFfmpegInstance() {
  const [{ FFmpeg }, { toBlobURL }] = await Promise.all([
    import('@ffmpeg/ffmpeg'),
    import('@ffmpeg/util'),
  ]);
  const mirrors = [
    'https://unpkg.com/@ffmpeg/core@0.12.6/dist/esm',
    'https://cdn.jsdelivr.net/npm/@ffmpeg/core@0.12.6/dist/esm',
  ];
  let lastErr: unknown = null;
  for (const baseURL of mirrors) {
    const ffmpeg = new FFmpeg();
    try {
      await ffmpeg.load({
        coreURL: await toBlobURL(`${baseURL}/ffmpeg-core.js`, 'text/javascript'),
        wasmURL: await toBlobURL(`${baseURL}/ffmpeg-core.wasm`, 'application/wasm'),
      });
      return ffmpeg;
    } catch (err) {
      lastErr = err;
      try {
        ffmpeg.terminate();
      } catch {
        // ignore
      }
    }
  }
  throw lastErr instanceof Error
    ? lastErr
    : new Error('Unable to load FFmpeg WASM core.');
}

export interface ExportProjectMp4Options {
  scenes: Scene2D[];
  totalDuration: number;
  aspectRatio: AspectRatioMode;
  projectName: string;
  audioManager?: StudioAudioManager | null;
  onProgress: (p: ExportProgress) => void;
}

export function startMp4ProjectExport(
  opts: ExportProjectMp4Options
): { cancel: () => void } {
  let cancelled = false;
  const shouldCancel = () => cancelled;
  const slug = buildExportSlug(opts.projectName);
  const fileName = `${slug}.mp4`;

  const run = async () => {
    try {
      if (opts.scenes.length === 0) {
        throw new Error('No scenes available to export.');
      }

      const safeDur = Math.max(0.5, opts.totalDuration);
      const totalFrames = Math.max(1, Math.round(safeDur * EXPORT_FPS));

      opts.onProgress({
        active: true,
        progress: 0.04,
        statusText: 'Inspecting hardware H.264 & AAC encoders...',
        downloadUrl: null,
        fileName,
        frameCurrent: 0,
        frameTotal: totalFrames,
        formatLabel: 'H.264 MP4 • 30 FPS',
        errorMessage: null,
      });

      const [videoCfg, audioCfg] = await Promise.all([
        resolveWebCodecsVideoConfig(opts.aspectRatio),
        resolveWebCodecsAudioConfig(),
      ]);

      if (shouldCancel()) return;

      const targetSampleRate = audioCfg?.sampleRate ?? 48_000;
      const targetDims = videoCfg
        ? { width: videoCfg.width, height: videoCfg.height }
        : getEvenExportDimensions(opts.aspectRatio, '720p');

      const formatLabel = videoCfg
        ? `${videoCfg.tierLabel.toUpperCase()} H.264 • AAC • 30 FPS`
        : '720P H.264 (FFmpeg) • AAC • 30 FPS';

      opts.onProgress({
        active: true,
        progress: 0.1,
        statusText: `Mixing 48kHz stereo voiceover, BGM & SFX...`,
        downloadUrl: null,
        fileName,
        frameCurrent: 0,
        frameTotal: totalFrames,
        formatLabel,
        errorMessage: null,
      });

      const [mixedAudio] = await Promise.all([
        renderOfflineProjectAudio({
          scenes: opts.scenes,
          totalDuration: safeDur,
          fps: EXPORT_FPS,
          sampleRate: targetSampleRate,
          audioManager: opts.audioManager,
          shouldCancel,
        }),
        preloadAllSceneAssets(opts.scenes),
      ]);

      if (shouldCancel()) return;

      const offscreen = document.createElement('canvas');
      offscreen.width = targetDims.width;
      offscreen.height = targetDims.height;
      const ctx = offscreen.getContext('2d', { alpha: false });
      if (!ctx) {
        throw new Error('2D Canvas rendering context unavailable.');
      }

      let finalBlob: Blob;
      let resolvedStatusLabel = `MP4 Ready (${targetDims.width}×${targetDims.height} • H.264 + AAC)`;

      if (videoCfg && audioCfg) {
        // =========================================================================
        // PATH 1: Native WebCodecs H.264 (avc1) + AAC (mp4a.40.2) + mp4-muxer
        // =========================================================================
        const muxer = new Muxer({
          target: new ArrayBufferTarget(),
          video: {
            codec: 'avc',
            width: videoCfg.width,
            height: videoCfg.height,
            frameRate: EXPORT_FPS,
          },
          audio: {
            codec: 'aac',
            numberOfChannels: audioCfg.numberOfChannels,
            sampleRate: audioCfg.sampleRate,
          },
          fastStart: 'in-memory',
          firstTimestampBehavior: 'offset',
        });

        let encoderFailure: Error | null = null;

        const videoEncoder = new VideoEncoder({
          output: (chunk, meta) => muxer.addVideoChunk(chunk, meta),
          error: (err) => {
            encoderFailure =
              err instanceof Error ? err : new Error(String(err));
          },
        });

        videoEncoder.configure({
          codec: videoCfg.codec,
          width: videoCfg.width,
          height: videoCfg.height,
          bitrate: videoCfg.bitrate,
          framerate: EXPORT_FPS,
          hardwareAcceleration: videoCfg.hardwareAcceleration,
          latencyMode: 'quality',
          avc: { format: 'avc' },
        } as VideoEncoderConfig);

        const audioEncoder = new AudioEncoder({
          output: (chunk, meta) => muxer.addAudioChunk(chunk, meta),
          error: (err) => {
            encoderFailure =
              err instanceof Error ? err : new Error(String(err));
          },
        });

        audioEncoder.configure({
          codec: audioCfg.codec,
          numberOfChannels: audioCfg.numberOfChannels,
          sampleRate: audioCfg.sampleRate,
          bitrate: audioCfg.bitrate,
        });

        // Encode audio stream cleanly in 1024-sample AAC frames
        await encodeAudioBufferViaWebCodecs(
          audioEncoder,
          mixedAudio.mixedBuffer,
          shouldCancel
        );

        // Fixed-timestep deterministic 30 FPS rendering loop
        const frameDurationUs = Math.round(1_000_000 / EXPORT_FPS);
        for (let f = 0; f < totalFrames; f++) {
          if (shouldCancel()) {
            try {
              videoEncoder.close();
              audioEncoder.close();
            } catch {
              // ignore
            }
            return;
          }
          if (encoderFailure) throw encoderFailure;

          renderExportFrameAtIndex(
            ctx,
            videoCfg.width,
            videoCfg.height,
            opts.scenes,
            f,
            mixedAudio
          );

          const timestampUs = Math.round((f * 1_000_000) / EXPORT_FPS);
          const vf = new VideoFrame(offscreen, {
            timestamp: timestampUs,
            duration: frameDurationUs,
          });
          videoEncoder.encode(vf, { keyFrame: f % (EXPORT_FPS * 2) === 0 });
          vf.close();

          while (videoEncoder.encodeQueueSize > 8 && !encoderFailure) {
            await new Promise((r) => window.setTimeout(r, 4));
            if (shouldCancel()) break;
          }

          if (f % 3 === 0 || f === totalFrames - 1) {
            const pctRatio = (f + 1) / totalFrames;
            const uiPct = Math.round(pctRatio * 100);
            opts.onProgress({
              active: true,
              progress: 0.14 + pctRatio * 0.8,
              statusText: `Encoding MP4: ${uiPct}% (Frame ${f + 1}/${totalFrames})`,
              downloadUrl: null,
              fileName,
              frameCurrent: f + 1,
              frameTotal: totalFrames,
              formatLabel,
              errorMessage: null,
            });
            await new Promise((r) => window.setTimeout(r, 0));
          }
        }

        if (shouldCancel()) return;
        if (encoderFailure) throw encoderFailure;

        opts.onProgress({
          active: true,
          progress: 0.96,
          statusText: 'Finalizing MP4 faststart container (H.264 + AAC)...',
          downloadUrl: null,
          fileName,
          frameCurrent: totalFrames,
          frameTotal: totalFrames,
          formatLabel,
          errorMessage: null,
        });

        await Promise.all([videoEncoder.flush(), audioEncoder.flush()]);
        videoEncoder.close();
        audioEncoder.close();
        if (encoderFailure) throw encoderFailure;

        muxer.finalize();
        finalBlob = new Blob([muxer.target.buffer], { type: 'video/mp4' });
      } else if (videoCfg) {
        // =========================================================================
        // PATH 2: WebCodecs H.264 Video + FFmpeg.wasm WAV->AAC Audio Mux
        // =========================================================================
        const videoMuxer = new Muxer({
          target: new ArrayBufferTarget(),
          video: {
            codec: 'avc',
            width: videoCfg.width,
            height: videoCfg.height,
            frameRate: EXPORT_FPS,
          },
          fastStart: 'in-memory',
          firstTimestampBehavior: 'offset',
        });

        let encoderFailure: Error | null = null;
        const videoEncoder = new VideoEncoder({
          output: (chunk, meta) => videoMuxer.addVideoChunk(chunk, meta),
          error: (err) => {
            encoderFailure =
              err instanceof Error ? err : new Error(String(err));
          },
        });

        videoEncoder.configure({
          codec: videoCfg.codec,
          width: videoCfg.width,
          height: videoCfg.height,
          bitrate: videoCfg.bitrate,
          framerate: EXPORT_FPS,
          hardwareAcceleration: videoCfg.hardwareAcceleration,
          latencyMode: 'quality',
          avc: { format: 'avc' },
        } as VideoEncoderConfig);

        const frameDurationUs = Math.round(1_000_000 / EXPORT_FPS);
        for (let f = 0; f < totalFrames; f++) {
          if (shouldCancel()) {
            try {
              videoEncoder.close();
            } catch {
              // ignore
            }
            return;
          }
          if (encoderFailure) throw encoderFailure;

          renderExportFrameAtIndex(
            ctx,
            videoCfg.width,
            videoCfg.height,
            opts.scenes,
            f,
            mixedAudio
          );

          const timestampUs = Math.round((f * 1_000_000) / EXPORT_FPS);
          const vf = new VideoFrame(offscreen, {
            timestamp: timestampUs,
            duration: frameDurationUs,
          });
          videoEncoder.encode(vf, { keyFrame: f % (EXPORT_FPS * 2) === 0 });
          vf.close();

          while (videoEncoder.encodeQueueSize > 8 && !encoderFailure) {
            await new Promise((r) => window.setTimeout(r, 4));
            if (shouldCancel()) break;
          }

          if (f % 3 === 0 || f === totalFrames - 1) {
            const pctRatio = (f + 1) / totalFrames;
            const uiPct = Math.round(pctRatio * 80);
            opts.onProgress({
              active: true,
              progress: 0.14 + pctRatio * 0.66,
              statusText: `Encoding MP4: ${uiPct}% (Frame ${f + 1}/${totalFrames})`,
              downloadUrl: null,
              fileName,
              frameCurrent: f + 1,
              frameTotal: totalFrames,
              formatLabel,
              errorMessage: null,
            });
            await new Promise((r) => window.setTimeout(r, 0));
          }
        }

        if (shouldCancel()) return;
        await videoEncoder.flush();
        videoEncoder.close();
        if (encoderFailure) throw encoderFailure;
        videoMuxer.finalize();

        const rawVideoMp4 = new Uint8Array(videoMuxer.target.buffer);

        opts.onProgress({
          active: true,
          progress: 0.85,
          statusText: 'Encoding AAC audio & muxing faststart MP4...',
          downloadUrl: null,
          fileName,
          frameCurrent: totalFrames,
          frameTotal: totalFrames,
          formatLabel,
          errorMessage: null,
        });

        let ffmpeg: Awaited<ReturnType<typeof loadFfmpegInstance>> | null = null;
        try {
          ffmpeg = await loadFfmpegInstance();
          if (shouldCancel()) return;
          const wavBytes = audioBufferToWavUint8(mixedAudio.mixedBuffer);
          await ffmpeg.writeFile('video.mp4', rawVideoMp4);
          await ffmpeg.writeFile('audio.wav', wavBytes);
          const exitCode = await ffmpeg.exec([
            '-i',
            'video.mp4',
            '-i',
            'audio.wav',
            '-c:v',
            'copy',
            '-c:a',
            'aac',
            '-b:a',
            '192k',
            '-shortest',
            '-movflags',
            '+faststart',
            'output.mp4',
          ]);
          if (exitCode !== 0) {
            throw new Error(`FFmpeg AAC mux failed with code ${exitCode}`);
          }
          const outData = await ffmpeg.readFile('output.mp4');
          const bytes =
            outData instanceof Uint8Array
              ? outData
              : new TextEncoder().encode(String(outData));
          const safeCopy = new Uint8Array(bytes.byteLength);
          safeCopy.set(bytes);
          finalBlob = new Blob([safeCopy.buffer], { type: 'video/mp4' });
        } catch {
          // Graceful H.264 MP4 fallback if browser lacks WebCodecs AAC AND FFmpeg CDN is offline
          finalBlob = new Blob([rawVideoMp4.buffer], { type: 'video/mp4' });
          resolvedStatusLabel = `MP4 Ready (${videoCfg.width}×${videoCfg.height} • H.264 Video)`;
        } finally {
          try {
            ffmpeg?.terminate();
          } catch {
            // ignore
          }
        }
      } else {
        // =========================================================================
        // PATH 3: Software FFmpeg.wasm fallback (-c:v libx264 -pix_fmt yuv420p + aac)
        // =========================================================================
        let ffmpeg: Awaited<ReturnType<typeof loadFfmpegInstance>> | null = null;
        try {
          opts.onProgress({
            active: true,
            progress: 0.14,
            statusText: 'Loading software H.264/AAC MP4 encoder...',
            downloadUrl: null,
            fileName,
            frameCurrent: 0,
            frameTotal: totalFrames,
            formatLabel,
            errorMessage: null,
          });
          ffmpeg = await loadFfmpegInstance();
          if (shouldCancel()) return;

          for (let f = 0; f < totalFrames; f++) {
            if (shouldCancel()) return;
            renderExportFrameAtIndex(
              ctx,
              targetDims.width,
              targetDims.height,
              opts.scenes,
              f,
              mixedAudio
            );
            const pngBlob = await new Promise<Blob>((resolve, reject) => {
              offscreen.toBlob(
                (b) => (b ? resolve(b) : reject(new Error('Frame capture failed'))),
                'image/png'
              );
            });
            const frameName = `frame_${String(f).padStart(6, '0')}.png`;
            await ffmpeg.writeFile(
              frameName,
              new Uint8Array(await pngBlob.arrayBuffer())
            );

            if (f % 3 === 0 || f === totalFrames - 1) {
              const pctRatio = (f + 1) / totalFrames;
              const uiPct = Math.round(pctRatio * 75);
              opts.onProgress({
                active: true,
                progress: 0.18 + pctRatio * 0.57,
                statusText: `Encoding MP4: ${uiPct}% (Frame ${f + 1}/${totalFrames})`,
                downloadUrl: null,
                fileName,
                frameCurrent: f + 1,
                frameTotal: totalFrames,
                formatLabel,
                errorMessage: null,
              });
            }
          }

          if (shouldCancel()) return;
          opts.onProgress({
            active: true,
            progress: 0.82,
            statusText: 'Transcoding H.264 (yuv420p) + AAC & faststart header...',
            downloadUrl: null,
            fileName,
            frameCurrent: totalFrames,
            frameTotal: totalFrames,
            formatLabel,
            errorMessage: null,
          });

          const wavBytes = audioBufferToWavUint8(mixedAudio.mixedBuffer);
          await ffmpeg.writeFile('audio.wav', wavBytes);

          const exitCode = await ffmpeg.exec([
            '-framerate',
            String(EXPORT_FPS),
            '-i',
            'frame_%06d.png',
            '-i',
            'audio.wav',
            '-c:v',
            'libx264',
            '-pix_fmt',
            'yuv420p',
            '-preset',
            'veryfast',
            '-crf',
            '20',
            '-movflags',
            '+faststart',
            '-c:a',
            'aac',
            '-b:a',
            '192k',
            '-shortest',
            'output.mp4',
          ]);
          if (exitCode !== 0) {
            throw new Error(`FFmpeg MP4 encoding exited with code ${exitCode}`);
          }
          const outData = await ffmpeg.readFile('output.mp4');
          const bytes =
            outData instanceof Uint8Array
              ? outData
              : new TextEncoder().encode(String(outData));
          const safeCopy = new Uint8Array(bytes.byteLength);
          safeCopy.set(bytes);
          finalBlob = new Blob([safeCopy.buffer], { type: 'video/mp4' });
        } finally {
          try {
            ffmpeg?.terminate();
          } catch {
            // ignore
          }
        }
      }

      if (shouldCancel()) return;

      const url = URL.createObjectURL(finalBlob);
      opts.onProgress({
        active: false,
        progress: 1,
        statusText: resolvedStatusLabel,
        downloadUrl: url,
        fileName,
        frameCurrent: totalFrames,
        frameTotal: totalFrames,
        formatLabel,
        fileSizeBytes: finalBlob.size,
        errorMessage: null,
      });
    } catch (err) {
      if (shouldCancel()) return;
      const msg =
        err instanceof Error
          ? err.message
          : 'Could not complete MP4 encoding in this browser.';
      opts.onProgress({
        active: false,
        progress: 0,
        statusText: 'MP4 Export Failed',
        downloadUrl: null,
        fileName,
        errorMessage: msg,
      });
    }
  };

  void run();

  return {
    cancel: () => {
      cancelled = true;
      opts.onProgress({
        active: false,
        progress: 0,
        statusText: '',
        downloadUrl: null,
        fileName,
        errorMessage: null,
      });
    },
  };
}
