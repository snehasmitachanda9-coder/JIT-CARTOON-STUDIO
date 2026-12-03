import React, { useMemo, useRef, useState } from 'react';
import {
  Check,
  Footprints,
  Image as ImageIcon,
  Mic,
  Music,
  Plus,
  Route,
  Smile,
  Sparkles,
  Square,
  Trash2,
  Upload,
  UserPlus,
  Volume2,
  X,
} from 'lucide-react';
import {
  Animation2DState,
  BACKGROUND_META,
  BackgroundId,
  CHARACTER_2D_META,
  CHARACTER_KINDS_LIST,
  Character2DKind,
  CustomBackground2D,
  Expression2D,
  PROP_2D_META,
  PROP_KINDS_LIST,
  Prop2DKind,
  Scene2D,
  SceneActor2D,
} from '../types/studio2d';
import { getBackgroundThumbnailDataUrl } from '../canvas2d/backgrounds2d';
import { getActor2DThumbnailDataUrl } from '../canvas2d/characters2d';
import { MicRecordingSession, startMicRecording } from '../utils/audioManager';
import { WalkPathStep } from './StageCanvas2D';

export type DockTab =
  | 'library'
  | 'background'
  | 'action'
  | 'walk'
  | 'voice'
  | null;

interface BottomDockProps {
  activeTab: DockTab;
  scene: Scene2D;
  selectedActor: SceneActor2D | null;
  walkPathStep: WalkPathStep;
  onSetActiveTab: (tab: DockTab) => void;
  onSelectActor: (id: string) => void;
  onSpawnCharacter: (kind: Character2DKind) => void;
  onSpawnProp: (kind: Prop2DKind) => void;
  onUpdateScene: (patch: Partial<Scene2D>) => void;
  onUpdateActor: (actorId: string, patch: Partial<SceneActor2D>) => void;
  onStartWalkPath: () => void;
  onCancelWalkPath: () => void;
  onPreviewTTS: (text: string) => void;
}

const ALL_BACKGROUNDS = Object.keys(BACKGROUND_META) as BackgroundId[];

const QUICK_ACTION_PILLS: Array<{
  label: string;
  kind: 'activity' | 'expression';
  activity?: Animation2DState;
  expression?: Expression2D;
  emoji: string;
}> = [
  { label: 'Idle', kind: 'activity', activity: 'Idle', emoji: '🧍' },
  { label: 'Walk', kind: 'activity', activity: 'Walk', emoji: '🚶' },
  { label: 'Run', kind: 'activity', activity: 'Run', emoji: '🏃' },
  { label: 'Talk', kind: 'activity', activity: 'Talk (Lip-Sync)', emoji: '🗣️' },
  { label: 'Sit', kind: 'activity', activity: 'Sit', emoji: '🪑' },
  { label: 'Wave', kind: 'activity', activity: 'Wave', emoji: '👋' },
  { label: 'Dance', kind: 'activity', activity: 'Dance', emoji: '💃' },
  { label: 'Jump', kind: 'activity', activity: 'Jump', emoji: '⬆️' },
  { label: 'Point', kind: 'activity', activity: 'Point', emoji: '👉' },
  { label: 'Angry', kind: 'expression', expression: 'Angry', emoji: '😠' },
  { label: 'Laugh', kind: 'expression', expression: 'Laughing', emoji: '😂' },
  { label: 'Cry', kind: 'expression', expression: 'Sad', emoji: '😢' },
  { label: 'Happy', kind: 'expression', expression: 'Happy', emoji: '😊' },
  { label: 'Surprised', kind: 'expression', expression: 'Surprised', emoji: '😮' },
];

