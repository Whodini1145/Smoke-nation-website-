# Smoke Nation business cards

Black marble PVC cards (CR80, 3.375 x 2.125 in, rounded corners), front and back,
for Elvis Fernandes (CEO) and Adam Woodson (Store Manager). Leave "phone" empty in `people.json` to hide the phone line.

- `preview.png`: what the finished cards look like.
- `finish-layers-preview.png`: which parts get gold foil, raised spot UV and raised print.

## Files for the printer (`print/`)

All images are 600 dpi, 3.5 x 2.25 in (1/16 in bleed on every edge).
Keep text inside the blue dashed line on the `*-guides.png` files.

| File | What it is |
| --- | --- |
| `front-color.png` | Front artwork (same for both people) |
| `elvis-back-color.png`, `adam-back-color.png` | Back artwork |
| `*-foil.png` | Gold foil plate (white = foil) |
| `*-uv.png` | Raised spot UV plate: emerald veins + green lettering (white = UV) |
| `*-raised.png` | Raised/embossed plate: logo + name (white = raised) |
| `*-guides.png` | Artwork with trim line (pink) and safe area (blue) |
| `elvis-card.pdf`, `adam-card.pdf` | 2-page print PDF (page 1 front, page 2 back) |

QR code opens https://smokenationtx.com. It is black on a gold plate so every phone can scan it.
NFC chip: ask the printer to program it with the same link.

## Changing a name, title or phone

1. Edit `people.json`.
2. Run `node tools/render.mjs && python3 tools/threshold.py && python3 tools/preview.py`.

(Needs `npm install` in `tools/` once, and Python with pillow, numpy, scipy.)
`tools/marble.py` and `tools/logo.py` rebuild the marble and the gold logo in `build/`.
