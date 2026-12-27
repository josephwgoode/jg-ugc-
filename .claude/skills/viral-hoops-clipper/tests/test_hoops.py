import json
import subprocess
import sys
from datetime import date, datetime
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).parents[1] / "scripts"))
import hoops, moments, render, store  # noqa: E401,E402

TT = "https://www.tiktok.com/@hooper/video/123"


def item(**kw):
    return {"platform": "tiktok", "url": TT, "handle": "@Hooper", "views": 50000,
            "footage": "original", **kw}


@pytest.fixture
def db(tmp_path, monkeypatch):
    monkeypatch.setenv("VIRAL_HOOPS_HOME", str(tmp_path / "home"))
    return store.connect(hoops.home() / "hoops.db")


@pytest.fixture(scope="session")
def clip(tmp_path_factory):
    """20 s, 9:16; quiet and still except 10-18 s; magenta 'watermark' in the bottom-right corner."""
    out = tmp_path_factory.mktemp("v") / "src.mp4"
    subprocess.run(
        ["ffmpeg", "-v", "error", "-y", "-f", "lavfi", "-i", "color=green:s=360x640:r=30:d=20",
         "-f", "lavfi", "-i", "testsrc=s=200x200:r=30:d=20", "-f", "lavfi",
         "-i", "sine=f=440:d=20", "-filter_complex",
         "[0][1]overlay=x='mod(t*200\\,160)':y=100:enable='between(t,10,18)',"
         "drawbox=x=300:y=580:w=60:h=60:color=magenta:t=fill[v];"
         "[2]volume='if(between(t,10,18),1,0.02)':eval=frame[a]",
         "-map", "[v]", "-map", "[a]", "-pix_fmt", "yuv420p", str(out)], check=True)
    return out


@pytest.mark.parametrize("raw,want", [(12000, 12000), ("12,000", 12000), ("12.5K", 12500),
                                      ("1.2M views", 1200000), ("lots", None), (None, None)])
def test_parse_views(raw, want):
    assert store.parse_views(raw) == want


def test_needs_more_than_10k(db):
    for v in (10000, 9999, None, "?"):
        assert store.ingest(db, [item(views=v)])[0] == []
    assert store.ingest(db, [item(views=10001)])[0] == ["tiktok:123"]


def test_repeats_skipped_across_link_forms(db):
    urls = ["https://www.youtube.com/shorts/abcdefghijk", "https://youtu.be/abcdefghijk?si=1",
            "https://www.youtube.com/watch?t=1&v=abcdefghijk"]
    added, rejected = store.ingest(db, [item(platform="youtube", url=u) for u in urls])
    assert added == ["youtube:abcdefghijk"] and len(rejected) == 2


@pytest.mark.parametrize("url", ["https://evil.com/video/123", "https://tiktok.com.evil.com/video/1",
                                 "http://www.tiktok.com/@a/video/1", "https://vm.tiktok.com/ZM123/"])
def test_bad_links_rejected(db, url):
    assert store.ingest(db, [item(url=url)])[0] == []


def test_rank_by_multiplier_then_views(db):
    u = "https://x.com/a/status/%d"
    store.ingest(db, [item(platform="x", url=u % 1, views=900000),
                      item(platform="x", url=u % 2, views=20000, creator_median_views=1000),
                      item(platform="x", url=u % 3, views=500000, multiplier=3)])
    assert [r["key"] for r in store.queue(db, "not-cleared")] == ["x:2", "x:3", "x:1"]


def test_uncleared_is_never_fetched_or_rendered(db, clip):
    store.ingest(db, [item()])
    with pytest.raises(store.NotCleared):
        hoops.fetch(db, "tiktok:123", clip)
    with pytest.raises(store.NotCleared):
        hoops.render_clip(db, "tiktok:123", 0, 10, "Hook", [])


@pytest.mark.parametrize("footage", ["third_party", "unknown"])
def test_permission_cannot_cover_footage_they_did_not_film(db, footage):
    store.add_permit(db, "tiktok", "permission", "DM 12/27", handle="hooper")
    store.ingest(db, [item(footage=footage)])
    assert store.queue(db, "cleared") == []


def test_permit_scope_expiry_and_revoke(db):
    store.ingest(db, [item()])
    v = store.get(db, "tiktok:123")
    store.add_permit(db, "instagram", "permission", "DM", handle="hooper")
    assert store.clearance(db, v) is None  # other platform
    pid = store.add_permit(db, "tiktok", "permission", "DM", handle="@HOOPER", expires="2027-01-01")
    assert store.clearance(db, v, date(2027, 1, 1))
    assert store.clearance(db, v, date(2027, 1, 2)) is None
    db.close()
    assert hoops.main(["revoke", str(pid)]) == 0
    assert store.queue(store.connect(hoops.home() / "hoops.db"), "cleared") == []


def test_permit_rules(db):
    with pytest.raises(ValueError):
        store.add_permit(db, "tiktok", "permission", " ", handle="a")
    with pytest.raises(ValueError):
        store.add_permit(db, "youtube", "cc", "license page", handle="a")


def test_blank_handle_never_matches(db):
    store.add_permit(db, "tiktok", "permission", "one video", url="https://www.tiktok.com/@a/video/9")
    store.ingest(db, [item(handle="")])
    assert store.queue(db, "cleared") == []


def test_finds_the_loud_moving_part(clip):
    s, e, _ = moments.suggest(clip, 8)[0]
    assert 9 <= s <= 11 and e - s == 8


