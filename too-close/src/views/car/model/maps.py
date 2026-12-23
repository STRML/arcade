"""Flat pictures the paint reads: each body's panel lines, and one tiling
sheet of dirt. Red, green and blue mean different things in each."""
import struct, zlib
import numpy as np
from kit import dense, fillet, inside
from parts import S
N = 2048

def save(path, rgb):
    """A plain PNG, squeezed as far as it goes: Blender's own are half as large again."""
    h, w, _ = rgb.shape; raw = np.round(np.clip(rgb, 0, 1) * 255).astype(np.uint8).reshape(h, w * 3); up = np.diff(raw.astype(int), axis=0, prepend=0).astype(np.uint8); left = raw.astype(int); left = (left - np.pad(left, ((0, 0), (3, 0)))[:, :w * 3]).astype(np.uint8)
    best = min((zlib.compress(np.concatenate([np.full((h, 1), k, np.uint8), x], 1).tobytes(), 9) for k, x in ((0, raw), (1, left), (2, up))), key=len)
    part = lambda kind, data: struct.pack(">I", len(data)) + kind + data + struct.pack(">I", zlib.crc32(kind + data))
    with open(path, "wb") as f: f.write(b"\x89PNG\r\n\x1a\n" + part(b"IHDR", struct.pack(">IIBBBBB", w, h, 8, 2, 0, 0, 0)) + part(b"IDAT", best) + part(b"IEND", b""))

class Sheet:
    """Red: height, half is flush. Green: black trim. Blue: where paint goes first."""
    def __init__(self): self.h, self.ink, self.worn = np.full((N, N), .5, np.float32), np.zeros((N, N), np.float32), np.zeros((N, N), np.float32)
    def place(self, view, pts):
        a = np.array(pts, float)
        x, y = {"side": lambda: (a[:, 0] + 2.2, 1.75 - a[:, 1]), "top": lambda: (a[:, 0] + 2.2, 1.45 + a[:, 1]), "nose": lambda: (a[:, 0], 4.2 - a[:, 1]), "tail": lambda: (1.1 + a[:, 0], 4.2 - a[:, 1])}[view]()
        return np.stack([x, y], 1) / S * N
    def field(self, pts, closed, pad):
        """Pixels from a line, over the window that holds it."""
        lo = np.maximum(np.floor(pts.min(0) - pad), 0).astype(int); hi = np.minimum(np.ceil(pts.max(0) + pad), N).astype(int)
        gx, gy = np.meshgrid(np.arange(lo[0], hi[0]) + .5, np.arange(lo[1], hi[1]) + .5); d = np.full(gx.shape, 1e9)
        ends = np.roll(pts, -1, 0) if closed else pts[1:]
        for a, b in zip(pts, ends):
            v = b - a; t = np.clip(((gx - a[0]) * v[0] + (gy - a[1]) * v[1]) / max(1e-9, v @ v), 0, 1); d = np.minimum(d, np.hypot(gx - a[0] - t * v[0], gy - a[1] - t * v[1]))
        return (slice(lo[1], hi[1]), slice(lo[0], hi[0])), d, gx, gy
    def groove(self, view, pts, wide=.0075, deep=1.0, closed=False, worn=.8):
        """A gap between two panels: its floor dark, its lips rounded, paint thin beside it."""
        at, d, *_ = self.field(self.place(view, pts), closed, 34); w = wide / S * N / 2
        self.h[at] = np.minimum(self.h[at], .5 - .5 * deep * np.clip(1 - (d - w * .55) / 1.9, 0, 1)); self.worn[at] = np.maximum(self.worn[at], worn * np.exp(-(np.maximum(d - w, 0) / 8.5) ** 1.3))
    def ridge(self, view, pts, wide=.03, tall=.4, closed=False):
        at, d, *_ = self.field(self.place(view, pts), closed, 40); w = wide / S * N / 2; self.h[at] += tall * .5 * np.clip(1 - d / w, 0, 1) ** .7 * np.where(self.h[at] < .45, 0, 1)
    def press(self, view, loop, tall=-.3, soft=.012):
        """A panel pressed in or out as a whole."""
        p = self.place(view, loop); at, d, gx, gy = self.field(p, True, 30); s = soft / S * N; i = inside(np.stack([gx.ravel(), gy.ravel()], 1), p).reshape(gx.shape)
        self.h[at] += tall * .5 * np.clip(.5 + np.where(i, d, -d) / s, 0, 1) * np.where(self.h[at] < .4, 0, 1)
    def paint(self, view, loop, much=1.0):
        p = self.place(view, loop); at, d, gx, gy = self.field(p, True, 4); i = inside(np.stack([gx.ravel(), gy.ravel()], 1), p).reshape(gx.shape); self.ink[at] = np.maximum(self.ink[at], much * np.clip(.5 + np.where(i, d, -d), 0, 1))
    def dot(self, view, at, r, deep=.8):
        self.groove(view, [(at[0] + r * np.cos(a), at[1] + r * np.sin(a)) for a in np.linspace(0, 6.283, 14, endpoint=False)], .005, deep, True, .5)

