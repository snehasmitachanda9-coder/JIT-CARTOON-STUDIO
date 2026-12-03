import {
  Animation2DState,
  BACKGROUND_META,
  BackgroundId,
  CHARACTER_2D_META,
  CHARACTER_ANIMATIONS_2D,
  CHARACTER_KINDS_LIST,
  Character2DKind,
  EFFECTS_2D_META,
  Effect2DId,
  EXPRESSIONS_2D,
  Expression2D,
  PROP_2D_META,
  PROP_KINDS_LIST,
  Prop2DKind,
  Scene2D,
  SceneActor2D,
} from '../types/studio2d';

const VALID_BGS = new Set<string>(Object.keys(BACKGROUND_META));
const VALID_CHARS = new Set<string>(CHARACTER_KINDS_LIST);
const VALID_PROPS = new Set<string>(PROP_KINDS_LIST);
const VALID_ACTIVITIES = new Set<string>(CHARACTER_ANIMATIONS_2D);
const VALID_EXPRESSIONS = new Set<string>(EXPRESSIONS_2D);
const VALID_EFFECTS = new Set<string>(EFFECTS_2D_META.map((e) => e.id));

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function uid(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

export interface DirectSceneRequest {
  prompt: string;
  selectedCharacterIds: string[];
  variationSeed: number;
  targetDuration?: number;
  previousSummary?: string;
}

export function summarizeSceneForRebuild(scene: Scene2D): string {
  const actorNotes = scene.actors
    .filter((a) => a.kind !== 'customSprite')
    .map(
      (a) =>
        `${a.name}(${a.kind})@${a.x.toFixed(2)}:${a.activity}:${a.expression}:"${a.dialogue.slice(0, 48)}"`
    )
    .join('; ');
  return `Title=${scene.title}; Bg=${scene.backgroundId}; Actors=[${actorNotes}]`;
}

export async function requestAiDirectedScene(
  req: DirectSceneRequest
): Promise<Record<string, unknown>> {
  const res = await fetch('/api/ai/direct-scene', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      prompt: req.prompt,
      selectedCharacterIds: req.selectedCharacterIds,
      variationSeed: req.variationSeed,
      targetDuration: req.targetDuration,
      previousSummary: req.previousSummary,
    }),
  });

  const data = (await res.json().catch(() => ({}))) as {
    scene?: Record<string, unknown>;
    error?: string;
  };

  if (!res.ok || !data.scene) {
    throw new Error(data.error || `AI Director error (${res.status})`);
  }
  return data.scene;
}

