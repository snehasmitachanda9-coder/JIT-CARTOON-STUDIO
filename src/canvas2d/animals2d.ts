import { Animation2DState, Character2DKind } from '../types/studio2d';

export type Animal2DKind =
  | 'lion'
  | 'tiger'
  | 'dog'
  | 'cat'
  | 'cow'
  | 'horse'
  | 'elephant'
  | 'monkey'
  | 'rabbit'
  | 'goat'
  | 'bear'
  | 'deer'
  | 'crocodile'
  | 'snake'
  | 'peacock'
  | 'duck'
  | 'parrot'
  | 'bird'
  | 'fish';

export const ANIMAL_KINDS_SET: ReadonlySet<Character2DKind> = new Set<Animal2DKind>([
  'lion',
  'tiger',
  'dog',
  'cat',
  'cow',
  'horse',
  'elephant',
  'monkey',
  'rabbit',
  'goat',
  'bear',
  'deer',
  'crocodile',
  'snake',
  'peacock',
  'duck',
  'parrot',
  'bird',
  'fish',
]);

export function isAnimalKind(kind: Character2DKind): kind is Animal2DKind {
  return ANIMAL_KINDS_SET.has(kind);
}

export interface AnimalDrawOptions {
  activity: Animation2DState;
  poseTime: number;
  blinkClosed: boolean;
  lipOpen: number;
  customAccent?: string;
}

export interface AnimalGaitPose {
  jumpY: number;
  lungeX: number;
  wholeBodyRot: number;
  bodyTilt: number;
  headPitch: number;
  headYawRoll: number;
  legFL: number;
  legFR: number;
  legBL: number;
  legBR: number;
  tailWag: number;
  wingFlap: number;
  sitOffset: number;
  roarOpen: number;
  clawSlash: number;
}

// ------------------------------------------------------------------
// 2.5D PIXAR-STYLE SHADING HELPERS (guarded for headless test mocks)
// ------------------------------------------------------------------
function parseHexRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '').trim();
  if (/^[0-9A-Fa-f]{6}$/.test(clean)) {
    return [
      parseInt(clean.slice(0, 2), 16),
      parseInt(clean.slice(2, 4), 16),
      parseInt(clean.slice(4, 6), 16),
    ];
  }
  if (/^[0-9A-Fa-f]{3}$/.test(clean)) {
    return [
      parseInt(clean[0] + clean[0], 16),
      parseInt(clean[1] + clean[1], 16),
      parseInt(clean[2] + clean[2], 16),
    ];
  }
  return [180, 180, 180];
}

function shadeHexColor(hex: string, amount: number): string {
  const [r, g, b] = parseHexRgb(hex);
  const clamp = (n: number) => Math.max(0, Math.min(255, Math.round(n)));
  if (amount >= 0) {
    return `rgb(${clamp(r + (255 - r) * amount)}, ${clamp(g + (255 - g) * amount)}, ${clamp(b + (255 - b) * amount)})`;
  }
  const f = 1 + amount;
  return `rgb(${clamp(r * f)}, ${clamp(g * f)}, ${clamp(b * f)})`;
}

function makeSphereGrad(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  baseHex: string,
  highlightAmt = 0.28,
  shadowAmt = -0.26
): string | CanvasGradient {
  if (typeof ctx.createRadialGradient !== 'function' || r <= 0.5) {
    return baseHex;
  }
  try {
    const grad = ctx.createRadialGradient(
      cx - r * 0.32,
      cy - r * 0.32,
      r * 0.08,
      cx,
      cy,
      r * 1.04
    );
    grad.addColorStop(0, shadeHexColor(baseHex, highlightAmt));
    grad.addColorStop(0.54, baseHex);
    grad.addColorStop(1, shadeHexColor(baseHex, shadowAmt));
    return grad;
  } catch {
    return baseHex;
  }
}

function makeCylinderGrad(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  baseHex: string,
  highlightAmt = 0.24,
  shadowAmt = -0.24
): string | CanvasGradient {
  if (typeof ctx.createLinearGradient !== 'function') {
    return baseHex;
  }
  try {
    const grad = ctx.createLinearGradient(x1, y1, x2, y2);
    grad.addColorStop(0, shadeHexColor(baseHex, highlightAmt));
    grad.addColorStop(0.48, baseHex);
    grad.addColorStop(1, shadeHexColor(baseHex, shadowAmt));
    return grad;
  } catch {
    return baseHex;
  }
}

export function computeAnimalGait(
  activity: Animation2DState,
  t: number
): AnimalGaitPose {
  const base: AnimalGaitPose = {
    jumpY: 0,
    lungeX: 0,
    wholeBodyRot: 0,
    bodyTilt: Math.sin(t * 2.3) * 0.02,
    headPitch: Math.sin(t * 2.0) * 0.04,
    headYawRoll: Math.sin(t * 1.4) * 0.05,
    legFL: 0,
    legFR: 0,
    legBL: 0,
    legBR: 0,
    tailWag: Math.sin(t * 6.0) * 0.32,
    wingFlap: Math.sin(t * 7.5) * 0.24,
    sitOffset: 0,
    roarOpen: 0,
    clawSlash: 0,
  };

  switch (activity) {
    case 'Walk': {
      const p = t * 6.2;
      base.jumpY = -Math.abs(Math.sin(p)) * 0.045;
      base.legFL = Math.sin(p) * 0.56;
      base.legFR = -Math.sin(p) * 0.56;
      base.legBL = -Math.sin(p) * 0.56;
      base.legBR = Math.sin(p) * 0.56;
      base.tailWag = Math.sin(t * 8.5) * 0.45;
      base.wingFlap = Math.sin(t * 9.0) * 0.35;
      break;
    }
    case 'Run':
    case 'Exercise': {
      const p = t * 10.6;
      base.jumpY = -Math.abs(Math.sin(p)) * 0.12;
      base.bodyTilt = Math.cos(p) * 0.16;
      base.legFL = Math.sin(p) * 0.88;
      base.legFR = Math.sin(p + 0.4) * 0.88;
      base.legBL = -Math.sin(p) * 0.88;
      base.legBR = -Math.sin(p + 0.4) * 0.88;
      base.tailWag = Math.sin(t * 13) * 0.55;
      base.wingFlap = Math.sin(t * 14) * 0.55;
      break;
    }
    case 'Fly': {
      base.jumpY = -0.3 + Math.sin(t * 4.2) * 0.08;
      base.wingFlap = Math.sin(t * 14.5) * 0.92;
      base.tailWag = Math.sin(t * 6.5) * 0.22;
      break;
    }
    case 'Sit': {
      base.sitOffset = 0.095;
      base.bodyTilt = -0.24;
      base.legBL = -0.82;
      base.legBR = -0.82;
      break;
    }
    case 'Sleep': {
      base.sitOffset = 0.19;
      base.bodyTilt = 0.14;
      base.headPitch = 0.34;
      base.tailWag = 0.06;
      break;
    }
    case 'Fall Down': {
      base.wholeBodyRot = Math.PI * 0.46;
      base.sitOffset = 0.14;
      base.bodyTilt = 0.16;
      base.headPitch = 0.24;
      base.legFL = -0.35;
      base.legFR = 0.25;
      base.legBL = -0.42;
      base.legBR = 0.2;
      base.tailWag = 0.04;
      break;
    }
    case 'Eat':
    case 'Drink': {
      base.headPitch = 0.48 + Math.sin(t * 6.2) * 0.14;
      base.roarOpen = 0.35 + Math.abs(Math.sin(t * 6.2)) * 0.35;
      break;
    }
    case 'Scared / Shiver': {
      base.headYawRoll = Math.sin(t * 30) * 0.09;
      base.bodyTilt = Math.sin(t * 28) * 0.045;
      base.jumpY = -Math.abs(Math.sin(t * 18)) * 0.025;
      break;
    }
    case 'Jump': {
      const air = Math.sin(((t * 2.2) % 1) * Math.PI);
      base.jumpY = -air * 0.3;
      base.bodyTilt = -0.16 * air;
      base.legFL = -0.52 * air;
      base.legFR = -0.46 * air;
      base.legBL = 0.46 * air;
      base.legBR = 0.52 * air;
      base.wingFlap = Math.sin(t * 13) * 0.72;
      break;
    }
    case 'Dance': {
      const p = t * 7.2;
      base.jumpY = -Math.abs(Math.sin(p)) * 0.09;
      base.bodyTilt = Math.sin(p * 0.5) * 0.16;
      base.headYawRoll = Math.cos(p * 0.5) * 0.2;
      base.legFL = Math.sin(p) * 0.48;
      base.legFR = -Math.sin(p) * 0.48;
      base.tailWag = Math.sin(t * 12) * 0.68;
      base.wingFlap = Math.sin(p) * 0.62;
      break;
    }
    case 'Fight / Punch': {
      const pounce = Math.max(0, Math.sin(t * 15.7));
      const swipeAlt = Math.max(0, -Math.sin(t * 15.7));
      base.lungeX = pounce * 0.16 - 0.03;
      base.jumpY = -pounce * 0.14;
      base.bodyTilt = -0.24 + pounce * 0.34;
      base.legFR = -1.25 - pounce * 0.45;
      base.legFL = -0.35 - swipeAlt * 1.15;
      base.legBL = 0.35;
      base.legBR = 0.28;
      base.headPitch = -0.22 + pounce * 0.12;
      base.roarOpen = 0;
      base.clawSlash = Math.max(pounce, swipeAlt * 0.85);
      base.tailWag = Math.sin(t * 18) * 0.72;
      break;
    }
    case 'Push': {
      const shove = (Math.sin(t * 6.5) + 1) * 0.5;
      base.lungeX = shove * 0.14;
      base.bodyTilt = 0.18 + shove * 0.12;
      base.legFL = -0.58 - shove * 0.35;
      base.legFR = -0.36 - shove * 0.3;
      base.headPitch = 0.12;
      base.tailWag = Math.sin(t * 10) * 0.45;
      break;
    }
    case 'Talk (Lip-Sync)':
    case 'Wave':
    case 'Point':
    case 'Clap':
    case 'Hug': {
      base.headPitch = Math.sin(t * 5) * 0.09;
      base.legFR =
        activity === 'Wave' || activity === 'Hug'
          ? -0.95 + Math.sin(t * 9) * 0.28
          : 0;
      base.tailWag = Math.sin(t * 11) * 0.55;
      base.wingFlap =
        activity === 'Wave' ? Math.sin(t * 11) * 0.55 : Math.sin(t * 6) * 0.28;
      base.roarOpen = 0;
      break;
    }
    case 'Swim': {
      const sp = t * 6.6;
      base.jumpY = 0.05 + Math.sin(sp) * 0.045;
      base.legFL = Math.sin(sp) * 0.72;
      base.legFR = -Math.sin(sp) * 0.72;
      base.legBL = -Math.sin(sp) * 0.68;
      base.legBR = Math.sin(sp) * 0.68;
      base.tailWag = Math.sin(sp * 1.4) * 0.65;
      break;
    }
    case 'Cry': {
      base.headPitch = 0.28 + Math.sin(t * 8) * 0.06;
      base.tailWag = 0.05;
      break;
    }
    case 'Laugh': {
      const lp = Math.abs(Math.sin(t * 9));
      base.jumpY = -lp * 0.075;
      base.headPitch = -0.18 - lp * 0.09;
      base.tailWag = Math.sin(t * 14) * 0.68;
      base.roarOpen = 0;
      break;
    }
    case 'Stop / Hand-Raise': {
      base.headPitch = -0.14;
      base.legFR = -1.15 + Math.sin(t * 5) * 0.08;
      base.tailWag = Math.sin(t * 5) * 0.2;
      break;
    }
    default:
      break;
  }

  return base;
}