def draw_skin(path, made):
    sheet = Sheet(); made.lines(sheet)
    #  Rust runs down from where the paint broke.
    run = sheet.worn.copy()
    for k in range(1, 46): run[k:] = np.maximum(run[k:], sheet.worn[:-k] * (1 - k / 46) * .55)
    save(path, np.stack([np.clip(sheet.h, 0, 1), np.clip(sheet.ink, 0, 1), np.clip(run, 0, 1)], -1)); print("  drew", path)

def draw_grime(path, n=1024):
    """Red: which spot mud reaches first. Green: how thick dust lies. Blue: fine scratches."""
    rng = np.random.default_rng(11); f = np.hypot(*np.meshgrid(np.fft.fftfreq(n) * n, np.fft.fftfreq(n) * n))
    def cloud(power, low=2, high=400):
        shape = np.where((f >= low) & (f <= high), np.maximum(f, 1) ** -power, 0); x = np.fft.ifft2(np.fft.fft2(rng.standard_normal((n, n))) * shape).real; r = np.argsort(np.argsort(x.ravel())).reshape(n, n) / x.size; return r
    mud = .8 * (.75 * cloud(1.45, 2) + .25 * cloud(.7, 20)) ** 1.15; count = 52000
    size = .35 + 4.2 * rng.random(count) ** 12; rank = .3 + .7 * rng.random(count) ** 1.5
    for x, y, r, k in zip(rng.random(count) * n, rng.random(count) * n, size, rank):
        long = 1 + rng.random() * 1.1; m = int(r * long + 3); gy, gx = np.mgrid[-m:m + 1, -m:m + 1]; cover = np.clip(r + .8 - np.hypot(gx, gy / long), 0, 1.4) / 1.4
        iy, ix = (int(y) + gy) % n, (int(x) + gx) % n; mud[iy, ix] = np.maximum(mud[iy, ix], cover * k)
    dust = .6 * cloud(1.5, 2) + .4 * cloud(.8, 12); marks = np.zeros((n, n))
    for _ in range(420):
        x, y, a, long, k = rng.random() * n, rng.random() * n, rng.normal(0, .35), 20 + 170 * rng.random() ** 3, .3 + .7 * rng.random(); t = np.arange(0, long, .5); bow = rng.normal(0, .0012)
        ix, iy = (x + t * np.cos(a)) % n, (y + t * np.sin(a) + bow * t * t) % n; marks[iy.astype(int), ix.astype(int)] = np.maximum(marks[iy.astype(int), ix.astype(int)], k * np.sin(np.pi * t / long) ** .4)
    #  Few steps to each number, so the file packs small.
    few = lambda x, steps: np.round(np.clip(x, 0, 1) * steps) / steps
    save(path, np.stack([few(mud, 28), few(dust, 18), few(.75 * marks + .1, 20)], -1)); print("  drew", path)
