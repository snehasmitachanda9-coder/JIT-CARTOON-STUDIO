import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowLeftRight,
  ArrowRight,
  ArrowUp,
  Box,
  Camera,
  Car,
  Check,
  Copy,
  GitBranch,
  Hand,
  Image as ImageIcon,
  Maximize2,
  MessageSquare,
  Mic,
  Monitor,
  Mountain,
  Move,
  Package,
  PawPrint,
  PenTool,
  Play,
  Plus,
  RotateCcw,
  RotateCw,
  Route,
  Search,
  Smartphone,
  Sparkles,
  Square as SquareIcon,
  Sun,
  Trash2,
  Upload,
  Users,
  Volume2,
  VolumeX,
  Wand2,
} from 'lucide-react';
import {
  ActorType,
  ANIMAL_META,
  AnimalKind,
  AnimationState,
  AspectRatioMode,
  BuiltInLibraryCategory,
  CAMERA_PRESETS,
  CameraPose,
  CameraPresetId,
  CameraZoomMode,
  CHARACTER_META,
  CharacterKind,
  CUSTOM_MODEL_RETENTION_MS,
  CustomBackgroundConfig,
  CustomModelBlueprint,
  ENTRANCE_EFFECT_META,
  EntranceEffect,
  EntranceExitConfig,
  ENVIRONMENT_META,
  EnvironmentId,
  EXIT_EFFECT_META,
  ExitEffect,
  FACIAL_EXPRESSIONS,
  FacialExpression,
  getActivitiesForModel,
  HANDHELD_ITEM_META,
  HandheldItemKind,
  HeldItemAttachment,
  LightingMode,
  MotionPathConfig,
  MotionPathMode,
  PROP_META,
  PropKind,
  SceneActor,
  SceneData,
  TransitionDirection,
  VEHICLE_META,
  VehicleKind,
} from '../types/studio';
import { LiveEffectPreviewKind, MotionPathEditMode } from '../three/StudioViewport';
import {
  getCachedThumbnail,
  getThumbnailKey,
  requestThumbnails,
  ThumbnailSpec,
} from '../three/thumbnailRenderer';

export type BottomToolId =
  | 'library'
  | 'scene'
  | 'activity'
  | 'move'
  | 'rotate'
  | 'scale'
  | 'voice';

export interface GeneratedStoryScript {
  storyTitle: string;
  scenes: Array<{
    title: string;
    environment: string;
    lighting: string;
    duration: number;
    cameraPreset: string;
    cameraZoom: string;
    cast: Array<{
      actorType?: string;
      kind: string;
      name: string;
      animation: string;
      expression: string;
      dialogue: string;
      heldItem?: string;
      x: number;
      z: number;
      walkToX?: number;
      walkToZ?: number;
    }>;
  }>;
}

interface BottomDockProps {
  activeTool: BottomToolId | null;
  onSelectTool: (tool: BottomToolId | null) => void;
  activeScene: SceneData;
  selectedActorId: string | null;
  aspectRatio: AspectRatioMode;
  customModels: CustomModelBlueprint[];
  motionPathEditMode: MotionPathEditMode;
  isRecordingMic: boolean;
  micDuration: number;
  onChangeAspectRatio: (ratio: AspectRatioMode) => void;
  onChangeEnvironment: (env: EnvironmentId) => void;
  onChangeLighting: (mode: LightingMode) => void;
  onApplyCameraPreset: (preset: CameraPresetId) => void;
  onApplyCustomCameraPose: (pose: CameraPose) => void;
  onSaveCameraPose: () => void;
  onResetCameraPose: () => void;
  onChangeCameraZoom: (zoom: CameraZoomMode) => void;
  onUpdateSceneDuration: (sceneId: string, duration: number) => void;
  onOpenLibraryPicker: (
    actorType: ActorType,
    kind: string,
    label: string,
    customBlueprint?: CustomModelBlueprint
  ) => void;
  onOpenUpdateActivity: (actor: SceneActor) => void;
  onDeleteCustomModel: (id: string) => void;
  onSelectActor: (id: string | null) => void;
  onUpdateActor: (id: string, patch: Partial<SceneActor>) => void;
  onTransformActor: (
    actorId: string,
    patch: {
      position?: [number, number];
      elevation?: number;
      rotationY?: number;
      scale?: number;
    },
    commit?: boolean
  ) => void;
  onDuplicateActor: (id: string) => void;
  onDeleteActor: (id: string) => void;
  onSetMotionPathEditMode: (mode: MotionPathEditMode) => void;
  onPreviewActorTransitions: (actor: SceneActor) => void;
  onTriggerEffectPreview: (actorId: string, kind: LiveEffectPreviewKind) => void;
  onToggleMicRecord: (targetActorId: string | null) => void;
  onUploadAudio: (targetActorId: string | null, file: File) => void;
  onClearAudio: (targetActorId: string | null) => void;
  onGenerateAIModel: (prompt: string) => Promise<CustomModelBlueprint | null>;
  onGenerateHandheldAIProp: (
    actorId: string,
    hand: 'left' | 'right',
    prompt: string
  ) => Promise<void>;
  onGenerateAIStory: (
    idea: string,
    language: 'English' | 'Bengali' | 'Bilingual'
  ) => Promise<GeneratedStoryScript | null>;
  onLoadStoryScript: (script: GeneratedStoryScript) => void;
  onUploadCustomAsset: (
    file: File,
    opts: { category: 'character' | 'prop'; removeBg: boolean }
  ) => Promise<void>;
  onUploadHandheldGLB: (
    actorId: string,
    hand: 'left' | 'right',
    file: File
  ) => void;
  onChangeCustomBackground: (bg: CustomBackgroundConfig | null) => void;
  onToggleCustomGround: (show: boolean) => void;
  onNotice: (msg: string) => void;
}

const ENV_IDS: EnvironmentId[] = [
  'village',
  'classroom',
  'park',
  'palace',
  'forest',
  'studio',
];

const ENV_SWATCH_GRADIENTS: Record<EnvironmentId, string> = {
  village: 'from-emerald-600/80 via-lime-500/50 to-sky-500/70',
  classroom: 'from-amber-600/80 via-orange-400/50 to-slate-700/80',
  park: 'from-teal-500/80 via-emerald-400/50 to-sky-400/70',
  palace: 'from-violet-600/80 via-amber-400/60 to-indigo-700/80',
  forest: 'from-indigo-900/90 via-emerald-800/70 to-cyan-700/60',
  studio: 'from-slate-600/80 via-sky-500/50 to-slate-900/90',
};

const HUMAN_CHAR_KINDS: CharacterKind[] = [
  'boy',
  'girl',
  'teenager',
  'man',
  'woman',
  'twins',
  'father',
  'mother',
  'son',
  'daughter',
  'kid',
  'teacher',
  'farmer',
  'doctor',
  'nurse',
  'police',
  'chef',
  'grandpa',
  'grandma',
  'king',
  'queen',
  'prince',
  'princess',
  'fairy',
  'angel',
  'witch',
  'wizard',
  'superhero',
];

const ANIMAL_KINDS: AnimalKind[] = [
  'dog',
  'cat',
  'rabbit',
  'monkey',
  'lion',
  'tiger',
  'elephant',
  'horse',
  'bird',
  'fish',
];

const VEHICLE_AND_SCIFI_ITEMS: Array<{
  actorType: ActorType;
  kind: string;
  label: string;
}> = [
  ...(Object.keys(VEHICLE_META) as VehicleKind[]).map((k) => ({
    actorType: 'vehicle' as ActorType,
    kind: k,
    label: VEHICLE_META[k].label,
  })),
  { actorType: 'character', kind: 'robot', label: CHARACTER_META.robot.label },
];

const PROP_KINDS: PropKind[] = [
  'tree',
  'hut',
  'house',
  'desk',
  'fountain',
  'football',
  'cricketBatBall',
  'books',
  'woodenStick',
  'toyGun',
  'magicWand',
  'sword',
  'smartphone',
];

const MODEL_PROMPT_EXAMPLES = [
  'a superhero boy with a red cape',
  'a yellow school bus',
  'a green dinosaur',
  'a golden crown king',
];

const QUICK_CAMERA_POSES: Array<{ id: string; label: string; pose: CameraPose }> = [
  { id: 'front', label: 'Front', pose: { position: [0, 1.75, 5.4], target: [0, 1.15, 0] } },
  { id: 'cinema', label: '3/4 Cinema', pose: { position: [4.2, 2.55, 5.1], target: [0, 1.15, -0.2] } },
  { id: 'closeup', label: 'Close-Up', pose: { position: [0.25, 1.65, 2.95], target: [0, 1.3, 0] } },
  { id: 'wide', label: 'Wide', pose: { position: [0, 2.6, 8.2], target: [0, 1.15, -0.5] } },
];

