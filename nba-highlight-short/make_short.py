#!/usr/bin/env python3
"""
make_short.py - build an exactly 60.000 s vertical (1080x1920, 30 fps, 1800 frames)
basketball highlight Short from footage YOU supply.

The script never downloads, generates, or invents footage, plays, dates or stats.
If inputs are missing or incomplete it reports exactly what is needed and exits
without producing a video.

Usage:
    python make_short.py --check      # validate inputs + print the edit plan, no render
    python make_short.py --preview    # fast 540x960 preview render
    python make_short.py              # full-quality 1080x1920 export

Requires FFmpeg/ffprobe >= 5.0 on PATH. Pillow is optional (precise text fitting).
"""
from __future__ import annotations

import argparse
import copy
import csv
import hashlib
import json
import math
import re
import shutil
import subprocess
import sys
from dataclasses import dataclass, field
from datetime import date
from pathlib import Path

# --------------------------------------------------------------------------------------
# Fixed delivery spec
# --------------------------------------------------------------------------------------
FPS = 30
TOTAL_FRAMES = 1800                     # 60.000 s at 30 fps
SR = 48000
SPF = SR // FPS                         # 1600 audio samples per video frame
TOTAL_SAMPLES = TOTAL_FRAMES * SPF      # 2,880,000
FULL_W, FULL_H = 1080, 1920
SAFE = {"x0": 90, "x1": 900, "y0": 240, "y1": 1500}   # essential-text safe area (full res)

PLAY_TYPES = ("three-pointer", "handles", "finish", "dunk", "assist", "defense", "celebration")
SCORING_TYPES = {"three-pointer", "handles", "finish", "dunk"}
VIDEO_EXTS = {".mp4", ".mov"}
AUDIO_EXTS = {".wav", ".mp3", ".m4a", ".aac", ".flac", ".aif", ".aiff", ".ogg"}
MID_SECTIONS = ("shooting", "handles", "assists", "build")

DEFAULT_CONFIG = {
    "player_name": "Darius Acuff Jr.",
    "team_name": "Sacramento Kings",
    "team_short": "SACRAMENTO",
    "title_text": None,            # default: player_name upper-cased
    "subtitle_text": "SEASON HIGHLIGHTS",
    "end_text": None,              # default: "<PLAYER> | <TEAM_SHORT>"
    "colors": {"primary": "#5A2D81", "text": "#FFFFFF", "dark": "#000000"},
    "font_file": "fonts/Display-Bold.ttf",
    "input_dir": "input",
    "audio_dir": "audio",
    "music_file": None,            # file name inside audio_dir; None = auto (only if exactly one file)
    "music_start_seconds": 0.0,
    "music_volume_db": -18.0,      # music level under game audio
    "music_duck_db": -9.0,         # extra reduction during clips marked prominent_call
    "game_audio_gain_db": 0.0,
    "output": "nba_highlight_short.mp4",
    "preview_output": "nba_highlight_short_preview.mp4",
    "work_dir": "build",
    "reports_dir": "reports",
    "video_bitrate_mbps": 14,
    "video_maxrate_mbps": 16,
    "audio_bitrate_kbps": 256,
    "loudness": {"integrated_lufs": -14.0, "true_peak_dbtp": -1.0, "lra": 11.0},
    "end_fade_seconds": 1.0,
    "audio_join_fade_ms": 25,
    "crossfade_frames": 8,
    "show_game_dates": True,
    "max_head_trim_seconds": 0.5,  # pre-roll trimming allowed when move_start is not given
    "max_tail_trim_seconds": 0.5,  # post-roll trimming allowed when basket_time is not given
    "min_follow_seconds": 0.6,     # footage kept after basket_time (ball through the rim)
    "min_clip_seconds": 1.5,
    "long_clip_warning_seconds": 9.0,
    "allow_replays": False,
    "sections": {
        "open":     {"start": 0,  "end": 4},
        "shooting": {"start": 4,  "end": 16, "types": ["three-pointer"]},
        "handles":  {"start": 16, "end": 28, "types": ["handles", "finish", "dunk"]},
        "assists":  {"start": 28, "end": 40, "types": ["assist"]},
        "build":    {"start": 40, "end": 52, "types": ["dunk", "finish", "defense", "three-pointer", "handles"]},
        "close":    {"start": 52, "end": 60},
    },
}

FONT_FALLBACKS = [
    "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
    "/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf",
    "/usr/share/fonts/TTF/DejaVuSans-Bold.ttf",
    "/System/Library/Fonts/Supplemental/Arial Bold.ttf",
    "/Library/Fonts/Arial Bold.ttf",
    "C:/Windows/Fonts/arialbd.ttf",
]


class InputProblems(Exception):
    def __init__(self, problems: list[str]):
        super().__init__("\n".join(problems))
        self.problems = problems


class FitError(Exception):
    pass


# --------------------------------------------------------------------------------------
# Small helpers
# --------------------------------------------------------------------------------------
def log(msg: str = "") -> None:
    print(msg, flush=True)


def run(cmd: list[str], cwd: Path | None = None, capture: bool = False) -> subprocess.CompletedProcess:
    p = subprocess.run(cmd, cwd=cwd, stdout=subprocess.PIPE if capture else subprocess.DEVNULL,
                       stderr=subprocess.PIPE, text=True)
    if p.returncode != 0:
        tail = "\n".join(p.stderr.strip().splitlines()[-25:])
        raise RuntimeError(f"Command failed ({p.returncode}): {' '.join(cmd[:6])} ...\n{tail}")
    return p


def deep_merge(base: dict, over: dict) -> dict:
    out = copy.deepcopy(base)
    for k, v in over.items():
        if k.startswith("_"):
            continue
        if isinstance(v, dict) and isinstance(out.get(k), dict):
            out[k] = deep_merge(out[k], v)
        else:
            out[k] = v
    return out


def parse_time(v, what: str) -> float:
    """Accept seconds (number or '12.5'), 'M:SS.sss' or 'H:MM:SS.sss'."""
    if isinstance(v, bool) or v is None:
        raise ValueError(f"{what}: missing or invalid time value {v!r}")
    if isinstance(v, (int, float)):
        t = float(v)
    else:
        s = str(v).strip()
        if not re.fullmatch(r"\d+(:\d{1,2}){0,2}(\.\d+)?", s):
            raise ValueError(f"{what}: cannot parse time {v!r} (use seconds, M:SS.sss or H:MM:SS.sss)")
        parts = s.split(":")
        t = 0.0
        for p in parts:
            t = t * 60 + float(p)
        for p in parts[1:]:
            if float(p) >= 60:
                raise ValueError(f"{what}: minutes/seconds field >= 60 in {v!r}")
    if t < 0 or math.isnan(t):
        raise ValueError(f"{what}: negative time {v!r}")
    return t


def tc(frames: int) -> str:
    s, f = divmod(int(frames), FPS)
    m, s = divmod(s, 60)
    h, m = divmod(m, 60)
    return f"{h:02d}:{m:02d}:{s:02d}:{f:02d}"


def hms(t: float) -> str:
    m, s = divmod(t, 60)
    return f"{int(m)}:{s:06.3f}"


def parse_rate(r: str | None) -> float:
    if not r or r in ("0/0", "N/A"):
        return 0.0
    if "/" in r or ":" in r:
        a, b = re.split(r"[/:]", r)
        return float(a) / float(b) if float(b) else 0.0
    return float(r)


def hex_color(c: str, alpha: float | None = None) -> str:
    c = c.strip()
    if not re.fullmatch(r"#?[0-9A-Fa-f]{6}", c):
        raise ValueError(f"color {c!r} must be #RRGGBB")
    c = "0x" + c.lstrip("#")
    return f"{c}@{alpha:.2f}" if alpha is not None else c


# --------------------------------------------------------------------------------------
# ffprobe
# --------------------------------------------------------------------------------------
def ffprobe(path: Path) -> dict:
    p = subprocess.run(["ffprobe", "-v", "error", "-print_format", "json", "-show_streams",
                        "-show_format", str(path)], capture_output=True, text=True)
    if p.returncode != 0:
        raise ValueError(f"ffprobe could not read {path.name}: {p.stderr.strip()[:300]}")
    data = json.loads(p.stdout or "{}")
    v = next((s for s in data.get("streams", []) if s.get("codec_type") == "video"
              and s.get("disposition", {}).get("attached_pic", 0) == 0), None)
    a = next((s for s in data.get("streams", []) if s.get("codec_type") == "audio"), None)
    if v is None:
        raise ValueError(f"{path.name} has no video stream")
    w, h = int(v.get("width", 0)), int(v.get("height", 0))
    rot = 0
    for sd in v.get("side_data_list", []) or []:
        if "rotation" in sd:
            rot = int(float(sd["rotation"]))
    if "rotate" in (v.get("tags") or {}):
        rot = int(float(v["tags"]["rotate"]))
    if abs(rot) % 180 == 90:          # ffmpeg auto-rotates; work in displayed orientation
        w, h = h, w
    fps = parse_rate(v.get("avg_frame_rate")) or parse_rate(v.get("r_frame_rate"))
    dur = float(v.get("duration") or data.get("format", {}).get("duration") or 0)
    sar = parse_rate(v.get("sample_aspect_ratio")) or 1.0
    return {
        "width": w, "height": h, "fps": fps, "duration": dur, "sar": sar,
        "interlaced": v.get("field_order", "progressive") not in ("progressive", "unknown", None),
        "vcodec": v.get("codec_name"), "has_audio": a is not None,
        "audio_channels": int(a.get("channels", 0)) if a else 0,
        "audio_rate": int(a.get("sample_rate", 0)) if a else 0,
    }


