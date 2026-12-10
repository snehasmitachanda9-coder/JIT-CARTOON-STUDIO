import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pencil, RefreshCw, Sparkles, X } from 'lucide-react';
import {
  AspectRatioMode,
  BACKGROUND_META,
  BackgroundId,
  BackgroundTransform2D,
  CHARACTER_2D_META,
  Character2DKind,
  CustomBackground2D,
  DialogueTurn2D,
  ExportProgress,
  PROP_2D_META,
  Prop2DKind,
  SavedProjectRecord2D,
  Scene2D,
  SceneActor2D,
  SelectionTarget,
} from './types/studio2d';
import { computeActorRuntimeState } from './canvas2d/stageRenderer';
import {
  StageCanvas2D,
  StageCanvas2DHandle,
  WalkPathStep,
} from './components/StageCanvas2D';
import { TopHeader } from './components/TopHeader';
import { TimelineBar } from './components/TimelineBar';
import { BottomDock, DockTab } from './components/BottomDock';
import {
  NewProjectConfig2D,
  NewProjectModal,
} from './components/NewProjectModal';
import { SceneBackgroundModal } from './components/SceneBackgroundModal';
import { ExportModal } from './components/ExportModal';
import { StudioAudioManager } from './utils/audioManager';
import { preloadCustomSpriteImage } from './canvas2d/characters2d';
import {
  buildScene2DFromAiResult,
  requestAiDirectedScene,
  summarizeSceneForRebuild,
} from './utils/aiDirector';
import { AiCreatedCharacterResult } from './utils/aiCharacterMaker';
import {
  buildTurnAudioSignature,
  detectScriptLanguage,
  findActiveDialogueTurn,
  guessPersonaFromActor,
  recalculateDialogueTurnTimings,
  requestNeuralTtsWav,
} from './utils/dialogueScript';
import {
  clampSceneDuration,
  computeActorRequiredEndTime,
  computeWalkDurationSec,
  expandSceneDurationPreservingSteps,
  parsePromptDurationSeconds,
} from './utils/sceneDuration';
import {
  deleteProject2DFromFirestore,
  deleteSavedProject2DFromStorage,
  downloadProject2DAsJson,
  getActiveProjectId2D,
  loadAutoDraft2D,
  loadProjects2DFromFirestore,
  loadSavedProjects2D,
  mergeProjectRecords,
  parseImportedProject2DFile,
  resolveInitialProject2D,
  saveAutoDraft2D,
  saveProject2DToFirestore,
  saveProject2DToStorage,
  setActiveProjectId2D,
} from './utils/projectStorage';
import {
  auth,
  isFirebaseConfigured,
  signInWithGooglePopup,
  signOutFirebase,
  subscribeFirebaseAuth,
} from './firebase';

