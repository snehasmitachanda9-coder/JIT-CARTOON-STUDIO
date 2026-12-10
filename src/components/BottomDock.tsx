import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Footprints,
  Image as ImageIcon,
  Loader2,
  Maximize2,
  Mic,
  Move,
  Music,
  Plus,
  RotateCcw,
  Route,
  Smile,
  Sparkles,
  Square,
  Trash2,
  Upload,
  UserPlus,
  Video,
  Volume2,
  Wand2,
  X,
} from 'lucide-react';
import {
  ActorHandItem2D,
  ActorStep2D,
  Animation2DState,
  BACKGROUND_META,
  BackgroundId,
  BackgroundTransform2D,
  BUBBLE_VARIANT_META,
  BubbleVariant2D,
  CameraShotPreset,
  CHARACTER_2D_META,
  CHARACTER_ANIMATIONS_2D,
  CHARACTER_KINDS_LIST,
  Character2DKind,
  CustomBackground2D,
  DialogueTurn2D,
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
  SceneCamera2D,
  SelectionTarget,
  SPEECH_FONT_META,
  SpeechFontStyleId,
  SpeechTimingMode,
  TextStyle2D,
} from '../types/studio2d';
import { getBackgroundThumbnailDataUrl } from '../canvas2d/backgrounds2d';
import {
  drawActorPreviewCanvas,
  getActor2DThumbnailDataUrl,
  preloadCustomSpriteImage,
} from '../canvas2d/characters2d';
import { computeWalkDurationSec } from '../utils/sceneDuration';
import { MicRecordingSession, startMicRecording } from '../utils/audioManager';
import {
  AiCharacterMode,
  AiCreatedCharacterResult,
  requestAiCreatedCharacter,
} from '../utils/aiCharacterMaker';
import { ConversationBuilder } from './ConversationBuilder';
import { SpellCheckField } from './SpellCheckField';
import { WalkPathStep } from './StageCanvas2D';

export type DockTab =
  | 'library'
  | 'background'
  | 'action'
  | 'walk'
  | 'camera'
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
  dragBgMode: boolean;
  aiTargetScene: Scene2D | null;
  aiPromptDraft: string;
  aiSelectedCharIds: string[];
  aiKeepBackground: boolean;
  isAiGenerating: boolean;
  aiError: string | null;
  onChangeAiPrompt: (text: string) => void;
  onAddAiChar: (charKind: string) => void;
  onRemoveAiCharAt: (index: number) => void;
  onUseStageCast: () => void;
  onClearAiCast: () => void;
  onToggleAiKeepBackground: () => void;
  onSetAiTargetSceneId: (sceneId: string | null) => void;
  onSubmitAiDirector: () => void;
  onSetActiveTab: (tab: DockTab) => void;
  onToggleDragBgMode: () => void;
  onSelectActor: (id: string) => void;
  onSpawnCharacter: (kind: Exclude<Character2DKind, 'customSprite'>) => void;
  onSpawnProp: (kind: Exclude<Prop2DKind, 'customSprite'>) => void;
  onSpawnCustomSprite: (
    actorType: 'character' | 'prop',
    name: string,
    imageUrl: string
  ) => void;
  onSpawnAiCharacter: (created: AiCreatedCharacterResult) => void;
  onUpdateScene: (patch: Partial<Scene2D>) => void;
  onUpdateActor: (actorId: string, patch: Partial<SceneActor2D>) => void;
  onDeleteSelected: () => void;
  onStartWalkPath: () => void;
  onCancelWalkPath: () => void;
  onPreviewTTS: (text: string) => void;
  previewingTurnId: string | null;
  onPreviewDialogueTurn: (turn: DialogueTurn2D) => void;
  drawerHeightPx?: number;
  minDrawerHeightPx?: number;
  maxDrawerHeightPx?: number;
  onChangeDrawerHeightPx?: (nextH: number) => void;
  isDrawerCollapsed?: boolean;
  onToggleDrawerCollapsed?: () => void;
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
  'Stop / Hand-Raise': '✋',
};