function drawEyePair(
  ctx: CanvasRenderingContext2D,
  eyePositions: Array<[number, number]>,
  r: number,
  blinkClosed: boolean,
  irisColor = '#3B2314',
  angry = false
) {
  for (const [ex, ey] of eyePositions) {
    if (blinkClosed) {
      ctx.strokeStyle = '#0F172A';
      ctx.lineWidth = Math.max(1.5, r * 0.28);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(ex - r * 1.1, ey);
      ctx.quadraticCurveTo(ex, ey + r * 0.35, ex + r * 1.1, ey);
      ctx.stroke();
    } else {
      // Shaded glossy sclera
      ctx.fillStyle = makeSphereGrad(ctx, ex, ey, r * 1.25, '#FFFFFF', 0.1, -0.14);
      ctx.beginPath();
      ctx.ellipse(ex, ey, r * 1.18, r * 1.25, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.45)';
      ctx.lineWidth = Math.max(0.9, r * 0.14);
      ctx.stroke();

      // Multi-stop iris depth
      const irisX = ex + r * 0.16;
      ctx.fillStyle = makeSphereGrad(ctx, irisX, ey, r * 0.78, irisColor, 0.24, -0.35);
      ctx.beginPath();
      ctx.arc(irisX, ey, r * 0.78, 0, Math.PI * 2);
      ctx.fill();

      // Deep dark pupil
      ctx.fillStyle = '#090D16';
      ctx.beginPath();
      ctx.arc(irisX + r * 0.04, ey, r * 0.44, 0, Math.PI * 2);
      ctx.fill();

      // Dual Pixar specular catchlights
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(irisX + r * 0.24, ey - r * 0.3, r * 0.28, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(irisX - r * 0.22, ey + r * 0.26, r * 0.12, 0, Math.PI * 2);
      ctx.fill();

      if (angry) {
        ctx.strokeStyle = '#0F172A';
        ctx.lineWidth = Math.max(1.6, r * 0.34);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(ex - r * 1.2, ey - r * 1.2);
        ctx.lineTo(ex + r * 1.1, ey - r * 0.7);
        ctx.stroke();
      }
    }
  }
}

function drawLegPill(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  ang: number,
  w: number,
  len: number,
  fill: string,
  outlineW: number,
  hoofColor?: string
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(ang);
  ctx.fillStyle = makeCylinderGrad(ctx, -w * 0.5, 0, w * 0.5, 0, fill, 0.24, -0.26);
  ctx.strokeStyle = '#1E293B';
  ctx.lineWidth = outlineW;
  ctx.beginPath();
  ctx.roundRect(-w / 2, 0, w, len, w * 0.45);
  ctx.fill();
  ctx.stroke();

  // Subtle limb joint highlight
  ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
  ctx.beginPath();
  ctx.ellipse(-w * 0.16, len * 0.42, w * 0.16, len * 0.28, 0, 0, Math.PI * 2);
  ctx.fill();

  if (hoofColor) {
    ctx.fillStyle = makeCylinderGrad(
      ctx,
      -w * 0.52,
      len * 0.78,
      w * 0.52,
      len * 0.78,
      hoofColor,
      0.22,
      -0.3
    );
    ctx.beginPath();
    ctx.roundRect(-w * 0.52, len * 0.78, w * 1.04, len * 0.24, w * 0.25);
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}

export function drawDetailedAnimal2D(
  ctx: CanvasRenderingContext2D,
  kind: Animal2DKind,
  H: number,
  accent: string,
  options: AnimalDrawOptions
): { w: number; h: number } {
  const t = options.poseTime;
  const pose = computeAnimalGait(options.activity, t);
  const outlineW = Math.max(1.5, H * 0.02);
  const mouthOpen =
    options.activity === 'Eat' || options.activity === 'Drink'
      ? Math.max(options.lipOpen, pose.roarOpen * 0.75)
      : options.lipOpen;
  const isFierce = options.activity === 'Fight / Punch';

  // ------------------------------------------------------------------
  // 1. BIRDS & WINGED SPECIES (bird, parrot, duck, peacock)
  // ------------------------------------------------------------------
  if (kind === 'bird' || kind === 'parrot' || kind === 'duck' || kind === 'peacock') {
    const bodyR = H * 0.25;
    ctx.save();
    ctx.fillStyle = 'rgba(15, 23, 42, 0.22)';
    ctx.beginPath();
    ctx.ellipse(0, 0, bodyR * 1.25, H * 0.045, 0, 0, Math.PI * 2);
    ctx.fill();

    if (kind === 'duck' && options.activity === 'Swim') {
      ctx.strokeStyle = 'rgba(186, 230, 253, 0.8)';
      ctx.lineWidth = outlineW * 0.9;
      ctx.beginPath();
      ctx.ellipse(0, -H * 0.06, bodyR * 1.65, H * 0.075, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    const baseLift =
      kind === 'peacock' ? -H * 0.36 : kind === 'duck' ? -H * 0.28 : -H * 0.34;
    ctx.translate(pose.lungeX * H, baseLift + (pose.jumpY + pose.sitOffset * 0.6) * H);
    ctx.rotate(pose.bodyTilt * 0.6 + pose.wholeBodyRot * 0.9);
    ctx.strokeStyle = '#0F172A';
    ctx.lineWidth = outlineW;

    if (kind === 'peacock') {
      // Iridescent 2.5D tail fan with eyespots
      const fanSpread =
        options.activity === 'Dance' ||
        options.activity === 'Wave' ||
        options.activity === 'Fly' ||
        options.activity === 'Laugh'
          ? 1.15 + Math.sin(t * 6) * 0.08
          : 0.72;
      const featherCount = 9;
      for (let i = 0; i < featherCount; i++) {
        const frac = i / (featherCount - 1) - 0.5;
        const angle = -0.95 + frac * 1.65 * fanSpread;
        ctx.save();
        ctx.translate(-bodyR * 0.38, bodyR * 0.05);
        ctx.rotate(angle);
        ctx.fillStyle = makeCylinderGrad(
          ctx,
          -bodyR * 2.3,
          -bodyR * 0.25,
          -bodyR * 0.1,
          bodyR * 0.25,
          '#059669',
          0.26,
          -0.3
        );
        ctx.beginPath();
        ctx.ellipse(-bodyR * 1.15, 0, bodyR * 1.25, bodyR * 0.28, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        // Peacock eyespot with golden sheen
        ctx.fillStyle = makeSphereGrad(ctx, -bodyR * 1.9, 0, bodyR * 0.24, '#FACC15', 0.3, -0.2);
        ctx.beginPath();
        ctx.ellipse(-bodyR * 1.9, 0, bodyR * 0.24, bodyR * 0.18, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = makeSphereGrad(ctx, -bodyR * 1.94, 0, bodyR * 0.14, '#1D4ED8', 0.35, -0.3);
        ctx.beginPath();
        ctx.ellipse(-bodyR * 1.94, 0, bodyR * 0.14, bodyR * 0.11, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      // Legs
      ctx.strokeStyle = '#92400E';
      ctx.lineWidth = outlineW * 1.25;
      for (const lx of [-bodyR * 0.18, bodyR * 0.2]) {
        ctx.beginPath();
        ctx.moveTo(lx, bodyR * 0.62);
        ctx.lineTo(lx, bodyR * 1.45);
        ctx.stroke();
      }
      ctx.strokeStyle = '#0F172A';
      ctx.lineWidth = outlineW;
      // Royal-blue chest + neck with 2.5D radial shading
      const pBlue = accent || '#0284C7';
      ctx.fillStyle = makeSphereGrad(ctx, 0, 0, bodyR * 0.96, pBlue, 0.28, -0.28);
      ctx.beginPath();
      ctx.ellipse(0, 0, bodyR * 0.96, bodyR * 0.72, -0.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = makeCylinderGrad(
        ctx,
        bodyR * 0.35,
        -bodyR * 0.55,
        bodyR * 0.85,
        -bodyR * 0.55,
        pBlue,
        0.24,
        -0.25
      );
      ctx.beginPath();
      ctx.ellipse(bodyR * 0.58, -bodyR * 0.55, bodyR * 0.26, bodyR * 0.62, 0.18, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Wing
      ctx.save();
      ctx.translate(-bodyR * 0.1, -bodyR * 0.08);
      ctx.rotate(-0.2 + pose.wingFlap * 0.4);
      ctx.fillStyle = makeSphereGrad(ctx, 0, 0, bodyR * 0.58, '#0F766E', 0.26, -0.28);
      ctx.beginPath();
      ctx.ellipse(0, 0, bodyR * 0.58, bodyR * 0.34, -0.25, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
      // Head + crown crest
      const hx = bodyR * 0.72;
      const hy = -bodyR * 1.08;
      ctx.fillStyle = makeSphereGrad(ctx, hx, hy, bodyR * 0.42, pBlue, 0.3, -0.28);
      ctx.beginPath();
      ctx.arc(hx, hy, bodyR * 0.42, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      for (const cAng of [-0.35, 0, 0.35]) {
        ctx.beginPath();
        ctx.moveTo(hx - bodyR * 0.05, hy - bodyR * 0.36);
        ctx.lineTo(hx + Math.sin(cAng) * bodyR * 0.36, hy - bodyR * 0.85);
        ctx.stroke();
        ctx.fillStyle = makeSphereGrad(
          ctx,
          hx + Math.sin(cAng) * bodyR * 0.36,
          hy - bodyR * 0.85,
          bodyR * 0.11,
          '#14B8A6',
          0.35,
          -0.25
        );
        ctx.beginPath();
        ctx.arc(hx + Math.sin(cAng) * bodyR * 0.36, hy - bodyR * 0.85, bodyR * 0.1, 0, Math.PI * 2);
        ctx.fill();
      }
      // Beak
      ctx.fillStyle = makeCylinderGrad(ctx, hx + bodyR * 0.34, hy - bodyR * 0.08, hx + bodyR * 0.34, hy + bodyR * 0.18, '#FACC15', 0.28, -0.2);
      ctx.beginPath();
      ctx.moveTo(hx + bodyR * 0.34, hy - bodyR * 0.08);
      ctx.lineTo(hx + bodyR * 0.78, hy + bodyR * 0.04);
      ctx.lineTo(hx + bodyR * 0.34, hy + bodyR * 0.18);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      drawEyePair(ctx, [[hx + bodyR * 0.15, hy - bodyR * 0.08]], bodyR * 0.12, options.blinkClosed, '#1E3A8A');
      ctx.restore();
      return { w: H * 1.45, h: H * 1.1 };
    }

    if (kind === 'duck') {
      const duckWhite = accent || '#FFFFFF';
      // Orange webbed feet
      ctx.fillStyle = makeCylinderGrad(ctx, -bodyR * 0.1, bodyR * 0.55, bodyR * 0.1, bodyR * 1.1, '#F97316', 0.25, -0.25);
      for (const [fx, ang] of [
        [-bodyR * 0.25, pose.legBL],
        [bodyR * 0.25, pose.legFL],
      ] as Array<[number, number]>) {
        ctx.save();
        ctx.translate(fx, bodyR * 0.55);
        ctx.rotate(ang * 0.65);
        ctx.beginPath();
        ctx.roundRect(-bodyR * 0.08, 0, bodyR * 0.16, bodyR * 0.55, bodyR * 0.06);
        ctx.fill();
        ctx.stroke();
        ctx.beginPath();
        ctx.ellipse(bodyR * 0.14, bodyR * 0.54, bodyR * 0.26, bodyR * 0.1, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
      // Plump 2.5D rounded boat body
      ctx.fillStyle = makeSphereGrad(ctx, 0, 0, bodyR * 1.24, duckWhite, 0.15, -0.22);
      ctx.beginPath();
      ctx.ellipse(0, 0, bodyR * 1.24, bodyR * 0.78, -0.05, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Wing with blue stripe
      ctx.save();
      ctx.translate(-bodyR * 0.1, -bodyR * 0.04);
      ctx.rotate(-0.15 + pose.wingFlap * 0.5);
      ctx.fillStyle = makeSphereGrad(ctx, 0, 0, bodyR * 0.72, '#F1F5F9', 0.12, -0.22);
      ctx.beginPath();
      ctx.ellipse(0, 0, bodyR * 0.72, bodyR * 0.38, -0.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#0284C7';
      ctx.beginPath();
      ctx.ellipse(-bodyR * 0.2, bodyR * 0.05, bodyR * 0.35, bodyR * 0.1, -0.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      // Head
      const hx = bodyR * 0.85;
      const hy = -bodyR * 0.68;
      ctx.fillStyle = makeSphereGrad(ctx, hx, hy, bodyR * 0.52, duckWhite, 0.14, -0.22);
      ctx.beginPath();
      ctx.arc(hx, hy, bodyR * 0.52, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Broad flat orange duck bill
      ctx.fillStyle = makeSphereGrad(ctx, hx + bodyR * 0.64, hy + bodyR * 0.05, bodyR * 0.44, '#F97316', 0.28, -0.22);
      ctx.beginPath();
      ctx.ellipse(hx + bodyR * 0.64, hy + bodyR * 0.05, bodyR * 0.44, bodyR * 0.16, 0.05, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      if (mouthOpen > 0.15) {
        ctx.fillStyle = '#EA580C';
        ctx.beginPath();
        ctx.ellipse(hx + bodyR * 0.58, hy + bodyR * 0.22, bodyR * 0.34, bodyR * 0.11, 0.15, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      drawEyePair(ctx, [[hx + bodyR * 0.16, hy - bodyR * 0.12]], bodyR * 0.13, options.blinkClosed, '#0F172A');
      ctx.restore();
      return { w: H * 1.12, h: H * 0.86 };
    }

    if (kind === 'parrot') {
      const featherRed = accent || '#EF4444';
      // Long blue tail plume
      ctx.save();
      ctx.translate(-bodyR * 0.52, bodyR * 0.35);
      ctx.rotate(0.45 + pose.tailWag * 0.2);
      ctx.fillStyle = makeCylinderGrad(ctx, -bodyR * 1.3, 0, 0, 0, '#2563EB', 0.26, -0.28);
      ctx.beginPath();
      ctx.ellipse(-bodyR * 0.62, 0, bodyR * 0.78, bodyR * 0.22, -0.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
      // Legs
      ctx.strokeStyle = '#64748B';
      ctx.lineWidth = outlineW * 1.2;
      for (const lx of [-bodyR * 0.16, bodyR * 0.18]) {
        ctx.beginPath();
        ctx.moveTo(lx, bodyR * 0.65);
        ctx.lineTo(lx, bodyR * 1.25);
        ctx.stroke();
      }
      ctx.strokeStyle = '#0F172A';
      ctx.lineWidth = outlineW;
      // Scarlet torso
      ctx.fillStyle = makeSphereGrad(ctx, 0, 0, bodyR * 0.92, featherRed, 0.28, -0.28);
      ctx.beginPath();
      ctx.ellipse(0, 0, bodyR * 0.92, bodyR * 0.88, -0.25, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Tropical layered green + gold wing
      ctx.save();
      ctx.translate(-bodyR * 0.12, -bodyR * 0.08);
      ctx.rotate(-0.35 + pose.wingFlap);
      ctx.fillStyle = makeSphereGrad(ctx, -bodyR * 0.15, -bodyR * 0.28, bodyR * 0.78, '#22C55E', 0.26, -0.28);
      ctx.beginPath();
      ctx.ellipse(-bodyR * 0.15, -bodyR * 0.28, bodyR * 0.48, bodyR * 0.78, -0.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = makeSphereGrad(ctx, -bodyR * 0.1, -bodyR * 0.45, bodyR * 0.36, '#FACC15', 0.3, -0.2);
      ctx.beginPath();
      ctx.ellipse(-bodyR * 0.1, -bodyR * 0.45, bodyR * 0.3, bodyR * 0.36, -0.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      // Head + white cheek patch
      const hx = bodyR * 0.62;
      const hy = -bodyR * 0.56;
      ctx.fillStyle = makeSphereGrad(ctx, hx, hy, bodyR * 0.56, featherRed, 0.3, -0.26);
      ctx.beginPath();
      ctx.arc(hx, hy, bodyR * 0.56, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = makeSphereGrad(ctx, hx + bodyR * 0.12, hy - bodyR * 0.04, bodyR * 0.28, '#FFFFFF', 0.1, -0.15);
      ctx.beginPath();
      ctx.ellipse(hx + bodyR * 0.12, hy - bodyR * 0.04, bodyR * 0.28, bodyR * 0.22, 0, 0, Math.PI * 2);
      ctx.fill();
      // Hooked parrot beak
      ctx.fillStyle = makeSphereGrad(ctx, hx + bodyR * 0.65, hy, bodyR * 0.35, '#FEF3C7', 0.2, -0.24);
      ctx.beginPath();
      ctx.moveTo(hx + bodyR * 0.44, hy - bodyR * 0.18);
      ctx.quadraticCurveTo(hx + bodyR * 0.98, hy - bodyR * 0.12, hx + bodyR * 0.84, hy + bodyR * 0.32);
      ctx.quadraticCurveTo(hx + bodyR * 0.66, hy + bodyR * 0.1, hx + bodyR * 0.4, hy + bodyR * 0.15);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      drawEyePair(ctx, [[hx + bodyR * 0.14, hy - bodyR * 0.08]], bodyR * 0.13, options.blinkClosed, '#0F172A');
      ctx.restore();
      return { w: H * 0.98, h: H * 0.9 };
    }

    // Classic songbird / crow
    const birdColor = accent || '#1E293B';
    ctx.strokeStyle = '#0F172A';
    for (const lx of [-bodyR * 0.22, bodyR * 0.22]) {
      ctx.beginPath();
      ctx.moveTo(lx, bodyR * 0.65);
      ctx.lineTo(lx, bodyR * 1.25);
      ctx.stroke();
    }
    ctx.fillStyle = makeSphereGrad(ctx, 0, 0, bodyR * 1.08, birdColor, 0.28, -0.3);
    ctx.beginPath();
    ctx.ellipse(0, 0, bodyR * 1.08, bodyR * 0.85, -0.15, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.save();
    ctx.translate(-bodyR * 0.15, -bodyR * 0.1);
    ctx.rotate(-0.4 + pose.wingFlap);
    ctx.fillStyle = makeSphereGrad(ctx, -bodyR * 0.2, -bodyR * 0.35, bodyR * 0.72, '#334155', 0.24, -0.3);
    ctx.beginPath();
    ctx.ellipse(-bodyR * 0.2, -bodyR * 0.35, bodyR * 0.45, bodyR * 0.72, -0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
    ctx.fillStyle = makeSphereGrad(ctx, bodyR * 0.78, -bodyR * 0.45, bodyR * 0.56, birdColor, 0.3, -0.28);
    ctx.beginPath();
    ctx.arc(bodyR * 0.78, -bodyR * 0.45, bodyR * 0.56, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = makeCylinderGrad(ctx, bodyR * 1.22, -bodyR * 0.52, bodyR * 1.22, -bodyR * 0.22, '#FACC15', 0.3, -0.2);
    ctx.beginPath();
    ctx.moveTo(bodyR * 1.22, -bodyR * 0.52);
    ctx.lineTo(bodyR * 1.78, -bodyR * 0.36);
    ctx.lineTo(bodyR * 1.22, -bodyR * 0.22);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    drawEyePair(ctx, [[bodyR * 0.92, -bodyR * 0.54]], bodyR * 0.14, options.blinkClosed);
    ctx.restore();
    return { w: H * 0.95, h: H * 0.85 };
  }

  // ------------------------------------------------------------------
  // 2. FISH (2.5D shaded glossy fins & rising bubbles)
  // ------------------------------------------------------------------
  if (kind === 'fish') {
    const fColor = accent || '#F97316';
    const bodyW = H * 0.92;
    const bodyH = H * 0.5;
    ctx.save();
    ctx.fillStyle = 'rgba(15, 23, 42, 0.16)';
    ctx.beginPath();
    ctx.ellipse(0, 0, bodyW * 0.45, H * 0.04, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.translate(0, -H * 0.38 + Math.sin(t * 3.4) * H * 0.04 + pose.jumpY * H);
    ctx.rotate(Math.sin(t * 3.2) * 0.06 + pose.bodyTilt * 0.4);
    ctx.strokeStyle = '#0F172A';
    ctx.lineWidth = outlineW;

    // Forked swaying tail fin
    ctx.save();
    ctx.translate(-bodyW * 0.42, 0);
    ctx.rotate(Math.sin(t * 9) * 0.26);
    ctx.fillStyle = makeCylinderGrad(ctx, -bodyW * 0.28, 0, 0, 0, '#FACC15', 0.3, -0.25);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(-bodyW * 0.28, -bodyH * 0.55);
    ctx.lineTo(-bodyW * 0.16, 0);
    ctx.lineTo(-bodyW * 0.28, bodyH * 0.55);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // Dorsal fin
    ctx.fillStyle = makeCylinderGrad(ctx, 0, -bodyH * 0.95, 0, -bodyH * 0.42, '#FB923C', 0.28, -0.22);
    ctx.beginPath();
    ctx.moveTo(-bodyW * 0.18, -bodyH * 0.42);
    ctx.quadraticCurveTo(0, -bodyH * 0.95, bodyW * 0.18, -bodyH * 0.42);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Streamlined 2.5D spherical fish body
    ctx.fillStyle = makeSphereGrad(ctx, 0, 0, bodyW * 0.48, fColor, 0.32, -0.28);
    ctx.beginPath();
    ctx.ellipse(0, 0, bodyW * 0.48, bodyH * 0.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Clown/tropical white belly stripe
    ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.beginPath();
    ctx.ellipse(bodyW * 0.02, 0, bodyW * 0.09, bodyH * 0.47, 0, 0, Math.PI * 2);
    ctx.fill();

    // Dorsal specular highlight
    ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
    ctx.beginPath();
    ctx.ellipse(-bodyW * 0.06, -bodyH * 0.28, bodyW * 0.24, bodyH * 0.09, -0.08, 0, Math.PI * 2);
    ctx.fill();

    // Pectoral side fin
    ctx.save();
    ctx.translate(bodyW * 0.06, bodyH * 0.12);
    ctx.rotate(Math.sin(t * 7) * 0.35);
    ctx.fillStyle = makeSphereGrad(ctx, -bodyW * 0.06, bodyH * 0.12, bodyH * 0.18, '#FACC15', 0.28, -0.2);
    ctx.beginPath();
    ctx.ellipse(-bodyW * 0.06, bodyH * 0.12, bodyW * 0.14, bodyH * 0.16, -0.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    drawEyePair(ctx, [[bodyW * 0.28, -bodyH * 0.12]], H * 0.052, options.blinkClosed, '#0F172A');
    ctx.fillStyle = '#FB7185';
    ctx.beginPath();
    ctx.ellipse(
      bodyW * 0.46,
      bodyH * 0.1,
      H * 0.036,
      H * (0.028 + mouthOpen * 0.035),
      0,
      0,
      Math.PI * 2
    );
    ctx.fill();

    const bubY = -H * 0.25 - ((t * 40) % 28);
    ctx.strokeStyle = 'rgba(186, 230, 253, 0.9)';
    ctx.fillStyle = 'rgba(224, 242, 254, 0.45)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(bodyW * 0.56, bubY, H * 0.035, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.restore();
    return { w: H * 1.1, h: H * 0.72 };
  }

  // ------------------------------------------------------------------
  // 3. SNAKE (2.5D shaded undulating coils & glossy viper head)
  // ------------------------------------------------------------------
  if (kind === 'snake') {
    const sGreen = accent || '#16A34A';
    const slitherSpeed =
      options.activity === 'Run' ? 11 : options.activity === 'Walk' ? 6.5 : 3;
    const slitherAmp =
      options.activity === 'Walk' || options.activity === 'Run' || options.activity === 'Dance'
        ? H * 0.07
        : H * 0.025;
    ctx.save();
    ctx.fillStyle = 'rgba(15, 23, 42, 0.22)';
    ctx.beginPath();
    ctx.ellipse(0, 0, H * 0.62, H * 0.055, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.translate(0, -H * 0.06 + pose.jumpY * H);
    ctx.strokeStyle = '#0F172A';
    ctx.lineWidth = outlineW;

    const segs = 8;
    for (let i = 0; i < segs; i++) {
      const frac = i / (segs - 1);
      const sx = -H * 0.56 + frac * H * 0.88;
      const wave = Math.sin(t * slitherSpeed - i * 0.95) * slitherAmp;
      const liftY = i > 4 ? -(i - 4) * H * 0.09 : wave * 0.45;
      const r = H * (0.045 + Math.sin(frac * Math.PI * 0.82) * 0.075);
      const segColor = i % 2 === 0 ? sGreen : '#22C55E';
      ctx.fillStyle = makeSphereGrad(ctx, sx, liftY - r * 0.4, r * 1.35, segColor, 0.28, -0.28);
      ctx.beginPath();
      ctx.ellipse(sx, liftY - r * 0.4, r * 1.35, r * 0.95, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    const hx = H * 0.36;
    const hy = -H * 0.32 + Math.sin(t * slitherSpeed) * slitherAmp * 0.4;
    ctx.save();
    ctx.translate(hx, hy);
    ctx.rotate(pose.headPitch * 0.5);
    ctx.fillStyle = makeSphereGrad(ctx, 0, 0, H * 0.18, sGreen, 0.3, -0.28);
    ctx.beginPath();
    ctx.ellipse(0, 0, H * 0.18, H * 0.125, -0.08, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#FEF08A';
    ctx.beginPath();
    ctx.ellipse(H * 0.04, H * 0.05, H * 0.13, H * 0.055, 0, 0, Math.PI * 2);
    ctx.fill();
    if (Math.sin(t * 7) > -0.25 || mouthOpen > 0.15) {
      const tongueLen = H * (0.14 + Math.abs(Math.sin(t * 14)) * 0.06);
      ctx.strokeStyle = '#EF4444';
      ctx.lineWidth = Math.max(1.6, H * 0.015);
      ctx.beginPath();
      ctx.moveTo(H * 0.16, H * 0.02);
      ctx.lineTo(H * 0.16 + tongueLen, H * 0.03);
      ctx.lineTo(H * 0.16 + tongueLen + H * 0.05, -H * 0.015);
      ctx.moveTo(H * 0.16 + tongueLen, H * 0.03);
      ctx.lineTo(H * 0.16 + tongueLen + H * 0.05, H * 0.07);
      ctx.stroke();
    }
    drawEyePair(ctx, [[H * 0.05, -H * 0.045]], H * 0.034, options.blinkClosed, '#CA8A04', isFierce);
    ctx.restore();
    ctx.restore();
    return { w: H * 1.25, h: H * 0.56 };
  }

  // ------------------------------------------------------------------
  // 4. CROCODILE (2.5D armored scales, toothy jaws, dorsal scutes)
  // ------------------------------------------------------------------
  if (kind === 'crocodile') {
    const crocGreen = accent || '#15803D';
    const crocBelly = '#BEF264';
    ctx.save();
    ctx.fillStyle = 'rgba(15, 23, 42, 0.24)';
    ctx.beginPath();
    ctx.ellipse(0, 0, H * 0.72, H * 0.06, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.translate(pose.lungeX * H, (pose.jumpY + pose.sitOffset * 0.5) * H - H * 0.18);
    ctx.rotate(pose.bodyTilt * 0.45 + pose.wholeBodyRot * 0.85);
    ctx.strokeStyle = '#0F172A';
    ctx.lineWidth = outlineW;

    // Thick serrated tail
    ctx.save();
    ctx.translate(-H * 0.35, 0);
    ctx.rotate(pose.tailWag * 0.32);
    ctx.fillStyle = makeCylinderGrad(ctx, 0, -H * 0.11, 0, H * 0.1, crocGreen, 0.24, -0.28);
    ctx.beginPath();
    ctx.moveTo(0, -H * 0.11);
    ctx.lineTo(-H * 0.55, 0);
    ctx.lineTo(0, H * 0.1);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#14532D';
    for (const rx of [-H * 0.14, -H * 0.28, -H * 0.42]) {
      ctx.beginPath();
      ctx.moveTo(rx - H * 0.04, -H * 0.05);
      ctx.lineTo(rx, -H * 0.14);
      ctx.lineTo(rx + H * 0.04, -H * 0.05);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    drawLegPill(ctx, -H * 0.26, H * 0.05, pose.legBL * 0.65, H * 0.11, H * 0.16, crocGreen, outlineW);
    drawLegPill(ctx, H * 0.22, H * 0.05, pose.legFL * 0.65, H * 0.11, H * 0.16, crocGreen, outlineW);

    // Armored 2.5D elongated body + belly
    ctx.fillStyle = makeCylinderGrad(ctx, 0, -H * 0.16, 0, H * 0.16, crocGreen, 0.26, -0.28);
    ctx.beginPath();
    ctx.ellipse(0, 0, H * 0.46, H * 0.16, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = makeCylinderGrad(ctx, 0, 0, 0, H * 0.15, crocBelly, 0.15, -0.2);
    ctx.beginPath();
    ctx.ellipse(0, H * 0.07, H * 0.36, H * 0.08, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#14532D';
    for (const dx of [-H * 0.24, -H * 0.1, H * 0.04, H * 0.18]) {
      ctx.beginPath();
      ctx.moveTo(dx - H * 0.05, -H * 0.14);
      ctx.lineTo(dx, -H * 0.22);
      ctx.lineTo(dx + H * 0.05, -H * 0.14);
      ctx.closePath();
      ctx.fill();
    }

    // Long snapping croc snout + teeth
    ctx.save();
    ctx.translate(H * 0.38, -H * 0.04);
    const snapAngle = Math.max(0.06, mouthOpen * 0.42);
    ctx.save();
    ctx.rotate(-snapAngle * 0.65);
    ctx.fillStyle = makeCylinderGrad(ctx, 0, -H * 0.11, 0, 0, crocGreen, 0.26, -0.24);
    ctx.beginPath();
    ctx.roundRect(-H * 0.04, -H * 0.11, H * 0.48, H * 0.11, H * 0.05);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#FFFFFF';
    for (const tx of [H * 0.12, H * 0.22, H * 0.32]) {
      ctx.beginPath();
      ctx.moveTo(tx - H * 0.025, 0);
      ctx.lineTo(tx, H * 0.045);
      ctx.lineTo(tx + H * 0.025, 0);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    ctx.save();
    ctx.rotate(snapAngle * 0.5);
    ctx.fillStyle = makeCylinderGrad(ctx, 0, 0, 0, H * 0.08, crocBelly, 0.15, -0.2);
    ctx.beginPath();
    ctx.roundRect(-H * 0.02, 0, H * 0.44, H * 0.08, H * 0.04);
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    ctx.fillStyle = makeSphereGrad(ctx, H * 0.06, -H * 0.13, H * 0.075, crocGreen, 0.26, -0.24);
    ctx.beginPath();
    ctx.arc(H * 0.06, -H * 0.13, H * 0.075, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    drawEyePair(ctx, [[H * 0.07, -H * 0.13]], H * 0.042, options.blinkClosed, '#CA8A04', isFierce);
    ctx.restore();

    ctx.restore();
    return { w: H * 1.5, h: H * 0.56 };
  }

  // ------------------------------------------------------------------
  // 5. FOUR-LEGGED MAMMALS (Pixar-style 2.5D shaded anatomy per species)
  // ------------------------------------------------------------------
  const sizeMul =
    kind === 'elephant'
      ? 1.44
      : kind === 'horse' || kind === 'deer'
        ? 1.32
        : kind === 'cow' || kind === 'lion' || kind === 'tiger' || kind === 'bear'
          ? 1.24
          : 1.0;

  const bodyW =
    kind === 'horse' || kind === 'deer'
      ? H * 0.8 * sizeMul
      : kind === 'elephant'
        ? H * 0.78 * sizeMul
        : kind === 'rabbit'
          ? H * 0.56
          : H * 0.72 * sizeMul;
  const bodyH =
    kind === 'elephant' || kind === 'bear'
      ? H * 0.42 * sizeMul
      : kind === 'horse' || kind === 'deer'
        ? H * 0.3 * sizeMul
        : H * 0.34 * sizeMul;
  const legLen =
    kind === 'horse' || kind === 'deer'
      ? H * 0.35 * sizeMul
      : kind === 'elephant'
        ? H * 0.28 * sizeMul
        : kind === 'rabbit'
          ? H * 0.16
          : H * 0.25 * sizeMul;
  const legW =
    kind === 'elephant'
      ? H * 0.145 * sizeMul
      : kind === 'horse' || kind === 'deer'
        ? H * 0.072 * sizeMul
        : H * 0.105 * sizeMul;

  const defaultFurMap: Record<string, string> = {
    lion: '#F59E0B',
    tiger: '#F97316',
    dog: '#D97706',
    cat: '#F59E0B',
    cow: '#F8FAFC',
    horse: '#92400E',
    elephant: '#64748B',
    monkey: '#92400E',
    rabbit: '#F8FAFC',
    goat: '#E7E5E4',
    bear: '#78350F',
    deer: '#D97706',
  };
  const furMain = accent || defaultFurMap[kind] || '#D97706';
  const furBelly =
    kind === 'cow'
      ? '#FCE7F3'
      : kind === 'elephant'
        ? '#94A3B8'
        : kind === 'tiger'
          ? '#FFFBEB'
          : kind === 'monkey' || kind === 'bear'
            ? '#FDE68A'
            : kind === 'horse'
              ? '#B45309'
              : '#FEF3C7';
  const hoofColor =
    kind === 'horse' || kind === 'deer' || kind === 'goat' || kind === 'cow'
      ? '#1E293B'
      : undefined;

  ctx.save();
  ctx.translate(pose.lungeX * H, (pose.jumpY + pose.sitOffset) * H);

  // Soft ground shadow
  ctx.save();
  ctx.translate(-pose.lungeX * H * 0.3, -(pose.jumpY + pose.sitOffset) * H);
  ctx.fillStyle = 'rgba(15, 23, 42, 0.24)';
  ctx.beginPath();
  ctx.ellipse(0, 0, bodyW * (pose.wholeBodyRot > 0.5 ? 0.72 : 0.56), H * 0.055, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  if (pose.wholeBodyRot !== 0) {
    ctx.translate(0, -H * 0.16);
    ctx.rotate(pose.wholeBodyRot);
    ctx.translate(0, H * 0.16);
  }

  // Back-side legs (slightly darker fur depth)
  const backLegFur = shadeHexColor(furMain, -0.14);
  drawLegPill(ctx, -bodyW * 0.3, -legLen, pose.legBL, legW, legLen, backLegFur, outlineW, hoofColor);
  drawLegPill(ctx, bodyW * 0.27, -legLen, pose.legFL, legW, legLen, backLegFur, outlineW, hoofColor);

  // Torso group
  ctx.save();
  ctx.translate(0, -legLen - bodyH * 0.34);
  ctx.rotate(pose.bodyTilt);

  // -------- TAIL (2.5D shaded per-species) --------
  ctx.save();
  ctx.translate(-bodyW * 0.46, -bodyH * 0.08);
  ctx.rotate(-0.55 + pose.tailWag);
  ctx.strokeStyle = '#1E293B';
  ctx.lineWidth = outlineW;
  if (kind === 'rabbit') {
    ctx.fillStyle = makeSphereGrad(ctx, -H * 0.04, -H * 0.04, H * 0.1, '#FFFFFF', 0.1, -0.2);
    ctx.beginPath();
    ctx.arc(-H * 0.04, -H * 0.04, H * 0.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (kind === 'bear') {
    ctx.fillStyle = makeSphereGrad(ctx, -H * 0.03, -H * 0.03, H * 0.08, furMain, 0.25, -0.28);
    ctx.beginPath();
    ctx.arc(-H * 0.03, -H * 0.03, H * 0.08, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (kind === 'monkey') {
    ctx.lineWidth = Math.max(3, H * 0.055);
    ctx.strokeStyle = furMain;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.bezierCurveTo(-H * 0.22, -H * 0.35, H * 0.08, -H * 0.55, -H * 0.18, -H * 0.42);
    ctx.stroke();
  } else if (kind === 'horse') {
    ctx.fillStyle = makeCylinderGrad(ctx, -H * 0.24, 0, 0, H * 0.44, '#1E293B', 0.22, -0.35);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(-H * 0.24, H * 0.16, -H * 0.16, H * 0.44);
    ctx.quadraticCurveTo(-H * 0.04, H * 0.28, H * 0.04, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else {
    const tailLen = kind === 'deer' || kind === 'goat' ? H * 0.16 : H * 0.34;
    const tailW = kind === 'elephant' || kind === 'cow' || kind === 'lion' ? H * 0.042 : H * 0.075;
    ctx.fillStyle = makeCylinderGrad(ctx, -tailW / 2, 0, tailW / 2, 0, furMain, 0.24, -0.24);
    ctx.beginPath();
    ctx.roundRect(-tailW / 2, -tailLen, tailW, tailLen, tailW * 0.5);
    ctx.fill();
    ctx.stroke();
    if (kind === 'tiger') {
      ctx.fillStyle = '#111827';
      for (const sy of [-tailLen * 0.35, -tailLen * 0.65, -tailLen * 0.9]) {
        ctx.fillRect(-tailW / 2, sy, tailW, H * 0.035);
      }
    }
    if (kind === 'lion' || kind === 'cow' || kind === 'elephant') {
      const tuftHex = kind === 'lion' ? '#78350F' : '#1E293B';
      ctx.fillStyle = makeSphereGrad(ctx, 0, -tailLen - H * 0.03, H * 0.09, tuftHex, 0.24, -0.3);
      ctx.beginPath();
      ctx.ellipse(0, -tailLen - H * 0.03, H * 0.065, H * 0.09, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  }
  ctx.restore();

  // -------- 2.5D TORSO BODY + SPECIES MARKINGS --------
  ctx.fillStyle = makeSphereGrad(
    ctx,
    0,
    -bodyH * 0.08,
    Math.max(bodyW, bodyH) * 0.56,
    furMain,
    0.26,
    -0.26
  );
  ctx.strokeStyle = '#1E293B';
  ctx.lineWidth = outlineW;
  ctx.beginPath();
  ctx.ellipse(0, 0, bodyW * 0.5, bodyH * 0.52, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  if (kind === 'cow') {
    ctx.fillStyle = '#1E293B';
    ctx.beginPath();
    ctx.ellipse(-bodyW * 0.16, -bodyH * 0.1, bodyW * 0.16, bodyH * 0.22, 0.35, 0, Math.PI * 2);
    ctx.ellipse(bodyW * 0.16, bodyH * 0.06, bodyW * 0.12, bodyH * 0.17, -0.25, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = makeSphereGrad(ctx, -bodyW * 0.1, bodyH * 0.45, bodyH * 0.16, '#F9A8D4', 0.2, -0.2);
    ctx.beginPath();
    ctx.ellipse(-bodyW * 0.1, bodyH * 0.45, bodyW * 0.12, bodyH * 0.16, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (kind === 'tiger') {
    ctx.fillStyle = '#111827';
    for (const sx of [-bodyW * 0.28, -bodyW * 0.12, bodyW * 0.04, bodyW * 0.2]) {
      ctx.beginPath();
      ctx.moveTo(sx - bodyW * 0.035, -bodyH * 0.44);
      ctx.lineTo(sx + bodyW * 0.015, bodyH * 0.1);
      ctx.lineTo(sx + bodyW * 0.05, -bodyH * 0.4);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = furBelly;
    ctx.beginPath();
    ctx.ellipse(bodyW * 0.04, bodyH * 0.22, bodyW * 0.32, bodyH * 0.22, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (kind === 'deer') {
    ctx.fillStyle = '#FEF3C7';
    ctx.beginPath();
    ctx.ellipse(bodyW * 0.03, bodyH * 0.2, bodyW * 0.3, bodyH * 0.2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#FFFBEB';
    for (const [fx, fy] of [
      [-bodyW * 0.22, -bodyH * 0.12],
      [-bodyW * 0.06, -bodyH * 0.22],
      [bodyW * 0.1, -bodyH * 0.1],
      [-bodyW * 0.12, 0.02],
    ]) {
      ctx.beginPath();
      ctx.arc(fx, fy, bodyH * 0.085, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    ctx.fillStyle = makeSphereGrad(ctx, bodyW * 0.04, bodyH * 0.14, bodyW * 0.33, furBelly, 0.16, -0.15);
    ctx.beginPath();
    ctx.ellipse(bodyW * 0.04, bodyH * 0.14, bodyW * 0.33, bodyH * 0.3, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Rim dorsal sheen highlight
  ctx.fillStyle = 'rgba(255, 255, 255, 0.15)';
  ctx.beginPath();
  ctx.ellipse(-bodyW * 0.06, -bodyH * 0.3, bodyW * 0.26, bodyH * 0.09, -0.05, 0, Math.PI * 2);
  ctx.fill();

  // Neck bridge for tall-necked horse & deer
  if (kind === 'horse' || kind === 'deer') {
    ctx.fillStyle = makeCylinderGrad(
      ctx,
      bodyW * 0.2,
      -bodyH * 0.7,
      bodyW * 0.55,
      -bodyH * 0.4,
      furMain,
      0.24,
      -0.25
    );
    ctx.strokeStyle = '#1E293B';
    ctx.lineWidth = outlineW;
    ctx.beginPath();
    ctx.moveTo(bodyW * 0.2, -bodyH * 0.25);
    ctx.lineTo(bodyW * 0.44, -bodyH * 1.12);
    ctx.lineTo(bodyW * 0.56, -bodyH * 1.0);
    ctx.lineTo(bodyW * 0.42, bodyH * 0.08);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    if (kind === 'horse') {
      ctx.fillStyle = '#1E293B';
      for (let m = 0; m < 4; m++) {
        const mf = m / 3;
        ctx.beginPath();
        ctx.ellipse(
          bodyW * (0.24 + mf * 0.16),
          -bodyH * (0.4 + mf * 0.56),
          bodyW * 0.08,
          bodyH * 0.16,
          -0.5,
          0,
          Math.PI * 2
        );
        ctx.fill();
      }
    }
  }

  // Collar on dog or golden bell on cow
  if (kind === 'dog') {
    ctx.strokeStyle = '#DC2626';
    ctx.lineWidth = Math.max(3, H * 0.045);
    ctx.beginPath();
    ctx.moveTo(bodyW * 0.28, -bodyH * 0.34);
    ctx.lineTo(bodyW * 0.44, -bodyH * 0.02);
    ctx.stroke();
    ctx.fillStyle = makeSphereGrad(ctx, bodyW * 0.44, bodyH * 0.02, H * 0.05, '#FACC15', 0.35, -0.25);
    ctx.beginPath();
    ctx.arc(bodyW * 0.44, bodyH * 0.02, H * 0.045, 0, Math.PI * 2);
    ctx.fill();
  } else if (kind === 'cow') {
    ctx.strokeStyle = '#B45309';
    ctx.lineWidth = Math.max(2.5, H * 0.036);
    ctx.beginPath();
    ctx.moveTo(bodyW * 0.3, -bodyH * 0.28);
    ctx.lineTo(bodyW * 0.44, 0);
    ctx.stroke();
    ctx.fillStyle = makeSphereGrad(ctx, bodyW * 0.44, H * 0.04, H * 0.055, '#FACC15', 0.35, -0.25);
    ctx.beginPath();
    ctx.arc(bodyW * 0.44, H * 0.04, H * 0.05, 0, Math.PI * 2);
    ctx.fill();
  }

  // -------- HEAD (2.5D spherical shading + bespoke species features) --------
  const headR =
    kind === 'elephant'
      ? H * 0.28 * sizeMul
      : kind === 'rabbit'
        ? H * 0.22
        : kind === 'horse' || kind === 'deer'
          ? H * 0.2 * sizeMul
          : H * 0.24 * sizeMul;
  const headPosX =
    kind === 'horse' || kind === 'deer' ? bodyW * 0.48 : bodyW * 0.42;
  const headPosY =
    kind === 'horse' || kind === 'deer' ? -bodyH * 1.15 : -bodyH * 0.36;

  ctx.save();
  ctx.translate(headPosX, headPosY);
  ctx.rotate(pose.headPitch + pose.headYawRoll);

  if (kind === 'lion') {
    ctx.fillStyle = makeSphereGrad(ctx, 0, 0, headR * 1.56, '#78350F', 0.26, -0.34);
    ctx.strokeStyle = '#1E293B';
    ctx.lineWidth = outlineW;
    const tufts = 12;
    ctx.beginPath();
    for (let i = 0; i <= tufts * 2; i++) {
      const ang = (i / (tufts * 2)) * Math.PI * 2;
      const rad = i % 2 === 0 ? headR * 1.56 : headR * 1.28;
      const px = Math.cos(ang) * rad;
      const py = Math.sin(ang) * rad;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = makeSphereGrad(ctx, 0, -headR * 0.78, headR * 0.3, furMain, 0.24, -0.25);
    for (const ex of [-headR * 0.62, headR * 0.62]) {
      ctx.beginPath();
      ctx.arc(ex, -headR * 0.78, headR * 0.28, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.fillStyle = makeSphereGrad(ctx, 0, 0, headR, furMain, 0.28, -0.26);
    ctx.beginPath();
    ctx.arc(0, 0, headR, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = makeSphereGrad(ctx, headR * 0.24, headR * 0.24, headR * 0.44, furBelly, 0.16, -0.15);
    ctx.beginPath();
    ctx.ellipse(headR * 0.24, headR * 0.24, headR * 0.44, headR * 0.32, 0, 0, Math.PI * 2);
    ctx.fill();
    drawEyePair(ctx, [[-headR * 0.14, -headR * 0.12], [headR * 0.4, -headR * 0.12]], headR * 0.14, options.blinkClosed, '#92400E', isFierce);
    ctx.fillStyle = '#1E293B';
    ctx.beginPath();
    ctx.moveTo(headR * 0.28, headR * 0.08);
    ctx.lineTo(headR * 0.56, headR * 0.08);
    ctx.lineTo(headR * 0.42, headR * 0.24);
    ctx.closePath();
    ctx.fill();
  } else if (kind === 'tiger') {
    ctx.strokeStyle = '#111827';
    for (const ex of [-headR * 0.58, headR * 0.56]) {
      ctx.fillStyle = makeSphereGrad(ctx, ex, -headR * 0.78, headR * 0.3, furMain, 0.25, -0.26);
      ctx.beginPath();
      ctx.arc(ex, -headR * 0.78, headR * 0.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#FFFBEB';
      ctx.beginPath();
      ctx.arc(ex, -headR * 0.78, headR * 0.14, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = makeSphereGrad(ctx, 0, headR * 0.24, headR * 0.34, '#FFFBEB', 0.14, -0.16);
    for (const cx2 of [-headR * 0.78, headR * 0.72]) {
      ctx.beginPath();
      ctx.ellipse(cx2, headR * 0.24, headR * 0.34, headR * 0.24, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.fillStyle = makeSphereGrad(ctx, 0, 0, headR * 1.02, furMain, 0.28, -0.26);
    ctx.beginPath();
    ctx.arc(0, 0, headR * 1.02, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#111827';
    for (const fy of [-headR * 0.66, -headR * 0.46]) {
      ctx.fillRect(-headR * 0.26, fy, headR * 0.52, headR * 0.1);
    }
    ctx.fillStyle = '#FFFBEB';
    ctx.beginPath();
    ctx.ellipse(headR * 0.28, headR * 0.26, headR * 0.44, headR * 0.3, 0, 0, Math.PI * 2);
    ctx.fill();
    drawEyePair(ctx, [[-headR * 0.14, -headR * 0.12], [headR * 0.42, -headR * 0.12]], headR * 0.14, options.blinkClosed, '#B45309', isFierce);
    ctx.fillStyle = makeSphereGrad(ctx, headR * 0.42, headR * 0.12, headR * 0.14, '#FB7185', 0.25, -0.2);
    ctx.beginPath();
    ctx.ellipse(headR * 0.42, headR * 0.12, headR * 0.14, headR * 0.1, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (kind === 'elephant') {
    ctx.save();
    ctx.translate(-headR * 0.55, -headR * 0.05);
    ctx.rotate(-0.15 + pose.wingFlap * 0.24);
    ctx.fillStyle = makeSphereGrad(ctx, -headR * 0.15, 0, headR * 0.95, '#94A3B8', 0.24, -0.26);
    ctx.beginPath();
    ctx.ellipse(-headR * 0.15, 0, headR * 0.68, headR * 0.95, 0.15, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = makeSphereGrad(ctx, -headR * 0.15, 0, headR * 0.62, '#FCA5A5', 0.16, -0.2);
    ctx.beginPath();
    ctx.ellipse(-headR * 0.15, 0, headR * 0.38, headR * 0.62, 0.15, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    ctx.fillStyle = makeSphereGrad(ctx, 0, 0, headR * 1.04, furMain, 0.26, -0.28);
    ctx.beginPath();
    ctx.arc(0, 0, headR * 1.04, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Ivory curved tusk with soft bone gradient
    ctx.fillStyle = makeCylinderGrad(ctx, headR * 0.55, headR * 0.12, headR * 1.28, headR * 0.55, '#FFFBEB', 0.15, -0.2);
    ctx.beginPath();
    ctx.moveTo(headR * 0.55, headR * 0.28);
    ctx.quadraticCurveTo(headR * 1.15, headR * 0.55, headR * 1.28, headR * 0.12);
    ctx.quadraticCurveTo(headR * 1.02, headR * 0.32, headR * 0.55, headR * 0.16);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    const trunkCurl =
      options.activity === 'Wave' || options.activity === 'Laugh'
        ? -0.95 + Math.sin(t * 7) * 0.22
        : options.activity === 'Eat' || options.activity === 'Drink'
          ? 0.45
          : Math.sin(t * 2.8) * 0.18;
    ctx.save();
    ctx.translate(headR * 0.72, headR * 0.12);
    ctx.rotate(trunkCurl);
    ctx.fillStyle = makeCylinderGrad(ctx, 0, -headR * 0.2, headR * 0.9, headR * 0.75, furMain, 0.24, -0.26);
    ctx.beginPath();
    ctx.moveTo(0, -headR * 0.22);
    ctx.quadraticCurveTo(headR * 0.95, -headR * 0.1, headR * 0.95, headR * 0.78);
    ctx.quadraticCurveTo(headR * 0.74, headR * 0.9, headR * 0.62, headR * 0.72);
    ctx.quadraticCurveTo(headR * 0.62, headR * 0.18, 0, headR * 0.18);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    drawEyePair(ctx, [[headR * 0.28, -headR * 0.14]], headR * 0.13, options.blinkClosed);
  } else if (kind === 'rabbit') {
    for (const [ex, ang] of [
      [-headR * 0.35, -0.18 + Math.sin(t * 5) * 0.06],
      [headR * 0.18, 0.1 + Math.sin(t * 5 + 0.5) * 0.06],
    ] as Array<[number, number]>) {
      ctx.save();
      ctx.translate(ex, -headR * 0.72);
      ctx.rotate(ang);
      ctx.fillStyle = makeCylinderGrad(ctx, -headR * 0.24, 0, headR * 0.24, 0, furMain, 0.15, -0.22);
      ctx.beginPath();
      ctx.ellipse(0, -headR * 0.85, headR * 0.24, headR * 0.95, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#F9A8D4';
      ctx.beginPath();
      ctx.ellipse(0, -headR * 0.82, headR * 0.12, headR * 0.65, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    ctx.fillStyle = makeSphereGrad(ctx, 0, 0, headR, furMain, 0.18, -0.22);
    ctx.beginPath();
    ctx.arc(0, 0, headR, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#FBCFE8';
    ctx.beginPath();
    ctx.arc(headR * 0.55, headR * 0.18, headR * 0.18, 0, Math.PI * 2);
    ctx.fill();
    drawEyePair(ctx, [[-headR * 0.08, -headR * 0.1], [headR * 0.42, -headR * 0.1]], headR * 0.14, options.blinkClosed, '#BE185D');
    ctx.fillStyle = '#F472B6';
    ctx.beginPath();
    ctx.ellipse(headR * 0.56, headR * 0.12, headR * 0.13, headR * 0.09, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (kind === 'monkey') {
    for (const ex of [-headR * 0.95, headR * 0.9]) {
      ctx.fillStyle = makeSphereGrad(ctx, ex, -headR * 0.05, headR * 0.36, furMain, 0.22, -0.24);
      ctx.beginPath();
      ctx.arc(ex, -headR * 0.05, headR * 0.36, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#FDE68A';
      ctx.beginPath();
      ctx.arc(ex, -headR * 0.05, headR * 0.2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = makeSphereGrad(ctx, 0, 0, headR, furMain, 0.26, -0.26);
    ctx.beginPath();
    ctx.arc(0, 0, headR, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = makeSphereGrad(ctx, headR * 0.14, headR * 0.18, headR * 0.72, '#FDE68A', 0.16, -0.16);
    ctx.beginPath();
    ctx.ellipse(headR * 0.14, headR * 0.18, headR * 0.72, headR * 0.58, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(-headR * 0.12, -headR * 0.16, headR * 0.34, 0, Math.PI * 2);
    ctx.arc(headR * 0.36, -headR * 0.16, headR * 0.34, 0, Math.PI * 2);
    ctx.fill();
    drawEyePair(ctx, [[-headR * 0.08, -headR * 0.14], [headR * 0.38, -headR * 0.14]], headR * 0.14, options.blinkClosed);
  } else if (kind === 'horse') {
    for (const ex of [-headR * 0.38, headR * 0.18]) {
      ctx.fillStyle = makeCylinderGrad(ctx, ex - headR * 0.18, -headR * 1.2, ex + headR * 0.2, -headR * 0.65, furMain, 0.22, -0.24);
      ctx.beginPath();
      ctx.moveTo(ex - headR * 0.18, -headR * 0.65);
      ctx.lineTo(ex, -headR * 1.25);
      ctx.lineTo(ex + headR * 0.2, -headR * 0.65);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    ctx.fillStyle = makeSphereGrad(ctx, headR * 0.28, headR * 0.12, headR * 1.15, furMain, 0.26, -0.26);
    ctx.beginPath();
    ctx.ellipse(headR * 0.28, headR * 0.12, headR * 1.15, headR * 0.68, 0.25, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.ellipse(headR * 0.42, -headR * 0.06, headR * 0.48, headR * 0.13, 0.28, 0, Math.PI * 2);
    ctx.fill();
    drawEyePair(ctx, [[headR * 0.12, -headR * 0.24]], headR * 0.14, options.blinkClosed);
    ctx.fillStyle = '#451A03';
    ctx.beginPath();
    ctx.arc(headR * 1.08, headR * 0.18, headR * 0.1, 0, Math.PI * 2);
    ctx.fill();
  } else if (kind === 'deer') {
    ctx.strokeStyle = '#78350F';
    ctx.lineWidth = Math.max(2.2, headR * 0.14);
    ctx.lineCap = 'round';
    for (const ax of [-headR * 0.22, headR * 0.26]) {
      ctx.beginPath();
      ctx.moveTo(ax, -headR * 0.68);
      ctx.lineTo(ax + headR * 0.08, -headR * 1.9);
      ctx.moveTo(ax + headR * 0.04, -headR * 1.22);
      ctx.lineTo(ax - headR * 0.34, -headR * 1.55);
      ctx.moveTo(ax + headR * 0.06, -headR * 1.48);
      ctx.lineTo(ax + headR * 0.42, -headR * 1.75);
      ctx.stroke();
    }
    ctx.strokeStyle = '#1E293B';
    ctx.lineWidth = outlineW;
    for (const ex of [-headR * 0.62, headR * 0.45]) {
      ctx.fillStyle = makeSphereGrad(ctx, ex, -headR * 0.56, headR * 0.34, furMain, 0.22, -0.22);
      ctx.beginPath();
      ctx.ellipse(ex, -headR * 0.56, headR * 0.34, headR * 0.16, ex < 0 ? -0.5 : 0.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.fillStyle = makeSphereGrad(ctx, headR * 0.18, headR * 0.05, headR * 0.98, furMain, 0.26, -0.25);
    ctx.beginPath();
    ctx.ellipse(headR * 0.18, headR * 0.05, headR * 0.98, headR * 0.68, 0.16, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    drawEyePair(ctx, [[headR * 0.16, -headR * 0.16]], headR * 0.15, options.blinkClosed);
    ctx.fillStyle = '#0F172A';
    ctx.beginPath();
    ctx.arc(headR * 0.96, headR * 0.08, headR * 0.16, 0, Math.PI * 2);
    ctx.fill();
  } else if (kind === 'goat') {
    for (const hx of [-headR * 0.28, headR * 0.18]) {
      ctx.fillStyle = makeCylinderGrad(ctx, hx - headR * 0.5, -headR * 1.5, hx + headR * 0.1, -headR * 0.65, '#A8A29E', 0.25, -0.28);
      ctx.beginPath();
      ctx.moveTo(hx - headR * 0.1, -headR * 0.68);
      ctx.quadraticCurveTo(hx - headR * 0.55, -headR * 1.55, hx - headR * 0.95, -headR * 1.25);
      ctx.quadraticCurveTo(hx - headR * 0.4, -headR * 1.2, hx + headR * 0.12, -headR * 0.65);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    ctx.fillStyle = makeSphereGrad(ctx, -headR * 0.72, -headR * 0.18, headR * 0.38, furMain, 0.16, -0.2);
    ctx.beginPath();
    ctx.ellipse(-headR * 0.72, -headR * 0.18, headR * 0.38, headR * 0.15, -0.35, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = makeSphereGrad(ctx, headR * 0.18, headR * 0.04, headR * 0.96, furMain, 0.18, -0.22);
    ctx.beginPath();
    ctx.ellipse(headR * 0.18, headR * 0.04, headR * 0.96, headR * 0.74, 0.15, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#F5F5F4';
    ctx.beginPath();
    ctx.moveTo(headR * 0.45, headR * 0.48);
    ctx.lineTo(headR * 0.62, headR * 1.08);
    ctx.lineTo(headR * 0.78, headR * 0.46);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    drawEyePair(ctx, [[headR * 0.22, -headR * 0.14]], headR * 0.14, options.blinkClosed, '#CA8A04');
    ctx.fillStyle = '#FB7185';
    ctx.beginPath();
    ctx.arc(headR * 0.92, headR * 0.1, headR * 0.12, 0, Math.PI * 2);
    ctx.fill();
  } else if (kind === 'bear') {
    for (const ex of [-headR * 0.68, headR * 0.66]) {
      ctx.fillStyle = makeSphereGrad(ctx, ex, -headR * 0.74, headR * 0.34, furMain, 0.24, -0.26);
      ctx.beginPath();
      ctx.arc(ex, -headR * 0.74, headR * 0.34, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = furBelly;
      ctx.beginPath();
      ctx.arc(ex, -headR * 0.74, headR * 0.16, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = makeSphereGrad(ctx, 0, 0, headR * 1.12, furMain, 0.26, -0.28);
    ctx.beginPath();
    ctx.arc(0, 0, headR * 1.12, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = makeSphereGrad(ctx, headR * 0.26, headR * 0.26, headR * 0.5, furBelly, 0.15, -0.15);
    ctx.beginPath();
    ctx.ellipse(headR * 0.26, headR * 0.26, headR * 0.5, headR * 0.38, 0, 0, Math.PI * 2);
    ctx.fill();
    drawEyePair(ctx, [[-headR * 0.14, -headR * 0.14], [headR * 0.44, -headR * 0.14]], headR * 0.13, options.blinkClosed);
    ctx.fillStyle = '#1E293B';
    ctx.beginPath();
    ctx.ellipse(headR * 0.42, headR * 0.12, headR * 0.18, headR * 0.12, 0, 0, Math.PI * 2);
    ctx.fill();
  } else {
    // Dog, Cat, Cow distinct 2.5D shaded heads
    if (kind === 'dog') {
      ctx.fillStyle = makeCylinderGrad(ctx, -headR * 0.9, -headR * 0.1, -headR * 0.4, -headR * 0.1, '#78350F', 0.22, -0.26);
      ctx.beginPath();
      ctx.ellipse(-headR * 0.7, -headR * 0.1, headR * 0.3, headR * 0.58, 0.34, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else if (kind === 'cow') {
      ctx.fillStyle = makeSphereGrad(ctx, 0, -headR * 0.85, headR * 0.24, '#FDE68A', 0.25, -0.2);
      for (const hx of [-headR * 0.55, headR * 0.55]) {
        ctx.beginPath();
        ctx.arc(hx, -headR * 0.85, headR * 0.22, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    } else {
      for (const ex of [-headR * 0.54, headR * 0.48]) {
        ctx.fillStyle = makeCylinderGrad(ctx, ex - headR * 0.28, -headR * 1.2, ex + headR * 0.3, -headR * 0.55, furMain, 0.24, -0.24);
        ctx.beginPath();
        ctx.moveTo(ex - headR * 0.28, -headR * 0.55);
        ctx.lineTo(ex, -headR * 1.28);
        ctx.lineTo(ex + headR * 0.32, -headR * 0.55);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#F9A8D4';
        ctx.beginPath();
        ctx.moveTo(ex - headR * 0.14, -headR * 0.62);
        ctx.lineTo(ex, -headR * 1.05);
        ctx.lineTo(ex + headR * 0.16, -headR * 0.62);
        ctx.closePath();
        ctx.fill();
      }
    }

    ctx.fillStyle = makeSphereGrad(ctx, 0, 0, headR, furMain, 0.26, -0.24);
    ctx.beginPath();
    ctx.arc(0, 0, headR, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = makeSphereGrad(ctx, headR * 0.28, headR * 0.24, headR * 0.48, furBelly, 0.14, -0.14);
    ctx.beginPath();
    ctx.ellipse(headR * 0.28, headR * 0.24, headR * 0.48, headR * 0.32, 0, 0, Math.PI * 2);
    ctx.fill();

    if (kind === 'cat') {
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = Math.max(1.2, headR * 0.05);
      for (const wy of [headR * 0.14, headR * 0.28]) {
        ctx.beginPath();
        ctx.moveTo(-headR * 0.1, wy);
        ctx.lineTo(-headR * 0.68, wy - headR * 0.06);
        ctx.moveTo(headR * 0.65, wy);
        ctx.lineTo(headR * 1.15, wy - headR * 0.06);
        ctx.stroke();
      }
    }

    drawEyePair(
      ctx,
      [[-headR * 0.14, -headR * 0.1], [headR * 0.42, -headR * 0.1]],
      headR * 0.13,
      options.blinkClosed,
      kind === 'cat' ? '#16A34A' : '#3B2314'
    );
    ctx.fillStyle = kind === 'cat' ? '#FB7185' : '#1E293B';
    ctx.beginPath();
    ctx.ellipse(headR * 0.42, headR * 0.14, headR * 0.14, headR * 0.09, 0, 0, Math.PI * 2);
    ctx.fill();
    // Nose specular glint
    ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
    ctx.beginPath();
    ctx.arc(headR * 0.39, headR * 0.12, headR * 0.032, 0, Math.PI * 2);
    ctx.fill();
  }

  // Expressive open mouth / roar jaw (for non-elephant trunked faces)
  if (kind !== 'elephant') {
    if (mouthOpen > 0.15) {
      ctx.fillStyle = '#991B1B';
      ctx.beginPath();
      ctx.ellipse(
        headR * 0.36,
        headR * 0.4,
        headR * 0.16,
        headR * (0.09 + mouthOpen * 0.15),
        0,
        0,
        Math.PI * 2
      );
      ctx.fill();
      if ((kind === 'lion' || kind === 'tiger' || kind === 'bear') && mouthOpen > 0.3) {
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.moveTo(headR * 0.24, headR * 0.33);
        ctx.lineTo(headR * 0.3, headR * 0.45);
        ctx.lineTo(headR * 0.36, headR * 0.33);
        ctx.closePath();
        ctx.fill();
      }
    } else if (kind === 'dog' && (options.activity === 'Run' || options.activity === 'Walk')) {
      ctx.fillStyle = '#FB7185';
      ctx.beginPath();
      ctx.ellipse(headR * 0.44, headR * 0.44, headR * 0.1, headR * 0.16, 0.15, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  ctx.restore(); // end head
  ctx.restore(); // end torso group

  // Front-side legs (brighter 2.5D shading)
  drawLegPill(ctx, -bodyW * 0.18, -legLen, pose.legBR, legW, legLen, furMain, outlineW, hoofColor);
  drawLegPill(ctx, bodyW * 0.36, -legLen, pose.legFR, legW, legLen, furMain, outlineW, hoofColor);

  // Fierce claw swipe arcs + roar shock rays when animal attacks
  if (isFierce && pose.clawSlash > 0.3) {
    ctx.save();
    ctx.translate(bodyW * 0.72, -legLen - bodyH * 0.36);
    ctx.strokeStyle = '#FEF08A';
    ctx.lineWidth = Math.max(2, H * 0.024);
    ctx.lineCap = 'round';
    for (let c = -1; c <= 1; c++) {
      const cyOff = c * H * 0.11;
      ctx.beginPath();
      ctx.moveTo(-H * 0.06, cyOff - H * 0.08);
      ctx.quadraticCurveTo(H * 0.14, cyOff - H * 0.04, H * 0.24, cyOff + H * 0.12);
      ctx.stroke();
    }
    ctx.strokeStyle = '#EF4444';
    ctx.lineWidth = Math.max(1.2, H * 0.012);
    for (let c = -1; c <= 1; c++) {
      const cyOff = c * H * 0.11;
      ctx.beginPath();
      ctx.moveTo(-H * 0.02, cyOff - H * 0.07);
      ctx.quadraticCurveTo(H * 0.15, cyOff - H * 0.03, H * 0.23, cyOff + H * 0.11);
      ctx.stroke();
    }
    ctx.restore();
  }

  ctx.restore();

  return {
    w: bodyW * 1.38,
    h: legLen + bodyH + H * (kind === 'deer' || kind === 'rabbit' ? 0.56 : 0.42),
  };
}
