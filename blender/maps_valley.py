# GROENDAL: een grote, realistische map (400 x 400 m) met heuvels, een dorp, kerk, supermarkt,
# tankstation, boerderij, meer en bossen. Wordt ingeladen door build_assets.py.
# Bomen worden niet in Blender gemaakt maar als lijst geexporteerd; het spel tekent ze met instancing.

VH = 200           # halve breedte van de map
VSTEP = 2.0        # afstand tussen hoogtepunten van het terrein
VN = int(VH * 2 / VSTEP) + 1

def _hash(ix, iy, seed=0):
    n = (ix * 374761393 + iy * 668265263 + seed * 144269) & 0xffffffff
    n = ((n ^ (n >> 13)) * 1274126177) & 0xffffffff
    return ((n ^ (n >> 16)) & 0xffff) / 65535.0

def _vnoise(x, y, seed=0):
    ix, iy = math.floor(x), math.floor(y)
    fx, fy = x - ix, y - iy
    fx, fy = fx * fx * (3 - 2 * fx), fy * fy * (3 - 2 * fy)
    a, b = _hash(ix, iy, seed), _hash(ix + 1, iy, seed)
    c, d = _hash(ix, iy + 1, seed), _hash(ix + 1, iy + 1, seed)
    return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy

def _fbm(x, y, seed=0):
    v, amp, f, tot = 0.0, 1.0, 1 / 70.0, 0.0
    for _ in range(4):
        v += _vnoise(x * f, y * f, seed) * amp
        tot += amp; amp *= 0.5; f *= 2.03
    return v / tot

def _ss(a, b, x):
    t = max(0.0, min(1.0, (x - a) / (b - a)))
    return t * t * (3 - 2 * t)

# vlakke gebieden: (cx, cy, halve breedte x, halve breedte y, overgang)
FLAT_RECTS = [(0, 0, 72, 72, 30), (115, -95, 45, 38, 25), (-100, 18, 18, 14, 18), (-95, -105, 34, 34, 18)]
# wegen (assen-parallel): (x0, y0, x1, y1)
ROADS = [(-195, 0, 195, 0), (0, -195, 0, 195), (0, -95, 115, -95),
         (-50, -40, 50, -40), (-50, 40, 50, 40), (-50, -40, -50, 40), (50, -40, 50, 40), (-95, 0, -95, -72)]
LAKE = (-95, -105)

def _seg_dist(x, y, s):
    x0, y0, x1, y1 = s
    px = min(max(x, min(x0, x1)), max(x0, x1)); py = min(max(y, min(y0, y1)), max(y0, y1))
    return math.hypot(x - px, y - py)

def vheight(x, y):
    base = _fbm(x + 500, y + 500) * 18.0 + _fbm(x, y, 7) * 4.0
    edge = _ss(140, 196, max(abs(x), abs(y))) * 26.0
    h = base + edge
    flat = 0.0
    for (cx, cy, hx, hy, bl) in FLAT_RECTS:
        dx, dy = max(0.0, abs(x - cx) - hx), max(0.0, abs(y - cy) - hy)
        flat = max(flat, 1 - _ss(0, bl, math.hypot(dx, dy)))
    for r in ROADS:
        flat = max(flat, 1 - _ss(5, 22, _seg_dist(x, y, r)))
    h *= (1 - flat)
    d = math.hypot(x - LAKE[0], y - LAKE[1])
    h -= 3.2 * (1 - _ss(16, 30, d))
    return h

