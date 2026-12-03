export type AspectRatioMode = '16:9' | '9:16' | '1:1';

export type BackgroundId =
  | 'village'
  | 'classroom'
  | 'office'
  | 'park'
  | 'livingRoom'
  | 'hospital'
  | 'forest'
  | 'stage'
  | 'beach'
  | 'greenScreen';

export type Character2DKind =
  | 'boy'
  | 'girl'
  | 'teacher'
  | 'businessman'
  | 'doctor'
  | 'police'
  | 'villagerMan'
  | 'villagerWoman'
  | 'kid'
  | 'grandfather'
  | 'superhero'
  | 'princess'
  | 'dog'
  | 'cat';

export type Prop2DKind =
  | 'table'
  | 'chair'
  | 'car'
  | 'tree'
  | 'phone'
  | 'laptop'
  | 'schoolBoard'
  | 'speechBubble';

export type Actor2DType = 'character' | 'prop';

export type Animation2DState =
  | 'Idle'
  | 'Walk'
  | 'Run'
  | 'Talk (Lip-Sync)'
  | 'Sit'
  | 'Wave'
  | 'Point'
  | 'Dance'
  | 'Jump';

export type Expression2D =
  | 'Happy'
  | 'Sad'
  | 'Angry'
  | 'Surprised'
  | 'Laughing';

export interface SceneAudioTrack {
  url: string;
  name: string;
  durationSec?: number;
}

export interface CustomBackground2D {
  url: string;
  name: string;
}

export interface SceneActor2D {
  id: string;
  actorType: Actor2DType;
  kind: Character2DKind | Prop2DKind;
  name: string;
  /** Normalized horizontal position across stage (0..1, default 0.5) */
  x: number;
  /** Normalized vertical ground/anchor position across stage (0..1, default ~0.83) */
  y: number;
  /** Scale multiplier (0.35..2.5, default 1.0) */
  scale: number;
  /** True = face left, False = face right */
  flipX: boolean;
  expression: Expression2D;
  activity: Animation2DState;
  /** Playback cycle & path speed multiplier (0.5..2.5, default 1.0) */
  speed: number;
  /** Optional Walk-To / Move-To path */
  hasMotionPath?: boolean;
  moveToX?: number;
  moveToY?: number;
  /** Dialogue text for TTS + speech bubble + lip-sync */
  dialogue: string;
  /** Custom bubble label for speechBubble prop */
  bubbleText?: string;
  /** Optional outfit/accent color override */
  accentColor: string;
  /** Recorded or uploaded voiceover audio attached to this actor */
  audio?: SceneAudioTrack | null;
  /** Clip start & end inside scene (seconds) */
  startTime: number;
  endTime: number;
}

export interface Scene2D {
  id: string;
  title: string;
  backgroundId: BackgroundId;
  customBackground?: CustomBackground2D | null;
  duration: number;
  actors: SceneActor2D[];
  /** Scene-level narration/voiceover track */
  audio?: SceneAudioTrack | null;
  /** Optional background music track */
  bgm?: SceneAudioTrack | null;
  /** Background music volume 0..1 (default 0.35) */
  bgmVolume?: number;
}

export interface ExportProgress {
  active: boolean;
  progress: number;
  statusText: string;
  downloadUrl: string | null;
  fileName: string;
}

export interface SavedProjectRecord2D {
  id: string;
  projectName: string;
  aspectRatio: AspectRatioMode;
  scenes: Scene2D[];
  updatedAt: number;
  thumbnailDataUrl?: string;
}

export const BACKGROUND_META: Record<
  BackgroundId,
  {
    label: string;
    subtitle: string;
    gradient: string;
    groundY: number;
  }
> = {
  village: {
    label: 'Village Road',
    subtitle: 'Sunny huts, dirt path & coconut trees',
    gradient: 'from-sky-400 via-emerald-300 to-amber-200',
    groundY: 0.83,
  },
  classroom: {
    label: 'School Classroom',
    subtitle: 'Chalkboard, windows & wooden floor',
    gradient: 'from-amber-100 via-emerald-700 to-amber-700',
    groundY: 0.85,
  },
  office: {
    label: 'Modern Office',
    subtitle: 'City skyline window, shelves & floor',
    gradient: 'from-sky-200 via-slate-300 to-slate-600',
    groundY: 0.85,
  },
  park: {
    label: 'City Park',
    subtitle: 'Fountain, walkway, benches & skyline',
    gradient: 'from-sky-400 via-teal-400 to-emerald-500',
    groundY: 0.83,
  },
  livingRoom: {
    label: 'Living Room',
    subtitle: 'Cozy sofa, curtains, wall art & rug',
    gradient: 'from-orange-200 via-amber-300 to-stone-600',
    groundY: 0.85,
  },
  hospital: {
    label: 'Hospital',
    subtitle: 'Medical room, cross sign & clean floor',
    gradient: 'from-cyan-100 via-sky-200 to-slate-300',
    groundY: 0.85,
  },
  forest: {
    label: 'Forest',
    subtitle: 'Sunbeams, tall trees & grassy clearing',
    gradient: 'from-teal-700 via-emerald-600 to-lime-700',
    groundY: 0.83,
  },
  stage: {
    label: 'Theater Stage',
    subtitle: 'Red curtains, spotlights & wood deck',
    gradient: 'from-rose-900 via-red-700 to-amber-800',
    groundY: 0.84,
  },
  beach: {
    label: 'Sunny Beach',
    subtitle: 'Ocean waves, palm trees & golden sand',
    gradient: 'from-cyan-400 via-sky-500 to-amber-300',
    groundY: 0.83,
  },
  greenScreen: {
    label: 'Green Screen',
    subtitle: 'Studio #00B140 chroma-key backdrop',
    gradient: 'from-emerald-500 via-green-600 to-emerald-700',
    groundY: 0.84,
  },
};

