import {
  ActorActionCue2D,
  ActorHandItem2D,
  Animation2DState,
  BACKGROUND_META,
  BackgroundId,
  BuiltinHandItemId,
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
} from '../types/studio2d';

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
    { id: 'phone', label: 'Phone', re: /\b(phone|mobile|smartphone|call)\b|ফোন|মোবাইল/ },
    { id: 'bag', label: 'Bag', re: /\b(bag|backpack|schoolbag)\b|ব্যাগ/ },
    { id: 'book', label: 'Book', re: /\b(book|notebook|study)\b|বই/ },
    { id: 'teaCup', label: 'Tea Cup', re: /\b(tea|cup|coffee)\b|চা|কাপ/ },
    { id: 'stick', label: 'Stick', re: /\b(stick|cane|staff)\b|লাঠি/ },
    { id: 'flower', label: 'Flower', re: /\b(flower|rose|bouquet)\b|ফুল|গোলাপ/ },
    { id: 'mic', label: 'Mic', re: /\b(mic|microphone|sing)\b|মাইক|গান/ },
    { id: 'money', label: 'Money', re: /\b(money|cash|dollar|taka)\b|টাকা|পয়সা|পয়সা/ },
    { id: 'gift', label: 'Gift', re: /\b(gift|present|box)\b|উপহার|গিফট/ },
    { id: 'torch', label: 'Torch', re: /\b(torch|flashlight|lantern)\b|টর্চ|আলো/ },
    { id: 'batSword', label: 'Bat/Sword', re: /\b(bat|cricket|sword)\b|ব্যাট|তলোয়ার|তলোয়ার/ },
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
      tag: 'fight',
      re: /\b(fight|fighting|punch|hit|hits|brawl|quarrel|slap|kick)\b|মারামারি|লড়াই|লড়াই|ঝগড়া|ঝগড়া|ঘুষি|মার/,
    },
    {
      tag: 'push',
      re: /\b(push|pushing|shove)\b|ধাক্কা|ঠেলে/,
    },
    {
      tag: 'rescue',
      re: /\b(rescue|save|saved|saving|help)\b|বাঁচা|উদ্ধার|সাহায্য/,
    },
    {
      tag: 'swim',
      re: /\b(swim|swimming|drown|drowning|splash)\b|সাঁতার|সাতার|ডুব|জলে|পানিতে/,
    },
    {
      tag: 'hug',
      re: /\b(hug|hugging|hugs|embrace|cuddle|forgive|friendly)\b|জড়িয়ে|জড়িয়ে|কোলাকুলি|গলা মিলিয়ে|মিল/,
    },
    {
      tag: 'clap',
      re: /\b(clap|clapping|applaud|cheer)\b|হাততালি|তালি|সাবাশ/,
    },
    {
      tag: 'dance',
      re: /\b(dance|dancing|party)\b|নাচ|নাচছে/,
    },
    {
      tag: 'cry',
      re: /\b(cry|crying|weep|sobbing)\b|কান্না|কাঁদ|কাদ/,
    },
    {
      tag: 'laugh',
      re: /\b(laugh|laughing|smile|smiling|giggle)\b|হাসি|হাস|মজা/,
    },
    {
      tag: 'chase',
      re: /\b(chase|chasing|run|running)\b|তাড়া|তাড়া|দৌড়|দৌড়/,
    },
    {
      tag: 'jump',
      re: /\b(jump|jumping|hop|leap)\b|লাফ|লাফা/,
    },
    {
      tag: 'fall',
      re: /\b(fall|falling|fell|slip|trip)\b|পড়ে|পড়ে/,
    },
    {
      tag: 'scared',
      re: /\b(scared|afraid|fear|shiver|terrified)\b|ভয়|ভয়|কাঁপ/,
    },
    {
      tag: 'walk',
      re: /\b(walk|walking|come|approach|meet|go)\b|হাঁটা|হাঁট|হেঁটে|এগিয়ে|আসছে/,
    },
    {
      tag: 'eat',
      re: /\b(eat|eating|dinner|lunch|breakfast|food)\b|খাওয়া|খাওয়া|খাবার/,
    },
    {
      tag: 'drink',
      re: /\b(drink|drinking|tea|coffee|juice)\b|চা|পান/,
    },
    {
      tag: 'sleep',
      re: /\b(sleep|sleeping|nap|tired)\b|ঘুম/,
    },
    {
      tag: 'read',
      re: /\b(read|reading|study|book)\b|পড়া|পড়া|বই/,
    },
    {
      tag: 'write',
      re: /\b(write|writing|draw)\b|লেখা|লিখ/,
    },
    {
      tag: 'phone',
      re: /\b(phone|call|calling|mobile)\b|ফোন/,
    },
    {
      tag: 'think',
      re: /\b(think|thinking|wonder|idea)\b|ভাব|চিন্তা/,
    },
    {
      tag: 'pray',
      re: /\b(pray|praying|namaste|greet)\b|নমস্কার|দোয়া|নামাজ/,
    },
    {
      tag: 'drive',
      re: /\b(drive|driving|ride|car|bus)\b|গাড়ি|গাড়ি|চালানো/,
    },
    {
      tag: 'exercise',
      re: /\b(exercise|workout|gym|fitness)\b|ব্যায়াম|ব্যায়াম/,
    },
    {
      tag: 'fly',
      re: /\b(fly|flying|soar)\b|উড়|উড়/,
    },
    {
      tag: 'talk',
      re: /\b(talk|talking|speak|chat|discuss|say|tell)\b|কথা|বলা|গল্প/,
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
  // Strip noisy wrapper phrases like "after fight" -> replace "after <word>" cleanly while preserving sequence order
  const rawClauses = prompt
    .split(
      /(?:\b(?:and\s+then|and\s+after\s+that|after\s+that|and\s+after|afterwards|then|later|next|finally|and)\b|তারপরে|তারপর|এরপর|পরে|এবং|আর|[,;।!?])/gi
    )
    .map((c) => c.trim())
    .filter(Boolean);

  const orderedTags: StoryStepTag[] = [];
  for (const clause of rawClauses) {
    const found = detectStepTagsInClause(clause);
    for (const tag of found) {
      // Avoid duplicate repeat caused by "after fight they hug" ("fight" already added as previous phase)
      if (orderedTags[orderedTags.length - 1] !== tag) {
        orderedTags.push(tag);
      }
    }
  }

  if (orderedTags.length === 0) {
    orderedTags.push('talk');
  }

  const defaultDurations: Record<StoryStepTag, number> = {
    fight: 2.5,
    hug: 2.0,
    clap: 2.0,
    push: 2.0,
    swim: 2.5,
    rescue: 2.5,
    dance: 2.5,
    cry: 2.2,
    laugh: 2.0,
    chase: 2.5,
    walk: 2.4,
    jump: 2.0,
    eat: 2.2,
    drink: 2.0,
    sleep: 2.4,
    read: 2.4,
    write: 2.4,
    phone: 2.2,
    think: 2.0,
    scared: 2.0,
    fall: 2.0,
    pray: 2.2,
    drive: 2.6,
    exercise: 2.4,
    fly: 2.5,
    talk: 2.5,
  };

  return orderedTags.slice(0, 5).map((tag) => ({
    tag,
    duration: defaultDurations[tag] ?? 2.2,
  }));
}

