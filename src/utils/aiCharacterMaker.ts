import {
  ActorHandItem2D,
  BuiltinHandItemId,
  Character2DKind,
  CustomCharacterRig2D,
  HAND_ITEMS_META,
  Prop2DKind,
  RigAgeGroup,
  RigBodyBuild,
  RigEyeShape,
  RigEyewear,
  RigFacialHair,
  RigGenderStyle,
  RigHairStyle,
  RigHeadShape,
  RigHeadwear,
  RigNeckwear,
  RigOutfitStyle,
  RigVeilStyle,
  SpriteArchetype2D,
} from '../types/studio2d';

export type AiCharacterMode = 'rig' | 'sprite';

export interface AiCreatedCharacterResult {
  name: string;
  actorType: 'character' | 'prop';
  kind: Exclude<Character2DKind, 'customSprite'>;
  propKind?: Exclude<Prop2DKind, 'customSprite'>;
  spriteArchetype: SpriteArchetype2D;
  appearance: CustomCharacterRig2D;
  customImageUrl?: string;
  handItem: ActorHandItem2D | null;
  source: 'gemini' | 'gemini-image' | 'local';
}

const VALID_GENDERS = new Set<RigGenderStyle>(['male', 'female', 'neutral']);
const VALID_AGES = new Set<RigAgeGroup>(['baby', 'kid', 'teen', 'adult', 'elder']);
const VALID_HEAD_SHAPES = new Set<RigHeadShape>(['round', 'oval', 'square', 'soft']);
const VALID_HAIR_STYLES = new Set<RigHairStyle>([
  'short',
  'spiky',
  'parted',
  'curly',
  'long',
  'braids',
  'bun',
  'bob',
  'elderWhite',
  'bald',
]);
const VALID_FACIAL_HAIR = new Set<RigFacialHair>([
  'none',
  'mustache',
  'fullBeard',
  'whiteBeard',
]);
const VALID_HEADWEAR = new Set<RigHeadwear>([
  'none',
  'cap',
  'policeCap',
  'turban',
  'chefHat',
  'strawHat',
  'nurseCap',
  'crown',
  'fedora',
  'hijab',
  'helmet',
  'horns',
  'wizardHat',
]);
const VALID_EYEWEAR = new Set<RigEyewear>(['none', 'glasses', 'sunglasses']);
const VALID_OUTFITS = new Set<RigOutfitStyle>([
  'casual',
  'tshirtShorts',
  'saree',
  'panjabi',
  'suit',
  'trenchCoat',
  'frock',
  'uniform',
  'doctorCoat',
  'policeUniform',
  'apron',
  'farmer',
  'royalGown',
  'superhero',
  'sherwani',
  'dhotiKurta',
  'armor',
]);
const VALID_KINDS = new Set<Exclude<Character2DKind, 'customSprite'>>([
  'boy',
  'girl',
  'teacher',
  'teacherFemale',
  'businessman',
  'doctor',
  'nurse',
  'police',
  'farmer',
  'chef',
  'shopkeeper',
  'studentBoy',
  'studentGirl',
  'villagerMan',
  'villagerWoman',
  'kid',
  'baby',
  'grandfather',
  'grandmother',
  'superhero',
  'princess',
  'monster',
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
const VALID_BODY_BUILDS = new Set<RigBodyBuild>([
  'slim',
  'average',
  'athletic',
  'stout',
  'elder',
]);
const VALID_VEIL_STYLES = new Set<RigVeilStyle>(['none', 'ghomta', 'dupatta']);
const VALID_NECKWEARS = new Set<RigNeckwear>([
  'none',
  'tie',
  'bowtie',
  'scarf',
  'goldNecklace',
  'stethoscope',
]);
const VALID_EYE_SHAPES = new Set<RigEyeShape>(['round', 'almond', 'wise']);
const VALID_HAND_ITEMS = new Set<string>(HAND_ITEMS_META.map((h) => h.id));

function sanitizeHexColor(val: unknown, fallback: string): string {
  if (typeof val === 'string' && /^#[0-9A-Fa-f]{6}$/.test(val.trim())) {
    return val.trim();
  }
  return fallback;
}

interface ColorEntry {
  re: RegExp;
  hex: string;
  trim: string;
  secondary: string;
}

const COLOR_PALETTE: ColorEntry[] = [
  { re: /\bred|crimson|scarlet|maroon\b|লাল|মেরুন/, hex: '#DC2626', trim: '#FDE047', secondary: '#7F1D1D' },
  { re: /\bblue|navy|sky|teal|azure\b|নীল|আকাশি/, hex: '#2563EB', trim: '#93C5FD', secondary: '#1E3A8A' },
  { re: /\bgreen|emerald|lime\b|সবুজ|টিয়া|টিয়া/, hex: '#16A34A', trim: '#FDE047', secondary: '#14532D' },
  { re: /\byellow|golden|gold|amber\b|হলুদ|সোনালি|বাসন্তী/, hex: '#EAB308', trim: '#FEF08A', secondary: '#854D0E' },
  { re: /\bgrey|gray|silver|slate|metallic|steel\b|ধূসর|ছাই|রুপালি/, hex: '#64748B', trim: '#CBD5E1', secondary: '#334155' },
  { re: /\bblack|dark|charcoal\b|কালো/, hex: '#1F2937', trim: '#94A3B8', secondary: '#111827' },
  { re: /\bwhite|ivory|cream\b|সাদা|শুভ্র/, hex: '#F8FAFC', trim: '#CBD5E1', secondary: '#334155' },
  { re: /\bpink|magenta|rose\b|গোলাপি|গোলাপী/, hex: '#EC4899', trim: '#FBCFE8', secondary: '#831843' },
  { re: /\bpurple|violet|lavender\b|বেগুনি|বেগুনী/, hex: '#7C3AED', trim: '#DDD6FE', secondary: '#4C1D95' },
  { re: /\borange|saffron\b|কমলা|গেরুয়া/, hex: '#EA580C', trim: '#FED7AA', secondary: '#7C2D12' },
  { re: /\bbrown|khaki|tan|russet|wood\b|বাদামি|খয়েরি/, hex: '#92400E', trim: '#FCD34D', secondary: '#451A03' },
];

function extractAllColorsFromPrompt(
  prompt: string
): Array<{ hex: string; trim: string; secondary: string; index: number }> {
  const s = prompt.toLowerCase();
  const hits: Array<{ hex: string; trim: string; secondary: string; index: number }> = [];
  for (const entry of COLOR_PALETTE) {
    const m = entry.re.exec(s);
    if (m) {
      hits.push({
        hex: entry.hex,
        trim: entry.trim,
        secondary: entry.secondary,
        index: m.index,
      });
    }
  }
  hits.sort((a, b) => a.index - b.index);
  return hits;
}

function findColorNearContext(
  prompt: string,
  targetPattern: string
): { hex: string; trim: string; secondary: string } | null {
  const s = prompt.toLowerCase();
  for (const entry of COLOR_PALETTE) {
    const colorSrc = entry.re.source;
    const reBefore = new RegExp(`(?:${colorSrc})\\s+(?:\\w+\\s+)?(?:${targetPattern})`, 'i');
    if (reBefore.test(s)) {
      return { hex: entry.hex, trim: entry.trim, secondary: entry.secondary };
    }
  }
  return null;
}

function detectOutfitColorFromPrompt(
  prompt: string
): { hex: string; trim: string; secondary: string } | null {
  // Strip accessory/hair/cape color phrases so e.g. "golden crown" or "white beard" doesn't hijack the sherwani/robe color
  const stripped = prompt.replace(
    /\b(?:red|crimson|scarlet|maroon|blue|navy|sky|teal|azure|green|emerald|lime|yellow|golden|gold|amber|grey|gray|silver|slate|metallic|steel|black|dark|charcoal|white|ivory|cream|pink|magenta|rose|purple|violet|lavender|orange|saffron|brown|khaki|tan)\s+(?:crown|tiara|beard|mustache|moustache|hair|cape|cloak|wings?|shoes?|boots?|eyes?)\b|সাদা\s+(?:দাড়ি|দাড়ি|চুল|গোঁফ|গোফ)|সোনালি\s+(?:মুকুট|হার|গয়না)/gi,
    ' '
  );
  const cleanedHits = extractAllColorsFromPrompt(stripped);
  return cleanedHits.length > 0 ? cleanedHits[0] : null;
}

function detectHandItem(prompt: string): ActorHandItem2D | null {
  const s = prompt.toLowerCase();
  const rules: Array<{ id: BuiltinHandItemId; label: string; re: RegExp }> = [
    { id: 'batSword', label: 'Sword', re: /\b(sword|blade|spear|trident|axe|wand|katana|bat)\b|তলোয়ার|তলোয়ার|বর্শা|জাদুদণ্ড|ব্যাট/ },
    { id: 'stick', label: 'Staff / Stick', re: /\b(stick|cane|walking stick|staff|scepter|lathi)\b|লাঠি/ },
    { id: 'umbrella', label: 'Umbrella', re: /\bumbrella\b|ছাতা/ },
    { id: 'book', label: 'Book', re: /\b(book|notebook|spellbook)\b|বই/ },
    { id: 'phone', label: 'Phone', re: /\b(phone|mobile|smartphone)\b|ফোন|মোবাইল/ },
    { id: 'bag', label: 'Bag', re: /\b(bag|briefcase|basket|sack)\b|ব্যাগ|ঝুড়ি/ },
    { id: 'teaCup', label: 'Tea Cup', re: /\b(tea|cup|coffee|mug)\b|চা|কাপ/ },
    { id: 'flower', label: 'Flower', re: /\b(flower|rose|lotus|bouquet)\b|ফুল|গোলাপ/ },
    { id: 'torch', label: 'Torch', re: /\b(torch|flashlight|lantern|magnifying|lamp)\b|টর্চ|লণ্ঠন/ },
    { id: 'mic', label: 'Mic', re: /\b(mic|microphone)\b|মাইক/ },
    { id: 'money', label: 'Money', re: /\b(money|cash|notes|gold coins)\b|টাকা/ },
    { id: 'gift', label: 'Gift', re: /\b(gift|present|treasure box)\b|উপহার/ },
  ];
  for (const r of rules) {
    if (r.re.test(s)) {
      return { id: r.id, label: r.label, scale: 1, rotationDeg: 0 };
    }
  }
  return null;
}

function makeDefaultRig(overrides: Partial<CustomCharacterRig2D> = {}): CustomCharacterRig2D {
  return {
    genderStyle: 'male',
    ageGroup: 'adult',
    headShape: 'round',
    skinColor: '#F4C6A0',
    hairStyle: 'parted',
    hairColor: '#1F1B18',
    facialHair: 'none',
    headwear: 'none',
    eyewear: 'none',
    outfitStyle: 'casual',
    primaryColor: '#3B82F6',
    secondaryColor: '#1E293B',
    trimColor: '#FDE047',
    shoeColor: '#1E293B',
    bindi: false,
    heightScale: 1,
    bodyBuild: 'average',
    veilStyle: 'none',
    neckwear: 'none',
    wrinkles: false,
    eyeShape: 'round',
    ...overrides,
  };
}

export function generateLocalRiggedCharacter(prompt: string): AiCreatedCharacterResult {
  const clean = prompt.trim();
  const s = clean.toLowerCase();
  const isBangla = /[\u0980-\u09FF]/.test(clean);
  const allColors = extractAllColorsFromPrompt(clean);
  const pickedColor = allColors[0] || null;
  const outfitPickedColor = detectOutfitColorFromPrompt(clean);
  const secondPickedColor = allColors[1] || null;

  // 1) Animals & Birds (before vehicles/props so phrases like "tiger", "peacock", "bird" match cleanly)
  const animalRules: Array<{
    kind: Exclude<Character2DKind, 'customSprite'>;
    re: RegExp;
    bn: string;
    en: string;
    color: string;
    scale: number;
    archetype: SpriteArchetype2D;
  }> = [
    { kind: 'elephant', re: /\belephant\b|হাতি|হাতী/, bn: 'হাতি', en: 'Elephant', color: '#64748B', scale: 1.15, archetype: 'animal' },
    { kind: 'tiger', re: /\btiger\b|বাঘ|রয়েল বেঙ্গল|রয়েল বেঙ্গল/, bn: 'বাঘ', en: 'Tiger', color: '#F97316', scale: 1.05, archetype: 'animal' },
    { kind: 'lion', re: /\blion\b|সিংহ/, bn: 'সিংহ', en: 'Lion', color: '#F59E0B', scale: 1.05, archetype: 'animal' },
    { kind: 'horse', re: /\b(horse|pony|stallion)\b|ঘোড়া|ঘোড়া/, bn: 'ঘোড়া', en: 'Horse', color: '#92400E', scale: 1.05, archetype: 'animal' },
    { kind: 'crocodile', re: /\b(crocodile|alligator|croc)\b|কুমির/, bn: 'কুমির', en: 'Crocodile', color: '#15803D', scale: 1.05, archetype: 'animal' },
    { kind: 'snake', re: /\b(snake|cobra|python|viper)\b|সাপ|নাগ/, bn: 'সাপ', en: 'Snake', color: '#16A34A', scale: 0.95, archetype: 'animal' },
    { kind: 'peacock', re: /\bpeacock\b|ময়ূর|ময়ূর/, bn: 'ময়ূর', en: 'Peacock', color: '#0284C7', scale: 1.0, archetype: 'bird' },
    { kind: 'parrot', re: /\bparrot\b|টিয়া|টিয়া|তোতা/, bn: 'টিয়া পাখি', en: 'Parrot', color: '#EF4444', scale: 0.9, archetype: 'bird' },
    { kind: 'duck', re: /\bduck\b|হাঁস|হাঁসছানা/, bn: 'হাঁস', en: 'Duck', color: '#FFFFFF', scale: 0.9, archetype: 'bird' },
    { kind: 'deer', re: /\b(deer|fawn|stag)\b|হরিণ/, bn: 'হরিণ', en: 'Deer', color: '#D97706', scale: 1.02, archetype: 'animal' },
    { kind: 'bear', re: /\b(bear|grizzly|panda)\b|ভালুক|ভাল্লুক/, bn: 'ভালুক', en: 'Bear', color: '#78350F', scale: 1.08, archetype: 'animal' },
    { kind: 'monkey', re: /\b(monkey|chimp|ape)\b|বানর|বাঁদর/, bn: 'বানর', en: 'Monkey', color: '#92400E', scale: 0.95, archetype: 'animal' },
    { kind: 'rabbit', re: /\b(rabbit|bunny|hare)\b|খরগোশ/, bn: 'খরগোশ', en: 'Rabbit', color: '#F8FAFC', scale: 0.85, archetype: 'animal' },
    { kind: 'goat', re: /\bgoat\b|ছাগল/, bn: 'ছাগল', en: 'Goat', color: '#E7E5E4', scale: 0.95, archetype: 'animal' },
    { kind: 'fish', re: /\b(fish|goldfish|shark)\b|মাছ|ইলিশ/, bn: 'মাছ', en: 'Fish', color: '#F97316', scale: 0.88, archetype: 'animal' },
    { kind: 'dog', re: /\b(dog|puppy|hound|wolf|fox)\b|কুকুর|ছানা|শিয়াল|নেকড়ে/, bn: 'কুকুর', en: 'Dog', color: '#D97706', scale: 0.95, archetype: 'animal' },
    { kind: 'cat', re: /\b(cat|kitten|kitty|leopard|panther)\b|বিড়াল|বিড়াল|চিতা/, bn: 'বিড়াল', en: 'Cat', color: '#F59E0B', scale: 0.9, archetype: 'animal' },
    { kind: 'cow', re: /\b(cow|bull|ox|calf)\b|গরু|গাভী/, bn: 'গরু', en: 'Cow', color: '#F8FAFC', scale: 1.05, archetype: 'animal' },
    { kind: 'bird', re: /\b(bird|crow|sparrow|eagle|owl|pigeon|dove|swan)\b|পাখি|কাক|চড়ুই|ঈগল|পায়রা/, bn: 'পাখি', en: 'Bird', color: '#1E293B', scale: 0.88, archetype: 'bird' },
  ];

  const wantsGiant = /\b(giant|huge|big|large|mega)\b|বড়|বড়|বিশাল/.test(s);
  const wantsTiny = /\b(tiny|small|little|baby|mini)\b|ছোট|ছোট্ট|খুদে/.test(s);
  for (const ar of animalRules) {
    if (ar.re.test(s)) {
      const color = pickedColor ? pickedColor.hex : ar.color;
      const heightScale = wantsGiant
        ? Math.min(1.4, ar.scale * 1.2)
        : wantsTiny
          ? Math.max(0.68, ar.scale * 0.78)
          : ar.scale;
      return {
        name: clean.length > 0 && clean.length <= 24 ? clean : isBangla ? ar.bn : ar.en,
        actorType: 'character',
        kind: ar.kind,
        spriteArchetype: ar.archetype,
        appearance: makeDefaultRig({
          genderStyle: 'neutral',
          ageGroup: wantsTiny ? 'kid' : 'adult',
          skinColor: color,
          hairColor: color,
          primaryColor: color,
          secondaryColor: pickedColor ? pickedColor.secondary : '#1E293B',
          trimColor: pickedColor ? pickedColor.trim : '#FDE047',
          heightScale,
        }),
        handItem: detectHandItem(clean),
        source: 'local',
      };
    }
  }

  // 2) Vehicles, Buildings, Nature & Objects (Props — ONLY if no human/character noun is present)
  const hasHumanOrCreatureNoun =
    /\b(man|woman|boy|girl|king|queen|prince|princess|knight|warrior|soldier|doctor|nurse|police|teacher|farmer|chef|wizard|witch|dragon|monster|alien|robot|ghost|angel|fairy|hero|person|driver|rider|guy|lady|kid|baby|grandpa|grandma|bride)\b|মানুষ|ছেলে|মেয়ে|মেয়ে|রাজা|রানী|রাণী|রাজপুত্র|রাজকন্যা|ডাক্তার|পুলিশ|কৃষক|দাদু|দাদি|বধূ|দৈত্য|দানব|রাক্ষস|ভূত|রোবট|ড্রাগন|পরী/.test(
      s
    );

  if (!hasHumanOrCreatureNoun) {
    const propRules: Array<{
      propKind: Exclude<Prop2DKind, 'customSprite'>;
      re: RegExp;
      bn: string;
      en: string;
      color: string;
    }> = [
      { propKind: 'car', re: /\b(car|taxi|cab|sedan|race car|racing car|jeep|ambulance)\b|গাড়ি|গাড়ি/, bn: 'গাড়ি', en: 'Car', color: '#EF4444' },
      { propKind: 'bus', re: /\b(bus|van|truck|school bus|train)\b|বাস|ট্রাক/, bn: 'বাস', en: 'Bus', color: '#EAB308' },
      { propKind: 'motorcycle', re: /\b(motorcycle|motorbike|bike|scooter)\b|মোটরসাইকেল|বাইক|স্কুটার/, bn: 'মোটরসাইকেল', en: 'Motorbike', color: '#2563EB' },
      { propKind: 'bicycle', re: /\b(bicycle|cycle)\b|বাইসাইকেল|সাইকেল/, bn: 'সাইকেল', en: 'Bicycle', color: '#16A34A' },
      { propKind: 'boat', re: /\b(boat|ship|canoe|ferry|yacht)\b|নৌকা|জাহাজ/, bn: 'নৌকা', en: 'Boat', color: '#92400E' },
      { propKind: 'tree', re: /\b(tree|oak|banyan|palm|plant|bush)\b|গাছ|বৃক্ষ/, bn: 'গাছ', en: 'Tree', color: '#16A34A' },
      { propKind: 'flower', re: /\b(flower|rose|lotus|sunflower)\b|ফুল|গোলাপ|পদ্ম/, bn: 'ফুল', en: 'Flower', color: '#EC4899' },
      { propKind: 'villageHut', re: /\b(hut|cottage|cabin|village house)\b|কুঁড়েঘর|কুড়েঘর|ঘর/, bn: 'কুঁড়েঘর', en: 'Village Hut', color: '#B45309' },
      { propKind: 'cityBuilding', re: /\b(building|tower|castle|house|apartment|palace)\b|দালান|বাড়ি|প্রাসাদ/, bn: 'বাড়ি', en: 'Building', color: '#64748B' },
      { propKind: 'fireCamp', re: /\b(campfire|fire|bonfire|flame)\b|আগুন/, bn: 'আগুন', en: 'Campfire', color: '#EA580C' },
      { propKind: 'giftBox', re: /\b(gift|present|treasure chest|box)\b|উপহার|বাক্স/, bn: 'উপহার', en: 'Gift Box', color: '#EF4444' },
      { propKind: 'football', re: /\b(football|soccer|ball|cricket ball)\b|ফুটবল|বল/, bn: 'ফুটবল', en: 'Football', color: '#F8FAFC' },
      { propKind: 'umbrella', re: /\b(umbrella|parasol)\b|ছাতা/, bn: 'ছাতা', en: 'Umbrella', color: '#2563EB' },
      { propKind: 'sofa', re: /\b(sofa|couch)\b|সোফা/, bn: 'সোফা', en: 'Sofa', color: '#0F766E' },
      { propKind: 'chair', re: /\b(chair|throne|armchair)\b|চেয়ার|চেয়ার|সিংহাসন/, bn: 'চেয়ার', en: 'Chair', color: '#92400E' },
      { propKind: 'diningTable', re: /\b(dining table)\b/, bn: 'ডাইনিং টেবিল', en: 'Dining Table', color: '#B45309' },
      { propKind: 'table', re: /\b(table|desk)\b|টেবিল/, bn: 'টেবিল', en: 'Table', color: '#B45309' },
      { propKind: 'bed', re: /\b(bed)\b|বিছানা|খাট/, bn: 'বিছানা', en: 'Bed', color: '#6366F1' },
      { propKind: 'tv', re: /\b(tv|television|screen)\b|টিভি/, bn: 'টিভি', en: 'TV', color: '#1E293B' },
      { propKind: 'laptop', re: /\b(laptop|computer|pc)\b|ল্যাপটপ|কম্পিউটার/, bn: 'ল্যাপটপ', en: 'Laptop', color: '#475569' },
      { propKind: 'phone', re: /\b(phone|smartphone|mobile)\b|ফোন|মোবাইল/, bn: 'ফোন', en: 'Phone', color: '#0F172A' },
      { propKind: 'moneyBag', re: /\b(money bag|gold bag|treasure)\b|টাকার থলে/, bn: 'টাকার থলে', en: 'Money Bag', color: '#D97706' },
      { propKind: 'foodPlate', re: /\b(food|plate|meal|rice|cake|pizza)\b|খাবার|থালা/, bn: 'খাবার', en: 'Food Plate', color: '#F59E0B' },
      { propKind: 'teaCup', re: /\b(tea|cup|coffee)\b|চায়ের কাপ|কাপ/, bn: 'চায়ের কাপ', en: 'Tea Cup', color: '#FFFFFF' },
      { propKind: 'schoolBoard', re: /\b(blackboard|whiteboard|chalkboard|board)\b|বোর্ড/, bn: 'বোর্ড', en: 'Board', color: '#14532D' },
    ];
    for (const pr of propRules) {
      if (pr.re.test(s)) {
        const col = pickedColor ? pickedColor.hex : pr.color;
        return {
          name: clean.length > 0 && clean.length <= 24 ? clean : isBangla ? pr.bn : pr.en,
          actorType: 'prop',
          kind: 'boy',
          propKind: pr.propKind,
          spriteArchetype: 'prop',
          appearance: makeDefaultRig({
            primaryColor: col,
            secondaryColor: pickedColor ? pickedColor.secondary : '#1E293B',
            trimColor: pickedColor ? pickedColor.trim : '#FDE047',
          }),
          handItem: null,
          source: 'local',
        };
      }
    }
  }

  // 3) Fantasy, Royal, Profession & Human Attribute Extraction
  const isElder =
    /\b(old|elder|elderly|grandpa|grandfather|grandma|grandmother|aged|senior|sage|saint)\b|বৃদ্ধ|বৃদ্ধা|দাদু|দাদা|ঠাকুরদা|বুড়ো|বুড়ো|দাদি|দাদী|ঠাকুমা|নানি|নানী/.test(
      s
    );
  const isKid = /\b(kid|child|little|boyhood|schoolboy|schoolgirl)\b|বাচ্চা|শিশু|খোকা|খুকি/.test(s);
  const isBaby = /\b(baby|toddler|infant)\b/.test(s);
  const isBride = /\b(bride|bridal|wedding)\b|বধূ|নববধূ|কনে/.test(s);

  const isQueenOrPrincess = /\b(princess|queen|empress|fairy|angel)\b|রাজকন্যা|রানী|রাণী|মহারানী|পরী/.test(s);
  const isKing = /\b(king|emperor|monarch|sultan|prince|maharaja|royal king)\b|রাজা|মহারাজা|সম্রাট|বাদশাহ|রাজপুত্র|যুবরাজ/.test(s);
  const isWizard = /\b(wizard|magician|sorcerer|witch|warlock)\b|জাদুকর|ডাইনি/.test(s);
  const isKnight = /\b(knight|warrior|soldier|army|guard|samurai|ninja|gladiator)\b|যোদ্ধা|সৈনিক|সেনা/.test(s);
  const isMonster = /\b(monster|dragon|demon|devil|rakshasa|ghost|alien|robot|cyborg|zombie|ogre|giant)\b|দৈত্য|দানব|রাক্ষস|ভূত|রোবট|ড্রাগন|শয়তান/.test(s);
  const isWitch = /\b(witch|sorceress)\b|ডাইনি/.test(s);

  const isFemale =
    isQueenOrPrincess ||
    isBride ||
    isWitch ||
    /\b(woman|lady|female|girl|wife|mother|mom|aunt|grandma|grandmother|nurse|saree|frock|hijab|burqa|abaya)\b|মহিলা|নারী|মেয়ে|মেয়ে|মা|কাকি|মাসি|শাড়ি|শাড়ি|ফ্রক|বধূ|দাদি|দাদী|ঠাকুমা|নানি|নানী|বৃদ্ধা|হিজাব|বোরকা/.test(
      s
    );

  const isDetective = /\b(detective|spy|agent|investigator|sherlock)\b|গোয়েন্দা|গোয়েন্দা/.test(s);
  const isPolice = /\b(police|cop|officer|inspector)\b|পুলিশ|দারোগা/.test(s);
  const isDoctor = /\b(doctor|physician|surgeon)\b|ডাক্তার/.test(s);
  const isNurse = /\b(nurse)\b|নার্স/.test(s);
  const isChef = /\b(chef|cook|baker)\b|রাঁধুনি|বাবুর্চি/.test(s);
  const isFarmer = /\b(farmer|peasant|villager|gardener)\b|কৃষক|চাষি|চাষী/.test(s);
  const isSuperhero = /\b(superhero|hero|cape|superman|batman)\b|সুপারহিরো/.test(s);
  const isVillager = /\b(village|villager|rural)\b|গ্রাম্য|গ্রামের/.test(s) || isBride;
  const isStudent = /\b(student|school|college)\b|ছাত্র|ছাত্রী|স্কুল/.test(s);
  const isTeacher = /\b(teacher|professor|sir|madam)\b|শিক্ষক|শিক্ষিকা/.test(s);

  const wantsHijab = /\b(hijab|headscarf|burqa|abaya|muslim girl|muslim woman)\b|হিজাব|বোরকা/.test(s);
  const wantsSaree = /\b(saree|sari)\b|শাড়ি|শাড়ি/.test(s) || isBride;
  const wantsSherwani = /\b(sherwani|royal robe|royal coat)\b|শেরওয়ানি|শেরওয়ানি/.test(s) || isKing;
  const wantsDhoti = /\b(dhoti|dhuti|baul)\b|ধুতি|বাউল/.test(s);
  const wantsPanjabi = /\b(panjabi|kurta)\b|পাঞ্জাবি/.test(s);
  const wantsArmor = /\b(armor|armour|iron|metal|steel)\b|বর্ম/.test(s) || isKnight;
  const wantsCoat = /\b(coat|trench|overcoat|jacket)\b|কোট|জ্যাকেট/.test(s);
  const wantsSuit = /\b(suit|blazer|businessman|office|formal)\b|সুট|স্যুট|ব্লেজার/.test(s);
  const wantsFrock = /\b(frock|dress|skirt|gown)\b|ফ্রক|জামা/.test(s);

  const genderStyle: RigGenderStyle = isFemale ? 'female' : isMonster ? 'neutral' : 'male';
  const ageGroup: RigAgeGroup = isBaby
    ? 'baby'
    : isKid
      ? 'kid'
      : isElder
        ? 'elder'
        : 'adult';

  let outfitStyle: RigOutfitStyle = 'casual';
  let kind: Exclude<Character2DKind, 'customSprite'> = isFemale ? 'girl' : 'boy';
  let defaultPrimary = '#3B82F6';
  let defaultSecondary = '#1E293B';
  let defaultTrim = '#FDE047';

  if (isMonster) {
    outfitStyle = wantsArmor || /\b(robot|cyborg)\b|রোবট/.test(s) ? 'armor' : /\b(dragon)\b|ড্রাগন/.test(s) ? 'armor' : 'casual';
    kind = 'monster';
    defaultPrimary = /\b(dragon)\b|ড্রাগন/.test(s)
      ? '#16A34A'
      : /\b(robot)\b|রোবট/.test(s)
        ? '#64748B'
        : /\b(ghost)\b|ভূত/.test(s)
          ? '#E2E8F0'
          : '#7C3AED';
    defaultSecondary = '#1E293B';
    defaultTrim = '#FACC15';
  } else if (wantsSherwani) {
    outfitStyle = 'sherwani';
    kind = isElder ? 'grandfather' : 'villagerMan';
    defaultPrimary = '#B91C1C';
    defaultSecondary = '#FDE68A';
    defaultTrim = '#FACC15';
  } else if (wantsArmor) {
    outfitStyle = /\b(army|camo)\b|সেনা/.test(s) ? 'policeUniform' : 'armor';
    kind = 'police';
    defaultPrimary = /\b(army|camo)\b|সেনা/.test(s) ? '#15803D' : '#94A3B8';
    defaultSecondary = '#334155';
    defaultTrim = '#FACC15';
  } else if (isWizard) {
    outfitStyle = isWitch ? 'royalGown' : 'sherwani';
    kind = isWitch ? 'grandmother' : 'grandfather';
    defaultPrimary = '#4338CA';
    defaultSecondary = '#1E1B4B';
    defaultTrim = '#FACC15';
  } else if (wantsSaree) {
    outfitStyle = 'saree';
    kind = isElder ? 'grandmother' : isVillager ? 'villagerWoman' : 'teacherFemale';
    defaultPrimary = isBride ? '#DC2626' : isElder ? '#E2E8F0' : '#DC2626';
    defaultSecondary = isBride ? '#991B1B' : isElder ? '#94A3B8' : '#7F1D1D';
    defaultTrim = '#FACC15';
  } else if (wantsDhoti) {
    outfitStyle = 'dhotiKurta';
    kind = isElder ? 'grandfather' : 'villagerMan';
    defaultPrimary = '#EA580C';
    defaultSecondary = '#F8FAFC';
    defaultTrim = '#FACC15';
  } else if (wantsPanjabi) {
    outfitStyle = 'panjabi';
    kind = isElder ? 'grandfather' : 'villagerMan';
    defaultPrimary = '#F8FAFC';
    defaultSecondary = '#E2E8F0';
    defaultTrim = '#D97706';
  } else if (isQueenOrPrincess) {
    outfitStyle = 'royalGown';
    kind = 'princess';
    defaultPrimary = '#EC4899';
    defaultSecondary = '#BE185D';
    defaultTrim = '#FACC15';
  } else if (isSuperhero) {
    outfitStyle = 'superhero';
    kind = 'superhero';
    defaultPrimary = '#2563EB';
    defaultSecondary = '#1D4ED8';
    defaultTrim = '#FACC15';
  } else if (isDetective) {
    outfitStyle = wantsSuit && !wantsCoat ? 'suit' : 'trenchCoat';
    kind = 'businessman';
    defaultPrimary = '#1F2937';
    defaultSecondary = '#111827';
    defaultTrim = '#F59E0B';
  } else if (wantsCoat) {
    outfitStyle = 'trenchCoat';
    kind = 'businessman';
    defaultPrimary = '#374151';
    defaultSecondary = '#111827';
    defaultTrim = '#F59E0B';
  } else if (isPolice) {
    outfitStyle = 'policeUniform';
    kind = 'police';
    defaultPrimary = '#1D4ED8';
    defaultSecondary = '#1E3A8A';
    defaultTrim = '#FACC15';
  } else if (isDoctor) {
    outfitStyle = 'doctorCoat';
    kind = 'doctor';
    defaultPrimary = '#F8FAFC';
    defaultSecondary = '#0284C7';
    defaultTrim = '#38BDF8';
  } else if (isNurse) {
    outfitStyle = 'doctorCoat';
    kind = 'nurse';
    defaultPrimary = '#FDF2F8';
    defaultSecondary = '#EC4899';
    defaultTrim = '#F43F5E';
  } else if (isChef) {
    outfitStyle = 'apron';
    kind = 'chef';
    defaultPrimary = '#FFFFFF';
    defaultSecondary = '#334155';
    defaultTrim = '#F97316';
  } else if (isFarmer || (isVillager && !isFemale)) {
    outfitStyle = isElder ? 'panjabi' : 'farmer';
    kind = isElder ? 'grandfather' : isVillager ? 'villagerMan' : 'farmer';
    defaultPrimary = '#16A34A';
    defaultSecondary = '#78350F';
    defaultTrim = '#FBBF24';
  } else if (isStudent) {
    outfitStyle = 'uniform';
    kind = isFemale ? 'studentGirl' : 'studentBoy';
    defaultPrimary = '#2563EB';
    defaultSecondary = '#0F172A';
    defaultTrim = '#FFFFFF';
  } else if (isTeacher) {
    outfitStyle = isFemale ? 'saree' : 'suit';
    kind = isFemale ? 'teacherFemale' : 'teacher';
    defaultPrimary = isFemale ? '#0F766E' : '#4F46E5';
    defaultSecondary = '#1E293B';
    defaultTrim = '#FDE047';
  } else if (wantsSuit) {
    outfitStyle = 'suit';
    kind = 'businessman';
    defaultPrimary = '#334155';
    defaultSecondary = '#0F172A';
    defaultTrim = '#EF4444';
  } else if (wantsFrock || wantsHijab || isFemale) {
    if (isElder) {
      outfitStyle = 'saree';
      kind = 'grandmother';
      defaultPrimary = '#E2E8F0';
      defaultSecondary = '#94A3B8';
      defaultTrim = '#B45309';
    } else {
      outfitStyle = isVillager ? 'saree' : 'frock';
      kind = isVillager ? 'villagerWoman' : 'girl';
      defaultPrimary = wantsHijab ? '#7C3AED' : '#EC4899';
      defaultSecondary = wantsHijab ? '#4C1D95' : '#9D174D';
      defaultTrim = '#FDE68A';
    }
  } else if (isElder) {
    outfitStyle = 'panjabi';
    kind = 'grandfather';
    defaultPrimary = '#F1F5F9';
    defaultSecondary = '#94A3B8';
    defaultTrim = '#B45309';
  } else if (isKid) {
    outfitStyle = 'tshirtShorts';
    kind = 'kid';
    defaultPrimary = '#F97316';
    defaultSecondary = '#1D4ED8';
    defaultTrim = '#FDE047';
  }

  const primaryColor = outfitPickedColor ? outfitPickedColor.hex : defaultPrimary;
  const secondaryColor = outfitPickedColor ? outfitPickedColor.secondary : defaultSecondary;
  const trimColor = outfitPickedColor ? outfitPickedColor.trim : defaultTrim;

  // Hair & facial hair cues
  let hairStyle: RigHairStyle = isFemale
    ? isElder
      ? 'elderWhite'
      : wantsHijab || isVillager || wantsSaree
        ? 'bun'
        : 'long'
    : isElder
      ? 'elderWhite'
      : 'parted';
  if (/\b(bald|hairless)\b|টাক/.test(s) || (isMonster && /\b(robot|alien|ghost)\b|রোবট/.test(s))) {
    hairStyle = 'bald';
  } else if (/\b(bun)\b|খোঁপা|খোপা/.test(s)) hairStyle = 'bun';
  else if (/\b(braid|pigtail)\b|বেণি|বেণী/.test(s)) hairStyle = 'braids';
  else if (/\b(curly|afro)\b|কোঁকড়া|কোকড়া/.test(s)) hairStyle = 'curly';
  else if (/\b(spiky)\b|স্পাইক/.test(s)) hairStyle = 'spiky';
  else if (/\b(bob|short hair)\b|ছোট চুল/.test(s)) hairStyle = isFemale ? 'bob' : 'short';

  const whiteHair = /\b(white hair|grey hair|gray hair|silver hair)\b|সাদা চুল|পাকা চুল|সাদা দাড়ি|সাদা দাড়ি/.test(s);
  const hairColor = whiteHair || isElder ? '#E2E8F0' : /\b(blonde|golden hair)\b/.test(s) ? '#FACC15' : '#1F1B18';

  let facialHair: RigFacialHair = 'none';
  if (!isFemale) {
    if (/\b(white beard)\b|সাদা দাড়ি|সাদা দাড়ি|পাকা দাড়ি/.test(s) || ((isElder || isWizard) && /দাড়ি|দাড়ি|beard/.test(s))) {
      facialHair = 'whiteBeard';
    } else if (/\b(beard)\b|দাড়ি|দাড়ি/.test(s) || isElder || isWizard) {
      facialHair = isElder || isWizard ? 'whiteBeard' : 'fullBeard';
    } else if (/\b(mustache|moustache)\b|গোঁফ|গোফ/.test(s) || isKing) {
      facialHair = 'mustache';
    }
  }

  // Eyewear & Headwear
  let eyewear: RigEyewear = 'none';
  if (/\b(sunglass|sunglasses|shades|dark glasses)\b|রোদচশমা|সানগ্লাস|কালো চশমা/.test(s)) {
    eyewear = 'sunglasses';
  } else if (/\b(glasses|spectacles|specs)\b|চশমা/.test(s) || (isElder && !isDetective && !isKing)) {
    eyewear = 'glasses';
  }

  let headwear: RigHeadwear = 'none';
  if (wantsHijab) {
    headwear = 'hijab';
  } else if (/\b(turban|pagri)\b|পাগড়ি|পাগড়ি/.test(s)) {
    headwear = 'turban';
  } else if (isKing || isQueenOrPrincess || /\b(crown|tiara)\b|মুকুট/.test(s)) {
    headwear = 'crown';
  } else if (isWizard || /\b(wizard hat|witch hat|pointed hat)\b/.test(s)) {
    headwear = 'wizardHat';
  } else if (isKnight || /\b(helmet|robot head)\b|হেলমেট/.test(s)) {
    headwear = 'helmet';
  } else if (/\b(horns|demon|dragon|monster)\b|শিং|দানব|রাক্ষস|ড্রাগন/.test(s)) {
    headwear = 'horns';
  } else if (isDetective || /\b(fedora|detective hat)\b/.test(s)) {
    headwear = 'fedora';
  } else if (isPolice) {
    headwear = 'policeCap';
  } else if (isChef) {
    headwear = 'chefHat';
  } else if (isFarmer || /\b(straw hat)\b|মাথাল/.test(s)) {
    headwear = 'strawHat';
  } else if (isNurse) {
    headwear = 'nurseCap';
  } else if (/\b(cap|hat)\b|টুপি|ক্যাপ/.test(s)) {
    headwear = 'cap';
  }

  const headShape: RigHeadShape = isFemale
    ? 'oval'
    : isDetective || isPolice || isKnight || isMonster
      ? 'square'
      : 'round';

  const skinColor = isMonster
    ? pickedColor
      ? pickedColor.hex
      : defaultPrimary
    : /\b(fair|pale)\b|ফর্সা/.test(s)
      ? '#FDE0C6'
      : /\b(dark|deep)\b|শ্যামলা/.test(s)
        ? '#C68B59'
        : '#F4C6A0';

  const bindi = isFemale && !wantsHijab && (wantsSaree || isVillager || isBride || /টিপ|bindi/.test(s));

  const bodyBuild: RigBodyBuild = isElder
    ? 'elder'
    : /\b(muscular|strong|athletic|hero|detective|knight|king|warrior)\b|শক্তিশালী|গোয়েন্দা|গোয়েন্দা|যোদ্ধা/.test(s)
      ? 'athletic'
      : /\b(fat|chubby|heavy|stout|chef)\b|মোটা/.test(s)
        ? 'stout'
        : isFemale || isKid
          ? 'slim'
          : 'average';

  const veilStyle: RigVeilStyle =
    !wantsHijab &&
    isFemale &&
    (isBride ||
      /\b(ghomta|veil|odhna|dupatta|orna)\b|ঘোমটা|বধূ|ওড়না|ওড়না/.test(s) ||
      (wantsSaree && isVillager))
      ? /\b(dupatta|orna)\b|ওড়না|ওড়না/.test(s)
        ? 'dupatta'
        : 'ghomta'
      : 'none';

  const neckwear: RigNeckwear = isDoctor
    ? 'stethoscope'
    : isBride ||
        isKing ||
        isQueenOrPrincess ||
        (isFemale && (wantsSaree || /\b(necklace|jewelry|jewellery|gold)\b|গয়না|গহনা|হার/.test(s)))
      ? 'goldNecklace'
      : isDetective || wantsSuit
        ? 'tie'
        : isElder && !isFemale
          ? 'scarf'
          : 'none';

  const eyeShape: RigEyeShape = isElder ? 'wise' : isFemale ? 'almond' : 'round';
  const wrinkles = isElder;

  const explicitCapeColor = findColorNearContext(clean, 'cape|cloak|কেপ');
  const hasCape =
    isKing ||
    isQueenOrPrincess ||
    isSuperhero ||
    isWizard ||
    /\b(cape|cloak)\b|কেপ/.test(s) ||
    Boolean(/\bknight\b/.test(s));
  const capeColor = explicitCapeColor
    ? explicitCapeColor.hex
    : secondPickedColor
      ? secondPickedColor.hex
      : isKing
        ? '#7F1D1D'
        : isWizard
          ? '#312E81'
          : isQueenOrPrincess
            ? '#BE185D'
            : '#DC2626';

  const hasWings = /\b(wings|wing|dragon|angel|fairy|flying)\b|ডানা|পরী|ড্রাগন/.test(s);
  const wingColor = /\b(angel|fairy)\b|পরী/.test(s) ? '#F8FAFC' : trimColor;

  let handItem = detectHandItem(clean);
  if (!handItem && isElder && !isFemale && /\b(stick|cane)\b|লাঠি/.test(s)) {
    handItem = { id: 'stick', label: 'Stick', scale: 1, rotationDeg: 0 };
  } else if (!handItem && isWizard) {
    handItem = { id: 'stick', label: 'Magic Staff', scale: 1, rotationDeg: 0 };
  } else if (!handItem && isKnight) {
    handItem = { id: 'batSword', label: 'Sword', scale: 1, rotationDeg: 0 };
  }

  const appearance: CustomCharacterRig2D = {
    genderStyle,
    ageGroup,
    headShape,
    skinColor,
    hairStyle,
    hairColor,
    facialHair,
    headwear,
    eyewear,
    outfitStyle,
    primaryColor,
    secondaryColor,
    trimColor,
    shoeColor: '#1E293B',
    bindi,
    heightScale: wantsGiant
      ? 1.24
      : wantsTiny
        ? 0.8
        : ageGroup === 'elder'
          ? 0.98
          : ageGroup === 'kid'
            ? 0.86
            : 1,
    bodyBuild,
    veilStyle,
    neckwear,
    wrinkles,
    eyeShape,
    hasCape,
    capeColor,
    hasWings,
    wingColor,
    spriteArchetype: isMonster ? 'monster' : 'human',
  };

  let name = '';
  if (isKing) name = /\bprince\b|রাজপুত্র|যুবরাজ/.test(s) ? (isBangla ? 'রাজপুত্র' : 'Prince') : isBangla ? 'মহারাজা' : 'Royal King';
  else if (isWizard) name = isWitch ? (isBangla ? 'ডাইনি' : 'Witch') : isBangla ? 'জাদুকর' : 'Wizard';
  else if (isMonster) name = /\bdragon\b|ড্রাগন/.test(s) ? (isBangla ? 'ড্রাগন' : 'Dragon') : /\brobot\b|রোবট/.test(s) ? (isBangla ? 'রোবট' : 'Robot') : /\bghost\b|ভূত/.test(s) ? (isBangla ? 'ভূত' : 'Ghost') : isBangla ? 'দানব' : 'Monster';
  else if (isKnight) name = isBangla ? 'সাহসী যোদ্ধা' : 'Brave Knight';
  else if (isDetective) name = isBangla ? 'গোয়েন্দা' : 'Detective';
  else if (isElder) name = isFemale ? (isBangla ? 'দাদি' : 'Grandma') : isBangla ? 'বৃদ্ধ দাদু' : 'Grandpa';
  else if (isBride) name = isBangla ? 'গ্রাম্য বধূ' : 'Village Bride';
  else if (wantsHijab) name = isBangla ? 'হিজাবি কন্যা' : 'Hijab Girl';
  else if (wantsSaree && isVillager) name = isBangla ? 'গ্রাম্য মহিলা' : 'Village Lady';
  else if (wantsSaree) name = isBangla ? 'শাড়ি পরা মহিলা' : 'Saree Lady';
  else if (isPolice) name = isBangla ? 'পুলিশ অফিসার' : 'Police Officer';
  else if (isDoctor) name = isBangla ? 'ডাক্তার' : 'Doctor';
  else if (isFarmer) name = isBangla ? 'কৃষক' : 'Farmer';
  else if (isQueenOrPrincess) name = /\bfairy|angel\b|পরী/.test(s) ? (isBangla ? 'পরী' : 'Fairy') : /\bqueen\b|রানী|রাণী/.test(s) ? (isBangla ? 'রানী' : 'Queen') : isBangla ? 'রাজকন্যা' : 'Princess';
  else name = clean.slice(0, 24) || 'AI Character';

  return {
    name,
    actorType: 'character',
    kind,
    spriteArchetype: isMonster ? 'monster' : 'human',
    appearance,
    handItem,
    source: 'local',
  };
}

function sanitizeRig(rawApp: unknown, fallback: CustomCharacterRig2D): CustomCharacterRig2D {
  if (!rawApp || typeof rawApp !== 'object') return fallback;
  const a = rawApp as Record<string, unknown>;
  return {
    genderStyle: VALID_GENDERS.has(a.genderStyle as RigGenderStyle)
      ? (a.genderStyle as RigGenderStyle)
      : fallback.genderStyle,
    ageGroup: VALID_AGES.has(a.ageGroup as RigAgeGroup)
      ? (a.ageGroup as RigAgeGroup)
      : fallback.ageGroup,
    headShape: VALID_HEAD_SHAPES.has(a.headShape as RigHeadShape)
      ? (a.headShape as RigHeadShape)
      : fallback.headShape,
    skinColor: sanitizeHexColor(a.skinColor, fallback.skinColor),
    hairStyle: VALID_HAIR_STYLES.has(a.hairStyle as RigHairStyle)
      ? (a.hairStyle as RigHairStyle)
      : fallback.hairStyle,
    hairColor: sanitizeHexColor(a.hairColor, fallback.hairColor),
    facialHair: VALID_FACIAL_HAIR.has(a.facialHair as RigFacialHair)
      ? (a.facialHair as RigFacialHair)
      : fallback.facialHair,
    headwear: VALID_HEADWEAR.has(a.headwear as RigHeadwear)
      ? (a.headwear as RigHeadwear)
      : fallback.headwear,
    eyewear: VALID_EYEWEAR.has(a.eyewear as RigEyewear)
      ? (a.eyewear as RigEyewear)
      : fallback.eyewear,
    outfitStyle: VALID_OUTFITS.has(a.outfitStyle as RigOutfitStyle)
      ? (a.outfitStyle as RigOutfitStyle)
      : fallback.outfitStyle,
    primaryColor: sanitizeHexColor(a.primaryColor, fallback.primaryColor),
    secondaryColor: sanitizeHexColor(a.secondaryColor, fallback.secondaryColor),
    trimColor: sanitizeHexColor(a.trimColor, fallback.trimColor),
    shoeColor: sanitizeHexColor(a.shoeColor, fallback.shoeColor),
    bindi: typeof a.bindi === 'boolean' ? a.bindi : fallback.bindi,
    heightScale:
      typeof a.heightScale === 'number' && Number.isFinite(a.heightScale)
        ? Math.max(0.65, Math.min(1.4, a.heightScale))
        : fallback.heightScale,
    bodyBuild: VALID_BODY_BUILDS.has(a.bodyBuild as RigBodyBuild)
      ? (a.bodyBuild as RigBodyBuild)
      : fallback.bodyBuild,
    veilStyle: VALID_VEIL_STYLES.has(a.veilStyle as RigVeilStyle)
      ? (a.veilStyle as RigVeilStyle)
      : fallback.veilStyle,
    neckwear: VALID_NECKWEARS.has(a.neckwear as RigNeckwear)
      ? (a.neckwear as RigNeckwear)
      : fallback.neckwear,
    wrinkles: typeof a.wrinkles === 'boolean' ? a.wrinkles : fallback.wrinkles,
    eyeShape: VALID_EYE_SHAPES.has(a.eyeShape as RigEyeShape)
      ? (a.eyeShape as RigEyeShape)
      : fallback.eyeShape,
    hasCape: typeof a.hasCape === 'boolean' ? a.hasCape : fallback.hasCape,
    capeColor: sanitizeHexColor(a.capeColor, fallback.capeColor || '#DC2626'),
    hasWings: typeof a.hasWings === 'boolean' ? a.hasWings : fallback.hasWings,
    wingColor: sanitizeHexColor(a.wingColor, fallback.wingColor || '#FDE047'),
    spriteArchetype: fallback.spriteArchetype,
  };
}

/**
 * Edge-connected offscreen chroma/white studio backdrop remover with smooth color-distance
 * anti-aliasing, green spill decontamination, and bottom-aligned tight trimming.
 */
export async function stripStudioChromaBackdrop(dataUrl: string): Promise<string> {
  if (typeof document === 'undefined' || !dataUrl.startsWith('data:image/')) {
    return dataUrl;
  }
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      try {
        const w = Math.min(640, img.naturalWidth || 512);
        const h = Math.min(640, img.naturalHeight || 512);
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(dataUrl);
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        const imageData = ctx.getImageData(0, 0, w, h);
        const d = imageData.data;

        // Sample corners & border midpoints to detect chroma green (#00FF00) vs white studio (#FFFFFF)
        const samplePts = [
          [2, 2],
          [w - 3, 2],
          [2, h - 3],
          [w - 3, h - 3],
          [Math.floor(w / 2), 2],
          [2, Math.floor(h / 2)],
        ];
        let sumR = 0;
        let sumG = 0;
        let sumB = 0;
        for (const [sx, sy] of samplePts) {
          const idx = (sy * w + sx) * 4;
          sumR += d[idx];
          sumG += d[idx + 1];
          sumB += d[idx + 2];
        }
        const bgR = sumR / samplePts.length;
        const bgG = sumG / samplePts.length;
        const bgB = sumB / samplePts.length;

        const isChromaGreen = bgG > 140 && bgG - Math.max(bgR, bgB) > 48;
        const isWhiteStudio =
          !isChromaGreen &&
          bgR >= 218 &&
          bgG >= 218 &&
          bgB >= 218 &&
          Math.max(bgR, bgG, bgB) - Math.min(bgR, bgG, bgB) <= 34;

        const colorDist = (idx: number) => {
          const dr = d[idx] - bgR;
          const dg = d[idx + 1] - bgG;
          const db = d[idx + 2] - bgB;
          return Math.sqrt(dr * dr + dg * dg + db * db);
        };

        const isBackdropPixel = (idx: number): boolean => {
          const r = d[idx];
          const g = d[idx + 1];
          const b = d[idx + 2];
          if (isChromaGreen) {
            return (g > 130 && g - Math.max(r, b) > 36) || colorDist(idx) < 115;
          }
          if (isWhiteStudio) {
            return r >= 224 && g >= 224 && b >= 224 && Math.max(r, g, b) - Math.min(r, g, b) <= 28;
          }
          return colorDist(idx) < 42;
        };

        // Flood-fill from ALL outer borders so interior eyes/teeth/clothes stay intact
        const visited = new Uint8Array(w * h);
        const queue = new Int32Array(w * h);
        let head = 0;
        let tail = 0;

        const enqueue = (x: number, y: number) => {
          if (x < 0 || y < 0 || x >= w || y >= h) return;
          const p = y * w + x;
          if (visited[p]) return;
          if (!isBackdropPixel(p * 4)) return;
          visited[p] = 1;
          queue[tail++] = p;
        };

        for (let x = 0; x < w; x++) {
          enqueue(x, 0);
          enqueue(x, h - 1);
        }
        for (let y = 1; y < h - 1; y++) {
          enqueue(0, y);
          enqueue(w - 1, y);
        }

        while (head < tail) {
          const p = queue[head++];
          d[p * 4 + 3] = 0;
          const x = p % w;
          const y = (p - x) / w;
          if (x > 0) enqueue(x - 1, y);
          if (x + 1 < w) enqueue(x + 1, y);
          if (y > 0) enqueue(x, y - 1);
          if (y + 1 < h) enqueue(x, y + 1);
        }

        // Smooth edge feathering & green spill decontamination on boundary fringe pixels
        for (let y = 1; y < h - 1; y++) {
          for (let x = 1; x < w - 1; x++) {
            const p = y * w + x;
            if (visited[p]) continue;
            const touchesBg =
              visited[p - 1] || visited[p + 1] || visited[p - w] || visited[p + w];
            if (!touchesBg) continue;
            const idx = p * 4;
            const dist = colorDist(idx);
            const dMin = isChromaGreen ? 85 : 30;
            const dMax = isChromaGreen ? 170 : 95;
            if (dist < dMax) {
              const alphaFactor = Math.max(0.18, Math.min(1, (dist - dMin) / (dMax - dMin)));
              d[idx + 3] = Math.round(d[idx + 3] * alphaFactor);
            }
            if (isChromaGreen) {
              const r = d[idx];
              const g = d[idx + 1];
              const b = d[idx + 2];
              const maxRB = Math.max(r, b);
              if (g > maxRB) {
                d[idx + 1] = Math.min(g, Math.round(maxRB * 1.04 + 4));
              }
            }
          }
        }

        ctx.putImageData(imageData, 0, 0);

        // Tight crop around non-transparent subject pixels so head & feet align cleanly
        let minX = w;
        let minY = h;
        let maxX = -1;
        let maxY = -1;
        for (let y = 0; y < h; y++) {
          for (let x = 0; x < w; x++) {
            if (d[(y * w + x) * 4 + 3] > 14) {
              if (x < minX) minX = x;
              if (x > maxX) maxX = x;
              if (y < minY) minY = y;
              if (y > maxY) maxY = y;
            }
          }
        }

        if (maxX > minX + 16 && maxY > minY + 16) {
          const pad = 6;
          const cx0 = Math.max(0, minX - pad);
          const cy0 = Math.max(0, minY - pad);
          const cw = Math.min(w - cx0, maxX - minX + 1 + pad * 2);
          const ch = Math.min(h - cy0, maxY - minY + 1 + pad * 2);
          const outCanvas = document.createElement('canvas');
          outCanvas.width = cw;
          outCanvas.height = ch;
          const outCtx = outCanvas.getContext('2d');
          if (outCtx) {
            outCtx.drawImage(canvas, cx0, cy0, cw, ch, 0, 0, cw, ch);
            resolve(outCanvas.toDataURL('image/png'));
            return;
          }
        }

        resolve(canvas.toDataURL('image/png'));
      } catch {
        resolve(dataUrl);
      }
    };
    img.onerror = () => resolve(dataUrl);
    img.src = dataUrl;
  });
}

