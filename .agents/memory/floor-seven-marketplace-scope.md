---
name: Tower business locations and stock
description: Tower suite capacity and named rosters, plus the no-directory and read-only stock boundaries.
---

The initial Tower sim roster opens Floors 1–7. Floor 1 is an open lobby with reception and vehicle-dealership kiosks. Floors 2–6 have the approved business suites below. Floor 7 starts with every slot vacant; do not seed Florist, Gift Shop, Laundry, or Rinse 67 there. When every slot on the current top open floor is occupied, open the next floor with the same floor plate. New businesses on generated floors must be one-of-one and must not duplicate an existing business. Older Floor 8–12 lists are not approval to pre-seed future tenants.
- Floor 2: cafeteria (Common Table 67), clinic (Lumen Care Clinic), pharmacy (Third Shift Pharmacy), Banco Ombra currency/gold exchange, Pablo Corp Real Estate, fish, furniture, and Mender-9 Terminal Works.
- Floor 3: phone, liquor/alcohol and cigarettes, office equipment, tools, jewelry/watches and gold exchange, tea, formal clothing, and shoes.
- Floor 4: music, mirror, lighting, cafe, antique, record, book, and the public-locker shop in Unit 8.
- Floor 5: restaurant, antique, phone, TV, mattress, hostel, salon, and barber.
- Floor 6: radio, music studio, school, art supply, meeting room, public workspace, study hall, and flower shop.
- Floor 8: landscaping, interior design, rugs, android/replicant repair, glasses, glass installation, plumbing, and electrical service.
- Floor 9: karaoke, arcade, plants, Vespa, juice, magazines, soap, and janitorial services.
- Floor 10: gym, Security Station #2, Fire Station #2, and Admin Office #2.
- Floor 11: apartments, hotel, hostel, public workspace, moving, groceries, kitchen appliances, and paint.
- Floor 12: printer, soda and candy, hotel, bar, chapel, library, pawn, and museum.
- B1: administration, shipping, trash, food supply, construction, materials supply, power, and water.

For the initial Tower sim data, keep the approved tenant roster on Floors 1–6 and leave all Floor 7 slots vacant. Use exactly one location for each approved business. Only open a later floor after every slot on the current top open floor is occupied; reuse the shared floor plate and require unique new business identities. Do not pre-seed unapproved future tenants from old floor plans, catalogues, or prior brainstorming.

**Why:** The user clarified that shop development should not be working above Floor 7, that each listed shop should be one-of-one and unique, and that floors should be packed.

**How to apply:** Preserve the approved Floor 1–6 roster, leave Floor 7 vacant at startup, and model later floor opening as a data rule rather than adding speculative businesses. Keep each generated new business one-of-one.

The Tower has no marketplace or directory. Preserve confirmed core economy,
infrastructure, niche, and specialized shops as unique rather than duplicating
their primary role. ATM and vending machines are shared hallway fixtures, not
copies in each suite. Vending stock remains read-only and appears only where
confirmed. The Ghost has no published item-level inventory or prices; contact
and trade require direct, proximity-verified interaction. Mila's lobby menu
offers existing job, contract, and real-estate services, not a Tower
marketplace. Keep unrelated browser features unchanged.

**Why:** The user corrected the Tower business model and explicitly limited known assignments to confirmed locations.

**How to apply:** Keep each listed business in its assigned physical suite,
keep the Floor 4 public-locker shop distinct in Unit 8, and do not add a Tower
directory or marketplace. Maintain the shared-fixture, read-only-stock, and
Ghost-proximity boundaries.

Game-world merchandise displays must use an authenticated, read-only shelf-stock
source. The public vending catalog contains offers, not current shelf quantities.
The shop logistics GET is not a safe substitute: it can advance shipment state
and includes account/shipment details. Expose only allowlisted catalog item IDs
with positive shelf quantities; the Floor 4 public-locker shop has no verified
product catalog and stays merchandise-free.

**Why:** displays must not imply unverified stock, and a read that changes
shipment state or exposes unrelated financial/logistics data is not appropriate
for rendering merchandise.

**How to apply:** keep live display reads separate from catalog and logistics
routes, scope them to the current in-scope shops, and render nothing when stock
is missing, empty, or unavailable.

## Updated vertical competition and property tiers

Add the new NPC shop competitors on higher floors, staggered across the Tower.
Aim for 2–3 competitors, with at least one as the initial minimum. They should
be distinct competitors rather than duplicate versions of the unique core
economy, infrastructure, niche, or specialized shops; players must be able to
compete with them.

As floor height increases, real estate becomes more expensive and spaces become
larger, with fewer suites per floor and room for larger operations. Keep the
existing floor footprint and total floor space fixed: create larger suites and
fewer partitions only by rearranging the space already available. Large
operators pay higher rent, have tighter margins, and pass more cost to consumers
through higher prices. Smaller shops have less space and operational scale, but
can compete with lower prices. Higher floors offer better quality and create a
disadvantage for poorer players because of their cost; they are better suited to
wealthier players and larger operations. Lower floors are cheaper and provide
the more affordable entry point for smaller operators and players. The prior
eight-suite capacity is a
baseline to revisit only through rearrangement within the existing floor area.

If the economy is struggling, suites may be moved upward and higher floors may
be rearranged to support more new businesses and competition, still within the
existing floor space. This should respond to actual economic need rather than
create empty or superfluous content. Preserve player participation and
completion: the experience should be fun and slightly challenging, and the
business ecosystem should help players network and start viable businesses.

**Why:** the user wants suite placement and business capacity to respond to
economic conditions, while prioritizing player participation, completion, and
real business creation.

**How to apply:** use existing floor area flexibly when more competition is
needed; add only suites and businesses that create meaningful opportunities.
Keep the challenge moderate and make networking and player-run businesses
central outcomes.

**Why:** the user wants staggered NPC competitors on higher floors and a
tradeoff between large, expensive operations and small, lower-priced shops, with
higher-quality floors favoring wealthier players.

**How to apply:** preserve unique main shops, place only distinct new rivals on
higher floors, reduce suite count as floor size and rent rise, and let players
compete on price and business model. Do not change the floorplate; achieve any
suite-size or count changes through interior rearrangement alone.