# --------------------------------------------------------------------------------------
# Clip model + validation
# --------------------------------------------------------------------------------------
@dataclass
class Clip:
    idx: int
    id: str
    file: str
    path: Path
    start: float
    end: float
    play_type: str
    rank: int
    rank_given: bool
    probe: dict
    game_date: str | None = None
    label: str | None = None
    move_start: float | None = None
    basket_time: float | None = None
    slot: str | None = None
    crop: dict | None = None
    keyframes: list = field(default_factory=list)
    slowmo: dict | None = None
    prominent_call: bool = False
    transition_in: str = "cut"
    gain_db: float = 0.0
    play_id: str | None = None
    # planning results
    section: str = ""
    head_trim: int = 0      # output frames removed from the head (normal-speed region)
    tail_trim: int = 0
    tl_in: int = 0
    tl_out: int = 0
    notes: list = field(default_factory=list)

    @property
    def full_frames(self) -> int:
        extra = 0.0
        if self.slowmo:
            seg = self.slowmo["end"] - self.slowmo["start"]
            extra = seg * (1.0 / self.slowmo["factor"] - 1.0)
        return int(round((self.end - self.start + extra) * FPS))

    @property
    def frames(self) -> int:
        return self.full_frames - self.head_trim - self.tail_trim

    def src_in(self) -> float:
        return self.start + self.head_trim / FPS

    def src_out(self) -> float:
        return self.end - self.tail_trim / FPS

    def flex_caps(self, cfg: dict) -> tuple[int, int]:
        """Maximum output frames that may be trimmed from head / tail without cutting the play."""
        dur = self.end - self.start
        if self.move_start is not None:
            head_t = self.move_start - self.start
        else:
            head_t = min(cfg["max_head_trim_seconds"], dur * 0.15)
        if self.play_type == "celebration":
            tail_t = max(0.0, dur - cfg["min_clip_seconds"] - head_t)
        elif self.basket_time is not None:
            tail_t = self.end - (self.basket_time + cfg["min_follow_seconds"])
        else:
            tail_t = min(cfg["max_tail_trim_seconds"], dur * 0.15)
        if self.basket_time is not None:
            head_t = min(head_t, self.basket_time - self.start - 0.5)
        if self.slowmo:
            head_t = min(head_t, self.slowmo["start"] - self.start - 0.2)
            tail_t = min(tail_t, self.end - self.slowmo["end"] - 0.2)
        return max(0, int(math.floor(head_t * FPS))), max(0, int(math.floor(tail_t * FPS)))


def load_json(path: Path, what: str) -> dict | list:
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except json.JSONDecodeError as e:
        raise InputProblems([f"{what} ({path}) is not valid JSON: line {e.lineno} col {e.colno}: {e.msg}"])


def validate_clips(raw: dict | list, cfg: dict, base: Path) -> tuple[list[Clip], list[str], list[str]]:
    problems: list[str] = []
    warnings: list[str] = []
    input_dir = (base / cfg["input_dir"]).resolve()

    if isinstance(raw, dict):
        if raw.get("_placeholder") or raw.get("placeholder"):
            problems.append("clips.json is still marked as PLACEHOLDER data (\"_placeholder\": true). "
                            "Replace every entry with your real files/timestamps and delete that flag.")
        entries = raw.get("clips", [])
    else:
        entries = raw
    if not isinstance(entries, list) or not entries:
        problems.append("clips.json contains no clips. Add one entry per play (see clips.example.json).")
        raise InputProblems(problems)

    available = sorted(p.name for p in input_dir.glob("*") if p.suffix.lower() in VIDEO_EXTS) \
        if input_dir.is_dir() else []
    if not input_dir.is_dir():
        problems.append(f"Footage folder {input_dir} does not exist. Create it and put your MP4/MOV files in it.")
    elif not available:
        problems.append(f"No .mp4/.mov files found in {input_dir}. Copy your licensed game footage there.")

    probes: dict[str, dict] = {}
    clips: list[Clip] = []
    slowmo_count = 0
    seen_ids: set[str] = set()
    for i, e in enumerate(entries):
        cid = str(e.get("id") or f"clip{i + 1:02d}")
        tag = f"clip '{cid}' (entry #{i + 1})"
        if cid in seen_ids:
            problems.append(f"{tag}: duplicate id '{cid}'")
        seen_ids.add(cid)
        errs: list[str] = []
        fname = e.get("file")
        if not fname:
            problems.append(f"{tag}: missing \"file\" (name of the MP4/MOV inside {cfg['input_dir']}/)")
            continue
        path = (input_dir / fname)
        if path.suffix.lower() not in VIDEO_EXTS:
            problems.append(f"{tag}: '{fname}' is not .mp4 or .mov")
            continue
        if not path.is_file():
            hint = f" Files present: {', '.join(available)}" if available else ""
            problems.append(f"{tag}: footage file '{fname}' not found in {input_dir}.{hint}")
            continue
        if fname not in probes:
            try:
                probes[fname] = ffprobe(path)
            except ValueError as ex:
                problems.append(f"{tag}: {ex}")
                continue
        pr = probes[fname]
        if pr["fps"] < 23 or pr["width"] < 640:
            warnings.append(f"{tag}: source is {pr['width']}x{pr['height']} @ {pr['fps']:.2f} fps - "
                            "low quality for a 1080x1920 delivery")
        play_type = str(e.get("play_type", "")).strip().lower()
        if play_type not in PLAY_TYPES:
            errs.append(f"play_type {e.get('play_type')!r} must be one of: {', '.join(PLAY_TYPES)}")
        try:
            start = parse_time(e.get("start"), "start")
            end = parse_time(e.get("end"), "end")
        except ValueError as ex:
            problems.append(f"{tag}: {ex}")
            continue
        if end <= start:
            errs.append(f"end ({hms(end)}) must be after start ({hms(start)})")
        if end > pr["duration"] + 0.02:
            errs.append(f"end ({hms(end)}) is past the end of '{fname}' (duration {hms(pr['duration'])})")
        if end - start < cfg["min_clip_seconds"]:
            errs.append(f"clip is only {end - start:.2f}s; minimum is {cfg['min_clip_seconds']}s "
                        "(include the move, release and result)")
        if end - start > cfg["long_clip_warning_seconds"] and play_type != "assist":
            warnings.append(f"{tag}: {end - start:.1f}s long - check for stoppages/dead time")

        def opt_time(key):
            if e.get(key) in (None, ""):
                return None
            try:
                t = parse_time(e.get(key), key)
            except ValueError as ex:
                errs.append(str(ex))
                return None
            if not (start <= t <= end):
                errs.append(f"{key} ({hms(t)}) is outside the clip range {hms(start)}-{hms(end)}")
            return t

        move_start = opt_time("move_start")
        basket_time = opt_time("basket_time")
        if basket_time is not None and end < basket_time + 0.2:
            errs.append(f"clip ends {end - basket_time:.2f}s after basket_time - it must continue until "
                        "the ball has clearly gone through the rim (>= 0.2s, recommended >= 0.6s)")
        if move_start is not None and basket_time is not None and move_start >= basket_time:
            errs.append("move_start must be before basket_time")
        if basket_time is None and play_type in SCORING_TYPES | {"assist"}:
            warnings.append(f"{tag}: no basket_time given - cannot verify the clip runs until the ball "
                            "reaches the basket (or the teammate's finish). Review manually.")

        # rank / slot / misc
        rank_given = "rank" in e
        try:
            rank = int(e.get("rank", 1000 + i))
        except (TypeError, ValueError):
            errs.append("rank must be an integer (1 = best play)")
            rank = 1000 + i
        slot = e.get("slot")
        if slot not in (None, "", "open", "close"):
            errs.append("slot must be \"open\", \"close\" or omitted")
        trans = str(e.get("transition_in", "cut")).lower()
        if trans not in ("cut", "crossfade"):
            errs.append("transition_in must be \"cut\" or \"crossfade\"")
        if e.get("is_replay") and not cfg["allow_replays"]:
            warnings.append(f"{tag}: marked is_replay - excluded (set allow_replays in config to use)")
            continue

        game_date = e.get("game_date")
        if game_date:
            try:
                d = date.fromisoformat(str(game_date))
                if d > date.today():
                    errs.append(f"game_date {game_date} is in the future")
            except ValueError:
                errs.append(f"game_date {game_date!r} must be YYYY-MM-DD")

        # framing
        W, H, sar = pr["width"], pr["height"], pr["sar"]
        crop = e.get("crop")
        if crop:
            try:
                cx, cy, cw, ch = (int(crop[k]) for k in ("x", "y", "w", "h"))
                crop = {"x": cx, "y": cy, "w": cw, "h": ch}
            except (KeyError, TypeError, ValueError):
                errs.append("crop needs integer x, y, w, h (source pixels)")
                crop = None
        if crop:
            if crop["w"] <= 0 or crop["h"] <= 0 or crop["x"] < 0 or crop["y"] < 0 \
                    or crop["x"] + crop["w"] > W or crop["y"] + crop["h"] > H:
                errs.append(f"crop {crop} falls outside the {W}x{H} source frame")
            aspect = crop["w"] * sar / crop["h"]
            if abs(aspect / (9 / 16) - 1) > 0.01:
                want = round(crop["h"] * 9 / 16 / sar / 2) * 2
                errs.append(f"crop must be 9:16 to avoid stretching; with h={crop['h']} use w={want}")
            if crop["h"] < 900:
                warnings.append(f"{tag}: crop height {crop['h']}px will be upscaled "
                                f"{1920 / crop['h']:.1f}x - may look soft")
        kfs = []
        if e.get("crop_keyframes"):
            if not crop:
                errs.append("crop_keyframes require a base crop (for w and h)")
            else:
                last = -1.0
                for k in e["crop_keyframes"]:
                    try:
                        kt = parse_time(k.get("time"), "crop_keyframes.time")
                        kx = int(k.get("x", crop["x"]))
                        ky = int(k.get("y", crop["y"]))
                    except (ValueError, TypeError, AttributeError) as ex:
                        errs.append(f"bad crop keyframe {k}: {ex}")
                        continue
                    if kt <= last:
                        errs.append("crop_keyframes times must be strictly increasing")
                    if not (start - 0.001 <= kt <= end + 0.001):
                        errs.append(f"crop keyframe at {hms(kt)} is outside the clip range")
                    if kx < 0 or ky < 0 or kx + crop["w"] > W or ky + crop["h"] > H:
                        errs.append(f"crop keyframe at {hms(kt)} ({kx},{ky}) pushes the crop outside the frame")
                    last = kt
                    kfs.append((kt, kx, ky))
        slowmo = None
        if e.get("slowmo"):
            sm = e["slowmo"]
            try:
                ss = parse_time(sm.get("start"), "slowmo.start")
                se = parse_time(sm.get("end"), "slowmo.end")
                fac = float(sm.get("factor", 0.5))
            except (ValueError, TypeError, AttributeError) as ex:
                errs.append(f"slowmo: {ex}")
            else:
                slowmo_count += 1
                if not (start + 0.2 <= ss < se <= end - 0.2):
                    errs.append("slowmo range must sit inside the clip with >= 0.2s of normal speed on each side")
                if not (0.25 <= fac < 1.0):
                    errs.append("slowmo.factor must be between 0.25 and 0.99")
                if se - ss > 2.0:
                    errs.append("slowmo segment must be <= 2.0s of source time (keep it a short moment)")
                if pr["fps"] * fac < FPS - 0.5:
                    errs.append(f"slowmo needs a high-frame-rate source: {pr['fps']:.2f} fps x {fac} = "
                                f"{pr['fps'] * fac:.1f} fps < 30 (would duplicate frames). Use a 60 fps "
                                "source with factor 0.5, or remove slowmo.")
                slowmo = {"start": ss, "end": se, "factor": fac}

        if errs:
            problems.extend(f"{tag}: {m}" for m in errs)
            continue
        clips.append(Clip(
            idx=i, id=cid, file=fname, path=path, start=start, end=end, play_type=play_type,
            rank=rank, rank_given=rank_given, probe=pr, game_date=game_date, label=e.get("label"),
            move_start=move_start, basket_time=basket_time, slot=slot or None, crop=crop,
            keyframes=kfs, slowmo=slowmo, prominent_call=bool(e.get("prominent_call")),
            transition_in=trans, gain_db=float(e.get("gain_db", 0.0)), play_id=e.get("play_id")))

    if slowmo_count > 1:
        problems.append(f"{slowmo_count} clips request slowmo; only one short slow-motion moment is allowed")
    # duplicates / overlaps
    for a_i, a in enumerate(clips):
        for b in clips[a_i + 1:]:
            if a.play_id and a.play_id == b.play_id:
                problems.append(f"clips '{a.id}' and '{b.id}' share play_id '{a.play_id}' (duplicate play / replay)")
            if a.file == b.file and a.start < b.end and b.start < a.end:
                problems.append(f"clips '{a.id}' and '{b.id}' overlap in '{a.file}' "
                                f"({hms(a.start)}-{hms(a.end)} vs {hms(b.start)}-{hms(b.end)}) - duplicate footage")
    if sum(1 for c in clips if c.slot == "open") > 1:
        problems.append("more than one clip has slot \"open\"")
    if sum(1 for c in clips if c.slot == "close") > 1:
        problems.append("more than one clip has slot \"close\"")
    if clips and not any(c.rank_given for c in clips):
        warnings.append("No clip has a \"rank\" - order in clips.json is treated as ranking "
                        "(first = best). Add rank 1..N to control which plays open and close.")
    used = {c.file for c in clips}
    unused = [f for f in available if f not in used]
    if unused:
        warnings.append(f"Footage in {cfg['input_dir']}/ not referenced by clips.json: {', '.join(unused)}")
    return clips, problems, warnings


