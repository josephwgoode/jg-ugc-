# Viral hoops clipper: design (approved 2026-12-27)

**Why:** grow the Coach Joe Goode channels from proven basketball videos with little daily work, without putting the channels at risk of strikes.

**Does:** daily, find basketball videos with more than 10,000 views on Instagram, TikTok, YouTube Shorts and X; skip repeats; rank by views against the creator's usual; sort by rights; clip, brand and draft the cleared ones; show one batch for approval; schedule; log results.

**Two lanes**
- *Cleared*: own footage, written permission, or Creative Commons, and the uploader actually filmed it. Downloaded and clipped (7-30 s, 1080x1920, hook, captions, branding, credit).
- *Not cleared*: never downloaded or rendered. Gets a permission DM draft and an original "Coach Joe breaks it down" idea with a redrawn play.

**Second page (added 2026-12-27):** @theshammgodcrossover on Instagram gets a daily list for Instagram's own Repost button, Remix ideas, permission DMs, and cleared clips under its own name. Permission is recorded per page.

**Never:** remove, crop or cover a watermark; post without the user's yes; put permission records in this public repo.

**Approaches:** (1) Mac + vidIQ + ffmpeg, picked: free clipping, private local records. (2) All cloud: platforms are blocked there and there is no private store. (3) OpusClip: needs a paid plan.

**Build calls:** Python standard library + Pillow + ffmpeg + yt-dlp. SQLite in `~/ViralHoops`. Text is drawn with Pillow because some ffmpeg builds have no text filters. The rights check is in code (fetch and render refuse uncleared videos), not only in the instructions.

**Plan:** `store.py` (records, view filter, ranking, rights) -> `moments.py` (best window) -> `render.py` (layout) -> `hoops.py` (commands) -> skill, agent and Mac setup. Tests for each run on generated video.
