#!/usr/bin/env python3
"""🗺 bake-map.cjs 가 찍은 칸을 지도 그림으로 줄인다.
   python3 tools/bake-map.py <임시 폴더>  →  web/site/map/{g0..g99,s0..s8}.webp · village-map.webp · space-map.webp"""
import sys, os
from PIL import Image, ImageEnhance, ImageChops
src, out = sys.argv[1], os.path.join(os.path.dirname(__file__), '..', 'web', 'site')
os.makedirs(os.path.join(out, 'map'), exist_ok=True)
NAVY = (20, 35, 63)
def load(name):
    im = Image.open(os.path.join(src, name + '.jpg')).convert('RGB').resize((840, 840), Image.LANCZOS)
    if name[0] == 's':                                   # 하늘색 허공 → 밤하늘
        d = ImageChops.difference(im, Image.new('RGB', im.size, BG)).convert('L').point(lambda v: 255 if v > 12 else 0)
        im = Image.composite(im, Image.new('RGB', im.size, NAVY), d)
    im = ImageEnhance.Color(im).enhance(0.74)            # 이름표가 잘 읽히게 조금 차분하게
    return ImageEnhance.Brightness(im).enhance(1.06)
BG = Image.open(os.path.join(src, 's0.jpg')).convert('RGB').getpixel((5, 5))
for kind, m, big, px in (('g', 10, 'village-map', 2100), ('s', 3, 'space-map', 1260)):
    whole = Image.new('RGB', (px, px)); t = px // m
    for k in range(m * m):
        im = load(kind + str(k))
        im.save(os.path.join(out, 'map', f'{kind}{k}.webp'), quality=72, method=6)
        whole.paste(im.resize((t, t), Image.LANCZOS), (k % m * t, k // m * t))
    whole.save(os.path.join(out, big + '.webp'), quality=74, method=6)
