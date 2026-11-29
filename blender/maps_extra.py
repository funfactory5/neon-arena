# Extra maps. Wordt ingeladen door build_assets.py (gebruikt mat, boxes_mesh, empty, export, reset).
# Namen: col_ = botsing, deco_ = alleen uiterlijk, lamp_ = lichtpaneel (krijgt echt licht in het spel).
# Botsing werkt met de omhullende doos van elk col_ object, dus col_ is altijd 1 blok.

def map_builder():
    root = empty("Map")
    n = [0]
    def B(c, s, m, prefix="col", bevel=0.0):
        n[0] += 1
        return boxes_mesh(f"{prefix}_{n[0]}", [(c, s, m)], bevel=bevel, parent=root)
    def D(name, parts):  # veel deco-blokjes in 1 object (sneller)
        n[0] += 1
        if parts:
            boxes_mesh(f"deco_{name}_{n[0]}", parts, parent=root)
    return root, B, D

def perimeter(B, S, H, wall, top):
    for sx, sy, w, d in ((0, S + 1, 2 * S + 4, 2), (0, -S - 1, 2 * S + 4, 2), (S + 1, 0, 2, 2 * S + 4), (-S - 1, 0, 2, 2 * S + 4)):
        B((sx, sy, H / 2), (w, d, H), wall)
        B((sx, sy, H + 0.15), (w + 0.2 if w > 2 else 2.4, d + 0.2 if d > 2 else 2.4, 0.3), top, prefix="deco")

def stairs(B, m, x, y, direction, steps, step_h=0.5, depth=0.6, width=2.4, top_edge=None):
    """Trap die omhoog loopt in 'direction' (+x,-x,+y,-y). (x,y) = plek van de bovenste rand."""
    dx, dy = {"+x": (1, 0), "-x": (-1, 0), "+y": (0, 1), "-y": (0, -1)}[direction]
    for k in range(steps):
        z = step_h * (k + 1)
        back = (steps - k) * depth - depth / 2  # afstand vanaf de bovenrand terug
        cx, cy = x - dx * back, y - dy * back
        sx, sy = (depth, width) if dx else (width, depth)
        B((cx, cy, z / 2), (sx, sy, z), m)

def container(B, x, y, rot90, m, z=0):
    w, d, h = (2.5, 6.2, 2.6) if not rot90 else (6.2, 2.5, 2.6)
    B((x, y, z + h / 2), (w, d, h), m, bevel=0.04)
    for i in range(-5, 6):
        if not rot90:
            B((x + w / 2 + 0.03, y + i * 0.52, z + h / 2), (0.06, 0.12, h - 0.3), m, prefix="deco")
            B((x - w / 2 - 0.03, y + i * 0.52, z + h / 2), (0.06, 0.12, h - 0.3), m, prefix="deco")
        else:
            B((x + i * 0.52, y + d / 2 + 0.03, z + h / 2), (0.12, 0.06, h - 0.3), m, prefix="deco")
            B((x + i * 0.52, y - d / 2 - 0.03, z + h / 2), (0.12, 0.06, h - 0.3), m, prefix="deco")

def spawns(root, sp):
    for i, (x, y) in enumerate(sp):
        empty(f"spawn_{i}", (x, y, 0.1), parent=root)
    return [(x, y, 0.1) for x, y in sp]

