"""Export the static five-view sheets for the Art Studio."""
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
MASTERS = ROOT / 'assets/references/phase-9b'
STUDIO = ROOT / 'web/dev/phase-9b'
# Source cell limits and horizontal alignment points.
# Source order is front, three-quarter, left, right, back.
SHEETS = {
    'leo': ([0, 490, 890, 1265, 1650, 2172], [301, 703, 1060, 1491, 1873]),
    'grandpa_henry': ([0, 480, 880, 1260, 1625, 2103], [281, 692, 1046, 1436, 1831]),
    'oscar': ([0, 435, 873, 1283, 1700, 2172], [261, 682, 1058, 1502, 1920]),
}

for actor, (limits, centers) in SHEETS.items():
    with Image.open(MASTERS / f'{actor}.png') as source:
        source = source.convert('RGBA')
    turnaround = Image.new('RGBA', (620, 204))
    for view, ((left, right), center) in enumerate(zip(zip(limits, limits[1:]), centers)):
        panel = source.crop((left, 0, right, source.height))
        alpha = panel.getchannel('A')
        threshold = alpha.point(lambda value: 255 if value >= 80 else 0)
        x0, y0, x1, y1 = threshold.getbbox()
        clip = panel.crop((x0, y0, x1, y1))
        # Keep back and side views at the same feet-to-crown height.
        scale = 188 / clip.height
        clip = clip.resize((round(clip.width * scale), 188), Image.Resampling.LANCZOS)
        pivot = round((center - left - x0) * scale)
        turnaround.paste(clip, (62 + view * 124 - pivot, 200 - clip.height))
    turnaround.save(STUDIO / f'{actor}-views.webp', quality=90, method=6)