const ACTIVITY_SHORT_LABEL: Partial<Record<Animation2DState, string>> = {
  'Talk (Lip-Sync)': 'Talk',
  'Scared / Shiver': 'Shiver',
  'Fight / Punch': 'Attack / Hit',
  'Fall Down': 'Fall Down (Lying)',
  'Pray / Namaste': 'Namaste',
  Hug: 'Hug / Kiss',
  'Stop / Hand-Raise': 'Stop Hand',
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

const TEXT_COLOR_SWATCHES = [
  '#0F172A',
  '#FFFFFF',
  '#FACC15',
  '#EF4444',
  '#2563EB',
  '#10B981',
  '#EC4899',
];

const CAMERA_PRESET_OPTIONS: Array<{
  id: CameraShotPreset;
  label: string;
  hint: string;
}> = [
  { id: 'wide', label: 'Wide Shot (1.0x)', hint: 'Full stage view' },
  { id: 'closeup', label: 'Close-Up Zoom (1.6x)', hint: 'Zoom on target' },
  { id: 'panLeftToRight', label: 'Pan Left → Right', hint: 'Smooth sweep L→R' },
  { id: 'panRightToLeft', label: 'Pan Right → Left', hint: 'Smooth sweep R→L' },
  { id: 'zoomIn', label: 'Zoom In', hint: 'Slow punch in' },
  { id: 'zoomOut', label: 'Zoom Out', hint: 'Slow pull back' },
];

export function BottomDock({
  activeTab,
  scene,
  selectedActor,
  selection,
  canDeleteSelected,
  deleteSelectedLabel,
  walkPathStep,
  dragBgMode,
  aiTargetScene,
  aiPromptDraft,
  aiSelectedCharIds,
  aiKeepBackground,
  isAiGenerating,
  aiError,
  onChangeAiPrompt,
  onAddAiChar,
  onRemoveAiCharAt,
  onUseStageCast,
  onClearAiCast,
  onToggleAiKeepBackground,
  onSetAiTargetSceneId,
  onSubmitAiDirector,
  onSetActiveTab,
  onToggleDragBgMode,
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
  previewingTurnId,
  onPreviewDialogueTurn,
  onSpawnAiCharacter,
  drawerHeightPx,
  minDrawerHeightPx = 96,
  maxDrawerHeightPx = 460,
  onChangeDrawerHeightPx,
  isDrawerCollapsed,
  onToggleDrawerCollapsed,
}: BottomDockProps) {
  const [internalDrawerH, setInternalDrawerH] = useState<number>(208);
  const [internalCollapsed, setInternalCollapsed] = useState<boolean>(false);
  const effectiveDrawerH = drawerHeightPx ?? internalDrawerH;
  const effectiveCollapsed = isDrawerCollapsed ?? internalCollapsed;

  const setEffectiveDrawerH = (next: number) => {
    setInternalDrawerH(next);
    onChangeDrawerHeightPx?.(next);
  };
  const toggleCollapsed = () => {
    if (onToggleDrawerCollapsed) {
      onToggleDrawerCollapsed();
    } else {
      setInternalCollapsed((v) => !v);
    }
  };

  const [libraryFilter, setLibraryFilter] = useState<'characters' | 'props' | 'aiMaker'>(
    'characters'
  );
  const [customSpriteName, setCustomSpriteName] = useState<string>('');
  const [aiCharPrompt, setAiCharPrompt] = useState<string>('');
  const [aiCharMode, setAiCharMode] = useState<AiCharacterMode>('sprite');
  const [aiRefImage, setAiRefImage] = useState<string | null>(null);
  const [isCreatingAiChar, setIsCreatingAiChar] = useState<boolean>(false);
  const [aiCharError, setAiCharError] = useState<string | null>(null);
  const [pendingAiModel, setPendingAiModel] = useState<AiCreatedCharacterResult | null>(null);
  const [selectedStepIdx, setSelectedStepIdx] = useState<number>(0);
  const aiPreviewCanvasRef = useRef<HTMLCanvasElement>(null);
  const bgFileRef = useRef<HTMLInputElement>(null);
  const customCharFileRef = useRef<HTMLInputElement>(null);
  const customPropFileRef = useRef<HTMLInputElement>(null);
  const customHandFileRef = useRef<HTMLInputElement>(null);
  const aiRefImageFileRef = useRef<HTMLInputElement>(null);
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
    if (activeTab === tab && effectiveCollapsed) {
      toggleCollapsed();
      return;
    }
    if (activeTab !== tab && !onToggleDrawerCollapsed) {
      setInternalCollapsed(false);
    }
    onSetActiveTab(activeTab === tab ? null : tab);
  };

  const handleDrawerSplitterDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    const startY = e.clientY;
    const startH = effectiveCollapsed ? minDrawerHeightPx : effectiveDrawerH;
    let expanded = !effectiveCollapsed;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    const onMove = (ev: PointerEvent) => {
      const dy = startY - ev.clientY;
      if (!expanded && dy > 10) {
        expanded = true;
        toggleCollapsed();
      }
      setEffectiveDrawerH(
        Math.max(
          minDrawerHeightPx,
          Math.min(maxDrawerHeightPx, Math.round(startH + dy))
        )
      );
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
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

  const handleUploadAiRefImage = async (file: File) => {
    const url = await readAndOptimizeUploadedImage(file, 512, false);
    if (!url) return;
    setAiRefImage(url);
    setAiCharError(null);
  };

  const handleGenerateAiCharacter = async (preferInstantVectorRig = false) => {
    const clean = aiCharPrompt.trim();
    if ((!clean && !aiRefImage) || isCreatingAiChar) return;
    setAiCharError(null);
    setIsCreatingAiChar(true);
    try {
      const created = await requestAiCreatedCharacter(
        clean,
        aiRefImage,
        aiCharMode,
        preferInstantVectorRig
      );
      if (created.customImageUrl) {
        preloadCustomSpriteImage(created.customImageUrl);
      }
      setPendingAiModel(created);
    } catch (err) {
      setAiCharError(
        err instanceof Error ? err.message : 'Could not create AI model.'
      );
    } finally {
      setIsCreatingAiChar(false);
    }
  };

  const handleCommitPendingAiModel = () => {
    if (!pendingAiModel) return;
    onSpawnAiCharacter(pendingAiModel);
    setPendingAiModel(null);
    setAiCharPrompt('');
    setAiRefImage(null);
  };

  useEffect(() => {
    const canvas = aiPreviewCanvasRef.current;
    if (!canvas || !pendingAiModel) return;
    const renderPreview = () => {
      drawActorPreviewCanvas(
        canvas,
        {
          actorType: pendingAiModel.actorType,
          kind: pendingAiModel.customImageUrl
            ? 'customSprite'
            : pendingAiModel.actorType === 'prop'
              ? pendingAiModel.propKind || 'giftBox'
              : pendingAiModel.kind,
          name: pendingAiModel.name,
          customImageUrl: pendingAiModel.customImageUrl,
          spriteArchetype: pendingAiModel.spriteArchetype,
          appearance: pendingAiModel.appearance,
          accentColor: pendingAiModel.appearance.primaryColor,
          handItem: pendingAiModel.handItem,
        },
        renderPreview
      );
    };
    renderPreview();
  }, [pendingAiModel]);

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

  const bgTransform: BackgroundTransform2D = scene.backgroundTransform || {
    scale: 1,
    offsetX: 0,
    offsetY: 0,
    fitMode: 'cover',
  };

  const sceneCamera: SceneCamera2D = scene.camera || {
    preset: 'wide',
    zoom: 1,
    focusX: 0.5,
    focusY: 0.5,
    autoFocusSpeaker: false,
  };

  const actorSteps = selectedActor?.steps || [];
  const activeStepIdx =
    actorSteps.length > 0
      ? Math.max(0, Math.min(actorSteps.length - 1, selectedStepIdx))
      : -1;
  const activeChainStep =
    activeStepIdx >= 0 ? actorSteps[activeStepIdx] : null;

  const patchBgTransform = (patch: Partial<BackgroundTransform2D>) => {
    onUpdateScene({
      backgroundTransform: {
        ...bgTransform,
        ...patch,
      },
    });
  };

  const patchCamera = (patch: Partial<SceneCamera2D>) => {
    onUpdateScene({
      camera: {
        ...sceneCamera,
        ...patch,
      },
    });
  };

  const patchTextStyle = (patch: Partial<TextStyle2D>) => {
    if (!selectedActor) return;
    const cur: TextStyle2D = selectedActor.textStyle || {
      fontStyle: 'cartoonBold',
      color: '#0F172A',
      opacity: 1,
      bubbleVariant: 'speech',
      fontSizeScale: 1,
    };
    onUpdateActor(selectedActor.id, {
      textStyle: { ...cur, ...patch },
    });
  };

  const recomputeStepTimings = (stepsList: ActorStep2D[]): ActorStep2D[] => {
    let cursor = selectedActor?.startTime ?? 0;
    return stepsList.map((st) => {
      const dur = Math.max(0.5, st.endTime - st.startTime);
      const startTime = Number(cursor.toFixed(2));
      const endTime = Number((startTime + dur).toFixed(2));
      cursor = endTime;
      return { ...st, startTime, endTime };
    });
  };

  const handleAddNextActivity = () => {
    if (!selectedActor) return;
    const existing = selectedActor.steps ? [...selectedActor.steps] : [];
    if (existing.length === 0) {
      const sStart = selectedActor.startTime ?? 0;
      const totalSpan = Math.max(
        2,
        (selectedActor.endTime ?? scene.duration) - sStart
      );
      const hasWalk =
        selectedActor.hasMotionPath &&
        typeof selectedActor.moveToX === 'number' &&
        typeof selectedActor.moveToY === 'number';
      const walkEst = hasWalk
        ? computeWalkDurationSec(
            selectedActor.x,
            selectedActor.y,
            selectedActor.moveToX as number,
            selectedActor.moveToY as number,
            selectedActor.speed
          )
        : 0;
      const splitDur = hasWalk
        ? Number(Math.max(2.0, walkEst || 2.5).toFixed(1))
        : Number(Math.max(2.0, Math.min(3.5, totalSpan / 2)).toFixed(1));
      const firstEnd = Number((sStart + splitDur).toFixed(1));
      const secondEnd = Number(
        Math.max(firstEnd + 2.5, selectedActor.endTime ?? scene.duration).toFixed(1)
      );
      const destX = hasWalk ? (selectedActor.moveToX as number) : selectedActor.x;
      const destY = hasWalk ? (selectedActor.moveToY as number) : selectedActor.y;

      const step1: ActorStep2D = {
        startTime: sStart,
        endTime: firstEnd,
        fromX: selectedActor.x,
        fromY: selectedActor.y,
        toX: destX,
        toY: destY,
        flipX: selectedActor.flipX,
        activity: selectedActor.activity,
        expression: selectedActor.expression,
        handItem: selectedActor.handItem ?? null,
        dialogue:
          selectedActor.activity === 'Walk' || selectedActor.activity === 'Run'
            ? ''
            : selectedActor.dialogue,
      };
      const step2: ActorStep2D = {
        startTime: firstEnd,
        endTime: secondEnd,
        fromX: destX,
        fromY: destY,
        toX: destX,
        toY: destY,
        flipX: selectedActor.flipX,
        activity: 'Talk (Lip-Sync)',
        expression: 'Happy',
        handItem: selectedActor.handItem ?? null,
        dialogue: selectedActor.dialogue || 'Hello!',
      };
      onUpdateActor(selectedActor.id, {
        steps: [step1, step2],
        endTime: Math.max(selectedActor.endTime, secondEnd),
      });
      setSelectedStepIdx(1);
    } else {
      const last = existing[existing.length - 1];
      const newStart = last.endTime;
      const newEnd = Number((newStart + 2.5).toFixed(1));
      const nextStep: ActorStep2D = {
        startTime: newStart,
        endTime: newEnd,
        fromX: last.toX,
        fromY: last.toY,
        toX: last.toX,
        toY: last.toY,
        flipX: last.flipX,
        activity:
          last.activity === 'Walk' || last.activity === 'Run'
            ? 'Talk (Lip-Sync)'
            : 'Wave',
        expression: last.expression || 'Happy',
        handItem: last.handItem ?? null,
        dialogue:
          last.activity === 'Walk' || last.activity === 'Run'
            ? 'Here I am!'
            : '',
      };
      const nextSteps = [...existing, nextStep];
      onUpdateActor(selectedActor.id, {
        steps: nextSteps,
        endTime: Math.max(selectedActor.endTime, newEnd),
      });
      setSelectedStepIdx(nextSteps.length - 1);
    }
  };

  const handlePatchActiveStep = (patch: Partial<ActorStep2D>) => {
    if (!selectedActor || activeStepIdx < 0 || !actorSteps[activeStepIdx]) return;
    const nextSteps = actorSteps.map((st, idx) =>
      idx === activeStepIdx ? { ...st, ...patch } : st
    );
    const recomputed =
      patch.endTime !== undefined || patch.startTime !== undefined
        ? recomputeStepTimings(nextSteps)
        : nextSteps;
    const lastEnd = recomputed[recomputed.length - 1]?.endTime ?? selectedActor.endTime;
    onUpdateActor(selectedActor.id, {
      steps: recomputed,
      endTime: Math.max(selectedActor.endTime, lastEnd),
    });
  };

  const handleDeleteActiveStep = () => {
    if (!selectedActor || activeStepIdx < 0) return;
    if (actorSteps.length <= 1) {
      onUpdateActor(selectedActor.id, { steps: undefined });
      setSelectedStepIdx(0);
      return;
    }
    const filtered = actorSteps.filter((_, i) => i !== activeStepIdx);
    const recomputed = recomputeStepTimings(filtered);
    onUpdateActor(selectedActor.id, { steps: recomputed });
    setSelectedStepIdx(Math.max(0, activeStepIdx - 1));
  };

  return (
    <footer className="shrink-0 bg-[#111622] border-t border-white/12 z-30 flex flex-col">
      {/* Docked Resizable Tool Drawer */}
      {activeTab !== null && (
        <div
          style={
            effectiveCollapsed
              ? { height: '46px' }
              : { height: `${effectiveDrawerH}px` }
          }
          className="border-b border-white/10 bg-[#0D121C] flex flex-col overflow-hidden transition-[height] duration-150"
        >
          {/* Draggable Horizontal Splitter Bar (Between Timeline & Bottom Drawer) */}
          <div
            onPointerDown={handleDrawerSplitterDrag}
            role="separator"
            aria-orientation="horizontal"
            title="Drag ═ up or down to resize Tool Drawer"
            className="h-2.5 shrink-0 bg-[#151D2E] hover:bg-amber-500/35 border-b border-white/10 cursor-ns-resize flex items-center justify-center touch-none transition-colors"
          >
            <span className="w-12 h-1 rounded-full bg-slate-400/80" />
          </div>

          <div className="h-9 px-3 border-b border-white/8 bg-[#121928] flex items-center justify-between gap-2 shrink-0">
            <span className="text-xs font-bold text-amber-300 truncate">
              {activeTab === 'library' && 'Characters, Props & Custom Image Upload'}
              {activeTab === 'background' && 'Scene Background, Size & Position'}
              {activeTab === 'action' && 'Character Action Chain & Hand Prop'}
              {activeTab === 'walk' && 'Walk Path (A ➔ B) & Speed'}
              {activeTab === 'camera' && 'Camera Zoom, Close-Up & Pan'}
              {activeTab === 'effects' && 'Scene Weather & Animated Effects'}
              {activeTab === 'voice' && 'Voiceover, Speech Rules & Text Font'}
              {activeTab === 'aiDirector' &&
                (aiTargetScene
                  ? `AI Director ✨ — Edit & Rebuild "${aiTargetScene.title}"`
                  : 'AI Director ✨ — Prompt to Animated Scene (Bangla / English)')}
            </span>
            <div className="flex items-center gap-1.5 shrink-0">
              {canDeleteSelected && activeTab !== 'aiDirector' && !effectiveCollapsed && (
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
                onClick={toggleCollapsed}
                title={effectiveCollapsed ? 'Expand Drawer (▲)' : 'Collapse / Minimize Drawer (▼)'}
                aria-label={effectiveCollapsed ? 'Expand Drawer' : 'Collapse Drawer'}
                className="h-7 px-2 rounded-lg bg-[#1A2438] hover:bg-[#253350] border border-white/15 text-slate-200 text-xs font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap transition-colors"
              >
                {effectiveCollapsed ? (
                  <ChevronUp className="w-3.5 h-3.5 text-amber-300" />
                ) : (
                  <ChevronDown className="w-3.5 h-3.5 text-amber-300" />
                )}
                <span className="hidden sm:inline">
                  {effectiveCollapsed ? 'Expand' : 'Minimize'}
                </span>
              </button>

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

          {!effectiveCollapsed && (
          <div
            className={`p-2.5 sm:p-3 overflow-y-auto studio-scroll flex-1 space-y-2.5 ${
              activeTab === 'aiDirector' ? 'pb-16' : ''
            }`}
          >
            {/* 1. + CHARACTER & PROPS + PROMINENT AI MODEL MAKER BANNER + CUSTOM SPRITE UPLOAD */}
            {activeTab === 'library' && (
              <div className="space-y-2.5">
                {/* Prominent Pinned Banner at Top of Drawer */}
                <div className="p-2.5 rounded-xl bg-gradient-to-r from-violet-600/35 via-fuchsia-600/25 to-amber-500/30 border border-amber-400/60 flex flex-wrap items-center justify-between gap-2 shadow-sm">
                  <div className="flex items-center gap-2 min-w-0">
                    <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-violet-500 to-amber-400 flex items-center justify-center text-slate-950 shrink-0 shadow">
                      <Sparkles className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-extrabold text-amber-200 truncate">
                        ✨ Create Model with AI (Bangla / English)
                      </div>
                      <div className="text-[11px] text-slate-200/90 truncate">
                        Describe any Human, Animal, or upload a Reference Photo!
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setLibraryFilter(libraryFilter === 'aiMaker' ? 'characters' : 'aiMaker')
                    }
                    className={`min-h-[34px] px-3 py-1 rounded-lg text-xs font-extrabold flex items-center gap-1.5 cursor-pointer shrink-0 transition-colors ${
                      libraryFilter === 'aiMaker'
                        ? 'bg-[#171F30] text-slate-100 border border-white/20'
                        : 'bg-gradient-to-r from-amber-400 to-orange-500 hover:from-amber-300 hover:to-orange-400 text-slate-950 shadow'
                    }`}
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>
                      {libraryFilter === 'aiMaker'
                        ? 'Browse Characters'
                        : '✨ Create Model with AI'}
                    </span>
                  </button>
                </div>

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
                  <button
                    type="button"
                    onClick={() => setLibraryFilter('aiMaker')}
                    className={`min-h-[36px] px-3.5 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer border transition-colors ${
                      libraryFilter === 'aiMaker'
                        ? 'bg-gradient-to-r from-violet-500 to-fuchsia-500 text-white border-violet-300 shadow-[0_0_12px_rgba(168,85,247,0.45)]'
                        : 'bg-violet-500/15 hover:bg-violet-500/25 text-violet-200 border-violet-400/40'
                    }`}
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>✨ AI Model Maker</span>
                  </button>

                  {libraryFilter !== 'aiMaker' && (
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
                  )}
                </div>

                {libraryFilter === 'aiMaker' ? (
                  <div className="p-3 rounded-xl bg-gradient-to-br from-[#17142C] to-[#111827] border border-violet-400/35 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div className="text-xs font-bold text-violet-200 flex items-center gap-1.5">
                          <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                          <span>✨ Universal AI 2D Character, Animal &amp; Prop Generator</span>
                        </div>
                        <p className="text-[11px] text-slate-400 mt-0.5">
                          Describe ANY human, king, bride, dragon, animal, or vehicle (English / Bangla) — generates a cutout 2D sprite or custom 2.5D rig with preview!
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <input
                          ref={aiRefImageFileRef}
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (f) void handleUploadAiRefImage(f);
                            e.target.value = '';
                          }}
                        />
                        <button
                          type="button"
                          onClick={() => aiRefImageFileRef.current?.click()}
                          className="min-h-[34px] px-2.5 py-1 rounded-lg bg-sky-500/15 hover:bg-sky-500/25 border border-sky-400/45 text-[11px] font-bold text-sky-200 flex items-center gap-1.5 cursor-pointer"
                        >
                          <ImageIcon className="w-3.5 h-3.5" />
                          <span>
                            {aiRefImage ? 'Change Reference Photo' : '+ Reference Photo (Optional)'}
                          </span>
                        </button>
                      </div>
                    </div>

                    {aiRefImage && (
                      <div className="flex items-center gap-2.5 p-2 rounded-lg bg-[#0D1322] border border-sky-400/35">
                        <img
                          src={aiRefImage}
                          alt="AI model reference"
                          className="w-10 h-10 rounded-md object-cover border border-white/15 shrink-0"
                        />
                        <div className="text-[11px] text-sky-200 flex-1 min-w-0 truncate">
                          Reference photo attached — AI will match its look &amp; colors.
                        </div>
                        <button
                          type="button"
                          onClick={() => setAiRefImage(null)}
                          className="h-7 px-2 rounded-md bg-rose-500/20 hover:bg-rose-500/35 text-[11px] text-rose-200 cursor-pointer flex items-center gap-1"
                        >
                          <X className="w-3 h-3" />
                          <span>Remove</span>
                        </button>
                      </div>
                    )}

                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                        Model Type:
                      </span>
                      <button
                        type="button"
                        onClick={() => setAiCharMode('sprite')}
                        className={`min-h-[32px] px-2.5 py-1 rounded-lg text-[11px] font-bold border cursor-pointer transition-colors ${
                          aiCharMode === 'sprite'
                            ? 'bg-amber-400 text-slate-950 border-amber-300 shadow-sm'
                            : 'bg-[#0D1322] text-slate-300 border-white/15 hover:border-violet-400/45'
                        }`}
                      >
                        🎨 AI Painted Sprite
                      </button>
                      <button
                        type="button"
                        onClick={() => setAiCharMode('rig')}
                        className={`min-h-[32px] px-2.5 py-1 rounded-lg text-[11px] font-bold border cursor-pointer transition-colors ${
                          aiCharMode === 'rig'
                            ? 'bg-amber-400 text-slate-950 border-amber-300 shadow-sm'
                            : 'bg-[#0D1322] text-slate-300 border-white/15 hover:border-violet-400/45'
                        }`}
                      >
                        🎭 Animated 2.5D Rig
                      </button>
                      <span className="text-[10px] text-slate-400 hidden sm:inline">
                        {aiCharMode === 'sprite'
                          ? 'AI-painted transparent 2D sprite cutout + head-bob & lip-sync rig'
                          : 'AI Sprite + 2.5D articulated rig (or instant parametric vector rig fallback)'}
                      </span>
                    </div>

                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                      <input
                        type="text"
                        value={aiCharPrompt}
                        onChange={(e) => setAiCharPrompt(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            void handleGenerateAiCharacter(false);
                          }
                        }}
                        placeholder="e.g. Indian King with golden crown and cape, Hijab girl, Green dragon, Red racing car..."
                        maxLength={220}
                        className="flex-1 min-h-[40px] px-3 rounded-xl bg-[#080B12] border border-violet-400/40 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-amber-400"
                      />
                      <button
                        type="button"
                        disabled={isCreatingAiChar || (!aiCharPrompt.trim() && !aiRefImage)}
                        onClick={() => void handleGenerateAiCharacter(false)}
                        className="min-h-[40px] px-4 rounded-xl bg-gradient-to-r from-amber-400 to-orange-500 hover:from-amber-300 hover:to-orange-400 disabled:opacity-50 text-slate-950 text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap shadow-md"
                      >
                        {isCreatingAiChar ? (
                          <>
                            <Loader2 className="w-4 h-4 animate-spin" />
                            <span>Generating 2D Model...</span>
                          </>
                        ) : (
                          <>
                            <Sparkles className="w-4 h-4" />
                            <span>
                              {aiCharMode === 'sprite'
                                ? '🎨 Paint Sprite with AI'
                                : '✨ Create Model with AI'}
                            </span>
                          </>
                        )}
                      </button>
                    </div>

                    {pendingAiModel && (
                      <div className="p-2.5 rounded-xl bg-[#0B111E] border border-emerald-400/45 flex flex-col sm:flex-row items-center gap-3 shadow-md">
                        <canvas
                          ref={aiPreviewCanvasRef}
                          width={160}
                          height={160}
                          className="w-24 h-24 sm:w-28 sm:h-28 rounded-xl border border-white/15 bg-[#101827] shrink-0"
                        />
                        <div className="flex-1 min-w-0 w-full space-y-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <input
                              type="text"
                              value={pendingAiModel.name}
                              onChange={(e) =>
                                setPendingAiModel((prev) =>
                                  prev ? { ...prev, name: e.target.value } : prev
                                )
                              }
                              maxLength={24}
                              aria-label="Generated Model Name"
                              className="h-8 px-2.5 rounded-lg bg-[#080B12] border border-white/15 text-xs font-bold text-amber-200 focus:outline-none focus:border-amber-400 w-44 sm:w-52"
                            />
                            <span className="px-2 py-0.5 rounded-md bg-violet-500/20 border border-violet-400/35 text-[10px] font-bold text-violet-200">
                              {pendingAiModel.source === 'gemini-image'
                                ? 'AI 2D Sprite + 2.5D Rig'
                                : pendingAiModel.source === 'gemini'
                                  ? 'Gemini 2.5D Rig'
                                  : 'Parametric 2.5D Rig'}
                            </span>
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <button
                              type="button"
                              onClick={handleCommitPendingAiModel}
                              className="min-h-[34px] px-3.5 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-extrabold flex items-center gap-1.5 cursor-pointer shadow"
                            >
                              <Check className="w-3.5 h-3.5" />
                              <span>✓ Add to Scene</span>
                            </button>
                            <button
                              type="button"
                              disabled={isCreatingAiChar}
                              onClick={() => void handleGenerateAiCharacter(false)}
                              className="min-h-[34px] px-3 py-1.5 rounded-lg bg-[#1A2438] hover:bg-[#24324D] border border-white/15 text-slate-200 text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                            >
                              <RotateCcw className="w-3.5 h-3.5 text-amber-300" />
                              <span>↻ Regenerate</span>
                            </button>
                            <button
                              type="button"
                              disabled={isCreatingAiChar}
                              onClick={() =>
                                void handleGenerateAiCharacter(!pendingAiModel.customImageUrl ? false : true)
                              }
                              className="min-h-[34px] px-2.5 py-1.5 rounded-lg bg-violet-500/20 hover:bg-violet-500/30 border border-violet-400/40 text-violet-200 text-[11px] font-bold cursor-pointer disabled:opacity-50"
                            >
                              {pendingAiModel.customImageUrl
                                ? '🎭 Try Vector Rig'
                                : '🎨 Try AI Sprite'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setPendingAiModel(null)}
                              className="min-h-[34px] px-2.5 py-1.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/30 border border-rose-400/35 text-rose-200 text-[11px] font-semibold cursor-pointer"
                            >
                              Discard
                            </button>
                          </div>
                        </div>
                      </div>
                    )}

                    {aiCharError && (
                      <div className="text-[11px] text-rose-300 bg-rose-500/15 border border-rose-400/35 px-2.5 py-1.5 rounded-lg">
                        {aiCharError}
                      </div>
                    )}

                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mr-1">
                        Try:
                      </span>
                      {[
                        'Indian King with golden crown and cape',
                        'লাল শাড়ি পরা গ্রাম্য বধূ',
                        'সাদা দাড়িওয়ালা দাদু লাঠি হাতে',
                        'Green flying dragon with horns',
                        'Hijab girl in purple dress',
                        'Red racing car',
                      ].map((sample) => (
                        <button
                          key={sample}
                          type="button"
                          onClick={() => setAiCharPrompt(sample)}
                          className="min-h-[30px] px-2.5 py-1 rounded-lg bg-[#1F1C3A] hover:bg-violet-500/30 border border-violet-400/30 text-[11px] text-violet-100 cursor-pointer transition-colors"
                        >
                          {sample}
                        </button>
                      ))}
                    </div>
                  </div>
                ) : libraryFilter === 'characters' ? (
                  <div className="grid grid-cols-4 sm:grid-cols-7 lg:grid-cols-9 gap-2">
                    <button
                      type="button"
                      onClick={() => setLibraryFilter('aiMaker')}
                      className="p-1.5 rounded-xl bg-violet-500/15 hover:bg-violet-500/25 border border-dashed border-violet-400/70 flex flex-col items-center justify-center gap-1 cursor-pointer transition-colors"
                    >
                      <div className="w-12 h-12 rounded-lg bg-violet-500/20 flex items-center justify-center text-amber-300">
                        <Sparkles className="w-5 h-5" />
                      </div>
                      <span className="text-[10px] font-bold text-violet-200 truncate w-full text-center">
                        ✨ AI Maker
                      </span>
                    </button>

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

            {/* 2. BACKGROUND (SCENE + RESIZE / MOVE CONTROLS) */}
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
                    className="min-h-[40px] px-3.5 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                  >
                    <Upload className="w-4 h-4" />
                    <span>+ Upload Photo</span>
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

                  <button
                    type="button"
                    onClick={onToggleDragBgMode}
                    className={`min-h-[40px] px-3 rounded-xl text-xs font-bold border flex items-center gap-1.5 cursor-pointer transition-colors ${
                      dragBgMode
                        ? 'bg-emerald-500 text-slate-950 border-emerald-300 shadow-[0_0_12px_rgba(16,185,129,0.45)]'
                        : 'bg-[#151D2E] hover:bg-[#1E2A42] text-slate-100 border-white/15'
                    }`}
                  >
                    <Move className="w-4 h-4" />
                    <span>
                      {dragBgMode ? 'Move/Resize BG: ON' : 'Move/Resize BG'}
                    </span>
                  </button>

                  {([
                    { scale: 0.25, label: '25%' },
                    { scale: 0.5, label: '50%' },
                  ] as const).map((preset) => (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() =>
                        patchBgTransform({
                          fitMode: 'custom',
                          scale: preset.scale,
                          offsetX: 0,
                          offsetY: 0,
                        })
                      }
                      className={`min-h-[40px] px-2.5 rounded-xl text-xs font-semibold border cursor-pointer ${
                        Math.abs(bgTransform.scale - preset.scale) < 0.03
                          ? 'bg-amber-500 text-slate-950 border-amber-400'
                          : 'bg-[#151D2E] text-slate-200 border-white/10 hover:border-white/25'
                      }`}
                    >
                      {preset.label}
                    </button>
                  ))}

                  <button
                    type="button"
                    onClick={() =>
                      patchBgTransform({
                        fitMode: 'fit',
                        scale: 1,
                        offsetX: 0,
                        offsetY: 0,
                      })
                    }
                    className={`min-h-[40px] px-2.5 rounded-xl text-xs font-semibold border cursor-pointer ${
                      bgTransform.fitMode === 'fit'
                        ? 'bg-amber-500 text-slate-950 border-amber-400'
                        : 'bg-[#151D2E] text-slate-200 border-white/10 hover:border-white/25'
                    }`}
                  >
                    100% Fit
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      patchBgTransform({
                        fitMode: 'cover',
                        scale: 1,
                        offsetX: 0,
                        offsetY: 0,
                      })
                    }
                    className={`min-h-[40px] px-2.5 rounded-xl text-xs font-semibold border cursor-pointer ${
                      bgTransform.fitMode === 'cover' &&
                      Math.abs(bgTransform.scale - 1) < 0.02
                        ? 'bg-amber-500 text-slate-950 border-amber-400'
                        : 'bg-[#151D2E] text-slate-200 border-white/10 hover:border-white/25'
                    }`}
                  >
                    Fill Stage
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      patchBgTransform({
                        fitMode: 'cover',
                        scale: 1,
                        offsetX: 0,
                        offsetY: 0,
                      })
                    }
                    className="min-h-[40px] px-2.5 rounded-xl bg-[#151D2E] hover:bg-[#1E2A42] border border-white/10 text-xs font-semibold text-slate-300 flex items-center gap-1 cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Reset</span>
                  </button>

                  <div className="flex items-center gap-2 ml-auto bg-[#151D2E] px-3 py-1.5 rounded-xl border border-white/10">
                    <span className="text-xs text-slate-300 whitespace-nowrap">
                      Scene Length:{' '}
                      <strong className="text-amber-300">{scene.duration}s</strong>
                    </span>
                    <input
                      type="range"
                      min={1}
                      max={60}
                      step={1}
                      value={scene.duration}
                      onChange={(e) =>
                        onUpdateScene({ duration: Number(e.target.value) })
                      }
                      aria-label="Scene length seconds"
                      className="w-24 accent-amber-500 cursor-pointer"
                    />
                  </div>
                </div>

                {/* Background Resize / Scale (25%–250%) & Horizontal / Vertical Position Sliders */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 bg-[#121928] p-2 rounded-xl border border-white/10">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] text-slate-300 font-semibold whitespace-nowrap">
                      Bg Size / Scale:{' '}
                      <strong className="text-amber-300">
                        {Math.round(bgTransform.scale * 100)}%
                      </strong>
                    </span>
                    <input
                      type="range"
                      min={0.25}
                      max={2.5}
                      step={0.05}
                      value={bgTransform.scale}
                      onChange={(e) =>
                        patchBgTransform({
                          scale: Number(e.target.value),
                          fitMode: 'custom',
                        })
                      }
                      aria-label="Background size scale"
                      className="w-28 accent-amber-500 cursor-pointer"
                    />
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] text-slate-300 font-semibold whitespace-nowrap">
                      Horizontal (X):{' '}
                      <strong className="text-sky-300">
                        {Math.round(bgTransform.offsetX * 100)}%
                      </strong>
                    </span>
                    <input
                      type="range"
                      min={-0.7}
                      max={0.7}
                      step={0.02}
                      value={bgTransform.offsetX}
                      onChange={(e) =>
                        patchBgTransform({
                          offsetX: Number(e.target.value),
                          fitMode: 'custom',
                        })
                      }
                      aria-label="Background horizontal position"
                      className="w-28 accent-sky-400 cursor-pointer"
                    />
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] text-slate-300 font-semibold whitespace-nowrap">
                      Vertical (Y):{' '}
                      <strong className="text-sky-300">
                        {Math.round(bgTransform.offsetY * 100)}%
                      </strong>
                    </span>
                    <input
                      type="range"
                      min={-0.7}
                      max={0.7}
                      step={0.02}
                      value={bgTransform.offsetY}
                      onChange={(e) =>
                        patchBgTransform({
                          offsetY: Number(e.target.value),
                          fitMode: 'custom',
                        })
                      }
                      aria-label="Background vertical position"
                      className="w-28 accent-sky-400 cursor-pointer"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-4 sm:grid-cols-6 gap-1.5">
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

            {/* 3. CHARACTER ACTION CHAIN & HAND PROP */}
            {activeTab === 'action' && (
              <div className="space-y-2.5">
                {renderActorSelectorRow()}
                {selectedActor && (
                  <>
                    {/* Multi-Activity Chaining Sequence (+ Add Next Activity) */}
                    <div className="p-2 rounded-xl bg-[#121928] border border-white/10 space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-amber-300">
                          Activity Sequence ({actorSteps.length > 0 ? `${actorSteps.length} Steps` : 'Single Action'})
                        </span>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={handleAddNextActivity}
                            className="h-7 px-2.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-[11px] font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            <span>+ Add Next Activity</span>
                          </button>
                          {actorSteps.length > 0 && (
                            <button
                              type="button"
                              onClick={handleDeleteActiveStep}
                              className="h-7 px-2 rounded-lg bg-rose-500/20 hover:bg-rose-500 text-rose-200 hover:text-white text-[11px] font-semibold flex items-center gap-1 cursor-pointer transition-colors"
                            >
                              <Trash2 className="w-3 h-3" />
                              <span>
                                {actorSteps.length > 1
                                  ? `Delete Step ${activeStepIdx + 1}`
                                  : 'Single Mode'}
                              </span>
                            </button>
                          )}
                        </div>
                      </div>

                      {actorSteps.length > 0 && (
                        <>
                          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 no-scrollbar">
                            {actorSteps.map((st, idx) => {
                              const active = idx === activeStepIdx;
                              return (
                                <button
                                  key={`step-${idx}`}
                                  type="button"
                                  onClick={() => setSelectedStepIdx(idx)}
                                  className={`min-h-[34px] px-2.5 py-1 rounded-lg text-[11px] font-bold border whitespace-nowrap shrink-0 cursor-pointer flex items-center gap-1 ${
                                    active
                                      ? 'bg-sky-500 text-slate-950 border-sky-300'
                                      : 'bg-[#172034] text-slate-200 border-white/10 hover:border-white/25'
                                  }`}
                                >
                                  <span>{idx + 1}.</span>
                                  <span>{ACTIVITY_EMOJI[st.activity]}</span>
                                  <span>
                                    {ACTIVITY_SHORT_LABEL[st.activity] ??
                                      st.activity}
                                  </span>
                                  <span className="opacity-75 font-normal">
                                    ({st.startTime.toFixed(1)}–{st.endTime.toFixed(1)}s)
                                  </span>
                                </button>
                              );
                            })}
                          </div>

                          {activeChainStep && (
                            <div className="flex flex-wrap items-center gap-2 pt-0.5">
                              <div className="flex items-center gap-2 bg-[#0B1019] px-2.5 py-1 rounded-lg border border-white/10">
                                <span className="text-[11px] text-slate-300 whitespace-nowrap">
                                  Step {activeStepIdx + 1} Duration:{' '}
                                  <strong className="text-sky-300">
                                    {(
                                      activeChainStep.endTime -
                                      activeChainStep.startTime
                                    ).toFixed(1)}
                                    s
                                  </strong>
                                </span>
                                <input
                                  type="range"
                                  min={0.5}
                                  max={30}
                                  step={0.5}
                                  value={Number(
                                    Math.max(
                                      0.5,
                                      activeChainStep.endTime -
                                        activeChainStep.startTime
                                    ).toFixed(1)
                                  )}
                                  onChange={(e) => {
                                    const newDur = Number(e.target.value);
                                    handlePatchActiveStep({
                                      endTime: Number(
                                        (activeChainStep.startTime + newDur).toFixed(2)
                                      ),
                                    });
                                  }}
                                  aria-label="Step duration seconds"
                                  className="w-20 accent-sky-400 cursor-pointer"
                                />
                              </div>

                              <input
                                type="text"
                                value={activeChainStep.dialogue || ''}
                                onChange={(e) =>
                                  handlePatchActiveStep({
                                    dialogue: e.target.value,
                                  })
                                }
                                placeholder={`Step ${activeStepIdx + 1} speech line (optional)...`}
                                maxLength={140}
                                className="flex-1 min-w-[170px] h-8 px-2.5 rounded-lg bg-[#080B12] border border-white/12 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-sky-400"
                              />
                            </div>
                          )}
                        </>
                      )}
                    </div>

                    {/* Activities */}
                    <div>
                      <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                        {activeChainStep
                          ? `Step ${activeStepIdx + 1} Activity (${visibleActivities.length})`
                          : `Activities (${visibleActivities.length})`}
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {visibleActivities.map((act) => {
                          const currentAct = activeChainStep
                            ? activeChainStep.activity
                            : selectedActor.activity;
                          const isActive = currentAct === act;
                          return (
                            <button
                              key={act}
                              type="button"
                              onClick={() => {
                                if (activeChainStep) {
                                  handlePatchActiveStep({
                                    activity: act,
                                    ...(act === 'Walk' || act === 'Run'
                                      ? { dialogue: '' }
                                      : {}),
                                  });
                                } else {
                                  onUpdateActor(selectedActor.id, {
                                    activity: act,
                                  });
                                }
                              }}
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
                            {activeChainStep
                              ? `Step ${activeStepIdx + 1} Facial Expression`
                              : `Facial Expressions (${EXPRESSIONS_2D.length})`}
                          </div>
                          <div className="flex flex-wrap gap-1.5">
                            {EXPRESSIONS_2D.map((expr) => {
                              const meta = EXPRESSION_META[expr];
                              const currentExpr = activeChainStep
                                ? activeChainStep.expression ||
                                  selectedActor.expression
                                : selectedActor.expression;
                              const isActive = currentExpr === expr;
                              return (
                                <button
                                  key={expr}
                                  type="button"
                                  onClick={() => {
                                    if (activeChainStep) {
                                      handlePatchActiveStep({
                                        expression: expr,
                                      });
                                    } else {
                                      onUpdateActor(selectedActor.id, {
                                        expression: expr,
                                      });
                                    }
                                  }}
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

            {/* 4.5. CAMERA CLOSE-UP ZOOM & PAN */}
            {activeTab === 'camera' && (
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      patchCamera({
                        autoFocusSpeaker: !sceneCamera.autoFocusSpeaker,
                      })
                    }
                    className={`min-h-[40px] px-3.5 rounded-xl text-xs font-bold border flex items-center gap-2 cursor-pointer transition-colors ${
                      sceneCamera.autoFocusSpeaker
                        ? 'bg-emerald-500 text-slate-950 border-emerald-300 shadow-[0_0_14px_rgba(16,185,129,0.35)]'
                        : 'bg-[#151D2E] hover:bg-[#1E2A42] text-slate-100 border-white/15'
                    }`}
                  >
                    <Maximize2 className="w-4 h-4" />
                    <span>
                      Auto Close-Up on Speaker (1.5x):{' '}
                      {sceneCamera.autoFocusSpeaker ? 'ON' : 'OFF'}
                    </span>
                  </button>

                  {selectedActor && (
                    <button
                      type="button"
                      onClick={() =>
                        patchCamera({
                          preset: 'closeup',
                          zoom: Math.max(1.55, sceneCamera.zoom || 1.6),
                          focusX: selectedActor.x,
                          focusY: Math.max(0.22, selectedActor.y - 0.16),
                        })
                      }
                      className="min-h-[40px] px-3 rounded-xl bg-amber-500/20 hover:bg-amber-500/35 border border-amber-400/50 text-amber-200 text-xs font-bold cursor-pointer"
                    >
                      Focus {selectedActor.name}
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() =>
                      onUpdateScene({
                        camera: {
                          preset: 'wide',
                          zoom: 1,
                          focusX: 0.5,
                          focusY: 0.5,
                          autoFocusSpeaker: false,
                        },
                      })
                    }
                    className="min-h-[40px] px-3 rounded-xl bg-[#151D2E] hover:bg-[#1E2A42] border border-white/10 text-xs font-semibold text-slate-300 flex items-center gap-1 cursor-pointer ml-auto"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Reset Camera</span>
                  </button>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-1.5">
                  {CAMERA_PRESET_OPTIONS.map((opt) => {
                    const active = sceneCamera.preset === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() =>
                          patchCamera({
                            preset: opt.id,
                            zoom:
                              opt.id === 'wide'
                                ? 1
                                : opt.id === 'closeup' ||
                                    opt.id === 'zoomIn' ||
                                    opt.id === 'zoomOut'
                                  ? Math.max(1.55, sceneCamera.zoom > 1.05 ? sceneCamera.zoom : 1.6)
                                  : Math.max(1.3, sceneCamera.zoom > 1.05 ? sceneCamera.zoom : 1.38),
                          })
                        }
                        className={`min-h-[44px] px-2.5 py-1.5 rounded-xl border text-left cursor-pointer transition-colors ${
                          active
                            ? 'bg-amber-500 text-slate-950 border-amber-300'
                            : 'bg-[#151D2E] hover:bg-[#1E2A42] text-slate-100 border-white/10'
                        }`}
                      >
                        <div className="text-[11px] font-bold truncate">
                          {opt.label}
                        </div>
                        <div
                          className={`text-[10px] truncate ${
                            active ? 'text-slate-900/80' : 'text-slate-400'
                          }`}
                        >
                          {opt.hint}
                        </div>
                      </button>
                    );
                  })}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 bg-[#121928] p-2 rounded-xl border border-white/10">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] text-slate-300 font-semibold whitespace-nowrap">
                      Camera Zoom:{' '}
                      <strong className="text-amber-300">
                        {(sceneCamera.zoom || 1).toFixed(1)}x
                      </strong>
                    </span>
                    <input
                      type="range"
                      min={1.0}
                      max={2.4}
                      step={0.05}
                      value={sceneCamera.zoom || 1}
                      onChange={(e) => {
                        const z = Number(e.target.value);
                        patchCamera({
                          zoom: z,
                          preset: z <= 1.02 ? 'wide' : sceneCamera.preset === 'wide' ? 'closeup' : sceneCamera.preset,
                        });
                      }}
                      aria-label="Camera zoom"
                      className="w-28 accent-amber-500 cursor-pointer"
                    />
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] text-slate-300 font-semibold whitespace-nowrap">
                      Focus X:{' '}
                      <strong className="text-sky-300">
                        {Math.round((sceneCamera.focusX ?? 0.5) * 100)}%
                      </strong>
                    </span>
                    <input
                      type="range"
                      min={0.1}
                      max={0.9}
                      step={0.02}
                      value={sceneCamera.focusX ?? 0.5}
                      onChange={(e) =>
                        patchCamera({ focusX: Number(e.target.value) })
                      }
                      aria-label="Camera focus X"
                      className="w-28 accent-sky-400 cursor-pointer"
                    />
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] text-slate-300 font-semibold whitespace-nowrap">
                      Focus Y:{' '}
                      <strong className="text-sky-300">
                        {Math.round((sceneCamera.focusY ?? 0.5) * 100)}%
                      </strong>
                    </span>
                    <input
                      type="range"
                      min={0.15}
                      max={0.85}
                      step={0.02}
                      value={sceneCamera.focusY ?? 0.5}
                      onChange={(e) =>
                        patchCamera({ focusY: Number(e.target.value) })
                      }
                      aria-label="Camera focus Y"
                      className="w-28 accent-sky-400 cursor-pointer"
                    />
                  </div>
                </div>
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

            {/* 6. TURN-BY-TURN CONVERSATION BUILDER + VOICE, MUSIC & TEXT STYLING */}
            {activeTab === 'voice' && (
              <div className="space-y-2.5">
                <ConversationBuilder
                  scene={scene}
                  selectedActor={selectedActor}
                  previewingTurnId={previewingTurnId}
                  onUpdateScene={onUpdateScene}
                  onSelectActor={onSelectActor}
                  onPreviewDialogueTurn={onPreviewDialogueTurn}
                />

                {renderActorSelectorRow()}
                <div className="flex flex-col sm:flex-row gap-2">
                  {selectedActor && (
                    <div className="flex-1 flex items-center gap-1.5">
                      <input
                        type="text"
                        value={selectedActor.dialogue}
                        onChange={(e) => {
                          const val = e.target.value;
                          const isWalking =
                            selectedActor.activity === 'Walk' ||
                            selectedActor.activity === 'Run';
                          onUpdateActor(selectedActor.id, {
                            dialogue: val,
                            // Never overwrite Walk/Run into Talk automatically!
                            activity:
                              val.trim().length > 0 &&
                              selectedActor.actorType === 'character' &&
                              selectedActor.activity === 'Idle' &&
                              !isWalking
                                ? 'Talk (Lip-Sync)'
                                : selectedActor.activity,
                          });
                        }}
                        placeholder={`Type what ${selectedActor.name} says (Silent while walking unless enabled)...`}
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

                {/* Speech Timing Toggle + Text Font, Color & Deep/Light Opacity Controls */}
                {selectedActor && (
                  <div className="space-y-2 p-2.5 rounded-xl bg-[#121928] border border-white/10">
                    {selectedActor.actorType === 'character' && (
                      <div className="space-y-1">
                        <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                          When Should {selectedActor.name} Talk?
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {(
                            [
                              {
                                id: 'standingStill',
                                label: 'Talk Only While Standing Still',
                              },
                              {
                                id: 'whileAction',
                                label: 'Talk While Performing Action',
                              },
                              {
                                id: 'whileWalking',
                                label: 'Talk While Walking',
                              },
                            ] as const
                          ).map((mode) => {
                            const curMode: SpeechTimingMode =
                              selectedActor.speechTiming ?? 'standingStill';
                            const active = curMode === mode.id;
                            return (
                              <button
                                key={mode.id}
                                type="button"
                                onClick={() =>
                                  onUpdateActor(selectedActor.id, {
                                    speechTiming: mode.id,
                                  })
                                }
                                className={`min-h-[36px] px-3 py-1 rounded-xl text-[11px] font-semibold border cursor-pointer transition-colors ${
                                  active
                                    ? 'bg-emerald-500 text-slate-950 border-emerald-300 font-bold'
                                    : 'bg-[#172034] text-slate-200 border-white/10 hover:border-white/25'
                                }`}
                              >
                                {mode.label}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {/* Font Family Selector */}
                    <div className="space-y-1">
                      <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                        Text Font Style
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {SPEECH_FONT_META.map((f) => {
                          const curFont: SpeechFontStyleId =
                            selectedActor.textStyle?.fontStyle ?? 'cartoonBold';
                          const active = curFont === f.id;
                          return (
                            <button
                              key={f.id}
                              type="button"
                              onClick={() => patchTextStyle({ fontStyle: f.id })}
                              style={{ fontFamily: f.cssFamily }}
                              className={`min-h-[34px] px-2.5 py-1 rounded-lg text-xs font-semibold border cursor-pointer transition-colors ${
                                active
                                  ? 'bg-amber-500 text-slate-950 border-amber-300 font-bold'
                                  : 'bg-[#172034] text-slate-100 border-white/10 hover:border-white/25'
                              }`}
                            >
                              {f.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Text Color + Deep/Light Opacity + Font Size + Bubble Style */}
                    <div className="flex flex-wrap items-center gap-3 pt-0.5">
                      <div className="flex items-center gap-1.5">
                        <span className="text-[11px] text-slate-300 font-semibold">
                          Color:
                        </span>
                        {TEXT_COLOR_SWATCHES.map((hex) => {
                          const active =
                            (selectedActor.textStyle?.color ?? '#0F172A').toUpperCase() ===
                            hex.toUpperCase();
                          return (
                            <button
                              key={hex}
                              type="button"
                              onClick={() => patchTextStyle({ color: hex })}
                              style={{ backgroundColor: hex }}
                              aria-label={`Text color ${hex}`}
                              className={`w-6 h-6 rounded-full border-2 cursor-pointer ${
                                active
                                  ? 'border-amber-400 scale-110'
                                  : 'border-white/30 opacity-85'
                              }`}
                            />
                          );
                        })}
                        <input
                          type="color"
                          value={selectedActor.textStyle?.color ?? '#0F172A'}
                          onChange={(e) =>
                            patchTextStyle({ color: e.target.value })
                          }
                          aria-label="Pick custom text color"
                          className="w-7 h-7 rounded cursor-pointer bg-transparent border-0"
                        />
                      </div>

                      <div className="flex items-center gap-2 bg-[#0B1019] px-2.5 py-1 rounded-lg border border-white/10">
                        <span className="text-[11px] text-slate-300 whitespace-nowrap">
                          Text Depth / Opacity:{' '}
                          <strong className="text-amber-300">
                            {Math.round(
                              (selectedActor.textStyle?.opacity ?? 1) * 100
                            )}
                            %
                          </strong>
                        </span>
                        <input
                          type="range"
                          min={0.1}
                          max={1.0}
                          step={0.05}
                          value={selectedActor.textStyle?.opacity ?? 1}
                          onChange={(e) =>
                            patchTextStyle({ opacity: Number(e.target.value) })
                          }
                          aria-label="Text color opacity from light to deep"
                          className="w-24 accent-amber-500 cursor-pointer"
                        />
                      </div>

                      <div className="flex items-center gap-2 bg-[#0B1019] px-2.5 py-1 rounded-lg border border-white/10">
                        <span className="text-[11px] text-slate-300 whitespace-nowrap">
                          Size:{' '}
                          <strong className="text-sky-300">
                            {Math.round(
                              (selectedActor.textStyle?.fontSizeScale ?? 1) * 100
                            )}
                            %
                          </strong>
                        </span>
                        <input
                          type="range"
                          min={0.7}
                          max={2.0}
                          step={0.05}
                          value={selectedActor.textStyle?.fontSizeScale ?? 1}
                          onChange={(e) =>
                            patchTextStyle({
                              fontSizeScale: Number(e.target.value),
                            })
                          }
                          aria-label="Text font size scale"
                          className="w-20 accent-sky-400 cursor-pointer"
                        />
                      </div>

                      <div className="flex items-center gap-1 flex-wrap">
                        {BUBBLE_VARIANT_META.map((bv) => {
                          const curBv: BubbleVariant2D =
                            selectedActor.textStyle?.bubbleVariant ?? 'speech';
                          const active = curBv === bv.id;
                          return (
                            <button
                              key={bv.id}
                              type="button"
                              onClick={() =>
                                patchTextStyle({ bubbleVariant: bv.id })
                              }
                              className={`h-8 px-2.5 rounded-lg text-[11px] font-semibold border cursor-pointer ${
                                active
                                  ? 'bg-emerald-500 text-slate-950 border-emerald-300 font-bold'
                                  : 'bg-[#172034] text-slate-200 border-white/10 hover:border-white/25'
                              }`}
                            >
                              {bv.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                )}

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
                      Rebuild &ldquo;{scene.title}&rdquo; ({Number(scene.duration.toFixed(1))}s)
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

                <SpellCheckField
                  multiline
                  rows={3}
                  value={aiPromptDraft}
                  onChange={onChangeAiPrompt}
                  maxLength={1500}
                  surfaceClassName="bg-[#070A11]"
                  placeholder="Describe your scene in Bangla or English (e.g. 'both are kissing each other boy and girl' or 'দুটি মেয়ে কাছাকাছি এসে মারামারি করছে')"
                  ariaLabel="AI Director Scene Prompt"
                  className="rounded-xl border border-violet-400/35 focus:border-violet-400 text-slate-100 placeholder:text-slate-500 focus:outline-none"
                />

                {/* Multi-Instance Cast Selection + Stage Cast Preservation */}
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      Cast ({aiSelectedCharIds.length === 0 ? 'Auto-detect from prompt' : `${aiSelectedCharIds.length} selected — tap again to add duplicate`})
                    </span>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={onToggleAiKeepBackground}
                        aria-pressed={aiKeepBackground}
                        title={
                          aiKeepBackground
                            ? 'Locked: Keeps current scene background intact when rebuilding. Click to enable Auto-Change Background.'
                            : 'Auto-Change Background ON: Picks a background from your prompt location. Click to lock current background.'
                        }
                        className={`h-6 px-2 rounded-md border text-[10px] font-semibold cursor-pointer transition-colors ${
                          aiKeepBackground
                            ? 'bg-emerald-500/20 hover:bg-emerald-500/35 border-emerald-400/50 text-emerald-200'
                            : 'bg-amber-500/20 hover:bg-amber-500/35 border-amber-400/50 text-amber-200'
                        }`}
                      >
                        {aiKeepBackground
                          ? '🔒 Keep Current Background'
                          : 'Auto-Change Background'}
                      </button>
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
          )}
        </div>
      )}

      {/* 7 Crystal-Clear Bottom Toolbar Buttons */}
      <nav
        aria-label="Cartoon Studio Main Toolbar"
        className="h-15 sm:h-16 px-1 sm:px-4 grid grid-cols-7 items-center gap-0.5 sm:gap-2 bg-[#111622] max-w-5xl w-full mx-auto"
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
              id: 'camera',
              label: 'Camera',
              icon: <Video className="w-4 h-4 sm:w-5 sm:h-5" />,
              badgeCount:
                sceneCamera.autoFocusSpeaker || sceneCamera.preset !== 'wide'
                  ? 1
                  : 0,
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
