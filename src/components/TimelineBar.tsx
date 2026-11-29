import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  ChevronLeft,
  ChevronRight,
  Copy,
  Hand,
  Maximize2,
  Mic,
  Minimize2,
  Pause,
  Play,
  Plus,
  Redo2,
  SkipBack,
  Trash2,
  Undo2,
  Users,
  Volume2,
  X,
} from 'lucide-react';
import {
  CAMERA_PRESETS,
  ENVIRONMENT_META,
  SceneActor,
  SceneData,
} from '../types/studio';

export type ActorTrackField = 'activity' | 'prop' | 'voice';

interface TimelineBarProps {
  scenes: SceneData[];
  activeSceneId: string;
  selectedActorId: string | null;
  isPlaying: boolean;
  storyElapsed: number;
  totalDuration: number;
  canUndo: boolean;
  canRedo: boolean;
  isFullscreen: boolean;
  noticeText?: string | null;
  onUndo: () => void;
  onRedo: () => void;
  onToggleFullscreen: () => void;
  onSelectScene: (id: string) => void;
  onSelectActor: (id: string) => void;
  onScrubTimeline: (sec: number) => void;
  onScrubStateChange?: (scrubbing: boolean) => void;
  onAddScene: () => void;
  onDuplicateScene: (id: string) => void;
  onReorderScene: (id: string, dir: -1 | 1) => void;
  onDeleteScene: (id: string) => void;
  onUpdateActorTiming: (
    actorId: string,
    field: ActorTrackField,
    startTime: number,
    endTime: number
  ) => void;
  onUpdateSceneCameraTiming: (
    sceneId: string,
    startTime: number,
    endTime: number
  ) => void;
  onDeleteActor?: (actorId: string) => void;
  onTogglePlayStory: () => void;
  onStopPlayback: () => void;
}

const PIXELS_PER_SEC = 58;

function formatTimecode(sec: number, showTenths = true): string {
  const clamped = Math.max(0, sec);
  const mins = Math.floor(clamped / 60);
  const rem = clamped - mins * 60;
  if (showTenths) {
    return `${mins}:${rem.toFixed(1).padStart(4, '0')}`;
  }
  return `${mins}:${String(Math.floor(rem)).padStart(2, '0')}`;
}

interface DraggableClipBarProps {
  start: number;
  end: number;
  duration: number;
  sceneOffsetPx: number;
  pxPerSec: number;
  label: string;
  barClass: string;
  selected?: boolean;
  entrancePct?: number;
  exitPct?: number;
  onClick?: () => void;
  onChangeRange: (nextStart: number, nextEnd: number) => void;
  onDelete?: () => void;
}

