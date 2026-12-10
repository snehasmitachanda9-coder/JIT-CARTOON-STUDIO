import {
  ActorHandItem2D,
  Animation2DState,
  CHARACTER_2D_META,
  Character2DKind,
  CustomCharacterRig2D,
  Expression2D,
  PROP_2D_META,
  Prop2DKind,
  RigBodyBuild,
  RigEyeShape,
  RigEyewear,
  RigFacialHair,
  RigHairStyle,
  RigHeadShape,
  RigHeadwear,
  RigNeckwear,
  RigOutfitStyle,
  RigVeilStyle,
  SceneActor2D,
  SPEECH_FONT_META,
  SpriteArchetype2D,
  TextStyle2D,
} from '../types/studio2d';
import { drawDetailedAnimal2D, isAnimalKind } from './animals2d';

function parseHexRgb(hex: string): [number, number, number] {
  const clean = (hex || '#64748B').replace('#', '').trim();
  if (/^[0-9a-fA-F]{6}$/.test(clean)) {
    return [
      parseInt(clean.slice(0, 2), 16),
      parseInt(clean.slice(2, 4), 16),
      parseInt(clean.slice(4, 6), 16),
    ];
  }
  if (/^[0-9a-fA-F]{3}$/.test(clean)) {
    return [
      parseInt(clean[0] + clean[0], 16),
      parseInt(clean[1] + clean[1], 16),
      parseInt(clean[2] + clean[2], 16),
    ];
  }
  return [100, 116, 139];
}

function shadeHexColor(hex: string, amount: number): string {
  const [r, g, b] = parseHexRgb(hex);
  const t = Math.max(-0.85, Math.min(0.85, amount));
  // Warm highlight (#FFFDF8) vs cool deep shadow (#181426) for 2.5D Pixar depth
  const target = t >= 0 ? [255, 252, 244] : [24, 20, 38];
  const f = Math.abs(t);
  const nr = Math.round(r + (target[0] - r) * f);
  const ng = Math.round(g + (target[1] - g) * f);
  const nb = Math.round(b + (target[2] - b) * f);
  return `rgb(${nr}, ${ng}, ${nb})`;
}

function makeSphereGrad(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  baseHex: string,
  highlightStrength = 0.24,
  shadowStrength = 0.28
): string | CanvasGradient {
  if (typeof ctx.createRadialGradient !== 'function' || r <= 0.5) return baseHex;
  const g = ctx.createRadialGradient(
    cx - r * 0.34,
    cy - r * 0.36,
    r * 0.08,
    cx + r * 0.08,
    cy + r * 0.1,
    r * 1.18
  );
  g.addColorStop(0, shadeHexColor(baseHex, highlightStrength));
  g.addColorStop(0.56, baseHex);
  g.addColorStop(1, shadeHexColor(baseHex, -shadowStrength));
  return g;
}

function makeCylinderGrad(
  ctx: CanvasRenderingContext2D,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  baseHex: string,
  highlightStrength = 0.2,
  shadowStrength = 0.26
): string | CanvasGradient {
  if (typeof ctx.createLinearGradient !== 'function') return baseHex;
  const g = ctx.createLinearGradient(x0, y0, x1, y1);
  g.addColorStop(0, shadeHexColor(baseHex, -shadowStrength * 0.72));
  g.addColorStop(0.32, shadeHexColor(baseHex, highlightStrength));
  g.addColorStop(0.7, baseHex);
  g.addColorStop(1, shadeHexColor(baseHex, -shadowStrength));
  return g;
}

export interface ActorBounds {
  x: number;
  y: number;
  w: number;
  h: number;
  bubbleBounds?: { x: number; y: number; w: number; h: number };
  handBounds?: { x: number; y: number; w: number; h: number };
}

interface HumanPose2D {
  hipX?: number;
  hipY: number;
  wholeBodyRot: number;
  torsoLean: number;
  headTilt: number;
  leftShoulder: number;
  leftElbow: number;
  rightShoulder: number;
  rightElbow: number;
  leftHip: number;
  leftKnee: number;
  rightHip: number;
  rightKnee: number;
}

export interface DrawActor2DOptions {
  activity: Animation2DState;
  expression: Expression2D;
  poseTime: number;
  blinkClosed: boolean;
  lipOpen: number;
  showBubble: boolean;
  dialogueText: string;
  textStyle?: TextStyle2D;
  handItem?: ActorHandItem2D | null;
  onCustomImageReady?: () => void;
}

const actorThumbCache = new Map<string, string>();
const customSpriteCache = new Map<string, HTMLImageElement>();

export function preloadCustomSpriteImage(
  url: string,
  onLoaded?: () => void
): HTMLImageElement | null {
  if (!url) return null;
  const cached = customSpriteCache.get(url);
  if (cached) {
    return cached.complete && cached.naturalWidth > 0 ? cached : null;
  }
  const img = new Image();
  img.crossOrigin = 'anonymous';
  img.onload = () => onLoaded?.();
  img.src = url;
  customSpriteCache.set(url, img);
  return img.complete && img.naturalWidth > 0 ? img : null;
}

function computeHumanPose(
  activity: Animation2DState,
  t: number
): HumanPose2D {
  const breathe = Math.sin(t * 2.4) * 0.02;
  const pose: HumanPose2D = {
    hipY: breathe * 1.2,
    wholeBodyRot: 0,
    torsoLean: breathe * 0.5,
    headTilt: Math.sin(t * 1.3) * 0.03,
    leftShoulder: 0.12 + breathe,
    leftElbow: -0.18,
    rightShoulder: -0.12 - breathe,
    rightElbow: 0.18,
    leftHip: 0.04,
    leftKnee: 0.03,
    rightHip: -0.04,
    rightKnee: 0.03,
  };

  switch (activity) {
    case 'Walk': {
      const p = t * 5.2;
      const swing = Math.sin(p);
      const liftL = Math.max(0, Math.cos(p));
      const liftR = Math.max(0, -Math.cos(p));
      pose.hipY = -Math.abs(Math.sin(p)) * 0.045;
      pose.torsoLean = 0.08;
      pose.headTilt = Math.sin(p * 2) * 0.025;
      pose.leftHip = swing * 0.56;
      pose.leftKnee = liftL * 0.62;
      pose.rightHip = -swing * 0.56;
      pose.rightKnee = liftR * 0.62;
      pose.leftShoulder = -swing * 0.45;
      pose.leftElbow = -0.35 - Math.max(0, -swing) * 0.25;
      pose.rightShoulder = swing * 0.45;
      pose.rightElbow = -0.35 - Math.max(0, swing) * 0.25;
      break;
    }
    case 'Run': {
      const p = t * 9.0;
      const swing = Math.sin(p);
      const liftL = Math.max(0, Math.cos(p));
      const liftR = Math.max(0, -Math.cos(p));
      pose.hipY = -Math.abs(Math.sin(p)) * 0.095 - 0.02;
      pose.torsoLean = 0.24;
      pose.headTilt = -0.08 + Math.sin(p * 2) * 0.04;
      pose.leftHip = swing * 0.92;
      pose.leftKnee = 0.2 + liftL * 0.95;
      pose.rightHip = -swing * 0.92;
      pose.rightKnee = 0.2 + liftR * 0.95;
      pose.leftShoulder = -swing * 0.85;
      pose.leftElbow = -1.05;
      pose.rightShoulder = swing * 0.85;
      pose.rightElbow = -1.05;
      break;
    }
    case 'Talk (Lip-Sync)': {
      const g = Math.sin(t * 4.1);
      const g2 = Math.cos(t * 2.8);
      pose.hipY = Math.sin(t * 2.5) * 0.012;
      pose.torsoLean = g * 0.04;
      pose.headTilt = Math.sin(t * 3.3) * 0.08;
      pose.rightShoulder = -0.45 + g * 0.22;
      pose.rightElbow = -0.75 + g2 * 0.24;
      pose.leftShoulder = 0.22 + g2 * 0.14;
      pose.leftElbow = -0.48 + g * 0.18;
      break;
    }
    case 'Sit': {
      pose.hipY = 0.17;
      pose.torsoLean = -0.06;
      pose.headTilt = Math.sin(t * 1.4) * 0.04;
      pose.leftHip = -1.32;
      pose.leftKnee = 1.32;
      pose.rightHip = -1.25;
      pose.rightKnee = 1.28;
      pose.leftShoulder = 0.22;
      pose.leftElbow = -0.58;
      pose.rightShoulder = -0.25;
      pose.rightElbow = -0.55;
      break;
    }
    case 'Wave': {
      const w = Math.sin(t * 8.5);
      pose.hipY = Math.sin(t * 3.0) * 0.015;
      pose.torsoLean = -0.05;
      pose.headTilt = 0.07 + Math.sin(t * 4) * 0.05;
      pose.rightShoulder = -2.35 + w * 0.22;
      pose.rightElbow = -0.42 + w * 0.32;
      pose.leftShoulder = 0.18;
      pose.leftElbow = -0.24;
      break;
    }
    case 'Point': {
      const bob = Math.sin(t * 3.2) * 0.04;
      pose.torsoLean = 0.1;
      pose.headTilt = 0.04;
      pose.rightShoulder = -1.42 + bob;
      pose.rightElbow = -0.06;
      pose.leftShoulder = 0.25;
      pose.leftElbow = -0.35;
      pose.leftHip = 0.12;
      pose.rightHip = -0.14;
      break;
    }
    case 'Dance': {
      const p = t * 6.5;
      const bounce = Math.abs(Math.sin(p));
      pose.hipY = -bounce * 0.07;
      pose.torsoLean = Math.sin(p * 0.5) * 0.14;
      pose.headTilt = Math.cos(p * 0.5) * 0.14;
      pose.leftShoulder = -1.6 + Math.sin(p) * 0.65;
      pose.leftElbow = -0.65 + Math.cos(p) * 0.35;
      pose.rightShoulder = -1.6 - Math.sin(p) * 0.65;
      pose.rightElbow = -0.65 - Math.cos(p) * 0.35;
      pose.leftHip = Math.sin(p) * 0.28;
      pose.leftKnee = Math.max(0, Math.sin(p)) * 0.35;
      pose.rightHip = -Math.sin(p) * 0.28;
      pose.rightKnee = Math.max(0, -Math.sin(p)) * 0.35;
      break;
    }
    case 'Jump': {
      const p = (t * 2.2) % 1;
      const air = Math.sin(p * Math.PI);
      const crouch = p < 0.16 ? -0.06 * (1 - p / 0.16) : 0;
      pose.hipY = -air * 0.28 - crouch;
      pose.torsoLean = air > 0.2 ? 0.05 : -0.08;
      pose.headTilt = -air * 0.08;
      pose.leftShoulder = -2.3 * air + 0.15 * (1 - air);
      pose.rightShoulder = -2.3 * air - 0.15 * (1 - air);
      pose.leftElbow = -0.35;
      pose.rightElbow = -0.35;
      pose.leftHip = -0.42 * air;
      pose.leftKnee = 0.72 * air;
      pose.rightHip = -0.35 * air;
      pose.rightKnee = 0.62 * air;
      break;
    }
    case 'Eat': {
      const spoon = Math.sin(t * 4.5);
      pose.hipY = 0.08;
      pose.leftHip = -0.45;
      pose.leftKnee = 0.5;
      pose.rightHip = -0.45;
      pose.rightKnee = 0.5;
      pose.rightShoulder = -0.55;
      pose.rightElbow = -1.35 + spoon * 0.32;
      pose.leftShoulder = -0.3;
      pose.leftElbow = -0.8;
      pose.headTilt = Math.max(0, spoon) * 0.12;
      break;
    }
    case 'Drink': {
      const sip = Math.sin(t * 3.2);
      pose.torsoLean = -0.06 * Math.max(0, sip);
      pose.headTilt = -0.18 * Math.max(0, sip);
      pose.rightShoulder = -0.78 - Math.max(0, sip) * 0.35;
      pose.rightElbow = -1.32;
      break;
    }
    case 'Sleep': {
      pose.wholeBodyRot = -Math.PI * 0.48;
      pose.hipY = 0.12;
      pose.leftShoulder = -1.4;
      pose.leftElbow = -0.9;
      pose.rightShoulder = -1.2;
      pose.rightElbow = -1.0;
      pose.leftKnee = 0.25;
      pose.rightKnee = 0.35;
      pose.headTilt = 0.15 + Math.sin(t * 1.4) * 0.04;
      break;
    }
    case 'Read Book': {
      pose.torsoLean = 0.1;
      pose.headTilt = 0.22 + Math.sin(t * 2) * 0.03;
      pose.leftShoulder = -0.65;
      pose.leftElbow = -0.75;
      pose.rightShoulder = -0.75;
      pose.rightElbow = -0.68;
      break;
    }
    case 'Write': {
      const scribble = Math.sin(t * 9) * 0.1;
      pose.torsoLean = 0.14;
      pose.headTilt = 0.24;
      pose.leftShoulder = -0.55;
      pose.leftElbow = -0.8;
      pose.rightShoulder = -0.68 + scribble;
      pose.rightElbow = -0.72 + scribble;
      break;
    }
    case 'Phone Call': {
      pose.headTilt = -0.14 + Math.sin(t * 3) * 0.05;
      pose.rightShoulder = -1.25;
      pose.rightElbow = -1.55;
      pose.leftShoulder = 0.18;
      pose.leftElbow = -0.4;
      break;
    }
    case 'Clap': {
      const c = Math.abs(Math.sin(t * 9));
      pose.hipY = -c * 0.025;
      pose.leftShoulder = -0.95 + c * 0.25;
      pose.leftElbow = -0.95 + c * 0.35;
      pose.rightShoulder = -1.05 - c * 0.25;
      pose.rightElbow = -0.95 - c * 0.35;
      pose.headTilt = Math.sin(t * 4.5) * 0.07;
      break;
    }
    case 'Think': {
      pose.torsoLean = -0.05;
      pose.headTilt = -0.18 + Math.sin(t * 1.4) * 0.04;
      pose.rightShoulder = -0.82;
      pose.rightElbow = -1.48;
      pose.leftShoulder = -0.25;
      pose.leftElbow = -1.1;
      break;
    }
    case 'Scared / Shiver': {
      const sh = Math.sin(t * 32) * 0.05;
      pose.hipY = 0.04 + Math.abs(sh) * 0.25;
      pose.torsoLean = -0.1 + sh;
      pose.headTilt = sh * 1.4;
      pose.leftShoulder = -0.85 + sh * 1.5;
      pose.leftElbow = -1.1;
      pose.rightShoulder = -0.95 - sh * 1.5;
      pose.rightElbow = -1.1;
      pose.leftKnee = 0.25;
      pose.rightKnee = 0.25;
      break;
    }
    case 'Fight / Punch': {
      const cycle = t * 15.7; // rapid ~0.4s combat strike cadence
      const punchR = Math.max(0, Math.sin(cycle));
      const punchL = Math.max(0, Math.sin(cycle + Math.PI * 0.85));
      const kick = Math.max(0, -Math.sin(cycle * 0.5)) * 0.92;
      pose.hipX =
        Math.max(punchR, punchL * 0.8) * 0.085 -
        Math.max(0, -Math.sin(cycle * 0.5)) * 0.02;
      pose.hipY = -kick * 0.055 - punchR * 0.015;
      pose.torsoLean = 0.25 * punchR + 0.14 * punchL - 0.14 * kick;
      pose.headTilt = -0.08 * punchR;
      pose.leftHip = 0.32 + kick * 0.18;
      pose.rightHip = -0.36 - kick * 1.05;
      pose.leftKnee = 0.22;
      pose.rightKnee = 0.24 + kick * 0.25;
      pose.rightShoulder = -1.62 * punchR - 0.72 * (1 - punchR);
      pose.rightElbow = -0.06 * punchR - 1.32 * (1 - punchR);
      pose.leftShoulder = -1.48 * punchL - 0.78 * (1 - punchL);
      pose.leftElbow = -0.1 * punchL - 1.38 * (1 - punchL);
      break;
    }
    case 'Fall Down': {
      pose.wholeBodyRot = Math.PI * 0.49;
      pose.hipY = 0.2;
      pose.leftShoulder = -2.15;
      pose.leftElbow = -0.35;
      pose.rightShoulder = 0.38;
      pose.rightElbow = -0.25;
      pose.leftHip = -0.25;
      pose.rightHip = 0.18;
      pose.headTilt = -0.18;
      break;
    }
    case 'Pray / Namaste': {
      pose.torsoLean = 0.08 + Math.sin(t * 2) * 0.02;
      pose.headTilt = 0.18;
      pose.leftShoulder = -0.68;
      pose.leftElbow = -1.32;
      pose.rightShoulder = -0.74;
      pose.rightElbow = -1.35;
      break;
    }
    case 'Drive': {
      const steer = Math.sin(t * 4) * 0.14;
      pose.hipY = 0.15 + Math.sin(t * 18) * 0.008;
      pose.leftHip = -1.25;
      pose.leftKnee = 1.25;
      pose.rightHip = -1.2;
      pose.rightKnee = 1.2;
      pose.leftShoulder = -1.15 + steer;
      pose.leftElbow = -0.55;
      pose.rightShoulder = -1.15 - steer;
      pose.rightElbow = -0.55;
      break;
    }
    case 'Exercise': {
      const jj = (Math.sin(t * 6.5) + 1) * 0.5;
      pose.hipY = -jj * 0.14;
      pose.leftShoulder = -0.2 - jj * 2.3;
      pose.rightShoulder = 0.2 - jj * 2.3;
      pose.leftElbow = -0.25;
      pose.rightElbow = -0.25;
      pose.leftHip = jj * 0.38;
      pose.rightHip = -jj * 0.38;
      break;
    }
    case 'Fly': {
      const hover = Math.sin(t * 3.8) * 0.06;
      pose.hipY = -0.28 + hover;
      pose.wholeBodyRot = 0.35;
      pose.torsoLean = 0.2;
      pose.headTilt = -0.35;
      pose.rightShoulder = -2.4;
      pose.rightElbow = -0.1;
      pose.leftShoulder = 0.4;
      pose.leftElbow = -0.3;
      pose.leftHip = 0.18;
      pose.rightHip = 0.08;
      break;
    }
    case 'Hug': {
      const hugPulse = Math.sin(t * 4.2) * 0.06;
      pose.hipY = 0.025;
      pose.torsoLean = 0.21;
      pose.headTilt = 0.19 + hugPulse * 0.22;
      pose.leftShoulder = -1.34 + hugPulse;
      pose.leftElbow = -0.58;
      pose.rightShoulder = -1.44 - hugPulse;
      pose.rightElbow = -0.64;
      pose.leftHip = 0.07;
      pose.rightHip = -0.07;
      break;
    }
    case 'Push': {
      const shove = (Math.sin(t * 6.5) + 1) * 0.5;
      pose.hipY = 0.04;
      pose.torsoLean = 0.22 + shove * 0.12;
      pose.headTilt = -0.05;
      pose.leftShoulder = -1.28 - shove * 0.28;
      pose.leftElbow = -0.25 * shove - 0.7 * (1 - shove);
      pose.rightShoulder = -1.35 - shove * 0.28;
      pose.rightElbow = -0.25 * shove - 0.7 * (1 - shove);
      pose.leftHip = -0.28;
      pose.rightHip = 0.35;
      pose.leftKnee = 0.28;
      break;
    }
    case 'Swim': {
      const stroke = t * 5.6;
      pose.wholeBodyRot = Math.PI * 0.38;
      pose.hipY = 0.12 + Math.sin(stroke) * 0.03;
      pose.headTilt = -0.48;
      pose.leftShoulder = -1.8 + Math.sin(stroke) * 0.95;
      pose.leftElbow = -0.4;
      pose.rightShoulder = -1.8 - Math.sin(stroke) * 0.95;
      pose.rightElbow = -0.4;
      pose.leftHip = Math.sin(stroke * 1.4) * 0.35;
      pose.rightHip = -Math.sin(stroke * 1.4) * 0.35;
      break;
    }
    case 'Cry': {
      const sob = Math.sin(t * 9.5);
      pose.hipY = 0.03 + Math.abs(sob) * 0.015;
      pose.torsoLean = 0.12 + sob * 0.03;
      pose.headTilt = 0.2 + sob * 0.06;
      pose.leftShoulder = -1.05 + sob * 0.08;
      pose.leftElbow = -1.55;
      pose.rightShoulder = -1.05 - sob * 0.08;
      pose.rightElbow = -1.55;
      break;
    }
    case 'Laugh': {
      const chuck = Math.abs(Math.sin(t * 10));
      pose.hipY = -chuck * 0.045;
      pose.torsoLean = -0.1 - chuck * 0.06;
      pose.headTilt = -0.18 - chuck * 0.08;
      pose.leftShoulder = -0.45 - chuck * 0.2;
      pose.leftElbow = -1.15;
      pose.rightShoulder = -0.45 - chuck * 0.2;
      pose.rightElbow = -1.15;
      break;
    }
    case 'Stop / Hand-Raise': {
      const pulse = Math.sin(t * 4.5) * 0.04;
      pose.torsoLean = -0.04;
      pose.headTilt = -0.03;
      pose.rightShoulder = -1.62 + pulse;
      pose.rightElbow = -0.68;
      pose.leftShoulder = 0.22;
      pose.leftElbow = -0.28;
      pose.leftHip = -0.09;
      pose.rightHip = 0.14;
      break;
    }
    case 'Idle':
    default:
      break;
  }

  return pose;
}