# ================================================================ HAVEN (dokken bij zonsondergang)
def build_map_haven():
    reset(); MATS.clear()
    ground = mat("Ground", (0.17, 0.17, 0.18), rough=0.85)
    concrete = mat("Concrete", (0.5, 0.49, 0.47), rough=0.85)
    darkc = mat("ConcreteDark", (0.2, 0.2, 0.22), rough=0.8)
    metal = mat("MetalPanel", (0.35, 0.37, 0.4), metal=0.85, rough=0.35)
    crate = mat("Crate", (0.45, 0.3, 0.16), rough=0.7)
    cols = [mat("ContainerRed", (0.55, 0.1, 0.06), metal=0.6, rough=0.45),
            mat("ContainerBlue", (0.06, 0.2, 0.5), metal=0.6, rough=0.45),
            mat("ContainerGreen", (0.12, 0.32, 0.14), metal=0.6, rough=0.45),
            mat("ContainerOrange", (0.75, 0.32, 0.05), metal=0.6, rough=0.45),
            mat("ContainerYellow", (0.75, 0.6, 0.08), metal=0.6, rough=0.45)]
    hazard = mat("Hazard", (0.95, 0.65, 0.05), rough=0.5)
    light = mat("LightPanel", (1, 0.85, 0.6), emit=(1, 0.8, 0.55), strength=12)
    neon_o = mat("NeonOrange", (1, 0.4, 0.05), emit=(1, 0.35, 0.05), strength=10)

    root, B, D = map_builder()
    S = 38
    B((0, 0, -0.5), (2 * S + 4, 2 * S + 4, 1), ground)
    perimeter(B, S, 6, concrete, darkc)
    # gele lijnen op de grond
    D("lines", [((x, 0, 0.005), (0.2, 70, 0.01), hazard) for x in (-4, 8)])

    # lantaarnpalen
    for (x, y) in ((-36, -24), (-36, 0), (-36, 24), (36, -24), (36, 24), (-12, 36), (12, 36), (-12, -36), (12, -36), (2, 0)):
        B((x, y, 3.6), (0.3, 0.3, 7.2), darkc)
        B((x, y, 7.3), (1.4, 0.6, 0.2), light, prefix="lamp")

    # containerterrein (west)
    rng = random.Random(7)
    yard = [(-31, -27), (-31, -19), (-31, -6), (-31, 6), (-31, 19), (-31, 27),
            (-21, -27), (-21, -13), (-21, 0), (-21, 13), (-21, 27),
            (-11, -24), (-11, -8), (-11, 8), (-11, 24)]
    for i, (x, y) in enumerate(yard):
        h = [1, 2, 1, 3, 2, 1, 2, 1, 1, 2, 1, 1, 2, 1, 2][i]
        for lvl in range(h):
            container(B, x, y, True, cols[rng.randrange(len(cols))], z=lvl * 2.6)
    # trappen naar containers die 1 hoog zijn (2.6 m)
    stairs(B, darkc, -31, -25.75, "-y", 6, step_h=2.6 / 6)
    stairs(B, darkc, -21, 1.25, "-y", 6, step_h=2.6 / 6)
    stairs(B, darkc, -11, -22.75, "-y", 6, step_h=2.6 / 6)
    # kratten tussen de containers
    for (x, y, l) in ((-26, -20, 0), (-26, -18.8, 0), (-26, -19.4, 1), (-16, 6, 0), (-16, 7.2, 0), (-26, 13, 0), (-16, -20, 0), (-6, 0, 0), (-6, 1.2, 0)):
        B((x, y, 0.6 + l * 1.2), (1.2, 1.2, 1.2), crate, bevel=0.03)

    # kraan boven het midden
    for (x, y) in ((-1, -26), (5, -26), (-1, 26), (5, 26)):
        B((x, y, 7), (0.9, 0.9, 14), hazard, bevel=0.03)
    D("crane", [((-1, 0, 14.4), (0.8, 54, 0.8), hazard), ((5, 0, 14.4), (0.8, 54, 0.8), hazard),
                ((2, 4, 13.6), (7, 3, 1.4), metal), ((2, 4, 9), (0.1, 0.1, 9), darkc),
                ((2, 4, 4.2), (2.2, 6.2, 0.6), metal)])
    # dekking in de middenbaan
    for (x, y, w, d) in ((2, -16, 3, 0.7), (2, 16, 3, 0.7), (-1, -6, 0.7, 3), (5, 6, 0.7, 3), (2, -30, 3, 0.7), (2, 30, 3, 0.7)):
        B((x, y, 0.55), (w, d, 1.1), concrete, bevel=0.05)
        B((x, y, 1.12), (w + 0.04, d + 0.04, 0.05), hazard, prefix="deco")

    # loods (oost) met deuren, binnenvloer op 3 m en een plat dak
    X0, X1, Y0, Y1, WH, T = 10, 34, -12, 12, 6.0, 0.5
    def wall_x(y, segs):  # muur langs x met openingen
        for a, b in segs:
            B(((a + b) / 2, y, WH / 2), (b - a, T, WH), concrete)
    def wall_y(x, segs):
        for a, b in segs:
            B((x, (a + b) / 2, WH / 2), (T, b - a, WH), concrete)
    wall_x(Y1, [(X0, 18), (22, X1)])
    wall_x(Y0, [(X0, 25), (29, X1)])
    wall_y(X0, [(Y0, -2), (2, Y1)])
    B((20, Y1, 4.6), (4, T, 2.8), concrete)  # boven deuren
    B((27, Y0, 4.6), (4, T, 2.8), concrete)
    B((X0, 0, 4.6), (T, 4, 2.8), concrete)
    B(((X0 + X1) / 2, 0, WH + 0.2), (X1 - X0 + 0.6, Y1 - Y0 + 0.6, 0.4), darkc)  # dak
    D("roofedge", [(((X0 + X1) / 2, Y1 + 0.3, WH + 0.45), (X1 - X0 + 0.8, 0.2, 0.1), neon_o),
                   (((X0 + X1) / 2, Y0 - 0.3, WH + 0.45), (X1 - X0 + 0.8, 0.2, 0.1), neon_o)])
    for x in (16, 22, 28):
        B((x, 0, WH - 0.05), (3, 0.6, 0.08), light, prefix="lamp")
    # tussenverdieping tegen de oostmuur
    B((30.5, 0, 2.85), (6.5, 23, 0.3), metal)
    for y in (-10, -3, 3, 10):
        B((27.5, y, 1.35), (0.35, 0.35, 2.7), darkc)
    stairs(B, darkc, 27.25, 0, "+x", 6)
    B((27.4, -6.6, 3.5), (0.15, 10, 1.0), metal)
    B((27.4, 6.6, 3.5), (0.15, 10, 1.0), metal)
    # kratten binnen
    for (x, y, l) in ((14, 8, 0), (15.2, 8, 0), (14.6, 8, 1), (20, -6, 0), (21.2, -6, 0), (14, -9, 0), (22, 4, 0)):
        B((x, y, 0.6 + l * 1.2), (1.2, 1.2, 1.2), crate, bevel=0.03)
    # trap naar het dak buiten (oostkant van noordmuur)
    for k in range(12):
        B((X1 + 1.5, Y1 - 1 - k * 0.6, 0.25 * (k + 1)), (2.0, 0.6, 0.5 * (k + 1)), darkc)

    # containers in het oosten buiten de loods
    container(B, 24, 24, True, cols[0]); container(B, 24, 30, True, cols[3])
    container(B, 24, -24, True, cols[1]); container(B, 24, -30, True, cols[4])
    container(B, 30, 27, True, cols[2], z=0)

    sp = spawns(root, [(-34, -34), (-34, 34), (34, 34), (34, -34), (2, -34), (2, 34), (-16, -34), (-16, 34),
                       (20, 0), (-26, 0), (14, -18), (14, 18)])
    export("map_haven.glb")
    return {"name": "Haven", "spawns": sp}

