import { Effect2DId } from '../types/studio2d';

function pseudoRand(seed: number): number {
  const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
}

function drawHeart(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  color: string,
  alpha: number
) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(x, y);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, size * 0.35);
  ctx.bezierCurveTo(-size * 0.65, -size * 0.2, -size * 0.55, -size * 0.85, 0, -size * 0.4);
  ctx.bezierCurveTo(size * 0.55, -size * 0.85, size * 0.65, -size * 0.2, 0, size * 0.35);
  ctx.fill();
  ctx.restore();
}

function drawFourPointStar(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  rot: number,
  color: string,
  alpha: number
) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.fillStyle = color;
  ctx.beginPath();
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2;
    const x1 = Math.cos(a) * r;
    const y1 = Math.sin(a) * r;
    const x2 = Math.cos(a + Math.PI / 4) * (r * 0.28);
    const y2 = Math.sin(a + Math.PI / 4) * (r * 0.28);
    if (i === 0) ctx.moveTo(x1, y1);
    else ctx.lineTo(x1, y1);
    ctx.lineTo(x2, y2);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

export function drawSceneEffects2D(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  effects: Effect2DId[],
  intensity = 0.85,
  t = 0
): void {
  if (!effects || effects.length === 0) return;
  const mul = Math.max(0.3, Math.min(1.5, intensity));
  const unit = Math.min(w, h);

  // 1. Night atmospheric tint + glowing moon + twinkling stars (draw first so particles glow over it)
  if (effects.includes('night')) {
    ctx.save();
    ctx.fillStyle = `rgba(10, 18, 48, ${0.42 * Math.min(1.15, mul)})`;
    ctx.fillRect(0, 0, w, h);

    // Twinkling stars
    const starCount = Math.round(28 * mul);
    for (let i = 0; i < starCount; i++) {
      const sx = pseudoRand(i + 10) * w;
      const sy = pseudoRand(i + 50) * (h * 0.56);
      const twinkle = 0.35 + 0.65 * Math.abs(Math.sin(t * 2.5 + i * 1.3));
      const sr = (1.2 + pseudoRand(i + 90) * 1.8) * (unit / 420);
      ctx.fillStyle = `rgba(255, 250, 220, ${twinkle})`;
      ctx.beginPath();
      ctx.arc(sx, sy, Math.max(1, sr), 0, Math.PI * 2);
      ctx.fill();
    }

    // Crescent moon
    const mx = w * 0.82;
    const my = h * 0.16;
    const mr = unit * 0.065;
    ctx.shadowColor = 'rgba(254, 249, 195, 0.7)';
    ctx.shadowBlur = 18;
    ctx.fillStyle = '#FEF9C3';
    ctx.beginPath();
    ctx.arc(mx, my, mr, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = 'rgba(13, 22, 56, 0.92)';
    ctx.beginPath();
    ctx.arc(mx + mr * 0.36, my - mr * 0.16, mr * 0.86, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // 2. Day Sunny Morning sunbeams
  if (effects.includes('day')) {
    ctx.save();
    const sx = w * 0.16;
    const sy = h * 0.12;
    const g = ctx.createRadialGradient(sx, sy, unit * 0.02, sx, sy, unit * 0.75);
    g.addColorStop(0, `rgba(254, 240, 138, ${0.42 * mul})`);
    g.addColorStop(0.45, `rgba(253, 224, 71, ${0.14 * mul})`);
    g.addColorStop(1, 'rgba(253, 224, 71, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);

    // Rotating golden sunbeams
    ctx.fillStyle = `rgba(254, 249, 195, ${0.11 * mul})`;
    for (let i = 0; i < 5; i++) {
      const ang = 0.25 + i * 0.22 + Math.sin(t * 0.6 + i) * 0.04;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx + Math.cos(ang - 0.05) * w * 1.4, sy + Math.sin(ang - 0.05) * w * 1.4);
      ctx.lineTo(sx + Math.cos(ang + 0.05) * w * 1.4, sy + Math.sin(ang + 0.05) * w * 1.4);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  // 3. Ice / Frost tint & crystals
  if (effects.includes('ice')) {
    ctx.save();
    ctx.fillStyle = `rgba(125, 211, 252, ${0.16 * mul})`;
    ctx.fillRect(0, 0, w, h);
    const crystalCount = Math.round(18 * mul);
    for (let i = 0; i < crystalCount; i++) {
      const cx = pseudoRand(i + 201) * w;
      const cy = pseudoRand(i + 240) * h;
      const pulse = 0.3 + 0.65 * Math.abs(Math.sin(t * 2 + i));
      const r = (4 + pseudoRand(i + 270) * 6) * (unit / 420);
      drawFourPointStar(ctx, cx, cy, Math.max(2.5, r), t * 0.5 + i, '#E0F2FE', pulse);
    }
    ctx.restore();
  }

  // 4. Rain streaks + ground splashes
  if (effects.includes('rain')) {
    ctx.save();
    const count = Math.round(65 * mul);
    ctx.strokeStyle = 'rgba(186, 230, 253, 0.55)';
    ctx.lineWidth = Math.max(1.2, unit * 0.003);
    ctx.lineCap = 'round';
    for (let i = 0; i < count; i++) {
      const rx0 = pseudoRand(i + 300);
      const speed = 1.2 + pseudoRand(i + 370) * 0.9;
      const p = (pseudoRand(i + 330) + t * speed) % 1;
      const x = ((rx0 * w - p * w * 0.14) % w + w) % w;
      const y = p * h;
      const len = unit * (0.045 + pseudoRand(i + 390) * 0.03);
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x - len * 0.25, y + len);
      ctx.stroke();

      // Ground splash near bottom
      if (p > 0.85) {
        const sp = (p - 0.85) / 0.15;
        ctx.strokeStyle = `rgba(224, 242, 254, ${(1 - sp) * 0.45})`;
        ctx.beginPath();
        ctx.ellipse(x, h * 0.88 + pseudoRand(i + 410) * h * 0.09, sp * 10, sp * 3, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = 'rgba(186, 230, 253, 0.55)';
      }
    }
    ctx.restore();
  }

  // 5. Snowflakes
  if (effects.includes('snow')) {
    ctx.save();
    const count = Math.round(48 * mul);
    for (let i = 0; i < count; i++) {
      const speed = 0.16 + pseudoRand(i + 510) * 0.16;
      const p = (pseudoRand(i + 520) + t * speed) % 1;
      const x =
        (pseudoRand(i + 530) * w + Math.sin(t * 1.4 + i) * w * 0.035 + w) % w;
      const y = p * h;
      const r = Math.max(1.8, (2 + pseudoRand(i + 550) * 3.8) * (unit / 420));
      ctx.fillStyle = `rgba(255, 255, 255, ${0.55 + pseudoRand(i + 560) * 0.4})`;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // 6. Smoke / Fog wisps
  if (effects.includes('smoke')) {
    ctx.save();
    const puffs = Math.round(16 * mul);
    for (let i = 0; i < puffs; i++) {
      const speed = 0.08 + pseudoRand(i + 610) * 0.07;
      const p = (pseudoRand(i + 620) + t * speed) % 1;
      const x = ((pseudoRand(i + 630) + t * 0.04) % 1) * w;
      const y = h * (1.05 - p * 0.85);
      const r = unit * (0.09 + p * 0.14);
      const alpha = Math.sin(p * Math.PI) * 0.22 * mul;
      ctx.fillStyle = `rgba(226, 232, 240, ${alpha})`;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // 7. Wind lines & blowing leaves
  if (effects.includes('wind')) {
    ctx.save();
    const lines = Math.round(10 * mul);
    for (let i = 0; i < lines; i++) {
      const p = (pseudoRand(i + 710) + t * 0.85) % 1;
      const x = p * (w + 180) - 90;
      const y = pseudoRand(i + 720) * h * 0.85;
      const len = w * (0.14 + pseudoRand(i + 730) * 0.12);
      ctx.strokeStyle = `rgba(255, 255, 255, ${0.28 * mul})`;
      ctx.lineWidth = Math.max(1.5, unit * 0.004);
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo(x + len * 0.5, y - 10 * Math.sin(t * 4 + i), x + len, y);
      ctx.stroke();
    }
    const leaves = Math.round(14 * mul);
    for (let i = 0; i < leaves; i++) {
      const p = (pseudoRand(i + 750) + t * (0.45 + pseudoRand(i + 760) * 0.35)) % 1;
      const x = p * (w + 60) - 30;
      const y = pseudoRand(i + 770) * h + Math.sin(t * 4 + i * 2) * h * 0.05;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(t * 4 + i);
      ctx.fillStyle = i % 3 === 0 ? '#D97706' : '#22C55E';
      ctx.beginPath();
      ctx.ellipse(0, 0, Math.max(4, unit * 0.015), Math.max(2, unit * 0.008), 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();
  }

  // 8. Love Hearts floating upward
  if (effects.includes('love')) {
    const count = Math.round(18 * mul);
    for (let i = 0; i < count; i++) {
      const p = (pseudoRand(i + 810) + t * (0.18 + pseudoRand(i + 820) * 0.12)) % 1;
      const x = pseudoRand(i + 830) * w + Math.sin(t * 2 + i) * w * 0.03;
      const y = h * (1.06 - p * 1.15);
      const sz = Math.max(8, (12 + pseudoRand(i + 840) * 14) * (unit / 420));
      const color = i % 2 === 0 ? '#F43F5E' : '#EC4899';
      drawHeart(ctx, x, y, sz, color, Math.sin(p * Math.PI) * 0.85);
    }
  }

  // 9. Colorful Balloons rising smoothly
  if (effects.includes('balloons')) {
    const colors = ['#EF4444', '#3B82F6', '#FACC15', '#EC4899', '#22C55E', '#A855F7'];
    const count = Math.round(12 * mul);
    for (let i = 0; i < count; i++) {
      const p = (pseudoRand(i + 910) + t * (0.14 + pseudoRand(i + 920) * 0.08)) % 1;
      const bx = pseudoRand(i + 930) * w + Math.sin(t * 1.6 + i) * w * 0.025;
      const by = h * (1.12 - p * 1.25);
      const r = Math.max(10, unit * (0.042 + pseudoRand(i + 940) * 0.015));
      ctx.save();
      // String
      ctx.strokeStyle = 'rgba(255,255,255,0.65)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(bx, by + r * 1.15);
      ctx.quadraticCurveTo(bx + 4, by + r * 1.7, bx - 3, by + r * 2.2);
      ctx.stroke();

      // Balloon body
      ctx.fillStyle = colors[i % colors.length];
      ctx.strokeStyle = 'rgba(15,23,42,0.45)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.ellipse(bx, by, r * 0.85, r * 1.08, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Highlight
      ctx.fillStyle = 'rgba(255,255,255,0.45)';
      ctx.beginPath();
      ctx.ellipse(bx - r * 0.3, by - r * 0.35, r * 0.16, r * 0.28, -0.35, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  // 10. Current / Lightning bolts & screen flash
  if (effects.includes('lightning')) {
    const cycle = t % 2.6;
    const isFlash = cycle < 0.28 || (cycle > 1.35 && cycle < 1.52);
    if (isFlash) {
      ctx.save();
      ctx.fillStyle = `rgba(186, 230, 253, ${0.26 * mul})`;
      ctx.fillRect(0, 0, w, h);

      const boltIdx = Math.floor(t * 2);
      const startX = w * (0.2 + pseudoRand(boltIdx + 1001) * 0.6);
      ctx.strokeStyle = '#7DD3FC';
      ctx.shadowColor = '#38BDF8';
      ctx.shadowBlur = 16;
      ctx.lineWidth = Math.max(3, unit * 0.008);
      ctx.beginPath();
      let cx = startX;
      let cy = 0;
      ctx.moveTo(cx, cy);
      for (let s = 1; s <= 6; s++) {
        cx += (pseudoRand(boltIdx * 7 + s) - 0.5) * w * 0.09;
        cy = (h * 0.72 * s) / 6;
        ctx.lineTo(cx, cy);
      }
      ctx.stroke();
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = Math.max(1.5, unit * 0.0035);
      ctx.stroke();
      ctx.restore();
    }
  }

  // 11. Fire & glowing embers along lower edge
  if (effects.includes('fire')) {
    ctx.save();
    const glow = ctx.createLinearGradient(0, h, 0, h * 0.65);
    glow.addColorStop(0, `rgba(249, 115, 22, ${0.32 * mul})`);
    glow.addColorStop(1, 'rgba(249, 115, 22, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, h * 0.65, w, h * 0.35);

    const sparks = Math.round(32 * mul);
    for (let i = 0; i < sparks; i++) {
      const p = (pseudoRand(i + 1110) + t * (0.32 + pseudoRand(i + 1120) * 0.25)) % 1;
      const sx = pseudoRand(i + 1130) * w + Math.sin(t * 6 + i) * 12;
      const sy = h * (1.02 - p * 0.72);
      const r = Math.max(1.5, (1 - p) * 4.5 * (unit / 420));
      ctx.fillStyle = i % 2 === 0 ? `rgba(251, 191, 36, ${1 - p})` : `rgba(249, 115, 22, ${1 - p})`;
      ctx.beginPath();
      ctx.arc(sx, sy, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // 12. Confetti shower
  if (effects.includes('confetti')) {
    const colors = ['#F43F5E', '#38BDF8', '#FACC15', '#22C55E', '#A855F7', '#FB923C'];
    const count = Math.round(42 * mul);
    for (let i = 0; i < count; i++) {
      const p = (pseudoRand(i + 1210) + t * (0.25 + pseudoRand(i + 1220) * 0.16)) % 1;
      const cx = pseudoRand(i + 1230) * w + Math.sin(t * 3 + i) * 14;
      const cy = p * h;
      const cw = Math.max(5, unit * 0.018);
      const ch = Math.max(3, unit * 0.01);
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(t * 5 + i);
      ctx.fillStyle = colors[i % colors.length];
      ctx.fillRect(-cw / 2, -ch / 2, cw, ch);
      ctx.restore();
    }
  }

  // 13. Magic Sparkles
  if (effects.includes('sparkles')) {
    const count = Math.round(24 * mul);
    for (let i = 0; i < count; i++) {
      const sx = pseudoRand(i + 1310) * w;
      const sy = pseudoRand(i + 1340) * h;
      const pulse = Math.abs(Math.sin(t * 3.2 + i * 1.4));
      const r = Math.max(3, (4 + pseudoRand(i + 1370) * 7) * (unit / 420) * pulse);
      drawFourPointStar(
        ctx,
        sx,
        sy,
        r,
        t * 1.5 + i,
        i % 2 === 0 ? '#FDE047' : '#FFFFFF',
        0.35 + pulse * 0.6
      );
    }
  }
}
