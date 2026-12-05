import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Copy,
  Maximize2,
  Mic,
  Minimize2,
  Music,
  Pause,
  Pencil,
  Play,
  Plus,
  Redo2,
  RefreshCw,
  SkipBack,
  Sparkles,
  Trash2,
  Undo2,
  Users,
  Volume2,
  X,
} from 'lucide-react';
import {
  Animation2DState,
  BACKGROUND_META,
  EFFECTS_2D_META,
  Effect2DId,
  Scene2D,
  SceneActor2D,
  SelectionTarget,
} from '../types/studio2d';

const SHORT_STEP_ACT: Partial<Record<Animation2DState, string>> = {
  'Talk (Lip-Sync)': 'Talk',
  'Fight / Punch': 'Fight',
  'Scared / Shiver': 'Scared',
  'Fall Down': 'Fall',
  'Pray / Namaste': 'Pray',
  'Read Book': 'Read',
  'Phone Call': 'Call',
};

function formatActorTrackLabel(actor: SceneActor2D): string {
  if (actor.steps && actor.steps.length > 1) {
    const seq = actor.steps
      .map((s) => SHORT_STEP_ACT[s.activity] ?? s.activity)
      .join(' → ');
    return `${actor.name} • ${seq}`;
  }
  const single = SHORT_STEP_ACT[actor.activity] ?? actor.activity;
  return `${actor.name} • ${single}${actor.hasMotionPath ? ' →' : ''}`;
}

interface TimelineBarProps {
  scenes: Scene2D[];
  activeSceneId: string;
  selectedActorId: string | null;
  selection: SelectionTarget | null;
  isPlaying: boolean;
  storyElapsed: number;
  totalDuration: number;
  canUndo: boolean;
  canRedo: boolean;
  isFullscreen: boolean;
  noticeText?: string | null;
  rebuildingSceneId?: string | null;
  onUndo: () => void;
  onRedo: () => void;
  onToggleFullscreen: () => void;
  onSelectScene: (id: string) => void;
  onSelectTarget: (target: SelectionTarget) => void;
  onDeleteTarget: (target: SelectionTarget) => void;
  onScrubTimeline: (sec: number) => void;
  onScrubStateChange?: (scrubbing: boolean) => void;
  onOpenAddSceneModal: () => void;
  onDuplicateScene: (id: string) => void;
  onReorderScene: (id: string, dir: -1 | 1) => void;
  onDeleteScene: (id: string) => void;
  onRebuildSceneSame?: (sceneId: string) => void;
  onEditAndRebuildScene?: (sceneId: string) => void;
  onUpdateActorTiming: (
    actorId: string,
    startTime: number,
    endTime: number
  ) => void;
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
  stepDividerFracs?: number[];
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
  stepDividerFracs,
  onClick,
  onChangeRange,
  onDelete,
}: DraggableClipBarProps) {
  const safeDur = Math.max(1, duration);
  const clampedStart = Math.max(0, Math.min(safeDur - 0.4, start));
  const clampedEnd = Math.max(clampedStart + 0.4, Math.min(safeDur, end));
  const leftPx = sceneOffsetPx + clampedStart * pxPerSec;
  const widthPx = Math.max(40, (clampedEnd - clampedStart) * pxPerSec);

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
      className={`group absolute top-1 bottom-1 rounded-lg border flex items-center justify-between px-1.5 text-xs font-medium select-none cursor-grab active:cursor-grabbing overflow-hidden touch-none ${barClass} ${
        selected ? 'ring-2 ring-amber-400 shadow-sm' : ''
      }`}
      title={`${label} (${clampedStart.toFixed(1)}s–${clampedEnd.toFixed(1)}s)`}
    >
      <div
        onPointerDown={(e) => startDrag(e, 'left')}
        aria-label="Trim start time"
        className="relative z-10 w-3.5 h-full -ml-1.5 shrink-0 cursor-ew-resize bg-white/12 hover:bg-amber-400/70 flex items-center justify-center transition-colors"
      >
        <span className="w-0.5 h-4 bg-white/80 rounded-full" />
      </div>

      {stepDividerFracs &&
        stepDividerFracs.map((frac, idx) => (
          <span
            key={idx}
            aria-hidden="true"
            style={{ left: `${Math.round(frac * 100)}%` }}
            className="pointer-events-none absolute top-0.5 bottom-0.5 w-px bg-white/30"
          />
        ))}

      <span className="relative z-10 truncate px-1.5 flex-1 font-semibold">
        {label}
      </span>

      {onDelete && (
        <button
          type="button"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => {
            e.stopPropagation();
            onDelete();
          }}
          title={`Delete ${label}`}
          aria-label={`Delete ${label}`}
          className={`relative z-10 w-6 h-6 rounded-md flex items-center justify-center shrink-0 cursor-pointer mr-1 transition-colors ${
            selected
              ? 'bg-rose-500/35 hover:bg-rose-500 text-rose-100 hover:text-white'
              : 'hover:bg-rose-500/45 text-rose-300 hover:text-white'
          }`}
        >
          <X className="w-3.5 h-3.5" />
        </button>
      )}

      <div
        onPointerDown={(e) => startDrag(e, 'right')}
        aria-label="Trim end time"
        className="relative z-10 w-3.5 h-full -mr-1.5 shrink-0 cursor-ew-resize bg-white/12 hover:bg-amber-400/70 flex items-center justify-center transition-colors"
      >
        <span className="w-0.5 h-4 bg-white/80 rounded-full" />
      </div>
    </div>
  );
}

