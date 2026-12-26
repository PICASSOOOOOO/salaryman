import { RIDE_LINE_ITEMS } from "./releases";
/**
 * What every shop in Shadow Tower says and sells (user, Dec 16: each shop is its own place, and the shelves are full).
 * Keyed by trade name (the business name in data/shadow-tower.ts). The brand (data/brands.ts) is what the sign says.
 *
 * An item's `use`:
 *  - "regen:<KEY>"  regenerates heart points over time (data/effects.ts CONSUMABLE_REGEN)
 *  - "rush:<min>"   a speed perk: you walk and jog faster for that many minutes (soda, coffee, beer)
 *  - "xp:<n>"       experience on use (books, lessons)
 *  - "focus:<min>"  the FOCUS buff (data/medicine.ts)
 *  - "carry"        kept: tools, gifts, goods (some open doors: LOCKPICK, CROWBAR)
 * A `service` is done on the spot when bought (a haircut, a night's bed, a desk hour).
 * Prices are ƒ, paid from cash.
 */
import { ALBUMS, CD_PRICE, TAPE_PRICE, cdName, tapeName } from "./stations";
export type TradeItem = { name: string; price: number; note: string; use?: string; service?: boolean };
/** What the counter opens: a stock list (default), or one of the tower's own panels. */
export type TradeOpens = "stock" | "atm" | "realestate" | "medicine" | "bank" | "court";
export type Trade = { hello: string[]; ask: string; opens?: TradeOpens; stock: TradeItem[] };

const food = (name: string, price: number, key: string, note: string): TradeItem => ({ name, price, note, use: `regen:${key}` });
const keep = (name: string, price: number, note: string): TradeItem => ({ name, price, note, use: "carry" });
/** Shipped to the CITY WAREHOUSE on B1, placed from BUILD in your own suite. */
const ship = (name: string, price: number, piece: string): TradeItem => ({ name, price, note: "SHIPS TO THE CITY WAREHOUSE · B1", use: `ship:${piece}` });
const svc = (name: string, price: number, note: string, use?: string): TradeItem => ({ name, price, note, service: true, use });

