import React, {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from 'react';
import {
  AspectRatioMode,
  ExportProgress,
  Scene2D,
} from '../types/studio2d';
import { renderSceneAtTime, RenderedActorHit } from '../canvas2d/stageRenderer';
import { preloadCustomBackgroundImage } from '../canvas2d/backgrounds2d';

export interface StageCanvas2DHandle {
  captureThumbnail: () => string;
  startVideoCapture: (opts: {
    scenes: Scene2D[];
    totalDuration: number;
    aspectRatio: AspectRatioMode;
    projectName: string;
    audioStream: MediaStream | null;
    onStoryAudioCue: (sceneIndex: number, scene: Scene2D) => void;
    onProgress: (p: ExportProgress) => void;
  }) => { cancel: () => void };
}

interface StageCanvas2DProps {
  scene: Scene2D;
  aspectRatio: AspectRatioMode;
  selectedActorId: string | null;
  isPlaying: boolean;
  localTime: number;
  pickMotionTarget?: boolean;
  getLipSyncAmplitude: () => number;
  ttsSpeakingActorId?: string | null;
  onSelectActor: (id: string | null) => void;
  onMoveActor: (actorId: string, x: number, y: number) => void;
  onScaleActor: (actorId: string, scale: number) => void;
  onSetMotionTarget?: (actorId: string, x: number, y: number) => void;
}

function getRatioCssAspect(ratio: AspectRatioMode): number {
  if (ratio === '9:16') return 9 / 16;
  if (ratio === '1:1') return 1;
  return 16 / 9;
}

function getExportDimensions(ratio: AspectRatioMode): { w: number; h: number } {
  if (ratio === '9:16') return { w: 1080, h: 1920 };
  if (ratio === '1:1') return { w: 1440, h: 1440 };
  return { w: 1920, h: 1080 };
}

export const StageCanvas2D = forwardRef<StageCanvas2DHandle, StageCanvas2DProps>(
  function StageCanvas2D(
    {
      scene,
      aspectRatio,
      selectedActorId,
      isPlaying,
      localTime,
      pickMotionTarget,
      getLipSyncAmplitude,
      ttsSpeakingActorId,
      onSelectActor,
      onMoveActor,
      onScaleActor,
      onSetMotionTarget,
    },
    ref
  ) {
    const outerRef = useRef<HTMLDivElement>(null);
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const [stageSize, setStageSize] = useState<{ w: number; h: number }>({
      w: 640,
      h: 360,
    });
    const hitsRef = useRef<RenderedActorHit[]>([]);
    const dragStateRef = useRef<{
      mode: 'move' | 'scale' | 'none';
      actorId: string;
      startPointerX: number;
      startPointerY: number;
      origX: number;
      origY: number;
      origScale: number;
      centerStageX: number;
      centerStageY: number;
      origDist: number;
    } | null>(null);
    const activeTouchesRef = useRef<Map<number, { x: number; y: number }>>(new Map());
    const pinchInitRef = useRef<{
      actorId: string;
      dist: number;
      scale: number;
    } | null>(null);
    const imageVersionRef = useRef(0);
    const [, setImageTick] = useState(0);

    // Measure available stage container & fit aspect ratio cleanly inside it
    useEffect(() => {
      const container = outerRef.current;
      if (!container) return;

      const updateSize = () => {
        const cw = Math.max(180, container.clientWidth);
        const ch = Math.max(140, container.clientHeight);
        const targetAspect = getRatioCssAspect(aspectRatio);
        let w = cw;
        let h = w / targetAspect;
        if (h > ch) {
          h = ch;
          w = h * targetAspect;
        }
        setStageSize({
          w: Math.max(120, Math.floor(w)),
          h: Math.max(100, Math.floor(h)),
        });
      };

      updateSize();
      const ro = new ResizeObserver(updateSize);
      ro.observe(container);
      return () => ro.disconnect();
    }, [aspectRatio]);

    // Preload custom background if present
    useEffect(() => {
      if (scene.customBackground?.url) {
        preloadCustomBackgroundImage(scene.customBackground.url, () => {
          imageVersionRef.current += 1;
          setImageTick((v) => v + 1);
        });
      }
    }, [scene.customBackground?.url]);

    // Continuous 60fps high-DPI canvas render loop (zero overlays inside stage!)
    useEffect(() => {
      let rafId = 0;
      const drawFrame = () => {
        const canvas = canvasRef.current;
        if (canvas) {
          const dpr = Math.min(2.5, window.devicePixelRatio || 1);
          const targetW = Math.round(stageSize.w * dpr);
          const targetH = Math.round(stageSize.h * dpr);
          if (canvas.width !== targetW || canvas.height !== targetH) {
            canvas.width = targetW;
            canvas.height = targetH;
          }
          const ctx = canvas.getContext('2d');
          if (ctx) {
            ctx.save();
            ctx.scale(dpr, dpr);
            hitsRef.current = renderSceneAtTime(
              ctx,
              stageSize.w,
              stageSize.h,
              scene,
              localTime,
              {
                isEditing: !isPlaying,
                selectedActorId,
                pickMotionTarget,
                lipSyncAmplitude: isPlaying ? getLipSyncAmplitude() : -1,
                isTtsSpeakingActorId: isPlaying ? ttsSpeakingActorId : null,
                onCustomImageReady: () => {
                  imageVersionRef.current += 1;
                  setImageTick((v) => v + 1);
                },
              }
            );
            ctx.restore();
          }
        }
        rafId = window.requestAnimationFrame(drawFrame);
      };
      rafId = window.requestAnimationFrame(drawFrame);
      return () => window.cancelAnimationFrame(rafId);
    }, [
      stageSize.w,
      stageSize.h,
      scene,
      localTime,
      isPlaying,
      selectedActorId,
      pickMotionTarget,
      getLipSyncAmplitude,
      ttsSpeakingActorId,
    ]);

    // Convert pointer client coordinates to stage-local coordinates
    const toStageCoords = useCallback(
      (clientX: number, clientY: number) => {
        const canvas = canvasRef.current;
        if (!canvas) return { sx: 0, sy: 0, nx: 0.5, ny: 0.5 };
        const rect = canvas.getBoundingClientRect();
        const sx = ((clientX - rect.left) / Math.max(1, rect.width)) * stageSize.w;
        const sy = ((clientY - rect.top) / Math.max(1, rect.height)) * stageSize.h;
        return {
          sx,
          sy,
          nx: Math.max(0.05, Math.min(0.95, sx / Math.max(1, stageSize.w))),
          ny: Math.max(0.18, Math.min(0.96, sy / Math.max(1, stageSize.h))),
        };
      },
      [stageSize.w, stageSize.h]
    );

    const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
      if (isPlaying) return;
      const { sx, sy, nx, ny } = toStageCoords(e.clientX, e.clientY);

      activeTouchesRef.current.set(e.pointerId, { x: sx, y: sy });
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // ignore
      }

      // 2-finger pinch-to-resize on selected actor
      if (activeTouchesRef.current.size === 2 && selectedActorId) {
        const pts = Array.from(activeTouchesRef.current.values());
        const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
        const actor = scene.actors.find((a) => a.id === selectedActorId);
        if (actor && dist > 8) {
          pinchInitRef.current = {
            actorId: actor.id,
            dist,
            scale: actor.scale || 1,
          };
          dragStateRef.current = null;
          return;
        }
      }

      // If user clicked "Pick Walk Destination B" mode, set destination directly
      if (pickMotionTarget && selectedActorId && onSetMotionTarget) {
        onSetMotionTarget(selectedActorId, nx, ny);
        return;
      }

      // 1. Check selected actor's corner resize handle first
      if (selectedActorId) {
        const selHit = hitsRef.current.find((h) => h.actorId === selectedActorId);
        if (selHit) {
          const pad = 6;
          const kx = selHit.bounds.x + selHit.bounds.w + pad;
          const ky = selHit.bounds.y + selHit.bounds.h + pad;
          const distToKnob = Math.hypot(sx - kx, sy - ky);
          if (distToKnob <= Math.max(22, selHit.handleR * 2)) {
            const actor = scene.actors.find((a) => a.id === selectedActorId);
            if (actor) {
              const cx = actor.x * stageSize.w;
              const cy = actor.y * stageSize.h;
              dragStateRef.current = {
                mode: 'scale',
                actorId: actor.id,
                startPointerX: sx,
                startPointerY: sy,
                origX: actor.x,
                origY: actor.y,
                origScale: actor.scale || 1,
                centerStageX: cx,
                centerStageY: cy,
                origDist: Math.max(24, Math.hypot(sx - cx, sy - cy)),
              };
              return;
            }
          }
        }
      }

      // 2. Hit-test actors top-to-bottom (reverse of painter's draw order)
      let matchedId: string | null = null;
      for (let i = hitsRef.current.length - 1; i >= 0; i--) {
        const h = hitsRef.current[i];
        const pad = 10;
        if (
          sx >= h.bounds.x - pad &&
          sx <= h.bounds.x + h.bounds.w + pad &&
          sy >= h.bounds.y - pad &&
          sy <= h.bounds.y + h.bounds.h + pad
        ) {
          matchedId = h.actorId;
          break;
        }
      }

      if (!matchedId) {
        onSelectActor(null);
        dragStateRef.current = null;
        return;
      }

      onSelectActor(matchedId);
      const actor = scene.actors.find((a) => a.id === matchedId);
      if (actor) {
        dragStateRef.current = {
          mode: 'move',
          actorId: actor.id,
          startPointerX: sx,
          startPointerY: sy,
          origX: actor.x,
          origY: actor.y,
          origScale: actor.scale || 1,
          centerStageX: actor.x * stageSize.w,
          centerStageY: actor.y * stageSize.h,
          origDist: 1,
        };
      }
    };

    const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
      if (isPlaying) return;
      const { sx, sy } = toStageCoords(e.clientX, e.clientY);

      if (activeTouchesRef.current.has(e.pointerId)) {
        activeTouchesRef.current.set(e.pointerId, { x: sx, y: sy });
      }

      // Handle 2-finger pinch scale
      if (activeTouchesRef.current.size === 2 && pinchInitRef.current) {
        const pts = Array.from(activeTouchesRef.current.values());
        const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
        const factor = dist / Math.max(8, pinchInitRef.current.dist);
        const nextScale = Math.max(
          0.35,
          Math.min(2.5, Number((pinchInitRef.current.scale * factor).toFixed(2)))
        );
        onScaleActor(pinchInitRef.current.actorId, nextScale);
        return;
      }

      const drag = dragStateRef.current;
      if (!drag) return;

      if (drag.mode === 'move') {
        const dx = (sx - drag.startPointerX) / Math.max(1, stageSize.w);
        const dy = (sy - drag.startPointerY) / Math.max(1, stageSize.h);
        const nextX = Math.max(0.05, Math.min(0.95, Number((drag.origX + dx).toFixed(4))));
        const nextY = Math.max(0.18, Math.min(0.96, Number((drag.origY + dy).toFixed(4))));
        onMoveActor(drag.actorId, nextX, nextY);
      } else if (drag.mode === 'scale') {
        const curDist = Math.max(
          16,
          Math.hypot(sx - drag.centerStageX, sy - drag.centerStageY)
        );
        const factor = curDist / drag.origDist;
        const nextScale = Math.max(
          0.35,
          Math.min(2.5, Number((drag.origScale * factor).toFixed(2)))
        );
        onScaleActor(drag.actorId, nextScale);
      }
    };

    const handlePointerUpOrCancel = (e: React.PointerEvent<HTMLCanvasElement>) => {
      activeTouchesRef.current.delete(e.pointerId);
      if (activeTouchesRef.current.size < 2) {
        pinchInitRef.current = null;
      }
      if (activeTouchesRef.current.size === 0) {
        dragStateRef.current = null;
      }
    };

    useImperativeHandle(
      ref,
      () => ({
        captureThumbnail: () => {
          const canvas = canvasRef.current;
          if (!canvas) return '';
          try {
            return canvas.toDataURL('image/png');
          } catch {
            return '';
          }
        },
        startVideoCapture: ({
          scenes,
          totalDuration,
          aspectRatio: ratio,
          projectName,
          audioStream,
          onStoryAudioCue,
          onProgress,
        }) => {
          const { w, h } = getExportDimensions(ratio);
          const offscreen = document.createElement('canvas');
          offscreen.width = w;
          offscreen.height = h;
          const ctx = offscreen.getContext('2d');

          const slug =
            (projectName || 'jit-cartoon')
              .trim()
              .toLowerCase()
              .replace(/[^a-z0-9]+/g, '-')
              .replace(/^-|-$/g, '') || 'jit-cartoon';
          const fileName = `${slug}-1080p.webm`;

          if (!ctx) {
            onProgress({
              active: false,
              progress: 0,
              statusText: 'Canvas context unavailable for video export.',
              downloadUrl: null,
              fileName,
            });
            return { cancel: () => {} };
          }

          const stream = offscreen.captureStream(60);
          if (audioStream) {
            audioStream.getAudioTracks().forEach((tr) => stream.addTrack(tr));
          }

          const mime = MediaRecorder.isTypeSupported('video/webm;codecs=vp9,opus')
            ? 'video/webm;codecs=vp9,opus'
            : MediaRecorder.isTypeSupported('video/webm;codecs=vp8,opus')
              ? 'video/webm;codecs=vp8,opus'
              : 'video/webm';

          const recorder = new MediaRecorder(stream, {
            mimeType: mime,
            videoBitsPerSecond: 12_000_000,
          });
          const chunks: BlobPart[] = [];
          let cancelled = false;
          let rafId = 0;

          recorder.ondataavailable = (ev) => {
            if (ev.data && ev.data.size > 0) chunks.push(ev.data);
          };

          recorder.onstop = () => {
            if (cancelled) return;
            const blob = new Blob(chunks, { type: mime });
            const url = URL.createObjectURL(blob);
            onProgress({
              active: false,
              progress: 1,
              statusText: '1080p HD Cartoon ready to download!',
              downloadUrl: url,
              fileName,
            });
          };

          recorder.start(250);
          const startedAt = performance.now();
          let lastSceneIndex = -1;

          const stepExport = () => {
            if (cancelled) return;
            const elapsed = (performance.now() - startedAt) / 1000;
            const clamped = Math.min(totalDuration, elapsed);

            // Resolve active scene & local time
            let acc = 0;
            let sceneIdx = scenes.length - 1;
            let sceneLocalTime = 0;
            for (let i = 0; i < scenes.length; i++) {
              const dur = scenes[i].duration;
              if (clamped <= acc + dur || i === scenes.length - 1) {
                sceneIdx = i;
                sceneLocalTime = Math.max(0, clamped - acc);
                break;
              }
              acc += dur;
            }

            if (sceneIdx !== lastSceneIndex) {
              lastSceneIndex = sceneIdx;
              onStoryAudioCue(sceneIdx, scenes[sceneIdx]);
            }

            renderSceneAtTime(ctx, w, h, scenes[sceneIdx], sceneLocalTime, {
              isEditing: false,
              selectedActorId: null,
              lipSyncAmplitude: getLipSyncAmplitude(),
            });

            const pct = Math.min(0.99, clamped / Math.max(0.1, totalDuration));
            onProgress({
              active: true,
              progress: pct,
              statusText: `Recording Scene ${sceneIdx + 1} of ${scenes.length} (${w}×${h})...`,
              downloadUrl: null,
              fileName,
            });

            if (elapsed >= totalDuration) {
              try {
                recorder.stop();
              } catch {
                // ignore
              }
              return;
            }
            rafId = window.requestAnimationFrame(stepExport);
          };

          rafId = window.requestAnimationFrame(stepExport);

          return {
            cancel: () => {
              cancelled = true;
              window.cancelAnimationFrame(rafId);
              if (recorder.state !== 'inactive') {
                recorder.stop();
              }
              onProgress({
                active: false,
                progress: 0,
                statusText: '',
                downloadUrl: null,
                fileName,
              });
            },
          };
        },
      }),
      [getLipSyncAmplitude]
    );

    return (
      <div
        ref={outerRef}
        className="w-full h-full flex items-center justify-center bg-[#06080D] p-1 sm:p-2 overflow-hidden select-none"
      >
        <div
          style={{ width: `${stageSize.w}px`, height: `${stageSize.h}px` }}
          className={`relative rounded-lg overflow-hidden shadow-[0_8px_36px_rgba(0,0,0,0.65)] ring-1 ring-white/12 ${
            pickMotionTarget ? 'cursor-crosshair ring-sky-400' : 'cursor-pointer'
          }`}
        >
          <canvas
            ref={canvasRef}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUpOrCancel}
            onPointerCancel={handlePointerUpOrCancel}
            style={{ width: '100%', height: '100%', display: 'block', touchAction: 'none' }}
          />
        </div>
      </div>
    );
  }
);
