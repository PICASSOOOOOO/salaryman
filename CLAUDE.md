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
- **We are in ALPHA** (user, Dec 17, 2026: "no, we are in alpha"): the badge stays ALPHA; **BETA starts at v100, on live (PU) only; the PTU build always reads ALPHA** (user: "mark beta at 100v", "only beta when it's on the PU, not the PTU"; automatic in `version-utils.cjs`, `BETA_FROM_MAJOR`). (Replaces "ALPHA runs through v50, v51 is BETA 1".) Push stable releases to live early enough to test with real people.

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
- **CLASSIFIEDS**: a main feature (user, Dec 15 and 18): the work marketplace and job allocation. Find work, hire anyone or your own team, get paid in FIAT. Its own widget at `/classifieds` (test build only for now), replacing JOB BOARD and SERVICES. The lobby board in the SALARYMAN widget has the same name: it keeps its game jobs and links to the real ones. Design and money rules: `docs/superpowers/specs/2026-12-18-classifieds-design.md`.

## SALARYMAN, the office sim
Code: `artifacts/interview-helper/src/salaryman-sim`. Everything about it lives inside its widget. PTU only.
**Every decision the user has made is in `docs/sim/`. Search it, never load it whole** (about 90,000 tokens):
`grep -n -i "elevator" docs/sim/*.md | cut -c1-400`. Always search for the thing you are about to change first: many
odd-looking choices are the user's own words, quoted and dated. When two notes disagree, the later one wins.
- `docs/sim/1-design.md`: the look, controls, story and first design rules.
- `docs/sim/2-systems.md`: lobby and floors, elevators, shops, jobs, crime, homes, phone controls.
- `docs/sim/3-story-and-world.md`: theme, replicants, factions, the docks, suites, radios, brands.
- `docs/sim/4-autopilot.md`: the running work list, patrons, offices, staff, company money.
- `docs/sim/5-two-views.md`: phone and desktop, COMMS, HUSTLE, fights, court, pets, quests. **Newest decisions.**

Always true:
- Label every change **[FULL]** (desktop, 3D through ASCII), **[SIMPLE]** (phone, one letter a tile, locked to the office) or **[BOTH]**. Same game, same care; only the art and the number of controls differ.
- One building first: its interior and systems, then tunnels and vents, then outside. Browser only until Steam, which will be Unreal Engine 5.
- Phones are most players. It must hold on a 320-wide screen with nothing colliding, and clear the notch.
- No sign-in or setup gate inside the sim. No dead ends. Little copy. American English, 12-hour time. Ask the user before naming anything.
- Performance: one light casts shadows, walls never cast; no per-frame work over the whole floor (`render/sleep.ts` rests what is off screen).
- Content goes in `data/`, rules in `engine/`, drawing in `render/`, panels in `ui/`. New logic goes in its own file, not into `SalarymanSimWidget.tsx` (8,000 lines).

After any change a player can see, run the **playtest** skill (`.claude/skills/playtest`) and look at the pictures.
When the user says "continue", work down `docs/sim/4-autopilot.md` one slice at a time: build, test, playtest, commit, push to `ptu`, next.
Write a new decision as one bullet, with the user's words and date, at the end of `docs/sim/5-two-views.md`. **Do not add decisions to this file.**

## Site rules decided since
- The homepage is exactly nine squares, one per piece of the logo. No "AI" in site copy, except the name PABLO AI.
- New names (Dec 2026): SNAILFORCE = the CRM, SPAM SPOT = marketing, STATIC = messages, JIRASSIC = business and operations.
- No desktop download until Steam: don't fix, build or offer the old client. The Pledge Store is gone.

## Working rules
- Ask before deleting files, changing deployment or DNS settings, or anything touching PU.
- Commit each working step with a clear message.
- Keep secrets out of the repo. No `.env` in commits.
