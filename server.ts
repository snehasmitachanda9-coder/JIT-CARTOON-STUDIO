import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function normalizeAiModelBlueprint(
  parsed: Record<string, unknown>,
  promptText: string
): Record<string, unknown> {
  const lower = promptText.toLowerCase();
  const rawStyle =
    parsed.style && typeof parsed.style === 'object'
      ? ({ ...(parsed.style as Record<string, unknown>) } as Record<string, unknown>)
      : ({} as Record<string, unknown>);

  const hasVehicleWord =
    /\b(car|bus|truck|cart|train|taxi|van|tractor|helicopter|chopper|plane|airplane|jet|boat|ship|rocket|spaceship|motorcycle|bicycle)\b/.test(
      lower
    );
  const hasHumanoidWord =
    /\b(boy|girl|kid|man|woman|hero|superhero|wizard|witch|king|queen|prince|princess|knight|soldier|warrior|astronaut|pirate|ninja|robot|chef|doctor|nurse|police|policeman|policewoman|cop|firefighter|farmer|teacher|angel|fairy|samurai|explorer)\b/.test(
      lower
    ) && !hasVehicleWord;

  if (hasHumanoidWord) {
    parsed.category = 'character';
    rawStyle.entityType = 'humanoid';
    const acc = new Set<string>(
      Array.isArray(rawStyle.accessories)
        ? rawStyle.accessories.map((v) => String(v))
        : []
    );

    if (/\bking\b/.test(lower) && !/\bqueen\b/.test(lower)) {
      rawStyle.archetype = 'king';
      rawStyle.headwear = 'crown';
      rawStyle.outfitStyle = 'robe';
      acc.add('cape');
      if (!/\b(boy|young|clean)\b/.test(lower)) acc.add('beard');
    } else if (/\bqueen\b/.test(lower)) {
      rawStyle.archetype = 'queen';
      rawStyle.headwear = 'crown';
      rawStyle.outfitStyle = 'robe';
      if (!rawStyle.hairStyle || rawStyle.hairStyle === 'short') rawStyle.hairStyle = 'long';
      acc.add('cape');
    } else if (/\bprincess\b/.test(lower)) {
      rawStyle.archetype = 'princess';
      rawStyle.headwear = 'tiara';
      rawStyle.outfitStyle = 'dress';
      acc.add('cape');
    } else if (/\bprince\b/.test(lower)) {
      rawStyle.archetype = 'prince';
      rawStyle.headwear = 'crown';
      rawStyle.outfitStyle = 'robe';
      acc.add('cape');
    } else if (/\b(soldier|knight|warrior|guard)\b/.test(lower)) {
      rawStyle.archetype = /\bknight\b/.test(lower) ? 'knight' : 'soldier';
      rawStyle.headwear = 'helmet';
      rawStyle.outfitStyle = 'armor';
      acc.add('gloves');
      if (/\bknight\b/.test(lower)) acc.add('cape');
    } else if (/\b(police|policeman|policewoman|cop)\b/.test(lower)) {
      rawStyle.archetype = 'police';
      rawStyle.headwear = 'policeCap';
      rawStyle.outfitStyle = 'uniform';
      acc.add('gloves');
    } else if (/\bwizard\b/.test(lower)) {
      rawStyle.archetype = 'wizard';
      rawStyle.headwear = 'wizardHat';
      rawStyle.outfitStyle = 'robe';
      acc.add('beard');
      acc.add('cape');
    } else if (/\b(superhero|super\s*hero)\b/.test(lower)) {
      rawStyle.archetype = 'superhero';
      rawStyle.outfitStyle = 'superhero';
      acc.add('cape');
      acc.add('mask');
      acc.add('gloves');
    }

    rawStyle.accessories = Array.from(acc);
    parsed.style = rawStyle;
  }

  return parsed;
}

function getGeminiClient(): GoogleGenAI | null {
  const key = (process.env.GEMINI_API_KEY || '').trim();
  if (!key || key === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey: key,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

const rawTtsKey = (process.env.GEMINI_API_KEY || '').trim();
const ttsAi =
  rawTtsKey && rawTtsKey !== 'MY_GEMINI_API_KEY'
    ? new GoogleGenAI({
        apiKey: rawTtsKey,
        apiVersion: 'v1beta',
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      })
    : null;

async function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error(`${label} timeout after ${ms}ms`)), ms);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

async function generateWithFallback(
  ai: GoogleGenAI,
  params: Omit<Parameters<GoogleGenAI['models']['generateContent']>[0], 'model'>
) {
  const models = ['gemini-2.5-flash', 'gemini-4-hydrogen', 'gemini-3.1-flash-lite'] as const;
  let lastError: unknown = null;
  for (let i = 0; i < models.length; i++) {
    const model = models[i];
    const timeoutMs = i === 0 ? 11000 : i === 1 ? 8000 : 12000;
    const reqConfig = params.config ? { ...params.config } : undefined;
    if (model === 'gemini-2.5-flash' && reqConfig && 'thinkingConfig' in reqConfig) {
      reqConfig.thinkingConfig = { thinkingBudget: 0 };
    }
    try {
      return await withTimeout(
        ai.models.generateContent({
          model,
          ...params,
          ...(reqConfig ? { config: reqConfig } : {}),
        }),
        timeoutMs,
        model
      );
    } catch (err: unknown) {
      lastError = err;
      const msg = err instanceof Error ? err.message : String(err);
      const low = msg.toLowerCase();
      const canFallback =
        i < models.length - 1 &&
        (msg.includes('503') ||
          msg.includes('429') ||
          msg.includes('404') ||
          msg.includes('400') ||
          low.includes('timeout') ||
          low.includes('unavailable') ||
          low.includes('high demand') ||
          low.includes('not found'));
      if (!canFallback) {
        throw err;
      }
    }
  }
  throw lastError instanceof Error ? lastError : new Error('All Gemini models failed');
}

