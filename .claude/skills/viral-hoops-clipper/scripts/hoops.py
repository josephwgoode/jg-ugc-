#!/usr/bin/env python3
"""Command line for the viral-hoops-clipper skill. Data lives in ~/ViralHoops."""
import argparse
import json
import os
import shutil
import subprocess
import sys
from datetime import datetime, time, timedelta
from pathlib import Path
from zoneinfo import ZoneInfo

import moments
import store

PT = ZoneInfo("America/Los_Angeles")
SLOTS = {
    "coachjoegoode": [("tiktok", time(11)), ("tiktok", time(14, 30)), ("tiktok", time(19)), ("youtube", time(19))],
    "theshammgodcrossover": [("instagram", time(12)), ("instagram", time(18))],
}
NAMES = {  # page: (chip on the clip, credit for own footage)
    "coachjoegoode": ("COACH JOE GOODE HQ", "Coach Joe Goode"),
    "theshammgodcrossover": ("THE SHAMMGOD CROSSOVER", "@theshammgodcrossover"),
}


def home():
    p = Path(os.environ.get("VIRAL_HOOPS_HOME", Path.home() / "ViralHoops"))
    for d in ("sources", "clips"):
        (p / d).mkdir(parents=True, exist_ok=True)
    return p


def next_slots(now, count_days=1, page="coachjoegoode"):
    """The next open day of posting times: today's if none have passed, else tomorrow's."""
    now = now.astimezone(PT)
    day = now.date()
    if now.time() >= SLOTS[page][0][1]:
        day += timedelta(days=1)
    return [{"platform": p, "publishAt": datetime.combine(day + timedelta(days=n), t, PT).isoformat()}
            for n in range(count_days) for p, t in SLOTS[page]]


def fetch(db, key, file=None, page="coachjoegoode"):
    video = store.get(db, key)
    permit = store.require_clearance(db, video, page)
    stem = key.replace(":", "_")
    folder = home() / "sources"
    if file:
        src = Path(file).expanduser().resolve()
        moments.probe(src)
        dest = folder / (stem + src.suffix.lower())
        if src != dest.resolve():
            shutil.copy2(src, dest)
    else:
        dest = folder / f"{stem}.mp4"
        subprocess.run(
            [sys.executable, "-m", "yt_dlp", "--no-playlist", "--quiet", "--no-warnings",
             "-f", "bv*[height<=1920]+ba/b", "--merge-output-format", "mp4",
             "--remux-video", "mp4", "-o", str(folder / f"{stem}.%(ext)s"), "--", video["url"]],
            check=True)
        moments.probe(dest)
    store.update(db, key, status="fetched", source_file=str(dest), basis_used=permit["basis"])
    return dest


