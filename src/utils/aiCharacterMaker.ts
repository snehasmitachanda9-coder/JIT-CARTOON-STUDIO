import {
  ActorHandItem2D,
  BuiltinHandItemId,
  Character2DKind,
  CustomCharacterRig2D,
  HAND_ITEMS_META,
  RigAgeGroup,
  RigEyewear,
  RigFacialHair,
  RigGenderStyle,
  RigHairStyle,
  RigHeadShape,
  RigHeadwear,
  RigOutfitStyle,
} from '../types/studio2d';

export interface AiCreatedCharacterResult {
  name: string;
  kind: Exclude<Character2DKind, 'customSprite'>;
  appearance: CustomCharacterRig2D;
  handItem: ActorHandItem2D | null;
  source: 'gemini' | 'local';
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
const VALID_HAND_ITEMS = new Set<string>(HAND_ITEMS_META.map((h) => h.id));

function sanitizeHexColor(val: unknown, fallback: string): string {
  if (typeof val === 'string' && /^#[0-9A-Fa-f]{6}$/.test(val.trim())) {
    return val.trim();
  }
  return fallback;
}

function detectColorFromPrompt(
  prompt: string
): { hex: string; trim: string; secondary: string } | null {
  const s = prompt.toLowerCase();
  const palette: Array<{
    re: RegExp;
    hex: string;
    trim: string;
    secondary: string;
  }> = [
    { re: /\bred|crimson|scarlet|maroon\b|লাল|মেরুন/, hex: '#DC2626', trim: '#FDE047', secondary: '#7F1D1D' },
    { re: /\bblue|navy|sky|teal\b|নীল|আকাশি/, hex: '#2563EB', trim: '#93C5FD', secondary: '#1E3A8A' },
    { re: /\bgreen|emerald\b|সবুজ|টিয়া|টিয়া/, hex: '#16A34A', trim: '#FDE047', secondary: '#14532D' },
    { re: /\byellow|golden|gold\b|হলুদ|সোনালি|বাসন্তী/, hex: '#EAB308', trim: '#FEF08A', secondary: '#854D0E' },
    { re: /\bgrey|gray|silver|slate\b|ধূসর|ছাই/, hex: '#64748B', trim: '#CBD5E1', secondary: '#334155' },
    { re: /\bblack|dark|charcoal\b|কালো/, hex: '#1F2937', trim: '#94A3B8', secondary: '#111827' },
    { re: /\bwhite|ivory|cream\b|সাদা|শুভ্র/, hex: '#F8FAFC', trim: '#CBD5E1', secondary: '#334155' },
    { re: /\bpink|magenta|rose\b|গোলাপি|গোলাপী/, hex: '#EC4899', trim: '#FBCFE8', secondary: '#831843' },
    { re: /\bpurple|violet\b|বেগুনি|বেগুনী/, hex: '#7C3AED', trim: '#DDD6FE', secondary: '#4C1D95' },
    { re: /\borange|saffron\b|কমলা|গেরুয়া/, hex: '#EA580C', trim: '#FED7AA', secondary: '#7C2D12' },
    { re: /\bbrown|khaki|tan|russet\b|বাদামি|খয়েরি/, hex: '#92400E', trim: '#FCD34D', secondary: '#451A03' },
  ];
  for (const item of palette) {
    if (item.re.test(s)) {
      return { hex: item.hex, trim: item.trim, secondary: item.secondary };
    }
  }
  return null;
}

function detectHandItem(prompt: string): ActorHandItem2D | null {
  const s = prompt.toLowerCase();
  const rules: Array<{ id: BuiltinHandItemId; label: string; re: RegExp }> = [
    { id: 'stick', label: 'Stick', re: /\b(stick|cane|walking stick|staff)\b|লাঠি/ },
    { id: 'umbrella', label: 'Umbrella', re: /\bumbrella\b|ছাতা/ },
    { id: 'book', label: 'Book', re: /\b(book|notebook)\b|বই/ },
    { id: 'phone', label: 'Phone', re: /\b(phone|mobile|smartphone)\b|ফোন|মোবাইল/ },
    { id: 'bag', label: 'Bag', re: /\b(bag|briefcase|basket)\b|ব্যাগ|ঝুড়ি/ },
    { id: 'teaCup', label: 'Tea Cup', re: /\b(tea|cup|coffee)\b|চা|কাপ/ },
    { id: 'flower', label: 'Flower', re: /\b(flower|rose|lotus)\b|ফুল|গোলাপ/ },
    { id: 'torch', label: 'Torch', re: /\b(torch|flashlight|lantern|magnifying)\b|টর্চ|লণ্ঠন/ },
    { id: 'mic', label: 'Mic', re: /\b(mic|microphone)\b|মাইক/ },
    { id: 'money', label: 'Money', re: /\b(money|cash|notes)\b|টাকা/ },
    { id: 'gift', label: 'Gift', re: /\b(gift|present)\b|উপহার/ },
    { id: 'batSword', label: 'Bat/Sword', re: /\b(sword|bat|blade)\b|তলোয়ার|তলোয়ার|ব্যাট/ },
  ];
  for (const r of rules) {
    if (r.re.test(s)) {
      return { id: r.id, label: r.label, scale: 1, rotationDeg: 0 };
    }
  }
  return null;
}

export function generateLocalRiggedCharacter(prompt: string): AiCreatedCharacterResult {
  const clean = prompt.trim();
  const s = clean.toLowerCase();
  const isBangla = /[\u0980-\u09FF]/.test(clean);
  const pickedColor = detectColorFromPrompt(clean);

  const animalRules: Array<{
    kind: Exclude<Character2DKind, 'customSprite'>;
    re: RegExp;
    bn: string;
    en: string;
    color: string;
    scale: number;
  }> = [
    { kind: 'elephant', re: /\belephant\b|হাতি|হাতী/, bn: 'হাতি', en: 'Elephant', color: '#64748B', scale: 1.15 },
    { kind: 'tiger', re: /\btiger\b|বাঘ|রয়েল বেঙ্গল|রয়েল বেঙ্গল/, bn: 'বাঘ', en: 'Tiger', color: '#F97316', scale: 1.05 },
    { kind: 'lion', re: /\blion\b|সিংহ/, bn: 'সিংহ', en: 'Lion', color: '#F59E0B', scale: 1.05 },
    { kind: 'horse', re: /\b(horse|pony|stallion)\b|ঘোড়া|ঘোড়া/, bn: 'ঘোড়া', en: 'Horse', color: '#92400E', scale: 1.05 },
    { kind: 'crocodile', re: /\b(crocodile|alligator|croc)\b|কুমির/, bn: 'কুমির', en: 'Crocodile', color: '#15803D', scale: 1.05 },
    { kind: 'snake', re: /\b(snake|cobra|python|viper)\b|সাপ|নাগ/, bn: 'সাপ', en: 'Snake', color: '#16A34A', scale: 0.95 },
    { kind: 'peacock', re: /\bpeacock\b|ময়ূর|ময়ূর/, bn: 'ময়ূর', en: 'Peacock', color: '#0284C7', scale: 1.0 },
    { kind: 'parrot', re: /\bparrot\b|টিয়া|টিয়া|তোতা/, bn: 'টিয়া পাখি', en: 'Parrot', color: '#EF4444', scale: 0.9 },
    { kind: 'duck', re: /\bduck\b|হাঁস|হাঁসছানা/, bn: 'হাঁস', en: 'Duck', color: '#FFFFFF', scale: 0.9 },
    { kind: 'deer', re: /\b(deer|fawn|stag)\b|হরিণ/, bn: 'হরিণ', en: 'Deer', color: '#D97706', scale: 1.02 },
    { kind: 'bear', re: /\b(bear|grizzly|panda)\b|ভালুক|ভাল্লুক/, bn: 'ভালুক', en: 'Bear', color: '#78350F', scale: 1.08 },
    { kind: 'monkey', re: /\b(monkey|chimp|ape)\b|বানর|বাঁদর/, bn: 'বানর', en: 'Monkey', color: '#92400E', scale: 0.95 },
    { kind: 'rabbit', re: /\b(rabbit|bunny|hare)\b|খরগোশ/, bn: 'খরগোশ', en: 'Rabbit', color: '#F8FAFC', scale: 0.85 },
    { kind: 'goat', re: /\bgoat\b|ছাগল/, bn: 'ছাগল', en: 'Goat', color: '#E7E5E4', scale: 0.95 },
    { kind: 'fish', re: /\b(fish|goldfish|shark)\b|মাছ|ইলিশ/, bn: 'মাছ', en: 'Fish', color: '#F97316', scale: 0.88 },
    { kind: 'dog', re: /\b(dog|puppy|hound)\b|কুকুর|ছানা/, bn: 'কুকুর', en: 'Dog', color: '#D97706', scale: 0.95 },
    { kind: 'cat', re: /\b(cat|kitten|kitty)\b|বিড়াল|বিড়াল/, bn: 'বিড়াল', en: 'Cat', color: '#F59E0B', scale: 0.9 },
    { kind: 'cow', re: /\b(cow|bull|ox|calf)\b|গরু|গাভী/, bn: 'গরু', en: 'Cow', color: '#F8FAFC', scale: 1.05 },
    { kind: 'bird', re: /\b(bird|crow|sparrow|eagle|owl|pigeon)\b|পাখি|কাক|চড়ুই/, bn: 'পাখি', en: 'Bird', color: '#1E293B', scale: 0.88 },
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
        name: clean.length > 0 && clean.length <= 22 ? clean : isBangla ? ar.bn : ar.en,
        kind: ar.kind,
        appearance: {
          genderStyle: 'neutral',
          ageGroup: wantsTiny ? 'kid' : 'adult',
          headShape: 'round',
          skinColor: color,
          hairStyle: 'short',
          hairColor: color,
          facialHair: 'none',
          headwear: 'none',
          eyewear: 'none',
          outfitStyle: 'casual',
          primaryColor: color,
          secondaryColor: pickedColor ? pickedColor.secondary : '#1E293B',
          trimColor: pickedColor ? pickedColor.trim : '#FDE047',
          shoeColor: '#1E293B',
          bindi: false,
          heightScale,
        },
        handItem: detectHandItem(clean),
        source: 'local',
      };
    }
  }

  const isElder =
    /\b(old|elder|elderly|grandpa|grandfather|grandma|grandmother|aged|senior)\b|বৃদ্ধ|দাদু|দাদা|ঠাকুরদা|বুড়ো|বুড়ো|দাদি|ঠাকুমা/.test(
      s
    );
  const isKid = /\b(kid|child|little|boyhood|schoolboy|schoolgirl)\b|বাচ্চা|শিশু|খোকা|খুকি/.test(s);
  const isBaby = /\b(baby|toddler|infant)\b|শিশু|খোকন/.test(s) && /\bbaby|toddler|infant\b/.test(s);
  const isFemale =
    /\b(woman|lady|female|girl|wife|mother|mom|aunt|grandma|grandmother|nurse|princess|saree|frock|bride)\b|মহিলা|নারী|মেয়ে|মেয়ে|মা|কাকি|মাসি|শাড়ি|শাড়ি|ফ্রক|রাজকন্যা|বধূ/.test(
      s
    );

  const isDetective = /\b(detective|spy|agent|investigator|sherlock)\b|গোয়েন্দা|গোয়েন্দা/.test(s);
  const isPolice = /\b(police|cop|officer|inspector)\b|পুলিশ|দারোগা/.test(s);
  const isDoctor = /\b(doctor|physician|surgeon)\b|ডাক্তার/.test(s);
  const isNurse = /\b(nurse)\b|নার্স/.test(s);
  const isChef = /\b(chef|cook|baker)\b|রাঁধুনি|বাবুর্চি/.test(s);
  const isFarmer = /\b(farmer|peasant|villager|gardener)\b|কৃষক|চাষি|চাষী/.test(s);
  const isPrincess = /\b(princess|queen|royal|king)\b|রাজকন্যা|রানী|রাণী|রাজা/.test(s);
  const isVillager = /\b(village|villager|rural)\b|গ্রাম্য|গ্রামের/.test(s);
  const isStudent = /\b(student|school|college)\b|ছাত্র|ছাত্রী|স্কুল/.test(s);
  const isTeacher = /\b(teacher|professor|sir|madam)\b|শিক্ষক|শিক্ষিকা/.test(s);

  const wantsSaree = /\b(saree|sari)\b|শাড়ি|শাড়ি/.test(s);
  const wantsPanjabi = /\b(panjabi|kurta|dhuti|dhoti)\b|পাঞ্জাবি|ধুতি/.test(s);
  const wantsCoat = /\b(coat|trench|overcoat|jacket|detective)\b|কোট|জ্যাকেট/.test(s);
  const wantsSuit = /\b(suit|blazer|businessman|office|formal)\b|সুট|স্যুট|ব্লেজার/.test(s);
  const wantsFrock = /\b(frock|dress|skirt|gown)\b|ফ্রক|জামা/.test(s);

  const genderStyle: RigGenderStyle = isFemale ? 'female' : 'male';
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

  if (wantsSaree) {
    outfitStyle = 'saree';
    kind = isVillager ? 'villagerWoman' : 'teacherFemale';
    defaultPrimary = '#DC2626';
    defaultSecondary = '#7F1D1D';
    defaultTrim = '#FACC15';
  } else if (wantsPanjabi) {
    outfitStyle = 'panjabi';
    kind = isElder ? 'grandfather' : 'villagerMan';
    defaultPrimary = '#F8FAFC';
    defaultSecondary = '#E2E8F0';
    defaultTrim = '#D97706';
  } else if (isDetective || wantsCoat) {
    outfitStyle = 'trenchCoat';
    kind = 'businessman';
    defaultPrimary = '#1F2937';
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
  } else if (isPrincess) {
    outfitStyle = 'royalGown';
    kind = 'princess';
    defaultPrimary = '#EC4899';
    defaultSecondary = '#BE185D';
    defaultTrim = '#FACC15';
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
  } else if (wantsFrock || isFemale) {
    outfitStyle = isVillager ? 'saree' : 'frock';
    kind = isVillager ? 'villagerWoman' : 'girl';
    defaultPrimary = '#EC4899';
    defaultSecondary = '#9D174D';
    defaultTrim = '#FDE68A';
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

  const primaryColor = pickedColor ? pickedColor.hex : defaultPrimary;
  const secondaryColor = pickedColor ? pickedColor.secondary : defaultSecondary;
  const trimColor = pickedColor ? pickedColor.trim : defaultTrim;

  // Hair & facial hair cues
  let hairStyle: RigHairStyle = isFemale
    ? isVillager || wantsSaree
      ? 'bun'
      : 'long'
    : isElder
      ? 'elderWhite'
      : 'parted';
  if (/\b(bald|hairless)\b|টাক/.test(s)) hairStyle = 'bald';
  else if (/\b(bun)\b|খোঁপা|খোপা/.test(s)) hairStyle = 'bun';
  else if (/\b(braid|pigtail)\b|বেণি|বেণী/.test(s)) hairStyle = 'braids';
  else if (/\b(curly|afro)\b|কোঁকড়া|কোকড়া/.test(s)) hairStyle = 'curly';
  else if (/\b(spiky)\b|স্পাইক/.test(s)) hairStyle = 'spiky';
  else if (/\b(bob)\b/.test(s)) hairStyle = 'bob';

  const whiteHair = /\b(white hair|grey hair|gray hair|silver hair)\b|সাদা চুল|পাকা চুল|সাদা দাড়ি|সাদা দাড়ি/.test(s);
  const hairColor = whiteHair || isElder ? '#E2E8F0' : '#1F1B18';

  let facialHair: RigFacialHair = 'none';
  if (!isFemale) {
    if (/\b(white beard)\b|সাদা দাড়ি|সাদা দাড়ি|পাকা দাড়ি/.test(s) || (isElder && /দাড়ি|দাড়ি|beard/.test(s))) {
      facialHair = 'whiteBeard';
    } else if (/\b(beard)\b|দাড়ি|দাড়ি/.test(s) || isElder) {
      facialHair = isElder ? 'whiteBeard' : 'fullBeard';
    } else if (/\b(mustache|moustache)\b|গোঁফ|গোফ/.test(s)) {
      facialHair = 'mustache';
    }
  }

  // Eyewear & Headwear
  let eyewear: RigEyewear = 'none';
  if (/\b(sunglass|sunglasses|shades|dark glasses)\b|রোদচশমা|সানগ্লাস|কালো চশমা/.test(s)) {
    eyewear = 'sunglasses';
  } else if (/\b(glasses|spectacles|specs)\b|চশমা/.test(s) || (isElder && !isDetective)) {
    eyewear = 'glasses';
  }

  let headwear: RigHeadwear = 'none';
  if (/\b(turban|pagri)\b|পাগড়ি|পাগড়ি|টুপি/.test(s) && /turban|pagri|পাগড়ি|পাগড়ি/.test(s)) {
    headwear = 'turban';
  } else if (/\b(crown|tiara)\b|মুকুট/.test(s) || isPrincess) {
    headwear = 'crown';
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
    : isDetective || isPolice
      ? 'square'
      : 'round';

  const skinColor =
    /\b(fair|pale)\b|ফর্সা/.test(s)
      ? '#FDE0C6'
      : /\b(dark|deep)\b|শ্যামলা/.test(s)
        ? '#C68B59'
        : '#F4C6A0';

  const bindi = isFemale && (wantsSaree || isVillager || /টিপ|bindi/.test(s));

  let handItem = detectHandItem(clean);
  if (!handItem && isElder && /\b(stick|cane)\b|লাঠি/.test(s)) {
    handItem = { id: 'stick', label: 'Stick', scale: 1, rotationDeg: 0 };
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
    heightScale: ageGroup === 'elder' ? 0.98 : ageGroup === 'kid' ? 0.86 : 1,
  };

  let name = '';
  if (isDetective) name = isBangla ? 'গোয়েন্দা' : 'Detective';
  else if (isElder) name = isFemale ? (isBangla ? 'দাদি' : 'Grandma') : isBangla ? 'বৃদ্ধ দাদু' : 'Grandpa';
  else if (wantsSaree && isVillager) name = isBangla ? 'গ্রাম্য মহিলা' : 'Village Lady';
  else if (wantsSaree) name = isBangla ? 'শাড়ি পরা মহিলা' : 'Saree Lady';
  else if (isPolice) name = isBangla ? 'পুলিশ অফিসার' : 'Police Officer';
  else if (isDoctor) name = isBangla ? 'ডাক্তার' : 'Doctor';
  else if (isFarmer) name = isBangla ? 'কৃষক' : 'Farmer';
  else if (isPrincess) name = isBangla ? 'রাজকন্যা' : 'Princess';
  else name = clean.slice(0, 22) || 'AI Character';

  return {
    name,
    kind,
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
  };
}

export async function requestAiCreatedCharacter(
  prompt: string,
  referenceImageDataUrl?: string | null
): Promise<AiCreatedCharacterResult> {
  const cleanPrompt =
    prompt.trim() || (referenceImageDataUrl ? 'Character from reference photo' : 'Hero');
  const local = generateLocalRiggedCharacter(cleanPrompt);
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), referenceImageDataUrl ? 14000 : 9000);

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
          kind,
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