async function startServer() {
  const app = express();
  const httpServer = http.createServer(app);
  app.use(express.json({ limit: '2mb' }));

  app.get('/api/health', (_req, res) => {
    const hasKey = Boolean(getGeminiClient());
    res.json({ ok: true, geminiConfigured: hasKey });
  });

  // 1. Prompt-to-3D Model & Character Builder
  app.post('/api/ai/generate-3d-model', async (req, res) => {
    const promptText =
      typeof req.body?.prompt === 'string' ? req.body.prompt.trim() : '';
    if (!promptText || promptText.length > 400) {
      res.status(400).json({ error: 'Please provide a prompt between 1 and 400 characters.' });
      return;
    }

    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        code: 'MISSING_API_KEY',
        error: 'GEMINI_API_KEY is not configured in Settings > Secrets.',
      });
      return;
    }

    try {
      const response = await generateWithFallback(ai, {
        contents: `Design a vibrant, high-detail Chibi-Pixar 3D cartoon model for: "${promptText}".
Return BOTH:
1) "style" metadata so our sculpted Chibi-Pixar 3D engine renders clean symmetrical faces (glossy eyes, nose, smiling lips) and iconic outfits/headwear:
   - entityType: "humanoid" (any person, king, queen, prince, princess, superhero, soldier, knight, police officer, wizard, witch, boy, girl, robot, astronaut, chef, doctor), "animal" (dog, cat, dragon, dino, lion, bird, monster, creature, unicorn), "vehicle" (car, police car, bus, truck, bike, boat, helicopter, airplane, spaceship, cart, train), or "prop" (standalone buildings, trees, furniture, castles, chests, swords).
   - archetype: concise role keyword ("king", "queen", "prince", "princess", "soldier", "knight", "police", "superhero", "wizard", "witch", "robot", "boy", "girl", "dragon", "dino", "lion", "car", "schoolBus", "policeCar", "helicopter", "airplane", "boat", "castle", etc.).
   - Role rules:
     * king / prince -> headwear "crown", outfitStyle "robe", accessories include "cape" (and "beard" for king)
     * queen -> headwear "crown", outfitStyle "robe", hairStyle "long", accessories include "cape"
     * princess -> headwear "tiara", outfitStyle "dress", hairStyle "long", accessories include "cape"
     * soldier / knight -> headwear "helmet", outfitStyle "armor", accessories include "gloves"
     * police officer -> entityType "humanoid", headwear "policeCap", outfitStyle "uniform"
     * wizard / witch -> headwear "wizardHat" or "witchHat", outfitStyle "robe", accessories include "cape"
     * superhero -> outfitStyle "superhero", accessories include "cape", "mask", "gloves"
   - hairStyle: one of "short", "spiky", "ponytail", "bob", "curly", "long", "bun" (for humanoids).
   - headwear: one of "none", "cap", "beanie", "crown", "tiara", "witchHat", "wizardHat", "helmet", "policeCap", "chefHat", "strawHat", "halo", "wreath".
   - outfitStyle: one of "tshirt", "hoodie", "jacket", "dress", "robe", "uniform", "overalls", "labcoat", "superhero", "armor", "saree".
   - primaryColor, secondaryColor, accentColor, skinColor, eyeColor, hairColor: vibrant #RRGGBB hex colors.
   - accessories: array chosen from ["cape", "backpack", "gloves", "glasses", "mask", "wings", "fairyWings", "angelWings", "beard", "moustache", "horns", "catEars", "bunnyEars", "stethoscope", "watch", "cargoPockets"].
2) "parts": 8 to 18 smooth modular 3D primitive parts (prefer sphere, cylinder, cone, torus; avoid harsh cubes) positioned accurately in meters (Y-up, ground Y=0, height ~1.4-2.2m) with accurate joint roles (torso, head, jaw, leftArm, rightArm, leftLeg, rightLeg, wheel, wing, tail, prop).`,
        config: {
          systemInstruction:
            'You are a lead Pixar-style 3D character & asset artist designing appealing, expressive cartoon models with rich color palettes and sculpted silhouettes.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              name: { type: Type.STRING, description: 'Short display name (max 28 chars).' },
              category: {
                type: Type.STRING,
                description: 'One of: character, creature, vehicle, prop',
              },
              style: {
                type: Type.OBJECT,
                properties: {
                  entityType: {
                    type: Type.STRING,
                    description: 'One of: humanoid, animal, vehicle, prop',
                  },
                  archetype: { type: Type.STRING },
                  hairStyle: {
                    type: Type.STRING,
                    description: 'One of: short, spiky, ponytail, bob, curly, long, bun',
                  },
                  headwear: {
                    type: Type.STRING,
                    description:
                      'One of: none, cap, beanie, crown, tiara, witchHat, wizardHat, helmet, policeCap, chefHat, strawHat, halo, wreath',
                  },
                  outfitStyle: {
                    type: Type.STRING,
                    description:
                      'One of: tshirt, hoodie, jacket, dress, robe, uniform, overalls, labcoat, superhero, armor, saree',
                  },
                  primaryColor: { type: Type.STRING },
                  secondaryColor: { type: Type.STRING },
                  accentColor: { type: Type.STRING },
                  skinColor: { type: Type.STRING },
                  eyeColor: { type: Type.STRING },
                  hairColor: { type: Type.STRING },
                  accessories: {
                    type: Type.ARRAY,
                    items: { type: Type.STRING },
                  },
                },
                required: ['entityType', 'primaryColor', 'secondaryColor', 'accentColor'],
              },
              parts: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    name: { type: Type.STRING },
                    geometry: {
                      type: Type.STRING,
                      description: 'One of: sphere, cylinder, cone, torus, box',
                    },
                    position: {
                      type: Type.ARRAY,
                      items: { type: Type.NUMBER },
                      description: '[x, y, z] in meters',
                    },
                    rotation: {
                      type: Type.ARRAY,
                      items: { type: Type.NUMBER },
                      description: '[rx, ry, rz] in radians',
                    },
                    scale: {
                      type: Type.ARRAY,
                      items: { type: Type.NUMBER },
                      description: '[sx, sy, sz] dimensions in meters',
                    },
                    color: { type: Type.STRING, description: 'Hex color like #EF4444' },
                    roughness: { type: Type.NUMBER },
                    metalness: { type: Type.NUMBER },
                    role: {
                      type: Type.STRING,
                      description:
                        'One of: torso, head, jaw, leftArm, rightArm, leftLeg, rightLeg, wheel, wing, tail, prop',
                    },
                  },
                  required: [
                    'name',
                    'geometry',
                    'position',
                    'rotation',
                    'scale',
                    'color',
                    'role',
                  ],
                },
              },
            },
            required: ['name', 'category', 'style', 'parts'],
          },
        },
      });

      const raw = (response.text || '{}').trim();
      const parsed = normalizeAiModelBlueprint(
        JSON.parse(raw) as Record<string, unknown>,
        promptText
      );
      res.json({ blueprint: parsed });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to generate 3D model';
      res.status(502).json({ error: msg });
    }
  });

  // 2. AI Story Writer (Multi-Scene Cartoon Script)
  app.post('/api/ai/generate-story', async (req, res) => {
    const idea = typeof req.body?.idea === 'string' ? req.body.idea.trim() : '';
    const language =
      req.body?.language === 'Bengali' || req.body?.language === 'Bilingual'
        ? req.body.language
        : 'English';

    if (!idea || idea.length > 500) {
      res.status(400).json({ error: 'Please provide a story idea between 1 and 500 characters.' });
      return;
    }

    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        code: 'MISSING_API_KEY',
        error: 'GEMINI_API_KEY is not configured in Settings > Secrets.',
      });
      return;
    }

    try {
      const response = await generateWithFallback(ai, {
        contents: `Write a lively, cinematic 3-scene 3D animated cartoon story based on: "${idea}".
Dialogue language: ${language}. (If Bengali, write natural expressive Bengali script; if Bilingual, mix friendly Bengali and English).
Available environments: village, classroom, park, palace, forest, studio.
Available lighting: day, sunset, night.
Available cast actorType + kind:
- character: boy, girl, teenager, woman, father, mother, son, daughter, kid, teacher, farmer, doctor, police, chef, grandpa, grandma, king, queen, prince, princess, fairy, angel, witch, wizard, superhero, robot.
- animal: dog, cat, rabbit, monkey, lion, tiger, elephant, horse, bird, fish.
- vehicle: car, schoolBus, bike, bicycle, tractor, helicopter, airplane, boat.
Available activities for characters: Idle, Walk, Run, Running & Chasing, Talk (Lip-Sync), Waving Hand (হাত নাড়ানো), Clapping (হাততালি), Pointing / Beckoning (ইশারা), Fighting, Playing Football, Playing Cricket, Swimming, Reading Books, Using Mobile Phone, Sleeping & Waking Up, Sit, Jump, Dance, Laugh, Cry, Eat, Farming/Digging, Medical Checkup, Cooking/Stirring, Magic Spell Cast, Royal Wave.
Available activities for animals: Idle, Walk, Run/Chase, Jump/Hop, Climb/Swing, Sit, Bark/Roar/Chirp, Wag Tail, Swim, Sleep & Wake Up, Fly.
Available activities for vehicles: Parked, Drive/Ride Forward, Honk/Lights Flash, Rotor Spin & Hover, Fly in Sky, Sail on Water.
Optional heldItem for characters (right hand): none, book, stick, gun, cricketBat, football, phone, magicWand, sword, scepter, bag, umbrella.
Available expressions: Happy, Sad, Surprised, Angry.
Available cameraPreset: wide, closeup, overShoulder, top.
Available cameraZoom: none, zoomIn, zoomOut.
Place 2 to 4 actors per scene on ground coordinates X in [-3.5, 3.5], Z in [-2.5, 2.5].`,
        config: {
          systemInstruction:
            'You are a creative 3D animation director crafting concise, lively multi-scene cartoon scripts.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              storyTitle: { type: Type.STRING },
              scenes: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    title: { type: Type.STRING },
                    environment: { type: Type.STRING },
                    lighting: { type: Type.STRING },
                    duration: { type: Type.NUMBER },
                    cameraPreset: { type: Type.STRING },
                    cameraZoom: { type: Type.STRING },
                    cast: {
                      type: Type.ARRAY,
                      items: {
                        type: Type.OBJECT,
                        properties: {
                          actorType: { type: Type.STRING },
                          kind: { type: Type.STRING },
                          name: { type: Type.STRING },
                          animation: { type: Type.STRING },
                          expression: { type: Type.STRING },
                          dialogue: { type: Type.STRING },
                          heldItem: { type: Type.STRING },
                          x: { type: Type.NUMBER },
                          z: { type: Type.NUMBER },
                          walkToX: { type: Type.NUMBER },
                          walkToZ: { type: Type.NUMBER },
                        },
                        required: [
                          'kind',
                          'name',
                          'animation',
                          'expression',
                          'dialogue',
                          'x',
                          'z',
                        ],
                      },
                    },
                  },
                  required: [
                    'title',
                    'environment',
                    'lighting',
                    'duration',
                    'cameraPreset',
                    'cameraZoom',
                    'cast',
                  ],
                },
              },
            },
            required: ['storyTitle', 'scenes'],
          },
        },
      });

      const raw = (response.text || '{}').trim();
      const parsed = JSON.parse(raw);
      res.json({ script: parsed });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to generate cartoon story';
      res.status(502).json({ error: msg });
    }
  });

  // 3. AI Director — Generate or Rebuild a Complete 2D Cartoon Scene (Bangla & English)
  app.post('/api/ai/direct-scene', async (req, res) => {
    const prompt = typeof req.body?.prompt === 'string' ? req.body.prompt.trim() : '';
    const selectedCharacterIds = Array.isArray(req.body?.selectedCharacterIds)
      ? req.body.selectedCharacterIds
          .filter((id: unknown): id is string => typeof id === 'string' && id.trim().length > 0)
          .slice(0, 8)
      : [];
    const existingCast: Array<{
      name?: string;
      actorType?: string;
      kind?: string;
      appearanceNote?: string;
    }> = Array.isArray(req.body?.existingCast)
      ? (req.body.existingCast as unknown[])
          .filter(
            (c): c is { name?: string; actorType?: string; kind?: string; appearanceNote?: string } =>
              Boolean(c && typeof c === 'object')
          )
          .slice(0, 8)
      : [];
    const variationSeed =
      typeof req.body?.variationSeed === 'number' && Number.isFinite(req.body.variationSeed)
        ? Math.max(0, Math.floor(req.body.variationSeed))
        : 0;
    const targetDuration =
      typeof req.body?.targetDuration === 'number' && Number.isFinite(req.body.targetDuration)
        ? Math.max(1, Math.min(180, req.body.targetDuration))
        : null;
    const previousSummary =
      typeof req.body?.previousSummary === 'string' ? req.body.previousSummary.trim().slice(0, 600) : '';

    if (!prompt || prompt.length > 1500) {
      res.status(400).json({ error: 'Please write a scene prompt between 1 and 1500 characters.' });
      return;
    }

    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        code: 'MISSING_API_KEY',
        error: 'GEMINI_API_KEY is not configured in Settings > Secrets.',
      });
      return;
    }

    const hasBengali = /[\u0980-\u09FF]/.test(prompt);
    const variationNotes =
      variationSeed > 0
        ? `REBUILD VARIATION #${variationSeed}: Generate a noticeably FRESH variation of the exact same prompt! Vary character X/Y positions, flipX facing directions, walk-path destinations, expressive facial expressions, camera framing, and fresh natural dialogue phrasing—while keeping every story event and selected character strictly true to the prompt.${
            previousSummary ? `\nAvoid repeating this previous layout & dialogue verbatim: ${previousSummary}` : ''
          }`
        : 'Create the clearest, liveliest animated staging matching EVERY detail of the prompt.';

    const durationInstruction = targetDuration
      ? `IMPORTANT: Set scene "duration" to EXACTLY ${targetDuration} seconds as requested by the user, and pace all actor "steps" and "cameraShots" smoothly from 0 to ${targetDuration}s.`
      : 'CRITICAL DYNAMIC DURATION RULE: Never force a 6-second cap! Calculate the natural scene "duration" (between 5 and 90 seconds) from the total time needed for every sequential action, walking distance, and full readable dialogue lines (for example 10s-28s for multi-phase or conversation stories). Ensure actor "steps" span [0, duration] cleanly.';

    const castInstruction =
      existingCast.length > 0
        ? `STRICT CAST PRESERVATION: The stage ALREADY contains these exact characters/props in order: ${existingCast
            .map(
              (c, idx) =>
                `#${idx + 1} "${String(c.name || 'Character')}" (${String(c.actorType || 'character')}:${String(c.kind || 'girl')}${c.appearanceNote ? `, look=${c.appearanceNote}` : ''})`
            )
            .join(', ')}. NEVER swap, replace, or turn two Girls into a Boy and Girl! Return the EXACT same actors in the exact same order.`
        : selectedCharacterIds.length > 0
          ? `STRICT SELECTED CAST: Use these EXACT character kinds in order (preserve duplicates such as two 'girl's!): ${selectedCharacterIds.join(', ')}. NEVER swap a selected kind for another.`
          : 'Detect EVERY character mentioned in the prompt (including plurals like "both girls" or "দুটি মেয়ে" = two "girl" actors, "detective", "grandpa", "woman", "farmer", etc.). Spawn the matching roles accurately and never insert unrelated characters.';

    try {
      const response = await generateWithFallback(ai, {
        contents: `Direct a lively 2D animated cartoon scene for this user prompt:
