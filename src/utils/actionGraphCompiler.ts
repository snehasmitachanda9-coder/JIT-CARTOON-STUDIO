import {
  ActorHandItem2D,
  ActorStep2D,
  Animation2DState,
  BACKGROUND_META,
  BackgroundId,
  BuiltinHandItemId,
  CameraShot2D,
  CHARACTER_2D_META,
  Character2DKind,
  Effect2DId,
  Expression2D,
  PROP_2D_META,
  Scene2D,
  SceneActor2D,
  SceneCamera2D,
} from '../types/studio2d';
import { clampSceneDuration, computeWalkDurationSec, parsePromptDurationSeconds } from './sceneDuration';
import { fuzzyNormalizePromptForCompiler } from './spellCheck';

export type CausalVerb =
  | 'push'
  | 'slap'
  | 'hit'
  | 'kick'
  | 'trip'
  | 'stop'
  | 'attack'
  | 'chase'
  | 'flee'
  | 'fall'
  | 'help_up'
  | 'comfort'
  | 'apologize'
  | 'give'
  | 'praise'
  | 'hug'
  | 'kiss'
  | 'joke'
  | 'dance'
  | 'celebrate'
  | 'walk'
  | 'run'
  | 'jump'
  | 'sit'
  | 'cry'
  | 'laugh'
  | 'scared'
  | 'wave'
  | 'talk'
  | 'swim'
  | 'rescue'
  | 'eat'
  | 'drink'
  | 'sleep'
  | 'read'
  | 'write'
  | 'phone'
  | 'think'
  | 'pray'
  | 'drive'
  | 'exercise'
  | 'fly';

export type SpatialCue =
  | 'from_behind'
  | 'face_to_face'
  | 'away'
  | 'from_left'
  | 'from_right'
  | null;

export interface CausalCastMember {
  sourceActor?: SceneActor2D;
  kind: Character2DKind;
  name: string;
  actorType: 'character' | 'prop';
  propKind?: SceneActor2D['kind'];
}

export interface ParsedCausalClause {
  rawClause: string;
  verb: CausalVerb;
  actorIndices: number[];
  targetIndices: number[];
  isMutual: boolean;
  spatial: SpatialCue;
  wantsSpeech: boolean;
  handItemHint: ActorHandItem2D | null;
}

