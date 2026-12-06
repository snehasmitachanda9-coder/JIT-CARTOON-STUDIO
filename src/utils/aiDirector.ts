import {
  ActorHandItem2D,
  ActorStep2D,
  Animation2DState,
  BACKGROUND_META,
  BackgroundId,
  BuiltinHandItemId,
  CameraShot2D,
  CameraShotPreset,
  CHARACTER_2D_META,
  CHARACTER_ANIMATIONS_2D,
  CHARACTER_KINDS_LIST,
  Character2DKind,
  EFFECTS_2D_META,
  Effect2DId,
  EXPRESSIONS_2D,
  Expression2D,
  HAND_ITEMS_META,
  PROP_2D_META,
  PROP_KINDS_LIST,
  Prop2DKind,
  Scene2D,
  SceneActor2D,
  SceneCamera2D,
} from '../types/studio2d';
import { estimateTurnDurationSec } from './dialogueScript';
import {
  clampSceneDuration,
  computeWalkDurationSec,
  MAX_SCENE_DURATION,
  parsePromptDurationSeconds,
} from './sceneDuration';

const VALID_BGS = new Set<string>(Object.keys(BACKGROUND_META));
const VALID_CHARS = new Set<string>(CHARACTER_KINDS_LIST);
const VALID_PROPS = new Set<string>(PROP_KINDS_LIST);
const VALID_ACTIVITIES = new Set<string>(CHARACTER_ANIMATIONS_2D);
const VALID_EXPRESSIONS = new Set<string>(EXPRESSIONS_2D);
const VALID_EFFECTS = new Set<string>(EFFECTS_2D_META.map((e) => e.id));
const VALID_HAND_ITEMS = new Set<string>(HAND_ITEMS_META.map((h) => h.id));

function parseAiHandItem(rawItem: unknown): ActorHandItem2D | null {
  if (!rawItem || typeof rawItem !== 'object') return null;
  const obj = rawItem as Record<string, unknown>;
  const id = String(obj.id || '').trim();
  if (!id || id === 'none' || !VALID_HAND_ITEMS.has(id)) return null;
  const meta = HAND_ITEMS_META.find((m) => m.id === id);
  return {
    id: id as BuiltinHandItemId,
    label:
      typeof obj.label === 'string' && obj.label.trim()
        ? obj.label.trim().slice(0, 24)
        : meta?.label || id,
    scale:
      typeof obj.scale === 'number' && Number.isFinite(obj.scale)
        ? clamp(obj.scale, 0.4, 2.2)
        : 1,
    rotationDeg:
      typeof obj.rotationDeg === 'number' && Number.isFinite(obj.rotationDeg)
        ? clamp(obj.rotationDeg, -180, 180)
        : 0,
  };
}