"${prompt}"

${castInstruction}
${durationInstruction}
${variationNotes}

Language & Story Rule: ${
          hasBengali
            ? 'The prompt uses Bengali. Write natural, expressive Bengali dialogue and scene title specifically about what is happening in THIS prompt.'
            : 'Write natural, expressive dialogue and scene title specifically about what is happening in THIS prompt. Never use generic filler phrases.'
        }

Strict allowed values:
- backgroundId: village, market, city, classroom, office, park, livingRoom, hospital, forest, stage, beach, greenScreen
- effects (optional array from): day, night, rain, snow, smoke, wind, ice, love, balloons, lightning, fire, confetti, sparkles
- character kinds (actorType="character"): boy, girl, studentBoy, studentGirl, teacher, teacherFemale, businessman, doctor, nurse, police, farmer, chef, shopkeeper, villagerMan, villagerWoman, kid, baby, grandfather, grandmother, superhero, princess, monster, lion, tiger, dog, cat, cow, horse, elephant, monkey, rabbit, goat, bear, deer, crocodile, snake, peacock, duck, parrot, bird, fish
- prop kinds (actorType="prop"): table, diningTable, chair, sofa, bed, tv, car, bus, bicycle, motorcycle, boat, villageHut, cityBuilding, tree, flower, phone, laptop, schoolBoard, foodPlate, teaCup, moneyBag, giftBox, football, umbrella, fireCamp
- activities: Idle, Walk, Run, Talk (Lip-Sync), Sit, Wave, Point, Stop / Hand-Raise, Dance, Jump, Eat, Drink, Sleep, Read Book, Write, Phone Call, Clap, Think, Scared / Shiver, Fight / Punch, Fall Down, Pray / Namaste, Drive, Exercise, Fly, Hug, Push, Swim, Cry, Laugh
- expressions: Happy, Sad, Angry, Laughing, Cry, Surprised, Scared, Love Eyes
- optional handItem object (when character holds something): { id: one of "none"|"phone"|"umbrella"|"bag"|"book"|"teaCup"|"stick"|"flower"|"mic"|"money"|"gift"|"torch"|"batSword", label: string, scale: 1, rotationDeg: 0 }
- optional camera object: { preset: "wide"|"closeup"|"panLeftToRight"|"panRightToLeft"|"zoomIn"|"zoomOut", zoom: 1.0..2.0, focusX: 0.1..0.9, focusY: 0.2..0.8, autoFocusSpeaker: boolean }
- optional cameraShots array: [{ startTime, endTime, preset, zoom, focusX, focusY }] for cinematic multi-shot pacing (e.g. wide shot during walk, closer shot during conversation or climax).
- Stage coordinate space & MANDATORY FRESH STAGING: x in [0.12, 0.88], y in [0.68, 0.89] (ground level ~0.82-0.86; flying bird/parrot uses y ~0.34, swimming fish/duck uses y ~0.80), scale in [0.82, 1.25], flipX false / facing="right" = facing right, flipX true / facing="left" = facing left. ALWAYS reset characters at t=0 onto the walkable road with generous horizontal separation (at least ~0.25-0.50 apart, e.g. character 1 at startX~0.20, character 2 at startX~0.76) — NEVER overlap two characters at t=0 and NEVER leave any character frozen in "Idle" when the prompt describes actions!
- CRITICAL CAUSE-AND-EFFECT STORY & PHYSICS CHOREOGRAPHY RULES:
  * NEVER treat an asymmetric action prompt (like "boy pushes girl" or "girl stops boy and slaps him") as symmetric! Always assign distinct roles: Subject (Actor who initiates) vs. Object (Target who receives and reacts), and populate explicit timeline "steps" for EVERY character mentioned in the prompt!
  * CONTACT-BEFORE-ACTION RULE: For ANY physical contact action (Stop, Push, Slap, Hit, Kick, Trip, Hug, Kiss, Give Item, Help Up), Actor MUST first have a "Walk" or "Run" keyframe closing distance to realistic contact proximity (~0.05 normalized horizontal gap from Target) BEFORE performing the contact pose!
  * SPATIAL & FACING RULES:
    - "stops" / "blocks" ("A girl stops a boy on the road"): Target walks along road ("Walk"), Actor steps into Target's path and performs pose="Stop / Hand-Raise" (expression="Angry" or "Sad"), Target halts ("Idle", expression="Surprised") facing Actor!
    - "from behind" / "পিছন থেকে": Target MUST start looking AWAY (facing="right" when to the right of Actor, back turned!) while Actor walks/runs up behind Target (startX~0.18 -> endX~0.56, facing="right") before pushing/hitting!
    - "face to face" / "মুখোমুখি": Characters face opposite directions looking directly at one another.
    - "chase" / "scared run away" / "runs away crying": Chaser runs behind with pose="Run", expression="Angry". Runner turns AWAY into the SAME facing direction and sprints ahead with pose="Run" and expression="Cry" (if crying/weeping) or "Scared"!
  * AUTOMATIC CAUSE-AND-EFFECT REACTIONS:
    - Slap / Hit (when prompt does NOT say falls down): Actor executes Walk -> Fight / Punch (expression="Angry", sfx="SLAP! 💥") -> Idle. Target recoils slightly (+0.055) with pose="Scared / Shiver" and expression="Surprised", then holds expression="Cry" (NEVER smiling "Happy"!). Do NOT make Target Fall Down unless falling down is requested.
    - Push / Kick / Trip (or Slap + "falls down"): Actor executes Walk/Run -> Push or Fight / Punch -> Idle (standing!). Target gets knocked back (+0.09..0.12) and IMMEDIATELY enters pose="Fall Down" (lying flat 90° on ground) with expression="Surprised" or "Scared" or "Cry"!
    - Help Up / Comfort / Apologize: If Target was pushed/fallen, Actor walks to Target and performs "Wave" or "Pray / Namaste", causing Target to transition from pose="Fall Down" back up to pose="Idle" with expression="Happy"!
    - Give Flower / Gift / Praise: Actor equips matching handItem, walks to contact distance, performs "Point"/"Wave", and Target smiles happily with "Clap" or "Laugh" and "Love Eyes"/"Laughing"!
    - Joke / Dance / Celebrate: Both actors perform synchronized "Laugh", "Dance", or "Clap"!
  * ROMANCE / MUTUAL AFFECTION ("kiss each other", "hug each other", "চুমু"): Opposite sides -> Walk to center (0.455 & 0.545) -> Hug (expression="Love Eyes", dialogue=""), effects includes "love", duration >= 9s.
  * MUTUAL ATTACK ("attack each other", "fight", "মারামারি"): Opposite sides -> Run to center -> Fight / Punch (expression="Angry"), duration >= 10s.
  * NEVER invent generic filler lines like "Let us take a closer look!" or "Tell me what happens next!". Keep mouths closed and dialogue="" during Walk, Run, Dance, Hug, and Idle unless speech is requested.
