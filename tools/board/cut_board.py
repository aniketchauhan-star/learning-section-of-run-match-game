#!/usr/bin/env python3
"""The pictures of the lesson board.

    python3 tools/board/cut_board.py          (needs numpy, scipy and Pillow)

board.jpg (beside this file) is the empty board of the storyboard. The lesson uses one thing of it: the stone face
that speaks. The wall it hangs on is the temple's (js/learn/board.js). This script

  1  makes the face twice as large, without the marks of the JPEG and with crisp edges
  2  cuts it out along its own dark outline, and takes some of the yellow out of it, so that it stays behind the
     expressions
  3  cuts out the jaw (it moves) and the shut eyes, which lie over it

It writes   assets/images/board/face.webp    the face, the jaw and the shut eyes
            js/learn/board_parts.js          where each part lies in face.webp, and where it stood in board.jpg

After it: node tools/gen_sheets.mjs (the copy for a page that is opened from the folder)."""
import json, os
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as ndi

HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(os.path.dirname(HERE)); OUT = os.path.join(ROOT, 'assets', 'images', 'board')
K = 2                                   # how much larger than board.jpg
X0, Y0, X1, Y1 = 750, -4, 922, 170      # the face and a little room round it, in pixels of board.jpg (above it the picture ends)
RIM = 1.5                               # its own dark outline is drawn on by so much, to be even all round
# its outline, a hair outside of the dark line round it
HEAD = [(755.6, 11.2), (757.5, 6.9), (760.6, 4.3), (761.9, 3.6), (767.4, 3.3), (772.3, 2.5), (778.9, 2.3), (782.8, 1.5), (791.3, 1.3), (797.3, 0.4), (804.3,
        0.3), (809.8, -0.6), (862.3, -0.5), (866.3, 0.3), (873.3, 0.5), (878.3, 1.3), (888.3, 1.4), (895.3, 2.3), (901.8, 2.5), (909.2, 3.8), (913.3, 6.6),
        (915.0, 10.0), (915.6, 12.3), (915.5, 37.2), (914.4, 42.9), (914.6, 44.9), (915.5, 48.2), (915.5, 62.4), (913.0, 67.3), (909.6, 69.3), (908.7, 70.7),
        (908.6, 76.4), (909.1, 80.4), (908.6, 82.9), (908.5, 86.8), (907.7, 90.8), (907.4, 100.3), (906.1, 108.3), (903.2, 116.1), (899.5, 119.2), (895.0,
        121.4), (884.4, 121.9), (884.0, 122.2), (883.6, 123.1), (883.5, 132.7), (882.7, 136.7), (882.4, 143.2), (881.6, 146.6), (881.3, 153.3), (878.4,
        159.5), (876.3, 161.3), (873.4, 163.1), (872.0, 163.5), (865.0, 163.6), (860.0, 164.5), (839.5, 164.6), (835.0, 163.8), (831.0, 164.5), (803.0,
        164.5), (799.4, 164.0), (793.9, 161.3), (790.4, 155.6), (789.7, 153.6), (788.5, 144.6), (788.3, 136.6), (787.6, 132.6), (787.5, 122.4), (785.2,
        121.6), (776.7, 121.5), (770.6, 118.8), (769.4, 117.7), (768.0, 115.5), (765.6, 109.9), (764.6, 105.4), (764.3, 100.9), (763.6, 96.4), (763.3, 89.4),
        (762.5, 85.4), (762.5, 70.7), (761.5, 69.5), (758.0, 67.6), (756.8, 65.9), (755.5, 63.2), (754.6, 57.7), (754.6, 48.7), (757.3, 42.6), (757.2, 41.6),
        (755.8, 38.7), (755.5, 36.7)]


def grey(x): return x[..., 0] * .3 + x[..., 1] * .59 + x[..., 2] * .11
def blur(x, s): return ndi.gaussian_filter(x, (s, s, 0) if x.ndim == 3 else s)

def clean(img, r=2, eps=30.):
    """Smooths what is almost even and keeps edges (a guided filter, led by the brightness)."""
    f = lambda x: ndi.uniform_filter(x, 2 * r + 1, mode='nearest')
    g = grey(img); m = f(g); v = f(g * g) - m * m; out = np.empty_like(img)
    for c in range(3):
        p = img[..., c]; mp = f(p); k = (f(g * p) - m * mp) / (v + eps); out[..., c] = f(k) * g + f(mp - k * m)
    return out

def quiet(x):
    """The storyboard's golden stone as sandstone: less yellow, a little darker."""
    g = grey(x)[..., None]
    return (x * .44 + g * np.array([1.09, .99, .85]) * .56) * .93


one = np.asarray(Image.open(os.path.join(HERE, 'board.jpg')).convert('RGB')).astype(np.float32)

