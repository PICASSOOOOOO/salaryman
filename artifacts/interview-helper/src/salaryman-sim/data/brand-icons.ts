/**
 * A neon sign for every sim brand (user, Dec 18: "make logos for each brand in the sim except user brands").
 * Each sign is a picture of the trade bent in glass tube, drawn as SVG paths on a 100 x 100 square: `main` in the
 * brand's own color, `accent` in a second neon. Players' suites keep their uploads or get a picture from PLAYER_ICONS.
 * Content only: the renderer (`paintStoreLogo`) lights these.
 */
export type BrandIcon = { main: string[]; accent?: string[]; accentColor: string };

const c = (x: number, y: number, r: number) => `M${x - r} ${y}a${r} ${r} 0 1 0 ${r * 2} 0a${r} ${r} 0 1 0 ${-r * 2} 0`;

export const BRAND_ICONS: Record<string, BrandIcon> = {
  // real estate: a tower with lit windows
  "SHADOW SPACE": { main: ["M30 88V28L50 14L70 28V88", "M22 88H78"], accent: ["M42 40H46M54 40H58M42 54H46M54 54H58M42 68H46M54 68H58"], accentColor: "#ff2bd6" },
  // the bank: columns under a pediment, a coin
  "BANCO OMBRA": { main: ["M18 38L50 18L82 38Z", "M26 44V76M42 44V76M58 44V76M74 44V76", "M18 84H82"], accent: [c(50, 30, 5)], accentColor: "#22e6ff" },
  // one long table, a fork and a knife
  "COMMON TABLE 67": { main: ["M36 18V44Q36 52 42 52V86", "M30 18V40M42 18V40", "M64 18Q72 30 70 50H64V86"], accent: ["M18 92H82"], accentColor: "#ffb02e" },
  // electronics: a lightning bolt in a plug ring
  "VOLTAGE ALLEY": { main: ["M56 14L32 54H50L44 86L70 44H52Z"], accent: [c(50, 50, 40)], accentColor: "#ff2bd6" },
  // furniture: a lounge chair
  "HAUS NOIR": { main: ["M28 30V62H76", "M28 62L24 84M72 62L76 84", "M40 50H70Q76 50 76 56V62"], accent: ["M18 88H86"], accentColor: "#ff2bd6" },
  // the clinic: a cross in a heartbeat
  "LUMEN CARE CLINIC": { main: ["M42 22H58V42H78V58H58V78H42V58H22V42H42Z"], accent: ["M10 90H34L40 80L46 96L52 86H90"], accentColor: "#ff3b3b" },
  // the pharmacy: a capsule and a crescent moon (open nights)
  "THIRD SHIFT PHARMACY": { main: ["M26 66L58 34A12 12 0 0 1 76 52L44 84A12 12 0 0 1 26 66Z", "M42 50L60 68"], accent: ["M30 16A14 14 0 1 0 44 36A11 11 0 1 1 30 16Z"], accentColor: "#ffb02e" },
  // fish: a fish over waves
  "TIDEWATER 9": { main: ["M20 44Q46 18 70 44Q46 70 20 44Z", "M70 44L86 30V58Z"], accent: ["M14 78Q24 70 34 78T54 78T74 78T94 78", c(32, 40, 2)], accentColor: "#ff2bd6" },
  // terminal repair: a screen with a prompt, a wrench
  "FIX & FLUX": { main: ["M16 22H72V62H16Z", "M36 62V72H52V62", "M28 80H60"], accent: ["M26 34L34 42L26 50M38 50H50", "M70 70L86 86M80 62A8 8 0 1 0 90 74"], accentColor: "#39ff8a" },
  // phones: a handset with signal bars
  "SIGNAL & SONS": { main: ["M22 30Q20 20 30 18L38 30L32 38Q38 52 52 60L60 54L72 62Q70 72 60 72Q30 66 22 30Z"], accent: ["M64 38V30M74 38V22M84 38V14"], accentColor: "#ff2bd6" },
  // liquor and tobacco: a bottle and a cigarette with smoke
  "SMOKE & AMBER": { main: ["M36 14H46V26Q54 32 54 44V86H28V44Q28 32 36 26Z", "M32 58H50"], accent: ["M62 84H90", "M68 76Q62 66 70 58T70 40"], accentColor: "#ff2bd6" },
  // tools: crossed wrench and hammer
  "IRONCLAD TOOLWORKS": { main: ["M28 78L66 40M60 26A12 12 0 1 0 80 46L74 40L66 40V32Z"], accent: ["M72 78L36 42M28 30L44 46M22 36L38 20L50 32"], accentColor: "#ffb02e" },
  // gold and watches: a cut diamond
  "AURUM EXCHANGE": { main: ["M18 38L32 20H68L82 38L50 84Z", "M18 38H82", "M40 20L34 38L50 84L66 38L60 20"], accent: ["M82 14V22M78 18H86"], accentColor: "#22e6ff" },
  // the corner store: an 11 on a clock face
  "ELEVEN AFTER ELEVEN": { main: [c(50, 50, 38)], accent: ["M38 34V66M58 34V66M34 38L38 34M54 38L58 34"], accentColor: "#ff2bd6" },
  // tea: a cup with a steeping leaf
  "STEEP": { main: ["M22 46H70V56Q70 80 46 80Q22 80 22 56Z", "M70 50Q84 50 82 62Q80 70 68 68", "M18 88H74"], accent: ["M46 40Q34 28 46 14Q58 28 46 40Z"], accentColor: "#39ff8a" },
  // formal clothing: a jacket's lapels and a tie
  "SAVILE 69": { main: ["M30 16L50 40L70 16", "M30 16L18 30V88H82V30L70 16", "M50 40V88"], accent: ["M46 40L50 46L54 40L52 70L50 74L48 70Z"], accentColor: "#ff2bd6" },
  // shoes: a dress shoe
  "LAST & LEATHER": { main: ["M16 70V48Q26 44 32 52Q48 60 78 62Q88 64 88 72V76H16Z"], accent: ["M38 56L46 50M46 58L54 52"], accentColor: "#22e6ff" },
  // music: two eighth notes
  "TONE ROW": { main: ["M36 72V26L74 18V64", "M36 34L74 26"], accent: [c(28, 72, 8), c(66, 64, 8)], accentColor: "#22e6ff" },
  // mirrors: an oval mirror with a glint
  "SILVERBACK MIRRORS": { main: ["M50 12Q76 12 76 48Q76 84 50 84Q24 84 24 48Q24 12 50 12Z", "M42 84L38 94H62L58 84"], accent: ["M38 36L46 28M40 48L54 34"], accentColor: "#22e6ff" },
  // lighting: a bulb throwing rays
  "HALO LIGHTING": { main: ["M40 66Q28 56 28 40A22 22 0 0 1 72 40Q72 56 60 66V76H40Z", "M42 84H58"], accent: ["M50 8V2M20 18L14 12M80 18L86 12M10 42H4M90 42H96"], accentColor: "#ff2bd6" },
  // the cafe: an owl's eyes over a cup
  "NIGHT OWL CAFE": { main: [c(36, 34, 12), c(64, 34, 12), "M28 20L22 12M72 20L78 12", "M46 46L50 52L54 46"], accent: ["M26 62H74V70Q74 88 50 88Q26 88 26 70Z"], accentColor: "#ffb02e" },
  // antiques: an old key
  "RELIC & RUST": { main: [c(28, 50, 14), "M42 50H86", "M70 50V62M80 50V60"], accent: [c(28, 50, 5)], accentColor: "#22e6ff" },
  // records: a spinning vinyl with its label
  "33 RPM": { main: [c(50, 50, 38), c(50, 50, 26)], accent: [c(50, 50, 9)], accentColor: "#22e6ff" },
  // books: an open book with a folded corner
  "DOG-EAR BOOKS": { main: ["M50 28Q34 18 14 22V78Q34 74 50 84Q66 74 86 78V22Q66 18 50 28Z", "M50 28V84"], accent: ["M76 22V34H86"], accentColor: "#ff2bd6" },
  // lockers: a padlock
  "LOCKBOX": { main: ["M24 46H76V86H24Z", "M34 46V32A16 16 0 0 1 66 32V46"], accent: [c(50, 62, 5), "M50 67V76"], accentColor: "#ffb02e" },
  // noodles: a bowl with chopsticks and steam
  "NEON NOODLE": { main: ["M14 50H86Q86 82 50 82Q14 82 14 50Z", "M60 12L40 50M74 16L50 50"], accent: ["M28 40Q22 32 28 24M40 40Q34 32 40 24"], accentColor: "#22e6ff" },
  // TV: a CRT with rabbit ears
  "STATIC TV": { main: ["M16 34H84V82H16Z", "M50 34L32 14M50 34L68 14"], accent: ["M26 46H66V72H26Z", "M74 50V54M74 62V66"], accentColor: "#ff2bd6" },
  // mattresses: a moon and Z's
  "DEEP SLEEP": { main: ["M44 18A32 32 0 1 0 82 62A26 26 0 1 1 44 18Z"], accent: ["M60 16H74L60 30H74", "M76 36H86L76 46H86"], accentColor: "#ffb02e" },
  // the hostel: a bunk bed
  "BUNK 69": { main: ["M20 14V88M80 14V88", "M20 40H80M20 70H80", "M20 32H80M20 62H80"], accent: ["M26 26H40M26 56H40"], accentColor: "#22e6ff" },
  // the salon: a hair dryer's blast and a sparkle
  "GLOSS": { main: [c(40, 40, 22), "M48 58L56 86H44", "M62 36H86M62 44H82"], accent: ["M80 12L82 20L90 22L82 24L80 32L78 24L70 22L78 20Z"], accentColor: "#22e6ff" },
  // the barber: a barber's pole
  "STRAIGHT RAZOR": { main: ["M36 18H64V82H36Z", "M30 12H70M30 88H70"], accent: ["M36 30L64 20M36 48L64 38M36 66L64 56M36 82L64 72"], accentColor: "#22e6ff" },
  // the radio: a tower sending waves
  "SHADOW TOWER RADIO": { main: ["M50 40L36 88M50 40L64 88M40 72H60"], accent: [c(50, 34, 5), "M36 22A20 20 0 0 0 36 46M64 22A20 20 0 0 1 64 46M26 14A32 32 0 0 0 26 54M74 14A32 32 0 0 1 74 54"], accentColor: "#22e6ff" },
  // the studio: a microphone and an ON AIR light
  "RED LIGHT STUDIO": { main: ["M40 18H60V50A10 10 0 0 1 40 50Z", "M30 46Q30 66 50 66Q70 66 70 46", "M50 66V82M36 84H64"], accent: [c(82, 18, 6)], accentColor: "#ffb02e" },
  // the school: a mortarboard
  "NIGHT SCHOOL": { main: ["M10 40L50 22L90 40L50 58Z", "M26 48V68Q50 82 74 68V48"], accent: ["M90 40V62", c(90, 66, 3)], accentColor: "#22e6ff" },
  // art supplies: a brush over a paint stroke
  "PIGMENT": { main: ["M74 14L44 52", "M44 52Q30 52 30 66Q30 74 22 78Q46 82 50 64Z"], accent: ["M14 90Q40 80 60 88T92 84"], accentColor: "#22e6ff" },
  // the meeting room: a round table and its chairs
  "THE ROUND TABLE": { main: [c(50, 50, 22)], accent: [c(50, 16, 6), c(50, 84, 6), c(16, 50, 6), c(84, 50, 6)], accentColor: "#ff2bd6" },
  // the public workspace: a laptop with a coffee
  "HOT DESK": { main: ["M24 26H70V58H24Z", "M14 66H80L74 74H20Z"], accent: ["M80 44H92V56Q92 62 86 62Q80 62 80 56Z", "M84 38Q82 32 86 28"], accentColor: "#22e6ff" },
  // the study hall: an hourglass and a hush
  "QUIET HOURS": { main: ["M28 14H72M28 86H72", "M32 14Q32 40 50 50Q32 60 32 86M68 14Q68 40 50 50Q68 60 68 86"], accent: ["M42 78Q50 70 58 78"], accentColor: "#ffb02e" },
  // flowers: a bloom on a stem
  "WILD BLOOM": { main: ["M50 50V90", "M50 72Q66 66 70 56Q56 56 50 66"], accent: [c(50, 30, 6), c(50, 14, 9), c(66, 30, 9), c(50, 46, 9), c(34, 30, 9)], accentColor: "#ff2bd6" },
};

