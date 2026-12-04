# Aufruf: python3 scripts/earth_tiles.py earth-blue-marble.jpg docs/tiles/earth 4 80
# Quelle: NASA Blue Marble (gemeinfrei), 4096×2048, equirektangular.
# Equirektangulares Bild -> WebMercator-Kacheln {z}/{x}/{y}.jpg
import sys, os, numpy as np
from PIL import Image
src, out, zmax, q = sys.argv[1], sys.argv[2], int(sys.argv[3]), int(sys.argv[4])
im = np.asarray(Image.open(src).convert('RGB')).astype(np.float32); H, W, _ = im.shape
for z in range(zmax + 1):
    n = 2 ** z; S = 256
    for x in range(n):
        for y in range(n):
            px = (x * S + np.arange(S) + .5) / (n * S); py = (y * S + np.arange(S) + .5) / (n * S)
            lon = px * 360 - 180
            lat = np.degrees(np.arctan(np.sinh(np.pi * (1 - 2 * py))))
            fx = (lon + 180) / 360 * W - .5; fy = (90 - lat) / 180 * H - .5
            FX, FY = np.meshgrid(fx, fy)
            x0 = np.floor(FX).astype(int); y0 = np.clip(np.floor(FY).astype(int), 0, H - 2)
            ax = (FX - x0)[..., None]; ay = np.clip(FY - y0, 0, 1)[..., None]
            x0m = x0 % W; x1 = (x0 + 1) % W
            c = (im[y0, x0m] * (1 - ax) + im[y0, x1] * ax) * (1 - ay) + (im[y0 + 1, x0m] * (1 - ax) + im[y0 + 1, x1] * ax) * ay
            d = os.path.join(out, str(z), str(x)); os.makedirs(d, exist_ok=True)
            Image.fromarray(np.clip(c, 0, 255).astype(np.uint8)).save(os.path.join(d, f'{y}.jpg'), quality=q, optimize=True, progressive=True)
