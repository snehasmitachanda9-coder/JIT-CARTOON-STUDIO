import { draw2DBackground } from './backgrounds2d';
import { ActorBounds, drawActor2D } from './characters2d';
import { drawSceneEffects2D } from './effects2d';
import {
  DialogueTurn2D,
  Scene2D,
  SceneActor2D,
  SelectionTarget,
} from '../types/studio2d';
import { findActiveDialogueTurn } from '../utils/dialogueScript';
import { computeWalkDurationSec } from '../utils/sceneDuration';

export interface RenderedActorHit {
  actorId: string;
  bounds: ActorBounds;
  corners: Array<{ x: number; y: number }>;
  handleR: number;
  motionEndPoint?: { x: number; y: number; r: number };
}

export interface ComputedCamera2D {
  zoom: number;
  cx: number;
  cy: number;
}

export interface RenderSceneOptions {
  isEditing: boolean;
  selectedActorId?: string | null;
  selection?: SelectionTarget | null;
  pickMotionTarget?: boolean;
  lipSyncAmplitude?: number; // -1 if idle/none, 0..1 when mic/audio active
  isTtsSpeakingActorId?: string | null;
  onCustomImageReady?: () => void;
  /** Optional clock override for live Edit Mode effect preview while timeline is paused */
  effectTime?: number;
  /** Preview camera zoom/pan framing inside Edit Mode (e.g. while Camera drawer is open) */
  previewCamera?: boolean;
  /** Optional callback receiving the active camera viewport transform */
  onCameraComputed?: (cam: ComputedCamera2D) => void;
}