export function BottomDock({
  activeTool,
  onSelectTool,
  activeScene,
  selectedActorId,
  aspectRatio,
  customModels,
  motionPathEditMode,
  isRecordingMic,
  micDuration,
  onChangeAspectRatio,
  onChangeEnvironment,
  onChangeLighting,
  onApplyCameraPreset,
  onApplyCustomCameraPose,
  onSaveCameraPose,
  onResetCameraPose,
  onChangeCameraZoom,
  onUpdateSceneDuration,
  onOpenLibraryPicker,
  onOpenUpdateActivity,
  onDeleteCustomModel,
  onSelectActor,
  onUpdateActor,
  onTransformActor,
  onDuplicateActor,
  onDeleteActor,
  onSetMotionPathEditMode,
  onPreviewActorTransitions,
  onTriggerEffectPreview,
  onToggleMicRecord,
  onUploadAudio,
  onClearAudio,
  onGenerateAIModel,
  onGenerateHandheldAIProp,
  onGenerateAIStory,
  onLoadStoryScript,
  onUploadCustomAsset,
  onUploadHandheldGLB,
  onChangeCustomBackground,
  onToggleCustomGround,
  onNotice,
}: BottomDockProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const handImageInputRef = useRef<HTMLInputElement>(null);
  const handGlbInputRef = useRef<HTMLInputElement>(null);
  const libraryUploadInputRef = useRef<HTMLInputElement>(null);
  const sceneBgInputRef = useRef<HTMLInputElement>(null);

  const selectedActor =
    activeScene.actors.find((a) => a.id === selectedActorId) || null;

  // Sub-tabs inside each tool drawer
  const [librarySub, setLibrarySub] = useState<
    BuiltInLibraryCategory | 'ai3d' | 'upload'
  >('characters');
  const [librarySearch, setLibrarySearch] = useState('');
  const [uploadAsCategory, setUploadAsCategory] = useState<'character' | 'prop'>(
    'character'
  );
  const [uploadRemoveBg, setUploadRemoveBg] = useState(true);
  const [isUploadingAsset, setIsUploadingAsset] = useState(false);

  const [sceneSub, setSceneSub] = useState<
    'env' | 'custombg' | 'camera' | 'ratio' | 'duration'
  >('env');

  const [activitySub, setActivitySub] = useState<
    'action' | 'look' | 'path' | 'effects' | 'hand'
  >('action');

  const [voiceSub, setVoiceSub] = useState<'voice' | 'script'>('voice');

  // Handheld Item State
  const [activeHand, setActiveHand] = useState<'right' | 'left'>('right');
  const [removeImgBg, setRemoveImgBg] = useState(true);
  const [handPropPrompt, setHandPropPrompt] = useState('');
  const [isGeneratingHandProp, setIsGeneratingHandProp] = useState(false);

  // AI 3D Builder State
  const [modelPrompt, setModelPrompt] = useState('');
  const [isGeneratingModel, setIsGeneratingModel] = useState(false);

  // AI Story Writer State
  const [storyIdea, setStoryIdea] = useState('');
  const [storyLang, setStoryLang] = useState<'English' | 'Bengali' | 'Bilingual'>(
    'English'
  );
  const [isGeneratingStory, setIsGeneratingStory] = useState(false);
  const [generatedScript, setGeneratedScript] =
    useState<GeneratedStoryScript | null>(null);

  // Thumbnails for built-in & custom models
  const [thumbMap, setThumbMap] = useState<Record<string, string>>({});

  useEffect(() => {
    const specs: ThumbnailSpec[] = [
      ...customModels.map((bp) => ({
        key: getThumbnailKey('custom', bp.id, bp.id),
        actorType: 'custom' as ActorType,
        kind: bp.id,
        customBlueprint: bp,
      })),
      ...HUMAN_CHAR_KINDS.map((k) => ({
        key: getThumbnailKey('character', k),
        actorType: 'character' as ActorType,
        kind: k,
      })),
      ...ANIMAL_KINDS.map((k) => ({
        key: getThumbnailKey('animal', k),
        actorType: 'animal' as ActorType,
        kind: k,
      })),
      ...VEHICLE_AND_SCIFI_ITEMS.map((item) => ({
        key: getThumbnailKey(item.actorType, item.kind),
        actorType: item.actorType,
        kind: item.kind,
      })),
      ...PROP_KINDS.map((k) => ({
        key: getThumbnailKey('prop', k),
        actorType: 'prop' as ActorType,
        kind: k,
      })),
    ];

    const initial: Record<string, string> = {};
    specs.forEach((s) => {
      const cached = getCachedThumbnail(s.key);
      if (cached) initial[s.key] = cached;
    });
    if (Object.keys(initial).length > 0) {
      setThumbMap((prev) => ({ ...initial, ...prev }));
    }

    return requestThumbnails(specs, (key, url) => {
      setThumbMap((prev) => (prev[key] === url ? prev : { ...prev, [key]: url }));
    });
  }, [customModels]);

  const libraryItems = useMemo(() => {
    if (librarySub === 'ai3d' || librarySub === 'upload') return [];
    const q = librarySearch.trim().toLowerCase();
    let base: Array<{
      actorType: ActorType;
      kind: string;
      label: string;
      sub?: string;
    }> = [];
    if (librarySub === 'characters') {
      base = HUMAN_CHAR_KINDS.map((k) => ({
        actorType: 'character',
        kind: k,
        label: CHARACTER_META[k].label,
        sub: CHARACTER_META[k].tag,
      }));
    } else if (librarySub === 'animals') {
      base = ANIMAL_KINDS.map((k) => ({
        actorType: 'animal',
        kind: k,
        label: ANIMAL_META[k].label,
      }));
    } else if (librarySub === 'vehicles') {
      base = VEHICLE_AND_SCIFI_ITEMS;
    } else {
      base = PROP_KINDS.map((k) => ({
        actorType: 'prop',
        kind: k,
        label: PROP_META[k].label,
      }));
    }
    if (!q) return base;
    return base.filter(
      (item) =>
        item.label.toLowerCase().includes(q) ||
        item.kind.toLowerCase().includes(q) ||
        (item.sub && item.sub.toLowerCase().includes(q))
    );
  }, [librarySub, librarySearch]);

  const handleCloseDrawer = () => {
    onSetMotionPathEditMode('idle');
    onSelectTool(null);
  };

  const handleRunModelBuilder = async () => {
    const trimmed = modelPrompt.trim();
    if (!trimmed || isGeneratingModel) return;
    setIsGeneratingModel(true);
    try {
      const bp = await onGenerateAIModel(trimmed);
      if (bp) {
        onOpenLibraryPicker('custom', bp.id, bp.name, bp);
        setModelPrompt('');
      }
    } finally {
      setIsGeneratingModel(false);
    }
  };

  const handleRunStoryWriter = async () => {
    const trimmed = storyIdea.trim();
    if (!trimmed || isGeneratingStory) return;
    setIsGeneratingStory(true);
    try {
      const script = await onGenerateAIStory(trimmed, storyLang);
      if (script) {
        setGeneratedScript(script);
      }
    } finally {
      setIsGeneratingStory(false);
    }
  };

  const setActorHeldItem = (
    actor: SceneActor,
    hand: 'left' | 'right',
    item: HeldItemAttachment | null
  ) => {
    if (hand === 'left') {
      onUpdateActor(actor.id, { heldItemLeft: item });
    } else {
      onUpdateActor(actor.id, { heldItemRight: item });
    }
  };

  const handleSelectBuiltinHandheld = (
    actor: SceneActor,
    itemKind: HandheldItemKind,
    label: string
  ) => {
    if (itemKind === 'none') {
      setActorHeldItem(actor, activeHand, null);
      return;
    }
    const existing =
      activeHand === 'left' ? actor.heldItemLeft : actor.heldItemRight;
    setActorHeldItem(actor, activeHand, {
      itemKind,
      label,
      scale: existing?.scale ?? 1,
      rotationDeg: existing?.rotationDeg ?? 0,
      offsetY: existing?.offsetY ?? 0,
      offsetZ: existing?.offsetZ ?? 0,
    });
  };

  const handleUploadHandImage = (actor: SceneActor, file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      if (!dataUrl) return;
      setActorHeldItem(actor, activeHand, {
        itemKind: 'customImage',
        label: file.name.slice(0, 20),
        imageDataUrl: dataUrl,
        removeBg: removeImgBg,
        scale: 1,
        rotationDeg: 0,
        offsetY: 0,
        offsetZ: 0,
      });
    };
    reader.readAsDataURL(file);
  };

  const handleBuildHandAIProp = async (actor: SceneActor) => {
    const p = handPropPrompt.trim();
    if (!p || isGeneratingHandProp) return;
    setIsGeneratingHandProp(true);
    try {
      await onGenerateHandheldAIProp(actor.id, activeHand, p);
      setHandPropPrompt('');
    } finally {
      setIsGeneratingHandProp(false);
    }
  };

  const getSwatchesForActor = (actor: SceneActor): string[] | null => {
    if (
      actor.actorType === 'character' &&
      CHARACTER_META[actor.kind as CharacterKind]
    ) {
      return CHARACTER_META[actor.kind as CharacterKind].swatches;
    }
    if (actor.actorType === 'animal' && ANIMAL_META[actor.kind as AnimalKind]) {
      return ANIMAL_META[actor.kind as AnimalKind].swatches;
    }
    if (
      actor.actorType === 'vehicle' &&
      VEHICLE_META[actor.kind as VehicleKind]
    ) {
      return VEHICLE_META[actor.kind as VehicleKind].swatches;
    }
    return null;
  };

  // Helper: inline actor switcher strip when an actor-specific tool is open
  const renderActorSelectorEmptyOrBar = (promptText: string) => {
    if (activeScene.actors.length === 0) {
      return (
        <div className="h-full flex items-center justify-center gap-3 px-4">
          <span className="text-xs text-slate-400">
            No objects in this scene yet.
          </span>
          <button
            type="button"
            onClick={() => onSelectTool('library')}
            className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-semibold cursor-pointer"
          >
            Open Library
          </button>
        </div>
      );
    }
    return (
      <div className="h-full flex flex-col justify-center gap-2 px-3">
        <p className="text-[11px] text-slate-400">{promptText}</p>
        <div className="flex items-center gap-1.5 overflow-x-auto studio-scroll pb-1">
          {activeScene.actors.map((a) => (
            <button
              key={a.id}
              type="button"
              onClick={() => onSelectActor(a.id)}
              className="px-2.5 py-1.5 rounded-lg bg-[#192132] hover:bg-[#232E45] border border-white/10 text-xs font-medium text-slate-100 flex items-center gap-1.5 shrink-0 cursor-pointer"
            >
              <span
                className="w-2 h-2 rounded-full shrink-0"
                style={{ backgroundColor: a.accentColor }}
              />
              <span>{a.name}</span>
            </button>
          ))}
        </div>
      </div>
    );
  };

  const renderActorPillsCompact = () => {
    if (activeScene.actors.length === 0) return null;
    return (
      <div className="flex items-center gap-1 overflow-x-auto studio-scroll">
        {activeScene.actors.map((a) => {
          const active = a.id === selectedActorId;
          return (
            <button
              key={a.id}
              type="button"
              onClick={() => onSelectActor(a.id)}
              className={`px-2 py-0.5 rounded-md text-[10px] font-medium border flex items-center gap-1 shrink-0 cursor-pointer transition-colors ${
                active
                  ? 'bg-amber-500 text-slate-950 border-amber-400 font-semibold'
                  : 'bg-[#171E2E] text-slate-300 border-white/10 hover:bg-[#212B42]'
              }`}
            >
              <span
                className="w-1.5 h-1.5 rounded-full shrink-0"
                style={{ backgroundColor: active ? '#0f172a' : a.accentColor }}
              />
              <span className="truncate max-w-[85px]">{a.name}</span>
            </button>
          );
        })}
      </div>
    );
  };

  // --- MAIN BOTTOM ICON BAR (IDLE STATE) ---
  if (activeTool === null) {
    const mainButtons: Array<{
      id: BottomToolId | 'delete';
      label: string;
      icon: React.ReactNode;
      disabled?: boolean;
      accent?: string;
    }> = [
      {
        id: 'library',
        label: 'LIBRARY',
        icon: <Users className="w-4 h-4 text-amber-300" />,
      },
      {
        id: 'scene',
        label: 'SCENE',
        icon: <Mountain className="w-4 h-4 text-emerald-300" />,
      },
      {
        id: 'activity',
        label: 'ACTIVITY',
        icon: <Sparkles className="w-4 h-4 text-sky-300" />,
      },
      {
        id: 'move',
        label: 'MOVE',
        icon: <Move className="w-4 h-4 text-slate-100" />,
      },
      {
        id: 'rotate',
        label: 'ROTATE',
        icon: <RotateCw className="w-4 h-4 text-slate-100" />,
      },
      {
        id: 'scale',
        label: 'SCALE',
        icon: <Maximize2 className="w-4 h-4 text-slate-100" />,
      },
      {
        id: 'voice',
        label: 'VOICE',
        icon: <Mic className="w-4 h-4 text-violet-300" />,
      },
      {
        id: 'delete',
        label: 'DELETE',
        icon: (
          <Trash2
            className={`w-4 h-4 ${
              selectedActor ? 'text-rose-400' : 'text-slate-600'
            }`}
          />
        ),
        disabled: !selectedActor,
      },
    ];

    return (
      <footer
        aria-label="Bottom editor toolbar"
        className="h-[68px] sm:h-[74px] shrink-0 bg-[#111622] border-t border-white/10 px-2 flex items-center z-30"
      >
        <div className="w-full flex items-center justify-start sm:justify-center gap-1.5 overflow-x-auto studio-scroll py-1">
          {mainButtons.map((btn) => (
            <button
              key={btn.id}
              type="button"
              onClick={() => {
                if (btn.id === 'delete') {
                  if (!selectedActor) {
                    onNotice('Tap a character or prop on stage to delete.');
                    return;
                  }
                  onDeleteActor(selectedActor.id);
                  return;
                }
                onSelectTool(btn.id);
              }}
              aria-label={btn.label}
              className={`min-w-[62px] sm:min-w-[74px] h-[52px] sm:h-[56px] px-2 rounded-xl border flex flex-col items-center justify-center gap-1 shrink-0 transition-colors cursor-pointer ${
                btn.disabled
                  ? 'bg-[#141926] border-white/5 text-slate-600'
                  : 'bg-[#171E2E] hover:bg-[#20293E] active:scale-95 border-white/10 text-slate-200'
              }`}
            >
              {btn.icon}
              <span className="text-[9px] sm:text-[10px] font-semibold tracking-wider uppercase leading-none">
                {btn.label}
              </span>
            </button>
          ))}
        </div>
      </footer>
    );
  }

  // --- DOCKED SUB-OPTION TRAY (NEVER OVERLAYS 3D CANVAS) ---
  const renderDrawerSubHeaderLeft = () => {
    if (activeTool === 'library') {
      const subTabs: Array<[typeof librarySub, string]> = [
        ['characters', 'People'],
        ['animals', 'Animals'],
        ['vehicles', 'Vehicles'],
        ['props', 'Props'],
        ['ai3d', 'AI 3D'],
        ['upload', 'Upload'],
      ];
      return (
        <div className="flex items-center gap-1 overflow-x-auto studio-scroll">
          {subTabs.map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setLibrarySub(id)}
              className={`px-2 py-1 rounded-md text-[10px] font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                librarySub === id
                  ? 'bg-amber-500 text-slate-950'
                  : 'bg-[#171E2E] text-slate-300 hover:bg-[#212B42]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      );
    }

    if (activeTool === 'scene') {
      const subTabs: Array<[typeof sceneSub, string]> = [
        ['env', 'Stages'],
        ['custombg', 'Custom BG'],
        ['camera', 'Camera'],
        ['ratio', 'Ratio & Light'],
        ['duration', 'Duration'],
      ];
      return (
        <div className="flex items-center gap-1 overflow-x-auto studio-scroll">
          {subTabs.map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setSceneSub(id)}
              className={`px-2 py-1 rounded-md text-[10px] font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                sceneSub === id
                  ? 'bg-emerald-500 text-slate-950'
                  : 'bg-[#171E2E] text-slate-300 hover:bg-[#212B42]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      );
    }

    if (activeTool === 'activity') {
      const subTabs: Array<[typeof activitySub, string]> = [
        ['action', 'Activity'],
        ['look', 'Mood & Look'],
        ['path', 'Motion Path'],
        ['effects', 'Effects'],
        ['hand', 'In Hand'],
      ];
      return (
        <div className="flex items-center gap-1 overflow-x-auto studio-scroll">
          {subTabs.map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setActivitySub(id)}
              className={`px-2 py-1 rounded-md text-[10px] font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                activitySub === id
                  ? 'bg-sky-500 text-slate-950'
                  : 'bg-[#171E2E] text-slate-300 hover:bg-[#212B42]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      );
    }

    if (activeTool === 'voice') {
      const subTabs: Array<[typeof voiceSub, string]> = [
        ['voice', 'Dialogue & Mic'],
        ['script', 'AI Script'],
      ];
      return (
        <div className="flex items-center gap-1 overflow-x-auto studio-scroll">
          {subTabs.map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setVoiceSub(id)}
              className={`px-2 py-1 rounded-md text-[10px] font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                voiceSub === id
                  ? 'bg-violet-400 text-slate-950'
                  : 'bg-[#171E2E] text-slate-300 hover:bg-[#212B42]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      );
    }

    // MOVE / ROTATE / SCALE show tool title + quick actor pills
    const title =
      activeTool === 'move'
        ? 'Move'
        : activeTool === 'rotate'
          ? 'Rotate'
          : 'Scale';
    return (
      <div className="flex items-center gap-2 min-w-0">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-amber-300 shrink-0">
          {title}
        </span>
        {renderActorPillsCompact()}
      </div>
    );
  };

  const renderDrawerBody = () => {
    // 1. LIBRARY TRAY
    if (activeTool === 'library') {
      if (librarySub === 'upload') {
        const uploadedModels = customModels.filter((m) => m.source === 'upload');
        return (
          <div className="h-full flex items-center gap-3 px-3 overflow-x-auto studio-scroll">
            <input
              ref={libraryUploadInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp,.glb,.gltf,model/gltf-binary,model/gltf+json"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = '';
                if (!file) return;
                setIsUploadingAsset(true);
                void onUploadCustomAsset(file, {
                  category: uploadAsCategory,
                  removeBg: uploadRemoveBg,
                }).finally(() => setIsUploadingAsset(false));
              }}
            />

            <div className="shrink-0 p-2 rounded-xl bg-[#161D2E] border border-sky-500/35 flex flex-col gap-1.5 w-[210px]">
              <div className="flex items-center justify-between gap-1">
                <span className="text-[10px] font-semibold text-sky-300">
                  Import PNG / GLB
                </span>
                <div className="flex bg-[#0B0E14] rounded p-0.5 border border-white/10">
                  {(['character', 'prop'] as const).map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setUploadAsCategory(cat)}
                      className={`px-1.5 py-0.5 rounded text-[9px] capitalize cursor-pointer ${
                        uploadAsCategory === cat
                          ? 'bg-sky-500 text-slate-950 font-semibold'
                          : 'text-slate-300'
                      }`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>
              </div>
              <button
                type="button"
                disabled={isUploadingAsset}
                onClick={() => libraryUploadInputRef.current?.click()}
                className="py-1.5 px-2.5 rounded-lg bg-sky-500 hover:bg-sky-400 disabled:opacity-50 text-slate-950 text-[11px] font-semibold flex items-center justify-center gap-1 cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>{isUploadingAsset ? 'Importing...' : '+ Upload Asset'}</span>
              </button>
              <label className="flex items-center gap-1.5 text-[10px] text-slate-300 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={uploadRemoveBg}
                  onChange={(e) => setUploadRemoveBg(e.target.checked)}
                  className="accent-sky-400"
                />
                <span>Remove White BG</span>
              </label>
            </div>

            {uploadedModels.map((bp) => {
              const thumbKey = getThumbnailKey('custom', bp.id, bp.id);
              const thumbUrl = thumbMap[thumbKey];
              return (
                <div
                  key={bp.id}
                  className="shrink-0 w-24 h-24 rounded-xl bg-[#171E2E] border border-white/10 p-1.5 flex flex-col justify-between relative group"
                >
                  <button
                    type="button"
                    onClick={() => onOpenLibraryPicker('custom', bp.id, bp.name, bp)}
                    className="flex-1 flex flex-col items-center justify-center min-h-0 cursor-pointer"
                  >
                    <div className="w-12 h-12 rounded-lg bg-[#0F1523] flex items-center justify-center overflow-hidden">
                      {thumbUrl ? (
                        <img
                          src={thumbUrl}
                          alt={bp.name}
                          className="w-full h-full object-contain"
                          draggable={false}
                        />
                      ) : (
                        <Box className="w-5 h-5 text-slate-500" />
                      )}
                    </div>
                    <span className="text-[10px] font-medium text-slate-100 truncate w-full text-center mt-1">
                      {bp.name}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteCustomModel(bp.id)}
                    title="Delete uploaded asset"
                    className="absolute top-1 right-1 w-4 h-4 rounded bg-black/60 hover:bg-rose-500 text-slate-300 hover:text-white flex items-center justify-center cursor-pointer"
                  >
                    <Trash2 className="w-2.5 h-2.5" />
                  </button>
                </div>
              );
            })}
          </div>
        );
      }

      if (librarySub === 'ai3d') {
        return (
          <div className="h-full flex items-center gap-3 px-3 overflow-x-auto studio-scroll">
            <div className="shrink-0 w-[260px] sm:w-[300px] p-2 rounded-xl bg-[#161D2E] border border-amber-500/35 space-y-1.5">
              <div className="flex gap-1.5">
                <input
                  type="text"
                  value={modelPrompt}
                  onChange={(e) => setModelPrompt(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') void handleRunModelBuilder();
                  }}
                  placeholder="Describe 3D model (King, Bus, Robot)..."
                  className="flex-1 min-w-0 h-8 px-2.5 rounded-lg bg-[#0B0E14] border border-white/12 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-amber-500"
                />
                <button
                  type="button"
                  onClick={() => void handleRunModelBuilder()}
                  disabled={!modelPrompt.trim() || isGeneratingModel}
                  className="px-2.5 h-8 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-slate-950 text-[11px] font-semibold shrink-0 cursor-pointer"
                >
                  {isGeneratingModel ? 'Building...' : 'Build 3D'}
                </button>
              </div>
              <div className="flex items-center gap-1 overflow-x-auto studio-scroll">
                {MODEL_PROMPT_EXAMPLES.map((ex) => (
                  <button
                    key={ex}
                    type="button"
                    onClick={() => setModelPrompt(ex)}
                    className="px-2 py-0.5 rounded bg-[#0E131F] hover:bg-[#1E273B] border border-white/10 text-[9px] text-slate-300 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {ex}
                  </button>
                ))}
              </div>
            </div>

            {customModels.map((bp) => {
              const createdAt = bp.createdAt || Date.now();
              const daysLeft = Math.max(
                1,
                Math.ceil(
                  (createdAt + CUSTOM_MODEL_RETENTION_MS - Date.now()) /
                    (24 * 60 * 60 * 1000)
                )
              );
              const customThumb = thumbMap[getThumbnailKey('custom', bp.id, bp.id)];
              return (
                <div
                  key={bp.id}
                  className="shrink-0 w-24 h-24 rounded-xl bg-[#171E2E] border border-white/10 p-1.5 flex flex-col justify-between relative"
                >
                  <button
                    type="button"
                    onClick={() => onOpenLibraryPicker('custom', bp.id, bp.name, bp)}
                    className="flex-1 flex flex-col items-center justify-center min-h-0 cursor-pointer"
                  >
                    <div className="w-12 h-12 rounded-lg bg-[#0F1523] flex items-center justify-center overflow-hidden">
                      {customThumb ? (
                        <img
                          src={customThumb}
                          alt={bp.name}
                          className="w-full h-full object-contain"
                          draggable={false}
                        />
                      ) : (
                        <Box className="w-5 h-5 text-slate-500" />
                      )}
                    </div>
                    <span className="text-[10px] font-semibold text-slate-100 truncate w-full text-center mt-0.5">
                      {bp.name}
                    </span>
                    <span className="text-[9px] text-slate-400">{daysLeft}d</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteCustomModel(bp.id)}
                    title="Delete custom model"
                    className="absolute top-1 right-1 w-4 h-4 rounded bg-black/60 hover:bg-rose-500 text-slate-300 hover:text-white flex items-center justify-center cursor-pointer"
                  >
                    <Trash2 className="w-2.5 h-2.5" />
                  </button>
                </div>
              );
            })}
          </div>
        );
      }

      // Built-in People / Animals / Vehicles / Props Horizontal Visual Cards
      return (
        <div className="h-full flex items-center gap-2 px-3 overflow-x-auto studio-scroll">
          {/* Compact vertical search chip on left */}
          <div className="shrink-0 w-28 sm:w-32 h-24 rounded-xl bg-[#141A28] border border-white/10 p-2 flex flex-col justify-between">
            <div className="relative">
              <Search className="w-3 h-3 text-slate-500 absolute left-2 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={librarySearch}
                onChange={(e) => setLibrarySearch(e.target.value)}
                placeholder="Filter..."
                className="w-full h-7 pl-6 pr-1.5 rounded-md bg-[#0B0E14] border border-white/10 text-[11px] text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-amber-500"
              />
            </div>
            <div className="text-[10px] text-slate-400 leading-tight">
              Tap any 3D card to add to stage
            </div>
          </div>

          {libraryItems.map((item) => {
            const thumbKey = getThumbnailKey(item.actorType, item.kind);
            const thumbUrl = thumbMap[thumbKey];
            return (
              <button
                key={`${item.actorType}-${item.kind}`}
                type="button"
                onClick={() =>
                  onOpenLibraryPicker(item.actorType, item.kind, item.label)
                }
                className="shrink-0 w-20 sm:w-22 h-24 p-1.5 rounded-xl bg-[#171E2E] hover:bg-[#20293E] border border-white/10 hover:border-amber-400/60 flex flex-col items-center justify-between gap-1 cursor-pointer transition-colors group relative"
              >
                <div className="w-full flex-1 min-h-0 rounded-lg bg-[radial-gradient(circle_at_50%_38%,#27344f_0%,#0f1523_85%)] flex items-center justify-center overflow-hidden">
                  {thumbUrl ? (
                    <img
                      src={thumbUrl}
                      alt={item.label}
                      className="w-full h-full object-contain group-hover:scale-105 transition-transform"
                      draggable={false}
                    />
                  ) : (
                    <Box className="w-5 h-5 text-slate-500 animate-pulse" />
                  )}
                </div>
                <span className="text-[10px] font-semibold text-slate-100 truncate w-full text-center">
                  {item.label}
                </span>
                <span className="absolute top-1.5 right-1.5 w-4 h-4 rounded bg-black/50 text-amber-300 flex items-center justify-center">
                  <Plus className="w-2.5 h-2.5" />
                </span>
              </button>
            );
          })}
          {libraryItems.length === 0 && (
            <div className="px-4 text-xs text-slate-500">
              No matching 3D models.
            </div>
          )}
        </div>
      );
    }

    // 2. SCENE TRAY
    if (activeTool === 'scene') {
      const customBg = activeScene.customBackground;

      if (sceneSub === 'env') {
        return (
          <div className="h-full flex items-center gap-2 px-3 overflow-x-auto studio-scroll">
            {ENV_IDS.map((envId) => {
              const active = activeScene.environment === envId && !customBg;
              return (
                <button
                  key={envId}
                  type="button"
                  onClick={() => onChangeEnvironment(envId)}
                  className={`shrink-0 w-28 sm:w-32 h-24 rounded-xl border p-2 flex flex-col justify-between text-left cursor-pointer transition-all ${
                    active
                      ? 'bg-[#1D273B] border-amber-400 ring-1 ring-amber-400/50'
                      : 'bg-[#171E2E] border-white/10 hover:bg-[#20293E]'
                  }`}
                >
                  <div
                    className={`w-full h-11 rounded-lg bg-gradient-to-br ${ENV_SWATCH_GRADIENTS[envId]} border border-white/10 flex items-end p-1`}
                  >
                    <Mountain className="w-3.5 h-3.5 text-white/90 drop-shadow" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-[11px] font-semibold text-slate-100 truncate">
                      {ENVIRONMENT_META[envId].label}
                    </div>
                    <div className="text-[9px] text-slate-400 truncate">
                      {ENVIRONMENT_META[envId].subtitle}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        );
      }

      if (sceneSub === 'custombg') {
        const handleSceneBgUpload = (file: File) => {
          const isVideo =
            file.type.startsWith('video/') ||
            /\.(mp4|webm|mov)$/i.test(file.name);
          if (isVideo) {
            const url = URL.createObjectURL(file);
            onChangeCustomBackground({
              url,
              name: file.name,
              mediaType: 'video',
              showGround: customBg?.showGround ?? true,
            });
          } else {
            const reader = new FileReader();
            reader.onload = () => {
              const dataUrl =
                typeof reader.result === 'string' ? reader.result : '';
              if (!dataUrl) return;
              onChangeCustomBackground({
                url: dataUrl,
                name: file.name,
                mediaType: 'image',
                showGround: customBg?.showGround ?? true,
              });
            };
            reader.readAsDataURL(file);
          }
        };

        return (
          <div className="h-full flex items-center gap-2.5 px-3 overflow-x-auto studio-scroll">
            <input
              ref={sceneBgInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp,video/mp4,video/webm"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) handleSceneBgUpload(file);
                e.target.value = '';
              }}
            />
            <button
              type="button"
              onClick={() => sceneBgInputRef.current?.click()}
              className="shrink-0 h-20 px-4 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold text-xs flex flex-col items-center justify-center gap-1.5 cursor-pointer"
            >
              <ImageIcon className="w-5 h-5" />
              <span>Upload Photo / Video BG</span>
            </button>

            <button
              type="button"
              disabled={!customBg}
              onClick={() =>
                customBg && onToggleCustomGround(!customBg.showGround)
              }
              className={`shrink-0 h-20 px-3.5 rounded-xl border text-xs font-medium flex flex-col items-center justify-center gap-1 cursor-pointer ${
                !customBg
                  ? 'bg-[#141926] border-white/5 text-slate-500 cursor-not-allowed'
                  : customBg.showGround
                    ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200'
                    : 'bg-[#171E2E] border-white/12 text-slate-300'
              }`}
            >
              <span>3D Ground Shadows</span>
              <span className="text-[10px] opacity-80">
                {customBg
                  ? customBg.showGround
                    ? 'Visible'
                    : 'Hidden'
                  : 'No custom BG'}
              </span>
            </button>

            <button
              type="button"
              disabled={!customBg}
              onClick={() => onChangeCustomBackground(null)}
              className={`shrink-0 h-20 px-3.5 rounded-xl border text-xs font-semibold flex flex-col items-center justify-center gap-1.5 cursor-pointer ${
                customBg
                  ? 'bg-rose-600/90 hover:bg-rose-500 border-rose-400/50 text-white'
                  : 'bg-[#141926] border-white/5 text-slate-500 cursor-not-allowed'
              }`}
            >
              <RotateCcw className="w-4 h-4" />
              <span>Reset Stage BG</span>
            </button>
          </div>
        );
      }

      if (sceneSub === 'camera') {
        return (
          <div className="h-full flex items-center gap-2 px-3 overflow-x-auto studio-scroll">
            <div className="shrink-0 flex flex-col gap-1">
              <span className="text-[10px] font-semibold text-slate-400">
                Quick Framing
              </span>
              <div className="flex items-center gap-1">
                {QUICK_CAMERA_POSES.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => onApplyCustomCameraPose(p.pose)}
                    className="px-2.5 py-2 rounded-lg bg-[#171E2E] hover:bg-[#212B42] border border-white/10 text-[11px] font-medium text-slate-200 whitespace-nowrap cursor-pointer"
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="shrink-0 flex flex-col gap-1 pl-2 border-l border-white/10">
              <span className="text-[10px] font-semibold text-slate-400">
                Scene Presets
              </span>
              <div className="flex items-center gap-1">
                {(Object.keys(CAMERA_PRESETS) as CameraPresetId[]).map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => onApplyCameraPreset(preset)}
                    className={`px-2.5 py-2 rounded-lg border text-[11px] font-medium whitespace-nowrap cursor-pointer ${
                      activeScene.cameraPreset === preset
                        ? 'bg-sky-500/25 border-sky-400 text-sky-200 font-semibold'
                        : 'bg-[#171E2E] border-white/10 text-slate-300 hover:bg-[#212B42]'
                    }`}
                  >
                    {CAMERA_PRESETS[preset].label}
                  </button>
                ))}
              </div>
            </div>

            <div className="shrink-0 flex flex-col gap-1 pl-2 border-l border-white/10">
              <span className="text-[10px] font-semibold text-slate-400">
                Camera Zoom
              </span>
              <div className="flex items-center gap-1">
                {(
                  [
                    ['none', 'Static'],
                    ['zoomIn', 'Zoom In'],
                    ['zoomOut', 'Zoom Out'],
                  ] as Array<[CameraZoomMode, string]>
                ).map(([mode, label]) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => onChangeCameraZoom(mode)}
                    className={`px-2.5 py-2 rounded-lg border text-[11px] font-medium whitespace-nowrap cursor-pointer ${
                      activeScene.cameraZoom === mode
                        ? 'bg-amber-500 text-slate-950 border-amber-400 font-semibold'
                        : 'bg-[#171E2E] border-white/10 text-slate-300'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div className="shrink-0 flex items-center gap-1.5 pl-2 border-l border-white/10">
              <button
                type="button"
                onClick={onSaveCameraPose}
                className="px-3 py-2 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/40 text-emerald-200 text-[11px] font-semibold whitespace-nowrap cursor-pointer flex items-center gap-1"
              >
                <Camera className="w-3.5 h-3.5" />
                <span>Save Angle</span>
              </button>
              <button
                type="button"
                onClick={onResetCameraPose}
                className="px-2.5 py-2 rounded-lg bg-[#171E2E] hover:bg-[#212B42] border border-white/10 text-slate-200 text-[11px] font-medium whitespace-nowrap cursor-pointer flex items-center gap-1"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset</span>
              </button>
            </div>
          </div>
        );
      }

      if (sceneSub === 'ratio') {
        return (
          <div className="h-full flex items-center gap-4 px-3 overflow-x-auto studio-scroll">
            <div className="shrink-0 space-y-1">
              <div className="text-[10px] font-semibold text-slate-400">
                Aspect Ratio
              </div>
              <div className="flex items-center gap-1.5">
                {(
                  [
                    ['16:9', '16:9 Landscape', <Monitor key="m" className="w-3.5 h-3.5" />],
                    ['9:16', '9:16 Reels', <Smartphone key="s" className="w-3.5 h-3.5" />],
                    ['1:1', '1:1 Square', <SquareIcon key="q" className="w-3.5 h-3.5" />],
                  ] as Array<[AspectRatioMode, string, React.ReactNode]>
                ).map(([ratio, label, icon]) => (
                  <button
                    key={ratio}
                    type="button"
                    onClick={() => onChangeAspectRatio(ratio)}
                    className={`px-3 py-2 rounded-lg border text-xs font-medium flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                      aspectRatio === ratio
                        ? 'bg-amber-500 text-slate-950 border-amber-400 font-semibold'
                        : 'bg-[#171E2E] border-white/10 text-slate-200 hover:bg-[#212B42]'
                    }`}
                  >
                    {icon}
                    <span>{label}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="shrink-0 space-y-1 pl-3 border-l border-white/10">
              <div className="text-[10px] font-semibold text-slate-400 flex items-center gap-1">
                <Sun className="w-3 h-3 text-amber-400" />
                <span>Time &amp; Lighting</span>
              </div>
              <div className="flex items-center gap-1.5">
                {(['day', 'sunset', 'night'] as LightingMode[]).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => onChangeLighting(mode)}
                    className={`px-3 py-2 rounded-lg border text-xs font-medium capitalize whitespace-nowrap cursor-pointer ${
                      activeScene.lighting === mode
                        ? 'bg-sky-500 text-slate-950 border-sky-400 font-semibold'
                        : 'bg-[#171E2E] border-white/10 text-slate-200 hover:bg-[#212B42]'
                    }`}
                  >
                    {mode}
                  </button>
                ))}
              </div>
            </div>
          </div>
        );
      }

      // Duration sub-tab
      return (
        <div className="h-full flex items-center gap-4 px-4">
          <div className="flex-1 max-w-md space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-slate-200">
                Scene Duration ({activeScene.title})
              </span>
              <span className="font-mono-tabular font-semibold text-amber-300">
                {activeScene.duration}s
              </span>
            </div>
            <input
              type="range"
              aria-label="Scene duration"
              min={3}
              max={20}
              step={1}
              value={activeScene.duration}
              onChange={(e) =>
                onUpdateSceneDuration(activeScene.id, Number(e.target.value))
              }
              className="w-full studio-range cursor-pointer"
            />
            <div className="flex items-center gap-1.5">
              {[4, 6, 8, 12, 16].map((sec) => (
                <button
                  key={sec}
                  type="button"
                  onClick={() => onUpdateSceneDuration(activeScene.id, sec)}
                  className={`px-2 py-1 rounded text-[10px] font-mono-tabular border cursor-pointer ${
                    activeScene.duration === sec
                      ? 'bg-amber-500 text-slate-950 border-amber-400 font-semibold'
                      : 'bg-[#171E2E] border-white/10 text-slate-300'
                  }`}
                >
                  {sec}s
                </button>
              ))}
            </div>
          </div>
        </div>
      );
    }

    // 3. MOVE TRAY (← ↑ ↓ → + Height Slider)
    if (activeTool === 'move') {
      if (!selectedActor) {
        return renderActorSelectorEmptyOrBar(
          'Select a character or prop to move:'
        );
      }
      const step = 0.35;
      const nudge = (dx: number, dz: number) => {
        onTransformActor(
          selectedActor.id,
          {
            position: [selectedActor.position[0] + dx, selectedActor.position[1] + dz],
          },
          true
        );
      };
      const elevation = selectedActor.elevation ?? 0;

      return (
        <div className="h-full flex items-center gap-4 px-3 overflow-x-auto studio-scroll">
          {/* Compact Cross D-Pad */}
          <div className="shrink-0 grid grid-cols-3 gap-1 bg-[#161D2E] p-1.5 rounded-xl border border-white/10">
            <div />
            <button
              type="button"
              onClick={() => nudge(0, -step)}
              aria-label="Move Back"
              className="w-9 h-8 rounded-lg bg-[#222C42] hover:bg-amber-500 hover:text-slate-950 text-slate-100 flex items-center justify-center cursor-pointer"
            >
              <ArrowUp className="w-4 h-4" />
            </button>
            <div />
            <button
              type="button"
              onClick={() => nudge(-step, 0)}
              aria-label="Move Left"
              className="w-9 h-8 rounded-lg bg-[#222C42] hover:bg-amber-500 hover:text-slate-950 text-slate-100 flex items-center justify-center cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => nudge(0, step)}
              aria-label="Move Forward"
              className="w-9 h-8 rounded-lg bg-[#222C42] hover:bg-amber-500 hover:text-slate-950 text-slate-100 flex items-center justify-center cursor-pointer"
            >
              <ArrowDown className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => nudge(step, 0)}
              aria-label="Move Right"
              className="w-9 h-8 rounded-lg bg-[#222C42] hover:bg-amber-500 hover:text-slate-950 text-slate-100 flex items-center justify-center cursor-pointer"
            >
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>

          {/* Height (Elevation) Slider + Position Readout */}
          <div className="flex-1 min-w-[180px] max-w-sm space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-slate-200">
                Height (Elevation)
              </span>
              <span className="font-mono-tabular text-sky-300 font-semibold">
                {elevation.toFixed(2)}m
              </span>
            </div>
            <input
              type="range"
              aria-label="Object height"
              min={0}
              max={3.5}
              step={0.05}
              value={elevation}
              onChange={(e) =>
                onTransformActor(
                  selectedActor.id,
                  { elevation: Number(e.target.value) },
                  false
                )
              }
              onPointerUp={(e) =>
                onTransformActor(
                  selectedActor.id,
                  { elevation: Number((e.target as HTMLInputElement).value) },
                  true
                )
              }
              className="w-full studio-range cursor-pointer"
            />
            <div className="flex items-center justify-between gap-2 text-[10px] text-slate-400">
              <span className="font-mono-tabular">
                Pos: ({selectedActor.position[0].toFixed(1)},{' '}
                {selectedActor.position[1].toFixed(1)})
              </span>
              <button
                type="button"
                onClick={() =>
                  onTransformActor(selectedActor.id, { elevation: 0 }, true)
                }
                className="px-2 py-0.5 rounded bg-[#1A2233] hover:bg-[#242F46] text-slate-200 border border-white/10 cursor-pointer"
              >
                Ground (0m)
              </button>
            </div>
          </div>
        </div>
      );
    }

    // 4. ROTATE TRAY (0°–360° Angle Slider + Quick Face Presets)
    if (activeTool === 'rotate') {
      if (!selectedActor) {
        return renderActorSelectorEmptyOrBar(
          'Select a character or prop to rotate:'
        );
      }
      const normDeg =
        ((Math.round((selectedActor.rotationY * 180) / Math.PI) % 360) + 360) %
        360;

      const applyDeg = (deg: number, commit = true) => {
        onTransformActor(
          selectedActor.id,
          { rotationY: (deg * Math.PI) / 180 },
          commit
        );
      };

      return (
        <div className="h-full flex items-center gap-4 px-4 overflow-x-auto studio-scroll">
          <div className="flex-1 min-w-[210px] max-w-md space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-slate-200">Rotation Angle</span>
              <span className="font-mono-tabular font-semibold text-amber-300">
                {normDeg}°
              </span>
            </div>
            <input
              type="range"
              aria-label="Rotation angle"
              min={0}
              max={360}
              step={5}
              value={normDeg}
              onChange={(e) => applyDeg(Number(e.target.value), false)}
              onPointerUp={(e) =>
                applyDeg(Number((e.target as HTMLInputElement).value), true)
              }
              className="w-full studio-range cursor-pointer"
            />
            <div className="flex items-center gap-1.5">
              {(
                [
                  ['Face Left', 270],
                  ['Face Front', 0],
                  ['Face Right', 90],
                  ['Back', 180],
                ] as const
              ).map(([lbl, deg]) => (
                <button
                  key={lbl}
                  type="button"
                  onClick={() => applyDeg(deg, true)}
                  className={`px-2.5 py-1 rounded-md text-[10px] font-medium border whitespace-nowrap cursor-pointer ${
                    Math.abs(normDeg - deg) <= 8
                      ? 'bg-amber-500 text-slate-950 border-amber-400 font-semibold'
                      : 'bg-[#171E2E] border-white/10 text-slate-200 hover:bg-[#212B42]'
                  }`}
                >
                  {lbl}
                </button>
              ))}
            </div>
          </div>
        </div>
      );
    }

    // 5. SCALE TRAY
    if (activeTool === 'scale') {
      if (!selectedActor) {
        return renderActorSelectorEmptyOrBar(
          'Select a character or prop to resize:'
        );
      }

      const applyScale = (nextScale: number, commit = true) => {
        onTransformActor(selectedActor.id, { scale: nextScale }, commit);
      };

      return (
        <div className="h-full flex items-center gap-4 px-4 overflow-x-auto studio-scroll">
          <div className="flex-1 min-w-[210px] max-w-md space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-slate-200">Object Size</span>
              <span className="font-mono-tabular font-semibold text-amber-300">
                {selectedActor.scale.toFixed(2)}x
              </span>
            </div>
            <input
              type="range"
              aria-label="Object scale"
              min={0.5}
              max={2.5}
              step={0.05}
              value={selectedActor.scale}
              onChange={(e) => applyScale(Number(e.target.value), false)}
              onPointerUp={(e) =>
                applyScale(Number((e.target as HTMLInputElement).value), true)
              }
              className="w-full studio-range cursor-pointer"
            />
            <div className="flex items-center gap-1.5">
              {[0.75, 1.0, 1.35, 1.75, 2.2].map((sc) => (
                <button
                  key={sc}
                  type="button"
                  onClick={() => applyScale(sc, true)}
                  className={`px-2.5 py-1 rounded-md text-[10px] font-mono-tabular border cursor-pointer ${
                    Math.abs(selectedActor.scale - sc) < 0.06
                      ? 'bg-amber-500 text-slate-950 border-amber-400 font-semibold'
                      : 'bg-[#171E2E] border-white/10 text-slate-200 hover:bg-[#212B42]'
                  }`}
                >
                  {sc}x
                </button>
              ))}
            </div>
          </div>
        </div>
      );
    }

    // 6. VOICE & AI SCRIPT TRAY
    if (activeTool === 'voice') {
      const targetAudioActor = selectedActor;
      const activeAudio = targetAudioActor?.audio || activeScene.audio;

      if (voiceSub === 'voice') {
        return (
          <div className="h-full flex items-center gap-3 px-3 overflow-x-auto studio-scroll">
            <div className="shrink-0 w-[230px] sm:w-[270px] space-y-1.5">
              <div className="flex items-center justify-between text-[10px] text-slate-300">
                <span className="font-semibold flex items-center gap-1">
                  <MessageSquare className="w-3 h-3 text-amber-400" />
                  <span>
                    {selectedActor
                      ? `${selectedActor.name} Dialogue`
                      : 'Select Actor for Lip-Sync'}
                  </span>
                </span>
              </div>
              <input
                type="text"
                disabled={!selectedActor}
                value={selectedActor?.dialogue ?? ''}
                maxLength={90}
                placeholder={
                  selectedActor
                    ? 'Type English or বাংলা dialogue...'
                    : 'Tap a character on stage first...'
                }
                onChange={(e) => {
                  if (selectedActor) {
                    onUpdateActor(selectedActor.id, { dialogue: e.target.value });
                  }
                }}
                className="w-full h-8 px-2.5 rounded-lg bg-[#0B0E14] border border-white/12 text-xs text-slate-100 placeholder:text-slate-500 disabled:opacity-50 focus:outline-none focus:border-amber-500"
              />
            </div>

            <div className="shrink-0 flex items-center gap-2 pl-2 border-l border-white/10">
              <button
                type="button"
                onClick={() => onToggleMicRecord(targetAudioActor?.id ?? null)}
                className={`h-12 px-3 rounded-xl border text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                  isRecordingMic
                    ? 'bg-rose-500 text-white border-rose-400'
                    : 'bg-[#171E2E] hover:bg-[#212B42] text-slate-100 border-white/10'
                }`}
              >
                <Mic className="w-4 h-4 text-rose-400" />
                <span>
                  {isRecordingMic
                    ? `Stop (${micDuration.toFixed(1)}s)`
                    : 'Record Mic'}
                </span>
              </button>

              <input
                ref={fileInputRef}
                type="file"
                accept="audio/*"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) onUploadAudio(targetAudioActor?.id ?? null, file);
                  e.target.value = '';
                }}
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="h-12 px-3 rounded-xl bg-[#171E2E] hover:bg-[#212B42] border border-white/10 text-xs font-medium text-slate-200 flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Upload className="w-4 h-4 text-sky-300" />
                <span>MP3 / WAV</span>
              </button>

              {activeAudio && (
                <div className="h-12 px-2.5 rounded-xl bg-emerald-500/15 border border-emerald-500/35 flex items-center gap-2">
                  <Volume2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  <span className="text-[11px] text-emerald-200 max-w-[110px] truncate">
                    {activeAudio.name}
                  </span>
                  <button
                    type="button"
                    onClick={() => onClearAudio(targetAudioActor?.id ?? null)}
                    title="Remove voiceover"
                    className="p-1 rounded hover:bg-rose-500/25 text-emerald-200 hover:text-rose-300 cursor-pointer"
                  >
                    <VolumeX className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>
          </div>
        );
      }

      // AI Script sub-tab
      return (
        <div className="h-full flex items-center gap-3 px-3 overflow-x-auto studio-scroll">
          <div className="shrink-0 w-[290px] sm:w-[340px] space-y-1.5">
            <div className="flex gap-1.5">
              <input
                type="text"
                value={storyIdea}
                onChange={(e) => setStoryIdea(e.target.value)}
                placeholder="Idea: King & talking lion in palace..."
                className="flex-1 min-w-0 h-8 px-2.5 rounded-lg bg-[#0B0E14] border border-white/12 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-sky-400"
              />
              <button
                type="button"
                onClick={() => void handleRunStoryWriter()}
                disabled={!storyIdea.trim() || isGeneratingStory}
                className="px-2.5 h-8 rounded-lg bg-sky-500 hover:bg-sky-400 disabled:opacity-50 text-slate-950 text-[11px] font-semibold flex items-center gap-1 shrink-0 cursor-pointer"
              >
                <Wand2 className="w-3.5 h-3.5" />
                <span>{isGeneratingStory ? 'Writing...' : 'Write'}</span>
              </button>
            </div>
            <div className="flex items-center gap-1">
              {(['English', 'Bengali', 'Bilingual'] as const).map((lang) => (
                <button
                  key={lang}
                  type="button"
                  onClick={() => setStoryLang(lang)}
                  className={`px-2 py-0.5 rounded text-[10px] font-medium border cursor-pointer ${
                    storyLang === lang
                      ? 'bg-sky-500/25 border-sky-400 text-sky-200'
                      : 'bg-[#171E2E] border-white/10 text-slate-300'
                  }`}
                >
                  {lang}
                </button>
              ))}
            </div>
          </div>

          {generatedScript && (
            <div className="shrink-0 p-2 rounded-xl bg-[#161C2B] border border-sky-500/40 flex items-center gap-2.5">
              <div className="max-w-[200px]">
                <div className="text-[11px] font-semibold text-sky-300 truncate">
                  {generatedScript.storyTitle}
                </div>
                <div className="text-[10px] text-slate-400">
                  {generatedScript.scenes.length} scenes ready
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  onLoadStoryScript(generatedScript);
                  setGeneratedScript(null);
                  handleCloseDrawer();
                }}
                className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-[11px] font-semibold whitespace-nowrap cursor-pointer"
              >
                Load onto Timeline
              </button>
            </div>
          )}
        </div>
      );
    }

    // 7. ACTIVITY TRAY (Activity / Mood & Look / Motion Path / Effects / In Hand)
    if (!selectedActor) {
      return renderActorSelectorEmptyOrBar(
        'Select a character or prop to edit Activity, Motion Path, or Held Items:'
      );
    }

    const actorActivities = getActivitiesForModel(
      selectedActor.actorType,
      selectedActor.kind
    );
    const swatches = getSwatchesForActor(selectedActor);
    const heldItem =
      activeHand === 'left'
        ? selectedActor.heldItemLeft
        : selectedActor.heldItemRight;

    if (activitySub === 'action') {
      return (
        <div className="h-full flex items-center gap-3 px-3 overflow-x-auto studio-scroll">
          <div className="shrink-0 space-y-1.5">
            {renderActorPillsCompact()}
            <div className="flex items-center gap-1.5">
              <select
                aria-label="Activity"
                value={selectedActor.animation}
                onChange={(e) => {
                  onUpdateActor(selectedActor.id, {
                    animation: e.target.value as AnimationState,
                  });
                  onTriggerEffectPreview(selectedActor.id, 'activity');
                }}
                className="h-9 px-2.5 rounded-lg bg-[#0B0E14] border border-white/15 text-xs text-slate-100 focus:outline-none focus:border-amber-500 cursor-pointer"
              >
                {actorActivities.map((anim) => (
                  <option key={anim} value={anim}>
                    {anim}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => onOpenUpdateActivity(selectedActor)}
                className="h-9 px-3 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-semibold shrink-0 cursor-pointer"
              >
                Activity Picker
              </button>
              <button
                type="button"
                onClick={() => onDuplicateActor(selectedActor.id)}
                title="Duplicate object"
                className="h-9 px-2.5 rounded-lg bg-[#171E2E] hover:bg-[#232C3F] border border-white/10 text-slate-200 text-xs flex items-center gap-1 cursor-pointer shrink-0"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>Copy</span>
              </button>
            </div>
          </div>
        </div>
      );
    }

    if (activitySub === 'look') {
      return (
        <div className="h-full flex items-center gap-3 px-3 overflow-x-auto studio-scroll">
          {(selectedActor.actorType === 'character' ||
            selectedActor.actorType === 'animal') && (
            <div className="shrink-0 space-y-1">
              <span className="text-[10px] font-semibold text-slate-400">
                Mood Expression
              </span>
              <div className="flex items-center gap-1">
                {FACIAL_EXPRESSIONS.map((expr: FacialExpression) => (
                  <button
                    key={expr}
                    type="button"
                    onClick={() =>
                      onUpdateActor(selectedActor.id, { expression: expr })
                    }
                    className={`px-2.5 py-1.5 rounded-lg text-[11px] font-medium border cursor-pointer ${
                      selectedActor.expression === expr
                        ? 'bg-amber-500/25 border-amber-400 text-amber-200 font-semibold'
                        : 'bg-[#171E2E] border-white/10 text-slate-300'
                    }`}
                  >
                    {expr}
                  </button>
                ))}
              </div>
            </div>
          )}

          {selectedActor.actorType === 'character' &&
            selectedActor.kind !== 'robot' && (
              <>
                <div className="shrink-0 space-y-1 pl-2 border-l border-white/10">
                  <span className="text-[10px] font-semibold text-slate-400">
                    Facial Hair
                  </span>
                  <div className="flex items-center gap-1">
                    {(
                      [
                        ['auto', 'Auto'],
                        ['none', 'Clean'],
                        ['mustache', 'Mustache'],
                        ['stubble', 'Stubble'],
                        ['beard', 'Beard'],
                      ] as const
                    ).map(([val, label]) => (
                      <button
                        key={val}
                        type="button"
                        onClick={() =>
                          onUpdateActor(selectedActor.id, {
                            facialHairOverride: val,
                          })
                        }
                        className={`px-2 py-1.5 rounded-lg text-[10px] font-medium border cursor-pointer ${
                          (selectedActor.facialHairOverride ?? 'auto') === val
                            ? 'bg-amber-500/25 border-amber-400 text-amber-200 font-semibold'
                            : 'bg-[#171E2E] border-white/10 text-slate-300'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="shrink-0 space-y-1 pl-2 border-l border-white/10">
                  <span className="text-[10px] font-semibold text-slate-400">
                    Glasses
                  </span>
                  <div className="flex items-center gap-1">
                    {(
                      [
                        ['auto', 'Auto'],
                        ['none', 'None'],
                        ['rect', 'Rect'],
                        ['round', 'Round'],
                      ] as const
                    ).map(([val, label]) => (
                      <button
                        key={val}
                        type="button"
                        onClick={() =>
                          onUpdateActor(selectedActor.id, {
                            eyewearOverride: val,
                          })
                        }
                        className={`px-2 py-1.5 rounded-lg text-[10px] font-medium border cursor-pointer ${
                          (selectedActor.eyewearOverride ?? 'auto') === val
                            ? 'bg-sky-500/25 border-sky-400 text-sky-200 font-semibold'
                            : 'bg-[#171E2E] border-white/10 text-slate-300'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>
              </>
            )}

          {swatches && (
            <div className="shrink-0 space-y-1 pl-2 border-l border-white/10">
              <span className="text-[10px] font-semibold text-slate-400">
                Outfit Color
              </span>
              <div className="flex items-center gap-1.5">
                {swatches.map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    onClick={() =>
                      onUpdateActor(selectedActor.id, { accentColor: hex })
                    }
                    aria-label={`Style color ${hex}`}
                    className={`w-7 h-7 rounded-lg border cursor-pointer ${
                      selectedActor.accentColor === hex
                        ? 'border-white scale-110'
                        : 'border-white/20'
                    }`}
                    style={{ backgroundColor: hex }}
                  />
                ))}
              </div>
            </div>
          )}
        </div>
      );
    }

    if (activitySub === 'path') {
      const defaultEndX = Number(
        (selectedActor.position[0] > 2.5
          ? selectedActor.position[0] - 2.6
          : selectedActor.position[0] + 2.6
        ).toFixed(2)
      );

      const resolvedMp: MotionPathConfig = selectedActor.motionPath
        ? {
            ...selectedActor.motionPath,
            speed: selectedActor.motionPath.speed ?? 1.0,
          }
        : selectedActor.walkPath?.enabled
          ? {
              enabled: true,
              mode: 'straight',
              points: [
                [...selectedActor.walkPath.start],
                [...selectedActor.walkPath.end],
              ],
              cornerStyle: 'sharp',
              speed: 1.0,
            }
          : {
              enabled: false,
              mode: 'straight',
              points: [
                [...selectedActor.position],
                [defaultEndX, selectedActor.position[1]],
              ],
              cornerStyle: 'rounded',
              speed: 1.0,
            };

      const mpSpeed = resolvedMp.speed ?? 1.0;

      const updateMotionSpeed = (nextSpeed: number, previewNow: boolean) => {
        const clamped = Number(Math.max(0.25, Math.min(3.0, nextSpeed)).toFixed(2));
        onUpdateActor(selectedActor.id, {
          motionPath: {
            ...resolvedMp,
            enabled: true,
            speed: clamped,
          },
          walkPath: undefined,
        });
        if (previewNow && resolvedMp.points.length >= 2) {
          onTriggerEffectPreview(selectedActor.id, 'motionPath');
        }
      };

      const switchMotionMode = (nextMode: MotionPathMode) => {
        const basePts: Array<[number, number]> =
          resolvedMp.points.length >= 2
            ? resolvedMp.points
            : [[...selectedActor.position], [defaultEndX, selectedActor.position[1]]];
        const nextPts: Array<[number, number]> =
          nextMode === 'straight'
            ? [basePts[0], basePts[basePts.length - 1]]
            : basePts;

        onUpdateActor(selectedActor.id, {
          motionPath: {
            enabled: true,
            mode: nextMode,
            points: nextPts,
            cornerStyle:
              nextMode === 'multiPoint'
                ? resolvedMp.cornerStyle || 'rounded'
                : nextMode === 'freehand'
                  ? 'rounded'
                  : 'sharp',
            speed: mpSpeed,
          },
          walkPath: undefined,
        });
        onSetMotionPathEditMode(
          nextMode === 'freehand'
            ? 'drawFreehand'
            : nextMode === 'multiPoint'
              ? 'addWaypoint'
              : 'pickEnd'
        );
      };

      return (
        <div className="h-full flex items-center gap-3 px-3 overflow-x-auto studio-scroll">
          {/* Toggle + Mode Buttons */}
          <div className="shrink-0 flex flex-col gap-1.5">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  const nextEnabled = !resolvedMp.enabled;
                  if (!nextEnabled) onSetMotionPathEditMode('idle');
                  onUpdateActor(selectedActor.id, {
                    motionPath: { ...resolvedMp, enabled: nextEnabled },
                    walkPath: undefined,
                  });
                  if (nextEnabled && resolvedMp.points.length >= 2) {
                    onTriggerEffectPreview(selectedActor.id, 'motionPath');
                  }
                }}
                className={`px-2.5 py-1 rounded-md text-[10px] font-semibold cursor-pointer ${
                  resolvedMp.enabled
                    ? 'bg-emerald-500 text-slate-950'
                    : 'bg-[#171E2E] text-slate-300 border border-white/10'
                }`}
              >
                <Route className="w-3 h-3 inline mr-1" />
                {resolvedMp.enabled ? 'Path ON' : 'Path OFF'}
              </button>

              {resolvedMp.enabled && resolvedMp.points.length >= 2 && (
                <button
                  type="button"
                  onClick={() =>
                    onTriggerEffectPreview(selectedActor.id, 'motionPath')
                  }
                  className="px-2.5 py-1 rounded-md bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/40 text-[10px] font-semibold text-sky-200 flex items-center gap-1 cursor-pointer"
                >
                  <Play className="w-2.5 h-2.5 fill-current" />
                  <span>Preview</span>
                </button>
              )}
            </div>

            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => switchMotionMode('straight')}
                className={`px-2 py-1.5 rounded-lg border text-[10px] font-medium flex items-center gap-1 cursor-pointer ${
                  resolvedMp.enabled && resolvedMp.mode === 'straight'
                    ? 'bg-sky-500/25 border-sky-400 text-sky-100'
                    : 'bg-[#171E2E] border-white/10 text-slate-300'
                }`}
              >
                <ArrowLeftRight className="w-3 h-3 text-amber-300" />
                <span>Straight</span>
              </button>
              <button
                type="button"
                onClick={() => switchMotionMode('freehand')}
                className={`px-2 py-1.5 rounded-lg border text-[10px] font-medium flex items-center gap-1 cursor-pointer ${
                  resolvedMp.enabled && resolvedMp.mode === 'freehand'
                    ? 'bg-sky-500/25 border-sky-400 text-sky-100'
                    : 'bg-[#171E2E] border-white/10 text-slate-300'
                }`}
              >
                <PenTool className="w-3 h-3 text-sky-300" />
                <span>Freehand</span>
              </button>
              <button
                type="button"
                onClick={() => switchMotionMode('multiPoint')}
                className={`px-2 py-1.5 rounded-lg border text-[10px] font-medium flex items-center gap-1 cursor-pointer ${
                  resolvedMp.enabled && resolvedMp.mode === 'multiPoint'
                    ? 'bg-sky-500/25 border-sky-400 text-sky-100'
                    : 'bg-[#171E2E] border-white/10 text-slate-300'
                }`}
              >
                <GitBranch className="w-3 h-3 text-emerald-300" />
                <span>Turns</span>
              </button>
            </div>
          </div>

          {/* Movement Speed Slider & Presets */}
          <div className="shrink-0 w-[220px] p-2 rounded-xl bg-[#161C2B] border border-white/10 space-y-1">
            <div className="flex items-center justify-between text-[10px]">
              <span className="font-medium text-slate-200">Movement Speed</span>
              <span className="font-mono-tabular font-semibold text-sky-300">
                {mpSpeed.toFixed(2)}x
              </span>
            </div>
            <input
              type="range"
              aria-label="Movement speed"
              min={0.25}
              max={3.0}
              step={0.05}
              value={mpSpeed}
              onChange={(e) => updateMotionSpeed(Number(e.target.value), false)}
              onPointerUp={() => {
                if (resolvedMp.points.length >= 2) {
                  onTriggerEffectPreview(selectedActor.id, 'motionPath');
                }
              }}
              className="w-full studio-range cursor-pointer"
            />
            <div className="grid grid-cols-4 gap-1">
              {(
                [
                  ['Slow', 0.5],
                  ['Norm', 1.0],
                  ['Fast', 1.8],
                  ['Sprint', 2.5],
                ] as const
              ).map(([lbl, spd]) => (
                <button
                  key={lbl}
                  type="button"
                  onClick={() => updateMotionSpeed(spd, true)}
                  className={`py-0.5 rounded text-[9px] font-medium border cursor-pointer ${
                    Math.abs(mpSpeed - spd) < 0.08
                      ? 'bg-sky-500/25 border-sky-400 text-sky-100 font-semibold'
                      : 'bg-[#0E131F] border-white/10 text-slate-300'
                  }`}
                >
                  {lbl}
                </button>
              ))}
            </div>
          </div>

          {/* Stage Tap Guidance & Reverse/Clear */}
          {resolvedMp.enabled && (
            <div className="shrink-0 flex flex-col gap-1.5 pl-2 border-l border-white/10">
              {motionPathEditMode !== 'idle' ? (
                <div className="flex items-center gap-1.5 px-2 py-1 rounded-lg bg-amber-500/15 border border-amber-400/50 text-[10px] text-amber-200">
                  <span>
                    {motionPathEditMode === 'pickEnd'
                      ? 'Tap stage ground for Point B'
                      : motionPathEditMode === 'drawFreehand'
                        ? 'Drag across ground to draw'
                        : 'Tap ground to add turns'}
                  </span>
                  <button
                    type="button"
                    onClick={() => onSetMotionPathEditMode('idle')}
                    className="px-1.5 py-0.5 rounded bg-amber-500 text-slate-950 font-semibold cursor-pointer"
                  >
                    Stop
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() =>
                    onSetMotionPathEditMode(
                      resolvedMp.mode === 'freehand'
                        ? 'drawFreehand'
                        : resolvedMp.mode === 'multiPoint'
                          ? 'addWaypoint'
                          : 'pickEnd'
                    )
                  }
                  className="px-2.5 py-1.5 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/40 text-[10px] font-semibold text-amber-200 cursor-pointer whitespace-nowrap"
                >
                  {resolvedMp.mode === 'freehand'
                    ? 'Draw on 3D Stage'
                    : resolvedMp.mode === 'multiPoint'
                      ? 'Tap Turns on Stage'
                      : 'Set Point B on Stage'}
                </button>
              )}

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => {
                    if (resolvedMp.points.length < 2) return;
                    const rev = [...resolvedMp.points].reverse();
                    onUpdateActor(selectedActor.id, {
                      position: [...rev[0]],
                      motionPath: { ...resolvedMp, enabled: true, points: rev, speed: mpSpeed },
                      walkPath: undefined,
                    });
                    onTriggerEffectPreview(selectedActor.id, 'motionPath');
                  }}
                  className="px-2 py-1 rounded bg-[#171E2E] hover:bg-[#212B42] border border-white/10 text-[10px] text-slate-200 cursor-pointer"
                >
                  Reverse
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onSetMotionPathEditMode('idle');
                    onUpdateActor(selectedActor.id, {
                      motionPath: undefined,
                      walkPath: undefined,
                    });
                  }}
                  className="px-2 py-1 rounded bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/30 text-[10px] text-rose-300 cursor-pointer"
                >
                  Clear
                </button>
              </div>
            </div>
          )}
        </div>
      );
    }

    if (activitySub === 'effects') {
      const tr: EntranceExitConfig = selectedActor.transitions || {
        entrance: 'none',
        entranceDuration: 0.8,
        entranceDirection: 'left',
        exit: 'none',
        exitDuration: 0.8,
        exitDirection: 'right',
      };

      const patchTransitions = (patch: Partial<EntranceExitConfig>) => {
        onUpdateActor(selectedActor.id, { transitions: { ...tr, ...patch } });
        if (
          patch.entrance !== undefined ||
          patch.entranceDirection !== undefined ||
          patch.entranceDuration !== undefined
        ) {
          if ((patch.entrance ?? tr.entrance) !== 'none') {
            onTriggerEffectPreview(selectedActor.id, 'entrance');
          }
        } else if (
          patch.exit !== undefined ||
          patch.exitDirection !== undefined ||
          patch.exitDuration !== undefined
        ) {
          if ((patch.exit ?? tr.exit) !== 'none') {
            onTriggerEffectPreview(selectedActor.id, 'exit');
          }
        }
      };

      return (
        <div className="h-full flex items-center gap-3 px-3 overflow-x-auto studio-scroll">
          {/* Entrance */}
          <div className="shrink-0 w-[205px] p-2 rounded-xl bg-[#161C2B] border border-emerald-500/30 space-y-1">
            <div className="flex items-center justify-between text-[10px]">
              <span className="font-semibold text-emerald-300">Entrance</span>
              <span className="font-mono-tabular text-emerald-300">
                {tr.entranceDuration.toFixed(1)}s
              </span>
            </div>
            <select
              aria-label="Entrance effect"
              value={tr.entrance}
              onChange={(e) =>
                patchTransitions({ entrance: e.target.value as EntranceEffect })
              }
              className="w-full h-7 px-2 rounded-md bg-[#0B0E14] border border-emerald-500/35 text-[11px] text-slate-100 cursor-pointer"
            >
              {ENTRANCE_EFFECT_META.map((eff) => (
                <option key={eff.id} value={eff.id}>
                  {eff.label}
                </option>
              ))}
            </select>
            <input
              type="range"
              aria-label="Entrance duration"
              min={0.3}
              max={2.0}
              step={0.1}
              value={tr.entranceDuration}
              disabled={tr.entrance === 'none'}
              onChange={(e) =>
                patchTransitions({ entranceDuration: Number(e.target.value) })
              }
              className="w-full studio-range"
            />
          </div>

          {/* Exit */}
          <div className="shrink-0 w-[205px] p-2 rounded-xl bg-[#161C2B] border border-rose-500/30 space-y-1">
            <div className="flex items-center justify-between text-[10px]">
              <span className="font-semibold text-rose-300">Exit</span>
              <span className="font-mono-tabular text-rose-300">
                {tr.exitDuration.toFixed(1)}s
              </span>
            </div>
            <select
              aria-label="Exit effect"
              value={tr.exit}
              onChange={(e) =>
                patchTransitions({ exit: e.target.value as ExitEffect })
              }
              className="w-full h-7 px-2 rounded-md bg-[#0B0E14] border border-rose-500/35 text-[11px] text-slate-100 cursor-pointer"
            >
              {EXIT_EFFECT_META.map((eff) => (
                <option key={eff.id} value={eff.id}>
                  {eff.label}
                </option>
              ))}
            </select>
            <input
              type="range"
              aria-label="Exit duration"
              min={0.3}
              max={2.0}
              step={0.1}
              value={tr.exitDuration}
              disabled={tr.exit === 'none'}
              onChange={(e) =>
                patchTransitions({ exitDuration: Number(e.target.value) })
              }
              className="w-full studio-range"
            />
          </div>

          {(tr.entrance === 'flyIn' || tr.entrance === 'wipe') && (
            <div className="shrink-0 flex flex-col gap-1">
              <span className="text-[10px] text-emerald-300 font-medium">
                In Dir
              </span>
              <div className="grid grid-cols-2 gap-1">
                {(['left', 'right', 'top', 'bottom'] as TransitionDirection[]).map(
                  (d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => patchTransitions({ entranceDirection: d })}
                      className={`px-2 py-0.5 rounded text-[9px] capitalize border cursor-pointer ${
                        (tr.entranceDirection || 'left') === d
                          ? 'bg-emerald-500 text-slate-950 border-emerald-400 font-semibold'
                          : 'bg-[#171E2E] border-white/10 text-slate-300'
                      }`}
                    >
                      {d}
                    </button>
                  )
                )}
              </div>
            </div>
          )}

          <button
            type="button"
            onClick={() => onPreviewActorTransitions(selectedActor)}
            className="shrink-0 h-14 px-3 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/50 text-amber-300 text-xs font-semibold flex flex-col items-center justify-center gap-1 cursor-pointer"
          >
            <Play className="w-4 h-4 fill-current" />
            <span>Preview</span>
          </button>
        </div>
      );
    }

    // In Hand sub-tab
    if (selectedActor.actorType !== 'character') {
      return (
        <div className="h-full flex items-center justify-center px-4 text-xs text-slate-400">
          Handheld props are available for humanoid characters.
        </div>
      );
    }

    return (
      <div className="h-full flex items-center gap-3 px-3 overflow-x-auto studio-scroll">
        <input
          ref={handImageInputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) handleUploadHandImage(selectedActor, file);
            e.target.value = '';
          }}
        />
        <input
          ref={handGlbInputRef}
          type="file"
          accept=".glb,.gltf,model/gltf-binary,model/gltf+json"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) onUploadHandheldGLB(selectedActor.id, activeHand, file);
            e.target.value = '';
          }}
        />

        {/* Hand Selector + Built-in items */}
        <div className="shrink-0 space-y-1.5">
          <div className="flex items-center gap-1.5">
            <span className="text-[10px] font-semibold text-amber-300 flex items-center gap-1">
              <Hand className="w-3 h-3" />
              <span>Hand:</span>
            </span>
            {(['right', 'left'] as const).map((h) => (
              <button
                key={h}
                type="button"
                onClick={() => setActiveHand(h)}
                className={`px-2 py-0.5 rounded text-[10px] capitalize font-semibold cursor-pointer ${
                  activeHand === h
                    ? 'bg-amber-500 text-slate-950'
                    : 'bg-[#171E2E] text-slate-300'
                }`}
              >
                {h}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1">
            {HANDHELD_ITEM_META.map((item) => {
              const active =
                (!heldItem && item.id === 'none') ||
                heldItem?.itemKind === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() =>
                    handleSelectBuiltinHandheld(
                      selectedActor,
                      item.id,
                      item.label
                    )
                  }
                  className={`px-2 py-1.5 rounded-lg text-[10px] font-medium border whitespace-nowrap cursor-pointer ${
                    active
                      ? 'bg-amber-500/25 border-amber-400 text-amber-200 font-semibold'
                      : 'bg-[#171E2E] border-white/10 text-slate-300'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Upload Prop Image / GLB / AI Prop */}
        <div className="shrink-0 pl-2 border-l border-white/10 space-y-1.5">
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => handImageInputRef.current?.click()}
              className="px-2 py-1 rounded bg-[#1D2538] hover:bg-[#242E45] border border-white/10 text-[10px] text-sky-300 cursor-pointer whitespace-nowrap"
            >
              Prop Image
            </button>
            <button
              type="button"
              onClick={() => handGlbInputRef.current?.click()}
              className="px-2 py-1 rounded bg-[#1D2538] hover:bg-[#242E45] border border-white/10 text-[10px] text-amber-300 cursor-pointer whitespace-nowrap"
            >
              .GLB Prop
            </button>
            <label className="flex items-center gap-1 text-[9px] text-slate-300 cursor-pointer whitespace-nowrap">
              <input
                type="checkbox"
                checked={removeImgBg}
                onChange={(e) => setRemoveImgBg(e.target.checked)}
                className="accent-amber-500"
              />
              <span>No BG</span>
            </label>
          </div>
          <div className="flex items-center gap-1">
            <input
              type="text"
              value={handPropPrompt}
              onChange={(e) => setHandPropPrompt(e.target.value)}
              placeholder="AI prop: trophy..."
              className="w-32 h-7 px-2 rounded bg-[#0B0E14] border border-white/12 text-[10px] text-slate-100 placeholder:text-slate-500"
            />
            <button
              type="button"
              disabled={!handPropPrompt.trim() || isGeneratingHandProp}
              onClick={() => void handleBuildHandAIProp(selectedActor)}
              className="px-2 h-7 rounded bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-slate-950 text-[10px] font-semibold cursor-pointer"
            >
              {isGeneratingHandProp ? '...' : 'AI'}
            </button>
          </div>
        </div>

        {/* Grip Sliders when holding item */}
        {heldItem && heldItem.itemKind !== 'none' && (
          <div className="shrink-0 pl-2 border-l border-white/10 grid grid-cols-2 gap-x-2.5 gap-y-1 w-[210px]">
            <div>
              <div className="flex justify-between text-[9px] text-slate-400">
                <span>Size</span>
                <span>{heldItem.scale.toFixed(2)}x</span>
              </div>
              <input
                type="range"
                min={0.35}
                max={2.2}
                step={0.05}
                value={heldItem.scale}
                onChange={(e) =>
                  setActorHeldItem(selectedActor, activeHand, {
                    ...heldItem,
                    scale: Number(e.target.value),
                  })
                }
                className="w-full studio-range"
              />
            </div>
            <div>
              <div className="flex justify-between text-[9px] text-slate-400">
                <span>Angle</span>
                <span>{heldItem.rotationDeg}°</span>
              </div>
              <input
                type="range"
                min={-180}
                max={180}
                step={5}
                value={heldItem.rotationDeg}
                onChange={(e) =>
                  setActorHeldItem(selectedActor, activeHand, {
                    ...heldItem,
                    rotationDeg: Number(e.target.value),
                  })
                }
                className="w-full studio-range"
              />
            </div>
          </div>
        )}
      </div>
    );
  };

  return (
    <footer
      aria-label="Docked bottom tool tray"
      className="h-[22dvh] min-h-[124px] max-h-[205px] shrink-0 bg-[#111622] border-t border-white/10 flex flex-col overflow-hidden z-30"
    >
      {/* Tray Sub-Header + Pinned ✓ Done Button */}
      <div className="h-9 shrink-0 px-2.5 sm:px-4 border-b border-white/8 bg-[#0D121B] flex items-center justify-between gap-2">
        <div className="min-w-0 flex-1">{renderDrawerSubHeaderLeft()}</div>

        <button
          type="button"
          onClick={handleCloseDrawer}
          title="Done — Return to main toolbar"
          aria-label="Done"
          className="h-7 px-3 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs flex items-center gap-1 shrink-0 cursor-pointer shadow-sm transition-colors"
        >
          <Check className="w-4 h-4 stroke-[2.75]" />
          <span className="hidden sm:inline">Done</span>
        </button>
      </div>

      {/* Scrollable Tool Body */}
      <div className="flex-1 min-h-0 overflow-hidden">{renderDrawerBody()}</div>
    </footer>
  );
}
