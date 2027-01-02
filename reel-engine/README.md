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

## Plays with options: `plays/zone-2k`

"Beat the 2-3 Zone" adds jump shots, layups, made baskets (with net movement), a shot meter and an instant-replay rewind. To run it, copy `sim.js`, `scene.js`, `main.js` and `cover.html` over the ones in this folder, and `timeline.json` into `assets/`. In `render.js`, set `N` to the frame count (2706).

- `BR` in `sim.js` holds the branches: every read starts from the same possession and splits after 10.6 seconds of play time. Each branch adds moves (`m`), stances (`s`), jumps (`j`) and its own ball script.
- `SEG` maps reel time to a branch and its play time. Rewinds ease in and out, so there is no cut.
- `node chk.mjs` checks branch handoffs, player spacing, top speeds and ball position at each shot.

Start from this version for any new play that has shots or more than one read.

`plays/banana-split-2k` is the baseline inbounds version of the same setup: two branches (curl, backup cut), passer out of bounds, `N` = 2298.

`plays/triangles-2k` is the zone spacing lesson: live triangles between a player and two defenders (`Tri` in `main.js`), a dribbling point guard, `N` = 2376.

`plays/stop-ball-2k` is the first full-court drill: a 94-foot court with two baskets and a coach figure (`scene.js`), plus slow-motion windows (`SLOW` in `sim.js`) and rewinds listed in `SEG`. `N` = 2508.

`plays/triple-2k` is a half-court inbounds play with three endings (shoot, curl, slip). `run()` in `sim.js` turns a few waypoints into one smooth run at near-constant speed, which is the easy way to route a player around several screens. `N` = 2634.
