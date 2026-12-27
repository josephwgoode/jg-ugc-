"""Records, view filter, ranking and the rights check."""
import json
import re
import sqlite3
from datetime import date, datetime, timezone
from urllib.parse import urlparse

MIN_VIEWS = 10_000  # a video needs MORE than this
HOSTS = {
    "instagram": ("instagram.com",),
    "tiktok": ("tiktok.com",),
    "youtube": ("youtube.com", "youtu.be"),
    "x": ("x.com", "twitter.com"),
}
BASES = ("own", "permission", "cc")
STATUSES = ("found", "fetched", "rendered", "drafted", "scheduled", "posted", "skipped")

SCHEMA = """
CREATE TABLE IF NOT EXISTS videos(
  key TEXT PRIMARY KEY, platform TEXT, url TEXT, handle TEXT, title TEXT,
  views INTEGER, multiplier REAL, footage TEXT, found_at TEXT,
  status TEXT DEFAULT 'found', source_file TEXT, clip_file TEXT,
  basis_used TEXT, post_ref TEXT, result_views INTEGER, note TEXT);
CREATE TABLE IF NOT EXISTS permits(
  id INTEGER PRIMARY KEY, platform TEXT, handle TEXT, url TEXT, basis TEXT,
  evidence TEXT, expires TEXT, added_at TEXT, revoked INTEGER DEFAULT 0);
"""


class NotCleared(Exception):
    pass


def connect(path):
    db = sqlite3.connect(path)
    db.row_factory = sqlite3.Row
    db.executescript(SCHEMA)
    return db


def now():
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def parse_views(value):
    """12000, '12,000', '12.5K' and '1.2M' become integers; anything else None."""
    if isinstance(value, bool) or value is None:
        return None
    if isinstance(value, (int, float)):
        return int(value)
    m = re.fullmatch(r"\s*([\d,]*\.?\d+)\s*([kmb]?)\s*(?:views)?\s*", str(value).lower())
    if not m:
        return None
    scale = {"": 1, "k": 1e3, "m": 1e6, "b": 1e9}[m[2]]
    return int(round(float(m[1].replace(",", "")) * scale))


def norm_handle(handle):
    return str(handle or "").strip().lstrip("@").lower()


def video_key(platform, url):
    """One key per video, whatever share link it came from."""
    if platform not in HOSTS:
        raise ValueError(f"unknown platform: {platform}")
    u = urlparse(url)
    host = (u.hostname or "").lower()
    if u.scheme != "https" or not any(host == h or host.endswith("." + h) for h in HOSTS[platform]):
        raise ValueError(f"not a {platform} link: {url}")
    patterns = {
        "instagram": r"/(?:reels?|p|tv)/([\w-]+)",
        "tiktok": r"/video/(\d+)",
        "x": r"/status/(\d+)",
        "youtube": r"/(?:shorts|embed|live)/([\w-]{11})",
    }
    m = re.search(patterns[platform], u.path)
    if platform == "youtube" and not m:
        m = re.search(r"(?:^|&)v=([\w-]{11})", u.query)
        if not m and host.endswith("youtu.be"):
            m = re.match(r"/([\w-]{11})", u.path)
    if not m:
        raise ValueError(f"no video id in link (use the full link, not a short one): {url}")
    return f"{platform}:{m[1]}"


def add_permit(db, platform, basis, evidence, handle=None, url=None, expires=None):
    if platform not in HOSTS:
        raise ValueError(f"unknown platform: {platform}")
    if basis not in BASES:
        raise ValueError(f"basis must be one of {BASES}")
    if not (evidence or "").strip():
        raise ValueError("evidence is required: where and when they said yes")
    if bool(handle) == bool(url):
        raise ValueError("give a handle or a url, not both")
    if basis == "cc" and not url:
        raise ValueError("Creative Commons applies to one video: give its url")
    if expires:
        date.fromisoformat(expires)
    key = video_key(platform, url) if url else None
    cur = db.execute(
        "INSERT INTO permits(platform,handle,url,basis,evidence,expires,added_at) VALUES(?,?,?,?,?,?,?)",
        (platform, norm_handle(handle) or None, key, basis, evidence.strip(), expires, now()))
    db.commit()
    return cur.lastrowid


def clearance(db, video, today=None):
    """Return the permit that clears this video, or None."""
    if video["footage"] != "original":
        return None  # an uploader cannot license footage they did not film
    today = (today or date.today()).isoformat()
    return db.execute(
        """SELECT * FROM permits WHERE revoked=0 AND platform=?
           AND (expires IS NULL OR expires>=?)
           AND (url=? OR (url IS NULL AND handle<>'' AND handle=?))
           ORDER BY basis='own' DESC, id LIMIT 1""",
        (video["platform"], today, video["key"], video["handle"])).fetchone()


def require_clearance(db, video):
    permit = clearance(db, video)
    if permit is None:
        why = ("the uploader is not confirmed as the person who filmed it"
               if video["footage"] != "original" else "no permission on record")
        raise NotCleared(f"{video['key']} is not cleared: {why}")
    return permit


def ingest(db, items, min_views=MIN_VIEWS):
    """Add candidates. Returns (added keys, [(link, reason)])."""
    added, rejected = [], []
    for item in items:
        url = str(item.get("url", ""))
        try:
            platform = str(item.get("platform", "")).lower()
            key = video_key(platform, url)
        except ValueError as e:
            rejected.append((url, str(e)))
            continue
        views = parse_views(item.get("views"))
        if views is None or views <= min_views:
            rejected.append((url, f"views {item.get('views')!r} not over {min_views}"))
            continue
        footage = item.get("footage", "unknown")
        if footage not in ("original", "third_party", "unknown"):
            footage = "unknown"
        mult = item.get("multiplier")
        if not isinstance(mult, (int, float)) or isinstance(mult, bool):
            median = parse_views(item.get("creator_median_views"))
            mult = views / median if median else None
        cur = db.execute(
            """INSERT OR IGNORE INTO videos(key,platform,url,handle,title,views,multiplier,footage,found_at)
               VALUES(?,?,?,?,?,?,?,?,?)""",
            (key, platform, url, norm_handle(item.get("handle")), str(item.get("title", "")),
             views, mult, footage, now()))
        if cur.rowcount:
            added.append(key)
        else:
            rejected.append((url, "already seen"))
    db.commit()
    return added, rejected


def get(db, key):
    row = db.execute("SELECT * FROM videos WHERE key=?", (key,)).fetchone()
    if row is None:
        raise KeyError(f"no such video: {key}")
    return row


def update(db, key, **fields):
    get(db, key)
    if "status" in fields and fields["status"] not in STATUSES:
        raise ValueError(f"status must be one of {STATUSES}")
    allowed = {"status", "footage", "source_file", "clip_file", "basis_used",
               "post_ref", "result_views", "note"}
    if not fields or set(fields) - allowed:
        raise ValueError(f"cannot set {set(fields) - allowed}")
    db.execute(f"UPDATE videos SET {','.join(f + '=?' for f in fields)} WHERE key=?",
               (*fields.values(), key))
    db.commit()


def queue(db, lane, limit=10, statuses=("found",)):
    """Best first: views against the creator's usual, then raw views."""
    marks = ",".join("?" * len(statuses))
    rows = db.execute(
        f"SELECT * FROM videos WHERE status IN ({marks}) "
        "ORDER BY multiplier IS NULL, multiplier DESC, views DESC", statuses).fetchall()
    want = lane == "cleared"
    return [r for r in rows if (clearance(db, r) is not None) == want][:limit]


def as_json(rows):
    return json.dumps([dict(r) for r in rows], indent=2)
