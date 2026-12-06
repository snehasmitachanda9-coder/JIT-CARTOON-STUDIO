import { Scene2D, SceneActor2D } from '../types/studio2d';

export const MIN_SCENE_DURATION = 1;
export const MAX_SCENE_DURATION = 180;

export function clampSceneDuration(sec: number): number {
  if (!Number.isFinite(sec)) return 6;
  const rounded = Math.round(sec * 10) / 10;
  return Math.max(MIN_SCENE_DURATION, Math.min(MAX_SCENE_DURATION, rounded));
}

const BENGALI_DIGITS: Record<string, string> = {
  '০': '0',
  '১': '1',
  '২': '2',
  '৩': '3',
  '৪': '4',
  '৫': '5',
  '৬': '6',
  '৭': '7',
  '৮': '8',
  '৯': '9',
};

export function normalizeDigits(text: string): string {
  return text.replace(/[০-৯]/g, (ch) => BENGALI_DIGITS[ch] ?? ch);
}

export function parsePromptDurationSeconds(prompt: string): {
  explicitSeconds: number | null;
  lengthHint: 'short' | 'medium' | 'long' | 'epic' | null;
} {
  const normalized = normalizeDigits(prompt).toLowerCase();

  // 1. Explicit seconds in English or Bangla (e.g. "15 seconds", "20s", "15-sec scene", "15 সেকেন্ড")
  const secMatch =
    /(?:^|[\s,(])(\d+(?:\.\d+)?)\s*(?:-|\s)*(?:seconds?|secs?|s\b|সেকেন্ডের|সেকেন্ড|সে\.?)(?=$|[\s,.)!?;।])/i.exec(
      normalized
    );
  if (secMatch) {
    const val = parseFloat(secMatch[1]);
    if (Number.isFinite(val) && val >= 1) {
      return {
        explicitSeconds: clampSceneDuration(val),
        lengthHint: val >= 20 ? 'epic' : val >= 12 ? 'long' : val <= 5 ? 'short' : 'medium',
      };
    }
  }

  // 2. Explicit minutes in English or Bangla (e.g. "1 minute", "1.5 mins", "1 মিনিট")
  const minMatch =
    /(?:^|[\s,(])(\d+(?:\.\d+)?)\s*(?:-|\s)*(?:minutes?|mins?|min\b|মিনিটের|মিনিট)(?=$|[\s,.)!?;।])/i.exec(
      normalized
    );
  if (minMatch) {
    const val = parseFloat(minMatch[1]);
    if (Number.isFinite(val) && val > 0) {
      const secs = clampSceneDuration(val * 60);
      return {
        explicitSeconds: secs,
        lengthHint: secs >= 20 ? 'epic' : 'long',
      };
    }
  }

  // 3. Qualitative story length hints (no explicit number)
  if (
    /\b(very\s+long|epic|detailed\s+story|full\s+story|complete\s+story|long\s+cartoon)\b|অনেক\s*ব[ড়ড়]\s*গল্প|বিস্তারিত\s*গল্প|পুরো\s*গল্প|দীর্ঘ\s*গল্প/.test(
      normalized
    )
  ) {
    return { explicitSeconds: null, lengthHint: 'epic' };
  }
  if (
    /\b(long\s+story|long\s+scene|extended|slowly|detailed)\b|ব[ড়ড়]\s*গল্প|লম্বা\s*গল্প|দীর্ঘ|আস্তে\s*আস্তে/.test(
      normalized
    )
  ) {
    return { explicitSeconds: null, lengthHint: 'long' };
  }
  if (/\b(short|quick|brief|fast\s+clip)\b|ছোট\s*গল্প|সংক্ষিপ্ত/.test(normalized)) {
    return { explicitSeconds: null, lengthHint: 'short' };
  }

  return { explicitSeconds: null, lengthHint: null };
}

/**
 * Computes natural walk/run duration (seconds) from normalized stage distance & speed.
 */
export function computeWalkDurationSec(
  fromX: number,
  fromY: number,
  toX: number,
  toY: number,
  speed = 1
): number {
  const dist = Math.hypot(toX - fromX, toY - fromY);
  if (!Number.isFinite(dist) || dist <= 0.015) return 0;
  const safeSpeed = Math.max(0.4, Math.min(3, speed || 1));
  const raw = dist / (0.14 * safeSpeed);
  return Number(Math.max(1.8, Math.min(60, raw)).toFixed(1));
}

export function computeActorRequiredEndTime(actor: SceneActor2D): number {
  let req = Math.max(0.5, actor.endTime ?? 6);
  const start = Math.max(0, actor.startTime ?? 0);

  if (actor.steps && actor.steps.length > 0) {
    for (const st of actor.steps) {
      if (typeof st.endTime === 'number' && Number.isFinite(st.endTime)) {
        req = Math.max(req, st.endTime);
      }
    }
    return Number(req.toFixed(1));
  }

  if (
    actor.hasMotionPath &&
    typeof actor.moveToX === 'number' &&
    typeof actor.moveToY === 'number'
  ) {
    const walkDur = computeWalkDurationSec(
      actor.x,
      actor.y,
      actor.moveToX,
      actor.moveToY,
      actor.speed
    );
    if (walkDur > 0) {
      req = Math.max(req, start + walkDur);
    }
  }

  return Number(req.toFixed(1));
}

/**
 * Expands a scene's duration cleanly while extending full-scene actor tracks and
 * camera shots, WITHOUT altering or compressing existing sequential `steps` timestamps.
 */
export function expandSceneDurationPreservingSteps(
  scene: Scene2D,
  targetDuration: number
): Scene2D {
  const oldDur = Math.max(MIN_SCENE_DURATION, scene.duration || 6);
  const nextDur = clampSceneDuration(Math.max(oldDur, targetDuration));

  const adjustedActors = scene.actors.map((actor) => {
    const stepMaxEnd =
      actor.steps && actor.steps.length > 0
        ? Math.max(...actor.steps.map((s) => s.endTime))
        : 0;
    const wasFullScene = actor.endTime >= oldDur - 0.15;
    const nextEnd = wasFullScene
      ? nextDur
      : Math.min(nextDur, Math.max(actor.endTime, stepMaxEnd));

    return {
      ...actor,
      startTime: Math.min(actor.startTime, Math.max(0, nextDur - 0.5)),
      endTime: Number(Math.max(actor.startTime + 0.5, nextEnd).toFixed(2)),
    };
  });

  const adjustedShots =
    scene.cameraShots && scene.cameraShots.length > 0
      ? scene.cameraShots.map((sh, idx, arr) =>
          idx === arr.length - 1 && sh.endTime >= oldDur - 0.2
            ? { ...sh, endTime: nextDur }
            : sh
        )
      : scene.cameraShots;

  return {
    ...scene,
    duration: nextDur,
    actors: adjustedActors,
    cameraShots: adjustedShots,
  };
}
