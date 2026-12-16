# salaryman — project rules for Claude Code

salaryman.io, by Picasso AI LLC. Read this before every task.

## Deployments: PU and PTU
- Two deployments: **PU** (live, stable only) and **PTU** (testing, next version).
- New features land on **PTU first**. PU only gets a feature once it's stable.
- Keep PU clean: anything experimental sits behind a PTU-only flag.
- The site shows a version badge (e.g. `ALPHA v24.6`). The version number is what tells PU and PTU apart.
  **Never show the letters "PU" or "PTU" anywhere on the site.**
- Keep the version number in sync with deployments. Bump it with every update.
- **Hold on PTU (user, Dec 16):** the illustrated/interactive ASCII-style functionality inside the other widgets is untested. It stays on PTU for testing and is not promoted to live yet. Everything else goes to live after PTU testing.
- Goal: ALPHA runs through v50. v51 is BETA 1. (Decided Dec 16, 2026; replaces the earlier "BETA by v30, otherwise v40".) Push stable releases to live early enough to test with real people before v51.

## Priorities
1. The post-quantum cryptography security upgrade comes before all other work.
2. The main features are the feature priority:
   - **CALLL HOME / CRM:** the dialer and CRM.
   - **PABLO PRIME:** automation, with every bot consolidated into it.
   - **PABLO AI:** the chat. Making PABLO smart is a priority: better answers, better use of context and tools.
   - **SALARYMAN:** the office sim, on PTU only.
3. Everything else comes after these.

## Hosting
Moving off Replit to Cloudflare + Render. Replit is a stopgap until the new host is tested.
Don't add new Replit-only dependencies.
- **Required:** the Mac mini host must work offline-first: see [docs/hosting/mac-mini-offline-first.md](docs/hosting/mac-mini-offline-first.md).

## Main features
- **THE OFFICE:** the homepage after the intro page. It's the workspace: 9-grid widgets, START WORK menu.
  Its settings are the organization's settings.
- **SALARYMAN:** a new widget, the office sim (below). Self-contained: its settings and features exist only inside it.
- **CALLL HOME / CRM:** calling and CRM. Keep its professional look.
- **PABLO PRIME:** the single automation bot. All bots consolidate here. Style it to the PABLO AI standard ("looks expensive").
- **PABLO AI:** the chat. This is the style standard for the major features.
- **PABLO DECK** (same as Cyber Deck): the app developer, where My Apps are built.
- Show only current labels. Old codenames are archived in code, never shown on the site.
- No duplicates: every feature has one home.

## NAMING
Official feature names. Use exactly these in labels, titles, routes, changelogs and messages to the user.
Never name a feature after its source file or an internal identifier (e.g. `SoundLab.tsx` is **1999**, not "Sound Lab").
If a feature isn't on this list, ask for its name instead of inventing one.
- **SALARYMAN**: the office sim widget (also the site/company brand, salaryman.io).
- **THE OFFICE**: the workspace homepage (9-grid widgets, START WORK).
- **CALLL HOME**: calling, SMS and CRM (three Ls). Includes Payphone.
- **PABLO AI**: the chat.
- **PABLO PRIME**: the automation bot. Includes Live Listen, Screen Scan and Say This.
- **PABLO DECK**: the app developer (old name Cyber Deck).
- **THE FIELD**: the trading package, a section inside PABLO PRIME.
- **1999**: the music feature (synths, sequencer, stems). Route `/1999`.
- **HUMMINGBIRD**: the site-wide music player and the user's music library.
- **PISE**: the video studio. Content Studio, Video Analyzer and Scene Composer fold into it.
- **HEMINGWAY**: the writing studio.
- **Data Vault**: the user's files and knowledge.
- **SUITCASE**: the player's mobile case. It holds everything for now: the wardrobe and gear designer (3D character with slots, variations, turn and animation) and the player's items. It replaces the closet and the locker, which do not exist. There is no automatic home room: players register, then rent an office, stay at a hotel or hostel, or buy an apartment. The SUITCASE belongs to the player from the start and goes everywhere with them. Lives only inside the SALARYMAN widget.
- **POCKETS**: the player's quick-access wheel, Zelda-style with two slots: a primary and a secondary. Everything else is reached through the SUITCASE. Buying a briefcase, purse or backpack lets the player carry more. SALARYMAN is a survival game, so what you carry matters. Mouse button 3 + scroll, Xbox right stick, or hold + swipe on phone. Lives only inside the SALARYMAN widget.
- **CLASSIFIEDS**: the lobby job board where players and the lift crew take jobs. Lives only inside the SALARYMAN widget.

## SALARYMAN — the office sim
- **A new widget named SALARYMAN** in THE OFFICE. PTU only for now, behind a PTU-only flag. PU must not load it.
- **Self-contained:** every SALARYMAN setting and feature lives inside the SALARYMAN widget and is found nowhere else
  on the site: no menu entries, pages, settings or shortcuts for it outside the widget.
- Web-only until salaryman is funded for a Steam version. Build it as the base code for that future game.
- **Look:** Zelda-style 3/4 top-down, dense full-color ASCII in a solarpunk-cyberpunk palette (black base, neon magenta and cyan,
  amber light, lush greenery). Render a lit scene first, then post-process it to ASCII: small cells, glyph by brightness,
  each glyph keeps its cell's color. Reference: the ASCII MMORPG by @ansenjeo (rain, waterfalls, flooded dungeons,
  armor and mount customization). Approach for web: a 3D scene (Three.js, low-poly models with animations) rendered
  through a GPU ASCII shader (glyph atlas, glyph by brightness, keep color). Characters are real 3D models, so the
  overhead view and the portraits show the same person. Weather and particles (rain, steam, sparks) go through the
  same shader. Menus (character look, terminals) are thin-bordered monospace panels with a live 3D-to-ASCII preview. Floors are large (10,000 px+) with a following, zoomable camera. Styled differently
  from every other widget.
- **Labels:** name tags only over real human players. NPCs and objects are recognized by their looks alone.
- **HUD:** amber overlay, no boxes: stamina hearts, Ƒ cash bar, time; a tap opens net worth, credit, org and job title.
  Small borderless minimap. Controls are never shown on screen (WASD, E to act, tap to walk, pinch or wheel to zoom).
- **Cutscenes:** large shaded ASCII portraits that match the in-world character, with expressions (professional, happy,
  sad, mad, nervous, surprised), both eyes blinking together, still heads, and a mood color per line.