# ================================================================ RUINES (zonnige woestijntempel)
def build_map_ruins():
    reset(); MATS.clear()
    ground = mat("Ground", (0.62, 0.5, 0.33), rough=0.95)
    stone = mat("Concrete", (0.72, 0.6, 0.42), rough=0.9)
    darks = mat("ConcreteDark", (0.42, 0.34, 0.24), rough=0.85)
    bronze = mat("MetalPanel", (0.55, 0.35, 0.15), metal=0.9, rough=0.35)
    crate = mat("Crate", (0.45, 0.3, 0.16), rough=0.7)
    light = mat("LightPanel", (1, 0.75, 0.45), emit=(1, 0.65, 0.3), strength=12)
    crystal = mat("NeonCyan", (0.1, 0.9, 1), emit=(0.1, 0.9, 1), strength=10)
    fire = mat("NeonOrange", (1, 0.4, 0.05), emit=(1, 0.35, 0.05), strength=10)

    root, B, D = map_builder()
    S = 38
    B((0, 0, -0.5), (2 * S + 4, 2 * S + 4, 1), ground)
    perimeter(B, S, 7, stone, darks)
    # fakkels aan de buitenmuur
    for i in range(-3, 4):
        p = i * 11
        for (x, y, w, d) in ((p, S - 0.3, 1.0, 0.3), (p, -S + 0.3, 1.0, 0.3), (S - 0.3, p, 0.3, 1.0), (-S + 0.3, p, 0.3, 1.0)):
            B((x, y, 4.2), (w, d, 0.5), light, prefix="lamp")

    # getrapte piramide: treden van 0.45 m, dus je kunt hem zo oplopen
    tiers = 9
    for k in range(tiers):
        size = 22 - k * 2
        B((0, 0, 0.45 * k + 0.225), (size, size, 0.45), stone if k % 2 == 0 else darks)
    top = 0.45 * tiers
    for (x, y) in ((2.2, 2.2), (-2.2, 2.2), (2.2, -2.2), (-2.2, -2.2)):
        B((x, y, top + 1.6), (0.7, 0.7, 3.2), darks, bevel=0.04)
    B((0, 0, top + 3.4), (6.2, 6.2, 0.4), stone, bevel=0.04)
    B((0, 0, top + 3.17), (1.2, 1.2, 0.06), light, prefix="lamp")
    D("crystal", [((0, 0, top + 1.3), (0.5, 0.5, 1.2), crystal)])
    # vuurschalen op de hoeken van de piramide
    for (x, y) in ((12, 12), (-12, 12), (12, -12), (-12, -12)):
        B((x, y, 0.6), (1.2, 1.2, 1.2), bronze, bevel=0.05)
        B((x, y, 1.3), (0.8, 0.8, 0.3), fire, prefix="lamp")

    # ring met (kapotte) zuilen
    rng = random.Random(3)
    for i in range(16):
        a = i / 16 * math.tau + 0.2
        x, y = math.cos(a) * 24, math.sin(a) * 24
        h = rng.choice([2.0, 3.5, 5.5, 6.0, 6.0])
        B((x, y, h / 2), (1.3, 1.3, h), stone, bevel=0.06)
        B((x, y, h + 0.15), (1.6, 1.6, 0.3), darks, prefix="deco")
        if h < 4:  # omgevallen stuk
            B((x + math.cos(a + 1.6) * 2.2, y + math.sin(a + 1.6) * 2.2, 0.55), (1.1, 1.1, 1.1), stone, bevel=0.06)

    # kapotte muren rond de piramide
    for (x, y, w, d, h) in ((-15, 6, 1, 6, 2.2), (-15, -7, 1, 4, 1.4), (15, -6, 1, 6, 2.2), (15, 7, 1, 4, 1.4),
                            (6, 15, 6, 1, 2.2), (-7, 15, 4, 1, 1.4), (-6, -15, 6, 1, 2.2), (7, -15, 4, 1, 1.4)):
        B((x, y, h / 2), (w, d, h), darks, bevel=0.05)

    # terrassen op 3 m aan oost- en westkant
    for sgn in (1, -1):
        cx = sgn * 31.5
        B((cx, 0, 1.5), (9, 24, 3), stone, bevel=0.04)
        stairs(B, darks, sgn * 27, 0, "+x" if sgn > 0 else "-x", 6, width=3)
        for y0, y1 in ((-12, -1.7), (1.7, 12)):
            B((sgn * 27.2, (y0 + y1) / 2, 3.45), (0.5, y1 - y0, 0.9), darks)
        D("banner", [((sgn * 36.9, y, 5.0), (0.1, 1.6, 3.0), fire) for y in (-8, 8)])
        # kratten/handelswaar op het terras
        B((cx + sgn * 1.5, -8, 3.6), (1.2, 1.2, 1.2), crate, bevel=0.03)
        B((cx - sgn * 1.0, 7, 3.6), (1.2, 1.2, 1.2), crate, bevel=0.03)

    # noord/zuid: lage bogen
    for sgn in (1, -1):
        y = sgn * 30
        for x in (-6, 6):
            B((x, y, 2), (1.4, 1.4, 4), stone, bevel=0.05)
        B((0, y, 4.3), (13.4, 1.4, 0.6), darks, bevel=0.05)
        for (x, w) in ((-18, 6), (18, 6)):
            B((x, y, 0.7), (w, 1, 1.4), darks, bevel=0.05)

    sp = spawns(root, [(-34, -34), (-34, 34), (34, 34), (34, -34), (0, -34), (0, 34), (-22, 0), (22, 0),
                       (-20, 33), (20, -33), (32, 18), (-32, -18)])
    export("map_ruins.glb")
    return {"name": "Ruines", "spawns": sp}

