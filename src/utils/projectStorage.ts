import {
  AspectRatioMode,
  BackgroundId,
  BACKGROUND_META,
  CHARACTER_2D_META,
  Character2DKind,
  Effect2DId,
  EFFECTS_2D_META,
  PROP_2D_META,
  Prop2DKind,
  SavedProjectRecord2D,
  Scene2D,
  SceneActor2D,
} from '../types/studio2d';
import {
  auth,
  collection,
  db,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  handleFirestoreError,
  limit,
  OperationType,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from '../firebase';

export const SAVED_PROJECTS_2D_KEY = 'jit_2d_saved_projects_v1';
export const AUTO_DRAFT_2D_KEY = 'jit_2d_auto_draft_v1';
export const ACTIVE_PROJECT_ID_KEY = 'jit_2d_active_project_id_v1';

const MAX_SAVED_PROJECTS = 24;

function isEphemeralBlobUrl(url?: string | null): boolean {
  return typeof url === 'string' && url.startsWith('blob:');
}

function isOversizedDataUrl(url?: string | null, maxBytes = 420_000): boolean {
  return typeof url === 'string' && url.startsWith('data:') && url.length > maxBytes;
}

function stripUndefinedDeep<T>(val: T): T {
  if (Array.isArray(val)) {
    return val.map((item) => stripUndefinedDeep(item)) as unknown as T;
  }
  if (val && typeof val === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
      if (v !== undefined) {
        out[k] = stripUndefinedDeep(v);
      }
    }
    return out as T;
  }
  return val;
}

export function sanitizeScenes2DForStorage(
  scenes: Scene2D[],
  stripHeavyMedia = false
): Scene2D[] {
  return scenes.map((sc) => {
    let cleanCustomBg = sc.customBackground ?? null;
    if (cleanCustomBg) {
      if (
        isEphemeralBlobUrl(cleanCustomBg.url) ||
        (stripHeavyMedia && isOversizedDataUrl(cleanCustomBg.url, 180_000))
      ) {
        cleanCustomBg = null;
      }
    }

    const cleanAudio = (track: Scene2D['audio']) =>
      track &&
      !isEphemeralBlobUrl(track.url) &&
      !(stripHeavyMedia && isOversizedDataUrl(track.url, 120_000))
        ? track
        : null;

    const cleanActors = (sc.actors || []).map((actor) => {
      let cleanHandItem = actor.handItem ?? null;
      if (cleanHandItem?.customImageUrl) {
        if (
          isEphemeralBlobUrl(cleanHandItem.customImageUrl) ||
          (stripHeavyMedia && isOversizedDataUrl(cleanHandItem.customImageUrl, 160_000))
        ) {
          cleanHandItem = null;
        }
      }
      return {
        ...actor,
        customImageUrl:
          actor.customImageUrl &&
          !isEphemeralBlobUrl(actor.customImageUrl) &&
          !(stripHeavyMedia && isOversizedDataUrl(actor.customImageUrl, 180_000))
            ? actor.customImageUrl
            : undefined,
        handItem: cleanHandItem,
        audio: cleanAudio(actor.audio),
      };
    });

    const cleanDialogueTurns = Array.isArray(sc.dialogueTurns)
      ? sc.dialogueTurns.map((t) => ({
          ...t,
          audioUrl:
            t.audioUrl &&
            !isEphemeralBlobUrl(t.audioUrl) &&
            !(stripHeavyMedia && isOversizedDataUrl(t.audioUrl, 80_000))
              ? t.audioUrl
              : null,
        }))
      : undefined;

    return {
      ...sc,
      customBackground: cleanCustomBg,
      audio: cleanAudio(sc.audio),
      bgm: cleanAudio(sc.bgm),
      actors: cleanActors,
      dialogueTurns: cleanDialogueTurns,
    };
  });
}

