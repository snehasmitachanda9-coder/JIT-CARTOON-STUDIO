export interface SpellIssue {
  word: string;
  start: number;
  end: number;
  suggestions: string[];
}

export interface SpellCheckResult {
  issues: SpellIssue[];
  correctedText: string;
  hasIssues: boolean;
}

export const COMMON_TYPOS: Record<string, string> = {
  // Romance / Affection & Pronouns
  ather: 'other',
  othr: 'other',
  ech: 'each',
  eac: 'each',
  bth: 'both',
  boht: 'both',
  kissng: 'kissing',
  kising: 'kissing',
  kisng: 'kissing',
  kissin: 'kissing',
  kssing: 'kissing',
  kis: 'kiss',
  kises: 'kisses',
  kissd: 'kissed',
  huging: 'hugging',
  hgging: 'hugging',
  huggng: 'hugging',
  huged: 'hugged',
  lvoe: 'love',
  loev: 'love',
  lov: 'love',
  lovng: 'loving',
  romanc: 'romance',
  romantc: 'romantic',
  cudling: 'cuddling',
  cuddlng: 'cuddling',
  embrac: 'embrace',
  embracng: 'embracing',
  sweethet: 'sweetheart',
  valntine: 'valentine',
  // Combat / Motion / Actions
  attck: 'attack',
  atack: 'attack',
  attak: 'attack',
  atck: 'attack',
  attackng: 'attacking',
  atacking: 'attacking',
  fght: 'fight',
  figth: 'fight',
  fiht: 'fight',
  figh: 'fight',
  fighing: 'fighting',
  fghting: 'fighting',
  danc: 'dance',
  dancng: 'dancing',
  danse: 'dance',
  wlk: 'walk',
  walik: 'walk',
  walkng: 'walking',
  rnning: 'running',
  runing: 'running',
  runnng: 'running',
  chas: 'chase',
  chasng: 'chasing',
  jummp: 'jump',
  jumpng: 'jumping',
  sleping: 'sleeping',
  slp: 'sleep',
  eattng: 'eating',
  eatng: 'eating',
  drinkng: 'drinking',
  swimng: 'swimming',
  swiming: 'swimming',
  flyng: 'flying',
  cryng: 'crying',
  laffing: 'laughing',
  laughng: 'laughing',
  smilng: 'smiling',
  talkng: 'talking',
  speek: 'speak',
  speakng: 'speaking',
  approch: 'approach',
  aproach: 'approach',
  apprach: 'approach',
  approchng: 'approaching',
  clapng: 'clapping',
  claping: 'clapping',
  playng: 'playing',
  plaiyng: 'playing',
  studing: 'studying',
  studyng: 'studying',
  teacing: 'teaching',
  writng: 'writing',
  writting: 'writing',
  readng: 'reading',
  sitng: 'sitting',
  siting: 'sitting',
  // Cause-and-Effect Physics / Reaction Verbs
  pushe: 'pushes',
  pushs: 'pushes',
  pushng: 'pushing',
  psuh: 'push',
  slpaping: 'slapping',
  slaping: 'slapping',
  slapd: 'slapped',
  kck: 'kick',
  kiking: 'kicking',
  triping: 'tripping',
  triped: 'tripped',
  faling: 'falling',
  feling: 'falling',
  apologze: 'apologize',
  apologise: 'apologize',
  aplogize: 'apologize',
  cmfort: 'comfort',
  comfrt: 'comfort',
  stnd: 'stand',
  stnding: 'standing',
  bhind: 'behind',
  behnd: 'behind',
  prais: 'praise',
  praisng: 'praising',
  celbrate: 'celebrate',
  celebratng: 'celebrating',
  // Cast / Roles / Animals
  gurl: 'girl',
  gril: 'girl',
  gilr: 'girl',
  gils: 'girls',
  grls: 'girls',
  byo: 'boy',
  bys: 'boys',
  freind: 'friend',
  frend: 'friend',
  frends: 'friends',
  freinds: 'friends',
  docter: 'doctor',
  techer: 'teacher',
  teachr: 'teacher',
  polic: 'police',
  farmr: 'farmer',
  princes: 'princess',
  princcess: 'princess',
  suprehero: 'superhero',
  superher: 'superhero',
  grandma: 'grandma',
  grandpa: 'grandpa',
  grandfathr: 'grandfather',
  grandmothr: 'grandmother',
  shopkeepr: 'shopkeeper',
  businesman: 'businessman',
  studnt: 'student',
  vilager: 'villager',
  loin: 'lion',
  lionss: 'lions',
  tigr: 'tiger',
  elepant: 'elephant',
  elephnt: 'elephant',
  elefant: 'elephant',
  crocodle: 'crocodile',
  monky: 'monkey',
  mnkey: 'monkey',
  rabet: 'rabbit',
  rabit: 'rabbit',
  peacok: 'peacock',
  parot: 'parrot',
  hors: 'horse',
  mnster: 'monster',
  // Settings / Emotions / Common Dialogue
  togather: 'together',
  togeather: 'together',
  togther: 'together',
  villge: 'village',
  vilage: 'village',
  forst: 'forest',
  bech: 'beach',
  schol: 'school',
  schoool: 'school',
  ofice: 'office',
  hospitl: 'hospital',
  markett: 'market',
  animaton: 'animation',
  carton: 'cartoon',
  scne: 'scene',
  caracter: 'character',
  charcter: 'character',
  hapy: 'happy',
  happpy: 'happy',
  angri: 'angry',
  angy: 'angry',
  scard: 'scared',
  surprisd: 'surprised',
  exited: 'excited',
  plese: 'please',
  pleae: 'please',
  plz: 'please',
  helpp: 'help',
  thnk: 'thank',
  thnaks: 'thanks',
  thnx: 'thanks',
  sory: 'sorry',
  srry: 'sorry',
  welcom: 'welcome',
  mornng: 'morning',
  evning: 'evening',
  nigth: 'night',
  gud: 'good',
  goood: 'good',
  beutiful: 'beautiful',
  beautifull: 'beautiful',
  stroy: 'story',
  sotry: 'story',
  littel: 'little',
  litle: 'little',
  tehy: 'they',
  thier: 'their',
  becuase: 'because',
  becouse: 'because',
  realy: 'really',
  verry: 'very',
  somthing: 'something',
  somone: 'someone',
  everyon: 'everyone',
  arround: 'around',
  tomorow: 'tomorrow',
  yestarday: 'yesterday',
  helth: 'health',
  fammily: 'family',
  famly: 'family',
  wht: 'what',
  whre: 'where',
  whn: 'when',
  wih: 'with',
  wiht: 'with',
  frm: 'from',
  thn: 'then',
  mak: 'make',
  mke: 'make',
  gve: 'give',
  cming: 'coming',
  comming: 'coming',
  giong: 'going',
  doign: 'doing',
  lookng: 'looking',
  watcing: 'watching',
  listning: 'listening',
  tellng: 'telling',
  askng: 'asking',
};