- CRITICAL SEQUENTIAL TIMELINE RULES ("steps" array of independent keyframes on EVERY actor):
  * ALWAYS populate "steps" chronologically spanning [0, duration] with NO gaps and NO teleporting (step[i].startX == step[i-1].endX)!
  * Each keyframe specifies { startTime, endTime, startX, endX, startY, endY, facing ("right"|"left"), pose, expression, dialogue, sfx (optional short impact text like "SLAP! 💥" or "THUD!") }.`,
        config: {
          systemInstruction:
            'You are the AI Cartoon Director for JIT 2D Cartoon Studio. Output crisp, deterministically sequenced 2D cartoon staging JSON obeying cause-and-effect physics, asymmetric Actor->Target choreography, contact-before-action timing, and exact spatial facing rules with zero markdown.',
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING, description: 'Short expressive scene title (max 28 chars).' },
              backgroundId: { type: Type.STRING },
              duration: { type: Type.NUMBER },
              effects: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              effectIntensity: { type: Type.NUMBER },
              camera: {
                type: Type.OBJECT,
                properties: {
                  preset: { type: Type.STRING },
                  zoom: { type: Type.NUMBER },
                  focusX: { type: Type.NUMBER },
                  focusY: { type: Type.NUMBER },
                  autoFocusSpeaker: { type: Type.BOOLEAN },
                },
              },
              cameraShots: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    startTime: { type: Type.NUMBER },
                    endTime: { type: Type.NUMBER },
                    preset: { type: Type.STRING },
                    zoom: { type: Type.NUMBER },
                    focusX: { type: Type.NUMBER },
                    focusY: { type: Type.NUMBER },
                  },
                },
              },
              actors: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    actorType: { type: Type.STRING },
                    kind: { type: Type.STRING },
                    name: { type: Type.STRING },
                    x: { type: Type.NUMBER },
                    y: { type: Type.NUMBER },
                    scale: { type: Type.NUMBER },
                    flipX: { type: Type.BOOLEAN },
                    activity: { type: Type.STRING },
                    expression: { type: Type.STRING },
                    dialogue: { type: Type.STRING },
                    hasMotionPath: { type: Type.BOOLEAN },
                    moveToX: { type: Type.NUMBER },
                    moveToY: { type: Type.NUMBER },
                    handItem: {
                      type: Type.OBJECT,
                      properties: {
                        id: { type: Type.STRING },
                        label: { type: Type.STRING },
                        scale: { type: Type.NUMBER },
                        rotationDeg: { type: Type.NUMBER },
                      },
                    },
                    startTime: { type: Type.NUMBER },
                    endTime: { type: Type.NUMBER },
                    steps: {
                      type: Type.ARRAY,
                      items: {
                        type: Type.OBJECT,
                        properties: {
                          startTime: { type: Type.NUMBER },
                          endTime: { type: Type.NUMBER },
                          startX: { type: Type.NUMBER },
                          endX: { type: Type.NUMBER },
                          startY: { type: Type.NUMBER },
                          endY: { type: Type.NUMBER },
                          facing: { type: Type.STRING },
                          pose: { type: Type.STRING },
                          expression: { type: Type.STRING },
                          dialogue: { type: Type.STRING },
                          sfx: { type: Type.STRING },
                        },
                        required: [
                          'startTime',
                          'endTime',
                          'startX',
                          'endX',
                          'facing',
                          'pose',
                        ],
                      },
                    },
                  },
                  required: [
                    'actorType',
                    'kind',
                    'name',
                    'x',
                    'y',
                    'flipX',
                    'activity',
                    'expression',
                    'dialogue',
                    'startTime',
                    'endTime',
                    'steps',
                  ],
                },
              },
            },
            required: ['title', 'backgroundId', 'duration', 'actors'],
          },
        },
      });

      const raw = (response.text || '{}').trim();
      const parsed = JSON.parse(raw) as Record<string, unknown>;
      res.json({ scene: parsed });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to direct 2D scene';
      res.status(502).json({ error: msg });
    }
  });

  // 4. AI Character Maker — Generate Custom Rigged 2D Human/Animal Model from Prompt (+ optional Reference Photo)
  app.post('/api/ai/create-character', async (req, res) => {
    const prompt = typeof req.body?.prompt === 'string' ? req.body.prompt.trim() : '';
    const rawRefImage =
      typeof req.body?.referenceImageDataUrl === 'string'
        ? req.body.referenceImageDataUrl.trim()
        : '';

    let inlineImage: { mimeType: string; data: string } | null = null;
    if (rawRefImage) {
      if (rawRefImage.length > 900_000) {
        res.status(400).json({ error: 'Reference image is too large (max ~650KB).' });
        return;
      }
      const match = /^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/=]+)$/.exec(rawRefImage);
      if (!match) {
        res.status(400).json({ error: 'Reference image must be a valid PNG, JPEG, or WebP data URL.' });
        return;
      }
      inlineImage = { mimeType: `image/${match[1]}`, data: match[2] };
    }

    if ((!prompt && !inlineImage) || prompt.length > 400) {
      res.status(400).json({ error: 'Please describe the character in 1 to 400 characters.' });
      return;
    }

    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        code: 'MISSING_API_KEY',
        error: 'GEMINI_API_KEY is not configured in Settings > Secrets.',
      });
      return;
    }

    try {
      const promptText = `Design a custom 2D rigged cartoon human OR animal character matching this Bangla/English prompt${inlineImage ? ' and the attached reference photo' : ''}:
