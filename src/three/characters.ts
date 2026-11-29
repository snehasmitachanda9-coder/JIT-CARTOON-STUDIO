import * as THREE from 'three';
import {
  AnimationState,
  CharacterKind,
  FacialExpression,
  HeldItemAttachment,
  SceneActor,
} from '../types/studio';
import {
  applyHandheldTransform,
  buildHandheldAttachmentObject,
  disposeObjectTree,
} from './handhelds';
import {
  buildHighDetail3DModel,
  SculptedHumanoidParts,
} from './highDetailModelBuilder';
import {
  createContactShadowTexture,
  createSpeechBubbleTexture,
} from './proceduralTextures';

export interface CharacterRig {
  kind: CharacterKind;
  root: THREE.Group;
  parts: SculptedHumanoidParts;
  bodyPivot: THREE.Group;
  leftHandMount: THREE.Group;
  rightHandMount: THREE.Group;
  selectionRing: THREE.Mesh;
  speechSprite: THREE.Sprite;
  sleepZzzGroup: THREE.Group;
  sleepSprites: THREE.Sprite[];
  cryTearGroup: THREE.Group;
  cryDrops: THREE.Mesh[];
  lastAnimation: AnimationState;
  transitionElapsed: number;
  lastDialogue: string;
  lastLeftItemSig: string;
  lastRightItemSig: string;
  leftItemObj: THREE.Group | null;
  rightItemObj: THREE.Group | null;
  headHeight: number;
  jumpPhaseOffset: number;
  readyPromise: Promise<void>;
}

let sharedShadowTex: THREE.CanvasTexture | null = null;
function getShadowTex(): THREE.CanvasTexture {
  if (!sharedShadowTex) {
    sharedShadowTex = createContactShadowTexture();
  }
  return sharedShadowTex;
}

let sharedZzzTex: THREE.CanvasTexture | null = null;
function getZzzTex(): THREE.CanvasTexture {
  if (!sharedZzzTex) {
    const canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 128;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.clearRect(0, 0, 128, 128);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = '900 78px system-ui, -apple-system, sans-serif';
      ctx.lineWidth = 10;
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.85)';
      ctx.strokeText('Z', 64, 66);
      const grad = ctx.createLinearGradient(0, 18, 0, 110);
      grad.addColorStop(0, '#bae6fd');
      grad.addColorStop(1, '#38bdf8');
      ctx.fillStyle = grad;
      ctx.fillText('Z', 64, 66);
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.userData.sharedResource = true;
    sharedZzzTex = tex;
  }
  return sharedZzzTex;
}

function createSleepZzzParticles(): { group: THREE.Group; sprites: THREE.Sprite[] } {
  const group = new THREE.Group();
  group.visible = false;
  const sprites: THREE.Sprite[] = [];
  const tex = getZzzTex();
  for (let i = 0; i < 3; i++) {
    const mat = new THREE.SpriteMaterial({
      map: tex,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
    });
    const sp = new THREE.Sprite(mat);
    sp.scale.set(0.24, 0.24, 1);
    sp.raycast = () => {};
    group.add(sp);
    sprites.push(sp);
  }
  return { group, sprites };
}

function createCryTearParticles(): { group: THREE.Group; drops: THREE.Mesh[] } {
  const group = new THREE.Group();
  group.visible = false;
  const drops: THREE.Mesh[] = [];
  const geo = new THREE.SphereGeometry(0.021, 10, 10);
  for (let i = 0; i < 4; i++) {
    const mat = new THREE.MeshPhysicalMaterial({
      color: 0x38bdf8,
      emissive: 0x0ea5e9,
      emissiveIntensity: 0.28,
      roughness: 0.08,
      metalness: 0.04,
      clearcoat: 1.0,
      transparent: true,
      opacity: 0.92,
    });
    const drop = new THREE.Mesh(geo, mat);
    drop.scale.set(0.75, 1.5, 0.75);
    drop.raycast = () => {};
    group.add(drop);
    drops.push(drop);
  }
  return { group, drops };
}