function DraggableClipBar({
  start,
  end,
  duration,
  sceneOffsetPx,
  pxPerSec,
  label,
  barClass,
  selected,
  entrancePct = 0,
  exitPct = 0,
  onClick,
  onChangeRange,
  onDelete,
}: DraggableClipBarProps) {
  const safeDur = Math.max(1, duration);
  const clampedStart = Math.max(0, Math.min(safeDur - 0.4, start));
  const clampedEnd = Math.max(clampedStart + 0.4, Math.min(safeDur, end));
  const leftPx = sceneOffsetPx + clampedStart * pxPerSec;
  const widthPx = Math.max(36, (clampedEnd - clampedStart) * pxPerSec);

  const startDrag = (
    e: React.PointerEvent<HTMLElement>,
    mode: 'move' | 'left' | 'right'
  ) => {
    e.stopPropagation();
    const originX = e.clientX;
    const origStart = clampedStart;
    const origEnd = clampedEnd;
    const minSpan = 0.4;
    let moved = false;

    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore
    }

    const onMove = (ev: PointerEvent) => {
      const dx = ev.clientX - originX;
      if (Math.abs(dx) > 3) moved = true;
      const dt = dx / pxPerSec;
      const round = (v: number) => Math.round(v * 10) / 10;

      if (mode === 'left') {
        const ns = round(Math.max(0, Math.min(origEnd - minSpan, origStart + dt)));
        onChangeRange(ns, origEnd);
      } else if (mode === 'right') {
        const ne = round(Math.min(safeDur, Math.max(origStart + minSpan, origEnd + dt)));
        onChangeRange(origStart, ne);
      } else {
        const span = origEnd - origStart;
        const ns = Math.max(0, Math.min(safeDur - span, origStart + dt));
        const rStart = round(ns);
        onChangeRange(rStart, round(Math.min(safeDur, rStart + span)));
      }
    };

    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      if (!moved && onClick) onClick();
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  };

  return (
    <div
      style={{ left: `${leftPx}px`, width: `${widthPx}px` }}
      onPointerDown={(e) => startDrag(e, 'move')}
      className={`group absolute top-0.5 bottom-0.5 rounded-md border flex items-center justify-between px-1 text-[10px] font-medium select-none cursor-grab active:cursor-grabbing overflow-hidden touch-none ${barClass} ${
        selected ? 'ring-1 ring-amber-400 shadow-sm' : ''
      }`}
      title={`${label} (${clampedStart.toFixed(1)}s–${clampedEnd.toFixed(1)}s)`}
    >
      {entrancePct > 0 && (
        <div
          className="pointer-events-none absolute left-0 top-0 bottom-0 bg-emerald-400/25 border-r border-emerald-400/50"
          style={{ width: `${Math.min(48, entrancePct)}%` }}
        />
      )}
      {exitPct > 0 && (
        <div
          className="pointer-events-none absolute right-0 top-0 bottom-0 bg-rose-400/25 border-l border-rose-400/50"
          style={{ width: `${Math.min(48, exitPct)}%` }}
        />
      )}

      {/* Left Start Trim Handle */}
      <div
        onPointerDown={(e) => startDrag(e, 'left')}
        aria-label="Trim start time"
        title="Drag to trim start"
        className="relative z-10 w-2.5 h-full -ml-1 shrink-0 cursor-ew-resize bg-white/10 hover:bg-amber-400/60 flex items-center justify-center transition-colors"
      >
        <span className="w-0.5 h-2.5 bg-white/75 rounded-full" />
      </div>

      <span className="relative z-10 truncate px-1 flex-1">{label}</span>

      {onDelete && (
        <button
          type="button"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => {
            e.stopPropagation();
            onDelete();
          }}
          title={`Remove ${label}`}
          aria-label={`Delete ${label}`}
          className="relative z-10 w-4 h-4 rounded hover:bg-rose-500/40 text-slate-300 hover:text-white flex items-center justify-center shrink-0 cursor-pointer mr-0.5"
        >
          <X className="w-2.5 h-2.5" />
        </button>
      )}

      {/* Right End Trim Handle */}
      <div
        onPointerDown={(e) => startDrag(e, 'right')}
        aria-label="Trim end time"
        title="Drag to trim end"
        className="relative z-10 w-2.5 h-full -mr-1 shrink-0 cursor-ew-resize bg-white/10 hover:bg-amber-400/60 flex items-center justify-center transition-colors"
      >
        <span className="w-0.5 h-2.5 bg-white/75 rounded-full" />
      </div>
    </div>
  );
}