# ================================================================ NACHTSTAD (neon stad in de nacht)
def build_map_city():
    reset(); MATS.clear()
    asphalt = mat("Ground", (0.09, 0.09, 0.1), rough=0.6)
    concrete = mat("Concrete", (0.32, 0.33, 0.36), rough=0.85)
    darkc = mat("ConcreteDark", (0.12, 0.12, 0.14), rough=0.8)
    metal = mat("MetalPanel", (0.3, 0.32, 0.35), metal=0.85, rough=0.35)
    crate = mat("Crate", (0.45, 0.3, 0.16), rough=0.7)
    window = mat("Window", (1, 0.82, 0.55), emit=(1, 0.78, 0.5), strength=3.5)
    windowb = mat("WindowBlue", (0.5, 0.75, 1), emit=(0.45, 0.7, 1), strength=3.5)
    light = mat("LightPanel", (1, 0.85, 0.6), emit=(1, 0.8, 0.55), strength=12)
    neon = [mat("NeonCyan", (0.1, 0.9, 1), emit=(0.1, 0.9, 1), strength=10),
            mat("NeonOrange", (1, 0.4, 0.05), emit=(1, 0.35, 0.05), strength=10),
            mat("NeonPink", (1, 0.1, 0.6), emit=(1, 0.1, 0.6), strength=10)]
    cars = [mat("CarRed", (0.5, 0.03, 0.03), metal=0.7, rough=0.25), mat("CarWhite", (0.8, 0.8, 0.82), metal=0.6, rough=0.25),
            mat("CarBlue", (0.03, 0.1, 0.4), metal=0.7, rough=0.25), mat("CarBlack", (0.02, 0.02, 0.025), metal=0.7, rough=0.25)]
    glass = mat("CarGlass", (0.02, 0.03, 0.05), metal=0.2, rough=0.05)
    hazard = mat("Hazard", (0.95, 0.65, 0.05), rough=0.5)

    root, B, D = map_builder()
    S = 38
    rng = random.Random(11)
    B((0, 0, -0.5), (2 * S + 4, 2 * S + 4, 1), asphalt)
    perimeter(B, S, 16, darkc, concrete)
    # ramen op de buitenmuren
    for side in range(4):
        parts = []
        for i in range(-17, 18):
            for z in range(2, 15, 3):
                if rng.random() < 0.45:
                    p = i * 2.1
                    m = window if rng.random() < 0.7 else windowb
                    if side == 0: parts.append(((p, S - 0.02, z), (1.2, 0.06, 1.4), m))
                    if side == 1: parts.append(((p, -S + 0.02, z), (1.2, 0.06, 1.4), m))
                    if side == 2: parts.append(((S - 0.02, p, z), (0.06, 1.2, 1.4), m))
                    if side == 3: parts.append(((-S + 0.02, p, z), (0.06, 1.2, 1.4), m))
        D("win", parts)
    # wegmarkering
    D("road", [((x, 0, 0.005), (0.25, 1.8, 0.01), hazard) for x in ()] +
      [((x, y, 0.005), (0.18, 1.6, 0.01), light) for x in (-12, 12) for y in range(-34, 35, 4)] +
      [((x, y, 0.005), (1.6, 0.18, 0.01), light) for y in (-12, 12) for x in range(-34, 35, 4)])

    # gebouwblokken op een raster, midden = plein
    blocks = []
    for bx in (-24, 0, 24):
        for by in (-24, 0, 24):
            if bx == 0 and by == 0:
                continue
            blocks.append((bx, by))
    for (bx, by) in blocks:
        low = bx == 0  # de twee middelste blokken zijn laag met een trap: sluipschutter-daken
        h = 4.0 if low else rng.choice([10, 14, 18, 22])
        B((bx, by, 0.1), (13, 13, 0.2), concrete)  # stoep
        B((bx, by, h / 2 + 0.2), (11, 11, h), darkc if rng.random() < 0.5 else concrete)
        if not low:
            parts = []
            for f in range(int((h - 2) // 3)):
                z = 2.5 + f * 3
                for i in range(-2, 3):
                    for (px, py, sx, sy) in ((bx + i * 2, by + 5.52, 1.3, 0.06), (bx + i * 2, by - 5.52, 1.3, 0.06),
                                             (bx + 5.52, by + i * 2, 0.06, 1.3), (bx - 5.52, by + i * 2, 0.06, 1.3)):
                        if rng.random() < 0.55:
                            parts.append(((px, py, z), (sx, sy, 1.5), window if rng.random() < 0.7 else windowb))
            D("win", parts)
            # neon reclame
            nm = neon[rng.randrange(3)]
            face = rng.randrange(4)
            fx, fy = [(0, 5.6), (0, -5.6), (5.6, 0), (-5.6, 0)][face]
            sz = (4, 0.15, 0.25) if face < 2 else (0.15, 4, 0.25)
            D("neon", [((bx + fx, by + fy, 4.5 + k * 0.6), sz, nm) for k in range(3)] +
              [((bx + fx * 0.99, by + fy * 0.99, 3.2), (sz[0] * 1.05 if face < 2 else 0.15, sz[1] * 1.05 if face >= 2 else 0.15, 0.08), nm)])
            # luifel met licht boven de ingang
            ax, ay = bx + fx * 1.1, by + fy * 1.1
            B((ax, ay, 3.0), (3.5 if face < 2 else 1.2, 1.2 if face < 2 else 3.5, 0.15), metal, prefix="deco")
            B((ax, ay, 2.9), (2.0 if face < 2 else 0.3, 0.3 if face < 2 else 2.0, 0.06), light, prefix="lamp")
        else:
            # trap naar het dak en een borstwering
            sgn = 1 if by > 0 else -1
            edge = by - sgn * 5.5
            for k in range(8):
                z = 0.2 + 0.5 * (k + 1)
                B((-3.5, edge - sgn * ((8 - k) * 0.6 - 0.3), z / 2), (2.4, 0.6, z), concrete)
            for (px, py, sx, sy) in ((bx, by + sgn * 5.3, 11, 0.4), (bx + 5.3, by, 0.4, 11), (bx - 5.3, by, 0.4, 11)):
                B((px, py, 4.2 + 0.5), (sx, sy, 1.0), darkc)
            B((bx + 2, by, 4.2 + 0.6), (1.2, 1.2, 1.2), crate, bevel=0.03)
            D("roofneon", [((bx, by - sgn * 5.55, 3.6), (10, 0.12, 0.15), neon[0 if sgn > 0 else 2])])

    # plein in het midden met fontein
    B((0, 0, 0.1), (12, 12, 0.2), concrete)
    for (x, y, w, d) in ((0, 3, 6, 0.5), (0, -3, 6, 0.5), (3, 0, 0.5, 6), (-3, 0, 0.5, 6)):
        B((x, y, 0.6), (w, d, 0.8), concrete, bevel=0.04)
    B((0, 0, 1.5), (0.8, 0.8, 3.0), metal)
    D("fountain", [((0, 0, 0.45), (5.4, 5.4, 0.05), neon[0]), ((0, 0, 3.1), (1.2, 1.2, 0.2), neon[0])])
    for (x, y) in ((5, 5), (-5, 5), (5, -5), (-5, -5)):
        B((x, y, 2.6), (0.25, 0.25, 5.2), darkc)
        B((x, y, 5.3), (0.9, 0.9, 0.15), light, prefix="lamp")

    # straatlantaarns
    for p in (-30, 30):
        for q in (-12, 12):
            for (x, y) in ((p, q + 1.5 * (1 if q > 0 else -1)), (q + 1.5 * (1 if q > 0 else -1), p)):
                B((x, y, 2.8), (0.25, 0.25, 5.6), darkc)
                B((x, y, 5.7), (0.8, 0.8, 0.15), light, prefix="lamp")

    # geparkeerde auto's als dekking
    def car(x, y, along_x, m):
        L, Wd = 4.2, 1.9
        sx, sy = (L, Wd) if along_x else (Wd, L)
        B((x, y, 0.55), (sx, sy, 0.8), m, bevel=0.08)
        B((x, y, 1.25), (sx * 0.55, sy * 0.9 if along_x else sy * 0.55, 0.6) if along_x else (sx * 0.9, sy * 0.55, 0.6), glass, bevel=0.08)
        hx, hy = (L / 2 + 0.01, 0) if along_x else (0, L / 2 + 0.01)
        D("lights", [((x + hx, y + hy + 0.6 * (0 if along_x else 0), 0.7), (0.05 if along_x else 1.4, 1.4 if along_x else 0.05, 0.15), light),
                     ((x - hx, y - hy, 0.7), (0.05 if along_x else 1.4, 1.4 if along_x else 0.05, 0.15), neon[2])])
    for (x, y, ax) in ((-12, -30, False), (12, 30, False), (-12, 20, False), (12, -20, False), (-30, 12, True), (30, -12, True),
                       (20, 12, True), (-20, -12, True), (-14, 4, False), (14, -4, False), (-4, 14, True), (4, -14, True)):
        car(x, y, ax, cars[rng.randrange(len(cars))])
    # wegversperringen en kratten
    for (x, y) in ((-34, -12), (34, 12), (12, -34), (-12, 34)):
        B((x, y, 0.5), (2.6, 0.6, 1.0), hazard, bevel=0.04)
    for (x, y, l) in ((-7, -32, 0), (-7, -33.2, 0), (7, 32, 0), (7, 33.2, 0), (7, 32.6, 1), (-33, 7, 0), (33, -7, 0)):
        B((x, y, 0.6 + l * 1.2), (1.2, 1.2, 1.2), crate, bevel=0.03)

    sp = spawns(root, [(-34, -34), (-34, 34), (34, 34), (34, -34), (0, -12), (0, 12), (-12, 0), (12, 0),
                       (-34, 0), (34, 0), (0, 34), (0, -34)])
    export("map_city.glb")
    return {"name": "Nachtstad", "spawns": sp}
