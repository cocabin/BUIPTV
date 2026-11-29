"""Fake Xtream server for UI tests in a browser: python tests/fake_xtream.py  -> http://localhost:8765/index.html
Login with server http://localhost:8765, user test, password test. Live category 2 has 5000 channels.
Logos/posters are generated SVGs from /art.svg; streams 404."""
import colorsys, json, os, sys, time
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlparse, parse_qs, quote
from xml.sax.saxutils import escape

APP = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "app")
import threading
ARGS = [x for x in sys.argv[1:] if not x.startswith("--")]
PORT = int(ARGS[0]) if ARGS else 8765  # another port: python tests/fake_xtream.py 8777
ONE_CONN = "--one-connection" in sys.argv  # behave like a provider allowing one stream at a time
LOCK, STREAMS = threading.Lock(), [0]
ART = "http://localhost:%d/art.svg" % PORT + "?w=%d&h=%d&t="
CATS = {
    "live": [("1", "Ulusal"), ("2", "Büyük kategori"), ("3", "Spor")],
    "movie": [("10", "Aksiyon"), ("11", "Komedi"), ("12", "Boş kategori"), ("13", "XXX Adult +18")],
    "series": [("20", "Yerli Diziler"), ("21", "Yabancı Diziler")],
}
SIZES = {"1": 12, "2": 5000, "3": 3, "10": 40, "11": 9, "12": 0, "13": 6, "20": 14, "21": 7}
NOW = int(time.time())  # category 10: one film added every 12 hours, so "what's new" has something


DEMO = "--demo" in sys.argv  # made-up titles and drawn posters, for README screenshots
if DEMO:
    CATS = {"live": [("1", "Ulusal"), ("2", "Haber"), ("3", "Spor"), ("4", "Belgesel")],
            "movie": [("10", "Aksiyon"), ("11", "Bilim Kurgu"), ("12", "Dram"), ("13", "Komedi")],
            "series": [("20", "Yerli Diziler"), ("21", "Yabancı Diziler")]}
    # plainly made-up names only: no real channel, film or series titles
    FILMS = ["Örnek Film %d" % n for n in range(1, 19)]
    SHOWS = ["Örnek Dizi %d" % n for n in range(1, 11)]
    CHANNELS = ["Örnek Kanal %d" % n for n in range(1, 13)]
    SIZES = {"1": 12, "2": 8, "3": 6, "4": 6, "10": 18, "11": 18, "12": 18, "13": 18, "20": 10, "21": 10}


