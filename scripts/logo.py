"""The chosen logo (Q): a dark wallet with a cream card sliding out, gold chip. No frame: transparent ground.
Writes every icon file the app uses."""
import sys
from PIL import Image, ImageDraw

SS = 4
CREAM = (0xF3, 0xEC, 0xE2, 255)
GOLD = (0xE7, 0xB8, 0x55, 255)
TOP = (0x3A, 0x35, 0x2F)
BOTTOM = (0x22, 0x1F, 0x1C)
SEAM = (0x4A, 0x44, 0x3C, 255)
MONO = (0xFF, 0xFF, 0xFF, 255)
BOX = (18.0, 22.0, 102.0, 100.0)  # logo bounds in its 120-unit drawing


def draw(size, fill, mono=False, ground=None):
    """The logo centred in a size x size square, its larger side `fill` of the square."""
    S = size * SS
    img = Image.new('RGBA', (S, S), ground or (0, 0, 0, 0))
    k = fill * S / max(BOX[2] - BOX[0], BOX[3] - BOX[1])
    ox = S / 2 - (BOX[0] + BOX[2]) / 2 * k
    oy = S / 2 - (BOX[1] + BOX[3]) / 2 * k
    R = lambda x0, y0, x1, y1: (ox + x0 * k, oy + y0 * k, ox + x1 * k, oy + y1 * k)
    d = ImageDraw.Draw(img)

    # The card, half out.
    d.rounded_rectangle(R(30, 22, 88, 60), radius=6 * k, fill=MONO if mono else CREAM)
    if not mono:
        d.rounded_rectangle(R(38, 30, 50, 39), radius=2 * k, fill=GOLD)

    # The wallet, with a soft top-to-bottom shade.
    body = R(18, 44, 102, 100)
    if mono:
        # A small gap so the card and the wallet read as two pieces in one colour.
        d.rounded_rectangle(R(16, 42, 104, 102), radius=15 * k, fill=(0, 0, 0, 0))
        d.rounded_rectangle(body, radius=14 * k, fill=MONO)
    else:
        layer = Image.new('RGBA', (S, S), (0, 0, 0, 0))
        g = ImageDraw.Draw(layer)
        for y in range(int(body[1]), int(body[3]) + 1):
            t = (y - body[1]) / (body[3] - body[1])
            g.line([(body[0], y), (body[2], y)], fill=tuple(round(TOP[i] + (BOTTOM[i] - TOP[i]) * t) for i in range(3)) + (255,))
        mask = Image.new('L', (S, S), 0)
        ImageDraw.Draw(mask).rounded_rectangle(body, radius=14 * k, fill=255)
        img.paste(layer, (0, 0), mask)
        d = ImageDraw.Draw(img)
        d.line([(ox + 26 * k, oy + 56 * k), (ox + 94 * k, oy + 56 * k)], fill=SEAM, width=max(1, round(1.6 * k)))
    return img.resize((size, size), Image.LANCZOS)


if __name__ == '__main__':
    OUT = sys.argv[1]
    # App icon: just the wallet, nothing around it.
    draw(1024, 0.86).save(f'{OUT}/icon.png')
    # Android: the foreground sits in the middle 66/108 safe zone; the background is see-through.
    draw(512, 0.58).save(f'{OUT}/android-icon-foreground.png')
    Image.new('RGBA', (512, 512), (0, 0, 0, 0)).save(f'{OUT}/android-icon-background.png')
    draw(432, 0.58, mono=True).save(f'{OUT}/android-icon-monochrome.png')
    draw(1024, 0.6).save(f'{OUT}/splash-icon.png')
    draw(48, 0.94).save(f'{OUT}/favicon.png')
    print('ok')