"${prompt || 'Match the attached reference photo'}"

Return structured 2D character rig parameters so the character renders cleanly and distinctively on stage:
- name: short character display name matching the prompt/photo (max 22 chars)
- kind: closest base archetype or animal species from:
  * Humans: boy, girl, studentBoy, studentGirl, teacher, teacherFemale, businessman, doctor, nurse, police, farmer, chef, shopkeeper, villagerMan, villagerWoman, kid, baby, grandfather, grandmother, superhero, princess, monster
  * Animals: lion, tiger, dog, cat, cow, horse, elephant, monkey, rabbit, goat, bear, deer, crocodile, snake, peacock, duck, parrot, bird, fish
- handItemId: optional hand prop from: none, phone, umbrella, bag, book, teaCup, stick, flower, mic, money, gift, torch, batSword
- handItemLabel: short label for the hand prop
- appearance:
  * genderStyle: male | female | neutral
  * ageGroup: baby | kid | teen | adult | elder
  * headShape: round | oval | square | soft
  * skinColor: hex string (natural skin tone for human OR fur/feather/scale color for animal/monster)
  * hairStyle: short | spiky | parted | curly | long | braids | bun | bob | elderWhite | bald
  * hairColor: hex string
  * facialHair: none | mustache | fullBeard | whiteBeard
  * headwear: none | cap | policeCap | turban | chefHat | strawHat | nurseCap | crown | fedora | hijab | helmet | horns | wizardHat
  * eyewear: none | glasses | sunglasses
  * outfitStyle: casual | tshirtShorts | saree | panjabi | suit | trenchCoat | frock | uniform | doctorCoat | policeUniform | apron | farmer | royalGown | superhero | sherwani | dhotiKurta | armor
  * primaryColor: hex string (main outfit color OR animal coat/feather color requested!)
  * secondaryColor: hex string (pants/undershirt/blouse color)
  * trimColor: hex string (saree border / belt / tie / accent color)
  * shoeColor: hex string
  * bindi: boolean (true for traditional South Asian/village woman when fitting)
  * heightScale: number 0.65..1.4 (e.g. 1.2 for giant elephant, 0.85 for small rabbit)
  * bodyBuild: slim | average | athletic | stout | elder
  * veilStyle: none | ghomta | dupatta (use ghomta for village bride / traditional saree veil)
  * neckwear: none | tie | bowtie | scarf | goldNecklace | stethoscope
  * wrinkles: boolean (true for elder/grandfather/grandmother characters)
  * eyeShape: round | almond | wise
  * hasCape: boolean (true for king, royal, superhero, wizard, knight)
  * capeColor: hex string (flowing cape color)
  * hasWings: boolean (true for angel, fairy, dragon, winged monster)
  * wingColor: hex string`;

      const contents = inlineImage
        ? [{ text: promptText }, { inlineData: inlineImage }]
        : promptText;

      const response = await generateWithFallback(ai, {
        contents,
        config: {
          systemInstruction:
            'You are a character designer for a 2D cartoon studio. Output strictly valid JSON matching the schema so every character looks distinct and NEVER defaults to generic templates.',
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              name: { type: Type.STRING },
              kind: { type: Type.STRING },
              handItemId: { type: Type.STRING },
              handItemLabel: { type: Type.STRING },
              appearance: {
                type: Type.OBJECT,
                properties: {
                  genderStyle: { type: Type.STRING },
                  ageGroup: { type: Type.STRING },
                  headShape: { type: Type.STRING },
                  skinColor: { type: Type.STRING },
                  hairStyle: { type: Type.STRING },
                  hairColor: { type: Type.STRING },
                  facialHair: { type: Type.STRING },
                  headwear: { type: Type.STRING },
                  eyewear: { type: Type.STRING },
                  outfitStyle: { type: Type.STRING },
                  primaryColor: { type: Type.STRING },
                  secondaryColor: { type: Type.STRING },
                  trimColor: { type: Type.STRING },
                  shoeColor: { type: Type.STRING },
                  bindi: { type: Type.BOOLEAN },
                  heightScale: { type: Type.NUMBER },
                  bodyBuild: { type: Type.STRING },
                  veilStyle: { type: Type.STRING },
                  neckwear: { type: Type.STRING },
                  wrinkles: { type: Type.BOOLEAN },
                  eyeShape: { type: Type.STRING },
                  hasCape: { type: Type.BOOLEAN },
                  capeColor: { type: Type.STRING },
                  hasWings: { type: Type.BOOLEAN },
                  wingColor: { type: Type.STRING },
                },
                required: [
                  'genderStyle',
                  'ageGroup',
                  'headShape',
                  'skinColor',
                  'hairStyle',
                  'hairColor',
                  'facialHair',
                  'headwear',
                  'eyewear',
                  'outfitStyle',
                  'primaryColor',
                  'secondaryColor',
                  'trimColor',
                  'shoeColor',
                ],
              },
            },
            required: ['name', 'kind', 'appearance'],
          },
        },
      });

      const raw = (response.text || '{}').trim();
      const parsed = JSON.parse(raw) as Record<string, unknown>;
      res.json({ character: parsed });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to create character';
      res.status(502).json({ error: msg });
    }
  });

  // 4b. AI 2D Cartoon Model & Prop Sprite Generator (clean 2D vector style on isolated chroma backdrop)
  app.post('/api/ai/create-character-sprite', async (req, res) => {
    const prompt = typeof req.body?.prompt === 'string' ? req.body.prompt.trim() : '';
    const rawRefImage =
      typeof req.body?.referenceImageDataUrl === 'string'
        ? req.body.referenceImageDataUrl.trim()
        : '';

    let inlineImage: { mimeType: string; data: string } | null = null;
    if (rawRefImage) {
      if (rawRefImage.length > 900_000) {
        res.status(400).json({ error: 'Reference image is too large (max ~650KB).' });
        return;
      }
      const match = /^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/=]+)$/.exec(rawRefImage);
      if (!match) {
        res.status(400).json({ error: 'Reference image must be a valid PNG, JPEG, or WebP data URL.' });
        return;
      }
      inlineImage = { mimeType: `image/${match[1]}`, data: match[2] };
    }

    if ((!prompt && !inlineImage) || prompt.length > 400) {
      res.status(400).json({ error: 'Please describe the character or prop in 1 to 400 characters.' });
      return;
    }

    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        code: 'MISSING_API_KEY',
        error: 'GEMINI_API_KEY is not configured in Settings > Secrets.',
      });
      return;
    }

    try {
      // Step 1: Enrich & translate (Bangla/English -> rich 2D cartoon art-direction + archetype + clean display name)
      let visualBrief = prompt || 'Match the subject from the attached reference photo';
      let archetype: 'human' | 'animal' | 'bird' | 'monster' | 'prop' = 'human';
      let resolvedName = prompt ? prompt.slice(0, 24).trim() : 'AI Sprite';
      let hasGreenSubject = /\b(green|emerald|lime|dragon|crocodile|frog|snake|tree|forest|parrot|alien|hulk)\b|সবুজ|গাছ|টিয়া|কুমির|সাপ|ড্রাগন/i.test(
        prompt
      );

      if (prompt) {
        try {
          const enrichRes = await withTimeout(
            generateWithFallback(ai, {
              contents: `Expand this 2D cartoon character/prop request (English or Bengali) into concrete visual art direction for a 2D vector cartoon illustrator:
