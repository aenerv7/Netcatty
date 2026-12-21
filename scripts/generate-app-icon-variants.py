#!/usr/bin/env python3
# /// script
# dependencies = ["pillow==13.0.0", "resvg-py==0.5.0"]
# ///
"""Run `uv run scripts/generate-app-icon-variants.py` to rebuild PiTTY artwork."""
from base64 import b64encode
from io import BytesIO
from pathlib import Path

from PIL import Image, ImageChops, ImageOps
from resvg_py import svg_to_bytes

PUBLIC = Path(__file__).resolve().parents[1] / 'public'
VARIANTS = PUBLIC / 'icons/variants'
DESKTOP = '44 44 936 936'
MACOS = '0 0 1024 1024'
FULL_BLEED = '100 100 824 824'
NAVY = '#002551'
# Match macOS Terminal's graphite face without changing the rabbit foreground.
TERMINAL_BACKGROUND = 'url(#terminal-background)'
TERMINAL_TOP = '#313131'
TERMINAL_BOTTOM = '#141414'
WHITE = '#FFFFFF'
# Background, highlight opacity, optional fur tint.
CLASSIC = {
    'original': (TERMINAL_BACKGROUND, 0.4, None),
    'bright': ('#0EA5E9', 0.55, None),
    'dark': ('#0F172A', 0.35, None),
    'colorful': ('#EA580C', 0.5, None),
    'high-contrast': ('#000000', 0.9, '#FACC15'),
}
TINTS = {
    'white-navy': NAVY, 'white-sky': '#0284C7', 'white-rose': '#E11D48',
    'white-emerald': '#059669', 'white-amber': '#D97706', 'white-violet': '#7C3AED',
}
RAINBOW = ['#EF4444', '#F97316', '#EAB308', '#22C55E', '#06B6D4', '#3B82F6', '#A855F7']


def embed(image: Image.Image) -> str:
    # Self-contained assets also work in the macOS icon converter and CSS masks.
    data = BytesIO()
    image.save(data, 'PNG')
    return 'data:image/png;base64,' + b64encode(data.getvalue()).decode('ascii')


def tile(rabbit, viewbox, background, opacity, border=WHITE):
    # Keep the original rounded frame and the removable highlight for small ICNS sizes.
    gradient = ''
    if background == TERMINAL_BACKGROUND:
        gradient = f'''<defs>
    <linearGradient id="terminal-background" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="{TERMINAL_TOP}"/>
      <stop offset="100%" stop-color="{TERMINAL_BOTTOM}"/>
    </linearGradient>
  </defs>'''
    return f'''<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="{viewbox}" width="1024" height="1024">
  {gradient}
  <rect x="100" y="100" width="824" height="824" rx="185" fill="{background}"/>
  <image x="166" y="166" width="692" height="692" xlink:href="{embed(rabbit)}"/>
  <rect x="104.0" y="104.0" width="816" height="816" rx="181" fill="none" stroke="{border}" stroke-opacity="{opacity}" stroke-width="8"/>
</svg>
'''


def tint_rabbit(rabbit, color):
    # Invert the eye and nose on colored silhouettes so they remain readable.
    if color == 'rainbow':
        strip = Image.new('RGB', (len(RAINBOW), 1))
        for index, stop in enumerate(RAINBOW):
            strip.paste(stop, (index, 0, index + 1, 1))
        side = max(rabbit.size) * 2
        field = strip.resize((side, side), Image.Resampling.BILINEAR).rotate(40)
        tint = ImageOps.fit(field, rabbit.size)
    else:
        tint = Image.new('RGB', rabbit.size, color)
    detail = 'black' if color == '#FACC15' else 'white'
    image = Image.composite(tint, Image.new('RGB', rabbit.size, detail), rabbit.convert('L'))
    image.putalpha(rabbit.getchannel('A'))
    return image


def save_variant(name, rabbit, background, opacity, border=WHITE):
    for viewbox, folder in [(DESKTOP, VARIANTS), (MACOS, VARIANTS / 'macos')]:
        svg = tile(rabbit, viewbox, background, opacity, border)
        folder.mkdir(parents=True, exist_ok=True)
        (folder / f'{name}.png').write_bytes(svg_to_bytes(svg_string=svg))
        if name == 'original':
            filename = 'icon.svg' if viewbox == DESKTOP else 'logo.svg'
            (PUBLIC / filename).write_text(svg, encoding='utf-8')


def save_silhouettes(rabbit):
    # Cut out dark details; only the alpha channel survives macOS template tinting.
    luminance = rabbit.convert('L')
    details = luminance.point(lambda v: min(255, max(0, (v - 60) * 2)))
    mask = ImageChops.multiply(rabbit.getchannel('A'), details)
    silhouette = Image.new('RGBA', rabbit.size)
    silhouette.putalpha(mask)
    for path, size, inset in [('tray-iconTemplate.svg', 22, 1), ('ai/agents/catty.svg', 32, 0)]:
        extent = size - 2 * inset
        svg = f'''<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="{size}" height="{size}" viewBox="0 0 {size} {size}">
  <image x="{inset}" y="{inset}" width="{extent}" height="{extent}" xlink:href="{embed(silhouette)}"/>
</svg>
'''
        (PUBLIC / path).write_text(svg, encoding='utf-8')
    for scale, suffix in [(1, ''), (2, '@2x')]:
        canvas = Image.new('RGBA', (22 * scale, 22 * scale))
        mark = ImageOps.contain(silhouette, (20 * scale, 20 * scale), Image.Resampling.LANCZOS)
        canvas.paste(mark, ((canvas.width - mark.width) // 2, scale))
        canvas.save(PUBLIC / f'tray-iconTemplate{suffix}.png')


def main():
    source = Image.open(PUBLIC / 'rabbit.webp').convert('RGBA')
    rabbit = source.crop(source.getbbox())
    for name, (background, opacity, tint) in CLASSIC.items():
        artwork = tint_rabbit(rabbit, tint) if tint else rabbit
        save_variant(name, artwork, background, opacity)
    for name, color in {**TINTS, 'rainbow': 'rainbow'}.items():
        save_variant(name, tint_rabbit(rabbit, color), WHITE, 0.85, '#CBD5E1')

    (PUBLIC / 'icon.png').write_bytes((VARIANTS / 'original.png').read_bytes())
    full = svg_to_bytes(svg_string=tile(rabbit, FULL_BLEED, TERMINAL_BACKGROUND, 0.4))
    (PUBLIC / 'icon-win.png').write_bytes(full)
    desktop = Image.open(BytesIO(full))
    for size, suffix in [(16, ''), (32, '@2x')]:
        tray = desktop.resize((size, size), Image.Resampling.LANCZOS)
        tray.save(PUBLIC / f'tray-icon{suffix}.png')
    save_silhouettes(rabbit)


if __name__ == '__main__':
    main()