function createSelectionRing(): THREE.Mesh {
  const geo = new THREE.RingGeometry(0.46, 0.56, 36);
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.MeshBasicMaterial({
    color: 0xf59e0b,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.92,
    depthWrite: false,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.y = 0.025;
  mesh.visible = false;
  mesh.raycast = () => {};
  return mesh;
}

function createContactShadow(radius = 0.48): THREE.Mesh {
  const geo = new THREE.PlaneGeometry(radius * 2, radius * 2);
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.MeshBasicMaterial({
    map: getShadowTex(),
    transparent: true,
    opacity: 0.52,
    depthWrite: false,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.y = 0.015;
  mesh.raycast = () => {};
  return mesh;
}

function createSpeechSprite(yPos: number): THREE.Sprite {
  const mat = new THREE.SpriteMaterial({
    transparent: true,
    depthTest: true,
    depthWrite: false,
  });
  const sprite = new THREE.Sprite(mat);
  sprite.position.set(0, yPos, 0);
  sprite.scale.set(2.1, 0.9, 1);
  sprite.visible = false;
  return sprite;
}

function enableCharacterShadows(group: THREE.Object3D): void {
  group.traverse((obj) => {
    const m = obj as THREE.Mesh;
    if (!m.isMesh) return;
    if (m.userData?.isOutline || m.userData?.isHitProxy) return;
    if (m.geometry.type !== 'RingGeometry' && m.geometry.type !== 'PlaneGeometry') {
      m.castShadow = true;
      m.receiveShadow = true;
    }
  });
}

export function updateSpeechBubble(rig: CharacterRig, dialogue: string): void {
  const trimmed = dialogue.trim();
  if (trimmed === rig.lastDialogue) return;
  rig.lastDialogue = trimmed;

  const mat = rig.speechSprite.material as THREE.SpriteMaterial;
  if (mat.map) {
    mat.map.dispose();
    mat.map = null;
  }

  if (!trimmed) {
    rig.speechSprite.visible = false;
    return;
  }

  const { texture, aspect } = createSpeechBubbleTexture(trimmed);
  mat.map = texture;
  mat.needsUpdate = true;
  const h = 0.88;
  rig.speechSprite.scale.set(h * aspect, h, 1);
  rig.speechSprite.position.y = rig.headHeight + 0.5;
  rig.speechSprite.visible = true;
}

export function updateCharacterAccentColor(rig: CharacterRig, hexColor: string): void {
  for (const mesh of rig.parts.accentMeshes) {
    const mat = mesh.material as THREE.MeshStandardMaterial;
    if (mat?.color) {
      mat.color.set(hexColor);
    }
    if (rig.kind === 'robot' && mat?.emissive) {
      mat.emissive.set(hexColor);
    }
  }
}

function getHeldItemSig(item?: HeldItemAttachment | null): string {
  if (!item || item.itemKind === 'none') return 'none';
  return `${item.itemKind}|${item.imageDataUrl || ''}|${item.glbUrl || ''}|${Boolean(item.removeBg)}|${item.customBlueprint?.id || ''}`;
}

export function syncCharacterHeldItems(
  rig: CharacterRig,
  leftItem?: HeldItemAttachment | null,
  rightItem?: HeldItemAttachment | null
): void {
  const leftSig = getHeldItemSig(leftItem);
  if (leftSig !== rig.lastLeftItemSig) {
    rig.lastLeftItemSig = leftSig;
    if (rig.leftItemObj) {
      rig.leftHandMount.remove(rig.leftItemObj);
      disposeObjectTree(rig.leftItemObj);
      rig.leftItemObj = null;
    }
    if (leftItem && leftItem.itemKind !== 'none') {
      const obj = buildHandheldAttachmentObject(leftItem);
      rig.leftHandMount.add(obj);
      rig.leftItemObj = obj;
    }
  } else if (rig.leftItemObj && leftItem) {
    applyHandheldTransform(rig.leftItemObj, leftItem);
  }

  const rightSig = getHeldItemSig(rightItem);
  if (rightSig !== rig.lastRightItemSig) {
    rig.lastRightItemSig = rightSig;
    if (rig.rightItemObj) {
      rig.rightHandMount.remove(rig.rightItemObj);
      disposeObjectTree(rig.rightItemObj);
      rig.rightItemObj = null;
    }
    if (rightItem && rightItem.itemKind !== 'none') {
      const obj = buildHandheldAttachmentObject(rightItem);
      rig.rightHandMount.add(obj);
      rig.rightItemObj = obj;
    }
  } else if (rig.rightItemObj && rightItem) {
    applyHandheldTransform(rig.rightItemObj, rightItem);
  }
}

export function createCharacterRig(
  kind: CharacterKind,
  accentColor: string,
  appearance?: {
    facialHairOverride?: SceneActor['facialHairOverride'];
    eyewearOverride?: SceneActor['eyewearOverride'];
  }
): CharacterRig {
  const built = buildHighDetail3DModel({
    mode: 'character',
    characterKind: kind,
    accentColor,
    facialHairOverride: appearance?.facialHairOverride,
    eyewearOverride: appearance?.eyewearOverride,
  });

  if (built.mode !== 'character') {
    throw new Error(`Expected character build output for ${kind}`);
  }

  const parts = built.humanoid;
  const root = new THREE.Group();
  root.add(parts.bodyPivot);

  // Invisible raycast proxy cylinder sized to character height for reliable stage clicking & dragging
  const hitH = Math.max(1.65, parts.headHeight);
  const hitProxy = new THREE.Mesh(
    new THREE.CylinderGeometry(0.38, 0.38, hitH, 8),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  hitProxy.position.y = hitH * 0.5;
  hitProxy.userData.isHitProxy = true;
  root.add(hitProxy);

  const selectionRing = createSelectionRing();
  const shadow = createContactShadow(kind === 'robot' ? 0.5 : 0.46);
  const speechSprite = createSpeechSprite(parts.headHeight + 0.5);
  const sleepZzz = createSleepZzzParticles();
  const cryTear = createCryTearParticles();
  parts.headPivot.add(cryTear.group);
  root.add(shadow, selectionRing, speechSprite, sleepZzz.group);

  enableCharacterShadows(parts.bodyPivot);

  return {
    kind,
    root,
    parts,
    bodyPivot: parts.bodyPivot,
    leftHandMount: parts.leftHandMount,
    rightHandMount: parts.rightHandMount,
    selectionRing,
    speechSprite,
    sleepZzzGroup: sleepZzz.group,
    sleepSprites: sleepZzz.sprites,
    cryTearGroup: cryTear.group,
    cryDrops: cryTear.drops,
    lastAnimation: 'Idle',
    transitionElapsed: 0.25,
    lastDialogue: '',
    lastLeftItemSig: 'none',
    lastRightItemSig: 'none',
    leftItemObj: null,
    rightItemObj: null,
    headHeight: parts.headHeight,
    jumpPhaseOffset: Math.random() * Math.PI * 2,
    readyPromise: Promise.resolve(),
  };
}

export function updateCharacterAnimation(
  rig: CharacterRig,
  animation: AnimationState,
  expression: FacialExpression,
  elapsed: number,
  delta: number,
  lipSyncLevel: number,
  autoLipSyncActive: boolean,
  scrubMode = false,
  speedMultiplier = 1.0,
  stridePhase?: number
): void {
  const p = rig.parts;
  const safeDelta = Math.min(Math.max(delta, 0.001), 0.06);

  // Track activity switches to smoothly blend over ~0.2s without abrupt snaps
  if (animation !== rig.lastAnimation) {
    rig.lastAnimation = animation;
    rig.transitionElapsed = 0;
  } else {
    rig.transitionElapsed = Math.min(1.0, rig.transitionElapsed + safeDelta);
  }

  const blendEase = THREE.MathUtils.smoothstep(rig.transitionElapsed / 0.2, 0, 1);
  const baseK = scrubMode
    ? 1
    : 1 - Math.exp(-THREE.MathUtils.lerp(11.5, 17.5, blendEase) * safeDelta);
  const t = elapsed + rig.jumpPhaseOffset * 0.25;
  const paceAmp = THREE.MathUtils.clamp(0.78 + speedMultiplier * 0.22, 0.75, 1.32);

  // Default relaxed standing pose: natural downward arms (±0.18 rad), subtle elbow bend
  let bodyY = p.baseBodyY;
  let bodyRotX = 0;
  let bodyRotY = 0;
  let bodyRotZ = 0;

  let headRotX = 0;
  let headRotY = 0;
  let headRotZ = 0;

  let lArmX = 0;
  let lArmZ = -0.18;
  let rArmX = 0;
  let rArmZ = 0.18;
  let lForeX = -0.14;
  let rForeX = -0.14;
  let lForeZ = 0;
  let rForeZ = 0;

  let lLegX = 0;
  let rLegX = 0;
  let lLegZ = 0;
  let rLegZ = 0;
  let lKneeX = 0;
  let rKneeX = 0;

  let isSleepingPose = false;
  let isCryingPose = false;
  let chewingPulse = 0;

  switch (animation) {
    case 'Idle': {
      const breath = Math.sin(t * 2.1);
      bodyY = p.baseBodyY + breath * 0.014;
      headRotX = Math.sin(t * 1.25) * 0.032;
      headRotY = Math.sin(t * 0.72) * 0.075;
      lArmZ = -0.18 - breath * 0.018;
      rArmZ = 0.18 + breath * 0.018;
      lForeX = -0.16 - breath * 0.02;
      rForeX = -0.16 - breath * 0.02;
      break;
    }

    case 'Talk (Lip-Sync)': {
      const breath = Math.sin(t * 2.1);
      const g = Math.sin(t * 3.6);
      const g2 = Math.cos(t * 2.5);
      bodyY = p.baseBodyY + breath * 0.016;
      bodyRotY = Math.sin(t * 1.6) * 0.06;
      headRotX = Math.sin(t * 4.2) * 0.065;
      headRotY = Math.sin(t * 1.9) * 0.12;
      headRotZ = Math.cos(t * 2.1) * 0.04;
      rArmX = -0.45 + g * 0.22;
      rArmZ = 0.24 + Math.max(0, g) * 0.12;
      rForeX = -0.78 + g2 * 0.28;
      rForeZ = -0.12;
      lArmX = -0.24 - g * 0.14;
      lArmZ = -0.22 - Math.max(0, -g) * 0.08;
      lForeX = -0.52 - g2 * 0.18;
      break;
    }

    case 'Walk': {
      const phase = stridePhase !== undefined ? stridePhase : t * 5.6;
      const sw = Math.sin(phase);
      const cosP = Math.cos(phase);
      // 1:1 distance-synced stride: swing leg bends knee upward cleanly, planted leg stays straight
      bodyY = p.baseBodyY + Math.abs(cosP) * 0.048 * paceAmp;
      bodyRotX = 0.055 * paceAmp;
      bodyRotY = sw * 0.085;
      bodyRotZ = sw * 0.025;
      lLegX = -sw * 0.56 * paceAmp;
      rLegX = sw * 0.56 * paceAmp;
      lKneeX = Math.max(0, cosP) * 0.65 * Math.min(1.15, paceAmp);
      rKneeX = Math.max(0, -cosP) * 0.65 * Math.min(1.15, paceAmp);
      // Opposite arms counterbalance legs naturally
      lArmX = sw * 0.46 * paceAmp;
      rArmX = -sw * 0.46 * paceAmp;
      lArmZ = -0.17;
      rArmZ = 0.17;
      lForeX = -0.22 - Math.max(0, -sw) * 0.24;
      rForeX = -0.22 - Math.max(0, sw) * 0.24;
      headRotY = -sw * 0.045;
      headRotX = Math.abs(cosP) * 0.03;
      break;
    }

    case 'Run':
    case 'Running & Chasing': {
      const phase = stridePhase !== undefined ? stridePhase : t * 9.8;
      const sw = Math.sin(phase);
      const cosP = Math.cos(phase);
      bodyY = p.baseBodyY + Math.abs(cosP) * 0.095 * paceAmp;
      bodyRotX = Math.min(0.3, 0.2 * paceAmp);
      bodyRotY = sw * 0.14;
      bodyRotZ = sw * 0.04;
      lLegX = -sw * 0.85 * Math.min(1.18, paceAmp);
      rLegX = sw * 0.85 * Math.min(1.18, paceAmp);
      lKneeX = 0.12 + Math.max(0, cosP) * 0.92;
      rKneeX = 0.12 + Math.max(0, -cosP) * 0.92;
      lArmX = sw * 0.78 * Math.min(1.18, paceAmp);
      rArmX = -sw * 0.78 * Math.min(1.18, paceAmp);
      lArmZ = -0.2;
      rArmZ = 0.2;
      lForeX = -1.16;
      rForeX = -1.16;
      headRotX = -0.08;
      headRotY = -sw * 0.06;
      break;
    }

    case 'Waving Hand (হাত নাড়ানো)':
    case 'Royal Wave': {
      const waveFreq = animation === 'Royal Wave' ? 4.8 : 7.2;
      const wv = Math.sin(t * waveFreq);
      bodyY = p.baseBodyY + Math.sin(t * 2.4) * 0.018;
      bodyRotZ = -0.04;
      rArmX = -0.22;
      rArmZ = 2.18 + wv * 0.14;
      rForeX = -0.32;
      rForeZ = wv * 0.48;
      lArmZ = -0.2;
      lForeX = -0.18;
      headRotZ = -0.09;
      headRotY = 0.1;
      break;
    }

    case 'Clapping (হাততালি)': {
      const clapWave = (Math.sin(t * 12) + 1) * 0.5;
      const clapImpact = Math.pow(clapWave, 1.45);
      bodyY = p.baseBodyY + Math.abs(Math.sin(t * 6)) * 0.035;
      bodyRotX = 0.05;
      lArmX = -1.04;
      rArmX = -1.04;
      lArmZ = THREE.MathUtils.lerp(-0.1, 0.3, clapImpact);
      rArmZ = THREE.MathUtils.lerp(0.1, -0.3, clapImpact);
      lForeX = -0.78;
      rForeX = -0.78;
      lForeZ = THREE.MathUtils.lerp(-0.08, 0.22, clapImpact);
      rForeZ = THREE.MathUtils.lerp(0.08, -0.22, clapImpact);
      headRotX = Math.sin(t * 6) * 0.07;
      break;
    }

    case 'Pointing / Beckoning (ইশারা)': {
      const beck = Math.sin(t * 4.6);
      rArmX = -1.38 + beck * 0.08;
      rArmZ = 0.1;
      rForeX = -0.12 + beck * 0.16;
      headRotY = -0.14;
      headRotX = -0.04;
      break;
    }

    case 'Fighting': {
      // Alternates left jab, right cross, and high front kick cleanly
      const cyc = (t * 1.45) % 3;
      bodyY = p.baseBodyY - 0.05 + Math.abs(Math.sin(t * 6)) * 0.04;
      bodyRotX = 0.1;
      lLegZ = -0.14;
      rLegZ = 0.14;
      if (cyc < 1.0) {
        const pEnv = Math.sin(cyc * Math.PI);
        bodyRotY = 0.28 * pEnv;
        lArmX = -1.42 * pEnv - 0.9 * (1 - pEnv);
        lForeX = THREE.MathUtils.lerp(-1.35, -0.08, pEnv);
        rArmX = -1.1;
        rForeX = -1.45;
        lLegX = -0.26;
        rLegX = 0.26;
        lKneeX = 0.34;
        rKneeX = 0.28;
      } else if (cyc < 2.0) {
        const pEnv = Math.sin((cyc - 1.0) * Math.PI);
        bodyRotY = -0.3 * pEnv;
        rArmX = -1.45 * pEnv - 0.9 * (1 - pEnv);
        rForeX = THREE.MathUtils.lerp(-1.35, -0.08, pEnv);
        lArmX = -1.1;
        lForeX = -1.45;
        lLegX = -0.28;
        rLegX = 0.24;
        lKneeX = 0.32;
        rKneeX = 0.3;
      } else {
        const kEnv = Math.sin((cyc - 2.0) * Math.PI);
        bodyRotX = -0.14 * kEnv;
        bodyRotY = -0.18 * kEnv;
        rLegX = THREE.MathUtils.lerp(0.2, -1.42, kEnv);
        rKneeX = THREE.MathUtils.lerp(0.32, 0.24, kEnv);
        lLegX = -0.15;
        lKneeX = 0.24;
        lArmX = -1.12;
        rArmX = -1.12;
        lForeX = -1.42;
        rForeX = -1.42;
      }
      break;
    }

    case 'Playing Football': {
      const kick = Math.sin(t * 4.6);
      bodyY = p.baseBodyY + Math.abs(Math.sin(t * 4.6)) * 0.065;
      bodyRotY = kick * 0.16;
      rLegX = -kick * 0.88;
      rKneeX = Math.max(0, kick) * 0.72;
      lLegX = kick * 0.34;
      lArmX = kick * 0.58;
      lArmZ = -0.38;
      rArmX = -kick * 0.48;
      rArmZ = 0.38;
      lForeX = -0.45;
      rForeX = -0.45;
      break;
    }

    case 'Playing Cricket': {
      const swing = Math.sin(t * 4.2);
      bodyRotY = -0.38 + swing * 0.62;
      bodyRotX = 0.12;
      lArmX = -0.92 + swing * 0.54;
      rArmX = -0.92 + swing * 0.54;
      lArmZ = 0.18;
      rArmZ = -0.18;
      lForeX = -0.62;
      rForeX = -0.62;
      lKneeX = 0.26;
      rKneeX = 0.26;
      bodyY = p.baseBodyY - 0.04;
      break;
    }

    case 'Swimming': {
      const st = t * 5.2;
      bodyRotX = 1.4;
      bodyRotZ = Math.sin(st) * 0.18;
      bodyY = Math.max(0.28, p.baseBodyY * 0.55) + Math.sin(st * 0.6) * 0.06;
      headRotX = -0.78;
      headRotY = Math.sin(st) * 0.12;
      lArmX = -st;
      rArmX = -st + Math.PI;
      lArmZ = -0.25;
      rArmZ = 0.25;
      lForeX = -0.35;
      rForeX = -0.35;
      lLegX = Math.sin(st * 2) * 0.36;
      rLegX = -Math.sin(st * 2) * 0.36;
      lKneeX = Math.max(0, Math.cos(st * 2)) * 0.32;
      rKneeX = Math.max(0, -Math.cos(st * 2)) * 0.32;
      break;
    }

    case 'Flying':
    case 'Fly':
    case 'Fly in Sky': {
      const gl = t * 2.4;
      bodyY = p.baseBodyY + 0.88 + Math.sin(gl) * 0.18;
      bodyRotX = 1.16 + Math.cos(gl) * 0.06;
      bodyRotZ = Math.sin(t * 1.5) * 0.16;
      headRotX = -0.68;
      rArmX = -2.75;
      rArmZ = 0.16;
      lArmX = -0.25;
      lArmZ = -0.35;
      lForeX = -0.2;
      rForeX = -0.12;
      lLegX = 0.18 + Math.sin(t * 3.5) * 0.08;
      rLegX = 0.14 - Math.sin(t * 3.5) * 0.08;
      lKneeX = 0.22;
      rKneeX = 0.16;
      break;
    }

    case 'Driving':
    case 'Drive/Ride Forward': {
      const steer = Math.sin(t * 2.8) * 0.16;
      const roadVib = Math.sin(t * 18) * 0.01;
      bodyY = Math.max(0.24, p.baseBodyY * 0.44) + roadVib;
      bodyRotX = 0.05;
      lLegX = -1.42;
      rLegX = -1.42;
      lKneeX = 1.42;
      rKneeX = 1.42;
      lArmX = -1.02 + steer * 0.35;
      rArmX = -1.02 - steer * 0.35;
      lArmZ = 0.12;
      rArmZ = -0.12;
      lForeX = -0.58;
      rForeX = -0.58;
      lForeZ = steer;
      rForeZ = steer;
      headRotY = steer * 0.4;
      break;
    }

    case 'Reading Books': {
      lArmX = -0.78;
      rArmX = -0.78;
      lArmZ = 0.22;
      rArmZ = -0.22;
      lForeX = -0.78;
      rForeX = -0.78;
      headRotX = 0.3 + Math.sin(t * 1.6) * 0.04;
      headRotY = Math.sin(t * 0.9) * 0.08;
      break;
    }

    case 'Using Mobile Phone': {
      rArmX = -0.72;
      rArmZ = -0.05;
      rForeX = -0.96;
      headRotX = 0.34;
      headRotY = Math.sin(t * 1.4) * 0.07;
      break;
    }

    case 'Sleeping & Waking Up': {
      const cyc = (t * 0.18) % 1;
      if (cyc < 0.72) {
        isSleepingPose = true;
        const breath = Math.sin(t * 1.8);
        bodyRotX = -Math.PI / 2 + 0.04;
        bodyY = Math.max(0.18, p.baseBodyY * 0.34) + breath * 0.012;
        headRotZ = 0.16;
        headRotX = 0.08;
        lArmX = -0.22;
        rArmX = -0.22;
        lArmZ = -0.14;
        rArmZ = 0.14;
        lForeX = -0.35;
        rForeX = -0.35;
      } else {
        const wakeU = (cyc - 0.72) / 0.28;
        const stretch = Math.sin(wakeU * Math.PI);
        bodyRotX = THREE.MathUtils.lerp(-Math.PI / 2, 0, Math.min(1, wakeU * 1.5));
        bodyY = THREE.MathUtils.lerp(Math.max(0.18, p.baseBodyY * 0.34), p.baseBodyY, Math.min(1, wakeU * 1.5));
        lArmZ = -0.2 - stretch * 1.75;
        rArmZ = 0.2 + stretch * 1.75;
        headRotX = -0.15 * stretch;
      }
      break;
    }

    case 'Sit': {
      const breath = Math.sin(t * 2.0);
      bodyY = Math.max(0.22, p.baseBodyY * 0.42) + breath * 0.01;
      lLegX = -1.48;
      rLegX = -1.48;
      lKneeX = 1.48;
      rKneeX = 1.48;
      lArmX = -0.38;
      rArmX = -0.38;
      lForeX = -0.62;
      rForeX = -0.62;
      headRotY = Math.sin(t * 1.1) * 0.1;
      break;
    }

    case 'Jump': {
      // Anticipation crouch -> Airborne knee tuck -> Soft landing absorption
      const cyc = (t * 0.92) % 1;
      if (cyc < 0.2) {
        const u = cyc / 0.2;
        const crouch = Math.sin(u * Math.PI * 0.5);
        bodyY = p.baseBodyY - crouch * 0.11;
        bodyRotX = crouch * 0.18;
        lLegX = -crouch * 0.42;
        rLegX = -crouch * 0.42;
        lKneeX = crouch * 0.76;
        rKneeX = crouch * 0.76;
        lArmX = crouch * 0.52;
        rArmX = crouch * 0.52;
      } else if (cyc < 0.78) {
        const u = (cyc - 0.2) / 0.58;
        const arc = Math.sin(u * Math.PI);
        bodyY = p.baseBodyY + arc * 0.74;
        bodyRotX = (0.5 - u) * 0.16;
        lArmZ = -0.3 - arc * 1.5;
        rArmZ = 0.3 + arc * 1.5;
        lArmX = -arc * 0.25;
        rArmX = -arc * 0.25;
        lLegX = -arc * 0.42;
        rLegX = -arc * 0.42;
        lKneeX = arc * 0.78;
        rKneeX = arc * 0.78;
      } else {
        const u = (cyc - 0.78) / 0.22;
        const absorb = Math.sin(u * Math.PI);
        bodyY = p.baseBodyY - absorb * 0.1;
        bodyRotX = absorb * 0.14;
        lLegX = -absorb * 0.35;
        rLegX = -absorb * 0.35;
        lKneeX = absorb * 0.64;
        rKneeX = absorb * 0.64;
      }
      break;
    }

    case 'Dance': {
      const beat = Math.sin(t * 6.5);
      const bounce = Math.abs(Math.cos(t * 6.5));
      bodyY = p.baseBodyY - 0.03 + bounce * 0.13;
      bodyRotY = Math.sin(t * 3.25) * 0.28;
      bodyRotZ = beat * 0.09;
      lArmX = beat * 0.58;
      rArmX = -beat * 0.58;
      lArmZ = -0.45 - bounce * 0.55;
      rArmZ = 0.45 + bounce * 0.55;
      lForeX = -0.78;
      rForeX = -0.78;
      lForeZ = beat * 0.28;
      rForeZ = -beat * 0.28;
      lLegX = beat * 0.28;
      rLegX = -beat * 0.28;
      lLegZ = -0.06;
      rLegZ = 0.06;
      lKneeX = Math.max(0, -beat) * 0.44;
      rKneeX = Math.max(0, beat) * 0.44;
      headRotZ = -beat * 0.14;
      break;
    }

    case 'Laugh': {
      const ch = Math.abs(Math.sin(t * 11));
      bodyY = p.baseBodyY + ch * 0.06;
      bodyRotX = -0.14 - ch * 0.04;
      headRotX = -0.2 - ch * 0.12;
      headRotZ = Math.sin(t * 5.5) * 0.06;
      lArmX = -0.52;
      rArmX = -0.52;
      lArmZ = -0.22;
      rArmZ = 0.22;
      lForeX = -0.92 - ch * 0.22;
      rForeX = -0.92 - ch * 0.22;
      break;
    }

    case 'Cry': {
      isCryingPose = true;
      const sob = Math.sin(t * 8.5);
      bodyY = p.baseBodyY - 0.035 + Math.abs(sob) * 0.025;
      bodyRotX = 0.14;
      headRotX = 0.28 + Math.abs(sob) * 0.05;
      headRotZ = sob * 0.09;
      lArmX = -1.24;
      rArmX = -1.24;
      lArmZ = 0.16;
      rArmZ = -0.16;
      lForeX = -1.24;
      rForeX = -1.24;
      lForeZ = 0.22;
      rForeZ = -0.22;
      break;
    }

    case 'Eat': {
      const bite = (Math.sin(t * 4.2) + 1) * 0.5;
      chewingPulse = Math.max(0, Math.sin(t * 10.5)) * (1 - bite * 0.4);
      rArmX = -0.68 - bite * 0.52;
      rArmZ = 0.1 - bite * 0.18;
      rForeX = -0.78 - bite * 0.85;
      rForeZ = -0.24 * bite;
      lArmX = -0.35;
      lForeX = -0.55;
      headRotX = 0.14 + bite * 0.1;
      break;
    }

    case 'Angry': {
      const stomp = Math.max(0, Math.sin(t * 5.2));
      const shake = Math.sin(t * 14);
      bodyY = p.baseBodyY - 0.02 + stomp * 0.03;
      bodyRotX = 0.12;
      bodyRotY = -0.14;
      // Left fist planted on hip, right fist shaking forward + foot stomp
      lArmX = 0.14;
      lArmZ = -0.52;
      lForeX = -1.12;
      lForeZ = 0.42;
      rArmX = -1.08 + shake * 0.18;
      rArmZ = 0.18;
      rForeX = -0.95 + shake * 0.2;
      rLegX = -stomp * 0.44;
      rKneeX = stomp * 0.54;
      lLegZ = -0.08;
      rLegZ = 0.08;
      headRotX = 0.1;
      headRotZ = shake * 0.04;
      break;
    }

    case 'Scared': {
      const shiver = Math.sin(t * 22);
      bodyY = p.baseBodyY - 0.08;
      bodyRotX = -0.12 + shiver * 0.025;
      headRotZ = shiver * 0.045;
      headRotX = -0.08;
      lArmX = -0.88;
      rArmX = -0.88;
      lArmZ = -0.16;
      rArmZ = 0.16;
      lForeX = -1.24;
      rForeX = -1.24;
      lLegX = -0.22;
      rLegX = -0.22;
      lKneeX = 0.36;
      rKneeX = 0.36;
      break;
    }

    case 'Farming/Digging': {
      const dig = Math.sin(t * 4.0);
      bodyRotX = 0.24 + dig * 0.18;
      lArmX = -0.78 + dig * 0.48;
      rArmX = -0.78 + dig * 0.48;
      lForeX = -0.42;
      rForeX = -0.42;
      lKneeX = 0.26;
      rKneeX = 0.26;
      bodyY = p.baseBodyY - 0.04;
      break;
    }

    case 'Medical Checkup': {
      rArmX = -0.95 + Math.sin(t * 3.0) * 0.16;
      rForeX = -0.45;
      lArmX = -0.32;
      lForeX = -0.52;
      headRotX = 0.1;
      break;
    }

    case 'Cooking/Stirring': {
      const stirX = Math.sin(t * 6.0) * 0.2;
      const stirZ = Math.cos(t * 6.0) * 0.2;
      rArmX = -0.82 + stirX;
      rArmZ = 0.14 + stirZ;
      rForeX = -0.65;
      lArmX = -0.55;
      lForeX = -0.75;
      break;
    }

    case 'Magic Spell Cast': {
      const cast = Math.sin(t * 5.0);
      bodyY = p.baseBodyY + Math.abs(cast) * 0.065;
      rArmX = -1.35 + cast * 0.28;
      rArmZ = 0.3 + Math.cos(t * 5.0) * 0.22;
      rForeX = -0.25;
      lArmZ = -0.42;
      lArmX = -0.4;
      headRotX = -0.1;
      break;
    }

    default: {
      bodyY = p.baseBodyY + Math.sin(t * 2) * 0.015;
    }
  }

  // Expression posture micro-accents when standing Idle
  if (animation === 'Idle') {
    if (expression === 'Angry') {
      lArmZ = -0.42;
      rArmZ = 0.42;
      lForeX = -0.85;
      rForeX = -0.85;
      headRotX = 0.08;
    } else if (expression === 'Surprised') {
      bodyRotX = -0.06;
      lArmZ = -0.32;
      rArmZ = 0.32;
      lForeX = -0.55;
      rForeX = -0.55;
    }
  }

  // Gentle elder posture stoop (Grandpa / Grandma) while keeping gaze level
  const baseStoop = p.elderStoop || 0;
  if (
    baseStoop > 0 &&
    animation !== 'Swimming' &&
    animation !== 'Sleeping & Waking Up' &&
    animation !== 'Flying' &&
    animation !== 'Fly' &&
    animation !== 'Fly in Sky'
  ) {
    bodyRotX += baseStoop;
    headRotX -= baseStoop * 0.65;
  }

  // Apply body & limb pose smoothly
  p.bodyPivot.position.y = THREE.MathUtils.lerp(p.bodyPivot.position.y, bodyY, baseK);
  p.bodyPivot.rotation.x = THREE.MathUtils.lerp(p.bodyPivot.rotation.x, bodyRotX, baseK);
  p.bodyPivot.rotation.y = THREE.MathUtils.lerp(p.bodyPivot.rotation.y, bodyRotY, baseK);
  p.bodyPivot.rotation.z = THREE.MathUtils.lerp(p.bodyPivot.rotation.z, bodyRotZ, baseK);

  p.headPivot.rotation.x = THREE.MathUtils.lerp(p.headPivot.rotation.x, headRotX, baseK);
  p.headPivot.rotation.y = THREE.MathUtils.lerp(p.headPivot.rotation.y, headRotY, baseK);
  p.headPivot.rotation.z = THREE.MathUtils.lerp(p.headPivot.rotation.z, headRotZ, baseK);

  p.leftArmPivot.rotation.x = THREE.MathUtils.lerp(p.leftArmPivot.rotation.x, lArmX, baseK);
  p.leftArmPivot.rotation.z = THREE.MathUtils.lerp(p.leftArmPivot.rotation.z, lArmZ, baseK);
  p.rightArmPivot.rotation.x = THREE.MathUtils.lerp(p.rightArmPivot.rotation.x, rArmX, baseK);
  p.rightArmPivot.rotation.z = THREE.MathUtils.lerp(p.rightArmPivot.rotation.z, rArmZ, baseK);
  p.leftForearmPivot.rotation.x = THREE.MathUtils.lerp(p.leftForearmPivot.rotation.x, lForeX, baseK);
  p.leftForearmPivot.rotation.z = THREE.MathUtils.lerp(p.leftForearmPivot.rotation.z, lForeZ, baseK);
  p.rightForearmPivot.rotation.x = THREE.MathUtils.lerp(p.rightForearmPivot.rotation.x, rForeX, baseK);
  p.rightForearmPivot.rotation.z = THREE.MathUtils.lerp(p.rightForearmPivot.rotation.z, rForeZ, baseK);

  p.leftLegPivot.rotation.x = THREE.MathUtils.lerp(p.leftLegPivot.rotation.x, lLegX, baseK);
  p.leftLegPivot.rotation.z = THREE.MathUtils.lerp(p.leftLegPivot.rotation.z, lLegZ, baseK);
  p.rightLegPivot.rotation.x = THREE.MathUtils.lerp(p.rightLegPivot.rotation.x, rLegX, baseK);
  p.rightLegPivot.rotation.z = THREE.MathUtils.lerp(p.rightLegPivot.rotation.z, rLegZ, baseK);
  p.leftKneePivot.rotation.x = THREE.MathUtils.lerp(p.leftKneePivot.rotation.x, lKneeX, baseK);
  p.rightKneePivot.rotation.x = THREE.MathUtils.lerp(p.rightKneePivot.rotation.x, rKneeX, baseK);

  // Secondary hair, wing, and tail motion
  if (p.ponytailPivot) {
    p.ponytailPivot.rotation.z = Math.sin(t * 3.4) * 0.08;
    p.ponytailPivot.rotation.x = Math.cos(t * 2.6) * 0.06;
  }
  if (p.leftWingPivot && p.rightWingPivot) {
    const flapSpeed =
      animation === 'Flying' || animation === 'Fly' || animation === 'Fly in Sky'
        ? 11
        : animation === 'Jump' || animation === 'Dance'
          ? 10
          : 3.2;
    const flap = Math.sin(t * flapSpeed) * (animation === 'Flying' || animation === 'Fly' ? 0.5 : 0.28);
    p.leftWingPivot.rotation.y = flap;
    p.rightWingPivot.rotation.y = -flap;
  }
  if (p.tailPivot) {
    p.tailPivot.rotation.y = Math.sin(t * 5) * 0.25;
  }

  if (p.torsoMesh) {
    const breathSpd = isSleepingPose ? 1.8 : 2.1;
    const breathAmp = isSleepingPose ? 0.032 : 0.016;
    const chestBreath = Math.sin(t * breathSpd) * breathAmp;
    p.torsoMesh.scale.set(1 + chestBreath * 0.6, 1, 1 + chestBreath);
  }

  // Sleeping "Zzz" floating particles
  if (isSleepingPose) {
    rig.sleepZzzGroup.visible = true;
    rig.sleepSprites.forEach((sp, idx) => {
      const pLoop = ((t * 0.55 + idx * 0.33) % 1 + 1) % 1;
      sp.position.set(
        0.16 + Math.sin(t * 2.0 + idx * 1.4) * 0.14 + pLoop * 0.22,
        0.45 + pLoop * 0.85,
        -0.35
      );
      const s = 0.14 + pLoop * 0.16;
      sp.scale.set(s, s, 1);
      (sp.material as THREE.SpriteMaterial).opacity =
        pLoop < 0.2 ? pLoop / 0.2 : Math.max(0, 1 - (pLoop - 0.2) / 0.8);
    });
  } else {
    rig.sleepZzzGroup.visible = false;
  }

  // Crying falling teardrop particles
  if (isCryingPose) {
    rig.cryTearGroup.visible = true;
    const eyeLPos = p.leftEye.position;
    const eyeRPos = p.rightEye.position;
    rig.cryDrops.forEach((drop, idx) => {
      const isLeft = idx % 2 === 0;
      const basePos = isLeft ? eyeLPos : eyeRPos;
      const pLoop = ((t * 1.35 + idx * 0.27) % 1 + 1) % 1;
      const fallDist = pLoop * pLoop * 0.22;
      drop.position.set(
        basePos.x + (isLeft ? -0.012 : 0.012) * (1 + pLoop),
        basePos.y - 0.042 - fallDist,
        basePos.z + 0.042
      );
      const sc = Math.max(0.25, 1 - pLoop * 0.55);
      drop.scale.set(0.75 * sc, 1.5 * sc, 0.75 * sc);
      (drop.material as THREE.MeshPhysicalMaterial).opacity =
        pLoop < 0.78 ? 0.92 : (1 - pLoop) / 0.22;
    });
  } else {
    rig.cryTearGroup.visible = false;
  }

  // Facial Expressions (Brows, True 3D Blinking Eyelids, Mouth + Lip-Sync)
  const blinkCycle = (t * 0.62) % 3.6;
  const blinkAmt =
    blinkCycle > 3.42
      ? Math.sin(((blinkCycle - 3.42) / 0.18) * Math.PI)
      : 0;
  const effectiveAngry = expression === 'Angry' || animation === 'Angry';
  const effectiveScared = expression === 'Surprised' || animation === 'Scared';
  const effectiveSad = expression === 'Sad' || animation === 'Cry';

  if (p.leftLidPivot && p.rightLidPivot) {
    const openLidAngle = effectiveScared
      ? -1.08
      : effectiveAngry
        ? -0.58
        : effectiveSad
          ? -0.66
          : -0.84;
    const closedLidAngle = 0.12;
    const targetLidAngle = isSleepingPose
      ? closedLidAngle
      : THREE.MathUtils.lerp(openLidAngle, closedLidAngle, blinkAmt);
    p.leftLidPivot.rotation.x = THREE.MathUtils.lerp(
      p.leftLidPivot.rotation.x,
      targetLidAngle,
      Math.min(1, baseK * 2.2)
    );
    p.rightLidPivot.rotation.x = p.leftLidPivot.rotation.x;

    const baseEyeScaleY = effectiveScared ? 1.18 : 1.08;
    p.leftEye.scale.y = baseEyeScaleY;
    p.rightEye.scale.y = baseEyeScaleY;
  } else {
    const eyeScaleY = blinkAmt > 0.35 || isSleepingPose ? 0.16 : 1.0;
    const baseEyeScaleY = effectiveScared ? 1.18 : 1.0;
    p.leftEye.scale.y = baseEyeScaleY * eyeScaleY * 1.08;
    p.rightEye.scale.y = baseEyeScaleY * eyeScaleY * 1.08;
  }

  let browZ = 0;
  let browYOff = 0;
  if (effectiveSad) {
    browZ = 0.24;
  } else if (effectiveAngry) {
    browZ = -0.3;
    browYOff = -0.014;
  } else if (effectiveScared) {
    browYOff = 0.028;
  }
  p.leftBrow.rotation.z = THREE.MathUtils.lerp(p.leftBrow.rotation.z, browZ, baseK);
  p.rightBrow.rotation.z = THREE.MathUtils.lerp(p.rightBrow.rotation.z, -browZ, baseK);
  if (p.leftBrow.userData.baseY === undefined) {
    p.leftBrow.userData.baseY = p.leftBrow.position.y;
    p.rightBrow.userData.baseY = p.rightBrow.position.y;
  }
  p.leftBrow.position.y = THREE.MathUtils.lerp(
    p.leftBrow.position.y,
    (p.leftBrow.userData.baseY as number) + browYOff,
    baseK
  );
  p.rightBrow.position.y = THREE.MathUtils.lerp(
    p.rightBrow.position.y,
    (p.rightBrow.userData.baseY as number) + browYOff,
    baseK
  );

  // Mouth animation: lip-sync / talk / laugh / eat / angry / scared / cry
  const isSpeaking =
    animation === 'Talk (Lip-Sync)' || autoLipSyncActive || lipSyncLevel > 0.05;
  let targetMouthScaleY = 0.36;
  let targetMouthScaleX = 1.12;
  if (isSpeaking) {
    const open =
      lipSyncLevel >= 0
        ? THREE.MathUtils.clamp(lipSyncLevel * 1.85, 0.15, 1.0)
        : Math.abs(Math.sin(t * 14)) * 0.85;
    targetMouthScaleY = 0.36 + open * 0.95;
    targetMouthScaleX = 1.12 - open * 0.18;
  } else if (animation === 'Laugh') {
    targetMouthScaleY = 0.92 + Math.abs(Math.sin(t * 11)) * 0.38;
    targetMouthScaleX = 1.28;
  } else if (animation === 'Eat') {
    targetMouthScaleY = 0.35 + chewingPulse * 0.55;
    targetMouthScaleX = 1.05;
  } else if (effectiveScared) {
    targetMouthScaleY = 0.98;
    targetMouthScaleX = 0.82;
  } else if (effectiveAngry) {
    targetMouthScaleY = 0.52;
    targetMouthScaleX = 1.18;
  } else if (effectiveSad) {
    targetMouthScaleY = 0.42;
    targetMouthScaleX = 0.9;
  }

  p.mouthMesh.scale.y = THREE.MathUtils.lerp(p.mouthMesh.scale.y, targetMouthScaleY, Math.min(1, baseK * 1.8));
  p.mouthMesh.scale.x = THREE.MathUtils.lerp(p.mouthMesh.scale.x, targetMouthScaleX, Math.min(1, baseK * 1.8));
}

export function disposeCharacterRig(rig: CharacterRig): void {
  const mat = rig.speechSprite.material as THREE.SpriteMaterial;
  if (mat.map) {
    mat.map.dispose();
  }
  rig.root.traverse((obj) => {
    const m = obj as THREE.Mesh;
    const isSprite = (obj as THREE.Sprite).isSprite;
    if (!m.isMesh && !isSprite) return;
    if (m.geometry && !m.geometry.userData?.sharedResource) {
      m.geometry.dispose();
    }
    const mats = Array.isArray(m.material) ? m.material : [m.material];
    mats.forEach((mt) => {
      if (!mt || mt.userData?.sharedResource) return;
      const std = mt as THREE.MeshStandardMaterial;
      if (std.map && !std.map.userData?.sharedResource) std.map.dispose();
      if (std.normalMap && !std.normalMap.userData?.sharedResource) std.normalMap.dispose();
      if (std.roughnessMap && !std.roughnessMap.userData?.sharedResource) std.roughnessMap.dispose();
      mt.dispose();
    });
  });
}
