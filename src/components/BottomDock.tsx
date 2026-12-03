import React, { useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowLeftRight,
  ArrowRight,
  ArrowUp,
  Check,
  Image as ImageIcon,
  Layers,
  Maximize2,
  Mic,
  Move,
  Music,
  Navigation,
  Smile,
  Sparkles,
  Square,
  Trash2,
  Upload,
  Volume2,
  X,
} from 'lucide-react';
import {
  Animation2DState,
  BACKGROUND_META,
  BackgroundId,
  CHARACTER_2D_META,
  CHARACTER_ANIMATIONS_2D,
  CHARACTER_KINDS_LIST,
  Character2DKind,
  CustomBackground2D,
  EXPRESSIONS_2D,
  Expression2D,
  PROP_2D_META,
  PROP_ANIMATIONS_2D,
  PROP_KINDS_LIST,
  Prop2DKind,
  Scene2D,
  SceneActor2D,
} from '../types/studio2d';
import { getBackgroundThumbnailDataUrl } from '../canvas2d/backgrounds2d';
import { getActor2DThumbnailDataUrl } from '../canvas2d/characters2d';
import { MicRecordingSession, startMicRecording } from '../utils/audioManager';

export type DockTab =
  | 'library'
  | 'scene'
  | 'activity'
  | 'move'
  | 'flipSize'
  | 'voice'
  | null;

interface BottomDockProps {
  activeTab: DockTab;
  scene: Scene2D;
  selectedActor: SceneActor2D | null;
  pickMotionTarget: boolean;
  onSetActiveTab: (tab: DockTab) => void;
  onSelectActor: (id: string) => void;
  onSpawnCharacter: (kind: Character2DKind) => void;
  onSpawnProp: (kind: Prop2DKind) => void;
  onUpdateScene: (patch: Partial<Scene2D>) => void;
  onUpdateActor: (actorId: string, patch: Partial<SceneActor2D>) => void;
  onNudgeActor: (actorId: string, dx: number, dy: number) => void;
  onTogglePickMotionTarget: (active: boolean) => void;
  onPreviewTTS: (text: string) => void;
  onDeleteSelectedActor: () => void;
}

const ALL_BACKGROUNDS = Object.keys(BACKGROUND_META) as BackgroundId[];