export function TimelineBar({
  scenes,
  activeSceneId,
  selectedActorId,
  selection,
  isPlaying,
  storyElapsed,
  totalDuration,
  canUndo,
  canRedo,
  isFullscreen,
  noticeText,
  rebuildingSceneId,
  onUndo,
  onRedo,
  onToggleFullscreen,
  onSelectScene,
  onSelectTarget,
  onDeleteTarget,
  onScrubTimeline,
  onScrubStateChange,
  onOpenAddSceneModal,
  onDuplicateScene,
  onReorderScene,
  onDeleteScene,
  onRebuildSceneSame,
  onEditAndRebuildScene,
  onUpdateActorTiming,
  onTogglePlayStory,
  onStopPlayback,
}: TimelineBarProps) {
  const scrollBoxRef = useRef<HTMLDivElement>(null);
  const isProgrammaticScrollRef = useRef(false);
  const isUserDraggingRef = useRef(false);
  const [halfViewportPx, setHalfViewportPx] = useState(180);

  const activeScene = scenes.find((s) => s.id === activeSceneId) || scenes[0];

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
      onScrubTimeline(
        Math.max(0, Math.min(totalDuration, nextLeft / PIXELS_PER_SEC))
      );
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

  const voiceActors = useMemo(
    () =>
      (activeScene?.actors || []).filter(
        (a) =>
          a.dialogue.trim().length > 0 ||
          Boolean(a.audio) ||
          Boolean(a.steps?.some((s) => (s.dialogue || '').trim().length > 0))
      ),
    [activeScene?.actors]
  );

  const handItemActors = useMemo(
    () =>
      (activeScene?.actors || []).filter(
        (a) => a.handItem && a.handItem.id !== 'none'
      ),
    [activeScene?.actors]
  );

  const walkPathActors = useMemo(
    () => (activeScene?.actors || []).filter((a) => Boolean(a.hasMotionPath)),
    [activeScene?.actors]
  );

  const activeSceneEffects = useMemo(
    () => (activeScene?.effects || []) as Effect2DId[],
    [activeScene?.effects]
  );

  return (
    <section
      aria-label="Playback and center-playhead timeline"
      className="h-[28dvh] min-h-[154px] max-h-[240px] shrink-0 flex flex-col bg-[#0E131D] border-t border-white/10 z-20"
    >
      {/* Slim Playback Control Strip */}
      <div className="h-9 shrink-0 px-2.5 sm:px-4 flex items-center justify-between gap-2 border-b border-white/8 bg-[#111622]">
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

        <div className="flex items-center justify-center min-w-0">
          {noticeText ? (
            <span className="text-[11px] font-medium text-amber-300 truncate max-w-[210px] sm:max-w-xs">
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

        <div
          ref={scrollBoxRef}
          onScroll={handleTimelineScroll}
          onPointerDown={handleStartTimelinePan}
          className="w-full h-full overflow-x-auto overflow-y-auto studio-scroll cursor-grab active:cursor-grabbing"
        >
          <div
            className="relative min-h-full"
            style={{
              width: `${totalContentWidthPx + halfViewportPx * 2 + 72}px`,
              paddingLeft: `${halfViewportPx}px`,
              paddingRight: `${halfViewportPx}px`,
            }}
          >
            {/* 1. Time Ruler */}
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

            {/* 2. Scene Clips Track (44px) + '+ Add Scene' Button */}
            <div
              className="relative h-11 border-b border-white/8 flex items-center"
              style={{ width: `${totalContentWidthPx + 120}px` }}
            >
              {sceneLayouts.map(({ scene, index, leftPx, widthPx }) => {
                const isActive = scene.id === activeSceneId;
                const isAiScene = Boolean(scene.aiPromptText?.trim());
                const isRebuildingThis = rebuildingSceneId === scene.id;
                const hasAudio =
                  Boolean(scene.audio) ||
                  Boolean(scene.bgm) ||
                  scene.actors.some((a) => Boolean(a.audio));
                const bgLabel = scene.customBackground
                  ? scene.customBackground.name
                  : BACKGROUND_META[scene.backgroundId].label;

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
                        ? isAiScene
                          ? 'bg-[#1D1B38] border-violet-400 text-amber-200'
                          : 'bg-[#1D263A] border-amber-500/85 text-amber-200'
                        : isAiScene
                          ? 'bg-[#17152B] border-violet-500/45 text-violet-100 hover:border-violet-400/75'
                          : 'bg-[#141A28] border-white/12 text-slate-300 hover:border-white/25'
                    }`}
                  >
                    <div className="min-w-0 flex items-center gap-1">
                      {isAiScene && (
                        <Sparkles className="w-3 h-3 text-violet-300 shrink-0" />
                      )}
                      <span className="text-xs font-bold truncate">
                        {scene.title || `Scene ${index + 1}`}
                      </span>
                      <span className="text-[10px] font-mono-tabular text-amber-400 shrink-0">
                        {scene.duration}s
                      </span>
                      {!isAiScene && (
                        <span className="hidden md:inline text-[10px] text-slate-400 truncate max-w-[90px]">
                          · {bgLabel}
                        </span>
                      )}
                      {hasAudio && (
                        <Volume2 className="w-3 h-3 text-emerald-400 shrink-0" />
                      )}
                    </div>

                    <div className="flex items-center gap-0.5 shrink-0">
                      {isAiScene && onRebuildSceneSame && (
                        <button
                          type="button"
                          disabled={Boolean(rebuildingSceneId)}
                          onPointerDown={(e) => e.stopPropagation()}
                          onClick={(e) => {
                            e.stopPropagation();
                            onRebuildSceneSame(scene.id);
                          }}
                          title="Rebuild (Same Prompt)"
                          aria-label="Rebuild same prompt"
                          className="h-6 px-1.5 rounded bg-violet-500/25 hover:bg-violet-500/45 disabled:opacity-45 text-violet-100 text-[10px] font-semibold flex items-center gap-1 cursor-pointer whitespace-nowrap"
                        >
                          <RefreshCw
                            className={`w-3 h-3 ${isRebuildingThis ? 'animate-spin' : ''}`}
                          />
                          {widthPx >= 250 && (
                            <span className="hidden sm:inline">Rebuild</span>
                          )}
                        </button>
                      )}

                      {isAiScene && onEditAndRebuildScene && (
                        <button
                          type="button"
                          disabled={Boolean(rebuildingSceneId)}
                          onPointerDown={(e) => e.stopPropagation()}
                          onClick={(e) => {
                            e.stopPropagation();
                            onEditAndRebuildScene(scene.id);
                          }}
                          title="Edit & Rebuild"
                          aria-label="Edit and rebuild scene"
                          className="h-6 px-1.5 rounded bg-amber-500/20 hover:bg-amber-500/40 disabled:opacity-45 text-amber-200 text-[10px] font-semibold flex items-center gap-1 cursor-pointer whitespace-nowrap"
                        >
                          <Pencil className="w-3 h-3" />
                          {widthPx >= 285 && (
                            <span className="hidden sm:inline">Edit</span>
                          )}
                        </button>
                      )}

                      {isActive && widthPx >= 150 && (
                        <>
                          <button
                            type="button"
                            disabled={index === 0}
                            onClick={(e) => {
                              e.stopPropagation();
                              onReorderScene(scene.id, -1);
                            }}
                            title="Move scene left"
                            className="p-1 rounded hover:bg-white/10 disabled:opacity-25 text-slate-300 cursor-pointer"
                          >
                            <ChevronLeft className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={index === scenes.length - 1}
                            onClick={(e) => {
                              e.stopPropagation();
                              onReorderScene(scene.id, 1);
                            }}
                            title="Move scene right"
                            className="p-1 rounded hover:bg-white/10 disabled:opacity-25 text-slate-300 cursor-pointer"
                          >
                            <ChevronRight className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onDuplicateScene(scene.id);
                            }}
                            title="Duplicate scene"
                            className="p-1 rounded hover:bg-white/10 text-slate-300 cursor-pointer"
                          >
                            <Copy className="w-3 h-3" />
                          </button>
                          {scenes.length > 1 && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onDeleteScene(scene.id);
                              }}
                              title="Delete scene"
                              className="p-1 rounded hover:bg-rose-500/25 text-slate-300 hover:text-rose-300 cursor-pointer"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          )}
                        </>
                      )}
                    </div>
                  </div>
                );
              })}

              {/* '+ Add Scene' Button -> opens Background Chooser Modal */}
              <button
                type="button"
                onPointerDown={(e) => e.stopPropagation()}
                onClick={onOpenAddSceneModal}
                title="Add New Scene"
                aria-label="Add Scene"
                style={{ left: `${totalContentWidthPx + 8}px` }}
                className="absolute top-1 bottom-1 px-3 rounded-lg border border-dashed border-amber-400/65 bg-[#161E2F] hover:bg-amber-500 hover:text-slate-950 text-amber-300 text-xs font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap transition-colors"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Scene</span>
              </button>
            </div>

            {/* 3. Character, Hand Item, Walk Path, Speech, Effects, & Audio Clip Bars */}
            {activeScene && (
              <div className="py-1 space-y-1">
                {activeScene.actors.map((actor) => {
                  const isActorSelected =
                    selection?.kind === 'actor'
                      ? selection.actorId === actor.id
                      : actor.id === selectedActorId;
                  const clipSpan = Math.max(0.2, actor.endTime - actor.startTime);
                  const stepDividerFracs =
                    actor.steps && actor.steps.length > 1
                      ? actor.steps
                          .slice(1)
                          .map((s) =>
                            Math.max(
                              0.05,
                              Math.min(0.95, (s.startTime - actor.startTime) / clipSpan)
                            )
                          )
                      : undefined;
                  return (
                    <div
                      key={`act-${actor.id}`}
                      className="relative h-10"
                      style={{ width: `${totalContentWidthPx}px` }}
                    >
                      <DraggableClipBar
                        start={actor.startTime}
                        end={actor.endTime}
                        duration={activeScene.duration}
                        sceneOffsetPx={activeSceneOffsetPx}
                        pxPerSec={PIXELS_PER_SEC}
                        label={formatActorTrackLabel(actor)}
                        stepDividerFracs={stepDividerFracs}
                        barClass="bg-sky-500/22 border-sky-400/60 text-sky-100 hover:bg-sky-500/32"
                        selected={isActorSelected}
                        onClick={() =>
                          onSelectTarget({ kind: 'actor', actorId: actor.id })
                        }
                        onChangeRange={(ns, ne) =>
                          onUpdateActorTiming(actor.id, ns, ne)
                        }
                        onDelete={() =>
                          onDeleteTarget({ kind: 'actor', actorId: actor.id })
                        }
                      />
                    </div>
                  );
                })}

                {activeScene.actors.length === 0 && (
                  <div
                    className="h-10 flex items-center gap-2 text-xs text-slate-400 pl-2"
                    style={{ width: `${totalContentWidthPx}px` }}
                  >
                    <Users className="w-3.5 h-3.5" />
                    <span>Tap + Character below to drop characters onto stage</span>
                  </div>
                )}

                {/* Attached Hand Item Clip Rows */}
                {handItemActors.map((actor) => (
                  <div
                    key={`hand-${actor.id}`}
                    className="relative h-8"
                    style={{ width: `${totalContentWidthPx}px` }}
                  >
                    <DraggableClipBar
                      start={actor.startTime}
                      end={actor.endTime}
                      duration={activeScene.duration}
                      sceneOffsetPx={activeSceneOffsetPx}
                      pxPerSec={PIXELS_PER_SEC}
                      label={`🖐️ ${actor.name}: ${actor.handItem?.label || 'Hand Item'}`}
                      barClass="bg-cyan-500/20 border-cyan-400/55 text-cyan-100 hover:bg-cyan-500/30"
                      selected={
                        selection?.kind === 'handItem' &&
                        selection.actorId === actor.id
                      }
                      onClick={() =>
                        onSelectTarget({ kind: 'handItem', actorId: actor.id })
                      }
                      onChangeRange={(ns, ne) =>
                        onUpdateActorTiming(actor.id, ns, ne)
                      }
                      onDelete={() =>
                        onDeleteTarget({ kind: 'handItem', actorId: actor.id })
                      }
                    />
                  </div>
                ))}

                {/* Walk / Run Path Clip Rows */}
                {walkPathActors.map((actor) => (
                  <div
                    key={`path-${actor.id}`}
                    className="relative h-8"
                    style={{ width: `${totalContentWidthPx}px` }}
                  >
                    <DraggableClipBar
                      start={actor.startTime}
                      end={actor.endTime}
                      duration={activeScene.duration}
                      sceneOffsetPx={activeSceneOffsetPx}
                      pxPerSec={PIXELS_PER_SEC}
                      label={`🚶 ${actor.name}: Path A ➔ B (${actor.speed.toFixed(1)}x)`}
                      barClass="bg-amber-500/18 border-amber-400/55 text-amber-100 hover:bg-amber-500/28"
                      selected={
                        selection?.kind === 'walkPath' &&
                        selection.actorId === actor.id
                      }
                      onClick={() =>
                        onSelectTarget({ kind: 'walkPath', actorId: actor.id })
                      }
                      onChangeRange={(ns, ne) =>
                        onUpdateActorTiming(actor.id, ns, ne)
                      }
                      onDelete={() =>
                        onDeleteTarget({ kind: 'walkPath', actorId: actor.id })
                      }
                    />
                  </div>
                ))}

                {/* Turn-by-Turn Story Dialogue Clips */}
                {activeScene.dialogueTurns &&
                  activeScene.dialogueTurns.length > 0 && (
                    <div
                      className="relative h-9"
                      style={{ width: `${totalContentWidthPx}px` }}
                    >
                      {activeScene.dialogueTurns.map((turn, tIdx) => {
                        const speaker = activeScene.actors.find(
                          (a) => a.id === turn.actorId
                        );
                        const langTag =
                          turn.language === 'bn'
                            ? 'বাংলা'
                            : turn.language === 'hi'
                              ? 'हिन्दी'
                              : 'EN';
                        const label = `💬 T${tIdx + 1} ${speaker?.name || 'Speaker'} (${langTag}): ${
                          turn.text.trim() || '...'
                        }`;
                        return (
                          <DraggableClipBar
                            key={`turn-${turn.id}`}
                            start={turn.startTime}
                            end={turn.endTime}
                            duration={activeScene.duration}
                            sceneOffsetPx={activeSceneOffsetPx}
                            pxPerSec={PIXELS_PER_SEC}
                            label={label}
                            barClass="bg-emerald-500/24 border-emerald-400/70 text-emerald-100 hover:bg-emerald-500/34"
                            selected={
                              selection?.kind === 'speech' &&
                              (selection.turnId === turn.id ||
                                (!selection.turnId &&
                                  selection.actorId === turn.actorId))
                            }
                            onClick={() =>
                              onSelectTarget({
                                kind: 'speech',
                                actorId: turn.actorId,
                                turnId: turn.id,
                              })
                            }
                            onChangeRange={() => {
                              // Turn timings are auto-sequenced in Conversation Builder
                            }}
                            onDelete={() =>
                              onDeleteTarget({
                                kind: 'speech',
                                actorId: turn.actorId,
                                turnId: turn.id,
                              })
                            }
                          />
                        );
                      })}
                    </div>
                  )}

                {/* Actor Voice / Speech Bubble Clip Rows */}
                {(!activeScene.dialogueTurns ||
                  activeScene.dialogueTurns.length === 0) &&
                  voiceActors.map((actor) => (
                    <div
                      key={`voice-${actor.id}`}
                      className="relative h-9"
                      style={{ width: `${totalContentWidthPx}px` }}
                    >
                      <DraggableClipBar
                        start={actor.startTime}
                        end={actor.endTime}
                        duration={activeScene.duration}
                        sceneOffsetPx={activeSceneOffsetPx}
                        pxPerSec={PIXELS_PER_SEC}
                        label={`💬 ${actor.name}: ${
                          actor.steps
                            ?.map((s) => (s.dialogue || '').trim())
                            .filter(Boolean)
                            .join(' / ') ||
                          actor.dialogue.trim() ||
                          actor.audio?.name ||
                          'Voice'
                        }`}
                        barClass="bg-emerald-500/20 border-emerald-400/60 text-emerald-100 hover:bg-emerald-500/30"
                        selected={
                          selection?.kind === 'speech' &&
                          selection.actorId === actor.id
                        }
                        onClick={() =>
                          onSelectTarget({ kind: 'speech', actorId: actor.id })
                        }
                        onChangeRange={(ns, ne) =>
                          onUpdateActorTiming(actor.id, ns, ne)
                        }
                        onDelete={() =>
                          onDeleteTarget({ kind: 'speech', actorId: actor.id })
                        }
                      />
                    </div>
                  ))}

                {/* Weather / Effect Clip Rows (Selectable & Deletable) */}
                {activeSceneEffects.map((effId) => {
                  const meta = EFFECTS_2D_META.find((e) => e.id === effId);
                  const isEffSelected =
                    selection?.kind === 'effect' && selection.effectId === effId;
                  return (
                    <div
                      key={`eff-${effId}`}
                      className="relative h-8 flex items-center"
                      style={{ width: `${totalContentWidthPx}px` }}
                    >
                      <div
                        role="button"
                        tabIndex={0}
                        onPointerDown={(e) => e.stopPropagation()}
                        onClick={() =>
                          onSelectTarget({ kind: 'effect', effectId: effId })
                        }
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            onSelectTarget({ kind: 'effect', effectId: effId });
                          }
                        }}
                        style={{
                          left: `${activeSceneOffsetPx}px`,
                          width: `${activeScene.duration * PIXELS_PER_SEC}px`,
                        }}
                        className={`absolute top-0 bottom-0 rounded-lg bg-indigo-500/20 border px-2 flex items-center justify-between gap-1.5 text-xs text-indigo-100 cursor-pointer transition-colors ${
                          isEffSelected
                            ? 'ring-2 ring-amber-400 border-amber-400'
                            : 'border-indigo-400/50 hover:bg-indigo-500/30'
                        }`}
                      >
                        <span className="truncate font-semibold">
                          {meta?.emoji ?? '✨'} {meta?.label ?? effId}
                        </span>
                        <button
                          type="button"
                          onPointerDown={(e) => e.stopPropagation()}
                          onClick={(e) => {
                            e.stopPropagation();
                            onDeleteTarget({ kind: 'effect', effectId: effId });
                          }}
                          title={`Remove ${meta?.label ?? effId}`}
                          aria-label={`Delete ${meta?.label ?? effId}`}
                          className="w-6 h-6 rounded-md hover:bg-rose-500 text-rose-300 hover:text-white flex items-center justify-center shrink-0 cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}

                {/* Scene Narration Track Indicator (Selectable & Deletable) */}
                {activeScene.audio && (
                  <div
                    className="relative h-8 flex items-center"
                    style={{ width: `${totalContentWidthPx}px` }}
                  >
                    <div
                      role="button"
                      tabIndex={0}
                      onPointerDown={(e) => e.stopPropagation()}
                      onClick={() => onSelectTarget({ kind: 'sceneAudio' })}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          onSelectTarget({ kind: 'sceneAudio' });
                        }
                      }}
                      style={{
                        left: `${activeSceneOffsetPx}px`,
                        width: `${activeScene.duration * PIXELS_PER_SEC}px`,
                      }}
                      className={`absolute top-0 bottom-0 rounded-lg bg-emerald-500/18 border px-2 flex items-center justify-between gap-1.5 text-xs text-emerald-100 cursor-pointer transition-colors ${
                        selection?.kind === 'sceneAudio'
                          ? 'ring-2 ring-amber-400 border-amber-400'
                          : 'border-emerald-400/45 hover:bg-emerald-500/28'
                      }`}
                    >
                      <span className="flex items-center gap-1.5 min-w-0 truncate">
                        <Mic className="w-3.5 h-3.5 shrink-0" />
                        <span className="truncate">{activeScene.audio.name}</span>
                      </span>
                      <button
                        type="button"
                        onPointerDown={(e) => e.stopPropagation()}
                        onClick={(e) => {
                          e.stopPropagation();
                          onDeleteTarget({ kind: 'sceneAudio' });
                        }}
                        title="Delete Scene Narration"
                        aria-label="Delete scene narration"
                        className="w-6 h-6 rounded-md hover:bg-rose-500 text-rose-300 hover:text-white flex items-center justify-center shrink-0 cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                )}

                {/* Background Music Track Indicator (Selectable & Deletable) */}
                {activeScene.bgm && (
                  <div
                    className="relative h-8 flex items-center"
                    style={{ width: `${totalContentWidthPx}px` }}
                  >
                    <div
                      role="button"
                      tabIndex={0}
                      onPointerDown={(e) => e.stopPropagation()}
                      onClick={() => onSelectTarget({ kind: 'bgm' })}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          onSelectTarget({ kind: 'bgm' });
                        }
                      }}
                      style={{
                        left: `${activeSceneOffsetPx}px`,
                        width: `${activeScene.duration * PIXELS_PER_SEC}px`,
                      }}
                      className={`absolute top-0 bottom-0 rounded-lg bg-violet-500/18 border px-2 flex items-center justify-between gap-1.5 text-xs text-violet-100 cursor-pointer transition-colors ${
                        selection?.kind === 'bgm'
                          ? 'ring-2 ring-amber-400 border-amber-400'
                          : 'border-violet-400/45 hover:bg-violet-500/28'
                      }`}
                    >
                      <span className="flex items-center gap-1.5 min-w-0 truncate">
                        <Music className="w-3.5 h-3.5 shrink-0" />
                        <span className="truncate">{activeScene.bgm.name}</span>
                      </span>
                      <button
                        type="button"
                        onPointerDown={(e) => e.stopPropagation()}
                        onClick={(e) => {
                          e.stopPropagation();
                          onDeleteTarget({ kind: 'bgm' });
                        }}
                        title="Delete Background Music"
                        aria-label="Delete background music"
                        className="w-6 h-6 rounded-md hover:bg-rose-500 text-rose-300 hover:text-white flex items-center justify-center shrink-0 cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