function detectHandItemFromPrompt(prompt: string): ActorHandItem2D | null {
  const s = prompt.toLowerCase();
  const rules: Array<{ id: BuiltinHandItemId; label: string; re: RegExp }> = [
    { id: 'umbrella', label: 'Umbrella', re: /\bumbrella\b|ছাতা/ },
    {
      id: 'phone',
      label: 'Phone',
      re: /\b(phone|mobile|smartphone|call)\b|ফোন|মোবাইল/,
    },
    { id: 'bag', label: 'Bag', re: /\b(bag|backpack|schoolbag)\b|ব্যাগ/ },
    { id: 'book', label: 'Book', re: /\b(book|notebook|study)\b|বই/ },
    { id: 'teaCup', label: 'Tea Cup', re: /\b(tea|cup|coffee)\b|চা|কাপ/ },
    { id: 'stick', label: 'Stick', re: /\b(stick|cane|staff)\b|লাঠি/ },
    { id: 'flower', label: 'Flower', re: /\b(flower|rose|bouquet)\b|ফুল|গোলাপ/ },
    { id: 'mic', label: 'Mic', re: /\b(mic|microphone|sing)\b|মাইক|গান/ },
    {
      id: 'money',
      label: 'Money',
      re: /\b(money|cash|dollar|taka)\b|টাকা|পয়সা|পয়সা/,
    },
    { id: 'gift', label: 'Gift', re: /\b(gift|present|box)\b|উপহার|গিফট/ },
    { id: 'torch', label: 'Torch', re: /\b(torch|flashlight|lantern)\b|টর্চ|আলো/ },
    {
      id: 'batSword',
      label: 'Bat/Sword',
      re: /\b(bat|cricket|sword)\b|ব্যাট|তলোয়ার|তলোয়ার/,
    },
  ];
  for (const r of rules) {
    if (r.re.test(s)) {
      return { id: r.id, label: r.label, scale: 1, rotationDeg: 0 };
    }
  }
  return null;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function uid(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

export interface DirectSceneRequest {
  prompt: string;
  selectedCharacterIds: string[];
  variationSeed: number;
  targetDuration?: number;
  previousSummary?: string;
  existingStageActors?: SceneActor2D[];
}

export function summarizeSceneForRebuild(scene: Scene2D): string {
  const actorNotes = scene.actors
    .filter((a) => a.kind !== 'customSprite')
    .map(
      (a) =>
        `${a.name}(${a.kind})@${a.x.toFixed(2)}:${a.activity}:${a.expression}:"${a.dialogue.slice(0, 48)}"`
    )
    .join('; ');
  return `Title=${scene.title}; Bg=${scene.backgroundId}; Actors=[${actorNotes}]`;
}

// ---------------------------------------------------------------------------
// Built-in Bangla & English Multi-Step Story Engine (Zero-Error Smart Fallback)
// ---------------------------------------------------------------------------

type StoryStepTag =
  | 'fight'
  | 'hug'
  | 'clap'
  | 'push'
  | 'swim'
  | 'rescue'
  | 'dance'
  | 'cry'
  | 'laugh'
  | 'chase'
  | 'walk'
  | 'jump'
  | 'eat'
  | 'drink'
  | 'sleep'
  | 'read'
  | 'write'
  | 'phone'
  | 'think'
  | 'scared'
  | 'fall'
  | 'pray'
  | 'drive'
  | 'exercise'
  | 'fly'
  | 'sit'
  | 'talk';

interface ParsedStoryStep {
  tag: StoryStepTag;
  duration: number;
}

function detectStepTagsInClause(clause: string): StoryStepTag[] {
  const s = clause.toLowerCase();
  const hits: Array<{ idx: number; tag: StoryStepTag }> = [];

  const rules: Array<{ tag: StoryStepTag; re: RegExp }> = [
    {
      tag: 'walk',
      re: /\b(walks?|walking|walked|approach(?:es|ing|ed)?|meets?|meeting|come\s+closer|move\s+closer|come\s+near|comes?|coming|go(?:es)?)\b|হাঁটা|হাঁট|হেঁটে|কাছাকাছি|কাছে|এগিয়ে|আসছে/,
    },
    {
      tag: 'fight',
      re: /\b(fights?|fighting|fought|punch(?:es|ing)?|hits?|brawl|quarrels?|argues?|slaps?|kicks?|beats?)\b|মারামারি|লড়াই|লড়াই|ঝগড়া|ঝগড়া|ঘুষি|মার/,
    },
    {
      tag: 'push',
      re: /\b(push(?:es|ing|ed)?|shov(?:e|es|ing))\b|ধাক্কা|ঠেলে/,
    },
    {
      tag: 'rescue',
      re: /\b(rescu(?:e|es|ed)|sav(?:e|es|ed|ing)|helps?)\b|বাঁচা|উদ্ধার|সাহায্য/,
    },
    {
      tag: 'swim',
      re: /\b(swims?|swimming|drowns?|drowning|splash(?:es)?)\b|সাঁতার|সাতার|ডুব|জলে|পানিতে/,
    },
    {
      tag: 'hug',
      re: /\b(hugs?|hugging|hugged|embrac(?:e|es)|cuddles?|forgive|friendly)\b|জড়িয়ে|জড়িয়ে|কোলাকুলি|গলা মিলিয়ে|মিল/,
    },
    {
      tag: 'clap',
      re: /\b(claps?|clapping|clapped|applauds?|cheers?)\b|হাততালি|তালি|সাবাশ/,
    },
    {
      tag: 'dance',
      re: /\b(danc(?:e|es|ing|ed)|party)\b|নাচ|নাচছে/,
    },
    {
      tag: 'cry',
      re: /\b(cr(?:y|ies|ying|ied)|weeps?|sobbing)\b|কান্না|কাঁদ|কাদ/,
    },
    {
      tag: 'laugh',
      re: /\b(laughs?|laughing|laughed|smil(?:e|es|ing)|giggles?)\b|হাসি|হাস|মজা/,
    },
    {
      tag: 'chase',
      re: /\b(chas(?:e|es|ing|ed)|runs?|running|ran)\b|তাড়া|তাড়া|দৌড়|দৌড়/,
    },
    {
      tag: 'jump',
      re: /\b(jumps?|jumping|jumped|hops?|leaps?)\b|লাফ|লাফা/,
    },
    {
      tag: 'fall',
      re: /\b(falls?|falling|fell|slips?|slipped|trips?)\b|পড়ে|পড়ে/,
    },
    {
      tag: 'scared',
      re: /\b(scared|afraid|fear|shivers?|terrified)\b|ভয়|ভয়|কাঁপ/,
    },
    {
      tag: 'eat',
      re: /\b(eats?|eating|ate|dinner|lunch|breakfast|food)\b|খাওয়া|খাওয়া|খাবার/,
    },
    {
      tag: 'drink',
      re: /\b(drinks?|drinking|drank|tea|coffee|juice)\b|চা|পান/,
    },
    {
      tag: 'sleep',
      re: /\b(sleeps?|sleeping|slept|nap|tired)\b|ঘুম/,
    },
    {
      tag: 'read',
      re: /\b(reads?|reading|stud(?:y|ies|ying)|book)\b|পড়া|পড়া|বই/,
    },
    {
      tag: 'write',
      re: /\b(writ(?:e|es|ing)|wrote|draws?)\b|লেখা|লিখ/,
    },
    {
      tag: 'phone',
      re: /\b(phones?|calls?|calling|called|mobile)\b|ফোন/,
    },
    {
      tag: 'think',
      re: /\b(thinks?|thinking|thought|wonders?|idea)\b|ভাব|চিন্তা/,
    },
    {
      tag: 'pray',
      re: /\b(prays?|praying|namaste|greets?)\b|নমস্কার|দোয়া|নামাজ/,
    },
    {
      tag: 'drive',
      re: /\b(driv(?:e|es|ing)|drove|rides?|car|bus)\b|গাড়ি|গাড়ি|চালানো/,
    },
    {
      tag: 'exercise',
      re: /\b(exercis(?:e|es|ing)|workout|gym|fitness)\b|ব্যায়াম|ব্যায়াম/,
    },
    {
      tag: 'fly',
      re: /\b(fl(?:y|ies|ying)|flew|soars?)\b|উড়|উড়/,
    },
    {
      tag: 'sit',
      re: /\b(sits?|sitting|sat|bench|chair|sofa|seat)\b|বস|বসে|বসল|চেয়ার|চেয়ার|সোফা|বেঞ্চ/,
    },
    {
      tag: 'talk',
      re: /\b(talks?|talking|talked|speaks?|chats?|discuss(?:es)?|says?|tells?|asks?|buys?|sells?|inspects?|investigat(?:e|es|ing)|checks?|roars?|roaring|barks?|barking|meows?|moos?|trumpets?)\b|কথা|বলা|গল্প|জিজ্ঞাসা|কেনা|বেচা|গর্জন|হালুম|ঘেউ|মিউ|হাম্বা/,
    },
  ];

  for (const r of rules) {
    const m = r.re.exec(s);
    if (m) {
      hits.push({ idx: m.index, tag: r.tag });
    }
  }
  hits.sort((a, b) => a.idx - b.idx);
  return hits.map((h) => h.tag);
}

function parseSequentialStorySteps(prompt: string): ParsedStoryStep[] {
  const rawClauses = prompt
    .split(
      /(?:\b(?:and\s+then|and\s+after\s+that|after\s+that|and\s+after|afterwards|then|later|next|finally|make\s+them|let\s+them|so\s+they|and|as|when|while)\b|তারপরে|তারপর|এরপর|পরে|এসে|গিয়ে|গিয়ে|করে|দিয়ে|দিয়ে|এবং|আর|[,;।!?])/gi
    )
    .map((c) => c.trim())
    .filter(Boolean);

  const orderedTags: StoryStepTag[] = [];
  for (const clause of rawClauses) {
    const found = detectStepTagsInClause(clause);
    for (const tag of found) {
      if (orderedTags[orderedTags.length - 1] !== tag) {
        orderedTags.push(tag);
      }
    }
  }

  if (orderedTags.length === 0) {
    orderedTags.push('talk');
  }

  const defaultDurations: Record<StoryStepTag, number> = {
    fight: 3.5,
    hug: 2.2,
    clap: 2.0,
    push: 2.2,
    swim: 2.6,
    rescue: 2.5,
    dance: 2.6,
    cry: 2.2,
    laugh: 2.0,
    chase: 2.6,
    walk: 2.5,
    jump: 2.0,
    eat: 2.2,
    drink: 2.0,
    sleep: 2.4,
    read: 2.4,
    write: 2.4,
    phone: 2.2,
    think: 2.0,
    scared: 2.2,
    fall: 2.0,
    pray: 2.2,
    drive: 2.6,
    exercise: 2.4,
    fly: 2.5,
    sit: 2.2,
    talk: 2.5,
  };

  return orderedTags.slice(0, 12).map((tag) => ({
    tag,
    duration: defaultDurations[tag] ?? 2.4,
  }));
}

function detectBackgroundFromPrompt(
  prompt: string,
  steps: ParsedStoryStep[],
  variationSeed: number
): BackgroundId {
  const s = prompt.toLowerCase();
  if (
    /\b(water|river|lake|ocean|sea|beach|pond|swim|swimming|boat|fish|duck)\b|নদী|জল|সাগর|পুকুর|সাঁতার|সাতার|নৌকা|মাছ|হাঁস/.test(
      s
    ) ||
    steps.some((st) => st.tag === 'swim' || st.tag === 'rescue')
  ) {
    return 'beach';
  }
  if (
    /\b(market|bazaar|bazar|shop|store|stall|vendor|grocery|vegetable|buy|sell|shopping)\b|বাজার|দোকান|হাট|সবজি|কেনাকাটা|মুদি/.test(
      s
    )
  ) {
    return 'market';
  }
  if (
    /\b(city|town|downtown|street|avenue|traffic|skyline|building|detective|police|metro|road)\b|শহর|রাস্তা|সড়ক|দালান|মার্কেট/.test(
      s
    )
  ) {
    return 'city';
  }
  if (
    /\b(village|rural|hut|field|paddy|farm|countryside|morning walk|cow|goat)\b|গ্রাম|গ্রামের|মাঠ|কুঁড়েঘর|ধান|গরু|ছাগল/.test(
      s
    )
  ) {
    return 'village';
  }
  if (
    /\b(school|class|classroom|teacher|student|chalkboard|homework)\b|স্কুল|বিদ্যালয়|বিদ্যালয়|ক্লাস|শিক্ষক/.test(
      s
    )
  ) {
    return 'classroom';
  }
  if (/\b(office|meeting|boss|work|company|laptop)\b|অফিস|কাজ|মিটিং/.test(s)) {
    return 'office';
  }
  if (
    /\b(hospital|clinic|doctor|nurse|medicine|patient)\b|হাসপাতাল|ডাক্তার|নার্স/.test(
      s
    )
  ) {
    return 'hospital';
  }
  if (
    /\b(forest|jungle|woods|wild|lion|tiger|elephant|deer|bear|monkey|peacock|snake|crocodile|monster)\b|বন|জঙ্গল|বাঘ|সিংহ|হাতি|হরিণ|ভালুক|বানর|ময়ূর|ময়ূর|সাপ|কুমির/.test(s)
  ) {
    return 'forest';
  }
  if (
    /\b(stage|concert|theater|show|perform|spotlight)\b|মঞ্চ|অনুষ্ঠান|স্টেজ/.test(
      s
    )
  ) {
    return 'stage';
  }
  if (
    /\b(home|house|living|room|sofa|tv|bed|sleep|kitchen)\b|বাড়ি|বাড়ি|ঘর|বিছানা/.test(
      s
    )
  ) {
    return 'livingRoom';
  }
  if (
    /\b(park|garden|playground|football|hug|clap|friend|friends)\b|পার্ক|বাগান|খেলার/.test(
      s
    )
  ) {
    return variationSeed % 3 === 2 ? 'village' : 'park';
  }
  const defaults: BackgroundId[] = ['village', 'park', 'city'];
  return defaults[variationSeed % defaults.length];
}

function detectEffectsFromPrompt(
  prompt: string,
  steps: ParsedStoryStep[]
): Effect2DId[] {
  const s = prompt.toLowerCase();
  const out: Effect2DId[] = [];
  if (/\b(rain|rainy|storm|monsoon)\b|বৃষ্টি|বর্ষা|ঝুম/.test(s)) out.push('rain');
  if (/\b(night|moon|midnight|dark|evening)\b|রাত|চাঁদ|অন্ধকার/.test(s))
    out.push('night');
  if (/\b(snow|winter|blizzard)\b|বরফ|তুষার|শীত/.test(s)) out.push('snow');
  if (/\b(wind|breeze|storm|gale)\b|বাতাস|ঝড়|ঝড়/.test(s)) out.push('wind');
  if (/\b(lightning|thunder|current)\b|বাজ|বিদ্যুৎ/.test(s))
    out.push('lightning');
  if (/\b(fire|flame|campfire|burn)\b|আগুন/.test(s)) out.push('fire');
  if (/\b(ice|frost|freeze)\b|শীতল/.test(s)) out.push('ice');
  if (/\b(smoke|fog|mist)\b|ধোঁয়া|কুয়াশা/.test(s)) out.push('smoke');
  if (
    /\b(love|heart|romantic)\b|ভালোবাসা|ভালবাসা|হৃদয়/.test(s) ||
    steps.some((st) => st.tag === 'hug')
  ) {
    out.push('love');
  }
  if (/\b(balloon|birthday)\b|বেলুন|জন্মদিন/.test(s)) out.push('balloons');
  if (
    /\b(confetti|celebrate|festival)\b|উৎসব/.test(s) ||
    (steps.some((st) => st.tag === 'clap') &&
      steps.some((st) => st.tag === 'dance'))
  ) {
    out.push('confetti');
  }
  if (out.length === 0 && /\b(day|sun|sunny|morning)\b|সকাল|রোদ/.test(s)) {
    out.push('day');
  }
  return out;
}

function detectDuplicateRoleCount(prompt: string): Character2DKind[] {
  const s = prompt.toLowerCase();
  const pluralRules: Array<{ kind: Character2DKind; re: RegExp }> = [
    {
      kind: 'studentGirl',
      re: /\b(both|two|2)\s+(the\s+)?(student\s*girls?|school\s*girls?)\b/,
    },
    {
      kind: 'studentBoy',
      re: /\b(both|two|2)\s+(the\s+)?(student\s*boys?|school\s*boys?)\b/,
    },
    {
      kind: 'girl',
      re: /\b(both|two|2)\s+(the\s+)?girls?\b|দুটি\s*মেয়ে|দুটি\s*মেয়ে|দুজন\s*মেয়ে|দুজন\s*মেয়ে|দুই\s*মেয়ে|দুই\s*মেয়ে/,
    },
    {
      kind: 'boy',
      re: /\b(both|two|2)\s+(the\s+)?boys?\b|দুটি\s*ছেলে|দুজন\s*ছেলে|দুই\s*ছেলে/,
    },
    {
      kind: 'kid',
      re: /\b(both|two|2)\s+(the\s+)?kids?\b|দুটি\s*বাচ্চা|দুজন\s*বাচ্চা/,
    },
    {
      kind: 'villagerWoman',
      re: /\b(both|two|2)\s+(the\s+)?women\b|দুজন\s*মহিলা/,
    },
    {
      kind: 'villagerMan',
      re: /\b(both|two|2)\s+(the\s+)?men\b|দুজন\s*লোক/,
    },
    { kind: 'lion', re: /\b(both|two|2)\s+(the\s+)?lions?\b|দুটি\s*সিংহ/ },
    { kind: 'tiger', re: /\b(both|two|2)\s+(the\s+)?tigers?\b|দুটি\s*বাঘ/ },
    { kind: 'elephant', re: /\b(both|two|2)\s+(the\s+)?elephants?\b|দুটি\s*হাতি/ },
    { kind: 'dog', re: /\b(both|two|2)\s+(the\s+)?dogs?\b|দুটি\s*কুকুর/ },
    { kind: 'cat', re: /\b(both|two|2)\s+(the\s+)?cats?\b|দুটি\s*বিড়াল|দুটি\s*বিড়াল/ },
    { kind: 'bird', re: /\b(both|two|2)\s+(the\s+)?birds?\b|দুটি\s*পাখি/ },
    { kind: 'duck', re: /\b(both|two|2)\s+(the\s+)?ducks?\b|দুটি\s*হাঁস/ },
    { kind: 'fish', re: /\b(both|two|2)\s+(the\s+)?fish(?:es)?\b|দুটি\s*মাছ/ },
  ];
  for (const r of pluralRules) {
    if (r.re.test(s)) {
      return [r.kind, r.kind];
    }
  }
  return [];
}

function resolveCastKindsFromPrompt(prompt: string): Character2DKind[] {
  const dupes = detectDuplicateRoleCount(prompt);
  if (dupes.length > 0) return dupes;

  const s = prompt.toLowerCase();
  const hits: Array<{ kind: Character2DKind; idx: number }> = [];
  const roleMap: Array<{ kind: Character2DKind; re: RegExp }> = [
    { kind: 'teacherFemale', re: /\b(madam|miss|female teacher|lady teacher)\b|শিক্ষিকা|ম্যাডাম/ },
    { kind: 'teacher', re: /\bteacher\b|শিক্ষক/ },
    { kind: 'doctor', re: /\bdoctor\b|ডাক্তার/ },
    { kind: 'nurse', re: /\bnurse\b|নার্স/ },
    { kind: 'police', re: /\bpolice|cop|inspector\b|পুলিশ|দারোগা/ },
    { kind: 'shopkeeper', re: /\bshopkeeper|vendor|seller|merchant\b|দোকানদার|বিক্রেতা/ },
    { kind: 'businessman', re: /\b(businessman|detective|agent|boss|manager)\b|ব্যবসায়ী|ব্যবসায়ী|গোয়েন্দা|গোয়েন্দা/ },
    { kind: 'villagerWoman', re: /\b(village woman|villager woman|woman|lady|housewife|saree)\b|গ্রাম্য মহিলা|মহিলা|কাকিমা|বৌদি/ },
    { kind: 'villagerMan', re: /\b(village man|villager man|villager|man)\b|গ্রামের লোক|চাষী/ },
    { kind: 'farmer', re: /\bfarmer\b|কৃষক/ },
    { kind: 'chef', re: /\bchef|cook\b|রাঁধুনি/ },
    { kind: 'studentGirl', re: /\bstudent girl|school girl\b|ছাত্রী/ },
    { kind: 'studentBoy', re: /\bstudent boy|school boy|student\b|ছাত্র/ },
    { kind: 'grandmother', re: /\bgrandma|grandmother|old woman|old lady\b|দাদি|ঠাকুমা|নানি|নানী|বুড়ি|বুড়ি/ },
    { kind: 'grandfather', re: /\bgrandpa|grandfather|old man|elder\b|দাদু|বৃদ্ধ|দাদা|ঠাকুরদা|নানা|বুড়ো|বুড়ো/ },
    { kind: 'kid', re: /\bkid|child\b|বাচ্চা/ },
    { kind: 'baby', re: /\bbaby|toddler\b|শিশু/ },
    { kind: 'superhero', re: /\bsuperhero|hero\b/ },
    { kind: 'princess', re: /\bprincess|queen\b|রাজকন্যা/ },
    { kind: 'monster', re: /\bmonster\b|দৈত্য/ },
    { kind: 'lion', re: /\blion\b|সিংহ/ },
    { kind: 'tiger', re: /\btiger\b|বাঘ/ },
    { kind: 'elephant', re: /\belephant\b|হাতি|হাতী/ },
    { kind: 'horse', re: /\b(horse|pony|stallion)\b|ঘোড়া|ঘোড়া/ },
    { kind: 'monkey', re: /\b(monkey|chimp|ape)\b|বানর|বাঁদর/ },
    { kind: 'rabbit', re: /\b(rabbit|bunny|hare)\b|খরগোশ/ },
    { kind: 'goat', re: /\bgoat\b|ছাগল/ },
    { kind: 'bear', re: /\b(bear|grizzly|panda)\b|ভালুক|ভাল্লুক/ },
    { kind: 'deer', re: /\b(deer|fawn|stag)\b|হরিণ/ },
    { kind: 'crocodile', re: /\b(crocodile|alligator|croc)\b|কুমির/ },
    { kind: 'snake', re: /\b(snake|cobra|python|viper)\b|সাপ|নাগ/ },
    { kind: 'peacock', re: /\bpeacock\b|ময়ূর|ময়ূর/ },
    { kind: 'parrot', re: /\bparrot\b|টিয়া|টিয়া|তোতা/ },
    { kind: 'duck', re: /\bduck\b|হাঁস/ },
    { kind: 'fish', re: /\b(fish|goldfish|shark)\b|মাছ/ },
    { kind: 'dog', re: /\bdog|puppy\b|কুকুর/ },
    { kind: 'cat', re: /\bcat|kitten\b|বিড়াল|বিড়াল/ },
    { kind: 'cow', re: /\bcow\b|গরু/ },
    { kind: 'bird', re: /\bbird|crow|sparrow|eagle|pigeon\b|পাখি|কাক/ },
    { kind: 'girl', re: /\bgirls?\b|মিনা|মেয়ে|মেয়ে/ },
    { kind: 'boy', re: /\bboys?\b|রাজু|ছেলে/ },
  ];

  for (const r of roleMap) {
    const m = r.re.exec(s);
    if (m && !hits.some((h) => h.kind === r.kind)) {
      hits.push({ kind: r.kind, idx: m.index });
    }
  }
  hits.sort((a, b) => a.idx - b.idx);
  const picked = hits.map((h) => h.kind);

  const impliesTwo =
    /\b(both|each other|they|friends|fight|hug|rescue|push|chase|approach|meet)\b|দুজন|দুটি|একে অপর|তারা|মারামারি|জড়িয়ে|জড়িয়ে|কাছাকাছি|দুজনে/.test(
      s
    );

  if (picked.length === 0) {
    return impliesTwo ? ['villagerMan', 'villagerWoman'] : ['boy'];
  }
  if (picked.length === 1 && impliesTwo) {
    if (/\bgirls\b|\bboys\b|\bkids\b|\bboth\b|\bwomen\b|\bmen\b|দুজন|দুটি/.test(s)) {
      return [picked[0], picked[0]];
    }
    return [picked[0], picked[0] === 'girl' ? 'boy' : picked[0] === 'villagerWoman' ? 'shopkeeper' : 'girl'];
  }
  return picked.slice(0, 4);
}

interface ResolvedCastMember {
  sourceActor?: SceneActor2D;
  kind: Character2DKind;
  name: string;
  actorType: 'character' | 'prop';
  propKind?: Prop2DKind;
}

function assignNumberedNames(members: ResolvedCastMember[]): ResolvedCastMember[] {
  const counts = new Map<string, number>();
  for (const m of members) {
    const key = `${m.actorType}:${m.name}`;
    counts.set(key, (counts.get(key) || 0) + 1);
  }
  const seen = new Map<string, number>();
  return members.map((m) => {
    const key = `${m.actorType}:${m.name}`;
    const total = counts.get(key) || 1;
    if (total <= 1) return m;
    const idx = (seen.get(key) || 0) + 1;
    seen.set(key, idx);
    return { ...m, name: `${m.name} ${idx}` };
  });
}

function resolveCastMembers(
  prompt: string,
  selectedCharacterIds: string[],
  existingStageActors?: SceneActor2D[]
): ResolvedCastMember[] {
  const validSelected = selectedCharacterIds.filter((id) =>
    VALID_CHARS.has(id)
  ) as Character2DKind[];

  // 1. Strict preservation of existing stage actors when present & matching selection
  if (existingStageActors && existingStageActors.length > 0) {
    const stageCharKinds = existingStageActors
      .filter((a) => a.actorType === 'character' && a.kind !== 'customSprite')
      .map((a) => String(a.kind));

    const selectedMatchesStage =
      validSelected.length === 0 ||
      (validSelected.length === stageCharKinds.length &&
        validSelected.every((k, i) => k === stageCharKinds[i]));

    if (selectedMatchesStage) {
      const stageMembers: ResolvedCastMember[] = existingStageActors.map((a) => ({
        sourceActor: a,
        actorType: a.actorType,
        kind:
          a.actorType === 'character' && VALID_CHARS.has(a.kind)
            ? (a.kind as Character2DKind)
            : 'girl',
        propKind:
          a.actorType === 'prop' && VALID_PROPS.has(a.kind)
            ? (a.kind as Prop2DKind)
            : undefined,
        name: a.name,
      }));
      return assignNumberedNames(stageMembers);
    }
  }

  // 2. Explicit user-selected cast list (preserving duplicates such as ['girl', 'girl'])
  if (validSelected.length > 0) {
    let finalKinds = [...validSelected];
    if (finalKinds.length === 1) {
      const needsPartner =
        /\b(each other|both|they|friends?|fight|hug|rescue|push|approach)\b|একে অপর|তারা|দুজন|দুটি|মারামারি|জড়িয়ে|জড়িয়ে|কাছাকাছি/.test(
          prompt.toLowerCase()
        );
      if (needsPartner) {
        const dupes = detectDuplicateRoleCount(prompt);
        if (dupes.length >= 2 && dupes[0] === finalKinds[0]) {
          finalKinds = dupes;
        } else if (/\bboth\b|দুজন|দুটি/.test(prompt.toLowerCase())) {
          finalKinds = [finalKinds[0], finalKinds[0]];
        } else {
          finalKinds = [finalKinds[0], finalKinds[0] === 'girl' ? 'boy' : 'girl'];
        }
      }
    }
    return assignNumberedNames(
      finalKinds.slice(0, 4).map((kind, idx) => ({
        sourceActor: existingStageActors?.[idx],
        actorType: 'character',
        kind,
        name: CHARACTER_2D_META[kind]?.label || 'Character',
      }))
    );
  }

  // 3. Auto-detect cast strictly from prompt
  const detected = resolveCastKindsFromPrompt(prompt);
  return assignNumberedNames(
    detected.map((kind) => ({
      actorType: 'character',
      kind,
      name: CHARACTER_2D_META[kind]?.label || 'Character',
    }))
  );
}

function getStepDialogue(
  tag: StoryStepTag,
  nextTag: StoryStepTag | undefined,
  actorIdx: number,
  isBangla: boolean,
  variationSeed: number,
  allowWalkTalk = false,
  promptContext = ''
): string {
  const v = variationSeed % 3;
  // Silent Walk rule: when walking, stay silent unless prompt explicitly talks while walking
  if (tag === 'walk' && !allowWalkTalk) {
    return '';
  }

  // Contextual topic overrides for Sit / Talk based on user's actual prompt
  const pLower = promptContext.toLowerCase();
  if (tag === 'talk' || tag === 'sit') {
    const isMarketTopic = /\b(market|bazaar|buy|sell|price|vegetable|fruit|shop)\b|বাজার|সবজি|দাম|কিন/.test(pLower);
    const isDetectiveTopic = /\b(detective|clue|mystery|crime|search|suspect|missing)\b|গোয়েন্দা|গোয়েন্দা|রহস্য|খুঁজ/.test(pLower);
    const isRainTopic = /\b(rain|storm|wet|umbrella)\b|বৃষ্টি|ছাতা|ঝড়/.test(pLower);
    const isSchoolTopic = /\b(school|study|exam|homework|lesson|teacher)\b|স্কুল|পড়া|পরীক্ষা|শিক্ষক/.test(pLower);

    if (isMarketTopic) {
      if (isBangla) {
        return actorIdx % 2 === 0
          ? ['আজ বাজারের সবজিগুলো দারুণ তাজা! দাম কত?', 'ভালো দেখে এক কেজি দাও তো!'][v % 2]
          : ['একদম তাজা মাল দিচ্ছি, দাদা!', 'ন্যায্য দামেই দিয়ে দেব, চিন্তা নেই!'][v % 2];
      }
      return actorIdx % 2 === 0
        ? ['These fresh vegetables look great! How much?', 'Please pack a fresh basket for me.'][v % 2]
        : ['Freshly picked this morning — best price!', 'Here you go, top quality right here!'][v % 2];
    }
    if (isDetectiveTopic) {
      if (isBangla) {
        return actorIdx % 2 === 0
          ? ['এখানেই কোনো গুরুত্বপূর্ণ সূত্র লুকানো আছে!', 'সাবধান, সব কিছু ভালো করে দেখছি...'][v % 2]
          : ['সত্যিই কি কিছু পাওয়া গেছে?', 'চল একসাথে রহস্যের কিনারা করি!'][v % 2];
      }
      return actorIdx % 2 === 0
        ? ['Aha! Notice that tiny clue right over there!', 'Inspecting every detail carefully...'][v % 2]
        : ['Wait — what did you just spot?', 'Let us crack this mystery wide open!'][v % 2];
    }
    if (isRainTopic) {
      if (isBangla) {
        return actorIdx % 2 === 0
          ? ['উফ, বাইরে ঝুম বৃষ্টি নেমেছে! ছাতা খোলো!', 'বৃষ্টিতে ভেজা যাবে না, তাড়াতাড়ি চলো!'][v % 2]
          : ['চলো আমরা দুজন একই ছাতার নিচে আসি!', 'বৃষ্টি থামা পর্যন্ত একটু অপেক্ষা করি!'][v % 2];
      }
      return actorIdx % 2 === 0
        ? ['Whoa, it started pouring! Open the umbrella!', 'Quick, before we get soaked in the rain!'][v % 2]
        : ['Let us share the umbrella until it stops!', 'Good thing we brought protection from this storm!'][v % 2];
    }
    if (isSchoolTopic) {
      if (isBangla) {
        return actorIdx % 2 === 0
          ? ['আজকের পড়াটা মন দিয়ে বুঝতে হবে!', 'খাতা বের করে নোট নাও সবাই!'][v % 2]
          : ['জি স্যার, সব বুঝতে পারছি!', 'এই অঙ্কটা খুব সহজ লাগছে!'][v % 2];
      }
      return actorIdx % 2 === 0
        ? ['Let us focus carefully on today’s lesson!', 'Got your notebook ready for notes?'][v % 2]
        : ['Yes! This topic makes complete sense now!', 'I solved the whole practice sheet!'][v % 2];
    }
    if (tag === 'sit') {
      if (isBangla) {
        return actorIdx % 2 === 0
          ? ['এখানে বসে একটু জিরিয়ে নেওয়া যাক।', 'বেঞ্চে বসে সুন্দর গল্প করি চলো!'][v % 2]
          : ['বেশ তো, বসলে আরাম লাগছে!', 'চল শান্ত হয়ে কথা বলি!'][v % 2];
      }
      return actorIdx % 2 === 0
        ? ['Feels so nice to sit and rest here.', 'Come, have a seat right beside me!'][v % 2]
        : ['Glad we took a quick break!', 'What a peaceful spot to sit!'][v % 2];
    }
  }

  const leadsToConflict = nextTag === 'fight' || nextTag === 'push';

  if (isBangla) {
    if (tag === 'walk' && leadsToConflict) {
      const c0 = ['সরে দাঁড়াও, রাস্তা ছাড়ো!', 'তোমার সাহস তো কম না!'];
      const c1 = ['তুমি আগে সরো!', 'কী বলতে চাইছো?!'];
      return (actorIdx % 2 === 0 ? c0 : c1)[v % 2];
    }
    const bnMap: Record<StoryStepTag, [string[], string[]]> = {
      fight: [
        ['এই নে! সাবধান!', 'আমাকে রাগিও না!', 'তুই শুরু করেছিস!'],
        ['আমিও কম নই!', 'থামো বলছি!', 'দেখা যাক কে জিতে!'],
      ],
      hug: [
        ['সরি বন্ধু! এসো কোলাকুলি করি!', 'আর ঝগড়া করব না!', 'আমরা তো ভালো বন্ধু!'],
        ['মাফ করে দিলাম!', 'চল আবার মিল হয়ে যাই!', 'তুমি আমার সেরা বন্ধু!'],
      ],
      clap: [
        ['দারুণ! আমরা এখন সেরা বন্ধু!', 'সাবাশ! খুব মজা হলো!', 'হাততালি দাও সবাই!'],
        ['জয় হোক বন্ধুত্বের!', 'একসাথে হাততালি!', 'অসাধারণ হয়েছে!'],
      ],
      push: [
        ['সরে দাঁড়াও!', 'ধাক্কা দিও না!'],
        ['সাবধানে চলো!', 'একটু জায়গা দাও!'],
      ],
      swim: [
        ['বাঁচাও! জলের স্রোত অনেক বেশি!', 'সাঁতার কেটে আসছি!'],
        ['তাড়াতাড়ি হাত ধরো!', 'সাঁতার দিচ্ছি!'],
      ],
      rescue: [
        ['ভয় পেয়ো না, আমি বাঁচাচ্ছি!', 'হাত ধরো, তুলে নিচ্ছি!'],
        ['তুমি বেঁচে গেছো!', 'ধন্যবাদ আমাকে বাঁচানোর জন্য!'],
      ],
      dance: [
        ['চল একসাথে নাচি!', 'দারুণ গান বাজছে!'],
        ['নাচের তালে মেতে ওঠো!', 'কী আনন্দ!'],
      ],
      cry: [
        ['আমার খুব মন খারাপ...', 'কেউ সাহায্য করো!'],
        ['দয়া করে কাঁদবে না!', 'সব ঠিক হয়ে যাবে!'],
      ],
      laugh: [
        ['হাহা! কী মজার কথা!', 'আজকে খুব হাসি পাচ্ছে!'],
        ['দারুণ জোকস বললে!', 'হাহা! দারুণ!'],
      ],
      chase: [
        ['দাঁড়াও, ধরছি তোমায়!', 'তাড়াতাড়ি দৌড়াও!'],
        ['ধরতে পারবে না আমাকে!', 'হাহা! ছুটছি!'],
      ],
      walk: [
        ['এগিয়ে আসছি!', 'সামনে যাচ্ছি!'],
        ['আমিও আসছি!', 'দেখি কী হচ্ছে!'],
      ],
      jump: [
        ['লাফ দাও আকাশ ছোঁব!', 'ইয়াহু! কী মজা!'],
        ['দেখো কত উঁচুতে লাফ দিই!', 'দারুণ!'],
      ],
      eat: [
        ['খাবারটা দারুণ মজার!', 'একসাথে খাই চল!'],
        ['হুম, খুব সুস্বাদু!', 'আরো নেবে নাকি?'],
      ],
      drink: [
        ['গরম চা দারুণ লাগছে!', 'চল চা খাই!'],
        ['আহ, খুব তৃপ্তি পেলাম!', 'দারুণ!'],
      ],
      sleep: [
        ['খুব ঘুম পাচ্ছে...', 'শুভ রাত্রি!'],
        ['যাই একটু ঘুমিয়ে নিই...', 'জিরিয়ে নিচ্ছি...'],
      ],
      read: [
        ['মন দিয়ে বই পড়ছি!', 'দারুণ গল্পের বই!'],
        ['এই অধ্যায়টা খুব কাজের!', 'পড়া শেষ করি!'],
      ],
      write: [
        ['নোট লিখে নিচ্ছি!', 'সুন্দর হাতের লেখা!'],
        ['আমিও লিখছি!', 'দারুণ হয়েছে!'],
      ],
      phone: [
        ['হ্যালো, কেমন আছো?', 'একটু পর কথা বলছি!'],
        ['হ্যালো, এখনই আসছি!', 'ঠিক আছে!'],
      ],
      think: [
        ['হুম... কী করা যায়?', 'একটা বুদ্ধি এসেছে!'],
        ['ভাবছি সমাধান কী!', 'আচ্ছা তাই নাকি?'],
      ],
      scared: [
        ['ওরে বাবা! খুব ভয় লাগছে!', 'এটা কী শব্দ?!'],
        ['ভয় পেয়ো না, পাশে আছি!', 'সাবধান!'],
      ],
      fall: [
        ['উফ! পড়ে গেলাম!', 'পা পিছলে গেছে!'],
        ['সাবধান! ঠিক আছো তো?', 'হাত ধরো!'],
      ],
      pray: [
        ['নমস্কার! সবাই ভালো থাকুক!', 'শুভ সকাল!'],
        ['নমস্কার!', 'সবার মঙ্গল হোক!'],
      ],
      drive: [
        ['চলো গাড়ি নিয়ে ঘুরি!', 'সিটবেল্ট পরে নাও!'],
        ['দারুণ রাস্তা!', 'সাবধানে চালাও!'],
      ],
      exercise: [
        ['এক দুই তিন, ব্যায়াম শুরু!', 'শরীর সুস্থ রাখি!'],
        ['দারুণ এনার্জি!', 'চলতে থাকুক!'],
      ],
      fly: [
        ['দেখো আমি আকাশে উড়ছি!', 'উপরে কী সুন্দর দৃশ্য!'],
        ['সাবাশ হিরো!', 'উড়ে চলো!'],
      ],
      sit: [
        ['এখানে বসে একটু বিশ্রাম নিই।', 'দারুণ জায়গা বসার জন্য!'],
        ['আমিও পাশে বসছি!', 'বেশ আরাম লাগছে!'],
      ],
      talk: [
        ['হ্যালো! কেমন আছো আজ?', 'আজকে দারুণ একটা দিন!'],
        ['আমি খুব ভালো আছি!', 'চল নতুন কিছু করি!'],
      ],
    };
    const [p0, p1] = bnMap[tag];
    const bank = actorIdx % 2 === 0 ? p0 : p1;
    return bank[v % bank.length];
  }

  if (tag === 'walk' && leadsToConflict) {
    const c0 = ['Hey! Step out of my way!', 'Watch where you are going!', 'You better stop right there!'];
    const c1 = ['Make me! Look out!', 'Excuse me?! Move aside!', 'I am not backing down!'];
    return (actorIdx % 2 === 0 ? c0 : c1)[v % 3];
  }

  const enMap: Record<StoryStepTag, [string[], string[]]> = {
    fight: [
      ['Take that! Watch out!', 'Hey! Why did you do that?!', 'Let us settle this right now!'],
      ['Not so fast — take this!', 'Whoa, try and block this!', 'I will not lose!'],
    ],
    hug: [
      ['Sorry! Let us hug it out!', 'Forgive me!', 'No more fighting!'],
      ['Big hug — friends again!', 'We are best pals!', 'Friends forever!'],
    ],
    clap: [
      ['Yay! Three cheers for us!', 'Clap along everyone!', 'Best team ever!'],
      ['Awesome! Great teamwork!', 'Woohoo! Great job!', 'Hip hip hooray!'],
    ],
    push: [
      ['Move aside!', 'Hey, watch where you step!'],
      ['Do not shove me!', 'Whoa, back off!'],
    ],
    swim: [
      ['Help! The river current is strong!', 'Splashing through the waves!'],
      ['Hold on! Swim toward shore!', 'Keep paddling!'],
    ],
    rescue: [
      ['Grab my hand — I have got you!', 'Hang tight, pulling you up!'],
      ['Thank you for saving me!', 'Safe and sound on the bank!'],
    ],
    dance: [
      ['Let us dance to the beat!', 'Best moves in town!'],
      ['Grooving right beside you!', 'So much fun!'],
    ],
    cry: [
      ['Oh no, I feel so sad...', 'Sniff... why did that happen?'],
      ['Please do not cry!', 'Everything will be okay!'],
    ],
    laugh: [
      ['Haha! That was hilarious!', 'What a funny moment!'],
      ['Hahaha! Love that smile!', 'Best laugh all day!'],
    ],
    chase: [
      ['Come back here!', 'Catch me if you can!'],
      ['Running super fast!', 'Wait for me!'],
    ],
    walk: [
      ['Heading straight over!', 'Coming across now!'],
      ['Stepping up right now!', 'Almost there!'],
    ],
    jump: [
      ['Jump as high as the sky!', 'Wheee!'],
      ['Watch this super leap!', 'Boing!'],
    ],
    eat: [
      ['Yum! This tastes amazing!', 'Meal time!'],
      ['Delicious treat!', 'Pass a bite!'],
    ],
    drink: [
      ['Refreshing cup of tea!', 'Cheers!'],
      ['So warm and tasty!', 'Mmm!'],
    ],
    sleep: [
      ['Getting so sleepy... Zzz', 'Time for a cozy nap!'],
      ['Sweet dreams...', 'Rest tight!'],
    ],
    read: [
      ['Reading this cool chapter!', 'Stories are awesome!'],
      ['Learning so much!', 'Great book!'],
    ],
    write: [
      ['Writing down all my ideas!', 'Check out this note!'],
      ['Taking careful notes!', 'Done!'],
    ],
    phone: [
      ['Hey! Calling you right now!', 'Can you hear me?'],
      ['On my way soon!', 'Talk shortly!'],
    ],
    think: [
      ['Hmm... let me think!', 'Aha, I have an idea!'],
      ['Wonder how this works...', 'Clever plan!'],
    ],
    scared: [
      ['Yikes! That startled me!', 'W-what was that?!'],
      ['Stay close, be brave!', 'Whoa!'],
    ],
    fall: [
      ['Whoa! Oops, I slipped!', 'Ouch!'],
      ['Are you okay?! Grab my hand!', 'Watch your step!'],
    ],
    pray: [
      ['Namaste! Peace and kindness!', 'Wishing everyone joy!'],
      ['Greetings!', 'Blessings!'],
    ],
    drive: [
      ['Buckle up, let us roll!', 'Cruising down the road!'],
      ['Great driving!', 'Beep beep!'],
    ],
    exercise: [
      ['One, two, three — stretch!', 'Staying super fit!'],
      ['Keep jumping!', 'Full energy!'],
    ],
    fly: [
      ['Up, up, and away!', 'Look at the view from up here!'],
      ['Flying like a hero!', 'Amazing!'],
    ],
    sit: [
      ['Let me take a cozy seat right here.', 'Nice place to sit and chat!'],
      ['I will sit right beside you!', 'Feels good to rest!'],
    ],
    talk: [
      ['Hey there! Great to see you!', 'What a lovely day!'],
      ['So glad we met up!', 'Look at what is happening!'],
    ],
  };
  const [e0, e1] = enMap[tag];
  const bank = actorIdx % 2 === 0 ? e0 : e1;
  return bank[v % bank.length];
}

function buildActorStepsFromTags(
  steps: Array<{ tag: StoryStepTag; startTime: number; endTime: number }>,
  actorIdx: number,
  groundY: number,
  totalActors: number,
  swapSides: boolean,
  jitterX: number,
  handItem: ActorHandItem2D | null,
  isBangla: boolean,
  variationSeed: number,
  existingActor?: SceneActor2D,
  allowWalkTalk = false,
  promptContext = ''
): ActorStep2D[] {
  const pLow = promptContext.toLowerCase();
  const explicitFromLeft = /\bfrom\s+(the\s+)?left\b|\bleft\s+to\s+right\b|বাম\s*দিক\s*থেকে|বাম\s*থেকে/.test(
    pLow
  );
  const explicitFromRight = /\bfrom\s+(the\s+)?right\b|\bright\s+to\s+left\b|ডান\s*দিক\s*থেকে|ডান\s*থেকে/.test(
    pLow
  );

  // If single actor enters from right (or actor 0 explicitly enters from right), invert side!
  const enterFromRight =
    actorIdx === 0 && explicitFromRight && !explicitFromLeft;
  const enterFromLeft =
    actorIdx === 0 && explicitFromLeft && !explicitFromRight;

  const isLeft = enterFromRight
    ? false
    : enterFromLeft
      ? true
      : swapSides
        ? actorIdx % 2 === 1
        : actorIdx % 2 === 0;
  const sideSign = isLeft ? -1 : 1;
  const spread = totalActors > 2 ? 0.06 * Math.floor(actorIdx / 2) : 0;

  // Initial anchor before Phase 0 runs
  const firstTag = steps[0]?.tag || 'talk';
  let curX =
    enterFromLeft
      ? 0.14
      : enterFromRight
        ? 0.86
        : firstTag === 'walk'
          ? clamp(0.5 + sideSign * (0.31 + spread) + jitterX * 0.5, 0.14, 0.86)
          : firstTag === 'chase'
            ? isLeft
              ? 0.18
              : 0.34
            : firstTag === 'hug'
              ? clamp(0.5 + sideSign * (0.06 + spread * 0.3), 0.18, 0.82)
              : clamp(0.5 + sideSign * (0.2 + spread) + jitterX, 0.14, 0.86);

  if (
    existingActor &&
    totalActors <= 2 &&
    firstTag !== 'walk' &&
    firstTag !== 'chase' &&
    !enterFromLeft &&
    !enterFromRight
  ) {
    // Keep roughly left/right ordering if existing actors were deliberately placed apart
    const distFromCenter = Math.abs(existingActor.x - 0.5);
    if (distFromCenter > 0.08 && Math.sign(existingActor.x - 0.5) === sideSign) {
      curX = clamp(existingActor.x, 0.14, 0.86);
    }
  }
  let curY = firstTag === 'fly' ? 0.42 : groundY;

  const built: ActorStep2D[] = [];

  for (let sIdx = 0; sIdx < steps.length; sIdx++) {
    const seg = steps[sIdx];
    const nextTag = steps[sIdx + 1]?.tag;
    const prevTag = sIdx > 0 ? steps[sIdx - 1]?.tag : undefined;
    const tag = seg.tag;

    let fromX = curX;
    let fromY = curY;
    let toX = curX;
    let toY = groundY;
    let flipX = !isLeft; // Left side faces right (false); Right side faces left (true)
    let activity: Animation2DState = 'Talk (Lip-Sync)';
    let expression: Expression2D = 'Happy';

    if (tag === 'walk') {
      activity = 'Walk';
      const leadsConflict = nextTag === 'fight' || nextTag === 'push';
      expression = leadsConflict ? 'Angry' : 'Happy';
      const targetOffset =
        totalActors === 1
          ? enterFromLeft
            ? 0.08
            : enterFromRight
              ? -0.08
              : 0
          : leadsConflict
            ? 0.08 + spread * 0.4
            : 0.11 + spread * 0.5;
      toX = clamp(0.5 + sideSign * targetOffset, 0.16, 0.84);
      toY = groundY;
      if (Math.abs(toX - fromX) > 0.015) {
        flipX = toX < fromX;
      }
    } else if (tag === 'fight' || tag === 'push') {
      activity = tag === 'push' ? 'Push' : 'Fight / Punch';
      expression = 'Angry';
      // If we just walked/approached, stay right at the center clash zone without teleporting!
      const combatOffset = 0.075 + spread * 0.45;
      toX = clamp(0.5 + sideSign * combatOffset, 0.18, 0.82);
      toY = groundY;
      if (prevTag !== 'walk') {
        fromX = prevTag
          ? curX
          : clamp(0.5 + sideSign * (0.2 + spread) + jitterX, 0.14, 0.86);
      }
      flipX = !isLeft;
    } else if (tag === 'hug') {
      activity = 'Hug';
      expression = 'Love Eyes';
      toX = clamp(0.5 + sideSign * (0.045 + spread * 0.35), 0.2, 0.8);
      toY = groundY;
      flipX = !isLeft;
    } else if (tag === 'clap') {
      activity = 'Clap';
      expression = 'Laughing';
      toX = clamp(0.5 + sideSign * (0.13 + spread * 0.5), 0.16, 0.84);
      toY = groundY;
      flipX = !isLeft;
    } else if (tag === 'swim') {
      const swimmer = actorIdx % 2 === 0;
      activity = swimmer ? 'Swim' : 'Wave';
      expression = swimmer ? 'Surprised' : 'Scared';
      toY = swimmer ? Math.min(0.8, groundY - 0.03) : groundY;
      fromY = toY;
      toX = clamp(fromX - sideSign * 0.08, 0.16, 0.84);
      flipX = !isLeft;
    } else if (tag === 'rescue') {
      const rescuer = actorIdx % 2 === 1;
      activity = rescuer ? 'Wave' : 'Hug';
      expression = 'Happy';
      toX = clamp(0.5 + sideSign * 0.07, 0.18, 0.82);
      toY = groundY;
      flipX = !isLeft;
    } else if (tag === 'chase') {
      activity = 'Run';
      expression = isLeft ? 'Angry' : 'Surprised';
      fromX = sIdx === 0 ? (isLeft ? 0.18 : 0.34) : curX;
      toX = isLeft ? 0.68 : 0.84;
      toY = groundY;
      flipX = toX < fromX;
    } else if (tag === 'fly') {
      activity = 'Fly';
      expression = 'Happy';
      fromY = sIdx === 0 ? 0.42 : curY;
      toX = clamp(0.5 - sideSign * 0.2, 0.16, 0.84);
      toY = 0.36;
      flipX = toX < fromX;
    } else {
      const mapAct: Record<string, Animation2DState> = {
        dance: 'Dance',
        cry: 'Cry',
        laugh: 'Laugh',
        jump: 'Jump',
        eat: 'Eat',
        drink: 'Drink',
        sleep: 'Sleep',
        read: 'Read Book',
        write: 'Write',
        phone: 'Phone Call',
        think: 'Think',
        scared: 'Scared / Shiver',
        fall: 'Fall Down',
        pray: 'Pray / Namaste',
        drive: 'Drive',
        exercise: 'Exercise',
        sit: 'Sit',
        talk: 'Talk (Lip-Sync)',
      };
      const mapExpr: Record<string, Expression2D> = {
        dance: 'Laughing',
        cry: 'Cry',
        laugh: 'Laughing',
        jump: 'Happy',
        scared: 'Scared',
        fall: 'Surprised',
        sleep: 'Sad',
      };
      activity = mapAct[tag] || 'Talk (Lip-Sync)';
      expression = mapExpr[tag] || 'Happy';
      toX = clamp(fromX, 0.15, 0.85);
      toY = groundY;
      flipX = !isLeft;
    }

    const dialogue = getStepDialogue(
      tag,
      nextTag,
      actorIdx,
      isBangla,
      variationSeed + sIdx,
      allowWalkTalk,
      promptContext
    );

    built.push({
      startTime: seg.startTime,
      endTime: seg.endTime,
      fromX: Number(fromX.toFixed(3)),
      fromY: Number(fromY.toFixed(3)),
      toX: Number(toX.toFixed(3)),
      toY: Number(toY.toFixed(3)),
      flipX,
      activity,
      expression,
      handItem: actorIdx === 0 ? handItem : existingActor?.handItem ?? null,
      dialogue,
    });

    curX = toX;
    curY = toY;
  }

  return built;
}

export function generateLocalSmartStoryScene(
  req: DirectSceneRequest
): Record<string, unknown> {
  const prompt = req.prompt.trim();
  const isBangla = /[\u0980-\u09FF]/.test(prompt);
  const allowWalkTalk =
    /\b(talk while walking|speak while walking|chatting while walking)\b|হাঁটতে হাঁটতে কথা|হাটতে হাটতে কথা/i.test(
      prompt
    );
  const parsedSteps = parseSequentialStorySteps(prompt);
  const bg = detectBackgroundFromPrompt(prompt, parsedSteps, req.variationSeed);
  const effects = detectEffectsFromPrompt(prompt, parsedSteps);
  const castMembers = resolveCastMembers(
    prompt,
    req.selectedCharacterIds,
    req.existingStageActors
  );
  const groundY = BACKGROUND_META[bg]?.groundY ?? 0.84;
  const { explicitSeconds, lengthHint } = parsePromptDurationSeconds(prompt);

  // Measure real reading time + movement pacing for each sequential phase
  const stepMinDurs = parsedSteps.map((st, sIdx) => {
    let minD = st.duration;
    const nextTag = parsedSteps[sIdx + 1]?.tag;
    if (st.tag === 'walk' || st.tag === 'chase') {
      const walkEst = computeWalkDurationSec(0.18, groundY, 0.55, groundY, 1);
      minD = Math.max(minD, walkEst);
    }
    const maxLineCount = Math.min(2, castMembers.length);
    for (let aIdx = 0; aIdx < maxLineCount; aIdx++) {
      const sampleLine = getStepDialogue(
        st.tag,
        nextTag,
        aIdx,
        isBangla,
        req.variationSeed + sIdx,
        allowWalkTalk,
        prompt
      );
      if (sampleLine.trim()) {
        minD = Math.max(minD, estimateTurnDurationSec(sampleLine, 1) * 0.92);
      }
    }
    return Number(minD.toFixed(1));
  });

  const rawTotal = stepMinDurs.reduce((acc, d) => acc + d, 0);
  const requestedExplicit = req.targetDuration ?? explicitSeconds;
  let targetDur: number;
  if (requestedExplicit !== null && requestedExplicit !== undefined) {
    targetDur = clampSceneDuration(requestedExplicit);
  } else if (lengthHint === 'epic') {
    targetDur = clampSceneDuration(Math.max(22, rawTotal));
  } else if (lengthHint === 'long') {
    targetDur = clampSceneDuration(Math.max(14, rawTotal));
  } else if (lengthHint === 'short') {
    targetDur = clampSceneDuration(Math.min(Math.max(4, rawTotal), 8));
  } else {
    targetDur = clampSceneDuration(Math.max(4, rawTotal));
  }

  const scaleDur = targetDur / Math.max(0.5, rawTotal);

  const swapSides = req.variationSeed % 2 === 1;
  const jitterX =
    req.variationSeed === 0 ? 0 : ((req.variationSeed % 3) - 1) * 0.03;

  let cursor = 0;
  const timedSteps = parsedSteps.map((st, idx) => {
    const segDur = stepMinDurs[idx] * scaleDur;
    const startTime = Number(cursor.toFixed(2));
    const endTime =
      idx === parsedSteps.length - 1
        ? targetDur
        : Number((cursor + segDur).toFixed(2));
    cursor = endTime;
    return { tag: st.tag, startTime, endTime };
  });

  const detectedHandItem = detectHandItemFromPrompt(prompt);

  const actors = castMembers.map((member, actorIdx) => {
    const existingActor = member.sourceActor;
    const steps = buildActorStepsFromTags(
      timedSteps,
      actorIdx,
      groundY,
      castMembers.length,
      swapSides,
      jitterX,
      detectedHandItem,
      isBangla,
      req.variationSeed,
      existingActor,
      allowWalkTalk,
      prompt
    );
    const first = steps[0];
    return {
      id: existingActor?.id,
      actorType: member.actorType,
      kind: member.propKind ?? member.kind,
      name: member.name,
      customImageUrl: existingActor?.customImageUrl,
      appearance: existingActor?.appearance,
      accentColor:
        existingActor?.accentColor ||
        (member.actorType === 'prop' && member.propKind
          ? PROP_2D_META[member.propKind]?.defaultColor
          : CHARACTER_2D_META[member.kind]?.defaultColor),
      scale: existingActor?.scale ?? 1,
      x: first.fromX,
      y: first.fromY,
      flipX: Boolean(first.flipX),
      activity: first.activity,
      expression: first.expression || 'Happy',
      dialogue: first.dialogue || '',
      speechTiming: allowWalkTalk
        ? 'whileWalking'
        : existingActor?.speechTiming ?? 'standingStill',
      hasMotionPath:
        Math.abs(first.toX - first.fromX) > 0.015 ||
        Math.abs(first.toY - first.fromY) > 0.015,
      moveToX: first.toX,
      moveToY: first.toY,
      handItem: first.handItem ?? null,
      startTime: 0,
      endTime: targetDur,
      steps,
    };
  });

  const cleanTitle =
    prompt.length > 26 ? `${prompt.slice(0, 24).trim()}…` : prompt;

  const pLow = prompt.toLowerCase();
  const wantsCloseup = /\b(close-?up|zoom|focus)\b|কাছ থেকে|ক্লোজ/.test(pLow);
  const autoFocus =
    wantsCloseup ||
    parsedSteps.some((st) => st.tag === 'talk' || st.tag === 'phone' || st.tag === 'sit');
  const firstTalkIdx = timedSteps.findIndex((t) => t.tag !== 'walk' && t.tag !== 'chase');
  const cameraShots: CameraShot2D[] =
    timedSteps.length >= 2 && firstTalkIdx >= 0
      ? [
          {
            startTime: 0,
            endTime: timedSteps[firstTalkIdx].startTime > 0.5
              ? timedSteps[firstTalkIdx].startTime
              : Number((targetDur * 0.42).toFixed(1)),
            preset: 'wide',
            zoom: 1,
            focusX: 0.5,
            focusY: 0.5,
          },
          {
            startTime: timedSteps[firstTalkIdx].startTime > 0.5
              ? timedSteps[firstTalkIdx].startTime
              : Number((targetDur * 0.42).toFixed(1)),
            endTime: targetDur,
            preset: 'closeup',
            zoom: wantsCloseup ? 1.55 : 1.32,
            focusX: 0.5,
            focusY: 0.58,
            focusActorIndex: 0,
          },
        ]
      : [
          {
            startTime: 0,
            endTime: targetDur,
            preset: wantsCloseup ? 'closeup' : 'wide',
            zoom: wantsCloseup ? 1.5 : 1,
            focusX: 0.5,
            focusY: 0.56,
          },
        ];

  const camera: SceneCamera2D = {
    preset: wantsCloseup ? 'closeup' : 'wide',
    zoom: wantsCloseup ? 1.5 : 1,
    focusX: 0.5,
    focusY: 0.56,
    autoFocusSpeaker: autoFocus,
  };

  return {
    title: cleanTitle || (isBangla ? 'কার্টুন দৃশ্য' : 'AI Cartoon Scene'),
    backgroundId: bg,
    duration: targetDur,
    effects,
    effectIntensity: 0.85,
    camera,
    cameraShots,
    actors,
  };
}

// ---------------------------------------------------------------------------
// Primary Request (Server Gemini API + Zero-Error Local Multi-Step Fallback)
// ---------------------------------------------------------------------------

export async function requestAiDirectedScene(
  req: DirectSceneRequest
): Promise<Record<string, unknown>> {
  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), 12000);

  const existingCastPayload = (req.existingStageActors || []).map((a) => ({
    name: a.name,
    actorType: a.actorType,
    kind: a.kind,
    appearanceNote: a.appearance
      ? `${a.appearance.outfitStyle} (${a.appearance.primaryColor}), hair=${a.appearance.hairStyle}, eyewear=${a.appearance.eyewear}`
      : undefined,
  }));

  try {
    const res = await fetch('/api/ai/direct-scene', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({
        prompt: req.prompt,
        selectedCharacterIds: req.selectedCharacterIds,
        existingCast: existingCastPayload,
        variationSeed: req.variationSeed,
        targetDuration: req.targetDuration,
        previousSummary: req.previousSummary,
      }),
    });

    if (res.ok) {
      const data = (await res.json().catch(() => null)) as {
        scene?: Record<string, unknown>;
      } | null;
      if (
        data?.scene &&
        Array.isArray(data.scene.actors) &&
        data.scene.actors.length > 0
      ) {
        return data.scene;
      }
    }
  } catch {
    // Offline, static Vercel, missing key, 404, 429, or 503 -> seamless Local Smart Story Engine
  } finally {
    window.clearTimeout(timeoutId);
  }

  return generateLocalSmartStoryScene(req);
}

