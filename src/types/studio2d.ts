export type AspectRatioMode = '16:9' | '9:16' | '1:1';

export type BackgroundId =
  | 'village'
  | 'market'
  | 'city'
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
  | 'teacherFemale'
  | 'businessman'
  | 'doctor'
  | 'nurse'
  | 'police'
  | 'farmer'
  | 'chef'
  | 'shopkeeper'
  | 'studentBoy'
  | 'studentGirl'
  | 'villagerMan'
  | 'villagerWoman'
  | 'kid'
  | 'baby'
  | 'grandfather'
  | 'grandmother'
  | 'superhero'
  | 'princess'
  | 'monster'
  | 'lion'
  | 'tiger'
  | 'dog'
  | 'cat'
  | 'cow'
  | 'horse'
  | 'elephant'
  | 'monkey'
  | 'rabbit'
  | 'goat'
  | 'bear'
  | 'deer'
  | 'crocodile'
  | 'snake'
  | 'peacock'
  | 'duck'
  | 'parrot'
  | 'bird'
  | 'fish'
  | 'customSprite';

export type Prop2DKind =
  | 'table'
  | 'diningTable'
  | 'chair'
  | 'sofa'
  | 'bed'
  | 'tv'
  | 'car'
  | 'bus'
  | 'bicycle'
  | 'motorcycle'
  | 'boat'
  | 'villageHut'
  | 'cityBuilding'
  | 'tree'
  | 'flower'
  | 'phone'
  | 'laptop'
  | 'schoolBoard'
  | 'foodPlate'
  | 'teaCup'
  | 'moneyBag'
  | 'giftBox'
  | 'football'
  | 'umbrella'
  | 'fireCamp'
  | 'speechBubble'
  | 'customSprite';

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
  | 'Jump'
  | 'Eat'
  | 'Drink'
  | 'Sleep'
  | 'Read Book'
  | 'Write'
  | 'Phone Call'
  | 'Clap'
  | 'Think'
  | 'Scared / Shiver'
  | 'Fight / Punch'
  | 'Fall Down'
  | 'Pray / Namaste'
  | 'Drive'
  | 'Exercise'
  | 'Fly'
  | 'Hug'
  | 'Push'
  | 'Swim'
  | 'Cry'
  | 'Laugh'
  | 'Stop / Hand-Raise';

export type BuiltinHandItemId =
  | 'none'
  | 'phone'
  | 'umbrella'
  | 'bag'
  | 'book'
  | 'teaCup'
  | 'stick'
  | 'flower'
  | 'mic'
  | 'money'
  | 'gift'
  | 'torch'
  | 'batSword';

export interface ActorHandItem2D {
  id: BuiltinHandItemId | 'custom';
  label: string;
  customImageUrl?: string;
  /** Relative size multiplier around hand joint (0.4..2.2, default 1.0) */
  scale: number;
  /** Degrees rotation relative to hand joint (-180..180, default 0) */
  rotationDeg: number;
}

export type Expression2D =
  | 'Happy'
  | 'Sad'
  | 'Angry'
  | 'Laughing'
  | 'Cry'
  | 'Surprised'
  | 'Scared'
  | 'Love Eyes';

export type Effect2DId =
  | 'day'
  | 'night'
  | 'rain'
  | 'snow'
  | 'smoke'
  | 'wind'
  | 'ice'
  | 'love'
  | 'balloons'
  | 'lightning'
  | 'fire'
  | 'confetti'
  | 'sparkles';

export interface SceneAudioTrack {
  url: string;
  name: string;
  durationSec?: number;
}

export interface CustomBackground2D {
  url: string;
  name: string;
}

export interface BackgroundTransform2D {
  /** Zoom scale 0.25 (25%) to 2.5 (250%), default 1.0 */
  scale: number;
  /** Horizontal offset as fraction of stage width (-0.7..0.7, default 0) */
  offsetX: number;
  /** Vertical offset as fraction of stage height (-0.7..0.7, default 0) */
  offsetY: number;
  /** 'cover' fills stage edge-to-edge, 'fit' shows whole image uncropped, 'custom' preserves manual sliders */
  fitMode?: 'cover' | 'fit' | 'custom';
}

