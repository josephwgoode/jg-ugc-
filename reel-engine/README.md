# 2K-style play reel engine

Coded 3D animation (three.js, rendered frame by frame in headless Chromium) for Coach Joe Goode play reels. First play: the Pack Line defense.

To make the next play, edit:
- `sim.js`: `P` (each player's moves, stances, arms, who they face) and `BALL` (passes, dribbles, holds). Units are feet, baseline is z=0, rim is (0, 5.25). Everything else (foot planting, lean, ball physics, smoothing) is automatic.
- `main.js`: `CAM` (camera moves), `BEATS` and `TABS` (titles), `L` (player labels), `BD` (badges), `floor()` (arrows and zones).
- `assets/timeline.json`: word timings from the voiceover, used for captions.

Run: `npm i`, `node srv.js &`, then
- `node snap.js sheet.jpg .4 5 1 5 10 20 30` for a contact sheet at those seconds
- `node jitter.js` for a check of every joint for sudden jumps
- `node render.js` for the full 1080x1920 60fps render into `chunks/` (about 30 minutes on 4 cores; skips finished chunks)
