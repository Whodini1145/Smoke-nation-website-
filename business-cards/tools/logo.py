"""Recolor the white/lime logo into gold + emerald on transparent, for a black card.

Writes, next to the output name:
  <name>.png        full-colour logo (RGBA)
  <name>-gold.png   mask of the gold parts (foil plate)
  <name>-green.png  mask of the emerald parts
Usage: python3 logo.py <input.jpg> <out-base> [scale]
"""
import sys
import numpy as np
from PIL import Image, ImageFilter
from scipy import ndimage

src, out = sys.argv[1], sys.argv[2]
scale = float(sys.argv[3]) if len(sys.argv) > 3 else 3.0

im = Image.open(src).convert('RGB')
im = im.resize((int(im.width * scale), int(im.height * scale)), Image.LANCZOS)
a = np.asarray(im).astype(np.float32) / 255.0
r, g, b = a[..., 0], a[..., 1], a[..., 2]
mx, mn = a.max(-1), a.min(-1)
lum = 0.299 * r + 0.587 * g + 0.114 * b
sat = np.where(mx > 0, (mx - mn) / np.maximum(mx, 1e-6), 0)
H, W = lum.shape

# Background = near-white region touching the border.
nearwhite = (lum > 0.955) & (sat < 0.12)
lab, _ = ndimage.label(nearwhite)
border = np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]]))
bg = np.isin(lab, border[border > 0])
# Soft edge: fade over a few pixels into the background.
dist = ndimage.distance_transform_edt(~bg)
inside = np.clip(dist / (2.0 * scale), 0, 1)

green = (sat > 0.35) & (g > r) & (g > b)
green_soft = np.clip((sat - 0.25) / 0.2, 0, 1) * ((g > r) & (g > b))
dark = lum < 0.28

# Smoke (grey, outside the lettering) fades out as it gets lighter, so its wisps feather into black.
rng = np.random.default_rng(7)
def noise(sigma, seed):
    n = np.random.default_rng(seed).standard_normal((H, W)).astype(np.float32)
    n = ndimage.gaussian_filter(n, sigma)
    return (n - n.min()) / (n.max() - n.min())

sheen = 0.65 * noise(18 * scale, 1) + 0.35 * noise(4 * scale, 2)
yy, xx = np.mgrid[0:H, 0:W]
diag = 0.5 + 0.5 * np.sin((xx * 0.9 + yy * 1.6) / (W * 0.18))

def ramp(t, stops):
    t = np.clip(t, 0, 1)
    out = np.zeros(t.shape + (3,), np.float32)
    xs = [s[0] for s in stops]
    for c in range(3):
        out[..., c] = np.interp(t, xs, [s[1][c] for s in stops])
    return out / 255.0

GOLD = [(0.0, (40, 26, 6)), (0.35, (122, 86, 28)), (0.62, (191, 146, 62)),
        (0.82, (232, 196, 110)), (1.0, (255, 238, 178))]
EMER = [(0.0, (2, 26, 12)), (0.4, (12, 70, 36)), (0.7, (30, 112, 60)), (1.0, (96, 172, 118))]

# Gold: tone follows the original lightness, with metallic sheen variation.
gt = lum * 0.72 + 0.28 * (0.55 * sheen + 0.45 * diag) - 0.08
gold = ramp(gt, GOLD)
et = lum * 0.9 + 0.25 * (sheen - 0.5) + 0.05
emer = ramp(et, EMER)
dk = np.full((H, W, 3), 0.03, np.float32)

w_green = green_soft
w_dark = np.clip((0.32 - lum) / 0.12, 0, 1) * (1 - w_green)
w_gold = np.clip(1 - w_green - w_dark, 0, 1)
rgb = gold * w_gold[..., None] + emer * w_green[..., None] + dk * w_dark[..., None]

# Alpha: lettering is solid; smoke fades with lightness near the background edge.
alpha = inside.copy()
smoke = (sat < 0.15) & (lum > 0.55) & ~bg
lettering = ndimage.binary_fill_holes(ndimage.binary_dilation(dark, iterations=int(3 * scale)))
smoke_only = smoke & ~lettering
fade = 0.12 + 0.6 * np.clip((lum - 0.5) / 0.5, 0, 1) ** 1.6
alpha = np.where(smoke_only, alpha * fade, alpha)
rgb = np.where(smoke_only[..., None], ramp(gt - 0.12, GOLD), rgb)
alpha[bg] = 0
alpha = ndimage.gaussian_filter(alpha, 0.6 * scale)

rgba = np.dstack([rgb, alpha])
Image.fromarray((np.clip(rgba, 0, 1) * 255).astype(np.uint8), 'RGBA').save(out + '.png')
gm = np.clip(w_gold * alpha * 1.4, 0, 1) * (lum > 0.5)
def mask(m, name):
    # White where the finish goes; black elsewhere inside the logo; clear outside it,
    # so the marble's own finish shows through around the logo.
    a8 = (np.clip(alpha, 0, 1) * 255).astype(np.uint8)
    v = (np.clip(m, 0, 1) * 255).astype(np.uint8)
    Image.fromarray(np.dstack([v, v, v, a8]), 'RGBA').save(name)
mask(gm, out + '-gold.png')
mask(w_green * alpha, out + '-green.png')
mask(np.maximum(gm, w_green * alpha), out + '-raised.png')
print('wrote', out, W, H)