export type CameraShotPreset =
  | 'wide'
  | 'closeup'
  | 'panLeftToRight'
  | 'panRightToLeft'
  | 'zoomIn'
  | 'zoomOut';

export interface SceneCamera2D {
  preset: CameraShotPreset;
  /** Manual zoom multiplier 1.0..2.2 (default 1.0; closeUp 1.6) */
  zoom: number;
  /** Normalized horizontal focus target 0..1 (default 0.5) */
  focusX: number;
  /** Normalized vertical focus target 0..1 (default 0.65) */
  focusY: number;
  /** Smoothly zoom in 1.5x onto whichever character is speaking */
  autoFocusSpeaker: boolean;
}

export interface CameraShot2D {
  startTime: number;
  endTime: number;
  preset: CameraShotPreset;
  zoom: number;
  focusX: number;
  focusY: number;
  focusActorIndex?: number;
}

export type SpeechTimingMode = 'standingStill' | 'whileAction' | 'whileWalking';

export type SpeechFontStyleId =
  | 'cartoonBold'
  | 'comicSans'
  | 'cleanSans'
  | 'handwritten'
  | 'classicSerif'
  | 'banglaStylish';

export type BubbleVariant2D = 'speech' | 'thought' | 'shout' | 'plainText';

export interface TextStyle2D {
  fontStyle: SpeechFontStyleId;
  color: string;
  /** Opacity 0.1 (10% Light) to 1.0 (100% Deep) */
  opacity: number;
  /** Relative text size scale 0.7..2.0 */
  fontSizeScale: number;
  bubbleVariant: BubbleVariant2D;
}

export const SPEECH_FONT_META: Array<{
  id: SpeechFontStyleId;
  label: string;
  cssFamily: string;
  weight: string;
}> = [
  {
    id: 'cartoonBold',
    label: 'Cartoon Bold',
    cssFamily: '"Fredoka", "Outfit", "Noto Sans Bengali", sans-serif',
    weight: '700',
  },
  {
    id: 'comicSans',
    label: 'Comic Sans',
    cssFamily: '"Comic Neue", "Comic Sans MS", cursive, "Noto Sans Bengali", sans-serif',
    weight: '700',
  },
  {
    id: 'cleanSans',
    label: 'Clean Sans',
    cssFamily: '"Plus Jakarta Sans", "Noto Sans Bengali", sans-serif',
    weight: '600',
  },
  {
    id: 'handwritten',
    label: 'Handwritten',
    cssFamily: '"Caveat", "Noto Sans Bengali", cursive',
    weight: '700',
  },
  {
    id: 'classicSerif',
    label: 'Classic Serif',
    cssFamily: '"Playfair Display", Georgia, "Noto Sans Bengali", serif',
    weight: '700',
  },
  {
    id: 'banglaStylish',
    label: 'Bangla Stylish',
    cssFamily: '"Hind Siliguri", "Noto Sans Bengali", sans-serif',
    weight: '700',
  },
];

export const BUBBLE_VARIANT_META: Array<{
  id: BubbleVariant2D;
  label: string;
}> = [
  { id: 'speech', label: 'Speech' },
  { id: 'thought', label: 'Thought' },
  { id: 'shout', label: 'Shout' },
  { id: 'plainText', label: 'No Bubble / Plain Text' },
];

export type RigGenderStyle = 'male' | 'female' | 'neutral';
export type RigAgeGroup = 'baby' | 'kid' | 'teen' | 'adult' | 'elder';
export type RigHeadShape = 'round' | 'oval' | 'square' | 'soft';
export type RigHairStyle =
  | 'short'
  | 'spiky'
  | 'parted'
  | 'curly'
  | 'long'
  | 'braids'
  | 'bun'
  | 'bob'
  | 'elderWhite'
  | 'bald';