function hashActorSeed(id: string): number {
  let h = 0;
  for (let i = 0; i < id.length; i++) {
    h = (h * 31 + id.charCodeAt(i)) % 1000;
  }
  return (h / 1000) * 3.1;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / Math.max(0.0001, edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

export function computeActorRuntimeState(
  actor: SceneActor2D,
  localTime: number,
  sceneDuration: number,
  lipSyncAmplitude = -1,
  isTtsSpeaking = false,
  activeDialogueTurn?: DialogueTurn2D | null,
  sceneHasTurnScript = false
) {
  const start = actor.startTime ?? 0;
  const end = actor.endTime ?? sceneDuration;
  const inActiveWindow = localTime >= start && localTime <= end;
  const speed = clamp(actor.speed || 1, 0.4, 3);

  let normX = clamp(actor.x, 0.04, 0.96);
  let normY = clamp(actor.y, 0.16, 0.97);
  let flipX = Boolean(actor.flipX);
  let activity = inActiveWindow ? actor.activity : 'Idle';
  let expression = actor.expression;
  let dialogue = actor.dialogue;
  let handItem = actor.handItem ?? null;
  let activeStepStart = start;
  let activeStepEnd = end;
  let isMovingOnPath = false;

  if (actor.steps && actor.steps.length > 0) {
    const sorted = [...actor.steps].sort((a, b) => a.startTime - b.startTime);
    const activeStep =
      sorted.find((s) => localTime >= s.startTime && localTime <= s.endTime) ||
      (localTime < sorted[0].startTime
        ? sorted[0]
        : [...sorted].reverse().find((s) => localTime >= s.endTime) ||
          sorted[sorted.length - 1]);

    const sStart = activeStep.startTime;
    const sEnd = Math.max(sStart + 0.05, activeStep.endTime);
    activeStepStart = sStart;
    activeStepEnd = sEnd;

    const rawT =
      localTime <= sStart
        ? 0
        : localTime >= sEnd
          ? 1
          : (localTime - sStart) / (sEnd - sStart);
    const u = clamp(rawT, 0, 1);

    const sx = clamp(activeStep.fromX, 0.04, 0.96);
    const sy = clamp(activeStep.fromY, 0.16, 0.97);
    const tx = clamp(activeStep.toX, 0.04, 0.96);
    const ty = clamp(activeStep.toY, 0.16, 0.97);

    normX = sx + (tx - sx) * u;
    normY = sy + (ty - sy) * u;
    isMovingOnPath =
      Math.hypot(tx - sx, ty - sy) > 0.015 &&
      localTime >= sStart &&
      u < 1;

    if (typeof activeStep.flipX === 'boolean') {
      flipX = activeStep.flipX;
    } else if (Math.abs(tx - sx) > 0.015) {
      flipX = tx < sx;
    }

    activity = inActiveWindow ? activeStep.activity : 'Idle';
    const isLastStep = activeStep === sorted[sorted.length - 1];
    if (
      isLastStep &&
      u >= 1 &&
      localTime > sEnd &&
      (activity === 'Walk' || activity === 'Run')
    ) {
      activity = 'Idle';
    }
    if (activeStep.expression) expression = activeStep.expression;
    if (typeof activeStep.dialogue === 'string') dialogue = activeStep.dialogue;
    if (activeStep.handItem !== undefined) handItem = activeStep.handItem;
  } else if (
    actor.hasMotionPath &&
    typeof actor.moveToX === 'number' &&
    typeof actor.moveToY === 'number'
  ) {
    const span = Math.max(0.15, end - start);
    const tx = clamp(actor.moveToX, 0.04, 0.96);
    const ty = clamp(actor.moveToY, 0.16, 0.97);
    const walkSpan = computeWalkDurationSec(normX, normY, tx, ty, speed);
    const moveSpan = walkSpan > 0 ? Math.max(0.15, Math.min(span, walkSpan)) : span;
    const rawT = localTime <= start ? 0 : (localTime - start) / moveSpan;
    const u = clamp(rawT, 0, 1);
    const hasDist = Math.hypot(tx - normX, ty - normY) > 0.015;
    normX = normX + (tx - normX) * u;
    normY = normY + (ty - normY) * u;
    isMovingOnPath = inActiveWindow && hasDist && u < 1;

    if (inActiveWindow && Math.abs(tx - actor.x) > 0.015) {
      flipX = tx < actor.x;
    }
    if (
      u >= 1 &&
      localTime > start + 0.05 &&
      (activity === 'Walk' || activity === 'Run')
    ) {
      activity = 'Idle';
    }
  }

  const isTurnSpeaker = Boolean(activeDialogueTurn && activeDialogueTurn.actorId === actor.id);
  let turnShowBubble = true;
  if (sceneHasTurnScript) {
    if (isTurnSpeaker && activeDialogueTurn) {
      dialogue = activeDialogueTurn.text;
      turnShowBubble = Boolean(activeDialogueTurn.showBubble);
      activeStepStart = activeDialogueTurn.startTime;
      activeStepEnd = activeDialogueTurn.endTime;
    } else {
      dialogue = '';
      turnShowBubble = false;
    }
  }

  const isWalkingOrRunning =
    activity === 'Walk' || activity === 'Run' || (isMovingOnPath && activity !== 'Fly' && activity !== 'Drive');
  const speechTiming = actor.speechTiming ?? 'standingStill';
  const shouldShowDialogue = isTurnSpeaker
    ? true
    : speechTiming === 'whileWalking'
      ? true
      : !isWalkingOrRunning;

  const poseTime = localTime * speed;

  // Deterministic eye blinking (around every 3.4s for 140ms)
  const blinkCycle = (localTime + hashActorSeed(actor.id)) % 3.4;
  const blinkClosed = blinkCycle < 0.14;

  // Lip-sync opening strictly respects speechTiming & active dialogue turn rules
  let lipOpen = 0;
  if ((inActiveWindow || isTurnSpeaker) && shouldShowDialogue) {
    if (lipSyncAmplitude >= 0 && (isTurnSpeaker || isTtsSpeaking || dialogue.trim().length > 0 || activity === 'Talk (Lip-Sync)' || Boolean(actor.audio))) {
      lipOpen = clamp(lipSyncAmplitude * 1.32, 0, 1);
    } else if (
      isTurnSpeaker ||
      isTtsSpeaking ||
      activity === 'Talk (Lip-Sync)' ||
      (dialogue.trim().length > 0 && Boolean(actor.audio))
    ) {
      lipOpen = Math.max(
        0,
        Math.sin(localTime * 13 * speed) * 0.45 +
          Math.cos(localTime * 21 * speed) * 0.35 +
          0.25
      );
    } else if (dialogue.trim().length > 0) {
      // Gentle natural lip movement when showing text while standing / acting
      lipOpen =
        Math.max(
          0,
          Math.sin(localTime * 11 * speed) * 0.32 +
            Math.cos(localTime * 18 * speed) * 0.24 +
            0.16
        );
    }
  }

  return {
    normX,
    normY,
    flipX,
    activity,
    expression,
    dialogue,
    handItem,
    poseTime,
    blinkClosed,
    lipOpen,
    inActiveWindow,
    shouldShowDialogue,
    turnShowBubble,
    isTurnSpeaker,
    isWalkingOrRunning,
    speechTiming,
    activeStepStart,
    activeStepEnd,
  };
}

export function computeSceneCamera(
  scene: Scene2D,
  localTime: number,
  resolved: Array<{
    actor: SceneActor2D;
    state: ReturnType<typeof computeActorRuntimeState>;
  }>,
  options: RenderSceneOptions,
  activeDialogueTurn?: DialogueTurn2D | null
): ComputedCamera2D {
  const cam = scene.camera;
  const shouldApply = !options.isEditing || Boolean(options.previewCamera);
  const hasTurnZoom = Boolean(
    activeDialogueTurn?.closeUpZoom && activeDialogueTurn.text.trim().length > 0
  );
  if ((!cam && !hasTurnZoom) || !shouldApply) {
    return { zoom: 1, cx: 0.5, cy: 0.5 };
  }

  const dur = Math.max(0.5, scene.duration);
  const u = clamp(localTime / dur, 0, 1);
  const ease = u * u * (3 - 2 * u);

  const baseZoom = clamp(cam?.zoom ?? 1, 1, 2.4);
  const baseCx = clamp(cam?.focusX ?? 0.5, 0.08, 0.92);
  const baseCy = clamp(cam?.focusY ?? 0.5, 0.14, 0.86);

  let zoom = baseZoom;
  let cx = baseCx;
  let cy = baseCy;

  const shots = scene.cameraShots;
  if (shots && shots.length > 0) {
    const sortedShots = [...shots].sort((a, b) => a.startTime - b.startTime);
    let activeIdx = sortedShots.findIndex(
      (s) => localTime >= s.startTime && localTime <= s.endTime
    );
    if (activeIdx < 0) {
      activeIdx =
        localTime < sortedShots[0].startTime ? 0 : sortedShots.length - 1;
    }
    const shot = sortedShots[activeIdx];
    const prevShot = activeIdx > 0 ? sortedShots[activeIdx - 1] : null;

    const resolveShotFrame = (sh: typeof shot) => {
      let fZoom = clamp(sh.zoom ?? 1, 1, 2.4);
      let fCx = clamp(sh.focusX ?? 0.5, 0.08, 0.92);
      let fCy = clamp(sh.focusY ?? 0.5, 0.14, 0.86);

      if (
        typeof sh.focusActorIndex === 'number' &&
        sh.focusActorIndex >= 0 &&
        scene.actors[sh.focusActorIndex]
      ) {
        const targetActor = scene.actors[sh.focusActorIndex];
        const rtMatch = resolved.find((r) => r.actor.id === targetActor.id);
        if (rtMatch) {
          fCx = clamp(rtMatch.state.normX, 0.1, 0.9);
          fCy = clamp(
            rtMatch.state.normY - 0.14 * (rtMatch.actor.scale || 1),
            0.18,
            0.82
          );
        }
      }

      const span = Math.max(0.25, sh.endTime - sh.startTime);
      const su = clamp((localTime - sh.startTime) / span, 0, 1);
      const sEase = su * su * (3 - 2 * su);

      if (sh.preset === 'zoomIn') {
        fZoom = 1 + (Math.max(1.35, fZoom) - 1) * sEase;
      } else if (sh.preset === 'zoomOut') {
        const zStart = Math.max(1.35, fZoom);
        fZoom = zStart - (zStart - 1) * sEase;
      } else if (sh.preset === 'panLeftToRight') {
        fZoom = Math.max(1.2, fZoom);
        fCx = 0.28 + 0.44 * sEase;
      } else if (sh.preset === 'panRightToLeft') {
        fZoom = Math.max(1.2, fZoom);
        fCx = 0.72 - 0.44 * sEase;
      }
      return { zoom: fZoom, cx: fCx, cy: fCy };
    };

    const targetFrame = resolveShotFrame(shot);
    const blend = smoothstep(shot.startTime, shot.startTime + 0.35, localTime);
    if (prevShot && blend < 0.999) {
      const prevFrame = resolveShotFrame(prevShot);
      zoom = prevFrame.zoom + (targetFrame.zoom - prevFrame.zoom) * blend;
      cx = prevFrame.cx + (targetFrame.cx - prevFrame.cx) * blend;
      cy = prevFrame.cy + (targetFrame.cy - prevFrame.cy) * blend;
    } else {
      zoom = targetFrame.zoom;
      cx = targetFrame.cx;
      cy = targetFrame.cy;
    }
  } else if (cam) {
    switch (cam.preset) {
      case 'wide': {
        zoom = 1;
        cx = 0.5;
        cy = 0.5;
        break;
      }
      case 'closeup': {
        zoom = Math.max(1.45, baseZoom > 1.05 ? baseZoom : 1.6);
        cx = baseCx;
        cy = baseCy;
        break;
      }
      case 'panLeftToRight': {
        zoom = Math.max(1.25, baseZoom > 1.05 ? baseZoom : 1.38);
        cx = 0.26 + (0.74 - 0.26) * ease;
        cy = baseCy;
        break;
      }
      case 'panRightToLeft': {
        zoom = Math.max(1.25, baseZoom > 1.05 ? baseZoom : 1.38);
        cx = 0.74 + (0.26 - 0.74) * ease;
        cy = baseCy;
        break;
      }
      case 'zoomIn': {
        const targetZ = Math.max(1.4, baseZoom > 1.05 ? baseZoom : 1.65);
        zoom = 1 + (targetZ - 1) * ease;
        cx = 0.5 + (baseCx - 0.5) * ease;
        cy = 0.5 + (baseCy - 0.5) * ease;
        break;
      }
      case 'zoomOut': {
        const startZ = Math.max(1.4, baseZoom > 1.05 ? baseZoom : 1.65);
        zoom = startZ - (startZ - 1) * ease;
        cx = baseCx + (0.5 - baseCx) * ease;
        cy = baseCy + (0.5 - baseCy) * ease;
        break;
      }
    }
  }

  // Smooth Auto Close-Up on whichever character is actively speaking
  if (cam?.autoFocusSpeaker || hasTurnZoom) {
    const turnSpeaker = activeDialogueTurn
      ? resolved.find((r) => r.actor.id === activeDialogueTurn.actorId)
      : undefined;

    const ttsTarget = options.isTtsSpeakingActorId
      ? resolved.find(
          (r) =>
            r.actor.id === options.isTtsSpeakingActorId &&
            (r.state.inActiveWindow || r.state.isTurnSpeaker) &&
            r.state.shouldShowDialogue
        )
      : undefined;

    const speakingCandidates = resolved.filter(
      (r) =>
        (r.state.inActiveWindow || r.state.isTurnSpeaker) &&
        r.state.shouldShowDialogue &&
        (r.state.dialogue.trim().length > 0 ||
          r.state.activity === 'Talk (Lip-Sync)' ||
          Boolean(r.actor.audio))
    );

    const activeSpeaker = turnSpeaker || ttsTarget || speakingCandidates[0];
    if (activeSpeaker) {
      const s0 = activeSpeaker.state.activeStepStart;
      const s1 = activeSpeaker.state.activeStepEnd;
      const inWeight =
        s0 <= 0.05
          ? smoothstep(0, 0.35, Math.max(0.18, localTime))
          : smoothstep(s0 - 0.25, s0 + 0.35, localTime);
      const outWeight =
        s1 >= dur - 0.05
          ? 1
          : 1 - smoothstep(s1 - 0.3, s1 + 0.25, localTime);
      const speakerWeight = clamp(
        ttsTarget ? Math.max(inWeight * outWeight, 0.94) : inWeight * outWeight,
        0,
        1
      );

      if (speakerWeight > 0.01) {
        const focusZoom = Math.max(zoom, 1.5);
        const actorScale = activeSpeaker.actor.scale || 1;
        const targetX = clamp(activeSpeaker.state.normX, 0.1, 0.9);
        const targetY = clamp(
          activeSpeaker.state.normY - 0.16 * actorScale,
          0.18,
          0.82
        );
        zoom = zoom + (focusZoom - zoom) * speakerWeight;
        cx = cx + (targetX - cx) * speakerWeight;
        cy = cy + (targetY - cy) * speakerWeight;
      }
    }
  }

  zoom = clamp(zoom, 1, 2.5);
  const halfSpan = 0.5 / zoom;
  cx = clamp(cx, halfSpan, 1 - halfSpan);
  cy = clamp(cy, halfSpan, 1 - halfSpan);

  return { zoom, cx, cy };
}

export function renderSceneAtTime(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  scene: Scene2D,
  localTime: number,
  options: RenderSceneOptions
): RenderedActorHit[] {
  ctx.clearRect(0, 0, width, height);

  const sceneHasTurnScript = Boolean(scene.dialogueTurns && scene.dialogueTurns.length > 0);
  const activeDialogueTurn = sceneHasTurnScript
    ? findActiveDialogueTurn(scene.dialogueTurns, localTime)
    : null;

  // Resolve actor runtime states first so Auto Close-Up Camera knows who is speaking
  const resolved = scene.actors.map((actor) => {
    const state = computeActorRuntimeState(
      actor,
      localTime,
      scene.duration,
      options.lipSyncAmplitude ?? -1,
      options.isTtsSpeakingActorId === actor.id,
      activeDialogueTurn,
      sceneHasTurnScript
    );
    return {
      actor,
      state,
      cx: state.normX * width,
      cy: state.normY * height,
    };
  });

  // Sort back-to-front by Y coordinate so closer actors naturally overlap background actors
  resolved.sort((a, b) => a.cy - b.cy);

  const camera = computeSceneCamera(
    scene,
    localTime,
    resolved,
    options,
    activeDialogueTurn
  );
  options.onCameraComputed?.(camera);

  const hasCameraTransform =
    camera.zoom > 1.001 ||
    Math.abs(camera.cx - 0.5) > 0.001 ||
    Math.abs(camera.cy - 0.5) > 0.001;

  const toScreenPoint = (wx: number, wy: number) =>
    hasCameraTransform
      ? {
          x: (wx - camera.cx * width) * camera.zoom + width / 2,
          y: (wy - camera.cy * height) * camera.zoom + height / 2,
        }
      : { x: wx, y: wy };

  const toScreenRect = (r: { x: number; y: number; w: number; h: number }) => {
    if (!hasCameraTransform) return r;
    const tl = toScreenPoint(r.x, r.y);
    return {
      x: tl.x,
      y: tl.y,
      w: r.w * camera.zoom,
      h: r.h * camera.zoom,
    };
  };

  ctx.save();
  if (hasCameraTransform) {
    ctx.translate(width / 2, height / 2);
    ctx.scale(camera.zoom, camera.zoom);
    ctx.translate(-camera.cx * width, -camera.cy * height);
  }

  // 1. Background (illustrated scene or uploaded image with resizable/movable transform)
  draw2DBackground(
    ctx,
    width,
    height,
    scene.backgroundId,
    scene.customBackground,
    options.effectTime ?? localTime,
    options.onCustomImageReady,
    scene.backgroundTransform
  );

  // 2. A -> B Motion Path Guides (when editing selected actor with Walk Path / Walk / Run active)
  let activeMotionEndPoint:
    | { actorId: string; x: number; y: number; r: number }
    | undefined;
  if (options.isEditing && options.selectedActorId) {
    const sel = scene.actors.find((a) => a.id === options.selectedActorId);
    const hasPath = Boolean(
      sel &&
        sel.hasMotionPath &&
        typeof sel.moveToX === 'number' &&
        typeof sel.moveToY === 'number'
    );
    if (sel && hasPath) {
      const ax = sel.x * width;
      const ay = sel.y * height;
      const bx = (sel.moveToX as number) * width;
      const by = (sel.moveToY as number) * height;
      const isPathFocused = options.selection?.kind === 'walkPath';

      ctx.save();
      ctx.strokeStyle = isPathFocused ? '#FACC15' : '#38BDF8';
      ctx.lineWidth = Math.max(2.5, width * 0.0038);
      ctx.setLineDash([8, 5]);
      ctx.beginPath();
      ctx.moveTo(ax, ay);
      ctx.lineTo(bx, by);
      ctx.stroke();
      ctx.setLineDash([]);

      // Directional arrowhead near B
      const dist = Math.hypot(bx - ax, by - ay);
      if (dist > 18) {
        const ang = Math.atan2(by - ay, bx - ax);
        const arrowLen = Math.max(9, Math.min(14, width * 0.018));
        const tipX = bx - Math.cos(ang) * 14;
        const tipY = by - Math.sin(ang) * 14;
        ctx.fillStyle = isPathFocused ? '#FACC15' : '#38BDF8';
        ctx.beginPath();
        ctx.moveTo(tipX, tipY);
        ctx.lineTo(
          tipX - Math.cos(ang - 0.48) * arrowLen,
          tipY - Math.sin(ang - 0.48) * arrowLen
        );
        ctx.lineTo(
          tipX - Math.cos(ang + 0.48) * arrowLen,
          tipY - Math.sin(ang + 0.48) * arrowLen
        );
        ctx.closePath();
        ctx.fill();
      }

      // Start Point A marker at feet
      ctx.fillStyle = '#0EA5E9';
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(ax, ay, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#FFFFFF';
      ctx.font = '800 9px "Plus Jakarta Sans", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('A', ax, ay + 0.5);

      // Bright Draggable Destination Point B marker
      const br = Math.max(12, Math.min(16, width * 0.022));
      ctx.shadowColor = isPathFocused
        ? 'rgba(250, 204, 21, 0.85)'
        : 'rgba(245, 158, 11, 0.75)';
      ctx.shadowBlur = 10;
      ctx.fillStyle = isPathFocused ? '#FACC15' : '#F59E0B';
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(bx, by, br, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.shadowBlur = 0;

      ctx.fillStyle = '#0F172A';
      ctx.font = '800 11px "Plus Jakarta Sans", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('B', bx, by + 0.5);
      ctx.restore();

      activeMotionEndPoint = { actorId: sel.id, x: bx, y: by, r: br };
    }
  }

  const hits: RenderedActorHit[] = [];
  let selectedDrawBox: {
    bx0: number;
    by0: number;
    bx1: number;
    by1: number;
    corners: Array<{ x: number; y: number }>;
    handleR: number;
  } | null = null;
  let selectedSubBox: { x: number; y: number; w: number; h: number; color: string } | null =
    null;

  for (const item of resolved) {
    const { actor, state, cx, cy } = item;
    // Silent-Walk enforcement + Conversation turn showBubble toggle
    const showBubble =
      state.dialogue.trim().length > 0 &&
      state.turnShowBubble &&
      state.shouldShowDialogue &&
      (state.isTurnSpeaker || state.inActiveWindow || options.isEditing);

    const worldBounds = drawActor2D(ctx, actor, cx, cy, width, height, state.flipX, {
      activity: state.activity,
      expression: state.expression,
      poseTime: state.poseTime,
      blinkClosed: state.blinkClosed,
      lipOpen: state.lipOpen,
      showBubble,
      dialogueText: state.dialogue,
      handItem: state.handItem,
      textStyle: actor.textStyle,
      onCustomImageReady: options.onCustomImageReady,
    });

    const pad = 7;
    const handleR = Math.max(7, Math.min(11, width * 0.015));
    const bx0 = worldBounds.x - pad;
    const by0 = worldBounds.y - pad;
    const bx1 = worldBounds.x + worldBounds.w + pad;
    const by1 = worldBounds.y + worldBounds.h + pad;
    const worldCorners = [
      { x: bx0, y: by0 },
      { x: bx1, y: by0 },
      { x: bx0, y: by1 },
      { x: bx1, y: by1 },
    ];

    const screenRect = toScreenRect(worldBounds);
    const screenBounds: ActorBounds = {
      ...screenRect,
      bubbleBounds: worldBounds.bubbleBounds
        ? toScreenRect(worldBounds.bubbleBounds)
        : undefined,
      handBounds: worldBounds.handBounds
        ? toScreenRect(worldBounds.handBounds)
        : undefined,
    };

    const screenMp =
      activeMotionEndPoint?.actorId === actor.id
        ? {
            ...toScreenPoint(activeMotionEndPoint.x, activeMotionEndPoint.y),
            r: activeMotionEndPoint.r * camera.zoom,
          }
        : undefined;

    hits.push({
      actorId: actor.id,
      bounds: screenBounds,
      corners: worldCorners.map((c) => toScreenPoint(c.x, c.y)),
      handleR: handleR * camera.zoom,
      motionEndPoint: screenMp,
    });

    if (options.isEditing && options.selectedActorId === actor.id) {
      const selKind = options.selection?.kind ?? 'actor';
      if (selKind === 'speech' && worldBounds.bubbleBounds) {
        selectedSubBox = {
          ...worldBounds.bubbleBounds,
          color: '#34D399',
        };
      } else if (selKind === 'handItem' && worldBounds.handBounds) {
        selectedSubBox = {
          ...worldBounds.handBounds,
          color: '#38BDF8',
        };
      } else if (selKind !== 'walkPath') {
        selectedDrawBox = { bx0, by0, bx1, by1, corners: worldCorners, handleR };
      }
    }
  }

  // 4. Scene Atmospheric & Particle Effects (live 60fps in stage + deterministic in 1080p export)
  if (scene.effects && scene.effects.length > 0) {
    drawSceneEffects2D(
      ctx,
      width,
      height,
      scene.effects,
      scene.effectIntensity ?? 0.85,
      options.effectTime ?? localTime
    );
  }

  // 5. Crisp Glowing Selection Box & 4 Corner Resize Handles above effects strictly while editing
  if (selectedDrawBox) {
    const { bx0, by0, bx1, by1, corners, handleR } = selectedDrawBox;
    ctx.save();
    ctx.shadowColor = 'rgba(245, 158, 11, 0.72)';
    ctx.shadowBlur = 12;
    ctx.strokeStyle = '#F59E0B';
    ctx.lineWidth = Math.max(2, width * 0.003);
    ctx.strokeRect(bx0, by0, bx1 - bx0, by1 - by0);
    ctx.shadowBlur = 0;

    for (const corner of corners) {
      ctx.fillStyle = '#FFFFFF';
      ctx.strokeStyle = '#F59E0B';
      ctx.lineWidth = Math.max(2, width * 0.0032);
      ctx.beginPath();
      ctx.arc(corner.x, corner.y, handleR, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }

  if (selectedSubBox) {
    ctx.save();
    ctx.shadowColor = selectedSubBox.color;
    ctx.shadowBlur = 10;
    ctx.strokeStyle = selectedSubBox.color;
    ctx.lineWidth = Math.max(2, width * 0.0032);
    ctx.setLineDash([6, 4]);
    ctx.strokeRect(
      selectedSubBox.x - 4,
      selectedSubBox.y - 4,
      selectedSubBox.w + 8,
      selectedSubBox.h + 8
    );
    ctx.restore();
  }

  ctx.restore();
  return hits;
}
