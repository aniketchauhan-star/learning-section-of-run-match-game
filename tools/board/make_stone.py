#!/usr/bin/env python3
"""The orange sandstone of the storyboard's blocks, as one picture.

    python3 tools/board/make_stone.py          (needs numpy, scipy and Pillow)

stone/1.jpg to 4.jpg (beside this file) are the small pictures the storyboard fills its blocks with. This script
lays them side by side, blends them into each other, evens out what is lighter or darker over a large area, and
writes assets/images/board/stone.webp. The lesson takes only its grain, light and dark: a trace of it on the blocks
(js/learn/stone.js) and more on the rim of the board (js/learn/board.js), which have colours of their own.

After it: node tools/gen_sheets.mjs (the copy for a page that is opened from the folder)."""
import os
import numpy as np
from PIL import Image
from scipy import ndimage as ndi

HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(os.path.dirname(HERE))
W, H = 1024, 256                        # the picture; its right half goes over into its left half seamlessly where it is mirrored
WANT = np.array([205., 118., 42.])      # the colour it has on the whole, as on the storyboard's pages 6 to 13 and 25 to 92

def blur(x, s): return ndi.gaussian_filter(x, (s, s, 0), mode='nearest')

def clean(img, r=1, eps=26.):
    """Takes the marks of the JPEG off what is almost even and keeps edges (a guided filter, led by the brightness)."""
    f = lambda x: ndi.uniform_filter(x, 2 * r + 1, mode='nearest')
    g = img @ np.array([.3, .59, .11]); m = f(g); v = f(g * g) - m * m; out = np.empty_like(img)
    for c in range(3):
        p = img[..., c]; mp = f(p); k = (f(g * p) - m * mp) / (v + eps); out[..., c] = f(k) * g + f(mp - k * m)
    return out

parts = []
for i in range(1, 5):
    a = np.asarray(Image.open(os.path.join(HERE, 'stone', '%d.jpg' % i)).convert('RGB')).astype(np.float64)[4:-4, 4:-4]
    a = clean(a)
    w = round(a.shape[1] * H / a.shape[0] * 1.02)
    a = np.stack([np.asarray(Image.fromarray(a[..., c].astype(np.float32)).resize((w, H), Image.BICUBIC)) for c in range(3)], 2).astype(np.float64)
    a *= WANT / blur(a, 60).clip(1) * 0.75 + 0.25 * WANT / a.mean((0, 1))        # the same light everywhere
    parts.append(a)
step = (W - parts[0].shape[1]) / 3; out = np.zeros((H, W, 3)); sum_ = np.zeros((H, W, 1))
for i, a in enumerate(parts):
    x = round(i * step); w = min(a.shape[1], W - x); over = a.shape[1] - step
    t = np.arange(a.shape[1]); k = np.ones(a.shape[1])
    if i: k = np.minimum(k, (t / over).clip(0, 1))
    if i < 3: k = np.minimum(k, ((a.shape[1] - t) / over).clip(0, 1))
    k = (k * k * (3 - 2 * k) + 1e-6)[None, :w, None]
    out[:, x:x + w] += a[:, :w] * k; sum_[:, x:x + w] += k
out /= sum_
out += 0.9 * (out - blur(out, 1.3))                                               # crisp again
out *= WANT / np.median(out.reshape(-1, 3), 0)
out = WANT + 1.2 * (out - WANT)
path = os.path.join(ROOT, 'assets', 'images', 'board', 'stone.webp')
Image.fromarray(out.clip(0, 255).round().astype(np.uint8)).save(path, quality=84, method=6)
print('stone.webp %d x %d, %d KB, colour' % (W, H, os.path.getsize(path) // 1024), np.median(out.reshape(-1, 3), 0).round())
