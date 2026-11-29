"""Bake the printed poker faces into a single texture (Pillow and NumPy)."""
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFont

WIDTH, HEIGHT = 160, 224
RANKS = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A']
# Four-colour deck, followed by the two alternate inks for a classic deck.
ROWS = [('♠', (22, 24, 28)), ('♥', (183, 17, 34)), ('♦', (8, 84, 192)),
        ('♣', (10, 99, 55)), ('♦', (183, 17, 34)), ('♣', (22, 24, 28))]
FONTS = Path('/usr/share/fonts/truetype')
RANK_FONT = ImageFont.truetype(str(FONTS / 'open-sans/OpenSans-CondBold.ttf'), 256)
SUIT_FONT = ImageFont.truetype(str(FONTS / 'dejavu/DejaVuSans.ttf'), 256)


def glyph(text, font, width, height):
    mask = Image.new('L', (600, 400))
    ImageDraw.Draw(mask).text((8, 8), text, fill=255, font=font, anchor='lt')
    mask = mask.crop(mask.getbbox())
    return mask.resize((width, height), Image.Resampling.LANCZOS)


def render_face(column, row):
    suit, ink = ROWS[row]
    rank = RANKS[column]
    y, x = np.mgrid[:HEIGHT, :WIDTH]
    u, v = x / WIDTH, y / HEIGHT
    rng = np.random.default_rng(103 + column + row * len(RANKS))
    fibers = rng.normal(0, 1.1, (HEIGHT, WIDTH))
    linen = .65 * np.sin(x * 2.9 + .3 * np.cos(y / 31)) + .5 * np.sin(y * 2.3)
    fleck = Image.fromarray(rng.integers(0, 255, (12, 9), dtype=np.uint8)).resize((WIDTH, HEIGHT), Image.Resampling.BICUBIC)
    grain = fibers + linen + (np.asarray(fleck, dtype=float) - 127) / 80
    light = 8 * np.exp(-((u - .19) ** 2 + (v - .08) ** 2) / .52) - 8 * v - 3 * u
    surface = np.array([239., 231., 216.]) + (grain + light)[:, :, None]
    # The cut edge is lit along the top and left and darkens towards the felt.
    edge = 7 * np.exp(-x / 2.0) + 6 * np.exp(-y / 1.8)
    edge -= 16 * np.exp(-(WIDTH - 1 - x) / 2.0) + 25 * np.exp(-(HEIGHT - 1 - y) / 2.5)
    surface += edge[:, :, None]
    mask = Image.new('L', (WIDTH, HEIGHT))
    rank_width = 57 if rank == '10' else (27 if rank == 'J' else 39)
    mask.paste(glyph(rank, RANK_FONT, rank_width, 54), (7 if rank == '10' else 18, 15))
    suit_width = {'♦': 52, '♥': 81, '♣': 80, '♠': 73}[suit]
    mask.paste(glyph(suit, SUIT_FONT, round(suit_width * .49), 41), (36 - round(suit_width * .49) // 2, 80))
    mask.paste(glyph(suit, SUIT_FONT, suit_width, 80), (105 - suit_width // 2, 120))
    coverage = np.asarray(mask, dtype=float)[:, :, None] / 255
    pigment = np.array(ink) + (grain * .7 + light * .5)[:, :, None]
    return Image.fromarray(np.clip(surface * (1 - coverage) + pigment * coverage, 0, 255).astype('uint8'))


atlas = Image.new('RGB', (len(RANKS) * WIDTH, len(ROWS) * HEIGHT))
for row in range(len(ROWS)):
    for col in range(len(RANKS)):
        atlas.paste(render_face(col, row), (col * WIDTH, row * HEIGHT))
output = Path(__file__).resolve().parents[1] / 'assets/design/poker-deck-ivory.webp'
atlas.save(output, quality=90, method=6)
