import React, { useMemo, useRef, useState } from 'react';
import {
  Check,
  Footprints,
  Image as ImageIcon,
  Loader2,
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
  Wand2,
  X,
} from 'lucide-react';
import {
  ActorHandItem2D,
  Animation2DState,
  BACKGROUND_META,
  BackgroundId,
  CHARACTER_2D_META,
  CHARACTER_ANIMATIONS_2D,
  CHARACTER_KINDS_LIST,
  Character2DKind,
  CustomBackground2D,
  EFFECTS_2D_META,
  Effect2DId,
  EXPRESSIONS_2D,
  Expression2D,
  HAND_ITEMS_META,
  PROP_2D_META,
  PROP_ANIMATIONS_2D,
  PROP_KINDS_LIST,
  Prop2DKind,
  Scene2D,
  SceneActor2D,
  SelectionTarget,
} from '../types/studio2d';
import { getBackgroundThumbnailDataUrl } from '../canvas2d/backgrounds2d';
import { getActor2DThumbnailDataUrl, preloadCustomSpriteImage } from '../canvas2d/characters2d';
import { MicRecordingSession, startMicRecording } from '../utils/audioManager';
import { WalkPathStep } from './StageCanvas2D';

export type DockTab =
  | 'library'
  | 'background'
  | 'action'
  | 'walk'
  | 'effects'
  | 'voice'
  | 'aiDirector'
  | null;

interface BottomDockProps {
  activeTab: DockTab;
  scene: Scene2D;
  selectedActor: SceneActor2D | null;
  selection: SelectionTarget | null;
  canDeleteSelected: boolean;
  deleteSelectedLabel?: string;
  walkPathStep: WalkPathStep;
  aiTargetScene: Scene2D | null;
  aiPromptDraft: string;
  aiSelectedCharIds: string[];
  isAiGenerating: boolean;
  aiError: string | null;
  onChangeAiPrompt: (text: string) => void;
  onAddAiChar: (charKind: string) => void;
  onRemoveAiCharAt: (index: number) => void;
  onUseStageCast: () => void;
  onClearAiCast: () => void;
  onSetAiTargetSceneId: (sceneId: string | null) => void;
  onSubmitAiDirector: () => void;
  onSetActiveTab: (tab: DockTab) => void;
  onSelectActor: (id: string) => void;
  onSpawnCharacter: (kind: Exclude<Character2DKind, 'customSprite'>) => void;
  onSpawnProp: (kind: Exclude<Prop2DKind, 'customSprite'>) => void;
  onSpawnCustomSprite: (
    actorType: 'character' | 'prop',
    name: string,
    imageUrl: string
  ) => void;
  onUpdateScene: (patch: Partial<Scene2D>) => void;
  onUpdateActor: (actorId: string, patch: Partial<SceneActor2D>) => void;
  onDeleteSelected: () => void;
  onStartWalkPath: () => void;
  onCancelWalkPath: () => void;
  onPreviewTTS: (text: string) => void;
}

const ALL_BACKGROUNDS = Object.keys(BACKGROUND_META) as BackgroundId[];

const ACTIVITY_EMOJI: Record<Animation2DState, string> = {
  Idle: '🧍',
  Walk: '🚶',
  Run: '🏃',
  'Talk (Lip-Sync)': '🗣️',
  Sit: '🪑',
  Wave: '👋',
  Point: '👉',
  Dance: '💃',
  Jump: '⬆️',
  Eat: '🍽️',
  Drink: '🥤',
  Sleep: '😴',
  'Read Book': '📖',
  Write: '✍️',
  'Phone Call': '📱',
  Clap: '👏',
  Think: '🤔',
  'Scared / Shiver': '😰',
  'Fight / Punch': '🥊',
  'Fall Down': '🤸',
  'Pray / Namaste': '🙏',
  Drive: '🚗',
  Exercise: '🏋️',
  Fly: '🦸',
  Hug: '🫂',
  Push: '🫸',
  Swim: '🏊',
  Cry: '😭',
  Laugh: '😂',
};

const ACTIVITY_SHORT_LABEL: Partial<Record<Animation2DState, string>> = {
  'Talk (Lip-Sync)': 'Talk',
  'Scared / Shiver': 'Shiver',
  'Fight / Punch': 'Punch',
  'Pray / Namaste': 'Namaste',
};

const EXPRESSION_META: Record<Expression2D, { label: string; emoji: string }> = {
  Happy: { label: 'Happy', emoji: '😊' },
  Sad: { label: 'Sad', emoji: '😢' },
  Angry: { label: 'Angry', emoji: '😠' },
  Laughing: { label: 'Laugh', emoji: '😂' },
  Cry: { label: 'Cry', emoji: '😭' },
  Surprised: { label: 'Surprised', emoji: '😮' },
  Scared: { label: 'Scared', emoji: '😨' },
  'Love Eyes': { label: 'Love', emoji: '😍' },
};