function uid(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

function makeActor(
  actorType: 'character' | 'prop',
  kind: Character2DKind | Prop2DKind,
  x: number,
  y: number,
  duration: number,
  overrides: Partial<SceneActor2D> = {}
): SceneActor2D {
  const defaultColor =
    actorType === 'character'
      ? CHARACTER_2D_META[kind as Character2DKind].defaultColor
      : PROP_2D_META[kind as Prop2DKind].defaultColor;
  const label =
    actorType === 'character'
      ? CHARACTER_2D_META[kind as Character2DKind].label
      : PROP_2D_META[kind as Prop2DKind].label;

  return {
    id: uid('actor2d'),
    actorType,
    kind,
    name: label,
    x,
    y,
    scale: 1,
    flipX: false,
    expression: 'Happy',
    activity: actorType === 'character' ? 'Idle' : 'Idle',
    speed: 1,
    hasMotionPath: false,
    dialogue: '',
    accentColor: defaultColor,
    audio: null,
    startTime: 0,
    endTime: duration,
    ...overrides,
  };
}

function buildTemplateScenes(config: NewProjectConfig2D): Scene2D[] {
  const bgOverride = config.customBackground ?? null;
  if (config.templateId === 'blank') {
    const bgId = config.blankBackgroundId || 'village';
    return [
      {
        id: uid('sc'),
        title: 'Scene 1',
        backgroundId: bgId,
        customBackground: bgOverride,
        duration: 6,
        actors: [],
      },
    ];
  }

  if (config.templateId === 'classroom') {
    const dur = 6;
    return [
      {
        id: uid('sc'),
        title: 'Classroom Intro',
        backgroundId: 'classroom',
        customBackground: bgOverride,
        duration: dur,
        actors: [
          makeActor('character', 'teacher', 0.28, 0.85, dur, {
            activity: 'Wave',
            dialogue: '',
            flipX: false,
          }),
          makeActor('character', 'boy', 0.56, 0.86, dur, {
            activity: 'Wave',
            expression: 'Happy',
            flipX: true,
          }),
          makeActor('character', 'girl', 0.76, 0.86, dur, {
            activity: 'Jump',
            expression: 'Laughing',
            flipX: true,
          }),
        ],
      },
    ];
  }

  if (config.templateId === 'office') {
    const dur = 6;
    return [
      {
        id: uid('sc'),
        title: 'Office Pitch',
        backgroundId: 'office',
        customBackground: bgOverride,
        duration: dur,
        actors: [
          makeActor('prop', 'table', 0.5, 0.85, dur, { scale: 0.95 }),
          makeActor('prop', 'laptop', 0.5, 0.71, dur, { scale: 0.55 }),
          makeActor('character', 'businessman', 0.28, 0.86, dur, {
            activity: 'Point',
            dialogue: '',
            flipX: false,
          }),
          makeActor('character', 'doctor', 0.74, 0.86, dur, {
            activity: 'Wave',
            expression: 'Happy',
            flipX: true,
          }),
        ],
      },
    ];
  }

  if (config.templateId === 'stage') {
    const dur = 6;
    return [
      {
        id: uid('sc'),
        title: 'Grand Stage',
        backgroundId: 'stage',
        customBackground: bgOverride,
        duration: dur,
        actors: [
          makeActor('character', 'superhero', 0.34, 0.84, dur, {
            activity: 'Dance',
            expression: 'Happy',
            dialogue: '',
            flipX: false,
          }),
          makeActor('character', 'princess', 0.66, 0.84, dur, {
            activity: 'Wave',
            expression: 'Laughing',
            flipX: true,
          }),
        ],
      },
    ];
  }

  // Default: Green Village Story (clean stage with zero hardcoded speech bubbles)
  const dur = 6;
  return [
    {
      id: uid('sc'),
      title: 'Village Walk',
      backgroundId: 'village',
      customBackground: bgOverride,
      duration: dur,
      actors: [
        makeActor('character', 'boy', 0.24, 0.84, dur, {
          activity: 'Walk',
          hasMotionPath: true,
          moveToX: 0.44,
          moveToY: 0.84,
          dialogue: '',
          speechTiming: 'standingStill',
          flipX: false,
          steps: [
            {
              startTime: 0,
              endTime: 2.6,
              fromX: 0.24,
              fromY: 0.84,
              toX: 0.44,
              toY: 0.84,
              flipX: false,
              activity: 'Walk',
              expression: 'Happy',
              dialogue: '',
            },
            {
              startTime: 2.6,
              endTime: dur,
              fromX: 0.44,
              fromY: 0.84,
              toX: 0.44,
              toY: 0.84,
              flipX: false,
              activity: 'Wave',
              expression: 'Happy',
              dialogue: '',
            },
          ],
        }),
        makeActor('character', 'girl', 0.68, 0.84, dur, {
          activity: 'Wave',
          expression: 'Happy',
          flipX: true,
        }),
        makeActor('character', 'dog', 0.84, 0.86, dur, {
          activity: 'Jump',
          expression: 'Happy',
          flipX: true,
        }),
      ],
    },
  ];
}

export function App() {
  const stageRef = useRef<StageCanvas2DHandle>(null);
  const audioManagerRef = useRef<StudioAudioManager | null>(null);
  if (!audioManagerRef.current) {
    audioManagerRef.current = new StudioAudioManager();
  }

  const bootRecord = useMemo<SavedProjectRecord2D>(() => {
    const restored = resolveInitialProject2D();
    if (restored && Array.isArray(restored.scenes) && restored.scenes.length > 0) {
      setActiveProjectId2D(restored.id);
      return restored;
    }
    const starterScenes = buildTemplateScenes({
      projectName: 'Village Morning',
      aspectRatio: '16:9',
      templateId: 'village',
      blankBackgroundId: 'village',
    });
    const freshId = uid('proj2d');
    setActiveProjectId2D(freshId);
    return {
      id: freshId,
      projectName: 'Village Morning',
      aspectRatio: '16:9',
      scenes: starterScenes,
      updatedAt: Date.now(),
    };
  }, []);

  const [projectId, setProjectId] = useState<string>(bootRecord.id);
  const [projectName, setProjectName] = useState<string>(bootRecord.projectName);
  const [aspectRatio, setAspectRatio] = useState<AspectRatioMode>(bootRecord.aspectRatio);
  const [scenes, setScenes] = useState<Scene2D[]>(bootRecord.scenes);
  const [activeSceneId, setActiveSceneId] = useState<string>(
    bootRecord.scenes[0]?.id || uid('sc')
  );
  const [selection, setSelection] = useState<SelectionTarget | null>(() =>
    bootRecord.scenes[0]?.actors?.[0]?.id
      ? { kind: 'actor', actorId: bootRecord.scenes[0].actors[0].id }
      : null
  );
  const selectedActorId = useMemo(() => {
    if (!selection) return null;
    if (
      selection.kind === 'actor' ||
      selection.kind === 'handItem' ||
      selection.kind === 'walkPath' ||
      selection.kind === 'speech'
    ) {
      return selection.actorId;
    }
    return null;
  }, [selection]);

  const appShellRef = useRef<HTMLDivElement>(null);
  const [appHeightPx, setAppHeightPx] = useState<number>(() =>
    typeof window !== 'undefined' ? window.innerHeight : 760
  );
  const [timelineHeightPx, setTimelineHeightPx] = useState<number>(172);
  const [drawerHeightPx, setDrawerHeightPx] = useState<number>(206);
  const [isDrawerCollapsed, setIsDrawerCollapsed] = useState<boolean>(false);
  const [isCanvasMaximized, setIsCanvasMaximized] = useState<boolean>(false);
  const hasUserDraggedLayoutRef = useRef<boolean>(false);

  const [activeTab, setActiveTab] = useState<DockTab>(null);
  const [walkPathStep, setWalkPathStep] = useState<WalkPathStep>(null);
  const [dragBgMode, setDragBgMode] = useState<boolean>(false);

  const handleSetActiveTab = useCallback((nextTab: DockTab) => {
    if (nextTab !== 'background') {
      setDragBgMode(false);
    }
    if (nextTab !== null) {
      setIsDrawerCollapsed(false);
      setIsCanvasMaximized(false);
    }
    setActiveTab(nextTab);
  }, []);

  // AI Director state
  const [aiTargetSceneId, setAiTargetSceneId] = useState<string | null>(null);
  const [aiPromptDraft, setAiPromptDraft] = useState<string>('');
  const [aiSelectedCharIds, setAiSelectedCharIds] = useState<string[]>([]);
  const [aiKeepBackground, setAiKeepBackground] = useState<boolean>(true);
  const [rebuildingSceneId, setRebuildingSceneId] = useState<string | null>(null);
  const [isAiGenerating, setIsAiGenerating] = useState<boolean>(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [dismissedPostAiBarSceneId, setDismissedPostAiBarSceneId] = useState<
    string | null
  >(null);

  const [savedProjects, setSavedProjects] = useState<SavedProjectRecord2D[]>(() =>
    loadSavedProjects2D()
  );
  const [autoDraft, setAutoDraft] = useState<SavedProjectRecord2D | null>(() =>
    loadAutoDraft2D()
  );
  const [showNewProjectModal, setShowNewProjectModal] = useState<boolean>(false);
  const [showAddSceneModal, setShowAddSceneModal] = useState<boolean>(false);

  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [storyElapsed, setStoryElapsed] = useState<number>(0);
  const [ttsSpeakingActorId, setTtsSpeakingActorId] = useState<string | null>(null);
  const [previewingTurnId, setPreviewingTurnId] = useState<string | null>(null);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const [noticeText, setNoticeText] = useState<string | null>(null);

  const [undoStack, setUndoStack] = useState<Scene2D[][]>([]);
  const [redoStack, setRedoStack] = useState<Scene2D[][]>([]);

  const [exportState, setExportState] = useState<ExportProgress>({
    active: false,
    progress: 0,
    statusText: '',
    downloadUrl: null,
    fileName: 'jit-2d-cartoon.mp4',
    errorMessage: null,
  });
  const exportCancelRef = useRef<(() => void) | null>(null);

  const pushNotice = useCallback((msg: string) => {
    setNoticeText(msg);
  }, []);

  useEffect(() => {
    if (!noticeText) return;
    const t = window.setTimeout(() => setNoticeText(null), 2600);
    return () => window.clearTimeout(t);
  }, [noticeText]);

  // Track viewport/app shell height cleanly so all 3 workspace sections never crush Preview Canvas
  useEffect(() => {
    const el = appShellRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const sync = () => {
      if (el.clientHeight > 0) setAppHeightPx(el.clientHeight);
    };
    sync();
    const ro = new ResizeObserver(sync);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const [cloudUser, setCloudUser] = useState<{
    uid: string;
    email: string | null;
    displayName: string | null;
    emailVerified: boolean;
  } | null>(null);
  const [isCloudSyncing, setIsCloudSyncing] = useState<boolean>(false);

  const persistProjectNow = useCallback(
    (record: SavedProjectRecord2D, pushToCloud = true) => {
      setActiveProjectId2D(record.id);
      saveAutoDraft2D(record);
      setAutoDraft(record);
      const { saved, quotaTrimmed } = saveProject2DToStorage(record);
      setSavedProjects(saved);
      if (pushToCloud && auth?.currentUser?.emailVerified) {
        void saveProject2DToFirestore(record).catch(() => {
          // Local copy already succeeded safely
        });
      }
      return { saved, quotaTrimmed };
    },
    []
  );

  // Sync saved projects with Firebase Firestore whenever signed-in Google user connects
  useEffect(() => {
    const unsub = subscribeFirebaseAuth((user) => {
      if (!user) {
        setCloudUser(null);
        return;
      }
      setCloudUser({
        uid: user.uid,
        email: user.email,
        displayName: user.displayName,
        emailVerified: user.emailVerified,
      });
      if (!user.emailVerified) return;

      setIsCloudSyncing(true);
      void loadProjects2DFromFirestore()
        .then((cloudList) => {
          const localList = loadSavedProjects2D();
          const merged = mergeProjectRecords(localList, cloudList);
          setSavedProjects(merged);

          const targetId = getActiveProjectId2D();
          const cloudMatch = targetId
            ? cloudList.find((c) => c.id === targetId)
            : cloudList[0];
          const localMatch = targetId
            ? localList.find((l) => l.id === targetId)
            : localList[0];

          if (cloudMatch && (!localMatch || cloudMatch.updatedAt > localMatch.updatedAt)) {
            setProjectId(cloudMatch.id);
            setProjectName(cloudMatch.projectName);
            setAspectRatio(cloudMatch.aspectRatio);
            setScenes(cloudMatch.scenes);
            if (cloudMatch.scenes[0]) {
              setActiveSceneId(cloudMatch.scenes[0].id);
            }
            setActiveProjectId2D(cloudMatch.id);
          }
        })
        .catch(() => {
          // Stay cleanly on local persistence if offline
        })
        .finally(() => {
          setIsCloudSyncing(false);
        });
    });
    return () => unsub();
  }, []);

  const handleSignInCloud = useCallback(async () => {
    if (!isFirebaseConfigured) {
      pushNotice('Local storage save is active — Cloud Sync is not configured.');
      return;
    }
    try {
      setIsCloudSyncing(true);
      await signInWithGooglePopup();
      pushNotice('Signed in — Cloud Sync active!');
    } catch {
      pushNotice('Cloud Sign-In cancelled');
    } finally {
      setIsCloudSyncing(false);
    }
  }, [pushNotice]);

  const handleSignOutCloud = useCallback(async () => {
    try {
      await signOutFirebase();
      pushNotice('Signed out of Cloud Sync');
    } catch {
      // ignore
    }
  }, [pushNotice]);

  // Clean up audio manager on unmount
  useEffect(() => {
    return () => {
      audioManagerRef.current?.dispose();
    };
  }, []);

  // Auto-save silent draft every few changes
  useEffect(() => {
    const timer = window.setTimeout(() => {
      const record: SavedProjectRecord2D = {
        id: projectId,
        projectName,
        aspectRatio,
        scenes,
        updatedAt: Date.now(),
      };
      saveAutoDraft2D(record);
      setAutoDraft(record);
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [projectId, projectName, aspectRatio, scenes]);

  // Track browser fullscreen state + auto-enter fullscreen on first tap
  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);

    let prompted = false;
    const requestInitialFullscreen = () => {
      if (prompted) return;
      prompted = true;
      if (!document.fullscreenElement && document.documentElement.requestFullscreen) {
        void document.documentElement
          .requestFullscreen()
          .then(() => {
            try {
              const ori = screen.orientation as unknown as {
                lock?: (mode: string) => Promise<void>;
              };
              void ori?.lock?.('landscape').catch(() => {});
            } catch {
              // ignore orientation lock failure on unsupported browsers
            }
          })
          .catch(() => {});
      }
      window.removeEventListener('pointerdown', requestInitialFullscreen);
    };
    window.addEventListener('pointerdown', requestInitialFullscreen, {
      passive: true,
    });

    return () => {
      document.removeEventListener('fullscreenchange', onFsChange);
      window.removeEventListener('pointerdown', requestInitialFullscreen);
    };
  }, []);

  const handleToggleFullscreen = useCallback(() => {
    if (document.fullscreenElement) {
      void document.exitFullscreen?.().catch(() => {});
    } else if (document.documentElement.requestFullscreen) {
      void document.documentElement.requestFullscreen().catch(() => {});
    }
  }, []);

  // Total timeline duration & active scene/local time resolution
  const totalDuration = useMemo(
    () => scenes.reduce((acc, s) => acc + Math.max(1, s.duration), 0),
    [scenes]
  );

  const sceneTimeMap = useMemo(() => {
    let acc = 0;
    return scenes.map((sc) => {
      const start = acc;
      const dur = Math.max(1, sc.duration);
      acc += dur;
      return { id: sc.id, start, end: acc, scene: sc };
    });
  }, [scenes]);

  const activeScene = useMemo(
    () => scenes.find((s) => s.id === activeSceneId) || scenes[0],
    [scenes, activeSceneId]
  );

  const activeSceneRange = useMemo(
    () => sceneTimeMap.find((m) => m.id === activeScene.id) || sceneTimeMap[0],
    [sceneTimeMap, activeScene.id]
  );

  const localTime = useMemo(() => {
    const raw = storyElapsed - (activeSceneRange?.start ?? 0);
    return Math.max(0, Math.min(activeScene.duration, raw));
  }, [storyElapsed, activeSceneRange, activeScene.duration]);

  const selectedActor = useMemo(
    () => activeScene.actors.find((a) => a.id === selectedActorId) || null,
    [activeScene.actors, selectedActorId]
  );

  // Undoable scene mutator
  const commitScenes = useCallback(
    (updater: (prev: Scene2D[]) => Scene2D[], skipHistory = false) => {
      setScenes((prev) => {
        const next = updater(prev);
        if (!skipHistory) {
          setUndoStack((u) => [...u.slice(-24), prev]);
          setRedoStack([]);
        }
        return next;
      });
    },
    []
  );

  const handleUndo = useCallback(() => {
    setUndoStack((u) => {
      if (u.length === 0) return u;
      const last = u[u.length - 1];
      setRedoStack((r) => [...r, scenes]);
      setScenes(last);
      pushNotice('Undid last change');
      return u.slice(0, -1);
    });
  }, [scenes, pushNotice]);

  const handleRedo = useCallback(() => {
    setRedoStack((r) => {
      if (r.length === 0) return r;
      const next = r[r.length - 1];
      setUndoStack((u) => [...u, scenes]);
      setScenes(next);
      pushNotice('Redid change');
      return r.slice(0, -1);
    });
  }, [scenes, pushNotice]);

  // Trigger audio + TTS cues accurately during Playback
  const cuedRef = useRef<Set<string>>(new Set());

  const stopPlayback = useCallback(() => {
    setIsPlaying(false);
    setStoryElapsed(0);
    setTtsSpeakingActorId(null);
    cuedRef.current.clear();
    audioManagerRef.current?.stop();
    if (scenes[0]) {
      setActiveSceneId(scenes[0].id);
    }
  }, [scenes]);

  const togglePlayStory = useCallback(() => {
    if (isPlaying) {
      setIsPlaying(false);
      setTtsSpeakingActorId(null);
      audioManagerRef.current?.stop();
      return;
    }
    setWalkPathStep(null);
    cuedRef.current.clear();
    if (storyElapsed >= totalDuration - 0.05) {
      setStoryElapsed(0);
      if (scenes[0]) setActiveSceneId(scenes[0].id);
    }
    setIsPlaying(true);
  }, [isPlaying, storyElapsed, totalDuration, scenes]);

  // Playback rAF loop (deterministic: never mutates actor transforms!)
  useEffect(() => {
    if (!isPlaying) return;
    let rafId = 0;
    let prevTs = performance.now();
    let elapsedLocal = storyElapsed >= totalDuration - 0.05 ? 0 : storyElapsed;

    const tick = (now: number) => {
      const dt = Math.min(0.1, (now - prevTs) / 1000);
      prevTs = now;
      elapsedLocal += dt;

      if (elapsedLocal >= totalDuration) {
        setStoryElapsed(totalDuration);
        setIsPlaying(false);
        setTtsSpeakingActorId(null);
        cuedRef.current.clear();
        audioManagerRef.current?.stop();
        return;
      }

      setStoryElapsed(elapsedLocal);

      // Find active scene & cue audio cleanly
      const seg =
        sceneTimeMap.find(
          (m) => elapsedLocal >= m.start && elapsedLocal < m.end
        ) || sceneTimeMap[sceneTimeMap.length - 1];

      if (seg) {
        setActiveSceneId((curr) => (curr === seg.id ? curr : seg.id));
        const scLocalT = elapsedLocal - seg.start;

        // Scene audio / BGM cue once per scene play
        const scKey = `sc-audio:${seg.id}`;
        if (!cuedRef.current.has(scKey)) {
          cuedRef.current.add(scKey);
          if (seg.scene.bgm?.url) {
            audioManagerRef.current?.playSceneBgm(
              seg.scene.bgm.url,
              seg.scene.bgmVolume ?? 0.35,
              scLocalT
            );
          } else {
            audioManagerRef.current?.stopBgm();
          }
          if (seg.scene.audio?.url) {
            audioManagerRef.current?.playSceneAudio(seg.scene.audio.url, scLocalT);
          }
        }

        const turns = seg.scene.dialogueTurns || [];
        if (turns.length > 0) {
          const activeTurn = findActiveDialogueTurn(turns, scLocalT);
          if (activeTurn && activeTurn.text.trim()) {
            const turnKey = `turn:${seg.id}:${activeTurn.id}`;
            if (!cuedRef.current.has(turnKey)) {
              cuedRef.current.add(turnKey);
              void audioManagerRef.current?.speakDialogueTurn(activeTurn, {
                startOffsetSec: Math.max(0, scLocalT - activeTurn.startTime),
                onStart: () => setTtsSpeakingActorId(activeTurn.actorId),
                onEnd: () =>
                  setTtsSpeakingActorId((curr) =>
                    curr === activeTurn.actorId ? null : curr
                  ),
                onAudioCached: (audioUrl) => {
                  const sig = buildTurnAudioSignature(activeTurn);
                  setScenes((prev) =>
                    prev.map((sc) =>
                      sc.id === seg.id
                        ? {
                            ...sc,
                            dialogueTurns: (sc.dialogueTurns || []).map((t) =>
                              t.id === activeTurn.id
                                ? { ...t, audioUrl, audioSignature: sig }
                                : t
                            ),
                          }
                        : sc
                    )
                  );
                },
              });
            }
          }
        } else {
          // Actor voiceover or step-level TTS cue inside clip & step windows (respects speechTiming)
          for (const actor of seg.scene.actors) {
            if (scLocalT >= actor.startTime && scLocalT <= actor.endTime) {
              const rt = computeActorRuntimeState(
                actor,
                scLocalT,
                seg.scene.duration
              );
              // Strict Lip-Sync lock: only trigger speech TTS/mouth animation when explicitly Talk (Lip-Sync)
              if (!rt.shouldShowDialogue || rt.activity !== 'Talk (Lip-Sync)') continue;

              if (actor.audio?.url) {
                const actKey = `actor-voice:${seg.id}:${actor.id}`;
                if (!cuedRef.current.has(actKey)) {
                  cuedRef.current.add(actKey);
                  audioManagerRef.current?.playSceneAudio(
                    actor.audio.url,
                    Math.max(0, scLocalT - actor.startTime)
                  );
                }
              } else if (actor.steps && actor.steps.length > 0) {
                const sIdx = actor.steps.findIndex(
                  (st) => scLocalT >= st.startTime && scLocalT <= st.endTime
                );
                const activeStep = sIdx >= 0 ? actor.steps[sIdx] : null;
                const line = (activeStep?.dialogue || '').trim();
                if (activeStep && line) {
                  const stepKey = `actor-step:${seg.id}:${actor.id}:${sIdx}`;
                  if (!cuedRef.current.has(stepKey)) {
                    cuedRef.current.add(stepKey);
                    audioManagerRef.current?.speakDialogueTTS(
                      line,
                      () => setTtsSpeakingActorId(actor.id),
                      () =>
                        setTtsSpeakingActorId((curr) =>
                          curr === actor.id ? null : curr
                        ),
                      {
                        language: detectScriptLanguage(line, 'en'),
                        persona: guessPersonaFromActor(actor),
                      }
                    );
                  }
                }
              } else if (actor.dialogue.trim()) {
                const actKey = `actor-voice:${seg.id}:${actor.id}`;
                if (!cuedRef.current.has(actKey)) {
                  cuedRef.current.add(actKey);
                  audioManagerRef.current?.speakDialogueTTS(
                    actor.dialogue,
                    () => setTtsSpeakingActorId(actor.id),
                    () =>
                      setTtsSpeakingActorId((curr) =>
                        curr === actor.id ? null : curr
                      ),
                    {
                      language: detectScriptLanguage(actor.dialogue, 'en'),
                      persona: guessPersonaFromActor(actor),
                    }
                  );
                }
              }
            }
          }
        }
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [isPlaying, totalDuration, sceneTimeMap]); // eslint-disable-line react-hooks/exhaustive-deps

  // Scrubbing timeline updates storyElapsed and switches active scene automatically
  const handleScrubTimeline = useCallback(
    (sec: number) => {
      if (isPlaying) return;
      const clamped = Math.max(0, Math.min(totalDuration, sec));
      setStoryElapsed(clamped);
      const seg =
        sceneTimeMap.find((m) => clamped >= m.start && clamped <= m.end) ||
        sceneTimeMap[sceneTimeMap.length - 1];
      if (seg && seg.id !== activeSceneId) {
        setActiveSceneId(seg.id);
      }
    },
    [isPlaying, totalDuration, sceneTimeMap, activeSceneId]
  );

  // Select scene tab on timeline -> jump playhead to start of scene
  const handleSelectScene = useCallback(
    (sceneId: string) => {
      setIsPlaying(false);
      setTtsSpeakingActorId(null);
      cuedRef.current.clear();
      audioManagerRef.current?.stop();
      setActiveSceneId(sceneId);
      const seg = sceneTimeMap.find((m) => m.id === sceneId);
      if (seg) {
        setStoryElapsed(seg.start);
      }
      const targetSc = scenes.find((s) => s.id === sceneId);
      setSelection(
        targetSc?.actors[0]?.id
          ? { kind: 'actor', actorId: targetSc.actors[0].id }
          : { kind: 'scene', sceneId }
      );
    },
    [sceneTimeMap, scenes]
  );

  // Add new scene using chosen/uploaded background from modal
  const handleConfirmAddScene = useCallback(
    (backgroundId: BackgroundId, customBackground?: CustomBackground2D | null) => {
      const nextNum = scenes.length + 1;
      const newScene: Scene2D = {
        id: uid('sc'),
        title: `Scene ${nextNum}`,
        backgroundId,
        customBackground: customBackground ?? null,
        duration: 6,
        actors: [],
      };
      const offsetBefore = totalDuration;
      commitScenes((prev) => [...prev, newScene]);
      setActiveSceneId(newScene.id);
      setSelection({ kind: 'scene', sceneId: newScene.id });
      setStoryElapsed(offsetBefore);
      setShowAddSceneModal(false);
      pushNotice(
        `Added ${newScene.title} (${
          customBackground
            ? customBackground.name
            : BACKGROUND_META[backgroundId]?.label ?? 'Scene'
        })`
      );
    },
    [scenes.length, totalDuration, commitScenes, pushNotice]
  );

  const handleDuplicateScene = useCallback(
    (id: string) => {
      const idx = scenes.findIndex((s) => s.id === id);
      if (idx < 0) return;
      const orig = scenes[idx];
      const copy: Scene2D = {
        ...orig,
        id: uid('sc'),
        title: `${orig.title} Copy`,
        actors: orig.actors.map((a) => ({ ...a, id: uid('actor2d') })),
      };
      commitScenes((prev) => [
        ...prev.slice(0, idx + 1),
        copy,
        ...prev.slice(idx + 1),
      ]);
      setActiveSceneId(copy.id);
      pushNotice(`Duplicated ${orig.title}`);
    },
    [scenes, commitScenes, pushNotice]
  );

  const handleReorderScene = useCallback(
    (id: string, dir: -1 | 1) => {
      const idx = scenes.findIndex((s) => s.id === id);
      const target = idx + dir;
      if (idx < 0 || target < 0 || target >= scenes.length) return;
      commitScenes((prev) => {
        const copy = [...prev];
        const [item] = copy.splice(idx, 1);
        copy.splice(target, 0, item);
        return copy;
      });
    },
    [scenes, commitScenes]
  );

  const handleDeleteScene = useCallback(
    (id: string) => {
      if (scenes.length <= 1) return;
      setIsPlaying(false);
      setTtsSpeakingActorId(null);
      cuedRef.current.clear();
      audioManagerRef.current?.stop();
      const next = scenes.filter((s) => s.id !== id);
      commitScenes(() => next);
      if (activeSceneId === id && next[0]) {
        setActiveSceneId(next[0].id);
        setSelection(
          next[0].actors[0]?.id
            ? { kind: 'actor', actorId: next[0].actors[0].id }
            : null
        );
        setStoryElapsed(0);
      }
      pushNotice('Deleted scene');
    },
    [scenes, activeSceneId, commitScenes, pushNotice]
  );

  // Mutate active scene (automatically preserving steps & stretching layers when duration grows)
  const handleUpdateActiveScene = useCallback(
    (patch: Partial<Scene2D>) => {
      commitScenes((prev) =>
        prev.map((sc) => {
          if (sc.id !== activeScene.id) return sc;
          if (typeof patch.duration === 'number') {
            const nextDur = clampSceneDuration(patch.duration);
            if (nextDur >= sc.duration - 0.01) {
              return expandSceneDurationPreservingSteps(
                { ...sc, ...patch },
                nextDur
              );
            }
            const adjustedActors = sc.actors.map((a) => ({
              ...a,
              startTime: Math.min(a.startTime, Math.max(0, nextDur - 0.5)),
              endTime: Math.min(nextDur, Math.max(0.5, a.endTime)),
            }));
            return {
              ...sc,
              ...patch,
              duration: nextDur,
              actors: adjustedActors,
            };
          }
          return { ...sc, ...patch };
        })
      );
    },
    [activeScene.id, commitScenes]
  );

  // Spawn character / prop cleanly in visible center area with stagger
  const handleSpawnCharacter = useCallback(
    (kind: Character2DKind) => {
      const offset = (activeScene.actors.length % 4) * 0.08 - 0.12;
      const x = Math.max(0.18, Math.min(0.82, 0.5 + offset));
      const y = BACKGROUND_META[activeScene.backgroundId]?.groundY ?? 0.84;
      const actor = makeActor(
        'character',
        kind,
        x,
        y,
        activeScene.duration,
        { activity: 'Idle' }
      );
      commitScenes((prev) =>
        prev.map((sc) =>
          sc.id === activeScene.id
            ? { ...sc, actors: [...sc.actors, actor] }
            : sc
        )
      );
      setSelection({ kind: 'actor', actorId: actor.id });
      handleSetActiveTab('action');
      pushNotice(`Added ${actor.name}`);
    },
    [activeScene, commitScenes, handleSetActiveTab, pushNotice]
  );

  const handleSpawnProp = useCallback(
    (kind: Prop2DKind) => {
      const offset = (activeScene.actors.length % 4) * 0.08 - 0.1;
      const x = Math.max(0.18, Math.min(0.82, 0.5 + offset));
      const y = BACKGROUND_META[activeScene.backgroundId]?.groundY ?? 0.84;
      const actor = makeActor('prop', kind, x, y, activeScene.duration, {
        activity: 'Idle',
      });
      commitScenes((prev) =>
        prev.map((sc) =>
          sc.id === activeScene.id
            ? { ...sc, actors: [...sc.actors, actor] }
            : sc
        )
      );
      setSelection({ kind: 'actor', actorId: actor.id });
      handleSetActiveTab('action');
      pushNotice(`Added ${actor.name}`);
    },
    [activeScene, commitScenes, handleSetActiveTab, pushNotice]
  );

  const handleSpawnCustomSprite = useCallback(
    (actorType: 'character' | 'prop', name: string, imageUrl: string) => {
      preloadCustomSpriteImage(imageUrl);
      const offset = (activeScene.actors.length % 4) * 0.08 - 0.12;
      const x = Math.max(0.18, Math.min(0.82, 0.5 + offset));
      const y = BACKGROUND_META[activeScene.backgroundId]?.groundY ?? 0.84;
      const actor = makeActor(actorType, 'customSprite', x, y, activeScene.duration, {
        name,
        customImageUrl: imageUrl,
        activity: 'Idle',
      });
      commitScenes((prev) =>
        prev.map((sc) =>
          sc.id === activeScene.id
            ? { ...sc, actors: [...sc.actors, actor] }
            : sc
        )
      );
      setSelection({ kind: 'actor', actorId: actor.id });
      handleSetActiveTab('action');
      pushNotice(`Added custom ${actorType} "${name}"`);
    },
    [activeScene, commitScenes, handleSetActiveTab, pushNotice]
  );

  const handleSpawnAiCharacter = useCallback(
    (created: AiCreatedCharacterResult) => {
      const offset = (activeScene.actors.length % 4) * 0.08 - 0.12;
      const x = Math.max(0.18, Math.min(0.82, 0.5 + offset));
      const y = BACKGROUND_META[activeScene.backgroundId]?.groundY ?? 0.84;
      if (created.customImageUrl) {
        preloadCustomSpriteImage(created.customImageUrl);
      }
      const actorType: 'character' | 'prop' = created.actorType || 'character';
      const actorKind = created.customImageUrl
        ? 'customSprite'
        : actorType === 'prop'
          ? created.propKind || 'giftBox'
          : created.kind;

      const actor = makeActor(
        actorType,
        actorKind,
        x,
        y,
        activeScene.duration,
        {
          name: created.name,
          spriteArchetype: created.spriteArchetype,
          ...(created.customImageUrl
            ? { customImageUrl: created.customImageUrl }
            : actorType === 'character'
              ? { appearance: created.appearance }
              : {}),
          accentColor: created.appearance.primaryColor,
          handItem: actorType === 'character' ? created.handItem : null,
          activity: 'Idle',
        }
      );
      commitScenes((prev) =>
        prev.map((sc) =>
          sc.id === activeScene.id
            ? { ...sc, actors: [...sc.actors, actor] }
            : sc
        )
      );
      setSelection({ kind: 'actor', actorId: actor.id });
      handleSetActiveTab('action');
      pushNotice(
        created.customImageUrl
          ? `Added AI 2D Sprite "${created.name}"`
          : actorType === 'prop'
            ? `Added AI Prop "${created.name}"`
            : `Added AI Character "${created.name}"`
      );
    },
    [activeScene, commitScenes, handleSetActiveTab, pushNotice]
  );

  // Direct stage drag / pinch updates (deterministic: keep start transforms & cues synced)
  const handleMoveActor = useCallback(
    (actorId: string, x: number, y: number) => {
      setScenes((prev) =>
        prev.map((sc) => {
          if (sc.id !== activeScene.id) return sc;
          return {
            ...sc,
            actors: sc.actors.map((a) => {
              if (a.id !== actorId) return a;
              const dx = x - a.x;
              const dy = y - a.y;
              const syncedSteps = a.steps?.map((st) => ({
                ...st,
                fromX: Math.max(0.05, Math.min(0.95, Number((st.fromX + dx).toFixed(4)))),
                fromY: Math.max(0.18, Math.min(0.96, Number((st.fromY + dy).toFixed(4)))),
                toX: Math.max(0.05, Math.min(0.95, Number((st.toX + dx).toFixed(4)))),
                toY: Math.max(0.18, Math.min(0.96, Number((st.toY + dy).toFixed(4)))),
              }));
              return { ...a, x, y, steps: syncedSteps };
            }),
          };
        })
      );
    },
    [activeScene.id]
  );

  const handleMoveMotionTarget = useCallback(
    (actorId: string, bx: number, by: number) => {
      setScenes((prev) =>
        prev.map((sc) => {
          if (sc.id !== activeScene.id) return sc;
          let maxRequiredEnd = sc.duration;
          const updatedActors = sc.actors.map((a) => {
            if (a.id !== actorId) return a;
            const flipX = Math.abs(bx - a.x) > 0.01 ? bx < a.x : a.flipX;
            const walkDur = computeWalkDurationSec(a.x, a.y, bx, by, a.speed);
            const walkEnd = walkDur > 0 ? Number(((a.startTime ?? 0) + walkDur).toFixed(1)) : a.endTime;
            const nextEnd = Math.max(a.endTime, walkEnd);
            maxRequiredEnd = Math.max(maxRequiredEnd, nextEnd);
            return {
              ...a,
              hasMotionPath: true,
              moveToX: bx,
              moveToY: by,
              flipX,
              activity: (a.activity === 'Run' ? 'Run' : 'Walk') as SceneActor2D['activity'],
              endTime: nextEnd,
              steps: undefined,
            };
          });
          const nextScene: Scene2D = { ...sc, actors: updatedActors };
          return maxRequiredEnd > sc.duration + 0.05
            ? expandSceneDurationPreservingSteps(nextScene, maxRequiredEnd)
            : nextScene;
        })
      );
    },
    [activeScene.id]
  );

  const handleScaleActor = useCallback(
    (actorId: string, scale: number) => {
      setScenes((prev) =>
        prev.map((sc) =>
          sc.id === activeScene.id
            ? {
                ...sc,
                actors: sc.actors.map((a) =>
                  a.id === actorId ? { ...a, scale } : a
                ),
              }
            : sc
        )
      );
    },
    [activeScene.id]
  );

  const handleChangeBackgroundTransform = useCallback(
    (nextTransform: BackgroundTransform2D) => {
      setScenes((prev) =>
        prev.map((sc) =>
          sc.id === activeScene.id
            ? { ...sc, backgroundTransform: nextTransform }
            : sc
        )
      );
    },
    [activeScene.id]
  );

  const handleUpdateActor = useCallback(
    (actorId: string, patch: Partial<SceneActor2D>) => {
      setIsPlaying(false);
      setTtsSpeakingActorId(null);
      cuedRef.current.clear();
      audioManagerRef.current?.stop();

      commitScenes((prev) =>
        prev.map((sc) => {
          if (sc.id !== activeScene.id) return sc;
          let maxRequiredEnd = sc.duration;
          const updatedActors = sc.actors.map((a) => {
            if (a.id !== actorId) return a;
            const next: SceneActor2D = { ...a, ...patch };

            // Auto-enable A -> B destination handle whenever Walk or Run is chosen without a path
            if (
              (patch.activity === 'Walk' || patch.activity === 'Run') &&
              !next.hasMotionPath &&
              patch.hasMotionPath === undefined
            ) {
              next.hasMotionPath = true;
              const dir = next.flipX ? -1 : 1;
              next.moveToX = Number(
                Math.max(0.1, Math.min(0.9, next.x + dir * 0.22)).toFixed(3)
              );
              next.moveToY = next.y;
            }

            // Manual activity, speed, or walk-path edits clear multi-step AI steps unless steps were explicitly provided
            const structuralEdit =
              patch.activity !== undefined ||
              patch.hasMotionPath !== undefined ||
              patch.moveToX !== undefined ||
              patch.moveToY !== undefined ||
              patch.speed !== undefined;

            if (structuralEdit && patch.steps === undefined) {
              next.steps = undefined;
            } else if (
              patch.steps === undefined &&
              next.steps &&
              next.steps.length > 0
            ) {
              next.steps = next.steps.map((st, idx, arr) => {
                const isWalkStep =
                  st.activity === 'Walk' || st.activity === 'Run';
                const applyDialogue =
                  patch.dialogue !== undefined &&
                  (arr.length === 1 || !isWalkStep);
                return {
                  ...st,
                  ...(patch.flipX !== undefined ? { flipX: patch.flipX } : {}),
                  ...(patch.expression !== undefined
                    ? { expression: patch.expression }
                    : {}),
                  ...(patch.handItem !== undefined
                    ? { handItem: patch.handItem }
                    : {}),
                  ...(applyDialogue ? { dialogue: patch.dialogue } : {}),
                };
              });
            }

            const reqEnd = computeActorRequiredEndTime(next);
            if (reqEnd > next.endTime) {
              next.endTime = reqEnd;
            }
            maxRequiredEnd = Math.max(maxRequiredEnd, next.endTime, reqEnd);
            return next;
          });

          const updatedScene: Scene2D = { ...sc, actors: updatedActors };
          return maxRequiredEnd > sc.duration + 0.05
            ? expandSceneDurationPreservingSteps(updatedScene, maxRequiredEnd)
            : updatedScene;
        })
      );
    },
    [activeScene.id, commitScenes]
  );

  const handleWalkPathTap = useCallback(
    (actorId: string, step: 'start' | 'end', x: number, y: number) => {
      if (step === 'start') {
        handleUpdateActor(actorId, {
          x,
          y,
          hasMotionPath: false,
        });
        setWalkPathStep('end');
        pushNotice('Start (A) set! Now tap Destination (B).');
      } else {
        const actor = activeScene.actors.find((a) => a.id === actorId);
        handleUpdateActor(actorId, {
          hasMotionPath: true,
          moveToX: x,
          moveToY: y,
          flipX: actor ? x < actor.x : false,
          activity: actor?.activity === 'Run' ? 'Run' : 'Walk',
        });
        setWalkPathStep(null);
        setSelection({ kind: 'walkPath', actorId });
        pushNotice('Walk path A ➔ B set! Drag B anytime.');
      }
    },
    [activeScene.actors, handleUpdateActor, pushNotice]
  );

  const handleQuickFlipActor = useCallback(
    (actorId: string) => {
      const target = activeScene.actors.find((a) => a.id === actorId);
      if (!target) return;
      handleUpdateActor(actorId, { flipX: !target.flipX });
    },
    [activeScene.actors, handleUpdateActor]
  );

  const handleQuickOpenAction = useCallback((actorId: string) => {
    setSelection({ kind: 'actor', actorId });
    setWalkPathStep(null);
    handleSetActiveTab('action');
  }, [handleSetActiveTab]);

  const handleSelectStageTarget = useCallback((target: SelectionTarget | null) => {
    setSelection(target);
    if (!target) return;
    if (target.kind === 'handItem') {
      handleSetActiveTab('action');
    } else if (target.kind === 'walkPath') {
      handleSetActiveTab('walk');
    } else if (target.kind === 'speech') {
      handleSetActiveTab('voice');
    }
  }, [handleSetActiveTab]);

  const handleSelectTimelineTarget = useCallback((target: SelectionTarget) => {
    setSelection(target);
    setWalkPathStep(null);
    if (target.kind === 'actor' || target.kind === 'handItem') {
      handleSetActiveTab('action');
    } else if (target.kind === 'walkPath') {
      handleSetActiveTab('walk');
    } else if (
      target.kind === 'speech' ||
      target.kind === 'bgm' ||
      target.kind === 'sceneAudio'
    ) {
      handleSetActiveTab('voice');
    } else if (target.kind === 'effect') {
      handleSetActiveTab('effects');
    } else if (target.kind === 'scene') {
      handleSetActiveTab('background');
    }
  }, [handleSetActiveTab]);

  const handleUpdateActorTiming = useCallback(
    (actorId: string, startTime: number, endTime: number) => {
      setScenes((prev) =>
        prev.map((sc) => {
          if (sc.id !== activeScene.id) return sc;
          const nextStart = Math.max(0, Math.min(sc.duration - 0.5, startTime));
          const nextEnd = Math.max(nextStart + 0.5, Math.min(sc.duration, endTime));
          const nextSpan = Math.max(0.5, nextEnd - nextStart);
          return {
            ...sc,
            actors: sc.actors.map((a) => {
              if (a.id !== actorId) return a;
              let nextSteps = a.steps;
              if (a.steps && a.steps.length > 0) {
                const origStart = a.startTime ?? 0;
                const origEnd = Math.max(origStart + 0.1, a.endTime ?? sc.duration);
                const origSpan = Math.max(0.1, origEnd - origStart);
                nextSteps = a.steps.map((st) => {
                  const u0 = (st.startTime - origStart) / origSpan;
                  const u1 = (st.endTime - origStart) / origSpan;
                  const s0 = Number((nextStart + u0 * nextSpan).toFixed(2));
                  const s1 = Number(Math.max(s0 + 0.1, nextStart + u1 * nextSpan).toFixed(2));
                  return { ...st, startTime: s0, endTime: s1 };
                });
              }
              return { ...a, startTime: nextStart, endTime: nextEnd, steps: nextSteps };
            }),
          };
        })
      );
    },
    [activeScene.id]
  );

  const handleUpdateSceneDuration = useCallback(
    (sceneId: string, nextDurationRaw: number, commit = true) => {
      const nextDur = clampSceneDuration(nextDurationRaw);
      const updater = (prev: Scene2D[]) =>
        prev.map((sc) => {
          if (sc.id !== sceneId) return sc;
          const oldDur = Math.max(1, sc.duration);
          if (nextDur >= oldDur - 0.01) {
            return expandSceneDurationPreservingSteps(sc, nextDur);
          }
          const adjustedActors = sc.actors.map((a) => {
            const stretchedToEnd = a.endTime >= oldDur - 0.15;
            const nextStart = Math.min(a.startTime, Math.max(0, nextDur - 0.5));
            const nextEnd = stretchedToEnd
              ? nextDur
              : Math.max(nextStart + 0.5, Math.min(nextDur, a.endTime));
            let nextSteps = a.steps;
            if (a.steps && a.steps.length > 0 && stretchedToEnd) {
              const origStart = a.startTime ?? 0;
              const origSpan = Math.max(0.1, (a.endTime ?? oldDur) - origStart);
              const nextSpan = Math.max(0.5, nextEnd - nextStart);
              nextSteps = a.steps.map((st) => {
                const u0 = (st.startTime - origStart) / origSpan;
                const u1 = (st.endTime - origStart) / origSpan;
                const s0 = Number((nextStart + u0 * nextSpan).toFixed(2));
                const s1 = Number(Math.max(s0 + 0.1, nextStart + u1 * nextSpan).toFixed(2));
                return { ...st, startTime: s0, endTime: s1 };
              });
            }
            return { ...a, startTime: nextStart, endTime: nextEnd, steps: nextSteps };
          });
          return { ...sc, duration: nextDur, actors: adjustedActors };
        });

      if (commit) {
        commitScenes(updater);
      } else {
        setScenes(updater);
      }
    },
    [commitScenes]
  );

  const handleUpdateDialogueTurnTiming = useCallback(
    (turnId: string, startTime: number, endTime: number) => {
      setScenes((prev) =>
        prev.map((sc) => {
          if (sc.id !== activeScene.id || !sc.dialogueTurns) return sc;
          const nextStart = Math.max(0, Math.min(sc.duration - 0.5, startTime));
          const nextEnd = Math.max(nextStart + 0.5, Math.min(sc.duration, endTime));
          return {
            ...sc,
            dialogueTurns: sc.dialogueTurns.map((t) =>
              t.id === turnId
                ? {
                    ...t,
                    startTime: Number(nextStart.toFixed(2)),
                    endTime: Number(nextEnd.toFixed(2)),
                  }
                : t
            ),
          };
        })
      );
    },
    [activeScene.id]
  );

  const handleDeleteSelection = useCallback(
    (explicitTarget?: SelectionTarget | null) => {
      const target = explicitTarget ?? selection;
      if (!target) return;

      setIsPlaying(false);
      setTtsSpeakingActorId(null);
      cuedRef.current.clear();
      audioManagerRef.current?.stop();

      if (target.kind === 'actor') {
        commitScenes((prev) =>
          prev.map((sc) => {
            if (sc.id !== activeScene.id) return sc;
            const remainingActors = sc.actors.filter((a) => a.id !== target.actorId);
            const remainingTurns = (sc.dialogueTurns || []).filter(
              (t) => t.actorId !== target.actorId
            );
            const { turns: timedTurns, nextSceneDuration } =
              recalculateDialogueTurnTimings(remainingTurns, sc.duration);
            return expandSceneDurationPreservingSteps(
              {
                ...sc,
                actors: remainingActors,
                dialogueTurns: timedTurns,
              },
              nextSceneDuration
            );
          })
        );
        setSelection(null);
        pushNotice('Deleted character/prop');
      } else if (target.kind === 'handItem') {
        handleUpdateActor(target.actorId, { handItem: null });
        setSelection({ kind: 'actor', actorId: target.actorId });
        pushNotice('Removed hand item');
      } else if (target.kind === 'walkPath') {
        const actor = activeScene.actors.find((a) => a.id === target.actorId);
        handleUpdateActor(target.actorId, {
          hasMotionPath: false,
          moveToX: undefined,
          moveToY: undefined,
          activity:
            actor?.activity === 'Walk' || actor?.activity === 'Run'
              ? 'Idle'
              : actor?.activity || 'Idle',
        });
        setSelection({ kind: 'actor', actorId: target.actorId });
        pushNotice('Deleted walk path');
      } else if (target.kind === 'speech') {
        if (target.turnId) {
          commitScenes((prev) =>
            prev.map((sc) => {
              if (sc.id !== activeScene.id) return sc;
              const remaining = (sc.dialogueTurns || []).filter(
                (t) => t.id !== target.turnId
              );
              const { turns: timed, nextSceneDuration } =
                recalculateDialogueTurnTimings(remaining, sc.duration);
              return expandSceneDurationPreservingSteps(
                { ...sc, dialogueTurns: timed },
                nextSceneDuration
              );
            })
          );
          setSelection({ kind: 'actor', actorId: target.actorId });
          pushNotice('Deleted dialogue turn');
        } else {
          handleUpdateActor(target.actorId, { dialogue: '', audio: null });
          setSelection({ kind: 'actor', actorId: target.actorId });
          pushNotice('Deleted speech & voice');
        }
      } else if (target.kind === 'effect') {
        commitScenes((prev) =>
          prev.map((sc) =>
            sc.id === activeScene.id
              ? {
                  ...sc,
                  effects: (sc.effects || []).filter(
                    (ef) => ef !== target.effectId
                  ),
                }
              : sc
          )
        );
        setSelection(null);
        pushNotice('Removed effect');
      } else if (target.kind === 'sceneAudio') {
        handleUpdateActiveScene({ audio: null });
        setSelection(null);
        pushNotice('Deleted scene narration');
      } else if (target.kind === 'bgm') {
        handleUpdateActiveScene({ bgm: null });
        setSelection(null);
        pushNotice('Deleted background music');
      } else if (target.kind === 'scene') {
        if (scenes.length > 1) {
          handleDeleteScene(target.sceneId);
        } else {
          pushNotice('Keep at least 1 scene in project');
        }
      }
    },
    [
      selection,
      activeScene.id,
      activeScene.actors,
      scenes.length,
      commitScenes,
      handleUpdateActor,
      handleUpdateActiveScene,
      handleDeleteScene,
      pushNotice,
    ]
  );

  // Save / Load / Export handlers
  const handleSaveProject = useCallback(() => {
    const thumb = stageRef.current?.captureThumbnail() || undefined;
    const record: SavedProjectRecord2D = {
      id: projectId,
      projectName,
      aspectRatio,
      scenes,
      updatedAt: Date.now(),
      thumbnailDataUrl: thumb,
    };
    const { quotaTrimmed } = persistProjectNow(record, true);
    pushNotice(
      quotaTrimmed
        ? 'Project saved (large images trimmed)'
        : auth?.currentUser?.emailVerified
          ? `Saved "${projectName}" to device & cloud!`
          : `Saved "${projectName}"!`
    );
  }, [projectId, projectName, aspectRatio, scenes, persistProjectNow, pushNotice]);

  // Keyboard shortcuts: Space Play/Pause, Ctrl+Z/Y, Ctrl+S, Delete/Backspace
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        handleRedo();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        handleSaveProject();
      } else if (e.code === 'Space') {
        e.preventDefault();
        togglePlayStory();
      } else if ((e.key === 'Delete' || e.key === 'Backspace') && selection) {
        e.preventDefault();
        handleDeleteSelection(selection);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [
    handleUndo,
    handleRedo,
    handleSaveProject,
    togglePlayStory,
    selection,
    handleDeleteSelection,
  ]);

  const handleCreateProject = useCallback(
    (config: NewProjectConfig2D) => {
      const nextScenes = buildTemplateScenes(config);
      const nextId = uid('proj2d');
      setIsPlaying(false);
      setTtsSpeakingActorId(null);
      cuedRef.current.clear();
      audioManagerRef.current?.stop();
      setProjectId(nextId);
      setProjectName(config.projectName);
      setAspectRatio(config.aspectRatio);
      setScenes(nextScenes);
      setActiveSceneId(nextScenes[0].id);
      setSelection(
        nextScenes[0].actors[0]?.id
          ? { kind: 'actor', actorId: nextScenes[0].actors[0].id }
          : null
      );
      setStoryElapsed(0);
      setUndoStack([]);
      setRedoStack([]);
      setActiveTab(null);
      setShowNewProjectModal(false);
      persistProjectNow(
        {
          id: nextId,
          projectName: config.projectName,
          aspectRatio: config.aspectRatio,
          scenes: nextScenes,
          updatedAt: Date.now(),
        },
        true
      );
    },
    [persistProjectNow]
  );

  const handleResumeProject = useCallback(
    (record: SavedProjectRecord2D) => {
      setIsPlaying(false);
      setTtsSpeakingActorId(null);
      cuedRef.current.clear();
      audioManagerRef.current?.stop();
      setActiveProjectId2D(record.id);
      setProjectId(record.id);
      setProjectName(record.projectName);
      setAspectRatio(record.aspectRatio);
      setScenes(record.scenes);
      setActiveSceneId(record.scenes[0].id);
      setSelection(
        record.scenes[0].actors[0]?.id
          ? { kind: 'actor', actorId: record.scenes[0].actors[0].id }
          : null
      );
      setStoryElapsed(0);
      setUndoStack([]);
      setRedoStack([]);
      setShowNewProjectModal(false);
      pushNotice(`Loaded "${record.projectName}"`);
    },
    [pushNotice]
  );

  const handleDeleteSavedProject = useCallback((id: string) => {
    const next = deleteSavedProject2DFromStorage(id);
    setSavedProjects(next);
    if (auth?.currentUser?.emailVerified) {
      void deleteProject2DFromFirestore(id).catch(() => {
        // ignore offline cloud delete error
      });
    }
  }, []);

  const handleDownloadJson = useCallback(
    (record?: SavedProjectRecord2D) => {
      const target: SavedProjectRecord2D = record || {
        id: projectId,
        projectName,
        aspectRatio,
        scenes,
        updatedAt: Date.now(),
      };
      downloadProject2DAsJson(target);
      pushNotice('Downloaded .jit2d.json backup');
    },
    [projectId, projectName, aspectRatio, scenes, pushNotice]
  );

  const handleImportJson = useCallback(
    async (file: File) => {
      try {
        const text = await file.text();
        const record = parseImportedProject2DFile(text);
        handleResumeProject(record);
      } catch {
        pushNotice('Could not load project file.');
      }
    },
    [handleResumeProject, pushNotice]
  );

  const handleExportVideo = useCallback(async () => {
    if (!stageRef.current || exportState.active) return;
    setIsPlaying(false);
    audioManagerRef.current?.stop();

    const slug =
      (projectName || 'jit-cartoon')
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '') || 'jit-cartoon';
    const fileName = `${slug}.mp4`;

    setExportState((prev) => {
      if (prev.downloadUrl) {
        try {
          URL.revokeObjectURL(prev.downloadUrl);
        } catch {
          // ignore
        }
      }
      return {
        active: true,
        progress: 0.02,
        statusText: 'Preparing HD MP4 export...',
        downloadUrl: null,
        fileName,
        errorMessage: null,
      };
    });

    let exportCancelled = false;
    exportCancelRef.current = () => {
      exportCancelled = true;
    };

    // Pre-synthesize any uncached multi-language dialogue turns so HD Export captures every voice cleanly
    const turnsToPrepare: Array<{ sceneId: string; turn: DialogueTurn2D }> = [];
    for (const sc of scenes) {
      for (const turn of sc.dialogueTurns || []) {
        if (!turn.text.trim()) continue;
        const sig = buildTurnAudioSignature(turn);
        if (!turn.audioUrl || turn.audioSignature !== sig) {
          turnsToPrepare.push({ sceneId: sc.id, turn });
        }
      }
    }

    let preparedScenes = scenes;
    if (turnsToPrepare.length > 0) {
      const updatesByScene = new Map<
        string,
        Map<string, { audioUrl: string; sig: string; dur: number }>
      >();
      let done = 0;
      for (const item of turnsToPrepare) {
        if (exportCancelled) {
          setExportState((prev) => ({ ...prev, active: false, progress: 0 }));
          return;
        }
        setExportState({
          active: true,
          progress: 0.04 + (done / turnsToPrepare.length) * 0.16,
          statusText: `Synthesizing HD voiceover (Line ${done + 1} of ${turnsToPrepare.length})...`,
          downloadUrl: null,
          fileName,
        });
        try {
          const { audioDataUrl } = await requestNeuralTtsWav({
            text: item.turn.text,
            language: item.turn.language,
            persona: item.turn.persona,
            speed: item.turn.speed,
            pitch: item.turn.pitch,
          });
          const decoded = await audioManagerRef.current?.decodeAudioUrl(audioDataUrl);
          const dur = decoded?.duration || 2.5;
          const sig = buildTurnAudioSignature(item.turn);
          if (!updatesByScene.has(item.sceneId)) {
            updatesByScene.set(item.sceneId, new Map());
          }
          updatesByScene
            .get(item.sceneId)!
            .set(item.turn.id, { audioUrl: audioDataUrl, sig, dur });
        } catch {
          // Continue cleanly even if one voice synthesis call fails
        }
        done++;
      }

      if (exportCancelled) {
        setExportState((prev) => ({ ...prev, active: false, progress: 0 }));
        return;
      }

      if (updatesByScene.size > 0) {
        preparedScenes = scenes.map((sc) => {
          const map = updatesByScene.get(sc.id);
          if (!map || !sc.dialogueTurns) return sc;
          const durMap: Record<string, number> = {};
          const updatedTurns = sc.dialogueTurns.map((t) => {
            const hit = map.get(t.id);
            if (!hit) return t;
            durMap[t.id] = hit.dur;
            return { ...t, audioUrl: hit.audioUrl, audioSignature: hit.sig };
          });
          const { turns: retimed, nextSceneDuration } = recalculateDialogueTurnTimings(
            updatedTurns,
            sc.duration,
            durMap
          );
          return expandSceneDurationPreservingSteps(
            { ...sc, dialogueTurns: retimed },
            nextSceneDuration
          );
        });
        setScenes(preparedScenes);
      }
    }

    // Ensure all cached WAV buffers are pre-decoded into AudioContext memory before recording starts
    for (const sc of preparedScenes) {
      for (const turn of sc.dialogueTurns || []) {
        if (turn.audioUrl) {
          await audioManagerRef.current?.decodeAudioUrl(turn.audioUrl);
        }
      }
    }

    if (exportCancelled || !stageRef.current) {
      setExportState((prev) => ({ ...prev, active: false, progress: 0 }));
      return;
    }

    const exportTotalDur = preparedScenes.reduce(
      (acc, s) => acc + Math.max(1, s.duration),
      0
    );

    const ctrl = stageRef.current.startVideoCapture({
      scenes: preparedScenes,
      totalDuration: exportTotalDur,
      aspectRatio,
      projectName,
      audioManager: audioManagerRef.current,
      onProgress: (p) => {
        setExportState(p);
        if (!p.active) {
          audioManagerRef.current?.stop();
        }
      },
    });
    exportCancelRef.current = ctrl.cancel;
  }, [exportState.active, scenes, aspectRatio, projectName]);

  const handlePreviewTTS = useCallback(
    (text: string) => {
      if (!selectedActor) return;
      audioManagerRef.current?.speakDialogueTTS(
        text,
        () => setTtsSpeakingActorId(selectedActor.id),
        () => setTtsSpeakingActorId(null),
        {
          language: detectScriptLanguage(text, 'en'),
          persona: guessPersonaFromActor(selectedActor),
        }
      );
    },
    [selectedActor]
  );

  const handlePreviewDialogueTurn = useCallback(
    (turn: DialogueTurn2D) => {
      if (!turn.text.trim()) return;
      setPreviewingTurnId(turn.id);
      const sceneIdAtCall = activeScene.id;
      void audioManagerRef.current
        ?.speakDialogueTurn(turn, {
          onStart: () => setTtsSpeakingActorId(turn.actorId),
          onEnd: () => {
            setTtsSpeakingActorId((curr) =>
              curr === turn.actorId ? null : curr
            );
            setPreviewingTurnId((curr) => (curr === turn.id ? null : curr));
          },
          onAudioCached: (audioUrl, durSec) => {
            const sig = buildTurnAudioSignature(turn);
            setScenes((prev) =>
              prev.map((sc) => {
                if (sc.id !== sceneIdAtCall || !sc.dialogueTurns) return sc;
                const patched = sc.dialogueTurns.map((t) =>
                  t.id === turn.id
                    ? { ...t, audioUrl, audioSignature: sig }
                    : t
                );
                const { turns: retimed, nextSceneDuration } =
                  recalculateDialogueTurnTimings(patched, sc.duration, {
                    [turn.id]: durSec,
                  });
                return expandSceneDurationPreservingSteps(
                  { ...sc, dialogueTurns: retimed },
                  nextSceneDuration
                );
              })
            );
          },
        })
        .finally(() => {
          setPreviewingTurnId((curr) => (curr === turn.id ? null : curr));
        });
    },
    [activeScene.id]
  );

  const getLipSyncAmplitude = useCallback(
    () => audioManagerRef.current?.getLipSyncAmplitude() ?? -1,
    []
  );

  // AI Director handlers (Generate New, Rebuild Same, Edit & Rebuild)
  const aiTargetScene = useMemo(
    () =>
      aiTargetSceneId
        ? scenes.find((sc) => sc.id === aiTargetSceneId) || null
        : null,
    [aiTargetSceneId, scenes]
  );

  const runAiDirector = useCallback(
    async (opts: {
      targetSceneId: string | null;
      promptText: string;
      selectedCharacterIds: string[];
      variationSeed: number;
      previousSummary?: string;
      keepCurrentBackground?: boolean;
    }) => {
      const cleanPrompt = opts.promptText.trim();
      if (!cleanPrompt) {
        setAiError('Please describe what happens in your cartoon scene.');
        return;
      }

      const existing = opts.targetSceneId
        ? scenes.find((s) => s.id === opts.targetSceneId) || null
        : null;
      const keepBg =
        opts.keepCurrentBackground !== undefined
          ? opts.keepCurrentBackground
          : Boolean(existing);
      const preservedScene = existing ?? (keepBg ? activeScene : null);

      setIsAiGenerating(true);
      setRebuildingSceneId(existing ? existing.id : '__new__');
      setAiError(null);
      setIsPlaying(false);
      audioManagerRef.current?.stop();

      const { explicitSeconds } = parsePromptDurationSeconds(cleanPrompt);
      try {
        const raw = await requestAiDirectedScene({
          prompt: cleanPrompt,
          selectedCharacterIds: opts.selectedCharacterIds,
          variationSeed: opts.variationSeed,
          targetDuration: explicitSeconds ?? undefined,
          previousSummary: opts.previousSummary,
          existingStageActors: existing?.actors,
          keepCurrentBackground: keepBg,
          existingBackgroundId: preservedScene?.backgroundId,
        });

        const nextScene = buildScene2DFromAiResult(raw, {
          promptText: cleanPrompt,
          selectedCharacterIds: opts.selectedCharacterIds,
          variationCount: opts.variationSeed,
          existingScene: existing,
          preserveStageActors: existing?.actors,
          keepCurrentBackground: keepBg,
          fallbackBackgroundScene: preservedScene,
        });

        let targetStartTime = totalDuration;
        let nextScenesList: Scene2D[];
        if (existing) {
          const idx = scenes.findIndex((s) => s.id === existing.id);
          targetStartTime = scenes
            .slice(0, Math.max(0, idx))
            .reduce((acc, s) => acc + Math.max(1, s.duration), 0);
          nextScenesList = scenes.map((sc) =>
            sc.id === existing.id ? nextScene : sc
          );
          commitScenes((prev) =>
            prev.map((sc) => (sc.id === existing.id ? nextScene : sc))
          );
        } else {
          nextScenesList = [...scenes, nextScene];
          commitScenes((prev) => [...prev, nextScene]);
        }

        // Immediately persist generated / rebuilt scene to localStorage + Firestore
        persistProjectNow(
          {
            id: projectId,
            projectName,
            aspectRatio,
            scenes: nextScenesList,
            updatedAt: Date.now(),
          },
          true
        );

        setActiveSceneId(nextScene.id);
        setAiSelectedCharIds(
          nextScene.actors
            .filter((a) => a.actorType === 'character' && a.kind !== 'customSprite')
            .map((a) => a.kind)
        );
        setSelection(
          nextScene.actors[0]?.id
            ? { kind: 'actor', actorId: nextScene.actors[0].id }
            : null
        );
        setDismissedPostAiBarSceneId(null);
        setActiveTab(null);
        setWalkPathStep(null);

        // Reset cues and auto-play the generated / rebuilt scene from its exact startTime
        cuedRef.current.clear();
        setStoryElapsed(targetStartTime);
        setIsPlaying(true);
        pushNotice(
          existing
            ? `Rebuilt "${nextScene.title}" (Variation #${opts.variationSeed})`
            : `AI Director created "${nextScene.title}"!`
        );
      } catch (err: unknown) {
        const msg =
          err instanceof Error ? err.message : 'AI Director could not build scene.';
        setAiError(msg);
        pushNotice(msg);
      } finally {
        setIsAiGenerating(false);
        setRebuildingSceneId(null);
      }
    },
    [
      scenes,
      activeScene,
      totalDuration,
      projectId,
      projectName,
      aspectRatio,
      commitScenes,
      persistProjectNow,
      pushNotice,
    ]
  );

  const handleOpenAiDirector = useCallback(() => {
    setWalkPathStep(null);
    setAiError(null);
    if (activeTab === 'aiDirector') {
      setActiveTab(null);
      return;
    }
    const stageCharKinds = activeScene.actors
      .filter((a) => a.actorType === 'character' && a.kind !== 'customSprite')
      .map((a) => a.kind);

    if (activeScene.aiPromptText?.trim()) {
      setAiTargetSceneId(activeScene.id);
      setAiPromptDraft(activeScene.aiPromptText);
      setAiSelectedCharIds(
        stageCharKinds.length > 0
          ? stageCharKinds
          : activeScene.selectedCharacterIds || []
      );
    } else if (activeScene.actors.length > 0) {
      // Preserve active stage cast automatically so user characters (e.g. 2 Girls) are animated directly!
      setAiTargetSceneId(activeScene.id);
      setAiSelectedCharIds(stageCharKinds);
    } else {
      setAiTargetSceneId(activeScene.id);
      setAiSelectedCharIds([]);
    }
    setAiKeepBackground(true);
    handleSetActiveTab('aiDirector');
  }, [activeTab, activeScene, handleSetActiveTab]);

  const handleAddAiChar = useCallback((charKind: string) => {
    setAiSelectedCharIds((prev) =>
      prev.length >= 4 ? [...prev.slice(1), charKind] : [...prev, charKind]
    );
  }, []);

  const handleRemoveAiCharAt = useCallback((index: number) => {
    setAiSelectedCharIds((prev) => prev.filter((_, i) => i !== index));
  }, []);

  const handleUseStageCast = useCallback(() => {
    const stageCharKinds = activeScene.actors
      .filter((a) => a.actorType === 'character' && a.kind !== 'customSprite')
      .map((a) => a.kind);
    setAiTargetSceneId(activeScene.id);
    setAiKeepBackground(true);
    setAiSelectedCharIds(stageCharKinds);
    pushNotice(`Using ${activeScene.actors.length} stage actor(s) for AI Director`);
  }, [activeScene, pushNotice]);

  const handleClearAiCast = useCallback(() => {
    setAiSelectedCharIds([]);
  }, []);

  const handleSubmitAiDirector = useCallback(() => {
    const existing = aiTargetSceneId
      ? scenes.find((s) => s.id === aiTargetSceneId) || null
      : null;
    const nextVar = existing ? (existing.aiVariationCount ?? 0) + 1 : 0;
    void runAiDirector({
      targetSceneId: existing ? existing.id : null,
      promptText: aiPromptDraft,
      selectedCharacterIds: aiSelectedCharIds,
      variationSeed: nextVar,
      previousSummary: existing ? summarizeSceneForRebuild(existing) : undefined,
      keepCurrentBackground: aiKeepBackground,
    });
  }, [
    aiTargetSceneId,
    aiPromptDraft,
    aiSelectedCharIds,
    aiKeepBackground,
    scenes,
    runAiDirector,
  ]);

  const handleRebuildSceneSame = useCallback(
    (sceneId: string) => {
      const target = scenes.find((s) => s.id === sceneId);
      if (!target || !target.aiPromptText?.trim() || isAiGenerating) return;
      const stageChars = target.actors
        .filter((a) => a.actorType === 'character' && a.kind !== 'customSprite')
        .map((a) => a.kind);
      const charIds =
        stageChars.length > 0
          ? stageChars
          : target.selectedCharacterIds || [];
      const nextVar = (target.aiVariationCount ?? 0) + 1;
      void runAiDirector({
        targetSceneId: target.id,
        promptText: target.aiPromptText,
        selectedCharacterIds: charIds,
        variationSeed: nextVar,
        previousSummary: summarizeSceneForRebuild(target),
        keepCurrentBackground: true,
      });
    },
    [scenes, isAiGenerating, runAiDirector]
  );

  const handleEditAndRebuildScene = useCallback(
    (sceneId: string) => {
      const target = scenes.find((s) => s.id === sceneId);
      if (!target) return;
      setIsPlaying(false);
      audioManagerRef.current?.stop();
      setWalkPathStep(null);
      setAiError(null);
      setAiTargetSceneId(target.id);
      setAiKeepBackground(true);
      setAiPromptDraft(target.aiPromptText || '');
      const fallbackChars = target.actors
        .filter((a) => a.actorType === 'character' && a.kind !== 'customSprite')
        .map((a) => a.kind);
      setAiSelectedCharIds(
        fallbackChars.length > 0
          ? fallbackChars
          : target.selectedCharacterIds || []
      );
      setActiveSceneId(target.id);
      handleSetActiveTab('aiDirector');
    },
    [scenes, handleSetActiveTab]
  );

  const showPostAiBar =
    Boolean(activeScene.aiPromptText?.trim()) &&
    dismissedPostAiBarSceneId !== activeScene.id;

  const layoutMetrics = useMemo(() => {
    const postAiH = showPostAiBar ? 36 : 0;
    const chromeH = 48 + 64 + postAiH;
    const availH = Math.max(280, appHeightPx - chromeH);
    const hasDrawerOpen = activeTab !== null;
    const minDrawerH = 96;
    const minTimelineH = 92;

    if (isCanvasMaximized) {
      return {
        timelineH: 46,
        minTimelineH,
        maxTimelineH: Math.max(minTimelineH, availH - 120),
        drawerH: 180,
        minDrawerH,
        maxDrawerH: Math.max(minDrawerH, availH - 120),
      };
    }

    const activeCollapsedBarH = hasDrawerOpen && isDrawerCollapsed ? 46 : 0;
    const minProtectiveCanvasH =
      hasDrawerOpen && !isDrawerCollapsed
        ? Math.max(150, Math.round(availH * 0.36))
        : Math.max(160, Math.round(availH * 0.42));
    const minAbsoluteCanvasH = 110;

    if (!hasDrawerOpen || isDrawerCollapsed) {
      const maxTl = Math.max(
        minTimelineH,
        availH - minAbsoluteCanvasH - activeCollapsedBarH
      );
      const capDefaultTl = Math.max(
        minTimelineH,
        availH - minProtectiveCanvasH - activeCollapsedBarH
      );
      const effectiveTl = hasUserDraggedLayoutRef.current
        ? Math.min(maxTl, Math.max(minTimelineH, timelineHeightPx))
        : Math.min(capDefaultTl, timelineHeightPx);
      return {
        timelineH: effectiveTl,
        minTimelineH,
        maxTimelineH: maxTl,
        drawerH: Math.min(
          drawerHeightPx,
          Math.max(minDrawerH, availH - minAbsoluteCanvasH - effectiveTl)
        ),
        minDrawerH,
        maxDrawerH: Math.max(
          minDrawerH,
          availH - minAbsoluteCanvasH - effectiveTl
        ),
      };
    }

    const splitterChrome = 10;
    const maxCombined = Math.max(
      minTimelineH + minDrawerH,
      availH - minAbsoluteCanvasH - splitterChrome
    );
    const protectiveCombined = Math.max(
      minTimelineH + minDrawerH,
      availH - minProtectiveCanvasH - splitterChrome
    );
    const budget = hasUserDraggedLayoutRef.current
      ? maxCombined
      : protectiveCombined;

    let effTl = Math.max(minTimelineH, timelineHeightPx);
    let effDr = Math.max(minDrawerH, drawerHeightPx);

    if (effTl + effDr > budget) {
      const overflow = effTl + effDr - budget;
      const ratio = effTl / (effTl + effDr);
      effTl = Math.max(minTimelineH, Math.round(effTl - overflow * ratio));
      effDr = Math.max(minDrawerH, Math.round(budget - effTl));
    }

    return {
      timelineH: effTl,
      minTimelineH,
      maxTimelineH: Math.max(
        minTimelineH,
        availH - minAbsoluteCanvasH - effDr - splitterChrome
      ),
      drawerH: effDr,
      minDrawerH,
      maxDrawerH: Math.max(
        minDrawerH,
        availH - minAbsoluteCanvasH - effTl - splitterChrome
      ),
    };
  }, [
    appHeightPx,
    showPostAiBar,
    activeTab,
    isDrawerCollapsed,
    isCanvasMaximized,
    timelineHeightPx,
    drawerHeightPx,
  ]);

  const canDeleteSelected = Boolean(
    selection && (selection.kind !== 'scene' || scenes.length > 1)
  );
  const deleteSelectedLabel = useMemo(() => {
    if (!selection) return 'Delete Selected';
    switch (selection.kind) {
      case 'actor':
        return selectedActor?.actorType === 'prop'
          ? 'Delete Prop'
          : 'Delete Character';
      case 'handItem':
        return 'Delete Hand Item';
      case 'walkPath':
        return 'Delete Path';
      case 'speech':
        return 'Delete Speech / Voice';
      case 'effect':
        return 'Delete Effect';
      case 'bgm':
        return 'Delete Music';
      case 'sceneAudio':
        return 'Delete Narration';
      case 'scene':
        return 'Delete Scene';
      default:
        return 'Delete Selected';
    }
  }, [selection, selectedActor?.actorType]);

  return (
    <div
      ref={appShellRef}
      className="h-[100dvh] w-full flex flex-col overflow-hidden bg-[#06080D] text-slate-100 select-none"
    >
      {/* 1. Minimal Top Header */}
      <TopHeader
        projectName={projectName}
        aspectRatio={aspectRatio}
        hasCreatedProject={true}
        isExporting={exportState.active}
        isAiDirectorOpen={activeTab === 'aiDirector'}
        cloudUserEmail={cloudUser?.email ?? null}
        cloudUserName={cloudUser?.displayName ?? null}
        isCloudSyncing={isCloudSyncing}
        onSignInCloud={handleSignInCloud}
        onSignOutCloud={handleSignOutCloud}
        onOpenAiDirector={handleOpenAiDirector}
        onChangeAspectRatio={(ratio) => {
          setAspectRatio(ratio);
          pushNotice(`Stage set to ${ratio}`);
        }}
        onNewProject={() => setShowNewProjectModal(true)}
        onSaveProject={handleSaveProject}
        onExportVideo={handleExportVideo}
      />

      {/* 2. 100% Unobstructed & Protected 2D Stage Canvas */}
      <main className="flex-1 min-h-[110px] relative overflow-hidden">
        <StageCanvas2D
          ref={stageRef}
          scene={activeScene}
          aspectRatio={aspectRatio}
          selectedActorId={selectedActorId}
          selection={selection}
          isPlaying={isPlaying}
          localTime={localTime}
          walkPathStep={walkPathStep}
          dragBgMode={dragBgMode && activeTab === 'background'}
          previewCamera={activeTab === 'camera'}
          getLipSyncAmplitude={getLipSyncAmplitude}
          ttsSpeakingActorId={ttsSpeakingActorId}
          onSelectTarget={handleSelectStageTarget}
          onMoveActor={handleMoveActor}
          onMoveMotionTarget={handleMoveMotionTarget}
          onScaleActor={handleScaleActor}
          onChangeBackgroundTransform={handleChangeBackgroundTransform}
          onWalkPathTap={handleWalkPathTap}
          onQuickFlipActor={handleQuickFlipActor}
          onQuickOpenAction={handleQuickOpenAction}
          onQuickDeleteSelected={() => handleDeleteSelection()}
          isCanvasMaximized={isCanvasMaximized}
          onToggleMaximizeCanvas={() => setIsCanvasMaximized((v) => !v)}
        />
      </main>

      {/* Post-Generation AI Rebuild Bar Directly Below Stage */}
      {showPostAiBar && (
        <div
          aria-label="AI Scene Quick Rebuild Controls"
          className="shrink-0 bg-[#131126] border-t border-violet-400/35 px-2.5 sm:px-4 py-1 flex items-center justify-between gap-2 z-20"
        >
          <div className="flex items-center gap-1.5 min-w-0">
            <Sparkles className="w-3.5 h-3.5 text-amber-300 shrink-0" />
            <span className="text-[11px] font-medium text-violet-100 truncate">
              {activeScene.aiPromptText}
            </span>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              disabled={isAiGenerating}
              onClick={() => handleRebuildSceneSame(activeScene.id)}
              className="h-7 px-2.5 rounded-lg bg-violet-500 hover:bg-violet-400 disabled:opacity-50 text-white text-[11px] font-semibold flex items-center gap-1 cursor-pointer whitespace-nowrap"
            >
              <RefreshCw
                className={`w-3 h-3 ${
                  rebuildingSceneId === activeScene.id ? 'animate-spin' : ''
                }`}
              />
              <span>
                {rebuildingSceneId === activeScene.id
                  ? 'Rebuilding...'
                  : '🔄 Rebuild (Same)'}
              </span>
            </button>

            <button
              type="button"
              disabled={isAiGenerating}
              onClick={() => handleEditAndRebuildScene(activeScene.id)}
              className="h-7 px-2.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/35 border border-amber-400/45 disabled:opacity-50 text-amber-200 text-[11px] font-semibold flex items-center gap-1 cursor-pointer whitespace-nowrap"
            >
              <Pencil className="w-3 h-3" />
              <span>✏️ Edit &amp; Rebuild</span>
            </button>

            <button
              type="button"
              onClick={() => setDismissedPostAiBarSceneId(activeScene.id)}
              aria-label="Hide AI quick rebuild bar"
              className="h-7 w-7 rounded-lg hover:bg-white/10 text-slate-400 hover:text-white flex items-center justify-center cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* 3. Center-Playhead Multi-Scene Timeline */}
      <TimelineBar
        scenes={scenes}
        activeSceneId={activeScene.id}
        selectedActorId={selectedActorId}
        selection={selection}
        isPlaying={isPlaying}
        storyElapsed={storyElapsed}
        totalDuration={totalDuration}
        canUndo={undoStack.length > 0}
        canRedo={redoStack.length > 0}
        isFullscreen={isFullscreen}
        noticeText={noticeText}
        rebuildingSceneId={rebuildingSceneId}
        heightPx={layoutMetrics.timelineH}
        minHeightPx={layoutMetrics.minTimelineH}
        maxHeightPx={layoutMetrics.maxTimelineH}
        onChangeHeightPx={(nextH) => {
          hasUserDraggedLayoutRef.current = true;
          setTimelineHeightPx(nextH);
        }}
        isCanvasMaximized={isCanvasMaximized}
        onToggleMaximizeCanvas={() => setIsCanvasMaximized((v) => !v)}
        onUndo={handleUndo}
        onRedo={handleRedo}
        onToggleFullscreen={handleToggleFullscreen}
        onSelectScene={handleSelectScene}
        onSelectTarget={handleSelectTimelineTarget}
        onDeleteTarget={(t) => handleDeleteSelection(t)}
        onScrubTimeline={handleScrubTimeline}
        onOpenAddSceneModal={() => setShowAddSceneModal(true)}
        onDuplicateScene={handleDuplicateScene}
        onReorderScene={handleReorderScene}
        onDeleteScene={handleDeleteScene}
        onRebuildSceneSame={handleRebuildSceneSame}
        onEditAndRebuildScene={handleEditAndRebuildScene}
        onUpdateActorTiming={handleUpdateActorTiming}
        onUpdateSceneDuration={handleUpdateSceneDuration}
        onUpdateDialogueTurnTiming={handleUpdateDialogueTurnTiming}
        onTogglePlayStory={togglePlayStory}
        onStopPlayback={stopPlayback}
      />

      {/* 4. Docked 7-Button Beginner Toolbar & Resizable Tool Drawer */}
      <BottomDock
        activeTab={activeTab}
        scene={activeScene}
        selectedActor={selectedActor}
        selection={selection}
        canDeleteSelected={canDeleteSelected}
        deleteSelectedLabel={deleteSelectedLabel}
        walkPathStep={walkPathStep}
        dragBgMode={dragBgMode && activeTab === 'background'}
        aiTargetScene={aiTargetScene}
        aiPromptDraft={aiPromptDraft}
        aiSelectedCharIds={aiSelectedCharIds}
        aiKeepBackground={aiKeepBackground}
        isAiGenerating={isAiGenerating}
        aiError={aiError}
        onChangeAiPrompt={setAiPromptDraft}
        onAddAiChar={handleAddAiChar}
        onRemoveAiCharAt={handleRemoveAiCharAt}
        onUseStageCast={handleUseStageCast}
        onClearAiCast={handleClearAiCast}
        onToggleAiKeepBackground={() => setAiKeepBackground((v) => !v)}
        onSetAiTargetSceneId={(nextId) => {
          setAiTargetSceneId(nextId);
          setAiKeepBackground(nextId !== null);
        }}
        onSubmitAiDirector={handleSubmitAiDirector}
        onSetActiveTab={handleSetActiveTab}
        onToggleDragBgMode={() => setDragBgMode((v) => !v)}
        onSelectActor={(id) => setSelection({ kind: 'actor', actorId: id })}
        onSpawnCharacter={handleSpawnCharacter}
        onSpawnProp={handleSpawnProp}
        onSpawnCustomSprite={handleSpawnCustomSprite}
        onSpawnAiCharacter={handleSpawnAiCharacter}
        onUpdateScene={handleUpdateActiveScene}
        onUpdateActor={handleUpdateActor}
        onDeleteSelected={() => handleDeleteSelection()}
        onStartWalkPath={() => setWalkPathStep('start')}
        onCancelWalkPath={() => setWalkPathStep(null)}
        onPreviewTTS={handlePreviewTTS}
        previewingTurnId={previewingTurnId}
        onPreviewDialogueTurn={handlePreviewDialogueTurn}
        drawerHeightPx={layoutMetrics.drawerH}
        minDrawerHeightPx={layoutMetrics.minDrawerH}
        maxDrawerHeightPx={layoutMetrics.maxDrawerH}
        onChangeDrawerHeightPx={(nextH) => {
          hasUserDraggedLayoutRef.current = true;
          setDrawerHeightPx(nextH);
        }}
        isDrawerCollapsed={isCanvasMaximized || isDrawerCollapsed}
        onToggleDrawerCollapsed={() => {
          if (isCanvasMaximized) {
            setIsCanvasMaximized(false);
            setIsDrawerCollapsed(false);
          } else {
            setIsDrawerCollapsed((v) => !v);
          }
        }}
      />

      {/* Background Chooser Modal triggered when '+' clicked on Timeline */}
      <SceneBackgroundModal
        open={showAddSceneModal}
        nextSceneNumber={scenes.length + 1}
        onConfirmAddScene={handleConfirmAddScene}
        onClose={() => setShowAddSceneModal(false)}
      />

      {/* Projects & Templates Modal */}
      <NewProjectModal
        open={showNewProjectModal}
        canDismiss={true}
        initialProjectName={projectName}
        initialAspectRatio={aspectRatio}
        savedProjects={savedProjects}
        autoDraft={autoDraft}
        onCreateProject={handleCreateProject}
        onResumeProject={handleResumeProject}
        onDeleteSavedProject={handleDeleteSavedProject}
        onDownloadProjectJson={handleDownloadJson}
        onImportProjectJson={handleImportJson}
        onClose={() => setShowNewProjectModal(false)}
      />

      {/* Standard H.264 + AAC MP4 Video Export Progress & Preview Modal */}
      <ExportModal
        exportState={exportState}
        onCancel={() => {
          exportCancelRef.current?.();
          audioManagerRef.current?.stop();
        }}
        onClose={() =>
          setExportState((prev) => {
            if (prev.downloadUrl) {
              try {
                URL.revokeObjectURL(prev.downloadUrl);
              } catch {
                // ignore
              }
            }
            return {
              ...prev,
              active: false,
              downloadUrl: null,
              errorMessage: null,
            };
          })
        }
      />
    </div>
  );
}

export default App;
