import React, {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from 'react';
import { ArrowLeftRight, Expand, Shrink, Sparkles, Trash2 } from 'lucide-react';
import {
  AspectRatioMode,
  BackgroundTransform2D,
  ExportProgress,
  Scene2D,
  SelectionTarget,
} from '../types/studio2d';
import {
  ComputedCamera2D,
  renderSceneAtTime,
  RenderedActorHit,
} from '../canvas2d/stageRenderer';
import { preloadCustomBackgroundImage } from '../canvas2d/backgrounds2d';
import { preloadCustomSpriteImage } from '../canvas2d/characters2d';

export type WalkPathStep = 'start' | 'end' | null;

export interface StageCanvas2DHandle {
  captureThumbnail: () => string;
  startVideoCapture: (opts: {
    scenes: Scene2D[];
    totalDuration: number;
    aspectRatio: AspectRatioMode;
    projectName: string;
    audioStream: MediaStream | null;
    onStoryAudioCue: (sceneIndex: number, scene: Scene2D) => void;
    onStoryTimeTick?: (
      sceneIndex: number,
      scene: Scene2D,
      sceneLocalTime: number
    ) => string | null;
    onProgress: (p: ExportProgress) => void;
  }) => { cancel: () => void };
}

interface StageCanvas2DProps {
  scene: Scene2D;
  aspectRatio: AspectRatioMode;
  selectedActorId: string | null;
  selection: SelectionTarget | null;
  isPlaying: boolean;
  localTime: number;
  walkPathStep: WalkPathStep;
  dragBgMode?: boolean;
  previewCamera?: boolean;
  getLipSyncAmplitude: () => number;
  ttsSpeakingActorId?: string | null;
  onSelectTarget: (target: SelectionTarget | null) => void;
  onMoveActor: (actorId: string, x: number, y: number) => void;
  onMoveMotionTarget: (actorId: string, bx: number, by: number) => void;
  onScaleActor: (actorId: string, scale: number) => void;
  onChangeBackgroundTransform?: (next: BackgroundTransform2D) => void;
  onWalkPathTap?: (
    actorId: string,
    step: 'start' | 'end',
    x: number,
    y: number
  ) => void;
  onQuickFlipActor: (actorId: string) => void;
  onQuickOpenAction: (actorId: string) => void;
  onQuickDeleteSelected: () => void;
  isCanvasMaximized?: boolean;
  onToggleMaximizeCanvas?: () => void;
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
      selection,
      isPlaying,
      localTime,
      walkPathStep,
      dragBgMode = false,
      previewCamera = false,
      getLipSyncAmplitude,
      ttsSpeakingActorId,
      onSelectTarget,
      onMoveActor,
      onMoveMotionTarget,
      onScaleActor,
      onChangeBackgroundTransform,
      onWalkPathTap,
      onQuickFlipActor,
      onQuickOpenAction,
      onQuickDeleteSelected,
      isCanvasMaximized = false,
      onToggleMaximizeCanvas,
    },
    ref
  ) {
    const outerRef = useRef<HTMLDivElement>(null);
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const [stageSize, setStageSize] = useState<{ w: number; h: number }>({
      w: 640,
      h: 360,
    });
    const [pillAnchor, setPillAnchor] = useState<{
      left: number;
      top: number;
    } | null>(null);

    const hitsRef = useRef<RenderedActorHit[]>([]);
    const cameraRef = useRef<ComputedCamera2D>({ zoom: 1, cx: 0.5, cy: 0.5 });
    const dragStateRef = useRef<{
      mode: 'move' | 'scale' | 'motionB' | 'bgPan' | 'bgScale' | 'none';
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
      mode: 'actor' | 'bg';
      actorId: string;
      dist: number;
      scale: number;
    } | null>(null);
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

    // Preload custom background, custom actor sprites, & custom hand items
    useEffect(() => {
      if (scene.customBackground?.url) {
        preloadCustomBackgroundImage(scene.customBackground.url, () => {
          setImageTick((v) => v + 1);
        });
      }
      for (const actor of scene.actors) {
        if (actor.customImageUrl) {
          preloadCustomSpriteImage(actor.customImageUrl, () => {
            setImageTick((v) => v + 1);
          });
        }
        if (actor.handItem?.customImageUrl) {
          preloadCustomSpriteImage(actor.handItem.customImageUrl, () => {
            setImageTick((v) => v + 1);
          });
        }
      }
    }, [scene.customBackground?.url, scene.actors]);

    // Continuous 60fps high-DPI canvas render loop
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
            const hits = renderSceneAtTime(
              ctx,
              stageSize.w,
              stageSize.h,
              scene,
              localTime,
              {
                isEditing: !isPlaying,
                selectedActorId,
                selection,
                pickMotionTarget: walkPathStep !== null,
                lipSyncAmplitude: isPlaying ? getLipSyncAmplitude() : -1,
                isTtsSpeakingActorId: isPlaying ? ttsSpeakingActorId : null,
                effectTime: isPlaying ? localTime : performance.now() / 1000,
                previewCamera,
                onCameraComputed: (cam) => {
                  cameraRef.current = cam;
                },
                onCustomImageReady: () => {
                  setImageTick((v) => v + 1);
                },
              }
            );
            hitsRef.current = hits;
            ctx.restore();

            const stageSelectionActorId =
              selection &&
              (selection.kind === 'actor' ||
                selection.kind === 'handItem' ||
                selection.kind === 'walkPath' ||
                selection.kind === 'speech')
                ? selection.actorId
                : selectedActorId;

            if (!isPlaying && !walkPathStep && stageSelectionActorId) {
              const selHit = hits.find((h) => h.actorId === stageSelectionActorId);
              if (selHit) {
                let targetX = selHit.bounds.x + selHit.bounds.w / 2;
                let targetY = selHit.bounds.y - 46;
                let pillW = 166;

                if (selection?.kind === 'speech' && selHit.bounds.bubbleBounds) {
                  const bb = selHit.bounds.bubbleBounds;
                  targetX = bb.x + bb.w / 2;
                  targetY = bb.y - 44;
                  pillW = 168;
                } else if (
                  selection?.kind === 'handItem' &&
                  selHit.bounds.handBounds
                ) {
                  const hb = selHit.bounds.handBounds;
                  targetX = hb.x + hb.w / 2;
                  targetY = hb.y - 44;
                  pillW = 164;
                } else if (
                  selection?.kind === 'walkPath' &&
                  selHit.motionEndPoint
                ) {
                  targetX = selHit.motionEndPoint.x;
                  targetY = selHit.motionEndPoint.y - selHit.motionEndPoint.r - 44;
                  pillW = 164;
                }

                const clampedLeft = Math.max(
                  6,
                  Math.min(stageSize.w - pillW - 6, targetX - pillW / 2)
                );
                const top = Math.max(6, Math.min(stageSize.h - 46, targetY));
                setPillAnchor((prev) =>
                  prev &&
                  Math.abs(prev.left - clampedLeft) < 0.75 &&
                  Math.abs(prev.top - top) < 0.75
                    ? prev
                    : { left: clampedLeft, top }
                );
              } else {
                setPillAnchor((prev) => (prev === null ? prev : null));
              }
            } else {
              setPillAnchor((prev) => (prev === null ? prev : null));
            }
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
      selection,
      walkPathStep,
      dragBgMode,
      previewCamera,
      getLipSyncAmplitude,
      ttsSpeakingActorId,
    ]);

    const toStageCoords = useCallback(
      (clientX: number, clientY: number) => {
        const canvas = canvasRef.current;
        if (!canvas) {
          return { sx: 0, sy: 0, wx: 0, wy: 0, nx: 0.5, ny: 0.5 };
        }
        const rect = canvas.getBoundingClientRect();
        const sx = ((clientX - rect.left) / Math.max(1, rect.width)) * stageSize.w;
        const sy = ((clientY - rect.top) / Math.max(1, rect.height)) * stageSize.h;
        const cam = cameraRef.current;
        const wx = (sx - stageSize.w / 2) / cam.zoom + cam.cx * stageSize.w;
        const wy = (sy - stageSize.h / 2) / cam.zoom + cam.cy * stageSize.h;
        return {
          sx,
          sy,
          wx,
          wy,
          nx: Math.max(0.05, Math.min(0.95, wx / Math.max(1, stageSize.w))),
          ny: Math.max(0.18, Math.min(0.96, wy / Math.max(1, stageSize.h))),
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

      // Background Pan / Resize / Pinch-to-Zoom mode
      if (dragBgMode && !walkPathStep) {
        const bgT = scene.backgroundTransform || {
          scale: 1,
          offsetX: 0,
          offsetY: 0,
          fitMode: 'custom' as const,
        };
        const curBgScale = Math.max(0.25, Math.min(2.5, bgT.scale ?? 1));
        const bgCx = stageSize.w / 2 + (bgT.offsetX ?? 0) * stageSize.w;
        const bgCy = stageSize.h / 2 + (bgT.offsetY ?? 0) * stageSize.h;
        const halfW = (stageSize.w * curBgScale) / 2;
        const halfH = (stageSize.h * curBgScale) / 2;
        const bgCorners = [
          { x: Math.max(10, Math.min(stageSize.w - 10, bgCx - halfW)), y: Math.max(10, Math.min(stageSize.h - 10, bgCy - halfH)) },
          { x: Math.max(10, Math.min(stageSize.w - 10, bgCx + halfW)), y: Math.max(10, Math.min(stageSize.h - 10, bgCy - halfH)) },
          { x: Math.max(10, Math.min(stageSize.w - 10, bgCx + halfW)), y: Math.max(10, Math.min(stageSize.h - 10, bgCy + halfH)) },
          { x: Math.max(10, Math.min(stageSize.w - 10, bgCx - halfW)), y: Math.max(10, Math.min(stageSize.h - 10, bgCy + halfH)) },
        ];
        const hitBgCorner = bgCorners.some((c) => Math.hypot(sx - c.x, sy - c.y) <= 22);
        if (hitBgCorner && activeTouchesRef.current.size === 1) {
          dragStateRef.current = {
            mode: 'bgScale',
            actorId: '',
            startPointerX: sx,
            startPointerY: sy,
            origX: bgT.offsetX ?? 0,
            origY: bgT.offsetY ?? 0,
            origScale: curBgScale,
            centerStageX: bgCx,
            centerStageY: bgCy,
            origDist: Math.max(24, Math.hypot(sx - bgCx, sy - bgCy)),
          };
          return;
        }
        if (activeTouchesRef.current.size === 2) {
          const pts = Array.from(activeTouchesRef.current.values());
          const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
          if (dist > 8) {
            pinchInitRef.current = {
              mode: 'bg',
              actorId: '',
              dist,
              scale: curBgScale,
            };
            dragStateRef.current = null;
            return;
          }
        }
        dragStateRef.current = {
          mode: 'bgPan',
          actorId: '',
          startPointerX: sx,
          startPointerY: sy,
          origX: bgT.offsetX ?? 0,
          origY: bgT.offsetY ?? 0,
          origScale: curBgScale,
          centerStageX: stageSize.w / 2,
          centerStageY: stageSize.h / 2,
          origDist: 1,
        };
        return;
      }

      // 2-finger pinch-to-resize on selected actor
      if (activeTouchesRef.current.size === 2 && selectedActorId) {
        const pts = Array.from(activeTouchesRef.current.values());
        const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
        const actor = scene.actors.find((a) => a.id === selectedActorId);
        if (actor && dist > 8) {
          pinchInitRef.current = {
            mode: 'actor',
            actorId: actor.id,
            dist,
            scale: actor.scale || 1,
          };
          dragStateRef.current = null;
          return;
        }
      }

      // Guided 2-tap Walk Path mode (Step 1: Start Point, Step 2: Walk-To Destination)
      if (walkPathStep && selectedActorId && onWalkPathTap) {
        onWalkPathTap(selectedActorId, walkPathStep, nx, ny);
        return;
      }

      // 1. Check bright Destination (B) drag handle first on selected actor
      if (selectedActorId) {
        const selHit = hitsRef.current.find((h) => h.actorId === selectedActorId);
        if (selHit?.motionEndPoint) {
          const mp = selHit.motionEndPoint;
          const bHitRadius = Math.max(24, mp.r * 1.9);
          if (Math.hypot(sx - mp.x, sy - mp.y) <= bHitRadius) {
            onSelectTarget({ kind: 'walkPath', actorId: selHit.actorId });
            const actor = scene.actors.find((a) => a.id === selHit.actorId);
            if (actor) {
              dragStateRef.current = {
                mode: 'motionB',
                actorId: actor.id,
                startPointerX: sx,
                startPointerY: sy,
                origX: actor.moveToX ?? actor.x,
                origY: actor.moveToY ?? actor.y,
                origScale: actor.scale || 1,
                centerStageX: mp.x,
                centerStageY: mp.y,
                origDist: 1,
              };
            }
            return;
          }
        }

        // 2. Check all 4 corner resize handles on selected actor
        if (selHit) {
          const hitRadius = Math.max(20, selHit.handleR * 2.1);
          const hitCorner = selHit.corners.some(
            (c) => Math.hypot(sx - c.x, sy - c.y) <= hitRadius
          );
          if (hitCorner) {
            const actor = scene.actors.find((a) => a.id === selectedActorId);
            if (actor) {
              const cam = cameraRef.current;
              const cx = (actor.x * stageSize.w - cam.cx * stageSize.w) * cam.zoom + stageSize.w / 2;
              const cy = ((actor.y - 0.14) * stageSize.h - cam.cy * stageSize.h) * cam.zoom + stageSize.h / 2;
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
                origDist: Math.max(22, Math.hypot(sx - cx, sy - cy)),
              };
              return;
            }
          }
        }
      }

      // 3. Hit-test Speech Bubbles top-to-bottom
      for (let i = hitsRef.current.length - 1; i >= 0; i--) {
        const h = hitsRef.current[i];
        const bb = h.bounds.bubbleBounds;
        if (
          bb &&
          sx >= bb.x - 6 &&
          sx <= bb.x + bb.w + 6 &&
          sy >= bb.y - 6 &&
          sy <= bb.y + bb.h + 6
        ) {
          onSelectTarget({ kind: 'speech', actorId: h.actorId });
          dragStateRef.current = null;
          return;
        }
      }

      // 4. Hit-test Hand Item on already-selected actor so tapping hand item directly selects it
      if (selectedActorId) {
        const selHit = hitsRef.current.find((h) => h.actorId === selectedActorId);
        const hb = selHit?.bounds.handBounds;
        if (
          selHit &&
          hb &&
          sx >= hb.x - 10 &&
          sx <= hb.x + hb.w + 10 &&
          sy >= hb.y - 10 &&
          sy <= hb.y + hb.h + 10
        ) {
          onSelectTarget({ kind: 'handItem', actorId: selHit.actorId });
          dragStateRef.current = null;
          return;
        }
      }

      // 5. Hit-test actors top-to-bottom (front-to-back)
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
        onSelectTarget(null);
        dragStateRef.current = null;
        return;
      }

      onSelectTarget({ kind: 'actor', actorId: matchedId });
      onQuickOpenAction(matchedId);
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
      if (isPlaying || walkPathStep) return;
      const { sx, sy, wx, wy } = toStageCoords(e.clientX, e.clientY);

      if (activeTouchesRef.current.has(e.pointerId)) {
        activeTouchesRef.current.set(e.pointerId, { x: sx, y: sy });
      }

      // Handle 2-finger pinch scale (either background zoom or selected actor size)
      if (activeTouchesRef.current.size === 2 && pinchInitRef.current) {
        const pts = Array.from(activeTouchesRef.current.values());
        const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
        const factor = dist / Math.max(8, pinchInitRef.current.dist);
        if (pinchInitRef.current.mode === 'bg' && onChangeBackgroundTransform) {
          const nextScale = Math.max(
            0.25,
            Math.min(2.5, Number((pinchInitRef.current.scale * factor).toFixed(2)))
          );
          const curBg = scene.backgroundTransform || {
            scale: 1,
            offsetX: 0,
            offsetY: 0,
          };
          onChangeBackgroundTransform({
            ...curBg,
            scale: nextScale,
            fitMode: 'custom',
          });
          return;
        }
        const nextScale = Math.max(
          0.35,
          Math.min(2.5, Number((pinchInitRef.current.scale * factor).toFixed(2)))
        );
        onScaleActor(pinchInitRef.current.actorId, nextScale);
        return;
      }

      const drag = dragStateRef.current;
      if (!drag) return;

      const zoomFactor = Math.max(1, cameraRef.current.zoom);
      if (drag.mode === 'bgScale' && onChangeBackgroundTransform) {
        const curDist = Math.max(
          16,
          Math.hypot(sx - drag.centerStageX, sy - drag.centerStageY)
        );
        const factor = curDist / drag.origDist;
        const nextScale = Math.max(
          0.25,
          Math.min(2.5, Number((drag.origScale * factor).toFixed(2)))
        );
        onChangeBackgroundTransform({
          scale: nextScale,
          offsetX: drag.origX,
          offsetY: drag.origY,
          fitMode: 'custom',
        });
      } else if (drag.mode === 'bgPan' && onChangeBackgroundTransform) {
        const dx = (sx - drag.startPointerX) / (Math.max(1, stageSize.w) * zoomFactor);
        const dy = (sy - drag.startPointerY) / (Math.max(1, stageSize.h) * zoomFactor);
        const nextOx = Math.max(-0.7, Math.min(0.7, Number((drag.origX + dx).toFixed(3))));
        const nextOy = Math.max(-0.7, Math.min(0.7, Number((drag.origY + dy).toFixed(3))));
        onChangeBackgroundTransform({
          scale: drag.origScale,
          offsetX: nextOx,
          offsetY: nextOy,
          fitMode: 'custom',
        });
      } else if (drag.mode === 'move') {
        const dx = (sx - drag.startPointerX) / (Math.max(1, stageSize.w) * zoomFactor);
        const dy = (sy - drag.startPointerY) / (Math.max(1, stageSize.h) * zoomFactor);
        const nextX = Math.max(
          0.05,
          Math.min(0.95, Number((drag.origX + dx).toFixed(4)))
        );
        const nextY = Math.max(
          0.18,
          Math.min(0.96, Number((drag.origY + dy).toFixed(4)))
        );
        onMoveActor(drag.actorId, nextX, nextY);
      } else if (drag.mode === 'motionB') {
        const nextBx = Math.max(
          0.06,
          Math.min(0.94, Number((wx / Math.max(1, stageSize.w)).toFixed(4)))
        );
        const nextBy = Math.max(
          0.18,
          Math.min(0.95, Number((wy / Math.max(1, stageSize.h)).toFixed(4)))
        );
        onMoveMotionTarget(drag.actorId, nextBx, nextBy);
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
          onStoryTimeTick,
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

            const speakingActorId = onStoryTimeTick
              ? onStoryTimeTick(sceneIdx, scenes[sceneIdx], sceneLocalTime)
              : null;

            renderSceneAtTime(ctx, w, h, scenes[sceneIdx], sceneLocalTime, {
              isEditing: false,
              selectedActorId: null,
              lipSyncAmplitude: getLipSyncAmplitude(),
              isTtsSpeakingActorId: speakingActorId,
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
        className="w-full h-full relative flex items-center justify-center bg-[#06080D] p-1 sm:p-2 overflow-hidden select-none"
      >
        {!isPlaying && onToggleMaximizeCanvas && (
          <button
            type="button"
            onClick={onToggleMaximizeCanvas}
            title={isCanvasMaximized ? 'Restore Timeline & Drawer' : 'Maximize Preview Canvas'}
            aria-label={isCanvasMaximized ? 'Restore Canvas Layout' : 'Maximize Canvas'}
            className={`absolute top-2 right-2 z-20 h-7 px-2.5 rounded-full border text-[11px] font-bold flex items-center gap-1 cursor-pointer backdrop-blur-sm transition-colors ${
              isCanvasMaximized
                ? 'bg-amber-500 text-slate-950 border-amber-300 shadow-lg'
                : 'bg-[#111622]/85 hover:bg-[#1C2538] text-slate-200 border-white/15'
            }`}
          >
            {isCanvasMaximized ? (
              <Shrink className="w-3.5 h-3.5" />
            ) : (
              <Expand className="w-3.5 h-3.5 text-amber-300" />
            )}
            <span>{isCanvasMaximized ? 'Restore Layout' : 'Maximize Canvas'}</span>
          </button>
        )}

        <div
          style={{ width: `${stageSize.w}px`, height: `${stageSize.h}px` }}
          className={`relative rounded-lg overflow-hidden shadow-[0_8px_36px_rgba(0,0,0,0.65)] ring-1 ${
            walkPathStep
              ? 'cursor-crosshair ring-sky-400'
              : dragBgMode
                ? 'cursor-move ring-emerald-400'
                : 'cursor-pointer ring-white/12'
          }`}
        >
          <canvas
            ref={canvasRef}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUpOrCancel}
            onPointerCancel={handlePointerUpOrCancel}
            onWheel={(e) => {
              if (!isPlaying && dragBgMode && onChangeBackgroundTransform) {
                e.preventDefault();
                const cur = scene.backgroundTransform || {
                  scale: 1,
                  offsetX: 0,
                  offsetY: 0,
                  fitMode: 'custom' as const,
                };
                const delta = e.deltaY < 0 ? 0.08 : -0.08;
                const nextScale = Math.max(
                  0.25,
                  Math.min(2.5, Number(((cur.scale ?? 1) + delta).toFixed(2)))
                );
                onChangeBackgroundTransform({
                  ...cur,
                  scale: nextScale,
                  fitMode: 'custom',
                });
              }
            }}
            style={{ width: '100%', height: '100%', display: 'block', touchAction: 'none' }}
          />

          {/* Interactive Move/Resize BG visual guide & corner resize handles */}
          {!isPlaying && dragBgMode && !walkPathStep && (() => {
            const bgT = scene.backgroundTransform || {
              scale: 1,
              offsetX: 0,
              offsetY: 0,
            };
            const s = Math.max(0.25, Math.min(2.5, bgT.scale ?? 1));
            const ox = (bgT.offsetX ?? 0) * stageSize.w;
            const oy = (bgT.offsetY ?? 0) * stageSize.h;
            const boxW = stageSize.w * s;
            const boxH = stageSize.h * s;
            const rawLeft = stageSize.w / 2 + ox - boxW / 2;
            const rawTop = stageSize.h / 2 + oy - boxH / 2;
            const left = Math.max(6, Math.min(stageSize.w - 40, rawLeft));
            const top = Math.max(6, Math.min(stageSize.h - 40, rawTop));
            const right = Math.max(left + 32, Math.min(stageSize.w - 6, rawLeft + boxW));
            const bottom = Math.max(top + 32, Math.min(stageSize.h - 6, rawTop + boxH));
            return (
              <div className="pointer-events-none absolute inset-0 z-10">
                <div
                  style={{
                    left: `${left}px`,
                    top: `${top}px`,
                    width: `${right - left}px`,
                    height: `${bottom - top}px`,
                  }}
                  className="absolute border-2 border-dashed border-emerald-400/90 rounded-sm shadow-[0_0_0_1px_rgba(0,0,0,0.45)]"
                >
                  <span className="absolute -top-2 -left-2 w-4 h-4 rounded-full bg-emerald-400 border-2 border-white shadow" />
                  <span className="absolute -top-2 -right-2 w-4 h-4 rounded-full bg-emerald-400 border-2 border-white shadow" />
                  <span className="absolute -bottom-2 -right-2 w-4 h-4 rounded-full bg-emerald-400 border-2 border-white shadow" />
                  <span className="absolute -bottom-2 -left-2 w-4 h-4 rounded-full bg-emerald-400 border-2 border-white shadow" />
                </div>
                <div className="absolute top-2 left-1/2 -translate-x-1/2 px-3 py-1 rounded-full bg-emerald-500/90 text-slate-950 text-[11px] font-extrabold shadow-lg whitespace-nowrap">
                  Move/Resize BG ({Math.round(s * 100)}%) • Drag to Move • Drag Corner / Scroll to Scale
                </div>
              </div>
            );
          })()}

          {/* Floating quick-action & Delete pill directly above any selected stage item */}
          {!isPlaying &&
            !walkPathStep &&
            pillAnchor &&
            (selectedActorId ||
              (selection &&
                (selection.kind === 'speech' ||
                  selection.kind === 'handItem' ||
                  selection.kind === 'walkPath'))) && (
              <div
                style={{
                  left: `${pillAnchor.left}px`,
                  top: `${pillAnchor.top}px`,
                }}
                onPointerDown={(e) => e.stopPropagation()}
                className="absolute z-20 flex items-center gap-1 px-1.5 py-1 rounded-full bg-[#111622]/95 border border-amber-400/55 shadow-lg backdrop-blur-sm"
              >
                {(!selection || selection.kind === 'actor') && selectedActorId ? (
                  <>
                    <button
                      type="button"
                      onClick={() => onQuickFlipActor(selectedActorId)}
                      title="Flip Left / Right"
                      aria-label="Flip character"
                      className="w-8 h-8 rounded-full hover:bg-white/12 text-sky-300 flex items-center justify-center cursor-pointer transition-colors"
                    >
                      <ArrowLeftRight className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onQuickOpenAction(selectedActorId)}
                      title="Character Action & Hand Prop"
                      aria-label="Choose character action and hand prop"
                      className="w-8 h-8 rounded-full hover:bg-white/12 text-amber-300 flex items-center justify-center cursor-pointer transition-colors"
                    >
                      <Sparkles className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={onQuickDeleteSelected}
                      title="Delete Selected"
                      aria-label="Delete selected item"
                      className="h-8 px-2.5 rounded-full bg-rose-500/25 hover:bg-rose-500 text-rose-200 hover:text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Delete</span>
                    </button>
                  </>
                ) : (
                  <>
                    <span className="text-[11px] font-semibold text-amber-200 pl-2 pr-1 whitespace-nowrap">
                      {selection?.kind === 'speech' && 'Speech Bubble'}
                      {selection?.kind === 'handItem' && 'Hand Item'}
                      {selection?.kind === 'walkPath' && 'Walk Path'}
                    </span>
                    <button
                      type="button"
                      onClick={onQuickDeleteSelected}
                      title="Delete Selected"
                      aria-label="Delete selected item"
                      className="h-8 px-2.5 rounded-full bg-rose-500/30 hover:bg-rose-500 text-rose-100 hover:text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Delete</span>
                    </button>
                  </>
                )}
              </div>
            )}
        </div>
      </div>
    );
  }
);