function detectBackgroundFromPrompt(
  prompt: string,
  steps: ParsedStoryStep[],
  variationSeed: number
): BackgroundId {
  const s = prompt.toLowerCase();
  if (
    /\b(water|river|lake|ocean|sea|beach|pond|swim|swimming|boat)\b|নদী|জল|সাগর|পুকুর|সাঁতার|সাতার|নৌকা/.test(
      s
    ) ||
    steps.some((st) => st.tag === 'swim' || st.tag === 'rescue')
  ) {
    return 'beach';
  }
  if (
    /\b(school|class|classroom|teacher|student|chalkboard|homework)\b|স্কুল|বিদ্যালয়|ক্লাস|শিক্ষক/.test(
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
    /\b(forest|jungle|woods|wild|lion|tiger|monster)\b|বন|জঙ্গল|বাঘ|সিংহ/.test(s)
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
  const defaults: BackgroundId[] = ['village', 'park', 'forest'];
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

function resolveCastKinds(
  prompt: string,
  selectedCharacterIds: string[]
): Character2DKind[] {
  const validSelected = selectedCharacterIds.filter((id) =>
    VALID_CHARS.has(id)
  ) as Character2DKind[];

  if (validSelected.length >= 2) {
    return validSelected.slice(0, 4);
  }
  if (validSelected.length === 1) {
    const first = validSelected[0];
    const needsPartner =
      /\b(each other|both|they|friend|friends|fight|hug|rescue|save|talk|together)\b|একে অপর|তারা|দুজন|বন্ধু|মারামারি|জড়িয়ে|জড়িয়ে|বাঁচা/.test(
        prompt.toLowerCase()
      );
    if (needsPartner) {
      const partner: Character2DKind = first === 'girl' ? 'boy' : 'girl';
      return [first, partner];
    }
    return [first];
  }

  const s = prompt.toLowerCase();
  const picked: Character2DKind[] = [];
  const roleMap: Array<{ kind: Character2DKind; re: RegExp }> = [
    { kind: 'teacher', re: /\bteacher\b|শিক্ষক/ },
    { kind: 'doctor', re: /\bdoctor\b|ডাক্তার/ },
    { kind: 'nurse', re: /\bnurse\b|নার্স/ },
    { kind: 'police', re: /\bpolice|cop\b|পুলিশ/ },
    { kind: 'farmer', re: /\bfarmer\b|কৃষক/ },
    { kind: 'chef', re: /\bchef|cook\b|রাঁধুনি/ },
    { kind: 'superhero', re: /\bsuperhero|hero\b/ },
    { kind: 'princess', re: /\bprincess\b|রাজকন্যা/ },
    { kind: 'monster', re: /\bmonster\b|দৈত্য/ },
    { kind: 'dog', re: /\bdog|puppy\b|কুকুর/ },
    { kind: 'cat', re: /\bcat|kitten\b|বিড়াল|বিড়াল/ },
    { kind: 'bird', re: /\bbird|crow\b|পাখি|কাক/ },
    { kind: 'cow', re: /\bcow\b|গরু/ },
    { kind: 'lion', re: /\blion|tiger\b|সিংহ|বাঘ/ },
    { kind: 'grandfather', re: /\bgrandpa|grandfather|old man\b|দাদু/ },
    { kind: 'girl', re: /\bgirl\b|মিনা|মেয়ে|মেয়ে/ },
    { kind: 'boy', re: /\bboy\b|রাজু|ছেলে/ },
  ];

  for (const r of roleMap) {
    if (r.re.test(s) && !picked.includes(r.kind)) {
      picked.push(r.kind);
    }
  }

  if (picked.length === 0) return ['boy', 'girl'];
  if (picked.length === 1) {
    picked.push(picked[0] === 'boy' ? 'girl' : 'boy');
  }
  return picked.slice(0, 4);
}

function getStepDialogue(
  tag: StoryStepTag,
  actorIdx: number,
  isBangla: boolean,
  variationSeed: number
): string {
  const v = variationSeed % 3;
  if (isBangla) {
    const bnMap: Record<StoryStepTag, [string[], string[]]> = {
      fight: [
        ['এই নে! সাবধান!', 'আমাকে রাগিও না!', 'তুই শুরু করেছিস!'],
        ['আমিও কম নই!', 'থামো বলছি!', 'দেখা যাক কে জিতে!'],
      ],
      hug: [
        ['সরি বন্ধু! এসো কোলাকুলি করি!', 'আর ঝগড়া করব না!', 'আমরা তো ভালো বন্ধু!'],
        ['মাফ করে দিলাম বন্ধু!', 'চল আবার মিল হয়ে যাই!', 'তুমি আমার সেরা বন্ধু!'],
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
        ['আমি জল খুব ভালোবাসি!', 'তাড়াতাড়ি হাত ধরো!'],
      ],
      rescue: [
        ['ভয় পেয়ো না, আমি বাঁচাচ্ছি!', 'হাত ধরো, তুলে নিচ্ছি!'],
        ['তুমি বেঁচে গেছো বন্ধু!', 'ধন্যবাদ আমার জীবন বাঁচানোর জন্য!'],
      ],
      dance: [
        ['চল একসাথে নাচি!', 'দারুণ গান বাজছে!'],
        ['নাচের তালে মেতে ওঠো!', 'কী আনন্দ!'],
      ],
      cry: [
        ['আমার খুব মন খারাপ...', 'কেউ আমাকে সাহায্য করো!'],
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
        ['চল সামনে এগিয়ে যাই!', 'আজকের আবহাওয়া দারুণ!'],
        ['আমিও আসছি তোমার সাথে!', 'চল হাঁটতে হাঁটতে গল্প করি!'],
      ],
      jump: [
        ['লাফ দাও আকাশ ছোঁব!', 'ইয়াহু! কী মজা!'],
        ['দেখো কত উঁচুতে লাফ দিই!', 'দারুণ!'],
      ],
      eat: [['খাবারটা দারুণ মজার!', 'একসাথে খাই চল!'], ['হুম, খুব সুস্বাদু!', 'আরো নেবে নাকি?']],
      drink: [['গরম চা দারুণ লাগছে!', 'চল চা খাই!'], ['আহ, খুব তৃপ্তি পেলাম!', 'দারুণ!']],
      sleep: [['খুব ঘুম পাচ্ছে...', 'শুভ রাত্রি!'], ['যাই একটু ঘুমিয়ে নিই...', 'জিরিয়ে নিচ্ছি...']],
      read: [['মন দিয়ে বই পড়ছি!', 'দারুণ গল্পের বই!'], ['এই অধ্যায়টা খুব কাজের!', 'পড়া শেষ করি!']],
      write: [['নোট লিখে নিচ্ছি!', 'সুন্দর হাতের লেখা!'], ['আমিও লিখছি!', 'দারুণ হয়েছে!']],
      phone: [['হ্যালো, কেমন আছো?', 'একটু পর কথা বলছি!'], ['হ্যালো, এখনই আসছি!', 'ঠিক আছে!']],
      think: [['হুম... কী করা যায়?', 'একটা বুদ্ধি এসেছে!'], ['ভাবছি সমাধান কী!', 'আচ্ছা তাই নাকি?']],
      scared: [['ওরে বাবা! খুব ভয় লাগছে!', 'এটা কী শব্দ?!'], ['ভয় পেয়ো না, পাশে আছি!', 'সাবধান!']],
      fall: [['উফ! পড়ে গেলাম!', 'পা পিছলে গেছে!'], ['সাবধান! ঠিক আছো তো?', 'হাত ধরো!']],
      pray: [['নমস্কার! সবাই ভালো থাকুক!', 'শুভ সকাল!'], ['নমস্কার বন্ধু!', 'সবার মঙ্গল হোক!']],
      drive: [['চলো গাড়ি নিয়ে ঘুরি!', 'সিটবেল্ট পরে নাও!'], ['দারুণ রাস্তা!', 'সাবধানে চালাও!']],
      exercise: [['এক দুই তিন, ব্যায়াম শুরু!', 'শরীর সুস্থ রাখি!'], ['দারুণ এনার্জি!', 'চলতে থাকুক!']],
      fly: [['দেখো আমি আকাশে উড়ছি!', 'উপরে কী সুন্দর দৃশ্য!'], ['সাবাশ হিরো!', 'উড়ে চলো!']],
      talk: [
        ['হ্যালো! কেমন আছো আজ?', 'আজকে দারুণ একটা দিন!'],
        ['আমি খুব ভালো আছি!', 'চল নতুন কিছু করি!'],
      ],
    };
    const [p0, p1] = bnMap[tag];
    const bank = actorIdx % 2 === 0 ? p0 : p1;
    return bank[v % bank.length];
  }

  const enMap: Record<StoryStepTag, [string[], string[]]> = {
    fight: [
      ['Take that! Watch out!', 'Hey! Why did you push me?!', 'Let us settle this!'],
      ['Not so fast!', 'Whoa, stop fighting!', 'I can block that!'],
    ],
    hug: [
      ['Sorry buddy! Let us hug it out!', 'Forgive me, friend!', 'We are better as friends!'],
      ['No more fighting — big hug!', 'You are still my best pal!', 'Friends forever!'],
    ],
    clap: [
      ['Yay! Three cheers for friendship!', 'Clap along everyone!', 'Best team ever!'],
      ['Awesome! We made up!', 'Woohoo! Great job buddy!', 'Hip hip hooray!'],
    ],
    push: [
      ['Move aside!', 'Hey, watch where you step!'],
      ['Don’t shove me!', 'Whoa, easy there!'],
    ],
    swim: [
      ['Help! The river current is strong!', 'Splashing through the waves!'],
      ['Hold on! Swim toward the shore!', 'Keep paddling!'],
    ],
    rescue: [
      ['Grab my hand — I have got you!', 'Hang tight, pulling you up!'],
      ['Thank you for saving me!', 'Safe and sound on the bank!'],
    ],
    dance: [
      ['Let us dance to the beat!', 'Best moves in town!'],
      ['Grooving together!', 'So much fun!'],
    ],
    cry: [
      ['Oh no, I feel so sad...', 'Sniff... why did that happen?'],
      ['Please do not cry, I am here!', 'Everything will be okay!'],
    ],
    laugh: [
      ['Haha! That was hilarious!', 'What a happy moment!'],
      ['Hahaha! Love that smile!', 'Best laugh all day!'],
    ],
    chase: [
      ['Come back here!', 'Catch me if you can!'],
      ['Running super fast!', 'Wait for me!'],
    ],
    walk: [
      ['Let us walk together!', 'What a lovely stroll!'],
      ['Coming right beside you!', 'Lead the way!'],
    ],
    jump: [
      ['Jump as high as the sky!', 'Wheee!'],
      ['Watch this super leap!', 'Boing!'],
    ],
    eat: [['Yum! This tastes amazing!', 'Lunch time!'], ['Delicious treat!', 'Pass a bite!']],
    drink: [['Refreshing cup of tea!', 'Cheers!'], ['So warm and tasty!', 'Mmm!']],
    sleep: [['Getting so sleepy... Zzz', 'Time for a cozy nap!'], ['Sweet dreams...', 'Rest tight!']],
    read: [['Reading this cool chapter!', 'Stories are awesome!'], ['Learning so much!', 'Great book!']],
    write: [['Writing down all my ideas!', 'Check out this note!'], ['Taking careful notes!', 'Done!']],
    phone: [['Hey! Calling you right now!', 'Can you hear me?'], ['On my way soon!', 'Talk shortly!']],
    think: [['Hmm... let me think!', 'Aha, I have an idea!'], ['Wonder how this works...', 'Clever plan!']],
    scared: [['Yikes! That startled me!', 'W-what was that?!'], ['Stay close, be brave!', 'Whoa!']],
    fall: [['Whoa! Oops, I slipped!', 'Ouch!'], ['Are you okay?! Grab my hand!', 'Watch your step!']],
    pray: [['Namaste! Peace and kindness!', 'Wishing everyone joy!'], ['Greetings friend!', 'Blessings!']],
    drive: [['Buckle up, let us roll!', 'Cruising down the road!'], ['Great driving!', 'Beep beep!']],
    exercise: [['One, two, three — stretch!', 'Staying super fit!'], ['Keep jumping!', 'Full energy!']],
    fly: [['Up, up, and away!', 'Look at the view from up here!'], ['Flying like a hero!', 'Amazing!']],
    talk: [
      ['Hey friend! Great to see you today!', 'What a wonderful day!'],
      ['So glad we are hanging out!', 'Let us make an awesome cartoon!'],
    ],
  };
  const [e0, e1] = enMap[tag];
  const bank = actorIdx % 2 === 0 ? e0 : e1;
  return bank[v % bank.length];
}

function stepToVisualState(
  tag: StoryStepTag,
  actorIdx: number,
  groundY: number,
  totalActors: number,
  swapSides: boolean,
  jitterX: number
): {
  activity: Animation2DState;
  expression: Expression2D;
  x: number;
  y: number;
  moveToX: number;
  moveToY: number;
  flipX: boolean;
} {
  const isLeft = swapSides ? actorIdx % 2 === 1 : actorIdx % 2 === 0;
  const sideSign = isLeft ? -1 : 1;
  const spread = totalActors > 2 ? 0.06 * Math.floor(actorIdx / 2) : 0;

  switch (tag) {
    case 'fight':
    case 'push': {
      const startX = clamp(0.5 + sideSign * (0.2 + spread) + jitterX, 0.14, 0.86);
      const endX = clamp(0.5 + sideSign * (0.075 + spread * 0.5), 0.16, 0.84);
      return {
        activity: tag === 'push' ? 'Push' : 'Fight / Punch',
        expression: 'Angry',
        x: startX,
        y: groundY,
        moveToX: endX,
        moveToY: groundY,
        flipX: !isLeft, // Left faces right (false), Right faces left (true)
      };
    }
    case 'hug': {
      const closeX = clamp(0.5 + sideSign * (0.045 + spread * 0.4), 0.2, 0.8);
      return {
        activity: 'Hug',
        expression: 'Love Eyes',
        x: closeX,
        y: groundY,
        moveToX: closeX,
        moveToY: groundY,
        flipX: !isLeft,
      };
    }
    case 'clap': {
      const poseX = clamp(0.5 + sideSign * (0.12 + spread), 0.15, 0.85);
      return {
        activity: 'Clap',
        expression: 'Laughing',
        x: poseX,
        y: groundY,
        moveToX: poseX,
        moveToY: groundY,
        flipX: !isLeft,
      };
    }
    case 'swim': {
      const swimmer = actorIdx % 2 === 0;
      const sx = clamp(0.5 + sideSign * 0.14 + jitterX, 0.16, 0.84);
      return {
        activity: swimmer ? 'Swim' : 'Wave',
        expression: swimmer ? 'Surprised' : 'Scared',
        x: sx,
        y: swimmer ? Math.min(0.8, groundY - 0.03) : groundY,
        moveToX: clamp(sx - sideSign * 0.08, 0.16, 0.84),
        moveToY: swimmer ? Math.min(0.8, groundY - 0.03) : groundY,
        flipX: !isLeft,
      };
    }
    case 'rescue': {
      const rescuer = actorIdx % 2 === 1;
      const rx = clamp(0.5 + sideSign * 0.12, 0.16, 0.84);
      return {
        activity: rescuer ? 'Wave' : 'Hug',
        expression: 'Happy',
        x: rx,
        y: groundY,
        moveToX: clamp(0.5 + sideSign * 0.06, 0.18, 0.82),
        moveToY: groundY,
        flipX: !isLeft,
      };
    }
    case 'chase': {
      const sx = isLeft ? 0.18 : 0.34;
      const ex = isLeft ? 0.68 : 0.84;
      return {
        activity: 'Run',
        expression: isLeft ? 'Angry' : 'Surprised',
        x: sx,
        y: groundY,
        moveToX: ex,
        moveToY: groundY,
        flipX: false,
      };
    }
    case 'walk': {
      const sx = clamp(0.5 + sideSign * 0.28, 0.14, 0.86);
      const ex = clamp(0.5 + sideSign * 0.11, 0.18, 0.82);
      return {
        activity: 'Walk',
        expression: 'Happy',
        x: sx,
        y: groundY,
        moveToX: ex,
        moveToY: groundY,
        flipX: !isLeft,
      };
    }
    case 'fly': {
      const sx = clamp(0.5 + sideSign * 0.24, 0.16, 0.84);
      const ex = clamp(0.5 - sideSign * 0.2, 0.16, 0.84);
      return {
        activity: 'Fly',
        expression: 'Happy',
        x: sx,
        y: 0.42,
        moveToX: ex,
        moveToY: 0.36,
        flipX: ex < sx,
      };
    }
    default: {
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
      const px = clamp(0.5 + sideSign * (0.14 + spread) + jitterX, 0.15, 0.85);
      return {
        activity: mapAct[tag] || 'Talk (Lip-Sync)',
        expression: mapExpr[tag] || 'Happy',
        x: px,
        y: groundY,
        moveToX: px,
        moveToY: groundY,
        flipX: !isLeft,
      };
    }
  }
}

export function generateLocalSmartStoryScene(
  req: DirectSceneRequest
): Record<string, unknown> {
  const prompt = req.prompt.trim();
  const isBangla = /[\u0980-\u09FF]/.test(prompt);
  const steps = parseSequentialStorySteps(prompt);
  const bg = detectBackgroundFromPrompt(prompt, steps, req.variationSeed);
  const effects = detectEffectsFromPrompt(prompt, steps);
  const castKinds = resolveCastKinds(prompt, req.selectedCharacterIds);
  const groundY = BACKGROUND_META[bg]?.groundY ?? 0.84;

  const rawTotal = steps.reduce((acc, s) => acc + s.duration, 0);
  const targetDur = req.targetDuration
    ? req.targetDuration
    : clamp(Math.round(rawTotal * 10) / 10, 5, 16);
  const scaleDur = targetDur / Math.max(0.5, rawTotal);

  const swapSides = req.variationSeed % 2 === 1;
  const jitterX =
    req.variationSeed === 0
      ? 0
      : ((req.variationSeed % 3) - 1) * 0.03;

  // Build synchronized sequential timeline cues for each character
  let cursor = 0;
  const timedSteps = steps.map((st, idx) => {
    const segDur = st.duration * scaleDur;
    const startTime = Number(cursor.toFixed(2));
    const endTime =
      idx === steps.length - 1
        ? targetDur
        : Number((cursor + segDur).toFixed(2));
    cursor = endTime;
    return { tag: st.tag, startTime, endTime };
  });

  const detectedHandItem = detectHandItemFromPrompt(prompt);

  const actors = castKinds.map((kind, actorIdx) => {
    const label = CHARACTER_2D_META[kind]?.label || 'Character';
    const actorHandItem = actorIdx === 0 ? detectedHandItem : null;
    const actionCues: ActorActionCue2D[] = timedSteps.map((seg, sIdx) => {
      const vis = stepToVisualState(
        seg.tag,
        actorIdx,
        groundY,
        castKinds.length,
        swapSides,
        jitterX
      );
      const dialogue =
        actorIdx === sIdx % Math.min(2, castKinds.length) || timedSteps.length > 1
          ? getStepDialogue(seg.tag, actorIdx, isBangla, req.variationSeed + sIdx)
          : '';
      return {
        startTime: seg.startTime,
        endTime: seg.endTime,
        activity: vis.activity,
        expression: vis.expression,
        dialogue,
        x: vis.x,
        y: vis.y,
        moveToX: vis.moveToX,
        moveToY: vis.moveToY,
        flipX: vis.flipX,
        handItem: actorHandItem,
      };
    });

    const first = actionCues[0];
    return {
      actorType: 'character',
      kind,
      name: label,
      x: first.x ?? 0.4,
      y: first.y ?? groundY,
      scale: 1,
      flipX: Boolean(first.flipX),
      activity: first.activity,
      expression: first.expression || 'Happy',
      dialogue: first.dialogue || '',
      hasMotionPath: Boolean(
        first.moveToX !== undefined && first.moveToX !== first.x
      ),
      moveToX: first.moveToX,
      moveToY: first.moveToY,
      handItem: actorHandItem,
      startTime: 0,
      endTime: targetDur,
      actionCues,
    };
  });

  const cleanTitle =
    prompt.length > 26 ? `${prompt.slice(0, 24).trim()}…` : prompt;

  return {
    title: cleanTitle || (isBangla ? 'কার্টুন দৃশ্য' : 'AI Cartoon Scene'),
    backgroundId: bg,
    duration: targetDur,
    effects,
    effectIntensity: 0.85,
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
  const timeoutId = window.setTimeout(() => controller.abort(), 8500);

  try {
    const res = await fetch('/api/ai/direct-scene', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({
        prompt: req.prompt,
        selectedCharacterIds: req.selectedCharacterIds,
        variationSeed: req.variationSeed,
        targetDuration: req.targetDuration,
        previousSummary: req.previousSummary,
      }),
    });

    if (res.ok) {
      const data = (await res.json().catch(() => null)) as {
        scene?: Record<string, unknown>;
      } | null;
      if (data?.scene && Array.isArray(data.scene.actors) && data.scene.actors.length > 0) {
        return data.scene;
      }
    }
  } catch {
    // Offline, static Vercel 404, 403, 429, or 503 rate-limit -> seamlessly use Local Smart Story Engine!
  } finally {
    window.clearTimeout(timeoutId);
  }

  return generateLocalSmartStoryScene(req);
}

export function buildScene2DFromAiResult(
  raw: Record<string, unknown>,
  options: {
    promptText: string;
    selectedCharacterIds: string[];
    variationCount: number;
    existingScene?: Scene2D | null;
  }
): Scene2D {
  const existing = options.existingScene ?? null;

  const rawBg = typeof raw.backgroundId === 'string' ? raw.backgroundId : '';
  const backgroundId: BackgroundId = VALID_BGS.has(rawBg)
    ? (rawBg as BackgroundId)
    : existing?.backgroundId || 'village';

  // When replacing an existing scene in place, preserve its exact timeline duration!
  const rawDur =
    typeof raw.duration === 'number' && Number.isFinite(raw.duration)
      ? clamp(Number(raw.duration.toFixed(1)), 4, 20)
      : 6;
  const duration = existing ? existing.duration : rawDur;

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

  const rawActors = Array.isArray(raw.actors) ? raw.actors : [];
  const generatedActors: SceneActor2D[] = rawActors
    .slice(0, 6)
    .map((item, idx) => {
      const a = (item || {}) as Record<string, unknown>;
      const isProp = a.actorType === 'prop' && VALID_PROPS.has(String(a.kind));
      const actorType: 'character' | 'prop' = isProp ? 'prop' : 'character';

      let kind: Character2DKind | Prop2DKind;
      if (isProp) {
        kind = String(a.kind) as Prop2DKind;
      } else {
        const cand = String(a.kind || '');
        if (VALID_CHARS.has(cand)) {
          kind = cand as Character2DKind;
        } else if (
          options.selectedCharacterIds[idx] &&
          VALID_CHARS.has(options.selectedCharacterIds[idx])
        ) {
          kind = options.selectedCharacterIds[idx] as Character2DKind;
        } else {
          kind = idx % 2 === 0 ? 'boy' : 'girl';
        }
      }

      const defaultColor =
        actorType === 'character'
          ? CHARACTER_2D_META[kind as Character2DKind].defaultColor
          : PROP_2D_META[kind as Prop2DKind].defaultColor;
      const fallbackLabel =
        actorType === 'character'
          ? CHARACTER_2D_META[kind as Character2DKind].label
          : PROP_2D_META[kind as Prop2DKind].label;

      const x =
        typeof a.x === 'number' && Number.isFinite(a.x)
          ? clamp(Number(a.x.toFixed(3)), 0.1, 0.9)
          : clamp(0.24 + idx * 0.22, 0.15, 0.85);
      const y =
        typeof a.y === 'number' && Number.isFinite(a.y)
          ? clamp(Number(a.y.toFixed(3)), 0.25, 0.93)
          : groundY;
      const scale =
        typeof a.scale === 'number' && Number.isFinite(a.scale)
          ? clamp(Number(a.scale.toFixed(2)), 0.65, 1.45)
          : 1;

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

      const hasMotionPath = Boolean(
        a.hasMotionPath &&
          typeof a.moveToX === 'number' &&
          Number.isFinite(a.moveToX)
      );
      const moveToX = hasMotionPath
        ? clamp(Number((a.moveToX as number).toFixed(3)), 0.1, 0.9)
        : undefined;
      const moveToY = hasMotionPath
        ? typeof a.moveToY === 'number' && Number.isFinite(a.moveToY)
          ? clamp(Number((a.moveToY as number).toFixed(3)), 0.25, 0.93)
          : y
        : undefined;

      const topHandItem = parseAiHandItem(a.handItem);

      // Parse optional multi-phase actionCues cleanly
      let actionCues: ActorActionCue2D[] | undefined;
      if (Array.isArray(a.actionCues) && a.actionCues.length > 0) {
        const cueRawDur = a.actionCues.reduce((mx, c) => {
          const e =
            c && typeof (c as Record<string, unknown>).endTime === 'number'
              ? Number((c as Record<string, unknown>).endTime)
              : 0;
          return Math.max(mx, e);
        }, 0);
        const cueScale =
          existing && cueRawDur > 0.2 && Math.abs(cueRawDur - duration) > 0.15
            ? duration / cueRawDur
            : 1;

        actionCues = a.actionCues.map((rawCue) => {
          const c = (rawCue || {}) as Record<string, unknown>;
          const cs =
            typeof c.startTime === 'number' && Number.isFinite(c.startTime)
              ? clamp(Number((c.startTime * cueScale).toFixed(2)), 0, duration)
              : 0;
          const ce =
            typeof c.endTime === 'number' && Number.isFinite(c.endTime)
              ? clamp(
                  Number((c.endTime * cueScale).toFixed(2)),
                  Math.min(duration, cs + 0.2),
                  duration
                )
              : duration;
          return {
            startTime: cs,
            endTime: ce,
            activity: VALID_ACTIVITIES.has(String(c.activity))
              ? (String(c.activity) as Animation2DState)
              : activity,
            expression: VALID_EXPRESSIONS.has(String(c.expression))
              ? (String(c.expression) as Expression2D)
              : expression,
            dialogue:
              typeof c.dialogue === 'string' ? c.dialogue.trim().slice(0, 140) : '',
            x:
              typeof c.x === 'number' && Number.isFinite(c.x)
                ? clamp(Number(c.x.toFixed(3)), 0.1, 0.9)
                : x,
            y:
              typeof c.y === 'number' && Number.isFinite(c.y)
                ? clamp(Number(c.y.toFixed(3)), 0.25, 0.93)
                : y,
            moveToX:
              typeof c.moveToX === 'number' && Number.isFinite(c.moveToX)
                ? clamp(Number(c.moveToX.toFixed(3)), 0.1, 0.9)
                : undefined,
            moveToY:
              typeof c.moveToY === 'number' && Number.isFinite(c.moveToY)
                ? clamp(Number(c.moveToY.toFixed(3)), 0.25, 0.93)
                : undefined,
            flipX: typeof c.flipX === 'boolean' ? c.flipX : undefined,
            handItem:
              c.handItem !== undefined ? parseAiHandItem(c.handItem) : topHandItem,
          };
        });
      }

      return {
        id: uid('actor2d'),
        actorType,
        kind,
        name:
          typeof a.name === 'string' && a.name.trim()
            ? a.name.trim().slice(0, 26)
            : fallbackLabel,
        x,
        y,
        scale,
        flipX: Boolean(a.flipX),
        expression,
        activity,
        speed: 1,
        hasMotionPath,
        moveToX,
        moveToY,
        handItem: topHandItem,
        dialogue:
          typeof a.dialogue === 'string' ? a.dialogue.trim().slice(0, 140) : '',
        accentColor: defaultColor,
        audio: null,
        startTime,
        endTime,
        actionCues,
      };
    });

  // Preserve any custom-uploaded user sprites on the scene when rebuilding in place
  const preservedCustomSprites = existing
    ? existing.actors.filter((a) => a.kind === 'customSprite')
    : [];

  return {
    id: existing ? existing.id : uid('sc'),
    title,
    backgroundId,
    customBackground: existing?.customBackground ?? null,
    duration,
    actors: [...generatedActors, ...preservedCustomSprites],
    audio: existing?.audio ?? null,
    bgm: existing?.bgm ?? null,
    bgmVolume: existing?.bgmVolume ?? 0.35,
    effects,
    effectIntensity,
    aiPromptText: options.promptText.trim(),
    selectedCharacterIds: [...options.selectedCharacterIds],
    aiVariationCount: options.variationCount,
  };
}