export const CHARACTER_2D_META: Record<
  Character2DKind,
  {
    label: string;
    role: string;
    defaultColor: string;
    swatches: string[];
  }
> = {
  boy: {
    label: 'Boy',
    role: 'Student',
    defaultColor: '#3B82F6',
    swatches: ['#3B82F6', '#EF4444', '#10B981', '#F59E0B', '#6366F1'],
  },
  girl: {
    label: 'Girl',
    role: 'Student',
    defaultColor: '#EC4899',
    swatches: ['#EC4899', '#8B5CF6', '#F59E0B', '#14B8A6', '#EF4444'],
  },
  teacher: {
    label: 'Teacher',
    role: 'Educator',
    defaultColor: '#0EA5E9',
    swatches: ['#0EA5E9', '#059669', '#7C3AED', '#D97706', '#475569'],
  },
  businessman: {
    label: 'Businessman',
    role: 'Corporate',
    defaultColor: '#1E293B',
    swatches: ['#1E293B', '#1D4ED8', '#334155', '#7C2D12', '#0F766E'],
  },
  doctor: {
    label: 'Doctor',
    role: 'Medical',
    defaultColor: '#06B6D4',
    swatches: ['#06B6D4', '#2563EB', '#10B981', '#EC4899', '#6366F1'],
  },
  police: {
    label: 'Police',
    role: 'Officer',
    defaultColor: '#1D4ED8',
    swatches: ['#1D4ED8', '#1E3A8A', '#0F172A', '#0369A1', '#3B82F6'],
  },
  villagerMan: {
    label: 'Villager Man',
    role: 'Village',
    defaultColor: '#D97706',
    swatches: ['#D97706', '#16A34A', '#DC2626', '#0284C7', '#7C3AED'],
  },
  villagerWoman: {
    label: 'Villager Woman',
    role: 'Village',
    defaultColor: '#E11D48',
    swatches: ['#E11D48', '#16A34A', '#9333EA', '#EA580C', '#0D9488'],
  },
  kid: {
    label: 'Kid',
    role: 'Child',
    defaultColor: '#22C55E',
    swatches: ['#22C55E', '#F59E0B', '#3B82F6', '#EC4899', '#EF4444'],
  },
  grandfather: {
    label: 'Grandfather',
    role: 'Elder',
    defaultColor: '#92400E',
    swatches: ['#92400E', '#475569', '#0F766E', '#B45309', '#64748B'],
  },
  superhero: {
    label: 'Superhero',
    role: 'Hero',
    defaultColor: '#EF4444',
    swatches: ['#EF4444', '#2563EB', '#10B981', '#F59E0B', '#7C3AED'],
  },
  princess: {
    label: 'Princess',
    role: 'Royal',
    defaultColor: '#EC4899',
    swatches: ['#EC4899', '#A855F7', '#38BDF8', '#F59E0B', '#F43F5E'],
  },
  dog: {
    label: 'Cute Dog',
    role: 'Pet',
    defaultColor: '#D97706',
    swatches: ['#D97706', '#92400E', '#E5E7EB', '#475569', '#F59E0B'],
  },
  cat: {
    label: 'Cute Cat',
    role: 'Pet',
    defaultColor: '#F59E0B',
    swatches: ['#F59E0B', '#E2E8F0', '#475569', '#EA580C', '#1E293B'],
  },
};

export const PROP_2D_META: Record<
  Prop2DKind,
  { label: string; defaultColor: string }
> = {
  table: { label: 'Table', defaultColor: '#B45309' },
  chair: { label: 'Chair', defaultColor: '#92400E' },
  car: { label: 'Car', defaultColor: '#EF4444' },
  tree: { label: 'Tree', defaultColor: '#22C55E' },
  phone: { label: 'Phone', defaultColor: '#1E293B' },
  laptop: { label: 'Laptop', defaultColor: '#64748B' },
  schoolBoard: { label: 'School Board', defaultColor: '#15803D' },
  speechBubble: { label: 'Speech Bubble', defaultColor: '#FFFFFF' },
};

export const CHARACTER_ANIMATIONS_2D: Animation2DState[] = [
  'Idle',
  'Walk',
  'Run',
  'Talk (Lip-Sync)',
  'Sit',
  'Wave',
  'Point',
  'Dance',
  'Jump',
];

export const PROP_ANIMATIONS_2D: Animation2DState[] = [
  'Idle',
  'Walk',
  'Run',
  'Dance',
  'Jump',
];

export const EXPRESSIONS_2D: Expression2D[] = [
  'Happy',
  'Sad',
  'Angry',
  'Surprised',
  'Laughing',
];

export const CHARACTER_KINDS_LIST: Character2DKind[] = [
  'boy',
  'girl',
  'teacher',
  'businessman',
  'doctor',
  'police',
  'villagerMan',
  'villagerWoman',
  'kid',
  'grandfather',
  'superhero',
  'princess',
  'dog',
  'cat',
];

export const PROP_KINDS_LIST: Prop2DKind[] = [
  'table',
  'chair',
  'car',
  'tree',
  'phone',
  'laptop',
  'schoolBoard',
  'speechBubble',
];