export const BANGLA_TYPOS: Record<string, string> = {
  ভালবাসা: 'ভালোবাসা',
  ভালবাসে: 'ভালোবাসে',
  ভালবেসে: 'ভালোবেসে',
  ভাল: 'ভালো',
  চুম্মু: 'চুমু',
  জরিয়ে: 'জড়িয়ে',
  এসো: 'এসো',
  আক্রমন: 'আক্রমণ',
  দাড়াও: 'দাঁড়াও',
  দাঁড়াও: 'দাঁড়াও',
  বাড়ী: 'বাড়ি',
  গাড়ী: 'গাড়ি',
  সুন্দোর: 'সুন্দর',
  কথায়: 'কোথায়',
  কিভাবে: 'কীভাবে',
  সাতার: 'সাঁতার',
  জংগল: 'জঙ্গল',
  মানুস: 'মানুষ',
  বন্ধুত্ত: 'বন্ধুত্ব',
  সাহাযো: 'সাহায্য',
  স্কুলএ: 'স্কুলে',
  কোলাকুলী: 'কোলাকুলি',
};

const RAW_VOCAB = `
a about above across act acting action actor actors actually add after afternoon again against age ago agree air all almost alone along already also always am among an and angry animal animals animation another answer any anyone anything anywhere apart appear apple approach approached approaches approaching are area arm arms around arrive arrived as ask asked asking asks at attack attacked attacking attacks aunt autumn away
baby back background bad bag ball balloon balloons banana bananas band bang bark barking barks basket bath battle beach bear bears beat beating beautiful because become bed bedroom been before began begin beginning behind being believe bell bench beside best better between bicycle big bird birds birthday bit bite biting black blank bless blessing block blue boat body book books boss both bottle bottom bought box boy boys brave bread break breakfast breeze bright bring broken brother brought brown brush bubble bubbles build building buildings bus bush business businessman busy but butter buy buying buys by
cake call called calling calls calm came camera camp can candy cannot cap car care careful carefully carry cartoon cat catch cats cave celebrate celebration center chair chairs chalk chalkboard chance change chapter charge charging chase chased chases chasing chat chatting cheer cheering cheers chef cheese cherry chicken child children chocolate choice choose circle city clap clapped clapping claps class classroom clean clear clever climb climbing clock close closed closer closeup closeup cloth clothes cloud clouds clown clue clumsy coat coffee cold collect color colorful come comes coming company complete computer confetti control cook cooking cool corner could count country countryside couple cousin cow cows crack crash crazy cricket crocodile cry crying cuddle cuddles cuddling cup cute
dad daddy dance danced dances dancing danger dark darling dash daughter day days dead dear decide deep deer delicious desk detective did didn't die different dig dinner direct direction disappear discover discuss discussion dish dive do doctor doctors does doesn't dog dogs doing doll dollar done door down drag dramatic draw drawing dream dreams dress drink drinking drinks drive driving drop dropped drown drowning duck ducks duel during dust
each eagle ear early ears earth east easy eat eating eats edge effect effects eight either elder elephant elephants else embrace embraces embracing empty end ended ending energy engine enjoy enough enter enters environment escape even evening ever every everyone everything everywhere evil exam example excited excuse exercise eyes
face faces fact fall falling falls family famous fan far farm farmer fast fat father fault favor favorite fear feed feel feels fell female fence festival fever few field fight fighting fights fill film final finally find fine finger finish fire camp first fish fishes fit five fix flame flash flashlight flat flew flies float flood floor flower flowers fly flying fog follow followed following follows food fool foot football for force forest forever forget forgive forgot fork form forward found four fox free fresh friend friendly friends frightened frog from front frost fruit full fun funny furniture future
game games garden gate gather gave general gentle get gets getting ghost giant gift gifts giggle giggling girl girls give gives giving glad glass glasses glow go goes going gold goldfish gone good goodbye got grab grabbed grabs grace grade grain grand grandfather grandma grandmother grandpa grass grateful great green greet greeting greetings grey grin ground group grow growing grows guard guess guest guide guitar gun gym
had hair half hall hand hands hang happen happened happening happens happy hard hat hate have having he head headache health healthy hear heard heart hearts heat heavy hello help helped helping helps her here hero hers herself hi hide hiding high hill him himself hip his history hit hitting hold holding hole holiday home homework honey hop hope horizon horn horse horses hospital hot hour hours house housewife how however hug hugged hugging hugs human hungry hunt hunting hurry hurt husband hut
i ice idea ideas idle if ill imagine important impossible in include indeed indoor inside inspect inspecting instead into investigate investigating is island it its itself
jacket jam jar jaw jeans jeep jellyfish job join joined joke jokes jolly journey joy juice jump jumped jumping jumps jungle just
keep keeps kept key kick kicked kicking kid kids kill kind kindness king kiss kissed kisses kissing kitchen kitten kittens knee knew knife knock knocked know knows
lady lake lamb lamp land language lantern laptop large last late later laugh laughed laughing laughs laughter launch law lay lazy lead leaf learn learning leaves lecture led left leg legs lesson let let's letter letters library lie life lift light lightning like liked likes line lion lions lip lips listen listening little live lived lives living load local lock lonely long look looked looking looks lose lost lot loud loudly love loved lovely loves loving low luck lucky lunch
mad madam magic magical make makes making male mama man manage manager mango manner many map march market marry mask master match math may maybe me meal mean meaning means meant medicine meet meeting meets melt member men mention menu merchant mess message messy metal metro mic microphone mid middle midnight might mild milk mind mine minute minutes mirror miss missed missing mist mix mobile model modern mom moment moments money monkey monkeys monster monsoon month moon more morning most mother motor motorcycle mountain mouse mouth move moved moves moving much mud mug music must my myself
nail name named names namaste nap narrow nature near nearby nearly neat neck need needed needs neighbor neither nervous nest net never new news next nice night nine no nobody nod noise none noon normal north nose not note notebook notes nothing notice noticed noun now number nurse
oak obey object ocean odd of off offer office officer often oh oil ok okay old on once one onion only open opened opening opens opposite or orange order other others our ours out outside over overflow owl own owner
pack package paddle page paid pain paint painted pair palace pale pan panda pants papa paper parade parent parents park parrot parrots part party pass passed past path patient pattern pause pay peace peaceful peacock peacocks pen pencil people perfect perform perhaps period person pet phone photo pick picked picture picnic pie piece pig pigeon pile pillow pilot pin pink pipe pit pity place plan plane planet plant plants plate play played playing plays pleasant please pleased plus pocket poem point pointed pointing points poison police policeman polite pond pony pool poor pop popular porch pot potato pound pour pouring powder power practice praise pray praying prepare present pretty price pride prince princess prison problem promise protect proud prove public pull pulled pulling punch punches punching puddle pumpkin puppy pure purple purse pursue pursues push pushed pushing put putting puzzle
queen question quick quickly quiet quietly quite quiz
rabbit rabbits race rain rainbow raining rains rainy raised ran rang range rapid rare rat rather reach reached read reading ready real realize really reason recall receive recent recognize record recover red reduce refresh relaxing relief remain remember remind remove repair repeat reply report rescue rescued rescues rest restaurant result return reward ribbon rice rich ride rides riding right ring rings ringing rise rising river road roar roared roaring roars rock rocket roll rolled rolling roof room root rope rose round route row royal rub rude ruin rule run running runs rush rushed rushes rushing
sad sadly safe safety said sail sailor sake salad sale salt same sand sandwich sang sat save saved saves saving saw say saying says scared scarf scary scene scenery school science scissor score scratch scream screaming sea seal search seat second secret see seed seeing seek seem seems seen self sell seller sells send sent sentence separate serious serve service set settle seven several shade shadow shake shaking shall shame shape share sharing shark sharp she sheep sheet shelf shell shine shining ship shirt shiver shivering shivers shock shocked shoe shoes shook shoot shop shopkeeper shopping short shorts shot should shoulder shout shouted shouting show showed showing shows shut shy sick side sight sign signal silent silk silly silver similar simple since sing singing single sink sip sir sister sit sits sitting situation six size skate sketch ski skill skin skip skirt sky slap slapped slaps sleep sleeping sleeps sleepy slept slice slide slight slip slipped slips slow slowly small smart smell smile smiled smiles smiling smoke snack snake snakes snap sneeze sniff snow snowy so soap sob sobbing soccer social sock socks sofa soft softly soil sold soldier solid solve solved some somebody somehow someone something sometimes somewhere son song songs soon sore sorry sort sound soup sour south space speak speaking speaks special speech speed spell spend spent spider spill spin spirit splash splashed splashes splendid split spoil spoke spoon sport spot spray spread spring sprint square squeeze squirrel stadium staff stage stain stair stairs stand standing stands star stare staring start started starting starts state station stay stayed staying steady steal steam steel steep steer step stepped stepping steps stick sticky still stir stomach stone stood stool stop stopped stopping stops store storm storms story stove straight strange straw stream street strength stretch stretching strike strikes striking string strong struck struggle student students study studying stuff stumble stupid style subject submit succeed success sudden suddenly sugar suggest suit suitcase summer sun sunny sunset super superhero supper supply suppose sure surface surprise surprised surround suspect swallow swamp swan sway swear sweat sweep sweet sweetheart swell swept swim swimming swims swing swings sword symbol system
table tail take taken takes taking talk talked talking talks tall tame tank tap tape target task taste tastes tasty taught taxi tea teach teacher teaches teaching team tear tease teeth tell telling tells temple ten tend tender tennis tent term terrible test text thank thanks that that's the theater their theirs them themselves then there these they they're thick thief thin thing things think thinking thinks third thirsty thirteen thirty this those though thought thousand thread threat three threw throat through throw throwing thrown thumb thunder ticket tickle tie tiger tigers tight till time times timid tiny tip tiptoe tired title to toad toast today toe toes together told tomato tomorrow tone tongue tonight too took tool tooth top topic torch tore torn toss total touch touched toward towards tower town toy toys track tractor trade traffic trail train trainer trap travel tray treasure treat tree trees tremble trick tried tries trip tripped trips trophy trouble truck true truly trust truth try trying tub tube tune tunnel turkey turn turned turning turns turtle twelve twenty twice twin two type typical
ugly umbrella unable uncle under understand understood underwear undo uneven unhappy uniform union unique unit unite universe unknown unless unlike unlock until unusual up upon upper upset upstairs upward urban urge us use used useful useless user usual usually vacation vague vain valentine valley valuable value van vanish vapor various vase vast vegetable vegetables vehicle vendor venom venture verb very vessel vest veteran via vibrate victory video view village villager villains vine vinegar violent violet violin visible visit visited visiting visitor voice volcano volume volunteer vote voyage
wade wag wagging wagon wait waited waiting waits wake wakes waking walk walked walking walks wall wallet wander want wanted wants warm warmth warn warned warning was wash washed washing wasn't waste watch watched watches watching water waterfall wave waved waves waving way we weak wealth weapon wear wearing wears weather weave web wedding week weekend weeks weigh weight weird welcome well went were we're west wet whale what whatever what's wheat wheel wheels when whenever where wherever whether which while whip whisper whistle white who whoever whole whom whose why wicked wide widow width wife wild will willing win wind window windows winds windy wine wing wings wink winner winter wipe wiped wire wise wish wished wishes wit witch with within without witness woke wolf woman women won wonder wondered wondering wonders won't wood wooden woods wool word words work worked working works workout world worm worn worry worried worse worst worth would wouldn't wound wrap wrapped wreath wreck wrestle wrist write writes writing written wrong wrote
yak yard yarn yawn yeah year years yell yelled yelling yellow yes yesterday yet yield you young your yours yourself you're youth yummy zero zip zone zoo zoom
`;