export function buildScene2DFromAiResult(
  raw: Record<string, unknown>,
  options: {
    promptText: string;
    selectedCharacterIds: string[];
    variationCount: number;
    existingScene?: Scene2D | null;
  }
): Scene2D {
  const existing = options.existingScene ?? null;

  const rawBg = typeof raw.backgroundId === 'string' ? raw.backgroundId : '';
  const backgroundId: BackgroundId = VALID_BGS.has(rawBg)
    ? (rawBg as BackgroundId)
    : existing?.backgroundId || 'village';

  // When replacing an existing scene in place, preserve its exact timeline duration!
  const rawDur =
    typeof raw.duration === 'number' && Number.isFinite(raw.duration)
      ? clamp(Math.round(raw.duration), 4, 20)
      : 6;
  const duration = existing ? existing.duration : rawDur;

  const title =
    typeof raw.title === 'string' && raw.title.trim()
      ? raw.title.trim().slice(0, 32)
      : existing?.title || 'AI Cartoon Scene';

  const effects: Effect2DId[] = Array.isArray(raw.effects)
    ? raw.effects.filter((e): e is Effect2DId => VALID_EFFECTS.has(String(e)))
    : [];

  const effectIntensity =
    typeof raw.effectIntensity === 'number' && Number.isFinite(raw.effectIntensity)
      ? clamp(raw.effectIntensity, 0.35, 1.45)
      : 0.85;

  const groundY = BACKGROUND_META[backgroundId]?.groundY ?? 0.84;

  const rawActors = Array.isArray(raw.actors) ? raw.actors : [];
  const generatedActors: SceneActor2D[] = rawActors
    .slice(0, 6)
    .map((item, idx) => {
      const a = (item || {}) as Record<string, unknown>;
      const isProp = a.actorType === 'prop' && VALID_PROPS.has(String(a.kind));
      const actorType: 'character' | 'prop' = isProp ? 'prop' : 'character';

      let kind: Character2DKind | Prop2DKind;
      if (isProp) {
        kind = String(a.kind) as Prop2DKind;
      } else {
        const cand = String(a.kind || '');
        if (VALID_CHARS.has(cand)) {
          kind = cand as Character2DKind;
        } else if (
          options.selectedCharacterIds[idx] &&
          VALID_CHARS.has(options.selectedCharacterIds[idx])
        ) {
          kind = options.selectedCharacterIds[idx] as Character2DKind;
        } else {
          kind = idx % 2 === 0 ? 'boy' : 'girl';
        }
      }

      const defaultColor =
        actorType === 'character'
          ? CHARACTER_2D_META[kind as Character2DKind].defaultColor
          : PROP_2D_META[kind as Prop2DKind].defaultColor;
      const fallbackLabel =
        actorType === 'character'
          ? CHARACTER_2D_META[kind as Character2DKind].label
          : PROP_2D_META[kind as Prop2DKind].label;

      const x =
        typeof a.x === 'number' && Number.isFinite(a.x)
          ? clamp(Number(a.x.toFixed(3)), 0.1, 0.9)
          : clamp(0.24 + idx * 0.22, 0.15, 0.85);
      const y =
        typeof a.y === 'number' && Number.isFinite(a.y)
          ? clamp(Number(a.y.toFixed(3)), 0.25, 0.93)
          : groundY;
      const scale =
        typeof a.scale === 'number' && Number.isFinite(a.scale)
          ? clamp(Number(a.scale.toFixed(2)), 0.65, 1.45)
          : 1;

      const activity: Animation2DState = VALID_ACTIVITIES.has(String(a.activity))
        ? (String(a.activity) as Animation2DState)
        : 'Idle';
      const expression: Expression2D = VALID_EXPRESSIONS.has(String(a.expression))
        ? (String(a.expression) as Expression2D)
        : 'Happy';

      const startTime =
        typeof a.startTime === 'number' && Number.isFinite(a.startTime)
          ? clamp(Number(a.startTime.toFixed(1)), 0, Math.max(0, duration - 0.8))
          : 0;
      const endTime =
        typeof a.endTime === 'number' && Number.isFinite(a.endTime)
          ? clamp(Number(a.endTime.toFixed(1)), startTime + 0.6, duration)
          : duration;

      const hasMotionPath = Boolean(
        a.hasMotionPath &&
          typeof a.moveToX === 'number' &&
          Number.isFinite(a.moveToX)
      );
      const moveToX = hasMotionPath
        ? clamp(Number((a.moveToX as number).toFixed(3)), 0.1, 0.9)
        : undefined;
      const moveToY = hasMotionPath
        ? typeof a.moveToY === 'number' && Number.isFinite(a.moveToY)
          ? clamp(Number(a.moveToY.toFixed(3)), 0.25, 0.93)
          : y
        : undefined;

      return {
        id: uid('actor2d'),
        actorType,
        kind,
        name:
          typeof a.name === 'string' && a.name.trim()
            ? a.name.trim().slice(0, 26)
            : fallbackLabel,
        x,
        y,
        scale,
        flipX: Boolean(a.flipX),
        expression,
        activity,
        speed: 1,
        hasMotionPath,
        moveToX,
        moveToY,
        dialogue:
          typeof a.dialogue === 'string' ? a.dialogue.trim().slice(0, 140) : '',
        accentColor: defaultColor,
        audio: null,
        startTime,
        endTime,
      };
    });

  // Preserve any custom-uploaded user sprites on the scene when rebuilding in place
  const preservedCustomSprites = existing
    ? existing.actors.filter((a) => a.kind === 'customSprite')
    : [];

  return {
    id: existing ? existing.id : uid('sc'),
    title,
    backgroundId,
    customBackground: existing?.customBackground ?? null,
    duration,
    actors: [...generatedActors, ...preservedCustomSprites],
    audio: existing?.audio ?? null,
    bgm: existing?.bgm ?? null,
    bgmVolume: existing?.bgmVolume ?? 0.35,
    effects,
    effectIntensity,
    aiPromptText: options.promptText.trim(),
    selectedCharacterIds: [...options.selectedCharacterIds],
    aiVariationCount: options.variationCount,
  };
}
