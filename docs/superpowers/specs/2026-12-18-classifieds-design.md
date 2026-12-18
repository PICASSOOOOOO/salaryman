# CLASSIFIEDS as a main feature (approved by the user, Dec 18 2026)

**Why:** one place to find work, hire, and hand out jobs. Before this there were three partial ones: the Tower
CLASSIFIEDS tab (display only), JOB BOARD (hires, never pays) and SERVICES (holds pay, no way to hand work in).

**What**
- `/classifieds`, a widget in THE OFFICE. Test build only for now. Three tabs: FIND WORK, HIRE, MY JOBS.
- One-time jobs: pay is locked when the ad is posted. Apply, get picked, hand in, get paid, both sides leave stars.
- Steady jobs: an hourly rate with locked hours. Each hand-in is paid from the lock; the boss can lock more.
- A boss can give jobs to anyone. Their own team sees the ad first for 24 hours, then it opens to everyone.
  A teammate can be given a job without applying.
- LET PABLO PICK ranks by stars, jobs done, same kind of work, price and team. It is plain math: no AI cost.
- PABLO PRIME can do writing-type jobs for bosses who have it. The locked pay goes back to the boss when they accept.
- PABLO CORP ads: platform admins only, and the worker must agree that Picasso can use the work.
- FIAT only. No cash-out. Rate in code is ƒ1,000 = $1, so a $100 floor job is ƒ100,000.

**Rules that protect people**
- Once a one-time job is given, the boss cannot pull the pay back, unless the worker goes silent for 7 days.
- Work handed in and ignored for 3 days is paid automatically.
- GET HELP freezes the pay until a platform admin settles it.
- Nobody can approve their own pay, including org managers.

**Approaches considered:** a new set of tables (clean, but a fourth job system); extend `job_postings` (no money
handling at all); **extend `service_listings` (picked: it already locks and releases pay)**.

**Not in this slice:** cash-out, messages between boss and worker, retiring bounties and vehicle rentals.
