"""Test video with two text subtitle tracks (Turkish default, English) for trying subtitle switching without a
provider. Make the plain video with mpv, then add the tracks:
  mpv --no-config "av://lavfi:testsrc2=size=1280x720:rate=25" --audio-file="av://lavfi:sine" --length=60
      --o=tests/media/sample-nosubs.mkv --ovc=libx264 --oac=aac
  python tests/add_test_subs.py            -> tests/media/sample.mkv (served by fake_xtream.py for every stream)
Rewrites Tracks and Clusters; drops SeekHead and Cues (their offsets would be stale), so seeking is slower.
Needs clusters under 32 s, as mpv writes them. Use fake_xtream.py --one-connection to act like a provider."""
import os, struct

ID_SEGMENT, ID_SEEKHEAD, ID_TRACKS, ID_CLUSTER, ID_CUES, ID_VOID = 0x18538067, 0x114D9B74, 0x1654AE6B, 0x1F43B675, 0x1C53BB6B, 0xEC
ID_TIMECODE = 0xE7


def read_vint(b, i, keep_marker):
    first = b[i]
    n = 1
    while n <= 8 and not first & (0x80 >> (n - 1)):
        n += 1
    v = first if keep_marker else first & (0xFF >> n)
    for k in range(1, n):
        v = (v << 8) | b[i + k]
    return v, i + n


def elements(b, start, end):
    i = start
    while i < end:
        eid, j = read_vint(b, i, True)
        size, k = read_vint(b, j, False)
        unknown = size == (1 << (7 * (k - j))) - 1
        stop = end if unknown else k + size
        yield eid, i, k, stop
        i = stop


def enc_id(eid):
    return eid.to_bytes((eid.bit_length() + 7) // 8, 'big')


def el(eid, payload):
    return enc_id(eid) + bytes([0x01]) + len(payload).to_bytes(7, 'big') + payload


def uint(eid, v):
    return el(eid, v.to_bytes(max(1, (v.bit_length() + 7) // 8), 'big'))


def track(num, lang, name, default):
    return el(0xAE, uint(0xD7, num) + uint(0x73C5, 9000 + num) + uint(0x83, 0x11) + el(0x86, b'S_TEXT/UTF8') +
              el(0x22B59C, lang.encode()) + el(0x536E, name.encode()) + uint(0x88, 1 if default else 0))


def block(num, rel_ms, text, dur):
    body = bytes([0x80 | num]) + struct.pack('>hB', rel_ms, 0) + text.encode('utf-8')
    return el(0xA0, el(0xA1, body) + uint(0x9B, dur))


def main():
    here = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'media')
    src = os.path.join(here, 'sample-nosubs.mkv')  # mpv's encode of the test pattern, kept untouched
    b = open(src, 'rb').read()
    out = bytearray()
    (hid, hs, hc, he) = next(elements(b, 0, len(b)))
    out += b[hs:he]  # EBML header
    seg = next(e for e in elements(b, he, len(b)) if e[0] == ID_SEGMENT)
    kids = list(elements(b, seg[2], seg[3]))
    clusters = [(s, c, e) for eid, s, c, e in kids if eid == ID_CLUSTER]
    starts = []
    for s, c, e in clusters:
        tc = next(int.from_bytes(b[cc:ee], 'big') for eid, ss, cc, ee in elements(b, c, e) if eid == ID_TIMECODE)
        starts.append(tc)
    body = bytearray()
    ci = 0
    for eid, s, c, e in kids:
        if eid in (ID_SEEKHEAD, ID_CUES, ID_VOID):
            continue
        if eid == ID_TRACKS:
            body += el(ID_TRACKS, b[c:e] + track(98, 'tur', 'Türkçe', True) + track(99, 'eng', 'English', False))
        elif eid == ID_CLUSTER:
            t0 = starts[ci]
            t1 = starts[ci + 1] if ci + 1 < len(starts) else t0 + 30000
            extra = bytearray()
            for ms in range(500, 120000, 2000):  # a line every 2 s, back to back
                if t0 <= ms < t1:
                    n = ms // 2000 + 1
                    extra += block(98, ms - t0, 'TÜRKÇE altyazı %d: ışık şeker ğ' % n, 2000)
                    extra += block(99, ms - t0, 'ENGLISH subtitle %d' % n, 2000)
            body += el(ID_CLUSTER, b[c:e] + extra)
            ci += 1
        else:
            body += b[s:e]
    out += el(ID_SEGMENT, bytes(body))
    dst = os.path.join(here, 'sample.mkv')
    open(dst, 'wb').write(out)
    print('%s: %d clusters, 2 subtitle tracks added' % (dst, len(clusters)))


if __name__ == '__main__':
    main()
