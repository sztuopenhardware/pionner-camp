import json
import math
import os
import urllib.request

URL = "https://geo.datav.aliyun.com/areas_v3/bound/440300_full.json"

# District configuration matching reference palette + 09 盐田区 + 10 大鹏新区
DISTRICT_META = {
    "坪山区": {"id": "01", "color": "#5BC2BC", "label": "坪山区"},
    "龙岗区": {"id": "02", "color": "#9AD7A4", "label": "龙岗区"},
    "龙华区": {"id": "03", "color": "#9DB7E0", "label": "龙华区"},
    "罗湖区": {"id": "04", "color": "#DADCE0", "label": "罗湖区"},
    "福田区": {"id": "05", "color": "#9AD7A4", "label": "福田区"},
    "南山区": {"id": "06", "color": "#DADCE0", "label": "南山区"},
    "光明区": {"id": "07", "color": "#5BC2BC", "label": "光明区"},
    "宝安区": {"id": "08", "color": "#7EC8E8", "label": "宝安区"},
    "盐田区": {"id": "09", "color": "#7EC8E8", "label": "盐田区"},
    "大鹏新区": {"id": "10", "color": "#9DB7E0", "label": "大鹏新区"},
}

COS_LAT = math.cos(math.radians(22.63))  # ~0.92301


def polygon_area(ring):
    area = 0.0
    n = len(ring)
    for i in range(n):
        x1, y1 = ring[i]
        x2, y2 = ring[(i + 1) % n]
        area += x1 * y2 - x2 * y1
    return abs(area) * 0.5


def point_in_ring(x, y, ring):
    inside = False
    n = len(ring)
    j = n - 1
    for i in range(n):
        xi, yi = ring[i]
        xj, yj = ring[j]
        if ((yi > y) != (yj > y)) and (x < (xj - xi) * (y - yi) / (yj - yi + 1e-18) + xi):
            inside = not inside
        j = i
    return inside


def point_to_segment_dist(px, py, ax, ay, bx, by):
    dx = bx - ax
    dy = by - ay
    if dx == 0 and dy == 0:
        return math.hypot(px - ax, py - ay)
    t = ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy)
    t = max(0.0, min(1.0, t))
    return math.hypot(px - (ax + t * dx), py - (ay + t * dy))


def point_to_polygon_dist(x, y, poly_rings):
    inside = point_in_ring(x, y, poly_rings[0])
    if inside:
        for hole in poly_rings[1:]:
            if point_in_ring(x, y, hole):
                inside = False
                break
    min_d = float("inf")
    for ring in poly_rings:
        n = len(ring)
        for i in range(n):
            ax, ay = ring[i]
            bx, by = ring[(i + 1) % n]
            d = point_to_segment_dist(x, y, ax, ay, bx, by)
            if d < min_d:
                min_d = d
    return min_d if inside else -min_d


def polylabel(poly_rings, precision=1.0):
    outer = poly_rings[0]
    xs = [p[0] for p in outer]
    ys = [p[1] for p in outer]
    min_x, max_x = min(xs), max(xs)
    min_y, max_y = min(ys), max(ys)
    width = max_x - min_x
    height = max_y - min_y
    cell_size = min(width, height)
    if cell_size == 0:
        return [min_x, min_y]

    # Simple multi-resolution grid search (pole of inaccessibility)
    h = cell_size / 2.0
    best_x = (min_x + max_x) / 2.0
    best_y = (min_y + max_y) / 2.0
    best_d = point_to_polygon_dist(best_x, best_y, poly_rings)

    # Initial coarse grid
    step = max(cell_size / 14.0, precision)
    candidates = []
    x = min_x + step / 2.0
    while x < max_x:
        y = min_y + step / 2.0
        while y < max_y:
            d = point_to_polygon_dist(x, y, poly_rings)
            if d > best_d:
                best_d, best_x, best_y = d, x, y
            if d > 0:
                candidates.append((d, x, y))
            y += step
        x += step

    # Refine locally around top candidates
    candidates.sort(reverse=True)
    for _, cx, cy in candidates[:6]:
        cur_step = step
        lx, ly, ld = cx, cy, point_to_polygon_dist(cx, cy, poly_rings)
        while cur_step > precision:
            cur_step *= 0.5
            improved = True
            while improved:
                improved = False
                for dx in (-cur_step, 0.0, cur_step):
                    for dy in (-cur_step, 0.0, cur_step):
                        if dx == 0 and dy == 0:
                            continue
                        nx, ny = lx + dx, ly + dy
                        nd = point_to_polygon_dist(nx, ny, poly_rings)
                        if nd > ld:
                            lx, ly, ld = nx, ny, nd
                            improved = True
        if ld > best_d:
            best_d, best_x, best_y = ld, lx, ly

    return [round(best_x, 1), round(best_y, 1)]