export type RigFacialHair = 'none' | 'mustache' | 'fullBeard' | 'whiteBeard';
export type RigHeadwear =
  | 'none'
  | 'cap'
  | 'policeCap'
  | 'turban'
  | 'chefHat'
  | 'strawHat'
  | 'nurseCap'
  | 'crown'
  | 'fedora'
  | 'hijab'
  | 'helmet'
  | 'horns'
  | 'wizardHat';
export type RigEyewear = 'none' | 'glasses' | 'sunglasses';
export type RigOutfitStyle =
  | 'casual'
  | 'tshirtShorts'
  | 'saree'
  | 'panjabi'
  | 'sherwani'
  | 'dhotiKurta'
  | 'suit'
  | 'trenchCoat'
  | 'frock'
  | 'uniform'
  | 'doctorCoat'
  | 'policeUniform'
  | 'apron'
  | 'farmer'
  | 'royalGown'
  | 'superhero'
  | 'armor';

export type RigBodyBuild = 'slim' | 'average' | 'athletic' | 'stout' | 'elder';
export type RigVeilStyle = 'none' | 'ghomta' | 'dupatta';
export type RigNeckwear =
  | 'none'
  | 'tie'
  | 'bowtie'
  | 'scarf'
  | 'goldNecklace'
  | 'stethoscope';
export type RigEyeShape = 'round' | 'almond' | 'wise';
export type SpriteArchetype2D = 'human' | 'animal' | 'bird' | 'monster' | 'prop';

export interface CustomCharacterRig2D {
  genderStyle: RigGenderStyle;
  ageGroup: RigAgeGroup;
  headShape: RigHeadShape;
  skinColor: string;
  hairStyle: RigHairStyle;
  hairColor: string;
  facialHair: RigFacialHair;
  headwear: RigHeadwear;
  eyewear: RigEyewear;
  outfitStyle: RigOutfitStyle;
  primaryColor: string;
  secondaryColor: string;
  trimColor: string;
  shoeColor: string;
  bindi?: boolean;
  heightScale?: number;
  bodyBuild?: RigBodyBuild;
  veilStyle?: RigVeilStyle;
  neckwear?: RigNeckwear;
  wrinkles?: boolean;
  eyeShape?: RigEyeShape;
  hasCape?: boolean;
  capeColor?: string;
  hasWings?: boolean;
  wingColor?: string;
  spriteArchetype?: SpriteArchetype2D;
}

export interface SceneActor2D {
  id: string;
  actorType: Actor2DType;
  kind: Character2DKind | Prop2DKind;
  name: string;
  /** Optional custom uploaded PNG/WebP/photo image URL */
  customImageUrl?: string;
  /** Semantic archetype hint for custom sprite articulation */
  spriteArchetype?: SpriteArchetype2D;
  /** Optional procedural 2D rigged appearance (generated by AI Character Maker) */
  appearance?: CustomCharacterRig2D;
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
  /** Playback cycle & path speed multiplier (0.5..3.0, default 1.0) */
  speed: number;
  /** Optional Walk-To / Move-To path */
  hasMotionPath?: boolean;
  moveToX?: number;
  moveToY?: number;
  /** Optional item attached directly to animated hand joint */
  handItem?: ActorHandItem2D | null;
  /** Dialogue text for TTS + speech bubble + lip-sync */
  dialogue: string;
  /** User-controlled timing rule for when dialogue/voice plays */
  speechTiming?: SpeechTimingMode;
  /** Font style, color, opacity, size, and bubble shape */
  textStyle?: TextStyle2D;
  /** Custom bubble label for speechBubble prop */
  bubbleText?: string;
  /** Optional outfit/accent color override */
  accentColor: string;
  /** Recorded or uploaded voiceover audio attached to this actor */
  audio?: SceneAudioTrack | null;
  /** Clip start & end inside scene (seconds) */
  startTime: number;
  endTime: number;
  /** Single source of truth deterministic timeline steps for this actor */
  steps?: ActorStep2D[];
}