# --------------------------------------------------------------------------------------
# Edit planning (frame-exact)
# --------------------------------------------------------------------------------------
def sequence_totals(seq: list[Clip], cfg: dict) -> tuple[int, int, int]:
    """(max_frames, min_frames, overlap_frames) for a sequence before trimming."""
    mx = sum(c.full_frames for c in seq)
    mn = sum(c.full_frames - sum(c.flex_caps(cfg)) for c in seq)
    ov = sum(cfg["crossfade_frames"] for c in seq[1:] if c.transition_in == "crossfade")
    return mx, mn, ov


def build_plan(clips: list[Clip], cfg: dict) -> tuple[list[Clip], list[str], list[Clip]]:
    notes: list[str] = []
    sec_cfg = cfg["sections"]
    plays = [c for c in clips if c.play_type != "celebration"]
    cels = sorted((c for c in clips if c.play_type == "celebration"), key=lambda c: (c.rank, c.idx))
    if len(plays) < 2:
        raise FitError("At least two non-celebration plays are needed (one to open, one to close).")
    byrank = sorted(plays, key=lambda c: (c.rank, c.idx))

    def pick(explicit_slot, exclude):
        exp = [c for c in plays if c.slot == explicit_slot]
        if exp:
            return exp[0]
        pool = [c for c in byrank if c not in exclude and c.slot is None]
        pref = [c for c in pool if c.play_type != "assist"]
        return (pref or pool or [c for c in byrank if c not in exclude])[0]

    close = pick("close", [])
    open_ = pick("open", [close])
    close.section, open_.section = "close", "open"
    reaction = cels[0] if cels else None
    if reaction:
        reaction.section = "close"
    for c in cels[1:]:
        notes.append(f"Unused celebration clip '{c.id}' (only one brief reaction is used, at the end).")

    pool = [c for c in byrank if c not in (open_, close)]
    sections: dict[str, list[Clip]] = {s: [] for s in MID_SECTIONS}
    overflow: list[Clip] = []
    for s in ("shooting", "handles", "assists"):
        target = (sec_cfg[s]["end"] - sec_cfg[s]["start"]) * FPS
        acc = 0
        for c in [c for c in pool if c.play_type in sec_cfg[s]["types"]]:
            if acc < target:
                sections[s].append(c)
                acc += c.full_frames
            else:
                overflow.append(c)
            pool.remove(c)
    sections["build"] = pool + overflow   # defense + everything not placed above

    for s in ("shooting", "handles", "assists"):
        if sections[s]:
            continue
        donors = sections["build"] or max((sections[d] for d in MID_SECTIONS if d != s and len(sections[d]) > 1),
                                          key=len, default=[])
        if donors:
            sub = sorted(donors, key=lambda c: (c.rank, c.idx))[0]
            donors.remove(sub)
            sections[s].append(sub)
            notes.append(f"No {'/'.join(sec_cfg[s]['types'])} clips supplied for the '{s}' section - "
                         f"substituted '{sub.id}' ({sub.play_type}).")
        else:
            notes.append(f"No clips available for the '{s}' section - neighbouring sections absorb its time.")

    for s in ("shooting", "handles", "assists"):
        sections[s].sort(key=lambda c: c.idx)                   # your clips.json order
    sections["build"].sort(key=lambda c: (-c.rank, c.idx))      # build intensity: strongest last
    for s, lst in sections.items():
        for c in lst:
            c.section = s

    def make_seq():
        seq = [open_]
        for s in MID_SECTIONS:
            seq += sections[s]
        seq.append(close)
        if reaction:
            seq.append(reaction)
        return seq

    dropped: list[Clip] = []
    while True:
        seq = make_seq()
        mx, mn, ov = sequence_totals(seq, cfg)
        need = TOTAL_FRAMES + ov
        if mn <= need:
            break
        groups = [sections["build"]]
        groups += [sections[s] for s in ("shooting", "handles", "assists") if len(sections[s]) > 1]
        groups += [[reaction]] if reaction else []
        groups += [sections[s] for s in ("shooting", "handles", "assists")]
        victim = None
        for g in groups:
            for c in sorted(g, key=lambda c: (-c.rank, -c.idx)):
                trial = [x for x in seq if x is not c]
                tmx, _, tov = sequence_totals(trial, cfg)
                if tmx >= TOTAL_FRAMES + tov:
                    victim = c
                    break
            if victim:
                break
        if victim is None:
            raise FitError(
                f"Selected footage is {mn / FPS:.2f}s even after all allowed trimming (needs exactly "
                f"{need / FPS:.3f}s incl. crossfade overlap), and dropping any single play would leave the "
                "edit short. Fix: shorten a clip's start/end, add move_start/basket_time so pre/post-roll "
                "can be trimmed safely, or remove a weaker clip from clips.json.")
        if victim is reaction:
            reaction = None
        else:
            for s in MID_SECTIONS:
                if victim in sections[s]:
                    sections[s].remove(victim)
        dropped.append(victim)
        notes.append(f"Dropped '{victim.id}' ({victim.play_type}, rank {victim.rank}) - not needed to fill 60s.")

    if mx < need:
        short = need - mx
        raise FitError(
            f"SHORTFALL: supplied plays total {mx / FPS:.3f}s ({mx} frames) but the Short needs exactly "
            f"{need / FPS:.3f}s ({need} frames{', incl. crossfade overlap' if ov else ''}). "
            f"Missing {short / FPS:.3f}s ({short} frames). Add more complete plays or extend in/out "
            "points with real footage - the script will not loop clips or add filler.")

    # distribute the excess over trim-able pre/post-roll, proportionally (largest remainder)
    excess = mx - need
    caps = []
    for c in seq:
        h, t = c.flex_caps(cfg)
        c.head_trim = c.tail_trim = 0
        caps += [(c, "head", h), (c, "tail", t)]
    total_cap = sum(x[2] for x in caps)
    if excess:
        alloc = [excess * cap / total_cap for _, _, cap in caps]
        ints = [int(math.floor(a)) for a in alloc]
        rem = excess - sum(ints)
        order = sorted(range(len(caps)), key=lambda i: alloc[i] - ints[i], reverse=True)
        for i in order:
            if rem == 0:
                break
            if ints[i] < caps[i][2]:
                ints[i] += 1
                rem -= 1
        for (c, side, _), n in zip(caps, ints):
            if side == "head":
                c.head_trim = n
            else:
                c.tail_trim = n
    # timeline
    pos = 0
    xf = cfg["crossfade_frames"]
    for i, c in enumerate(seq):
        if i > 0 and c.transition_in == "crossfade":
            if min(c.frames, seq[i - 1].frames) <= 2 * xf:
                raise FitError(f"clip '{c.id}' is too short for a {xf}-frame crossfade")
            pos -= xf
        elif i == 0:
            c.transition_in = "cut"
        c.tl_in = pos
        pos += c.frames
        c.tl_out = pos
        if c.head_trim or c.tail_trim:
            c.notes.append(f"auto-trimmed {c.head_trim / FPS:.2f}s pre-roll / {c.tail_trim / FPS:.2f}s post-roll")
    if pos != TOTAL_FRAMES:
        raise FitError(f"internal timing error: timeline is {pos} frames, expected {TOTAL_FRAMES}")
    if not (10 <= len(seq) <= 15):
        notes.append(f"Edit uses {len(seq)} clips (target is roughly 10-14 distinct plays).")
    return seq, notes, dropped


