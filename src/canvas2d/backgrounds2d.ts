import {
  BackgroundId,
  BackgroundTransform2D,
  CustomBackground2D,
} from '../types/studio2d';

const customBgCache = new Map<string, HTMLImageElement>();
const bgThumbCache = new Map<string, string>();

export function preloadCustomBackgroundImage(
  url: string,
  onLoaded?: () => void
): HTMLImageElement | null {
  if (!url) return null;
  const cached = customBgCache.get(url);
  if (cached) {
    if (cached.complete && cached.naturalWidth > 0) {
      return cached;
    }
    return null;
  }
  const img = new Image();
  img.crossOrigin = 'anonymous';
  img.onload = () => {
    onLoaded?.();
  };
  img.src = url;
  customBgCache.set(url, img);
  return img.complete && img.naturalWidth > 0 ? img : null;
}

function fillLinearGrad(
  ctx: CanvasRenderingContext2D,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  stops: Array<[number, string]>
) {
  const g = ctx.createLinearGradient(x0, y0, x1, y1);
  stops.forEach(([pos, col]) => g.addColorStop(pos, col));
  return g;
}

function drawCloud(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  scale: number,
  alpha = 0.92
) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(scale, scale);
  ctx.fillStyle = `rgba(255,255,255,${alpha})`;
  ctx.beginPath();
  ctx.arc(0, 0, 26, 0, Math.PI * 2);
  ctx.arc(-26, 6, 20, 0, Math.PI * 2);
  ctx.arc(27, 7, 19, 0, Math.PI * 2);
  ctx.arc(-10, -14, 21, 0, Math.PI * 2);
  ctx.arc(13, -12, 18, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawCartoonTreeBg(
  ctx: CanvasRenderingContext2D,
  x: number,
  groundY: number,
  h: number,
  foliageColor = '#22C55E',
  darkFoliage = '#15803D'
) {
  const trunkW = h * 0.14;
  ctx.fillStyle = '#78350F';
  ctx.strokeStyle = '#451A03';
  ctx.lineWidth = Math.max(1.5, h * 0.015);
  ctx.beginPath();
  ctx.roundRect(x - trunkW / 2, groundY - h * 0.48, trunkW, h * 0.5, trunkW * 0.25);
  ctx.fill();
  ctx.stroke();

  const r = h * 0.28;
  ctx.fillStyle = darkFoliage;
  ctx.beginPath();
  ctx.arc(x - r * 0.55, groundY - h * 0.55, r * 0.8, 0, Math.PI * 2);
  ctx.arc(x + r * 0.55, groundY - h * 0.55, r * 0.8, 0, Math.PI * 2);
  ctx.arc(x, groundY - h * 0.78, r * 0.92, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = foliageColor;
  ctx.beginPath();
  ctx.arc(x - r * 0.45, groundY - h * 0.6, r * 0.7, 0, Math.PI * 2);
  ctx.arc(x + r * 0.45, groundY - h * 0.6, r * 0.7, 0, Math.PI * 2);
  ctx.arc(x, groundY - h * 0.82, r * 0.82, 0, Math.PI * 2);
  ctx.fill();
}

function drawVillageHutBg(
  ctx: CanvasRenderingContext2D,
  x: number,
  groundY: number,
  w: number,
  h: number,
  wallColor = '#FEF3C7',
  roofColor = '#D97706'
) {
  ctx.save();
  // Walls
  ctx.fillStyle = wallColor;
  ctx.strokeStyle = '#78350F';
  ctx.lineWidth = Math.max(1.5, w * 0.015);
  ctx.beginPath();
  ctx.rect(x - w * 0.42, groundY - h * 0.55, w * 0.84, h * 0.55);
  ctx.fill();
  ctx.stroke();

  // Door
  ctx.fillStyle = '#92400E';
  ctx.beginPath();
  ctx.roundRect(x - w * 0.11, groundY - h * 0.34, w * 0.22, h * 0.34, [6, 6, 0, 0]);
  ctx.fill();
  ctx.stroke();

  // Window
  ctx.fillStyle = '#BAE6FD';
  ctx.beginPath();
  ctx.rect(x + w * 0.17, groundY - h * 0.42, w * 0.16, w * 0.16);
  ctx.fill();
  ctx.stroke();

  // Thatched Roof
  ctx.fillStyle = roofColor;
  ctx.beginPath();
  ctx.moveTo(x - w * 0.52, groundY - h * 0.53);
  ctx.lineTo(x, groundY - h);
  ctx.lineTo(x + w * 0.52, groundY - h * 0.53);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

export function draw2DBackground(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  backgroundId: BackgroundId,
  customBackground?: CustomBackground2D | null,
  localTime = 0,
  onCustomImageReady?: () => void,
  bgTransform?: BackgroundTransform2D
): void {
  // Backdrop fill behind scaled/moved background layers
  ctx.fillStyle = '#090D16';
  ctx.fillRect(0, 0, w, h);

  const scale = Math.max(0.25, Math.min(2.5, bgTransform?.scale ?? 1));
  const ox = (bgTransform?.offsetX ?? 0) * w;
  const oy = (bgTransform?.offsetY ?? 0) * h;
  const fitMode = bgTransform?.fitMode ?? 'cover';

  ctx.save();
  if (Math.abs(scale - 1) > 0.001 || Math.abs(ox) > 0.5 || Math.abs(oy) > 0.5) {
    ctx.translate(w / 2 + ox, h / 2 + oy);
    ctx.scale(scale, scale);
    ctx.translate(-w / 2, -h / 2);
  }

  // Clip procedural backdrops to stage frame so scaling < 100% shrinks cleanly without spilling outside
  ctx.beginPath();
  ctx.rect(0, 0, w, h);
  ctx.clip();

  draw2DBackgroundContent(
    ctx,
    w,
    h,
    backgroundId,
    customBackground,
    localTime,
    fitMode,
    onCustomImageReady
  );

  // Clean subtle edge border when background is scaled or shifted
  if (scale < 0.995 || Math.abs(ox) > 2 || Math.abs(oy) > 2) {
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.34)';
    ctx.lineWidth = Math.max(1.5, 2 / Math.max(0.25, scale));
    ctx.strokeRect(0, 0, w, h);
  }

  ctx.restore();
}

function draw2DBackgroundContent(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  backgroundId: BackgroundId,
  customBackground?: CustomBackground2D | null,
  localTime = 0,
  fitMode: 'cover' | 'fit' | 'custom' = 'cover',
  onCustomImageReady?: () => void
): void {
  // Custom uploaded background (fit or cover)
  if (customBackground?.url) {
    const img = preloadCustomBackgroundImage(customBackground.url, onCustomImageReady);
    if (img) {
      const imgAspect = img.naturalWidth / Math.max(1, img.naturalHeight);
      const canvasAspect = w / Math.max(1, h);
      let drawW = w;
      let drawH = h;
      let dx = 0;
      let dy = 0;
      if (fitMode === 'fit') {
        if (imgAspect > canvasAspect) {
          drawW = w;
          drawH = w / imgAspect;
          dy = (h - drawH) / 2;
        } else {
          drawH = h;
          drawW = h * imgAspect;
          dx = (w - drawW) / 2;
        }
      } else if (imgAspect > canvasAspect) {
        drawH = h;
        drawW = h * imgAspect;
        dx = (w - drawW) / 2;
      } else {
        drawW = w;
        drawH = w / imgAspect;
        dy = (h - drawH) / 2;
      }
      ctx.drawImage(img, dx, dy, drawW, drawH);
      return;
    }
  }

  const unit = Math.min(w, h);
  const drift = Math.sin(localTime * 0.25) * (w * 0.015);

  if (backgroundId === 'greenScreen') {
    ctx.fillStyle = '#00B140';
    ctx.fillRect(0, 0, w, h);
    // Subtle studio horizon guide
    ctx.strokeStyle = 'rgba(255,255,255,0.12)';
    ctx.lineWidth = Math.max(1, h * 0.002);
    ctx.beginPath();
    ctx.moveTo(0, h * 0.84);
    ctx.lineTo(w, h * 0.84);
    ctx.stroke();
    return;
  }

  if (backgroundId === 'village') {
    const groundY = h * 0.78;
    ctx.fillStyle = fillLinearGrad(ctx, 0, 0, 0, groundY, [
      [0, '#38BDF8'],
      [0.65, '#BAE6FD'],
      [1, '#E0F2FE'],
    ]);
    ctx.fillRect(0, 0, w, groundY);

    // Warm sun
    ctx.fillStyle = '#FDE047';
    ctx.beginPath();
    ctx.arc(w * 0.84, h * 0.16, unit * 0.085, 0, Math.PI * 2);
    ctx.fill();

    drawCloud(ctx, w * 0.2 + drift, h * 0.16, unit / 520);
    drawCloud(ctx, w * 0.56 - drift * 0.7, h * 0.12, (unit / 520) * 0.82);

    // Rolling distant hills
    ctx.fillStyle = '#86EFAC';
    ctx.beginPath();
    ctx.moveTo(0, groundY);
    ctx.quadraticCurveTo(w * 0.24, groundY - h * 0.16, w * 0.52, groundY);
    ctx.quadraticCurveTo(w * 0.78, groundY - h * 0.19, w, groundY - h * 0.03);
    ctx.lineTo(w, groundY);
    ctx.closePath();
    ctx.fill();

    // Lush meadow grass
    ctx.fillStyle = fillLinearGrad(ctx, 0, groundY, 0, h, [
      [0, '#4ADE80'],
      [1, '#16A34A'],
    ]);
    ctx.fillRect(0, groundY, w, h - groundY);

    // Winding village dirt road
    ctx.fillStyle = '#EAB308';
    ctx.fillStyle = '#D9B382';
    ctx.beginPath();
    ctx.moveTo(w * 0.34, h);
    ctx.quadraticCurveTo(w * 0.44, h * 0.86, w * 0.48, groundY);
    ctx.lineTo(w * 0.57, groundY);
    ctx.quadraticCurveTo(w * 0.64, h * 0.86, w * 0.76, h);
    ctx.closePath();
    ctx.fill();

    // Village huts & trees
    drawVillageHutBg(ctx, w * 0.18, groundY + h * 0.03, w * 0.18, h * 0.24, '#FEF3C7', '#D97706');
    drawVillageHutBg(ctx, w * 0.8, groundY + h * 0.02, w * 0.15, h * 0.2, '#FFEDD5', '#B45309');
    drawCartoonTreeBg(ctx, w * 0.06, groundY + h * 0.04, h * 0.36);
    drawCartoonTreeBg(ctx, w * 0.92, groundY + h * 0.04, h * 0.34, '#4ADE80', '#16A34A');
    return;
  }

  if (backgroundId === 'market') {
    const groundY = h * 0.76;
    ctx.fillStyle = fillLinearGrad(ctx, 0, 0, 0, groundY, [
      [0, '#38BDF8'],
      [1, '#FEF3C7'],
    ]);
    ctx.fillRect(0, 0, w, groundY);
    drawCloud(ctx, w * 0.22 + drift, h * 0.14, unit / 540);
    drawCloud(ctx, w * 0.75 - drift, h * 0.16, (unit / 540) * 0.85);

    // Distant foliage & shops
    drawCartoonTreeBg(ctx, w * 0.06, groundY + h * 0.02, h * 0.32);
    drawCartoonTreeBg(ctx, w * 0.94, groundY + h * 0.02, h * 0.32, '#4ADE80', '#16A34A');

    // Market cobblestone ground
    ctx.fillStyle = fillLinearGrad(ctx, 0, groundY, 0, h, [
      [0, '#E7E5E4'],
      [1, '#A8A29E'],
    ]);
    ctx.fillRect(0, groundY, w, h - groundY);

    // Two vibrant market stalls with striped awnings
    const stalls = [
      { x: w * 0.25, w: w * 0.24, awning1: '#EF4444', awning2: '#FFFFFF', goods: '#F97316' },
      { x: w * 0.73, w: w * 0.24, awning1: '#16A34A', awning2: '#FEF08A', goods: '#EAB308' },
    ];
    for (const st of stalls) {
      const sx = st.x - st.w / 2;
      const topY = groundY - h * 0.3;
      const counterY = groundY - h * 0.11;
      // Support posts
      ctx.fillStyle = '#78350F';
      ctx.fillRect(sx + st.w * 0.06, topY, st.w * 0.05, groundY - topY);
      ctx.fillRect(sx + st.w * 0.89, topY, st.w * 0.05, groundY - topY);
      // Shop counter
      ctx.fillStyle = '#B45309';
      ctx.strokeStyle = '#451A03';
      ctx.lineWidth = Math.max(1.5, unit * 0.004);
      ctx.fillRect(sx + st.w * 0.04, counterY, st.w * 0.92, groundY - counterY);
      ctx.strokeRect(sx + st.w * 0.04, counterY, st.w * 0.92, groundY - counterY);
      // Fruit/produce baskets
      for (let b = 0; b < 3; b++) {
        ctx.fillStyle = b === 1 ? '#EF4444' : st.goods;
        ctx.beginPath();
        ctx.arc(sx + st.w * (0.24 + b * 0.26), counterY - h * 0.015, st.w * 0.085, Math.PI, 0);
        ctx.fill();
      }
      // Striped awning
      const stripes = 6;
      const sw = st.w / stripes;
      for (let k = 0; k < stripes; k++) {
        ctx.fillStyle = k % 2 === 0 ? st.awning1 : st.awning2;
        ctx.fillRect(sx + k * sw, topY, sw + 0.5, h * 0.085);
      }
      ctx.strokeStyle = '#78350F';
      ctx.strokeRect(sx, topY, st.w, h * 0.085);
    }
    return;
  }

  if (backgroundId === 'city') {
    const sidewalkY = h * 0.72;
    const roadY = h * 0.83;
    ctx.fillStyle = fillLinearGrad(ctx, 0, 0, 0, sidewalkY, [
      [0, '#0284C7'],
      [1, '#BAE6FD'],
    ]);
    ctx.fillRect(0, 0, w, sidewalkY);
    drawCloud(ctx, w * 0.2 + drift, h * 0.14, unit / 540);
    drawCloud(ctx, w * 0.72 - drift, h * 0.12, (unit / 540) * 0.8);

    // City skyline buildings
    const bldgs = [
      { fx: 0.03, fw: 0.16, fh: 0.48, col: '#475569' },
      { fx: 0.21, fw: 0.18, fh: 0.56, col: '#334155' },
      { fx: 0.42, fw: 0.17, fh: 0.44, col: '#64748B' },
      { fx: 0.61, fw: 0.19, fh: 0.58, col: '#1E293B' },
      { fx: 0.82, fw: 0.16, fh: 0.46, col: '#475569' },
    ];
    for (const b of bldgs) {
      const bx = w * b.fx;
      const bw = w * b.fw;
      const bh = h * b.fh;
      const by = sidewalkY - bh;
      ctx.fillStyle = b.col;
      ctx.fillRect(bx, by, bw, bh);
      // Warm glowing windows
      ctx.fillStyle = '#FEF08A';
      const cols = 3;
      const rows = 4;
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          ctx.fillRect(
            bx + bw * (0.16 + c * 0.26),
            by + bh * (0.12 + r * 0.19),
            bw * 0.15,
            bh * 0.1
          );
        }
      }
    }

    // Sidewalk & Asphalt road with dashed center stripes
    ctx.fillStyle = '#CBD5E1';
    ctx.fillRect(0, sidewalkY, w, roadY - sidewalkY);
    ctx.fillStyle = '#94A3B8';
    ctx.fillRect(0, roadY - h * 0.02, w, h * 0.02);
    ctx.fillStyle = '#334155';
    ctx.fillRect(0, roadY, w, h - roadY);

    ctx.fillStyle = '#FACC15';
    for (let sx = w * 0.06; sx < w * 0.96; sx += w * 0.16) {
      ctx.fillRect(sx, roadY + (h - roadY) * 0.45, w * 0.09, h * 0.018);
    }

    // Street lamps
    for (const lx of [w * 0.16, w * 0.84]) {
      ctx.strokeStyle = '#0F172A';
      ctx.lineWidth = Math.max(2.5, unit * 0.008);
      ctx.beginPath();
      ctx.moveTo(lx, sidewalkY + h * 0.02);
      ctx.lineTo(lx, sidewalkY - h * 0.24);
      ctx.lineTo(lx + (lx < w / 2 ? w * 0.04 : -w * 0.04), sidewalkY - h * 0.24);
      ctx.stroke();
      ctx.fillStyle = '#FDE047';
      ctx.beginPath();
      ctx.arc(lx + (lx < w / 2 ? w * 0.04 : -w * 0.04), sidewalkY - h * 0.22, unit * 0.018, 0, Math.PI * 2);
      ctx.fill();
    }
    return;
  }

  if (backgroundId === 'classroom') {
    const floorY = h * 0.78;
    // Cream wall
    ctx.fillStyle = fillLinearGrad(ctx, 0, 0, 0, floorY, [
      [0, '#FEF9C3'],
      [1, '#FDE68A'],
    ]);
    ctx.fillRect(0, 0, w, floorY);

    // Trim rail
    ctx.fillStyle = '#D97706';
    ctx.fillRect(0, floorY - h * 0.03, w, h * 0.03);

    // Wooden floor with plank lines
    ctx.fillStyle = fillLinearGrad(ctx, 0, floorY, 0, h, [
      [0, '#D97706'],
      [1, '#92400E'],
    ]);
    ctx.fillRect(0, floorY, w, h - floorY);
    ctx.strokeStyle = 'rgba(69, 26, 3, 0.28)';
    ctx.lineWidth = Math.max(1, h * 0.0025);
    for (let i = 1; i <= 4; i++) {
      const py = floorY + ((h - floorY) * i) / 5;
      ctx.beginPath();
      ctx.moveTo(0, py);
      ctx.lineTo(w, py);
      ctx.stroke();
    }

    // Large Green Chalkboard
    const bx = w * 0.24;
    const by = h * 0.13;
    const bw = w * 0.52;
    const bh = h * 0.44;
    ctx.fillStyle = '#78350F';
    ctx.beginPath();
    ctx.roundRect(bx - 8, by - 8, bw + 16, bh + 16, 10);
    ctx.fill();
    ctx.fillStyle = '#14532D';
    ctx.fillRect(bx, by, bw, bh);
    ctx.strokeStyle = 'rgba(255,255,255,0.6)';
    ctx.lineWidth = Math.max(1.5, unit * 0.004);
    ctx.font = `700 ${Math.round(unit * 0.055)}px "Outfit", sans-serif`;
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.textAlign = 'center';
    ctx.fillText('A B C   1 2 3', bx + bw * 0.5, by + bh * 0.45);
    ctx.font = `500 ${Math.round(unit * 0.034)}px "Plus Jakarta Sans", sans-serif`;
    ctx.fillStyle = '#FDE047';
    ctx.fillText('Good Morning Class!', bx + bw * 0.5, by + bh * 0.68);

    // Classroom Windows
    for (const wx of [w * 0.05, w * 0.82]) {
      const ww = w * 0.13;
      const wh = h * 0.34;
      ctx.fillStyle = '#BAE6FD';
      ctx.strokeStyle = '#78350F';
      ctx.lineWidth = Math.max(2, unit * 0.006);
      ctx.fillRect(wx, h * 0.15, ww, wh);
      ctx.strokeRect(wx, h * 0.15, ww, wh);
      ctx.beginPath();
      ctx.moveTo(wx + ww / 2, h * 0.15);
      ctx.lineTo(wx + ww / 2, h * 0.15 + wh);
      ctx.moveTo(wx, h * 0.15 + wh / 2);
      ctx.lineTo(wx + ww, h * 0.15 + wh / 2);
      ctx.stroke();
    }

    // Wall Clock
    const cx = w * 0.5;
    const cy = h * 0.068;
    const cr = unit * 0.042;
    ctx.fillStyle = '#FFFFFF';
    ctx.strokeStyle = '#1E293B';
    ctx.lineWidth = Math.max(2, cr * 0.16);
    ctx.beginPath();
    ctx.arc(cx, cy, cr, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx, cy - cr * 0.55);
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + cr * 0.45, cy + cr * 0.1);
    ctx.stroke();
    return;
  }

  if (backgroundId === 'office') {
    const floorY = h * 0.78;
    ctx.fillStyle = fillLinearGrad(ctx, 0, 0, 0, floorY, [
      [0, '#E2E8F0'],
      [1, '#CBD5E1'],
    ]);
    ctx.fillRect(0, 0, w, floorY);

    // Panoramic City Glass Window
    const wx = w * 0.16;
    const wy = h * 0.1;
    const ww = w * 0.68;
    const wh = h * 0.48;
    ctx.fillStyle = fillLinearGrad(ctx, 0, wy, 0, wy + wh, [
      [0, '#38BDF8'],
      [1, '#BAE6FD'],
    ]);
    ctx.fillRect(wx, wy, ww, wh);
    // Skyline buildings inside window
    const buildings = [0.12, 0.28, 0.42, 0.6, 0.76, 0.89];
    buildings.forEach((bxFrac, idx) => {
      const bw = ww * 0.11;
      const bh = wh * (0.35 + (idx % 3) * 0.18);
      ctx.fillStyle = idx % 2 === 0 ? '#64748B' : '#475569';
      ctx.fillRect(wx + ww * bxFrac - bw / 2, wy + wh - bh, bw, bh);
    });
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = Math.max(3, unit * 0.01);
    ctx.strokeRect(wx, wy, ww, wh);
    for (const frac of [0.33, 0.66]) {
      ctx.beginPath();
      ctx.moveTo(wx + ww * frac, wy);
      ctx.lineTo(wx + ww * frac, wy + wh);
      ctx.stroke();
    }

    // Modern tiled floor
    ctx.fillStyle = fillLinearGrad(ctx, 0, floorY, 0, h, [
      [0, '#94A3B8'],
      [1, '#64748B'],
    ]);
    ctx.fillRect(0, floorY, w, h - floorY);

    // Potted office plants
    for (const px of [w * 0.08, w * 0.92]) {
      ctx.fillStyle = '#B45309';
      ctx.fillRect(px - unit * 0.035, floorY - unit * 0.07, unit * 0.07, unit * 0.07);
      ctx.fillStyle = '#16A34A';
      ctx.beginPath();
      ctx.ellipse(px - unit * 0.02, floorY - unit * 0.13, unit * 0.025, unit * 0.07, -0.35, 0, Math.PI * 2);
      ctx.ellipse(px + unit * 0.02, floorY - unit * 0.13, unit * 0.025, unit * 0.07, 0.35, 0, Math.PI * 2);
      ctx.ellipse(px, floorY - unit * 0.15, unit * 0.022, unit * 0.08, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    return;
  }

  if (backgroundId === 'park') {
    const groundY = h * 0.75;
    ctx.fillStyle = fillLinearGrad(ctx, 0, 0, 0, groundY, [
      [0, '#0EA5E9'],
      [1, '#BAE6FD'],
    ]);
    ctx.fillRect(0, 0, w, groundY);
    drawCloud(ctx, w * 0.25 + drift, h * 0.15, unit / 520);
    drawCloud(ctx, w * 0.72 - drift, h * 0.18, (unit / 520) * 0.85);

    // Distant City Skyline silhouette
    [0.08, 0.18, 0.27, 0.68, 0.78, 0.88].forEach((fx, i) => {
      const bw = w * 0.08;
      const bh = h * (0.18 + (i % 3) * 0.07);
      ctx.fillStyle = '#94A3B8';
      ctx.fillRect(w * fx, groundY - bh, bw, bh);
    });

    // Grass + Paved Walkway
    ctx.fillStyle = '#22C55E';
    ctx.fillRect(0, groundY, w, h - groundY);
    ctx.fillStyle = '#E2E8F0';
    ctx.fillRect(0, h * 0.8, w, h * 0.14);

    // Park Fountain in center-back
    const fx = w * 0.5;
    const fy = groundY + h * 0.02;
    ctx.fillStyle = '#CBD5E1';
    ctx.strokeStyle = '#475569';
    ctx.lineWidth = Math.max(1.5, unit * 0.004);
    ctx.beginPath();
    ctx.ellipse(fx, fy, w * 0.11, h * 0.035, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#38BDF8';
    ctx.beginPath();
    ctx.ellipse(fx, fy - h * 0.005, w * 0.09, h * 0.024, 0, 0, Math.PI * 2);
    ctx.fill();
    // Water spout
    ctx.strokeStyle = '#7DD3FC';
    ctx.lineWidth = Math.max(2, unit * 0.008);
    ctx.beginPath();
    ctx.moveTo(fx, fy - h * 0.01);
    ctx.quadraticCurveTo(fx - w * 0.03, fy - h * 0.14, fx - w * 0.055, fy);
    ctx.moveTo(fx, fy - h * 0.01);
    ctx.quadraticCurveTo(fx + w * 0.03, fy - h * 0.14, fx + w * 0.055, fy);
    ctx.stroke();

    drawCartoonTreeBg(ctx, w * 0.1, groundY + h * 0.03, h * 0.34);
    drawCartoonTreeBg(ctx, w * 0.9, groundY + h * 0.03, h * 0.34);
    return;
  }

  if (backgroundId === 'livingRoom') {
    const floorY = h * 0.78;
    ctx.fillStyle = fillLinearGrad(ctx, 0, 0, 0, floorY, [
      [0, '#FFEDD5'],
      [1, '#FED7AA'],
    ]);
    ctx.fillRect(0, 0, w, floorY);

    // Hardwood floor + cozy rug
    ctx.fillStyle = '#92400E';
    ctx.fillRect(0, floorY, w, h - floorY);
    ctx.fillStyle = '#F59E0B';
    ctx.beginPath();
    ctx.ellipse(w * 0.5, h * 0.9, w * 0.32, h * 0.065, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#FEF3C7';
    ctx.beginPath();
    ctx.ellipse(w * 0.5, h * 0.9, w * 0.25, h * 0.045, 0, 0, Math.PI * 2);
    ctx.fill();

    // Framed Wall Painting
    ctx.fillStyle = '#78350F';
    ctx.fillRect(w * 0.4, h * 0.14, w * 0.2, h * 0.22);
    ctx.fillStyle = '#38BDF8';
    ctx.fillRect(w * 0.415, h * 0.16, w * 0.17, h * 0.18);
    ctx.fillStyle = '#22C55E';
    ctx.fillRect(w * 0.415, h * 0.27, w * 0.17, h * 0.07);

    // Curtained Window on Left
    ctx.fillStyle = '#BAE6FD';
    ctx.fillRect(w * 0.07, h * 0.14, w * 0.18, h * 0.36);
    ctx.fillStyle = '#E11D48';
    ctx.fillRect(w * 0.06, h * 0.13, w * 0.04, h * 0.4);
    ctx.fillRect(w * 0.22, h * 0.13, w * 0.04, h * 0.4);

    // Sofa Silhouette in background
    const sx = w * 0.32;
    const sy = floorY - h * 0.19;
    const sw = w * 0.36;
    const sh = h * 0.19;
    ctx.fillStyle = '#0F766E';
    ctx.strokeStyle = '#134E4A';
    ctx.lineWidth = Math.max(2, unit * 0.005);
    ctx.beginPath();
    ctx.roundRect(sx, sy, sw, sh, 14);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#14B8A6';
    ctx.beginPath();
    ctx.roundRect(sx + sw * 0.08, sy + sh * 0.35, sw * 0.84, sh * 0.45, 8);
    ctx.fill();
    return;
  }

  if (backgroundId === 'hospital') {
    const floorY = h * 0.78;
    ctx.fillStyle = fillLinearGrad(ctx, 0, 0, 0, floorY, [
      [0, '#ECFEFF'],
      [1, '#CFFAFE'],
    ]);
    ctx.fillRect(0, 0, w, floorY);
    ctx.fillStyle = '#06B6D4';
    ctx.fillRect(0, floorY - h * 0.03, w, h * 0.03);
    ctx.fillStyle = '#E2E8F0';
    ctx.fillRect(0, floorY, w, h - floorY);

    // Medical Cross Emblem
    const cx = w * 0.5;
    const cy = h * 0.24;
    const s = unit * 0.11;
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(cx, cy, s * 0.9, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#EF4444';
    ctx.fillRect(cx - s * 0.18, cy - s * 0.52, s * 0.36, s * 1.04);
    ctx.fillRect(cx - s * 0.52, cy - s * 0.18, s * 1.04, s * 0.36);

    // Privacy Curtain & Window
    ctx.fillStyle = '#BAE6FD';
    ctx.fillRect(w * 0.74, h * 0.15, w * 0.18, h * 0.34);
    ctx.fillStyle = '#38BDF8';
    ctx.fillRect(w * 0.06, h * 0.12, w * 0.16, h * 0.66);
    return;
  }

  if (backgroundId === 'forest') {
    const groundY = h * 0.77;
    ctx.fillStyle = fillLinearGrad(ctx, 0, 0, 0, groundY, [
      [0, '#0F766E'],
      [0.6, '#14B8A6'],
      [1, '#6EE7B7'],
    ]);
    ctx.fillRect(0, 0, w, groundY);

    // Diagonal sunbeams
    ctx.fillStyle = 'rgba(254, 249, 195, 0.16)';
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.moveTo(w * (0.15 + i * 0.26), 0);
      ctx.lineTo(w * (0.28 + i * 0.26), 0);
      ctx.lineTo(w * (0.45 + i * 0.22), groundY);
      ctx.lineTo(w * (0.25 + i * 0.22), groundY);
      ctx.closePath();
      ctx.fill();
    }

    // Pine silhouettes
    for (let i = 0; i < 7; i++) {
      const tx = w * (0.06 + i * 0.15);
      const th = h * (0.42 + (i % 2) * 0.12);
      ctx.fillStyle = i % 2 === 0 ? '#065F46' : '#047857';
      ctx.beginPath();
      ctx.moveTo(tx, groundY - th);
      ctx.lineTo(tx - w * 0.08, groundY);
      ctx.lineTo(tx + w * 0.08, groundY);
      ctx.closePath();
      ctx.fill();
    }

    ctx.fillStyle = fillLinearGrad(ctx, 0, groundY, 0, h, [
      [0, '#22C55E'],
      [1, '#14532D'],
    ]);
    ctx.fillRect(0, groundY, w, h - groundY);
    drawCartoonTreeBg(ctx, w * 0.12, groundY + h * 0.04, h * 0.42, '#16A34A', '#14532D');
    drawCartoonTreeBg(ctx, w * 0.88, groundY + h * 0.04, h * 0.4, '#22C55E', '#15803D');
    return;
  }

  if (backgroundId === 'stage') {
    const floorY = h * 0.78;
    ctx.fillStyle = fillLinearGrad(ctx, 0, 0, 0, floorY, [
      [0, '#1E1B4B'],
      [1, '#312E81'],
    ]);
    ctx.fillRect(0, 0, w, floorY);

    // Overhead spotlights
    ctx.fillStyle = 'rgba(253, 224, 71, 0.16)';
    for (const sx of [w * 0.32, w * 0.68]) {
      ctx.beginPath();
      ctx.moveTo(sx, 0);
      ctx.lineTo(sx - w * 0.18, floorY + h * 0.1);
      ctx.lineTo(sx + w * 0.18, floorY + h * 0.1);
      ctx.closePath();
      ctx.fill();
    }

    // Wooden Theater Stage Floor
    ctx.fillStyle = fillLinearGrad(ctx, 0, floorY, 0, h, [
      [0, '#B45309'],
      [1, '#78350F'],
    ]);
    ctx.fillRect(0, floorY, w, h - floorY);

    // Side & Top Red Velvet Curtains
    ctx.fillStyle = '#991B1B';
    ctx.fillRect(0, 0, w * 0.11, floorY + h * 0.04);
    ctx.fillRect(w * 0.89, 0, w * 0.11, floorY + h * 0.04);
    ctx.fillStyle = '#B91C1C';
    for (let i = 0; i < 8; i++) {
      ctx.beginPath();
      ctx.arc(w * (0.0625 + i * 0.125), 0, w * 0.075, 0, Math.PI);
      ctx.fill();
    }
    return;
  }

  // Sunny Beach
  const horizonY = h * 0.56;
  const sandY = h * 0.74;
  ctx.fillStyle = fillLinearGrad(ctx, 0, 0, 0, horizonY, [
    [0, '#0EA5E9'],
    [1, '#BAE6FD'],
  ]);
  ctx.fillRect(0, 0, w, horizonY);

  ctx.fillStyle = '#FDE047';
  ctx.beginPath();
  ctx.arc(w * 0.78, h * 0.18, unit * 0.09, 0, Math.PI * 2);
  ctx.fill();
  drawCloud(ctx, w * 0.25 + drift, h * 0.15, unit / 520);

  // Ocean
  ctx.fillStyle = fillLinearGrad(ctx, 0, horizonY, 0, sandY, [
    [0, '#0284C7'],
    [1, '#38BDF8'],
  ]);
  ctx.fillRect(0, horizonY, w, sandY - horizonY);

  // Golden Sand
  ctx.fillStyle = fillLinearGrad(ctx, 0, sandY, 0, h, [
    [0, '#FDE68A'],
    [1, '#F59E0B'],
  ]);
  ctx.fillRect(0, sandY, w, h - sandY);

  // Palm tree silhouette on left
  ctx.strokeStyle = '#78350F';
  ctx.lineWidth = Math.max(4, unit * 0.025);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(w * 0.09, sandY + h * 0.04);
  ctx.quadraticCurveTo(w * 0.11, h * 0.45, w * 0.16, h * 0.28);
  ctx.stroke();
  ctx.fillStyle = '#16A34A';
  for (let a = 0; a < 5; a++) {
    const ang = -Math.PI + a * 0.65;
    ctx.beginPath();
    ctx.ellipse(
      w * 0.16 + Math.cos(ang) * unit * 0.08,
      h * 0.28 + Math.sin(ang) * unit * 0.04,
      unit * 0.09,
      unit * 0.022,
      ang,
      0,
      Math.PI * 2
    );
    ctx.fill();
  }
}

export function getBackgroundThumbnailDataUrl(backgroundId: BackgroundId): string {
  const cached = bgThumbCache.get(backgroundId);
  if (cached) return cached;
  const canvas = document.createElement('canvas');
  canvas.width = 240;
  canvas.height = 135;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';
  draw2DBackground(ctx, canvas.width, canvas.height, backgroundId, null, 0);
  const url = canvas.toDataURL('image/png');
  bgThumbCache.set(backgroundId, url);
  return url;
}
