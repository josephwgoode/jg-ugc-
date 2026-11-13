# NBA Highlight Short Builder

Builds **`nba_highlight_short.mp4`**: a 60.000-second vertical Short (1080×1920, 30 fps, exactly 1,800 frames, H.264 yuv420p, AAC 48 kHz, 12–16 Mbps, fast-start) from game footage **you supply**.

It is set up for Darius Acuff Jr. / Sacramento Kings season highlights. You can change the player, team, colours, output path and music level in `config.json`.

The script never downloads footage. It also never invents plays, dates or stats. If footage or timestamps are missing or invalid, it lists what you need to fix, saves that list to `reports/missing_inputs.md`, and exits without making a video.

## Requirements

- Python 3.9+
- FFmpeg 5.0+ with `ffprobe` on your PATH (macOS: `brew install ffmpeg`, Ubuntu: `sudo apt install ffmpeg`, Windows: `winget install ffmpeg`)
- Optional: `pip install -r requirements.txt`. This installs Pillow, which measures text width exactly. Without it the script uses a safe estimate.

## 1. Put your files in place

```
nba-highlight-short/
├── input/            ← your licensed game footage (.mp4 / .mov)
├── audio/            ← optional: ONE licensed instrumental (.wav/.mp3/.m4a/.flac…)
├── fonts/            ← optional: your font, e.g. fonts/Display-Bold.ttf
├── clips.json        ← your timestamps (create from clips.example.json)
├── config.json
└── make_short.py
```

**Font:** set `font_file` in `config.json`. If that file is missing, the script falls back to DejaVu Sans Bold, then Liberation Sans Bold, then Arial Bold (macOS/Windows), then whatever `fc-match sans:bold` returns. A warning is printed and also written to the review report.

## 2. Enter your timestamps

```bash
cp clips.example.json clips.json
```

Delete the `"_placeholder": true` line. While that line is there, the script refuses to render. Then replace the example entries with your real plays, one entry per play. Open each source file in any player and note the times.

- **Time formats:** `"1:23.40"` (M:SS.ss), `"0:01:23.40"` (H:MM:SS.ss) or `83.4` (seconds). Times are measured from the start of that file.
- **`start`:** a moment before the move begins. Include enough setup to see the action develop.
- **`end`:** after the ball goes through the rim, plus a brief reaction. For an assist, end after the teammate's finish.

| field | required | meaning |
|---|---|---|
| `id` | yes | Any unique name, e.g. `"g3-stepback"` |
| `file` | yes | File name inside `input/` |
| `start`, `end` | yes | Source in and out points |
| `play_type` | yes | `three-pointer`, `handles`, `finish`, `dunk`, `assist`, `defense` or `celebration` |
| `rank` | recommended | 1 = best play. Rank 1 closes the video, rank 2 opens it, and weaker plays are dropped first. Without ranks, the order in `clips.json` is used |
| `basket_time` | recommended | The moment the ball goes through the rim (for an assist, the teammate's finish). The clip is rejected if it ends before this, and trimming never cuts into it |
| `move_start` | optional | Earliest moment that must be kept. Everything between `start` and `move_start` is pre-roll the script may trim |
| `game_date` | optional | `YYYY-MM-DD`. Shown as a small chip only if you provide it. Enter only real dates |
| `label` | optional | Short caption shown with the date, e.g. `"VS DENVER"` |
| `slot` | optional | `"open"` or `"close"` forces a clip into the first or last position |
| `crop` | optional | `{"x","y","w","h"}` in source pixels. Must be 9:16 (1080-tall source → `w: 608`). The script tells you the correct `w` if it's wrong |
| `crop_keyframes` | optional | `[{"time": "1:02.0", "x": 300}, {"time": "1:04.5", "x": 900}]`. Pans the crop smoothly (eased) between keyframes. Times use the same clock as `start`/`end` |
| `slowmo` | optional, max one clip | `{"start","end","factor"}`, up to 2 s of source time. Needs a high-frame-rate source (60 fps for `factor: 0.5`) |
| `prominent_call` | optional | `true` turns music down further during this clip so the broadcast call stays clear |
| `transition_in` | optional | `"cut"` (default) or `"crossfade"` (8 frames). Crossfade overlap is subtracted when the 60 s is calculated |
| `gain_db` | optional | Per-clip game-audio gain |
| `play_id`, `is_replay` | optional | Clips that share a `play_id` are rejected as duplicates. Clips with `is_replay: true` are skipped |

**Framing:** without a `crop`, the whole landscape frame is shown full-width over a blurred copy of itself. Nothing is stretched, and logos and watermarks stay visible. Add a `crop` only when you've checked the coordinates, because a fixed centre crop won't follow the player.

## 3. Run it

```bash
cd nba-highlight-short
python make_short.py --check      # validate everything + print the edit plan (no render)
python make_short.py --preview    # quick 540×960 preview -> nba_highlight_short_preview.mp4
python make_short.py              # full-quality export   -> nba_highlight_short.mp4
```

Options: `--config path/to/config.json` and `--clips path/to/clips.json`. Normalised clips are cached in `build/`, so re-runs after small edits are fast.

Exit codes: `0` OK, `2` missing or invalid inputs, `3` the footage can't make exactly 60 s, `4` the render finished but a delivery check failed.

## How the edit is built

| target | content |
|---|---|
| 0–4 s | Second-best play, with a "DARIUS ACUFF JR." / "SEASON HIGHLIGHTS" overlay (no separate title screen) |
| 4–16 s | Three-pointers |
| 16–28 s | Handles, finishes, dunks |
| 28–40 s | Assists (each clip runs through the teammate's finish) |
| 40–52 s | Remaining scoring and defense, ordered weakest to strongest |
| 52–60 s | Best play, then one brief `celebration` clip if you supplied one. "DARIUS ACUFF JR. \| SACRAMENTO" overlay and a 1 s audio fade |

These are pacing targets. Section boundaries move so plays stay complete. If a category has no clips, a clip from another category is used and the substitution is reported.

**Exact timing:** every clip is converted to a whole number of frames. If the footage runs long, the extra frames are trimmed only from pre-roll before `move_start` and post-roll after `basket_time` + 0.6 s. When those aren't annotated, at most 0.5 s is trimmed from each end. If that still isn't enough, the lowest-ranked plays are dropped. If the footage is too short, the script reports the exact shortfall in seconds and frames. It never loops clips or adds filler.

**Audio:** the original game audio (crowd and commentary) is kept. Clips with no audio get silence. Every join has a 25 ms fade. Music sits about 18 dB below the game audio, ducks automatically through a sidechain compressor driven by the game audio, and ducks a further 9 dB on `prominent_call` clips. The mix is normalised in two passes to −14 LUFS with true peak ≤ −1 dBTP.

## Outputs

- `nba_highlight_short.mp4`
- `reports/edl.csv` and `reports/edl.json`: for each clip, the source file, the requested and actual in/out points, any trims, timeline frames and timecode, framing, and slow-mo
- `reports/contact_sheet.jpg`: one frame from the middle of each clip, plus the title and end frames. The yellow box marks the text safe area (x 90–900, y 240–1500)
- `reports/validation.json`: ffprobe checks on dimensions, codecs, frame count, duration, bitrate, fast-start, loudness and true peak
- `reports/review_report.md`: what still needs a human look, clip by clip (crop accuracy, unannotated finishes, auto-trims, clips without audio, music licence, call audibility)

Videos, footage, music and `clips.json` are git-ignored so your media stays local.
