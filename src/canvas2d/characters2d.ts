import {
  Animation2DState,
  CHARACTER_2D_META,
  Character2DKind,
  Expression2D,
  PROP_2D_META,
  Prop2DKind,
  SceneActor2D,
} from '../types/studio2d';

export interface ActorBounds {
  x: number;
  y: number;
  w: number;
  h: number;
}

interface HumanPose2D {
  hipY: number;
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

interface PetPose2D {
  jumpY: number;
  bodyTilt: number;
  headPitch: number;
  headYawRoll: number;
  legFL: number;
  legFR: number;
  legBL: number;
  legBR: number;
  tailWag: number;
  sitOffset: number;
}

export interface DrawActor2DOptions {
  activity: Animation2DState;
  expression: Expression2D;
  poseTime: number;
  blinkClosed: boolean;
  lipOpen: number;
  showBubble: boolean;
  dialogueText: string;
}

const actorThumbCache = new Map<string, string>();

function computeHumanPose(
  activity: Animation2DState,
  t: number
): HumanPose2D {
  const breathe = Math.sin(t * 2.4) * 0.02;
  const pose: HumanPose2D = {
    hipY: breathe * 1.4,
    torsoLean: breathe * 0.6,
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
    case 'Idle':
    default:
      break;
  }

  return pose;
}

function computePetPose(activity: Animation2DState, t: number): PetPose2D {
  const base: PetPose2D = {
    jumpY: 0,
    bodyTilt: Math.sin(t * 2.3) * 0.02,
    headPitch: Math.sin(t * 2) * 0.04,
    headYawRoll: Math.sin(t * 1.4) * 0.05,
    legFL: 0,
    legFR: 0,
    legBL: 0,
    legBR: 0,
    tailWag: Math.sin(t * 6.5) * 0.35,
    sitOffset: 0,
  };

  switch (activity) {
    case 'Walk': {
      const p = t * 6.2;
      base.jumpY = -Math.abs(Math.sin(p)) * 0.04;
      base.legFL = Math.sin(p) * 0.55;
      base.legFR = -Math.sin(p) * 0.55;
      base.legBL = -Math.sin(p) * 0.55;
      base.legBR = Math.sin(p) * 0.55;
      base.tailWag = Math.sin(t * 9) * 0.45;
      break;
    }
    case 'Run': {
      const p = t * 10.5;
      base.jumpY = -Math.abs(Math.sin(p)) * 0.11;
      base.bodyTilt = Math.cos(p) * 0.16;
      base.legFL = Math.sin(p) * 0.85;
      base.legFR = Math.sin(p + 0.4) * 0.85;
      base.legBL = -Math.sin(p) * 0.85;
      base.legBR = -Math.sin(p + 0.4) * 0.85;
      base.tailWag = Math.sin(t * 13) * 0.5;
      break;
    }
    case 'Sit': {
      base.sitOffset = 0.09;
      base.bodyTilt = -0.25;
      base.legBL = -0.8;
      base.legBR = -0.8;
      break;
    }
    case 'Jump': {
      const air = Math.sin(((t * 2.2) % 1) * Math.PI);
      base.jumpY = -air * 0.28;
      base.bodyTilt = -0.15 * air;
      base.legFL = -0.5 * air;
      base.legFR = -0.45 * air;
      base.legBL = 0.45 * air;
      base.legBR = 0.5 * air;
      break;
    }
    case 'Dance': {
      const p = t * 7.2;
      base.jumpY = -Math.abs(Math.sin(p)) * 0.08;
      base.bodyTilt = Math.sin(p * 0.5) * 0.14;
      base.headYawRoll = Math.cos(p * 0.5) * 0.18;
      base.legFL = Math.sin(p) * 0.45;
      base.legFR = -Math.sin(p) * 0.45;
      base.tailWag = Math.sin(t * 12) * 0.65;
      break;
    }
    case 'Talk (Lip-Sync)':
    case 'Wave':
    case 'Point': {
      base.headPitch = Math.sin(t * 5) * 0.09;
      base.legFR = activity === 'Wave' ? -0.9 + Math.sin(t * 9) * 0.25 : 0;
      base.tailWag = Math.sin(t * 11) * 0.55;
      break;
    }
    default:
      break;
  }

  return base;
}

function getCharacterTraits(kind: Character2DKind, accent: string) {
  switch (kind) {
    case 'boy':
      return {
        heightMul: 0.9,
        headScale: 1.04,
        skin: '#FCD5B5',
        hair: '#451A03',
        shirt: accent || '#3B82F6',
        pants: '#1D4ED8',
        shoes: '#EF4444',
        isFemale: false,
      };
    case 'girl':
      return {
        heightMul: 0.89,
        headScale: 1.04,
        skin: '#FCE0C8',
        hair: '#29150B',
        shirt: accent || '#EC4899',
        pants: '#312E81',
        shoes: '#F43F5E',
        isFemale: true,
      };
    case 'teacher':
      return {
        heightMul: 1.02,
        headScale: 0.94,
        skin: '#F5C9A6',
        hair: '#3E2723',
        shirt: accent || '#0EA5E9',
        pants: '#334155',
        shoes: '#1E293B',
        isFemale: true,
      };
    case 'businessman':
      return {
        heightMul: 1.04,
        headScale: 0.92,
        skin: '#F3C6A5',
        hair: '#1E293B',
        shirt: accent || '#1E293B',
        pants: '#0F172A',
        shoes: '#090D16',
        isFemale: false,
      };
    case 'doctor':
      return {
        heightMul: 1.03,
        headScale: 0.94,
        skin: '#F6CCA9',
        hair: '#27272A',
        shirt: '#F8FAFC',
        pants: accent || '#06B6D4',
        shoes: '#E2E8F0',
        isFemale: false,
      };
    case 'police':
      return {
        heightMul: 1.04,
        headScale: 0.94,
        skin: '#EFC09B',
        hair: '#1E293B',
        shirt: accent || '#1D4ED8',
        pants: '#1E3A8A',
        shoes: '#0F172A',
        isFemale: false,
      };
    case 'villagerMan':
      return {
        heightMul: 1.01,
        headScale: 0.95,
        skin: '#DDA171',
        hair: '#1C1917',
        shirt: accent || '#D97706',
        pants: '#FEF3C7',
        shoes: '#78350F',
        isFemale: false,
      };
    case 'villagerWoman':
      return {
        heightMul: 0.98,
        headScale: 0.95,
        skin: '#E2A97A',
        hair: '#18181B',
        shirt: accent || '#E11D48',
        pants: accent || '#BE123C',
        shoes: '#78350F',
        isFemale: true,
      };
    case 'kid':
      return {
        heightMul: 0.78,
        headScale: 1.12,
        skin: '#FCD8BA',
        hair: '#78350F',
        shirt: accent || '#22C55E',
        pants: '#0284C7',
        shoes: '#F97316',
        isFemale: false,
      };
    case 'grandfather':
      return {
        heightMul: 0.98,
        headScale: 0.95,
        skin: '#F2C5A1',
        hair: '#E2E8F0',
        shirt: accent || '#92400E',
        pants: '#475569',
        shoes: '#451A03',
        isFemale: false,
      };
    case 'superhero':
      return {
        heightMul: 1.06,
        headScale: 0.92,
        skin: '#F5C9A6',
        hair: '#0F172A',
        shirt: accent || '#EF4444',
        pants: '#1D4ED8',
        shoes: '#FACC15',
        isFemale: false,
      };
    case 'princess':
      return {
        heightMul: 0.99,
        headScale: 0.95,
        skin: '#FCE2CC',
        hair: '#D97706',
        shirt: accent || '#EC4899',
        pants: accent || '#EC4899',
        shoes: '#F472B6',
        isFemale: true,
      };
    default:
      return {
        heightMul: 1,
        headScale: 1,
        skin: '#FCD5B5',
        hair: '#451A03',
        shirt: accent || '#3B82F6',
        pants: '#1E293B',
        shoes: '#0F172A',
        isFemale: false,
      };
  }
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

  // Upper segment
  ctx.fillStyle = upperColor;
  ctx.strokeStyle = '#1E293B';
  ctx.lineWidth = outlineW;
  ctx.beginPath();
  ctx.roundRect(-widthTop / 2, -widthTop * 0.28, widthTop, upperLen + widthTop * 0.42, widthTop * 0.48);
  ctx.fill();
  ctx.stroke();

  // Joint -> Lower segment
  ctx.translate(0, upperLen);
  ctx.rotate(lowerAngle);

  ctx.fillStyle = lowerColor;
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

  // Hand or Shoe
  ctx.translate(0, lowerLen);
  ctx.fillStyle = endColor;
  if (endType === 'shoe') {
    ctx.beginPath();
    ctx.ellipse(widthBottom * 0.26, widthBottom * 0.14, widthBottom * 0.85, widthBottom * 0.44, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.arc(0, widthBottom * 0.18, widthBottom * 0.56, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  ctx.restore();
}

function drawCartoonFace2D(
  ctx: CanvasRenderingContext2D,
  headR: number,
  expression: Expression2D,
  blinkClosed: boolean,
  lipOpen: number,
  kind: Character2DKind
) {
  const eyeY = -headR * 0.04;
  const eyeSpacing = headR * 0.36;
  const eyeRx = headR * 0.14;
  const eyeRy = blinkClosed ? headR * 0.025 : headR * 0.18;

  // Rosy cheeks
  ctx.fillStyle =
    expression === 'Angry' ? 'rgba(239,68,68,0.28)' : 'rgba(251,113,133,0.24)';
  ctx.beginPath();
  ctx.ellipse(-headR * 0.48, headR * 0.18, headR * 0.15, headR * 0.09, 0, 0, Math.PI * 2);
  ctx.ellipse(headR * 0.52, headR * 0.18, headR * 0.15, headR * 0.09, 0, 0, Math.PI * 2);
  ctx.fill();

  // Eyes (facing slightly right in local space: +x offset)
  for (const ex of [-eyeSpacing * 0.45, eyeSpacing * 0.95]) {
    if (blinkClosed) {
      ctx.strokeStyle = '#1E293B';
      ctx.lineWidth = Math.max(1.5, headR * 0.07);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(ex - eyeRx, eyeY);
      ctx.lineTo(ex + eyeRx, eyeY);
      ctx.stroke();
    } else if (expression === 'Laughing') {
      ctx.strokeStyle = '#1E293B';
      ctx.lineWidth = Math.max(1.8, headR * 0.08);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(ex, eyeY + headR * 0.04, eyeRx * 0.95, Math.PI * 1.15, Math.PI * 1.85);
      ctx.stroke();
    } else {
      const scaleSurprised = expression === 'Surprised' ? 1.18 : 1;
      // Sclera
      ctx.fillStyle = '#FFFFFF';
      ctx.strokeStyle = '#1E293B';
      ctx.lineWidth = Math.max(1.2, headR * 0.045);
      ctx.beginPath();
      ctx.ellipse(ex, eyeY, eyeRx * scaleSurprised, eyeRy * scaleSurprised, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Iris / Pupil
      const pupilR = eyeRx * (expression === 'Surprised' ? 0.55 : 0.72);
      ctx.fillStyle = '#0F172A';
      ctx.beginPath();
      ctx.arc(ex + eyeRx * 0.15, eyeY, pupilR, 0, Math.PI * 2);
      ctx.fill();

      // Catchlight highlight
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(ex + eyeRx * 0.3, eyeY - pupilR * 0.35, pupilR * 0.34, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Eyebrows
  ctx.strokeStyle = kind === 'grandfather' ? '#94A3B8' : '#1E293B';
  ctx.lineWidth = Math.max(1.6, headR * 0.075);
  ctx.lineCap = 'round';
  const browY = eyeY - headR * 0.28;
  for (const [idx, bx] of [-eyeSpacing * 0.45, eyeSpacing * 0.95].entries()) {
    ctx.beginPath();
    if (expression === 'Angry') {
      const tilt = idx === 0 ? 0.09 : -0.11;
      ctx.moveTo(bx - eyeRx, browY - headR * tilt);
      ctx.lineTo(bx + eyeRx, browY + headR * tilt);
    } else if (expression === 'Sad') {
      const tilt = idx === 0 ? -0.09 : 0.09;
      ctx.moveTo(bx - eyeRx, browY - headR * tilt);
      ctx.lineTo(bx + eyeRx, browY + headR * tilt);
    } else if (expression === 'Surprised') {
      ctx.arc(bx, browY - headR * 0.04, eyeRx, Math.PI * 1.15, Math.PI * 1.85);
    } else {
      ctx.moveTo(bx - eyeRx * 0.85, browY);
      ctx.quadraticCurveTo(bx, browY - headR * 0.06, bx + eyeRx * 0.85, browY);
    }
    ctx.stroke();
  }

  // Cute Nose
  ctx.fillStyle = 'rgba(180, 83, 9, 0.25)';
  ctx.beginPath();
  ctx.arc(headR * 0.15, headR * 0.13, headR * 0.07, 0, Math.PI * 2);
  ctx.fill();

  // Glasses for teacher & grandfather
  if (kind === 'teacher' || kind === 'grandfather') {
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = Math.max(1.4, headR * 0.055);
    const r = headR * 0.22;
    ctx.beginPath();
    ctx.arc(-eyeSpacing * 0.45, eyeY, r, 0, Math.PI * 2);
    ctx.moveTo(-eyeSpacing * 0.45 + r, eyeY);
    ctx.lineTo(eyeSpacing * 0.95 - r, eyeY);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(eyeSpacing * 0.95, eyeY, r, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Superhero domino mask
  if (kind === 'superhero') {
    ctx.fillStyle = 'rgba(15, 23, 42, 0.82)';
    ctx.beginPath();
    ctx.roundRect(-headR * 0.55, eyeY - headR * 0.2, headR * 1.28, headR * 0.38, headR * 0.16);
    ctx.fill();
    // Glowing white mask eyes
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.ellipse(-eyeSpacing * 0.45, eyeY, eyeRx * 0.85, eyeRy * 0.7, 0, 0, Math.PI * 2);
    ctx.ellipse(eyeSpacing * 0.95, eyeY, eyeRx * 0.85, eyeRy * 0.7, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Grandfather & Villager Man mustache
  if (kind === 'grandfather' || kind === 'villagerMan') {
    ctx.fillStyle = kind === 'grandfather' ? '#E2E8F0' : '#1E293B';
    ctx.strokeStyle = '#475569';
    ctx.lineWidth = Math.max(1, headR * 0.03);
    ctx.beginPath();
    ctx.ellipse(-headR * 0.03, headR * 0.25, headR * 0.19, headR * 0.08, -0.25, 0, Math.PI * 2);
    ctx.ellipse(headR * 0.28, headR * 0.25, headR * 0.19, headR * 0.08, 0.25, 0, Math.PI * 2);
    ctx.fill();
  }

  // Villager woman bindi
  if (kind === 'villagerWoman') {
    ctx.fillStyle = '#EF4444';
    ctx.beginPath();
    ctx.arc(headR * 0.12, eyeY - headR * 0.2, headR * 0.055, 0, Math.PI * 2);
    ctx.fill();
  }

  // Mouth (expression + dynamic lip-sync!)
  const mx = headR * 0.12;
  const my = headR * 0.4;
  const mouthOpen = Math.max(0, Math.min(1, lipOpen));
  ctx.strokeStyle = '#1E293B';
  ctx.lineWidth = Math.max(1.5, headR * 0.065);
  ctx.lineCap = 'round';

  if (mouthOpen > 0.12) {
    // Open lip-sync mouth with tongue
    const mw = headR * (0.2 + mouthOpen * 0.12);
    const mh = headR * (0.08 + mouthOpen * 0.18);
    ctx.fillStyle = '#7F1D1D';
    ctx.beginPath();
    ctx.ellipse(mx, my, mw, mh, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Tongue
    ctx.fillStyle = '#FB7185';
    ctx.beginPath();
    ctx.ellipse(mx, my + mh * 0.45, mw * 0.65, mh * 0.35, 0, 0, Math.PI * 2);
    ctx.fill();

    // Upper teeth
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(mx - mw * 0.55, my - mh * 0.72, mw * 1.1, mh * 0.35);
  } else if (expression === 'Laughing') {
    ctx.fillStyle = '#991B1B';
    ctx.beginPath();
    ctx.arc(mx, my - headR * 0.06, headR * 0.26, 0.05, Math.PI - 0.05);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(mx - headR * 0.18, my - headR * 0.06, headR * 0.36, headR * 0.08);
  } else if (expression === 'Surprised') {
    ctx.fillStyle = '#7F1D1D';
    ctx.beginPath();
    ctx.ellipse(mx, my + headR * 0.02, headR * 0.14, headR * 0.18, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (expression === 'Sad') {
    ctx.beginPath();
    ctx.arc(mx, my + headR * 0.16, headR * 0.2, Math.PI * 1.18, Math.PI * 1.82);
    ctx.stroke();
  } else if (expression === 'Angry') {
    ctx.beginPath();
    ctx.moveTo(mx - headR * 0.18, my + headR * 0.05);
    ctx.quadraticCurveTo(mx, my - headR * 0.06, mx + headR * 0.18, my + headR * 0.04);
    ctx.stroke();
  } else {
    // Warm Happy Smile
    ctx.beginPath();
    ctx.arc(mx, my - headR * 0.04, headR * 0.2, 0.15 * Math.PI, 0.85 * Math.PI);
    ctx.stroke();
  }
}

function drawHairAndHeadgear2D(
  ctx: CanvasRenderingContext2D,
  headR: number,
  kind: Character2DKind,
  hairColor: string,
  accent: string,
  outlineW: number
) {
  ctx.save();
  ctx.strokeStyle = '#1E293B';
  ctx.lineWidth = outlineW;

  if (kind === 'girl') {
    // Pigtails + bangs
    ctx.fillStyle = hairColor;
    ctx.beginPath();
    ctx.arc(-headR * 0.95, headR * 0.05, headR * 0.36, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.arc(-headR * 0.72, -headR * 0.22, headR * 0.16, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = hairColor;
    ctx.beginPath();
    ctx.arc(0, -headR * 0.25, headR * 1.02, Math.PI * 0.96, Math.PI * 2.02);
    ctx.fill();
    ctx.stroke();
  } else if (kind === 'princess') {
    // Flowing royal hair + golden crown
    ctx.fillStyle = hairColor;
    ctx.beginPath();
    ctx.ellipse(-headR * 0.55, headR * 0.35, headR * 0.45, headR * 0.85, 0.12, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, -headR * 0.24, headR * 1.03, Math.PI * 0.96, Math.PI * 2.04);
    ctx.fill();
    ctx.stroke();
    // Tiara
    ctx.fillStyle = '#FACC15';
    ctx.beginPath();
    ctx.moveTo(-headR * 0.48, -headR * 0.92);
    ctx.lineTo(-headR * 0.32, -headR * 1.42);
    ctx.lineTo(-headR * 0.08, -headR * 1.12);
    ctx.lineTo(headR * 0.12, -headR * 1.5);
    ctx.lineTo(headR * 0.3, -headR * 1.12);
    ctx.lineTo(headR * 0.52, -headR * 1.38);
    ctx.lineTo(headR * 0.48, -headR * 0.92);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (kind === 'police') {
    // Hair + Peaked Police Cap
    ctx.fillStyle = hairColor;
    ctx.beginPath();
    ctx.arc(0, -headR * 0.2, headR * 1.01, Math.PI, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#1E3A8A';
    ctx.beginPath();
    ctx.roundRect(-headR * 1.02, -headR * 1.25, headR * 2.04, headR * 0.58, headR * 0.22);
    ctx.fill();
    ctx.stroke();
    // Visor
    ctx.fillStyle = '#0F172A';
    ctx.beginPath();
    ctx.ellipse(headR * 0.35, -headR * 0.68, headR * 0.92, headR * 0.16, 0.06, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Gold badge
    ctx.fillStyle = '#FACC15';
    ctx.beginPath();
    ctx.arc(headR * 0.15, -headR * 0.96, headR * 0.16, 0, Math.PI * 2);
    ctx.fill();
  } else if (kind === 'kid') {
    // Hair + Baseball Cap
    ctx.fillStyle = hairColor;
    ctx.beginPath();
    ctx.arc(0, -headR * 0.22, headR * 1.01, Math.PI, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = accent || '#22C55E';
    ctx.beginPath();
    ctx.arc(0, -headR * 0.45, headR * 1.04, Math.PI, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#FACC15';
    ctx.beginPath();
    ctx.ellipse(headR * 0.68, -headR * 0.48, headR * 0.72, headR * 0.15, 0.08, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (kind === 'teacher' || kind === 'villagerWoman') {
    // Neat bun
    ctx.fillStyle = hairColor;
    ctx.beginPath();
    ctx.arc(-headR * 0.85, -headR * 0.58, headR * 0.38, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, -headR * 0.22, headR * 1.02, Math.PI * 0.96, Math.PI * 2.04);
    ctx.fill();
    ctx.stroke();
  } else {
    // Spiky/styled hair
    ctx.fillStyle = hairColor;
    ctx.beginPath();
    ctx.arc(0, -headR * 0.22, headR * 1.02, Math.PI * 0.95, Math.PI * 2.05);
    ctx.lineTo(headR * 0.55, -headR * 0.98);
    ctx.lineTo(headR * 0.18, -headR * 1.24);
    ctx.lineTo(-headR * 0.15, -headR * 1.04);
    ctx.lineTo(-headR * 0.52, -headR * 1.22);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  ctx.restore();
}

function drawPet2D(
  ctx: CanvasRenderingContext2D,
  kind: 'dog' | 'cat',
  H: number,
  accent: string,
  options: DrawActor2DOptions
) {
  const pose = computePetPose(options.activity, options.poseTime);
  const bodyW = H * 0.74;
  const bodyH = H * 0.34;
  const legLen = H * 0.26;
  const legW = H * 0.1;
  const outlineW = Math.max(1.6, H * 0.018);
  const furMain = kind === 'dog' ? accent || '#D97706' : accent || '#F59E0B';
  const furLight = kind === 'dog' ? '#FDE68A' : '#FEF3C7';

  ctx.save();
  ctx.translate(0, (pose.jumpY + pose.sitOffset) * H);

  // Soft ground shadow (stays on y=0 relative to ground)
  ctx.save();
  ctx.translate(0, -(pose.jumpY + pose.sitOffset) * H);
  ctx.fillStyle = 'rgba(15, 23, 42, 0.24)';
  ctx.beginPath();
  ctx.ellipse(0, 0, bodyW * 0.55, H * 0.055, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Back legs
  for (const [lx, ang] of [
    [-bodyW * 0.3, pose.legBL],
    [bodyW * 0.26, pose.legFL],
  ] as Array<[number, number]>) {
    ctx.save();
    ctx.translate(lx, -legLen);
    ctx.rotate(ang);
    ctx.fillStyle = furMain;
    ctx.strokeStyle = '#1E293B';
    ctx.lineWidth = outlineW;
    ctx.beginPath();
    ctx.roundRect(-legW / 2, 0, legW, legLen, legW * 0.45);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  // Body + Tail
  ctx.save();
  ctx.translate(0, -legLen - bodyH * 0.35);
  ctx.rotate(pose.bodyTilt);

  // Wagging tail
  ctx.save();
  ctx.translate(-bodyW * 0.46, -bodyH * 0.1);
  ctx.rotate(-0.6 + pose.tailWag);
  ctx.strokeStyle = '#1E293B';
  ctx.lineWidth = outlineW;
  ctx.fillStyle = furMain;
  ctx.beginPath();
  if (kind === 'cat') {
    ctx.roundRect(-H * 0.05, -H * 0.38, H * 0.09, H * 0.4, H * 0.05);
  } else {
    ctx.roundRect(-H * 0.045, -H * 0.26, H * 0.09, H * 0.28, H * 0.05);
  }
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  // Torso
  ctx.fillStyle = furMain;
  ctx.strokeStyle = '#1E293B';
  ctx.lineWidth = outlineW;
  ctx.beginPath();
  ctx.ellipse(0, 0, bodyW * 0.5, bodyH * 0.52, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Belly patch
  ctx.fillStyle = furLight;
  ctx.beginPath();
  ctx.ellipse(bodyW * 0.04, bodyH * 0.12, bodyW * 0.34, bodyH * 0.32, 0, 0, Math.PI * 2);
  ctx.fill();

  // Collar
  ctx.fillStyle = '#EF4444';
  ctx.beginPath();
  ctx.roundRect(bodyW * 0.28, -bodyH * 0.38, H * 0.1, bodyH * 0.55, 5);
  ctx.fill();
  ctx.stroke();

  // Head
  const headR = H * 0.24;
  ctx.save();
  ctx.translate(bodyW * 0.42, -bodyH * 0.38);
  ctx.rotate(pose.headPitch + pose.headYawRoll);

  // Ears
  ctx.fillStyle = kind === 'dog' ? '#78350F' : furMain;
  if (kind === 'dog') {
    ctx.beginPath();
    ctx.ellipse(-headR * 0.68, -headR * 0.15, headR * 0.28, headR * 0.55, 0.32, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else {
    for (const ex of [-headR * 0.52, headR * 0.48]) {
      ctx.beginPath();
      ctx.moveTo(ex - headR * 0.28, -headR * 0.55);
      ctx.lineTo(ex, -headR * 1.25);
      ctx.lineTo(ex + headR * 0.32, -headR * 0.55);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
  }

  // Head Circle
  ctx.fillStyle = furMain;
  ctx.beginPath();
  ctx.arc(0, 0, headR, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Snout patch
  ctx.fillStyle = furLight;
  ctx.beginPath();
  ctx.ellipse(headR * 0.28, headR * 0.24, headR * 0.44, headR * 0.3, 0, 0, Math.PI * 2);
  ctx.fill();

  // Eyes
  const blink = options.blinkClosed;
  for (const ex of [-headR * 0.15, headR * 0.42]) {
    if (blink) {
      ctx.strokeStyle = '#1E293B';
      ctx.beginPath();
      ctx.moveTo(ex - headR * 0.12, -headR * 0.1);
      ctx.lineTo(ex + headR * 0.12, -headR * 0.1);
      ctx.stroke();
    } else {
      ctx.fillStyle = '#0F172A';
      ctx.beginPath();
      ctx.arc(ex, -headR * 0.1, headR * 0.13, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(ex + headR * 0.04, -headR * 0.14, headR * 0.045, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Cute Nose
  ctx.fillStyle = kind === 'dog' ? '#1E293B' : '#FB7185';
  ctx.beginPath();
  ctx.ellipse(headR * 0.42, headR * 0.14, headR * 0.13, headR * 0.09, 0, 0, Math.PI * 2);
  ctx.fill();

  // Mouth / Bark lip-sync
  if (options.lipOpen > 0.15) {
    ctx.fillStyle = '#991B1B';
    ctx.beginPath();
    ctx.ellipse(headR * 0.32, headR * 0.38, headR * 0.14, headR * (0.08 + options.lipOpen * 0.12), 0, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.strokeStyle = '#1E293B';
    ctx.beginPath();
    ctx.arc(headR * 0.3, headR * 0.3, headR * 0.12, 0.1, Math.PI - 0.1);
    ctx.stroke();
  }

  // Cat whiskers
  if (kind === 'cat') {
    ctx.strokeStyle = '#1E293B';
    ctx.lineWidth = Math.max(1, outlineW * 0.55);
    for (const dy of [-0.05, 0.1]) {
      ctx.beginPath();
      ctx.moveTo(-headR * 0.25, headR * (0.2 + dy));
      ctx.lineTo(-headR * 0.85, headR * (0.14 + dy * 1.4));
      ctx.moveTo(headR * 0.58, headR * (0.2 + dy));
      ctx.lineTo(headR * 1.05, headR * (0.14 + dy * 1.4));
      ctx.stroke();
    }
  }

  ctx.restore();
  ctx.restore();

  // Front legs
  for (const [lx, ang] of [
    [-bodyW * 0.18, pose.legBR],
    [bodyW * 0.36, pose.legFR],
  ] as Array<[number, number]>) {
    ctx.save();
    ctx.translate(lx, -legLen);
    ctx.rotate(ang);
    ctx.fillStyle = furMain;
    ctx.strokeStyle = '#1E293B';
    ctx.lineWidth = outlineW;
    ctx.beginPath();
    ctx.roundRect(-legW / 2, 0, legW, legLen, legW * 0.45);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  ctx.restore();
}

function drawHuman2D(
  ctx: CanvasRenderingContext2D,
  kind: Character2DKind,
  baseH: number,
  accent: string,
  options: DrawActor2DOptions
) {
  const tr = getCharacterTraits(kind, accent);
  const H = baseH * tr.heightMul;
  const pose = computeHumanPose(options.activity, options.poseTime);
  const outlineW = Math.max(1.5, H * 0.014);

  const hipHeight = H * 0.36;
  const torsoH = H * 0.31;
  const torsoW = H * 0.21;
  const headR = H * 0.165 * tr.headScale;
  const thighLen = hipHeight * 0.52;
  const shinLen = hipHeight * 0.48;
  const upperArmLen = torsoH * 0.48;
  const foreArmLen = torsoH * 0.46;

  // Ground Shadow (stays planted at ground y=0!)
  const jumpScale = Math.max(0.55, 1 + pose.hipY * 1.5);
  ctx.fillStyle = 'rgba(15, 23, 42, 0.24)';
  ctx.beginPath();
  ctx.ellipse(0, 0, torsoW * 0.85 * jumpScale, H * 0.042 * jumpScale, 0, 0, Math.PI * 2);
  ctx.fill();

  const hipY = -hipHeight + pose.hipY * H;

  // 1. Back Arm (Left arm when facing right)
  ctx.save();
  ctx.translate(0, hipY);
  ctx.rotate(pose.torsoLean);
  ctx.translate(-torsoW * 0.35, -torsoH * 0.86);
  drawLimbSegment(
    ctx,
    upperArmLen,
    foreArmLen,
    torsoW * 0.34,
    torsoW * 0.28,
    pose.leftShoulder,
    pose.leftElbow,
    tr.shirt,
    tr.skin,
    'hand',
    tr.skin,
    outlineW
  );
  ctx.restore();

  // 2. Back Leg (Left leg)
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
    kind === 'boy' || kind === 'kid' ? tr.skin : tr.pants,
    'shoe',
    tr.shoes,
    outlineW
  );
  ctx.restore();

  // 3. Flowing Superhero Cape behind torso
  if (kind === 'superhero') {
    ctx.save();
    ctx.translate(0, hipY);
    ctx.rotate(pose.torsoLean);
    const flutter = Math.sin(options.poseTime * 5) * torsoW * 0.14;
    ctx.fillStyle = '#FACC15';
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

  // 4. Front Leg (Right leg)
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
    kind === 'boy' || kind === 'kid' ? tr.skin : tr.pants,
    'shoe',
    tr.shoes,
    outlineW
  );
  ctx.restore();

  // 5. Torso & Outfit Details
  ctx.save();
  ctx.translate(0, hipY);
  ctx.rotate(pose.torsoLean);

  ctx.fillStyle = tr.shirt;
  ctx.strokeStyle = '#1E293B';
  ctx.lineWidth = outlineW;
  ctx.beginPath();
  ctx.roundRect(-torsoW * 0.5, -torsoH, torsoW, torsoH * 1.05, torsoW * 0.34);
  ctx.fill();
  ctx.stroke();

  // Princess / Girl dress skirt flare
  if (kind === 'princess' || kind === 'girl' || kind === 'villagerWoman') {
    ctx.fillStyle = tr.shirt;
    ctx.beginPath();
    ctx.moveTo(-torsoW * 0.46, -torsoH * 0.2);
    ctx.lineTo(-torsoW * 0.85, torsoH * (kind === 'princess' ? 0.88 : 0.45));
    ctx.lineTo(torsoW * 0.85, torsoH * (kind === 'princess' ? 0.88 : 0.45));
    ctx.lineTo(torsoW * 0.46, -torsoH * 0.2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  // Businessman Tie
  if (kind === 'businessman') {
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.moveTo(-torsoW * 0.16, -torsoH * 0.98);
    ctx.lineTo(torsoW * 0.24, -torsoH * 0.98);
    ctx.lineTo(torsoW * 0.05, -torsoH * 0.45);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#EF4444';
    ctx.beginPath();
    ctx.moveTo(0, -torsoH * 0.95);
    ctx.lineTo(torsoW * 0.1, -torsoH * 0.45);
    ctx.lineTo(0, -torsoH * 0.35);
    ctx.lineTo(-torsoW * 0.08, -torsoH * 0.45);
    ctx.closePath();
    ctx.fill();
  }

  // Doctor Stethoscope & Inner Scrubs
  if (kind === 'doctor') {
    ctx.fillStyle = tr.pants;
    ctx.fillRect(-torsoW * 0.18, -torsoH * 0.98, torsoW * 0.42, torsoH * 0.95);
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = Math.max(1.5, outlineW * 1.15);
    ctx.beginPath();
    ctx.arc(torsoW * 0.05, -torsoH * 0.72, torsoW * 0.26, 0, Math.PI);
    ctx.stroke();
  }

  // Police Belt & Badge
  if (kind === 'police') {
    ctx.fillStyle = '#0F172A';
    ctx.fillRect(-torsoW * 0.5, -torsoH * 0.18, torsoW, torsoH * 0.15);
    ctx.fillStyle = '#FACC15';
    ctx.fillRect(-torsoW * 0.08, -torsoH * 0.18, torsoW * 0.22, torsoH * 0.15);
    ctx.beginPath();
    ctx.arc(torsoW * 0.24, -torsoH * 0.68, torsoW * 0.11, 0, Math.PI * 2);
    ctx.fill();
  }

  // Superhero Chest Emblem
  if (kind === 'superhero') {
    ctx.fillStyle = '#FACC15';
    ctx.beginPath();
    ctx.arc(torsoW * 0.06, -torsoH * 0.62, torsoW * 0.22, 0, Math.PI * 2);
    ctx.fill();
  }

  // Neck + Head
  ctx.save();
  ctx.translate(0, -torsoH);
  ctx.rotate(pose.headTilt);

  // Neck
  ctx.fillStyle = tr.skin;
  ctx.fillRect(-headR * 0.18, -headR * 0.35, headR * 0.36, headR * 0.42);

  // Head
  ctx.translate(0, -headR * 1.04);
  ctx.fillStyle = tr.skin;
  ctx.strokeStyle = '#1E293B';
  ctx.lineWidth = outlineW;
  ctx.beginPath();
  ctx.arc(0, 0, headR, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Back ear
  ctx.fillStyle = tr.skin;
  ctx.beginPath();
  ctx.arc(-headR * 0.92, headR * 0.06, headR * 0.18, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  drawCartoonFace2D(
    ctx,
    headR,
    options.expression,
    options.blinkClosed,
    options.lipOpen,
    kind
  );
  drawHairAndHeadgear2D(ctx, headR, kind, tr.hair, tr.shirt, outlineW);
  ctx.restore();

  // 6. Front Arm (Right arm)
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
  ctx.restore();

  ctx.restore();
}

function drawProp2D(
  ctx: CanvasRenderingContext2D,
  kind: Prop2DKind,
  H: number,
  accent: string,
  activity: Animation2DState,
  t: number,
  bubbleText?: string
) {
  let dy = 0;
  let rot = 0;
  if (activity === 'Jump') {
    const air = Math.sin(((t * 2.2) % 1) * Math.PI);
    dy = -air * H * 0.25;
  } else if (activity === 'Dance') {
    dy = -Math.abs(Math.sin(t * 6)) * H * 0.08;
    rot = Math.sin(t * 6) * 0.08;
  } else if (activity === 'Walk' || activity === 'Run') {
    const freq = activity === 'Run' ? 10 : 6;
    dy = -Math.abs(Math.sin(t * freq)) * H * 0.04;
    rot = Math.sin(t * freq) * 0.03;
  }

  const outlineW = Math.max(1.5, H * 0.015);
  ctx.save();

  // Ground shadow
  ctx.fillStyle = 'rgba(15, 23, 42, 0.22)';
  ctx.beginPath();
  ctx.ellipse(0, 0, H * 0.42, H * 0.055, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.translate(0, dy);
  ctx.rotate(rot);
  ctx.strokeStyle = '#1E293B';
  ctx.lineWidth = outlineW;

  switch (kind) {
    case 'table': {
      const tw = H * 0.85;
      const th = H * 0.48;
      ctx.fillStyle = '#78350F';
      ctx.fillRect(-tw * 0.42, -th * 0.85, tw * 0.09, th * 0.85);
      ctx.fillRect(tw * 0.33, -th * 0.85, tw * 0.09, th * 0.85);
      ctx.strokeRect(-tw * 0.42, -th * 0.85, tw * 0.09, th * 0.85);
      ctx.strokeRect(tw * 0.33, -th * 0.85, tw * 0.09, th * 0.85);
      ctx.fillStyle = accent || '#B45309';
      ctx.beginPath();
      ctx.roundRect(-tw * 0.5, -th, tw, th * 0.18, 6);
      ctx.fill();
      ctx.stroke();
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
      break;
    }
    case 'car': {
      const cw = H * 1.15;
      const ch = H * 0.52;
      ctx.fillStyle = accent || '#EF4444';
      ctx.beginPath();
      ctx.roundRect(-cw * 0.48, -ch * 0.58, cw * 0.96, ch * 0.42, 12);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.roundRect(-cw * 0.28, -ch, cw * 0.54, ch * 0.48, 12);
      ctx.fill();
      ctx.stroke();
      // Windows
      ctx.fillStyle = '#BAE6FD';
      ctx.beginPath();
      ctx.roundRect(-cw * 0.22, -ch * 0.92, cw * 0.2, ch * 0.3, 5);
      ctx.roundRect(cw * 0.02, -ch * 0.92, cw * 0.2, ch * 0.3, 5);
      ctx.fill();
      ctx.stroke();
      // Wheels
      for (const wx of [-cw * 0.28, cw * 0.28]) {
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
      break;
    }
    case 'speechBubble': {
      const bw = H * 0.92;
      const bh = H * 0.48;
      ctx.fillStyle = accent || '#FFFFFF';
      ctx.beginPath();
      ctx.roundRect(-bw / 2, -H * 0.8, bw, bh, 14);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-bw * 0.12, -H * 0.32);
      ctx.lineTo(-bw * 0.24, -H * 0.12);
      ctx.lineTo(bw * 0.04, -H * 0.32);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#0F172A';
      ctx.font = `700 ${Math.max(10, Math.round(H * 0.13))}px "Plus Jakarta Sans", sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillText(bubbleText?.trim() || 'Hello!', 0, -H * 0.52);
      break;
    }
  }

  ctx.restore();
}

export function drawSpeechBubbleAboveActor(
  ctx: CanvasRenderingContext2D,
  cx: number,
  topY: number,
  text: string,
  stageW: number
) {
  const clean = text.trim();
  if (!clean) return;

  const fontSize = Math.max(11, Math.min(24, Math.round(stageW * 0.02)));
  ctx.save();
  ctx.font = `600 ${fontSize}px "Plus Jakarta Sans", sans-serif`;
  const maxBoxW = Math.min(stageW * 0.42, fontSize * 15);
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
  const padX = fontSize * 0.85;
  const padY = fontSize * 0.52;
  const widest = Math.max(
    fontSize * 3,
    ...clippedLines.map((l) => ctx.measureText(l).width)
  );
  const boxW = widest + padX * 2;
  const boxH = clippedLines.length * lineH + padY * 2;
  const bx = Math.max(8, Math.min(stageW - boxW - 8, cx - boxW / 2));
  const by = Math.max(8, topY - boxH - fontSize * 0.8);

  ctx.fillStyle = '#FFFFFF';
  ctx.strokeStyle = '#1E293B';
  ctx.lineWidth = Math.max(1.5, fontSize * 0.11);
  ctx.beginPath();
  ctx.roundRect(bx, by, boxW, boxH, 12);
  ctx.fill();
  ctx.stroke();

  // Tail pointing toward character head
  const tailX = Math.max(bx + 14, Math.min(bx + boxW - 14, cx));
  ctx.beginPath();
  ctx.moveTo(tailX - 7, by + boxH - 1);
  ctx.lineTo(tailX, by + boxH + fontSize * 0.55);
  ctx.lineTo(tailX + 8, by + boxH - 1);
  ctx.closePath();
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#0F172A';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  clippedLines.forEach((l, i) => {
    ctx.fillText(l, bx + boxW / 2, by + padY + (i + 0.5) * lineH);
  });
  ctx.restore();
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
  const unitH = Math.min(stageW * 0.48, stageH * 0.46) * Math.max(0.35, actor.scale || 1);

  ctx.save();
  ctx.translate(cx, cy);
  if (flipX) {
    ctx.scale(-1, 1);
  }

  let visualHeight = unitH;
  let visualWidth = unitH * 0.62;

  if (actor.actorType === 'character') {
    const kind = actor.kind as Character2DKind;
    if (kind === 'dog' || kind === 'cat') {
      const petH = unitH * 0.68;
      drawPet2D(ctx, kind, petH, actor.accentColor, options);
      visualHeight = petH * 0.85;
      visualWidth = petH * 0.92;
    } else {
      const tr = getCharacterTraits(kind, actor.accentColor);
      drawHuman2D(ctx, kind, unitH, actor.accentColor, options);
      visualHeight = unitH * tr.heightMul * 1.04;
      visualWidth = unitH * tr.heightMul * 0.58;
    }
  } else {
    const pKind = actor.kind as Prop2DKind;
    const propH = unitH * 0.72;
    drawProp2D(
      ctx,
      pKind,
      propH,
      actor.accentColor,
      options.activity,
      options.poseTime,
      actor.bubbleText || actor.dialogue
    );
    visualHeight = propH * 0.9;
    visualWidth =
      pKind === 'car' || pKind === 'schoolBoard' || pKind === 'table'
        ? propH * 1.05
        : propH * 0.78;
  }

  ctx.restore();

  // Unflipped speech bubble above head (for characters with dialogue)
  if (
    actor.actorType === 'character' &&
    options.showBubble &&
    options.dialogueText.trim().length > 0
  ) {
    drawSpeechBubbleAboveActor(
      ctx,
      cx,
      cy - visualHeight,
      options.dialogueText,
      stageW
    );
  }

  return {
    x: cx - visualWidth / 2,
    y: cy - visualHeight,
    w: visualWidth,
    h: visualHeight,
  };
}

export function getActor2DThumbnailDataUrl(
  actorType: 'character' | 'prop',
  kind: Character2DKind | Prop2DKind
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
    scale: actorType === 'character' && (kind === 'dog' || kind === 'cat') ? 1.35 : 1.15,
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