function normalizeStepsArray(
  rawList: unknown[],
  duration: number,
  fallbackX: number,
  fallbackY: number,
  fallbackActivity: Animation2DState,
  fallbackExpression: Expression2D,
  fallbackHandItem: ActorHandItem2D | null,
  existingDurationMismatch: boolean
): ActorStep2D[] {
  const rawMaxEnd = rawList.reduce<number>((mx, item) => {
    const e =
      item && typeof (item as Record<string, unknown>).endTime === 'number'
        ? Number((item as Record<string, unknown>).endTime)
        : 0;
    return Math.max(mx, e);
  }, 0);

  const scaleTime =
    existingDurationMismatch && rawMaxEnd > 0.2 && Math.abs(rawMaxEnd - duration) > 0.15
      ? duration / rawMaxEnd
      : 1;

  let prevX = fallbackX;
  let prevY = fallbackY;

  return rawList.map((rawStep) => {
    const c = (rawStep || {}) as Record<string, unknown>;
    const startTime =
      typeof c.startTime === 'number' && Number.isFinite(c.startTime)
        ? clamp(Number((c.startTime * scaleTime).toFixed(2)), 0, duration)
        : 0;
    const endTime =
      typeof c.endTime === 'number' && Number.isFinite(c.endTime)
        ? clamp(
            Number((c.endTime * scaleTime).toFixed(2)),
            Math.min(duration, startTime + 0.2),
            duration
          )
        : duration;

    // Support both new steps schema (fromX, fromY, toX, toY) and legacy cues (x, y, moveToX, moveToY)
    const fromXRaw =
      typeof c.fromX === 'number' && Number.isFinite(c.fromX)
        ? c.fromX
        : typeof c.x === 'number' && Number.isFinite(c.x)
          ? c.x
          : prevX;
    const fromYRaw =
      typeof c.fromY === 'number' && Number.isFinite(c.fromY)
        ? c.fromY
        : typeof c.y === 'number' && Number.isFinite(c.y)
          ? c.y
          : prevY;

    const toXRaw =
      typeof c.toX === 'number' && Number.isFinite(c.toX)
        ? c.toX
        : typeof c.moveToX === 'number' && Number.isFinite(c.moveToX)
          ? c.moveToX
          : fromXRaw;
    const toYRaw =
      typeof c.toY === 'number' && Number.isFinite(c.toY)
        ? c.toY
        : typeof c.moveToY === 'number' && Number.isFinite(c.moveToY)
          ? c.moveToY
          : fromYRaw;

    const fromX = clamp(Number(fromXRaw.toFixed(3)), 0.08, 0.92);
    const fromY = clamp(Number(fromYRaw.toFixed(3)), 0.22, 0.94);
    const toX = clamp(Number(toXRaw.toFixed(3)), 0.08, 0.92);
    const toY = clamp(Number(toYRaw.toFixed(3)), 0.22, 0.94);

    prevX = toX;
    prevY = toY;

    return {
      startTime,
      endTime,
      fromX,
      fromY,
      toX,
      toY,
      flipX: typeof c.flipX === 'boolean' ? c.flipX : undefined,
      activity: VALID_ACTIVITIES.has(String(c.activity))
        ? (String(c.activity) as Animation2DState)
        : fallbackActivity,
      expression: VALID_EXPRESSIONS.has(String(c.expression))
        ? (String(c.expression) as Expression2D)
        : fallbackExpression,
      handItem:
        c.handItem !== undefined ? parseAiHandItem(c.handItem) : fallbackHandItem,
      dialogue:
        typeof c.dialogue === 'string' ? c.dialogue.trim().slice(0, 140) : '',
    };
  });
}