"${prompt}"`,
              config: {
                systemInstruction:
                  'Classify whether the prompt describes a human, animal, bird, monster, or prop (vehicle/object/building), produce a concise display name (<=22 chars), and expand every outfit, crown, turban, hijab, saree, weapon, wings, fur, wheels, and colors into clear English visual details.',
                thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
                responseMimeType: 'application/json',
                responseSchema: {
                  type: Type.OBJECT,
                  properties: {
                    shortName: { type: Type.STRING },
                    archetype: { type: Type.STRING },
                    visualBrief: { type: Type.STRING },
                    usesGreenColors: { type: Type.BOOLEAN },
                  },
                  required: ['shortName', 'archetype', 'visualBrief', 'usesGreenColors'],
                },
              },
            }),
            8000,
            'enrich-sprite-prompt'
          );
          const meta = JSON.parse((enrichRes.text || '{}').trim()) as {
            shortName?: string;
            archetype?: string;
            visualBrief?: string;
            usesGreenColors?: boolean;
          };
          if (typeof meta.visualBrief === 'string' && meta.visualBrief.trim().length > 8) {
            visualBrief = meta.visualBrief.trim();
          }
          if (typeof meta.shortName === 'string' && meta.shortName.trim()) {
            resolvedName = meta.shortName.trim().slice(0, 24);
          }
          if (
            meta.archetype === 'human' ||
            meta.archetype === 'animal' ||
            meta.archetype === 'bird' ||
            meta.archetype === 'monster' ||
            meta.archetype === 'prop'
          ) {
            archetype = meta.archetype;
          }
          if (typeof meta.usesGreenColors === 'boolean') {
            hasGreenSubject = hasGreenSubject || meta.usesGreenColors;
          }
        } catch {
          // Continue smoothly using original prompt as visualBrief
        }
      }

      // Use #00FF00 chroma green unless subject itself is green (then use #FFFFFF pure white)
      const backdropDesc = hasGreenSubject
        ? '100% pure solid flat #FFFFFF pure white studio background'
        : '100% pure solid flat #00FF00 bright chroma green screen studio background (do NOT use green anywhere on the subject)';

      const poseGuide =
        archetype === 'prop'
          ? 'Show ONE complete side-three-quarter view object/vehicle cleanly uncropped from edge to edge.'
          : archetype === 'animal' || archetype === 'bird'
            ? 'Show ONE complete full-body cute 2D cartoon animal/bird standing side-three-quarter facing right, all paws/feet/wings completely visible.'
            : 'Show ONE complete standing full-body 2D cartoon figure from top of head/crown/hat down to shoes/feet (nothing cropped out), facing slightly three-quarter front-right with clear arms, hands, torso, and legs slightly separated for 2D animation.';

      const spriteInstruction = `Create a single clean 2D vector-style cartoon illustration matching:
