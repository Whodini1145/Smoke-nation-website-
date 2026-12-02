"""Make finish masks pure black/white (printers need solid plates)."""
import glob
from PIL import Image
for f in glob.glob('print/*-foil.png') + glob.glob('print/*-uv.png') + glob.glob('print/*-raised.png'):
    Image.open(f).convert('L').point(lambda v: 255 if v >= 110 else 0).convert('1').save(f, dpi=(600, 600))
for f in glob.glob('print/*-color.png') + glob.glob('print/*-guides.png'):
    im = Image.open(f); im.save(f, dpi=(600, 600))
print('ok')