/**
 * Pictures for players' own businesses (user, Dec 18: "do not use initials"). A suite with no uploaded logo gets one of
 * these neon pictures: matched to a word in the business name where one fits, otherwise picked from the name.
 */
export const PLAYER_ICONS: { words: RegExp; icon: Omit<BrandIcon, "accentColor"> }[] = [
  { words: /\bAI\b|TECH|SOFT|DATA|CODE|LABS?|DIGITAL|CYBER|COMPUT/i, icon: { main: ["M28 28H72V72H28Z", "M28 40H16M28 60H16M72 40H84M72 60H84M40 28V16M60 28V16M40 72V84M60 72V84"], accent: ["M40 40H60V60H40Z"] } },
  { words: /HEALTH|MED|CARE|CLINIC|PHARM|DENT|WELL/i, icon: { main: ["M50 84Q14 60 14 36A18 18 0 0 1 50 26A18 18 0 0 1 86 36Q86 60 50 84Z"], accent: ["M30 48H42L46 38L54 60L58 48H70"] } },
  { words: /MUSIC|SOUND|AUDIO|RECORD|BEAT|SONG/i, icon: { main: ["M36 72V26L74 18V64", "M36 34L74 26"], accent: [c(28, 72, 8), c(66, 64, 8)] } },
  { words: /ART|DESIGN|STUDIO|CREATIVE|PICASSO|PAINT|PHOTO/i, icon: { main: ["M50 14Q86 14 86 46Q86 64 70 64H60Q52 64 54 74Q56 86 46 86Q14 84 14 50Q14 14 50 14Z"], accent: [c(34, 40, 5), c(50, 28, 5), c(68, 38, 5)] } },
  { words: /BANK|CAPITAL|FINANC|INVEST|FUND|TRADE|COIN|MONEY/i, icon: { main: [c(50, 50, 36)], accent: ["M58 34Q50 28 42 32Q34 38 44 46L56 52Q66 58 58 66Q50 70 40 64M50 22V78"] } },
  { words: /FOOD|CAFE|COFFEE|KITCHEN|BAKE|EAT|GRILL|BAR\b/i, icon: { main: ["M22 46H70V56Q70 80 46 80Q22 80 22 56Z", "M70 50Q84 50 82 62Q80 70 68 68"], accent: ["M36 40Q30 30 36 22M50 40Q44 30 50 22"] } },
  { words: /HOME|REAL|ESTATE|PROPERT|BUILD|CONSTRUCT|HOUSE/i, icon: { main: ["M16 48L50 18L84 48", "M26 40V84H74V40"], accent: ["M44 84V62H56V84"] } },
  { words: /CLUB|SOCIAL|COMMUNITY|TEAM|GROUP|PEOPLE/i, icon: { main: [c(34, 34, 10), c(66, 34, 10), "M16 78Q16 54 34 54Q52 54 52 78M48 78Q48 54 66 54Q84 54 84 78"], accent: ["M10 86H90"] } },
  { words: /SHIP|LOGIST|TRANSPORT|AUTO|CAR|MOTOR|TRAVEL/i, icon: { main: ["M14 64V40H58V64M58 48H76L86 58V64", "M14 64H86"], accent: [c(30, 68, 7), c(72, 68, 7)] } },
  { words: /LAW|LEGAL|CONSULT|ADVIS|AGENCY|GROUP|CORP|LLC|INC/i, icon: { main: ["M20 34H80V80H20Z", "M38 34V24H62V34"], accent: ["M20 52H80M46 52V60H54V52"] } },
];
/** Generic pictures for names no word matches: a star, a globe, a lightning bolt, a rising chart, a key, a crown. */
export const FALLBACK_ICONS: Omit<BrandIcon, "accentColor">[] = [
  { main: ["M50 12L60 38H88L66 56L74 84L50 68L26 84L34 56L12 38H40Z"] },
  { main: [c(50, 50, 36), "M14 50H86M50 14Q30 50 50 86M50 14Q70 50 50 86"], accent: ["M22 32H78M22 68H78"] },
  { main: ["M56 14L32 54H50L44 86L70 44H52Z"], accent: [c(50, 50, 40)] },
  { main: ["M16 84H86", "M16 16V84"], accent: ["M24 70L42 52L56 62L82 30M70 30H82V42"] },
  { main: [c(30, 50, 14), "M44 50H86M72 50V62M82 50V60"], accent: [c(30, 50, 5)] },
  { main: ["M18 72L14 30L34 46L50 20L66 46L86 30L82 72Z", "M18 82H82"], accent: [c(50, 34, 4)] },
];
