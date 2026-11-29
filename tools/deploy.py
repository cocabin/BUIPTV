"""Build the webOS .ipk and install it on a rooted LG TV over SSH. Standard library only.

  python tools/deploy.py build                  -> dist/<id>_<version>_all.ipk (and checks it)
  python tools/deploy.py install --host <tv ip> -> build, upload, install, launch
  python tools/deploy.py remove  --host <tv ip> -> uninstall the app

SSH key: ~/.ssh/id_ed25519 (override with --key). The TV must already trust it (Homebrew Channel root SSH).
"""
import argparse, io, json, os, re, subprocess, sys, tarfile, threading, time

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
APP = os.path.join(ROOT, "app")
DIST = os.path.join(ROOT, "dist")
INSTALLER = "luna://com.webos.appInstallService/dev/"
REMOTE_IPK = "/tmp/lightiptv.ipk"


def appinfo():
    with open(os.path.join(APP, "appinfo.json"), encoding="utf-8") as f:
        return json.load(f)


def _tar(entries):
    """entries: list of (arcname, bytes or None for a directory) -> .tar.gz bytes"""
    buf = io.BytesIO()
    with tarfile.open(fileobj=buf, mode="w:gz", format=tarfile.GNU_FORMAT) as t:
        for name, data in entries:
            ti = tarfile.TarInfo(name)
            ti.uid = ti.gid = 0
            ti.uname = ti.gname = "root"
            ti.mtime = int(time.time())
            if data is None:
                ti.type, ti.mode = tarfile.DIRTYPE, 0o755
                t.addfile(ti)
            else:
                ti.size, ti.mode = len(data), 0o644
                t.addfile(ti, io.BytesIO(data))
    return buf.getvalue()


def _ar(members):
    out = [b"!<arch>\n"]
    for name, data in members:
        hdr = "%-16s%-12d%-6d%-6d%-8s%-10d`\n" % (name, int(time.time()), 0, 0, "100644", len(data))
        out += [hdr.encode("ascii"), data, b"\n" if len(data) % 2 else b""]
    return b"".join(out)