function cleanUploadedFilename(fileName: string, fallback: string): string {
  const base = fileName.replace(/\.[^/.]+$/, '').replace(/[_-]+/g, ' ').trim();
  if (!base) return fallback;
  return base.slice(0, 22);
}

function readAndOptimizeUploadedImage(
  file: File,
  maxDim: number,
  preserveAlpha: boolean
): Promise<string> {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => {
      const rawUrl = typeof reader.result === 'string' ? reader.result : '';
      if (!rawUrl) {
        resolve('');
        return;
      }
      // Small files stay untouched to preserve exact pixels & speed
      if (file.size <= 320_000) {
        resolve(rawUrl);
        return;
      }
      const img = new Image();
      img.onload = () => {
        const longest = Math.max(img.naturalWidth || 1, img.naturalHeight || 1);
        if (longest <= maxDim && file.size <= 500_000) {
          resolve(rawUrl);
          return;
        }
        const scale = Math.min(1, maxDim / longest);
        const w = Math.max(1, Math.round(img.naturalWidth * scale));
        const h = Math.max(1, Math.round(img.naturalHeight * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(rawUrl);
          return;
        }
        ctx.clearRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);
        const isTransparentType =
          preserveAlpha ||
          file.type === 'image/png' ||
          file.type === 'image/webp';
        resolve(
          isTransparentType
            ? canvas.toDataURL('image/png')
            : canvas.toDataURL('image/jpeg', 0.88)
        );
      };
      img.onerror = () => resolve(rawUrl);
      img.src = rawUrl;
    };
    reader.onerror = () => resolve('');
    reader.readAsDataURL(file);
  });
}