export function BottomDock({
  activeTab,
  scene,
  selectedActor,
  walkPathStep,
  onSetActiveTab,
  onSelectActor,
  onSpawnCharacter,
  onSpawnProp,
  onUpdateScene,
  onUpdateActor,
  onStartWalkPath,
  onCancelWalkPath,
  onPreviewTTS,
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
    if (tab !== 'walk' && walkPathStep) {
      onCancelWalkPath();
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

  const renderActorSelectorRow = () => {
    if (scene.actors.length === 0) {
      return (
        <div className="flex items-center justify-between gap-2 py-1 text-xs text-slate-300">
          <span>No characters on stage yet.</span>
          <button
            type="button"
            onClick={() => onSetActiveTab('library')}
            className="px-3 py-1.5 rounded-lg bg-amber-500 text-slate-950 font-semibold text-xs flex items-center gap-1 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Character</span>
          </button>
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
              className={`min-h-[34px] px-3 py-1 rounded-lg text-xs font-semibold border whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                active
                  ? 'bg-amber-500 text-slate-950 border-amber-400'
                  : 'bg-[#161D2D] text-slate-200 border-white/10 hover:border-white/25'
              }`}
            >
              {a.name}
            </button>
          );
        })}
      </div>
    );
  };

  const visibleActionPills =
    selectedActor?.actorType === 'prop'
      ? QUICK_ACTION_PILLS.filter(
          (p) =>
            p.kind === 'activity' &&
            (p.activity === 'Idle' ||
              p.activity === 'Walk' ||
              p.activity === 'Run' ||
              p.activity === 'Dance' ||
              p.activity === 'Jump')
        )
      : QUICK_ACTION_PILLS;

  return (
    <footer className="shrink-0 bg-[#111622] border-t border-white/12 z-30 flex flex-col">
      {/* Docked Beginner-Friendly Drawer */}
      {activeTab !== null && (
        <div className="max-h-[28dvh] min-h-[136px] border-b border-white/10 bg-[#0D121C] flex flex-col overflow-hidden">
          <div className="h-9 px-3 border-b border-white/8 bg-[#121928] flex items-center justify-between gap-2 shrink-0">
            <span className="text-xs font-bold text-amber-300 truncate">
              {activeTab === 'library' && 'Tap a Character or Prop to Add to Stage'}
              {activeTab === 'background' && 'Scene Background & Photo Upload'}
              {activeTab === 'action' && 'Action & Facial Expression'}
              {activeTab === 'walk' && 'Walk Path (Start Point → Destination)'}
              {activeTab === 'voice' && 'Voiceover, Lip-Sync & Music'}
            </span>
            <button
              type="button"
              onClick={() => {
                onCancelWalkPath();
                onSetActiveTab(null);
              }}
              className="h-7 px-3 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap"
            >
              <Check className="w-3.5 h-3.5" />
              <span>Done</span>
            </button>
          </div>

          <div className="p-2.5 sm:p-3 overflow-y-auto studio-scroll flex-1 space-y-2.5">
            {/* 1. + CHARACTER (LIBRARY) */}
            {activeTab === 'library' && (
              <div className="space-y-2">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setLibraryFilter('characters')}
                    className={`min-h-[36px] px-3.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                      libraryFilter === 'characters'
                        ? 'bg-amber-500 text-slate-950'
                        : 'bg-[#171F30] text-slate-200'
                    }`}
                  >
                    Characters ({CHARACTER_KINDS_LIST.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setLibraryFilter('props')}
                    className={`min-h-[36px] px-3.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                      libraryFilter === 'props'
                        ? 'bg-amber-500 text-slate-950'
                        : 'bg-[#171F30] text-slate-200'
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
                          <div className="w-12 h-12 rounded-lg bg-[#0B1019] flex items-center justify-center overflow-hidden">
                            {thumb && (
                              <img
                                src={thumb}
                                alt={meta.label}
                                className="w-full h-full object-contain"
                              />
                            )}
                          </div>
                          <span className="text-[11px] font-semibold text-slate-100 truncate w-full text-center">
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
                          <div className="w-12 h-12 rounded-lg bg-[#0B1019] flex items-center justify-center overflow-hidden">
                            {thumb && (
                              <img
                                src={thumb}
                                alt={meta.label}
                                className="w-full h-full object-contain"
                              />
                            )}
                          </div>
                          <span className="text-[11px] font-semibold text-slate-100 truncate w-full text-center">
                            {meta.label}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* 2. BACKGROUND (SCENE) */}
            {activeTab === 'background' && (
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
                    className="min-h-[40px] px-4 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-bold flex items-center gap-2 cursor-pointer"
                  >
                    <Upload className="w-4 h-4" />
                    <span>Upload Photo</span>
                  </button>
                  {scene.customBackground && (
                    <button
                      type="button"
                      onClick={() => onUpdateScene({ customBackground: null })}
                      className="min-h-[40px] px-3 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 text-xs font-semibold text-rose-300 flex items-center gap-1.5 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                      <span>Remove Photo</span>
                    </button>
                  )}

                  <div className="flex items-center gap-2 ml-auto bg-[#151D2E] px-3 py-1.5 rounded-xl border border-white/10">
                    <span className="text-xs text-slate-300 whitespace-nowrap">
                      Scene Length: <strong className="text-amber-300">{scene.duration}s</strong>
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
                            ? 'border-amber-400 ring-2 ring-amber-400/60'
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
                        <div className="px-1 py-0.5 text-[10px] font-medium text-slate-200 truncate text-center bg-[#151D2E]">
                          {BACKGROUND_META[bgId].label}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* 3. ACTION & FACE */}
            {activeTab === 'action' && (
              <div className="space-y-2.5">
                {renderActorSelectorRow()}
                {selectedActor && (
                  <>
                    <div className="flex flex-wrap gap-1.5">
                      {visibleActionPills.map((pill) => {
                        const isActive =
                          pill.kind === 'activity'
                            ? selectedActor.activity === pill.activity
                            : selectedActor.expression === pill.expression;
                        return (
                          <button
                            key={pill.label}
                            type="button"
                            onClick={() => {
                              if (pill.kind === 'activity' && pill.activity) {
                                onUpdateActor(selectedActor.id, {
                                  activity: pill.activity,
                                });
                              } else if (
                                pill.kind === 'expression' &&
                                pill.expression
                              ) {
                                onUpdateActor(selectedActor.id, {
                                  expression: pill.expression,
                                });
                              }
                            }}
                            className={`min-h-[40px] px-3 py-1.5 rounded-xl text-xs font-semibold border flex items-center gap-1.5 cursor-pointer transition-colors ${
                              isActive
                                ? pill.kind === 'expression'
                                  ? 'bg-sky-500 text-slate-950 border-sky-400'
                                  : 'bg-amber-500 text-slate-950 border-amber-400'
                                : 'bg-[#151D2E] text-slate-100 border-white/10 hover:border-white/30'
                            }`}
                          >
                            <span aria-hidden="true">{pill.emoji}</span>
                            <span>{pill.label}</span>
                          </button>
                        );
                      })}
                    </div>

                    <div className="flex flex-wrap items-center gap-3 pt-0.5">
                      <div className="flex items-center gap-2 bg-[#151D2E] px-3 py-1.5 rounded-xl border border-white/10">
                        <span className="text-xs text-slate-300">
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
                          className="w-24 accent-amber-500 cursor-pointer"
                        />
                      </div>

                      <div className="flex items-center gap-1.5">
                        <span className="text-[11px] text-slate-400 mr-1">Outfit:</span>
                        {currentSwatches.map((hex) => (
                          <button
                            key={hex}
                            type="button"
                            onClick={() =>
                              onUpdateActor(selectedActor.id, { accentColor: hex })
                            }
                            style={{ backgroundColor: hex }}
                            className={`w-6 h-6 rounded-full border-2 cursor-pointer ${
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

            {/* 4. WALK PATH (2-TAP RECORD FLOW — NO CLUNKY ARROWS OR X/Y COORDINATES) */}
            {activeTab === 'walk' && (
              <div className="space-y-2.5">
                {renderActorSelectorRow()}
                {selectedActor && (
                  <div className="flex flex-wrap items-center gap-2.5">
                    {walkPathStep === null ? (
                      <button
                        type="button"
                        onClick={onStartWalkPath}
                        className="min-h-[44px] px-4 py-2 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs sm:text-sm font-bold flex items-center gap-2 cursor-pointer shadow-sm"
                      >
                        <Route className="w-4 h-4" />
                        <span>Record Walk Path (Tap Start → Tap Destination)</span>
                      </button>
                    ) : (
                      <div className="flex flex-wrap items-center gap-2 px-3.5 py-2 rounded-xl bg-sky-500/20 border border-sky-400 text-sky-100 text-xs font-semibold">
                        <Footprints className="w-4 h-4 text-sky-300 shrink-0" />
                        <span>
                          {walkPathStep === 'start'
                            ? `Step 1 of 2: Tap stage where ${selectedActor.name} STARTS`
                            : `Step 2 of 2: Now tap stage where ${selectedActor.name} WALKS TO`}
                        </span>
                        <button
                          type="button"
                          onClick={onCancelWalkPath}
                          className="ml-2 px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-white text-[11px] cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                    )}

                    {selectedActor.hasMotionPath && walkPathStep === null && (
                      <>
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateActor(selectedActor.id, {
                              activity:
                                selectedActor.activity === 'Run' ? 'Walk' : 'Run',
                            })
                          }
                          className="min-h-[44px] px-3.5 rounded-xl bg-[#182235] hover:bg-[#22304B] border border-amber-400/40 text-amber-200 text-xs font-semibold cursor-pointer"
                        >
                          Style: {selectedActor.activity === 'Run' ? 'Run 🏃' : 'Walk 🚶'} (Tap to Switch)
                        </button>

                        <button
                          type="button"
                          onClick={() =>
                            onUpdateActor(selectedActor.id, {
                              hasMotionPath: false,
                              moveToX: undefined,
                              moveToY: undefined,
                              activity: 'Idle',
                            })
                          }
                          className="min-h-[44px] px-3.5 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Clear Walk Path</span>
                        </button>
                      </>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* 5. VOICE & MUSIC */}
            {activeTab === 'voice' && (
              <div className="space-y-2.5">
                {renderActorSelectorRow()}
                <div className="flex flex-col sm:flex-row gap-2">
                  {selectedActor && (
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
                        placeholder={`Type what ${selectedActor.name} says (Auto Lip-Sync)...`}
                        maxLength={140}
                        className="flex-1 min-h-[42px] px-3.5 rounded-xl bg-[#080B12] border border-white/15 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-amber-400"
                      />
                      <button
                        type="button"
                        disabled={!selectedActor.dialogue.trim()}
                        onClick={() => onPreviewTTS(selectedActor.dialogue)}
                        className="min-h-[42px] px-3.5 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-40 text-slate-950 text-xs font-bold flex items-center gap-1.5 cursor-pointer shrink-0"
                      >
                        <Volume2 className="w-4 h-4" />
                        <span>Speak</span>
                      </button>
                    </div>
                  )}

                  <div className="flex flex-wrap items-center gap-1.5">
                    {!isRecording ? (
                      <button
                        type="button"
                        onClick={() => void handleStartMic()}
                        className="min-h-[42px] px-3.5 rounded-xl bg-rose-500/20 hover:bg-rose-500/30 border border-rose-400/45 text-rose-200 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                      >
                        <Mic className="w-4 h-4" />
                        <span>Mic Record</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => void handleStopMic()}
                        className="min-h-[42px] px-3.5 rounded-xl bg-rose-500 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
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
                      className="min-h-[42px] px-3 rounded-xl bg-[#182235] hover:bg-[#22304B] border border-white/12 text-slate-200 text-xs font-medium flex items-center gap-1.5 cursor-pointer"
                    >
                      <Upload className="w-3.5 h-3.5 text-emerald-400" />
                      <span>Upload Voice</span>
                    </button>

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
                      className="min-h-[42px] px-3 rounded-xl bg-violet-500/18 hover:bg-violet-500/28 border border-violet-400/40 text-violet-200 text-xs font-medium flex items-center gap-1.5 cursor-pointer"
                    >
                      <Music className="w-3.5 h-3.5" />
                      <span>
                        {scene.bgm ? `Music: ${scene.bgm.name}` : 'Background Music'}
                      </span>
                    </button>

                    {scene.bgm && (
                      <button
                        type="button"
                        onClick={() => onUpdateScene({ bgm: null })}
                        className="min-h-[42px] px-2.5 rounded-xl bg-rose-500/15 text-rose-300 cursor-pointer"
                        title="Remove Background Music"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}

                    {selectedActor?.audio && (
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateActor(selectedActor.id, { audio: null })
                        }
                        className="min-h-[42px] px-2.5 rounded-xl bg-rose-500/15 text-rose-300 text-xs cursor-pointer flex items-center gap-1"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Clear Voice</span>
                      </button>
                    )}
                  </div>
                </div>
                {micError && (
                  <p className="text-[11px] text-rose-400">{micError}</p>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* 5 Crystal-Clear Beginner-Friendly Bottom Toolbar Buttons */}
      <nav
        aria-label="Cartoon Studio Main Toolbar"
        className="h-15 sm:h-16 px-2 sm:px-6 grid grid-cols-5 items-center gap-1 sm:gap-3 bg-[#111622] max-w-4xl w-full mx-auto"
      >
        {(
          [
            {
              id: 'library',
              label: '+ Character',
              icon: <UserPlus className="w-5 h-5" />,
            },
            {
              id: 'background',
              label: 'Background',
              icon: <ImageIcon className="w-5 h-5" />,
            },
            {
              id: 'action',
              label: 'Action & Face',
              icon: <Smile className="w-5 h-5" />,
            },
            {
              id: 'walk',
              label: 'Walk Path',
              icon: <Sparkles className="w-5 h-5" />,
            },
            {
              id: 'voice',
              label: 'Voice & Music',
              icon: <Mic className="w-5 h-5" />,
            },
          ] as const
        ).map((item) => {
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleTabToggle(item.id)}
              className={`min-h-[48px] px-1.5 sm:px-3 rounded-xl flex flex-col items-center justify-center gap-0.5 transition-colors cursor-pointer whitespace-nowrap ${
                isActive
                  ? 'bg-amber-500 text-slate-950 font-bold shadow-sm'
                  : 'text-slate-200 hover:bg-white/8 hover:text-white'
              }`}
            >
              {item.icon}
              <span className="text-[10px] sm:text-xs font-semibold tracking-tight truncate max-w-full">
                {item.label}
              </span>
            </button>
          );
        })}
      </nav>
    </footer>
  );
}