export function BottomDock({
  activeTab,
  scene,
  selectedActor,
  pickMotionTarget,
  onSetActiveTab,
  onSelectActor,
  onSpawnCharacter,
  onSpawnProp,
  onUpdateScene,
  onUpdateActor,
  onNudgeActor,
  onTogglePickMotionTarget,
  onPreviewTTS,
  onDeleteSelectedActor,
}: BottomDockProps) {
  const [libraryFilter, setLibraryFilter] = useState<'characters' | 'props'>(
    'characters'
  );
  const bgFileRef = useRef<HTMLInputElement>(null);
  const voiceAudioRef = useRef<HTMLInputElement>(null);
  const bgmAudioRef = useRef<HTMLInputElement>(null);

  const micSessionRef = useRef<MicRecordingSession | null>(null);
  const micTimerRef = useRef<number | null>(null);
  const [isRecording, setIsRecording] = useState(false);
  const [recSeconds, setRecSeconds] = useState(0);
  const [micError, setMicError] = useState<string | null>(null);

  const bgThumbs = useMemo(() => {
    const map: Record<string, string> = {};
    if (typeof document === 'undefined') return map;
    for (const id of ALL_BACKGROUNDS) {
      map[id] = getBackgroundThumbnailDataUrl(id);
    }
    return map;
  }, []);

  const actorThumbs = useMemo(() => {
    const map: Record<string, string> = {};
    if (typeof document === 'undefined') return map;
    for (const c of CHARACTER_KINDS_LIST) {
      map[`character:${c}`] = getActor2DThumbnailDataUrl('character', c);
    }
    for (const p of PROP_KINDS_LIST) {
      map[`prop:${p}`] = getActor2DThumbnailDataUrl('prop', p);
    }
    return map;
  }, []);

  const handleTabToggle = (tab: Exclude<DockTab, null>) => {
    if (tab !== 'move' && pickMotionTarget) {
      onTogglePickMotionTarget(false);
    }
    onSetActiveTab(activeTab === tab ? null : tab);
  };

  const handleUploadCustomBg = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      const url = typeof reader.result === 'string' ? reader.result : '';
      if (!url) return;
      const customBackground: CustomBackground2D = { url, name: file.name };
      onUpdateScene({ customBackground });
    };
    reader.readAsDataURL(file);
  };

  const handleUploadAudioFile = (file: File, target: 'voice' | 'bgm') => {
    const url = URL.createObjectURL(file);
    if (target === 'bgm') {
      onUpdateScene({ bgm: { url, name: file.name } });
    } else if (selectedActor) {
      onUpdateActor(selectedActor.id, { audio: { url, name: file.name } });
    } else {
      onUpdateScene({ audio: { url, name: file.name } });
    }
  };

  const handleStartMic = async () => {
    setMicError(null);
    try {
      const session = await startMicRecording();
      micSessionRef.current = session;
      setIsRecording(true);
      setRecSeconds(0);
      micTimerRef.current = window.setInterval(() => {
        setRecSeconds((s) => s + 1);
      }, 1000);
    } catch {
      setMicError('Microphone permission denied or unavailable.');
    }
  };

  const handleStopMic = async () => {
    if (micTimerRef.current !== null) {
      window.clearInterval(micTimerRef.current);
      micTimerRef.current = null;
    }
    setIsRecording(false);
    const session = micSessionRef.current;
    micSessionRef.current = null;
    if (!session) return;
    const res = await session.stop();
    if (!res.url) return;

    const track = {
      url: res.url,
      name: `Mic (${res.durationSec.toFixed(1)}s)`,
      durationSec: res.durationSec,
    };
    if (selectedActor) {
      onUpdateActor(selectedActor.id, {
        audio: track,
        activity:
          selectedActor.actorType === 'character'
            ? 'Talk (Lip-Sync)'
            : selectedActor.activity,
      });
    } else {
      onUpdateScene({ audio: track });
    }
  };

  const availableAnimations: Animation2DState[] =
    selectedActor?.actorType === 'prop'
      ? PROP_ANIMATIONS_2D
      : CHARACTER_ANIMATIONS_2D;

  const currentSwatches =
    selectedActor && selectedActor.actorType === 'character'
      ? CHARACTER_2D_META[selectedActor.kind as Character2DKind]?.swatches || [
          '#3B82F6',
          '#EC4899',
          '#10B981',
          '#F59E0B',
          '#6366F1',
        ]
      : ['#EF4444', '#3B82F6', '#22C55E', '#B45309', '#475569'];

  const renderActorSelectorPills = () => {
    if (scene.actors.length === 0) {
      return (
        <div className="text-xs text-slate-400 flex items-center gap-2 py-1">
          <span>No characters on stage yet — tap LIBRARY to add one.</span>
        </div>
      );
    }
    return (
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
        {scene.actors.map((a) => {
          const active = a.id === selectedActor?.id;
          return (
            <button
              key={a.id}
              type="button"
              onClick={() => onSelectActor(a.id)}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                active
                  ? 'bg-amber-500 text-slate-950 border-amber-400'
                  : 'bg-[#161D2D] text-slate-300 border-white/10 hover:border-white/25'
              }`}
            >
              {a.name}
            </button>
          );
        })}
      </div>
    );
  };

  return (
    <footer className="shrink-0 bg-[#111622] border-t border-white/12 z-30 flex flex-col">
      {/* Docked Sub-Menu Tray (strictly docked below timeline — never on the 2D canvas) */}
      {activeTab !== null && (
        <div className="max-h-[26dvh] min-h-[126px] border-b border-white/10 bg-[#0D121C] flex flex-col overflow-hidden">
          <div className="h-8 px-3 border-b border-white/8 bg-[#121928] flex items-center justify-between gap-2 shrink-0">
            <span className="text-[11px] font-bold uppercase tracking-wider text-amber-300">
              {activeTab === 'library' && '2D Character & Prop Library'}
              {activeTab === 'scene' && 'Scene Backdrop, Duration & Music'}
              {activeTab === 'activity' && 'Activity, Expression & Outfit'}
              {activeTab === 'move' && 'Position & Walk-To Motion Path'}
              {activeTab === 'flipSize' && 'Flip Direction & Scale'}
              {activeTab === 'voice' && 'Dialogue, TTS Voice & Mic Audio'}
            </span>
            <button
              type="button"
              onClick={() => {
                onTogglePickMotionTarget(false);
                onSetActiveTab(null);
              }}
              className="h-6 px-2.5 rounded-md bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-[11px] font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap"
            >
              <Check className="w-3 h-3" />
              <span>Done</span>
            </button>
          </div>

          <div className="p-2.5 overflow-y-auto studio-scroll flex-1 space-y-2.5">
            {/* TAB: LIBRARY */}
            {activeTab === 'library' && (
              <div className="space-y-2">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setLibraryFilter('characters')}
                    className={`px-3 py-1 rounded-lg text-xs font-semibold cursor-pointer ${
                      libraryFilter === 'characters'
                        ? 'bg-amber-500 text-slate-950'
                        : 'bg-[#171F30] text-slate-300'
                    }`}
                  >
                    Characters ({CHARACTER_KINDS_LIST.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setLibraryFilter('props')}
                    className={`px-3 py-1 rounded-lg text-xs font-semibold cursor-pointer ${
                      libraryFilter === 'props'
                        ? 'bg-amber-500 text-slate-950'
                        : 'bg-[#171F30] text-slate-300'
                    }`}
                  >
                    Props ({PROP_KINDS_LIST.length})
                  </button>
                </div>

                {libraryFilter === 'characters' ? (
                  <div className="grid grid-cols-4 sm:grid-cols-7 gap-2">
                    {CHARACTER_KINDS_LIST.map((kind) => {
                      const meta = CHARACTER_2D_META[kind];
                      const thumb = actorThumbs[`character:${kind}`];
                      return (
                        <button
                          key={kind}
                          type="button"
                          onClick={() => onSpawnCharacter(kind)}
                          className="p-1.5 rounded-xl bg-[#151D2E] hover:bg-[#1E2A42] border border-white/10 hover:border-amber-400/60 flex flex-col items-center gap-1 cursor-pointer transition-colors"
                        >
                          <div className="w-11 h-11 rounded-lg bg-[#0B1019] flex items-center justify-center overflow-hidden">
                            {thumb && (
                              <img
                                src={thumb}
                                alt={meta.label}
                                className="w-full h-full object-contain"
                              />
                            )}
                          </div>
                          <span className="text-[10px] font-semibold text-slate-100 truncate w-full text-center">
                            {meta.label}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <div className="grid grid-cols-4 sm:grid-cols-8 gap-2">
                    {PROP_KINDS_LIST.map((kind) => {
                      const meta = PROP_2D_META[kind];
                      const thumb = actorThumbs[`prop:${kind}`];
                      return (
                        <button
                          key={kind}
                          type="button"
                          onClick={() => onSpawnProp(kind)}
                          className="p-1.5 rounded-xl bg-[#151D2E] hover:bg-[#1E2A42] border border-white/10 hover:border-amber-400/60 flex flex-col items-center gap-1 cursor-pointer transition-colors"
                        >
                          <div className="w-11 h-11 rounded-lg bg-[#0B1019] flex items-center justify-center overflow-hidden">
                            {thumb && (
                              <img
                                src={thumb}
                                alt={meta.label}
                                className="w-full h-full object-contain"
                              />
                            )}
                          </div>
                          <span className="text-[10px] font-semibold text-slate-100 truncate w-full text-center">
                            {meta.label}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* TAB: SCENE */}
            {activeTab === 'scene' && (
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    ref={bgFileRef}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) handleUploadCustomBg(f);
                      e.target.value = '';
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => bgFileRef.current?.click()}
                    className="h-8 px-3 rounded-lg bg-sky-500/18 hover:bg-sky-500/28 border border-sky-400/40 text-xs font-semibold text-sky-200 flex items-center gap-1.5 cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>Upload Custom BG Image</span>
                  </button>
                  {scene.customBackground && (
                    <button
                      type="button"
                      onClick={() => onUpdateScene({ customBackground: null })}
                      className="h-8 px-2.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 text-xs text-rose-300 flex items-center gap-1 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                      <span>Clear Custom BG</span>
                    </button>
                  )}

                  <div className="flex items-center gap-2 ml-auto bg-[#151D2E] px-2.5 py-1 rounded-lg border border-white/10">
                    <span className="text-[11px] text-slate-300 whitespace-nowrap">
                      Duration: <strong className="text-amber-300">{scene.duration}s</strong>
                    </span>
                    <input
                      type="range"
                      min={2}
                      max={30}
                      step={1}
                      value={scene.duration}
                      onChange={(e) =>
                        onUpdateScene({ duration: Number(e.target.value) })
                      }
                      className="w-24 accent-amber-500 cursor-pointer"
                    />
                  </div>
                </div>

                {/* Background Thumbnail Strip */}
                <div className="grid grid-cols-5 sm:grid-cols-10 gap-1.5">
                  {ALL_BACKGROUNDS.map((bgId) => {
                    const active =
                      !scene.customBackground && scene.backgroundId === bgId;
                    const thumb = bgThumbs[bgId];
                    return (
                      <button
                        key={bgId}
                        type="button"
                        onClick={() =>
                          onUpdateScene({
                            backgroundId: bgId,
                            customBackground: null,
                          })
                        }
                        className={`rounded-lg overflow-hidden border text-left cursor-pointer ${
                          active
                            ? 'border-amber-400 ring-1 ring-amber-400'
                            : 'border-white/10 hover:border-white/30'
                        }`}
                      >
                        <div className="aspect-video w-full bg-[#090D16]">
                          {thumb && (
                            <img
                              src={thumb}
                              alt={BACKGROUND_META[bgId].label}
                              className="w-full h-full object-cover"
                            />
                          )}
                        </div>
                        <div className="px-1 py-0.5 text-[9px] font-medium text-slate-200 truncate text-center bg-[#151D2E]">
                          {BACKGROUND_META[bgId].label}
                        </div>
                      </button>
                    );
                  })}
                </div>

                {/* Background Music (BGM) */}
                <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-white/8">
                  <input
                    ref={bgmAudioRef}
                    type="file"
                    accept="audio/*"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) handleUploadAudioFile(f, 'bgm');
                      e.target.value = '';
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => bgmAudioRef.current?.click()}
                    className="h-8 px-2.5 rounded-lg bg-violet-500/18 hover:bg-violet-500/28 border border-violet-400/40 text-xs font-medium text-violet-200 flex items-center gap-1.5 cursor-pointer"
                  >
                    <Music className="w-3.5 h-3.5" />
                    <span>
                      {scene.bgm ? `BGM: ${scene.bgm.name}` : 'Add Background Music'}
                    </span>
                  </button>
                  {scene.bgm && (
                    <>
                      <div className="flex items-center gap-1.5 text-[11px] text-slate-300">
                        <Volume2 className="w-3.5 h-3.5 text-violet-300" />
                        <input
                          type="range"
                          min={0}
                          max={1}
                          step={0.05}
                          value={scene.bgmVolume ?? 0.35}
                          onChange={(e) =>
                            onUpdateScene({ bgmVolume: Number(e.target.value) })
                          }
                          className="w-20 accent-violet-400 cursor-pointer"
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() => onUpdateScene({ bgm: null })}
                        className="p-1.5 rounded-lg bg-rose-500/15 text-rose-300 cursor-pointer"
                        title="Remove BGM"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </>
                  )}
                </div>
              </div>
            )}

            {/* TAB: ACTIVITY */}
            {activeTab === 'activity' && (
              <div className="space-y-2">
                {renderActorSelectorPills()}
                {selectedActor && (
                  <>
                    <div className="flex flex-wrap gap-1.5">
                      {availableAnimations.map((anim) => {
                        const active = selectedActor.activity === anim;
                        return (
                          <button
                            key={anim}
                            type="button"
                            onClick={() =>
                              onUpdateActor(selectedActor.id, { activity: anim })
                            }
                            className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer transition-colors ${
                              active
                                ? 'bg-amber-500 text-slate-950 border-amber-400'
                                : 'bg-[#151D2E] text-slate-200 border-white/10 hover:border-white/30'
                            }`}
                          >
                            {anim}
                          </button>
                        );
                      })}
                    </div>

                    <div className="flex flex-wrap items-center gap-3 pt-1">
                      {selectedActor.actorType === 'character' && (
                        <div className="flex items-center gap-1">
                          <Smile className="w-3.5 h-3.5 text-sky-400 mr-0.5" />
                          {EXPRESSIONS_2D.map((exp: Expression2D) => (
                            <button
                              key={exp}
                              type="button"
                              onClick={() =>
                                onUpdateActor(selectedActor.id, { expression: exp })
                              }
                              className={`px-2 py-1 rounded-md text-[11px] font-medium border cursor-pointer ${
                                selectedActor.expression === exp
                                  ? 'bg-sky-500/25 border-sky-400 text-sky-100'
                                  : 'bg-[#151D2E] border-white/10 text-slate-300'
                              }`}
                            >
                              {exp}
                            </button>
                          ))}
                        </div>
                      )}

                      <div className="flex items-center gap-1.5 bg-[#151D2E] px-2.5 py-1 rounded-lg border border-white/10">
                        <span className="text-[11px] text-slate-300">
                          Speed <strong className="text-amber-300">{selectedActor.speed.toFixed(1)}x</strong>
                        </span>
                        <input
                          type="range"
                          min={0.5}
                          max={2.5}
                          step={0.1}
                          value={selectedActor.speed}
                          onChange={(e) =>
                            onUpdateActor(selectedActor.id, {
                              speed: Number(e.target.value),
                            })
                          }
                          className="w-20 accent-amber-500 cursor-pointer"
                        />
                      </div>

                      <div className="flex items-center gap-1.5">
                        {currentSwatches.map((hex) => (
                          <button
                            key={hex}
                            type="button"
                            onClick={() =>
                              onUpdateActor(selectedActor.id, { accentColor: hex })
                            }
                            style={{ backgroundColor: hex }}
                            className={`w-5 h-5 rounded-full border-2 cursor-pointer ${
                              selectedActor.accentColor === hex
                                ? 'border-white scale-110'
                                : 'border-transparent opacity-80'
                            }`}
                            aria-label={`Color ${hex}`}
                          />
                        ))}
                      </div>
                    </div>
                  </>
                )}
              </div>
            )}

            {/* TAB: MOVE & MOTION PATH */}
            {activeTab === 'move' && (
              <div className="space-y-2.5">
                {renderActorSelectorPills()}
                {selectedActor && (
                  <div className="flex flex-wrap items-center gap-2.5">
                    {/* Nudge Arrows */}
                    <div className="flex items-center gap-1 bg-[#151D2E] p-1 rounded-xl border border-white/10">
                      <button
                        type="button"
                        onClick={() => onNudgeActor(selectedActor.id, -0.04, 0)}
                        className="w-8 h-8 rounded-lg bg-[#1F293F] hover:bg-amber-500 hover:text-slate-950 text-slate-200 flex items-center justify-center cursor-pointer"
                        aria-label="Move Left"
                      >
                        <ArrowLeft className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onNudgeActor(selectedActor.id, 0, -0.04)}
                        className="w-8 h-8 rounded-lg bg-[#1F293F] hover:bg-amber-500 hover:text-slate-950 text-slate-200 flex items-center justify-center cursor-pointer"
                        aria-label="Move Up"
                      >
                        <ArrowUp className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onNudgeActor(selectedActor.id, 0, 0.04)}
                        className="w-8 h-8 rounded-lg bg-[#1F293F] hover:bg-amber-500 hover:text-slate-950 text-slate-200 flex items-center justify-center cursor-pointer"
                        aria-label="Move Down"
                      >
                        <ArrowDown className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onNudgeActor(selectedActor.id, 0.04, 0)}
                        className="w-8 h-8 rounded-lg bg-[#1F293F] hover:bg-amber-500 hover:text-slate-950 text-slate-200 flex items-center justify-center cursor-pointer"
                        aria-label="Move Right"
                      >
                        <ArrowRight className="w-4 h-4" />
                      </button>
                    </div>

                    {/* Walk-To / Move-To Keyframe Path */}
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          const enabling = !selectedActor.hasMotionPath;
                          if (enabling) {
                            const defaultDestX =
                              selectedActor.x < 0.5
                                ? Math.min(0.88, selectedActor.x + 0.36)
                                : Math.max(0.12, selectedActor.x - 0.36);
                            onUpdateActor(selectedActor.id, {
                              hasMotionPath: true,
                              moveToX: selectedActor.moveToX ?? defaultDestX,
                              moveToY: selectedActor.moveToY ?? selectedActor.y,
                              activity:
                                selectedActor.activity === 'Idle'
                                  ? 'Walk'
                                  : selectedActor.activity,
                            });
                          } else {
                            onTogglePickMotionTarget(false);
                            onUpdateActor(selectedActor.id, {
                              hasMotionPath: false,
                            });
                          }
                        }}
                        className={`h-8 px-3 rounded-lg border text-xs font-semibold flex items-center gap-1.5 cursor-pointer ${
                          selectedActor.hasMotionPath
                            ? 'bg-sky-500/25 border-sky-400 text-sky-100'
                            : 'bg-[#151D2E] border-white/10 text-slate-200 hover:border-white/30'
                        }`}
                      >
                        <Navigation className="w-3.5 h-3.5 text-sky-400" />
                        <span>
                          {selectedActor.hasMotionPath
                            ? 'Walk-To Path: ON'
                            : 'Add Walk-To Path (A → B)'}
                        </span>
                      </button>

                      {selectedActor.hasMotionPath && (
                        <>
                          <button
                            type="button"
                            onClick={() =>
                              onTogglePickMotionTarget(!pickMotionTarget)
                            }
                            className={`h-8 px-3 rounded-lg text-xs font-semibold cursor-pointer border ${
                              pickMotionTarget
                                ? 'bg-amber-500 text-slate-950 border-amber-400'
                                : 'bg-[#182235] text-amber-200 border-amber-400/40'
                            }`}
                          >
                            {pickMotionTarget
                              ? 'Tap Stage Canvas Now...'
                              : 'Set Destination B on Stage'}
                          </button>

                          <button
                            type="button"
                            onClick={() =>
                              onUpdateActor(selectedActor.id, {
                                hasMotionPath: false,
                                moveToX: undefined,
                                moveToY: undefined,
                              })
                            }
                            className="h-8 px-2.5 rounded-lg bg-rose-500/15 text-rose-300 text-xs cursor-pointer"
                          >
                            Clear Path
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* TAB: FLIP / SIZE */}
            {activeTab === 'flipSize' && (
              <div className="space-y-2.5">
                {renderActorSelectorPills()}
                {selectedActor && (
                  <div className="flex flex-wrap items-center gap-3">
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateActor(selectedActor.id, {
                            flipX: !selectedActor.flipX,
                          })
                        }
                        className="h-9 px-3.5 rounded-xl bg-[#182235] hover:bg-[#22304B] border border-sky-400/40 text-xs font-semibold text-sky-100 flex items-center gap-2 cursor-pointer"
                      >
                        <ArrowLeftRight className="w-4 h-4 text-sky-400" />
                        <span>
                          Facing: {selectedActor.flipX ? 'Left ←' : '→ Right'} (Tap to Flip)
                        </span>
                      </button>
                    </div>

                    <div className="flex items-center gap-2 bg-[#151D2E] px-3 py-1.5 rounded-xl border border-white/10">
                      <Maximize2 className="w-3.5 h-3.5 text-amber-400" />
                      <span className="text-xs text-slate-300 whitespace-nowrap">
                        Size: <strong className="text-amber-300">{selectedActor.scale.toFixed(2)}x</strong>
                      </span>
                      <input
                        type="range"
                        min={0.35}
                        max={2.5}
                        step={0.05}
                        value={selectedActor.scale}
                        onChange={(e) =>
                          onUpdateActor(selectedActor.id, {
                            scale: Number(e.target.value),
                          })
                        }
                        className="w-28 accent-amber-500 cursor-pointer"
                      />
                    </div>

                    <div className="flex items-center gap-1">
                      {[
                        { label: 'Small', s: 0.7 },
                        { label: 'Normal', s: 1.0 },
                        { label: 'Large', s: 1.45 },
                      ].map((p) => (
                        <button
                          key={p.label}
                          type="button"
                          onClick={() =>
                            onUpdateActor(selectedActor.id, { scale: p.s })
                          }
                          className="px-2.5 py-1.5 rounded-lg bg-[#151D2E] hover:bg-[#1F2A40] border border-white/10 text-[11px] font-medium text-slate-200 cursor-pointer"
                        >
                          {p.label}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* TAB: VOICE & DIALOGUE */}
            {activeTab === 'voice' && (
              <div className="space-y-2.5">
                {renderActorSelectorPills()}
                {selectedActor && (
                  <div className="flex flex-col sm:flex-row gap-2">
                    <div className="flex-1 flex items-center gap-1.5">
                      <input
                        type="text"
                        value={selectedActor.dialogue}
                        onChange={(e) =>
                          onUpdateActor(selectedActor.id, {
                            dialogue: e.target.value,
                            activity:
                              e.target.value.trim().length > 0 &&
                              selectedActor.actorType === 'character' &&
                              selectedActor.activity === 'Idle'
                                ? 'Talk (Lip-Sync)'
                                : selectedActor.activity,
                          })
                        }
                        placeholder="Type speech bubble / TTS dialogue..."
                        maxLength={140}
                        className="flex-1 h-9 px-3 rounded-xl bg-[#080B12] border border-white/15 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-amber-400"
                      />
                      <button
                        type="button"
                        disabled={!selectedActor.dialogue.trim()}
                        onClick={() => onPreviewTTS(selectedActor.dialogue)}
                        className="h-9 px-3 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-40 text-slate-950 text-xs font-semibold flex items-center gap-1.5 cursor-pointer shrink-0"
                      >
                        <Volume2 className="w-3.5 h-3.5" />
                        <span>Speak TTS</span>
                      </button>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      {!isRecording ? (
                        <button
                          type="button"
                          onClick={() => void handleStartMic()}
                          className="h-9 px-3 rounded-xl bg-rose-500/20 hover:bg-rose-500/30 border border-rose-400/40 text-rose-200 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                        >
                          <Mic className="w-3.5 h-3.5" />
                          <span>Record Mic</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => void handleStopMic()}
                          className="h-9 px-3 rounded-xl bg-rose-500 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                        >
                          <Square className="w-3.5 h-3.5 fill-current" />
                          <span>Stop ({recSeconds}s)</span>
                        </button>
                      )}

                      <input
                        ref={voiceAudioRef}
                        type="file"
                        accept="audio/*"
                        className="hidden"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (f) handleUploadAudioFile(f, 'voice');
                          e.target.value = '';
                        }}
                      />
                      <button
                        type="button"
                        onClick={() => voiceAudioRef.current?.click()}
                        className="h-9 px-3 rounded-xl bg-[#182235] hover:bg-[#22304B] border border-white/12 text-slate-200 text-xs font-medium flex items-center gap-1.5 cursor-pointer"
                      >
                        <Upload className="w-3.5 h-3.5 text-emerald-400" />
                        <span>Upload MP3/WAV</span>
                      </button>

                      {selectedActor.audio && (
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateActor(selectedActor.id, { audio: null })
                          }
                          className="h-9 px-2.5 rounded-xl bg-rose-500/15 text-rose-300 text-xs cursor-pointer flex items-center gap-1"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Clear Audio</span>
                        </button>
                      )}
                    </div>
                  </div>
                )}
                {micError && (
                  <p className="text-[11px] text-rose-400">{micError}</p>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Main Docked Bottom Icon Toolbar */}
      <nav
        aria-label="2D Studio Tools"
        className="h-14 px-1.5 sm:px-4 flex items-center justify-around sm:justify-center gap-1 sm:gap-3 bg-[#111622] overflow-x-auto no-scrollbar"
      >
        {(
          [
            {
              id: 'library',
              label: 'LIBRARY',
              icon: <Layers className="w-4 h-4" />,
            },
            {
              id: 'scene',
              label: 'SCENE',
              icon: <ImageIcon className="w-4 h-4" />,
            },
            {
              id: 'activity',
              label: 'ACTIVITY',
              icon: <Sparkles className="w-4 h-4" />,
            },
            {
              id: 'move',
              label: 'MOVE',
              icon: <Move className="w-4 h-4" />,
            },
            {
              id: 'flipSize',
              label: 'FLIP / SIZE',
              icon: <ArrowLeftRight className="w-4 h-4" />,
            },
            {
              id: 'voice',
              label: 'VOICE',
              icon: <Mic className="w-4 h-4" />,
            },
          ] as const
        ).map((item) => {
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleTabToggle(item.id)}
              className={`min-w-[54px] sm:min-w-[74px] h-11 px-2 rounded-xl flex flex-col items-center justify-center gap-0.5 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                isActive
                  ? 'bg-amber-500 text-slate-950 font-bold'
                  : 'text-slate-300 hover:bg-white/8 hover:text-white'
              }`}
            >
              {item.icon}
              <span className="text-[9px] sm:text-[10px] tracking-wide font-semibold">
                {item.label}
              </span>
            </button>
          );
        })}

        <button
          type="button"
          disabled={!selectedActor}
          onClick={onDeleteSelectedActor}
          title={selectedActor ? `Delete ${selectedActor.name}` : 'Select an actor to delete'}
          className="min-w-[54px] sm:min-w-[70px] h-11 px-2 rounded-xl flex flex-col items-center justify-center gap-0.5 text-rose-400 hover:bg-rose-500/15 disabled:opacity-35 disabled:cursor-not-allowed transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          <Trash2 className="w-4 h-4" />
          <span className="text-[9px] sm:text-[10px] tracking-wide font-semibold">
            DELETE
          </span>
        </button>
      </nav>
    </footer>
  );
}