def main():
    req = urllib.request.Request(URL, headers={"User-Agent": "Mozilla/5.0"})
    with urllib.request.urlopen(req, timeout=15) as resp:
        raw = json.loads(resp.read().decode("utf-8"))

    # Build 10 districts by splitting 440307 (龙岗区) into 龙岗区 and 大鹏新区
    raw_districts = {}
    for feat in raw["features"]:
        name = feat["properties"]["name"]
        geom = feat["geometry"]
        polys = geom["coordinates"] if geom["type"] == "MultiPolygon" else [geom["coordinates"]]
        if name == "龙岗区":
            # poly 0 is 龙岗区, poly 1 is 大鹏新区
            lg_polys = []
            dp_polys = []
            for poly in polys:
                xs = [pt[0] for pt in poly[0]]
                if min(xs) < 114.30:
                    lg_polys.append(poly)
                else:
                    dp_polys.append(poly)
            raw_districts["龙岗区"] = lg_polys
            raw_districts["大鹏新区"] = dp_polys
        else:
            raw_districts[name] = polys

    # Filter out tiny speckle polygons (< 0.003 deg)
    filtered_districts = {}
    for name, polys in raw_districts.items():
        kept = []
        for poly in polys:
            xs = [pt[0] for pt in poly[0]]
            ys = [pt[1] for pt in poly[0]]
            if max(max(xs) - min(xs), max(ys) - min(ys)) >= 0.003:
                kept.append(poly)
        filtered_districts[name] = kept

    # Compute overall geographic bounding box in cosine-corrected coordinates
    all_x = []
    all_y = []
    for polys in filtered_districts.values():
        for poly in polys:
            for ring in poly:
                for lon, lat in ring:
                    all_x.append(lon * COS_LAT)
                    all_y.append(lat)

    min_gx, max_gx = min(all_x), max(all_x)
    min_gy, max_gy = min(all_y), max(all_y)
    geo_w = max_gx - min_gx
    geo_h = max_gy - min_gy

    # Fit inside x: [265, 1655] (width=1390), y: [175, 975] (height=800)
    box_x0, box_y0 = 265.0, 175.0
    box_w, box_h = 1390.0, 800.0
    scale = min(box_w / geo_w, box_h / geo_h)
    used_w = geo_w * scale
    used_h = geo_h * scale
    offset_x = box_x0 + (box_w - used_w) * 0.5
    offset_y = box_y0 + (box_h - used_h) * 0.5

    def project(lon, lat):
        gx = lon * COS_LAT
        gy = lat
        sx = offset_x + (gx - min_gx) * scale
        sy = offset_y + (max_gy - gy) * scale
        return [round(sx, 1), round(sy, 1)]

    districts_out = []
    for name, meta in sorted(DISTRICT_META.items(), key=lambda kv: kv[1]["id"]):
        polys = filtered_districts[name]
        proj_polys = []
        path_parts = []
        largest_poly = None
        largest_area = -1.0

        for poly in polys:
            proj_rings = []
            for ring in poly:
                pr = [project(lon, lat) for lon, lat in ring]
                proj_rings.append(pr)
                pts_str = " ".join(
                    ("M" if idx == 0 else "L") + f"{p[0]},{p[1]}"
                    for idx, p in enumerate(pr)
                ) + " Z"
                path_parts.append(pts_str)
            proj_polys.append(proj_rings)
            a = polygon_area(proj_rings[0])
            if a > largest_area:
                largest_area = a
                largest_poly = proj_rings

        pin = polylabel(largest_poly, precision=0.5)
        districts_out.append({
            "id": meta["id"],
            "name": meta["label"],
            "color": meta["color"],
            "path": " ".join(path_parts),
            "defaultPin": pin,
        })
        print(f"{meta['id']} {meta['label']}: polys={len(polys)}, pin={pin}")

    os.makedirs("scripts", exist_ok=True)
    out_path = os.path.join("scripts", "shenzhen_10districts.json")
    with open(out_path, "w", encoding="utf-8") as f:
        json.dump(
            {
                "viewBox": [0, 0, 1920, 1200],
                "mapBounds": {
                    "x": round(offset_x, 1),
                    "y": round(offset_y, 1),
                    "width": round(used_w, 1),
                    "height": round(used_h, 1),
                },
                "districts": districts_out,
            },
            f,
            ensure_ascii=False,
            indent=2,
        )
    print("Saved:", out_path)


if __name__ == "__main__":
    main()
