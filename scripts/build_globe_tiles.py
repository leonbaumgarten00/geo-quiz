#!/usr/bin/env python3
"""Rasterkacheln für den Globus im Hauptmenü (Vorschau: docs/globus-vorschau.html).

Erzeugt drei durchsichtige WebP-Kachelsätze (Web-Mercator, z0–3) unter docs/globe/:
  relief/  Geländeschattierung der Landflächen (schwarz = Schatten, weiß = Licht, sonst durchsichtig)
  sea/     Meerestiefen: Schelf hell, Tiefsee leicht dunkler, Rücken und Gräben angedeutet
  clouds/  dezente, erfundene Wolken (Rauschen mit Klimabändern, keine Satellitenbilder)
Die Farben kommen aus dem Globus selbst (Land-/Meerfarbe), die Kacheln legen nur Licht und Schatten darüber.

Höhendaten: Terrarium-Kacheln (Mapzen/AWS Open Data, z4), Aufruf:
  python3 scripts/build_globe_tiles.py /tmp/dem   # lädt fehlende Kacheln nach /tmp/dem/z4
"""
import io, math, os, sys, urllib.request
import numpy as np
from PIL import Image

Z = 4          # Auflösung der Höhendaten
ZMAX = 3       # höchste ausgegebene Kachelstufe (der Menü-Globus braucht nicht mehr)
N = 2 ** Z
OUT = os.path.join(os.path.dirname(__file__), '..', 'docs', 'globe')
URL = 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png'


def dem(cache):
    os.makedirs(os.path.join(cache, 'z4'), exist_ok=True)
    big = np.zeros((N * 256, N * 256), np.float32)
    for x in range(N):
        for y in range(N):
            p = os.path.join(cache, 'z4', f'{x}_{y}.png')
            if not os.path.exists(p):
                urllib.request.urlretrieve(URL.format(z=Z, x=x, y=y), p)
            a = np.asarray(Image.open(p).convert('RGB'), np.float32)
            big[y * 256:(y + 1) * 256, x * 256:(x + 1) * 256] = a[..., 0] * 256 + a[..., 1] + a[..., 2] / 256 - 32768
    return big


def blur(a, r):
    """Kastenfilter (dreimal = annähernd Gauß), in x-Richtung umlaufend."""
    for _ in range(3):
        for ax in (0, 1):
            pad = np.concatenate([a.take(range(-r, 0), ax), a, a.take(range(0, r), ax)], ax) if ax == 1 else np.pad(a, ((r, r), (0, 0)), mode='edge')
            c = np.cumsum(pad, ax, dtype=np.float64)
            c = np.concatenate([np.zeros_like(c.take([0], ax)), c], ax)
            n = a.shape[ax]
            a = ((c.take(range(2 * r + 1, 2 * r + 1 + n), ax) - c.take(range(0, n), ax)) / (2 * r + 1)).astype(np.float32)
    return a


def lat_of_rows(h):
    y = (np.arange(h) + 0.5) / h
    return np.degrees(np.arctan(np.sinh(np.pi * (1 - 2 * y))))


def shade(e, az, alt, exag):
    """Hangschattierung, Pixelgröße je Breitengrad (Mercator) berücksichtigt."""
    h, w = e.shape
    lat = np.radians(lat_of_rows(h))[:, None]
    px = 40075016.0 / w * np.cos(lat)
    gx = (np.roll(e, -1, 1) - np.roll(e, 1, 1)) / (2 * px) * exag
    gy = (np.vstack([e[1:], e[-1:]]) - np.vstack([e[:1], e[:-1]])) / (2 * px) * exag
    slope = np.arctan(np.hypot(gx, gy))
    aspect = np.arctan2(-gx, gy)
    a, z = math.radians(az), math.radians(90 - alt)
    return np.cos(z) * np.cos(slope) + np.sin(z) * np.sin(slope) * np.cos(a - aspect + math.pi / 2)


def rgba(light, dark, col=(255, 255, 255)):
    """light/dark: Deckkraft 0..1 für Licht (Farbe col, sonst weiß) bzw. schwarzen Schatten → RGBA (gerade Alpha)."""
    a = np.clip(light + dark, 0, 1)
    v = np.where(a > 0, light / np.maximum(a, 1e-6), 0)
    img = np.dstack([v * col[0], v * col[1], v * col[2], a * 255]).astype(np.uint8)
    return Image.fromarray(img, 'RGBA')


def down(a, size):
    k = a.shape[0] // size
    return a.reshape(size, k, size, k).mean((1, 3))


def save_tiles(im, name, z, q):
    for x in range(2 ** z):
        d = os.path.join(OUT, name, str(z), str(x))
        os.makedirs(d, exist_ok=True)
        for y in range(2 ** z):
            im.crop((x * 256, y * 256, x * 256 + 256, y * 256 + 256)).save(os.path.join(d, f'{y}.webp'), 'WEBP', quality=q, method=6)