# --------------------------------------------------------------------------------------
# Rendering
# --------------------------------------------------------------------------------------
def kf_expr(points: list[tuple[float, int]]) -> str:
    """Eased (smoothstep) piecewise expression of t for crop keyframes."""
    if len(points) == 1:
        return str(points[0][1])
    expr = str(points[-1][1])
    for i in range(len(points) - 2, -1, -1):
        (t0, v0), (t1, v1) = points[i], points[i + 1]
        u = f"((t-({t0:.4f}))/{t1 - t0:.4f})"
        seg = f"({v0}+({v1 - v0})*{u}*{u}*(3-2*{u}))"
        expr = f"if(lt(t,{t1:.4f}),{seg},{expr})"
    return f"if(lt(t,{points[0][0]:.4f}),{points[0][1]},{expr})"


def segment_graph(c: Clip, W: int, H: int, cfg: dict, fade_in: bool, fade_out: bool) -> str:
    pr = c.probe
    s_in = c.src_in()
    src_len = c.src_out() - s_in
    n = c.frames
    v = ["[0:v]setpts=PTS-STARTPTS"]
    if pr["interlaced"]:
        v.append("bwdif=mode=send_frame")
    v.append(f"trim=duration={src_len:.6f}")
    chain = ",".join(v)
    parts = []
    if c.crop:
        cr = c.crop
        if c.keyframes:
            pts = [(c.start - s_in, cr["x"], cr["y"])] if c.keyframes[0][0] > c.start + 0.001 else []
            pts += [(t - s_in, x, y) for t, x, y in c.keyframes]
            xe = kf_expr([(t, x) for t, x, _ in pts])
            ye = kf_expr([(t, y) for t, _, y in pts])
        else:
            xe, ye = str(cr["x"]), str(cr["y"])
        parts.append(f"{chain},crop={cr['w']}:{cr['h']}:'{xe}':'{ye}',"
                     f"scale={W}:{H}:flags=lanczos,setsar=1[fr]")
    else:
        sarfix = "scale=trunc(iw*sar/2)*2:ih,setsar=1," if abs(pr["sar"] - 1) > 0.01 else ""
        bw, bh = W // 4, H // 4
        parts.append(f"{chain},{sarfix}split[bgs][fgs]")
        parts.append(f"[bgs]scale={bw}:{bh}:force_original_aspect_ratio=increase,crop={bw}:{bh},"
                     f"boxblur=10:2,scale={W}:{H},setsar=1,eq=brightness=-0.10:saturation=0.85[bg]")
        parts.append(f"[fgs]scale={W}:{H}:force_original_aspect_ratio=decrease:force_divisible_by=2:"
                     f"flags=lanczos,setsar=1[fg]")
        parts.append("[bg][fg]overlay=(W-w)/2:(H-h)/2[fr]")
    a = [f"[1:a]asetpts=PTS-STARTPTS,atrim=duration={src_len:.6f},aresample={SR},"
         f"aformat=sample_fmts=fltp:sample_rates={SR}:channel_layouts=stereo"]
    if c.slowmo:
        a0 = c.slowmo["start"] - s_in
        a1 = c.slowmo["end"] - s_in
        f = c.slowmo["factor"]
        parts.append(f"[fr]split=3[p][s][q];[p]trim=0:{a0:.6f},setpts=PTS-STARTPTS[p1];"
                     f"[s]trim={a0:.6f}:{a1:.6f},setpts=(PTS-STARTPTS)/{f}[s1];"
                     f"[q]trim={a1:.6f},setpts=PTS-STARTPTS[q1];[p1][s1][q1]concat=n=3:v=1:a=0[frs]")
        vsrc = "[frs]"
        tempo = []
        rem = f
        while rem < 0.5:
            tempo.append("atempo=0.5")
            rem /= 0.5
        tempo.append(f"atempo={rem:.4f}")
        parts.append(f"{a[0]},asplit=3[ap][as][aq];[ap]atrim=0:{a0:.6f},asetpts=PTS-STARTPTS[ap1];"
                     f"[as]atrim={a0:.6f}:{a1:.6f},asetpts=PTS-STARTPTS,{','.join(tempo)},volume=0.7[as1];"
                     f"[aq]atrim={a1:.6f},asetpts=PTS-STARTPTS[aq1];[ap1][as1][aq1]concat=n=3:v=0:a=1[araw]")
    else:
        vsrc = "[fr]"
        parts.append(f"{a[0]}[araw]")
    parts.append(f"{vsrc}fps={FPS},setsar=1,format=yuv420p,tpad=stop_mode=clone:stop=15,trim=end_frame={n},"
                 f"setpts=PTS-STARTPTS[v]")
    fd = cfg["audio_join_fade_ms"] / 1000.0
    dur = n / FPS
    af = [f"volume={c.gain_db + cfg['game_audio_gain_db']:.2f}dB"]
    if fade_in:
        af.append(f"afade=t=in:st=0:d={fd:.3f}")
    if fade_out:
        af.append(f"afade=t=out:st={dur - fd:.4f}:d={fd:.3f}")
    parts.append(f"[araw]{','.join(af)},apad,atrim=end_sample={n * SPF},asetpts=PTS-STARTPTS[a]")
    return ";".join(parts)


