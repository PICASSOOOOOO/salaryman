---
name: PTU and PU release flow
description: SALARYMAN's fast PTU testing track and stable PU release boundary.
---

For SALARYMAN, PTU means the persistent tester universe and PU means the live persistent universe. The current project/workspace is where the user does most development. PTU should receive the newest code for testing; PU at `salaryman.io` should remain on a deliberately selected, more stable release. The user wants experimental Game OS work available in PTU while locked or minimized in PU until ready. Do not start feature work over in PTU or remix changes back.

The Remix is only an initial copy: code, deployments, databases, and Stripe connections do not stay synchronized automatically. Use GitHub as the intentional one-way code handoff from the development source to PTU. PTU must be launched and published first for testing. Keep the normal live site as the PU release while PTU is being stabilized; switch live over to tested PTU builds only after the user confirms stability and the cutover. Keep PTU's database and Stripe sandbox separate from PU's. Replit GitHub auto-sync can sync code but does not publish automatically; publishing still requires a separate action unless custom automation is deliberately configured.

**Why:** The user wants a continuously newer tester build for evaluating unfinished work while protecting the live universe from unstable releases.

**How to apply:** Make changes in the current development project, sync the intended revision to the GitHub PTU branch, and launch/publish PTU before testing. Continue using the normal live-site release path during PTU stabilization. Switch PU to the tested PTU build only after explicit user confirmation of stability/cutover; never silently publish to PU. Keep code-transfer one-way and preserve separate data and payment environments.
