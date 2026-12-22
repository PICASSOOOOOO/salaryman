/**
 * A neon sign for every sim brand (user, Dec 18: "make logos for each brand in the sim except user brands").
 * Each sign is a picture of the trade bent in glass tube, drawn as SVG paths on a 100 x 100 square: `main` in the
 * brand's own color, `accent` in a second neon. Players' suites never get a generated sign: they carry their own uploaded logo.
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
  // the vehicle store: a classic step-through scooter, round headlight, two small wheels
  "ORIGINAL PAINT": { main: ["M24 66C24 50 36 44 50 46H62L70 30H78", "M62 46C70 46 76 54 76 66H24"], accent: ["M30 70A6 6 0 1 0 30.1 70Z", "M70 70A6 6 0 1 0 70.1 70Z", "M78 26A4 4 0 1 0 78.1 26Z"], accentColor: "#ffd86b" },
  // the rug store: a rug with its fringe and a medallion
  // the law office: a balance scale
  "LAWYERUP": { main: ["M50 16V82M32 84H68M20 28H80"], accent: ["M20 28L10 56H30ZM80 28L70 56H90Z"], accentColor: "#ffb02e" },
  "MILLWRIGHT & CO.": { main: ["M50 22L57 30L67 27L68 37L78 41L73 50L78 59L68 63L67 73L57 70L50 78L43 70L33 73L32 63L22 59L27 50L22 41L32 37L33 27L43 30Z"], accent: ["M50 40A10 10 0 1 1 49.9 40Z"], accentColor: "#e8e4d8" },
  "WEFT & WARP": { main: ["M22 24H78V76H22Z", "M30 32H70V68H30Z"], accent: ["M50 38L62 50L50 62L38 50Z", "M22 18V24M32 18V24M42 18V24M52 18V24M62 18V24M72 18V24M22 76V82M32 76V82M42 76V82M52 76V82M62 76V82M72 76V82"], accentColor: "#ffb02e" },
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