def render_segments(seq: list[Clip], cfg: dict, work: Path, W: int, H: int, preview: bool) -> list[Path]:
    out = []
    for i, c in enumerate(seq):
        nxt = seq[i + 1] if i + 1 < len(seq) else None
        fade_in = c.transition_in != "crossfade"
        fade_out = not (nxt and nxt.transition_in == "crossfade")
        graph = segment_graph(c, W, H, cfg, fade_in, fade_out)
        s_in = c.src_in()
        src_len = c.src_out() - s_in
        cmd = ["ffmpeg", "-y", "-hide_banner", "-loglevel", "error", "-ss", f"{s_in:.6f}",
               "-t", f"{src_len + 1.0:.6f}", "-i", str(c.path)]
        if c.probe["has_audio"]:
            cmd += ["-ss", f"{s_in:.6f}", "-t", f"{src_len + 1.0:.6f}", "-i", str(c.path)]
            graph = graph.replace("[1:a]", "[1:a:0]", 1)
        else:
            cmd += ["-f", "lavfi", "-t", f"{src_len + 1.0:.3f}", "-i", f"anullsrc=r={SR}:cl=stereo"]
        enc = ["-c:v", "libx264", "-preset", "ultrafast" if preview else "medium",
               "-crf", "23" if preview else "12", "-pix_fmt", "yuv420p", "-c:a", "pcm_s16le"]
        cmd += ["-filter_complex", graph, "-map", "[v]", "-map", "[a]", "-frames:v", str(c.frames)] + enc
        key = hashlib.sha1((json.dumps(cmd) + str(c.path.stat().st_mtime)).encode()).hexdigest()[:10]
        dst = work / f"seg_{i:02d}_{c.id}_{key}.mkv"
        cmd.append(str(dst))
        if dst.exists():
            log(f"  [{i + 1:2d}/{len(seq)}] {c.id}: cached")
        else:
            log(f"  [{i + 1:2d}/{len(seq)}] {c.id}: {c.play_type}, {c.frames} frames "
                f"({'crop' + (' + keyframes' if c.keyframes else '') if c.crop else 'blurred-background fit'}"
                f"{', slow-mo' if c.slowmo else ''})")
            run(cmd)
        out.append(dst)
    return out


def text_width(font: Path, text: str, size: int) -> float:
    try:
        from PIL import ImageFont   # optional dependency
        return ImageFont.truetype(str(font), size).getlength(text)
    except Exception:
        return size * 0.72 * len(text)   # conservative estimate for bold caps


def fit_size(font: Path, text: str, max_w: float, max_size: int) -> int:
    size = max_size
    while size > 12 and text_width(font, text, size) > max_w:
        size -= 1
    return size


def resolve_font(cfg: dict, base: Path, warnings: list[str]) -> Path:
    cand = base / cfg["font_file"] if cfg.get("font_file") else None
    if cand and cand.is_file():
        return cand
    for f in FONT_FALLBACKS:
        if Path(f).is_file():
            warnings.append(f"Font '{cfg.get('font_file')}' not found - using fallback {f}")
            return Path(f)
    if shutil.which("fc-match"):
        p = subprocess.run(["fc-match", "-f", "%{file}", "sans:bold"], capture_output=True, text=True)
        if p.returncode == 0 and Path(p.stdout.strip()).is_file():
            warnings.append(f"Font '{cfg.get('font_file')}' not found - using fc-match fallback {p.stdout.strip()}")
            return Path(p.stdout.strip())
    raise InputProblems([f"No usable font: put a .ttf/.otf at {cand} or set font_file in config.json"])


def overlay_graph(seq: list[Clip], cfg: dict, W: int, H: int, font_name: str, font: Path,
                  work: Path, fit_log: list[str]) -> str:
    """Video graph: join segments (cut/crossfade) then add graphics. Inputs 0..N-1 are segments."""
    s = W / FULL_W
    px = lambda v: int(round(v * s))  # noqa: E731
    xf = cfg["crossfade_frames"]
    # frame-indexed timestamps on a 1/30 timebase so cuts and xfades stay frame-exact
    parts = [f"[{i}:v]setsar=1,settb=1/{FPS},setpts=N[s{i}]" for i in range(len(seq))]
    cur, cur_len = "[s0]", seq[0].frames
    for i in range(1, len(seq)):
        lab = f"[j{i}]"
        if seq[i].transition_in == "crossfade":
            parts.append(f"{cur}[s{i}]xfade=transition=fade:duration={xf / FPS:.6f}:"
                         f"offset={(cur_len - xf) / FPS:.6f}{lab}")
            cur_len += seq[i].frames - xf
        else:
            parts.append(f"{cur}[s{i}]concat=n=2:v=1:a=0,settb=1/{FPS}{lab}")
            cur_len += seq[i].frames
        cur = lab
    col = cfg["colors"]
    title = cfg.get("title_text") or cfg["player_name"].upper()
    sub = cfg["subtitle_text"]
    end_text = cfg.get("end_text") or f"{cfg['player_name'].upper()} | {cfg['team_short'].upper()}"
    cx = (SAFE["x0"] + SAFE["x1"]) / 2          # 495: centre of the safe area
    max_w = (SAFE["x1"] - SAFE["x0"]) - 60      # 750 px usable inside the bar

    def tfile(name, txt):
        (work / name).write_text(txt, encoding="utf-8")
        return name

    def dtext(fname, size, y, color, alpha=1.0, extra=""):
        return (f"drawtext=fontfile={font_name}:textfile={fname}:expansion=none:fontsize={px(size)}:"
                f"fontcolor={hex_color(color, alpha)}:x={px(cx)}-text_w/2:y={px(y)}{extra}")

    # Date chips (only for dates you supplied), drawn directly on the joined video
    chips = []
    if cfg["show_game_dates"]:
        for i, c in enumerate(seq):
            if c.section in ("open", "close") or not (c.game_date or c.label):
                continue
            bits = []
            if c.label:
                bits.append(str(c.label).upper())
            if c.game_date:
                d = date.fromisoformat(c.game_date)
                bits.append(f"{d.strftime('%b').upper()} {d.day}, {d.year}")
            txt = "  ·  ".join(bits)
            size = fit_size(font, txt, (SAFE["x1"] - SAFE["x0"]) - 40, 34)
            a = c.tl_in + (xf if c.transition_in == "crossfade" else 0) + 3
            b = min(c.tl_in + 66, c.tl_out - 12)
            if b > a:
                fn = tfile(f"chip_{i:02d}.txt", txt)
                chips.append(f"drawtext=fontfile={font_name}:textfile={fn}:expansion=none:"
                             f"fontsize={px(size)}:fontcolor={hex_color(col['text'])}:x={px(SAFE['x0'] + 6)}:"
                             f"y={px(262)}:box=1:boxcolor={hex_color(col['primary'], 0.85)}:"
                             f"boxborderw={px(14)}:enable='between(n,{a},{b})'")
                fit_log.append(f"date chip '{txt}' {size}px")
    if chips:
        parts.append(f"{cur}{','.join(chips)}[vb]")
        cur = "[vb]"

    # Opening title card (overlay, no separate title screen)
    o_end = min(max(seq[0].tl_out, 75), 4 * FPS + 15) / FPS
    tsize = fit_size(font, title, max_w, 92)
    ssize = fit_size(font, sub, max_w, 40)
    fit_log.append(f"title '{title}' {tsize}px, subtitle '{sub}' {ssize}px (max width {max_w}px)")
    ft, fs = tfile("title.txt", title), tfile("subtitle.txt", sub)
    parts.append(
        f"color=c=black@0.0:s={W}x{H}:r={FPS}:d={TOTAL_FRAMES / FPS},format=rgba,"
        f"drawbox=x={px(SAFE['x0'])}:y={px(1296)}:w={px(810)}:h={px(184)}:color={hex_color(col['primary'], 0.88)}:t=fill:replace=1,"
        f"drawbox=x={px(SAFE['x0'])}:y={px(1296)}:w={px(810)}:h={px(6)}:color={hex_color(col['text'], 0.95)}:t=fill:replace=1,"
        f"drawbox=x={px(SAFE['x0'])}:y={px(1474)}:w={px(810)}:h={px(6)}:color={hex_color(col['dark'], 0.9)}:t=fill:replace=1,"
        f"{dtext(ft, tsize, 1322, col['text'])},"
        f"{dtext(fs, ssize, 1322 + 92 + 18, col['text'], 0.92)},"
        f"fade=t=in:st=0.10:d=0.25:alpha=1,fade=t=out:st={o_end - 0.30:.3f}:d=0.30:alpha=1[gt]")
    parts.append(f"{cur}[gt]overlay=0:0:format=auto[vt]")

    # Closing name/team bar
    close_clip = next(c for c in seq if c.section == "close")
    c_start = close_clip.tl_in / FPS + 0.2
    esize = fit_size(font, end_text, max_w, 60)
    fit_log.append(f"end text '{end_text}' {esize}px")
    fe = tfile("endtext.txt", end_text)
    parts.append(
        f"color=c=black@0.0:s={W}x{H}:r={FPS}:d={TOTAL_FRAMES / FPS},format=rgba,"
        f"drawbox=x={px(SAFE['x0'])}:y={px(1360)}:w={px(810)}:h={px(120)}:color={hex_color(col['primary'], 0.88)}:t=fill:replace=1,"
        f"drawbox=x={px(SAFE['x0'])}:y={px(1360)}:w={px(810)}:h={px(6)}:color={hex_color(col['text'], 0.95)}:t=fill:replace=1,"
        f"{dtext(fe, esize, 1360 + (120 - esize) / 2 + 3, col['text'])},"
        f"fade=t=in:st={c_start:.3f}:d=0.30:alpha=1[ge]")
    parts.append(f"[vt][ge]overlay=0:0:format=auto,format=yuv420p,tpad=stop_mode=clone:stop=10,"
                 f"trim=end_frame={TOTAL_FRAMES},setpts=PTS-STARTPTS[vout]")
    return ";".join(parts)


