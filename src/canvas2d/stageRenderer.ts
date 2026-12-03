import { draw2DBackground } from './backgrounds2d';
import { ActorBounds, drawActor2D } from './characters2d';
import { drawSceneEffects2D } from './effects2d';
import { Scene2D, SceneActor2D } from '../types/studio2d';

export interface RenderedActorHit {
  actorId: string;
  bounds: ActorBounds;
  corners: Array<{ x: number; y: number }>;
  handleR: number;
}

export interface RenderSceneOptions {
  isEditing: boolean;
  selectedActorId?: string | null;
  pickMotionTarget?: boolean;
  lipSyncAmplitude?: number; // -1 if idle/none, 0..1 when mic/audio active
  isTtsSpeakingActorId?: string | null;
  onCustomImageReady?: () => void;
  /** Optional clock override for live Edit Mode effect preview while timeline is paused */
  effectTime?: number;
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

export function computeActorRuntimeState(
  actor: SceneActor2D,
  localTime: number,
  sceneDuration: number,
  lipSyncAmplitude = -1,
  isTtsSpeaking = false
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

  if (actor.actionCues && actor.actionCues.length > 0) {
    const sorted = actor.actionCues;
    const activeCue =
      sorted.find((c) => localTime >= c.startTime && localTime <= c.endTime) ||
      (localTime < sorted[0].startTime
        ? sorted[0]
        : sorted[sorted.length - 1]);

    const cStart = activeCue.startTime;
    const cEnd = Math.max(cStart + 0.15, activeCue.endTime);
    const sx = clamp(activeCue.x ?? actor.x, 0.04, 0.96);
    const sy = clamp(activeCue.y ?? actor.y, 0.16, 0.97);
    if (
      typeof activeCue.moveToX === 'number' ||
      typeof activeCue.moveToY === 'number'
    ) {
      const rawT =
        localTime <= cStart
          ? 0
          : localTime >= cEnd
            ? 1
            : (localTime - cStart) / (cEnd - cStart);
      const u = clamp(rawT, 0, 1);
      const tx = clamp(activeCue.moveToX ?? sx, 0.04, 0.96);
      const ty = clamp(activeCue.moveToY ?? sy, 0.16, 0.97);
      normX = sx + (tx - sx) * u;
      normY = sy + (ty - sy) * u;
    } else {
      normX = sx;
      normY = sy;
    }

    if (typeof activeCue.flipX === 'boolean') {
      flipX = activeCue.flipX;
    }
    activity = inActiveWindow ? activeCue.activity : 'Idle';
    if (activeCue.expression) expression = activeCue.expression;
    if (typeof activeCue.dialogue === 'string') dialogue = activeCue.dialogue;
  } else if (
    actor.hasMotionPath &&
    typeof actor.moveToX === 'number' &&
    typeof actor.moveToY === 'number'
  ) {
    const span = Math.max(0.15, end - start);
    const rawT =
      localTime <= start ? 0 : localTime >= end ? 1 : (localTime - start) / span;
    const u = clamp(rawT, 0, 1);
    const tx = clamp(actor.moveToX, 0.04, 0.96);
    const ty = clamp(actor.moveToY, 0.16, 0.97);
    normX = normX + (tx - normX) * u;
    normY = normY + (ty - normY) * u;
    if (inActiveWindow && Math.abs(tx - actor.x) > 0.015) {
      flipX = tx < actor.x;
    }
  }

  const poseTime = localTime * speed;

  // Deterministic eye blinking (around every 3.4s for 140ms)
  const blinkCycle = (localTime + hashActorSeed(actor.id)) % 3.4;
  const blinkClosed = blinkCycle < 0.14;

  // Lip-sync opening (audio analyzer > active TTS > Talk animation phoneme waves)
  let lipOpen = 0;
  if (lipSyncAmplitude >= 0 && inActiveWindow) {
    lipOpen = clamp(lipSyncAmplitude * 1.25, 0, 1);
  } else if (
    inActiveWindow &&
    (isTtsSpeaking ||
      activity === 'Talk (Lip-Sync)' ||
      (dialogue.trim().length > 0 && actor.audio))
  ) {
    lipOpen = Math.max(
      0,
      Math.sin(localTime * 13 * speed) * 0.45 +
        Math.cos(localTime * 21 * speed) * 0.35 +
        0.25
    );
  }

  return {
    normX,
    normY,
    flipX,
    activity,
    expression,
    dialogue,
    poseTime,
    blinkClosed,
    lipOpen,
    inActiveWindow,
  };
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

  // 1. Background (illustrated scene or uploaded image)
  draw2DBackground(
    ctx,
    width,
    height,
    scene.backgroundId,
    scene.customBackground,
    options.effectTime ?? localTime,
    options.onCustomImageReady
  );

  // 2. Motion Path Guides (ONLY when editing selected actor)
  if (options.isEditing && options.selectedActorId) {
    const sel = scene.actors.find((a) => a.id === options.selectedActorId);
    if (
      sel &&
      sel.hasMotionPath &&
      typeof sel.moveToX === 'number' &&
      typeof sel.moveToY === 'number'
    ) {
      const ax = sel.x * width;
      const ay = sel.y * height;
      const bx = sel.moveToX * width;
      const by = sel.moveToY * height;

      ctx.save();
      ctx.strokeStyle = '#38BDF8';
      ctx.lineWidth = Math.max(2, width * 0.003);
      ctx.setLineDash([8, 6]);
      ctx.beginPath();
      ctx.moveTo(ax, ay);
      ctx.lineTo(bx, by);
      ctx.stroke();
      ctx.setLineDash([]);

      // Start Point A & End Point B markers
      ctx.fillStyle = '#38BDF8';
      ctx.beginPath();
      ctx.arc(ax, ay, 6, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#F59E0B';
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(bx, by, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#0F172A';
      ctx.font = '700 10px "Plus Jakarta Sans", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('B', bx, by);
      ctx.restore();
    }
  }

  // 3. Depth-sorted Actors (characters & props)
  const resolved = scene.actors.map((actor) => {
    const state = computeActorRuntimeState(
      actor,
      localTime,
      scene.duration,
      options.lipSyncAmplitude ?? -1,
      options.isTtsSpeakingActorId === actor.id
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

  const hits: RenderedActorHit[] = [];
  let selectedDrawBox: {
    bx0: number;
    by0: number;
    bx1: number;
    by1: number;
    corners: Array<{ x: number; y: number }>;
    handleR: number;
  } | null = null;

  for (const item of resolved) {
    const { actor, state, cx, cy } = item;
    const showBubble =
      state.dialogue.trim().length > 0 &&
      (state.inActiveWindow || options.isEditing);

    const bounds = drawActor2D(ctx, actor, cx, cy, width, height, state.flipX, {
      activity: state.activity,
      expression: state.expression,
      poseTime: state.poseTime,
      blinkClosed: state.blinkClosed,
      lipOpen: state.lipOpen,
      showBubble,
      dialogueText: state.dialogue,
      onCustomImageReady: options.onCustomImageReady,
    });

    const pad = 7;
    const handleR = Math.max(7, Math.min(11, width * 0.015));
    const bx0 = bounds.x - pad;
    const by0 = bounds.y - pad;
    const bx1 = bounds.x + bounds.w + pad;
    const by1 = bounds.y + bounds.h + pad;
    const corners = [
      { x: bx0, y: by0 },
      { x: bx1, y: by0 },
      { x: bx0, y: by1 },
      { x: bx1, y: by1 },
    ];

    hits.push({
      actorId: actor.id,
      bounds,
      corners,
      handleR,
    });

    if (options.isEditing && options.selectedActorId === actor.id) {
      selectedDrawBox = { bx0, by0, bx1, by1, corners, handleR };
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

  return hits;
}