export interface ActorStep2D {
  startTime: number;
  endTime: number;
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  flipX?: boolean;
  activity: Animation2DState;
  expression?: Expression2D;
  handItem?: ActorHandItem2D | null;
  dialogue?: string;
  sfx?: string;
}

export type DialogueLanguage = 'bn' | 'en' | 'hi';

export type VoicePersona = 'male' | 'female' | 'child' | 'elder';

export interface DialogueTurn2D {
  id: string;
  actorId: string;
  language: DialogueLanguage;
  persona: VoicePersona;
  /** Speech rate multiplier 0.7..1.4 (default 1.0) */
  speed: number;
  /** Voice pitch multiplier 0.65..1.45 (auto-tuned from persona) */
  pitch: number;
  /** Exact dialogue text spoken and shown above speaker */
  text: string;
  /** Show cartoon speech bubble above the speaker's head */
  showBubble: boolean;
  /** Smoothly zoom camera onto speaker during this turn */
  closeUpZoom?: boolean;
  /** Auto-scheduled sequential start time in seconds */
  startTime: number;
  /** Auto-scheduled sequential end time in seconds */
  endTime: number;
  /** Cached synthesized neural WAV data URL (captured in playback + HD export) */
  audioUrl?: string | null;
  /** Signature of text/language/persona/speed/pitch for cache invalidation */
  audioSignature?: string;
}

export type SelectionTarget =
  | { kind: 'actor'; actorId: string }
  | { kind: 'handItem'; actorId: string }
  | { kind: 'walkPath'; actorId: string }
  | { kind: 'speech'; actorId: string; turnId?: string }
  | { kind: 'effect'; effectId: Effect2DId }
  | { kind: 'bgm' }
  | { kind: 'sceneAudio' }
  | { kind: 'scene'; sceneId: string };

export interface Scene2D {
  id: string;
  title: string;
  backgroundId: BackgroundId;
  customBackground?: CustomBackground2D | null;
  /** Resizable & movable transform applied to scene background */
  backgroundTransform?: BackgroundTransform2D;
  /** Per-scene camera zoom, panning, and auto-speaker close-up */
  camera?: SceneCamera2D;
  /** Optional AI-directed shot sequence over scene duration */
  cameraShots?: CameraShot2D[];
  duration: number;
  actors: SceneActor2D[];
  /** Organized turn-by-turn story conversation lines (Turn 1 -> Turn 2 -> Turn 3...) */
  dialogueTurns?: DialogueTurn2D[];
  /** Scene-level narration/voiceover track */
  audio?: SceneAudioTrack | null;
  /** Optional background music track */
  bgm?: SceneAudioTrack | null;
  /** Background music volume 0..1 (default 0.35) */
  bgmVolume?: number;
  /** Active animated atmospheric & particle effects */
  effects?: Effect2DId[];
  /** Particle / atmospheric intensity multiplier (0.4 = Low, 0.85 = Med, 1.35 = High) */
  effectIntensity?: number;
  /** Original prompt saved by AI Director for instant Rebuild / Edit & Rebuild */
  aiPromptText?: string;
  /** Character kinds/IDs selected in AI Director for this scene */
  selectedCharacterIds?: string[];
  /** Incremented on each Rebuild (Same) call so variations stay fresh */
  aiVariationCount?: number;
}

