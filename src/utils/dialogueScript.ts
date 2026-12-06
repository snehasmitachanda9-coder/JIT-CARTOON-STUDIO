import {
  DialogueLanguage,
  DialogueTurn2D,
  Scene2D,
  SceneActor2D,
  VoicePersona,
} from '../types/studio2d';
import { clampSceneDuration } from './sceneDuration';

export const DIALOGUE_LANGUAGES: Array<{
  id: DialogueLanguage;
  label: string;
  nativeLabel: string;
  bcp47: string;
}> = [
  { id: 'bn', label: 'Bengali', nativeLabel: 'বাংলা', bcp47: 'bn-IN' },
  { id: 'en', label: 'English', nativeLabel: 'English', bcp47: 'en-IN' },
  { id: 'hi', label: 'Hindi', nativeLabel: 'हिन्दी', bcp47: 'hi-IN' },
];

export const VOICE_PERSONAS: Array<{
  id: VoicePersona;
  label: string;
  bnLabel: string;
  defaultPitch: number;
  defaultSpeed: number;
}> = [
  { id: 'male', label: 'Male', bnLabel: 'পুরুষ', defaultPitch: 0.94, defaultSpeed: 1.0 },
  { id: 'female', label: 'Female', bnLabel: 'মহিলা', defaultPitch: 1.15, defaultSpeed: 1.0 },
  { id: 'child', label: 'Child', bnLabel: 'বাচ্চা', defaultPitch: 1.34, defaultSpeed: 1.06 },
  { id: 'elder', label: 'Elder', bnLabel: 'বৃদ্ধ', defaultPitch: 0.8, defaultSpeed: 0.9 },
];

export function detectScriptLanguage(
  text: string,
  fallback: DialogueLanguage = 'en'
): DialogueLanguage {
  if (/[\u0980-\u09FF]/.test(text)) return 'bn';
  if (/[\u0900-\u097F]/.test(text)) return 'hi';
  return fallback;
}

export function guessPersonaFromActor(actor?: SceneActor2D | null): VoicePersona {
  if (!actor) return 'male';
  const k = actor.kind;
  const hairStyle = actor.appearance?.hairStyle;
  const facialHair = actor.appearance?.facialHair;
  const ageGroup = actor.appearance?.ageGroup;
  const genderStyle = actor.appearance?.genderStyle;

  if (
    ageGroup === 'elder' ||
    k === 'grandfather' ||
    k === 'grandmother' ||
    facialHair === 'whiteBeard'
  ) {
    if (k === 'grandmother' || genderStyle === 'female') {
      return 'elder';
    }
    return 'elder';
  }
  if (ageGroup === 'baby' || ageGroup === 'kid' || k === 'baby' || k === 'kid') {
    return 'child';
  }
  if (
    genderStyle === 'female' ||
    k === 'girl' ||
    k === 'studentGirl' ||
    k === 'teacherFemale' ||
    k === 'villagerWoman' ||
    k === 'nurse' ||
    k === 'princess' ||
    hairStyle === 'long' ||
    hairStyle === 'bun' ||
    hairStyle === 'braids'
  ) {
    return 'female';
  }
  return 'male';
}

export function getPersonaDefaults(persona: VoicePersona): {
  pitch: number;
  speed: number;
} {
  const meta = VOICE_PERSONAS.find((p) => p.id === persona) || VOICE_PERSONAS[0];
  return { pitch: meta.defaultPitch, speed: meta.defaultSpeed };
}

export function buildTurnAudioSignature(
  turn: Pick<DialogueTurn2D, 'text' | 'language' | 'persona' | 'speed' | 'pitch'>
): string {
  return `${turn.language}|${turn.persona}|${turn.speed.toFixed(2)}|${turn.pitch.toFixed(2)}|${turn.text.trim()}`;
}