export const TRADES: Record<string, Trade> = {
  "Shadow Space": { hello: ["Every square meter in this tower passes through this desk.", "Looking to rent, buy, or just dreaming?"], ask: "Got any listings?", opens: "realestate", stock: [] },
  "Banco Ombra": { hello: ["Banco Ombra. Pablo Corp's bank, and so yours.", "Deposits, withdrawals, debts. We keep it all."], ask: "Can I see a teller?", opens: "bank", stock: [] },
  Electronics: { hello: ["If it plugs in, we stock it.", "New stock off the dock this morning."], ask: "What's new?", stock: [keep("EARBUDS", 60, "BLOCK THE MURMUR"), keep("POWER BANK", 45, "KEEPS A PHONE ALIVE"), keep("FLASHLIGHT", 25, "FOR BLACKOUTS"), keep("USB KEY", 15, "CARRY FILES"), ship("RADIO", 150, "radio"), keep("POCKET RADIO", 90, "STATIONS ANYWHERE · TINNY"), keep("BOOMBOX", 380, "STATIONS AND TAPES · CARRIES"), keep("CD PLAYER", 260, "CDS ON EARBUDS · CLEAN SOUND"), ship("STEREO SYSTEM", 2400, "stereo"), ship("ARCADE CABINET", 1800, "arcade"), ship("COPY MACHINE", 3200, "copier"), ship("TERMINAL STATION", 95000, "console"), ship("FAX MACHINE", 900, "fax"), ship("BEIGE 80 TERMINAL", 6500, "terminal"), ship("AMBERLINE 2 TERMINAL", 18000, "termamber"), ship("KESTREL 9 TERMINAL", 42000, "termcyan"), ship("ATOMIC ANNIVERSARY TERMINAL", 60000, "termatomic"), ship("CRT TV", 600, "tv"), ship("VEND KING", 8000, "vending"), ship("CASH MACHINE", 25000, "atm")] },
  "Corner Store": { hello: ["Corner Store. Open all hours, for the families upstairs.", "Milk, bread, water, the things you run out of at midnight.", "Got something to sell? The secondhand board is ours. Anything, any price."], ask: "What have you got?", stock: [svc("SECONDHAND BOARD", 0, "BUY AND SELL WITH PLAYERS · WE TAKE 5% OF EVERY SALE", "market"), food("CLEARLINE WATER", 20, "PURIFIED", "PURIFIED · +14 PTS/S · 30S"), food("SPRING WATER", 35, "SPRING", "SPRING · +16 PTS/S · 35S"), food("TAP WATER (UNFILTERED)", 5, "DIRTY", "DIRTY · +8 PTS/S · 20S · MAY MAKE YOU SICK"), food("KRAKK RICE CRACKERS", 30, "SNACK", "+10 PTS/S · 45S"), food("VOLT COLA", 30, "SODA", "+8 PTS/S · 20S · FASTER"), food("SUNPRESS MANGO JUICE", 40, "JUICE", "+14 PTS/S · 35S"), food("MIDNIGHT RAMEN CUP", 40, "MEAL", "+20 PTS/S · 60S"), food("KICKSTART CAN COFFEE", 40, "COFFEE", "+6 PTS/S · 30S · FASTER")] },
  "Common Table 67": { hello: ["Sit anywhere. The soup is hot.", "Long table, short menu, honest food."], ask: "What's cooking?", stock: [food("67 BONE BROTH", 90, "SOUP", "+15 PTS/S · 40S"), food("67 PORK RICE BOWL", 120, "MEAL", "+20 PTS/S · 60S"), food("VOLT COLA", 30, "SODA", "+8 PTS/S · 20S · FASTER"), food("SUNPRESS MANGO JUICE", 40, "JUICE", "+14 PTS/S · 35S"), food("CLEARLINE WATER", 20, "PURIFIED", "PURIFIED · +14 PTS/S · 30S")] },
  Furniture: { hello: ["An office is only as good as its chair.", "Desks, sofas, coolers. Delivered to your suite."], ask: "Can I see the floor models?", stock: [ship("BAR COUNTER", 1400, "bar"), ship("BAR STOOL", 180, "stool"), ship("POOL TABLE", 2600, "pooltable"), ship("CHESS TABLE", 900, "chess"), ship("DESK", 900, "desk"), ship("OFFICE CHAIR", 400, "chair"), ship("SOFA", 1200, "sofa"), ship("COFFEE TABLE", 300, "table"), ship("FLOOR LAMP", 220, "lamp"), ship("WATER COOLER", 3000, "cooler"), ship("PLANT", 25, "plant"), ship("CLOSET", 800, "closet"), ship("LOCKERS", 1500, "locker")] },
  "Lumen Care Clinic": { hello: ["Lumen Care. Sit, breathe. A doctor will see you.", "You look pale. Let's get you on a drip."], ask: "Is a doctor around?", opens: "medicine", stock: [] },
  "Third Shift Pharmacy": { hello: ["Third Shift. We never close.", "Prescription or over the counter?"], ask: "What do you have?", opens: "medicine", stock: [] },
  Fish: { hello: ["Caught last night, iced this morning.", "Smell that? That's fresh."], ask: "What's fresh?", stock: [food("TIDEWATER GRILLED MACKEREL", 140, "MEAL", "+20 PTS/S · 60S"), food("TIDEWATER FISH BALLS", 60, "SNACK", "+10 PTS/S · 45S")] },
  "Terminal Repair": { hello: ["Broken terminal? Broken anything? Bring it here.", "We fix what Pablo Corp breaks."], ask: "What can you fix?", stock: [keep("LOCKPICK", 120, "OPENS STAFF DOORS · NEEDS TECH"), keep("SPARE CABLE", 8, "ALWAYS USEFUL"), svc("TERMINAL TUNE-UP", 40, "+40 XP", "xp:40")] },
  Hostel: { hello: ["Bunk 69. Clean sheets, quiet hours after ten.", "Need a bed? We have a few left."], ask: "Got a bed free?", stock: [svc("ONE NIGHT", 25, "A BUNK FOR A NIGHT", "night:1"), svc("ONE WEEK", 140, "A BUNK FOR 7 NIGHTS", "night:7"), food("BUNK 69 HOUSE TEA", 30, "TEA", "+8 PTS/S · 40S")] },
  "Public Lockers": { hello: ["Lockbox. Your stuff, safe, by the day.", "Keys are yours until you stop paying."], ask: "Got a locker free?", stock: [svc("LOCKER · ONE DAY", 5, "STORAGE COMES WITH THE NEXT UPDATE")] },
  Phone: { hello: ["Signal & Sons. Phones, plans, repairs.", "You still on a payphone? Let's fix that."], ask: "What phones do you have?", stock: [keep("BURNER PHONE", 80, "A NUMBER OF YOUR OWN (SOON)"), keep("PHONE CASE", 12, "STYLE"), ship("PAYPHONE", 1500, "payphone")] },
  "Liquor/Alcohol and Cigarettes": { hello: ["Smoke & Amber. ID on the counter.", "Long day? We have something for that."], ask: "What's on the shelf?", stock: [food("TOWER LAGER", 60, "BEER", "+10 PTS/S · 30S · FASTER"), food("AMBER 12 WHISKEY", 180, "WHISKEY", "+5 PTS/S · 60S · BRAVE"), keep("CIGARETTES", 9, "A BREAK, A CONVERSATION")] },
  Tools: { hello: ["Ironclad. Built to outlast the building.", "Tell me the job, I'll tell you the tool."], ask: "Can I see the tools?", stock: [keep("CROWBAR", 45, "FORCES DOORS · NEEDS STRENGTH"), keep("PIPE", 20, "A HEAVY SWING"), keep("BAT", 35, "A HEAVY SWING"), keep("LOCKPICK", 140, "OPENS STAFF DOORS · NEEDS TECH"), keep("TOOLBOX", 60, "FOR REPAIR JOBS"), { name: "HAND TROLLEY", price: 350, note: "CARRIES 4 DOCK CRATES ON FOOT · HOLD IT AND PICK UP CRATES" }, { name: "FIRE KIT", price: 30, note: "MATCHES AND KINDLING · MAKE A FIRE (USE IT)", use: "fire:1" }, { ...ship("SAFE", 4000, "safe"), note: "HOLDS ƒ100,000 · SHIPS TO B1" }, { ...ship("BIG SAFE", 16000, "safebig"), note: "HOLDS ƒ500,000 · TWO MINUTES ON THE DRILL · SHIPS TO B1" }] },
  "Jewelry/Watches and Gold Exchange": { hello: ["Aurum Exchange. Gold doesn't lie.", "Buying, selling, appraising."], ask: "What are you showing?", stock: [keep("GOLD RING", 400, "WEALTH YOU CAN WEAR"), keep("WATCH", 650, "A SUIT'S BEST FRIEND"), keep("GOLD COIN", 2100, "HOLDS VALUE")] },
  Tea: { hello: ["Steep. Sit, it takes three minutes.", "Green, black, or something to calm you?"], ask: "What's brewing?", stock: [food("STEEP JASMINE GREEN", 30, "TEA", "+8 PTS/S · 40S"), food("STEEP CHAMOMILE CALM", 60, "CALM", "+6 PTS/S · 90S"), food("STEEP CEREMONIAL MATCHA", 70, "COFFEE", "+6 PTS/S · 30S · FASTER")] },
  "Formal Clothing": { hello: ["Savile 69. A suit is a contract you wear.", "Let me guess your size."], ask: "Can I see the suits?", stock: [keep("NAVY SUIT", 480, "FOR THE WARDROBE (SOON)"), keep("SILK TIE", 70, "FOR THE WARDROBE (SOON)"), keep("WHITE SHIRT", 60, "FOR THE WARDROBE (SOON)")] },
  Shoes: { hello: ["Last & Leather. You walk a lot in this tower.", "Your shoes tell me your floor."], ask: "Can I see some shoes?", stock: [keep("BRIEFCASE", 6000, "+35 SPACES TO CARRY"), keep("PURSE", 6000, "+35 SPACES TO CARRY"), keep("BACKPACK", 6000, "+35 SPACES TO CARRY"), keep("SUITCASE", 18000, "+72 SPACES TO CARRY"), keep("OXFORDS", 180, "FOR THE WARDROBE (SOON)"), keep("RUNNERS", 90, "FOR THE WARDROBE (SOON)"), svc("SHOE SHINE", 6, "+10 XP", "xp:10")] },
  Music: { hello: ["Tone Row. Try anything, break nothing.", "You play? You should."], ask: "What's on the wall?", stock: [keep("HARMONICA", 25, "PLAY FOR TIPS (SOON)"), keep("POCKET RADIO", 90, "STATIONS ANYWHERE · TINNY"), ship("STEREO SYSTEM", 2400, "stereo"), keep("GUITAR", 320, "PLAY FOR TIPS (SOON)"), svc("LESSON", 30, "+60 XP", "xp:60")] },
  Mirror: { hello: ["Silverback Mirrors. Look at yourself.", "Every office needs one. Ask the vain ones."], ask: "Can I see the mirrors?", stock: [keep("HAND MIRROR", 15, "CHECK YOUR TIE"), keep("WALL MIRROR", 260, "FOR YOUR OFFICE")] },
  Lighting: { hello: ["Halo Lighting. The tower's only as bright as we make it.", "Warm or cool?"], ask: "Can I see the lights?", stock: [keep("DESK LAMP", 45, "FOR YOUR OFFICE"), keep("NEON SIGN", 900, "FOR YOUR SUITE"), keep("BULBS", 6, "FOR REPAIR JOBS")] },
  Cafe: { hello: ["Night Owl. Coffee strong enough for the night shift.", "What'll keep you up?"], ask: "What's brewing?", stock: [food("SPRING WATER", 35, "SPRING", "SPRING · +16 PTS/S · 35S"), food("NIGHT OWL DRIP", 40, "COFFEE", "+6 PTS/S · 30S · FASTER"), food("NIGHT OWL DOUBLE ESPRESSO", 50, "ESPRESSO", "+4 PTS/S · 20S · MUCH FASTER"), food("NIGHT OWL CROISSANT", 50, "SNACK", "+10 PTS/S · 45S"), food("SUNPRESS MANGO JUICE", 40, "JUICE", "+14 PTS/S · 35S")] },
  Antique: { hello: ["Relic & Rust. Everything here outlived its owner.", "Don't touch the clock."], ask: "What's old and good?", stock: [keep("OLD CLOCK", 340, "IT STILL TICKS"), keep("BRASS KEY", 60, "OPENS NOTHING ANYMORE")] },
  // tapes and CDs of every album (data/stations.ts), and the players to put them in
  Record: { hello: ["33 RPM. Tapes, CDs, and the odd pressing.", "Flip it, don't skip it."], ask: "What's spinning?", stock: [...ALBUMS.flatMap((a) => [keep(tapeName(a), TAPE_PRICE, `${a.artist} · TAPE · BOOMBOX OR STEREO`), keep(cdName(a), CD_PRICE, `${a.artist} · CD · CD PLAYER OR STEREO`)]), keep("BOOMBOX", 380, "STATIONS AND TAPES · CARRIES"), keep("CD PLAYER", 260, "CDS ON EARBUDS · CLEAN SOUND"), keep("RARE PRESSING", 180, "COLLECTORS PAY MORE")] },
  Book: { hello: ["Dog-Ear Books. Read it, fold it, keep it.", "Self-help is in the back. Everyone goes there."], ask: "What should I read?", stock: [{ name: "BUSINESS BOOK", price: 18, note: "+80 XP", use: "xp:80" }, { name: "NOVEL", price: 12, note: "+40 XP · CALMS YOU", use: "xp:40" }, { name: "MANUAL", price: 25, note: "+120 XP", use: "xp:120" }] },
  Restaurant: { hello: ["Neon Noodle. Slurp loud, we don't mind.", "Broth's been going since Tuesday."], ask: "What's on the menu?", stock: [food("NEON BEEF NOODLES", 110, "MEAL", "+20 PTS/S · 60S"), food("NEON PORK DUMPLINGS", 80, "SNACK", "+10 PTS/S · 45S"), food("TOWER LAGER", 60, "BEER", "+10 PTS/S · 30S · FASTER")] },
  TV: { hello: ["Static TV. Every channel, no signal.", "Pablo's on at nine."], ask: "What screens have you got?", stock: [keep("TV SET", 520, "FOR YOUR OFFICE"), keep("ANTENNA", 30, "BETTER SIGNAL")] },
  Mattress: { hello: ["Deep Sleep. Lie down, you've earned it.", "Hostel bunks ruin backs. We fix backs."], ask: "Can I see the beds?", stock: [keep("MATTRESS", 700, "FOR YOUR APARTMENT"), keep("PILLOW", 35, "BETTER SLEEP (SOON)")] },
  Salon: { hello: ["Gloss. Sit, let me fix that.", "Wash, cut, color?"], ask: "What do you do here?", stock: [svc("CUT AND STYLE", 45, "LOOK THE PART (+20 XP)", "xp:20"), svc("COLOR", 80, "HAIR COLOR (WARDROBE SOON)")] },
  Barber: { hello: ["Straight Razor. Sit still.", "Shave or cut?"], ask: "Cut or shave?", stock: [svc("HAIRCUT", 18, "SHARP (+15 XP)", "xp:15"), svc("HOT SHAVE", 14, "SMOOTH (+10 XP)", "xp:10")] },
  Radio: { hello: ["Shadow Tower Radio. You're live. Kidding.", "Got a song request?"], ask: "Can I request a song?", stock: [svc("SONG REQUEST", 5, "ON THE RADIO NEXT")] },
  "Music Studio": { hello: ["Red Light Studio. When the light's on, hush.", "Booking by the hour."], ask: "Could I book an hour?", stock: [svc("STUDIO HOUR", 60, "+100 XP", "xp:100")] },
  School: { hello: ["Night School. Never too late.", "What do you want to be good at?"], ask: "What classes run tonight?", stock: [svc("CLASS", 40, "+150 XP", "xp:150"), svc("CERTIFICATE COURSE", 300, "+1,200 XP", "xp:1200")] },
  // classic scooters (user, Dec 18; "Vespa" is a brand, so working names): electric, or a gas two-stroke at three times
  // the price, in the classic 1960s 150 colors (white, red, yellow, blue); the shop also repairs and customizes the one in
  // your hand (data/vehicles.ts)
  "Law Office": { hello: ["LawyerUp. Say nothing until we say it for you.", "Suing, or being sued?", "Shadow Court sits every day. So do we."], ask: "I need a lawyer.", opens: "court", stock: [] },
  Vehicles: { hello: ["Original Paint. Classic lines, factory colors.", "Take one round the lobby. Carefully.", "Two-stroke? You'll hear it before you see it.", "Bring it in any time. They're built to last, but every part can be fixed on its own.", "Garage is round the back. The hoists are busy today."], ask: "Can I see the scooters and carts?", stock: [
    { name: "150 ELECTRIC BIANCO", price: 12000, note: "ELECTRIC · WHITE · TWICE AS FAST · USE TO GET ON AND OFF", use: "ride:bianco" },
    { name: "150 ELECTRIC ROSSO", price: 12000, note: "ELECTRIC · RED", use: "ride:rosso" },
    { name: "150 ELECTRIC GIALLO", price: 12000, note: "ELECTRIC · YELLOW", use: "ride:giallo" },
    { name: "150 ELECTRIC AZZURRO", price: 12000, note: "ELECTRIC · BLUE", use: "ride:azzurro" },
    { name: "150 ELECTRIC MINT", price: 12000, note: "ELECTRIC · MINT", use: "ride:mint" },
    { name: "150 ELECTRIC NERO", price: 13000, note: "ELECTRIC · MATTE BLACK", use: "ride:nero" },
    { name: "150 BIANCO", price: 48000, note: "GAS TWO-STROKE · WHITE · FASTER, LOUDER · 4x ELECTRIC FOR THE INDOOR EXHAUST", use: "ride:bianco:gas" },
    { name: "150 ROSSO", price: 48000, note: "GAS TWO-STROKE · RED", use: "ride:rosso:gas" },
    { name: "150 GIALLO", price: 48000, note: "GAS TWO-STROKE · YELLOW", use: "ride:giallo:gas" },
    { name: "150 AZZURRO", price: 48000, note: "GAS TWO-STROKE · BLUE", use: "ride:azzurro:gas" },
    // golf carts (user, Dec 18): electric, a canopy and a bench for two; working names, renamable
    // the ACE (user, Dec 19-20: the three-wheel cargo truck, named ACE by the user): carries 60 units, three in the back and two
    // kids on the sides of the front; electric or gas
    { name: "ACE GIALLO", price: 22000, note: "ELECTRIC 3-WHEELER · 60 UNITS OF CARGO · 3 IN THE BACK, 2 KIDS UP FRONT", use: "ride:giallo:ape" },
    { name: "ACE AZZURRO", price: 22000, note: "ELECTRIC 3-WHEELER · BLUE", use: "ride:azzurro:ape" },
    { name: "ACE BIANCO GAS", price: 66000, note: "GAS 3-WHEELER · WHITE · FASTER · 3x ELECTRIC FOR THE EXHAUST", use: "ride:bianco:apegas" },
    { name: "GOLF CART BIANCO", price: 28000, note: "ELECTRIC GOLF CART · WHITE · CANOPY, BENCH FOR TWO", use: "ride:bianco:cart" },
    { name: "GOLF CART GIALLO", price: 28000, note: "ELECTRIC GOLF CART · YELLOW", use: "ride:giallo:cart" },
    { name: "GOLF CART MINT", price: 28000, note: "ELECTRIC GOLF CART · MINT", use: "ride:mint:cart" },
    { name: "GOLF CART NERO", price: 30000, note: "ELECTRIC GOLF CART · MATTE BLACK", use: "ride:nero:cart" },
    // the classic lines that follow on the release calendar (data/releases.ts): only this quarter's are on the floor
    ...RIDE_LINE_ITEMS,
    svc("WORK A SHIFT IN THE GARAGE", 0, "MECHANIC · 4 HOURS · ƒ60 A JOB ON THE HOISTS · 7 AM TO 9 PM", "vjob"),
    svc("INSPECTION", 0, "FREE · EVERY PART'S CONDITION · THE SCOOTER IN YOUR HAND", "vcheck"),
    svc("FULL SERVICE", 50, "EVERY WORN PART · PRICED BY THE WEAR · 10% OFF", "vfix"),
    ...([["engine", "ENGINE / MOTOR"], ["electrics", "BATTERY & WIRING"], ["brakes", "BRAKES"], ["tires", "TIRES"], ["lights", "LIGHTS"], ["body", "BODY & PAINT"]] as const).map(([k, n]) => svc(`FIX ${n}`, 30, "ONE PART · PRICED BY ITS WEAR", `vpart:${k}`)),
    svc("FILL UP", 20, "GAS 150 IN YOUR HAND · PRICED BY THE TANK", "vfuel"),
    ...["bianco", "rosso", "giallo", "azzurro", "mint", "nero"].map((c) => svc(`REPAINT · ${c.toUpperCase()}`, 900, "THE SCOOTER IN YOUR HAND", `vpaint:${c}`)),
    svc("CHROME RACK", 350, "ADD-ON · THE SCOOTER IN YOUR HAND", "vmod:rack"),
    svc("WINDSCREEN", 420, "ADD-ON", "vmod:screen"),
    svc("SPARE WHEEL", 380, "ADD-ON", "vmod:spare"),
    svc("WHITEWALL TIRES", 300, "ADD-ON", "vmod:whitewall"),
    keep("HELMET", 180, "FOR THE RIDE"),
  ] },
  Industrial: { hello: ["Millwright & Co. We sell to anyone who makes things.", "Starting a line? Start with a bench and a conveyor.", "Business accounts welcome. It all ships to B1."], ask: "Can I see the machines?", stock: [ship("WORKBENCH", 1600, "workbench"), ship("PACKING STATION", 3500, "packer"), ship("CONVEYOR", 4800, "conveyor"), ship("DRILL PRESS", 7500, "drillpress"), ship("INDUSTRIAL LATHE", 18000, "lathe")] },
  Rug: { hello: ["Weft & Warp. Every one knotted by hand.", "A floor without a rug is a hallway."], ask: "Can I see the rugs?", stock: [ship("PERSIAN RUG", 1800, "rug"), ship("SMALL RUG", 600, "rugsm")] },
  "Art Supply": { hello: ["Pigment. Every color Pablo ever used.", "Paint, ink, canvas."], ask: "What do you carry?", stock: [keep("SKETCHBOOK", 14, "DRAW (SOON)"), keep("PAINT SET", 55, "PAINT (SOON)"), keep("SPRAY CAN", 9, "TAG A WALL (SOON)")] },
  "Meeting Room": { hello: ["The Round Table. Book it, use it, leave it clean.", "Nobody leaves a meeting happy."], ask: "Is the room free?", stock: [svc("ROOM HOUR", 35, "FOCUS · 60 MIN", "focus:60")] },
  "Public Workspace": { hello: ["Hot Desk. Plug in, log on, get paid.", "Wi-fi password's on the wall."], ask: "Any desks open?", stock: [svc("DESK HOUR", 10, "FOCUS · 60 MIN", "focus:60"), svc("DESK DAY", 50, "FOCUS · 8 HOURS", "focus:480"), food("HOT DESK DRIP COFFEE", 40, "COFFEE", "+6 PTS/S · 30S · FASTER")] },
  "Study Hall": { hello: ["Quiet Hours. Whisper.", "A seat and a lamp. That's all you need."], ask: "A seat, please.", stock: [svc("STUDY HOUR", 6, "+50 XP", "xp:50")] },
  "Flower Shop": { hello: ["Wild Bloom. Someone deserves these.", "For an apology or a celebration?"], ask: "What's blooming?", stock: [keep("ROSES", 30, "A GIFT"), keep("ORCHID", 45, "FOR YOUR OFFICE"), keep("BOUQUET", 22, "A GIFT")] },
};