export function buildScene2DFromAiResult(
  raw: Record<string, unknown>,
  options: {
    promptText: string;
    selectedCharacterIds: string[];
    variationCount: number;
    existingScene?: Scene2D | null;
    preserveStageActors?: SceneActor2D[];
  }
): Scene2D {
  const existing = options.existingScene ?? null;
  const stagePool =
    options.preserveStageActors ?? existing?.actors ?? [];

  const rawBg = typeof raw.backgroundId === 'string' ? raw.backgroundId : '';
  const backgroundId: BackgroundId = VALID_BGS.has(rawBg)
    ? (rawBg as BackgroundId)
    : existing?.backgroundId || 'village';

  const { explicitSeconds, lengthHint } = parsePromptDurationSeconds(
    options.promptText || ''
  );
  const rawActorsForDur = Array.isArray(raw.actors) ? raw.actors : [];
  let maxRawStepEnd = 0;
  for (const item of rawActorsForDur) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>;
    const list = Array.isArray(rec.steps)
      ? rec.steps
      : Array.isArray(rec.actionCues)
        ? rec.actionCues
        : [];
    for (const st of list) {
      if (st && typeof st === 'object') {
        const endT = (st as Record<string, unknown>).endTime;
        if (typeof endT === 'number' && Number.isFinite(endT)) {
          maxRawStepEnd = Math.max(maxRawStepEnd, endT);
        }
      }
    }
  }

  const rawDur =
    typeof raw.duration === 'number' && Number.isFinite(raw.duration)
      ? clamp(Number(raw.duration.toFixed(1)), 3, MAX_SCENE_DURATION)
      : 6;
  const hintFloor =
    lengthHint === 'epic' ? 20 : lengthHint === 'long' ? 14 : 3;
  const duration =
    explicitSeconds !== null
      ? clampSceneDuration(explicitSeconds)
      : clampSceneDuration(Math.max(rawDur, maxRawStepEnd, hintFloor));

  const title =
    typeof raw.title === 'string' && raw.title.trim()
      ? raw.title.trim().slice(0, 32)
      : existing?.title || 'AI Cartoon Scene';

  const effects: Effect2DId[] = Array.isArray(raw.effects)
    ? raw.effects.filter((e): e is Effect2DId => VALID_EFFECTS.has(String(e)))
    : [];

  const effectIntensity =
    typeof raw.effectIntensity === 'number' && Number.isFinite(raw.effectIntensity)
      ? clamp(raw.effectIntensity, 0.35, 1.45)
      : 0.85;

  const groundY = BACKGROUND_META[backgroundId]?.groundY ?? 0.84;

  // Enforce strict cast preservation: check if stagePool should lock actor identities & sprites
  const validSelected = options.selectedCharacterIds.filter((id) =>
    VALID_CHARS.has(id)
  ) as Character2DKind[];

  const stageCharKinds = stagePool
    .filter((a) => a.actorType === 'character' && a.kind !== 'customSprite')
    .map((a) => String(a.kind));

  const lockToStagePool =
    stagePool.length > 0 &&
    (validSelected.length === 0 ||
      (validSelected.length === stageCharKinds.length &&
        validSelected.every((k, i) => k === stageCharKinds[i])));

  const rawActors = Array.isArray(raw.actors) ? raw.actors : [];
  const usedStageIds = new Set<string>();

  const targetCount = lockToStagePool
    ? stagePool.length
    : Math.max(rawActors.length, validSelected.length > 0 ? validSelected.length : 0);

  const builtActors: SceneActor2D[] = [];

  for (let idx = 0; idx < Math.min(6, targetCount); idx++) {
    const rawItem = rawActors[idx] ?? rawActors[idx % Math.max(1, rawActors.length)];
    const a = ((rawItem && typeof rawItem === 'object' ? rawItem : {}) as Record<
      string,
      unknown
    >);

    const lockedActor = lockToStagePool ? stagePool[idx] : undefined;
    if (lockedActor) usedStageIds.add(lockedActor.id);

    let actorType: 'character' | 'prop';
    let kind: Character2DKind | Prop2DKind;

    if (lockedActor) {
      actorType = lockedActor.actorType;
      kind = lockedActor.kind;
    } else if (validSelected[idx]) {
      actorType = 'character';
      kind = validSelected[idx];
    } else if (a.actorType === 'prop' && VALID_PROPS.has(String(a.kind))) {
      actorType = 'prop';
      kind = String(a.kind) as Prop2DKind;
    } else {
      const cand = String(a.kind || '');
      actorType = 'character';
      kind = VALID_CHARS.has(cand)
        ? (cand as Character2DKind)
        : idx % 2 === 0
          ? 'girl'
          : 'boy';
    }

    const defaultColor =
      lockedActor?.accentColor ||
      (kind === 'customSprite'
        ? '#38BDF8'
        : actorType === 'character'
          ? CHARACTER_2D_META[kind as Character2DKind].defaultColor
          : PROP_2D_META[kind as Prop2DKind].defaultColor);

    const fallbackLabel =
      lockedActor?.name ||
      (kind === 'customSprite'
        ? 'Custom'
        : actorType === 'character'
          ? CHARACTER_2D_META[kind as Character2DKind].label
          : PROP_2D_META[kind as Prop2DKind].label);

    const x =
      typeof a.x === 'number' && Number.isFinite(a.x)
        ? clamp(Number(a.x.toFixed(3)), 0.08, 0.92)
        : clamp(lockedActor?.x ?? 0.24 + idx * 0.26, 0.12, 0.88);
    const y =
      typeof a.y === 'number' && Number.isFinite(a.y)
        ? clamp(Number(a.y.toFixed(3)), 0.22, 0.94)
        : lockedActor?.y ?? groundY;
    const scale =
      lockedActor?.scale ??
      (typeof a.scale === 'number' && Number.isFinite(a.scale)
        ? clamp(Number(a.scale.toFixed(2)), 0.65, 1.45)
        : 1);

    const activity: Animation2DState = VALID_ACTIVITIES.has(String(a.activity))
      ? (String(a.activity) as Animation2DState)
      : 'Idle';
    const expression: Expression2D = VALID_EXPRESSIONS.has(String(a.expression))
      ? (String(a.expression) as Expression2D)
      : 'Happy';

    const startTime =
      typeof a.startTime === 'number' && Number.isFinite(a.startTime)
        ? clamp(Number(a.startTime.toFixed(1)), 0, Math.max(0, duration - 0.8))
        : 0;
    const endTime =
      typeof a.endTime === 'number' && Number.isFinite(a.endTime)
        ? clamp(Number(a.endTime.toFixed(1)), startTime + 0.6, duration)
        : duration;

    const topHandItem =
      parseAiHandItem(a.handItem) ?? lockedActor?.handItem ?? null;

    const rawStepsInput = Array.isArray(a.steps)
      ? a.steps
      : Array.isArray(a.actionCues)
        ? a.actionCues
        : null;

    let steps: ActorStep2D[];
    if (rawStepsInput && rawStepsInput.length > 0) {
      steps = normalizeStepsArray(
        rawStepsInput,
        duration,
        x,
        y,
        activity,
        expression,
        topHandItem,
        explicitSeconds !== null
      );
    } else {
      const toX =
        a.hasMotionPath && typeof a.moveToX === 'number' && Number.isFinite(a.moveToX)
          ? clamp(Number(a.moveToX.toFixed(3)), 0.08, 0.92)
          : x;
      const toY =
        a.hasMotionPath && typeof a.moveToY === 'number' && Number.isFinite(a.moveToY)
          ? clamp(Number(a.moveToY.toFixed(3)), 0.22, 0.94)
          : y;
      steps = [
        {
          startTime,
          endTime,
          fromX: x,
          fromY: y,
          toX,
          toY,
          flipX: Boolean(a.flipX),
          activity,
          expression,
          handItem: topHandItem,
          dialogue:
            typeof a.dialogue === 'string' ? a.dialogue.trim().slice(0, 140) : '',
        },
      ];
    }

    const first = steps[0];
    const firstMoves =
      Math.abs(first.toX - first.fromX) > 0.015 ||
      Math.abs(first.toY - first.fromY) > 0.015;

    builtActors.push({
      id: lockedActor?.id || uid('actor2d'),
      actorType,
      kind,
      name:
        lockedActor?.name ||
        (typeof a.name === 'string' && a.name.trim()
          ? a.name.trim().slice(0, 26)
          : fallbackLabel),
      customImageUrl: lockedActor?.customImageUrl,
      appearance: lockedActor?.appearance,
      x: first.fromX,
      y: first.fromY,
      scale,
      flipX:
        typeof first.flipX === 'boolean' ? first.flipX : Boolean(a.flipX),
      expression: first.expression || expression,
      activity: first.activity || activity,
      speed: lockedActor?.speed ?? 1,
      hasMotionPath: firstMoves,
      moveToX: firstMoves ? first.toX : undefined,
      moveToY: firstMoves ? first.toY : undefined,
      handItem: first.handItem ?? topHandItem,
      dialogue:
        typeof first.dialogue === 'string'
          ? first.dialogue
          : typeof a.dialogue === 'string'
            ? a.dialogue.trim().slice(0, 140)
            : '',
      speechTiming:
        a.speechTiming === 'whileWalking' || a.speechTiming === 'whileAction'
          ? a.speechTiming
          : lockedActor?.speechTiming ?? 'standingStill',
      textStyle: lockedActor?.textStyle,
      accentColor: defaultColor,
      audio: lockedActor?.audio ?? null,
      startTime: 0,
      endTime: duration,
      steps,
    });
  }

  // Ensure duplicate default names (e.g. two Girls without custom numbers) read Girl 1, Girl 2
  const nameCounts = new Map<string, number>();
  for (const act of builtActors) {
    nameCounts.set(act.name, (nameCounts.get(act.name) || 0) + 1);
  }
  const seenNames = new Map<string, number>();
  const finalActors = builtActors.map((act) => {
    const cnt = nameCounts.get(act.name) || 1;
    if (cnt <= 1) return act;
    const idx = (seenNames.get(act.name) || 0) + 1;
    seenNames.set(act.name, idx);
    return { ...act, name: `${act.name} ${idx}` };
  });

  // Also preserve any unused custom-uploaded sprites from existing stage
  const extraCustomSprites = stagePool.filter(
    (a) => a.kind === 'customSprite' && !usedStageIds.has(a.id)
  );

  const validPresets = new Set<string>([
    'wide',
    'closeup',
    'panLeftToRight',
    'panRightToLeft',
    'zoomIn',
    'zoomOut',
  ]);
  const rawCam =
    raw.camera && typeof raw.camera === 'object'
      ? (raw.camera as Record<string, unknown>)
      : null;
  const camera: SceneCamera2D | undefined = rawCam
    ? {
        preset: validPresets.has(String(rawCam.preset))
          ? (String(rawCam.preset) as CameraShotPreset)
          : 'wide',
        zoom:
          typeof rawCam.zoom === 'number' && Number.isFinite(rawCam.zoom)
            ? clamp(rawCam.zoom, 1, 2.4)
            : 1,
        focusX:
          typeof rawCam.focusX === 'number' && Number.isFinite(rawCam.focusX)
            ? clamp(rawCam.focusX, 0.08, 0.92)
            : 0.5,
        focusY:
          typeof rawCam.focusY === 'number' && Number.isFinite(rawCam.focusY)
            ? clamp(rawCam.focusY, 0.14, 0.86)
            : 0.56,
        autoFocusSpeaker:
          typeof rawCam.autoFocusSpeaker === 'boolean'
            ? rawCam.autoFocusSpeaker
            : false,
      }
    : existing?.camera;

  const cameraShots: CameraShot2D[] | undefined = Array.isArray(raw.cameraShots)
    ? (raw.cameraShots as Array<Record<string, unknown>>)
        .map((sh) => ({
          startTime:
            typeof sh.startTime === 'number' && Number.isFinite(sh.startTime)
              ? clamp(sh.startTime, 0, duration)
              : 0,
          endTime:
            typeof sh.endTime === 'number' && Number.isFinite(sh.endTime)
              ? clamp(sh.endTime, 0.2, duration)
              : duration,
          preset: validPresets.has(String(sh.preset))
            ? (String(sh.preset) as CameraShotPreset)
            : ('wide' as CameraShotPreset),
          zoom:
            typeof sh.zoom === 'number' && Number.isFinite(sh.zoom)
              ? clamp(sh.zoom, 1, 2.4)
              : 1,
          focusX:
            typeof sh.focusX === 'number' && Number.isFinite(sh.focusX)
              ? clamp(sh.focusX, 0.08, 0.92)
              : 0.5,
          focusY:
            typeof sh.focusY === 'number' && Number.isFinite(sh.focusY)
              ? clamp(sh.focusY, 0.14, 0.86)
              : 0.56,
          focusActorIndex:
            typeof sh.focusActorIndex === 'number' &&
            Number.isFinite(sh.focusActorIndex)
              ? Math.max(0, Math.floor(sh.focusActorIndex))
              : undefined,
        }))
        .filter((s) => s.endTime > s.startTime)
    : existing?.cameraShots;

  return {
    id: existing ? existing.id : uid('sc'),
    title,
    backgroundId,
    customBackground: existing?.customBackground ?? null,
    backgroundTransform: existing?.backgroundTransform,
    camera,
    cameraShots,
    duration,
    actors: [...finalActors, ...extraCustomSprites],
    audio: existing?.audio ?? null,
    bgm: existing?.bgm ?? null,
    bgmVolume: existing?.bgmVolume ?? 0.35,
    effects,
    effectIntensity,
    aiPromptText: options.promptText.trim(),
    selectedCharacterIds:
      options.selectedCharacterIds.length > 0
        ? [...options.selectedCharacterIds]
        : finalActors
            .filter((a) => a.actorType === 'character' && a.kind !== 'customSprite')
            .map((a) => a.kind),
    aiVariationCount: options.variationCount,
  };
}
