"""Black Nero-Marquina-style marble with emerald veins and gold edging.

Mostly solid matte black. A few wide, jagged diagonal veins of emerald stone,
gold foil along parts of their edges, fine hairline cracks branching off,
and a few small gold flecks.

Usage: python3 marble.py <out-base> <seed> <layout: front|back> [width height]
Writes <out-base>.png (colour) plus finish masks:
  <out-base>-uv.png    emerald veins   -> raised spot UV
  <out-base>-foil.png  gold accents    -> gold foil
"""
import sys
import numpy as np
from PIL import Image
from scipy import ndimage

out, seed, layout = sys.argv[1], int(sys.argv[2]), sys.argv[3]
W, H = (int(sys.argv[4]), int(sys.argv[5])) if len(sys.argv) > 5 else (2100, 1350)
rng = np.random.default_rng(seed)
S = W / 2100.0  # scale factor (base design is 600 dpi with bleed)

def fbm(sig, octaves=4, s=0):
    r = np.random.default_rng(seed * 101 + s)
    acc = np.zeros((H, W), np.float32)
    amp, tot = 1.0, 0.0
    for o in range(octaves):
        n = ndimage.gaussian_filter(r.standard_normal((H, W)).astype(np.float32), sig / (2 ** o))
        n /= n.std() + 1e-6
        acc += amp * n
        tot += amp
        amp *= 0.5
    return acc / tot

yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)

def jagged_path(p0, p1, rough, n=260):
    """Points from p0 to p1 with jagged, fractal side-to-side wander."""
    t = np.linspace(0, 1, n)
    d = np.array(p1) - np.array(p0)
    nrm = np.array([-d[1], d[0]]) / np.hypot(*d)
    off = np.zeros(n)
    for k, amp in [(3, 1.0), (9, 0.45), (27, 0.22), (80, 0.1)]:
        f = rng.standard_normal(k + 2)
        off += amp * np.interp(t * (k + 1), np.arange(k + 2), f)
    off *= rough
    pts = np.array(p0)[None] + t[:, None] * d[None] + off[:, None] * nrm[None]
    return pts

def dist_to_path(pts):
    """Distance field to a polyline (coarse grid then upsample for speed)."""
    f = 4
    gx, gy = np.meshgrid(np.arange(0, W, f, dtype=np.float32), np.arange(0, H, f, dtype=np.float32))
    best = np.full(gx.shape, 1e9, np.float32)
    seg_t = np.full(gx.shape, 0, np.float32)
    n = len(pts)
    for i in range(n - 1):
        a, b = pts[i], pts[i + 1]
        ab = b - a
        L2 = ab @ ab + 1e-6
        tt = np.clip(((gx - a[0]) * ab[0] + (gy - a[1]) * ab[1]) / L2, 0, 1)
        dx = gx - (a[0] + tt * ab[0])
        dy = gy - (a[1] + tt * ab[1])
        dd = np.hypot(dx, dy)
        m = dd < best
        best[m] = dd[m]
        seg_t[m] = (i + tt[m]) / (n - 1)
    up = lambda z: np.asarray(Image.fromarray(z).resize((W, H), Image.BILINEAR))
    return up(best), up(seg_t)

# --- Wide veins: (start, end, max half-width) in base 2100x1350 coordinates.
if layout == 'front':
    veins = [((1000, -100), (2260, 800), 120), ((-140, 840), (1100, 1480), 105), ((1300, 1480), (2260, 980), 70), ((-140, 300), (460, -100), 38)]
else:
    veins = [((1350, -100), (2260, 470), 85), ((1500, 1480), (2260, 1060), 80), ((-140, 330), (520, -100), 40)]