def save_pyramid(img, name, q):
    for z in range(ZMAX, -1, -1):
        s = 256 * 2 ** z
        im = img if img.size[0] == s else img.convert('RGBa').resize((s, s), Image.LANCZOS).convert('RGBA')
        save_tiles(im, name, z, q)


def relief(e, exag):
    """Schattierung je Zoomstufe aus passend verkleinerten Höhen, Überhöhung so gewählt, dass Gebirge überall gleich kräftig wirken."""
    land = e > 0
    es = np.maximum(e, 0)
    # zwei Lichtrichtungen (Nordwest kräftig, Westsüdwest schwach), damit Gebirge plastisch, aber nicht hart wirken
    hs = 0.75 * shade(es, 315, 40, exag) + 0.25 * shade(es, 250, 60, exag)
    d = hs - (0.75 * math.sin(math.radians(40)) + 0.25 * math.sin(math.radians(60)))
    dark = np.clip(-d * 1.6, 0, 0.7)
    light = np.clip(d * 1.2, 0, 0.35)
    # Hochgebirge minimal aufhellen (wie Fels/Schnee im Atlas)
    light = light + np.clip((es - 2000) / 4000, 0, 1) * 0.15
    m = blur(land.astype(np.float32), 1)
    return rgba(light * m, dark * m)


def save_relief(e):
    for z in range(ZMAX, -1, -1):
        save_tiles(relief(down(e, 256 * 2 ** z), 40 * 2 ** ((2 - z) * 0.5)), 'relief', z, 80)


def sea(e):
    d = np.minimum(e, 0)
    ds = blur(d, 2)
    sea = blur((e < 0).astype(np.float32), 1)
    depth = -ds
    # Schelfmeere hell, Kontinentalhang weicher Übergang, Tiefsee leicht dunkler, Gräben noch etwas mehr
    light = 0.34 * np.exp(-depth / 260) + 0.10 * np.exp(-depth / 1600)
    dark = np.clip((depth - 3800) / 2600, 0, 1) * 0.16 + np.clip((depth - 6500) / 2500, 0, 1) * 0.16
    # Meeresboden-Relief (Rücken) ganz schwach schattieren
    hs = shade(ds, 315, 45, 18) - math.cos(math.radians(45))
    light += np.clip(hs, 0, 1) * 0.10
    dark += np.clip(-hs, 0, 1) * 0.16
    # Licht im Meer bläulich statt weiß, damit Schelfmeere auf dunklem Ozean nicht grau wirken
    return rgba(light * sea, dark * sea, (120, 190, 220))


def clouds(size=2048, seed=3):
    """Erfundene Wolkenschicht: periodisches Rauschen (Spektralsynthese), Klimabänder, nach Mercator umgerechnet."""
    rng = np.random.default_rng(seed)
    W, H = size * 2, size  # gleichabständige Länge/Breite
    def fbm(beta, aniso):
        n = rng.standard_normal((H, W))
        fy = np.fft.fftfreq(H)[:, None] * aniso
        fx = np.fft.fftfreq(W)[None, :]
        f = np.maximum(np.hypot(fx, fy), 1 / 700)   # keine riesigen Flächen, Wolkenfelder höchstens einige hundert Pixel
        r = np.real(np.fft.ifft2(np.fft.fft2(n) / f ** beta))
        return (r - r.mean()) / r.std()
    # grobe Wolkenfelder + feine Struktur; in Nord-Süd-Richtung gestaucht, damit Felder eher in West-Ost-Richtung ziehen
    base = 0.75 * fbm(1.7, 0.6) + 0.25 * fbm(1.25, 0.8)
    lat = np.linspace(90, -90, H)[:, None]
    # Bewölkung: innertropische Zone, Westwindgürtel, wolkenarme Subtropen, Pole ausblenden
    band = (0.55 * np.exp(-(lat / 9) ** 2) + 0.75 * np.exp(-((np.abs(lat) - 52) / 13) ** 2)
            - 0.45 * np.exp(-((np.abs(lat) - 24) / 8) ** 2) - 0.25)
    v = base + band * 1.6
    a = np.clip((v - 0.6) / 1.6, 0, 1) ** 1.3 * 0.9
    a *= np.clip((80 - np.abs(lat)) / 15, 0, 1)
    # nach Mercator
    M = size
    mlat = lat_of_rows(M)
    rows = np.clip(((90 - mlat) / 180 * H).astype(int), 0, H - 1)
    am = a[rows][:, ::2][:, :M]
    am = blur(am.astype(np.float32), 2)
    img = rgba(am, np.zeros_like(am))
    return img.resize((256 * 2 ** ZMAX, 256 * 2 ** ZMAX), Image.BICUBIC)


if __name__ == '__main__':
    cache = sys.argv[1] if len(sys.argv) > 1 else '/tmp/dem'
    e = dem(cache)
    which = sys.argv[2:] or ['relief', 'sea', 'clouds']
    if 'relief' in which: save_relief(e)
    if 'sea' in which: save_pyramid(sea(e), 'sea', 72)
    if 'clouds' in which: save_pyramid(clouds(), 'clouds', 70)
