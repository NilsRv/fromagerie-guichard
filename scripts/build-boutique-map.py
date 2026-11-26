"""Render the local OpenStreetMap snapshot as a lightweight, branded SVG.

Data: assets/boutique-map.data.json. Attribution remains visible beside the map.
No remote tiles, fonts, tracking, API keys, or map runtime are required.
"""

import argparse
import html
import json
from pathlib import Path

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("--wide", action="store_true", help="Render the panoramic La maison map")
args = parser.parse_args()
suffix = "-wide" if args.wide else ""
map_width, map_height = (1600, 440) if args.wide else (1000, 380)
root = Path(__file__).resolve().parent.parent
data = json.loads((root / f"assets/boutique-map{suffix}.data.json").read_text())
west, south, east, north = data["bbox"]


def point(coordinates):
    lon, lat = coordinates
    return ((lon - west) / (east - west) * map_width, (north - lat) / (north - south) * map_height)


def path(coordinates):
    return "M" + "L".join(f"{x:.1f},{y:.1f}" for x, y in map(point, coordinates))


parts = [
    f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {map_width} {map_height}">',
    '<title>Quartier de la rue Guichard, Cachan</title>',
    f'<rect width="{map_width}" height="{map_height}" fill="#eeece2"/>',
    '<g stroke-linejoin="round" stroke-linecap="round">',
]
features = data["features"]
for feature in sorted(features, key=lambda feature: bool(feature["tags"].get("building") or feature["tags"].get("waterway"))):
    tags = feature["tags"]
    if tags.get("leisure") in ("park", "garden") or tags.get("landuse") in ("grass", "forest", "meadow", "village_green", "allotments", "orchard"):
        parts.append(f'<path d="{path(feature["coordinates"])}Z" fill="#dfe2d4"/>')
    elif tags.get("building"):
        parts.append(f'<path d="{path(feature["coordinates"])}Z" fill="#e4dfd3" stroke="#d8d1c3" stroke-width="0.7"/>')
    elif tags.get("waterway"):
        parts.append(f'<path d="{path(feature["coordinates"])}" fill="none" stroke="#cbd6ce" stroke-width="8"/>')

widths = {"secondary": 15, "tertiary": 12, "residential": 9, "unclassified": 8, "pedestrian": 9, "service": 5}
for casing in (True, False):
    for feature in features:
        road = feature["tags"].get("highway")
        if not road:
            continue
        width = widths.get(road, 3)
        color = "#dad3c5" if casing else "#faf8ef"
        parts.append(f'<path d="{path(feature["coordinates"])}" fill="none" stroke="{color}" stroke-width="{width + (2 if casing else 0)}"/>')

names = {
    "Rue Camille Desmoulins": "rue Camille Desmoulins",
    "Rue Gallieni": "rue Gallieni",
    "Avenue Louis Georgeon": "avenue Louis Georgeon",
    "Rue Guichard": "rue Guichard",
}
for name, label in names.items():
    candidates = []
    for feature in features:
        if feature["tags"].get("name") != name:
            continue
        points = [p for p in feature["coordinates"] if west < p[0] < east and south < p[1] < north]
        if len(points) > 1:
            candidates.append(points)
    if not candidates:
        continue
    coordinates = max(candidates, key=lambda pts: sum(((point(b)[0]-point(a)[0])**2+(point(b)[1]-point(a)[1])**2)**0.5 for a,b in zip(pts,pts[1:])))
    length = sum(((point(b)[0]-point(a)[0])**2+(point(b)[1]-point(a)[1])**2)**0.5 for a,b in zip(coordinates,coordinates[1:]))
    if length < len(label) * 13:
        continue  # Omit labels that would be truncated by their street segment.
    if point(coordinates[0])[0] > point(coordinates[-1])[0]:
        coordinates = coordinates[::-1]
    identifier = f'road-label-{len(parts)}'
    parts.append(f'<defs><path id="{identifier}" d="{path(coordinates)}"/></defs>')
    parts.append(f'<text fill="#8b7e6c" font-family="Arial,sans-serif" font-size="23" paint-order="stroke" stroke="#eeece2" stroke-width="5"><textPath href="#{identifier}" startOffset="50%" text-anchor="middle" dy="-5">{html.escape(label)}</textPath></text>')

parts.extend(['</g>', '</svg>'])
(root / f"assets/boutique-map{suffix}.svg").write_text("\n".join(parts))
print(f"Created assets/boutique-map{suffix}.svg")
