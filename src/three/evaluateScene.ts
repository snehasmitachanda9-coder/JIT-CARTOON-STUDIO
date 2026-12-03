import * as THREE from 'three';
import {
  AnimationState,
  getActorBaseTransform,
  MotionPathConfig,
  SceneActor,
  SceneData,
} from '../types/studio';
import { resolveActorMotionPath, sampleMotionCurve } from './motionPath';

export const TRAVEL_ANIMATIONS: ReadonlySet<AnimationState> = new Set<AnimationState>([
  'Walk',
  'Run',
  'Running & Chasing',
  'Run/Chase',
  'Drive/Ride Forward',
  'Driving',
  'Fly in Sky',
  'Flying',
  'Fly',
  'Sail on Water',
  'Swimming',
  'Swim',
]);

export const RUN_ANIMATIONS: ReadonlySet<AnimationState> = new Set<AnimationState>([
  'Run',
  'Running & Chasing',
  'Run/Chase',
]);

const _tmpPos = new THREE.Vector3();
const _tmpTan = new THREE.Vector3();

function shortestAngleLerp(a: number, b: number, t: number): number {
  let diff = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return a + diff * THREE.MathUtils.clamp(t, 0, 1);
}

export interface EvaluatedActorState {
  x: number;
  y: number;
  z: number;
  rotationY: number;
  scale: number;
  activeAnim: AnimationState;
  actInWindow: boolean;
  actProg: number;
  pathProg: number;
  isCurrentlyTraversing: boolean;
  propInWindow: boolean;
  voiceInWindow: boolean;
  gaitRate: number;
  animClockTime: number;
  stridePhase: number | undefined;
  motionPath: MotionPathConfig | null;
}

export interface EvaluateActorOptions {
  localTime: number;
  sceneDuration: number;
  cachedCurve: THREE.Curve<THREE.Vector3> | null;
  cachedCurveLength: number;
  isPlaying: boolean;
  isScrubbing: boolean;
  isExporting: boolean;
  idleClock: number;
}

export function resolveDefaultTravelAnim(
  actor: SceneActor,
  mpSpeed: number
): AnimationState {
  if (actor.actorType === 'vehicle') {
    if (actor.kind === 'helicopter' || actor.kind === 'airplane') return 'Fly in Sky';
    if (actor.kind === 'boat') return 'Sail on Water';
    return 'Drive/Ride Forward';
  }
  if (actor.actorType === 'animal') {
    if (actor.kind === 'bird') return 'Fly';
    if (actor.kind === 'fish') return 'Swim';
    return mpSpeed >= 1.75 ? 'Run/Chase' : 'Walk';
  }
  return mpSpeed >= 1.75 ? 'Run' : 'Walk';
}

