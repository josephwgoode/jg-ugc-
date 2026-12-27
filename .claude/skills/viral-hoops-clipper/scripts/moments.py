"""Suggest the best 7-30 second windows from sound and motion."""
import json
import subprocess
from array import array

MIN_LEN, MAX_LEN = 7.0, 30.0
STEP = 0.5  # seconds per sample


def probe(path):
    out = subprocess.run(
        ["ffprobe", "-v", "error", "-show_entries",
         "format=duration:stream=codec_type,width,height", "-of", "json", str(path)],
        check=True, capture_output=True, text=True).stdout
    data = json.loads(out)
    streams = data.get("streams", [])
    if not any(s["codec_type"] == "video" for s in streams):
        raise ValueError(f"no video in {path}")
    return {"duration": float(data["format"]["duration"]),
            "has_audio": any(s["codec_type"] == "audio" for s in streams)}


def _raw(args):
    return subprocess.run(["ffmpeg", "-v", "error", "-nostdin", *args, "-"],
                          check=True, capture_output=True).stdout


def loudness(path):
    rate = 4000
    data = _raw(["-i", str(path), "-vn", "-ac", "1", "-ar", str(rate), "-f", "s16le"])
    pcm = array("h", data[: len(data) // 2 * 2])
    n = int(rate * STEP)
    chunks = [pcm[i:i + n] for i in range(0, len(pcm), n)]
    return [(sum(x * x for x in c) / len(c)) ** 0.5 for c in chunks if len(c)]


def motion(path):
    side = 32
    data = _raw(["-i", str(path), "-an", "-vf", f"fps={1 / STEP},scale={side}:{side},format=gray",
                 "-f", "rawvideo"])
    size = side * side
    frames = [data[i:i + size] for i in range(0, len(data) - size + 1, size)]
    diffs = [sum(abs(a - b) for a, b in zip(p, q)) / size for p, q in zip(frames, frames[1:])]
    return [0.0, *diffs]


def _scale(values):
    top = max(values, default=0)
    return [v / top for v in values] if top else [0.0] * len(values)


def best_windows(scores, duration, length, count=3):
    """Non-overlapping (start, end, score), best first."""
    if duration < MIN_LEN:
        raise ValueError(f"video is {duration:.1f}s; clips need at least {MIN_LEN:.0f}s")
    length = max(MIN_LEN, min(MAX_LEN, length, duration))
    n = max(1, int(length / STEP))
    starts = [i * STEP for i in range(int((duration - length) / STEP) + 1)] or [0.0]
    ranked = []
    for s in starts:
        i = int(s / STEP)
        part = scores[i:i + n]
        ranked.append((round(s, 2), round(s + length, 2), sum(part) / n))
    ranked.sort(key=lambda w: (-w[2], w[0]))
    picks = []
    for w in ranked:
        if all(w[1] <= p[0] or w[0] >= p[1] for p in picks):
            picks.append(w)
        if len(picks) == count:
            break
    return picks


def suggest(path, length=15.0, count=3):
    info = probe(path)
    move = _scale(motion(path))
    sound = _scale(loudness(path)) if info["has_audio"] else [0.0] * len(move)
    size = max(len(move), len(sound))
    move += [0.0] * (size - len(move))
    sound += [0.0] * (size - len(sound))
    scores = [0.6 * a + 0.4 * m for a, m in zip(sound, move)]
    return best_windows(scores, info["duration"], length, count)


def contact_sheet(path, out, duration):
    """12 frames across the video, so the agent can look before choosing."""
    subprocess.run(
        ["ffmpeg", "-v", "error", "-nostdin", "-y", "-i", str(path), "-vf",
         f"fps={12 / duration:.6f},scale=320:320:force_original_aspect_ratio=decrease,"
         "pad=320:320:(ow-iw)/2:(oh-ih)/2,tile=4x3", "-frames:v", "1", str(out)], check=True)