def find_music(cfg: dict, base: Path, problems: list[str], warnings: list[str]) -> Path | None:
    adir = base / cfg["audio_dir"]
    if cfg.get("music_file"):
        p = adir / cfg["music_file"]
        if not p.is_file():
            problems.append(f"music_file '{cfg['music_file']}' not found in {adir}")
            return None
        return p
    files = sorted(p for p in adir.glob("*") if p.suffix.lower() in AUDIO_EXTS) if adir.is_dir() else []
    if len(files) > 1:
        problems.append(f"Several audio files in {adir} ({', '.join(f.name for f in files)}). "
                        "Set music_file in config.json to choose one.")
        return None
    if not files:
        warnings.append("No music in audio/ - using original game audio only.")
        return None
    return files[0]


def duck_expr(intervals: list[tuple[float, float]], duck_db: float, ramp: float = 0.35) -> str:
    if not intervals:
        return "1"
    terms = [f"clip(min((t-{a:.3f}+{ramp})/{ramp},({b:.3f}+{ramp}-t)/{ramp}),0,1)" for a, b in intervals]
    m = terms[0]
    for t in terms[1:]:
        m = f"max({m},{t})"
    g = 10 ** (duck_db / 20)
    return f"1-({1 - g:.4f})*{m}"


def build_audio(seq: list[Clip], segs: list[Path], music: Path | None, cfg: dict, work: Path) -> tuple[Path, dict]:
    xf = cfg["crossfade_frames"]
    cmd = ["ffmpeg", "-y", "-hide_banner", "-loglevel", "error"]
    for s in segs:
        cmd += ["-i", str(s)]
    parts = []
    cur = "[0:a]"
    for i in range(1, len(seq)):
        lab = f"[aj{i}]"
        if seq[i].transition_in == "crossfade":
            parts.append(f"{cur}[{i}:a]acrossfade=ns={xf * SPF}:c1=tri:c2=tri{lab}")
        else:
            parts.append(f"{cur}[{i}:a]concat=n=2:v=0:a=1{lab}")
        cur = lab
    info = {"music": music.name if music else None}
    if music:
        mp = ffprobe_audio_duration(music)
        info["music_duration"] = mp
        cmd += ["-ss", f"{cfg['music_start_seconds']:.3f}", "-i", str(music)]
        mi = len(segs)
        avail = mp - cfg["music_start_seconds"]
        mfade = ""
        if avail < TOTAL_FRAMES / FPS:
            mfade = f",afade=t=out:st={max(0, avail - 1.5):.3f}:d=1.5"
            info["music_note"] = f"music is only {avail:.1f}s from music_start_seconds; it ends early (not looped)"
        intervals = [(c.tl_in / FPS, c.tl_out / FPS) for c in seq if c.prominent_call]
        parts.append(f"{cur}asplit=2[game][sc]")
        parts.append(f"[{mi}:a]aresample={SR},aformat=sample_fmts=fltp:sample_rates={SR}:channel_layouts=stereo,"
                     f"atrim=duration={TOTAL_FRAMES / FPS},asetpts=PTS-STARTPTS,afade=t=in:d=0.4{mfade},"
                     f"volume={cfg['music_volume_db']:.2f}dB,"
                     f"volume='{duck_expr(intervals, cfg['music_duck_db'])}':eval=frame[mus]")
        # auto-duck: game audio (commentary/crowd) drives the compressor on the music
        parts.append("[mus][sc]sidechaincompress=threshold=0.04:ratio=6:attack=15:release=450:makeup=1[mduck]")
        parts.append("[game][mduck]amix=inputs=2:duration=first:dropout_transition=0:normalize=0[mix]")
        cur = "[mix]"
    parts.append(f"{cur}apad,atrim=end_sample={TOTAL_SAMPLES}[aout]")
    mix = work / "mix.wav"
    cmd += ["-filter_complex", ";".join(parts), "-map", "[aout]", "-c:a", "pcm_f32le", "-ar", str(SR), str(mix)]
    run(cmd)

    # two-pass loudness normalisation; aim slightly under the TP ceiling to leave AAC headroom
    L = cfg["loudness"]
    tp_target = L["true_peak_dbtp"] - 0.5
    ln = f"loudnorm=I={L['integrated_lufs']}:TP={tp_target}:LRA={L['lra']}"
    p = run(["ffmpeg", "-hide_banner", "-i", str(mix), "-af", ln + ":print_format=json", "-f", "null", "-"],
            capture=True)
    m = re.findall(r"\{[^{}]*\}", p.stderr, re.S)
    meas = json.loads(m[-1]) if m else {}
    info["loudnorm_pass1"] = meas
    fade = cfg["end_fade_seconds"]
    tail = (f"aresample={SR},atrim=end_sample={TOTAL_SAMPLES},apad=whole_len={TOTAL_SAMPLES},"
            f"afade=t=out:st={TOTAL_FRAMES / FPS - fade:.3f}:d={fade:.3f}")
    try:
        silent = float(meas.get("input_i", "-inf")) < -60
    except ValueError:
        silent = True
    if silent:
        af = tail
        info["loudnorm_note"] = "audio is (near) silent - loudness normalisation skipped"
    else:
        af = (f"{ln}:measured_I={meas['input_i']}:measured_TP={meas['input_tp']}:measured_LRA={meas['input_lra']}:"
              f"measured_thresh={meas['input_thresh']}:offset={meas['target_offset']}:linear=true,{tail}")
    final = work / "final_audio.wav"
    run(["ffmpeg", "-y", "-hide_banner", "-loglevel", "error", "-i", str(mix), "-af", af,
         "-c:a", "pcm_s24le", "-ar", str(SR), "-ac", "2", str(final)])
    return final, info


def ffprobe_audio_duration(p: Path) -> float:
    r = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(p)],
                       capture_output=True, text=True)
    try:
        return float(r.stdout.strip())
    except ValueError:
        raise InputProblems([f"ffprobe could not read music file {p.name}"])


def encode_final(seq, segs, audio, vgraph, out: Path, cfg, work: Path, preview: bool) -> None:
    ins = []
    for s in segs:
        ins += ["-i", str(s)]
    ins += ["-i", str(audio)]
    common = ["-filter_complex", vgraph, "-map", "[vout]", "-frames:v", str(TOTAL_FRAMES), "-r", str(FPS),
              "-c:v", "libx264", "-pix_fmt", "yuv420p", "-profile:v", "high",
              "-color_primaries", "bt709", "-color_trc", "bt709", "-colorspace", "bt709",
              "-g", str(FPS * 2)]
    audio_opts = ["-map", f"{len(segs)}:a", "-c:a", "aac", "-b:a",
                  f"{160 if preview else cfg['audio_bitrate_kbps']}k", "-ar", str(SR), "-ac", "2",
                  "-movflags", "+faststart", str(out)]
    base = ["ffmpeg", "-y", "-hide_banner", "-loglevel", "error"]
    if preview:
        run(base + ins + common + ["-preset", "veryfast", "-crf", "23"] + audio_opts, cwd=work)
        return
    br, mr = cfg["video_bitrate_mbps"], cfg["video_maxrate_mbps"]
    rate = ["-preset", "slow", "-level:v", "4.1", "-b:v", f"{br}M", "-maxrate", f"{mr}M",
            "-bufsize", f"{mr * 2}M", "-passlogfile", "x264pass"]
    log("  pass 1/2 ...")
    run(base + ins + common + rate + ["-pass", "1", "-an", "-f", "null", "-"], cwd=work)
    log("  pass 2/2 ...")
    run(base + ins + common + rate + ["-pass", "2"] + audio_opts, cwd=work)


# --------------------------------------------------------------------------------------
# Validation of the delivered file
# --------------------------------------------------------------------------------------
def moov_before_mdat(path: Path) -> bool | None:
    with open(path, "rb") as f:
        pos = 0
        size_total = path.stat().st_size
        while pos < size_total:
            f.seek(pos)
            hdr = f.read(16)
            if len(hdr) < 8:
                return None
            size = int.from_bytes(hdr[:4], "big")
            kind = hdr[4:8].decode("latin-1")
            if size == 1:
                size = int.from_bytes(hdr[8:16], "big")
            elif size == 0:
                size = size_total - pos
            if kind == "moov":
                return True
            if kind == "mdat":
                return False
            pos += size
    return None


