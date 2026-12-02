"""Mock-up sheet: each person's card, front and back, trimmed with rounded corners."""
import json
from PIL import Image, ImageDraw, ImageFilter, ImageFont
import numpy as np

people = json.load(open('people.json'))
B, R = 38, 75                       # bleed and corner radius at 600 dpi
def trimmed(path):
    im = Image.open(path).convert('RGB')
    im = im.crop((B, B, im.width - B, im.height - B))
    m = Image.new('L', im.size, 0)
    ImageDraw.Draw(m).rounded_rectangle((0, 0, im.width - 1, im.height - 1), R, fill=255)
    im.putalpha(m)
    return im

cw, ch = 2025, 1275
gap, pad, label = 140, 160, 120
W = pad * 2 + cw * 2 + gap
H = pad * 2 + (ch + label) * len(people) + gap * (len(people) - 1)
rng = np.random.default_rng(1)
n = rng.normal(0, 1, (H // 4, W // 4)).astype(np.float32)
slate = Image.fromarray(np.clip(28 + n * 6, 0, 255).astype(np.uint8)).resize((W, H), Image.BICUBIC).filter(ImageFilter.GaussianBlur(2))
sheet = Image.merge('RGB', [slate] * 3).convert('RGBA')
font = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf', 54)
d = ImageDraw.Draw(sheet)
for i, p in enumerate(people):
    y = pad + i * (ch + label + gap)
    for j, (img, cap) in enumerate([('print/front-color.png', 'FRONT'), (f"print/{p['slug']}-back-color.png", 'BACK')]):
        x = pad + j * (cw + gap)
        card = trimmed(img)
        sh = Image.new('RGBA', sheet.size, (0, 0, 0, 0))
        ImageDraw.Draw(sh).rounded_rectangle((x + 20, y + label + 40, x + cw + 20, y + label + ch + 40), R, fill=(0, 0, 0, 200))
        sheet.alpha_composite(sh.filter(ImageFilter.GaussianBlur(40)))
        sheet.alpha_composite(card, (x, y + label))
        d.text((x, y + 20), f"{p['name'].upper()}  ·  {cap}", font=font, fill=(200, 170, 100))
sheet.convert('RGB').resize((W // 2, H // 2), Image.LANCZOS).save('preview.png', optimize=True)

# Finish layers for one card, so the printer can see what gets foil / spot UV / raised.
tiles = [('print/front-foil.png', 'Gold foil'), ('print/front-uv.png', 'Raised spot UV'), ('print/front-raised.png', 'Raised logo'),
         ('print/adam-back-foil.png', 'Gold foil'), ('print/adam-back-uv.png', 'Raised spot UV'), ('print/adam-back-raised.png', 'Raised name/logo')]
tw, th = 700, 450
fs = Image.new('RGB', (tw * 3 + 80, (th + 70) * 2 + 40), (24, 24, 24))
fd = ImageDraw.Draw(fs)
f2 = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf', 30)
for k, (pth, cap) in enumerate(tiles):
    x, y = 20 + (k % 3) * (tw + 20), 20 + (k // 3) * (th + 70)
    fs.paste(Image.open(pth).convert('RGB').resize((tw, th), Image.LANCZOS), (x, y + 50))
    fd.text((x, y + 8), ('Front: ' if k < 3 else 'Back: ') + cap, font=f2, fill=(220, 190, 120))
fs.save('finish-layers-preview.png', optimize=True)
print('ok')