def poster(w, h, t):  # demo: a gradient poster with the title, or a channel logo for wide sizes
    hue = (sum(map(ord, t)) * 37 % 360) / 360
    c1 = '#%02x%02x%02x' % tuple(int(c * 255) for c in colorsys.hsv_to_rgb(hue, .65, .55))
    c2 = '#%02x%02x%02x' % tuple(int(c * 255) for c in colorsys.hsv_to_rgb((hue + .12) % 1, .75, .18))
    if w > h:  # channel logo
        return ('<svg xmlns="http://www.w3.org/2000/svg" width="%d" height="%d"><rect width="100%%" height="100%%" rx="18" fill="%s"/>'
                '<text x="50%%" y="58%%" font-family="Segoe UI,sans-serif" font-weight="700" font-size="%d" fill="#fff" text-anchor="middle">%s</text></svg>'
                % (w, h, c1, w // 9, escape(t))).encode()
    words, lines = t.split(), []
    for word in words:  # two words a line
        if lines and len(lines[-1].split()) < 2 and len(lines[-1]) + len(word) < 12: lines[-1] += ' ' + word
        else: lines.append(word)
    text = ''.join('<text x="50%%" y="%d" font-family="Segoe UI,sans-serif" font-weight="800" font-size="%d" fill="#fff" '
                   'text-anchor="middle" letter-spacing="1">%s</text>' % (h * 0.62 + i * w // 6.2, w // 7.5, escape(l.replace('i', 'İ').upper()))
                   for i, l in enumerate(lines))
    return ('<svg xmlns="http://www.w3.org/2000/svg" width="%d" height="%d"><defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1">'
            '<stop offset="0" stop-color="%s"/><stop offset="1" stop-color="%s"/></linearGradient></defs>'
            '<rect width="100%%" height="100%%" fill="url(#g)"/><circle cx="%d" cy="%d" r="%d" fill="#fff" fill-opacity=".12"/>%s</svg>'
            % (w, h, c1, c2, w * 0.7, h * 0.28, w * 0.32, text)).encode()


def art(w, h, t):
    if DEMO:
        return poster(w, h, t)
    hue = (sum(map(ord, t)) % 360) / 360
    r, g, b = (int(c * 255) for c in colorsys.hsv_to_rgb(hue, .55, .75))
    return ('<svg xmlns="http://www.w3.org/2000/svg" width="%d" height="%d"><rect width="100%%" height="100%%" fill="rgb(%d,%d,%d)"/>'
            '<text x="50%%" y="55%%" font-family="sans-serif" font-size="%d" fill="#fff" text-anchor="middle">%s</text></svg>'
            % (w, h, r, g, b, w // 7, escape(t))).encode()


def listing(action, c):
    if not c:  # no category_id: the whole section, as real Xtream panels do
        sec = {"get_live_streams": "live", "get_vod_streams": "movie", "get_series": "series"}[action]
        return [x for cid, _ in CATS[sec] for x in listing(action, cid)]
    n = SIZES.get(c, 0)
    if DEMO:
        k = int(c)
        if action == "get_live_streams":
            return [{"stream_id": k * 100 + i, "name": CHANNELS[(k * 3 + i) % len(CHANNELS)], "category_id": c,
                     "stream_icon": ART % (240, 135) + quote(CHANNELS[(k * 3 + i) % len(CHANNELS)])} for i in range(n)]
        if action == "get_vod_streams":
            return [{"stream_id": k * 100 + i, "name": "%s (%d)" % (FILMS[(k * 5 + i) % len(FILMS)], 2026 - (i * 7 + k) % 4),
                     "rating": "%.1f" % (6 + (i * 13 + k) % 35 / 10), "category_id": c, "added": str(NOW - i * 86400),
                     "container_extension": "mkv", "stream_icon": ART % (300, 450) + quote(FILMS[(k * 5 + i) % len(FILMS)])}
                    for i in range(n)]
        return [{"series_id": k * 100 + i, "name": SHOWS[(k + i) % len(SHOWS)], "rating": "%.1f" % (7 + i % 25 / 10),
                 "category_id": c, "cover": ART % (300, 450) + quote(SHOWS[(k + i) % len(SHOWS)])} for i in range(n)]
    if action == "get_live_streams":
        return [{"stream_id": int(c) * 100000 + i, "name": "%s Kanal %d" % (c, i + 1),
                 "stream_icon": "" if i % 4 == 3 else ART % (200, 120) + quote("TV %d" % (i + 1))} for i in range(n)]
    if action == "get_vod_streams":
        names = {"10": "Örnek Uzay Filmi (2014)", "11": "The Örnek Uzay Filmi (2014)", "13": "Örnek Uzay Filmi XXX Parody"}
        return [{"stream_id": int(c) * 1000 + i, "name": names[c] if i == 0 and c in names else "Film %s-%d Uzun Bir Film Adı" % (c, i + 1),
                 "rating": str(5 + i % 5) + ".4", "category_id": c, "added": str(NOW - i * 43200 if c == "10" else NOW - 90 * 86400),
                 "container_extension": "mkv" if i == 0 else "mp4", "stream_icon": ART % (200, 300) + quote("Film %d" % (i + 1))} for i in range(n)]
    return [{"series_id": int(c) * 1000 + i, "name": "Dizi %s-%d" % (c, i + 1), "rating": "8.1",
             "cover": ART % (200, 300) + quote("Dizi %d" % (i + 1))} for i in range(n)]


class H(SimpleHTTPRequestHandler):
    def __init__(self, *a, **k):
        super().__init__(*a, directory=APP, **k)

    def end_headers(self):
        self.send_header("Access-Control-Allow-Origin", "*")
        super().end_headers()

    def send(self, data, ctype):
        self.send_response(200)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def do_GET(self):
        u = urlparse(self.path)
        q = {k: v[0] for k, v in parse_qs(u.query).items()}
        if u.path == "/art.svg":
            return self.send(art(int(q["w"]), int(q["h"]), q.get("t", "")), "image/svg+xml")
        if u.path == "/subs/tr.srt":  # Windows-1254, as old Turkish subtitle files are
            return self.send("1\r\n00:00:01,000 --> 00:00:04,000\r\nTürkçe altyazı: ışık, şeker, ğ\r\n".encode("cp1254"), "text/plain")
        sample = os.path.join(os.path.dirname(os.path.abspath(__file__)), "media", "sample-demo.mkv" if DEMO else "sample.mkv")
        if u.path.split("/")[1:2] in (["live"], ["movie"], ["series"]) and os.path.exists(sample):
            with open(sample, "rb") as f:  # optional test video (not in git), for trying playback
                data = f.read()
            r = self.headers.get("Range", "")  # byte ranges, as real panels serve films: players seek with them
            if not r.startswith("bytes="):
                return self.send(data, "video/x-matroska")
            a, _, b = r[6:].partition("-")
            a = int(a or 0); b = min(int(b) if b else len(data) - 1, len(data) - 1)
            if ONE_CONN:  # like panels with max_connections=1: a second stream while one runs is refused
                for _ in range(10):  # 1 s grace for one that is just finishing
                    with LOCK:
                        if not STREAMS[0]:
                            STREAMS[0] += 1
                            break
                    time.sleep(0.1)
                else:
                    return self.send_error(403, "max connections")
            try:
                self.send_response(206)
                self.send_header("Content-Type", "video/x-matroska")
                self.send_header("Content-Range", "bytes %d-%d/%d" % (a, b, len(data)))
                self.send_header("Content-Length", str(b - a + 1))
                self.end_headers()
                for i in range(a, b + 1, 65536):  # about real time (400 KB/s) when ONE_CONN, else at once
                    self.wfile.write(data[i:min(i + 65536, b + 1)])
                    if ONE_CONN:
                        time.sleep(0.16)
            except (ConnectionError, OSError):
                pass  # the player closed it
            finally:
                if ONE_CONN:
                    with LOCK:
                        STREAMS[0] -= 1
            return
        if u.path == "/get.php":  # an Xtream panel's M3U: channels, films and episodes in one list
            b = "http://127.0.0.1:%d" % PORT
            rows = [("Ulusal", "M3U Kanal %d" % n, "/live/test/test/%d.ts" % n) for n in (1, 2)] + \
                   [("Film | Aksiyon", "M3U Film %d (2026)" % n, "/movie/test/test/%d.mkv" % n) for n in (1, 2, 3)] + \
                   [("Dizi | Dram", "M3U Dizi S01 E0%d" % n, "/series/test/test/%d.mp4" % n) for n in (1, 2)]
            text = "#EXTM3U\n" + "".join('#EXTINF:-1 group-title="%s",%s\n%s%s\n' % (g, n, b, p) for g, n, p in rows)
            return self.send(text.encode(), "audio/x-mpegurl")
        if u.path != "/player_api.php":
            return super().do_GET()
        a = q.get("action")
        if q.get("username") != "test" or q.get("password") != "test":
            body = {"user_info": {"auth": 0}}
        elif not a:
            body = {"user_info": {"auth": 1, "status": "Active", "allowed_output_formats": ["m3u8", "ts"]}}
        elif a.endswith("_categories"):
            sec = {"get_live_categories": "live", "get_vod_categories": "movie", "get_series_categories": "series"}[a]
            body = [{"category_id": i, "category_name": n} for i, n in CATS[sec]]
        elif a == "get_vod_info":
            body = {"info": {"subtitles": []}, "movie_data": {"subtitles": [{"file": "/subs/tr.srt", "language": "Türkçe"}]}}
        elif a == "get_series_info":
            sid = q["series_id"]
            title = SHOWS[(int(sid) // 100 + int(sid) % 100) % len(SHOWS)] if DEMO else "Dizi " + sid
            plot = ("Bu bir örnek dizidir. Konu özeti burada görünür; ekran görüntüleri için yazılmış bir açıklamadır "
                    "ve gerçek bir yapımı anlatmaz.") if DEMO else \
                "Bu bir test dizisidir. Konu metni burada görünür ve uzun olabilir. " * 3
            body = {"info": {"name": title, "cover": ART % (440, 660) + quote(title), "plot": plot},
                    "episodes": {str(s): [{"id": "%s%d%02d" % (sid, s, e), "episode_num": e, "title": "Bölüm %d" % e,
                                           "container_extension": "mkv", "info": {"movie_image": ART % (160, 90) + quote("S%dE%d" % (s, e))}}
                                          for e in range(1, 9)] for s in (1, 2, 3)}}
        else:
            body = listing(a, q.get("category_id", ""))
        self.send(json.dumps(body).encode(), "application/json")


ThreadingHTTPServer(("127.0.0.1", PORT), H).serve_forever()