export function estimateTurnDurationSec(
  text: string,
  speed = 1,
  actualAudioDurationSec?: number
): number {
  const safeSpeed = Math.max(0.7, Math.min(1.4, speed || 1));
  if (
    typeof actualAudioDurationSec === 'number' &&
    Number.isFinite(actualAudioDurationSec) &&
    actualAudioDurationSec > 0.3
  ) {
    return Number(Math.max(1.2, actualAudioDurationSec + 0.25).toFixed(1));
  }
  const clean = text.trim();
  if (!clean) return 2.4;
  const words = clean.split(/\s+/).filter(Boolean).length;
  const charFactor = clean.length / 13.5;
  const base = Math.max(words * 0.42, charFactor) + 0.85;
  return Number(Math.max(1.8, Math.min(30.0, base / safeSpeed)).toFixed(1));
}

export function recalculateDialogueTurnTimings(
  turns: DialogueTurn2D[],
  currentSceneDuration: number,
  durationByTurnId?: Record<string, number>
): { turns: DialogueTurn2D[]; nextSceneDuration: number } {
  let cursor = 0;
  const updated = turns.map((t) => {
    const audioDur = durationByTurnId?.[t.id];
    const span = estimateTurnDurationSec(t.text, t.speed, audioDur);
    const startTime = Number(cursor.toFixed(2));
    const endTime = Number((cursor + span).toFixed(2));
    cursor = endTime;
    return {
      ...t,
      startTime,
      endTime,
    };
  });

  const maxTurnEnd = updated.length > 0 ? updated[updated.length - 1].endTime : 0;
  const nextSceneDuration = clampSceneDuration(
    Math.max(currentSceneDuration, Math.ceil(maxTurnEnd * 10) / 10)
  );

  return { turns: updated, nextSceneDuration };
}

export function createNextDialogueTurn(
  scene: Scene2D,
  preferredActorId?: string | null
): DialogueTurn2D {
  const existing = scene.dialogueTurns || [];
  const charActors = scene.actors.filter((a) => a.actorType === 'character');
  const pool = charActors.length > 0 ? charActors : scene.actors;

  // Alternate speakers automatically on back-and-forth turns when adding!
  let chosenActor: SceneActor2D | undefined;
  if (preferredActorId && existing.length === 0) {
    chosenActor = pool.find((a) => a.id === preferredActorId);
  }
  if (!chosenActor && pool.length > 0) {
    const lastTurn = existing[existing.length - 1];
    if (lastTurn && pool.length > 1) {
      const lastIdx = pool.findIndex((a) => a.id === lastTurn.actorId);
      chosenActor = pool[(lastIdx + 1) % pool.length];
    } else if (preferredActorId) {
      chosenActor = pool.find((a) => a.id === preferredActorId) || pool[0];
    } else {
      chosenActor = pool[0];
    }
  }

  const prevLang: DialogueLanguage =
    existing[existing.length - 1]?.language || 'bn';
  const persona = guessPersonaFromActor(chosenActor);
  const { pitch, speed } = getPersonaDefaults(persona);
  const lastEnd = existing.length > 0 ? existing[existing.length - 1].endTime : 0;

  return {
    id: `turn-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    actorId: chosenActor?.id || '',
    language: prevLang,
    persona,
    speed,
    pitch,
    text: '',
    showBubble: true,
    closeUpZoom: false,
    startTime: Number(lastEnd.toFixed(2)),
    endTime: Number((lastEnd + 2.4).toFixed(2)),
    audioUrl: null,
    audioSignature: '',
  };
}

export function findActiveDialogueTurn(
  turns: DialogueTurn2D[] | undefined,
  localTime: number
): DialogueTurn2D | null {
  if (!turns || turns.length === 0) return null;
  for (let i = 0; i < turns.length; i++) {
    const t = turns[i];
    const isLast = i === turns.length - 1;
    if (
      localTime >= t.startTime - 0.001 &&
      (isLast ? localTime <= t.endTime + 0.02 : localTime < t.endTime)
    ) {
      return t;
    }
  }
  return null;
}

export async function requestNeuralTtsWav(params: {
  text: string;
  language: DialogueLanguage;
  persona: VoicePersona;
  speed: number;
  pitch: number;
}): Promise<{ audioDataUrl: string }> {
  const res = await fetch('/api/ai/tts', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  const data = (await res.json().catch(() => null)) as {
    audioDataUrl?: string;
    error?: string;
  } | null;
  if (!res.ok || !data?.audioDataUrl) {
    throw new Error(data?.error || `TTS error (${res.status})`);
  }
  return { audioDataUrl: data.audioDataUrl };
}