const VOCAB_SET: ReadonlySet<string> = new Set(
  RAW_VOCAB.trim()
    .split(/\s+/)
    .map((w) => w.toLowerCase())
    .concat(Object.values(COMMON_TYPOS))
);

const ALL_DICTIONARY_WORDS: string[] = Array.from(VOCAB_SET);

function isLikelyValidEnglishWord(lower: string): boolean {
  if (lower.length <= 1) return true;
  if (VOCAB_SET.has(lower)) return true;

  // Allow common contractions cleanly
  const cleanApos = lower.replace(/['’]/g, '');
  if (VOCAB_SET.has(cleanApos)) return true;
  if (/^(.*?)(n't|'s|'re|'ve|'ll|'d|'m)$/.test(lower)) {
    const stem = lower.replace(/(n't|'s|'re|'ve|'ll|'d|'m)$/, '');
    if (VOCAB_SET.has(stem)) return true;
  }

  // Allow inflected forms (-s, -es, -ed, -ing, -ly, -er, -est) if not an explicit typo
  if (COMMON_TYPOS[lower]) return false;

  const suffixes = ['s', 'es', 'ies', 'ed', 'ied', 'ing', 'ly', 'er', 'est', 'ment', 'ness', 'ful'];
  for (const suf of suffixes) {
    if (lower.length > suf.length + 2 && lower.endsWith(suf)) {
      const base = lower.slice(0, -suf.length);
      if (VOCAB_SET.has(base) || VOCAB_SET.has(`${base}e`)) return true;
      if (suf === 'ies' || suf === 'ied') {
        if (VOCAB_SET.has(`${base}y`)) return true;
      }
      // Doubled consonant before -ing / -ed / -er (e.g., running, hugged, stopped)
      if (
        (suf === 'ing' || suf === 'ed' || suf === 'er') &&
        base.length >= 3 &&
        base[base.length - 1] === base[base.length - 2]
      ) {
        if (VOCAB_SET.has(base.slice(0, -1))) return true;
      }
    }
  }
  return false;
}

function editDistanceMax2(a: string, b: string): number {
  if (Math.abs(a.length - b.length) > 2) return 99;
  const la = a.length;
  const lb = b.length;
  const dp: number[] = Array.from({ length: lb + 1 }, (_, j) => j);
  for (let i = 1; i <= la; i++) {
    let prev = i - 1;
    dp[0] = i;
    let rowMin = i;
    for (let j = 1; j <= lb; j++) {
      const tmp = dp[j];
      if (a[i - 1] === b[j - 1]) {
        dp[j] = prev;
      } else {
        dp[j] = 1 + Math.min(prev, dp[j], dp[j - 1]);
      }
      prev = tmp;
      if (dp[j] < rowMin) rowMin = dp[j];
    }
    if (rowMin > 2) return 99;
  }
  return dp[lb];
}

function matchCasing(original: string, target: string): string {
  if (!original) return target;
  if (original === original.toUpperCase() && /[A-Z]/.test(original)) {
    return target.toUpperCase();
  }
  if (
    original[0] === original[0].toUpperCase() &&
    original[0] !== original[0].toLowerCase()
  ) {
    return target.charAt(0).toUpperCase() + target.slice(1);
  }
  return target;
}

function findSuggestionsForEnglish(rawWord: string): string[] {
  const low = rawWord.toLowerCase();
  const out: string[] = [];
  if (COMMON_TYPOS[low]) {
    out.push(matchCasing(rawWord, COMMON_TYPOS[low]));
  }

  const scored: Array<{ word: string; dist: number; lenDiff: number }> = [];
  for (const cand of ALL_DICTIONARY_WORDS) {
    if (Math.abs(cand.length - low.length) > 2) continue;
    const d = editDistanceMax2(low, cand);
    if (d <= 2 && cand !== low) {
      scored.push({
        word: cand,
        dist: d,
        lenDiff: Math.abs(cand.length - low.length),
      });
    }
  }
  scored.sort((a, b) => {
    if (a.dist !== b.dist) return a.dist - b.dist;
    // Prefer matching first letter
    const aSameFirst = a.word[0] === low[0] ? 0 : 1;
    const bSameFirst = b.word[0] === low[0] ? 0 : 1;
    if (aSameFirst !== bSameFirst) return aSameFirst - bSameFirst;
    return a.lenDiff - b.lenDiff;
  });

  for (const s of scored) {
    const formatted = matchCasing(rawWord, s.word);
    if (!out.includes(formatted)) {
      out.push(formatted);
    }
    if (out.length >= 3) break;
  }
  return out;
}

/**
 * Analyzes English + Bengali text in real time (< 1ms) for misspelled words
 * and provides exact character ranges plus clickable correction suggestions.
 */
export function analyzeSpelling(text: string): SpellCheckResult {
  if (!text || !text.trim()) {
    return { issues: [], correctedText: text || '', hasIssues: false };
  }

  const issues: SpellIssue[] = [];
  // Match Latin word tokens (with optional internal apostrophe) OR Bengali script runs
  const tokenRe = /[A-Za-z]+(?:['’][A-Za-z]+)?|[\u0980-\u09FF]+/g;
  let m: RegExpExecArray | null;

  while ((m = tokenRe.exec(text)) !== null) {
    const token = m[0];
    const start = m.index;
    const end = start + token.length;

    if (/[\u0980-\u09FF]/.test(token)) {
      const bnFix = BANGLA_TYPOS[token];
      if (bnFix && bnFix !== token) {
        issues.push({
          word: token,
          start,
          end,
          suggestions: [bnFix],
        });
      }
      continue;
    }

    const lower = token.toLowerCase();
    // Preserve intentional CamelCase/ALL-CAPS acronyms (e.g. HD, AI, JIT) if short
    if (token === token.toUpperCase() && token.length <= 4) continue;
    // Skip capitalized proper names mid-sentence if unknown (unless explicit typo!)
    const isStartOfText = start === 0 || /[.!?\n]\s*$/.test(text.slice(0, start));
    const isCapitalized =
      token[0] === token[0].toUpperCase() &&
      token[0] !== token[0].toLowerCase();

    if (COMMON_TYPOS[lower]) {
      issues.push({
        word: token,
        start,
        end,
        suggestions: findSuggestionsForEnglish(token),
      });
      continue;
    }

    if (isCapitalized && !isStartOfText) {
      continue;
    }

    if (!isLikelyValidEnglishWord(lower)) {
      const suggestions = findSuggestionsForEnglish(token);
      if (suggestions.length > 0) {
        issues.push({
          word: token,
          start,
          end,
          suggestions,
        });
      }
    }
  }

  if (issues.length === 0) {
    return { issues: [], correctedText: text, hasIssues: false };
  }

  let correctedText = '';
  let cursor = 0;
  for (const iss of issues) {
    correctedText += text.slice(cursor, iss.start);
    correctedText += iss.suggestions[0] || iss.word;
    cursor = iss.end;
  }
  correctedText += text.slice(cursor);

  return {
    issues,
    correctedText,
    hasIssues: correctedText !== text,
  };
}

/**
 * Normalizes misspelled prompt tokens deterministically BEFORE AI Director parses
 * actions, roles, or romance/combat intent (e.g. "kissng each ather" -> "kissing each other").
 */
export function fuzzyNormalizePromptForCompiler(prompt: string): string {
  if (!prompt) return '';
  const { issues, correctedText } = analyzeSpelling(prompt);
  if (issues.length === 0) return prompt;
  return correctedText;
}