def render_clip(db, key, start, end, hook, captions, page="coachjoegoode"):
    from render import render  # needs Pillow; the other commands do not
    video = store.get(db, key)
    permit = store.require_clearance(db, video, page)  # permission may have ended since the download
    if not video["source_file"]:
        raise ValueError(f"fetch {key} first")
    if permit["basis"] != "own" and not video["handle"]:
        raise ValueError("no creator handle on record, so the clip cannot be credited")
    names = {"instagram": "Instagram", "tiktok": "TikTok", "youtube": "YouTube", "x": "X"}
    credit = (NAMES[page][1] if permit["basis"] == "own"
              else f"Video: @{video['handle']} on {names[video['platform']]}")
    if permit["basis"] == "cc":
        credit += " (CC BY)"
    out = home() / "clips" / f"{key.replace(':', '_')}_{page}_{start:g}-{end:g}.mp4"
    render(video["source_file"], out, start, end, hook, credit, captions, NAMES[page][0])
    store.update(db, key, status="rendered", clip_file=str(out), page=page, basis_used=permit["basis"])
    return out


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__)
    sub = ap.add_subparsers(dest="cmd", required=True)
    p = sub.add_parser("permit", help="record that a creator or video is cleared")
    p.add_argument("--platform", required=True, choices=list(store.HOSTS))
    p.add_argument("--handle")
    p.add_argument("--url")
    p.add_argument("--basis", required=True, choices=store.BASES)
    p.add_argument("--evidence", required=True)
    p.add_argument("--expires", help="YYYY-MM-DD")
    sub.add_parser("permits")
    p = sub.add_parser("revoke")
    p.add_argument("id", type=int)
    p = sub.add_parser("ingest", help="add search results from a JSON file")
    p.add_argument("file")
    p = sub.add_parser("queue")
    p.add_argument("lane", choices=("cleared", "not-cleared"))
    p.add_argument("--limit", type=int, default=10)
    p = sub.add_parser("fetch")
    p.add_argument("key")
    p.add_argument("--file", help="use a file you already have")
    p = sub.add_parser("moments")
    p.add_argument("key")
    p.add_argument("--length", type=float, default=15)
    p = sub.add_parser("render")
    p.add_argument("key")
    p.add_argument("--start", type=float, required=True)
    p.add_argument("--end", type=float, required=True)
    p.add_argument("--hook", required=True)
    p.add_argument("--captions", help="JSON file of {start,end,text}")
    p = sub.add_parser("mark")
    p.add_argument("key")
    p.add_argument("--status", choices=store.STATUSES)
    p.add_argument("--footage", choices=("original", "third_party", "unknown"))
    p.add_argument("--post-ref")
    p.add_argument("--result-views", type=int)
    p.add_argument("--note")
    sub.add_parser("slots")
    p = sub.add_parser("reposts", help="Reels to repost with Instagram's own button")
    p.add_argument("--limit", type=int, default=10)
    for name in ("permit", "queue", "fetch", "render", "slots"):
        sub.choices[name].add_argument("--page", choices=store.PAGES, default=store.PAGES[0])
    sub.add_parser("report")
    a = ap.parse_args(argv)
    db = store.connect(home() / "hoops.db")
    try:
        if a.cmd == "permit":
            print("permit", store.add_permit(db, a.platform, a.basis, a.evidence, a.handle, a.url, a.expires, a.page))
        elif a.cmd == "permits":
            print(store.as_json(db.execute("SELECT * FROM permits")))
        elif a.cmd == "revoke":
            if not db.execute("UPDATE permits SET revoked=1 WHERE id=?", (a.id,)).rowcount:
                raise KeyError(f"no permit {a.id}")
            db.commit()
            print("revoked", a.id)
        elif a.cmd == "ingest":
            added, rejected = store.ingest(db, json.loads(Path(a.file).read_text()))
            print(json.dumps({"added": added, "rejected": rejected}, indent=2))
        elif a.cmd == "queue":
            print(store.as_json(store.queue(db, a.lane, a.limit, page=a.page)))
        elif a.cmd == "reposts":
            print(store.as_json(store.repost_list(db, a.limit)))
        elif a.cmd == "fetch":
            print(fetch(db, a.key, a.file, a.page))
        elif a.cmd == "moments":
            src = store.get(db, a.key)["source_file"]
            if not src:
                raise ValueError(f"fetch {a.key} first")
            sheet = Path(src).with_suffix(".jpg")
            moments.contact_sheet(src, sheet, moments.probe(src)["duration"])
            wins = [{"start": s, "end": e, "score": round(x, 3)} for s, e, x in moments.suggest(src, a.length)]
            print(json.dumps({"windows": wins, "contact_sheet": str(sheet)}, indent=2))
        elif a.cmd == "render":
            caps = json.loads(Path(a.captions).read_text()) if a.captions else []
            print(render_clip(db, a.key, a.start, a.end, a.hook, caps, a.page))
        elif a.cmd == "mark":
            fields = {k: getattr(a, k) for k in ("status", "footage", "post_ref", "result_views", "note")
                      if getattr(a, k) is not None}
            store.update(db, a.key, **fields)
            print("updated", a.key)
        elif a.cmd == "slots":
            print(json.dumps(next_slots(datetime.now(PT), page=a.page), indent=2))
        elif a.cmd == "report":
            print(store.as_json(db.execute(
                "SELECT key,page,url,handle,title,views,multiplier,basis_used,status,post_ref,result_views,note "
                "FROM videos WHERE status<>'found' ORDER BY result_views IS NULL, result_views DESC")))
    except (store.NotCleared, ValueError, KeyError, OSError) as e:
        print(f"error: {e.args[0] if isinstance(e, KeyError) else e}", file=sys.stderr)
        return 2
    except subprocess.CalledProcessError as e:
        print(f"error: {Path(str(e.cmd[0])).name} failed", file=sys.stderr)
        return 3
    finally:
        db.close()
    return 0


if __name__ == "__main__":
    sys.exit(main())