def verify_output(out: Path, W: int, H: int, cfg: dict, preview: bool) -> list[dict]:
    p = subprocess.run(["ffprobe", "-v", "error", "-count_frames", "-print_format", "json", "-show_streams",
                        "-show_format", str(out)], capture_output=True, text=True)
    d = json.loads(p.stdout)
    v = next(s for s in d["streams"] if s["codec_type"] == "video")
    a = next((s for s in d["streams"] if s["codec_type"] == "audio"), {})
    checks = []

    def chk(name, ok, actual, expected):
        checks.append({"check": name, "status": "PASS" if ok else "FAIL", "actual": actual, "expected": expected})

    vb = int(v.get("bit_rate") or 0) / 1e6
    vdur = float(v.get("duration", 0))
    frames = int(v.get("nb_read_frames") or 0)
    chk("resolution", (v["width"], v["height"]) == (W, H), f"{v['width']}x{v['height']}", f"{W}x{H}")
    chk("video codec", v["codec_name"] == "h264", v["codec_name"], "h264")
    chk("pixel format", v.get("pix_fmt") == "yuv420p", v.get("pix_fmt"), "yuv420p")
    chk("frame rate", parse_rate(v.get("r_frame_rate")) == FPS and parse_rate(v.get("avg_frame_rate")) == FPS,
        f"{v.get('r_frame_rate')} (avg {v.get('avg_frame_rate')})", "30/1")
    chk("frame count", frames == TOTAL_FRAMES, frames, TOTAL_FRAMES)
    chk("video duration", abs(vdur - 60.0) < 0.0005, f"{vdur:.3f}s", "60.000s")
    adur = float(a.get("duration", 0))
    chk("audio codec", a.get("codec_name") == "aac", a.get("codec_name"), "aac")
    chk("audio sample rate", a.get("sample_rate") == str(SR), a.get("sample_rate"), str(SR))
    chk("audio duration", abs(adur - 60.0) < 0.025, f"{adur:.3f}s", "60.000s (+/- one AAC frame)")
    chk("container duration", abs(float(d["format"]["duration"]) - 60.0) < 0.025,
        f"{float(d['format']['duration']):.3f}s", "60.000s")
    if preview:
        checks.append({"check": "video bitrate", "status": "SKIP", "actual": f"{vb:.2f} Mbps",
                       "expected": "12-16 Mbps (full export only)"})
    else:
        chk("video bitrate", 12.0 <= vb <= 16.0, f"{vb:.2f} Mbps", "12-16 Mbps")
    chk("fast-start (moov before mdat)", moov_before_mdat(out) is True, moov_before_mdat(out), True)
    # loudness of the delivered AAC
    r = subprocess.run(["ffmpeg", "-hide_banner", "-nostats", "-i", str(out), "-map", "0:a",
                        "-af", "ebur128=peak=true", "-f", "null", "-"], capture_output=True, text=True)
    summ = r.stderr.split("Summary:")[-1]
    mi = re.search(r"I:\s+(-?[\d.]+|-inf) LUFS", summ)
    mp = re.search(r"True peak:\s+Peak:\s+(-?[\d.]+|-inf) dBFS", summ, re.S)
    L = cfg["loudness"]
    if mi:
        iv = float(mi.group(1))
        chk("integrated loudness", abs(iv - L["integrated_lufs"]) <= 1.0, f"{iv:.1f} LUFS",
            f"{L['integrated_lufs']} LUFS (+/-1)")
    if mp:
        pv = float(mp.group(1))
        chk("true peak", pv <= L["true_peak_dbtp"], f"{pv:.1f} dBTP", f"<= {L['true_peak_dbtp']} dBTP")
    return checks