const FALLBACK: Trade = { hello: ["Welcome in.", "Take your time."], ask: "What do you sell?", stock: [food("CLEARLINE WATER", 20, "PURIFIED", "PURIFIED · +14 PTS/S · 30S")] };
/** the black market (data/drugs.ts): the family's dealers; cash only, never on a shelf */
TRADES["Black Market"] = { hello: ["You didn't see me.", "Cash. Quick."], ask: "What have you got?", stock: [
  { name: "VOLTA", price: 180, note: "FAST FEET · 10 MIN · CRASH AFTER", use: "drug:VOLTA" },
  { name: "HALO DUST", price: 260, note: "SHARP MIND +XP · 15 MIN · CRASH AFTER", use: "drug:HALO DUST" },
  { name: "IRONBLOOM", price: 340, note: "FEEL NO PAIN · 10 MIN · CRASH AFTER", use: "drug:IRONBLOOM" },
  { name: "QUIET", price: 150, note: "NOTHING TIRES YOU · 30 MIN · HOOKS FAST", use: "drug:QUIET" },
  keep("KNIFE", 220, "A BLADE · BLEEDS"),
  keep("PIPE", 60, "A HEAVY SWING"),
  keep("BAT", 90, "A HEAVY SWING"),
  { name: "PISTOL", price: 0, note: "NOT IN STOCK", service: true },
] };
export const tradeFor = (shopName: string): Trade => TRADES[shopName] ?? FALLBACK;
/** The item as sold anywhere in the tower (the first shop that stocks it). */
/** VEND KING machine products (user, Dec 17: "be specific with items and branding"). Machines never run out. */
export const VEND_KING_STOCK: TradeItem[] = [
  food("CLEARLINE WATER", 20, "PURIFIED", "PURIFIED · +14 PTS/S · 30S"),
  food("VOLT COLA", 30, "SODA", "+8 PTS/S · 20S · FASTER"),
  food("SUNPRESS MANGO JUICE", 40, "JUICE", "+14 PTS/S · 35S"),
  food("KING'S ICED TEA", 30, "TEA", "+8 PTS/S · 40S"),
  food("KRAKK RICE CRACKERS", 40, "SNACK", "+10 PTS/S · 45S"),
  // snacks and fast food (user, Dec 18: "VEND KING is necessary for snacks and fast food"); working names
  food("CHOCO KRUNCH BAR", 30, "SNACK", "+10 PTS/S · 45S"),
  food("KING FRIES", 50, "SNACK", "+10 PTS/S · 45S"),
  food("MIDNIGHT RAMEN CUP", 40, "SOUP", "+15 PTS/S · 40S"),
  food("KING HOT DOG", 60, "MEAL", "+20 PTS/S · 60S"),
  food("KING BURGER", 90, "MEAL", "+20 PTS/S · 60S"),
  // essential tech only (user, Dec 18: "the VEND KING should have some essential tech that is sold in the stores;
  // specialized stuff should be bought in the store itself and shipped"): furniture and gear stay in the shops
  { ...ship("SMALL SAFE", 900, "safesm"), note: "HOLDS ƒ10,000 · SHIPS TO B1" }, // (user, Dec 23: "small safe from the VEND KING")
  keep("EARBUDS", 60, "BLOCK THE MURMUR"),
  keep("POWER BANK", 45, "KEEPS A PHONE ALIVE"),
  keep("FLASHLIGHT", 25, "FOR BLACKOUTS"),
  keep("USB KEY", 15, "CARRY FILES"),
];
export function tradeItem(name: string): TradeItem | undefined {
  // a second one of the same ride bought second-hand carries a number (150 ROSSO #2)
  if (/ #\d+$/.test(name)) { const i = tradeItem(name.replace(/ #\d+$/, "")); return i ? { ...i, name } : undefined; }
  // scooters bought before they were renamed "150" (user, Dec 18) still ride: RIVIERA E-CLASSIC [color], RIVIERA 150 [color]
  if (name.startsWith("RIVIERA E-CLASSIC") || name.startsWith("RIVIERA 150")) {
    const c = (name.split(" ")[2] ?? "MINT").toLowerCase();
    return { name, price: 0, note: "", use: `ride:${c === "e-classic" || !c ? "mint" : c}${name.startsWith("RIVIERA 150") ? ":gas" : ""}` };
  }
  // the cargo truck was CARGO TRUCK until the user named it ACE (Dec 20)
  if (name.startsWith("CARGO TRUCK ")) { const i = tradeItem(name.replace(/^CARGO TRUCK /, "ACE ")); return i ? { ...i, name } : undefined; }
  for (const t of Object.values(TRADES)) { const i = t.stock.find((s) => s.name === name && !s.service); if (i) return i; }
  return VEND_KING_STOCK.find((s) => s.name === name && s.use !== undefined && !s.use.startsWith("ship:")) ?? VEND_KING_STOCK.find((s) => s.name === name);
}

/** A shopkeeper's opener: a line about the hour (shutters up, lunch rush, quiet hours) and one of the shop's own hellos,
 * picked by the day and hour so it changes through the day (AUTOPILOT 4: natural shop lines). */
const HOUR_LINES: Array<[number, number, string[]]> = [
  [5, 9, ["Just got the shutters up.", "Coffee's still kicking in, bear with me.", "Early one, huh?"]],
  [9, 12, ["Busy morning.", "Morning crowd's thinning out.", "Deliveries just came up from B1."]],
  [12, 14, ["Lunch rush, give me a sec.", "Half the tower's on lunch.", "Grabbing a bite between customers."]],
  [14, 18, ["Slow afternoon.", "Afternoon lull. Glad for the company.", "Quiet stretch before the shift change."]],
  [18, 22, ["Winding down for the day.", "Evening crowd's in.", "Shift change, new faces."]],
  [22, 29, ["Quiet hours. Just you and me.", "Graveyard shift. Long night.", "Night owls only at this hour."]],
];
export function tradeHello(t: Trade, now = new Date()): string {
  const h = now.getHours(), hh = h < 5 ? h + 24 : h;
  const band = HOUR_LINES.find(([a, b]) => hh >= a && hh < b)?.[2] ?? [];
  const seed = now.getDate() * 31 + h;
  const hello = t.hello[seed % t.hello.length] ?? "";
  return band.length && seed % 3 !== 0 ? `${band[seed % band.length]} ${hello}` : hello;
}