export function BottomDock({
  activeTab,
  scene,
  selectedActor,
  selection,
  canDeleteSelected,
  deleteSelectedLabel,
  walkPathStep,
  aiTargetScene,
  aiPromptDraft,
  aiSelectedCharIds,
  isAiGenerating,
  aiError,
  onChangeAiPrompt,
  onAddAiChar,
  onRemoveAiCharAt,
  onUseStageCast,
  onClearAiCast,
  onSetAiTargetSceneId,
  onSubmitAiDirector,
  onSetActiveTab,
  onSelectActor,
  onSpawnCharacter,
  onSpawnProp,
  onSpawnCustomSprite,
  onUpdateScene,
  onUpdateActor,
  onDeleteSelected,
  onStartWalkPath,
  onCancelWalkPath,
  onPreviewTTS,
}: BottomDockProps) {
  const [libraryFilter, setLibraryFilter] = useState<'characters' | 'props'>(
    'characters'
  );
  const [customSpriteName, setCustomSpriteName] = useState<string>('');
  const bgFileRef = useRef<HTMLInputElement>(null);
  const customCharFileRef = useRef<HTMLInputElement>(null);
  const customPropFileRef = useRef<HTMLInputElement>(null);
  const customHandFileRef = useRef<HTMLInputElement>(null);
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

  const handleUploadCustomBg = async (file: File) => {
    const url = await readAndOptimizeUploadedImage(file, 1600, false);
    if (!url) return;
    const customBackground: CustomBackground2D = { url, name: file.name };
    onUpdateScene({ customBackground });
  };

  const handleUploadCustomSprite = async (
    file: File,
    actorType: 'character' | 'prop'
  ) => {
    const url = await readAndOptimizeUploadedImage(file, 560, true);
    if (!url) return;
    const fallback = actorType === 'character' ? 'Custom Character' : 'Custom Prop';
    const finalName = customSpriteName.trim()
      ? customSpriteName.trim().slice(0, 24)
      : cleanUploadedFilename(file.name, fallback);
    onSpawnCustomSprite(actorType, finalName, url);
    setCustomSpriteName('');
  };

  const handleUploadCustomHandItem = async (file: File) => {
    if (!selectedActor) return;
    const url = await readAndOptimizeUploadedImage(file, 360, true);
    if (!url) return;
    preloadCustomSpriteImage(url);
    const label = cleanUploadedFilename(file.name, 'Custom Item');
    const handItem: ActorHandItem2D = {
      id: 'custom',
      label,
      customImageUrl: url,
      scale: selectedActor.handItem?.scale ?? 1,
      rotationDeg: selectedActor.handItem?.rotationDeg ?? 0,
    };
    onUpdateActor(selectedActor.id, { handItem });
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

  const toggleSceneEffect = (effectId: Effect2DId) => {
    const current = scene.effects || [];
    const exists = current.includes(effectId);
    const next = exists
      ? current.filter((e) => e !== effectId)
      : [...current, effectId];
    onUpdateScene({
      effects: next,
      effectIntensity: scene.effectIntensity ?? 0.85,
    });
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

  const activeEffects = scene.effects || [];
  const effectIntensity = scene.effectIntensity ?? 0.85;
  const visibleActivities =
    selectedActor?.actorType === 'prop'
      ? PROP_ANIMATIONS_2D
      : CHARACTER_ANIMATIONS_2D;

  return (
    <footer className="shrink-0 bg-[#111622] border-t border-white/12 z-30 flex flex-col">
      {/* Docked Drawer */}
      {activeTab !== null && (
        <div
          className={`${
            activeTab === 'aiDirector' ? 'max-h-[42dvh]' : 'max-h-[32dvh]'
          } min-h-[144px] border-b border-white/10 bg-[#0D121C] flex flex-col overflow-hidden`}
        >
          <div className="h-9 px-3 border-b border-white/8 bg-[#121928] flex items-center justify-between gap-2 shrink-0">
            <span className="text-xs font-bold text-amber-300 truncate">
              {activeTab === 'library' && 'Characters, Props & Custom Image Upload'}
              {activeTab === 'background' && 'Scene Background & Photo Upload'}
              {activeTab === 'action' && 'Character Action & Hand Prop'}
              {activeTab === 'walk' && 'Walk Path (A ➔ B) & Speed'}
              {activeTab === 'effects' && 'Scene Weather & Animated Effects'}
              {activeTab === 'voice' && 'Voiceover, Lip-Sync & Music'}
              {activeTab === 'aiDirector' &&
                (aiTargetScene
                  ? `AI Director ✨ — Edit & Rebuild "${aiTargetScene.title}"`
                  : 'AI Director ✨ — Prompt to Animated Scene (Bangla / English)')}
            </span>
            <div className="flex items-center gap-1.5 shrink-0">
              {canDeleteSelected && activeTab !== 'aiDirector' && (
                <button
                  type="button"
                  onClick={onDeleteSelected}
                  className="h-7 px-2.5 rounded-lg bg-rose-500/25 hover:bg-rose-500 border border-rose-400/50 text-rose-100 hover:text-white text-xs font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap transition-colors"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>{deleteSelectedLabel || 'Delete Selected'}</span>
                </button>
              )}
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
          </div>

          <div
            className={`p-2.5 sm:p-3 overflow-y-auto studio-scroll flex-1 space-y-2.5 ${
              activeTab === 'aiDirector' ? 'pb-24 max-h-[42vh]' : ''
            }`}
          >
            {/* 1. + CHARACTER & PROPS + CUSTOM SPRITE UPLOAD */}
            {activeTab === 'library' && (
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center gap-2">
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

                  {/* Custom Sprite Optional Name + Direct Upload Trigger */}
                  <div className="flex items-center gap-1.5 ml-auto flex-1 sm:flex-initial justify-end">
                    <input
                      type="text"
                      value={customSpriteName}
                      onChange={(e) => setCustomSpriteName(e.target.value)}
                      placeholder={
                        libraryFilter === 'characters'
                          ? 'Optional character name...'
                          : 'Optional prop name...'
                      }
                      maxLength={24}
                      className="h-9 px-2.5 rounded-lg bg-[#080C14] border border-white/12 text-xs text-slate-100 placeholder:text-slate-500 w-36 sm:w-44 focus:outline-none focus:border-sky-400"
                    />
                    <input
                      ref={customCharFileRef}
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) void handleUploadCustomSprite(f, 'character');
                        e.target.value = '';
                      }}
                    />
                    <input
                      ref={customPropFileRef}
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) void handleUploadCustomSprite(f, 'prop');
                        e.target.value = '';
                      }}
                    />
                    <button
                      type="button"
                      onClick={() =>
                        libraryFilter === 'characters'
                          ? customCharFileRef.current?.click()
                          : customPropFileRef.current?.click()
                      }
                      className="h-9 px-3 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      <span>
                        {libraryFilter === 'characters'
                          ? '+ Upload Custom Character'
                          : '+ Upload Custom Prop'}
                      </span>
                    </button>
                  </div>
                </div>

                {libraryFilter === 'characters' ? (
                  <div className="grid grid-cols-4 sm:grid-cols-7 lg:grid-cols-9 gap-2">
                    <button
                      type="button"
                      onClick={() => customCharFileRef.current?.click()}
                      className="p-1.5 rounded-xl bg-sky-500/12 hover:bg-sky-500/22 border border-dashed border-sky-400/65 flex flex-col items-center justify-center gap-1 cursor-pointer transition-colors"
                    >
                      <div className="w-12 h-12 rounded-lg bg-sky-500/15 flex items-center justify-center text-sky-300">
                        <Upload className="w-5 h-5" />
                      </div>
                      <span className="text-[10px] font-bold text-sky-200 truncate w-full text-center">
                        + Custom Photo
                      </span>
                    </button>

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
                  <div className="grid grid-cols-4 sm:grid-cols-7 lg:grid-cols-9 gap-2">
                    <button
                      type="button"
                      onClick={() => customPropFileRef.current?.click()}
                      className="p-1.5 rounded-xl bg-sky-500/12 hover:bg-sky-500/22 border border-dashed border-sky-400/65 flex flex-col items-center justify-center gap-1 cursor-pointer transition-colors"
                    >
                      <div className="w-12 h-12 rounded-lg bg-sky-500/15 flex items-center justify-center text-sky-300">
                        <Upload className="w-5 h-5" />
                      </div>
                      <span className="text-[10px] font-bold text-sky-200 truncate w-full text-center">
                        + Custom Prop
                      </span>
                    </button>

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
                      if (f) void handleUploadCustomBg(f);
                      e.target.value = '';
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => bgFileRef.current?.click()}
                    className="min-h-[40px] px-4 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-bold flex items-center gap-2 cursor-pointer"
                  >
                    <Upload className="w-4 h-4" />
                    <span>+ Upload Custom Background</span>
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
                      Scene Length:{' '}
                      <strong className="text-amber-300">{scene.duration}s</strong>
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

            {/* 3. CHARACTER ACTION & HAND PROP */}
            {activeTab === 'action' && (
              <div className="space-y-2.5">
                {renderActorSelectorRow()}
                {selectedActor && (
                  <>
                    {/* Activities */}
                    <div>
                      <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                        Activities ({visibleActivities.length})
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {visibleActivities.map((act) => {
                          const isActive = selectedActor.activity === act;
                          return (
                            <button
                              key={act}
                              type="button"
                              onClick={() =>
                                onUpdateActor(selectedActor.id, { activity: act })
                              }
                              className={`min-h-[36px] px-2.5 py-1 rounded-xl text-xs font-semibold border flex items-center gap-1.5 cursor-pointer transition-colors ${
                                isActive
                                  ? 'bg-amber-500 text-slate-950 border-amber-400'
                                  : 'bg-[#151D2E] text-slate-100 border-white/10 hover:border-white/30'
                              }`}
                            >
                              <span aria-hidden="true">{ACTIVITY_EMOJI[act]}</span>
                              <span>{ACTIVITY_SHORT_LABEL[act] ?? act}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Facial Expressions (for characters) */}
                    {selectedActor.actorType === 'character' &&
                      selectedActor.kind !== 'customSprite' && (
                        <div>
                          <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                            Facial Expressions ({EXPRESSIONS_2D.length})
                          </div>
                          <div className="flex flex-wrap gap-1.5">
                            {EXPRESSIONS_2D.map((expr) => {
                              const meta = EXPRESSION_META[expr];
                              const isActive = selectedActor.expression === expr;
                              return (
                                <button
                                  key={expr}
                                  type="button"
                                  onClick={() =>
                                    onUpdateActor(selectedActor.id, {
                                      expression: expr,
                                    })
                                  }
                                  className={`min-h-[36px] px-2.5 py-1 rounded-xl text-xs font-semibold border flex items-center gap-1.5 cursor-pointer transition-colors ${
                                    isActive
                                      ? 'bg-sky-500 text-slate-950 border-sky-400'
                                      : 'bg-[#151D2E] text-slate-100 border-white/10 hover:border-white/30'
                                  }`}
                                >
                                  <span aria-hidden="true">{meta.emoji}</span>
                                  <span>{meta.label}</span>
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      )}

                    {/* Hand Item (হাতে কী থাকবে) + Custom Upload */}
                    {selectedActor.actorType === 'character' && (
                      <div className="space-y-1.5 pt-0.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                            Hand Item (হাতে কী থাকবে)
                          </span>
                          <div className="flex items-center gap-1.5">
                            <input
                              ref={customHandFileRef}
                              type="file"
                              accept="image/*"
                              className="hidden"
                              onChange={(e) => {
                                const f = e.target.files?.[0];
                                if (f) void handleUploadCustomHandItem(f);
                                e.target.value = '';
                              }}
                            />
                            <button
                              type="button"
                              onClick={() => customHandFileRef.current?.click()}
                              className="h-7 px-2.5 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 text-[11px] font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap"
                            >
                              <Upload className="w-3 h-3" />
                              <span>+ Upload Custom Hand Item</span>
                            </button>
                            {selectedActor.handItem &&
                              selectedActor.handItem.id !== 'none' && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    onUpdateActor(selectedActor.id, {
                                      handItem: null,
                                    })
                                  }
                                  className="h-7 px-2.5 rounded-lg bg-rose-500/20 hover:bg-rose-500 text-rose-200 hover:text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap transition-colors"
                                >
                                  <Trash2 className="w-3 h-3" />
                                  <span>Remove Hand Item</span>
                                </button>
                              )}
                          </div>
                        </div>

                        <div className="flex flex-wrap gap-1.5">
                          {HAND_ITEMS_META.map((item) => {
                            const currentId = selectedActor.handItem?.id || 'none';
                            const isActive = currentId === item.id;
                            return (
                              <button
                                key={item.id}
                                type="button"
                                onClick={() => {
                                  if (item.id === 'none') {
                                    onUpdateActor(selectedActor.id, {
                                      handItem: null,
                                    });
                                  } else {
                                    onUpdateActor(selectedActor.id, {
                                      handItem: {
                                        id: item.id,
                                        label: item.label,
                                        scale:
                                          selectedActor.handItem?.scale ?? 1,
                                        rotationDeg:
                                          selectedActor.handItem?.rotationDeg ??
                                          0,
                                      },
                                    });
                                  }
                                }}
                                className={`min-h-[34px] px-2.5 py-1 rounded-xl text-xs font-semibold border flex items-center gap-1 cursor-pointer transition-colors ${
                                  isActive
                                    ? item.id === 'none'
                                      ? 'bg-slate-600 text-white border-slate-400'
                                      : 'bg-cyan-500 text-slate-950 border-cyan-300'
                                    : 'bg-[#151D2E] text-slate-100 border-white/10 hover:border-white/30'
                                }`}
                              >
                                <span aria-hidden="true">{item.emoji}</span>
                                <span>{item.label}</span>
                              </button>
                            );
                          })}
                        </div>

                        {selectedActor.handItem &&
                          selectedActor.handItem.id !== 'none' && (
                            <div
                              className={`flex flex-wrap items-center gap-3 p-2 rounded-xl border ${
                                selection?.kind === 'handItem'
                                  ? 'bg-cyan-500/15 border-cyan-400/70'
                                  : 'bg-[#131B2A] border-white/10'
                              }`}
                            >
                              <div className="flex items-center gap-2">
                                <span className="text-[11px] text-cyan-200 font-semibold whitespace-nowrap">
                                  Item Size{' '}
                                  <strong className="text-white">
                                    {selectedActor.handItem.scale.toFixed(1)}x
                                  </strong>
                                </span>
                                <input
                                  type="range"
                                  min={0.4}
                                  max={2.2}
                                  step={0.05}
                                  value={selectedActor.handItem.scale}
                                  onChange={(e) =>
                                    onUpdateActor(selectedActor.id, {
                                      handItem: {
                                        ...selectedActor.handItem!,
                                        scale: Number(e.target.value),
                                      },
                                    })
                                  }
                                  className="w-24 accent-cyan-400 cursor-pointer"
                                />
                              </div>

                              <div className="flex items-center gap-2">
                                <span className="text-[11px] text-cyan-200 font-semibold whitespace-nowrap">
                                  Rotation{' '}
                                  <strong className="text-white">
                                    {selectedActor.handItem.rotationDeg}°
                                  </strong>
                                </span>
                                <input
                                  type="range"
                                  min={-180}
                                  max={180}
                                  step={5}
                                  value={selectedActor.handItem.rotationDeg}
                                  onChange={(e) =>
                                    onUpdateActor(selectedActor.id, {
                                      handItem: {
                                        ...selectedActor.handItem!,
                                        rotationDeg: Number(e.target.value),
                                      },
                                    })
                                  }
                                  className="w-24 accent-cyan-400 cursor-pointer"
                                />
                              </div>
                            </div>
                          )}
                      </div>
                    )}

                    {/* Walk / Run Speed & Outfit Colors */}
                    <div className="flex flex-wrap items-center gap-3 pt-0.5">
                      <div className="flex items-center gap-2 bg-[#151D2E] px-3 py-1.5 rounded-xl border border-white/10">
                        <span className="text-xs text-slate-300 whitespace-nowrap">
                          Walk / Run Speed{' '}
                          <strong className="text-amber-300">
                            {selectedActor.speed.toFixed(1)}x
                          </strong>
                        </span>
                        <input
                          type="range"
                          min={0.5}
                          max={3.0}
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

                      {selectedActor.kind !== 'customSprite' && (
                        <div className="flex items-center gap-1.5">
                          <span className="text-[11px] text-slate-400 mr-1">
                            Color:
                          </span>
                          {currentSwatches.map((hex) => (
                            <button
                              key={hex}
                              type="button"
                              onClick={() =>
                                onUpdateActor(selectedActor.id, {
                                  accentColor: hex,
                                })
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
                      )}
                    </div>
                  </>
                )}
              </div>
            )}

            {/* 4. WALK PATH (A -> B + SPEED CONTROL) */}
            {activeTab === 'walk' && (
              <div className="space-y-2.5">
                {renderActorSelectorRow()}
                {selectedActor && (
                  <div className="flex flex-wrap items-center gap-2.5">
                    {walkPathStep === null ? (
                      <button
                        type="button"
                        onClick={onStartWalkPath}
                        className="min-h-[42px] px-4 py-2 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs sm:text-sm font-bold flex items-center gap-2 cursor-pointer shadow-sm"
                      >
                        <Route className="w-4 h-4" />
                        <span>
                          {selectedActor.hasMotionPath
                            ? 'Set New Start (A) → Destination (B)'
                            : 'Record Walk Path (A ➔ B)'}
                        </span>
                      </button>
                    ) : (
                      <div className="flex flex-wrap items-center gap-2 px-3.5 py-2 rounded-xl bg-sky-500/20 border border-sky-400 text-sky-100 text-xs font-semibold">
                        <Footprints className="w-4 h-4 text-sky-300 shrink-0" />
                        <span>
                          {walkPathStep === 'start'
                            ? `Step 1 of 2: Tap stage where ${selectedActor.name} STARTS (A)`
                            : `Step 2 of 2: Now tap stage where ${selectedActor.name} WALKS TO (B)`}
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

                    {/* Walk / Run Speed Slider */}
                    <div className="flex items-center gap-2 bg-[#151D2E] px-3 py-2 rounded-xl border border-white/10 min-h-[42px]">
                      <span className="text-xs text-slate-200 whitespace-nowrap">
                        Walk / Run Speed:{' '}
                        <strong className="text-amber-300">
                          {selectedActor.speed.toFixed(1)}x
                        </strong>
                      </span>
                      <input
                        type="range"
                        min={0.5}
                        max={3.0}
                        step={0.1}
                        value={selectedActor.speed}
                        onChange={(e) =>
                          onUpdateActor(selectedActor.id, {
                            speed: Number(e.target.value),
                          })
                        }
                        aria-label="Walk or run speed"
                        className="w-24 accent-amber-500 cursor-pointer"
                      />
                    </div>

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
                          className="min-h-[42px] px-3.5 rounded-xl bg-[#182235] hover:bg-[#22304B] border border-amber-400/40 text-amber-200 text-xs font-semibold cursor-pointer"
                        >
                          {selectedActor.activity === 'Run' ? 'Run 🏃' : 'Walk 🚶'}{' '}
                          (Tap to Switch)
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
                          className="min-h-[42px] px-3.5 rounded-xl bg-rose-500/20 hover:bg-rose-500 text-rose-200 hover:text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Delete Path</span>
                        </button>

                        <span className="text-[11px] text-amber-200/90">
                          Tip: Drag the glowing <strong>B</strong> circle on stage anytime!
                        </span>
                      </>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* 5. ANIMATED WEATHER & PARTICLE EFFECTS */}
            {activeTab === 'effects' && (
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs text-slate-300 font-medium">
                    Combine effects (e.g. Night + Rain + Lightning):
                  </span>

                  <div className="flex items-center gap-1.5 ml-auto bg-[#151D2E] px-2.5 py-1 rounded-xl border border-white/10">
                    <span className="text-[11px] text-slate-300 font-semibold">
                      Intensity:
                    </span>
                    {(
                      [
                        { label: 'Low', val: 0.45 },
                        { label: 'Medium', val: 0.85 },
                        { label: 'High', val: 1.35 },
                      ] as const
                    ).map((preset) => {
                      const active = Math.abs(effectIntensity - preset.val) < 0.18;
                      return (
                        <button
                          key={preset.label}
                          type="button"
                          onClick={() =>
                            onUpdateScene({ effectIntensity: preset.val })
                          }
                          className={`px-2 py-1 rounded-lg text-[11px] font-semibold cursor-pointer ${
                            active
                              ? 'bg-amber-500 text-slate-950'
                              : 'bg-white/8 text-slate-300 hover:bg-white/14'
                          }`}
                        >
                          {preset.label}
                        </button>
                      );
                    })}
                    <input
                      type="range"
                      min={0.3}
                      max={1.5}
                      step={0.05}
                      value={effectIntensity}
                      onChange={(e) =>
                        onUpdateScene({
                          effectIntensity: Number(e.target.value),
                        })
                      }
                      aria-label="Effect intensity"
                      className="w-20 accent-amber-500 cursor-pointer ml-1"
                    />
                  </div>

                  {activeEffects.length > 0 && (
                    <button
                      type="button"
                      onClick={() => onUpdateScene({ effects: [] })}
                      className="h-8 px-2.5 rounded-lg bg-rose-500/18 hover:bg-rose-500/28 text-rose-300 text-xs font-semibold flex items-center gap-1 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                      <span>Clear ({activeEffects.length})</span>
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-3 sm:grid-cols-5 lg:grid-cols-7 gap-2">
                  {EFFECTS_2D_META.map((ef) => {
                    const active = activeEffects.includes(ef.id);
                    return (
                      <button
                        key={ef.id}
                        type="button"
                        onClick={() => toggleSceneEffect(ef.id)}
                        className={`min-h-[46px] px-2.5 py-2 rounded-xl border text-xs font-semibold flex items-center gap-2 cursor-pointer transition-all ${
                          active
                            ? 'bg-amber-500 text-slate-950 border-amber-300 shadow-[0_0_16px_rgba(245,158,11,0.3)]'
                            : 'bg-[#151D2E] hover:bg-[#1E2A42] text-slate-100 border-white/10 hover:border-white/25'
                        }`}
                      >
                        <span className="text-base leading-none shrink-0" aria-hidden="true">
                          {ef.emoji}
                        </span>
                        <span className="truncate">{ef.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* 6. VOICE & MUSIC */}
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

            {/* 7. AI DIRECTOR ✨ (GENERATE OR EDIT & REBUILD SCENE) */}
            {activeTab === 'aiDirector' && (
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => onSetAiTargetSceneId(null)}
                      className={`h-8 px-2.5 rounded-lg text-[11px] font-semibold border cursor-pointer transition-colors ${
                        aiTargetScene === null
                          ? 'bg-violet-500 text-white border-violet-300'
                          : 'bg-[#151D2E] text-slate-300 border-white/10 hover:border-white/25'
                      }`}
                    >
                      + New AI Scene
                    </button>
                    <button
                      type="button"
                      onClick={() => onSetAiTargetSceneId(scene.id)}
                      className={`h-8 px-2.5 rounded-lg text-[11px] font-semibold border cursor-pointer transition-colors ${
                        aiTargetScene?.id === scene.id
                          ? 'bg-amber-500 text-slate-950 border-amber-300'
                          : 'bg-[#151D2E] text-slate-300 border-white/10 hover:border-white/25'
                      }`}
                    >
                      Rebuild &ldquo;{scene.title}&rdquo; ({scene.duration}s)
                    </button>

                    <button
                      type="button"
                      disabled={isAiGenerating || !aiPromptDraft.trim()}
                      onClick={onSubmitAiDirector}
                      className="h-8 px-3.5 rounded-lg bg-gradient-to-r from-violet-500 to-amber-500 hover:brightness-110 disabled:opacity-45 disabled:cursor-not-allowed text-slate-950 font-bold text-xs flex items-center gap-1.5 cursor-pointer shadow-md whitespace-nowrap"
                    >
                      {isAiGenerating ? (
                        <>
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          <span>
                            {aiTargetScene ? 'Rebuilding...' : 'Generating...'}
                          </span>
                        </>
                      ) : (
                        <>
                          <Sparkles className="w-3.5 h-3.5" />
                          <span>
                            {aiTargetScene ? '🔄 Rebuild Scene' : '✨ Generate Animation'}
                          </span>
                        </>
                      )}
                    </button>
                  </div>

                  {!aiPromptDraft.trim() && (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          onChangeAiPrompt(
                            'দুটি মেয়ে কাছাকাছি এসে মারামারি করছে'
                          )
                        }
                        className="h-7 px-2 rounded-lg bg-[#161F32] hover:bg-[#1E2B45] border border-white/10 text-[10px] text-sky-200 cursor-pointer"
                      >
                        বাংলা গল্প নমুনা
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onChangeAiPrompt(
                            'As both the girls approach each other make them fight'
                          )
                        }
                        className="h-7 px-2 rounded-lg bg-[#161F32] hover:bg-[#1E2B45] border border-white/10 text-[10px] text-amber-200 cursor-pointer"
                      >
                        Walk → Fight Demo
                      </button>
                    </div>
                  )}
                </div>

                <textarea
                  rows={3}
                  value={aiPromptDraft}
                  onChange={(e) => onChangeAiPrompt(e.target.value)}
                  maxLength={1500}
                  placeholder="Describe your scene in Bangla or English (e.g. 'As both the girls approach each other make them fight' or 'দুটি মেয়ে কাছাকাছি এসে মারামারি করছে')"
                  className="w-full px-3 py-2 rounded-xl bg-[#070A11] border border-violet-400/35 focus:border-violet-400 text-xs sm:text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none resize-none"
                />

                {/* Multi-Instance Cast Selection + Stage Cast Preservation */}
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      Cast ({aiSelectedCharIds.length === 0 ? 'Auto-detect from prompt' : `${aiSelectedCharIds.length} selected — tap again to add duplicate`})
                    </span>
                    <div className="flex items-center gap-1.5">
                      {scene.actors.length > 0 && (
                        <button
                          type="button"
                          onClick={onUseStageCast}
                          className="h-6 px-2 rounded-md bg-sky-500/20 hover:bg-sky-500/35 border border-sky-400/40 text-sky-200 text-[10px] font-semibold cursor-pointer"
                        >
                          Use Stage Cast ({scene.actors.length})
                        </button>
                      )}
                      {aiSelectedCharIds.length > 0 && (
                        <button
                          type="button"
                          onClick={onClearAiCast}
                          className="h-6 px-2 rounded-md bg-white/8 hover:bg-white/15 text-slate-300 text-[10px] font-semibold cursor-pointer"
                        >
                          Clear (Auto)
                        </button>
                      )}
                    </div>
                  </div>

                  {aiSelectedCharIds.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      {aiSelectedCharIds.map((kind, slotIdx) => {
                        const meta = CHARACTER_2D_META[kind as Character2DKind];
                        return (
                          <span
                            key={`${kind}-${slotIdx}`}
                            className="inline-flex items-center gap-1 h-7 pl-2 pr-1 rounded-lg bg-violet-500/30 border border-violet-300/70 text-[11px] font-bold text-white"
                          >
                            <span>
                              #{slotIdx + 1} {meta?.label ?? kind}
                            </span>
                            <button
                              type="button"
                              onClick={() => onRemoveAiCharAt(slotIdx)}
                              aria-label={`Remove ${meta?.label ?? kind} #${slotIdx + 1}`}
                              className="w-5 h-5 rounded hover:bg-rose-500 flex items-center justify-center cursor-pointer"
                            >
                              <X className="w-3 h-3" />
                            </button>
                          </span>
                        );
                      })}
                    </div>
                  )}

                  <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
                    {CHARACTER_KINDS_LIST.map((kind) => {
                      const count = aiSelectedCharIds.filter((c) => c === kind).length;
                      const active = count > 0;
                      const meta = CHARACTER_2D_META[kind];
                      const thumb = actorThumbs[`character:${kind}`];
                      return (
                        <button
                          key={kind}
                          type="button"
                          onClick={() => onAddAiChar(kind)}
                          className={`min-h-[36px] pl-1.5 pr-2.5 py-1 rounded-xl border flex items-center gap-1.5 shrink-0 cursor-pointer transition-colors ${
                            active
                              ? 'bg-violet-500/30 border-violet-300 text-white'
                              : 'bg-[#151D2E] border-white/10 text-slate-300 hover:border-white/25'
                          }`}
                        >
                          <div className="w-6 h-6 rounded-md bg-[#090D16] overflow-hidden shrink-0">
                            {thumb && (
                              <img
                                src={thumb}
                                alt={meta.label}
                                className="w-full h-full object-contain"
                              />
                            )}
                          </div>
                          <span className="text-[11px] font-semibold whitespace-nowrap">
                            {meta.label}
                          </span>
                          {count > 0 && (
                            <span className="px-1 py-0.5 rounded bg-emerald-500/30 text-emerald-200 text-[10px] font-bold">
                              ×{count}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {aiError && (
                  <div className="px-3 py-2 rounded-xl bg-amber-500/15 border border-amber-400/40 text-xs text-amber-200">
                    {aiError}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* 6 Crystal-Clear Bottom Toolbar Buttons */}
      <nav
        aria-label="Cartoon Studio Main Toolbar"
        className="h-15 sm:h-16 px-1.5 sm:px-4 grid grid-cols-6 items-center gap-1 sm:gap-2.5 bg-[#111622] max-w-5xl w-full mx-auto"
      >
        {(
          [
            {
              id: 'library',
              label: '+ Character',
              icon: <UserPlus className="w-4 h-4 sm:w-5 sm:h-5" />,
              badgeCount: 0,
            },
            {
              id: 'background',
              label: 'Background',
              icon: <ImageIcon className="w-4 h-4 sm:w-5 sm:h-5" />,
              badgeCount: 0,
            },
            {
              id: 'action',
              label: 'Action & Face',
              icon: <Smile className="w-4 h-4 sm:w-5 sm:h-5" />,
              badgeCount: 0,
            },
            {
              id: 'walk',
              label: 'Walk Path',
              icon: <Sparkles className="w-4 h-4 sm:w-5 sm:h-5" />,
              badgeCount: 0,
            },
            {
              id: 'effects',
              label: 'Effects',
              icon: <Wand2 className="w-4 h-4 sm:w-5 sm:h-5" />,
              badgeCount: activeEffects.length,
            },
            {
              id: 'voice',
              label: 'Voice & Music',
              icon: <Mic className="w-4 h-4 sm:w-5 sm:h-5" />,
              badgeCount: 0,
            },
          ] as const
        ).map((item) => {
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleTabToggle(item.id)}
              className={`relative min-h-[48px] px-1 sm:px-2.5 rounded-xl flex flex-col items-center justify-center gap-0.5 transition-colors cursor-pointer whitespace-nowrap ${
                isActive
                  ? 'bg-amber-500 text-slate-950 font-bold shadow-sm'
                  : 'text-slate-200 hover:bg-white/8 hover:text-white'
              }`}
            >
              {item.icon}
              <span className="text-[9.5px] sm:text-xs font-semibold tracking-tight truncate max-w-full">
                {item.label}
              </span>
              {item.badgeCount > 0 && !isActive && (
                <span className="absolute top-1 right-1.5 min-w-[16px] h-4 px-1 rounded-full bg-amber-500 text-slate-950 text-[9px] font-bold flex items-center justify-center">
                  {item.badgeCount}
                </span>
              )}
            </button>
          );
        })}
      </nav>
    </footer>
  );
}