interface CharacterRigTraits {
  heightMul: number;
  headScale: number;
  torsoTaper: number;
  headShape: RigHeadShape;
  skin: string;
  hair: string;
  hairStyle: RigHairStyle;
  facialHair: RigFacialHair;
  headwear: RigHeadwear;
  eyewear: RigEyewear;
  irisColor: string;
  shirt: string;
  pants: string;
  shoes: string;
  trim: string;
  outfitStyle: RigOutfitStyle;
  shorts?: boolean;
  hasCape?: boolean;
  capeColor?: string;
  hasWings?: boolean;
  wingColor?: string;
  bindi?: boolean;
  eyelashes?: boolean;
  bodyBuild?: RigBodyBuild;
  veilStyle?: RigVeilStyle;
  neckwear?: RigNeckwear;
  wrinkles?: boolean;
  eyeShape?: RigEyeShape;
}

function getCharacterTraits(
  kind: Character2DKind,
  accent: string,
  appearance?: CustomCharacterRig2D
): CharacterRigTraits {
  const base: CharacterRigTraits = (() => {
    switch (kind) {
      case 'boy':
        return {
          heightMul: 0.9,
          headScale: 1.04,
          torsoTaper: 0.96,
          headShape: 'round',
          skin: '#FCD5B5',
          hair: '#451A03',
          hairStyle: 'spiky',
          facialHair: 'none',
          headwear: 'none',
          eyewear: 'none',
          irisColor: '#2563EB',
          shirt: accent || '#3B82F6',
          pants: '#1D4ED8',
          shoes: '#EF4444',
          trim: '#93C5FD',
          outfitStyle: 'tshirtShorts',
        };
      case 'girl':
        return {
          heightMul: 0.89,
          headScale: 1.04,
          torsoTaper: 0.88,
          headShape: 'oval',
          skin: '#FCE0C8',
          hair: '#29150B',
          hairStyle: 'braids',
          facialHair: 'none',
          headwear: 'none',
          eyewear: 'none',
          irisColor: '#7C3AED',
          shirt: accent || '#EC4899',
          pants: '#312E81',
          shoes: '#F43F5E',
          trim: '#FDE68A',
          outfitStyle: 'frock',
        };
      case 'studentBoy':
        return {
          heightMul: 0.91,
          headScale: 1.03,
          torsoTaper: 0.96,
          headShape: 'round',
          skin: '#F7CEAE',
          hair: '#1E293B',
          hairStyle: 'parted',
          facialHair: 'none',
          headwear: 'none',
          eyewear: 'none',
          irisColor: '#1E40AF',
          shirt: '#F8FAFC',
          pants: accent || '#1D4ED8',
          shoes: '#0F172A',
          trim: '#EF4444',
          outfitStyle: 'uniform',
        };
      case 'studentGirl':
        return {
          heightMul: 0.9,
          headScale: 1.03,
          torsoTaper: 0.88,
          headShape: 'oval',
          skin: '#FCE0C8',
          hair: '#3E2723',
          hairStyle: 'braids',
          facialHair: 'none',
          headwear: 'none',
          eyewear: 'none',
          irisColor: '#1D4ED8',
          shirt: '#F8FAFC',
          pants: accent || '#2563EB',
          shoes: '#1E293B',
          trim: '#FFFFFF',
          outfitStyle: 'uniform',
        };
      case 'teacher':
        return {
          heightMul: 1.02,
          headScale: 0.94,
          torsoTaper: 0.98,
          headShape: 'square',
          skin: '#F5C9A6',
          hair: '#3E2723',
          hairStyle: 'parted',
          facialHair: 'mustache',
          headwear: 'none',
          eyewear: 'glasses',
          irisColor: '#334155',
          shirt: accent || '#0EA5E9',
          pants: '#334155',
          shoes: '#1E293B',
          trim: '#EF4444',
          outfitStyle: 'suit',
        };
      case 'teacherFemale':
        return {
          heightMul: 1.0,
          headScale: 0.94,
          torsoTaper: 0.87,
          headShape: 'oval',
          skin: '#F6CCA9',
          hair: '#29150B',
          hairStyle: 'bun',
          facialHair: 'none',
          headwear: 'none',
          eyewear: 'glasses',
          irisColor: '#4338CA',
          shirt: accent || '#9333EA',
          pants: '#4C1D95',
          shoes: '#1E293B',
          trim: '#FACC15',
          outfitStyle: 'saree',
          bindi: true,
        };
      case 'businessman':
        return {
          heightMul: 1.04,
          headScale: 0.92,
          torsoTaper: 1.02,
          headShape: 'square',
          skin: '#F3C6A5',
          hair: '#1E293B',
          hairStyle: 'parted',
          facialHair: 'none',
          headwear: 'none',
          eyewear: 'none',
          irisColor: '#1E293B',
          shirt: accent || '#1E293B',
          pants: '#0F172A',
          shoes: '#090D16',
          trim: '#EF4444',
          outfitStyle: 'suit',
        };
      case 'doctor':
        return {
          heightMul: 1.03,
          headScale: 0.94,
          torsoTaper: 0.98,
          headShape: 'oval',
          skin: '#F6CCA9',
          hair: '#27272A',
          hairStyle: 'parted',
          facialHair: 'none',
          headwear: 'none',
          eyewear: 'glasses',
          irisColor: '#0284C7',
          shirt: '#F8FAFC',
          pants: accent || '#06B6D4',
          shoes: '#E2E8F0',
          trim: '#38BDF8',
          outfitStyle: 'doctorCoat',
        };
      case 'nurse':
        return {
          heightMul: 0.99,
          headScale: 0.95,
          torsoTaper: 0.88,
          headShape: 'soft',
          skin: '#FCE0C8',
          hair: '#451A03',
          hairStyle: 'bob',
          facialHair: 'none',
          headwear: 'nurseCap',
          eyewear: 'none',
          irisColor: '#0EA5E9',
          shirt: accent || '#38BDF8',
          pants: '#F8FAFC',
          shoes: '#FFFFFF',
          trim: '#EF4444',
          outfitStyle: 'doctorCoat',
        };
      case 'police':
        return {
          heightMul: 1.04,
          headScale: 0.94,
          torsoTaper: 1.04,
          headShape: 'square',
          skin: '#EFC09B',
          hair: '#1E293B',
          hairStyle: 'short',
          facialHair: 'mustache',
          headwear: 'policeCap',
          eyewear: 'none',
          irisColor: '#1E293B',
          shirt: accent || '#1D4ED8',
          pants: '#1E3A8A',
          shoes: '#0F172A',
          trim: '#FACC15',
          outfitStyle: 'policeUniform',
        };
      case 'farmer':
        return {
          heightMul: 1.02,
          headScale: 0.94,
          torsoTaper: 1.0,
          headShape: 'round',
          skin: '#DDA171',
          hair: '#29150B',
          hairStyle: 'short',
          facialHair: 'mustache',
          headwear: 'strawHat',
          eyewear: 'none',
          irisColor: '#451A03',
          shirt: accent || '#16A34A',
          pants: '#1D4ED8',
          shoes: '#78350F',
          trim: '#FBBF24',
          outfitStyle: 'farmer',
        };
      case 'chef':
        return {
          heightMul: 1.02,
          headScale: 0.95,
          torsoTaper: 1.05,
          headShape: 'round',
          skin: '#F6CCA9',
          hair: '#27272A',
          hairStyle: 'short',
          facialHair: 'mustache',
          headwear: 'chefHat',
          eyewear: 'none',
          irisColor: '#451A03',
          shirt: accent || '#F8FAFC',
          pants: '#334155',
          shoes: '#0F172A',
          trim: '#F97316',
          outfitStyle: 'apron',
        };
      case 'shopkeeper':
        return {
          heightMul: 1.0,
          headScale: 0.95,
          torsoTaper: 1.04,
          headShape: 'round',
          skin: '#E5AA7B',
          hair: '#1C1917',
          hairStyle: 'parted',
          facialHair: 'mustache',
          headwear: 'none',
          eyewear: 'none',
          irisColor: '#3F2712',
          shirt: accent || '#0D9488',
          pants: '#334155',
          shoes: '#451A03',
          trim: '#FDE68A',
          outfitStyle: 'apron',
        };
      case 'villagerMan':
        return {
          heightMul: 1.01,
          headScale: 0.95,
          torsoTaper: 0.98,
          headShape: 'oval',
          skin: '#DDA171',
          hair: '#1C1917',
          hairStyle: 'short',
          facialHair: 'mustache',
          headwear: 'none',
          eyewear: 'none',
          irisColor: '#3F2712',
          shirt: accent || '#D97706',
          pants: '#FEF3C7',
          shoes: '#78350F',
          trim: '#F59E0B',
          outfitStyle: 'panjabi',
        };
      case 'villagerWoman':
        return {
          heightMul: 0.98,
          headScale: 0.95,
          torsoTaper: 0.86,
          headShape: 'oval',
          skin: '#E2A97A',
          hair: '#18181B',
          hairStyle: 'bun',
          facialHair: 'none',
          headwear: 'none',
          eyewear: 'none',
          irisColor: '#3F2712',
          shirt: accent || '#E11D48',
          pants: '#BE123C',
          shoes: '#78350F',
          trim: '#FACC15',
          outfitStyle: 'saree',
          bindi: true,
        };
      case 'kid':
        return {
          heightMul: 0.78,
          headScale: 1.12,
          torsoTaper: 0.95,
          headShape: 'round',
          skin: '#FCD8BA',
          hair: '#78350F',
          hairStyle: 'curly',
          facialHair: 'none',
          headwear: 'cap',
          eyewear: 'none',
          irisColor: '#16A34A',
          shirt: accent || '#22C55E',
          pants: '#0284C7',
          shoes: '#F97316',
          trim: '#FACC15',
          outfitStyle: 'tshirtShorts',
          shorts: true,
        };
      case 'baby':
        return {
          heightMul: 0.62,
          headScale: 1.25,
          torsoTaper: 1.04,
          headShape: 'soft',
          skin: '#FDE2CC',
          hair: '#92400E',
          hairStyle: 'curly',
          facialHair: 'none',
          headwear: 'none',
          eyewear: 'none',
          irisColor: '#2563EB',
          shirt: accent || '#F472B6',
          pants: '#FFFFFF',
          shoes: '#FBBF24',
          trim: '#FDE68A',
          outfitStyle: 'tshirtShorts',
          shorts: true,
        };
      case 'grandfather':
        return {
          heightMul: 0.98,
          headScale: 0.95,
          torsoTaper: 0.95,
          headShape: 'oval',
          skin: '#F2C5A1',
          hair: '#E2E8F0',
          hairStyle: 'elderWhite',
          facialHair: 'whiteBeard',
          headwear: 'none',
          eyewear: 'glasses',
          irisColor: '#475569',
          shirt: accent || '#92400E',
          pants: '#475569',
          shoes: '#451A03',
          trim: '#FDE68A',
          outfitStyle: 'panjabi',
          bodyBuild: 'elder',
          wrinkles: true,
          eyeShape: 'wise',
        };
      case 'grandmother':
        return {
          heightMul: 0.96,
          headScale: 0.96,
          torsoTaper: 0.9,
          headShape: 'oval',
          skin: '#F2C5A1',
          hair: '#E2E8F0',
          hairStyle: 'bun',
          facialHair: 'none',
          headwear: 'none',
          eyewear: 'glasses',
          irisColor: '#475569',
          shirt: accent || '#0F766E',
          pants: '#134E4A',
          shoes: '#451A03',
          trim: '#FDE68A',
          outfitStyle: 'saree',
          bindi: true,
          eyelashes: true,
          bodyBuild: 'elder',
          veilStyle: 'dupatta',
          neckwear: 'goldNecklace',
          wrinkles: true,
          eyeShape: 'wise',
        };
      case 'superhero':
        return {
          heightMul: 1.06,
          headScale: 0.92,
          torsoTaper: 1.1,
          headShape: 'square',
          skin: '#F5C9A6',
          hair: '#0F172A',
          hairStyle: 'spiky',
          facialHair: 'none',
          headwear: 'none',
          eyewear: 'none',
          irisColor: '#2563EB',
          shirt: accent || '#EF4444',
          pants: '#1D4ED8',
          shoes: '#FACC15',
          trim: '#FACC15',
          outfitStyle: 'superhero',
          hasCape: true,
          bodyBuild: 'athletic',
        };
      case 'princess':
        return {
          heightMul: 0.99,
          headScale: 0.95,
          torsoTaper: 0.84,
          headShape: 'oval',
          skin: '#FCE2CC',
          hair: '#D97706',
          hairStyle: 'long',
          facialHair: 'none',
          headwear: 'crown',
          eyewear: 'none',
          irisColor: '#EC4899',
          shirt: accent || '#EC4899',
          pants: '#BE185D',
          shoes: '#F472B6',
          trim: '#FACC15',
          outfitStyle: 'royalGown',
          eyelashes: true,
          neckwear: 'goldNecklace',
          bodyBuild: 'slim',
        };
      case 'monster':
        return {
          heightMul: 1.04,
          headScale: 1.06,
          torsoTaper: 1.15,
          headShape: 'square',
          skin: accent || '#8B5CF6',
          hair: '#4C1D95',
          hairStyle: 'spiky',
          facialHair: 'none',
          headwear: 'none',
          eyewear: 'none',
          irisColor: '#FACC15',
          shirt: accent || '#7C3AED',
          pants: '#4C1D95',
          shoes: '#FACC15',
          trim: '#A855F7',
          outfitStyle: 'casual',
          bodyBuild: 'stout',
        };
      default:
        return {
          heightMul: 1,
          headScale: 1,
          torsoTaper: 1,
          headShape: 'round',
          skin: '#FCD5B5',
          hair: '#451A03',
          hairStyle: 'short',
          facialHair: 'none',
          headwear: 'none',
          eyewear: 'none',
          irisColor: '#2563EB',
          shirt: accent || '#3B82F6',
          pants: '#1E293B',
          shoes: '#0F172A',
          trim: '#93C5FD',
          outfitStyle: 'casual',
        };
    }
  })();

  const isFemaleBase =
    base.torsoTaper < 0.91 ||
    kind === 'girl' ||
    kind === 'studentGirl' ||
    kind === 'teacherFemale' ||
    kind === 'villagerWoman' ||
    kind === 'nurse' ||
    kind === 'princess' ||
    kind === 'grandmother';

  if (!appearance) {
    return {
      ...base,
      eyelashes: base.eyelashes ?? isFemaleBase,
    };
  }

  const ageH =
    appearance.heightScale ??
    (appearance.ageGroup === 'baby'
      ? 0.64
      : appearance.ageGroup === 'kid'
        ? 0.8
        : appearance.ageGroup === 'teen'
          ? 0.91
          : 1.0);
  const ageHead =
    appearance.ageGroup === 'baby'
      ? 1.24
      : appearance.ageGroup === 'kid'
        ? 1.1
        : 0.96;

  const buildTaperMap: Record<RigBodyBuild, number> = {
    slim: 0.84,
    average: 0.98,
    athletic: 1.12,
    stout: 1.24,
    elder: 0.93,
  };
  const resolvedTaper = appearance.bodyBuild
    ? buildTaperMap[appearance.bodyBuild]
    : appearance.genderStyle === 'female'
      ? 0.86
      : 1.0;

  return {
    ...base,
    heightMul: ageH,
    headScale: ageHead,
    torsoTaper: resolvedTaper,
    headShape: appearance.headShape || base.headShape,
    skin: appearance.skinColor || base.skin,
    hair: appearance.hairColor || base.hair,
    hairStyle: appearance.hairStyle || base.hairStyle,
    facialHair: appearance.facialHair || base.facialHair,
    headwear: appearance.headwear || base.headwear,
    eyewear: appearance.eyewear || base.eyewear,
    shirt: accent || appearance.primaryColor || base.shirt,
    pants: appearance.secondaryColor || base.pants,
    shoes: appearance.shoeColor || base.shoes,
    trim: appearance.trimColor || base.trim,
    outfitStyle: appearance.outfitStyle || base.outfitStyle,
    bindi: appearance.bindi ?? base.bindi,
    eyelashes: appearance.genderStyle === 'female' || isFemaleBase,
    bodyBuild: appearance.bodyBuild ?? base.bodyBuild,
    veilStyle: appearance.veilStyle ?? base.veilStyle,
    neckwear: appearance.neckwear ?? base.neckwear,
    wrinkles: appearance.wrinkles ?? (appearance.ageGroup === 'elder' ? true : base.wrinkles),
    eyeShape: appearance.eyeShape ?? base.eyeShape,
    shorts: appearance.outfitStyle === 'tshirtShorts' && appearance.ageGroup === 'kid',
    hasCape:
      appearance.hasCape ??
      (appearance.outfitStyle === 'superhero' || appearance.outfitStyle === 'royalGown'),
    capeColor: appearance.capeColor || appearance.trimColor || base.trim,
    hasWings: appearance.hasWings,
    wingColor: appearance.wingColor || appearance.trimColor || '#F8FAFC',
  };
}