export function TimelineBar({
  scenes,
  activeSceneId,
  selectedActorId,
  isPlaying,
  storyElapsed,
  totalDuration,
  canUndo,
  canRedo,
  isFullscreen,
  noticeText,
  onUndo,
  onRedo,
  onToggleFullscreen,
  onSelectScene,
  onSelectActor,
  onScrubTimeline,
  onScrubStateChange,
  onAddScene,
  onDuplicateScene,
  onReorderScene,
  onDeleteScene,
  onUpdateActorTiming,
  onUpdateSceneCameraTiming,
  onDeleteActor,
  onTogglePlayStory,
  onStopPlayback,
}: TimelineBarProps) {
  const scrollBoxRef = useRef<HTMLDivElement>(null);
  const isProgrammaticScrollRef = useRef(false);
  const isUserDraggingRef = useRef(false);
  const [halfViewportPx, setHalfViewportPx] = useState(180);

  const activeScene = scenes.find((s) => s.id === activeSceneId) || scenes[0];

  // Measure horizontal half-viewport so 0:00 and end-of-timeline align cleanly under the fixed center red playhead
  useEffect(() => {
    const el = scrollBoxRef.current;
    if (!el) return;
    const syncHalf = () => {
      setHalfViewportPx(Math.max(80, Math.floor(el.clientWidth / 2)));
    };
    syncHalf();
    const ro = new ResizeObserver(syncHalf);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const totalContentWidthPx = Math.max(
    PIXELS_PER_SEC,
    Math.round(totalDuration * PIXELS_PER_SEC)
  );

  // Sync horizontal scrollLeft whenever storyElapsed changes externally (playback, Stop, scene switch)
  useEffect(() => {
    const el = scrollBoxRef.current;
    if (!el || isUserDraggingRef.current) return;
    const targetLeft = Math.max(
      0,
      Math.min(totalContentWidthPx, storyElapsed * PIXELS_PER_SEC)
    );
    if (Math.abs(el.scrollLeft - targetLeft) > 0.75) {
      isProgrammaticScrollRef.current = true;
      el.scrollLeft = targetLeft;
      window.requestAnimationFrame(() => {
        isProgrammaticScrollRef.current = false;
      });
    }
  }, [storyElapsed, totalContentWidthPx]);

  const handleTimelineScroll = () => {
    if (isProgrammaticScrollRef.current || isPlaying) return;
    const el = scrollBoxRef.current;
    if (!el || totalDuration <= 0) return;
    const nextSec = Math.max(
      0,
      Math.min(totalDuration, el.scrollLeft / PIXELS_PER_SEC)
    );
    onScrubTimeline(nextSec);
  };

  // Mouse-drag horizontal pan/scrub directly on empty ruler/timeline canvas
  const handleStartTimelinePan = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    const el = scrollBoxRef.current;
    if (!el) return;
    isUserDraggingRef.current = true;
    onScrubStateChange?.(true);
    const startX = e.clientX;
    const startScrollLeft = el.scrollLeft;

    const onMove = (ev: PointerEvent) => {
      const dx = ev.clientX - startX;
      const nextLeft = Math.max(
        0,
        Math.min(totalContentWidthPx, startScrollLeft - dx)
      );
      isProgrammaticScrollRef.current = true;
      el.scrollLeft = nextLeft;
      onScrubTimeline(Math.max(0, Math.min(totalDuration, nextLeft / PIXELS_PER_SEC)));
      window.requestAnimationFrame(() => {
        isProgrammaticScrollRef.current = false;
      });
    };

    const onUp = () => {
      isUserDraggingRef.current = false;
      onScrubStateChange?.(false);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  };

  const sceneLayouts = useMemo(() => {
    let accSec = 0;
    return scenes.map((sc, idx) => {
      const startSec = accSec;
      const leftPx = startSec * PIXELS_PER_SEC;
      const widthPx = Math.max(48, sc.duration * PIXELS_PER_SEC);
      accSec += sc.duration;
      return { scene: sc, index: idx, startSec, leftPx, widthPx };
    });
  }, [scenes]);

  const activeSceneLayout =
    sceneLayouts.find((l) => l.scene.id === activeScene?.id) || sceneLayouts[0];
  const activeSceneOffsetPx = activeSceneLayout?.leftPx ?? 0;

  const rulerTicks = useMemo(() => {
    const step = totalDuration > 24 ? 4 : 2;
    const ticks: number[] = [];
    for (let t = 0; t <= totalDuration + 0.01; t += step) {
      ticks.push(Number(t.toFixed(1)));
    }
    return ticks;
  }, [totalDuration]);

  const propActors = useMemo(
    () =>
      (activeScene?.actors || []).filter(
        (a) =>
          (a.heldItemLeft && a.heldItemLeft.itemKind !== 'none') ||
          (a.heldItemRight && a.heldItemRight.itemKind !== 'none')
      ),
    [activeScene?.actors]
  );

  const voiceActors = useMemo(
    () =>
      (activeScene?.actors || []).filter(
        (a) => a.dialogue.trim().length > 0 || Boolean(a.audio)
      ),
    [activeScene?.actors]
  );

  const formatPropLabel = (a: SceneActor) => {
    const parts: string[] = [];
    if (a.heldItemLeft && a.heldItemLeft.itemKind !== 'none') {
      parts.push(`L:${a.heldItemLeft.label}`);
    }
    if (a.heldItemRight && a.heldItemRight.itemKind !== 'none') {
      parts.push(`R:${a.heldItemRight.label}`);
    }
    return `${a.name} · ${parts.join(' ')}`;
  };

  return (
    <section
      aria-label="Playback and center-playhead timeline"
      className="h-[27dvh] min-h-[132px] max-h-[215px] shrink-0 flex flex-col bg-[#0E131D] border-t border-white/10 z-20"
    >
      {/* Slim Playback Control Strip */}
      <div className="h-9 shrink-0 px-2.5 sm:px-4 flex items-center justify-between gap-2 border-b border-white/8 bg-[#111622]">
        {/* Left: Reset |< and Play/Pause ▶ / ❚❚ */}
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={onStopPlayback}
            title="Reset to 0:00.0"
            aria-label="Reset playhead to start"
            className="h-7 w-7 rounded-md bg-[#1A2130] hover:bg-[#242E42] text-slate-200 flex items-center justify-center cursor-pointer transition-colors"
          >
            <SkipBack className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={onTogglePlayStory}
            title={isPlaying ? 'Pause' : 'Play'}
            aria-label={isPlaying ? 'Pause' : 'Play'}
            className="h-7 px-2.5 rounded-md bg-amber-500 hover:bg-amber-400 text-slate-950 flex items-center justify-center gap-1 font-semibold text-xs cursor-pointer transition-colors"
          >
            {isPlaying ? (
              <Pause className="w-3.5 h-3.5 fill-current" />
            ) : (
              <Play className="w-3.5 h-3.5 fill-current" />
            )}
          </button>
        </div>

        {/* Center: Crisp Tabular Timecode (or transient status notice) */}
        <div className="flex items-center justify-center min-w-0">
          {noticeText ? (
            <span className="text-[11px] font-medium text-amber-300 truncate max-w-[200px] sm:max-w-xs">
              {noticeText}
            </span>
          ) : (
            <span className="font-mono-tabular text-xs font-medium text-slate-200 tracking-tight whitespace-nowrap">
              <span className="text-rose-400 font-semibold">
                {formatTimecode(storyElapsed)}
              </span>
              <span className="text-slate-500 mx-1">/</span>
              <span className="text-slate-400">
                {formatTimecode(totalDuration)}
              </span>
            </span>
          )}
        </div>

        {/* Right: Undo, Redo, Fullscreen [ ] */}
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={onUndo}
            disabled={!canUndo}
            title="Undo (Ctrl+Z)"
            aria-label="Undo"
            className="h-7 w-7 rounded-md bg-[#1A2130] hover:bg-[#242E42] disabled:opacity-35 disabled:cursor-not-allowed text-slate-200 flex items-center justify-center cursor-pointer transition-colors"
          >
            <Undo2 className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={onRedo}
            disabled={!canRedo}
            title="Redo (Ctrl+Y)"
            aria-label="Redo"
            className="h-7 w-7 rounded-md bg-[#1A2130] hover:bg-[#242E42] disabled:opacity-35 disabled:cursor-not-allowed text-slate-200 flex items-center justify-center cursor-pointer transition-colors"
          >
            <Redo2 className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={onToggleFullscreen}
            title={isFullscreen ? 'Exit Fullscreen' : 'Enter Fullscreen'}
            aria-label={isFullscreen ? 'Exit Fullscreen' : 'Enter Fullscreen'}
            className={`h-7 w-7 rounded-md flex items-center justify-center cursor-pointer transition-colors ${
              isFullscreen
                ? 'bg-sky-500/20 text-sky-300'
                : 'bg-[#1A2130] hover:bg-[#242E42] text-slate-200'
            }`}
          >
            {isFullscreen ? (
              <Minimize2 className="w-3.5 h-3.5" />
            ) : (
              <Maximize2 className="w-3.5 h-3.5" />
            )}
          </button>
        </div>
      </div>

      {/* Center-Playhead Scrolling Timeline Area */}
      <div className="relative flex-1 min-h-0 bg-[#0A0D14] overflow-hidden">
        {/* Fixed Center Vertical Red Playhead Line */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute top-0 bottom-0 left-1/2 -translate-x-1/2 z-30 flex flex-col items-center"
        >
          <div className="w-2.5 h-2.5 bg-rose-500 border border-white rotate-45 -mt-1 shadow-sm" />
          <div className="w-[2px] flex-1 bg-rose-500 shadow-[0_0_8px_rgba(244,63,94,0.85)]" />
        </div>

        {/* Scrollable Track Container (left/right padding = halfViewportPx so t=0 aligns with center playhead) */}
        <div
          ref={scrollBoxRef}
          onScroll={handleTimelineScroll}
          onPointerDown={handleStartTimelinePan}
          className="w-full h-full overflow-x-auto overflow-y-auto studio-scroll cursor-grab active:cursor-grabbing"
        >
          <div
            className="relative min-h-full"
            style={{
              width: `${totalContentWidthPx + halfViewportPx * 2 + 64}px`,
              paddingLeft: `${halfViewportPx}px`,
              paddingRight: `${halfViewportPx}px`,
            }}
          >
            {/* 1. Time Ruler (0:00, 0:02, 0:04...) */}
            <div
              className="sticky top-0 z-20 h-5 bg-[#0D121B] border-b border-white/10 relative select-none"
              style={{ width: `${totalContentWidthPx}px` }}
            >
              {rulerTicks.map((t) => (
                <div
                  key={t}
                  className="absolute top-0 bottom-0 flex flex-col justify-between"
                  style={{ left: `${t * PIXELS_PER_SEC}px` }}
                >
                  <span className="text-[9px] font-mono-tabular text-slate-400 -translate-x-1/2 pl-0.5 leading-none pt-0.5">
                    {formatTimecode(t, false)}
                  </span>
                  <span className="w-px h-1.5 bg-white/25" />
                </div>
              ))}
            </div>

            {/* 2. Scene Clips Track + End-of-Track '+' Scene Button */}
            <div
              className="relative h-9 border-b border-white/8 flex items-center"
              style={{ width: `${totalContentWidthPx + 56}px` }}
            >
              {sceneLayouts.map(({ scene, index, leftPx, widthPx }) => {
                const isActive = scene.id === activeSceneId;
                const hasAudio =
                  Boolean(scene.audio) ||
                  scene.actors.some((a) => Boolean(a.audio));
                return (
                  <div
                    key={scene.id}
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={() => onSelectScene(scene.id)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        onSelectScene(scene.id);
                      }
                    }}
                    style={{ left: `${leftPx}px`, width: `${widthPx - 2}px` }}
                    className={`absolute top-1 bottom-1 rounded-lg px-2 border flex items-center justify-between gap-1 cursor-pointer transition-colors ${
                      isActive
                        ? 'bg-[#1D263A] border-amber-500/80 text-amber-200'
                        : 'bg-[#141A28] border-white/12 text-slate-300 hover:border-white/25'
                    }`}
                  >
                    <div className="min-w-0 flex items-center gap-1.5">
                      <span className="text-[11px] font-semibold truncate">
                        {scene.title || `Scene ${index + 1}`}
                      </span>
                      <span className="text-[9px] font-mono-tabular text-amber-400 shrink-0">
                        {scene.duration}s
                      </span>
                      <span className="hidden md:inline text-[9px] text-slate-400 truncate">
                        {ENVIRONMENT_META[scene.environment].label}
                      </span>
                      {hasAudio && (
                        <Volume2 className="w-2.5 h-2.5 text-emerald-400 shrink-0" />
                      )}
                    </div>

                    {isActive && widthPx >= 130 && (
                      <div className="flex items-center gap-0.5 shrink-0">
                        <button
                          type="button"
                          disabled={index === 0}
                          onClick={(e) => {
                            e.stopPropagation();
                            onReorderScene(scene.id, -1);
                          }}
                          title="Move scene left"
                          className="p-0.5 rounded hover:bg-white/10 disabled:opacity-25 text-slate-300 cursor-pointer"
                        >
                          <ChevronLeft className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          disabled={index === scenes.length - 1}
                          onClick={(e) => {
                            e.stopPropagation();
                            onReorderScene(scene.id, 1);
                          }}
                          title="Move scene right"
                          className="p-0.5 rounded hover:bg-white/10 disabled:opacity-25 text-slate-300 cursor-pointer"
                        >
                          <ChevronRight className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onDuplicateScene(scene.id);
                          }}
                          title="Duplicate scene"
                          className="p-0.5 rounded hover:bg-white/10 text-slate-300 cursor-pointer"
                        >
                          <Copy className="w-2.5 h-2.5" />
                        </button>
                        {scenes.length > 1 && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onDeleteScene(scene.id);
                            }}
                            title="Delete scene"
                            className="p-0.5 rounded hover:bg-rose-500/25 text-slate-300 hover:text-rose-300 cursor-pointer"
                          >
                            <Trash2 className="w-2.5 h-2.5" />
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}

              {/* '+' Add New Scene Button at the end of the track */}
              <button
                type="button"
                onPointerDown={(e) => e.stopPropagation()}
                onClick={onAddScene}
                title="Add New Scene"
                aria-label="Add New Scene"
                style={{ left: `${totalContentWidthPx + 6}px` }}
                className="absolute top-1 bottom-1 w-9 rounded-lg border border-dashed border-amber-400/55 bg-[#161E2F] hover:bg-amber-500 hover:text-slate-950 text-amber-300 flex items-center justify-center cursor-pointer transition-colors"
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>

            {/* 3. Character & Activity Clip Bars */}
            {activeScene && (
              <div className="py-1 space-y-1">
                {activeScene.actors.map((actor) => {
                  const aStart = actor.startTime ?? 0;
                  const aEnd = actor.endTime ?? activeScene.duration;
                  const aSpan = Math.max(0.4, aEnd - aStart);
                  const trIn =
                    actor.transitions?.entrance &&
                    actor.transitions.entrance !== 'none'
                      ? actor.transitions.entrance
                      : null;
                  const trOut =
                    actor.transitions?.exit && actor.transitions.exit !== 'none'
                      ? actor.transitions.exit
                      : null;
                  const inPct = trIn
                    ? ((actor.transitions?.entranceDuration ?? 0.8) / aSpan) * 100
                    : 0;
                  const outPct = trOut
                    ? ((actor.transitions?.exitDuration ?? 0.8) / aSpan) * 100
                    : 0;
                  return (
                    <div
                      key={`act-${actor.id}`}
                      className="relative h-6"
                      style={{ width: `${totalContentWidthPx}px` }}
                    >
                      <DraggableClipBar
                        start={aStart}
                        end={aEnd}
                        duration={activeScene.duration}
                        sceneOffsetPx={activeSceneOffsetPx}
                        pxPerSec={PIXELS_PER_SEC}
                        label={`${actor.name} · ${actor.animation}`}
                        barClass="bg-sky-500/20 border-sky-400/55 text-sky-100 hover:bg-sky-500/30"
                        selected={actor.id === selectedActorId}
                        entrancePct={inPct}
                        exitPct={outPct}
                        onClick={() => onSelectActor(actor.id)}
                        onChangeRange={(ns, ne) =>
                          onUpdateActorTiming(actor.id, 'activity', ns, ne)
                        }
                        onDelete={
                          onDeleteActor
                            ? () => onDeleteActor(actor.id)
                            : undefined
                        }
                      />
                    </div>
                  );
                })}

                {activeScene.actors.length === 0 && (
                  <div
                    className="h-6 flex items-center gap-1.5 text-[10px] text-slate-500 pl-2"
                    style={{ width: `${totalContentWidthPx}px` }}
                  >
                    <Users className="w-3 h-3" />
                    <span>Tap LIBRARY below to add characters or props</span>
                  </div>
                )}

                {/* Hand Props Clip Row */}
                {propActors.map((actor) => (
                  <div
                    key={`prop-${actor.id}`}
                    className="relative h-5"
                    style={{ width: `${totalContentWidthPx}px` }}
                  >
                    <DraggableClipBar
                      start={actor.propStartTime ?? 0}
                      end={actor.propEndTime ?? activeScene.duration}
                      duration={activeScene.duration}
                      sceneOffsetPx={activeSceneOffsetPx}
                      pxPerSec={PIXELS_PER_SEC}
                      label={formatPropLabel(actor)}
                      barClass="bg-amber-500/20 border-amber-400/60 text-amber-100 hover:bg-amber-500/30"
                      selected={actor.id === selectedActorId}
                      onClick={() => onSelectActor(actor.id)}
                      onChangeRange={(ns, ne) =>
                        onUpdateActorTiming(actor.id, 'prop', ns, ne)
                      }
                    />
                  </div>
                ))}

                {/* Voice / Audio Clip Row */}
                {voiceActors.map((actor) => (
                  <div
                    key={`voice-${actor.id}`}
                    className="relative h-5"
                    style={{ width: `${totalContentWidthPx}px` }}
                  >
                    <DraggableClipBar
                      start={actor.voiceStartTime ?? 0}
                      end={actor.voiceEndTime ?? activeScene.duration}
                      duration={activeScene.duration}
                      sceneOffsetPx={activeSceneOffsetPx}
                      pxPerSec={PIXELS_PER_SEC}
                      label={`${actor.name}: ${
                        actor.dialogue.trim() || actor.audio?.name || 'Voice'
                      }`}
                      barClass="bg-emerald-500/20 border-emerald-400/60 text-emerald-100 hover:bg-emerald-500/30"
                      selected={actor.id === selectedActorId}
                      onClick={() => onSelectActor(actor.id)}
                      onChangeRange={(ns, ne) =>
                        onUpdateActorTiming(actor.id, 'voice', ns, ne)
                      }
                    />
                  </div>
                ))}

                {voiceActors.length === 0 && activeScene.audio && (
                  <div
                    className="relative h-5 flex items-center"
                    style={{ width: `${totalContentWidthPx}px` }}
                  >
                    <div
                      style={{
                        left: `${activeSceneOffsetPx}px`,
                        width: `${activeScene.duration * PIXELS_PER_SEC}px`,
                      }}
                      className="absolute top-0 bottom-0 rounded-md bg-emerald-500/15 border border-emerald-400/45 px-2 flex items-center gap-1 text-[10px] text-emerald-200 truncate"
                    >
                      <Mic className="w-2.5 h-2.5 shrink-0" />
                      <span className="truncate">{activeScene.audio.name}</span>
                    </div>
                  </div>
                )}

                {/* Camera & Zoom Track */}
                <div
                  className="relative h-5"
                  style={{ width: `${totalContentWidthPx}px` }}
                >
                  <DraggableClipBar
                    start={activeScene.cameraStartTime ?? 0}
                    end={activeScene.cameraEndTime ?? activeScene.duration}
                    duration={activeScene.duration}
                    sceneOffsetPx={activeSceneOffsetPx}
                    pxPerSec={PIXELS_PER_SEC}
                    label={`Cam: ${
                      CAMERA_PRESETS[activeScene.cameraPreset || 'wide'].label
                    } · ${
                      activeScene.cameraZoom === 'zoomIn'
                        ? 'Zoom In'
                        : activeScene.cameraZoom === 'zoomOut'
                          ? 'Zoom Out'
                          : 'Static'
                    }`}
                    barClass="bg-violet-500/20 border-violet-400/60 text-violet-100 hover:bg-violet-500/30"
                    onChangeRange={(ns, ne) =>
                      onUpdateSceneCameraTiming(activeScene.id, ns, ne)
                    }
                  />
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Quiet Corner Icon Hints for Tracks */}
        <div className="pointer-events-none absolute left-1.5 bottom-1 flex items-center gap-1.5 opacity-60 text-[9px] text-slate-400">
          <Hand className="w-2.5 h-2.5 text-amber-400" />
          <Mic className="w-2.5 h-2.5 text-emerald-400" />
          <Camera className="w-2.5 h-2.5 text-violet-400" />
        </div>
      </div>
    </section>
  );
}