export interface ExportProgress {
  active: boolean;
  progress: number;
  statusText: string;
  downloadUrl: string | null;
  fileName: string;
  frameCurrent?: number;
  frameTotal?: number;
  formatLabel?: string;
  fileSizeBytes?: number;
  errorMessage?: string | null;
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
  market: {
    label: 'Village Market',
    subtitle: 'Colorful shop stalls, awnings & street',
    gradient: 'from-amber-400 via-orange-300 to-stone-400',
    groundY: 0.84,
  },
  city: {
    label: 'City Street',
    subtitle: 'Modern buildings, lamps & sidewalk',
    gradient: 'from-sky-500 via-slate-400 to-slate-700',
    groundY: 0.84,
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
    role: 'Casual',
    defaultColor: '#3B82F6',
    swatches: ['#3B82F6', '#EF4444', '#10B981', '#F59E0B', '#6366F1'],
  },
  girl: {
    label: 'Girl',
    role: 'Casual',
    defaultColor: '#EC4899',
    swatches: ['#EC4899', '#8B5CF6', '#F59E0B', '#14B8A6', '#EF4444'],
  },
  studentBoy: {
    label: 'Student Boy',
    role: 'School',
    defaultColor: '#1D4ED8',
    swatches: ['#1D4ED8', '#0284C7', '#15803D', '#7C3AED', '#B91C1C'],
  },
  studentGirl: {
    label: 'Student Girl',
    role: 'School',
    defaultColor: '#2563EB',
    swatches: ['#2563EB', '#DB2777', '#059669', '#7C3AED', '#D97706'],
  },
  teacher: {
    label: 'Teacher',
    role: 'Educator',
    defaultColor: '#0EA5E9',
    swatches: ['#0EA5E9', '#059669', '#7C3AED', '#D97706', '#475569'],
  },
  teacherFemale: {
    label: 'Teacher (F)',
    role: 'Educator',
    defaultColor: '#9333EA',
    swatches: ['#9333EA', '#0284C7', '#E11D48', '#0D9488', '#D97706'],
  },
  businessman: {
    label: 'Businessman',
    role: 'Office',
    defaultColor: '#1E293B',
    swatches: ['#1E293B', '#1D4ED8', '#334155', '#7C2D12', '#0F766E'],
  },
  doctor: {
    label: 'Doctor',
    role: 'Medical',
    defaultColor: '#06B6D4',
    swatches: ['#06B6D4', '#2563EB', '#10B981', '#EC4899', '#6366F1'],
  },
  nurse: {
    label: 'Nurse',
    role: 'Medical',
    defaultColor: '#38BDF8',
    swatches: ['#38BDF8', '#EC4899', '#10B981', '#8B5CF6', '#14B8A6'],
  },
  police: {
    label: 'Police',
    role: 'Officer',
    defaultColor: '#1D4ED8',
    swatches: ['#1D4ED8', '#1E3A8A', '#0F172A', '#0369A1', '#3B82F6'],
  },
  farmer: {
    label: 'Farmer',
    role: 'Village',
    defaultColor: '#16A34A',
    swatches: ['#16A34A', '#CA8A04', '#B45309', '#0284C7', '#DC2626'],
  },
  chef: {
    label: 'Chef',
    role: 'Kitchen',
    defaultColor: '#F8FAFC',
    swatches: ['#F8FAFC', '#EF4444', '#F59E0B', '#3B82F6', '#10B981'],
  },
  shopkeeper: {
    label: 'Shopkeeper',
    role: 'Market',
    defaultColor: '#0D9488',
    swatches: ['#0D9488', '#D97706', '#2563EB', '#B91C1C', '#7C3AED'],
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
  baby: {
    label: 'Baby',
    role: 'Toddler',
    defaultColor: '#F472B6',
    swatches: ['#F472B6', '#38BDF8', '#FACC15', '#4ADE80', '#A78BFA'],
  },
  grandfather: {
    label: 'Grandfather',
    role: 'Elder',
    defaultColor: '#92400E',
    swatches: ['#92400E', '#475569', '#0F766E', '#B45309', '#64748B'],
  },
  grandmother: {
    label: 'Grandmother',
    role: 'Elder',
    defaultColor: '#0F766E',
    swatches: ['#0F766E', '#9333EA', '#E11D48', '#D97706', '#64748B'],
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
  monster: {
    label: 'Monster',
    role: 'Fantasy',
    defaultColor: '#8B5CF6',
    swatches: ['#8B5CF6', '#10B981', '#06B6D4', '#EC4899', '#F59E0B'],
  },
  lion: {
    label: 'Lion',
    role: 'Wild',
    defaultColor: '#EAB308',
    swatches: ['#EAB308', '#F59E0B', '#D97706', '#B45309', '#FBBF24'],
  },
  tiger: {
    label: 'Tiger',
    role: 'Wild',
    defaultColor: '#EA580C',
    swatches: ['#EA580C', '#F97316', '#F59E0B', '#F8FAFC', '#C2410C'],
  },
  dog: {
    label: 'Dog',
    role: 'Pet',
    defaultColor: '#D97706',
    swatches: ['#D97706', '#92400E', '#E5E7EB', '#475569', '#F59E0B'],
  },
  cat: {
    label: 'Cat',
    role: 'Pet',
    defaultColor: '#F59E0B',
    swatches: ['#F59E0B', '#E2E8F0', '#475569', '#EA580C', '#1E293B'],
  },
  cow: {
    label: 'Cow',
    role: 'Farm',
    defaultColor: '#F8FAFC',
    swatches: ['#F8FAFC', '#D97706', '#92400E', '#E2E8F0', '#FDE68A'],
  },
  horse: {
    label: 'Horse',
    role: 'Farm',
    defaultColor: '#92400E',
    swatches: ['#92400E', '#451A03', '#F8FAFC', '#D97706', '#1E293B'],
  },
  elephant: {
    label: 'Elephant',
    role: 'Wild',
    defaultColor: '#64748B',
    swatches: ['#64748B', '#94A3B8', '#475569', '#38BDF8', '#A855F7'],
  },
  monkey: {
    label: 'Monkey',
    role: 'Jungle',
    defaultColor: '#B45309',
    swatches: ['#B45309', '#78350F', '#92400E', '#D97706', '#451A03'],
  },
  rabbit: {
    label: 'Rabbit',
    role: 'Pet',
    defaultColor: '#F8FAFC',
    swatches: ['#F8FAFC', '#FDE68A', '#CBD5E1', '#FBCFE8', '#D97706'],
  },
  goat: {
    label: 'Goat / Sheep',
    role: 'Farm',
    defaultColor: '#F1F5F9',
    swatches: ['#F1F5F9', '#D6D3D1', '#78350F', '#E2E8F0', '#475569'],
  },
  bear: {
    label: 'Bear',
    role: 'Wild',
    defaultColor: '#78350F',
    swatches: ['#78350F', '#451A03', '#0F172A', '#F8FAFC', '#92400E'],
  },
  deer: {
    label: 'Deer',
    role: 'Forest',
    defaultColor: '#C2410C',
    swatches: ['#C2410C', '#D97706', '#B45309', '#92400E', '#F59E0B'],
  },
  crocodile: {
    label: 'Crocodile',
    role: 'River',
    defaultColor: '#15803D',
    swatches: ['#15803D', '#166534', '#4D7C0F', '#0F766E', '#22C55E'],
  },
  snake: {
    label: 'Snake',
    role: 'Jungle',
    defaultColor: '#16A34A',
    swatches: ['#16A34A', '#65A30D', '#EAB308', '#0D9488', '#DC2626'],
  },
  peacock: {
    label: 'Peacock',
    role: 'Bird',
    defaultColor: '#0284C7',
    swatches: ['#0284C7', '#0D9488', '#16A34A', '#4F46E5', '#FACC15'],
  },
  duck: {
    label: 'Duck / Swan',
    role: 'River',
    defaultColor: '#F8FAFC',
    swatches: ['#F8FAFC', '#FACC15', '#16A34A', '#D97706', '#94A3B8'],
  },
  parrot: {
    label: 'Eagle / Parrot',
    role: 'Sky',
    defaultColor: '#16A34A',
    swatches: ['#16A34A', '#EF4444', '#0284C7', '#92400E', '#FACC15'],
  },
  bird: {
    label: 'Crow / Bird',
    role: 'Sky',
    defaultColor: '#1E293B',
    swatches: ['#1E293B', '#38BDF8', '#EF4444', '#FACC15', '#22C55E'],
  },
  fish: {
    label: 'Fish',
    role: 'Water',
    defaultColor: '#F97316',
    swatches: ['#F97316', '#38BDF8', '#FACC15', '#EF4444', '#EC4899'],
  },
  customSprite: {
    label: 'Custom Photo',
    role: 'Upload',
    defaultColor: '#38BDF8',
    swatches: ['#38BDF8', '#F59E0B', '#EC4899', '#10B981', '#FFFFFF'],
  },
};

export const PROP_2D_META: Record<
  Prop2DKind,
  { label: string; defaultColor: string }
> = {
  table: { label: 'Table', defaultColor: '#B45309' },
  diningTable: { label: 'Dining Table', defaultColor: '#92400E' },
  chair: { label: 'Chair', defaultColor: '#92400E' },
  sofa: { label: 'Sofa', defaultColor: '#0F766E' },
  bed: { label: 'Bed', defaultColor: '#3B82F6' },
  tv: { label: 'TV', defaultColor: '#1E293B' },
  car: { label: 'Car', defaultColor: '#EF4444' },
  bus: { label: 'Bus', defaultColor: '#F59E0B' },
  bicycle: { label: 'Bicycle', defaultColor: '#0EA5E9' },
  motorcycle: { label: 'Motorcycle', defaultColor: '#DC2626' },
  boat: { label: 'Boat', defaultColor: '#B45309' },
  villageHut: { label: 'Village Hut', defaultColor: '#D97706' },
  cityBuilding: { label: 'Building', defaultColor: '#64748B' },
  tree: { label: 'Tree', defaultColor: '#22C55E' },
  flower: { label: 'Flower', defaultColor: '#EC4899' },
  phone: { label: 'Phone', defaultColor: '#1E293B' },
  laptop: { label: 'Laptop', defaultColor: '#64748B' },
  schoolBoard: { label: 'School Board', defaultColor: '#15803D' },
  foodPlate: { label: 'Food Plate', defaultColor: '#F97316' },
  teaCup: { label: 'Tea Cup', defaultColor: '#38BDF8' },
  moneyBag: { label: 'Money Bag', defaultColor: '#EAB308' },
  giftBox: { label: 'Gift Box', defaultColor: '#EC4899' },
  football: { label: 'Football', defaultColor: '#F8FAFC' },
  umbrella: { label: 'Umbrella', defaultColor: '#EF4444' },
  fireCamp: { label: 'Fire Camp', defaultColor: '#F97316' },
  speechBubble: { label: 'Speech Bubble', defaultColor: '#FFFFFF' },
  customSprite: { label: 'Custom Prop', defaultColor: '#38BDF8' },
};

export const CHARACTER_ANIMATIONS_2D: Animation2DState[] = [
  'Idle',
  'Walk',
  'Run',
  'Talk (Lip-Sync)',
  'Sit',
  'Wave',
  'Fight / Punch',
  'Hug',
  'Clap',
  'Cry',
  'Laugh',
  'Dance',
  'Jump',
  'Swim',
  'Push',
  'Fall Down',
  'Eat',
  'Phone Call',
  'Sleep',
  'Drink',
  'Point',
  'Read Book',
  'Write',
  'Think',
  'Scared / Shiver',
  'Pray / Namaste',
  'Drive',
  'Exercise',
  'Fly',
  'Stop / Hand-Raise',
];

export const PROP_ANIMATIONS_2D: Animation2DState[] = [
  'Idle',
  'Walk',
  'Run',
  'Dance',
  'Jump',
  'Fly',
  'Drive',
];

export const EXPRESSIONS_2D: Expression2D[] = [
  'Happy',
  'Sad',
  'Angry',
  'Laughing',
  'Cry',
  'Surprised',
  'Scared',
  'Love Eyes',
];

export const HAND_ITEMS_META: Array<{
  id: BuiltinHandItemId;
  label: string;
  emoji: string;
}> = [
  { id: 'none', label: 'None', emoji: '🚫' },
  { id: 'phone', label: 'Phone', emoji: '📱' },
  { id: 'umbrella', label: 'Umbrella', emoji: '☂️' },
  { id: 'bag', label: 'Bag', emoji: '🎒' },
  { id: 'book', label: 'Book', emoji: '📖' },
  { id: 'teaCup', label: 'Tea Cup', emoji: '☕' },
  { id: 'stick', label: 'Stick', emoji: '🦯' },
  { id: 'flower', label: 'Flower', emoji: '🌹' },
  { id: 'mic', label: 'Mic', emoji: '🎤' },
  { id: 'money', label: 'Money', emoji: '💵' },
  { id: 'gift', label: 'Gift', emoji: '🎁' },
  { id: 'torch', label: 'Torch', emoji: '🔦' },
  { id: 'batSword', label: 'Bat/Sword', emoji: '🏏' },
];

export const CHARACTER_KINDS_LIST: Exclude<Character2DKind, 'customSprite'>[] = [
  'boy',
  'girl',
  'studentBoy',
  'studentGirl',
  'teacher',
  'teacherFemale',
  'businessman',
  'doctor',
  'nurse',
  'police',
  'farmer',
  'chef',
  'shopkeeper',
  'villagerMan',
  'villagerWoman',
  'kid',
  'baby',
  'grandfather',
  'grandmother',
  'superhero',
  'princess',
  'monster',
  'lion',
  'tiger',
  'dog',
  'cat',
  'cow',
  'horse',
  'elephant',
  'monkey',
  'rabbit',
  'goat',
  'bear',
  'deer',
  'crocodile',
  'snake',
  'peacock',
  'duck',
  'parrot',
  'bird',
  'fish',
];

export const PROP_KINDS_LIST: Exclude<Prop2DKind, 'customSprite'>[] = [
  'table',
  'diningTable',
  'chair',
  'sofa',
  'bed',
  'tv',
  'car',
  'bus',
  'bicycle',
  'motorcycle',
  'boat',
  'villageHut',
  'cityBuilding',
  'tree',
  'flower',
  'phone',
  'laptop',
  'schoolBoard',
  'foodPlate',
  'teaCup',
  'moneyBag',
  'giftBox',
  'football',
  'umbrella',
  'fireCamp',
  'speechBubble',
];

export const EFFECTS_2D_META: Array<{
  id: Effect2DId;
  label: string;
  emoji: string;
}> = [
  { id: 'day', label: 'Day Sunbeams', emoji: '☀️' },
  { id: 'night', label: 'Starry Night', emoji: '🌙' },
  { id: 'rain', label: 'Rain', emoji: '🌧️' },
  { id: 'snow', label: 'Snow', emoji: '❄️' },
  { id: 'smoke', label: 'Smoke / Fog', emoji: '🌫️' },
  { id: 'wind', label: 'Wind & Leaves', emoji: '💨' },
  { id: 'ice', label: 'Ice / Frost', emoji: '🧊' },
  { id: 'love', label: 'Love Hearts', emoji: '❤️' },
  { id: 'balloons', label: 'Balloons', emoji: '🎈' },
  { id: 'lightning', label: 'Lightning', emoji: '⚡' },
  { id: 'fire', label: 'Fire / Sparks', emoji: '🔥' },
  { id: 'confetti', label: 'Confetti', emoji: '🎉' },
  { id: 'sparkles', label: 'Magic Sparkles', emoji: '✨' },
];