function drawLimbSegment(
  ctx: CanvasRenderingContext2D,
  upperLen: number,
  lowerLen: number,
  widthTop: number,
  widthBottom: number,
  upperAngle: number,
  lowerAngle: number,
  upperColor: string,
  lowerColor: string,
  endType: 'hand' | 'shoe',
  endColor: string,
  outlineW: number
) {
  ctx.save();
  ctx.rotate(upperAngle);

  // Upper Limb with 2.5D cylindrical shading
  ctx.fillStyle = makeCylinderGrad(ctx, -widthTop / 2, 0, widthTop / 2, 0, upperColor);
  ctx.strokeStyle = '#1E293B';
  ctx.lineWidth = outlineW;
  ctx.beginPath();
  ctx.roundRect(
    -widthTop / 2,
    -widthTop * 0.28,
    widthTop,
    upperLen + widthTop * 0.42,
    widthTop * 0.48
  );
  ctx.fill();
  ctx.stroke();

  ctx.translate(0, upperLen);
  ctx.rotate(lowerAngle);

  // Forearm / Shin with 2.5D cylindrical shading
  ctx.fillStyle = makeCylinderGrad(ctx, -widthBottom / 2, 0, widthBottom / 2, 0, lowerColor);
  ctx.beginPath();
  ctx.roundRect(
    -widthBottom / 2,
    -widthBottom * 0.25,
    widthBottom,
    lowerLen + widthBottom * 0.35,
    widthBottom * 0.46
  );
  ctx.fill();
  ctx.stroke();

  // Subtle joint crease highlight
  ctx.strokeStyle = 'rgba(255,255,255,0.22)';
  ctx.lineWidth = Math.max(0.8, outlineW * 0.45);
  ctx.beginPath();
  ctx.arc(0, 0, widthBottom * 0.32, Math.PI * 1.15, Math.PI * 1.85);
  ctx.stroke();

  ctx.translate(0, lowerLen);
  ctx.strokeStyle = '#1E293B';
  ctx.lineWidth = outlineW;
  if (endType === 'shoe') {
    const sw = widthBottom * 0.92;
    const sh = widthBottom * 0.46;
    const sx = widthBottom * 0.28;
    const sy = widthBottom * 0.12;
    // Sculpted 2.5D Sneaker / Shoe
    ctx.fillStyle = makeSphereGrad(ctx, sx, sy, sw, endColor, 0.22, 0.3);
    ctx.beginPath();
    ctx.roundRect(sx - sw * 0.72, sy - sh * 0.85, sw * 1.56, sh * 1.65, [
      sh * 0.65,
      sh * 0.95,
      sh * 0.4,
      sh * 0.4,
    ]);
    ctx.fill();
    ctx.stroke();
    // Crisp contrasting rubber sole
    ctx.fillStyle = '#F8FAFC';
    ctx.beginPath();
    ctx.roundRect(sx - sw * 0.74, sy + sh * 0.38, sw * 1.6, sh * 0.45, sh * 0.22);
    ctx.fill();
    ctx.stroke();
    // Glossy toe highlight
    ctx.fillStyle = 'rgba(255,255,255,0.28)';
    ctx.beginPath();
    ctx.ellipse(sx + sw * 0.35, sy - sh * 0.25, sw * 0.24, sh * 0.18, -0.2, 0, Math.PI * 2);
    ctx.fill();
  } else {
    // 2.5D Sculpted Palm + Thumb & Fingers
    const r = widthBottom * 0.56;
    const hy = widthBottom * 0.16;
    ctx.fillStyle = makeSphereGrad(ctx, 0, hy, r, endColor, 0.24, 0.22);
    // Thumb bump
    ctx.beginPath();
    ctx.ellipse(-r * 0.68, hy - r * 0.28, r * 0.36, r * 0.52, -0.45, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Rounded palm + finger mitten contour
    ctx.beginPath();
    ctx.roundRect(-r * 0.84, hy - r * 0.55, r * 1.72, r * 1.68, r * 0.72);
    ctx.fill();
    ctx.stroke();
    // Soft finger separation ticks
    ctx.strokeStyle = shadeHexColor(endColor, -0.35);
    ctx.lineWidth = Math.max(0.8, outlineW * 0.5);
    for (const fx of [-r * 0.24, r * 0.24]) {
      ctx.beginPath();
      ctx.moveTo(fx, hy + r * 0.52);
      ctx.lineTo(fx, hy + r * 0.96);
      ctx.stroke();
    }
  }

  ctx.restore();
}

function drawCartoonFace2D(
  ctx: CanvasRenderingContext2D,
  headR: number,
  expression: Expression2D,
  blinkClosed: boolean,
  lipOpen: number,
  kind: Character2DKind,
  activity: Animation2DState,
  tr: CharacterRigTraits
) {
  const effectiveExpr: Expression2D =
    activity === 'Cry'
      ? 'Cry'
      : activity === 'Laugh'
        ? 'Laughing'
        : activity === 'Fight / Punch' &&
            expression !== 'Scared' &&
            expression !== 'Cry'
          ? 'Angry'
          : activity === 'Scared / Shiver' && expression === 'Happy'
            ? 'Scared'
            : expression;
  const eyeY = -headR * 0.05;
  const eyeSpacing = headR * 0.36;
  const eyeRx = headR * 0.148;
  const isSleeping = activity === 'Sleep';
  const eyeRy = blinkClosed || isSleeping ? headR * 0.025 : headR * 0.185;

  // Soft 2.5D Cheek Blush Glow
  const blushColor =
    effectiveExpr === 'Angry' ? 'rgba(239,68,68,0.36)' : 'rgba(251,113,133,0.3)';
  for (const bx of [-headR * 0.44, headR * 0.54]) {
    if (typeof ctx.createRadialGradient === 'function') {
      const bg = ctx.createRadialGradient(bx, headR * 0.18, 1, bx, headR * 0.18, headR * 0.18);
      bg.addColorStop(0, blushColor);
      bg.addColorStop(1, 'rgba(251,113,133,0)');
      ctx.fillStyle = bg;
    } else {
      ctx.fillStyle = blushColor;
    }
    ctx.beginPath();
    ctx.ellipse(bx, headR * 0.18, headR * 0.18, headR * 0.1, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Expressive Layered 2.5D Eyes (Sclera + Gradient Iris + Pupil + Dual Specular Glints + Lashes)
  for (const ex of [-eyeSpacing * 0.42, eyeSpacing * 0.96]) {
    if (blinkClosed || isSleeping) {
      ctx.strokeStyle = '#1E293B';
      ctx.lineWidth = Math.max(1.6, headR * 0.07);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(ex - eyeRx, eyeY);
      ctx.quadraticCurveTo(ex, eyeY + headR * 0.05, ex + eyeRx, eyeY);
      ctx.stroke();
    } else if (effectiveExpr === 'Love Eyes') {
      const hs = eyeRx * 1.28;
      ctx.fillStyle = makeSphereGrad(ctx, ex, eyeY, hs, '#F43F5E', 0.25, 0.25);
      ctx.beginPath();
      ctx.moveTo(ex, eyeY + hs * 0.72);
      ctx.bezierCurveTo(ex - hs * 1.15, eyeY - hs * 0.2, ex - hs * 0.85, eyeY - hs * 1.22, ex, eyeY - hs * 0.35);
      ctx.bezierCurveTo(ex + hs * 0.85, eyeY - hs * 1.22, ex + hs * 1.15, eyeY - hs * 0.2, ex, eyeY + hs * 0.72);
      ctx.fill();
    } else if (effectiveExpr === 'Laughing') {
      ctx.strokeStyle = '#1E293B';
      ctx.lineWidth = Math.max(2, headR * 0.085);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(ex, eyeY + headR * 0.06, eyeRx * 0.96, Math.PI * 1.14, Math.PI * 1.86);
      ctx.stroke();
    } else {
      const scaleSurprised = effectiveExpr === 'Surprised' || effectiveExpr === 'Scared' ? 1.2 : 1;
      const rx = eyeRx * scaleSurprised;
      const ry = eyeRy * scaleSurprised * (tr.eyeShape === 'almond' ? 0.9 : 1);

      // Soft sclera shadow gradient
      ctx.fillStyle = makeSphereGrad(ctx, ex, eyeY, ry, '#FFFFFF', 0.05, 0.12);
      ctx.strokeStyle = '#1E293B';
      ctx.lineWidth = Math.max(1.2, headR * 0.045);
      ctx.beginPath();
      ctx.ellipse(ex, eyeY, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Rich Shaded Colored Iris
      const irisR = rx * (effectiveExpr === 'Surprised' || effectiveExpr === 'Scared' ? 0.54 : 0.76);
      const ix = ex + rx * 0.14;
      if (typeof ctx.createLinearGradient === 'function') {
        const ig = ctx.createLinearGradient(ix, eyeY - irisR, ix, eyeY + irisR);
        ig.addColorStop(0, shadeHexColor(tr.irisColor, -0.35));
        ig.addColorStop(0.55, tr.irisColor);
        ig.addColorStop(1, shadeHexColor(tr.irisColor, 0.32));
        ctx.fillStyle = ig;
      } else {
        ctx.fillStyle = tr.irisColor;
      }
      ctx.beginPath();
      ctx.arc(ix, eyeY, irisR, 0, Math.PI * 2);
      ctx.fill();

      // Deep Pupil
      const pupilR = irisR * 0.58;
      ctx.fillStyle = '#090D16';
      ctx.beginPath();
      ctx.arc(ix, eyeY, pupilR, 0, Math.PI * 2);
      ctx.fill();

      // Crisp White Dual Pixar Specular Glints
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(ix + irisR * 0.28, eyeY - irisR * 0.34, irisR * 0.32, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(ix - irisR * 0.26, eyeY + irisR * 0.28, irisR * 0.15, 0, Math.PI * 2);
      ctx.fill();

      // Upper Eyelid Accent Curve + Delicate Lashes
      ctx.strokeStyle = '#0F172A';
      ctx.lineWidth = Math.max(1.5, headR * 0.06);
      ctx.beginPath();
      ctx.arc(ex, eyeY, rx * 1.02, Math.PI * 1.08, Math.PI * 1.92);
      ctx.stroke();

      if (tr.eyelashes) {
        ctx.lineWidth = Math.max(1.1, headR * 0.042);
        ctx.beginPath();
        ctx.moveTo(ex + rx * 0.85, eyeY - ry * 0.42);
        ctx.lineTo(ex + rx * 1.24, eyeY - ry * 0.65);
        ctx.moveTo(ex + rx * 0.55, eyeY - ry * 0.75);
        ctx.lineTo(ex + rx * 0.88, eyeY - ry * 1.0);
        ctx.stroke();
      }

      if (effectiveExpr === 'Cry') {
        ctx.fillStyle = '#38BDF8';
        ctx.beginPath();
        ctx.ellipse(ex + eyeRx * 0.15, eyeY + eyeRy * 1.48, eyeRx * 0.4, eyeRy * 0.68, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  // Expressive Eyebrows
  ctx.strokeStyle = tr.hairStyle === 'elderWhite' ? '#CBD5E1' : '#1E293B';
  ctx.lineWidth = Math.max(1.7, headR * 0.08);
  ctx.lineCap = 'round';
  const browY = eyeY - headR * 0.29;
  for (const [idx, bx] of [-eyeSpacing * 0.42, eyeSpacing * 0.96].entries()) {
    ctx.beginPath();
    if (effectiveExpr === 'Angry') {
      const tilt = idx === 0 ? 0.1 : -0.11;
      ctx.moveTo(bx - eyeRx, browY - headR * tilt);
      ctx.lineTo(bx + eyeRx, browY + headR * tilt);
    } else if (effectiveExpr === 'Sad' || effectiveExpr === 'Cry' || effectiveExpr === 'Scared') {
      const tilt = idx === 0 ? -0.1 : 0.1;
      ctx.moveTo(bx - eyeRx, browY - headR * tilt);
      ctx.lineTo(bx + eyeRx, browY + headR * tilt);
    } else if (effectiveExpr === 'Surprised') {
      ctx.arc(bx, browY - headR * 0.05, eyeRx, Math.PI * 1.15, Math.PI * 1.85);
    } else {
      ctx.moveTo(bx - eyeRx * 0.88, browY);
      ctx.quadraticCurveTo(bx, browY - headR * 0.07, bx + eyeRx * 0.88, browY);
    }
    ctx.stroke();
  }

  // Gentle Elder Wrinkles (Smile & Forehead Lines)
  if (tr.wrinkles) {
    ctx.strokeStyle = shadeHexColor(tr.skin, -0.32);
    ctx.lineWidth = Math.max(1, headR * 0.032);
    ctx.beginPath();
    // Forehead lines
    ctx.moveTo(-headR * 0.2, -headR * 0.46);
    ctx.quadraticCurveTo(headR * 0.06, -headR * 0.5, headR * 0.34, -headR * 0.46);
    // Smile creases
    ctx.moveTo(-headR * 0.28, headR * 0.25);
    ctx.quadraticCurveTo(-headR * 0.36, headR * 0.38, -headR * 0.24, headR * 0.48);
    ctx.moveTo(headR * 0.48, headR * 0.25);
    ctx.quadraticCurveTo(headR * 0.56, headR * 0.38, headR * 0.45, headR * 0.48);
    ctx.stroke();
  }

  // Sculpted 2.5D Cartoon Nose with Subtle Specular Highlight
  ctx.fillStyle = shadeHexColor(tr.skin, -0.14);
  ctx.beginPath();
  ctx.ellipse(headR * 0.18, headR * 0.13, headR * 0.095, headR * 0.065, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = shadeHexColor(tr.skin, -0.36);
  ctx.lineWidth = Math.max(1.2, headR * 0.042);
  ctx.beginPath();
  ctx.arc(headR * 0.16, headR * 0.12, headR * 0.078, -Math.PI * 0.45, Math.PI * 0.55);
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.42)';
  ctx.beginPath();
  ctx.arc(headR * 0.14, headR * 0.09, headR * 0.025, 0, Math.PI * 2);
  ctx.fill();

  // Eyewear (Glasses / Cool Sunglasses)
  if (tr.eyewear === 'glasses') {
    ctx.strokeStyle = '#1E293B';
    ctx.lineWidth = Math.max(1.5, headR * 0.055);
    const r = headR * 0.225;
    for (const gx of [-eyeSpacing * 0.42, eyeSpacing * 0.96]) {
      ctx.fillStyle = 'rgba(186, 230, 253, 0.22)';
      ctx.beginPath();
      ctx.arc(gx, eyeY, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.moveTo(-eyeSpacing * 0.42 + r, eyeY);
    ctx.lineTo(eyeSpacing * 0.96 - r, eyeY);
    ctx.stroke();
  } else if (tr.eyewear === 'sunglasses') {
    const rw = headR * 0.36;
    const rh = headR * 0.28;
    ctx.fillStyle = '#090D16';
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = Math.max(1.5, headR * 0.055);
    for (const gx of [-eyeSpacing * 0.42, eyeSpacing * 0.96]) {
      ctx.beginPath();
      ctx.roundRect(gx - rw / 2, eyeY - rh / 2, rw, rh, [4, 4, 9, 9]);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,0.48)';
      ctx.lineWidth = Math.max(1.2, headR * 0.035);
      ctx.beginPath();
      ctx.moveTo(gx - rw * 0.25, eyeY - rh * 0.3);
      ctx.lineTo(gx + rw * 0.1, eyeY + rh * 0.25);
      ctx.stroke();
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = Math.max(1.5, headR * 0.055);
    }
    ctx.beginPath();
    ctx.moveTo(-eyeSpacing * 0.42 + rw / 2, eyeY - rh * 0.25);
    ctx.lineTo(eyeSpacing * 0.96 - rw / 2, eyeY - rh * 0.25);
    ctx.stroke();
  }

  // Superhero Mask
  if (kind === 'superhero') {
    ctx.fillStyle = 'rgba(15, 23, 42, 0.86)';
    ctx.beginPath();
    ctx.roundRect(-headR * 0.56, eyeY - headR * 0.21, headR * 1.32, headR * 0.39, headR * 0.16);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.ellipse(-eyeSpacing * 0.42, eyeY, eyeRx * 0.85, eyeRy * 0.7, 0, 0, Math.PI * 2);
    ctx.ellipse(eyeSpacing * 0.96, eyeY, eyeRx * 0.85, eyeRy * 0.7, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Facial Hair (White Beard / Full Beard / Mustache)
  if (tr.facialHair === 'whiteBeard' || tr.facialHair === 'fullBeard') {
    const beardHex = tr.facialHair === 'whiteBeard' ? '#E2E8F0' : tr.hair;
    ctx.fillStyle = makeCylinderGrad(ctx, -headR * 0.5, 0, headR * 0.7, headR, beardHex, 0.18, 0.2);
    ctx.strokeStyle = '#1E293B';
    ctx.lineWidth = Math.max(1.2, headR * 0.04);
    ctx.beginPath();
    ctx.moveTo(-headR * 0.52, headR * 0.18);
    ctx.quadraticCurveTo(headR * 0.12, headR * 1.38, headR * 0.74, headR * 0.22);
    ctx.quadraticCurveTo(headR * 0.12, headR * 0.65, -headR * 0.52, headR * 0.18);
    ctx.fill();
    ctx.stroke();
  }
  if (tr.facialHair !== 'none') {
    ctx.fillStyle = tr.facialHair === 'whiteBeard' ? '#F8FAFC' : shadeHexColor(tr.hair, -0.15);
    ctx.beginPath();
    ctx.ellipse(-headR * 0.02, headR * 0.26, headR * 0.19, headR * 0.075, -0.22, 0, Math.PI * 2);
    ctx.ellipse(headR * 0.3, headR * 0.26, headR * 0.19, headR * 0.075, 0.22, 0, Math.PI * 2);
    ctx.fill();
  }

  // Bindi
  if (tr.bindi) {
    ctx.fillStyle = '#EF4444';
    ctx.beginPath();
    ctx.arc(headR * 0.14, eyeY - headR * 0.2, headR * 0.062, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.beginPath();
    ctx.arc(headR * 0.125, eyeY - headR * 0.215, headR * 0.02, 0, Math.PI * 2);
    ctx.fill();
  }

  // Mouth
  const mx = headR * 0.14;
  const my = headR * 0.42;
  const mouthOpen = Math.max(0, Math.min(1, lipOpen));
  ctx.strokeStyle = '#1E293B';
  ctx.lineWidth = Math.max(1.5, headR * 0.065);
  ctx.lineCap = 'round';

  if (kind === 'baby' && mouthOpen < 0.12 && effectiveExpr !== 'Cry') {
    ctx.fillStyle = makeSphereGrad(ctx, mx, my, headR * 0.14, '#38BDF8');
    ctx.beginPath();
    ctx.arc(mx, my, headR * 0.14, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    return;
  }

  if (mouthOpen > 0.12) {
    const mw = headR * (0.21 + mouthOpen * 0.12);
    const mh = headR * (0.08 + mouthOpen * 0.18);
    ctx.fillStyle = '#7F1D1D';
    ctx.beginPath();
    ctx.ellipse(mx, my, mw, mh, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#FB7185';
    ctx.beginPath();
    ctx.ellipse(mx, my + mh * 0.45, mw * 0.65, mh * 0.35, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(mx - mw * 0.55, my - mh * 0.72, mw * 1.1, mh * 0.35);
  } else if (effectiveExpr === 'Laughing') {
    ctx.fillStyle = '#991B1B';
    ctx.beginPath();
    ctx.arc(mx, my - headR * 0.06, headR * 0.26, 0.05, Math.PI - 0.05);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(mx - headR * 0.18, my - headR * 0.06, headR * 0.36, headR * 0.08);
  } else if (effectiveExpr === 'Surprised' || effectiveExpr === 'Scared') {
    ctx.fillStyle = '#7F1D1D';
    ctx.beginPath();
    ctx.ellipse(mx, my + headR * 0.02, headR * 0.15, headR * 0.2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (effectiveExpr === 'Sad' || effectiveExpr === 'Cry') {
    ctx.beginPath();
    ctx.arc(mx, my + headR * 0.18, headR * 0.21, Math.PI * 1.16, Math.PI * 1.84);
    ctx.stroke();
  } else if (effectiveExpr === 'Angry') {
    ctx.beginPath();
    ctx.moveTo(mx - headR * 0.18, my + headR * 0.06);
    ctx.quadraticCurveTo(mx, my - headR * 0.07, mx + headR * 0.18, my + headR * 0.05);
    ctx.stroke();
  } else if (effectiveExpr === 'Love Eyes') {
    // Sweet closed rosy smile / tender affection curve (mouth stays closed unless speaking)
    ctx.strokeStyle = '#BE123C';
    ctx.lineWidth = Math.max(1.5, headR * 0.062);
    ctx.beginPath();
    ctx.arc(mx, my - headR * 0.02, headR * 0.16, 0.22 * Math.PI, 0.78 * Math.PI);
    ctx.stroke();
    ctx.fillStyle = 'rgba(251, 113, 133, 0.55)';
    ctx.beginPath();
    ctx.ellipse(mx + headR * 0.04, my + headR * 0.06, headR * 0.08, headR * 0.04, 0, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.beginPath();
    ctx.arc(mx, my - headR * 0.04, headR * 0.2, 0.15 * Math.PI, 0.85 * Math.PI);
    ctx.stroke();
    if (tr.eyelashes) {
      // Soft rose lip tint curve for female/princess characters
      ctx.strokeStyle = 'rgba(244, 63, 94, 0.45)';
      ctx.lineWidth = Math.max(1.2, headR * 0.05);
      ctx.beginPath();
      ctx.arc(mx, my + headR * 0.01, headR * 0.14, 0.2 * Math.PI, 0.8 * Math.PI);
      ctx.stroke();
    }
  }
}

function drawHairAndHeadgear2D(
  ctx: CanvasRenderingContext2D,
  headR: number,
  kind: Character2DKind,
  tr: CharacterRigTraits,
  outlineW: number
) {
  ctx.save();
  ctx.strokeStyle = '#1E293B';
  ctx.lineWidth = outlineW;
  const hairColor = tr.hair;
  const hairFill = makeSphereGrad(ctx, 0, -headR * 0.42, headR * 1.1, hairColor, 0.22, 0.24);
  const hs = tr.hairStyle;

  // Hair styles with 2.5D shading
  if (hs === 'braids') {
    ctx.fillStyle = hairFill;
    for (const [bx, by, br] of [
      [-headR * 0.96, -headR * 0.02, headR * 0.34],
      [-headR * 1.06, headR * 0.34, headR * 0.28],
      [-headR * 1.02, headR * 0.66, headR * 0.22],
    ]) {
      ctx.beginPath();
      ctx.arc(bx, by, br, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.fillStyle = tr.shirt;
    ctx.beginPath();
    ctx.arc(-headR * 0.78, -headR * 0.24, headR * 0.16, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = hairFill;
    ctx.beginPath();
    ctx.arc(0, -headR * 0.25, headR * 1.03, Math.PI * 0.96, Math.PI * 2.02);
    ctx.fill();
    ctx.stroke();
  } else if (hs === 'bun') {
    ctx.fillStyle = hairFill;
    ctx.beginPath();
    ctx.arc(-headR * 0.94, -headR * 0.45, headR * 0.38, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, -headR * 0.22, headR * 1.03, Math.PI * 0.96, Math.PI * 2.04);
    ctx.fill();
    ctx.stroke();
  } else if (hs === 'long') {
    ctx.fillStyle = hairFill;
    ctx.beginPath();
    ctx.ellipse(-headR * 0.62, headR * 0.36, headR * 0.46, headR * 0.92, 0.14, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, -headR * 0.24, headR * 1.03, Math.PI * 0.96, Math.PI * 2.04);
    ctx.fill();
    ctx.stroke();
  } else if (hs === 'bob') {
    ctx.fillStyle = hairFill;
    ctx.beginPath();
    ctx.arc(-headR * 0.62, headR * 0.08, headR * 0.48, Math.PI * 0.5, Math.PI * 1.5);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, -headR * 0.22, headR * 1.03, Math.PI * 0.95, Math.PI * 2.04);
    ctx.fill();
    ctx.stroke();
  } else if (hs === 'elderWhite') {
    ctx.fillStyle = hairFill;
    ctx.beginPath();
    ctx.arc(-headR * 0.72, -headR * 0.35, headR * 0.38, Math.PI * 0.7, Math.PI * 1.7);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, -headR * 0.34, headR * 0.96, Math.PI * 1.02, Math.PI * 1.98);
    ctx.fill();
    ctx.stroke();
  } else if (hs === 'curly') {
    ctx.fillStyle = hairFill;
    for (const [cx, cy, cr] of [
      [-headR * 0.65, -headR * 0.65, headR * 0.36],
      [-headR * 0.15, -headR * 0.95, headR * 0.4],
      [headR * 0.42, -headR * 0.85, headR * 0.36],
      [-headR * 0.88, -headR * 0.22, headR * 0.3],
    ]) {
      ctx.beginPath();
      ctx.arc(cx, cy, cr, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  } else if (hs === 'parted') {
    ctx.fillStyle = hairFill;
    ctx.beginPath();
    ctx.arc(0, -headR * 0.22, headR * 1.03, Math.PI * 0.96, Math.PI * 2.04);
    ctx.quadraticCurveTo(headR * 0.35, -headR * 0.62, -headR * 0.75, -headR * 0.45);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (hs === 'spiky') {
    ctx.fillStyle = hairFill;
    ctx.beginPath();
    ctx.arc(0, -headR * 0.22, headR * 1.02, Math.PI * 0.95, Math.PI * 2.05);
    ctx.lineTo(headR * 0.58, -headR * 0.98);
    ctx.lineTo(headR * 0.2, -headR * 1.28);
    ctx.lineTo(-headR * 0.14, -headR * 1.05);
    ctx.lineTo(-headR * 0.54, -headR * 1.24);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (hs === 'short') {
    ctx.fillStyle = hairFill;
    ctx.beginPath();
    ctx.arc(0, -headR * 0.24, headR * 1.02, Math.PI * 0.96, Math.PI * 2.04);
    ctx.fill();
    ctx.stroke();
  }

  // Volumetric glossy hair sheen arc
  if (hs !== 'bald') {
    ctx.strokeStyle = 'rgba(255,255,255,0.28)';
    ctx.lineWidth = Math.max(1.4, headR * 0.085);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(0, -headR * 0.32, headR * 0.78, Math.PI * 1.18, Math.PI * 1.66);
    ctx.stroke();
    ctx.strokeStyle = '#1E293B';
    ctx.lineWidth = outlineW;
  }

  // Saree Veil / Ghomta or Dupatta Drape (Village Bride / Grandmother)
  if (tr.veilStyle === 'ghomta' || tr.veilStyle === 'dupatta') {
    const veilHex = tr.veilStyle === 'ghomta' ? tr.shirt : shadeHexColor(tr.shirt, 0.14);
    ctx.fillStyle = makeSphereGrad(ctx, -headR * 0.2, -headR * 0.2, headR * 1.3, veilHex, 0.2, 0.22);
    ctx.beginPath();
    ctx.arc(0, -headR * 0.2, headR * 1.14, Math.PI * 0.92, Math.PI * 2.04);
    ctx.quadraticCurveTo(headR * 0.55, -headR * 0.55, -headR * 0.55, -headR * 0.25);
    ctx.quadraticCurveTo(-headR * 1.05, headR * 0.45, -headR * 1.15, headR * 1.15);
    ctx.lineTo(-headR * 1.32, headR * 0.92);
    ctx.quadraticCurveTo(-headR * 1.28, -headR * 0.4, -headR * 1.08, -headR * 0.2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Zari golden veil trim border
    ctx.strokeStyle = tr.trim || '#FACC15';
    ctx.lineWidth = Math.max(1.8, headR * 0.085);
    ctx.beginPath();
    ctx.arc(0, -headR * 0.2, headR * 1.12, Math.PI * 1.02, Math.PI * 1.98);
    ctx.stroke();
    ctx.strokeStyle = '#1E293B';
    ctx.lineWidth = outlineW;
  }

  // Monster / Demon Horns (from kind === 'monster' OR explicit headwear === 'horns')
  if (kind === 'monster' || tr.headwear === 'horns') {
    const hornHex = kind === 'monster' ? '#FACC15' : tr.trim || '#F59E0B';
    ctx.fillStyle = makeSphereGrad(ctx, 0, -headR, headR * 0.55, hornHex);
    for (const sx of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(sx * headR * 0.42, -headR * 0.78);
      ctx.quadraticCurveTo(sx * headR * 0.92, -headR * 1.15, sx * headR * 0.72, -headR * 1.5);
      ctx.quadraticCurveTo(sx * headR * 0.62, -headR * 1.0, sx * headR * 0.78, -headR * 0.68);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
  }

  // Headwear Layer (2.5D shaded)
  const hw = tr.headwear;
  if (hw === 'policeCap') {
    ctx.fillStyle = makeCylinderGrad(ctx, -headR, 0, headR, 0, tr.shirt || '#1E3A8A');
    ctx.beginPath();
    ctx.roundRect(-headR * 1.02, -headR * 1.25, headR * 2.04, headR * 0.58, headR * 0.22);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#0F172A';
    ctx.beginPath();
    ctx.ellipse(headR * 0.35, -headR * 0.68, headR * 0.92, headR * 0.16, 0.06, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = tr.trim || '#FACC15';
    ctx.beginPath();
    ctx.arc(headR * 0.15, -headR * 0.96, headR * 0.16, 0, Math.PI * 2);
    ctx.fill();
  } else if (hw === 'fedora') {
    const fHex = tr.shirt === '#F8FAFC' ? '#334155' : tr.shirt;
    ctx.fillStyle = makeCylinderGrad(ctx, -headR, 0, headR, 0, fHex);
    ctx.beginPath();
    ctx.ellipse(0, -headR * 0.76, headR * 1.38, headR * 0.2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.roundRect(-headR * 0.74, -headR * 1.34, headR * 1.48, headR * 0.6, [10, 10, 2, 2]);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = tr.trim || '#F59E0B';
    ctx.fillRect(-headR * 0.73, -headR * 0.92, headR * 1.46, headR * 0.14);
  } else if (hw === 'turban') {
    const turbHex = tr.trim || '#F59E0B';
    ctx.fillStyle = makeSphereGrad(ctx, 0, -headR * 0.9, headR * 0.95, turbHex);
    ctx.beginPath();
    ctx.arc(-headR * 0.28, -headR * 0.88, headR * 0.78, 0, Math.PI * 2);
    ctx.arc(headR * 0.3, -headR * 0.88, headR * 0.74, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Pleated diagonal fold lines + royal Kalgi crest jewel
    ctx.strokeStyle = shadeHexColor(turbHex, -0.35);
    ctx.lineWidth = Math.max(1.2, outlineW * 0.65);
    ctx.beginPath();
    ctx.arc(0, -headR * 0.95, headR * 0.7, Math.PI * 1.05, Math.PI * 1.9);
    ctx.stroke();
    ctx.strokeStyle = '#1E293B';
    ctx.lineWidth = outlineW;
    ctx.fillStyle = '#FDE047';
    ctx.beginPath();
    ctx.ellipse(headR * 0.18, -headR * 1.32, headR * 0.11, headR * 0.26, 0.18, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#E11D48';
    ctx.beginPath();
    ctx.arc(headR * 0.14, -headR * 1.02, headR * 0.14, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (hw === 'hijab') {
    // Smooth draped head scarf framing face & neck cleanly
    const hijabColor = tr.shirt || '#EC4899';
    ctx.fillStyle = makeSphereGrad(ctx, -headR * 0.1, -headR * 0.2, headR * 1.25, hijabColor, 0.2, 0.22);
    ctx.beginPath();
    ctx.arc(0, -headR * 0.16, headR * 1.15, Math.PI * 0.84, Math.PI * 2.12);
    ctx.quadraticCurveTo(headR * 0.76, -headR * 0.78, -headR * 0.56, -headR * 0.32);
    ctx.quadraticCurveTo(-headR * 1.08, headR * 0.48, -headR * 1.1, headR * 1.18);
    ctx.lineTo(headR * 0.42, headR * 1.18);
    ctx.quadraticCurveTo(headR * 0.85, headR * 0.85, headR * 0.88, headR * 0.38);
    ctx.quadraticCurveTo(headR * 0.18, headR * 0.85, -headR * 0.65, headR * 0.78);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Delicate golden border along forehead fold
    ctx.strokeStyle = tr.trim || '#FDE047';
    ctx.lineWidth = Math.max(1.6, headR * 0.075);
    ctx.beginPath();
    ctx.arc(0, -headR * 0.16, headR * 1.1, Math.PI * 1.06, Math.PI * 1.94);
    ctx.stroke();
    ctx.strokeStyle = '#1E293B';
    ctx.lineWidth = outlineW;
  } else if (hw === 'helmet') {
    const helmHex = tr.shirt && tr.shirt !== '#1E293B' ? tr.shirt : '#94A3B8';
    ctx.fillStyle = makeCylinderGrad(ctx, -headR * 1.1, 0, headR * 1.1, 0, helmHex);
    ctx.beginPath();
    ctx.arc(0, -headR * 0.22, headR * 1.14, Math.PI * 0.9, Math.PI * 2.1);
    ctx.lineTo(headR * 1.05, headR * 0.22);
    ctx.lineTo(headR * 0.7, -headR * 0.16);
    ctx.lineTo(-headR * 0.75, -headR * 0.16);
    ctx.lineTo(-headR * 1.08, headR * 0.26);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Visor crest & shine
    ctx.fillStyle = tr.trim || '#FACC15';
    ctx.beginPath();
    ctx.roundRect(-headR * 0.16, -headR * 1.44, headR * 0.32, headR * 0.38, 4);
    ctx.fill();
    ctx.stroke();
  } else if (hw === 'wizardHat') {
    const wizHex = tr.shirt || '#4C1D95';
    ctx.fillStyle = makeSphereGrad(ctx, 0, -headR * 1.0, headR * 1.2, wizHex);
    ctx.beginPath();
    ctx.ellipse(0, -headR * 0.72, headR * 1.56, headR * 0.24, -0.05, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-headR * 0.82, -headR * 0.76);
    ctx.quadraticCurveTo(-headR * 0.25, -headR * 1.85, headR * 0.28, -headR * 2.25);
    ctx.quadraticCurveTo(headR * 0.45, -headR * 1.35, headR * 0.82, -headR * 0.76);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = tr.trim || '#FACC15';
    ctx.fillRect(-headR * 0.82, -headR * 0.9, headR * 1.64, headR * 0.14);
  } else if (hw === 'chefHat') {
    ctx.fillStyle = makeSphereGrad(ctx, 0, -headR * 1.4, headR * 0.8, '#FFFFFF', 0.05, 0.14);
    ctx.beginPath();
    ctx.arc(-headR * 0.35, -headR * 1.35, headR * 0.48, 0, Math.PI * 2);
    ctx.arc(headR * 0.35, -headR * 1.35, headR * 0.48, 0, Math.PI * 2);
    ctx.arc(0, -headR * 1.55, headR * 0.54, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillRect(-headR * 0.72, -headR * 1.15, headR * 1.44, headR * 0.44);
    ctx.strokeRect(-headR * 0.72, -headR * 1.15, headR * 1.44, headR * 0.44);
  } else if (hw === 'strawHat') {
    ctx.fillStyle = makeSphereGrad(ctx, 0, -headR * 0.8, headR * 1.1, '#FACC15');
    ctx.beginPath();
    ctx.ellipse(0, -headR * 0.72, headR * 1.55, headR * 0.26, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, -headR * 0.75, headR * 0.85, Math.PI, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#EF4444';
    ctx.fillRect(-headR * 0.82, -headR * 0.88, headR * 1.64, headR * 0.14);
  } else if (hw === 'nurseCap') {
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.roundRect(-headR * 0.65, -headR * 1.38, headR * 1.3, headR * 0.54, 6);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#EF4444';
    ctx.fillRect(-headR * 0.08, -headR * 1.28, headR * 0.16, headR * 0.34);
    ctx.fillRect(-headR * 0.17, -headR * 1.19, headR * 0.34, headR * 0.16);
  } else if (hw === 'crown') {
    ctx.fillStyle = makeCylinderGrad(ctx, -headR * 0.65, 0, headR * 0.65, 0, '#FACC15', 0.32, 0.22);
    ctx.beginPath();
    ctx.moveTo(-headR * 0.62, -headR * 0.88);
    ctx.lineTo(-headR * 0.52, -headR * 1.48);
    ctx.lineTo(-headR * 0.2, -headR * 1.15);
    ctx.lineTo(0, -headR * 1.62);
    ctx.lineTo(headR * 0.2, -headR * 1.15);
    ctx.lineTo(headR * 0.54, -headR * 1.48);
    ctx.lineTo(headR * 0.62, -headR * 0.88);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Three jeweled crown gems (Ruby, Sapphire, Emerald)
    for (const [gx, gy, gColor] of [
      [-headR * 0.26, -headR * 1.05, '#2563EB'],
      [0, -headR * 1.12, '#E11D48'],
      [headR * 0.28, -headR * 1.05, '#16A34A'],
    ] as const) {
      ctx.fillStyle = gColor;
      ctx.beginPath();
      ctx.arc(gx, gy, headR * 0.09, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (hw === 'cap') {
    ctx.fillStyle = makeSphereGrad(ctx, 0, -headR * 0.6, headR, tr.shirt || '#22C55E');
    ctx.beginPath();
    ctx.arc(0, -headR * 0.45, headR * 1.04, Math.PI, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = tr.trim || '#FACC15';
    ctx.beginPath();
    ctx.ellipse(headR * 0.68, -headR * 0.48, headR * 0.72, headR * 0.15, 0.08, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  ctx.restore();
}

function drawHandItemAtAnchor(
  ctx: CanvasRenderingContext2D,
  handItem: ActorHandItem2D,
  unitSize: number,
  outlineW: number,
  onCustomImageReady?: () => void
): number {
  if (!handItem || handItem.id === 'none') return 0;
  const s = Math.max(0.4, Math.min(2.2, handItem.scale || 1));
  const rad = ((handItem.rotationDeg || 0) * Math.PI) / 180;
  const itemR = unitSize * 0.55 * s;

  ctx.save();
  ctx.rotate(rad);
  ctx.scale(s, s);
  ctx.strokeStyle = '#1E293B';
  ctx.lineWidth = Math.max(1.2, outlineW * 0.85);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  const u = unitSize;
  switch (handItem.id) {
    case 'phone': {
      ctx.fillStyle = '#0F172A';
      ctx.beginPath();
      ctx.roundRect(-u * 0.14, -u * 0.32, u * 0.28, u * 0.46, 3);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#38BDF8';
      ctx.fillRect(-u * 0.1, -u * 0.26, u * 0.2, u * 0.34);
      break;
    }
    case 'umbrella': {
      ctx.strokeStyle = '#78350F';
      ctx.lineWidth = Math.max(2, outlineW * 1.1);
      ctx.beginPath();
      ctx.moveTo(0, u * 0.1);
      ctx.lineTo(0, -u * 0.95);
      ctx.stroke();
      ctx.fillStyle = '#EF4444';
      ctx.strokeStyle = '#1E293B';
      ctx.lineWidth = outlineW * 0.85;
      ctx.beginPath();
      ctx.arc(0, -u * 0.68, u * 0.72, Math.PI, Math.PI * 2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      break;
    }
    case 'bag': {
      ctx.strokeStyle = '#78350F';
      ctx.lineWidth = Math.max(2, outlineW);
      ctx.beginPath();
      ctx.arc(0, u * 0.1, u * 0.16, Math.PI, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#3B82F6';
      ctx.strokeStyle = '#1E293B';
      ctx.beginPath();
      ctx.roundRect(-u * 0.28, u * 0.08, u * 0.56, u * 0.52, 5);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#FACC15';
      ctx.fillRect(-u * 0.1, u * 0.24, u * 0.2, u * 0.12);
      break;
    }
    case 'book': {
      ctx.fillStyle = '#38BDF8';
      ctx.beginPath();
      ctx.roundRect(-u * 0.34, -u * 0.2, u * 0.68, u * 0.46, 3);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(-u * 0.28, -u * 0.14, u * 0.25, u * 0.34);
      ctx.fillRect(u * 0.03, -u * 0.14, u * 0.25, u * 0.34);
      break;
    }
    case 'teaCup': {
      ctx.fillStyle = '#FACC15';
      ctx.beginPath();
      ctx.roundRect(-u * 0.18, -u * 0.26, u * 0.36, u * 0.36, [2, 2, 7, 7]);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(u * 0.2, -u * 0.08, u * 0.1, -Math.PI / 2, Math.PI / 2);
      ctx.stroke();
      break;
    }
    case 'stick': {
      ctx.strokeStyle = '#92400E';
      ctx.lineWidth = Math.max(2.6, outlineW * 1.45);
      ctx.beginPath();
      ctx.moveTo(0, -u * 0.15);
      ctx.lineTo(0, u * 1.15);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(u * 0.1, -u * 0.15, u * 0.1, Math.PI, Math.PI * 2);
      ctx.stroke();
      break;
    }
    case 'flower': {
      ctx.strokeStyle = '#16A34A';
      ctx.lineWidth = Math.max(2, outlineW);
      ctx.beginPath();
      ctx.moveTo(0, u * 0.12);
      ctx.lineTo(0, -u * 0.45);
      ctx.stroke();
      ctx.fillStyle = '#F43F5E';
      ctx.strokeStyle = '#1E293B';
      for (let i = 0; i < 5; i++) {
        const ang = (i * Math.PI * 2) / 5;
        ctx.beginPath();
        ctx.arc(Math.cos(ang) * u * 0.14, -u * 0.5 + Math.sin(ang) * u * 0.14, u * 0.1, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = '#FACC15';
      ctx.beginPath();
      ctx.arc(0, -u * 0.5, u * 0.09, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'mic': {
      ctx.fillStyle = '#334155';
      ctx.beginPath();
      ctx.roundRect(-u * 0.07, -u * 0.26, u * 0.14, u * 0.42, 3);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#CBD5E1';
      ctx.beginPath();
      ctx.arc(0, -u * 0.34, u * 0.15, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      break;
    }
    case 'money': {
      ctx.fillStyle = '#22C55E';
      ctx.beginPath();
      ctx.roundRect(-u * 0.28, -u * 0.26, u * 0.56, u * 0.3, 3);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#DCFCE7';
      ctx.font = `800 ${Math.max(7, Math.round(u * 0.22))}px "Outfit", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('$', 0, -u * 0.11);
      break;
    }
    case 'gift': {
      ctx.fillStyle = '#EC4899';
      ctx.beginPath();
      ctx.roundRect(-u * 0.24, -u * 0.34, u * 0.48, u * 0.46, 4);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#FACC15';
      ctx.fillRect(-u * 0.06, -u * 0.34, u * 0.12, u * 0.46);
      ctx.fillRect(-u * 0.24, -u * 0.16, u * 0.48, u * 0.1);
      break;
    }
    case 'torch': {
      ctx.fillStyle = '#475569';
      ctx.beginPath();
      ctx.roundRect(-u * 0.12, -u * 0.38, u * 0.24, u * 0.46, 3);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#FDE047';
      ctx.beginPath();
      ctx.moveTo(-u * 0.12, -u * 0.38);
      ctx.lineTo(-u * 0.42, -u * 0.85);
      ctx.lineTo(u * 0.42, -u * 0.85);
      ctx.lineTo(u * 0.12, -u * 0.38);
      ctx.closePath();
      ctx.globalAlpha = 0.55;
      ctx.fill();
      ctx.globalAlpha = 1;
      break;
    }
    case 'batSword': {
      ctx.fillStyle = '#D97706';
      ctx.beginPath();
      ctx.roundRect(-u * 0.09, -u * 0.92, u * 0.18, u * 0.72, 4);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#0F172A';
      ctx.fillRect(-u * 0.05, -u * 0.2, u * 0.1, u * 0.28);
      break;
    }
    case 'custom': {
      if (handItem.customImageUrl) {
        const img = preloadCustomSpriteImage(handItem.customImageUrl, onCustomImageReady);
        const dim = u * 0.85;
        if (img && img.naturalWidth > 0 && img.naturalHeight > 0) {
          const aspect = img.naturalWidth / img.naturalHeight;
          const dw = aspect >= 1 ? dim : dim * aspect;
          const dh = aspect >= 1 ? dim / aspect : dim;
          ctx.drawImage(img, -dw / 2, -dh / 2, dw, dh);
        } else {
          ctx.fillStyle = 'rgba(56, 189, 248, 0.35)';
          ctx.beginPath();
          ctx.arc(0, 0, dim * 0.35, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      break;
    }
    default:
      break;
  }

  ctx.restore();
  return itemR;
}

function drawHuman2D(
  ctx: CanvasRenderingContext2D,
  kind: Character2DKind,
  baseH: number,
  accent: string,
  options: DrawActor2DOptions,
  appearance?: CustomCharacterRig2D
): { handOffset?: { dx: number; dy: number; r: number } } {
  const tr = getCharacterTraits(kind, accent, appearance);
  const H = baseH * tr.heightMul;
  const pose = computeHumanPose(options.activity, options.poseTime);
  const outlineW = Math.max(1.5, H * 0.014);

  const hipHeight = H * 0.36;
  const torsoH = H * 0.31;
  const torsoW = H * 0.215 * tr.torsoTaper;
  const headR = H * 0.165 * tr.headScale;
  const thighLen = hipHeight * 0.52;
  const shinLen = hipHeight * 0.48;
  const upperArmLen = torsoH * 0.48;
  const foreArmLen = torsoH * 0.46;

  // Ground Shadow
  const jumpScale = Math.max(0.55, 1 + pose.hipY * 1.5);
  const lungeOffsetX = (pose.hipX || 0) * H;
  const isLyingFlat = Math.abs(pose.wholeBodyRot) > 1.2;
  ctx.fillStyle = 'rgba(15, 23, 42, 0.24)';
  ctx.beginPath();
  if (isLyingFlat) {
    ctx.ellipse(
      torsoW * 0.65,
      H * 0.01,
      torsoW * 1.95,
      H * 0.055,
      0,
      0,
      Math.PI * 2
    );
  } else {
    ctx.ellipse(lungeOffsetX * 0.7, 0, torsoW * 0.85 * jumpScale, H * 0.042 * jumpScale, 0, 0, Math.PI * 2);
  }
  ctx.fill();

  ctx.save();
  if (lungeOffsetX !== 0) {
    ctx.translate(lungeOffsetX, 0);
  }
  if (pose.wholeBodyRot !== 0) {
    const pivotY = isLyingFlat ? H * 0.12 : H * 0.22;
    ctx.translate(0, -pivotY);
    ctx.rotate(pose.wholeBodyRot);
    ctx.translate(0, pivotY);
  }

  const hipY = -hipHeight + pose.hipY * H;

  // Back Arm
  ctx.save();
  ctx.translate(0, hipY);
  ctx.rotate(pose.torsoLean);
  ctx.translate(-torsoW * 0.36, -torsoH * 0.86);
  drawLimbSegment(
    ctx,
    upperArmLen,
    foreArmLen,
    torsoW * 0.33,
    torsoW * 0.27,
    pose.leftShoulder,
    pose.leftElbow,
    tr.shirt,
    tr.skin,
    'hand',
    tr.skin,
    outlineW
  );
  ctx.restore();

  // Back Leg
  ctx.save();
  ctx.translate(-torsoW * 0.22, hipY);
  drawLimbSegment(
    ctx,
    thighLen,
    shinLen,
    torsoW * 0.42,
    torsoW * 0.34,
    pose.leftHip,
    pose.leftKnee,
    tr.pants,
    tr.shorts ? tr.skin : tr.pants,
    'shoe',
    tr.shoes,
    outlineW
  );
  ctx.restore();

  // Optional Wings (Fairy / Angel / Dragon / Fantasy)
  if (tr.hasWings) {
    ctx.save();
    ctx.translate(0, hipY - torsoH * 0.75);
    ctx.rotate(pose.torsoLean);
    const flap = Math.sin(options.poseTime * 7) * 0.24;
    ctx.fillStyle = tr.wingColor || '#E0F2FE';
    ctx.strokeStyle = '#1E293B';
    ctx.lineWidth = outlineW;
    for (const sx of [-1, 1]) {
      ctx.save();
      ctx.scale(sx, 1);
      ctx.rotate(flap);
      ctx.beginPath();
      ctx.moveTo(torsoW * 0.25, 0);
      ctx.quadraticCurveTo(torsoW * 1.55, -torsoH * 0.75, torsoW * 1.3, torsoH * 0.12);
      ctx.quadraticCurveTo(torsoW * 0.95, torsoH * 0.4, torsoW * 0.25, torsoH * 0.25);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
  }

  // Royal / Superhero / Wizard Cape
  if (tr.hasCape) {
    ctx.save();
    ctx.translate(0, hipY);
    ctx.rotate(pose.torsoLean);
    const flutter = Math.sin(options.poseTime * 5) * torsoW * 0.14;
    ctx.fillStyle = tr.capeColor || tr.trim || '#FACC15';
    ctx.strokeStyle = '#1E293B';
    ctx.lineWidth = outlineW;
    ctx.beginPath();
    ctx.moveTo(-torsoW * 0.35, -torsoH * 0.92);
    ctx.quadraticCurveTo(-torsoW * 1.35 + flutter, -torsoH * 0.2, -torsoW * 1.15 + flutter, torsoH * 0.45);
    ctx.lineTo(-torsoW * 0.2, torsoH * 0.3);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  // Front Leg
  ctx.save();
  ctx.translate(torsoW * 0.2, hipY);
  drawLimbSegment(
    ctx,
    thighLen,
    shinLen,
    torsoW * 0.44,
    torsoW * 0.35,
    pose.rightHip,
    pose.rightKnee,
    tr.pants,
    tr.shorts ? tr.skin : tr.pants,
    'shoe',
    tr.shoes,
    outlineW
  );
  ctx.restore();

  // Torso & Layered 2.5D Shaded Clothing Details
  ctx.save();
  ctx.translate(0, hipY);
  ctx.rotate(pose.torsoLean);

  const waistShrink = tr.torsoTaper < 0.92 ? 0.88 : 1.0;
  ctx.fillStyle = makeCylinderGrad(ctx, -torsoW * 0.5, 0, torsoW * 0.5, 0, tr.shirt);
  ctx.strokeStyle = '#1E293B';
  ctx.lineWidth = outlineW;
  ctx.beginPath();
  ctx.moveTo(-torsoW * 0.5, -torsoH * 0.95);
  ctx.lineTo(torsoW * 0.5, -torsoH * 0.95);
  ctx.lineTo(torsoW * 0.48 * waistShrink, torsoH * 0.05);
  ctx.lineTo(-torsoW * 0.48 * waistShrink, torsoH * 0.05);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  if (tr.outfitStyle === 'saree') {
    // Flowing pleated lower saree drape + golden zari hem + diagonal shoulder pallu
    ctx.fillStyle = makeCylinderGrad(ctx, -torsoW * 0.8, 0, torsoW * 0.8, 0, tr.shirt);
    ctx.beginPath();
    ctx.moveTo(-torsoW * 0.45, -torsoH * 0.18);
    ctx.lineTo(-torsoW * 0.82, torsoH * 0.68);
    ctx.lineTo(torsoW * 0.82, torsoH * 0.68);
    ctx.lineTo(torsoW * 0.45, -torsoH * 0.18);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Vertical saree pleat lines
    ctx.strokeStyle = shadeHexColor(tr.shirt, -0.32);
    ctx.lineWidth = Math.max(0.8, outlineW * 0.5);
    for (const px of [-torsoW * 0.2, 0, torsoW * 0.22]) {
      ctx.beginPath();
      ctx.moveTo(px, -torsoH * 0.05);
      ctx.lineTo(px * 1.35, torsoH * 0.52);
      ctx.stroke();
    }

    // Zari hem stripe
    ctx.fillStyle = tr.trim || '#FACC15';
    ctx.fillRect(-torsoW * 0.78, torsoH * 0.55, torsoW * 1.56, torsoH * 0.11);

    // Diagonal pallu drape over chest & shoulder
    ctx.fillStyle = makeCylinderGrad(ctx, -torsoW * 0.5, -torsoH * 0.8, torsoW * 0.5, 0, tr.pants);
    ctx.beginPath();
    ctx.moveTo(-torsoW * 0.48, -torsoH * 0.96);
    ctx.lineTo(torsoW * 0.45, -torsoH * 0.1);
    ctx.lineTo(torsoW * 0.45, torsoH * 0.05);
    ctx.lineTo(-torsoW * 0.48, -torsoH * 0.68);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = tr.trim || '#FACC15';
    ctx.lineWidth = Math.max(1.2, outlineW * 0.85);
    ctx.stroke();
    ctx.strokeStyle = '#1E293B';
    ctx.lineWidth = outlineW;
  } else if (tr.outfitStyle === 'panjabi') {
    // Traditional long kurta / panjabi skirt flap + embroidered placket + buttons
    ctx.fillStyle = makeCylinderGrad(ctx, -torsoW * 0.5, 0, torsoW * 0.5, 0, tr.shirt);
    ctx.beginPath();
    ctx.roundRect(-torsoW * 0.5, -torsoH * 0.2, torsoW, torsoH * 0.68, torsoW * 0.18);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = tr.trim || '#FDE68A';
    ctx.lineWidth = Math.max(1.5, outlineW * 0.9);
    ctx.beginPath();
    ctx.moveTo(torsoW * 0.05, -torsoH * 0.94);
    ctx.lineTo(torsoW * 0.05, -torsoH * 0.35);
    ctx.stroke();
    for (const by of [-torsoH * 0.8, -torsoH * 0.64, -torsoH * 0.48]) {
      ctx.fillStyle = tr.trim || '#FACC15';
      ctx.beginPath();
      ctx.arc(torsoW * 0.05, by, torsoW * 0.045, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.strokeStyle = '#1E293B';
    ctx.lineWidth = outlineW;
  } else if (tr.outfitStyle === 'trenchCoat') {
    // Detective trench coat skirt + notched lapels + waist belt + metallic buckle
    ctx.fillStyle = makeCylinderGrad(ctx, -torsoW * 0.7, 0, torsoW * 0.7, 0, tr.shirt);
    ctx.beginPath();
    ctx.moveTo(-torsoW * 0.48, -torsoH * 0.25);
    ctx.lineTo(-torsoW * 0.72, torsoH * 0.62);
    ctx.lineTo(torsoW * 0.72, torsoH * 0.62);
    ctx.lineTo(torsoW * 0.48, -torsoH * 0.25);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Coat lapels + undershirt V
    ctx.fillStyle = tr.pants;
    ctx.beginPath();
    ctx.moveTo(-torsoW * 0.14, -torsoH * 0.96);
    ctx.lineTo(torsoW * 0.24, -torsoH * 0.96);
    ctx.lineTo(torsoW * 0.06, -torsoH * 0.42);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = tr.trim || '#F59E0B';
    ctx.fillRect(-torsoW * 0.5, -torsoH * 0.28, torsoW, torsoH * 0.12);
    ctx.fillStyle = '#FACC15';
    ctx.fillRect(-torsoW * 0.06, -torsoH * 0.29, torsoW * 0.16, torsoH * 0.14);
    for (const by of [-torsoH * 0.52, -torsoH * 0.06]) {
      ctx.fillStyle = '#0F172A';
      ctx.beginPath();
      ctx.arc(-torsoW * 0.15, by, torsoW * 0.055, 0, Math.PI * 2);
      ctx.arc(torsoW * 0.22, by, torsoW * 0.055, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (tr.outfitStyle === 'frock' || tr.outfitStyle === 'royalGown' || tr.outfitStyle === 'uniform') {
    const skirtColor = tr.outfitStyle === 'uniform' ? tr.pants : tr.shirt;
    ctx.fillStyle = makeCylinderGrad(ctx, -torsoW * 0.85, 0, torsoW * 0.85, 0, skirtColor);
    ctx.beginPath();
    ctx.moveTo(-torsoW * 0.44, -torsoH * 0.2);
    ctx.lineTo(-torsoW * 0.86, torsoH * (tr.outfitStyle === 'royalGown' ? 0.9 : 0.48));
    ctx.lineTo(torsoW * 0.86, torsoH * (tr.outfitStyle === 'royalGown' ? 0.9 : 0.48));
    ctx.lineTo(torsoW * 0.44, -torsoH * 0.2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Sash waistband
    ctx.fillStyle = tr.trim || '#FACC15';
    ctx.fillRect(-torsoW * 0.46, -torsoH * 0.25, torsoW * 0.92, torsoH * 0.1);
  } else if (tr.outfitStyle === 'suit') {
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.moveTo(-torsoW * 0.16, -torsoH * 0.98);
    ctx.lineTo(torsoW * 0.24, -torsoH * 0.98);
    ctx.lineTo(torsoW * 0.05, -torsoH * 0.45);
    ctx.closePath();
    ctx.fill();
    // Tie
    ctx.fillStyle = tr.trim || '#EF4444';
    ctx.beginPath();
    ctx.moveTo(0, -torsoH * 0.95);
    ctx.lineTo(torsoW * 0.1, -torsoH * 0.45);
    ctx.lineTo(0, -torsoH * 0.35);
    ctx.lineTo(-torsoW * 0.08, -torsoH * 0.45);
    ctx.closePath();
    ctx.fill();
    // Pocket square highlight
    ctx.fillStyle = tr.trim || '#EF4444';
    ctx.fillRect(torsoW * 0.18, -torsoH * 0.62, torsoW * 0.18, torsoH * 0.08);
  } else if (tr.outfitStyle === 'doctorCoat') {
    ctx.fillStyle = tr.pants;
    ctx.fillRect(-torsoW * 0.18, -torsoH * 0.98, torsoW * 0.42, torsoH * 0.95);
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = Math.max(1.5, outlineW * 1.15);
    ctx.beginPath();
    ctx.arc(torsoW * 0.05, -torsoH * 0.72, torsoW * 0.26, 0, Math.PI);
    ctx.stroke();
    ctx.fillStyle = '#CBD5E1';
    ctx.beginPath();
    ctx.arc(torsoW * 0.05, -torsoH * 0.46, torsoW * 0.08, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#1E293B';
    ctx.lineWidth = outlineW;
  } else if (tr.outfitStyle === 'policeUniform') {
    ctx.fillStyle = '#0F172A';
    ctx.fillRect(-torsoW * 0.5, -torsoH * 0.18, torsoW, torsoH * 0.15);
    ctx.fillStyle = '#FACC15';
    ctx.fillRect(-torsoW * 0.08, -torsoH * 0.18, torsoW * 0.22, torsoH * 0.15);
    ctx.beginPath();
    ctx.arc(torsoW * 0.24, -torsoH * 0.68, torsoW * 0.11, 0, Math.PI * 2);
    ctx.fill();
  } else if (tr.outfitStyle === 'superhero') {
    ctx.fillStyle = makeSphereGrad(ctx, torsoW * 0.06, -torsoH * 0.62, torsoW * 0.24, tr.trim || '#FACC15');
    ctx.beginPath();
    ctx.arc(torsoW * 0.06, -torsoH * 0.62, torsoW * 0.22, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = tr.trim || '#FACC15';
    ctx.fillRect(-torsoW * 0.48, -torsoH * 0.12, torsoW * 0.96, torsoH * 0.11);
  } else if (tr.outfitStyle === 'apron') {
    ctx.fillStyle = makeCylinderGrad(ctx, -torsoW * 0.38, 0, torsoW * 0.38, 0, tr.trim || '#E2E8F0');
    ctx.beginPath();
    ctx.roundRect(-torsoW * 0.38, -torsoH * 0.65, torsoW * 0.76, torsoH * 0.85, 5);
    ctx.fill();
    ctx.stroke();
  } else if (tr.outfitStyle === 'farmer') {
    ctx.fillStyle = tr.pants;
    ctx.fillRect(-torsoW * 0.32, -torsoH * 0.92, torsoW * 0.16, torsoH * 0.8);
    ctx.fillRect(torsoW * 0.16, -torsoH * 0.92, torsoW * 0.16, torsoH * 0.8);
    ctx.fillStyle = '#FACC15';
    ctx.beginPath();
    ctx.arc(-torsoW * 0.24, -torsoH * 0.56, torsoW * 0.045, 0, Math.PI * 2);
    ctx.arc(torsoW * 0.24, -torsoH * 0.56, torsoW * 0.045, 0, Math.PI * 2);
    ctx.fill();
  } else if (tr.outfitStyle === 'sherwani') {
    // Royal embroidered Sherwani coat + golden buttons + royal sash
    ctx.fillStyle = makeCylinderGrad(ctx, -torsoW * 0.54, 0, torsoW * 0.54, 0, tr.shirt);
    ctx.beginPath();
    ctx.moveTo(-torsoW * 0.5, -torsoH * 0.22);
    ctx.lineTo(-torsoW * 0.62, torsoH * 0.62);
    ctx.lineTo(torsoW * 0.62, torsoH * 0.62);
    ctx.lineTo(torsoW * 0.5, -torsoH * 0.22);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // High Mandarin collar & golden placket
    ctx.fillStyle = tr.trim || '#FACC15';
    ctx.fillRect(-torsoW * 0.24, -torsoH * 1.0, torsoW * 0.48, torsoH * 0.1);
    ctx.fillRect(torsoW * 0.01, -torsoH * 0.9, torsoW * 0.08, torsoH * 1.48);
    for (const by of [-torsoH * 0.78, -torsoH * 0.6, -torsoH * 0.42, -torsoH * 0.24]) {
      ctx.fillStyle = '#FDE047';
      ctx.beginPath();
      ctx.arc(torsoW * 0.05, by, torsoW * 0.05, 0, Math.PI * 2);
      ctx.fill();
    }
    // Royal diagonal stole sash
    ctx.fillStyle = tr.trim || '#FACC15';
    ctx.globalAlpha = 0.85;
    ctx.beginPath();
    ctx.moveTo(-torsoW * 0.48, -torsoH * 0.94);
    ctx.lineTo(torsoW * 0.48, torsoH * 0.08);
    ctx.lineTo(torsoW * 0.48, torsoH * 0.24);
    ctx.lineTo(-torsoW * 0.48, -torsoH * 0.74);
    ctx.closePath();
    ctx.fill();
    ctx.globalAlpha = 1;
  } else if (tr.outfitStyle === 'dhotiKurta') {
    // Traditional Kurta top + pleated draped Dhoti lower wrap
    ctx.fillStyle = makeCylinderGrad(ctx, -torsoW * 0.5, 0, torsoW * 0.5, 0, tr.shirt);
    ctx.beginPath();
    ctx.roundRect(-torsoW * 0.5, -torsoH * 0.2, torsoW, torsoH * 0.45, torsoW * 0.14);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = makeCylinderGrad(ctx, -torsoW * 0.58, 0, torsoW * 0.58, 0, tr.pants || '#F8FAFC');
    ctx.beginPath();
    ctx.moveTo(-torsoW * 0.46, torsoH * 0.06);
    ctx.lineTo(-torsoW * 0.62, torsoH * 0.72);
    ctx.lineTo(torsoW * 0.62, torsoH * 0.72);
    ctx.lineTo(torsoW * 0.46, torsoH * 0.06);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = tr.trim || '#D97706';
    ctx.fillRect(-torsoW * 0.58, torsoH * 0.6, torsoW * 1.16, torsoH * 0.09);
  } else if (tr.outfitStyle === 'armor') {
    // Knight / Soldier metallic chestplate & shoulder pauldrons
    ctx.fillStyle = makeCylinderGrad(ctx, -torsoW * 0.55, 0, torsoW * 0.55, 0, tr.shirt || '#94A3B8');
    ctx.beginPath();
    ctx.roundRect(-torsoW * 0.52, -torsoH * 0.92, torsoW * 1.04, torsoH * 0.85, 8);
    ctx.fill();
    ctx.stroke();
    for (const sx of [-1, 1]) {
      ctx.fillStyle = tr.trim || '#FACC15';
      ctx.beginPath();
      ctx.arc(sx * torsoW * 0.46, -torsoH * 0.84, torsoW * 0.22, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.fillStyle = tr.trim || '#FACC15';
    ctx.fillRect(-torsoW * 0.48, -torsoH * 0.16, torsoW * 0.96, torsoH * 0.12);
  }

  // Optional Neckwear Accessories (Gold Necklace / Bowtie / Scarf)
  if (tr.neckwear === 'goldNecklace') {
    ctx.strokeStyle = '#FACC15';
    ctx.lineWidth = Math.max(1.5, outlineW * 0.95);
    ctx.beginPath();
    ctx.arc(torsoW * 0.02, -torsoH * 0.94, torsoW * 0.22, 0.15 * Math.PI, 0.85 * Math.PI);
    ctx.stroke();
    ctx.fillStyle = '#F59E0B';
    ctx.beginPath();
    ctx.arc(torsoW * 0.02, -torsoH * 0.72, torsoW * 0.06, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#1E293B';
    ctx.lineWidth = outlineW;
  } else if (tr.neckwear === 'bowtie') {
    ctx.fillStyle = tr.trim || '#EF4444';
    ctx.beginPath();
    ctx.moveTo(-torsoW * 0.16, -torsoH * 0.95);
    ctx.lineTo(torsoW * 0.04, -torsoH * 0.86);
    ctx.lineTo(-torsoW * 0.16, -torsoH * 0.77);
    ctx.closePath();
    ctx.moveTo(torsoW * 0.24, -torsoH * 0.95);
    ctx.lineTo(torsoW * 0.04, -torsoH * 0.86);
    ctx.lineTo(torsoW * 0.24, -torsoH * 0.77);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (tr.neckwear === 'scarf') {
    ctx.fillStyle = tr.trim || '#F97316';
    ctx.beginPath();
    ctx.roundRect(-torsoW * 0.34, -torsoH * 1.0, torsoW * 0.72, torsoH * 0.22, 6);
    ctx.fill();
    ctx.stroke();
  }

  // Neck + 2.5D Shaded Head + Face + Hair
  ctx.save();
  ctx.translate(0, -torsoH);
  ctx.rotate(pose.headTilt);

  // Neck with chin shadow
  ctx.fillStyle = makeCylinderGrad(ctx, -headR * 0.19, 0, headR * 0.19, 0, tr.skin);
  ctx.fillRect(-headR * 0.19, -headR * 0.36, headR * 0.38, headR * 0.44);
  ctx.fillStyle = 'rgba(120, 53, 15, 0.22)';
  ctx.fillRect(-headR * 0.19, -headR * 0.36, headR * 0.38, headR * 0.18);

  ctx.translate(0, -headR * 1.04);
  ctx.fillStyle = makeSphereGrad(ctx, 0, 0, headR * 1.05, tr.skin, 0.22, 0.22);
  ctx.strokeStyle = '#1E293B';
  ctx.lineWidth = outlineW;
  ctx.beginPath();
  if (tr.headShape === 'oval') {
    ctx.ellipse(0, 0, headR * 0.93, headR * 1.06, 0, 0, Math.PI * 2);
  } else if (tr.headShape === 'square') {
    ctx.roundRect(-headR * 0.94, -headR * 0.96, headR * 1.88, headR * 1.94, headR * 0.56);
  } else if (tr.headShape === 'soft') {
    ctx.ellipse(0, -headR * 0.04, headR * 0.96, headR * 1.02, 0, 0, Math.PI * 2);
  } else {
    ctx.arc(0, 0, headR, 0, Math.PI * 2);
  }
  ctx.fill();
  ctx.stroke();

  // Back Ear (shaded)
  ctx.fillStyle = makeSphereGrad(ctx, -headR * 0.9, headR * 0.06, headR * 0.18, tr.skin, 0.15, 0.25);
  ctx.beginPath();
  ctx.arc(-headR * 0.9, headR * 0.06, headR * 0.18, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  drawCartoonFace2D(
    ctx,
    headR,
    options.expression,
    options.blinkClosed,
    options.lipOpen,
    kind,
    options.activity,
    tr
  );
  drawHairAndHeadgear2D(ctx, headR, kind, tr, outlineW);

  if (options.activity === 'Sleep') {
    ctx.fillStyle = '#BAE6FD';
    ctx.font = `700 ${Math.round(headR * 0.55)}px "Outfit", sans-serif`;
    const floatZ = (options.poseTime * 0.7) % 1;
    ctx.fillText('Z', headR * 0.9, -headR * (0.9 + floatZ * 0.6));
  }
  ctx.restore();

  // Front Arm + handAnchor Joint Attachment + Activity Props
  let handOffset: { dx: number; dy: number; r: number } | undefined;
  ctx.save();
  ctx.translate(torsoW * 0.32, -torsoH * 0.86);
  drawLimbSegment(
    ctx,
    upperArmLen,
    foreArmLen,
    torsoW * 0.34,
    torsoW * 0.28,
    pose.rightShoulder,
    pose.rightElbow,
    tr.shirt,
    tr.skin,
    'hand',
    tr.skin,
    outlineW
  );

  const hasCustomOrSelectedHandItem = Boolean(
    options.handItem && options.handItem.id !== 'none'
  );

  // Attach user-selected / custom Hand Item directly to animated hand joint (`handAnchor`)
  if (hasCustomOrSelectedHandItem && options.handItem) {
    ctx.save();
    ctx.rotate(pose.rightShoulder);
    ctx.translate(0, upperArmLen);
    ctx.rotate(pose.rightElbow);
    ctx.translate(0, foreArmLen);

    // Compute handAnchor position in actor-local unscaled units via current matrix vs identity?
    // Even simpler: compute exact rotated hand joint coordinates analytically in actor-local space:
    const shoulderX = torsoW * 0.32;
    const shoulderY = -torsoH * 0.86;
    const ux = -Math.sin(pose.rightShoulder) * upperArmLen;
    const uy = Math.cos(pose.rightShoulder) * upperArmLen;
    const ang2 = pose.rightShoulder + pose.rightElbow;
    const fx = -Math.sin(ang2) * foreArmLen;
    const fy = Math.cos(ang2) * foreArmLen;
    const inTorsoX = shoulderX + ux + fx;
    const inTorsoY = shoulderY + uy + fy;
    const cT = Math.cos(pose.torsoLean);
    const sT = Math.sin(pose.torsoLean);
    const inBodyX = inTorsoX * cT - inTorsoY * sT;
    const inBodyY = hipY + inTorsoX * sT + inTorsoY * cT;
    let finalX = inBodyX;
    let finalY = inBodyY;
    if (pose.wholeBodyRot !== 0) {
      const py = -H * 0.22;
      const dxR = inBodyX;
      const dyR = inBodyY - py;
      const cB = Math.cos(pose.wholeBodyRot);
      const sB = Math.sin(pose.wholeBodyRot);
      finalX = dxR * cB - dyR * sB;
      finalY = py + dxR * sB + dyR * cB;
    }

    const itemRadius = drawHandItemAtAnchor(
      ctx,
      options.handItem,
      torsoW * 1.15,
      outlineW,
      options.onCustomImageReady
    );
    handOffset = {
      dx: finalX,
      dy: finalY,
      r: Math.max(torsoW * 0.65, itemRadius),
    };
    ctx.restore();
  }

  // Fallback activity mini-props ONLY if user hasn't picked an explicit Hand Item
  if (
    !hasCustomOrSelectedHandItem &&
    (options.activity === 'Read Book' || options.activity === 'Write')
  ) {
    ctx.save();
    ctx.rotate(pose.rightShoulder);
    ctx.translate(0, upperArmLen);
    ctx.rotate(pose.rightElbow);
    ctx.translate(0, foreArmLen);
    ctx.fillStyle = '#38BDF8';
    ctx.strokeStyle = '#1E293B';
    ctx.lineWidth = outlineW * 0.8;
    ctx.fillRect(-torsoW * 0.3, -torsoW * 0.15, torsoW * 0.62, torsoW * 0.42);
    ctx.strokeRect(-torsoW * 0.3, -torsoW * 0.15, torsoW * 0.62, torsoW * 0.42);
    ctx.restore();
  } else if (!hasCustomOrSelectedHandItem && options.activity === 'Phone Call') {
    ctx.save();
    ctx.rotate(pose.rightShoulder);
    ctx.translate(0, upperArmLen);
    ctx.rotate(pose.rightElbow);
    ctx.translate(0, foreArmLen);
    ctx.fillStyle = '#0F172A';
    ctx.fillRect(-torsoW * 0.1, -torsoW * 0.26, torsoW * 0.22, torsoW * 0.38);
    ctx.restore();
  } else if (!hasCustomOrSelectedHandItem && options.activity === 'Drink') {
    ctx.save();
    ctx.rotate(pose.rightShoulder);
    ctx.translate(0, upperArmLen);
    ctx.rotate(pose.rightElbow);
    ctx.translate(0, foreArmLen);
    ctx.fillStyle = '#FACC15';
    ctx.strokeStyle = '#1E293B';
    ctx.lineWidth = outlineW * 0.7;
    ctx.fillRect(-torsoW * 0.14, -torsoW * 0.22, torsoW * 0.28, torsoW * 0.32);
    ctx.strokeRect(-torsoW * 0.14, -torsoW * 0.22, torsoW * 0.28, torsoW * 0.32);
    ctx.restore();
  } else if (options.activity === 'Fight / Punch') {
    const punchPeak = Math.sin(options.poseTime * 15.7);
    if (punchPeak > 0.22) {
      ctx.save();
      ctx.rotate(pose.rightShoulder);
      ctx.translate(0, upperArmLen);
      ctx.rotate(pose.rightElbow);
      ctx.translate(0, foreArmLen + torsoW * 0.38);

      // Motion punch speed streaks
      ctx.strokeStyle = 'rgba(254, 240, 138, 0.85)';
      ctx.lineWidth = Math.max(1.5, outlineW * 0.9);
      for (const sy of [-torsoW * 0.25, 0, torsoW * 0.25]) {
        ctx.beginPath();
        ctx.moveTo(-torsoW * 0.85, sy);
        ctx.lineTo(-torsoW * 0.35, sy);
        ctx.stroke();
      }

      // Comic impact starburst + alternating POW! / BAM! / WHAM!
      ctx.fillStyle = '#FACC15';
      ctx.strokeStyle = '#EF4444';
      ctx.lineWidth = Math.max(1.5, outlineW);
      ctx.beginPath();
      const spikes = 9;
      for (let i = 0; i < spikes * 2; i++) {
        const ang = (i * Math.PI) / spikes;
        const rad = i % 2 === 0 ? torsoW * 0.78 : torsoW * 0.36;
        const sx = Math.cos(ang) * rad;
        const sy = Math.sin(ang) * rad;
        if (i === 0) ctx.moveTo(sx, sy);
        else ctx.lineTo(sx, sy);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      const words = ['POW!', 'BAM!', 'WHAM!'];
      const word = words[Math.floor((options.poseTime * 2.5) % words.length)];
      ctx.fillStyle = '#B91C1C';
      ctx.font = `900 ${Math.max(8, Math.round(torsoW * 0.32))}px "Outfit", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(word, 0, 0);
      ctx.restore();
    }
  } else if (options.activity === 'Hug') {
    const floatH = (options.poseTime * 0.8) % 1;
    ctx.save();
    ctx.translate(torsoW * 0.55, -torsoH * (0.45 + floatH * 0.55));
    ctx.globalAlpha = 0.85 * (1 - floatH * 0.5);
    ctx.fillStyle = '#FB7185';
    const hs = Math.max(5, torsoW * 0.25);
    ctx.beginPath();
    ctx.moveTo(0, hs * 0.35);
    ctx.bezierCurveTo(-hs * 0.65, -hs * 0.2, -hs * 0.55, -hs * 0.85, 0, -hs * 0.4);
    ctx.bezierCurveTo(hs * 0.55, -hs * 0.85, hs * 0.65, -hs * 0.2, 0, hs * 0.35);
    ctx.fill();
    ctx.restore();
  }
  ctx.restore();

  ctx.restore();

  // Swim animated water ripple arcs horizontally beneath swimmer
  if (options.activity === 'Swim') {
    ctx.save();
    ctx.strokeStyle = 'rgba(125, 211, 252, 0.85)';
    ctx.lineWidth = Math.max(2, outlineW * 1.15);
    ctx.lineCap = 'round';
    for (let w = 0; w < 2; w++) {
      const yWave = -H * 0.12 + w * torsoW * 0.36;
      ctx.beginPath();
      ctx.moveTo(-torsoW * 1.45, yWave);
      ctx.quadraticCurveTo(
        -torsoW * 0.65,
        yWave - torsoW * 0.2 * Math.sin(options.poseTime * 6 + w),
        0,
        yWave
      );
      ctx.quadraticCurveTo(
        torsoW * 0.65,
        yWave + torsoW * 0.2 * Math.sin(options.poseTime * 6 + w),
        torsoW * 1.45,
        yWave
      );
      ctx.stroke();
    }
    ctx.restore();
  }

  ctx.restore();
  return { handOffset };
}

function drawCustomSprite2D(
  ctx: CanvasRenderingContext2D,
  url: string,
  H: number,
  activity: Animation2DState,
  t: number,
  options?: {
    lipOpen?: number;
    expression?: Expression2D;
    spriteArchetype?: SpriteArchetype2D;
    onReady?: () => void;
  }
): { w: number; h: number } {
  const lipOpen = options?.lipOpen ?? 0;
  const archetype = options?.spriteArchetype;
  let dx = 0;
  let dy = 0;
  let rot = 0;
  let scaleY = 1;
  let scaleX = 1;
  let headBobY = 0;
  let headTilt = 0;

  if (activity === 'Walk') {
    dy = -Math.abs(Math.sin(t * 6.5)) * H * 0.055;
    rot = Math.sin(t * 6.5) * 0.048;
    headBobY = -Math.abs(Math.cos(t * 6.5)) * H * 0.015;
    headTilt = -Math.sin(t * 6.5) * 0.035;
  } else if (activity === 'Run') {
    dy = -Math.abs(Math.sin(t * 10.5)) * H * 0.095;
    rot = 0.09 + Math.sin(t * 10.5) * 0.075;
    headBobY = -Math.abs(Math.cos(t * 10.5)) * H * 0.022;
  } else if (activity === 'Fight / Punch') {
    const strike = Math.max(0, Math.sin(t * 15.7));
    dx = strike * H * 0.095;
    dy = -strike * H * 0.055;
    rot = 0.14 * strike;
    headTilt = -0.06 * strike;
  } else if (activity === 'Jump') {
    dy = -Math.sin(((t * 2.2) % 1) * Math.PI) * H * 0.25;
  } else if (activity === 'Dance' || activity === 'Exercise' || activity === 'Clap') {
    dy = -Math.abs(Math.sin(t * 6.5)) * H * 0.08;
    rot = Math.sin(t * 6.5) * 0.1;
    headTilt = Math.sin(t * 6.5) * 0.08;
  } else if (activity === 'Talk (Lip-Sync)' || lipOpen > 0.1) {
    headBobY = -Math.abs(Math.sin(t * 8.5)) * H * 0.012;
    headTilt = Math.sin(t * 4.2) * 0.045;
    scaleY = 1 + Math.sin(t * 14) * 0.025;
    scaleX = 1 - Math.sin(t * 14) * 0.018;
  } else if (activity === 'Fly' || activity === 'Swim') {
    dy = -H * 0.15 + Math.sin(t * 4) * H * 0.06;
    rot = activity === 'Swim' ? Math.PI * 0.35 : 0.12;
  } else if (activity === 'Hug' || activity === 'Push' || activity === 'Stop / Hand-Raise') {
    rot = activity === 'Stop / Hand-Raise' ? -0.04 : 0.14 + Math.sin(t * 5) * 0.04;
    headTilt = 0.03;
  } else if (activity === 'Sleep' || activity === 'Fall Down') {
    rot = Math.PI * 0.47;
    dy = H * 0.02;
  } else if (activity === 'Scared / Shiver' || activity === 'Cry') {
    rot = Math.sin(t * 28) * 0.05;
    headTilt = 0.08;
  } else if (activity === 'Laugh') {
    dy = -Math.abs(Math.sin(t * 9)) * H * 0.06;
    rot = -0.05;
    headTilt = -0.07;
  } else {
    scaleY = 1 + Math.sin(t * 2.4) * 0.015;
    headBobY = Math.sin(t * 2.4) * H * 0.008;
  }

  const img = preloadCustomSpriteImage(url, options?.onReady);
  ctx.save();
  ctx.fillStyle = 'rgba(15, 23, 42, 0.22)';
  ctx.beginPath();
  if (activity === 'Fall Down' || activity === 'Sleep') {
    ctx.ellipse(H * 0.36, 0, H * 0.44, H * 0.06, 0, 0, Math.PI * 2);
  } else {
    ctx.ellipse(dx * 0.7, 0, H * 0.36, H * 0.045, 0, 0, Math.PI * 2);
  }
  ctx.fill();

  ctx.translate(dx, dy);
  if (activity === 'Fall Down' || activity === 'Sleep') {
    ctx.translate(0, -H * 0.1);
    ctx.rotate(rot);
    ctx.translate(0, H * 0.1);
  } else {
    ctx.rotate(rot);
  }
  ctx.scale(scaleX, scaleY);

  if (img && img.naturalWidth > 0 && img.naturalHeight > 0) {
    const aspect = img.naturalWidth / img.naturalHeight;
    const drawH = H * 0.96;
    const drawW = Math.min(H * 1.4, drawH * aspect);

    // Humanoid sprites get articulated 2-bone upper-head / lower-body pivot + strict lip-sync mouth overlay!
    const isHumanoidSprite =
      archetype === 'human' ||
      archetype === 'monster' ||
      (archetype === undefined && aspect <= 1.05);

    if (isHumanoidSprite && activity !== 'Fall Down' && activity !== 'Sleep') {
      const splitRatio = 0.34;
      const srcSplitY = img.naturalHeight * splitRatio;
      const dstSplitY = -drawH * (1 - splitRatio);

      // Lower Body / Torso / Legs pivot
      ctx.drawImage(
        img,
        0,
        srcSplitY,
        img.naturalWidth,
        img.naturalHeight * (1 - splitRatio),
        -drawW / 2,
        dstSplitY,
        drawW,
        drawH * (1 - splitRatio)
      );

      // Articulated Head Pivot with headBobY + headTilt
      ctx.save();
      ctx.translate(0, dstSplitY + headBobY);
      ctx.rotate(headTilt);
      ctx.drawImage(
        img,
        0,
        0,
        img.naturalWidth,
        srcSplitY * 1.08,
        -drawW / 2,
        -drawH * splitRatio,
        drawW,
        drawH * splitRatio * 1.08
      );

      // Dynamic Lip-Sync Mouth Overlay strictly ONLY when speaking (lipOpen > 0.12)
      const mouthAmt = Math.max(0, Math.min(1, lipOpen));
      if (mouthAmt > 0.12) {
        const mx = drawW * 0.04;
        const my = -drawH * 0.11;
        const mw = Math.max(3, drawW * (0.048 + mouthAmt * 0.025));
        const mh = Math.max(2, drawH * (0.012 + mouthAmt * 0.026));
        ctx.fillStyle = '#7F1D1D';
        ctx.strokeStyle = '#1E293B';
        ctx.lineWidth = Math.max(1.2, drawH * 0.008);
        ctx.beginPath();
        ctx.ellipse(mx, my, mw, mh, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#FB7185';
        ctx.beginPath();
        ctx.ellipse(mx, my + mh * 0.42, mw * 0.6, mh * 0.35, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    } else {
      // Unified bounce/tilt rig for quadruped animals, birds, and custom props/vehicles
      ctx.save();
      ctx.translate(0, headBobY * 0.7);
      ctx.drawImage(img, -drawW / 2, -drawH, drawW, drawH);
      ctx.restore();
    }

    ctx.restore();
    return { w: drawW, h: drawH };
  }

  // Crisp silhouette while image decodes
  ctx.fillStyle = 'rgba(56, 189, 248, 0.25)';
  ctx.strokeStyle = '#38BDF8';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(-H * 0.3, -H * 0.9, H * 0.6, H * 0.9, 10);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
  return { w: H * 0.6, h: H * 0.9 };
}

function drawProp2D(
  ctx: CanvasRenderingContext2D,
  kind: Prop2DKind,
  H: number,
  accent: string,
  activity: Animation2DState,
  t: number,
  bubbleText?: string,
  textStyle?: TextStyle2D
): { w: number; h: number } {
  let dy = 0;
  let rot = 0;
  if (activity === 'Jump') {
    dy = -Math.sin(((t * 2.2) % 1) * Math.PI) * H * 0.25;
  } else if (activity === 'Fly') {
    dy = -H * 0.25 + Math.sin(t * 4) * H * 0.06;
  } else if (activity === 'Dance') {
    dy = -Math.abs(Math.sin(t * 6)) * H * 0.08;
    rot = Math.sin(t * 6) * 0.08;
  } else if (activity === 'Walk' || activity === 'Run' || activity === 'Drive') {
    const freq = activity === 'Run' || activity === 'Drive' ? 14 : 6;
    dy = -Math.abs(Math.sin(t * freq)) * H * 0.03;
    rot = Math.sin(t * freq) * 0.025;
  }

  const outlineW = Math.max(1.5, H * 0.016);
  let outW = H * 0.8;
  let outH = H * 0.85;

  ctx.save();
  ctx.fillStyle = 'rgba(15, 23, 42, 0.22)';
  ctx.beginPath();
  ctx.ellipse(0, 0, H * 0.44, H * 0.055, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.translate(0, dy);
  ctx.rotate(rot);
  ctx.strokeStyle = '#1E293B';
  ctx.lineWidth = outlineW;

  switch (kind) {
    case 'table':
    case 'diningTable': {
      const tw = kind === 'diningTable' ? H * 1.15 : H * 0.85;
      const th = H * 0.48;
      ctx.fillStyle = '#78350F';
      ctx.fillRect(-tw * 0.42, -th * 0.85, tw * 0.08, th * 0.85);
      ctx.fillRect(tw * 0.34, -th * 0.85, tw * 0.08, th * 0.85);
      ctx.strokeRect(-tw * 0.42, -th * 0.85, tw * 0.08, th * 0.85);
      ctx.strokeRect(tw * 0.34, -th * 0.85, tw * 0.08, th * 0.85);
      ctx.fillStyle = accent || '#B45309';
      ctx.beginPath();
      ctx.roundRect(-tw * 0.5, -th, tw, th * 0.18, 6);
      ctx.fill();
      ctx.stroke();
      outW = tw;
      outH = th;
      break;
    }
    case 'chair': {
      const cw = H * 0.45;
      const ch = H * 0.65;
      ctx.fillStyle = accent || '#92400E';
      ctx.beginPath();
      ctx.roundRect(-cw * 0.45, -ch, cw * 0.14, ch, 4);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.roundRect(-cw * 0.45, -ch * 0.52, cw * 0.9, ch * 0.13, 4);
      ctx.fill();
      ctx.stroke();
      ctx.fillRect(cw * 0.3, -ch * 0.42, cw * 0.13, ch * 0.42);
      ctx.strokeRect(cw * 0.3, -ch * 0.42, cw * 0.13, ch * 0.42);
      outW = cw;
      outH = ch;
      break;
    }
    case 'sofa': {
      const sw = H * 1.15;
      const sh = H * 0.55;
      ctx.fillStyle = accent || '#0F766E';
      ctx.beginPath();
      ctx.roundRect(-sw / 2, -sh, sw, sh * 0.88, 12);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#14B8A6';
      ctx.beginPath();
      ctx.roundRect(-sw * 0.4, -sh * 0.55, sw * 0.8, sh * 0.42, 8);
      ctx.fill();
      ctx.stroke();
      outW = sw;
      outH = sh;
      break;
    }
    case 'bed': {
      const bw = H * 1.2;
      const bh = H * 0.54;
      ctx.fillStyle = '#78350F';
      ctx.fillRect(-bw * 0.48, -bh, bw * 0.1, bh);
      ctx.fillRect(bw * 0.38, -bh * 0.55, bw * 0.1, bh * 0.55);
      ctx.fillStyle = '#F8FAFC';
      ctx.fillRect(-bw * 0.38, -bh * 0.62, bw * 0.78, bh * 0.25);
      ctx.strokeRect(-bw * 0.38, -bh * 0.62, bw * 0.78, bh * 0.25);
      ctx.fillStyle = accent || '#3B82F6';
      ctx.fillRect(-bw * 0.1, -bh * 0.62, bw * 0.5, bh * 0.28);
      ctx.strokeRect(-bw * 0.1, -bh * 0.62, bw * 0.5, bh * 0.28);
      outW = bw;
      outH = bh;
      break;
    }
    case 'tv': {
      const tw = H * 0.95;
      const th = H * 0.68;
      ctx.fillStyle = '#334155';
      ctx.fillRect(-tw * 0.08, -th * 0.22, tw * 0.16, th * 0.22);
      ctx.fillStyle = accent || '#1E293B';
      ctx.beginPath();
      ctx.roundRect(-tw / 2, -th, tw, th * 0.78, 8);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#38BDF8';
      ctx.fillRect(-tw * 0.44, -th * 0.92, tw * 0.88, th * 0.62);
      outW = tw;
      outH = th;
      break;
    }
    case 'car':
    case 'bus': {
      const isBus = kind === 'bus';
      const cw = isBus ? H * 1.4 : H * 1.15;
      const ch = isBus ? H * 0.72 : H * 0.52;
      ctx.fillStyle = accent || (isBus ? '#F59E0B' : '#EF4444');
      if (isBus) {
        ctx.beginPath();
        ctx.roundRect(-cw * 0.48, -ch, cw * 0.96, ch * 0.84, 10);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#BAE6FD';
        for (let i = 0; i < 4; i++) {
          ctx.fillRect(-cw * 0.4 + i * cw * 0.21, -ch * 0.86, cw * 0.16, ch * 0.34);
        }
      } else {
        ctx.beginPath();
        ctx.roundRect(-cw * 0.48, -ch * 0.58, cw * 0.96, ch * 0.42, 12);
        ctx.fill();
        ctx.stroke();
        ctx.beginPath();
        ctx.roundRect(-cw * 0.28, -ch, cw * 0.54, ch * 0.48, 12);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#BAE6FD';
        ctx.beginPath();
        ctx.roundRect(-cw * 0.22, -ch * 0.92, cw * 0.2, ch * 0.3, 5);
        ctx.roundRect(cw * 0.02, -ch * 0.92, cw * 0.2, ch * 0.3, 5);
        ctx.fill();
        ctx.stroke();
      }
      for (const wx of [-cw * 0.3, cw * 0.3]) {
        ctx.fillStyle = '#0F172A';
        ctx.beginPath();
        ctx.arc(wx, -ch * 0.16, ch * 0.17, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#CBD5E1';
        ctx.beginPath();
        ctx.arc(wx, -ch * 0.16, ch * 0.075, 0, Math.PI * 2);
        ctx.fill();
      }
      outW = cw;
      outH = ch;
      break;
    }
    case 'bicycle':
    case 'motorcycle': {
      const bw = H * 1.0;
      const bh = H * 0.55;
      for (const wx of [-bw * 0.32, bw * 0.32]) {
        ctx.strokeStyle = '#0F172A';
        ctx.lineWidth = Math.max(3, outlineW * 1.5);
        ctx.beginPath();
        ctx.arc(wx, -bh * 0.3, bh * 0.28, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.strokeStyle = accent || '#0EA5E9';
      ctx.lineWidth = Math.max(3, outlineW * 1.6);
      ctx.beginPath();
      ctx.moveTo(-bw * 0.32, -bh * 0.3);
      ctx.lineTo(0, -bh * 0.62);
      ctx.lineTo(bw * 0.24, -bh * 0.62);
      ctx.lineTo(bw * 0.32, -bh * 0.3);
      ctx.stroke();
      if (kind === 'motorcycle') {
        ctx.fillStyle = accent || '#DC2626';
        ctx.beginPath();
        ctx.roundRect(-bw * 0.25, -bh * 0.72, bw * 0.45, bh * 0.28, 8);
        ctx.fill();
      }
      outW = bw;
      outH = bh;
      break;
    }
    case 'boat': {
      const bw = H * 1.15;
      const bh = H * 0.65;
      ctx.fillStyle = accent || '#B45309';
      ctx.beginPath();
      ctx.moveTo(-bw * 0.48, -bh * 0.4);
      ctx.lineTo(bw * 0.48, -bh * 0.4);
      ctx.lineTo(bw * 0.32, 0);
      ctx.lineTo(-bw * 0.32, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.moveTo(0, -bh);
      ctx.lineTo(bw * 0.32, -bh * 0.45);
      ctx.lineTo(0, -bh * 0.45);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      outW = bw;
      outH = bh;
      break;
    }
    case 'villageHut': {
      const hw = H * 1.15;
      const hh = H * 0.95;
      ctx.fillStyle = '#FEF3C7';
      ctx.fillRect(-hw * 0.4, -hh * 0.56, hw * 0.8, hh * 0.56);
      ctx.strokeRect(-hw * 0.4, -hh * 0.56, hw * 0.8, hh * 0.56);
      ctx.fillStyle = '#78350F';
      ctx.fillRect(-hw * 0.12, -hh * 0.34, hw * 0.24, hh * 0.34);
      ctx.fillStyle = accent || '#D97706';
      ctx.beginPath();
      ctx.moveTo(-hw * 0.5, -hh * 0.54);
      ctx.lineTo(0, -hh);
      ctx.lineTo(hw * 0.5, -hh * 0.54);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      outW = hw;
      outH = hh;
      break;
    }
    case 'cityBuilding': {
      const bw = H * 0.8;
      const bh = H * 1.1;
      ctx.fillStyle = accent || '#64748B';
      ctx.fillRect(-bw / 2, -bh, bw, bh);
      ctx.strokeRect(-bw / 2, -bh, bw, bh);
      ctx.fillStyle = '#BAE6FD';
      for (let r = 0; r < 4; r++) {
        for (let c = 0; c < 3; c++) {
          ctx.fillRect(-bw * 0.36 + c * bw * 0.28, -bh * 0.88 + r * bh * 0.2, bw * 0.16, bh * 0.12);
        }
      }
      outW = bw;
      outH = bh;
      break;
    }
    case 'tree': {
      ctx.fillStyle = '#78350F';
      ctx.beginPath();
      ctx.roundRect(-H * 0.09, -H * 0.48, H * 0.18, H * 0.48, 6);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = accent || '#22C55E';
      ctx.beginPath();
      ctx.arc(-H * 0.18, -H * 0.56, H * 0.24, 0, Math.PI * 2);
      ctx.arc(H * 0.18, -H * 0.56, H * 0.24, 0, Math.PI * 2);
      ctx.arc(0, -H * 0.78, H * 0.28, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      outW = H * 0.8;
      outH = H;
      break;
    }
    case 'flower': {
      ctx.strokeStyle = '#16A34A';
      ctx.lineWidth = Math.max(3, outlineW * 1.6);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(0, -H * 0.58);
      ctx.stroke();
      ctx.fillStyle = accent || '#EC4899';
      ctx.strokeStyle = '#1E293B';
      ctx.lineWidth = outlineW;
      for (let a = 0; a < 5; a++) {
        const ang = (a * Math.PI * 2) / 5;
        ctx.beginPath();
        ctx.arc(Math.cos(ang) * H * 0.15, -H * 0.62 + Math.sin(ang) * H * 0.15, H * 0.11, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      ctx.fillStyle = '#FACC15';
      ctx.beginPath();
      ctx.arc(0, -H * 0.62, H * 0.1, 0, Math.PI * 2);
      ctx.fill();
      outW = H * 0.55;
      outH = H * 0.85;
      break;
    }
    case 'phone': {
      const pw = H * 0.34;
      const ph = H * 0.62;
      ctx.fillStyle = accent || '#1E293B';
      ctx.beginPath();
      ctx.roundRect(-pw / 2, -ph, pw, ph, 10);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#38BDF8';
      ctx.beginPath();
      ctx.roundRect(-pw * 0.4, -ph * 0.88, pw * 0.8, ph * 0.72, 4);
      ctx.fill();
      outW = pw;
      outH = ph;
      break;
    }
    case 'laptop': {
      const lw = H * 0.75;
      const lh = H * 0.48;
      ctx.fillStyle = accent || '#475569';
      ctx.beginPath();
      ctx.roundRect(-lw * 0.38, -lh, lw * 0.76, lh * 0.75, 6);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#7DD3FC';
      ctx.fillRect(-lw * 0.32, -lh * 0.92, lw * 0.64, lh * 0.58);
      ctx.fillStyle = '#CBD5E1';
      ctx.beginPath();
      ctx.roundRect(-lw * 0.48, -lh * 0.22, lw * 0.96, lh * 0.18, 5);
      ctx.fill();
      ctx.stroke();
      outW = lw;
      outH = lh;
      break;
    }
    case 'schoolBoard': {
      const bw = H * 1.1;
      const bh = H * 0.75;
      ctx.fillStyle = '#78350F';
      ctx.fillRect(-bw * 0.35, -bh * 0.35, H * 0.08, bh * 0.35);
      ctx.fillRect(bw * 0.27, -bh * 0.35, H * 0.08, bh * 0.35);
      ctx.beginPath();
      ctx.roundRect(-bw / 2, -bh, bw, bh * 0.74, 8);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = accent || '#15803D';
      ctx.fillRect(-bw * 0.44, -bh * 0.92, bw * 0.88, bh * 0.58);
      ctx.fillStyle = '#FFFFFF';
      ctx.font = `700 ${Math.max(10, Math.round(H * 0.13))}px "Outfit", sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillText('A B C', 0, -bh * 0.58);
      outW = bw;
      outH = bh;
      break;
    }
    case 'foodPlate': {
      const pw = H * 0.75;
      ctx.fillStyle = '#F8FAFC';
      ctx.beginPath();
      ctx.ellipse(0, -H * 0.14, pw * 0.5, H * 0.12, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = accent || '#F97316';
      ctx.beginPath();
      ctx.arc(-pw * 0.1, -H * 0.2, H * 0.12, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#22C55E';
      ctx.beginPath();
      ctx.arc(pw * 0.14, -H * 0.18, H * 0.09, 0, Math.PI * 2);
      ctx.fill();
      outW = pw;
      outH = H * 0.36;
      break;
    }
    case 'teaCup': {
      const cw = H * 0.45;
      const ch = H * 0.42;
      ctx.fillStyle = accent || '#38BDF8';
      ctx.beginPath();
      ctx.roundRect(-cw * 0.4, -ch, cw * 0.8, ch, [4, 4, 14, 14]);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = accent || '#38BDF8';
      ctx.lineWidth = Math.max(3, outlineW * 1.4);
      ctx.beginPath();
      ctx.arc(cw * 0.42, -ch * 0.5, ch * 0.28, -Math.PI * 0.5, Math.PI * 0.5);
      ctx.stroke();
      outW = cw;
      outH = ch * 1.2;
      break;
    }
    case 'moneyBag': {
      const mw = H * 0.56;
      const mh = H * 0.68;
      ctx.fillStyle = accent || '#EAB308';
      ctx.beginPath();
      ctx.ellipse(0, -mh * 0.35, mw * 0.48, mh * 0.38, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-mw * 0.18, -mh * 0.65);
      ctx.lineTo(-mw * 0.25, -mh);
      ctx.lineTo(mw * 0.25, -mh);
      ctx.lineTo(mw * 0.18, -mh * 0.65);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#15803D';
      ctx.font = `800 ${Math.round(H * 0.22)}px "Outfit", sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillText('$', 0, -mh * 0.26);
      outW = mw;
      outH = mh;
      break;
    }
    case 'giftBox': {
      const gw = H * 0.58;
      const gh = H * 0.58;
      ctx.fillStyle = accent || '#EC4899';
      ctx.fillRect(-gw / 2, -gh, gw, gh);
      ctx.strokeRect(-gw / 2, -gh, gw, gh);
      ctx.fillStyle = '#FACC15';
      ctx.fillRect(-gw * 0.12, -gh, gw * 0.24, gh);
      ctx.fillRect(-gw / 2, -gh * 0.58, gw, gh * 0.2);
      outW = gw;
      outH = gh * 1.1;
      break;
    }
    case 'football': {
      const r = H * 0.24;
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(0, -r, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#0F172A';
      ctx.beginPath();
      ctx.arc(0, -r, r * 0.35, 0, Math.PI * 2);
      ctx.fill();
      outW = r * 2.2;
      outH = r * 2.2;
      break;
    }
    case 'umbrella': {
      const uw = H * 0.85;
      const uh = H * 0.85;
      ctx.strokeStyle = '#78350F';
      ctx.lineWidth = Math.max(3, outlineW * 1.3);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(0, -uh * 0.85);
      ctx.stroke();
      ctx.fillStyle = accent || '#EF4444';
      ctx.strokeStyle = '#1E293B';
      ctx.lineWidth = outlineW;
      ctx.beginPath();
      ctx.arc(0, -uh * 0.55, uw * 0.48, Math.PI, Math.PI * 2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      outW = uw;
      outH = uh;
      break;
    }
    case 'fireCamp': {
      const fw = H * 0.65;
      const fh = H * 0.72;
      ctx.fillStyle = '#78350F';
      ctx.beginPath();
      ctx.roundRect(-fw * 0.45, -fh * 0.18, fw * 0.9, fh * 0.18, 5);
      ctx.fill();
      ctx.stroke();
      const flicker = Math.sin(t * 14) * fh * 0.08;
      ctx.fillStyle = '#EF4444';
      ctx.beginPath();
      ctx.moveTo(-fw * 0.32, -fh * 0.16);
      ctx.quadraticCurveTo(0, -fh - flicker, fw * 0.32, -fh * 0.16);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#FACC15';
      ctx.beginPath();
      ctx.moveTo(-fw * 0.18, -fh * 0.16);
      ctx.quadraticCurveTo(0, -fh * 0.68 - flicker, fw * 0.18, -fh * 0.16);
      ctx.closePath();
      ctx.fill();
      outW = fw;
      outH = fh;
      break;
    }
    case 'speechBubble':
    default: {
      const bw = H * 0.96;
      const bh = H * 0.5;
      const variant = textStyle?.bubbleVariant ?? 'speech';
      const opacity = Math.max(0.1, Math.min(1, textStyle?.opacity ?? 1));
      const sizeScale = Math.max(0.7, Math.min(2.0, textStyle?.fontSizeScale ?? 1));
      const fillRgba = hexToRgba(textStyle?.color || '#0F172A', opacity);
      const lineStr = bubbleText?.trim() || 'Hello!';

      if (variant !== 'plainText') {
        ctx.fillStyle = accent || '#FFFFFF';
        ctx.beginPath();
        ctx.roundRect(-bw / 2, -H * 0.8, bw, bh, 14);
        ctx.fill();
        ctx.stroke();
        if (variant === 'speech') {
          ctx.beginPath();
          ctx.moveTo(-bw * 0.12, -H * 0.3);
          ctx.lineTo(-bw * 0.24, -H * 0.1);
          ctx.lineTo(bw * 0.04, -H * 0.3);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        }
      }

      ctx.font = getSpeechFontString(textStyle, H * 0.13 * sizeScale);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      if (variant === 'plainText') {
        ctx.strokeStyle = `rgba(0,0,0,${(0.72 * opacity).toFixed(2)})`;
        ctx.lineWidth = Math.max(2.5, H * 0.025);
        ctx.strokeText(lineStr, 0, -H * 0.55);
      }
      ctx.fillStyle = fillRgba;
      ctx.fillText(lineStr, 0, -H * 0.55);
      outW = bw;
      outH = H * 0.82;
      break;
    }
  }

  ctx.restore();
  return { w: outW, h: outH };
}

function hexToRgba(hex: string, alpha: number): string {
  const a = Math.max(0.08, Math.min(1, alpha));
  const clean = (hex || '#0F172A').replace('#', '').trim();
  let r = 15;
  let g = 23;
  let b = 42;
  if (/^[0-9a-fA-F]{6}$/.test(clean)) {
    r = parseInt(clean.slice(0, 2), 16);
    g = parseInt(clean.slice(2, 4), 16);
    b = parseInt(clean.slice(4, 6), 16);
  } else if (/^[0-9a-fA-F]{3}$/.test(clean)) {
    r = parseInt(clean[0] + clean[0], 16);
    g = parseInt(clean[1] + clean[1], 16);
    b = parseInt(clean[2] + clean[2], 16);
  }
  return `rgba(${r}, ${g}, ${b}, ${a.toFixed(2)})`;
}

function getSpeechFontString(
  textStyle: TextStyle2D | undefined,
  fontSize: number
): string {
  const fontMeta =
    SPEECH_FONT_META.find((f) => f.id === (textStyle?.fontStyle ?? 'cartoonBold')) ||
    SPEECH_FONT_META[0];
  return `${fontMeta.weight} ${Math.max(9, Math.round(fontSize))}px ${fontMeta.cssFamily}`;
}

export function drawSpeechBubbleAboveActor(
  ctx: CanvasRenderingContext2D,
  cx: number,
  topY: number,
  text: string,
  stageW: number,
  textStyle?: TextStyle2D
): { x: number; y: number; w: number; h: number } | undefined {
  const clean = text.trim();
  if (!clean) return undefined;

  const sizeScale = Math.max(0.7, Math.min(2.0, textStyle?.fontSizeScale ?? 1));
  const baseFont = Math.max(11, Math.min(24, Math.round(stageW * 0.02)));
  const fontSize = Math.max(10, Math.round(baseFont * sizeScale));
  const variant = textStyle?.bubbleVariant ?? 'speech';
  const rawColor =
    textStyle?.color || (variant === 'plainText' ? '#FFFFFF' : '#0F172A');
  const opacity = Math.max(0.1, Math.min(1, textStyle?.opacity ?? 1));
  const fillRgba = hexToRgba(rawColor, opacity);

  ctx.save();
  ctx.font = getSpeechFontString(textStyle, fontSize);
  const maxBoxW = Math.min(stageW * 0.56, fontSize * 15);
  const words = clean.split(/\s+/);
  const lines: string[] = [];
  let line = '';
  for (const w of words) {
    const next = line ? `${line} ${w}` : w;
    if (ctx.measureText(next).width > maxBoxW && line) {
      lines.push(line);
      line = w;
    } else {
      line = next;
    }
  }
  if (line) lines.push(line);
  const clippedLines = lines.slice(0, 3);

  const lineH = fontSize * 1.28;
  const padX = variant === 'plainText' ? fontSize * 0.45 : fontSize * 0.85;
  const padY = variant === 'plainText' ? fontSize * 0.3 : fontSize * 0.52;
  const widest = Math.max(
    fontSize * 3,
    ...clippedLines.map((l) => ctx.measureText(l).width)
  );
  const boxW = widest + padX * 2;
  const boxH = clippedLines.length * lineH + padY * 2;
  const bx = Math.max(8, Math.min(stageW - boxW - 8, cx - boxW / 2));
  const by = Math.max(8, topY - boxH - fontSize * 0.8);

  if (variant === 'speech') {
    ctx.fillStyle = '#FFFFFF';
    ctx.strokeStyle = '#1E293B';
    ctx.lineWidth = Math.max(1.5, fontSize * 0.11);
    ctx.beginPath();
    ctx.roundRect(bx, by, boxW, boxH, 12);
    ctx.fill();
    ctx.stroke();

    const tailX = Math.max(bx + 14, Math.min(bx + boxW - 14, cx));
    ctx.beginPath();
    ctx.moveTo(tailX - 7, by + boxH - 1);
    ctx.lineTo(tailX, by + boxH + fontSize * 0.55);
    ctx.lineTo(tailX + 8, by + boxH - 1);
    ctx.closePath();
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();
    ctx.stroke();
  } else if (variant === 'thought') {
    ctx.fillStyle = '#FFFFFF';
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = Math.max(1.5, fontSize * 0.1);
    ctx.beginPath();
    ctx.roundRect(bx, by, boxW, boxH, boxH * 0.48);
    ctx.fill();
    ctx.stroke();

    // Scalloped cloud bumps
    const bumps = Math.max(4, Math.round(boxW / (fontSize * 1.4)));
    for (let i = 0; i < bumps; i++) {
      const px = bx + ((i + 0.5) / bumps) * boxW;
      ctx.beginPath();
      ctx.arc(px, by + 2, fontSize * 0.42, Math.PI, 0);
      ctx.fill();
    }
    const tailX = Math.max(bx + 16, Math.min(bx + boxW - 16, cx));
    ctx.beginPath();
    ctx.arc(tailX, by + boxH + fontSize * 0.25, Math.max(3, fontSize * 0.22), 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(
      tailX - fontSize * 0.18,
      by + boxH + fontSize * 0.62,
      Math.max(2, fontSize * 0.14),
      0,
      Math.PI * 2
    );
    ctx.fill();
    ctx.stroke();
  } else if (variant === 'shout') {
    const cxMid = bx + boxW / 2;
    const cyMid = by + boxH / 2;
    const rx = boxW * 0.58;
    const ry = boxH * 0.62;
    const spikes = 14;
    ctx.fillStyle = '#FEF9C3';
    ctx.strokeStyle = '#DC2626';
    ctx.lineWidth = Math.max(2, fontSize * 0.12);
    ctx.beginPath();
    for (let i = 0; i < spikes * 2; i++) {
      const ang = (i * Math.PI) / spikes;
      const mult = i % 2 === 0 ? 1.15 : 0.88;
      const px = cxMid + Math.cos(ang) * rx * mult;
      const py = cyMid + Math.sin(ang) * ry * mult;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  clippedLines.forEach((l, i) => {
    const tx = bx + boxW / 2;
    const ty = by + padY + (i + 0.5) * lineH;
    if (variant === 'plainText') {
      ctx.strokeStyle = `rgba(0, 0, 0, ${(0.72 * opacity).toFixed(2)})`;
      ctx.lineWidth = Math.max(2.5, fontSize * 0.18);
      ctx.lineJoin = 'round';
      ctx.strokeText(l, tx, ty);
    }
    ctx.fillStyle = fillRgba;
    ctx.fillText(l, tx, ty);
  });

  ctx.restore();
  return { x: bx, y: by, w: boxW, h: boxH };
}

export function drawActor2D(
  ctx: CanvasRenderingContext2D,
  actor: SceneActor2D,
  cx: number,
  cy: number,
  stageW: number,
  stageH: number,
  flipX: boolean,
  options: DrawActor2DOptions
): ActorBounds {
  const unitH =
    Math.min(stageW * 0.48, stageH * 0.46) * Math.max(0.35, actor.scale || 1);

  ctx.save();
  ctx.translate(cx, cy);
  if (flipX) {
    ctx.scale(-1, 1);
  }

  let visualHeight = unitH;
  let visualWidth = unitH * 0.62;
  let handBounds: { x: number; y: number; w: number; h: number } | undefined;

  if (actor.customImageUrl || actor.kind === 'customSprite') {
    const dim = drawCustomSprite2D(
      ctx,
      actor.customImageUrl || '',
      unitH,
      options.activity,
      options.poseTime,
      {
        lipOpen: options.lipOpen,
        expression: options.expression,
        spriteArchetype: actor.spriteArchetype ?? actor.appearance?.spriteArchetype,
        onReady: options.onCustomImageReady,
      }
    );
    visualWidth = dim.w;
    visualHeight = dim.h;
    if (options.handItem && options.handItem.id !== 'none') {
      const hdx = dim.w * 0.34;
      const hdy = -dim.h * 0.42;
      ctx.save();
      ctx.translate(hdx, hdy);
      const hr = drawHandItemAtAnchor(
        ctx,
        options.handItem,
        unitH * 0.24,
        Math.max(1.5, unitH * 0.014),
        options.onCustomImageReady
      );
      ctx.restore();
      const sx = cx + (flipX ? -hdx : hdx);
      const sy = cy + hdy;
      handBounds = { x: sx - hr, y: sy - hr, w: hr * 2, h: hr * 2 };
    }
  } else if (actor.actorType === 'character') {
    const kind = actor.kind as Character2DKind;
    if (isAnimalKind(kind)) {
      const animalScale = Math.max(0.6, Math.min(1.5, actor.appearance?.heightScale ?? 1));
      const petH = unitH * 0.68 * animalScale;
      const dim = drawDetailedAnimal2D(ctx, kind, petH, actor.accentColor, {
        activity: options.activity,
        poseTime: options.poseTime,
        blinkClosed: options.blinkClosed,
        lipOpen: options.lipOpen,
      });
      visualHeight = dim.h;
      visualWidth = dim.w;
      if (options.handItem && options.handItem.id !== 'none') {
        const hdx = visualWidth * 0.35;
        const hdy = -visualHeight * 0.42;
        ctx.save();
        ctx.translate(hdx, hdy);
        const hr = drawHandItemAtAnchor(
          ctx,
          options.handItem,
          petH * 0.26,
          Math.max(1.4, petH * 0.016),
          options.onCustomImageReady
        );
        ctx.restore();
        const sx = cx + (flipX ? -hdx : hdx);
        const sy = cy + hdy;
        handBounds = { x: sx - hr, y: sy - hr, w: hr * 2, h: hr * 2 };
      }
    } else {
      const tr = getCharacterTraits(kind, actor.accentColor, actor.appearance);
      const res = drawHuman2D(ctx, kind, unitH, actor.accentColor, options, actor.appearance);
      visualHeight = unitH * tr.heightMul * 1.04;
      visualWidth = unitH * tr.heightMul * 0.58;
      if (res.handOffset) {
        const sx = cx + (flipX ? -res.handOffset.dx : res.handOffset.dx);
        const sy = cy + res.handOffset.dy;
        const hr = res.handOffset.r;
        handBounds = { x: sx - hr, y: sy - hr, w: hr * 2, h: hr * 2 };
      }
    }
  } else {
    const pKind = actor.kind as Prop2DKind;
    const propH = unitH * 0.72;
    const dim = drawProp2D(
      ctx,
      pKind,
      propH,
      actor.accentColor,
      options.activity,
      options.poseTime,
      actor.bubbleText || actor.dialogue,
      options.textStyle ?? actor.textStyle
    );
    visualWidth = dim.w;
    visualHeight = dim.h;
  }

  ctx.restore();

  let bubbleBounds: { x: number; y: number; w: number; h: number } | undefined;
  if (
    actor.actorType === 'character' &&
    options.showBubble &&
    options.dialogueText.trim().length > 0
  ) {
    bubbleBounds = drawSpeechBubbleAboveActor(
      ctx,
      cx,
      cy - visualHeight,
      options.dialogueText,
      stageW,
      options.textStyle ?? actor.textStyle
    );
  } else if (actor.kind === 'speechBubble') {
    bubbleBounds = {
      x: cx - visualWidth / 2,
      y: cy - visualHeight,
      w: visualWidth,
      h: visualHeight,
    };
  }

  return {
    x: cx - visualWidth / 2,
    y: cy - visualHeight,
    w: visualWidth,
    h: visualHeight,
    bubbleBounds,
    handBounds,
  };
}

export function getActor2DThumbnailDataUrl(
  actorType: 'character' | 'prop',
  kind: Exclude<Character2DKind, 'customSprite'> | Exclude<Prop2DKind, 'customSprite'>
): string {
  const key = `${actorType}:${kind}`;
  const cached = actorThumbCache.get(key);
  if (cached) return cached;

  const canvas = document.createElement('canvas');
  canvas.width = 140;
  canvas.height = 140;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  const color =
    actorType === 'character'
      ? CHARACTER_2D_META[kind as Character2DKind]?.defaultColor || '#3B82F6'
      : PROP_2D_META[kind as Prop2DKind]?.defaultColor || '#B45309';

  const stubActor: SceneActor2D = {
    id: 'thumb',
    actorType,
    kind,
    name: kind,
    x: 0.5,
    y: 0.88,
    scale:
      actorType === 'character' && isAnimalKind(kind as Character2DKind)
        ? kind === 'elephant' || kind === 'peacock' || kind === 'deer' || kind === 'crocodile'
          ? 0.88
          : 1.1
        : 1.15,
    flipX: false,
    expression: 'Happy',
    activity: actorType === 'character' ? 'Wave' : 'Idle',
    speed: 1,
    dialogue: '',
    accentColor: color,
    startTime: 0,
    endTime: 6,
  };

  drawActor2D(ctx, stubActor, 70, 126, 220, 220, false, {
    activity: actorType === 'character' ? 'Wave' : 'Idle',
    expression: 'Happy',
    poseTime: 0.35,
    blinkClosed: false,
    lipOpen: 0,
    showBubble: false,
    dialogueText: '',
  });

  const url = canvas.toDataURL('image/png');
  actorThumbCache.set(key, url);
  return url;
}

export function drawActorPreviewCanvas(
  canvas: HTMLCanvasElement,
  actor: Pick<
    SceneActor2D,
    'actorType' | 'kind' | 'name' | 'customImageUrl' | 'spriteArchetype' | 'appearance' | 'accentColor' | 'handItem'
  >,
  onCustomImageReady?: () => void
): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);

  // Subtle transparency checkerboard background
  const sq = 12;
  for (let y = 0; y < h; y += sq) {
    for (let x = 0; x < w; x += sq) {
      ctx.fillStyle = ((x / sq + y / sq) & 1) === 0 ? '#182235' : '#101827';
      ctx.fillRect(x, y, sq, sq);
    }
  }

  const stub: SceneActor2D = {
    id: 'preview',
    actorType: actor.actorType,
    kind: actor.kind,
    name: actor.name,
    customImageUrl: actor.customImageUrl,
    spriteArchetype: actor.spriteArchetype,
    appearance: actor.appearance,
    x: 0.5,
    y: 0.88,
    scale:
      actor.actorType === 'character' && isAnimalKind(actor.kind as Character2DKind)
        ? 0.96
        : 1.12,
    flipX: false,
    expression: 'Happy',
    activity: actor.actorType === 'character' ? 'Wave' : 'Idle',
    speed: 1,
    handItem: actor.handItem ?? null,
    dialogue: '',
    accentColor: actor.accentColor,
    startTime: 0,
    endTime: 6,
  };

  drawActor2D(ctx, stub, w * 0.5, h * 0.88, w * 1.45, h * 1.45, false, {
    activity: stub.activity,
    expression: 'Happy',
    poseTime: 0.35,
    blinkClosed: false,
    lipOpen: 0,
    showBubble: false,
    dialogueText: '',
    handItem: actor.handItem ?? null,
    onCustomImageReady,
  });
}
