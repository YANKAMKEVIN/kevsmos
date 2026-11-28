# Dessine l'icône de Kevsmos : ciel de nuit, croissant de lune, quelques étoiles.
# Usage : python3 tools/art/icone.py icons
import math, random, sys
from PIL import Image, ImageDraw, ImageFilter
def icone(n, marge):
    S = n * 4
    im = Image.new('RGB', (S, S))
    d = ImageDraw.Draw(im)
    for y in range(S):  # dégradé vertical nuit
        k = y / S
        d.line([(0, y), (S, y)], fill=(int(4 + 10 * k), int(6 + 22 * k), int(13 + 50 * k)))
    c = S / 2; r = S * (0.5 - marge) * 0.62
    halo = Image.new('L', (S, S), 0); hd = ImageDraw.Draw(halo)
    hd.ellipse([c - r * 1.5, c - r * 1.5, c + r * 1.5, c + r * 1.5], fill=70)
    halo = halo.filter(ImageFilter.GaussianBlur(S * 0.06))
    im.paste((143, 230, 255), (0, 0), halo)
    lune = Image.new('L', (S, S), 0); ld = ImageDraw.Draw(lune)
    ld.ellipse([c - r, c - r, c + r, c + r], fill=255)
    ld.ellipse([c - r * 0.45, c - r * 1.15, c + r * 1.35, c + r * 0.65], fill=0)
    im.paste((236, 244, 255), (0, 0), lune)
    rnd = random.Random(7)
    zone = S * (0.5 - marge)
    for i in range(14):
        a = rnd.random() * 2 * math.pi; dist = zone * (0.35 + 0.6 * rnd.random())
        x = c + math.cos(a) * dist; y = c + math.sin(a) * dist
        if math.hypot(x - c, y - c) < r * 1.2: continue
        s = S * (0.004 + 0.01 * rnd.random())
        d.ellipse([x - s, y - s, x + s, y + s], fill=(200, 235, 255))
    return im.resize((n, n), Image.LANCZOS)
out = sys.argv[1]
icone(192, 0.08).save(out + '/icone-192.png', optimize=True)
icone(512, 0.08).save(out + '/icone-512.png', optimize=True)
icone(512, 0.2).save(out + '/icone-masquable-512.png', optimize=True)
icone(180, 0.08).save(out + '/apple-touch-icon.png', optimize=True)
