#!/usr/bin/env python3
"""The letters of the lesson's expressions: assets/fonts/swifty-math.woff2.

This is the face the Distance Formula game sets its x, y and d in (its tools/swifty-math-font.py), made by the same
recipe from the same source, with every letter from a to z instead of three: Latin Modern Math's own italic, TeX's x,
at 115 % and with every stroke a hair heavier. In it the ordinary characters a-z ARE those italic glyphs, so the text
of the lesson does not have to change. Digits and signs are that game's, too: Nunito 600 (assets/fonts/nunito-600-latin.woff2).

Latin Modern Math is the GUST e-foundry's, under the GUST Font License (assets/fonts/GUST-FONT-LICENSE.txt), which asks
that anything made from it goes by another name. The source font is not kept here; it is on CTAN, under
fonts/lm-math/opentype/latinmodern-math.otf.

Needs fontTools, brotli and skia-pathops:
    python3 tools/fonts/swifty_math_font.py latinmodern-math.otf"""
import os, sys
import pathops
from fontTools.ttLib import TTFont
from fontTools.fontBuilder import FontBuilder
from fontTools.pens.t2CharStringPen import T2CharStringPen
from fontTools.pens.transformPen import TransformPen
from fontTools.pens.boundsPen import BoundsPen

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
OUT = os.path.join(ROOT, 'assets', 'fonts', 'swifty-math.woff2')
LETTER, BOLD = 1.15, 20                 # the Distance Formula game's: size against the maths font's own, and how much thicker every stroke is (em = 1000)


def main():
    if len(sys.argv) < 2: sys.exit(__doc__)
    src = TTFont(sys.argv[1]); have = src.getGlyphSet()
    order, cmap, shapes, metrics = ['.notdef', 'space'], {0x20: 'space'}, {}, {'.notdef': (500, 0), 'space': (333, 0)}
    for n, w in (('.notdef', 500), ('space', 333)): shapes[n] = T2CharStringPen(w, None).getCharString()
    for i, ch in enumerate('abcdefghijklmnopqrstuvwxyz'):
        g = have['uni210E' if ch == 'h' else 'u%X' % (0x1D44E + i)]          # (the italic h has a place of its own)
        path = pathops.Path(); g.draw(TransformPen(path.getPen(glyphSet=have), (LETTER, 0, 0, LETTER, 0, 0)))
        # its outline stroked BOLD wide and joined to it; moved over by half that, so that its sidebearings stay its own
        rim = pathops.Path(path); rim.stroke(BOLD, pathops.LineCap.ROUND_CAP, pathops.LineJoin.ROUND_JOIN, 4); rim.convertConicsToQuads()
        path = pathops.op(path, rim, pathops.PathOp.UNION, fix_winding=True)
        pen = T2CharStringPen(round(g.width * LETTER + BOLD), None); path.draw(TransformPen(pen, (1, 0, 0, 1, BOLD / 2, 0)))
        box = BoundsPen(None); path.draw(TransformPen(box, (1, 0, 0, 1, BOLD / 2, 0)))
        order.append(ch); cmap[ord(ch)] = ch; shapes[ch] = pen.getCharString(); metrics[ch] = (round(g.width * LETTER + BOLD), round(box.bounds[0]))

    fb = FontBuilder(1000, isTTF=False)
    fb.setupGlyphOrder(order); fb.setupCharacterMap(cmap)
    fb.setupCFF('SwiftyMath-Regular', {'FullName': 'Swifty Math Regular', 'FamilyName': 'Swifty Math', 'Weight': 'Regular'}, shapes, {})
    fb.setupHorizontalMetrics(metrics); fb.setupHorizontalHeader(ascent=800, descent=-200, lineGap=0)
    fb.setupNameTable({
        'copyright': src['name'].getDebugName(0) or '', 'familyName': 'Swifty Math', 'styleName': 'Regular',
        'uniqueFontIdentifier': 'SwiftyMath-Regular-1.1', 'fullName': 'Swifty Math Regular', 'psName': 'SwiftyMath-Regular', 'version': 'Version 1.1',
        'description': 'Made from Latin Modern Math (GUST e-foundry): its italic letters a to z, under the ordinary characters. Renamed, as the GUST Font License asks of a derived work.',
        'licenseDescription': 'GUST Font License (LaTeX Project Public License 1.3c).',
    })
    fb.setupOS2(version=4, sTypoAscender=800, sTypoDescender=-200, sTypoLineGap=0, usWinAscent=800, usWinDescent=200, fsSelection=0x40 | 0x80, achVendID='SWFT', usWeightClass=400)
    fb.setupPost(); fb.font.flavor = 'woff2'; fb.save(OUT)
    print('swifty-math.woff2: %d letters, %d bytes' % (len(order) - 2, os.path.getsize(OUT)))


if __name__ == '__main__': main()