def test_silent_and_short_video(tmp_path):
    for d in (9, 4):
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "lavfi", "-i",
                        f"testsrc=s=640x360:d={d}", "-pix_fmt", "yuv420p", str(tmp_path / f"{d}.mp4")], check=True)
    assert moments.suggest(tmp_path / "9.mp4")[0][:2] == (0.0, 9.0)
    with pytest.raises(ValueError):
        moments.suggest(tmp_path / "4.mp4")
    out = render.render(tmp_path / "9.mp4", tmp_path / "o.mp4", 0, 9, "Hook", "Video: @a")
    assert moments.probe(out)["has_audio"] is False


def test_full_run_keeps_watermark(db, clip, tmp_path):
    from PIL import Image
    store.add_permit(db, "tiktok", "permission", "DM 12/27", handle="hooper")
    store.ingest(db, [item()])
    hoops.fetch(db, "tiktok:123", clip)
    caps = [{"start": 1, "end": 3, "text": "Watch the \"weak\" side: it's 100% open"}]
    out = hoops.render_clip(db, "tiktok:123", 10, 18, "This cut beats every 2-3 zone", caps)
    info = json.loads(subprocess.run(
        ["ffprobe", "-v", "error", "-show_entries", "stream=width,height:format=duration",
         "-of", "json", str(out)], capture_output=True, check=True).stdout)
    assert (info["streams"][0]["width"], info["streams"][0]["height"]) == (1080, 1920)
    assert abs(float(info["format"]["duration"]) - 8) < 0.2
    png = tmp_path / "f.png"
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-ss", "2", "-i", str(out), "-frames:v", "1", str(png)], check=True)
    img = Image.open(png).convert("RGB")
    # 360x640 scales to 618x1100 at x=231,y=390; watermark centre is (330,610) in the source
    r, g, b = img.getpixel((231 + int(330 * 618 / 360), 390 + int(610 * 1100 / 640)))
    assert r > 180 and b > 180 and g < 90
    assert store.get(db, "tiktok:123")["status"] == "rendered"


@pytest.mark.parametrize("s,e", [(0, 5), (0, 31), (15, 25), (-1, 9)])
def test_bad_windows_refused(clip, tmp_path, s, e):
    with pytest.raises(ValueError):
        render.render(clip, tmp_path / "x.mp4", s, e, "Hook", "c")


def test_long_hook_refused(clip, tmp_path):
    with pytest.raises(ValueError, match="shorten"):
        render.render(clip, tmp_path / "x.mp4", 0, 8, "word " * 60, "c")


def test_slots():
    got = hoops.next_slots(datetime(2026, 12, 27, 8, tzinfo=hoops.PT))
    assert [(x["platform"], x["publishAt"]) for x in got] == [
        ("tiktok", "2026-12-27T11:00:00-08:00"), ("tiktok", "2026-12-27T14:30:00-08:00"),
        ("tiktok", "2026-12-27T19:00:00-08:00"), ("youtube", "2026-12-27T19:00:00-08:00")]
    assert hoops.next_slots(datetime(2026, 12, 27, 12, tzinfo=hoops.PT))[0]["publishAt"].startswith("2026-12-28")


SHAMM = "theshammgodcrossover"


def test_permission_is_only_for_the_page_named(db, clip):
    store.add_permit(db, "tiktok", "permission", "DM", handle="hooper")
    store.ingest(db, [item()])
    assert store.queue(db, "cleared") and store.queue(db, "cleared", page=SHAMM) == []
    with pytest.raises(store.NotCleared, match=SHAMM):
        hoops.fetch(db, "tiktok:123", clip, SHAMM)
    store.add_permit(db, "tiktok", "permission", "DM", handle="hooper", page=SHAMM)
    hoops.fetch(db, "tiktok:123", clip, SHAMM)
    hoops.render_clip(db, "tiktok:123", 10, 18, "Hook", [], SHAMM)
    assert store.get(db, "tiktok:123")["page"] == SHAMM


def test_own_footage_works_on_both_pages(db):
    store.add_permit(db, "tiktok", "own", "Joe's account", handle="hooper")
    store.ingest(db, [item()])
    assert store.queue(db, "cleared") and store.queue(db, "cleared", page=SHAMM)


def test_repost_list_is_instagram_only_and_never_repeats(db):
    ig = "https://www.instagram.com/reel/%s"
    store.ingest(db, [item(), item(platform="instagram", url=ig % "a", multiplier=2),
                      item(platform="instagram", url=ig % "b", multiplier=9)])
    assert [r["key"] for r in store.repost_list(db)] == ["instagram:b", "instagram:a"]
    assert store.repost_list(db) == []
    assert len(store.queue(db, "not-cleared")) == 3  # still open for DMs and breakdowns


def test_old_database_upgrades(tmp_path):
    import sqlite3
    old = sqlite3.connect(tmp_path / "o.db")
    old.executescript(store.SCHEMA)
    old.execute("INSERT INTO permits(platform,handle,basis,evidence) VALUES('tiktok','hooper','permission','DM')")
    old.commit()
    old.close()
    new = store.connect(tmp_path / "o.db")
    store.ingest(new, [item()])
    assert store.queue(new, "cleared") and store.queue(new, "cleared", page=SHAMM) == []


def test_instagram_slots():
    got = hoops.next_slots(datetime(2026, 12, 27, 8, tzinfo=hoops.PT), page=SHAMM)
    assert [x["publishAt"][11:16] for x in got] == ["12:00", "18:00"]