def contact_sheet(out: Path, seq: list[Clip], dst: Path, font_name: str, work: Path) -> None:
    pts = [min(max(c.tl_in + c.frames // 2, 0), TOTAL_FRAMES - 1) for c in seq]
    pts += [45, TOTAL_FRAMES - 30]                       # title + end-text frames
    cols = 4
    while len(pts) % cols:
        pts.append(int(TOTAL_FRAMES * (len(pts) % 7 + 0.5) / 7.5))
    pts = sorted(set(pts))
    while len(pts) % cols:
        pts.append(min(pts[-1] + 15, TOTAL_FRAMES - 1) if pts[-1] + 15 < TOTAL_FRAMES else pts[0] + 8)
        pts = sorted(set(pts))
    rows = len(pts) // cols
    sel = "+".join(f"eq(n,{n})" for n in pts)
    (work / "cs_label.txt").write_text("%{pts:hms}  f%{eif:n:d}", encoding="utf-8")
    # safe-area guide (yellow) drawn on thumbnails only
    vf = (f"select='{sel}',scale=270:480,setsar=1,"
          f"drawbox=x={90 // 4}:y={240 // 4}:w={810 // 4}:h={1260 // 4}:color=yellow@0.7:t=1,"
          f"drawtext=fontfile={font_name}:textfile=cs_label.txt:fontsize=16:fontcolor=white:"
          f"box=1:boxcolor=black@0.6:boxborderw=4:x=6:y=h-26,"
          f"tile={cols}x{rows}:padding=6:margin=6:color=0x222222")
    (work / "cs_frames.txt").write_text(json.dumps(pts), encoding="utf-8")
    run(["ffmpeg", "-y", "-hide_banner", "-loglevel", "error", "-i", str(out), "-vf", vf,
         "-fps_mode", "passthrough", "-frames:v", "1", "-q:v", "3", str(dst)], cwd=work)


# --------------------------------------------------------------------------------------
# Reports
# --------------------------------------------------------------------------------------
def framing_desc(c: Clip) -> str:
    if c.crop:
        k = f" + {len(c.keyframes)} keyframes" if c.keyframes else ""
        return f"crop {c.crop['w']}x{c.crop['h']}@{c.crop['x']},{c.crop['y']}{k}"
    return "full frame on blurred background"


def write_edl(seq: list[Clip], rep: Path) -> None:
    rows = []
    for i, c in enumerate(seq, 1):
        rows.append({
            "order": i, "clip_id": c.id, "section": c.section, "play_type": c.play_type, "rank": c.rank,
            "game_date": c.game_date or "", "source_file": c.file,
            "source_in": f"{c.src_in():.3f}", "source_out": f"{c.src_out():.3f}",
            "source_in_hms": hms(c.src_in()), "source_out_hms": hms(c.src_out()),
            "requested_in_out": f"{hms(c.start)}-{hms(c.end)}",
            "trim_head_s": f"{c.head_trim / FPS:.3f}", "trim_tail_s": f"{c.tail_trim / FPS:.3f}",
            "timeline_in_frame": c.tl_in, "timeline_out_frame": c.tl_out, "frames": c.frames,
            "timeline_in_tc": tc(c.tl_in), "timeline_out_tc": tc(c.tl_out),
            "timeline_in_s": f"{c.tl_in / FPS:.3f}", "timeline_out_s": f"{c.tl_out / FPS:.3f}",
            "transition_in": c.transition_in, "framing": framing_desc(c),
            "slowmo": (f"{hms(c.slowmo['start'])}-{hms(c.slowmo['end'])} x{c.slowmo['factor']}" if c.slowmo else ""),
            "prominent_call": c.prominent_call, "source_has_audio": c.probe["has_audio"],
        })
    with open(rep / "edl.csv", "w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=list(rows[0].keys()))
        w.writeheader()
        w.writerows(rows)
    (rep / "edl.json").write_text(json.dumps({"fps": FPS, "total_frames": TOTAL_FRAMES, "clips": rows}, indent=2),
                                  encoding="utf-8")


def print_plan(seq: list[Clip], cfg: dict) -> None:
    log(f"\n{'#':>2}  {'timeline':<23} {'frames':>6}  {'section':<9} {'type':<14} {'clip':<12} source range")
    for i, c in enumerate(seq, 1):
        log(f"{i:>2}  {tc(c.tl_in)}-{tc(c.tl_out)} {c.frames:>6}  {c.section:<9} {c.play_type:<14} "
            f"{c.id:<12} {c.file} {hms(c.src_in())}-{hms(c.src_out())}"
            f"{'  [xfade in]' if c.transition_in == 'crossfade' else ''}{'  [slow-mo]' if c.slowmo else ''}")
    log(f"    total: {seq[-1].tl_out} frames = {seq[-1].tl_out / FPS:.3f}s")
    log("\n  section     planned      target")
    for s in ("open",) + MID_SECTIONS + ("close",):
        cs = [c for c in seq if c.section == s]
        t = cfg["sections"][s]
        if cs:
            log(f"  {s:<9} {cs[0].tl_in / FPS:5.1f}-{cs[-1].tl_out / FPS:5.1f}s   {t['start']:>2}-{t['end']}s")
        else:
            log(f"  {s:<9}     (empty)     {t['start']:>2}-{t['end']}s")


def write_review(seq, notes, warnings, checks, audio_info, fit_log, rep: Path, cfg, out: Path, preview) -> None:
    L = []
    L.append(f"# Review report - {out.name}{' (PREVIEW)' if preview else ''}\n")
    L.append("## Automated delivery checks\n")
    L.append("| check | status | actual | expected |\n|---|---|---|---|")
    for c in checks:
        L.append(f"| {c['check']} | {c['status']} | {c['actual']} | {c['expected']} |")
    L.append("\n## Edit notes\n")
    L += [f"- {n}" for n in notes] or ["- none"]
    L.append("\n## Input warnings\n")
    L += [f"- {w}" for w in warnings] or ["- none"]
    L.append("\n## Needs human review\n")
    L.append("Open `contact_sheet.jpg` (yellow box = text safe area x 90-900, y 240-1500) and watch the "
             "full video once with headphones. Specifically check:\n")
    for c in seq:
        items = []
        if c.crop and c.keyframes:
            items.append("keyframed crop - confirm the player, ball and (when it matters) defender/rim stay in frame "
                         "and the pan is smooth")
        elif c.crop:
            items.append("static crop - confirm the player, ball and rim stay in frame for the whole clip; "
                         "check that broadcast logos/score bug you need are not cropped off")
        else:
            items.append("full frame on blurred background - action is small on a phone; add crop coordinates "
                         "if you want a tighter frame")
        if c.basket_time is None and c.play_type != "celebration":
            items.append("no basket_time annotated - confirm the clip doesn't end before the ball reaches the "
                         "basket (or teammate's finish for assists)")
        if c.head_trim or c.tail_trim:
            items.append(f"auto-trimmed {c.head_trim / FPS:.2f}s from start / {c.tail_trim / FPS:.2f}s from end "
                         "to hit exactly 60s - confirm the setup and finish are intact")
        if not c.probe["has_audio"]:
            items.append("source has NO audio - silence was inserted (music only, if any)")
        if c.slowmo:
            items.append("slow-motion moment - check motion smoothness and the stretched audio")
        if c.prominent_call:
            items.append("marked prominent_call - confirm the broadcast call is clearly audible over music")
        if c.probe["interlaced"]:
            items.append("interlaced source was deinterlaced - check for combing on fast motion")
        L.append(f"- **{c.id}** ({c.play_type}, {tc(c.tl_in)}): " + "; ".join(items))
    L.append("\n### Audio\n")
    if audio_info.get("music"):
        L.append(f"- Music: `{audio_info['music']}` at {cfg['music_volume_db']} dB with sidechain ducking under game "
                 f"audio and extra {cfg['music_duck_db']} dB ducking on prominent_call clips. Confirm you hold a "
                 "licence for this track and that commentary stays on top.")
        if audio_info.get("music_note"):
            L.append(f"- {audio_info['music_note']}")
    else:
        L.append("- No music: original game audio only.")
    if audio_info.get("loudnorm_note"):
        L.append(f"- {audio_info['loudnorm_note']}")
    L.append("- Listen at every cut for clicks or abrupt crowd jumps (25 ms join fades are applied).")
    L.append("\n### Text\n")
    L += [f"- {f}" for f in fit_log]
    L.append("- No statistics are added. Dates/labels appear only where you supplied them in clips.json.")
    L.append("- Confirm the player name, team name and any dates are correct before posting.")
    (rep / "review_report.md").write_text("\n".join(L) + "\n", encoding="utf-8")


def write_missing(problems: list[str], rep: Path, clips_path: Path, cfg: dict) -> None:
    rep.mkdir(parents=True, exist_ok=True)
    for stale in ("edl.csv", "edl.json"):
        (rep / stale).unlink(missing_ok=True)
    body = ["# What you need to provide\n",
            "No video was produced. Fix the items below and run the script again.\n"]
    body += [f"- {p}" for p in problems]
    body += ["", "## Reminder", f"- Footage: put licensed .mp4/.mov game footage in `{cfg['input_dir']}/`.",
             f"- Timestamps: copy `clips.example.json` to `{clips_path.name}` and enter, for each real play, the "
             "file, start, end, play_type, rank and (ideally) basket_time and game_date.",
             f"- Music (optional): one licensed instrumental in `{cfg['audio_dir']}/`.",
             "- Run `python make_short.py --check` to validate without rendering."]
    (rep / "missing_inputs.md").write_text("\n".join(body) + "\n", encoding="utf-8")


# --------------------------------------------------------------------------------------
# Main
# --------------------------------------------------------------------------------------
def main() -> int:
    ap = argparse.ArgumentParser(description="Build an exactly 60s 1080x1920 highlight Short from your footage.")
    ap.add_argument("--config", default="config.json")
    ap.add_argument("--clips", default="clips.json")
    mode = ap.add_mutually_exclusive_group()
    mode.add_argument("--preview", action="store_true", help="fast 540x960 preview render")
    mode.add_argument("--check", action="store_true", help="validate inputs and print the plan only")
    args = ap.parse_args()

    for tool in ("ffmpeg", "ffprobe"):
        if not shutil.which(tool):
            log(f"ERROR: {tool} not found on PATH. Install FFmpeg 5.0+ first.")
            return 1

    cfg_path = Path(args.config).resolve()
    base = cfg_path.parent if cfg_path.is_file() else Path(__file__).resolve().parent
    user_cfg = load_json(cfg_path, "config") if cfg_path.is_file() else {}
    cfg = deep_merge(DEFAULT_CONFIG, user_cfg)
    rep = base / cfg["reports_dir"]
    clips_path = Path(args.clips)
    clips_path = clips_path if clips_path.is_absolute() else base / clips_path
    warnings: list[str] = []

    try:
        if not clips_path.is_file():
            raise InputProblems([f"{clips_path.name} not found in {base}. Copy clips.example.json to "
                                 f"{clips_path.name} and replace the placeholder entries with your real plays."])
        raw = load_json(clips_path, clips_path.name)
        clips, problems, warnings = validate_clips(raw, cfg, base)
        music = find_music(cfg, base, problems, warnings)
        if problems:
            raise InputProblems(problems)
        font = resolve_font(cfg, base, warnings)
    except InputProblems as e:
        log("\nCANNOT BUILD THE SHORT - inputs are missing or invalid:\n")
        for p in e.problems:
            log(f"  - {p}")
        write_missing(e.problems, rep, clips_path, cfg)
        log(f"\n(saved to {rep / 'missing_inputs.md'})  No video was produced.")
        return 2

    for w in warnings:
        log(f"  warning: {w}")
    try:
        seq, notes, dropped = build_plan(clips, cfg)
    except FitError as e:
        log(f"\nCANNOT BUILD AN EXACT 60.000s EDIT:\n  {e}\n\nNo video was produced.")
        write_missing([str(e)], rep, clips_path, cfg)
        return 3
    for n in notes:
        log(f"  note: {n}")
    print_plan(seq, cfg)
    rep.mkdir(parents=True, exist_ok=True)
    write_edl(seq, rep)
    (rep / "missing_inputs.md").unlink(missing_ok=True)
    if args.check:
        log(f"\nCheck OK. Plan + EDL written to {rep}/edl.csv. Run without --check to render.")
        return 0

    preview = args.preview
    W, H = (540, 960) if preview else (FULL_W, FULL_H)
    work = base / cfg["work_dir"] / ("preview" if preview else "full")
    work.mkdir(parents=True, exist_ok=True)
    font_name = "font" + font.suffix.lower()
    shutil.copyfile(font, work / font_name)
    out = base / (cfg["preview_output"] if preview else cfg["output"])

    log(f"\n[1/5] Normalising {len(seq)} clips to {W}x{H} @ {FPS} fps ...")
    segs = render_segments(seq, cfg, work, W, H, preview)
    log("[2/5] Building audio (joins, music ducking, two-pass loudness) ...")
    audio, audio_info = build_audio(seq, segs, music, cfg, work)
    log("[3/5] Encoding final video" + (" (preview)" if preview else " (two-pass H.264)") + " ...")
    fit_log: list[str] = []
    vgraph = overlay_graph(seq, cfg, W, H, font_name, font, work, fit_log)
    encode_final(seq, segs, audio, vgraph, out, cfg, work, preview)
    log("[4/5] Verifying output with ffprobe ...")
    checks = verify_output(out, W, H, cfg, preview)
    log("[5/5] Contact sheet + reports ...")
    sheet = rep / ("contact_sheet_preview.jpg" if preview else "contact_sheet.jpg")
    contact_sheet(out, seq, sheet, font_name, work)
    (rep / "validation.json").write_text(json.dumps({"output": str(out), "preview": preview, "checks": checks,
                                                     "audio": audio_info}, indent=2), encoding="utf-8")
    write_review(seq, notes, warnings, checks, audio_info, fit_log, rep, cfg, out, preview)

    log("")
    for c in checks:
        log(f"  {c['status']:<4}  {c['check']:<30} {c['actual']}  (expected {c['expected']})")
    failed = [c for c in checks if c["status"] == "FAIL"]
    log(f"\nOutput: {out}\nReports: {rep}/ (edl.csv, edl.json, {sheet.name}, validation.json, review_report.md)")
    if failed:
        log(f"\n{len(failed)} check(s) FAILED - see review_report.md")
        return 4
    log("\nAll automated checks passed. Items needing human review are listed in review_report.md.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