def build():
    info = appinfo()
    app_id, version = info["id"], info["version"]
    base = "./usr/palm/applications/" + app_id
    entries = [("./usr", None), ("./usr/palm", None), ("./usr/palm/applications", None), (base, None)]
    size = 0
    for dirpath, dirs, files in os.walk(APP):
        dirs.sort()
        rel = os.path.relpath(dirpath, APP).replace("\\", "/")
        if rel != ".":
            entries.append((base + "/" + rel, None))
        for fn in sorted(files):
            with open(os.path.join(dirpath, fn), "rb") as f:
                data = f.read()
            size += len(data)
            entries.append((base + "/" + ("" if rel == "." else rel + "/") + fn, data))
    pkginfo = {"app": app_id, "id": app_id, "loc_name": info["title"], "package_format_version": 2,
               "vendor": info.get("vendor", ""), "version": version}
    entries += [("./usr/palm/packages", None), ("./usr/palm/packages/" + app_id, None),
                ("./usr/palm/packages/" + app_id + "/packageinfo.json", json.dumps(pkginfo, indent=2).encode())]
    control = ("Package: %s\nVersion: %s\nSection: misc\nPriority: optional\nArchitecture: all\n"
               "Installed-Size: %d\nMaintainer: local\nDescription: %s\n"
               "webOS-Package-Format-Version: 2\nwebOS-Packager-Version: x.y.z\n") % (
        app_id, version, max(1, size // 1024), info["title"])
    ipk = _ar([("debian-binary", b"2.0\n"),
               ("control.tar.gz", _tar([("./control", control.encode())])),
               ("data.tar.gz", _tar(entries))])
    os.makedirs(DIST, exist_ok=True)
    path = os.path.join(DIST, "%s_%s_all.ipk" % (app_id, version))
    with open(path, "wb") as f:
        f.write(ipk)
    check(path, app_id)
    print("built", path, len(ipk), "bytes")
    return path


def check(path, app_id):
    """Read the ipk back: ar members in order, control fields, app files present."""
    with open(path, "rb") as f:
        data = f.read()
    assert data.startswith(b"!<arch>\n"), "not an ar archive"
    pos, names, blobs = 8, [], {}
    while pos < len(data):
        hdr = data[pos:pos + 60]
        assert hdr[58:60] == b"`\n", "bad ar header"
        name, size = hdr[:16].decode().strip(), int(hdr[48:58])
        names.append(name)
        blobs[name] = data[pos + 60:pos + 60 + size]
        pos += 60 + size + (size % 2)
    assert names == ["debian-binary", "control.tar.gz", "data.tar.gz"], names
    assert blobs["debian-binary"] == b"2.0\n"
    with tarfile.open(fileobj=io.BytesIO(blobs["control.tar.gz"])) as t:
        assert "Package: " + app_id in t.extractfile("./control").read().decode()
    with tarfile.open(fileobj=io.BytesIO(blobs["data.tar.gz"])) as t:
        names = set(t.getnames())
    for need in ("appinfo.json", "index.html", "app.js", "i18n.js", "m3u.js", "subs.js", "mkv-tracks.js", "style.css", "icon.png", "largeIcon.png"):
        assert "./usr/palm/applications/%s/%s" % (app_id, need) in names, "missing " + need
    assert "./usr/palm/packages/%s/packageinfo.json" % app_id in names


class TV:
    def __init__(self, host, key):
        if not re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9.:%_-]*", host):
            sys.exit("invalid host")
        self.base = ["ssh", "-o", "BatchMode=yes", "-o", "StrictHostKeyChecking=accept-new",
                     "-o", "ConnectTimeout=10", "-i", key, "root@" + host]

    def run(self, cmd, stdin=None):
        r = subprocess.run(self.base + [cmd], stdin=stdin, capture_output=True)
        if r.returncode:
            sys.exit("TV command failed (%d): %s" % (r.returncode, r.stderr.decode(errors="replace").strip()))
        return r.stdout.decode(errors="replace")

    def installer(self, method, payload, done_status):
        """Subscribe to the app installer and wait for done_status (30 installed, 31 removed)."""
        cmd = "luna-send -w 60000 -i '%s%s' '%s'" % (INSTALLER, method, json.dumps(dict(payload, subscribe=True)))
        p = subprocess.Popen(self.base[:1] + ["-tt"] + self.base[1:] + [cmd],
                             stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, text=True)
        timer = threading.Timer(70, p.kill)
        timer.start()
        try:
            for line in p.stdout:
                line = line.strip()
                if not line.startswith("{"):
                    continue
                r = json.loads(line)
                details = r.get("details") or {}
                if r.get("returnValue") is False or "errorCode" in details:
                    sys.exit("installer refused: " + line)
                if r.get("statusValue") == done_status:
                    return r
            sys.exit("installer gave no confirmation (timeout)")
        finally:
            timer.cancel()
            if p.poll() is None:
                p.kill()


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("cmd", choices=["build", "install", "remove"])
    ap.add_argument("--host")
    ap.add_argument("--key", default=os.path.join(os.path.expanduser("~"), ".ssh", "id_ed25519"))
    ap.add_argument("--no-launch", action="store_true", help="install without opening the app on screen")
    a = ap.parse_args()
    if a.cmd == "build":
        build()
        return
    if not a.host:
        sys.exit("--host is required")
    app_id = appinfo()["id"]
    tv = TV(a.host, a.key)
    print("root check:", tv.run("id -u").strip())
    if a.cmd == "remove":
        tv.installer("remove", {"id": app_id}, 31)
        print("removed", app_id)
        return
    path = build()
    with open(path, "rb") as f:
        tv.run("cat > %s && chmod 644 %s" % (REMOTE_IPK, REMOTE_IPK), stdin=f)
    try:
        tv.installer("install", {"id": app_id, "ipkUrl": REMOTE_IPK}, 30)
    finally:
        tv.run("rm -f " + REMOTE_IPK)
    print("installed", app_id)
    # a running instance keeps the old code, so close it before launching
    tv.run("luna-send -n 1 'luna://com.webos.applicationManager/closeByAppId' '{\"id\":\"%s\"}'; sleep 1" % app_id)
    if a.no_launch:  # the TV may be showing another input; the new code loads next time the app is opened
        print("closed (not launched)")
        return
    tv.run("luna-send -n 1 'luna://com.webos.applicationManager/launch' '{\"id\":\"%s\"}'" % app_id)
    print("launched")


if __name__ == "__main__":
    main()