"${visualBrief}"${inlineImage ? ' (matching the attached reference photo)' : ''}

ART STYLE & RIGGING COMPLIANCE:
- Crisp dark ink outlines (#1E293B), smooth cel-shaded flat 2D cartoon colors (NOT photorealistic 3D), expressive cartoon eyes/face, clean silhouette matching a modern 2D animation studio.
- ${poseGuide}
- CRITICAL BACKGROUND RULE: Center the subject on a ${backdropDesc} with ZERO scenery, ZERO floor shadow, ZERO reflections, ZERO glow, ZERO gradient, ZERO text, ZERO watermarks, ZERO borders, and ZERO extra items.`;

      const contents = inlineImage
        ? { parts: [{ inlineData: inlineImage }, { text: spriteInstruction }] }
        : { parts: [{ text: spriteInstruction }] };

      const response = await withTimeout(
        ai.models.generateContent({
          model: 'gemini-2.5-flash-image',
          contents,
          config: {
            imageConfig: { aspectRatio: '1:1' },
          },
        }),
        28000,
        'gemini-2.5-flash-image'
      );

      let imageDataUrl = '';
      for (const part of response.candidates?.[0]?.content?.parts ?? []) {
        if (part.inlineData?.data) {
          const mime = part.inlineData.mimeType || 'image/png';
          imageDataUrl = `data:${mime};base64,${part.inlineData.data}`;
          break;
        }
      }

      if (!imageDataUrl) {
        res.status(502).json({ error: 'Image model returned no sprite output.' });
        return;
      }

      res.json({
        imageDataUrl,
        name: resolvedName,
        archetype,
        source: 'gemini-image',
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to paint character sprite';
      res.status(502).json({ error: msg });
    }
  });

  // 5. Multi-Language Character Voiceover TTS (Bengali, English, Hindi via gemini-3.8-flash-lite-tts)
  app.post('/api/ai/tts', async (req, res) => {
    const text = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
    if (!text || text.length > 500) {
      res.status(400).json({ error: 'Please provide dialogue text between 1 and 500 characters.' });
      return;
    }

    if (!ttsAi) {
      res.status(503).json({
        code: 'MISSING_API_KEY',
        error: 'GEMINI_API_KEY is not configured in Settings > Secrets.',
      });
      return;
    }

    const language =
      req.body?.language === 'bn' || req.body?.language === 'hi' || req.body?.language === 'en'
        ? (req.body.language as 'bn' | 'hi' | 'en')
        : /[\u0980-\u09FF]/.test(text)
          ? 'bn'
          : /[\u0900-\u097F]/.test(text)
            ? 'hi'
            : 'en';

    const persona =
      req.body?.persona === 'male' ||
      req.body?.persona === 'female' ||
      req.body?.persona === 'child' ||
      req.body?.persona === 'elder'
        ? (req.body.persona as 'male' | 'female' | 'child' | 'elder')
        : 'male';

    const speed =
      typeof req.body?.speed === 'number' && Number.isFinite(req.body.speed)
        ? Math.max(0.7, Math.min(1.4, req.body.speed))
        : 1.0;

    const pitch =
      typeof req.body?.pitch === 'number' && Number.isFinite(req.body.pitch)
        ? Math.max(0.65, Math.min(1.45, req.body.pitch))
        : 1.0;

    const voiceMap: Record<'male' | 'female' | 'child' | 'elder', string> = {
      male: 'Puck',
      female: 'Kore',
      child: 'Zephyr',
      elder: 'Fenrir',
    };
    const voiceName = voiceMap[persona];

    const langDesc =
      language === 'bn'
        ? 'natural Bengali (বাংলা) pronunciation'
        : language === 'hi'
          ? 'natural Hindi (हिन्दी) pronunciation'
          : 'clear natural English pronunciation';

    const personaDesc =
      persona === 'female'
        ? 'warm expressive adult female cartoon character'
        : persona === 'child'
          ? 'bright energetic young child cartoon character, youthful higher pitch'
          : persona === 'elder'
            ? 'gentle wise elderly grandfather or grandmother cartoon storyteller, deeper warm tone'
            : 'clear expressive adult male cartoon character';

    const paceDesc =
      speed < 0.88
        ? 'spoken slowly and clearly'
        : speed > 1.14
          ? 'spoken briskly and energetically'
          : 'spoken at a natural conversational cartoon pace';

    const pitchDesc =
      pitch > 1.15
        ? 'with a higher playful pitch'
        : pitch < 0.85
          ? 'with a deeper resonant tone'
          : '';

    const stylePrompt = `${personaDesc} with ${langDesc}, ${paceDesc}${pitchDesc ? `, ${pitchDesc}` : ''}. Speak only the exact written dialogue word-for-word.`;

    try {
      const response = await withTimeout(
        ttsAi.models.generateContent({
          model: 'gemini-3.8-flash-lite-tts',
          contents: [
            {
              role: 'user',
              parts: [
                {
                  text,
                  speechMetadata: {
                    style: stylePrompt,
                  },
                },
              ],
            },
          ],
          config: {
            responseModalities: ['AUDIO'],
            speechConfig: {
              voiceConfig: {
                prebuiltVoiceConfig: { voiceName },
              },
            },
          },
        }),
        14000,
        'gemini-3.8-flash-lite-tts'
      );

      const inlinePart = response.candidates?.[0]?.content?.parts?.find(
        (p) => p.inlineData?.data
      );
      const base64Audio = inlinePart?.inlineData?.data;
      if (!base64Audio) {
        res.status(502).json({ error: 'TTS model returned no audio data.' });
        return;
      }

      const mimeType = inlinePart?.inlineData?.mimeType || 'audio/wav';
      res.json({
        audioDataUrl: `data:${mimeType};base64,${base64Audio}`,
        mimeType,
        voiceName,
        language,
        persona,
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to synthesize voiceover';
      res.status(502).json({ error: msg });
    }
  });

  // Vite middleware (dev) or static dist serving (prod)
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        allowedHosts: true,
        hmr: { server: httpServer },
        ws: { server: httpServer },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found');
      }
    });
  }

  const port = Number(process.env.PORT || 3000);
  httpServer.listen(port, '0.0.0.0', () => {
    console.log(`JIT 3D Cartoon Studio server running on http://0.0.0.0:${port}`);
  });
}

void startServer();