# ---------------------------------------------------------------- the face
W, H = (X1 - X0) * K, (Y1 - Y0) * K
bit = np.pad(clean(one)[:Y1, X0:X1], ((-Y0, 0), (0, 0), (0, 0)), mode='edge')
big = np.stack([np.asarray(Image.fromarray(bit[..., c]).resize((W, H), Image.LANCZOS)) for c in range(3)], 2)
big = (big + 0.9 * (big - blur(big, 1.6))).clip(0, 255)
leaf = blur((big[..., 1] > big[..., 0] + 1).astype(np.float32), .8)[..., None].clip(0, 1); big = big * (1 - leaf) + np.array([26., 19., 11.]) * leaf      # (what the leaves behind it left on its outline)
big = quiet(big).clip(0, 255)

def poly(pts, soft=0.0):
    """A shape given by its corners (in pixels of board.jpg), 0 to 1."""
    im = Image.new('L', (W * 4, H * 4), 0); ImageDraw.Draw(im).polygon([((x - X0) * K * 4, (y - Y0) * K * 4) for x, y in pts], fill=255)
    a = np.asarray(im.resize((W, H), Image.BOX)).astype(np.float32) / 255
    return blur(a, soft * K) if soft else a
def grown(m, r): return ((ndi.distance_transform_edt(m < .5) * -1 + ndi.distance_transform_edt(m >= .5) + r * K + .5)).clip(0, 1).astype(np.float32)

inner = poly(HEAD); outer = blur(grown(inner, RIM), .7)
line = np.array([26., 19., 11.])
face = big * inner[..., None] + line * (1 - inner[..., None])                  # (outside of its outline: the colour of the outline)
jaw = poly([(788.6, 118), (884.4, 118), (884.2, 156), (882, 160.5), (877, 164.6), (801, 164.9), (795.5, 161.5), (789.4, 155)], .35)
jaw = np.maximum(jaw, outer * (np.arange(H) / K + Y0 > 132)[:, None] * (np.abs(np.arange(W) / K + X0 - 836.5) < 51))      # with its piece of the outline
# the eyes, shut: the dark of the sockets over the light in them
y, x = np.mgrid[0:H, 0:W]; x = x / K + X0; y = y / K + Y0
lit = (((x > 788) & (x < 816)) | ((x > 857) & (x < 884))) & (y > 68) & (y < 86) & (blur(big, .8)[..., 0] > 118)
lit = ndi.binary_dilation(lit, iterations=3); i = ndi.distance_transform_edt(lit, return_distances=False, return_indices=True)
lids = np.where(lit[..., None], blur(big[i[0], i[1]], 1.5), big); lid = blur(ndi.binary_dilation(lit, iterations=2).astype(np.float32), 2.0)

PAD = 6; rows = {}; sheet = np.zeros((512, 512, 4), np.float32)
def lay(name, colour, alpha, box, at):
    """box: left, top, right, bottom in pixels of board.jpg; at: where it goes in face.webp."""
    a, b, c, d = [int(round(v)) for v in ((box[0] - X0) * K, (box[1] - Y0) * K, (box[2] - X0) * K, (box[3] - Y0) * K)]
    q = np.dstack([colour, alpha * 255])[b:d, a:c]; h, w = q.shape[:2]
    sheet[at[1] - PAD:at[1] + h + PAD, at[0] - PAD:at[0] + w + PAD] = np.pad(q, ((PAD, PAD), (PAD, PAD), (0, 0)), mode='edge')
    rows[name] = [at[0], at[1], w, h] + [float(v) for v in box]
lay('face', face, outer, (X0, Y0, X1, Y1), (6, 6))
lay('jaw', face, jaw, (784, 132, 889, 170), (6, 372))
lay('lids', lids, lid, (784, 64, 889, 90), (234, 372))
Image.fromarray(sheet.clip(0, 255).round().astype(np.uint8)).save(os.path.join(OUT, 'face.webp'), quality=92, method=6, exact=True, alpha_quality=100)

open(os.path.join(ROOT, 'js', 'learn', 'board_parts.js'), 'w').write("""/* Generated by tools/board/cut_board.py: do not edit by hand.
   The parts of the stone face in assets/images/board/face.webp: x, y, width and height there, and the place each had in
   the storyboard's picture (left, top, right, bottom, in its pixels). */
(window.RM.learn = window.RM.learn || {}).BOARD = {
  sheet: [%d, %d],
  parts: {
%s
  }
};
""" % (sheet.shape[1], sheet.shape[0], ',\n'.join('    %s: %s' % (n, json.dumps(rows[n])) for n in rows)))
print('face.webp %d KB' % (os.path.getsize(os.path.join(OUT, 'face.webp')) // 1024))
