/**
 * Shop brands (user, Dec 16): every business in the tower has its own brand name and logo, for character.
 * The business keeps its trade name in the data (what it is: "Tea", "Barber"); players see the brand.
 * Logos are small geometric marks drawn in code: a shape, two colors and a glyph.
 */
export type LogoShape = "circle" | "diamond" | "hex" | "square" | "triangle" | "ring";
export type Brand = { name: string; tagline: string; logo: { shape: LogoShape; fg: string; bg: string; glyph: string } };

const b = (name: string, tagline: string, shape: LogoShape, fg: string, bg: string, glyph: string): Brand => ({ name, tagline, logo: { shape, fg, bg, glyph } });

/** Keyed by the business's trade name. */
export const BRANDS: Record<string, Brand> = {
  "Shadow Space": b("SHADOW SPACE", "Room to grow, floor by floor.", "square", "#ffb347", "#0b0b10", "S"),
  "Banco Ombra": b("BANCO OMBRA", "Your credit is our favorite hobby.", "hex", "#ffd27a", "#14110a", "Ω"),
  "Common Table 67": b("COMMON TABLE 67", "One long table. Everyone eats.", "ring", "#ff7a59", "#140b08", "67"),
  "Electronics": b("VOLTAGE ALLEY", "If it hums, it's here.", "triangle", "#3ec8ff", "#06101a", "V"),
  "Furniture": b("HAUS NOIR", "Sit like you mean it.", "square", "#e6e0d0", "#101010", "H"),
  "Lumen Care Clinic": b("LUMEN CARE CLINIC", "We catch you when you fall.", "circle", "#7dffb0", "#06140c", "+"),
  "Third Shift Pharmacy": b("THIRD SHIFT PHARMACY", "Open when you are.", "hex", "#7dffb0", "#08120d", "3"),
  "Fish": b("TIDEWATER 9", "Caught at dawn, sold by noon.", "circle", "#5fd4ff", "#061218", "~"),
  "Terminal Repair": b("FIX & FLUX", "If it hums, we can fix it.", "diamond", "#3ec8ff", "#071018", "F"),
  "Phone": b("SIGNAL & SONS", "Every line, every bar.", "ring", "#3ec8ff", "#071018", "))"),
  "Liquor/Alcohol and Cigarettes": b("SMOKE & AMBER", "Last call is a state of mind.", "circle", "#ffb347", "#140c04", "&"),
  "Tools": b("IRONCLAD TOOLWORKS", "Built to outlast you.", "hex", "#c8ccd2", "#101214", "T"),
  "Jewelry/Watches and Gold Exchange": b("AURUM EXCHANGE", "Gold speaks every language.", "diamond", "#ffd27a", "#140f04", "Au"),
  "Corner Store": b("ELEVEN AFTER ELEVEN", "Open when you need it.", "square", "#ffd34f", "#1a1300", "11"),
  "Tea": b("STEEP", "Slow down. Steep.", "circle", "#9ee37d", "#0b1406", "茶"),
  "Formal Clothing": b("SAVILE 69", "Cut for the climb.", "square", "#e6e0d0", "#121018", "69"),
  "Shoes": b("LAST & LEATHER", "Walk like you own the floor.", "triangle", "#c98a52", "#140c06", "L"),
  "Music": b("TONE ROW", "Twelve notes, no rules.", "ring", "#ff3df2", "#140614", "♪"),
  "Mirror": b("SILVERBACK MIRRORS", "Look again.", "diamond", "#dfe6ee", "#0e1014", "◊"),
  "Lighting": b("HALO LIGHTING", "Never in the dark.", "ring", "#fff0a0", "#14120a", "☼"),
  "Cafe": b("NIGHT OWL CAFE", "Coffee for the late shift.", "circle", "#c98a52", "#120c06", "◉"),
  "Antique": b("RELIC & RUST", "Older than the tower.", "hex", "#c98a52", "#120d08", "R"),
  "Record": b("33 RPM", "Spin it slow.", "ring", "#ff3df2", "#0d0610", "33"),
  "Book": b("DOG-EAR BOOKS", "Read it twice.", "square", "#ffd27a", "#120f08", "B"),
  "Public Lockers": b("LOCKBOX", "What's yours stays yours.", "square", "#3ec8ff", "#06101a", "▣"),
  "Restaurant": b("NEON NOODLE", "Slurp responsibly.", "circle", "#ff3df2", "#140614", "麺"),
  "TV": b("STATIC TV", "Something's always on.", "square", "#9adfff", "#06101a", "▤"),
  "Mattress": b("DEEP SLEEP", "Eight hours, guaranteed.", "ring", "#9aa8ff", "#080a18", "Z"),
  "Hostel": b("BUNK 69", "A bed, a lock, a fresh start.", "square", "#ffb347", "#120c04", "B"),
  "Salon": b("GLOSS", "Shine is a choice.", "diamond", "#ff9ae0", "#140812", "G"),
  "Barber": b("STRAIGHT RAZOR", "Clean lines only.", "triangle", "#ff5f5f", "#140606", "/"),
  "Radio": b("SHADOW TOWER RADIO", "The station hears you.", "ring", "#ff3df2", "#0d0610", "◎"),
  "Music Studio": b("RED LIGHT STUDIO", "Recording. Keep quiet.", "circle", "#ff3b3b", "#140606", "●"),
  "School": b("NIGHT SCHOOL", "Learn after hours.", "triangle", "#ffd27a", "#120f06", "N"),
  "Law Office": b("LAWYERUP", "Say nothing. Call us.", "hex", "#e9dcc0", "#101a2e", "L"),
  Vehicles: b("ORIGINAL PAINT", "Classic scooters. Factory colors.", "circle", "#7ad6c0", "#0a1412", "O"),
  Industrial: b("MILLWRIGHT & CO.", "Machines for people who make things.", "hex", "#ff9a1f", "#120a02", "M"),
  Rug: b("WEFT & WARP", "Hand-knotted rugs for every floor.", "hex", "#c8323a", "#1a0a06", "W"),
  "Art Supply": b("PIGMENT", "Logos, signs and paint for the tower.", "hex", "#ff7a59", "#140a06", "P"),
  "Meeting Room": b("THE ROUND TABLE", "Every seat is the head.", "ring", "#e6e0d0", "#101010", "○"),
  "Public Workspace": b("HOT DESK", "Plug in, clock in.", "square", "#ffb347", "#120c04", "H"),
  "Study Hall": b("QUIET HOURS", "Shh.", "circle", "#9aa8ff", "#080a18", "Q"),
  "Flower Shop": b("WILD BLOOM", "Grown on the roof.", "hex", "#9ee37d", "#081406", "✿"),
};

/** The brand a player sees for a business (falls back to the trade name in capitals). */
export const brandOf = (tradeName: string): Brand => BRANDS[tradeName] ?? b(tradeName.toUpperCase(), "", "square", "#ffb347", "#0b0b10", tradeName.charAt(0).toUpperCase());
