---
name: playtest
description: Play the SALARYMAN sim and look at it on desktop, iPhone and a small phone. Use after any change to salaryman-sim a player could see or feel, when asked to test, polish, speed up or "upgrade" the game, and before every push to ptu that touches it.
---

# Playtest

A passing test says nothing about a button drawn off screen. A change is done when the game has run and you have looked at it.

```
cd artifacts/interview-helper/playtest
npm install                      # first time only; uses your installed Chrome (or set CHROME=/path/to/chrome)
node play.mjs                    # desktop, phone and small phone, at 1 PM
node play.mjs desktop --hour 22  # one screen, at 10 PM
```
It runs the sim alone: no server, no sign-in, a new player walking through the intro. It cannot test money, sharing or anything the server does.

1. **Run it before the change** and keep the numbers. The clock and the dice are fixed, so runs compare. Its fps comes from a slow software GPU: compare runs with each other, never quote it as the game's fps.
2. **Make one change, run it again.**
3. **Open every picture in `shots/`.** Ask: is anything covered, cut off, collided or empty? Can you tell where you are and what to do? Does it look finished?
4. **Read the report.** `ERROR` fails the run. `covered`, `off screen` and `small` name buttons to fix. `switched on` should be a small part of the scene; `busiest` says where the time goes.
5. **Fix the worst three things you saw**, not everything. If a fix changes a decision, search `docs/sim/` for it first.
6. **Say what you did not test.**

Keep process light: no design documents before the first build, no review committees. (Claude Code Game Studios, MIT, measured this: its heaviest setup made the lowest-ranked game. Its "run it and look" rule is the part used here.)