export const stripWhiteStudioBackdrop = stripStudioChromaBackdrop;

export async function requestAiCreatedCharacter(
  prompt: string,
  referenceImageDataUrl?: string | null,
  mode: AiCharacterMode = 'sprite',
  preferInstantVectorRig = false
): Promise<AiCreatedCharacterResult> {
  const cleanPrompt =
    prompt.trim() || (referenceImageDataUrl ? 'Character from reference photo' : 'Hero');
  const local = generateLocalRiggedCharacter(cleanPrompt);

  // Attempt Gemini 2D Sprite Illustration + Chroma Removal & 2.5D Rig in BOTH modes (unless instant vector rig requested)
  if (mode === 'sprite' || !preferInstantVectorRig) {
    const spriteController = new AbortController();
    const spriteTimer = window.setTimeout(() => spriteController.abort(), 30000);
    try {
      const spriteRes = await fetch('/api/ai/create-character-sprite', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: spriteController.signal,
        body: JSON.stringify({
          prompt: cleanPrompt,
          ...(referenceImageDataUrl ? { referenceImageDataUrl } : {}),
        }),
      });
      if (spriteRes.ok) {
        const sData = (await spriteRes.json().catch(() => null)) as {
          imageDataUrl?: string;
          name?: string;
          archetype?: SpriteArchetype2D;
        } | null;
        if (typeof sData?.imageDataUrl === 'string' && sData.imageDataUrl.startsWith('data:image/')) {
          const cleanSpriteUrl = await stripStudioChromaBackdrop(sData.imageDataUrl);
          const spriteArchetype: SpriteArchetype2D =
            sData.archetype === 'human' ||
            sData.archetype === 'animal' ||
            sData.archetype === 'bird' ||
            sData.archetype === 'monster' ||
            sData.archetype === 'prop'
              ? sData.archetype
              : local.spriteArchetype;
          const actorType: 'character' | 'prop' =
            spriteArchetype === 'prop' ? 'prop' : local.actorType;
          return {
            name:
              typeof sData.name === 'string' && sData.name.trim()
                ? sData.name.trim().slice(0, 24)
                : local.name,
            actorType,
            kind: local.kind,
            propKind: local.propKind,
            spriteArchetype,
            appearance: local.appearance,
            customImageUrl: cleanSpriteUrl,
            handItem: null,
            source: 'gemini-image',
          };
        }
      }
    } catch {
      // Fall through cleanly to Gemini structured vector rig or offline universal generator
    } finally {
      window.clearTimeout(spriteTimer);
    }
  }

  // If the prompt is specifically a vehicle/prop and image API wasn't available, return accurate prop immediately
  if (local.actorType === 'prop') {
    return local;
  }

  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), referenceImageDataUrl ? 14000 : 10000);

  try {
    const res = await fetch('/api/ai/create-character', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({
        prompt: cleanPrompt,
        ...(referenceImageDataUrl ? { referenceImageDataUrl } : {}),
      }),
    });

    if (res.ok) {
      const data = (await res.json().catch(() => null)) as {
        character?: {
          name?: unknown;
          kind?: unknown;
          handItemId?: unknown;
          handItemLabel?: unknown;
          appearance?: unknown;
        };
      } | null;

      const c = data?.character;
      if (c && c.appearance) {
        const name =
          typeof c.name === 'string' && c.name.trim()
            ? c.name.trim().slice(0, 24)
            : local.name;
        const kind = VALID_KINDS.has(c.kind as Exclude<Character2DKind, 'customSprite'>)
          ? (c.kind as Exclude<Character2DKind, 'customSprite'>)
          : local.kind;
        const appearance = sanitizeRig(c.appearance, local.appearance);

        let handItem = local.handItem;
        if (typeof c.handItemId === 'string') {
          const hid = c.handItemId.trim();
          if (hid === 'none') {
            handItem = null;
          } else if (VALID_HAND_ITEMS.has(hid)) {
            const meta = HAND_ITEMS_META.find((m) => m.id === hid);
            handItem = {
              id: hid as BuiltinHandItemId,
              label:
                typeof c.handItemLabel === 'string' && c.handItemLabel.trim()
                  ? c.handItemLabel.trim().slice(0, 20)
                  : meta?.label || hid,
              scale: 1,
              rotationDeg: 0,
            };
          }
        }

        return {
          name,
          actorType: 'character',
          kind,
          spriteArchetype: local.spriteArchetype,
          appearance,
          handItem,
          source: 'gemini',
        };
      }
    }
  } catch {
    // Offline or API error -> instant smart local character builder
  } finally {
    window.clearTimeout(timer);
  }

  return local;
}