export function clearLocalStudioCache2D(): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.removeItem(SAVED_PROJECTS_2D_KEY);
    window.localStorage.removeItem(AUTO_DRAFT_2D_KEY);
    window.localStorage.removeItem(ACTIVE_PROJECT_ID_KEY);
  } catch {
    // ignore storage errors
  }
}

export function normalizeProjectRecord2D(raw: unknown): SavedProjectRecord2D | null {
  try {
    if (!raw || typeof raw !== 'object') return null;
    const obj = raw as Record<string, unknown>;
    if (!Array.isArray(obj.scenes) || obj.scenes.length === 0) return null;

    const validBgs = Object.keys(BACKGROUND_META) as BackgroundId[];
    const validCharKinds = new Set<string>([
      ...Object.keys(CHARACTER_2D_META),
      'customSprite',
    ]);
    const validPropKinds = new Set<string>([
      ...Object.keys(PROP_2D_META),
      'customSprite',
    ]);
    const validEffects = new Set<string>(EFFECTS_2D_META.map((e) => e.id));
    const ratio: AspectRatioMode =
      obj.aspectRatio === '9:16' || obj.aspectRatio === '1:1'
        ? obj.aspectRatio
        : '16:9';

    const normalizedScenes: Scene2D[] = obj.scenes.map((rawSc, idx) => {
      const s = (
        rawSc && typeof rawSc === 'object' ? rawSc : {}
      ) as Partial<Scene2D>;
      const bgId: BackgroundId =
        s.backgroundId && validBgs.includes(s.backgroundId)
          ? s.backgroundId
          : 'village';
      const dur =
        typeof s.duration === 'number' && Number.isFinite(s.duration)
          ? Math.max(1, Math.min(180, s.duration))
          : 6;

      const actors: SceneActor2D[] = Array.isArray(s.actors)
        ? s.actors
            .filter((rawActor) => Boolean(rawActor && typeof rawActor === 'object'))
            .map((rawActor, aIdx) => {
              const a = rawActor as Partial<SceneActor2D> & {
                actionCues?: Array<Record<string, unknown>>;
              };
              const actorType: 'character' | 'prop' =
                a.actorType === 'prop' ? 'prop' : 'character';
              const rawKindStr = typeof a.kind === 'string' ? a.kind : '';
              const safeKind: Character2DKind | Prop2DKind =
                actorType === 'prop'
                  ? validPropKinds.has(rawKindStr)
                    ? (rawKindStr as Prop2DKind)
                    : 'tree'
                  : validCharKinds.has(rawKindStr)
                    ? (rawKindStr as Character2DKind)
                    : 'boy';

              const ax = typeof a.x === 'number' && Number.isFinite(a.x) ? a.x : 0.5;
              const ay = typeof a.y === 'number' && Number.isFinite(a.y) ? a.y : 0.83;
              const rawSteps = Array.isArray(a.steps)
                ? a.steps
                : Array.isArray(a.actionCues)
                  ? a.actionCues
                  : null;

              const normalizedSteps = rawSteps
                ? rawSteps
                    .filter((st) => st && typeof st === 'object')
                    .map((st) => {
                      const stObj = st as unknown as Record<string, unknown>;
                      const fx =
                        typeof stObj.fromX === 'number'
                          ? stObj.fromX
                          : typeof stObj.x === 'number'
                            ? stObj.x
                            : ax;
                      const fy =
                        typeof stObj.fromY === 'number'
                          ? stObj.fromY
                          : typeof stObj.y === 'number'
                            ? stObj.y
                            : ay;
                      const tx =
                        typeof stObj.toX === 'number'
                          ? stObj.toX
                          : typeof stObj.moveToX === 'number'
                            ? stObj.moveToX
                            : fx;
                      const ty =
                        typeof stObj.toY === 'number'
                          ? stObj.toY
                          : typeof stObj.moveToY === 'number'
                            ? stObj.moveToY
                            : fy;
                      return {
                        startTime:
                          typeof stObj.startTime === 'number' ? stObj.startTime : 0,
                        endTime:
                          typeof stObj.endTime === 'number' ? stObj.endTime : dur,
                        fromX: fx,
                        fromY: fy,
                        toX: tx,
                        toY: ty,
                        flipX:
                          typeof stObj.flipX === 'boolean' ? stObj.flipX : undefined,
                        activity:
                          (stObj.activity as SceneActor2D['activity']) || 'Idle',
                        expression: stObj.expression as SceneActor2D['expression'],
                        handItem:
                          stObj.handItem !== undefined
                            ? (stObj.handItem as SceneActor2D['handItem'])
                            : undefined,
                        dialogue:
                          typeof stObj.dialogue === 'string'
                            ? stObj.dialogue
                            : undefined,
                      };
                    })
                : undefined;

              return {
                id:
                  typeof a.id === 'string' && a.id
                    ? a.id
                    : `actor-${Date.now()}-${aIdx}`,
                actorType,
                kind: safeKind,
                name:
                  typeof a.name === 'string' && a.name ? a.name : 'Character',
                customImageUrl:
                  typeof a.customImageUrl === 'string' && a.customImageUrl
                    ? a.customImageUrl
                    : undefined,
                appearance:
                  a.appearance && typeof a.appearance === 'object'
                    ? a.appearance
                    : undefined,
                x: ax,
                y: ay,
                scale:
                  typeof a.scale === 'number' && Number.isFinite(a.scale)
                    ? a.scale
                    : 1,
                flipX: Boolean(a.flipX),
                expression: a.expression || 'Happy',
                activity: a.activity || 'Idle',
            speed: typeof a.speed === 'number' && Number.isFinite(a.speed) ? a.speed : 1,
            hasMotionPath: Boolean(a.hasMotionPath),
            moveToX: typeof a.moveToX === 'number' ? a.moveToX : undefined,
            moveToY: typeof a.moveToY === 'number' ? a.moveToY : undefined,
            handItem:
              a.handItem && typeof a.handItem === 'object' && a.handItem.id !== 'none'
                ? {
                    id: a.handItem.id,
                    label: typeof a.handItem.label === 'string' ? a.handItem.label : 'Item',
                    customImageUrl:
                      typeof a.handItem.customImageUrl === 'string'
                        ? a.handItem.customImageUrl
                        : undefined,
                    scale:
                      typeof a.handItem.scale === 'number' &&
                      Number.isFinite(a.handItem.scale)
                        ? a.handItem.scale
                        : 1,
                    rotationDeg:
                      typeof a.handItem.rotationDeg === 'number' &&
                      Number.isFinite(a.handItem.rotationDeg)
                        ? a.handItem.rotationDeg
                        : 0,
                  }
                : null,
            dialogue: typeof a.dialogue === 'string' ? a.dialogue : '',
            speechTiming:
              a.speechTiming === 'whileAction' ||
              a.speechTiming === 'whileWalking' ||
              a.speechTiming === 'standingStill'
                ? a.speechTiming
                : undefined,
            textStyle:
              a.textStyle && typeof a.textStyle === 'object'
                ? {
                    fontStyle: a.textStyle.fontStyle || 'cartoonBold',
                    color:
                      typeof a.textStyle.color === 'string'
                        ? a.textStyle.color
                        : '#0F172A',
                    opacity:
                      typeof a.textStyle.opacity === 'number' &&
                      Number.isFinite(a.textStyle.opacity)
                        ? Math.max(0.1, Math.min(1, a.textStyle.opacity))
                        : 1,
                    fontSizeScale:
                      typeof a.textStyle.fontSizeScale === 'number' &&
                      Number.isFinite(a.textStyle.fontSizeScale)
                        ? Math.max(0.7, Math.min(2, a.textStyle.fontSizeScale))
                        : 1,
                    bubbleVariant: a.textStyle.bubbleVariant || 'speech',
                  }
                : undefined,
            bubbleText: typeof a.bubbleText === 'string' ? a.bubbleText : undefined,
            accentColor: typeof a.accentColor === 'string' ? a.accentColor : '#3B82F6',
            audio: a.audio ?? null,
            startTime:
              typeof a.startTime === 'number' && Number.isFinite(a.startTime)
                ? Math.max(0, Math.min(dur - 0.3, a.startTime))
                : 0,
            endTime:
              typeof a.endTime === 'number' && Number.isFinite(a.endTime)
                ? Math.max(0.4, Math.min(dur, a.endTime))
                : dur,
            steps: normalizedSteps,
          };
        })
      : [];

    const effects: Effect2DId[] | undefined = Array.isArray(s.effects)
      ? s.effects.filter((ef): ef is Effect2DId => validEffects.has(String(ef)))
      : undefined;

    return {
      id:
        typeof s.id === 'string' && s.id
          ? s.id
          : `scene2d-${Date.now()}-${idx}`,
      title: typeof s.title === 'string' && s.title ? s.title : `Scene ${idx + 1}`,
      backgroundId: bgId,
      customBackground: s.customBackground ?? null,
      backgroundTransform:
        s.backgroundTransform && typeof s.backgroundTransform === 'object'
          ? {
              scale:
                typeof s.backgroundTransform.scale === 'number' &&
                Number.isFinite(s.backgroundTransform.scale)
                  ? Math.max(0.25, Math.min(2.5, s.backgroundTransform.scale))
                  : 1,
              offsetX:
                typeof s.backgroundTransform.offsetX === 'number' &&
                Number.isFinite(s.backgroundTransform.offsetX)
                  ? Math.max(-0.7, Math.min(0.7, s.backgroundTransform.offsetX))
                  : 0,
              offsetY:
                typeof s.backgroundTransform.offsetY === 'number' &&
                Number.isFinite(s.backgroundTransform.offsetY)
                  ? Math.max(-0.7, Math.min(0.7, s.backgroundTransform.offsetY))
                  : 0,
              fitMode: s.backgroundTransform.fitMode || 'cover',
            }
          : undefined,
      camera:
        s.camera && typeof s.camera === 'object'
          ? {
              preset: s.camera.preset || 'wide',
              zoom:
                typeof s.camera.zoom === 'number' && Number.isFinite(s.camera.zoom)
                  ? Math.max(1, Math.min(2.2, s.camera.zoom))
                  : 1,
              focusX:
                typeof s.camera.focusX === 'number' && Number.isFinite(s.camera.focusX)
                  ? Math.max(0.1, Math.min(0.9, s.camera.focusX))
                  : 0.5,
              focusY:
                typeof s.camera.focusY === 'number' && Number.isFinite(s.camera.focusY)
                  ? Math.max(0.15, Math.min(0.85, s.camera.focusY))
                  : 0.65,
              autoFocusSpeaker: Boolean(s.camera.autoFocusSpeaker),
            }
          : undefined,
      cameraShots: Array.isArray(s.cameraShots)
        ? s.cameraShots.filter(
            (sh) =>
              sh &&
              typeof sh === 'object' &&
              typeof sh.startTime === 'number' &&
              typeof sh.endTime === 'number'
          )
        : undefined,
      duration: dur,
      actors,
      dialogueTurns: Array.isArray(s.dialogueTurns)
        ? s.dialogueTurns
            .filter((t) => t && typeof t === 'object' && typeof t.actorId === 'string')
            .map((t, tIdx) => ({
              id: typeof t.id === 'string' && t.id ? t.id : `turn-${Date.now()}-${tIdx}`,
              actorId: t.actorId,
              language:
                t.language === 'bn' || t.language === 'hi' || t.language === 'en'
                  ? t.language
                  : 'bn',
              persona:
                t.persona === 'male' ||
                t.persona === 'female' ||
                t.persona === 'child' ||
                t.persona === 'elder'
                  ? t.persona
                  : 'male',
              speed:
                typeof t.speed === 'number' && Number.isFinite(t.speed)
                  ? Math.max(0.7, Math.min(1.4, t.speed))
                  : 1,
              pitch:
                typeof t.pitch === 'number' && Number.isFinite(t.pitch)
                  ? Math.max(0.65, Math.min(1.45, t.pitch))
                  : 1,
              text: typeof t.text === 'string' ? t.text : '',
              showBubble: typeof t.showBubble === 'boolean' ? t.showBubble : true,
              closeUpZoom: Boolean(t.closeUpZoom),
              startTime:
                typeof t.startTime === 'number' && Number.isFinite(t.startTime)
                  ? Math.max(0, t.startTime)
                  : 0,
              endTime:
                typeof t.endTime === 'number' && Number.isFinite(t.endTime)
                  ? Math.max(0.4, t.endTime)
                  : 2.4,
              audioUrl: typeof t.audioUrl === 'string' ? t.audioUrl : null,
              audioSignature:
                typeof t.audioSignature === 'string' ? t.audioSignature : '',
            }))
        : undefined,
      audio: s.audio ?? null,
      bgm: s.bgm ?? null,
      bgmVolume: typeof s.bgmVolume === 'number' ? s.bgmVolume : 0.35,
      effects,
      effectIntensity:
        typeof s.effectIntensity === 'number' && Number.isFinite(s.effectIntensity)
          ? s.effectIntensity
          : undefined,
      aiPromptText:
        typeof s.aiPromptText === 'string' && s.aiPromptText.trim()
          ? s.aiPromptText
          : undefined,
      selectedCharacterIds: Array.isArray(s.selectedCharacterIds)
        ? s.selectedCharacterIds.filter((id): id is string => typeof id === 'string')
        : undefined,
      aiVariationCount:
        typeof s.aiVariationCount === 'number' && Number.isFinite(s.aiVariationCount)
          ? s.aiVariationCount
          : undefined,
    };
  });

  const rawUpdated =
    typeof obj.updatedAtMs === 'number' && Number.isFinite(obj.updatedAtMs)
      ? obj.updatedAtMs
      : typeof obj.updatedAt === 'number' && Number.isFinite(obj.updatedAt)
        ? obj.updatedAt
        : Date.now();

    return {
      id:
        typeof obj.id === 'string' && obj.id
          ? obj.id
          : `proj2d-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      projectName:
        typeof obj.projectName === 'string' && obj.projectName.trim()
          ? obj.projectName.trim().slice(0, 48)
          : 'My 2D Cartoon',
      aspectRatio: ratio,
      scenes: normalizedScenes,
      updatedAt: rawUpdated,
      thumbnailDataUrl:
        typeof obj.thumbnailDataUrl === 'string' ? obj.thumbnailDataUrl : undefined,
    };
  } catch {
    return null;
  }
}

export function getActiveProjectId2D(): string | null {
  try {
    if (typeof window === 'undefined') return null;
    const params = new URLSearchParams(window.location.search);
    const fromUrl = params.get('project');
    if (fromUrl && /^[a-zA-Z0-9_-]{3,128}$/.test(fromUrl)) {
      return fromUrl;
    }
    const stored = window.localStorage?.getItem(ACTIVE_PROJECT_ID_KEY);
    return stored && /^[a-zA-Z0-9_-]{3,128}$/.test(stored) ? stored : null;
  } catch {
    return null;
  }
}

export function setActiveProjectId2D(projectId: string): void {
  try {
    if (typeof window === 'undefined') return;
    window.localStorage?.setItem(ACTIVE_PROJECT_ID_KEY, projectId);
    const url = new URL(window.location.href);
    if (url.searchParams.get('project') !== projectId) {
      url.searchParams.set('project', projectId);
      window.history.replaceState(null, '', url.toString());
    }
  } catch {
    // ignore history/storage errors in restricted frames
  }
}

export function loadSavedProjects2D(): SavedProjectRecord2D[] {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return [];
    const raw = window.localStorage.getItem(SAVED_PROJECTS_2D_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map((item) => normalizeProjectRecord2D(item))
      .filter((item): item is SavedProjectRecord2D => Boolean(item))
      .sort((a, b) => b.updatedAt - a.updatedAt);
  } catch {
    return [];
  }
}

export function resolveInitialProject2D(): SavedProjectRecord2D | null {
  const savedList = loadSavedProjects2D();
  const draft = loadAutoDraft2D();
  const activeId = getActiveProjectId2D();

  if (activeId) {
    const savedHit = savedList.find((p) => p.id === activeId);
    if (savedHit && draft && draft.id === activeId && draft.updatedAt > savedHit.updatedAt) {
      return draft;
    }
    if (savedHit) return savedHit;
    if (draft && draft.id === activeId) return draft;
  }

  if (draft && savedList.length > 0) {
    const latestSaved = savedList[0];
    return draft.updatedAt >= latestSaved.updatedAt ? draft : latestSaved;
  }
  if (draft) return draft;
  if (savedList.length > 0) return savedList[0];
  return null;
}

export function saveProject2DToStorage(record: SavedProjectRecord2D): {
  saved: SavedProjectRecord2D[];
  quotaTrimmed: boolean;
} {
  const existing = loadSavedProjects2D();
  const cleanFull: SavedProjectRecord2D = {
    ...record,
    scenes: sanitizeScenes2DForStorage(record.scenes, false),
    updatedAt: record.updatedAt || Date.now(),
  };

  setActiveProjectId2D(cleanFull.id);

  const mergedFull = [
    cleanFull,
    ...existing.filter((p) => p.id !== cleanFull.id),
  ].slice(0, MAX_SAVED_PROJECTS);

  try {
    window.localStorage.setItem(SAVED_PROJECTS_2D_KEY, JSON.stringify(mergedFull));
    return { saved: mergedFull, quotaTrimmed: false };
  } catch {
    const cleanLight: SavedProjectRecord2D = {
      ...cleanFull,
      thumbnailDataUrl: undefined,
      scenes: sanitizeScenes2DForStorage(record.scenes, true),
    };
    const mergedLight = [
      cleanLight,
      ...existing
        .filter((p) => p.id !== cleanLight.id)
        .map((p) => ({
          ...p,
          thumbnailDataUrl: undefined,
          scenes: sanitizeScenes2DForStorage(p.scenes, true),
        })),
    ].slice(0, 12);

    try {
      window.localStorage.setItem(SAVED_PROJECTS_2D_KEY, JSON.stringify(mergedLight));
      return { saved: mergedLight, quotaTrimmed: true };
    } catch {
      return { saved: existing, quotaTrimmed: true };
    }
  }
}

export function deleteSavedProject2DFromStorage(id: string): SavedProjectRecord2D[] {
  const next = loadSavedProjects2D().filter((p) => p.id !== id);
  try {
    window.localStorage.setItem(SAVED_PROJECTS_2D_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
  return next;
}

export function loadAutoDraft2D(): SavedProjectRecord2D | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    const raw = window.localStorage.getItem(AUTO_DRAFT_2D_KEY);
    if (!raw) return null;
    return normalizeProjectRecord2D(JSON.parse(raw));
  } catch {
    return null;
  }
}

export function saveAutoDraft2D(record: SavedProjectRecord2D): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    setActiveProjectId2D(record.id);
    const clean: SavedProjectRecord2D = {
      ...record,
      thumbnailDataUrl: undefined,
      scenes: sanitizeScenes2DForStorage(record.scenes, true),
    };
    window.localStorage.setItem(AUTO_DRAFT_2D_KEY, JSON.stringify(clean));
  } catch {
    // ignore
  }
}

export async function saveProject2DToFirestore(
  record: SavedProjectRecord2D
): Promise<boolean> {
  if (!auth || !db) return false;
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return false;

  const safeId = record.id.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 128);
  const path = `projects/${safeId}`;
  const ref = doc(db, 'projects', safeId);

  const sanitizedScenes = stripUndefinedDeep(
    sanitizeScenes2DForStorage(record.scenes, true).slice(0, 40)
  );
  const safeThumb =
    typeof record.thumbnailDataUrl === 'string' &&
    record.thumbnailDataUrl.length <= 220_000
      ? record.thumbnailDataUrl
      : undefined;

  const updatedAtMs = record.updatedAt || Date.now();
  const safeName = (record.projectName || 'My 2D Cartoon').trim().slice(0, 64) || 'My 2D Cartoon';

  try {
    const existingSnap = await getDoc(ref);
    if (existingSnap.exists()) {
      const patch: Record<string, unknown> = {
        projectName: safeName,
        aspectRatio: record.aspectRatio,
        scenes: sanitizedScenes,
        updatedAtMs,
        updatedAt: serverTimestamp(),
      };
      if (safeThumb) {
        patch.thumbnailDataUrl = safeThumb;
      }
      await updateDoc(ref, patch);
    } else {
      const payload: Record<string, unknown> = {
        id: safeId,
        ownerId: user.uid,
        projectName: safeName,
        aspectRatio: record.aspectRatio,
        scenes: sanitizedScenes,
        updatedAtMs,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (safeThumb) {
        payload.thumbnailDataUrl = safeThumb;
      }
      await setDoc(ref, payload);
    }
    return true;
  } catch (err: unknown) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function loadProjects2DFromFirestore(): Promise<SavedProjectRecord2D[]> {
  if (!auth || !db) return [];
  const user = auth.currentUser;
  if (!user) return [];
  const path = 'projects';
  try {
    const q = query(
      collection(db, path),
      where('ownerId', '==', user.uid),
      limit(MAX_SAVED_PROJECTS)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => normalizeProjectRecord2D({ id: d.id, ...d.data() }))
      .filter((item): item is SavedProjectRecord2D => Boolean(item))
      .sort((a, b) => b.updatedAt - a.updatedAt);
  } catch (err: unknown) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function deleteProject2DFromFirestore(projectId: string): Promise<void> {
  if (!auth || !db) return;
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return;
  const safeId = projectId.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 128);
  const path = `projects/${safeId}`;
  try {
    await deleteDoc(doc(db, 'projects', safeId));
  } catch (err: unknown) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export function mergeProjectRecords(
  localList: SavedProjectRecord2D[],
  cloudList: SavedProjectRecord2D[]
): SavedProjectRecord2D[] {
  const byId = new Map<string, SavedProjectRecord2D>();
  for (const item of [...localList, ...cloudList]) {
    const prev = byId.get(item.id);
    if (!prev || item.updatedAt > prev.updatedAt) {
      byId.set(item.id, item);
    }
  }
  return Array.from(byId.values())
    .sort((a, b) => b.updatedAt - a.updatedAt)
    .slice(0, MAX_SAVED_PROJECTS);
}

export function downloadProject2DAsJson(record: SavedProjectRecord2D): void {
  const payload = {
    app: 'JIT 2D Cartoon Studio',
    formatVersion: 2,
    exportedAt: new Date().toISOString(),
    project: {
      ...record,
      scenes: sanitizeScenes2DForStorage(record.scenes, false),
    },
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], {
    type: 'application/json',
  });
  const slug =
    record.projectName
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'jit-2d-cartoon';
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${slug}.jit2d.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function parseImportedProject2DFile(rawText: string): SavedProjectRecord2D {
  const parsed = JSON.parse(rawText) as Record<string, unknown>;
  const candidate =
    parsed && typeof parsed.project === 'object' && parsed.project !== null
      ? parsed.project
      : parsed;
  const normalized = normalizeProjectRecord2D(candidate);
  if (!normalized) {
    throw new Error('Invalid JIT 2D project JSON file.');
  }
  return {
    ...normalized,
    id: `proj2d-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    updatedAt: Date.now(),
  };
}
