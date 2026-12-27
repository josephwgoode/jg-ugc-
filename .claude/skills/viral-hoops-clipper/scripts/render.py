"""Build the 1080x1920 clip. Text is drawn with Pillow, so any ffmpeg works."""
import subprocess
import tempfile
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

from moments import MAX_LEN, MIN_LEN, probe

W, H = 1080, 1920
NAVY, ORANGE, LIGHT, WHITE = "#12274A", "#FF7A1A", "#FFB27A", "#F4F5F0"
VIDEO_TOP, VIDEO_BOTTOM = 390, 1490  # footage sits here whole; text stays outside
CAPTION_Y = 1550
FONTS = (
    "/System/Library/Fonts/Supplemental/Arial Bold.ttf",
    "/Library/Fonts/Arial Bold.ttf",
    "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
)


def font(size):
    for f in FONTS:
        if Path(f).exists():
            return ImageFont.truetype(f, size)
    return ImageFont.load_default(size)


def wrap(draw, text, fnt, width):
    lines, line = [], ""
    for word in text.split():
        trial = f"{line} {word}".strip()
        if line and draw.textlength(trial, font=fnt) > width:
            lines.append(line)
            line = word
        else:
            line = trial
    return lines + [line] if line else lines


def fit(draw, text, sizes, width, max_lines):
    for size in sizes:
        fnt = font(size)
        lines = wrap(draw, text, fnt, width)
        if len(lines) <= max_lines and all(draw.textlength(l, font=fnt) <= width for l in lines):
            return fnt, lines, size
    raise ValueError(f"text too long for the screen, shorten it: {text!r}")


def header(hook, credit, chip, out):
    img = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    d.rectangle((0, 0, W, VIDEO_TOP), fill=NAVY)
    f = font(30)
    w = d.textlength(chip, font=f)
    d.rounded_rectangle(((W - w) / 2 - 26, 70, (W + w) / 2 + 26, 124), 27, fill=ORANGE)
    d.text((W / 2, 97), chip, font=f, fill=NAVY, anchor="mm")
    fnt, lines, size = fit(d, hook, (68, 60, 52, 44), 960, 2)
    y = 232 - (len(lines) - 1) * size * 0.58
    for line in lines:
        d.text((W / 2, y), line, font=fnt, fill=WHITE, anchor="mm")
        y += size * 1.16
    fnt, lines, _ = fit(d, credit, (32, 28, 24, 20), 1000, 1)
    d.text((W / 2, 352), lines[0], font=fnt, fill=LIGHT, anchor="mm")
    img.save(out)


def caption(text, out):
    img = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    fnt, lines, size = fit(d, text, (54, 46, 40), 900, 2)
    for i, line in enumerate(lines):
        d.text((W / 2, CAPTION_Y + i * size * 1.2), line, font=fnt, fill=WHITE,
               anchor="mm", stroke_width=5, stroke_fill="black")
    img.save(out)


def render(src, out, start, end, hook, credit, captions=(), chip="COACH JOE GOODE HQ"):
    """captions: [{"start": s, "end": s, "text": t}], timed from the clip's start."""
    info = probe(src)
    length = end - start
    if start < 0 or end > info["duration"] + 0.1:
        raise ValueError(f"window {start}-{end} is outside the {info['duration']:.1f}s video")
    if not MIN_LEN <= length <= MAX_LEN:
        raise ValueError(f"clip is {length:.1f}s; it must be {MIN_LEN:.0f}-{MAX_LEN:.0f}s")
    if not hook.strip() or not credit.strip():
        raise ValueError("a hook and a credit are both required")
    area = VIDEO_BOTTOM - VIDEO_TOP
    out = Path(out)
    with tempfile.TemporaryDirectory() as tmp:
        head = Path(tmp) / "head.png"
        header(hook, credit, chip, head)
        inputs = ["-ss", str(start), "-t", str(length), "-i", str(src), "-i", str(head)]
        graph = (
            "[0:v]setpts=PTS-STARTPTS,fps=30,split[a][b];"
            f"[a]scale={W}:{H}:force_original_aspect_ratio=increase,crop={W}:{H},"
            "scale=108:192,boxblur=6,scale=1080:1920,eq=brightness=-0.25,setsar=1[bg];"
            f"[b]scale={W}:{area}:force_original_aspect_ratio=decrease:force_divisible_by=2,setsar=1[fg];"
            f"[bg][fg]overlay=(W-w)/2:{VIDEO_TOP}+({area}-h)/2[v0];[v0][1:v]overlay[v1]")
        last = "v1"
        for i, c in enumerate(captions):
            if not 0 <= c["start"] < c["end"]:
                raise ValueError(f"bad caption times: {c}")
            png = Path(tmp) / f"cap{i}.png"
            caption(c["text"], png)
            inputs += ["-i", str(png)]
            graph += (f";[{last}][{i + 2}:v]overlay="
                      f"enable='gte(t,{float(c['start'])})*lt(t,{float(c['end'])})'[v{i + 2}]")
            last = f"v{i + 2}"
        audio = (["-map", "0:a:0", "-af", "loudnorm=I=-14:TP=-1.5", "-c:a", "aac", "-ar", "48000"]
                 if info["has_audio"] else ["-an"])
        part = out.with_name(out.stem + ".part.mp4")
        subprocess.run(
            ["ffmpeg", "-v", "error", "-nostdin", "-y", *inputs, "-filter_complex", graph,
             "-map", f"[{last}]", *audio, "-t", str(length), "-c:v", "libx264", "-crf", "20",
             "-preset", "medium", "-pix_fmt", "yuv420p", "-movflags", "+faststart", str(part)],
            check=True)
        part.replace(out)
    return out