vein_field = np.zeros((H, W), np.float32)   # 0..1 inside emerald
dmin = np.full((H, W), 1e9, np.float32)
gold_field = np.zeros((H, W), np.float32)
warp = fbm(60 * S, 3, 9) * 14 * S
for vi, (p0, p1, hw) in enumerate(veins):
    p0 = np.array(p0, np.float32) * S
    p1 = np.array(p1, np.float32) * S
    pts = jagged_path(p0, p1, 55 * S)
    d, t = dist_to_path(pts)
    d = d + warp
    dmin = np.minimum(dmin, d)
    # Width swells and pinches along the vein, jagged edge from noise.
    tprof = np.maximum(np.sin(np.pi * np.clip(t, 0, 1)), 0) ** 0.6
    wmod = 0.55 + 0.45 * np.clip(0.5 + 0.5 * fbm(220 * S, 2, 20 + vi), 0, 1)
    edge = fbm(2.5 * S, 2, 30 + vi) * 3 * S + fbm(22 * S, 2, 35 + vi) * 9 * S
    width = hw * S * tprof * wmod
    inside = np.clip((width - d + edge) / (2.0 * S), 0, 1)
    vein_field = np.maximum(vein_field, inside)
    # Gold seam just outside the emerald edge, only on some stretches.
    on = np.clip((fbm(90 * S, 2, 40 + vi) + 0.55) / 0.3, 0, 1)
    sw = (2.5 + 4.5 * np.clip(fbm(25 * S, 2, 45 + vi) * 0.5 + 0.5, 0, 1)) * S
    seam = np.clip((sw * 0.6 - np.abs((d - edge) - width - sw * 0.3)) / (1.2 * S), 0, 1) * on * (width > 4 * S)
    # A thin gold crack running down the middle of the vein in places.
    mid_on = (fbm(70 * S, 2, 50 + vi) > 0.05).astype(np.float32)
    mid = np.clip((1.6 * S - np.abs(d - width * 0.35 + fbm(45 * S, 2, 60 + vi) * 12 * S + fbm(3 * S, 1, 61 + vi) * 1.5 * S)) / (1.0 * S), 0, 1) * mid_on * (width > 18 * S)
    gold_field = np.maximum(gold_field, np.maximum(seam, mid))

# --- Hairline cracks: random walks branching off the veins and drifting diagonally.
hair = Image.new('L', (W, H), 0)
from PIL import ImageDraw
dr = ImageDraw.Draw(hair)
hair_gold = Image.new('L', (W, H), 0)
dg = ImageDraw.Draw(hair_gold)
ys, xs = np.nonzero(vein_field[::8, ::8] > 0.5)
starts = list(zip(xs * 8, ys * 8))

def crack(x, y, ang, length, width, depth, gold):
    step = 6 * S
    pts = [(x, y)]
    for i in range(int(length / step)):
        ang += rng.normal(0, 0.05) + (rng.choice([-1, 1]) * rng.uniform(0.25, 0.6) if rng.random() < 0.06 else 0)
        x += np.cos(ang) * step
        y += np.sin(ang) * step
        pts.append((x, y))
        if depth < 2 and rng.random() < 0.018:
            crack(x, y, ang + rng.choice([-1, 1]) * rng.uniform(0.4, 1.0),
                  length * rng.uniform(0.25, 0.5), max(1, width * 0.6), depth + 1, gold)
    lw = max(1, int(round(width)))
    (dg if gold else dr).line(pts, fill=255 if gold else int(150 + 105 * rng.random()), width=lw)

n_hair = 46 if layout == 'front' else 28
for i in range(n_hair):
    if starts and rng.random() < 0.8:
        x, y = starts[rng.integers(len(starts))]
    else:
        x, y = rng.uniform(0, W), rng.uniform(0, H)
    base = rng.choice([0.55, -2.6, 0.55 + np.pi / 2, -0.9])  # mostly diagonal
    crack(x, y, base + rng.normal(0, 0.3), rng.uniform(150, 650) * S,
          rng.uniform(1.0, 2.2) * S, 0, rng.random() < 0.3)

hair_a = np.asarray(hair).astype(np.float32) / 255
hair_a = ndimage.gaussian_filter(hair_a, 0.5 * S)
hg = ndimage.gaussian_filter(np.asarray(hair_gold).astype(np.float32) / 255, 0.5 * S)