- **Player:** starts as a simple object, then picks girl or boy in formal dress. Keep it practical.
- **Starting kit:** every new player starts with a water bottle and a hostel voucher good for 7 free days, like a free trial. Sleeping at the hostel recharges stamina (the hearts). Reception assigns the free hostel bed at registration.
- **Time and saving:** the clock is real local time, live. Sleeping in a bed does not skip time. A bed also saves the game, on top of the autosave.
- **Stamina (the hearts):** you earn 1 heart every real hour. Stamina goes down quarterly (quarter-heart steps) with work activity, physical or mental, including stress. Credit, net worth, fiat, gold and business success feed into stamina: more money, less problems. Being poor for long periods strengthens stamina. Stats grow naturally over time.
- **Resting:** sitting counts as resting whenever no work is being done (lobby benches and chairs, and any seat that isn't a desk or meeting seat). Resting restores stamina; sitting at a desk is working.
- **Clinic and debt:** at zero hearts the player collapses and wakes at Lumen Care Clinic (Mezzanine) fully rested. The clinic bills them: an involuntary charge, taken from cash, then bank, and the rest becomes debt to Banco Ombra (negative net worth, only ever involuntary; voluntary spending stays blocked). Debt accrues interest at the credit-score APR (anchors 800 -> 8%, 680 -> 18%, 400 -> 36%) and can be repaid at an ATM. Port the full debt script from `.agents/memory/debt-payment-plans.md` and `artifacts/api-server/src/routes/credit.ts` (payment plans, late fees, collectors, jail) next. The clinic fee is ƒ500 (set by the user).
- **Skill tree and stats (name pending, ask the user):** two parts.
  - **Stats are the body:** physical stats of the person, including hands and brains (attack, defense, stealth, energy, tech and more, cyberpunk-style).
  - **The skill tree mirrors the industries a player picks when signing up an org.** The branches are the groups in `artifacts/interview-helper/src/lib/business-industries.ts` (`BUSINESS_INDUSTRY_GROUPS`), the same list as org signup: one source, no copy. Each branch is a real industry skill with bonus action skills. These skills support work (advantages at work) and also feed physical skills for combos, theft, survival and security.
  - Folds in the earlier five-tree design from `.agents/memory/game-skill-maintenance-system.md` (Stamina, Agility, Technical Skills, Office Politics, Composure; progress is hard-earned from genuinely earned income) as the body-side stats and progression rules.
- **NPCs:** each has an ASCII-art profile picture in the same style, shown beside their lines in a dialog box.
- **Terminals:** in-sim terminals open the SALARYMAN widget's own settings and features, inside the widget.
  The organization's settings stay in THE OFFICE; the sim doesn't copy them.
- **No overlap:** nothing in the sim repeats a regular salaryman feature.
- **What it simulates:** communications, meetings, supervision, hierarchy, privacy, education, mini games, break time,
  order, direction, tips, training.
- **Existing game work carries over, not restarted:** rules, hierarchy, room privacy, office access, real-time wages,
  economy and wealth paths, story and replicant lore, solarpunk decay, the tower and Shadow Tower, floors, basement,
  shops, lobby, the secretary NPC, rivalries. Sources: `.agents/memory/` (game notes), `pygame_sim/`,
  `godot/office-client/`. Treat these as the design source and port them.
- Old codenames (ECHO-7, RECALL-6, CORTEX-1 and so on) can be reused as names for terminals, rooms or clearance levels.

### Sim notes (from ASCII Fort)
- Already true: the 3D scene renders through the ASCII shader, so the 3D-as-ASCII phase is the current look. Keep the brand look.
- **Shadow Tower radio** (name as the user gave it): music from 1999/HUMMINGBIRD, Pablo Corp ads, NPC news.
- Audio is generated, zero asset cost: murmurs, music, surface-aware footsteps (carpet/tile/metal), ambient sounds. Use the 1999 synth engine (the user's choice), not Tone.js.

### Sim design decisions (user, Dec 16)
- **Stealing** takes items or cash from the victim. High risk, low reward at low skill. Starting odds of being caught are about 1000 to 1, and only if the victim notices and someone witnesses it.
- **Witness system (RDR2 style):** a witness must go find security and talk to them before anyone investigates. A snitch is not a guilty verdict: the player can talk their way out, based on the public speaking skill branch.
- **Caught:** security detains and fines. First offense up to ƒ1000, rising each time. Debtors draw more attention from debt collectors. Stealth helps the odds, but not much without skills.
- **Jail and debt servitude (Shadow Tower):** not a cell. Forced labor on the building itself, paying off debt to society and to the bank: electrical, water, painting, light bulbs, lifts, moving items, shipping, security, cleaning, construction, design. The same applies to paying off debt.
- **Skill tree = a file cabinet holding the permanent record.** One folder per industry (the `BUSINESS_INDUSTRY_GROUPS`), each with 20 learnable skills. Skill points come from work, participation, completed tasks, jobs and milestones. Credit score scales the points earned; credit reflects willingness to play the capitalist game. Players who ignore credit get a harder straight path but a rebel reputation and a world on the other side.
- **XP and levels:** experience comes from anywhere. Each level needs 20% more experience than the last. Levels give skill points; each point is one marker that goes into the permanent record. Choices can't be undone for now. Skill points also cost 20% more each time.
- **Passing out:** the clinic fee is ƒ500. A transition shows the player asleep in bed with doctors giving fluids; the player can't play for 15 minutes (a break). Hydrating and eating matter, so shops must be open for them. Stamina loss is small: 8 to 10 hours of play costs about half a heart, and doing more tires you more.
- **Controls:** F is use (also the edit button). Q/E rotate the view on desktop; on phone, two fingers then tilt. The use button is tapped, then prompts. Sneak, kneel and jump need phone buttons; jump is contextual (a prompt when the option arises, such as crawling up or down). Weapon and item slots: tap a target to use the item as a weapon, consume it, or read it.
- **Character names:** SALARYMAN and SALARYWOMAN (not boy and girl). Movement and character design still need work. Install on phone should be fast.
- **Menus:** never white backgrounds with yellow text. All sim buttons stay dark.

### Sim design decisions (user, Dec 16, part 2)
- **Businesses:** the sim is mainly for real businesses (the player's real orgs and titles). A fictional business can be started once the player is settled in an office.
- **Real estate:** the system still needs to be worked out, based on the earlier game design.
- **To flesh out:** the lift and stairwell systems, every active floor, and the unique shops on each floor.
- **ASCII polish:** more clarity so ads and brands are readable.
- **NPCs are bots.** All public NPCs work for Pablo Corp, which works for Picasso. Each needs a real purpose.
- **Movement:** NPCs must not move fast or without fatigue. Pace varies by age and energy, and most people walk during work. Done so far: age-based walking pace and pauses at stops. Fatigue and visible tiredness are still to do.

### Sim design decisions (user, Dec 16, part 3)
- **Music comes only from the radio device** and is by proximity: it plays only when the radio is on, gets quieter with distance, and is silent on other floors. (Built.) The user's own album/playlist (made for Spotify, kept in HUMMINGBIRD) is the intended content for it; the generative 1999 score plays until it is wired in.
- **Talking and comms are proximity too:** conversation is toggled open as spoken contact with whoever is near. Comms work only near a payphone terminal that is the player's own, and reach the actual person. Global chat is the only open channel, and it lives in the menu. (Not built yet.)
- **HUD:** the bottom corners were unreadable. They need dark backing, large text and high contrast. (Done for floor panel, action buttons and POCKETS.)

### Sim design decisions (user, Dec 16, part 4)
- **Floors are about 10x bigger and every floor is the same size.** One shared plate, with room for several rooms and offices in each suite. (Done: the lobby and floors 2-7 are all 460x269 tiles. Basements and the next floors use the same plate generator.)
- **The building must be realistic:** the lift core and stairs stack at the same west spot on every floor, the street entrance is at the east end of the lobby, a long concourse runs between, and suites are rooms off it (the car showroom is a lobby suite).
- **Floors are customizable:** walls, doors, furniture, desks and equipment, all bought from shops or built by NPCs or people who want jobs there.
- **A work system:** only the basics are built by us (design and work loop). NPCs build out the rest.

### Sim design decisions (user, Dec 16, part 5)
- **Murmur voices:** speech to NPCs and other players is murmured (the SALARYMAN murmur lab artifact: pitch, speed, timbre and mood per voice). Built for NPC dialogue; proximity chatter and player-to-player voice still to do.
- **Intro:** it loops every time until the building is complete, then becomes a one-time intro (flip `INTRO_LOOPS_UNTIL_BUILDING_COMPLETE`). A short prologue (the story before the lobby doors) plays first.
- **Bed:** once in the server the player is tied to their bed. Idle in the browser for 10 minutes, standing, and stamina wears down until they pass out at the clinic. Logging off, or resting in a bed or on a bench, never does. (Idle drain built.) Built: sleeping saves your bed spot and you wake there on return. Still to do: paying a bill to move from the bed back into the building.

### Sim design decisions (user, Dec 16, part 6)
- **Every shop, service, department and crew has a manager**, plus a shift lead and staff; shops also have an on-site owner. The roster lives in `data/roster.ts` (311 people across 68 units, from the Shadow Tower shop and basement lists). Each has a unique name and face, uniform-based clothes, three traits, a temper and a backstory.
- **Hierarchy:** Building Director > division heads (a property head per floor, Building Operations, Security and Collections, Lobby and Systems) > shop owner (shops only) > unit manager > shift lead > staff.
- **AI split:** the roster is dealt into 12 groups and only one group thinks per tick (`thinkersAt`).
- Not wired into the world yet: the roster is data. Spawning them in shops and basements, schedules and their own jobs come next.

### Sim design decisions (user, Dec 16, part 7)
- **Gossip and knowledge:** an NPC knows nothing about what another does unless they are related, friends, used to work together, share a unit, or heard it as gossip. Some are friends and some enemies (RDR2 Nemesis-style), and units in the same trade are always in corporate competition. Built in `data/social.ts`: ties, rival units and bosses, gossip that spreads along ties (gossipy people always pass it on, enemies and rivals hear bad news, accuracy drops with each retelling). Shopkeepers will tell you what they have heard ("Heard anything lately?"). Still to do: player actions (stealing, debt) becoming stories, and enemies acting on grudges.

### Sim design decisions (user, Dec 16, part 8)
- **Everyone has a sleep schedule and a home.** Residential floors are mainly apartments; the poorest sleep in hostels, the middle in hotels, the better paid in apartments, by wage (rent kept within 40% of pay). Built as data in `data/lives.ts`: wages by rank and title, three shifts (day, evening, night) with the always-open units (clinic, hostel, security, jail, collections, power, water, disaster, lobby) staffed every hour, 6 to 9 hours of sleep by temperament, and a tower-wide ledger (wages = rent + shop spending + savings). Today: 311 people, ƒ33,260 a day in wages, 197 in hostels, 79 in hotels, 35 in apartments.
- **Planned residential floors (placeholders, not built):** apartments on floors 8 to 12, a hotel on 13, a second hostel on 14. Hostel beds on floor 5 exist today.
- Not wired into the world yet: NPCs do not walk to bed or work by these schedules.

### Sim design decisions (user, Dec 16, part 9)
- **Pablo Corp is a real business run by the owner.** It must book a positive net profit every day, with prices moving with inflation and a bitcoin-linked fiat swing (`data/pablo-corp.ts`; the bitcoin walk is simulated until a real feed is wired in). `OUTSIDE_TRADE_FIAT` (what the city outside pays the tower) is an assumption to tune. Money moving between people is accounted for in `data/lives.ts`.
- **NPCs keep the economy running alone.** People leave through sickness, quirks, violence, adventure or death, each with a logged story, and replacements are hired after a gap (`data/workforce.ts`). The log is the history of the tower.
- **The owner's place:** the penthouse on the top floor is the owner's office and home. The owner walks around like everyone else and may have one optional suit (a bodyguard who fights and speaks for them). A PABLO CORP menu inside the SALARYMAN widget shows what the owner built, owns and who works for them. Not built yet.
- **Open design question (recommendation, change if wrong):** the user cannot play Pablo and be a player too. Recommendation: Pablo is the legend and the company's public face (broadcasts, ads, orders), run by the story and a bot; the owner plays as a normal SALARYMAN or SALARYWOMAN with the owner's key (penthouse, PABLO CORP menu, the suit) and chooses whether to be known as Pablo.
- **Org system (outside the sim, not built, needs a go-ahead):** a section in each org for fictitious businesses it manages, with Pablo Corp under Picasso having all the real-org tools.
- **Doors:** open automatically when you walk up, unless locked. Locks need a passcode, keycard or fingerprint (you are that person). Built in the engine (`auto` and `lock` on doors, `keys` on people, a door sound and a denied buzz); the lobby entrance doors are automatic. Privacy is the point: every occupied suite has the manager's private office at the back of the shop, centred behind the counter, behind a fingerprint door, with the shift lead's desk right outside it so the crew stays together and floor space is saved (`data/access.ts`). The owner and their bosses walk in; anyone else knocks, and the manager answers by whether they are at work and by temper (come in, make it quick, not now, by appointment only). Staff below never go in. Owner, director and division-head offices come with the penthouse. Cyberpunk sound and neon ambience should grow over time.
- **Building care:** the look follows maintenance (`data/upkeep.ts`): work orders pile up daily, the maintenance crews clear them, and the lights and neon follow. Cared-for: bright, warm, inviting. Neglected: the lights fade and magenta and cyan neon flickers around the player; more neon means more work to do. Players' work will count against the backlog once jobs feed it.

### Sim design decisions (user, Dec 16, part 10)
- **Lifts and stairs are a priority.** Lift timing is real (`data/transit.ts`): the cars sweep the floors on the real clock, you wait for one, then ride in real time. Stairs reach up to four flights, a quarter heart per flight. The service elevator is open to anyone.
- **Six lifts through the center of the floor** (`data/core.ts`): three on the north side, three on the south, doors facing each other across the lift lobby, which is the concourse running through the middle. Stacked at the same spot on every floor, lobby included. The old west-end lift core is gone.
- **Real space rule:** the floor plate is all the real estate there is. Every room, wall, shaft and space must be actual tiles on the plate; nothing may exist only because a cutscene, a fog, a zoom or a close-up hides what is behind a wall. The core takes its tiles (lift shafts, stairwells, restrooms, storage, service lift, the power riser and the water riser), so the space left for suites is smaller. Built: the core blocks and their walls. Still to do: restrooms, storage and risers with interiors and content; every other room that is currently only implied.
- **Walls are absolute and hollow:** between building walls run pipes, electrical, air vents and lighting (data already has `wallServiceCavityM`). Service crews reach them through hidden corridors and floors. The power station and water station are vertical risers from the top to the bottom of the building (top of the core is the north and south band: power riser north, water riser south). Not built yet: wall cavities, secret service corridors, riser interiors.
- **Opening screen** now reads "Welcome, stranger. It's getting dangerous out there." (centered).
- **NPC portraits (user):** no border, more realistic, blinking, moving hair, personality. Built: no borders; each person blinks on their own rhythm (sometimes twice, nervous faster, mad rarely), glances around, moves the mouth while they talk, hair sways (`personalityFor`, `blinkAmount` in `data/portraits.ts`). Still to do: take more hints from the videos he sent (expressive eyebrows, head tilt, breathing), richer shading for realism.

### Sim design decisions (user, Dec 16, part 11)
- **Character choice** is a standing, rotating bust (no walking figure). Three bodies: SALARYMAN, SALARYWOMAN, REPLICANT (the third race; rare in the building, meets prejudice, intrinsic power is replicant-only). Three factions: OUTLANDER, SUIT, CITIZEN (names as the user gave them). Each faction gives a backstory, a skill bonus, a penalty, and changes how people treat you and what they say (`data/origins.ts`: `FACTIONS`, `manner`, `startStats`). Advantages and disadvantages apply to NPC treatment. Built: stats, shopkeeper opening line, saved origin. Still to do: faction effects on prices-neither (never), security attention, other dialogue, replicant look in the world, replicant intrinsic power, clothes changeable in the SUITCASE, a richer backstory per faction.
- Women carry a purse, not a briefcase. Briefcases, purses and backpacks are bought items that raise what you carry (POCKETS).
- No repeated words on screens ("registration" and "register" must not both appear). Keep copy short. Menu and button backgrounds are always dark (set inline).
- The player may be the owner of an org: the work screen reads "WHO ARE YOU WITH?" and lists the org with the title (OWNER).

### How to build it
- **Content in data files:** rooms, floors, NPCs, dialog, portraits and items go in data files (e.g. JSON), separate
  from the rendering and game-loop code. That way a future Steam/Godot version can reuse them, and players could mod them.
- Build in thin vertical slices: get one working and tested on PTU before starting the next.
- After each slice, open PTU in a browser (Playwright) and play it to confirm it works. Don't rely on reading the code.

## Working rules
- Ask before deleting files, changing deployment or DNS settings, or anything touching PU.
- Commit each working step with a clear message.
- Keep secrets out of the repo. No `.env` in commits.

### Sim design decisions (user, Dec 16, part 12)
- **TERMINAL LINK** replaces the MENU button: an icon-only shortcut that opens the status a terminal would give (hearts, cash, bank, net worth, debt, time, floor, org, job, voucher) as icons and numbers. Inside: BACK TO WORK, one SETTINGS section with sub-groups (SOUND, GRAPHICS), and BUSINESS for fictitious businesses (Picasso is the real business and PABLO CORP at once). No new game and no quit: it is an MMO and you are already in the widget.
- **Fiat bar** in the HUD drops down the same status board.
- **Minimap:** black, bordered, centered at the bottom, you in the middle, everyone on the floor live. **POCKETS:** round icon slots at the bottom right (primary larger), original icons, no words.
- **Furniture and exits** on every floor: sofas, coolers, bins, directory, green EXIT signs over stairwells, emergency stair doors at both ends. Lobby gets a lounge and a security desk by the street door.
- **Desktop mouse:** left click uses, right click fights (slow fighting stance); only touch screens tap to walk. Worker walking pace is slower; diagonals take longer per step.
- Still to do: NPCs are not in the world yet (roster is data), faction effects on prices never, fighting itself.

### Sim design decisions (user, Dec 16, part 13) — lobby and floor layout (approved plan)
- **Square plate, entrance on the SOUTH.** Street doors at the south wall. Say "elevator", never "lift" (American English).
- **Center:** six public elevators with a ring walkway around them. Suites sit on the west and east sides; none behind the elevators.
- **Suites are long and shallow:** the door and glass wall are the long side, facing the walkway. Only the entrance wall is glass; the other walls are solid. Half the old suite size, and every trade has its own interior layout.
- **Lobby units (south to north; occupied spaces sit toward the front, vacant ones toward the back):** west side ELECTRONICS showroom (SW corner), BANK (Banco Ombra, teller), SHADOW SPACE (real estate), FOR RENT x2. East side FURNITURE showroom (SE corner), small RESTAURANT (Common Table 67), FOR RENT x3. The four units a side are equal in size; walls between units are one tile thin. The showrooms have a solid glass front facing the street for light and open to the walkway only, never to the street. Brand names for the two showrooms are still open.
- **SHADOW SPACE** is the real estate company's name (replaces "Pablo Corp Real Estate" everywhere).
- **Existing shops move down:** Furniture (Mezzanine), Office Equipment (Floor 3), Banco Ombra and the real estate office (Mezzanine), Common Table 67 move to the lobby; their old suites become rentable. No duplicates.
- **Reception** sits just inside the south entrance and holds CLASSIFIEDS. ATMs are small machines (BANCO OMBRA); VEND KING machines and payphones sit along walls often. Staff (security, elevator crew, engineers) work and rest in the basements.
- **Back of the building (two walls, a corridor between):** the back rooms sit against the north wall: stairwells in the NW and NE corners (about 40% smaller than first drawn), two service elevators (separate, twice the size of a public one), restrooms signed HOMMES and FEMMES in the middle. Their doors open south onto a shallow back corridor, which is bounded by a second wall. One opening from the lobby, beside the restrooms, signed STAIRS / EXIT, leads into the corridor. Nothing blocks the shops.
- **Windows:** lots of them along every outer wall for light.
- **Each room is its own scene** (inside a room you see only that room); music is per room if it has a radio.
- **HUD:** the vertical tower map is small, black and bottom left; the minimap stays centered at the bottom.

### Sim design decisions (user, Dec 16, part 13)
- **Map:** delete the square per-floor minimap from the HUD. Keep only the **vertical map** (the whole tower, 69 floors). It follows the character up and down the building, and it is centered inside its container at the bottom left. The per-floor map is an option inside the vertical map: a toggle on the vertical map opens it and adjusts it from there. It is not a separate always-on square.

### Sim design decisions (user, Dec 16, part 14)
- **POCKETS:** the weapons shell (the slot look) is the better design, keep it. Add a quick key to switch between the two slots (primary and secondary). Whichever slot is toggled always appears in the player's hand, and the held item can be used, thrown, dropped, set down, drunk and so on, by item type. There must be an option to **put the item away** (hands empty). A drawn weapon is alarming around people in the workspace, so putting it away matters (NPCs react to a visible weapon). Exact key and phone gesture still to name with the user.

### Sim design decisions (user, Dec 16, part 15) — Toru Utsumi (easter egg)
- **Toru Utsumi** is a salaryman in a suit who quit his corporate job long ago and just dances in the building. Pablo likes him, lets him dance, and gave him a small apartment on a higher floor (floor 52, planned). He is decoration: no job, no wage, works for tips.
- Routine (`data/toru.ts`): sleeps in his apartment in the morning, dances in the Pablo Corp offices often, enjoys the lobby, and rarely visits someone's office as a guest.
- Signature dances (working names, user to rename): The Shuffle, The Sway, The Twist. He dances at every stop. The player can dance with him from his dialogue and he copies the player's dance. Tip is ƒ20 from cash.
- Look is an assumption until the user describes the video: rumpled gray suit, loosened magenta tie.

### Sim design decisions (user, Dec 16, part 16)
- **TERMINAL LINK** is a dropdown under its button (like the fiat board), left-justified, not a full window. **The tower map is hidden by default**: M key on desktop, TOWER MAP in the terminal on mobile. (This replaces the "vertical map always at bottom left" notes.)

### Sim design decisions (user, Dec 16, part 17)
- **Keyboard in conversations, like a terminal:** up/down (or W/S) move the highlight, Enter picks, 1-9 pick directly, Y picks the first answer, N the last, Esc closes. Click and tap still work.
- **Terminal challenges** (`data/challenges.ts`): the hardest jobs (wage ƒ140+) ask for a short code at a terminal before paying: a sequence, a cipher, or a password rule. Three tries. Solving pays a +50% fiat bonus; failing still pays the base wage. The aesthetic: work, and get rewarded in cold hard fiat. Feature name pending (ask the user; not yet named).
- The tower map hides while the fiat board is open so they never collide.

### Sim design decisions (user, Dec 16, part 18)
- **Controls (desktop):** Shift runs, Ctrl kneels (X also), C sneaks, Space jumps.
- **Every menu and board is ASCII-style** (`ui/AsciiFrame.tsx`): black, monospace, framed in box-drawing characters. No cream or web-page panels anywhere in the sim.
- **Payphone:** pay ƒ5 a call from cash, or free with a CALLL HOME or PABLO PRIME plan (admins are grandfathered in). Testers, moderators and admins (approved testers, approved devs, admins on the site) get ƒ10,000 cash, once (`data/staff.ts`; raised from ƒ1000, earlier grants are topped up).
- **Wall machines** (cash machine, vending machine, payphone) face away from the wall, into the room.
- **Machines need not stand along a wall:** they can be back to back, dressed with plants, storage lockers or a postal service. **Postal service (name pending, ask the user):** NPCs and players send items and packages around the building, and you can watch NPCs deliver them. Not built yet.
- **Core layout:** the six public elevators sit in two banks, west and east of a north-south aisle, doors facing each other. Walk in from the street and you see elevators on both sides, with the STAIRS / EXIT corridor straight ahead at the back. The street entrance is 24 tiles wide.

### Sim design decisions (user, Dec 16, part 19)
- **Public elevators have no doors:** open cabins you walk into. The elevator banks are thick enough to hold the cabins and the people inside; the other side of that thickness (the outer faces toward the ring walkway) is where VEND KING, BANCO OMBRA and payphone machines live, with plants between, facing away from the wall (`coreMachines` in `data/tower-floors.ts`). Machines can also stand on other back walls.

### Sim design decisions (user, Dec 16, part 20)
- **Floor plans:** one 229x229 plate (shrunk 15%, 15%, then 5%, Dec 16), same walls, core and corridor everywhere. Every floor follows the lobby plan (user, Dec 16): four suites plus a large corner suite each side, 10 suites. Only the lobby has reception.
- **Lobby shops:** west Electronics (corner), Banco Ombra, SHADOW SPACE, 2 for rent; east Furniture (corner), Common Table 67, 3 for rent. Their old upstairs suites are vacant (`MOVED_TO_LOBBY`).
- **Elevators:** you step out in front of the car you rode. Ride time is fixed by distance (you are already inside). The ride screen shows riders and capacity (never full yet). Service elevator is open to anyone. Live floor numbers above every car; the elevator board pops up at the top of the screen near the banks, no clicking.
- **Passing out:** you wake in a clinic bed on the Mezzanine; black screen with a growing flower while the 15-minute lock runs.
- **Credit score** drops 3 points an hour while in debt, recovers 1 an hour when clear; saved; sets the APR.
- **Banco Ombra collector:** a player in debt with no payment plan is found by an agent who steps out of an elevator and walks up to them, offering the plans (back in an hour if ignored).
- **Pablo Corp income:** the owner (Picasso/Pablo org, title Owner) banks the tower's net profit hourly.
- **TERMINAL LINK** is the portfolio (businesses, property), not a repeat of the fiat board. You need to rent or buy a suite at SHADOW SPACE for an office, desk and terminal.
- **POCKETS:** tap the selected slot again (or R; 1/2 pick a slot) to use the item. Water restores half a heart, leaving an empty bottle.
- **Compass** at the bottom center turns with the camera; the needle shows facing.
- **Directory:** boards in the lobby (by the street doors) and by the back corridor on every floor list each floor's businesses and vacancies.
- **Restroom signs** (HOMMES, FEMMES) hang off the corridor wall like street signs.
- **Phone vs desktop:** one build, two layouts picked by device (touch with no hover = phone). Conversations done; HUD and menus next. Light polished floors, no grid. FPS meter (setting). Input is locked to the game (Tab, gestures, overscroll).

### Sim design decisions (user, Dec 16, part 21) — fighting
- **Melee first, then guns, knives, bats.** `engine/combat.ts` holds the weapons table (fists, notepad, knife, bat, pipe; pistol stats ready, shooting not built), hit points by role (quarter hearts; the player's are stamina), guard (a quarter of the damage), knockdown (25 s on the floor, back up at half health, anger gone), and NPCs who fight back (security, collectors, crew) or flee (everyone else).
- **Controls:** desktop right click strikes (hold the right button to guard), G strikes, hold B to guard. Phone: FIGHT button, tap to strike, hold to guard. The held POCKETS slot is the weapon.
- **Law:** throwing the first blow within sight of security (25 tiles) is fined: ƒ250 a time, rising, up to ƒ1000 (involuntary, so it can become debt).
- **Collectors** carry notepads and sometimes open with a swing (more likely after "Not now" or with bad credit).
- **Restrooms** (user, Dec 16): stalls along the back wall. Using one is a real 5-minute break (black screen, countdown) that brings back a heart; leaving early gives the share sat out.
- **Radar:** a round white radar (bottom left on desktop, top right on phone) shows people (red when hostile), exits in green and businesses by color. Tap it (or M) to expand it with the whole tower beside it.
- **Shop doors** are five tiles of sliding glass that glide open and shut. Room changes fade in like fog. FOR RENT signs let you rent or buy the suite on the spot (or at SHADOW SPACE).
- **The view survives a remount** (going full screen): floor, position, zoom and camera turn are kept.
- **Critical services sit right off the elevators** (user, Dec 16): Lumen Care Clinic and the Hostel take the middle west suite of their floors, the pharmacy the middle east one (`at` in `data/shadow-tower.ts`).
- **Art and motion target (user, Dec 16):** the @ansenjeo ASCII MMORPG. Copy his natural player movement and action animations and his fine, dense letters. His world is moonlit and too dark; SALARYMAN is indoors under artificial light, so keep it bright. Done: 4 px cells (3.5 on phones), bodies glide at walking pace between tiles and turn smoothly, swings wind up, snap through and recover.
- **Power and disasters** (user, Dec 16; `data/power.ts`): the city grid feeds the tower, backup generators in B1 carry it on diesel when the grid drops (about 1 hour in 30, up to 25 minutes), and a disaster (fire, flood, blackout) hits one floor about 1 hour in 25 for 20 to 45 minutes until Disaster Response (B3) clears it. A dark floor drops to emergency lighting and its elevators stop (stairs still work). The same for every player at the same moment. Still to do: crews walking out to fix it, generator rooms you can visit, fuel deliveries.
- **Wayfinding instead of a compass** (user, Dec 16): NORTH, SOUTH, WEST and EAST HALL signs hang from the ceiling on every floor. The HUD compass is gone; the tower map sits beside the radar all the time.
- **Seeing and hearing other rooms** (user, Dec 16, Metal Gear Solid in mind): rooms you are not in sit under a slow haze, never black. Near rooms and rooms seen through glass are clearer; far ones thicker. Sound should follow the same rule (muffled through walls, clearer through glass and open doors): not built yet.
- **Vacant suites are locked.** A keycard comes with a lease or a purchase. A SHADOW SPACE tour (free, from the FOR RENT sign or the SHADOW SPACE list) unlocks the suite for 10 minutes and an agent waits at the door.
- **Performance rule:** walls never cast shadows (thousands of tiles); one shadow-casting light; only people and furniture cast.
- **No briefcase in hand at the start** (user, Dec 16): it waits beside your hostel bed; pick it up and it goes into POCKETS. The FPS meter is off by default (SETTINGS > GRAPHICS), shown top right on a black chip.
- **Credit** (user, Dec 16): new debt is reported at once (−20, and −1 per ƒ50 owed). Open debt with no plan: −8 an hour. A payment plan slows it to −1 an hour; each missed installment −15. Debt-free: +1 an hour.
- **SUITCASE and POCKETS** (user, Dec 16): purchases go into the SUITCASE (I key or the case button by POCKETS). From there an item goes into a slot; the old one goes back in the case. Carrying a BRIEFCASE adds four hidden slots (keys 3-6 or the keypad swap them into your hand). Tea and snacks are eaten from a slot.
- **ATM** (user, Dec 16): deposit or withdraw any amount (typed or 20/100/500/1000), pay debt outright to stop interest, or pay a plan off early for what is left of the principal (the rest of the interest is skipped, credit +25).
- **Death** (user, Dec 16; `data/body.ts`): stamina only knocks you out; the body kills you. Parts (head, neck, torso, arms, hands, legs, feet) and organs (brain, heart, lungs, liver, kidneys) run 0-100, plus blood, bleeding and poison. Causes: blood loss, blunt force, broken neck, poison, organ failure, natural causes. Blunt hits bruise and break, knives and guns bleed, hits can reach the organ behind. Killed: you drop 10% of carried cash where you fell (+1 point per earlier death, so keep money in the bank), are revived in the Lumen Care ICU (ƒ2000 bill, 30-minute lock; assumption, change if wrong). The SUITCASE has a BODY tab: figure colored by health, organs, blood, and conditions (bleeding, poisoned, broken arm, limping, thirsty, hungry, tired, sleepy). A hurt striking arm hits weaker. Still to do: limping slows walking, bandages and pharmacy items, poison sources, NPC killers (competitors, mafia), detectives, Pablo's suits.
- **Money** is held to the cent: what you hold rounds down, debt rounds up, and the fraction goes to the bank (Pablo Corp owns Banco Ombra).
- **Looks:** slim flat lapels, smoother bodies. The REPLICANT dresses casual (charcoal top, dark jeans, pale sneakers).
- **Suites near the middle** (user, Dec 16): an inner row of suites fronts the main walkway (glass at x 85 and 143), a service walkway runs behind them (x 37-43 and 185-191, open to a cross hall along the north), and an outer row of suites against the windows opens onto it. Six suites and a corner suite per side in the inner row, six per side in the outer row: 26 a floor, lobby included. Lounges sit north and south of the elevators.
- **Dialogue skill checks** show what you have ("HANDS 3 · YOU HAVE 1") and a lock when you don't meet them. The murmur stops when the line finishes typing.
- **Layout v39.5** (user, Dec 16): the service walkways wrap round: a cross hall along the north and a south hall link them to the main walkway. No giant corner showrooms: eight rows of inner and outer suites a side, four back-corner suites beside the back strip, and a row of small suites along the south wall (the lobby keeps its middle open for the street doors). 44 suites a floor, 42 in the lobby. The back strip is half size (rooms 10 deep, corridor 6, restrooms with two stalls, centered x 57-171).
- **Layout v39.7** (user, Dec 16): a west-east hall (y 113-117) runs through to the elevators and splits each side's eight rows into two sets of four. The inner suites' fronts are staggered (step back toward the middle) so the walkway opens into a diamond around the elevators. Corner lots are cut into four small lots each. 52 suites a floor. Floors 2 up to the top all use this plan; the top floor is Pablo Corp's office, the owner's office (not built yet).
- **Items:** one tap on a POCKETS slot uses what is in it; purchases go to an empty hand first, then the SUITCASE.
- **Leasing rules (user, Dec 16, to build):** suites can come furnished for extra cash (ask the agent or the FOR RENT sign); renting needs a credit score target and a business (fictitious or real), except a home (domicile), which is only above floor 10, never in the lobby. With no business the player must look for work or start one, and that workflow must work. Front suites get windows out the back and an emergency exit (employees only, or everyone during an emergency). Disasters to prepare for: power, earthquakes, floods, fire.
- **Payphone line** (user, Dec 16): one public number, +1 562-662-8223, shared by the Payphone in CALLL HOME and the payphones in the SALARYMAN sim. Calls placed from either send `line: "payphone"` to `POST /api/twilio/call`, which then dials from `TWILIO_PAYPHONE_NUMBER`. The dial pad is the sim's existing ASCII payphone panel (user, Dec 16): wire its call button to this line, and reuse the same ASCII dial pad for the CALLL HOME Payphone. Calls to the number ring Alex's account for now (live and test). Still to do: the ƒ5-a-call charge for players without a plan.
- **v39.8** (user, Dec 16): every corner room is split in half by a wall so each half sells on its own (the end suites of each block of four, the outer corner suites, the back-corner and south-row rooms beside them): 76 suites a floor, 74 in the lobby. Half-height suites have no back office, just a counter and keeper. Critical services are consolidated low: the Hostel and Public Lockers moved down to the Mezzanine (02) beside Lumen Care Clinic and Third Shift Pharmacy; the lobby keeps the bank, SHADOW SPACE, Common Table 67, Electronics and Furniture.
- **v40.0** (user, Dec 16): the corner rooms are now cut front to back instead: in the rows at each end of a block of four, the front half keeps its door on its walkway and the back half gets its own door on the other side (inner suites: the service walkway; outer suites: the hall beside them). Still 76 suites a floor. Store signs: every occupied suite has its name lit over the door; the ceiling is deeper (walls 4 high, was 3) to fit them.
- **v40.1** (user, Dec 16): every company that can moved down to the lobby, Lumen Care Clinic included (you wake in the lobby clinic now); the Hostel and second shops of a trade already in the lobby sit on the Mezzanine; floors 3 and up stand vacant. Occupied suites have a real back-of-house wall with a STAFF ONLY door (locked; pick it with a LOCKPICK and tech, force it with a crowbar, pipe or bat and strength; bare hands rarely; F on any locked door no longer opens it), a countertop two tiles forward of it with a worker's path between, a gap where the keeper serves, and stools for food and drink trades. Portfolio tiles have plain labels (STAFF, SHOPS & CREWS, TAKEN IN TODAY, PAID OUT TODAY, PROFIT TODAY, PROFIT MARGIN, 1 BITCOIN IN ƒ, PRICE LEVEL) and short numbers. "OWNER · SAAS SERVICES" for the real business, "OWNER · SHADOW TOWER" for Pablo Corp. Menus sit in the gold signature container with a padded title; the map, radar and POCKETS share one height line (124).
- **v40.3** (user, Dec 16): no repeated trades: the second Antique and Phone shops are closed. All 38 businesses, the Hostel included (its beds and your briefcase too), are in the lobby (74 suites, 36 left to rent). Floors 2 and up stand vacant, ready to rent.
- **Levels and hearts** (user, Dec 16; `data/progress.ts`): XP from playing (5 per active minute) and from pay (1 XP per ƒ earned from jobs); each level needs 20% more (100, 120, 144…). Every level adds one heart (5 at level 1), filled on the spot; the heart row grows to the right. A replicant mechanic packs ten hearts into one blue artificial heart (same capacity, cleaner HUD) for ƒ100,000 (cash then bank, never debt), from the BODY tab of the SUITCASE. At level 7 the mechanic turns up once and gives one free, to advertise the trade. Name of the mechanic's shop still to ask. Lots of money-making opportunities are needed to afford them.
- **TERMINAL LINK hub** (user, Dec 16): INVENTORY (opens the SUITCASE), BODY & STATS (the SUITCASE body tab: level, XP, hearts, body), SKILL FILE (the body stats and the file cabinet, one folder per industry from `BUSINESS_INDUSTRY_GROUPS`, 0/20 each; placing skill points comes next), WARDROBE (clothes, hair, body modifications: not built yet), TOWER MAP, SETTINGS. Food and drink in the SUITCASE have a USE button.
- **Floor-plan radar** (user, Dec 16): the round radar now shows the live floor plan (walls, doors) around you, turning with the way you face, inside a glass lens (the plan bends near the rim, a highlight on the glass). Tap it to switch between two zooms (close and wide). Dots are people for now; they become the live NPCs and players (players look different and carry names). Only exits keep a marker. The tower panel beside it still cycles its views. Note: suites can be merged by construction later, and the plan follows the walls, so merged suites will show as one.
- **Surveillance tower map (to build):** its own page, a vertical view of the tower and a detailed overhead of any floor. Back rooms and private offices are hidden from players but shown to moderators and admins (who is back there); security searches without warrants.
- **The bell and errands** (user, Dec 16; `data/errands.ts`, `ui/SimBell.tsx`): the widgets are run by the tower's own shops. The sim polls the app's notifications; each one becomes work a shop did for you (calls: Phone; campaigns: Radio; tickets and dev tasks: Mender-9 Terminal Works; jobs: Public Workspace; org changes: Meeting Room; money: Banco Ombra; reviews: School; files: Public Lockers), with a short story. Live ones chime. From a story: WATCH THEM (the camera travels to the shop's head worker; any key, tap, wheel or real mouse move brings it back) or WAYPOINT (a magenta marker on the radar, pinned to the rim when off it; cleared when you arrive). The shopkeeper remembers you ("About the job you did for me"). Bell sits left of TERMINAL LINK; the FPS chip moved left of the bell.
- **The 11 jobless** (user, Dec 16): the staff of the two closed shops are out of work, not deleted; they find work, start a business, beg or turn to crime, with AI-run backstories (to build).
- **Walk** (user, Dec 16): a business walk: upright, efficient stride, arms close and swinging from the shoulder with the forearm lagging, shoulders countering the hips, soft bob, head level. Shoulders moved into the jacket.
- **Brands** (user, Dec 16; `data/brands.ts`): every shop has a brand name, tagline and a logo drawn in code (shape, two colors, a glyph), shown on its lit sign, in conversations, the bell and the directory: VOLTAGE ALLEY (Electronics), HAUS NOIR (Furniture), TIDEWATER 9 (Fish), SIGNAL & SONS (Phone), SMOKE & AMBER (Liquor), IRONCLAD TOOLWORKS (Tools), AURUM EXCHANGE (Jewelry and gold), STEEP (Tea), SAVILE 69 (Formal Clothing), LAST & LEATHER (Shoes), TONE ROW (Music), SILVERBACK MIRRORS (Mirror), HALO LIGHTING (Lighting), NIGHT OWL CAFE (Cafe), RELIC & RUST (Antique), 33 RPM (Record), DOG-EAR BOOKS (Book), LOCKBOX (Public Lockers), NEON NOODLE (Restaurant), STATIC TV (TV), DEEP SLEEP (Mattress), BUNK 69 (Hostel), GLOSS (Salon), STRAIGHT RAZOR (Barber), RED LIGHT STUDIO (Music Studio), NIGHT SCHOOL (School), PIGMENT (Art Supply), THE ROUND TABLE (Meeting Room), HOT DESK (Public Workspace), QUIET HOURS (Study Hall), WILD BLOOM (Flower Shop); names the user already gave are kept (SHADOW SPACE, BANCO OMBRA, COMMON TABLE 67, LUMEN CARE CLINIC, THIRD SHIFT PHARMACY, MENDER-9 TERMINAL WORKS, SHADOW TOWER RADIO). The user can rename any of them.
- **Listings and leasing terms** (user, Dec 16; `data/listing.ts`): every FOR RENT sign (lobby included) opens a listing: where the suite is and which door it has, size and shape, foot traffic, what it suits, rent per day and per square meter, how long buying pays back, zoning (business only below floor 11, homes above floor 10), and the terms. Lobby suites are rentable now (priced from their floor area, at a premium), and suites whose business moved to the lobby are for rent. SHADOW SPACE enforces credit 600+ and a business (an org) to rent or buy. No potted trees in the halls.
- **Energy on the radar** (user, Dec 16): your bed (B, where you last slept), Lumen Care Clinic (+) and the Hostel (H) are always on the radar, pinned to the rim when far off; restrooms (WC) and water (coolers and VEND KING) show when near. Letters stay upright as the radar turns. The pass-out screen says the clinic is in the lobby.
- **Light theme fix:** the app's light theme no longer repaints SALARYMAN's black panels cream (the `bg-black` override in `index.css` now skips `.salaryman-sim` and `.salary-1999`).
- **Faces** (user, Dec 16): no two people share a portrait. Each person has a bone-structure seed (`seed` in `PortraitSpec`): face width and length, jaw (round, square, narrow), eye spacing, brow height, nose, mouth width, facial hair (mustache, stubble, beard) and long hair, on top of skin, hair, clothes and accessories. Hats only on crews (hard hats) and lobby staff (caps); shops and services go bareheaded or in glasses; the clinic and pharmacy wear white coats.
- **Lumen Care Clinic** (user, Dec 16; `clinicProps` in `data/tower-floors.ts`, `data/medicine.ts`): a waiting room up front (sofas, chairs, a low table, VEND KING, BANCO OMBRA machine, payphone, water cooler), the medicine counter, and the ward behind an unlocked door: ten curtained beds along both walls and the doctors' desk. The counter sells an IV DRIP (ƒ150: a ward bed, 90 seconds on fluids, hearts full; pull it early for a share) and medicine: ELECTROLYTES, STAMINA TABS, STEADY (work tires you half as fast), FOCUS (+25% XP), IRON SKIN (half damage), BANDAGE (stops bleeding). You wake in the first ward bed after passing out.
- **Gait** (user, Dec 16): legs turn over with the ground actually covered (no gliding). Walk, jog (Shift), tired (low hearts, or tired NPCs: short slumped steps, head down) and sneak each have their own stride and swing.
- **Character screen** uses the same living ASCII portraits as the NPCs (SALARYMAN, SALARYWOMAN, REPLICANT); the faction sets the expression.
- **Machines** (ATM, VEND KING, payphone) are lit from above so they read in the overhead view.
- **Heart points** (user, Dec 16; `data/effects.ts`): every heart holds 1,000 points. Food, drink and medicine regenerate over time instead of all at once: water 12 points a second for 30 seconds, a cooler sip 6/s for 20 s, tea 8/s for 40 s, a snack 10/s for 45 s, ELECTROLYTES 20/s for 50 s, STAMINA TABS 25/s for 80 s. The hearts fill smoothly as it runs. Speed perks (soda, beer) are still to come.
- **Water coolers** are not in the halls: they belong in offices and cost about ƒ3,000 (to sell in the furniture shop). The clinic keeps one in its waiting room.
- **Speed** (user, Dec 16): walking is a stroll (0.34 s a tile), Shift is a jog (0.24 s a tile), sneaking 0.5 s. Faster only with perks.
- **Store signs** read at any zoom: each lit name sign also gets an overlay with the brand's logo and name in real text. Lobby shop names show correctly when you walk up (they used to say VACANT).
- **POCKETS** discs are forced solid black by a CSS rule (`.sm-pocket`) and respond to a click as well as a tap.
- **Supply (to build, user, Dec 16):** nobody sells anything yet. The basements supply the shops: B1 the warehouse dock (import and export), stock carried up the service elevators to each shop, and shops sell what they stock.
- **Every shop sells** (user, Dec 16; `data/trades.ts`): each trade has its own welcome lines, its own ask (the first answer in the conversation) and its own stock: food and drink that regenerate hearts, speed perks (SODA, BEER, COFFEE, ESPRESSO: you walk faster for a few minutes), books and classes for XP, desk and room hours for FOCUS, tools (LOCKPICK, CROWBAR, PIPE, BAT), office goods (WATER COOLER ƒ3,000, DESK, SOFA), gifts and wardrobe items (clothes wait for the WARDROBE). Banco Ombra opens the teller, SHADOW SPACE the listings, the clinic and pharmacy the medicine counter. Bunk 69 (Hostel) sells nights (ƒ25, or ƒ140 a week); the free 7-day voucher still comes from reception. For now stock is endless; the basement supply chain will fill and empty the shelves.
- **FIX & FLUX** (user, Dec 16) is the brand of Terminal Repair, which replaces the old name Mender-9 Terminal Works (an old PABLO DECK name): repairs, cables, lockpicks, and the bug-fix and dev-task errands.
- **The bell shows only the player's own business.** Automatic error reports and system, admin and debug notices never become errands (`isPlayerNotice` in `data/errands.ts`), and old ones are cleared from the saved list.
- **BODY & STATS** opens just the body (titled BODY, no CASE tab).
- **Taking a suite** (user, Dec 16): every vacant suite can be rented (one day up front, then by the hour), leased (30 days up front at 20% off, then day by day) or bought (no rent ever). SHADOW SPACE checks credit 600+ and, below floor 11, a business; homes on floor 11 and up need no business. One suite at a time for now, and the panel says so instead of doing nothing.
- **Sitting** is relaxed: arms close, forearms on the thighs (no arm held out), a slight slouch, slow breathing, a glance around.
- **NPCs never walk in place:** one that cannot get anywhere for about two seconds (a shut door, a wall, someone in the way) gives up on that stop and heads for the next.
- **Mara Chen** (reception) lives in the staff quarters on floor 11 (was an apartment on 12, now left for players); she points new arrivals to Bunk 69 in the lobby.
- **Waypoints for finding things** (user, Dec 16: "this place is so big"): tap any lobby business on a directory board, or ask reception ("Where is everything?", "Show me the way.", "Mark the clinic for me."), and it is marked: a magenta beacon over the place with its name and distance (pinned to the screen edge when off screen), plus the marker on the radar. It clears when you arrive.
- **The front desk works three shifts** (`data/front-desk.ts`): Mara Chen 6 AM-2 PM (apartment on 12), Yuki Lopes 2-10 PM (Bunk 69), Mira Park 10 PM-6 AM (the hostel on 14). Whoever is on shift answers, with their own face and home.
- **Smoother walking:** the body moves at the pace the sim is actually stepping (measured), so it travels evenly instead of lunging to each tile and stopping.
- **Calmer NPCs:** people stay 8 to 40 seconds at each stop; the systems engineers work at their panels instead of pacing two tiles back and forth.
- **Friendlier 3D faces:** eye whites with small irises (no black slits), thin relaxed brows, soft rose lips.
- **Rugs** each sit at their own height so overlapping rugs no longer flicker in stripes.
- **Skill points** (user, Dec 16; `data/skills.ts`): one per level past 1. In TERMINAL LINK > SKILL CABINET (renamed from SKILL FILE / file cabinet), tap + on a body stat (up to 10) or an industry folder (up to 20). Permanent for now; saved on the device.
- **Banco Ombra teller** (user, Dec 16; `data/banking.ts`, `ui/BankPanel.tsx`): "I need the teller." opens the bank: everyday banking (the cash machine), LOANS (limit by credit: none below 600, ƒ500 at 600, ƒ2,000 at 680, ƒ5,000 at 740, ƒ10,000 at 800; pledging valuables like gold, watches, coins adds 70% of their value and cuts the APR by a third; the bank holds them until it is paid and keeps them on default; repaid in 4, 8 or 12 hourly payments), and the BANCO OMBRA CARD (credit 620+, limit half the loan limit) or a SECURED CARD (deposit ƒ100/250/500 = limit) for starting over. The card pays at counters when cash runs short; unpaid balances grow 1.5% an hour. Credit: +3 per on-time loan payment, +25 paid off, +5 card cleared, −2 an hour over 80% of the card limit; a loan does not cost the −1/hour a debt plan does.
- **Walking, not skipping:** longer strides, slower cadence, low knee lift and almost no bounce when walking; the jog lifts the knees and bounces a little.
- **Street doors and lockdown** (user, Dec 16; `data/city.ts`): the street exit reads EXIT TO [CITY], where the city is the player's own (from the device time zone, e.g. Asia/Bangkok -> BANGKOK; the player can type their real city at the doors). The city is on lockdown: the police order everyone to shelter in place, so the doors stay shut and everything needed is inside.
- **No walking in place after stopping:** the stride settles to the nearest feet-together point instead of unwinding through every step taken (that made people at rest, like the receptionist, look like they were walking).
- **POCKETS discs** also draw their black fill as an SVG circle behind the icon, which page styles cannot strip (the CSS background alone still showed see-through on the live page).
- **Fighting stance** (right click) is a boxer's stance: feet a little apart, knees soft, elbows in, fists at the chin (no arms in the air). The guard drops on any right-button release, leaving the window, or switching away.
- **ADDRESS BOOK** (user, Dec 16; `data/places.ts`): in TERMINAL LINK, name the spot you stand on and save it; tap a saved place for a waypoint back to it (other floors say to take the elevator); ✕ forgets it. Saved on the device.
- **SHADOW SPACE listings** (user, Dec 16: "are these actually available?"): the list shows only free suites (with a count), each as a card with where it is, size and shape, foot traffic, what it suits, and rent, 30-day lease and buy prices; SHOW ME marks its door on the map, TOUR lets you in, DETAILS opens the full listing (rent, lease, buy, tour, show me).
- **Property prices** (user, Dec 16): suites are quoted by the month and to own: TO OWN ƒ… and RENT ƒ…/MONTH (thirty days of the daily rate, first month up front, then it rolls on). The SHADOW SPACE list is sorted cheapest to own first. The 30-day discount lease is folded into monthly rent.
- **Notices are readable:** every message sits on a dark, gold-edged plate below the HUD and stays up longer for longer messages. A tour also marks the suite door on the map.
- **Staff grant** raised to ƒ60,000 (user, Dec 16: +ƒ50,000 for testing); testers, moderators and admins who already got ƒ10,000 are topped up by ƒ50,000 the next time they load in.
- **Trash and cleanup** (user, Dec 16, Star Citizen in mind; `data/trash.ts`): DROP (and ✕ in the case) puts any item on the floor where you stand; anyone can pick it back up. People drop litter near the lounges and benches (a piece every few minutes, up to 14 a floor). Bins (green-rimmed, by the lounges, the south lounge and the back corridor) take whatever you hold; every piece of TRASH binned pays ƒ2 and 5 XP, so cleaning is a job.
- **City by time zone** (user, Dec 16): the game names cities by UTC offset; UTC+7 is HUDA CITY (`ZONE_CITIES` in `data/city.ts`). Unnamed zones fall back to the device time-zone city; a name typed at the doors still wins.
- **Fight feel** (user, Dec 16; `engine/combat.ts`): quick follow-up swings chain into a 3-hit combo (×1, ×1.25, ×1.7); the third hit staggers (no swing back for a moment) and shoves the target back a tile. V (or DODGE on phones) sidesteps: blows miss for a moment. NPCs telegraph each swing with a visible wind-up you can guard or dodge. Every swing costs breath (about 20 heart points, more with a bat or pipe). Realistic lethality (user): knockouts from fists, but hitting someone on the floor kills after three hits, and a knife can kill outright.
- **Listing details** (user, Dec 16): price to own and per square meter, monthly rent per square meter, FURNISHED: NO (suites come bare; a furnishing package is about ƒ45 a square meter at HAUS NOIR), and PAYMENT PLAN: YES, a Banco Ombra mortgage: 20% down, 12 or 24 monthly payments at the APR your credit earns, three missed and the bank takes the suite back. The listing has TO OWN (cash) and TO OWN with a mortgage (12 or 24 months). One loan, plan or mortgage at a time.
- **Never locked in** (user, Dec 16): a locked suite door, and a shop's STAFF ONLY door, always open from the inside (locks keep people out, never in). A tour survives a remount (full screen) for its ten minutes. TERMINAL LINK has STUCK? BACK TO THE LOBBY.
- **Shop shelves** (user, Dec 16; `data/supply.ts`): every item has a shelf count (12 for everyday goods, 5 from ƒ200, 2 from ƒ1,000). Buying takes one; SOLD OUT says when the next delivery comes up from the B1 dock. Deliveries arrive every hour (+6 per item up to the cap). Services never run out. Saved on the device until the economy runs on the server.
- **PABLO AI sync** (user, Dec 17): the Pablo tab in Comms and PABLO AI (/pablo) are one conversation and one memory (same server channel). Comms pulls the latest Pablo messages on reconnect, window focus, and every 30 s while the live link is down; Pablo's persona states that they are the same thread.
- **Tower life** (user, Dec 17; `data/tower-life.ts`, `engine/life.ts`): roster people now walk the lobby by the real clock. Up to two crew per shop work along the counter beside the keeper; shift changes (12 AM, 8 AM, 4 PM) walk the outgoing crew to the elevators and the incoming crew from them, each at their own minute over 12 minutes; tiredness grows through a shift (slow, slumped walk) and tired crew take one ten-minute sit-down in the lounges an hour; a few off-duty people rest on the lounge sofas; B1 Shipping and Food Supply carry the hourly restock from the service elevator to three shops and go back down. Talk to any of them for what they are doing and the gossip. Engine: NPCs sit on a free seat at a resting stop, leave the floor at their last stop, path through automatic doors, squeeze past keepers at the counter gap, and back off after a failed path; collision uses a cached solid-prop grid and a heap-based A* (2 ms a tick with 100+ people, was 440). Still to do: apartments and families on floors 10+, NPCs riding the elevators to other floors.
- **Comms header** (user, Dec 17): the Pablo voice slider's percentage no longer runs under the SETTINGS button.
- **Homes and households** (user, Dec 17; `data/households.ts`): floors 11 and 12 are open as the first residential floors (homes are zoned from 11 up; apartments now let by SHADOW SPACE on 11-12, hotel 13 and hostel 14 stay planned). The 35 apartment dwellers form 24 households: married couples (about half marry someone from another unit), families with 1 to 3 children (ages 3-16, never named after a parent), and singles. Each home is a real suite (every third suite from the second, the rest stay for rent): a keyed door only its people open, "SURNAME RESIDENCE" lit over it, a sofa, a low table and beds. Whoever is awake and off work is home, walking around and sitting on their sofa; children are home 7 AM to 9 PM. At shift time they walk out to the elevators; at bedtime they go to bed out of sight. Talk to them (residents and children have their own lines). Still to do: riding the elevator cars with you, a hotel on 13 and a hostel on 14, families visiting each other.
- **Elevator riders** (user, Dec 17; `data/elevator-riders.ts`): the ride screen shows who is really in the car with you: residents of either floor going home or heading out, people whose shift starts or ended within half an hour (busy around 8 AM, 4 PM and midnight), and children in the day. The open cabin (seen from above) fills with them, RIDERS n / 12 counts them, and up to five are named with what they are doing. The same faces hold for a few minutes.
- **Phone buttons fixed** (user, Dec 17: "mobile is not looking like the desktop"): a light-theme rule in `index.css` (`body.workspace-light .salaryman-sim button`) made every sim button transparent with no border, so on phones JUMP, KNOCK, KNEEL, SNEAK, FIGHT, the bell and TERMINAL LINK showed as bare orange text. The rule is gone; sim buttons keep their own black discs and amber borders, the same as desktop.
- **Hotel and hostel floors** (user, Dec 17): floor 13 is the Hotel and floor 14 the Hostel, open on the elevators (`floorLabel` names them; 11-12 read Apartments). The 79 people who can afford a hotel take 69 rooms (ROOM 1301 and up, one guest or two coworkers sharing: a chair and a bed each); the hostel dwellers housed on 14 sleep six to a dorm (DORM A to Q: three bunks down each side, a bench by the door). Same life as the apartments: keyed doors, home when awake and off work, out to the elevators at shift time, into bed at night. 110 homes and 212 people across floors 11-14.
- **Neighbors visit** (user, Dec 17): from 5 to 10 PM about one resident in six on the apartment floors spends the hour at another household's home (they get that door's key for the visit) and says so when stopped ("Just visiting the Novak family.").
- **The out of work** (user, Dec 16 "the 11 jobless", first step built Dec 17): the staff of the two closed shops (Antique, Phone) spend 9 AM to 8 PM in the lobby, checking CLASSIFIEDS and sitting in the lounges, and say so when stopped ("Out of work since RELIC & RUST closed."). Still to do: finding work, starting a business, begging or crime, with their own stories.
- **Staff live small** (user, Dec 17: "make them small for staff, save the space and consolidate; we want players to rent, especially families"): staff homes are packed several to a suite: STAFF QUARTERS A-F on floor 11 (four small homes a suite, each a bed and a seat side by side), the Hotel on 13 in blocks of six rooms (ROOMS 1301-06 ...), the Hostel on 14 in dorms of twelve bunks. 27 suites in all (was 110); floor 12 is left entirely for players. Listings above floor 10 now say what a suite suits as a home: a studio for one or two, a family home (two or three bedrooms) or a shop for the floor's families (corner store, daycare, laundry), or a large family home.
- **Every floor has its own look** (user, Dec 17; `data/floor-styles.ts`): the floor's material and pattern, wall color and neon trim, painted per floor: 01 lobby marble (cyan), 02 Mezzanine terrazzo (amber), 03 slate tile, 04 sage carpet (green), 05 sandstone tile, 06 blue concrete (magenta), 07 teal tile, 11 staff quarters walnut planks, 12 family homes oak (green), 13 hotel red carpet (gold), 14 hostel worn concrete (magenta). Floors without an entry take an office style by floor number. Renamable; the user can pick materials per floor.