export interface CausalGraphInspection {
  clauses: ParsedCausalClause[];
  hasAsymmetricCauseAndEffect: boolean;
  expectedTargetReactions: Animation2DState[];
  needsFallConsequence: boolean;
  needsStopBlock: boolean;
  needsSlapImpact: boolean;
  needsChaseFlee: boolean;
  needsHelpStandUp: boolean;
  needsFromBehind: boolean;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

const FEMALE_KINDS = new Set<string>([
  'girl',
  'studentGirl',
  'teacherFemale',
  'nurse',
  'villagerWoman',
  'grandmother',
  'princess',
]);

const MALE_KINDS = new Set<string>([
  'boy',
  'studentBoy',
  'teacher',
  'businessman',
  'doctor',
  'police',
  'farmer',
  'chef',
  'shopkeeper',
  'villagerMan',
  'grandfather',
  'superhero',
]);

const ANIMAL_KINDS = new Set<string>([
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

const ROLE_REGEX_BY_KIND: Array<{ kind: Character2DKind; re: RegExp }> = [
  { kind: 'teacherFemale', re: /\b(madam|miss|female teacher|lady teacher)\b|শিক্ষিকা|ম্যাডাম/i },
  { kind: 'teacher', re: /\bteacher\b|শিক্ষক/i },
  { kind: 'doctor', re: /\bdoctor\b|ডাক্তার/i },
  { kind: 'nurse', re: /\bnurse\b|নার্স/i },
  { kind: 'police', re: /\bpolice|cop|inspector\b|পুলিশ|দারোগা/i },
  { kind: 'shopkeeper', re: /\bshopkeeper|vendor|seller|merchant\b|দোকানদার|বিক্রেতা/i },
  { kind: 'businessman', re: /\b(businessman|detective|agent|boss|manager)\b|ব্যবসায়ী|ব্যবসায়ী|গোয়েন্দা|গোয়েন্দা/i },
  { kind: 'villagerWoman', re: /\b(village woman|villager woman|woman|lady|housewife)\b|গ্রাম্য মহিলা|মহিলা|কাকিমা|বৌদি/i },
  { kind: 'villagerMan', re: /\b(village man|villager man|villager|man)\b|গ্রামের লোক|চাষী/i },
  { kind: 'farmer', re: /\bfarmer\b|কৃষক/i },
  { kind: 'chef', re: /\bchef|cook\b|রাঁধুনি/i },
  { kind: 'studentGirl', re: /\bstudent girl|school girl\b|ছাত্রী/i },
  { kind: 'studentBoy', re: /\bstudent boy|school boy|student\b|ছাত্র/i },
  { kind: 'grandmother', re: /\bgrandma|grandmother|old woman|old lady\b|দাদি|ঠাকুমা|নানি|নানী|বুড়ি|বুড়ি/i },
  { kind: 'grandfather', re: /\bgrandpa|grandfather|old man|elder\b|দাদু|বৃদ্ধ|দাদা|ঠাকুরদা|নানা|বুড়ো|বুড়ো/i },
  { kind: 'kid', re: /\bkid|child\b|বাচ্চা/i },
  { kind: 'baby', re: /\bbaby|toddler\b|শিশু/i },
  { kind: 'superhero', re: /\bsuperhero|hero\b/i },
  { kind: 'princess', re: /\bprincess|queen\b|রাজকন্যা/i },
  { kind: 'monster', re: /\bmonster\b|দৈত্য/i },
  { kind: 'lion', re: /\blions?\b|সিংহ/i },
  { kind: 'tiger', re: /\btigers?\b|বাঘ/i },
  { kind: 'elephant', re: /\belephants?\b|হাতি|হাতী/i },
  { kind: 'horse', re: /\b(horses?|pon(?:y|ies)|stallion)\b|ঘোড়া|ঘোড়া/i },
  { kind: 'monkey', re: /\b(monkeys?|chimps?|apes?)\b|বানর|বাঁদর/i },
  { kind: 'rabbit', re: /\b(rabbits?|bunn(?:y|ies)|hares?)\b|খরগোশ/i },
  { kind: 'goat', re: /\bgoats?\b|ছাগল/i },
  { kind: 'bear', re: /\b(bears?|grizzl(?:y|ies)|pandas?)\b|ভালুক|ভাল্লুক/i },
  { kind: 'deer', re: /\b(deers?|fawns?|stags?)\b|হরিণ/i },
  { kind: 'crocodile', re: /\b(crocodiles?|alligators?|crocs?)\b|কুমির/i },
  { kind: 'snake', re: /\b(snakes?|cobras?|pythons?|vipers?)\b|সাপ|নাগ/i },
  { kind: 'peacock', re: /\bpeacocks?\b|ময়ূর|ময়ূর/i },
  { kind: 'parrot', re: /\bparrots?\b|টিয়া|টিয়া|তোতা/i },
  { kind: 'duck', re: /\bducks?\b|হাঁস/i },
  { kind: 'fish', re: /\b(fish(?:es)?|goldfish|sharks?)\b|মাছ/i },
  { kind: 'dog', re: /\bdogs?|pupp(?:y|ies)\b|কুকুর/i },
  { kind: 'cat', re: /\bcats?|kittens?\b|বিড়াল|বিড়াল/i },
  { kind: 'cow', re: /\bcows?\b|গরু/i },
  { kind: 'bird', re: /\bbirds?|crows?|sparrows?|eagles?|pigeons?\b|পাখি|কাক/i },
  { kind: 'girl', re: /\bgirls?\b|মিনা|মেয়ে|মেয়ে/i },
  { kind: 'boy', re: /\bboys?\b|রাজু|ছেলে/i },
];

const VERB_RULES: Array<{ verb: CausalVerb; re: RegExp; priority: number }> = [
  // Multi-word & high-specificity verbs first
  {
    verb: 'help_up',
    re: /\b(helps?\s+(?:up|stand(?:\s+up)?|rise|him\s+up|her\s+up|them\s+up|boy\s+stand(?:\s+up)?|girl\s+stand(?:\s+up)?)|help(?:s|ing|ed)?\s+[a-z]+\s+(?:to\s+)?stand(?:\s+up)?|picks?\s+(?:up|him\s+up|her\s+up)|lifts?\s+up|pulls?\s+up)\b|তুলে\s*ধরে|উঠতে\s*সাহায্য|সাহায্য\s*করে|হাত\s*ধরে\s*তোলে/i,
    priority: 100,
  },
  {
    verb: 'apologize',
    re: /\b(apologiz(?:e|es|ed|ing)|says?\s+sorry|forgives?)\b|ক্ষমা\s*চায়|সরি\s*বলে|মাফ\s*চায়/i,
    priority: 95,
  },
  {
    verb: 'comfort',
    re: /\b(comforts?|consoles?|cheers?\s+up|soothes?)\b|সান্ত্বনা/i,
    priority: 94,
  },
  {
    verb: 'push',
    re: /\b(push(?:es|ing|ed)?|shov(?:e|es|ing|ed))\b|ধাক্কা|ঠেলে/i,
    priority: 92,
  },
  {
    verb: 'slap',
    re: /\b(slaps?|slapping|slapped)\b|চড়|থাপ্পড়|থাপ্পড়/i,
    priority: 92,
  },
  {
    verb: 'kick',
    re: /\b(kicks?|kicking|kicked)\b|লাথি/i,
    priority: 92,
  },
  {
    verb: 'trip',
    re: /\b(trips?|tripping|tripped)\b|পা\s*দিয়ে\s*ফেলে/i,
    priority: 92,
  },
  {
    verb: 'stop',
    re: /\b(stops?|stopping|stopped|blocks?|blocking|blocked|halts?|halting|halted|intercepts?|stands?\s+in\s+front\s+of)\b|থামায়|থামায়|থামিয়ে|থামিয়ে|আটকায়|আটকায়|পথ\s*রোধ/i,
    priority: 91,
  },
  {
    verb: 'hit',
    re: /\b(hits?|hitting|punch(?:es|ing|ed)?|beats?|beating|strikes?|struck)\b|ঘুষি|মারে|আঘাত/i,
    priority: 90,
  },
  {
    verb: 'give',
    re: /\b(gives?|giving|gave|hands?\s+(?:over|a)?|offers?|gifts?|presents?)\b|উপহার\s*দেয়|ফুল\s*দেয়|দেয়|দিয়েছে/i,
    priority: 88,
  },
  {
    verb: 'praise',
    re: /\b(prais(?:e|es|ing|ed)|compliments?|congratulat(?:e|es|ed|ing)|admires?)\b|প্রশংসা|সাবাশ/i,
    priority: 86,
  },
  {
    verb: 'attack',
    re: /\b(attacks?|attacking|attacked|fights?|fighting|fought|brawls?|battles?|clash(?:es|ing|ed)?|combats?|pounc(?:e|es|ing|ed)|bites?|biting|claws?|clawing|mauls?|duels?)\b|আক্রমণ|হামলা|মারামারি|লড়াই|লড়াই|কামড়|যুদ্ধ/i,
    priority: 85,
  },
  {
    verb: 'flee',
    re: /\b(runs?\s+away|flee(?:s|ing)?|fled|escap(?:e|es|ing|ed)|runs?\s+off)\b|পালিয়ে\s*যায়|পালায়|পালাচ্ছে|ছুটে\s*পালায়/i,
    priority: 85,
  },
  {
    verb: 'chase',
    re: /\b(chas(?:e|es|ing|ed)|pursues?|hunts?)\b|তাড়া|তাড়া/i,
    priority: 84,
  },
  {
    verb: 'fall',
    re: /\b(falls?(?:\s+down)?|falling(?:\s+down)?|fell(?:\s+down)?|collaps(?:e|es|ed)|knocked\s+down|tumbles?)\b|পড়ে\s*যায়|পড়ে\s*যায়|পড়ে\s*গেল|পড়ে\s*গেল/i,
    priority: 83,
  },
  {
    verb: 'kiss',
    re: /\b(kiss(?:es|ing|ed)?|smooch(?:es|ing|ed)?)\b|চুমু|চুম্বন/i,
    priority: 82,
  },
  {
    verb: 'hug',
    re: /\b(hugs?|hugging|hugged|embrac(?:e|es|ing|ed)|cudd(?:le|les|ling|led))\b|জড়িয়ে|জড়িয়ে|কোলাকুলি/i,
    priority: 82,
  },
  {
    verb: 'joke',
    re: /\b(tells?\s+a\s+joke|jokes?|joking|cracks?\s+a\s+joke|makes?\s+fun)\b|কৌতুক|জোকস|মজা\s*করে/i,
    priority: 80,
  },
  {
    verb: 'celebrate',
    re: /\b(celebrat(?:e|es|ing|ed)|cheers?|part(?:y|ies|ying)|claps?|clapping|applauds?)\b|উৎসব|আনন্দ\s*করে|হাততালি|তালি/i,
    priority: 79,
  },
  {
    verb: 'rescue',
    re: /\b(rescu(?:e|es|ed|ing)|sav(?:e|es|ed|ing)|helps?)\b|বাঁচা|উদ্ধার|সাহায্য/i,
    priority: 75,
  },
  {
    verb: 'dance',
    re: /\b(danc(?:e|es|ing|ed))\b|নাচ|নাচে|নাচছে/i,
    priority: 74,
  },
  {
    verb: 'cry',
    re: /\b(cr(?:y|ies|ying|ied)|weeps?|sobs?|sobbing)\b|কান্না|কাঁদ|কাঁদে|কাদ/i,
    priority: 73,
  },
  {
    verb: 'laugh',
    re: /\b(laughs?|laughing|laughed|giggles?|smil(?:e|es|ed|ing)|gladly|happily|becom(?:e|es|ing)\s+happy)\b|হাসি|হাস|হাসে|খুশি/i,
    priority: 72,
  },
  {
    verb: 'scared',
    re: /\b(scared|afraid|terrified|frightened|shivers?|trembles?|panics?)\b|ভয়|ভয়|কাঁপ/i,
    priority: 71,
  },
  {
    verb: 'swim',
    re: /\b(swims?|swimming|drowns?|drowning|splashes?)\b|সাঁতার|সাতার|ডুব/i,
    priority: 70,
  },
  {
    verb: 'run',
    re: /\b(runs?|running|ran|sprints?|dashes?|rushes?)\b|দৌড়|দৌড়|ছুট/i,
    priority: 65,
  },
  {
    verb: 'walk',
    re: /\b(walks?|walking|walked|strolls?|approach(?:es|ing|ed)?|comes?\s+closer|moves?\s+closer|goes?)\b|হাঁটা|হাঁটে|হেঁটে|এগিয়ে|কাছে\s*আসে/i,
    priority: 64,
  },
  {
    verb: 'jump',
    re: /\b(jumps?|jumping|jumped|hops?|leaps?)\b|লাফ|লাফায়/i,
    priority: 62,
  },
  {
    verb: 'wave',
    re: /\b(waves?|waving|waved|greets?)\b|হাত\s*নাড়ে/i,
    priority: 61,
  },
  {
    verb: 'sit',
    re: /\b(sits?|sitting|sat|takes?\s+a\s+seat)\b|বসে|বসল/i,
    priority: 60,
  },
  {
    verb: 'eat',
    re: /\b(eats?|eating|ate|dines?)\b|খায়|খাওয়া/i,
    priority: 59,
  },
  {
    verb: 'drink',
    re: /\b(drinks?|drinking|drank|sips?)\b|পান\s*করে|চা\s*খায়/i,
    priority: 59,
  },
  {
    verb: 'sleep',
    re: /\b(sleeps?|sleeping|slept|naps?)\b|ঘুমা|ঘুম/i,
    priority: 58,
  },
  {
    verb: 'read',
    re: /\b(reads?|reading|studies?|studying)\b|পড়ে|পড়া/i,
    priority: 57,
  },
  {
    verb: 'write',
    re: /\b(writes?|writing|wrote|draws?)\b|লিখ|লেখে/i,
    priority: 57,
  },
  {
    verb: 'phone',
    re: /\b(phones?|calls?|calling|called)\b|ফোন/i,
    priority: 57,
  },
  {
    verb: 'think',
    re: /\b(thinks?|thinking|thought|wonders?)\b|ভাব|চিন্তা/i,
    priority: 56,
  },
  {
    verb: 'pray',
    re: /\b(prays?|praying|namaste|bows?)\b|নমস্কার|দোয়া|নামাজ/i,
    priority: 56,
  },
  {
    verb: 'drive',
    re: /\b(drives?|driving|drove|rides?)\b|গাড়ি\s*চালায়|চালায়/i,
    priority: 55,
  },
  {
    verb: 'exercise',
    re: /\b(exercis(?:e|es|ing)|works?\s+out|stretches?)\b|ব্যায়াম|ব্যায়াম/i,
    priority: 55,
  },
  {
    verb: 'fly',
    re: /\b(fl(?:y|ies|ying)|flew|soars?)\b|উড়|উড়ে/i,
    priority: 55,
  },
  {
    verb: 'talk',
    re: /\b(talks?|talking|talked|speaks?|chats?|says?|tells?|asks?|roars?|barks?|meows?|sing(?:s|ing)?)\b|কথা|বলে|গল্প|জিজ্ঞাসা|গর্জন|হালুম/i,
    priority: 40,
  },
];

function detectSpatialCue(text: string): SpatialCue {
  const s = text.toLowerCase();
  if (/\b(from\s+behind|behind\s+(?:him|her|them|the\s+[a-z]+)|from\s+(?:the\s+)?back)\b|পিছন\s*থেকে|পেছন\s*থেকে/i.test(s)) {
    return 'from_behind';
  }
  if (/\b(face\s+to\s+face|facing\s+each\s+other|toward(?:s)?\s+each\s+other)\b|মুখোমুখি|সামনাসামনি/i.test(s)) {
    return 'face_to_face';
  }
  if (/\b(runs?\s+away|away\s+from|flees?)\b|পালিয়ে|পালায়|দূরে/i.test(s)) {
    return 'away';
  }
  if (/\b(from\s+(?:the\s+)?left|left\s+to\s+right)\b|বাম\s*(?:দিক\s*)?থেকে/i.test(s)) {
    return 'from_left';
  }
  if (/\b(from\s+(?:the\s+)?right|right\s+to\s+left)\b|ডান\s*(?:দিক\s*)?থেকে/i.test(s)) {
    return 'from_right';
  }
  return null;
}

function detectClauseHandItem(text: string): ActorHandItem2D | null {
  const s = text.toLowerCase();
  const rules: Array<{ id: BuiltinHandItemId; label: string; re: RegExp }> = [
    { id: 'flower', label: 'Flower', re: /\b(flowers?|roses?|bouquets?)\b|ফুল|গোলাপ/i },
    { id: 'gift', label: 'Gift', re: /\b(gifts?|presents?)\b|উপহার|গিফট/i },
    { id: 'money', label: 'Money', re: /\b(money|cash|dollar|taka)\b|টাকা|পয়সা|পয়সা/i },
    { id: 'book', label: 'Book', re: /\b(books?|notebooks?)\b|বই/i },
    { id: 'teaCup', label: 'Tea Cup', re: /\b(tea|cup|coffee)\b|চা|কাপ/i },
    { id: 'umbrella', label: 'Umbrella', re: /\bumbrella\b|ছাতা/i },
    { id: 'phone', label: 'Phone', re: /\b(phone|mobile)\b|ফোন|মোবাইল/i },
    { id: 'stick', label: 'Stick', re: /\b(stick|cane)\b|লাঠি/i },
    { id: 'batSword', label: 'Bat/Sword', re: /\b(bat|sword)\b|তলোয়ার|ব্যাট/i },
  ];
  for (const r of rules) {
    if (r.re.test(s)) {
      return { id: r.id, label: r.label, scale: 1, rotationDeg: 0 };
    }
  }
  return null;
}

function hasAnyVerb(text: string): boolean {
  return VERB_RULES.some((r) => r.re.test(text));
}

function splitChronologicalClauses(prompt: string): string[] {
  const cleaned = fuzzyNormalizePromptForCompiler(prompt).trim();
  if (!cleaned) return [];

  // 1. Primary split on clear sequential/causal connectors & punctuation
  const stage1 = cleaned
    .split(
      /(?:\b(?:and\s+then|and\s+after\s+that|after\s+that|because\s+of\s+that|as\s+a\s+result|afterwards|then|later|next|finally|firstly|meanwhile|so\s+that|so)\b|তারপরে|তারপর|এরপরে|এরপর|ফলে|যার\s*ফলে|তাই|পরে|এবং\s*তারপর|[,;.।!?\n]+)/gi
    )
    .map((c) => c.trim())
    .filter(Boolean);

  // 2. Sub-split on " and " / " যখন " / " ফলে " / " করে " / " এবং " ONLY when BOTH sides express distinct actions
  const out: string[] = [];
  for (const seg of stage1) {
    const parts = seg.split(/\s+(?:and|while|when|এবং|আর)\s+/i);
    if (parts.length <= 1) {
      out.push(seg);
      continue;
    }
    let acc = parts[0];
    for (let i = 1; i < parts.length; i++) {
      const next = parts[i].trim();
      if (hasAnyVerb(acc) && hasAnyVerb(next)) {
        out.push(acc.trim());
        acc = next;
      } else {
        acc = `${acc} and ${next}`;
      }
    }
    if (acc.trim()) out.push(acc.trim());
  }

  return out.filter(Boolean);
}

interface RoleHit {
  memberIdx: number;
  charIndex: number;
  matchedText: string;
  isBengaliObjectCase: boolean;
}

function findCastHitsInClause(
  clause: string,
  cast: CausalCastMember[]
): RoleHit[] {
  const hits: RoleHit[] = [];
  const usedPositions = new Set<number>();

  // Match each role rule in the clause & map to matching cast member(s)
  for (const rule of ROLE_REGEX_BY_KIND) {
    const globalRe = new RegExp(rule.re.source, 'gi');
    let m: RegExpExecArray | null;
    while ((m = globalRe.exec(clause)) !== null) {
      const startIdx = m.index;
      if (usedPositions.has(startIdx)) continue;

      // Pick cast member index matching this kind (if duplicate kinds exist, pick unpicked first or order)
      const matchingIndices: number[] = [];
      cast.forEach((c, idx) => {
        if (c.kind === rule.kind) matchingIndices.push(idx);
      });
      if (matchingIndices.length === 0) continue;

      const alreadyPicked = new Set(hits.map((h) => h.memberIdx));
      const chosenIdx =
        matchingIndices.find((idx) => !alreadyPicked.has(idx)) ??
        matchingIndices[0];

      // Check Bengali accusative/dative suffix right after the matched word (-কে, -টিকে, -দের)
      const tailSlice = clause.slice(startIdx, Math.min(clause.length, startIdx + m[0].length + 6));
      const isBengaliObjectCase = /(?:কে|টিকে|দেরকে)/.test(tailSlice);

      usedPositions.add(startIdx);
      hits.push({
        memberIdx: chosenIdx,
        charIndex: startIdx,
        matchedText: m[0],
        isBengaliObjectCase,
      });
    }
  }

  // Also check explicit custom character names if any cast member was renamed (e.g., "Raju", "Mina")
  for (let i = 0; i < cast.length; i++) {
    const nameLow = cast[i].name.trim().toLowerCase();
    if (!nameLow || nameLow.length < 2) continue;
    const escaped = nameLow.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const nameRe = new RegExp(`\\b${escaped}\\b`, 'gi');
    let nm: RegExpExecArray | null;
    while ((nm = nameRe.exec(clause)) !== null) {
      if (!hits.some((h) => h.memberIdx === i)) {
        hits.push({
          memberIdx: i,
          charIndex: nm.index,
          matchedText: nm[0],
          isBengaliObjectCase: false,
        });
      }
    }
  }

  hits.sort((a, b) => a.charIndex - b.charIndex);
  return hits;
}

function resolvePronounMemberIdx(
  clause: string,
  cast: CausalCastMember[],
  side: 'subject' | 'object',
  prevActorIdx: number,
  prevTargetIdx: number
): number | null {
  const s = clause.toLowerCase();
  if (side === 'subject') {
    if (/\b(she)\b/.test(s)) {
      const f = cast.findIndex((c) => FEMALE_KINDS.has(c.kind));
      if (f >= 0) return f;
    }
    if (/\b(he)\b/.test(s)) {
      const m = cast.findIndex((c) => MALE_KINDS.has(c.kind));
      if (m >= 0) return m;
    }
    if (/\b(it)\b/.test(s)) {
      const a = cast.findIndex((c) => ANIMAL_KINDS.has(c.kind));
      if (a >= 0) return a;
    }
  } else {
    if (/\b(her)\b|তাকে/.test(s)) {
      const f = cast.findIndex((c) => FEMALE_KINDS.has(c.kind));
      if (f >= 0) return f;
    }
    if (/\b(him)\b/.test(s)) {
      const m = cast.findIndex((c) => MALE_KINDS.has(c.kind));
      if (m >= 0) return m;
    }
    if (/\b(it)\b/.test(s)) {
      const a = cast.findIndex((c) => ANIMAL_KINDS.has(c.kind));
      if (a >= 0) return a;
    }
  }
  if (/\bসে\b/.test(s) && side === 'subject') return prevActorIdx;
  if (/\bতাকে\b|ওকে/.test(s) && side === 'object') return prevTargetIdx;
  return null;
}

const OFFENSIVE_OR_DIRECTED_VERBS = new Set<CausalVerb>([
  'push',
  'slap',
  'hit',
  'kick',
  'trip',
  'stop',
  'attack',
  'chase',
  'help_up',
  'comfort',
  'apologize',
  'give',
  'praise',
  'hug',
  'kiss',
]);

const REACTION_VERBS = new Set<CausalVerb>(['fall', 'cry', 'scared', 'flee']);

export function parseCausalActionGraph(
  rawPrompt: string,
  cast: CausalCastMember[]
): ParsedCausalClause[] {
  const clausesText = splitChronologicalClauses(rawPrompt);
  const globalSpatial = detectSpatialCue(rawPrompt);
  const wantsSpeechGlobal =
    /\b(talk|speak|say|tell|ask|chat|dialogue|apologize|sorry|joke|praise|compliment)\b|কথা|বলে|গল্প|ক্ষমা|সরি|কৌতুক|প্রশংসা/i.test(
      rawPrompt
    );

  let prevActorIdx = 0;
  let prevTargetIdx = cast.length > 1 ? 1 : 0;
  let prevWasDirectedOffensive = false;

  const parsed: ParsedCausalClause[] = [];

  for (const clauseText of clausesText) {
    const low = clauseText.toLowerCase();
    // Pick highest priority verb match in clause
    const matchedVerbs: Array<{ verb: CausalVerb; index: number; priority: number }> = [];
    for (const rule of VERB_RULES) {
      const m = rule.re.exec(clauseText);
      if (m) {
        matchedVerbs.push({ verb: rule.verb, index: m.index, priority: rule.priority });
      }
    }
    matchedVerbs.sort((a, b) => b.priority - a.priority || a.index - b.index);
    const primary = matchedVerbs[0] || { verb: 'talk' as CausalVerb, index: 0, priority: 0 };

    const hits = findCastHitsInClause(clauseText, cast);
    const clauseSpatial = detectSpatialCue(clauseText) || (parsed.length === 0 ? globalSpatial : null);
    const handItemHint = detectClauseHandItem(clauseText);

    const isExplicitMutual =
      /\b(each\s+other|one\s+another|together|both\s+(?:of\s+them)?|everyone|all\s+of\s+them|mutual)\b|একে\s*অপর|দুজনে|দুজন\s*মিলে|সবাই\s*মিলে|একসাথে/i.test(
        low
      );

    // Passive English check: "<Target> is/gets <verb> by <Actor>"
    const isPassive =
      /\b(?:is|are|was|were|gets?|got)\s+[a-z]+\s+by\b/i.test(low);

    let actorIndices: number[] = [];
    let targetIndices: number[] = [];

    if (cast.length <= 1) {
      actorIndices = [0];
      targetIndices = [];
    } else if (isExplicitMutual) {
      actorIndices = cast.map((_, i) => i);
      targetIndices = cast.map((_, i) => i);
    } else {
      // Partition hits using Bengali object suffix OR English pre-verb vs post-verb position
      const bnObjects = hits.filter((h) => h.isBengaliObjectCase);
      const bnSubjects = hits.filter((h) => !h.isBengaliObjectCase);

      if (bnObjects.length > 0 && bnSubjects.length > 0) {
        actorIndices = [bnSubjects[0].memberIdx];
        targetIndices = bnObjects.map((h) => h.memberIdx);
      } else if (hits.length >= 2) {
        const preVerb = hits.filter((h) => h.charIndex < primary.index);
        const postVerb = hits.filter((h) => h.charIndex > primary.index);

        if (preVerb.length >= 1 && postVerb.length >= 1) {
          if (isPassive) {
            actorIndices = [postVerb[0].memberIdx];
            targetIndices = [preVerb[0].memberIdx];
          } else {
            actorIndices = [preVerb[0].memberIdx];
            targetIndices = postVerb.map((h) => h.memberIdx);
          }
        } else if (preVerb.length >= 2 && postVerb.length === 0) {
          // "Boy and girl dance" or "Boy and girl fight" -> collective/mutual actors!
          actorIndices = preVerb.map((h) => h.memberIdx);
          targetIndices =
            OFFENSIVE_OR_DIRECTED_VERBS.has(primary.verb)
              ? preVerb.map((h) => h.memberIdx)
              : [];
        } else {
          actorIndices = [hits[0].memberIdx];
          targetIndices = hits.slice(1).map((h) => h.memberIdx);
        }
      } else if (hits.length === 1) {
        const onlyHit = hits[0];
        if (onlyHit.isBengaliObjectCase || (onlyHit.charIndex > primary.index && OFFENSIVE_OR_DIRECTED_VERBS.has(primary.verb))) {
          // Example: "helps boy stand up" (subject from pronoun/prev) or "boy is pushed" (if no actor, prev actor)
          const subPron = resolvePronounMemberIdx(clauseText, cast, 'subject', prevActorIdx, prevTargetIdx);
          const actorIdx =
            subPron !== null && subPron !== onlyHit.memberIdx
              ? subPron
              : prevActorIdx !== onlyHit.memberIdx
                ? prevActorIdx
                : onlyHit.memberIdx === 0
                  ? 1
                  : 0;
          actorIndices = [actorIdx];
          targetIndices = [onlyHit.memberIdx];
        } else {
          actorIndices = [onlyHit.memberIdx];
          if (OFFENSIVE_OR_DIRECTED_VERBS.has(primary.verb)) {
            const objPron = resolvePronounMemberIdx(clauseText, cast, 'object', prevActorIdx, prevTargetIdx);
            const fallbackTgt =
              objPron !== null && objPron !== onlyHit.memberIdx
                ? objPron
                : prevTargetIdx !== onlyHit.memberIdx
                  ? prevTargetIdx
                  : onlyHit.memberIdx === 0
                    ? 1
                    : 0;
            targetIndices = [fallbackTgt];
          }
        }
      } else {
        // Zero explicit cast names in this clause -> resolve pronouns or causal inheritance!
        const subPron = resolvePronounMemberIdx(clauseText, cast, 'subject', prevActorIdx, prevTargetIdx);
        const objPron = resolvePronounMemberIdx(clauseText, cast, 'object', prevActorIdx, prevTargetIdx);

        if (REACTION_VERBS.has(primary.verb) && prevWasDirectedOffensive) {
          // "Boy pushes girl and falls down and cries" -> Target is the one who falls/cries!
          actorIndices = [subPron ?? prevTargetIdx];
          targetIndices = [];
        } else if (OFFENSIVE_OR_DIRECTED_VERBS.has(primary.verb)) {
          const a = subPron ?? prevActorIdx;
          const t =
            objPron !== null && objPron !== a
              ? objPron
              : prevTargetIdx !== a
                ? prevTargetIdx
                : a === 0
                  ? 1
                  : 0;
          actorIndices = [a];
          targetIndices = [t];
        } else {
          actorIndices = [subPron ?? prevActorIdx];
        }
      }
    }

    // Prevent identical single actor === single target unless mutual
    const isMutual =
      isExplicitMutual ||
      (actorIndices.length >= 2 &&
        (primary.verb === 'attack' ||
          primary.verb === 'hug' ||
          primary.verb === 'kiss' ||
          primary.verb === 'push' ||
          primary.verb === 'dance' ||
          primary.verb === 'celebrate' ||
          primary.verb === 'laugh' ||
          primary.verb === 'joke'));

    if (!isMutual && actorIndices.length === 1 && targetIndices.length === 1 && actorIndices[0] === targetIndices[0] && cast.length >= 2) {
      targetIndices = [actorIndices[0] === 0 ? 1 : 0];
    }

    const finalActorIdx = actorIndices[0] ?? 0;
    const finalTargetIdx = targetIndices[0] ?? (finalActorIdx === 0 && cast.length > 1 ? 1 : 0);
    prevActorIdx = finalActorIdx;
    prevTargetIdx = finalTargetIdx;
    prevWasDirectedOffensive =
      !isMutual &&
      ['push', 'slap', 'hit', 'kick', 'trip', 'attack', 'chase'].includes(primary.verb);

    parsed.push({
      rawClause: clauseText,
      verb: primary.verb,
      actorIndices: actorIndices.length > 0 ? actorIndices : [0],
      targetIndices,
      isMutual,
      spatial: clauseSpatial,
      wantsSpeech: wantsSpeechGlobal || primary.verb === 'talk' || primary.verb === 'apologize' || primary.verb === 'praise' || primary.verb === 'joke',
      handItemHint,
    });
  }

  return parsed;
}

export function inspectCausalGraph(
  rawPrompt: string,
  cast: CausalCastMember[]
): CausalGraphInspection {
  const clauses = parseCausalActionGraph(rawPrompt, cast);
  const explicitFallCue =
    /\b(falls?(?:\s+down)?|fell(?:\s+down)?|knock(?:s|ed)?\s+(?:him|her|them|[a-z]+)?\s*down|tumbles?|collaps(?:e|es|ed))\b|পড়ে\s*যায়|পড়ে\s*যায়|পড়ে\s*গেল|পড়ে\s*গেল/i.test(
      rawPrompt
    );
  const needsFallConsequence = clauses.some(
    (c) =>
      (!c.isMutual && ['push', 'kick', 'trip', 'fall'].includes(c.verb)) ||
      (!c.isMutual && (c.verb === 'slap' || c.verb === 'hit') && explicitFallCue)
  );
  const needsStopBlock = clauses.some((c) => !c.isMutual && c.verb === 'stop');
  const needsSlapImpact = clauses.some(
    (c) => !c.isMutual && (c.verb === 'slap' || c.verb === 'hit')
  );
  const needsChaseFlee = clauses.some(
    (c) => !c.isMutual && (c.verb === 'chase' || c.verb === 'flee')
  );
  const needsHelpStandUp = clauses.some(
    (c) => ['help_up', 'comfort', 'apologize', 'rescue'].includes(c.verb)
  );
  const needsFromBehind = clauses.some((c) => c.spatial === 'from_behind');

  const expectedTargetReactions: Animation2DState[] = [];
  if (needsFallConsequence) expectedTargetReactions.push('Fall Down');
  if (needsSlapImpact && !needsFallConsequence) expectedTargetReactions.push('Scared / Shiver');
  if (needsChaseFlee) expectedTargetReactions.push('Run');

  const hasAsymmetricCauseAndEffect =
    cast.length >= 2 &&
    clauses.some(
      (c) =>
        !c.isMutual &&
        c.targetIndices.length > 0 &&
        ['push', 'slap', 'hit', 'kick', 'trip', 'stop', 'attack', 'chase', 'help_up', 'comfort', 'apologize', 'give', 'praise', 'rescue'].includes(c.verb)
    );

  return {
    clauses,
    hasAsymmetricCauseAndEffect,
    expectedTargetReactions,
    needsFallConsequence,
    needsStopBlock,
    needsSlapImpact,
    needsChaseFlee,
    needsHelpStandUp,
    needsFromBehind,
  };
}

const CONTACT_REQUIRED_VERBS = new Set<CausalVerb>([
  'push',
  'slap',
  'hit',
  'kick',
  'trip',
  'stop',
  'attack',
  'hug',
  'kiss',
  'give',
  'help_up',
  'comfort',
  'apologize',
  'rescue',
]);

interface ActorSim {
  x: number;
  y: number;
  flipX: boolean;
  posture: 'standing' | 'fallen' | 'sitting';
  activity: Animation2DState;
  expression: Expression2D;
  handItem: ActorHandItem2D | null;
  steps: ActorStep2D[];
}

function pushStepClean(
  sim: ActorSim,
  step: ActorStep2D
): void {
  const prev = sim.steps[sim.steps.length - 1];
  const fromX = prev ? prev.toX : step.fromX;
  const fromY = prev ? prev.toY : step.fromY;
  const clampedStart = prev ? Math.max(prev.endTime, step.startTime) : step.startTime;
  const clampedEnd = Math.max(clampedStart + 0.15, step.endTime);

  sim.steps.push({
    ...step,
    startTime: Number(clampedStart.toFixed(2)),
    endTime: Number(clampedEnd.toFixed(2)),
    fromX: Number(fromX.toFixed(3)),
    fromY: Number(fromY.toFixed(3)),
    toX: Number(clamp(step.toX, 0.1, 0.9).toFixed(3)),
    toY: Number(clamp(step.toY, 0.24, 0.94).toFixed(3)),
  });
  sim.x = clamp(step.toX, 0.1, 0.9);
  sim.y = clamp(step.toY, 0.24, 0.94);
  if (typeof step.flipX === 'boolean') sim.flipX = step.flipX;
  sim.activity = step.activity;
  if (step.expression) sim.expression = step.expression;
  if (step.handItem !== undefined) sim.handItem = step.handItem;
}

function holdOtherActorsUntil(
  sims: ActorSim[],
  activeSet: Set<number>,
  startTime: number,
  endTime: number,
  overrideState?: Map<number, { activity?: Animation2DState; expression?: Expression2D; flipX?: boolean; dialogue?: string }>
): void {
  if (endTime <= startTime + 0.05) return;
  for (let i = 0; i < sims.length; i++) {
    if (activeSet.has(i)) continue;
    const sim = sims[i];
    const ov = overrideState?.get(i);
    const holdAct: Animation2DState =
      ov?.activity ??
      (sim.posture === 'fallen'
        ? 'Fall Down'
        : sim.posture === 'sitting'
          ? 'Sit'
          : 'Idle');
    pushStepClean(sim, {
      startTime,
      endTime,
      fromX: sim.x,
      fromY: sim.y,
      toX: sim.x,
      toY: sim.y,
      flipX: ov?.flipX ?? sim.flipX,
      activity: holdAct,
      expression: ov?.expression ?? sim.expression,
      handItem: sim.handItem,
      dialogue: ov?.dialogue ?? '',
    });
  }
}

function buildContextualDialogue(
  kind: string,
  role: 'actor' | 'target',
  verb: CausalVerb,
  isBangla: boolean,
  wantsSpeech: boolean
): string {
  const isFierce = kind === 'lion' || kind === 'tiger' || kind === 'dog' || kind === 'monster';
  if (verb === 'stop') {
    if (role === 'actor') return isBangla ? 'এই দাঁড়াও! থামো!' : 'Hey, stop right there!';
    return isBangla ? 'কী হয়েছে?' : 'Whoa! What happened?';
  }
  if (verb === 'slap' || verb === 'hit') {
    if (role === 'target') return isBangla ? 'উফ! খুব ব্যথা পেলাম!' : 'Ouch! That hurt!';
    return wantsSpeech ? (isBangla ? 'এই নে!' : 'Take that!') : '';
  }
  if (verb === 'push' || verb === 'kick' || verb === 'trip') {
    if (role === 'target') {
      return isBangla ? 'উফ! ব্যথা পেলাম!' : 'Whoa! Ouch!';
    }
    if (wantsSpeech) {
      return isBangla ? 'রাস্তা থেকে সরে দাঁড়াও!' : 'Move out of my way!';
    }
    return '';
  }
  if (verb === 'attack') {
    if (role === 'target') return isBangla ? 'বাঁচাও! সাহায্য করো!' : 'Help! Watch out!';
    if (isFierce) return isBangla ? 'হালুম! গর্জন! 🦁' : 'ROAR! 💥';
    return isBangla ? 'এই নে! 💥' : 'Take this! 💥';
  }
  if (verb === 'chase' || verb === 'flee') {
    if (role === 'target') return isBangla ? 'বাঁচাও! ওরে বাবা!' : 'Help! Gotta run!';
    return isBangla ? 'দাঁড়াও! ধরছি তোমায়!' : 'Hey, come back here!';
  }
  if (verb === 'apologize') {
    if (role === 'actor') return isBangla ? 'সরি! আমার ভুল হয়ে গেছে!' : 'I am so sorry!';
    return isBangla ? 'ঠিক আছে, মাফ করলাম!' : 'It is okay, thank you!';
  }
  if (verb === 'help_up' || verb === 'comfort' || verb === 'rescue') {
    if (role === 'actor') return isBangla ? 'হাত ধরো, আমি তুলছি!' : 'Grab my hand, let me help you up!';
    return isBangla ? 'ধন্যবাদ বন্ধু!' : 'Thank you so much!';
  }
  if (verb === 'give' || verb === 'praise') {
    if (role === 'actor') return isBangla ? 'এটা তোমার জন্য!' : 'This is for you!';
    return isBangla ? 'অনেক ধন্যবাদ! দারুণ!' : 'Thank you! I love it!';
  }
  if (verb === 'joke') {
    return isBangla
      ? role === 'actor'
        ? 'শোনো একটা দারুণ মজার জোকস!'
        : 'হাহাহা! কী মজার কথা!'
      : role === 'actor'
        ? 'Wait till you hear this funny joke!'
        : 'Hahaha! That is hilarious!';
  }
  if (!wantsSpeech) return '';
  if (verb === 'talk') {
    return isBangla
      ? role === 'actor'
        ? 'চলো কথা বলি!'
        : 'হ্যাঁ, বলো কী হয়েছে!'
      : role === 'actor'
        ? 'Hey, listen to this!'
        : 'Yes, tell me all about it!';
  }
  return '';
}

/**
 * Deterministic Cause-and-Effect Story & Physics Choreography Compiler.
 * Enforces Actor -> Target asymmetric roles, spatial facing rules (from behind / face-to-face / away),
 * mandatory approach-to-contact before physical actions, and automatic target reactions.
 */
export function compileCausalStoryScene(options: {
  prompt: string;
  cast: CausalCastMember[];
  backgroundId?: BackgroundId;
  keepCurrentBackground?: boolean;
  existingBackgroundId?: BackgroundId;
  variationSeed: number;
  targetDuration?: number;
  handItemFallback?: ActorHandItem2D | null;
  detectBackgroundFn: (prompt: string) => BackgroundId;
  detectExplicitLocationFn: (prompt: string) => BackgroundId | null;
  detectEffectsFn: (prompt: string) => Effect2DId[];
}): Record<string, unknown> {
  const prompt = fuzzyNormalizePromptForCompiler(options.prompt);
  const isBangla = /[\u0980-\u09FF]/.test(prompt);
  const explicitLoc = options.detectExplicitLocationFn(prompt);
  const bg: BackgroundId =
    options.keepCurrentBackground && options.existingBackgroundId
      ? options.existingBackgroundId
      : options.existingBackgroundId
        ? explicitLoc || options.existingBackgroundId
        : explicitLoc || options.detectBackgroundFn(prompt);

  const groundY = BACKGROUND_META[bg]?.groundY ?? 0.84;
  const cast = options.cast;
  const clauses = parseCausalActionGraph(prompt, cast);
  const { explicitSeconds, lengthHint } = parsePromptDurationSeconds(prompt);

  // Initialize deterministic spatial placements from the opening clause
  const firstClause = clauses[0];
  const firstActorIdx = firstClause?.actorIndices[0] ?? 0;
  const firstTargetIdx =
    firstClause?.targetIndices[0] ?? (cast.length > 1 ? (firstActorIdx === 0 ? 1 : 0) : 0);
  const fromLeftExplicit = firstClause?.spatial === 'from_left';
  const fromRightExplicit = firstClause?.spatial === 'from_right';

  const sims: ActorSim[] = cast.map((member, idx) => {
    let initX = 0.5;
    let initFlipX = false;

    if (cast.length === 1) {
      initX = fromLeftExplicit ? 0.14 : fromRightExplicit ? 0.86 : 0.42;
      initFlipX = fromRightExplicit;
    } else if (firstClause?.spatial === 'from_behind') {
      if (idx === firstActorIdx) {
        initX = 0.18;
        initFlipX = false; // Approaches from left facing right toward Target's back
      } else if (idx === firstTargetIdx) {
        initX = 0.62;
        initFlipX = false; // Faces AWAY (facing right, back turned to Actor!)
      } else {
        initX = clamp(0.84 - idx * 0.08, 0.14, 0.88);
        initFlipX = true;
      }
    } else if (firstClause?.verb === 'chase' || firstClause?.verb === 'flee' || firstClause?.spatial === 'away') {
      if (idx === firstActorIdx) {
        initX = 0.16;
        initFlipX = false; // Chaser runs left -> right
      } else if (idx === firstTargetIdx) {
        initX = 0.44;
        initFlipX = false; // Fleeing target faces AWAY (right) ready to run!
      } else {
        initX = 0.84;
        initFlipX = true;
      }
    } else {
      const isLeft =
        fromRightExplicit
          ? idx !== firstActorIdx
          : idx === firstActorIdx || (idx !== firstTargetIdx && idx % 2 === 0);
      initX =
        idx === firstActorIdx
          ? isLeft
            ? 0.22
            : 0.78
          : idx === firstTargetIdx
            ? isLeft
              ? 0.24
              : 0.74
            : clamp(0.14 + idx * 0.22, 0.14, 0.86);
      initFlipX = !isLeft;
    }

    const startExpr: Expression2D =
      firstClause?.verb === 'attack' || firstClause?.verb === 'chase'
        ? idx === firstActorIdx
          ? 'Angry'
          : 'Scared'
        : 'Happy';

    return {
      x: initX,
      y: firstClause?.verb === 'fly' ? 0.42 : groundY,
      flipX: initFlipX,
      posture: 'standing',
      activity: 'Idle',
      expression: startExpr,
      handItem:
        idx === firstActorIdx
          ? firstClause?.handItemHint || options.handItemFallback || member.sourceActor?.handItem || null
          : member.sourceActor?.handItem || null,
      steps: [],
    };
  });

  let tCursor = 0;
  const cameraShots: CameraShot2D[] = [];
  const effectsSet = new Set<Effect2DId>(options.detectEffectsFn(prompt));

  // Contact distance (~48–55px on 1280px stage => ~0.052 normalized width)
  const CONTACT_DIST = 0.054;

  const ensureActorContactsTarget = (
    actorIdx: number,
    targetIdx: number,
    gait: 'Walk' | 'Run',
    intentExpr: Expression2D,
    targetSpatial: SpatialCue,
    activeHandItem: ActorHandItem2D | null
  ): void => {
    const a = sims[actorIdx];
    const t = sims[targetIdx];
    const approachFromLeft = a.x <= t.x;
    const desiredContactDist = gait === 'Run' ? 0.058 : CONTACT_DIST;
    const destX = clamp(
      t.x + (approachFromLeft ? -desiredContactDist : desiredContactDist),
      0.12,
      0.88
    );
    const dist = Math.abs(destX - a.x);
    const faceTarget = t.x < destX;

    if (dist > 0.018) {
      const walkTime = clamp(
        computeWalkDurationSec(a.x, a.y, destX, groundY, gait === 'Run' ? 1.85 : 1.05),
        1.1,
        2.6
      );
      const tEnd = tCursor + walkTime;

      pushStepClean(a, {
        startTime: tCursor,
        endTime: tEnd,
        fromX: a.x,
        fromY: a.y,
        toX: destX,
        toY: groundY,
        flipX: destX < a.x,
        activity: gait,
        expression: intentExpr,
        handItem: activeHandItem ?? a.handItem,
        dialogue: '',
      });

      const targetFacesActor = a.x < t.x;
      const tgtFacing =
        targetSpatial === 'from_behind' || targetSpatial === 'away'
          ? !targetFacesActor // Target faces AWAY while Actor approaches from behind!
          : targetFacesActor; // Target faces Actor cleanly

      const holdMap = new Map<
        number,
        { activity?: Animation2DState; expression?: Expression2D; flipX?: boolean; dialogue?: string }
      >();
      holdMap.set(targetIdx, {
        activity: t.posture === 'fallen' ? 'Fall Down' : 'Idle',
        expression: t.posture === 'fallen' ? 'Cry' : t.expression,
        flipX: tgtFacing,
        dialogue: '',
      });
      holdOtherActorsUntil(sims, new Set([actorIdx]), tCursor, tEnd, holdMap);
      tCursor = tEnd;
    } else {
      a.flipX = faceTarget;
      if (targetSpatial !== 'from_behind' && targetSpatial !== 'away') {
        t.flipX = a.x < t.x;
      }
    }
  };

  for (let cIdx = 0; cIdx < clauses.length; cIdx++) {
    const clause = clauses[cIdx];
    const verb = clause.verb;
    const aIdx = clause.actorIndices[0] ?? 0;
    const tIdx =
      clause.targetIndices[0] ??
      (cast.length > 1 ? (aIdx === 0 ? 1 : 0) : 0);
    const hasDistinctTarget = cast.length >= 2 && aIdx !== tIdx && clause.targetIndices.length > 0;
    const actorItem = clause.handItemHint ?? sims[aIdx].handItem;

    // --------------------------------------------------------------
    // 1. MUTUAL ACTIONS ("boy and girl hug", "attack each other", "dance")
    // --------------------------------------------------------------
    if (clause.isMutual && cast.length >= 2) {
      if (verb === 'hug' || verb === 'kiss') {
        effectsSet.add('love');
        // Approach center if far apart
        const distBetween = Math.abs(sims[0].x - sims[1].x);
        if (distBetween > 0.12) {
          const walkDur = 1.6;
          const tAppEnd = tCursor + walkDur;
          sims.forEach((sim, i) => {
            const side = i % 2 === 0 ? -1 : 1;
            const cX = clamp(0.5 + side * 0.044, 0.2, 0.8);
            pushStepClean(sim, {
              startTime: tCursor,
              endTime: tAppEnd,
              fromX: sim.x,
              fromY: groundY,
              toX: cX,
              toY: groundY,
              flipX: cX < sim.x,
              activity: 'Walk',
              expression: 'Love Eyes',
              handItem: sim.handItem,
              dialogue: '',
            });
          });
          tCursor = tAppEnd;
        }
        const hugDur = 3.2;
        const tHugEnd = tCursor + hugDur;
        sims.forEach((sim, i) => {
          const side = i % 2 === 0 ? -1 : 1;
          pushStepClean(sim, {
            startTime: tCursor,
            endTime: tHugEnd,
            fromX: sim.x,
            fromY: groundY,
            toX: clamp(0.5 + side * 0.042, 0.2, 0.8),
            toY: groundY,
            flipX: i % 2 === 1,
            activity: 'Hug',
            expression: 'Love Eyes',
            handItem: sim.handItem,
            dialogue: clause.wantsSpeech
              ? buildContextualDialogue(cast[i].kind, i === 0 ? 'actor' : 'target', 'hug', isBangla, true)
              : '',
          });
        });
        cameraShots.push({
          startTime: tCursor,
          endTime: tHugEnd,
          preset: 'closeup',
          zoom: 1.38,
          focusX: 0.5,
          focusY: 0.56,
        });
        tCursor = tHugEnd;
        continue;
      }

      if (verb === 'attack' || verb === 'push' || verb === 'hit' || verb === 'kick' || verb === 'slap') {
        const distBetween = Math.abs(sims[0].x - sims[1].x);
        if (distBetween > 0.14) {
          const runDur = 1.6;
          const tRunEnd = tCursor + runDur;
          sims.forEach((sim, i) => {
            const side = i % 2 === 0 ? -1 : 1;
            const clashX = clamp(0.5 + side * 0.056, 0.2, 0.8);
            pushStepClean(sim, {
              startTime: tCursor,
              endTime: tRunEnd,
              fromX: sim.x,
              fromY: groundY,
              toX: clashX,
              toY: groundY,
              flipX: clashX < sim.x,
              activity: 'Run',
              expression: 'Angry',
              handItem: sim.handItem,
              dialogue: '',
            });
          });
          tCursor = tRunEnd;
        }
        const fightDur = 4.2;
        const tFightEnd = tCursor + fightDur;
        sims.forEach((sim, i) => {
          pushStepClean(sim, {
            startTime: tCursor,
            endTime: tFightEnd,
            fromX: sim.x,
            fromY: groundY,
            toX: sim.x,
            toY: groundY,
            flipX: i % 2 === 1,
            activity: verb === 'push' ? 'Push' : 'Fight / Punch',
            expression: 'Angry',
            handItem: sim.handItem,
            dialogue: buildContextualDialogue(cast[i].kind, 'actor', 'attack', isBangla, true),
          });
        });
        cameraShots.push({
          startTime: tCursor,
          endTime: tFightEnd,
          preset: 'zoomIn',
          zoom: 1.25,
          focusX: 0.5,
          focusY: 0.6,
        });
        tCursor = tFightEnd;
        continue;
      }

      // Synchronized Celebration / Dance / Joke
      if (verb === 'celebrate' || verb === 'dance') {
        if (verb === 'celebrate') effectsSet.add('confetti');
      }
      const syncDur = 2.8;
      const tSyncEnd = tCursor + syncDur;
      const syncAct: Animation2DState =
        verb === 'dance'
          ? 'Dance'
          : verb === 'celebrate'
            ? 'Clap'
            : verb === 'joke' || verb === 'laugh'
              ? 'Laugh'
              : 'Idle';
      const syncExpr: Expression2D = verb === 'joke' || verb === 'laugh' ? 'Laughing' : 'Happy';
      sims.forEach((sim, i) => {
        pushStepClean(sim, {
          startTime: tCursor,
          endTime: tSyncEnd,
          fromX: sim.x,
          fromY: groundY,
          toX: sim.x,
          toY: groundY,
          flipX: cast.length > 1 ? i % 2 === 1 : sim.flipX,
          activity: syncAct,
          expression: syncExpr,
          handItem: sim.handItem,
          dialogue:
            verb === 'joke'
              ? buildContextualDialogue(cast[i].kind, i === 0 ? 'actor' : 'target', 'joke', isBangla, true)
              : '',
        });
      });
      tCursor = tSyncEnd;
      continue;
    }

    // --------------------------------------------------------------
    // 1.5 STOP / BLOCK IN PATH ("A girl stops a boy on the road...")
    // --------------------------------------------------------------
    if (hasDistinctTarget && verb === 'stop') {
      const a = sims[aIdx];
      const t = sims[tIdx];

      if (a.steps.length === 0 && t.steps.length === 0) {
        // Both walk along the road toward an intercept point before Actor raises halting hand!
        const tLeftOfA = t.x <= a.x;
        const tMeetX = tLeftOfA ? 0.46 : 0.54;
        const aMeetX = tLeftOfA ? 0.525 : 0.475;
        const walkEnd = tCursor + 1.45;

        pushStepClean(t, {
          startTime: tCursor,
          endTime: walkEnd,
          fromX: t.x,
          fromY: groundY,
          toX: tMeetX,
          toY: groundY,
          flipX: tMeetX < t.x,
          activity: 'Walk',
          expression: 'Happy',
          handItem: t.handItem,
          dialogue: '',
        });
        pushStepClean(a, {
          startTime: tCursor,
          endTime: walkEnd,
          fromX: a.x,
          fromY: groundY,
          toX: aMeetX,
          toY: groundY,
          flipX: aMeetX < a.x,
          activity: 'Walk',
          expression: 'Angry',
          handItem: actorItem,
          dialogue: '',
        });
        holdOtherActorsUntil(sims, new Set([aIdx, tIdx]), tCursor, walkEnd);
        tCursor = walkEnd;
      } else {
        ensureActorContactsTarget(aIdx, tIdx, 'Walk', 'Angry', 'face_to_face', actorItem);
      }

      const actorFacesLeft = t.x < a.x;
      const stopEnd = tCursor + 0.95;
      pushStepClean(a, {
        startTime: tCursor,
        endTime: stopEnd,
        fromX: a.x,
        fromY: groundY,
        toX: a.x,
        toY: groundY,
        flipX: actorFacesLeft,
        activity: 'Stop / Hand-Raise',
        expression: 'Angry',
        handItem: actorItem,
        dialogue: buildContextualDialogue(cast[aIdx].kind, 'actor', 'stop', isBangla, true),
      });
      pushStepClean(t, {
        startTime: tCursor,
        endTime: stopEnd,
        fromX: t.x,
        fromY: groundY,
        toX: t.x,
        toY: groundY,
        flipX: !actorFacesLeft,
        activity: 'Idle',
        expression: 'Surprised',
        handItem: t.handItem,
        dialogue: buildContextualDialogue(cast[tIdx].kind, 'target', 'stop', isBangla, true),
      });
      holdOtherActorsUntil(sims, new Set([aIdx, tIdx]), tCursor, stopEnd);
      tCursor = stopEnd;
      continue;
    }

    // --------------------------------------------------------------
    // 2. CAUSE-AND-EFFECT: SLAP / HIT (Shock Recoil + Cry) vs PUSH / KICK / TRIP (Fall Down)
    // --------------------------------------------------------------
    if (hasDistinctTarget && (verb === 'push' || verb === 'slap' || verb === 'hit' || verb === 'kick' || verb === 'trip')) {
      const gait: 'Walk' | 'Run' = verb === 'kick' ? 'Run' : 'Walk';
      ensureActorContactsTarget(aIdx, tIdx, gait, 'Angry', clause.spatial, actorItem);

      const a = sims[aIdx];
      const t = sims[tIdx];
      const actorFacesLeft = t.x < a.x;
      const awaySign = t.x >= a.x ? 1 : -1;
      const targetFacesTowardActor = clause.spatial === 'from_behind' ? actorFacesLeft : !actorFacesLeft;

      const nextClause = clauses[cIdx + 1];
      const explicitFallInPrompt =
        /\b(falls?(?:\s+down)?|fell(?:\s+down)?|knock(?:s|ed)?\s+(?:him|her|them|[a-z]+)?\s*down|tumbles?|collaps(?:e|es|ed))\b|পড়ে\s*যায়|পড়ে\s*যায়|পড়ে\s*গেল|পড়ে\s*গেল/i.test(
          prompt
        );
      const shouldKnockDown =
        verb === 'push' ||
        verb === 'kick' ||
        verb === 'trip' ||
        nextClause?.verb === 'fall' ||
        explicitFallInPrompt;

      if (!shouldKnockDown && (verb === 'slap' || verb === 'hit')) {
        // SLAP / HIT WITHOUT FALL: Crisp strike + SLAP! comic burst + Target shocked recoil -> Cry!
        const impactEnd = tCursor + 0.85;
        const recoilX = clamp(t.x + awaySign * 0.055, 0.14, 0.88);
        pushStepClean(a, {
          startTime: tCursor,
          endTime: impactEnd,
          fromX: a.x,
          fromY: groundY,
          toX: a.x,
          toY: groundY,
          flipX: actorFacesLeft,
          activity: 'Fight / Punch',
          expression: 'Angry',
          handItem: actorItem,
          sfx: verb === 'slap' ? 'SLAP! 💥' : 'BAM! 💥',
          dialogue: buildContextualDialogue(cast[aIdx].kind, 'actor', verb, isBangla, clause.wantsSpeech),
        });
        pushStepClean(t, {
          startTime: tCursor,
          endTime: impactEnd,
          fromX: t.x,
          fromY: groundY,
          toX: recoilX,
          toY: groundY,
          flipX: targetFacesTowardActor,
          activity: 'Scared / Shiver',
          expression: 'Surprised',
          handItem: t.handItem,
          dialogue: buildContextualDialogue(cast[tIdx].kind, 'target', verb, isBangla, true),
        });
        holdOtherActorsUntil(sims, new Set([aIdx, tIdx]), tCursor, impactEnd);
        tCursor = impactEnd;

        // Hurt / Crying reaction hold (NEVER smiling Happy!)
        const hurtEnd = tCursor + 1.8;
        pushStepClean(a, {
          startTime: tCursor,
          endTime: hurtEnd,
          fromX: a.x,
          fromY: groundY,
          toX: a.x,
          toY: groundY,
          flipX: actorFacesLeft,
          activity: 'Idle',
          expression: 'Angry',
          handItem: actorItem,
          dialogue: '',
        });
        pushStepClean(t, {
          startTime: tCursor,
          endTime: hurtEnd,
          fromX: t.x,
          fromY: groundY,
          toX: t.x,
          toY: groundY,
          flipX: targetFacesTowardActor,
          activity: 'Scared / Shiver',
          expression: 'Cry',
          handItem: t.handItem,
          dialogue: isBangla ? 'কান্না পাচ্ছে... 😢' : 'Ow... why did you do that? 😢',
        });
        holdOtherActorsUntil(sims, new Set([aIdx, tIdx]), tCursor, hurtEnd);
        cameraShots.push({
          startTime: tCursor - 0.65,
          endTime: hurtEnd,
          preset: 'closeup',
          zoom: 1.24,
          focusX: clamp((a.x + recoilX) * 0.5, 0.15, 0.85),
          focusY: 0.62,
        });
        tCursor = hurtEnd;
        continue;
      }

      // Phase A: Contact Strike / Shove at exact contact point (~0.75s)
      const impactEnd = tCursor + 0.75;
      pushStepClean(a, {
        startTime: tCursor,
        endTime: impactEnd,
        fromX: a.x,
        fromY: groundY,
        toX: a.x,
        toY: groundY,
        flipX: actorFacesLeft,
        activity: verb === 'push' || verb === 'trip' ? 'Push' : 'Fight / Punch',
        expression: 'Angry',
        handItem: actorItem,
        sfx: verb === 'slap' ? 'SLAP! 💥' : verb === 'push' || verb === 'trip' ? 'SHOVE!' : 'BAM! 💥',
        dialogue: buildContextualDialogue(cast[aIdx].kind, 'actor', verb, isBangla, clause.wantsSpeech),
      });
      pushStepClean(t, {
        startTime: tCursor,
        endTime: impactEnd,
        fromX: t.x,
        fromY: groundY,
        toX: t.x,
        toY: groundY,
        flipX: targetFacesTowardActor,
        activity: 'Scared / Shiver',
        expression: 'Surprised',
        handItem: t.handItem,
        dialogue: '',
      });
      holdOtherActorsUntil(sims, new Set([aIdx, tIdx]), tCursor, impactEnd);
      tCursor = impactEnd;

      // Phase B: Knockback slide + Target immediately enters Fall Down (Lying on Ground 90°)!
      const fallEnd = tCursor + 2.2;
      const landX = clamp(t.x + awaySign * 0.11, 0.14, 0.88);
      const fallExpr: Expression2D =
        nextClause?.verb === 'cry' ? 'Cry' : verb === 'push' || verb === 'trip' ? 'Surprised' : 'Cry';

      pushStepClean(a, {
        startTime: tCursor,
        endTime: fallEnd,
        fromX: a.x,
        fromY: groundY,
        toX: a.x,
        toY: groundY,
        flipX: actorFacesLeft,
        activity: 'Idle',
        expression: 'Angry',
        handItem: actorItem,
        dialogue: '',
      });
      pushStepClean(t, {
        startTime: tCursor,
        endTime: fallEnd,
        fromX: t.x,
        fromY: groundY,
        toX: landX,
        toY: groundY,
        flipX: targetFacesTowardActor,
        activity: 'Fall Down',
        expression: fallExpr,
        handItem: t.handItem,
        sfx: 'THUD!',
        dialogue: buildContextualDialogue(cast[tIdx].kind, 'target', verb, isBangla, true),
      });
      t.posture = 'fallen';
      holdOtherActorsUntil(sims, new Set([aIdx, tIdx]), tCursor, fallEnd);

      cameraShots.push({
        startTime: tCursor - 0.5,
        endTime: fallEnd,
        preset: 'closeup',
        zoom: 1.24,
        focusX: clamp((a.x + landX) * 0.5, 0.15, 0.85),
        focusY: 0.65,
      });

      tCursor = fallEnd;
      continue;
    }

    // --------------------------------------------------------------
    // 3. ONE-SIDED ATTACK (Approach -> Strike -> Target Recoil & Fall)
    // --------------------------------------------------------------
    if (hasDistinctTarget && verb === 'attack') {
      ensureActorContactsTarget(aIdx, tIdx, 'Run', 'Angry', clause.spatial, actorItem);
      const a = sims[aIdx];
      const t = sims[tIdx];
      const actorFacesLeft = t.x < a.x;
      const awaySign = t.x >= a.x ? 1 : -1;

      const strikeEnd = tCursor + 1.8;
      pushStepClean(a, {
        startTime: tCursor,
        endTime: strikeEnd,
        fromX: a.x,
        fromY: groundY,
        toX: a.x,
        toY: groundY,
        flipX: actorFacesLeft,
        activity: 'Fight / Punch',
        expression: 'Angry',
        handItem: actorItem,
        dialogue: buildContextualDialogue(cast[aIdx].kind, 'actor', 'attack', isBangla, true),
      });
      pushStepClean(t, {
        startTime: tCursor,
        endTime: strikeEnd,
        fromX: t.x,
        fromY: groundY,
        toX: clamp(t.x + awaySign * 0.04, 0.14, 0.86),
        toY: groundY,
        flipX: clause.spatial === 'from_behind' ? actorFacesLeft : !actorFacesLeft,
        activity: 'Scared / Shiver',
        expression: 'Scared',
        handItem: t.handItem,
        dialogue: buildContextualDialogue(cast[tIdx].kind, 'target', 'attack', isBangla, true),
      });
      holdOtherActorsUntil(sims, new Set([aIdx, tIdx]), tCursor, strikeEnd);
      tCursor = strikeEnd;

      const knockEnd = tCursor + 2.0;
      const knockX = clamp(t.x + awaySign * 0.09, 0.14, 0.88);
      pushStepClean(a, {
        startTime: tCursor,
        endTime: knockEnd,
        fromX: a.x,
        fromY: groundY,
        toX: a.x,
        toY: groundY,
        flipX: actorFacesLeft,
        activity: 'Fight / Punch',
        expression: 'Angry',
        handItem: actorItem,
        dialogue: '',
      });
      pushStepClean(t, {
        startTime: tCursor,
        endTime: knockEnd,
        fromX: t.x,
        fromY: groundY,
        toX: knockX,
        toY: groundY,
        flipX: !actorFacesLeft,
        activity: 'Fall Down',
        expression: 'Scared',
        handItem: t.handItem,
        dialogue: buildContextualDialogue(cast[tIdx].kind, 'target', 'attack', isBangla, true),
      });
      t.posture = 'fallen';
      holdOtherActorsUntil(sims, new Set([aIdx, tIdx]), tCursor, knockEnd);
      tCursor = knockEnd;
      continue;
    }

    // --------------------------------------------------------------
    // 4. CHASE / SCARED RUN AWAY (Target faces AWAY & sprints ahead, with Cry if requested!)
    // --------------------------------------------------------------
    if (hasDistinctTarget && (verb === 'chase' || verb === 'flee')) {
      const a = sims[aIdx];
      const t = sims[tIdx];
      const chaseRight = a.x <= t.x;
      const nextClause = clauses[cIdx + 1];
      const nextIsFleeOrCry = nextClause?.verb === 'flee' || nextClause?.verb === 'cry';
      const wantsCryHere =
        /\b(cr(?:y|ies|ying|ied)|weeps?|sobs?|sobbing|tears?)\b|কান্না|কাঁদ|কাঁদে/i.test(
          clause.rawClause + ' ' + (nextClause?.rawClause ?? '')
        );
      const fleeDest = nextIsFleeOrCry ? (chaseRight ? 0.68 : 0.32) : chaseRight ? 0.86 : 0.14;
      const chaserDest = clamp(fleeDest + (chaseRight ? -0.15 : 0.15), 0.12, 0.88);
      const chaseDur = nextIsFleeOrCry ? 1.8 : 2.8;
      const chaseEnd = tCursor + chaseDur;

      pushStepClean(a, {
        startTime: tCursor,
        endTime: chaseEnd,
        fromX: a.x,
        fromY: groundY,
        toX: chaserDest,
        toY: groundY,
        flipX: !chaseRight,
        activity: 'Run',
        expression: 'Angry',
        handItem: actorItem,
        dialogue: buildContextualDialogue(cast[aIdx].kind, 'actor', 'chase', isBangla, true),
      });
      pushStepClean(t, {
        startTime: tCursor,
        endTime: chaseEnd,
        fromX: t.x,
        fromY: groundY,
        toX: fleeDest,
        toY: groundY,
        flipX: !chaseRight, // Target faces AWAY in flee direction!
        activity: 'Run',
        expression: wantsCryHere ? 'Cry' : 'Scared',
        handItem: t.handItem,
        dialogue: buildContextualDialogue(cast[tIdx].kind, 'target', 'chase', isBangla, true),
      });
      t.posture = 'standing';
      holdOtherActorsUntil(sims, new Set([aIdx, tIdx]), tCursor, chaseEnd);
      tCursor = chaseEnd;
      continue;
    }

    if (!hasDistinctTarget && verb === 'flee') {
      const runner = sims[aIdx];
      const prevClause = cIdx > 0 ? clauses[cIdx - 1] : null;
      const chaserIdx =
        prevClause && (prevClause.verb === 'chase' || prevClause.verb === 'attack')
          ? prevClause.actorIndices[0]
          : null;
      const wantsCryInFlee =
        /\b(cr(?:y|ies|ying|ied)|weeps?|sobs?|sobbing|tears?)\b|কান্না|কাঁদ|কাঁদে/i.test(
          clause.rawClause
        );
      const runRight =
        chaserIdx !== null && chaserIdx !== aIdx
          ? sims[chaserIdx].x <= runner.x
          : !runner.flipX;
      const fleeDest = runRight ? 0.88 : 0.12;
      const fleeEnd = tCursor + 2.0;

      pushStepClean(runner, {
        startTime: tCursor,
        endTime: fleeEnd,
        fromX: runner.x,
        fromY: groundY,
        toX: fleeDest,
        toY: groundY,
        flipX: !runRight,
        activity: 'Run',
        expression: wantsCryInFlee ? 'Cry' : 'Scared',
        handItem: actorItem,
        dialogue: wantsCryInFlee
          ? isBangla
            ? 'বাঁচাও! 😭'
            : 'Help! Waaah! 😭'
          : buildContextualDialogue(cast[aIdx].kind, 'target', 'flee', isBangla, true),
      });
      runner.posture = 'standing';

      if (chaserIdx !== null && chaserIdx !== aIdx) {
        const chaser = sims[chaserIdx];
        const chaserDest = clamp(fleeDest + (runRight ? -0.14 : 0.14), 0.12, 0.88);
        pushStepClean(chaser, {
          startTime: tCursor,
          endTime: fleeEnd,
          fromX: chaser.x,
          fromY: groundY,
          toX: chaserDest,
          toY: groundY,
          flipX: !runRight,
          activity: 'Run',
          expression: 'Angry',
          handItem: chaser.handItem,
          dialogue: '',
        });
        holdOtherActorsUntil(sims, new Set([aIdx, chaserIdx]), tCursor, fleeEnd);
      } else {
        holdOtherActorsUntil(sims, new Set([aIdx]), tCursor, fleeEnd);
      }
      tCursor = fleeEnd;
      continue;
    }

    // --------------------------------------------------------------
    // 5. HELP UP / COMFORT / APOLOGIZE / RESCUE (Fallen Target rises to Idle + Happy!)
    // --------------------------------------------------------------
    if (hasDistinctTarget && (verb === 'help_up' || verb === 'comfort' || verb === 'apologize' || verb === 'rescue')) {
      const a = sims[aIdx];
      const t = sims[tIdx];

      // If prompt starts straight with "girl helps boy stand up", start Target on the ground!
      if (t.steps.length === 0 && verb === 'help_up') {
        t.posture = 'fallen';
        t.activity = 'Fall Down';
        t.expression = 'Sad';
      }

      ensureActorContactsTarget(
        aIdx,
        tIdx,
        'Walk',
        verb === 'apologize' ? 'Sad' : 'Happy',
        'face_to_face',
        actorItem
      );

      const actorFacesLeft = t.x < a.x;
      const helpEnd = tCursor + 1.8;

      // Phase A: Actor extends helping/apologetic gesture while Target transitions up!
      pushStepClean(a, {
        startTime: tCursor,
        endTime: helpEnd,
        fromX: a.x,
        fromY: groundY,
        toX: a.x,
        toY: groundY,
        flipX: actorFacesLeft,
        activity: verb === 'apologize' ? 'Pray / Namaste' : 'Wave',
        expression: verb === 'apologize' ? 'Sad' : 'Happy',
        handItem: actorItem,
        dialogue: buildContextualDialogue(cast[aIdx].kind, 'actor', verb, isBangla, true),
      });
      pushStepClean(t, {
        startTime: tCursor,
        endTime: helpEnd,
        fromX: t.x,
        fromY: groundY,
        toX: t.x,
        toY: groundY,
        flipX: !actorFacesLeft,
        activity: 'Idle',
        expression: 'Happy',
        handItem: t.handItem,
        dialogue: buildContextualDialogue(cast[tIdx].kind, 'target', verb, isBangla, true),
      });
      t.posture = 'standing';
      holdOtherActorsUntil(sims, new Set([aIdx, tIdx]), tCursor, helpEnd);
      tCursor = helpEnd;

      // Phase B: Both stand warmly (Hug if comfort, Idle/Happy if help_up/apologize)
      const settleEnd = tCursor + 1.5;
      const settleAct: Animation2DState = verb === 'comfort' ? 'Hug' : 'Idle';
      pushStepClean(a, {
        startTime: tCursor,
        endTime: settleEnd,
        fromX: a.x,
        fromY: groundY,
        toX: a.x,
        toY: groundY,
        flipX: actorFacesLeft,
        activity: settleAct,
        expression: 'Happy',
        handItem: actorItem,
        dialogue: '',
      });
      pushStepClean(t, {
        startTime: tCursor,
        endTime: settleEnd,
        fromX: t.x,
        fromY: groundY,
        toX: t.x,
        toY: groundY,
        flipX: !actorFacesLeft,
        activity: settleAct,
        expression: 'Happy',
        handItem: t.handItem,
        dialogue: '',
      });
      holdOtherActorsUntil(sims, new Set([aIdx, tIdx]), tCursor, settleEnd);
      tCursor = settleEnd;
      continue;
    }

    // --------------------------------------------------------------
    // 6. GIVE GIFT / FLOWER / PRAISE -> Target Happy / Love Eyes
    // --------------------------------------------------------------
    if (hasDistinctTarget && (verb === 'give' || verb === 'praise')) {
      const giveItem =
        actorItem ||
        (verb === 'give' ? { id: 'gift' as BuiltinHandItemId, label: 'Gift', scale: 1, rotationDeg: 0 } : null);
      ensureActorContactsTarget(aIdx, tIdx, 'Walk', 'Happy', 'face_to_face', giveItem);

      const a = sims[aIdx];
      const t = sims[tIdx];
      const actorFacesLeft = t.x < a.x;

      const offerEnd = tCursor + 1.3;
      pushStepClean(a, {
        startTime: tCursor,
        endTime: offerEnd,
        fromX: a.x,
        fromY: groundY,
        toX: a.x,
        toY: groundY,
        flipX: actorFacesLeft,
        activity: verb === 'give' ? 'Point' : 'Wave',
        expression: 'Happy',
        handItem: giveItem,
        dialogue: buildContextualDialogue(cast[aIdx].kind, 'actor', verb, isBangla, true),
      });
      pushStepClean(t, {
        startTime: tCursor,
        endTime: offerEnd,
        fromX: t.x,
        fromY: groundY,
        toX: t.x,
        toY: groundY,
        flipX: !actorFacesLeft,
        activity: 'Idle',
        expression: 'Surprised',
        handItem: t.handItem,
        dialogue: '',
      });
      holdOtherActorsUntil(sims, new Set([aIdx, tIdx]), tCursor, offerEnd);
      tCursor = offerEnd;

      const happyEnd = tCursor + 1.8;
      const isRomanticGive = giveItem?.id === 'flower' || giveItem?.id === 'gift';
      if (isRomanticGive) effectsSet.add('sparkles');
      pushStepClean(a, {
        startTime: tCursor,
        endTime: happyEnd,
        fromX: a.x,
        fromY: groundY,
        toX: a.x,
        toY: groundY,
        flipX: actorFacesLeft,
        activity: 'Idle',
        expression: 'Happy',
        handItem: null,
        dialogue: '',
      });
      pushStepClean(t, {
        startTime: tCursor,
        endTime: happyEnd,
        fromX: t.x,
        fromY: groundY,
        toX: t.x,
        toY: groundY,
        flipX: !actorFacesLeft,
        activity: 'Clap',
        expression: isRomanticGive ? 'Love Eyes' : 'Happy',
        handItem: giveItem,
        dialogue: buildContextualDialogue(cast[tIdx].kind, 'target', verb, isBangla, true),
      });
      holdOtherActorsUntil(sims, new Set([aIdx, tIdx]), tCursor, happyEnd);
      tCursor = happyEnd;
      continue;
    }

    // --------------------------------------------------------------
    // 7. AFFECTION (Directed Hug / Kiss)
    // --------------------------------------------------------------
    if (hasDistinctTarget && (verb === 'hug' || verb === 'kiss')) {
      effectsSet.add('love');
      ensureActorContactsTarget(aIdx, tIdx, 'Walk', 'Love Eyes', 'face_to_face', actorItem);
      const a = sims[aIdx];
      const t = sims[tIdx];
      const actorFacesLeft = t.x < a.x;
      const hugEnd = tCursor + 2.8;
      pushStepClean(a, {
        startTime: tCursor,
        endTime: hugEnd,
        fromX: a.x,
        fromY: groundY,
        toX: a.x,
        toY: groundY,
        flipX: actorFacesLeft,
        activity: 'Hug',
        expression: 'Love Eyes',
        handItem: actorItem,
        dialogue: clause.wantsSpeech
          ? buildContextualDialogue(cast[aIdx].kind, 'actor', 'hug', isBangla, true)
          : '',
      });
      pushStepClean(t, {
        startTime: tCursor,
        endTime: hugEnd,
        fromX: t.x,
        fromY: groundY,
        toX: t.x,
        toY: groundY,
        flipX: !actorFacesLeft,
        activity: 'Hug',
        expression: 'Love Eyes',
        handItem: t.handItem,
        dialogue: '',
      });
      holdOtherActorsUntil(sims, new Set([aIdx, tIdx]), tCursor, hugEnd);
      tCursor = hugEnd;
      continue;
    }

    // --------------------------------------------------------------
    // 8. FALL REACTION CLAUSE ("...and she falls down")
    // --------------------------------------------------------------
    if (verb === 'fall') {
      const target = sims[aIdx];
      if (target.posture === 'fallen' && target.steps.length > 0) {
        // Already knocked into Fall Down by immediately preceding push/hit -> extend seamlessly!
        const last = target.steps[target.steps.length - 1];
        last.endTime = Number((last.endTime + 1.0).toFixed(2));
        tCursor = Math.max(tCursor, last.endTime);
        holdOtherActorsUntil(sims, new Set([aIdx]), last.endTime - 1.0, last.endTime);
        continue;
      }
      const fEnd = tCursor + 2.0;
      pushStepClean(target, {
        startTime: tCursor,
        endTime: fEnd,
        fromX: target.x,
        fromY: groundY,
        toX: target.x,
        toY: groundY,
        flipX: target.flipX,
        activity: 'Fall Down',
        expression: 'Surprised',
        handItem: target.handItem,
        dialogue: isBangla ? 'উফ! পড়ে গেলাম!' : 'Oops! I fell!',
      });
      target.posture = 'fallen';
      holdOtherActorsUntil(sims, new Set([aIdx]), tCursor, fEnd);
      tCursor = fEnd;
      continue;
    }

    // --------------------------------------------------------------
    // 9. JOKE / DANCE / CELEBRATE / SINGLE-ACTOR & CONVERSATION ACTIONS
    // --------------------------------------------------------------
    if (verb === 'joke' || verb === 'celebrate' || verb === 'dance') {
      if (verb === 'celebrate') effectsSet.add('confetti');
      const group = cast.map((_, i) => i);
      const actDur = 2.6;
      const actEnd = tCursor + actDur;
      const gAct: Animation2DState =
        verb === 'dance' ? 'Dance' : verb === 'celebrate' ? 'Clap' : 'Laugh';
      const gExpr: Expression2D = verb === 'joke' ? 'Laughing' : 'Happy';
      group.forEach((i) => {
        const sim = sims[i];
        pushStepClean(sim, {
          startTime: tCursor,
          endTime: actEnd,
          fromX: sim.x,
          fromY: groundY,
          toX: sim.x,
          toY: groundY,
          flipX: cast.length > 1 ? i % 2 === 1 : sim.flipX,
          activity: gAct,
          expression: gExpr,
          handItem: sim.handItem,
          dialogue:
            verb === 'joke'
              ? buildContextualDialogue(cast[i].kind, i === aIdx ? 'actor' : 'target', 'joke', isBangla, true)
              : '',
        });
      });
      tCursor = actEnd;
      continue;
    }

    const simpleActMap: Partial<Record<CausalVerb, Animation2DState>> = {
      walk: 'Walk',
      run: 'Run',
      flee: 'Run',
      stop: 'Stop / Hand-Raise',
      jump: 'Jump',
      sit: 'Sit',
      cry: 'Cry',
      laugh: 'Laugh',
      scared: 'Scared / Shiver',
      wave: 'Wave',
      talk: 'Talk (Lip-Sync)',
      swim: 'Swim',
      eat: 'Eat',
      drink: 'Drink',
      sleep: 'Sleep',
      read: 'Read Book',
      write: 'Write',
      phone: 'Phone Call',
      think: 'Think',
      pray: 'Pray / Namaste',
      drive: 'Drive',
      exercise: 'Exercise',
      fly: 'Fly',
    };
    const simpleExprMap: Partial<Record<CausalVerb, Expression2D>> = {
      cry: 'Cry',
      laugh: 'Laughing',
      scared: 'Scared',
      flee: 'Scared',
      sleep: 'Sad',
    };

    const sim = sims[aIdx];
    const isCryWhileFallen = verb === 'cry' && sim.posture === 'fallen';
    const actState: Animation2DState = isCryWhileFallen
      ? 'Fall Down'
      : simpleActMap[verb] || 'Talk (Lip-Sync)';
    const exprState: Expression2D = simpleExprMap[verb] || 'Happy';

    let toX = sim.x;
    let toY = verb === 'fly' ? 0.38 : groundY;
    if (verb === 'walk' || verb === 'run') {
      if (clause.spatial === 'from_left' || (sim.x < 0.3 && cast.length === 1)) {
        toX = 0.62;
      } else if (clause.spatial === 'from_right' || (sim.x > 0.7 && cast.length === 1)) {
        toX = 0.36;
      } else if (hasDistinctTarget) {
        const tgt = sims[tIdx];
        const fromLeft = sim.x <= tgt.x;
        toX = clamp(tgt.x + (fromLeft ? -0.1 : 0.1), 0.14, 0.86);
      } else {
        toX = clamp(sim.x + (sim.flipX ? -0.18 : 0.18), 0.14, 0.86);
      }
    }

    const segDur =
      verb === 'walk' || verb === 'run'
        ? clamp(computeWalkDurationSec(sim.x, sim.y, toX, toY, verb === 'run' ? 1.8 : 1), 1.4, 3.0)
        : 2.2;
    const segEnd = tCursor + segDur;

    pushStepClean(sim, {
      startTime: tCursor,
      endTime: segEnd,
      fromX: sim.x,
      fromY: sim.y,
      toX,
      toY,
      flipX: Math.abs(toX - sim.x) > 0.015 ? toX < sim.x : sim.flipX,
      activity: actState,
      expression: exprState,
      handItem: actorItem,
      dialogue:
        verb === 'talk'
          ? buildContextualDialogue(cast[aIdx].kind, 'actor', 'talk', isBangla, true)
          : verb === 'cry'
            ? isBangla
              ? 'উফফ... 😥'
              : 'Sniff... why...'
            : '',
    });
    if (verb === 'sit') sim.posture = 'sitting';
    holdOtherActorsUntil(sims, new Set([aIdx]), tCursor, segEnd);
    tCursor = segEnd;
  }

  // Ensure dynamic scene duration matches the real sequence cleanly (never hardcoded 6s!)
  const rawTotal = Math.max(4.0, tCursor);
  const requestedExplicit = options.targetDuration ?? explicitSeconds;
  let finalDur: number;
  if (requestedExplicit !== null && requestedExplicit !== undefined) {
    finalDur = clampSceneDuration(requestedExplicit);
  } else if (lengthHint === 'epic') {
    finalDur = clampSceneDuration(Math.max(20, rawTotal));
  } else if (lengthHint === 'long') {
    finalDur = clampSceneDuration(Math.max(14, rawTotal));
  } else {
    finalDur = clampSceneDuration(rawTotal);
  }

  const timeScale = rawTotal > 0.1 ? finalDur / rawTotal : 1;

  const actors = cast.map((member, idx) => {
    const sim = sims[idx];
    const scaledSteps = sim.steps.map((s, sIdx) => ({
      ...s,
      startTime: Number((s.startTime * timeScale).toFixed(2)),
      endTime:
        sIdx === sim.steps.length - 1
          ? finalDur
          : Number((s.endTime * timeScale).toFixed(2)),
    }));
    const first = scaledSteps[0] || {
      startTime: 0,
      endTime: finalDur,
      fromX: sim.x,
      fromY: sim.y,
      toX: sim.x,
      toY: sim.y,
      flipX: sim.flipX,
      activity: 'Idle' as Animation2DState,
      expression: 'Happy' as Expression2D,
      handItem: sim.handItem,
      dialogue: '',
    };
    const existing = member.sourceActor;
    return {
      id: existing?.id,
      actorType: member.actorType,
      kind: member.propKind ?? member.kind,
      name: member.name,
      customImageUrl: existing?.customImageUrl,
      appearance: existing?.appearance,
      accentColor:
        existing?.accentColor ||
        CHARACTER_2D_META[member.kind]?.defaultColor ||
        (member.propKind ? PROP_2D_META[member.propKind as keyof typeof PROP_2D_META]?.defaultColor : undefined),
      scale: existing?.scale ?? 1,
      x: first.fromX,
      y: first.fromY,
      flipX: Boolean(first.flipX),
      activity: first.activity,
      expression: first.expression || 'Happy',
      speed: existing?.speed ?? 1,
      dialogue: first.dialogue || '',
      speechTiming: 'whileAction',
      hasMotionPath:
        Math.abs(first.toX - first.fromX) > 0.015 ||
        Math.abs(first.toY - first.fromY) > 0.015,
      moveToX: first.toX,
      moveToY: first.toY,
      handItem: first.handItem ?? null,
      startTime: 0,
      endTime: finalDur,
      steps: scaledSteps,
    };
  });

  const scaledCameraShots: CameraShot2D[] =
    cameraShots.length > 0
      ? cameraShots.map((sh) => ({
          ...sh,
          startTime: Number((sh.startTime * timeScale).toFixed(2)),
          endTime: Number(Math.min(finalDur, sh.endTime * timeScale).toFixed(2)),
        }))
      : [
          {
            startTime: 0,
            endTime: finalDur,
            preset: 'wide',
            zoom: 1,
            focusX: 0.5,
            focusY: 0.56,
          },
        ];

  const camera: SceneCamera2D = {
    preset: 'wide',
    zoom: 1,
    focusX: 0.5,
    focusY: 0.56,
    autoFocusSpeaker: false,
  };

  const cleanTitle = prompt.length > 26 ? `${prompt.slice(0, 24).trim()}…` : prompt;

  return {
    title: cleanTitle || (isBangla ? 'কার্টুন দৃশ্য' : 'Story Action'),
    backgroundId: bg,
    duration: finalDur,
    effects: Array.from(effectsSet),
    effectIntensity: 0.9,
    camera,
    cameraShots: scaledCameraShots,
    actors,
  };
}