# Keep the logo/text zone calm: fade hairlines out in the centre.
if layout == 'front':
    cx, cy, rx, ry = W * 0.5, H * 0.47, W * 0.36, H * 0.30
else:
    cx, cy, rx, ry = W * 0.45, H * 0.55, W * 0.45, H * 0.45
calm = np.clip((((xx - cx) / rx) ** 2 + ((yy - cy) / ry) ** 2 - 0.7) / 0.6, 0, 1)
hair_a *= 0.25 + 0.75 * calm
hg *= calm

# --- Gold flecks near the veins.
fleck = np.zeros((H, W), np.float32)
near = ndimage.gaussian_filter(vein_field, 30 * S) > 0.05
cand = np.argwhere(near[::4, ::4]) * 4
for k in rng.choice(len(cand), size=min(len(cand), 90), replace=False):
    y, x = cand[k]
    r = rng.uniform(0.8, 2.6) * S
    y0, y1, x0, x1 = max(0, y - 12), min(H, y + 12), max(0, x - 12), min(W, x + 12)
    blob = np.exp(-((xx[y0:y1, x0:x1] - x) ** 2 + (yy[y0:y1, x0:x1] - y) ** 2) / (r * r))
    fleck[y0:y1, x0:x1] = np.maximum(fleck[y0:y1, x0:x1], blob)
fleck *= (vein_field < 0.5)

# --- Colour.
def ramp(t, stops):
    t = np.clip(t, 0, 1)
    o = np.zeros(t.shape + (3,), np.float32)
    for c in range(3):
        o[..., c] = np.interp(t, [s[0] for s in stops], [s[1][c] for s in stops])
    return o / 255.0

# Matte black stone with very faint cloudy variation.
cloud = fbm(160 * S, 4, 70)
base = np.full((H, W, 3), 0.035, np.float32) + (cloud * 0.006)[..., None]

# Emerald stone: layered, banded malachite-like greens, darker and lighter.
# Layers run parallel to the crack (like malachite), broken up by noise.
lay = dmin / (6 * S) + fbm(28 * S, 3, 80) * 5.0 + fbm(5 * S, 2, 83) * 0.5
band = np.abs(np.sin(lay)) ** 1.2
et = 0.22 * band + 0.58 * np.clip(fbm(30 * S, 4, 81) * 0.38 + 0.5, 0, 1) + 0.2 * np.clip(fbm(3 * S, 2, 82) * 0.3 + 0.5, 0, 1)
emer = ramp(et * 0.92, [(0.0, (1, 20, 9)), (0.3, (5, 40, 19)), (0.55, (14, 64, 32)),
                 (0.75, (30, 90, 48)), (0.92, (70, 134, 88)), (1.0, (112, 176, 128))])
# Darken towards the edges of the vein so it reads as stone set in black.
core = ndimage.gaussian_filter(vein_field, 6 * S)
emer *= (0.55 + 0.45 * core)[..., None]

# Faint green tint on hairlines (green and black kept separate: no glow).
hair_col = np.array([0.11, 0.42, 0.2], np.float32)

def gold_col(t):
    return ramp(t, [(0.0, (96, 66, 20)), (0.4, (176, 132, 52)), (0.75, (226, 188, 100)), (1.0, (255, 236, 170))])

gsheen = fbm(30 * S, 3, 90) * 0.25 + 0.55
gold_all = np.clip(np.maximum(gold_field, np.maximum(hg, fleck)), 0, 1)

img = base
img = img * (1 - hair_a[..., None]) + hair_col * hair_a[..., None] * 0.9
img = img * (1 - vein_field[..., None]) + emer * vein_field[..., None]
img = img * (1 - gold_all[..., None]) + gold_col(gsheen) * gold_all[..., None]

def save(a, name, mode='RGB'):
    Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8), mode).save(name)

save(img, out + '.png')
save(np.maximum(vein_field, hair_a * 0), out + '-uv.png', 'L')
save(gold_all, out + '-foil.png', 'L')
print('wrote', out, 'black share %.0f%%' % (100 * (1 - np.mean(np.maximum(vein_field, gold_all) > 0.3))))