def build_map_valley():
    reset(); MATS.clear()
    grass = mat("Grass", (0.2, 0.32, 0.1), rough=0.95)
    asphalt = mat("Asphalt", (0.07, 0.07, 0.075), rough=0.75)
    pave = mat("Concrete", (0.5, 0.49, 0.46), rough=0.85)
    brick = mat("Brick", (0.42, 0.16, 0.1), rough=0.9)
    brick2 = mat("BrickDark", (0.25, 0.12, 0.09), rough=0.9)
    plaster = mat("Plaster", (0.78, 0.75, 0.68), rough=0.9)
    tile = mat("RoofTile", (0.32, 0.1, 0.06), rough=0.7)
    slate = mat("RoofSlate", (0.12, 0.13, 0.15), rough=0.6)
    wood = mat("Wood", (0.35, 0.22, 0.12), rough=0.75)
    floor = mat("Floor", (0.3, 0.2, 0.12), rough=0.6)
    white = mat("Trim", (0.85, 0.85, 0.82), rough=0.5)
    glass = mat("Glass", (0.05, 0.08, 0.1), metal=0.3, rough=0.05)
    metal = mat("MetalPanel", (0.45, 0.47, 0.5), metal=0.85, rough=0.35)
    red = mat("BarnRed", (0.4, 0.06, 0.04), rough=0.8)
    hedge = mat("Hedge", (0.08, 0.2, 0.05), rough=1.0)
    water = mat("Water", (0.05, 0.16, 0.2), metal=0.1, rough=0.02)
    rock = mat("Rock", (0.4, 0.39, 0.37), rough=0.95)
    hay = mat("Hay", (0.75, 0.6, 0.25), rough=1.0)
    line = mat("RoadLine", (0.9, 0.9, 0.85), rough=0.6)
    light = mat("LightPanel", (1, 0.9, 0.7), emit=(1, 0.85, 0.6), strength=6)
    cars = [mat("CarRed", (0.5, 0.03, 0.03), metal=0.7, rough=0.25), mat("CarWhite", (0.8, 0.8, 0.82), metal=0.6, rough=0.25),
            mat("CarBlue", (0.03, 0.1, 0.4), metal=0.7, rough=0.25), mat("CarBlack", (0.02, 0.02, 0.025), metal=0.7, rough=0.25),
            mat("CarSilver", (0.5, 0.52, 0.55), metal=0.8, rough=0.3)]
    sign = mat("NeonOrange", (1, 0.4, 0.05), emit=(1, 0.35, 0.05), strength=4)
    glassg = mat("ShopGlass", (0.15, 0.25, 0.3), metal=0.2, rough=0.05)

    root, B, D = map_builder()
    rng = random.Random(42)

    # ---------------------------------------------------------- terrein
    me_ = bpy.data.meshes.new("terrain")
    bm = bmesh.new()
    H = [[0.0] * VN for _ in range(VN)]
    verts = []
    for j in range(VN):
        row = []
        for i in range(VN):
            x, y = -VH + i * VSTEP, -VH + j * VSTEP
            h = vheight(x, y)
            H[j][i] = h
            row.append(bm.verts.new((x, y, h)))
        verts.append(row)
    for j in range(VN - 1):
        for i in range(VN - 1):
            bm.faces.new((verts[j][i], verts[j][i + 1], verts[j + 1][i + 1], verts[j + 1][i]))
    bm.to_mesh(me_); bm.free()
    for p in me_.polygons: p.use_smooth = True
    me_.materials.append(grass)
    terr = bpy.data.objects.new("terrain", me_)
    link(terr, root)
    # onzichtbare muur rond de map
    for sx, sy, w, d in ((0, VH + 1, 2 * VH + 4, 2), (0, -VH - 1, 2 * VH + 4, 2), (VH + 1, 0, 2, 2 * VH + 4), (-VH - 1, 0, 2, 2 * VH + 4)):
        B((sx, sy, 30), (w, d, 100), rock)
    def gh(x, y): return vheight(x, y)

    # ---------------------------------------------------------- wegen
    road_parts, line_parts, walk_parts = [], [], []
    for (x0, y0, x1, y1) in ROADS:
        horiz = y0 == y1
        L = abs(x1 - x0) if horiz else abs(y1 - y0)
        cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
        road_parts.append(((cx, cy, 0.02), (L + 7, 7, 0.04) if horiz else (7, L + 7, 0.04), asphalt))
        n = int(L // 6)
        for k in range(n):
            t = -L / 2 + 3 + k * 6
            if horiz: line_parts.append(((cx + t, cy, 0.045), (3, 0.18, 0.01), line))
            else: line_parts.append(((cx, cy + t, 0.045), (0.18, 3, 0.01), line))
        if max(abs(cx), abs(cy)) < 60 or (abs(cx) < 1 and L < 120) or (abs(cy) < 1 and L < 120):
            pass
    # stoepen in het dorp
    for (x0, y0, x1, y1) in ROADS[3:7] + [(-70, 0, 70, 0), (0, -70, 0, 70)]:
        horiz = y0 == y1
        L = abs(x1 - x0) if horiz else abs(y1 - y0)
        cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
        for s in (-1, 1):
            if horiz: walk_parts.append(((cx, cy + s * 4.6, 0.06), (L + 9, 2.2, 0.12), pave))
            else: walk_parts.append(((cx + s * 4.6, cy, 0.06), (2.2, L + 9, 0.12), pave))
    D("roads", road_parts); D("lines", line_parts); D("walks", walk_parts)

    # ---------------------------------------------------------- huizen
    def L2W(rot, cx, cy, lx, ly):
        return [(cx + lx, cy + ly), (cx - ly, cy + lx), (cx - lx, cy - ly), (cx + ly, cy - lx)][rot]
    def LS(rot, sx, sy):
        return (sx, sy) if rot % 2 == 0 else (sy, sx)

    def building(cx, cy, rot, gz=0.0):
        """Geeft functies terug om boxen in lokale coordinaten (voorkant = -y) te plaatsen."""
        def box(c, s, m, prefix="col", rx=0, axis='X'):
            wx, wy = L2W(rot, cx, cy, c[0], c[1])
            sx, sy = LS(rot, s[0], s[1])
            if rx:
                ax = axis if rot % 2 == 0 else ('Y' if axis == 'X' else 'X')
                ang = rx if rot in (0, 1) else -rx
                if axis == 'Y' and rot in (1, 3): ang = -ang
                n_ = f"{prefix}_{rng.randrange(10**9)}"
                boxes_mesh(n_, [((wx, wy, c[2] + gz), (s[0], s[1], s[2]) if rot % 2 == 0 else (s[1], s[0], s[2]), m, ang, ax)], parent=root)
                return
            if prefix == "col": B((wx, wy, c[2] + gz), (sx, sy, s[2]), m)
            else: B((wx, wy, c[2] + gz), (sx, sy, s[2]), m, prefix=prefix)
        return box

    def wall(box, a0, a1, fixed, along_x, height, openings, thick, m, glass_m=None):
        """Muur van a0 naar a1 met gaten. openings: [(midden, breedte, [(onder, boven), ...])]"""
        cur = a0
        for (c, w, holes) in sorted(openings):
            l, r = c - w / 2, c + w / 2
            if l > cur:
                put(box, cur, l, fixed, along_x, 0, height, thick, m)
            z = 0
            for (b, t) in sorted(holes):
                if b > z: put(box, l, r, fixed, along_x, z, b, thick, m)
                if glass_m and b > 0.3:
                    put(box, l, r, fixed, along_x, b, t, 0.04, glass_m, prefix="deco")
                z = t
            if z < height: put(box, l, r, fixed, along_x, z, height, thick, m)
            cur = r
        if cur < a1: put(box, cur, a1, fixed, along_x, 0, height, thick, m)
    def put(box, s, e, fixed, along_x, z0, z1, thick, m, prefix="col"):
        if e - s < 0.01 or z1 - z0 < 0.01: return
        if along_x: box(((s + e) / 2, fixed, (z0 + z1) / 2), (e - s, thick, z1 - z0), m, prefix)
        else: box((fixed, (s + e) / 2, (z0 + z1) / 2), (thick, e - s, z1 - z0), m, prefix)

    def house(cx, cy, rot, w=9.0, d=8.0, floors=2, wall_m=None, roof_m=None):
        wall_m = wall_m or rng.choice([brick, brick, brick2, plaster])
        roof_m = roof_m or rng.choice([tile, tile, slate])
        box = building(cx, cy, rot)
        T, FH = 0.25, 3.0
        Ht = floors * FH
        box((0, 0, 0.075), (w, d, 0.15), floor)
        win = lambda f: (f * FH + 1.0, f * FH + 2.2)
        fl = range(floors)
        # voorkant: deur + ramen
        wall(box, -w / 2, w / 2, -d / 2 + T / 2, True, Ht,
             [(0, 1.3, [(0, 2.3)] + [win(f) for f in fl if f > 0]), (-w / 4 - 0.4, 1.4, [win(f) for f in fl]), (w / 4 + 0.4, 1.4, [win(f) for f in fl])], T, wall_m, glass)
        wall(box, -w / 2, w / 2, d / 2 - T / 2, True, Ht,
             [(-w / 4, 1.4, [win(f) for f in fl]), (w / 4, 1.2, [(0, 2.2)])], T, wall_m, glass)
        for sx in (-1, 1):
            wall(box, -d / 2 + T, d / 2 - T, sx * (w / 2 - T / 2), False, Ht, [(-0.5, 1.3, [win(f) for f in fl])], T, wall_m, glass)
        if floors == 2:
            hx = w / 2 - T - 1.5
            box(((-w / 2 + hx) / 2, 0, 3.0), (hx + w / 2, d, 0.2), floor)
            box(((hx + w / 2) / 2, (-d / 2 - 1) / 2, 3.0), (w / 2 - hx, d / 2 - 1, 0.2), floor)
            top = d / 2 - T
            for k in range(6):
                z = 0.5 * (k + 1)
                box((hx + 0.75, top - (6 - k) * 0.6 + 0.3, z / 2), (1.4, 0.6, z), wood)
            box((hx - 0.05, 1.5, 3.55), (0.1, 3.0, 0.9), wood)  # leuning
        box((0, 0, Ht + 0.1), (w, d, 0.2), floor)  # plafond
        # dak (45 graden) met trapgevels
        for s in (-1, 1):
            box((0, s * d / 4, Ht + d / 4 + 0.1), (w + 0.7, d / 2 * 1.414 + 0.55, 0.16), roof_m, prefix="deco", rx=-s * 45, axis='X')
        n = 8
        for k in range(n):
            lh = (d / 2) / n
            wd = d * (1 - (k + 0.5) / n)
            for sx in (-1, 1):
                box((sx * (w / 2 - T / 2), 0, Ht + k * lh + lh / 2), (T, wd, lh), wall_m, prefix="deco")
        box((w / 4, d / 5, Ht + d / 2 * 0.75), (0.7, 0.7, d / 2), brick2, prefix="deco")  # schoorsteen
        box((0, -d / 2 - 0.9, 2.6), (2.2, 1.5, 0.12), white, prefix="deco")  # afdakje
        # tuin: heg met opening
        for sx in (-1, 1):
            box((sx * (w / 4 + 1.2), -d / 2 - 3.2, 0.5), (w / 2 - 1.2, 0.6, 1.0), hedge)
        return (cx, cy)

    houses = []
    def lot(x, y, rot, **kw):
        houses.append(house(x, y, rot, **kw))

    # langs de hoofdweg (y=0)
    for x in (-60, -44, -28, 28, 44, 60):
        lot(x, -12, 0, floors=rng.choice([1, 2, 2]))
        lot(x, 12, 2, floors=rng.choice([1, 2, 2]))
    # binnen de ring
    for x in (-36, -20, 20, 36):
        lot(x, -29, 2, floors=2)
        lot(x, 29, 0, floors=2)
    # buiten de ring (y = +-40), behalve waar kerk/supermarkt staan
    for x in (-38, -24, 14, 26, 40):
        if not (8 < x < 44): lot(x, 52, 2, floors=rng.choice([1, 2]))
        if not (-44 < x < -8): lot(x, -52, 0, floors=rng.choice([1, 2]))
    # aan de ring x = +-50
    for y in (-26, -12, 14, 28):
        lot(62, y, 3, floors=2, w=8.5)
        lot(-62, y, 1, floors=2, w=8.5)

    # ---------------------------------------------------------- kerk (zuid)
    box = building(-26, -64, 0)
    T = 0.35
    CW, CD, CH = 12.0, 22.0, 8.0
    box((0, 0, 0.075), (CW, CD, 0.15), pave)
    tall = lambda: [(2.0, 6.5)]
    wall(box, -CW / 2, CW / 2, -CD / 2 + T / 2, True, CH, [(0, 2.2, [(0, 3.4)])], T, brick2, glass)
    wall(box, -CW / 2, CW / 2, CD / 2 - T / 2, True, CH, [(0, 2.0, tall())], T, brick2, glass)
    for sx in (-1, 1):
        wall(box, -CD / 2 + T, CD / 2 - T, sx * (CW / 2 - T / 2), False, CH, [(y, 1.4, tall()) for y in (-6, -1, 4)], T, brick2, glass)
    for s in (-1, 1):
        box((s * CW / 4, 0, CH + CW / 4), (CW / 2 * 1.414 + 0.6, CD + 0.8, 0.2), slate, prefix="deco", rx=s * 45, axis='Y')
    # toren voor de ingang
    TW = 4.4
    for (lx, ly, sx, sy) in ((-TW / 2 + 0.2, -CD / 2 - TW / 2, 0.4, TW), (TW / 2 - 0.2, -CD / 2 - TW / 2, 0.4, TW)):
        box((lx, ly, 11), (sx, sy, 22), brick2)
    box((0, -CD / 2 - TW + 0.2, 11), (TW, 0.4, 22), brick2)
    for k in range(10):
        s_ = TW * (1 - k / 10)
        box((0, -CD / 2 - TW / 2, 22 + k * 0.9 + 0.45), (s_, s_, 0.9), slate, prefix="deco")
    box((0, -CD / 2 - TW / 2, 32.0), (0.15, 0.15, 2.2), metal, prefix="deco")
    box((0, -CD / 2 - TW / 2, 32.4), (1.0, 0.15, 0.15), metal, prefix="deco")
    for k in range(6):  # kerkbanken
        for sx in (-1, 1):
            box((sx * 2.8, -6 + k * 2.4, 0.5), (3.6, 0.5, 0.7), wood)

    # ---------------------------------------------------------- supermarkt (noord)
    box = building(26, 62, 2)
    SW, SD, SH = 26.0, 16.0, 5.5
    box((0, 0, 0.075), (SW, SD, 0.15), pave)
    wall(box, -SW / 2, SW / 2, -SD / 2 + T / 2, True, SH, [(0, 3.0, [(0, 3.0)]), (-7.5, 9, [(0.6, 4.2)]), (7.5, 9, [(0.6, 4.2)])], T, plaster, glassg)
    wall(box, -SW / 2, SW / 2, SD / 2 - T / 2, True, SH, [(8, 3.0, [(0, 3.2)])], T, plaster)
    for sx in (-1, 1):
        wall(box, -SD / 2 + T, SD / 2 - T, sx * (SW / 2 - T / 2), False, SH, [], T, plaster)
    box((0, 0, SH + 0.15), (SW + 0.6, SD + 0.6, 0.3), metal)
    box((0, -SD / 2 - 0.05, SH - 0.5), (10, 0.1, 0.8), sign, prefix="deco")
    for k in range(4):  # schappen
        box((-8 + k * 5.3, 1.5, 0.9), (1.2, 9, 1.8), metal)
    box((-9, -5.5, 0.55), (4, 1, 1.1), wood)  # kassa
    box((-3, -5.5, 0.55), (4, 1, 1.1), wood)
    # parkeerplaats
    box((0, -SD / 2 - 9, 0.03), (SW, 14, 0.05), asphalt, prefix="deco")
    for k in range(8):
        box((-SW / 2 + 2 + k * 3.2, -SD / 2 - 9, 0.06), (0.15, 5, 0.01), line, prefix="deco")

    # ---------------------------------------------------------- auto's
    def car(x, y, along_x, m):
        Lc, Wc = 4.3, 1.9
        sx, sy = (Lc, Wc) if along_x else (Wc, Lc)
        z = gh(x, y)
        B((x, y, z + 0.55), (sx, sy, 0.8), m, bevel=0.08)
        B((x, y, z + 1.22), (sx * 0.55, sy * 0.92) + (0.6,) if along_x else (sx * 0.92, sy * 0.55, 0.6), glass, bevel=0.08)
        wx_, wy_ = (Lc * 0.32, Wc / 2) if along_x else (Wc / 2, Lc * 0.32)
        D("wheels", [((x + a * wx_, y + b * wy_, z + 0.33), (0.66, 0.25, 0.66) if along_x else (0.25, 0.66, 0.66), cars[3]) for a in (-1, 1) for b in (-1, 1)])
    for (x, y, ax) in ((18, 54.5, True), (32, 52, True), (8, 52, True), (-30, 7, True), (40, -7, True), (-4.5, 30, False),
                       (4.5, -60, False), (-55, -36, False), (55, 36, False), (-6, 140, False), (6, -150, False), (140, 4, True)):
        car(x, y, ax, cars[rng.randrange(len(cars))])

    # ---------------------------------------------------------- tankstation (west, aan de hoofdweg)
    gx, gy = -100, 16
    B((gx, gy, 0.05), (26, 18, 0.1), pave)
    for (px, py) in ((-5, -3), (5, -3), (-5, 3), (5, 3)):
        B((gx + px, gy + py, 2.6), (0.5, 0.5, 5.2), white)
    B((gx, gy, 5.4), (14, 9, 0.5), white)
    D("gasstripe", [((gx, gy - 4.55, 5.4), (14.05, 0.05, 0.3), sign), ((gx, gy + 4.55, 5.4), (14.05, 0.05, 0.3), sign)])
    B((gx, gy, 5.1), (6, 0.6, 0.06), light, prefix="lamp")
    for px in (-3, 3):
        B((gx + px, gy, 0.85), (0.9, 1.6, 1.7), cars[0])
    box = building(gx - 2, gy + 7.5, 0)
    wall(box, -4, 4, -3 + T / 2, True, 3.4, [(0, 1.4, [(0, 2.3)]), (-2.5, 2, [(0.9, 2.4)])], T, plaster, glassg)
    wall(box, -4, 4, 3 - T / 2, True, 3.4, [], T, plaster)
    for sx in (-1, 1): wall(box, -3 + T, 3 - T, sx * (4 - T / 2), False, 3.4, [], T, plaster)
    box((0, 0, 3.5), (8.4, 6.4, 0.25), metal)
    box((0, -3.05, 3.0), (5, 0.08, 0.5), sign, prefix="deco")
    B((gx + 11, gy - 6, 4), (0.4, 0.4, 8), metal)
    B((gx + 11, gy - 6, 8.6), (2.6, 0.3, 1.6), sign, prefix="deco")

    # ---------------------------------------------------------- boerderij (zuidoost)
    fx, fy = 118, -100
    box = building(fx, fy, 0)
    BW, BD, BH = 14.0, 22.0, 6.0
    box((0, 0, 0.075), (BW, BD, 0.15), wood)
    wall(box, -BW / 2, BW / 2, -BD / 2 + T / 2, True, BH, [(0, 5.0, [(0, 4.6)])], T, red)
    wall(box, -BW / 2, BW / 2, BD / 2 - T / 2, True, BH, [(0, 4.0, [(0, 4.0)])], T, red)
    for sx in (-1, 1):
        wall(box, -BD / 2 + T, BD / 2 - T, sx * (BW / 2 - T / 2), False, BH, [(-5, 1.5, [(2.5, 3.6)]), (5, 1.5, [(2.5, 3.6)])], T, red)
    for s in (-1, 1):
        box((s * BW / 4, 0, BH + BW / 4 + 0.1), (BW / 2 * 1.414 + 0.6, BD + 0.8, 0.18), slate, prefix="deco", rx=s * 45, axis='Y')
    for k in range(8):
        lh = (BW / 2) / 8
        wd = BW * (1 - (k + 0.5) / 8)
        for sy in (-1, 1):
            box((0, sy * (BD / 2 - T / 2), BH + k * lh + lh / 2), (wd, T, lh), red, prefix="deco")
    # hooizolder
    box((0, 6, 3.2), (BW - 0.6, 9, 0.2), wood)
    for k in range(7):
        z = 0.45 * (k + 1)
        box((-BW / 2 + 1.2, 1.5 - (7 - k) * 0.55 + 0.27, z / 2), (1.6, 0.55, z), wood)
    for (lx, ly) in ((3, 7), (-3, 8), (4, -3)):
        box((lx, ly, 3.3 + 0.7 if ly > 1 else 0.7), (1.4, 1.4, 1.4), hay)
    # silo
    cyl("col_silo", 2.6, 14, (fx + 12, fy + 6, 7), metal, axis='Z', verts=24, parent=root)
    boxes_mesh("deco_silotop", [((fx + 12, fy + 6, 14.3), (5.4, 5.4, 0.6), metal)], parent=root)
    # hekken rond de weilanden en hooibalen
    fence = []
    for (x0, y0, x1, y1) in ((90, -70, 160, -70), (160, -70, 160, -132), (90, -132, 160, -132), (90, -132, 90, -112)):
        horiz = y0 == y1
        Lf = abs(x1 - x0) if horiz else abs(y1 - y0)
        cxf, cyf = (x0 + x1) / 2, (y0 + y1) / 2
        B((cxf, cyf, 0.55), (Lf, 0.12, 1.1) if horiz else (0.12, Lf, 1.1), wood)
        for k in range(int(Lf // 3) + 1):
            t = -Lf / 2 + k * 3
            fence.append(((cxf + t, cyf, 0.6) if horiz else (cxf, cyf + t, 0.6), (0.18, 0.18, 1.2), wood))
    D("fenceposts", fence)
    for k in range(10):
        x, y = 138 + rng.uniform(-14, 14), -112 + rng.uniform(-12, 12)
        B((x, y, 0.65), (1.3, 1.3, 1.3), hay)
    # tractor
    B((fx - 12, fy - 16, 1.2), (3.6, 1.8, 1.4), cars[0])
    B((fx - 11, fy - 16, 2.4), (1.6, 1.6, 1.4), glass)
    D("tractorwheels", [((fx - 12 + a, fy - 16 + b * 1.05, 0.8 if a > 0 else 0.55), (1.6 if a > 0 else 1.1, 0.4, 1.6 if a > 0 else 1.1), cars[3]) for a in (-1.2, 1.0) for b in (-1, 1)])

    # ---------------------------------------------------------- meer met steiger
    boxes_mesh("deco_water", [((LAKE[0], LAKE[1], -1.0), (64, 64, 0.04), water)], parent=root)
    B((LAKE[0] + 22, LAKE[1], -0.2), (14, 2.4, 0.3), wood)
    D("pierposts", [((LAKE[0] + 16 + k * 3, LAKE[1] + s * 1.1, -1.2), (0.25, 0.25, 2.2), wood) for k in range(5) for s in (-1, 1)])
    B((LAKE[0] + 30, LAKE[1] + 3, 0.8), (2.2, 1.0, 1.6), wood)  # hokje
    # boothuis
    B((LAKE[0] + 32, LAKE[1] - 6, 1.6), (4, 4, 3.2), wood)

    # ---------------------------------------------------------- zendmast op de heuvel
    mx, my = 135, 120
    mz = gh(mx, my)
    B((mx, my, mz + 1), (4, 4, 2.2), pave)
    parts = []
    for k in range(14):
        z = mz + 2.2 + k * 2.6
        s_ = 2.2 - k * 0.12
        for (a, b) in ((-1, -1), (1, -1), (-1, 1), (1, 1)):
            parts.append(((mx + a * s_ / 2, my + b * s_ / 2, z + 1.3), (0.15, 0.15, 2.7), metal))
        parts.append(((mx, my - s_ / 2, z + 0.1), (s_, 0.1, 0.1), metal))
        parts.append(((mx, my + s_ / 2, z + 0.1), (s_, 0.1, 0.1), metal))
    D("mast", parts)
    D("mastlight", [((mx, my, mz + 39), (0.5, 0.5, 0.5), sign)])

    # ---------------------------------------------------------- lantaarnpalen in het dorp
    for (x, y) in [(x, 5.5) for x in range(-66, 67, 22)] + [(5.5, y) for y in range(-66, 67, 22)] + [(x, 45.5) for x in (-40, -10, 20, 45)] + [(x, -45.5) for x in (-40, -10, 20, 45)]:
        if abs(x) < 7 and abs(y) < 7: continue
        B((x, y, 2.8), (0.2, 0.2, 5.6), slate)
        B((x - (0.6 if abs(y) == 5.5 else 0), y - (0.6 if abs(x) == 5.5 else 0), 5.6), (1.2 if abs(y) == 5.5 else 0.3, 0.3 if abs(y) == 5.5 else 1.2, 0.15), light, prefix="lamp")
    # bushokje en bankjes
    B((14, -6.5, 1.3), (3.5, 0.1, 2.6), glassg)
    B((14, -7.4, 2.65), (3.8, 2.0, 0.1), metal)
    for (x, y) in ((-14, -7), (-14, 7), (30, -45.5 + 1.3)):
        B((x, y, 0.25), (1.8, 0.6, 0.5), wood)

    # ---------------------------------------------------------- rotsen
    rock_parts = []
    for k in range(70):
        x, y = rng.uniform(-190, 190), rng.uniform(-190, 190)
        if max(abs(x), abs(y)) < 80 or any(_seg_dist(x, y, r) < 10 for r in ROADS): continue
        s_ = rng.uniform(1.0, 3.2)
        z = gh(x, y)
        B((x, y, z + s_ * 0.35), (s_, s_ * rng.uniform(0.7, 1.2), s_ * 0.9), rock, bevel=0.2)

    # ---------------------------------------------------------- bomen (alleen posities)
    trees = []
    def free_spot(x, y, r):
        if any(_seg_dist(x, y, rd) < 6 + r for rd in ROADS): return False
        if math.hypot(x - LAKE[0], y - LAKE[1]) < 34: return False
        for (cx, cy, hx, hy, bl) in FLAT_RECTS[1:3]:
            if abs(x - cx) < hx + 4 and abs(y - cy) < hy + 4: return False
        if abs(x) < 75 and abs(y) < 75: return False
        if math.hypot(x - mx, y - my) < 6: return False
        return True
    tries = 0
    while len(trees) < 1500 and tries < 20000:
        tries += 1
        x, y = rng.uniform(-196, 196), rng.uniform(-196, 196)
        dens = _fbm(x + 90, y - 40, 3)
        if dens < 0.47 and rng.random() > 0.05: continue
        if not free_spot(x, y, 1): continue
        sc = rng.uniform(0.8, 1.35)
        kind = 1 if (_fbm(x, y, 11) > 0.52) else 0
        trees.append([round(x, 2), round(y, 2), round(gh(x, y), 2), round(sc, 2), kind])
    # tuinbomen in het dorp
    for (hx_, hy_) in houses:
        if rng.random() < 0.6:
            ox = rng.choice([-1, 1]) * rng.uniform(5.5, 7)
            oy = (1 if hy_ > 0 else -1) * rng.uniform(-1, 2) if abs(hx_) < 55 else rng.uniform(-3, 3)
            if abs(hx_) > 55: ox, oy = (1 if hx_ > 0 else -1) * rng.uniform(6.5, 8), rng.uniform(-3, 3)
            else: oy = (1 if hy_ > 0 else -1) * 6.5
            x, y = hx_ + (ox if abs(hx_) <= 55 else ox), hy_ + oy
            trees.append([round(x, 2), round(y, 2), 0.0, round(rng.uniform(0.7, 1.0), 2), 0])

    # ---------------------------------------------------------- spawnpunten (op de grond)
    sp = [(-20, 20), (20, -20), (-20, -20), (20, 20), (-70, 0), (70, 0), (0, -75), (0, 75), (-100, 30), (-120, -10),
          (100, -85), (135, -120), (-70, -100), (-120, -110), (130, 100), (100, 150), (-130, 130), (-80, 160), (160, -20),
          (150, 60), (-160, -60), (-40, -150), (40, -150), (60, 120), (-150, 60), (170, 170), (-170, -170), (-30, 100)]
    sp3 = [(x, y, round(gh(x, y) + 0.1, 2)) for x, y in sp]
    for i, (x, y, z) in enumerate(sp3):
        empty(f"spawn_{i}", (x, y, z), parent=root)

    export("map_valley.glb")
    heights = [round(H[j][i], 2) for j in range(VN) for i in range(VN)]
    # bomen naar Three.js: (x, hoogte, -y)
    tr3 = [[t[0], t[2], round(-t[1], 2), t[3], t[4]] for t in trees]
    return {"name": "Groendal", "big": True, "half": VH, "spawns": sp3,
            "data": {"terrain": {"half": VH, "n": VN, "step": VSTEP, "h": heights}, "trees": tr3}}
