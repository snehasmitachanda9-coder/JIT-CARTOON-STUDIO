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
  let activeSfx = '';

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
    if (typeof activeStep.sfx === 'string') activeSfx = activeStep.sfx.trim();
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

  const poseSpeed =
    activity === 'Run'
      ? Math.max(speed, 1.75)
      : activity === 'Fight / Punch'
        ? Math.max(speed, 1.3)
        : speed;
  const poseTime = localTime * poseSpeed;

  // Deterministic eye blinking (around every 3.4s for 140ms)
  const blinkCycle = (localTime + hashActorSeed(actor.id)) % 3.4;
  const blinkClosed = blinkCycle < 0.14;

  // Strict Lip-Sync: mouth moves ONLY when actively Talk (Lip-Sync) or speaking an active DialogueTurn2D
  const hasDialogueText = dialogue.trim().length > 0;
  const isActivelySpeaking =
    inActiveWindow &&
    (activity === 'Talk (Lip-Sync)' ||
      (isTurnSpeaker && hasDialogueText) ||
      (isTtsSpeaking && sceneHasTurnScript));

  let lipOpen = 0;
  if (isActivelySpeaking) {
    if (
      lipSyncAmplitude >= 0 &&
      (isTurnSpeaker || isTtsSpeaking || Boolean(actor.audio))
    ) {
      lipOpen = clamp(lipSyncAmplitude * 1.32, 0, 1);
    } else {
      lipOpen = Math.max(
        0.08,
        Math.sin(localTime * 13 * speed) * 0.45 +
          Math.cos(localTime * 21 * speed) * 0.35 +
          0.32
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
    activeSfx,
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
  const hasActiveFight =
    !options.isEditing &&
    resolved.some(
      (r) => r.state.inActiveWindow && r.state.activity === 'Fight / Punch'
    );
  if ((!cam && !hasTurnZoom && !hasActiveFight) || !shouldApply) {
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

  // Subtle deterministic impact camera shake during Fight / Punch (Live Play & Export)
  if (hasActiveFight) {
    const impactPulse = Math.max(0, Math.sin(localTime * 15.7));
    if (impactPulse > 0.25) {
      const shakeAmp = 0.0085 * impactPulse;
      cx += Math.sin(localTime * 71.3) * shakeAmp;
      cy += Math.cos(localTime * 59.1) * shakeAmp * 0.78;
      zoom = Math.max(zoom, 1.035);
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

  const activeFighters = resolved.filter(
    (r) =>
      r.actor.actorType === 'character' &&
      r.state.inActiveWindow &&
      r.state.activity === 'Fight / Punch'
  );

  const activeHuggers = resolved.filter(
    (r) =>
      r.actor.actorType === 'character' &&
      r.state.inActiveWindow &&
      r.state.activity === 'Hug'
  );

  // Pair up nearby embracing/kissing characters for warm golden-pink glow & localized heart burst
  const romancePairs: Array<{ mx: number; my: number; span: number; idx: number }> = [];
  for (let i = 0; i < activeHuggers.length; i++) {
    for (let j = i + 1; j < activeHuggers.length; j++) {
      const a = activeHuggers[i];
      const b = activeHuggers[j];
      const dist = Math.hypot(a.cx - b.cx, a.cy - b.cy);
      if (dist < width * 0.24) {
        romancePairs.push({
          mx: (a.cx + b.cx) * 0.5,
          my: (a.cy + b.cy) * 0.5 - height * 0.16,
          span: Math.max(height * 0.18, width * 0.12),
          idx: romancePairs.length,
        });
      }
    }
  }

  for (const rp of romancePairs) {
    ctx.save();
    if (typeof ctx.createRadialGradient === 'function') {
      const pulse = 0.92 + Math.sin(localTime * 3.2 + rp.idx) * 0.08;
      const rad = rp.span * 1.15 * pulse;
      const glow = ctx.createRadialGradient(rp.mx, rp.my, rad * 0.08, rp.mx, rp.my, rad);
      glow.addColorStop(0, 'rgba(251, 113, 133, 0.34)');
      glow.addColorStop(0.55, 'rgba(251, 191, 36, 0.16)');
      glow.addColorStop(1, 'rgba(251, 113, 133, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(rp.mx, rp.my, rad, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = 'rgba(251, 113, 133, 0.18)';
      ctx.beginPath();
      ctx.arc(rp.mx, rp.my, rp.span, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  for (const item of resolved) {
    const { actor, state } = item;
    let drawCx = item.cx;
    const drawCy = item.cy;

    // Recoil jitter if actor is terrified/shocked/defending beside an active attacker
    if (
      !options.isEditing &&
      state.inActiveWindow &&
      (state.activity === 'Scared / Shiver' ||
        state.activity === 'Fight / Punch' ||
        state.expression === 'Surprised' ||
        state.expression === 'Cry')
    ) {
      const hasNearbyAttacker = activeFighters.some(
        (f) => f.actor.id !== actor.id && Math.hypot(f.cx - drawCx, f.cy - drawCy) < width * 0.36
      );
      if (hasNearbyAttacker) {
        const hitPulse = Math.max(0, Math.sin(localTime * 15.7));
        if (
          hitPulse > 0.45 &&
          (state.activity === 'Scared / Shiver' || state.expression === 'Surprised')
        ) {
          const pushDir = activeFighters[0].cx <= drawCx ? 1 : -1;
          drawCx += pushDir * hitPulse * width * 0.012;
        }
      }
    }

    // Silent-Walk enforcement + Conversation turn showBubble toggle
    const showBubble =
      state.dialogue.trim().length > 0 &&
      state.turnShowBubble &&
      state.shouldShowDialogue &&
      (state.isTurnSpeaker || state.inActiveWindow || options.isEditing);

    const worldBounds = drawActor2D(ctx, actor, drawCx, drawCy, width, height, state.flipX, {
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

  // 3b. Dynamic Stage Combat Clash Starburst & Kinetic Sparks between colliding actors
  if (activeFighters.length > 0) {
    const clashPairs: Array<{ mx: number; my: number; label: string; phase: number }> = [];
    for (let i = 0; i < activeFighters.length; i++) {
      const a = activeFighters[i];
      for (const b of resolved) {
        if (b.actor.id === a.actor.id || b.actor.actorType === 'prop') continue;
        if (
          b.state.activity === 'Fight / Punch' &&
          b.actor.id < a.actor.id
        ) {
          continue; // deduplicate mutual fighter pair
        }
        const dist = Math.hypot(a.cx - b.cx, a.cy - b.cy);
        if (dist < width * 0.36) {
          const words = ['CLASH!', 'POW!', 'BAM!', 'CRACK!'];
          const wordIdx = Math.floor((localTime * 3.2 + i) % words.length);
          const customSfx = a.state.activeSfx || b.state.activeSfx;
          clashPairs.push({
            mx: (a.cx + b.cx) * 0.5,
            my: (a.cy + b.cy) * 0.5 - height * 0.16,
            label: customSfx || words[wordIdx],
            phase: customSfx ? Math.PI * 0.5 : localTime * 15.7 + i * 1.1,
          });
        }
      }
    }

    for (const clash of clashPairs) {
      const pulse = Math.max(0, Math.sin(clash.phase));
      if (pulse <= 0.18) continue;
      const rOuter = Math.max(18, Math.min(44, width * 0.042)) * (0.75 + pulse * 0.42);
      const rInner = rOuter * 0.48;
      ctx.save();
      ctx.translate(clash.mx, clash.my);
      ctx.rotate(Math.sin(clash.phase * 0.5) * 0.25);

      // Kinetic speed sparks radiating outward
      ctx.strokeStyle = '#FEF08A';
      ctx.lineWidth = Math.max(2, width * 0.0028);
      ctx.lineCap = 'round';
      for (let s = 0; s < 8; s++) {
        const ang = (s * Math.PI) / 4 + 0.2;
        ctx.beginPath();
        ctx.moveTo(Math.cos(ang) * rOuter * 0.9, Math.sin(ang) * rOuter * 0.9);
        ctx.lineTo(Math.cos(ang) * rOuter * 1.45, Math.sin(ang) * rOuter * 1.45);
        ctx.stroke();
      }

      // Comic jagged impact starburst
      ctx.fillStyle = '#FACC15';
      ctx.strokeStyle = '#DC2626';
      ctx.lineWidth = Math.max(2, width * 0.003);
      ctx.beginPath();
      const spikes = 10;
      for (let k = 0; k < spikes * 2; k++) {
        const ang = (k * Math.PI) / spikes;
        const rad = k % 2 === 0 ? rOuter : rInner;
        const px = Math.cos(ang) * rad;
        const py = Math.sin(ang) * rad;
        if (k === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#991B1B';
      ctx.font = `900 ${Math.max(10, Math.round(rOuter * 0.36))}px "Outfit", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(clash.label, 0, 1);
      ctx.restore();
    }
  }

  // 3c. Localized rising ❤️ hearts between embracing / kissing characters
  if (romancePairs.length > 0) {
    for (const rp of romancePairs) {
      for (let h = 0; h < 5; h++) {
        const phase = (localTime * 0.55 + h * 0.2 + rp.idx * 0.17) % 1;
        const hx = rp.mx + Math.sin(localTime * 2.8 + h * 1.6) * rp.span * 0.32;
        const hy = rp.my - height * 0.05 - phase * height * 0.18;
        const hs = Math.max(7, Math.min(16, width * 0.015)) * (0.75 + Math.sin(phase * Math.PI) * 0.4);
        const alpha = Math.sin(phase * Math.PI) * 0.92;
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.fillStyle = h % 2 === 0 ? '#F43F5E' : '#FB7185';
        ctx.translate(hx, hy);
        ctx.beginPath();
        ctx.moveTo(0, hs * 0.38);
        ctx.bezierCurveTo(-hs * 0.85, -hs * 0.25, -hs * 0.65, -hs * 0.95, 0, -hs * 0.35);
        ctx.bezierCurveTo(hs * 0.65, -hs * 0.95, hs * 0.85, -hs * 0.25, 0, hs * 0.38);
        ctx.fill();
        ctx.restore();
      }
    }
  }

  // 3d. Impact Dust Puffs & "THUD!" Burst on Fall Down + Push Shockwave Arcs
  for (const item of resolved) {
    if (item.actor.actorType === 'prop' || !item.state.inActiveWindow) continue;
    if (item.state.activity === 'Fall Down') {
      const elapsed = localTime - item.state.activeStepStart;
      if (elapsed >= 0 && elapsed <= 1.25) {
        const progress = elapsed / 1.25;
        const fade = Math.max(0, 1 - progress);
        const spread = width * (0.02 + progress * 0.07);
        const dustBaseR = Math.max(10, width * 0.022) * (0.85 + progress * 0.65);

        ctx.save();
        ctx.globalAlpha = fade * 0.78;
        for (let d = 0; d < 6; d++) {
          const side = d % 2 === 0 ? -1 : 1;
          const dx = item.cx + side * (spread + (d * 7) % 18);
          const dy = item.cy - progress * height * 0.035 - (d % 3) * 4;
          const r = dustBaseR * (0.65 + (d % 3) * 0.22);
          ctx.fillStyle = d % 2 === 0 ? '#E2E8F0' : '#CBD5E1';
          ctx.beginPath();
          ctx.arc(dx, dy, r, 0, Math.PI * 2);
          ctx.fill();
        }

        // Ground shockwave ellipse
        ctx.strokeStyle = 'rgba(241, 245, 249, 0.85)';
        ctx.lineWidth = Math.max(1.8, width * 0.0024);
        ctx.beginPath();
        ctx.ellipse(
          item.cx,
          item.cy,
          spread * 1.45,
          Math.max(5, height * 0.024) * (0.8 + progress * 0.5),
          0,
          0,
          Math.PI * 2
        );
        ctx.stroke();

        // Comic "THUD!" burst during initial landing
        if (elapsed <= 0.85) {
          const popScale = Math.min(1, elapsed / 0.14);
          const bx = item.cx;
          const by = item.cy - height * (0.09 + progress * 0.04);
          const br = Math.max(15, width * 0.028) * popScale;
          ctx.translate(bx, by);
          ctx.fillStyle = '#FDE047';
          ctx.strokeStyle = '#DC2626';
          ctx.lineWidth = Math.max(1.8, width * 0.0022);
          ctx.beginPath();
          const pts = 8;
          for (let k = 0; k < pts * 2; k++) {
            const ang = (k * Math.PI) / pts;
            const rad = k % 2 === 0 ? br : br * 0.54;
            const px = Math.cos(ang) * rad;
            const py = Math.sin(ang) * rad * 0.72;
            if (k === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
          ctx.closePath();
          ctx.fill();
          ctx.stroke();

          ctx.fillStyle = '#991B1B';
          ctx.font = `900 ${Math.max(9, Math.round(br * 0.36))}px "Outfit", sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('THUD!', 0, 1);
        }
        ctx.restore();
      }
    } else if (item.state.activity === 'Push') {
      const elapsed = localTime - item.state.activeStepStart;
      if (elapsed >= 0 && elapsed <= 0.9) {
        const shovePulse = Math.max(0, Math.sin(localTime * 6.5));
        if (shovePulse > 0.25) {
          const dir = item.state.flipX ? -1 : 1;
          const px = item.cx + dir * width * 0.042;
          const py = item.cy - height * 0.14;
          ctx.save();
          ctx.globalAlpha = 0.82 * (1 - elapsed / 0.9);
          ctx.strokeStyle = '#FDE047';
          ctx.lineWidth = Math.max(2, width * 0.0028);
          ctx.lineCap = 'round';
          for (let l = -1; l <= 1; l++) {
            ctx.beginPath();
            ctx.moveTo(px, py + l * height * 0.025);
            ctx.lineTo(px + dir * width * 0.032, py + l * height * 0.035);
            ctx.stroke();
          }
          ctx.restore();
        }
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