export function evaluateActorAtTime(
  actor: SceneActor,
  opts: EvaluateActorOptions
): EvaluatedActorState {
  const safeDur = Math.max(0.5, opts.sceneDuration || 6);
  const localTime = THREE.MathUtils.clamp(opts.localTime, 0, safeDur);
  const isTimelineFrozenAtTime =
    opts.isPlaying || opts.isExporting || opts.isScrubbing || localTime > 0.001;

  const base = getActorBaseTransform(actor);
  let x = base.basePosition[0];
  const y = base.baseElevation;
  let z = base.basePosition[1];
  let rotationY = base.baseRotation;
  const scale = base.baseScale;

  const actStart = actor.startTime ?? 0;
  const actEnd = actor.endTime ?? safeDur;
  const actSpan = Math.max(0.2, actEnd - actStart);
  const actInWindow = localTime >= actStart - 0.001 && localTime <= actEnd + 0.001;
  const actProg = THREE.MathUtils.clamp((localTime - actStart) / actSpan, 0, 1);

  let activeAnim: AnimationState = actInWindow
    ? actor.animation
    : actor.actorType === 'vehicle'
      ? 'Parked'
      : 'Idle';

  const mp = resolveActorMotionPath(actor);
  const mpSpeed = mp ? THREE.MathUtils.clamp(mp.speed ?? 1.0, 0.25, 3.0) : 1.0;

  let pathProg = 0;
  let isCurrentlyTraversing = false;

  if (mp && mp.enabled && opts.cachedCurve && isTimelineFrozenAtTime) {
    pathProg = THREE.MathUtils.clamp(actProg * mpSpeed, 0, 1);
    sampleMotionCurve(opts.cachedCurve, pathProg, _tmpPos, _tmpTan);
    x = _tmpPos.x;
    z = _tmpPos.z;

    if (opts.cachedCurveLength > 0.05) {
      const targetRotY = Math.atan2(_tmpTan.x, _tmpTan.z);
      const arrivedAtEnd = pathProg >= 0.999;
      isCurrentlyTraversing = actInWindow && !arrivedAtEnd && pathProg > 0;

      if (pathProg <= 0.0005) {
        rotationY = base.baseRotation;
      } else {
        const turnBlend = THREE.MathUtils.smoothstep(pathProg / 0.06, 0, 1);
        rotationY = shortestAngleLerp(base.baseRotation, targetRotY, turnBlend);
      }

      if (isCurrentlyTraversing && !TRAVEL_ANIMATIONS.has(actor.animation)) {
        activeAnim = resolveDefaultTravelAnim(actor, mpSpeed);
      } else if (arrivedAtEnd && actInWindow) {
        if (
          activeAnim === 'Walk' ||
          activeAnim === 'Run' ||
          activeAnim === 'Running & Chasing' ||
          activeAnim === 'Run/Chase' ||
          activeAnim === 'Drive/Ride Forward' ||
          activeAnim === 'Driving'
        ) {
          activeAnim = actor.actorType === 'vehicle' ? 'Parked' : 'Idle';
        }
      }
    }
  }

  const propStart = actor.propStartTime ?? 0;
  const propEnd = actor.propEndTime ?? safeDur;
  const propInWindow =
    !isTimelineFrozenAtTime ||
    (localTime >= propStart - 0.001 && localTime <= propEnd + 0.001);

  const voiceStart = actor.voiceStartTime ?? 0;
  const voiceEnd = actor.voiceEndTime ?? safeDur;
  const voiceInWindow =
    !isTimelineFrozenAtTime ||
    (localTime >= voiceStart - 0.001 && localTime <= voiceEnd + 0.001);

  const actorSpeed = THREE.MathUtils.clamp(actor.activitySpeed ?? 1.0, 0.25, 2.5);
  const isMovingGait = TRAVEL_ANIMATIONS.has(activeAnim);
  const gaitRate = isMovingGait && mp ? mpSpeed : actorSpeed;

  const animBaseSec = isTimelineFrozenAtTime
    ? Math.max(0, localTime - actStart)
    : opts.idleClock;
  const animClockTime = animBaseSec * gaitRate;

  let stridePhase: number | undefined;
  if (isMovingGait) {
    const isRunGait = RUN_ANIMATIONS.has(activeAnim);
    const strideLen =
      (actor.actorType === 'animal'
        ? isRunGait
          ? 1.55
          : 1.0
        : isRunGait
          ? 1.72
          : 1.12) * Math.max(0.5, scale);
    const strideFreq = (Math.PI * 2) / strideLen;
    if (isCurrentlyTraversing && opts.cachedCurveLength > 0.05) {
      stridePhase = pathProg * opts.cachedCurveLength * strideFreq;
    } else {
      const virtualSpeed = (isRunGait ? 2.75 : 1.45) * gaitRate;
      stridePhase = animBaseSec * virtualSpeed * strideFreq;
    }
  }

  return {
    x,
    y,
    z,
    rotationY,
    scale,
    activeAnim,
    actInWindow,
    actProg,
    pathProg,
    isCurrentlyTraversing,
    propInWindow,
    voiceInWindow,
    gaitRate,
    animClockTime,
    stridePhase,
    motionPath: mp,
  };
}

export function evaluateCameraZoomAtTime(
  scene: Pick<SceneData, 'duration' | 'cameraZoom' | 'cameraStartTime' | 'cameraEndTime'>,
  localTime: number
): number {
  if (scene.cameraZoom === 'none') return 1;
  const safeDur = Math.max(0.5, scene.duration || 6);
  const camStart = scene.cameraStartTime ?? 0;
  const camEnd = scene.cameraEndTime ?? safeDur;
  const camSpan = Math.max(0.2, camEnd - camStart);
  const camProg = THREE.MathUtils.clamp((localTime - camStart) / camSpan, 0, 1);
  return scene.cameraZoom === 'zoomIn'
    ? THREE.MathUtils.lerp(1.0, 0.62, camProg)
    : THREE.MathUtils.lerp(0.7, 1.25, camProg);
}
