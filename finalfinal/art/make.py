"""Draws the pixel sprites: simple lit shapes on a 48 x 48 grid, dithered to a few colors. Run: python3 art/make.py"""
import numpy as np
from pathlib import Path
from PIL import Image

N = 48
Y, X = np.mgrid[0:N, 0:N] + 0.5
BAYER = np.array([[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]]) / 16 + 1 / 32
TILE = np.tile(BAYER, (N // 4, N // 4))
INK = '#14302d'
TEAL = ['#0b4a45', '#0b8f7a', '#3cc3a3', '#a6efd6']
VIOLET = ['#3b2a78', '#6a4fd0', '#a48cf0', '#dcd0ff']
SLATE = ['#3f5566', '#6d8799', '#a3b8c5', '#dde8ee']
PAPER = ['#a9b7b3', '#d3ddd9', '#eef3f1', '#ffffff']
GOLD = ['#a15c00', '#e59a00', '#ffc93c', '#fff0ad']
CORAL = ['#8e1f3a', '#e0405e', '#ff7f8f', '#ffd0d3']


class Sprite:
    def __init__(self):
        self.px = np.zeros((N, N, 4), np.uint8)

    def put(self, mask, ramp, light):
        """light: 0 dark to 1 bright. The dither mixes the two nearest colors of the ramp."""
        level = np.clip(light, 0, 0.999) * (len(ramp) - 1)
        step = np.floor(level).astype(int) + ((level % 1) > TILE)
        colors = np.array([[int(c[i:i + 2], 16) for i in (1, 3, 5)] + [255] for c in ramp], np.uint8)
        self.px[mask] = colors[np.clip(step, 0, len(ramp) - 1)][mask]
        return self

    def ball(self, cx, cy, rx, ry, ramp, turn=0, cut=None):
        a = np.radians(turn)
        dx, dy = X - cx, Y - cy
        u, v = (dx * np.cos(a) + dy * np.sin(a)) / rx, (-dx * np.sin(a) + dy * np.cos(a)) / ry
        r = u * u + v * v
        m = r <= 1
        if cut is not None: m &= cut
        z = np.sqrt(np.clip(1 - r, 0, 1))
        return self.put(m, ramp, 0.5 + 0.42 * (-0.55 * dx / max(rx, ry) - 0.75 * dy / max(rx, ry)) + 0.28 * z - 0.1)

    def poly(self, pts, ramp, light=0.6, slope=(0, 0)):
        m = np.zeros((N, N), bool)
        for i, (x1, y1) in enumerate(pts):
            x2, y2 = pts[i - 1]
            hit = (y1 > Y) != (y2 > Y)
            with np.errstate(divide='ignore', invalid='ignore'):
                m ^= hit & (X < (x2 - x1) * (Y - y1) / (y2 - y1) + x1)
        return self.put(m, ramp, light + slope[0] * (X - 24) / 24 + slope[1] * (Y - 24) / 24)

    def dots(self, pts, color):
        for x, y in pts: self.px[y, x] = [int(color[i:i + 2], 16) for i in (1, 3, 5)] + [255]
        return self

    def save(self, name):
        solid = np.pad(self.px[..., 3] > 0, 1)
        near = solid[:-2, 1:-1] | solid[2:, 1:-1] | solid[1:-1, :-2] | solid[1:-1, 2:]
        self.px[near & ~solid[1:-1, 1:-1]] = [int(INK[i:i + 2], 16) for i in (1, 3, 5)] + [255]
        return self.px


def box(x1, y1, x2, y2): return [(x1, y1), (x2, y1), (x2, y2), (x1, y2)]


def pigeon(peck):
    """The sorter. Frame 0 stands with a letter, frame 1 has put its head down, frame 2 blinks."""
    s = Sprite()
    down = 7 if peck == 1 else 0
    s.poly([(4, 24), (17, 23), (18, 34), (8, 33)], SLATE, 0.3, (0.1, -0.2))                 # tail
    s.poly(box(20, 38, 22, 45), CORAL, 0.5).poly(box(26, 38, 28, 45), CORAL, 0.5)            # legs
    s.poly(box(19, 43, 24, 45), CORAL, 0.5).poly(box(25, 43, 30, 45), CORAL, 0.5)
    s.ball(23, 30, 14, 10.5, SLATE, -12)                                                      # body
    s.ball(31, 22 + down * .5, 7, 9.5, TEAL, 18).ball(32, 25 + down * .4, 5.6, 5, VIOLET, 10) # neck
    s.ball(33, 13 + down, 6.8, 6.4, SLATE)                                                    # head
    s.ball(18, 29, 10, 6.5, SLATE, 14)                                                        # wing
    s.poly([(9, 28), (24, 33), (23, 35), (9, 31)], SLATE, 0.12)
    s.poly([(39, 12 + down), (44, 14 + down), (39, 16 + down)], GOLD, 0.6)
    s.ball(39, 11.5 + down, 1.6, 1.4, PAPER)
    ex, ey = 35, 11 + down
    if peck == 2: s.dots([(ex - 1, ey + 1), (ex, ey + 1), (ex + 1, ey + 1)], INK)
    else: s.ball(35.5, 11.5 + down, 2, 2, GOLD).dots([(ex, ey), (ex, ey + 1), (ex + 1, ey), (ex + 1, ey + 1)], INK).dots([(ex, ey)], '#ffffff')
    return s.save('')


def pencil():
    s = Sprite()
    def bar(a, b, w0, w1, ramp, light):  # a slab along the diagonal, from a to b, between two widths
        d = np.array([1, -1]) / np.sqrt(2); n = np.array([1, 1]) / np.sqrt(2); o = np.array([8, 40])
        p = lambda t, w: tuple(o + d * t + n * w)
        s.poly([p(a, w0), p(b, w0), p(b, w1), p(a, w1)], ramp, light)
    bar(10, 36, -6, -2, GOLD, 0.92); bar(10, 36, -2, 2, GOLD, 0.6); bar(10, 36, 2, 6, GOLD, 0.25)
    bar(36, 40, -6, 0, PAPER, 0.8); bar(36, 40, 0, 6, PAPER, 0.2)
    bar(40, 46, -6, 0, CORAL, 0.75); bar(40, 46, 0, 6, CORAL, 0.4)
    d = np.array([1, -1]) / np.sqrt(2); n = np.array([1, 1]) / np.sqrt(2); o = np.array([8, 40])
    p = lambda t, w: tuple(o + d * t + n * w)
    s.poly([p(-1, 0), p(10, -6), p(10, 6)], PAPER, 0.75, (0.5, 0)).poly([p(-1, 0), p(3.4, -2.4), p(3.4, 2.4)], TEAL, 0.05)
    return s.save('')


def bubble():
    s = Sprite()
    s.poly([(12, 32), (24, 34), (11, 44)], VIOLET, 0.4)
    s.ball(24, 21, 19, 15, VIOLET)
    q = ['.####.', '##..##', '....##', '...##.', '..##..', '..##..', '......', '..##..', '..##..']
    return s.dots([(18 + 2 * c + i, 11 + 2 * r + j) for r, line in enumerate(q) for c, ch in enumerate(line) if ch == '#' for i in (0, 1) for j in (0, 1)], '#ffffff').save('')


def lock():
    s = Sprite()
    r = np.hypot(X - 24, Y - 18)
    s.put(((r < 11) & (r > 6) & (Y < 18)) | ((abs(abs(X - 24) - 8.5) < 2.5) & (Y >= 18) & (Y < 26)), SLATE, 0.75 - (X - 14) / 36)
    s.poly(box(9, 23, 39, 43), TEAL, 0.5, (-0.35, -0.55)).poly(box(9, 39, 39, 43), TEAL, 0.12)
    s.ball(24, 31, 3.4, 3.4, GOLD).poly([(23, 32), (26, 32), (27, 38), (22, 38)], GOLD, 0.55)
    return s.save('')


def crumple():
    s = Sprite()
    rim = [(9, 22), (13, 12), (21, 14), (27, 8), (36, 13), (41, 23), (37, 30), (40, 38), (29, 42), (22, 39), (12, 41), (13, 31)]
    mid = [(20, 23), (30, 20), (31, 31), (21, 32)]
    light = [.95, .98, .7, .85, .45, .15, .3, .05, .25, .5, .35, .75]
    for i, p in enumerate(rim):
        q = rim[(i + 1) % 12]
        m = min(mid, key=lambda c: (c[0] - (p[0] + q[0]) / 2) ** 2 + (c[1] - (p[1] + q[1]) / 2) ** 2)
        s.poly([p, q, m], PAPER, light[i]).poly([q, m, mid[(mid.index(m) + 1) % 4]], PAPER, light[i] * .8)
    s.poly(mid, PAPER, 0.88).poly([mid[1], mid[2], (25, 27)], PAPER, 0.3)
    return s.dots([(20 + i, 19 - i // 3) for i in range(7)] + [(17 + i, 35) for i in range(6)], '#e0405e').save('')


def letter():
    s = Sprite()
    s.poly(box(6, 13, 42, 38), PAPER, 0.75, (0, -0.25))
    s.poly([(6, 38), (20, 25), (28, 25), (42, 38)], PAPER, 0.4).poly([(6, 13), (42, 13), (24, 29)], PAPER, 0.98)
    for i in range(18): s.dots([(6 + i, 13 + int(i * .88)), (41 - i, 13 + int(i * .88))], '#a9b7b3')
    s.ball(24, 27, 6, 6, TEAL)
    return s.dots([(21, 27), (22, 28), (23, 29), (24, 28), (25, 27), (26, 26), (27, 25), (21, 28), (22, 29), (23, 30), (24, 29), (25, 28), (26, 27), (27, 26)], '#ffffff').save('')


if __name__ == '__main__':
    out = Path(__file__).parent.parent / 'public/art'
    Image.fromarray(np.hstack([pigeon(i) for i in range(3)])).save(out / 'pigeon.png', optimize=True)
    for f in (pencil, bubble, lock, crumple, letter): Image.fromarray(f()).save(out / f'{f.__name__}.png', optimize=True)
    Image.fromarray(pigeon(0)).resize((192, 192), Image.NEAREST).save(out / 'icon.png', optimize=True)
