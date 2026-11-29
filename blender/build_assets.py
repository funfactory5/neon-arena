# Bouwt alle 3D-modellen voor het spel en exporteert ze als .glb
# Draaien:  blender --background --factory-startup --python blender/build_assets.py
import bpy, bmesh, math, os, json, random
from mathutils import Vector, Matrix

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "..", "public", "assets")
os.makedirs(OUT, exist_ok=True)

# ---------------------------------------------------------------- helpers
def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)

MATS = {}
def mat(name, color, metal=0.0, rough=0.5, emit=None, strength=0.0):
    if name in MATS:
        return MATS[name]
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes.get("Principled BSDF")
    b.inputs["Base Color"].default_value = (*color, 1)
    b.inputs["Metallic"].default_value = metal
    b.inputs["Roughness"].default_value = rough
    if emit:
        b.inputs["Emission Color"].default_value = (*emit, 1)
        b.inputs["Emission Strength"].default_value = strength
    MATS[name] = m
    return m

def link(obj, parent=None):
    bpy.context.scene.collection.objects.link(obj)
    if parent:
        obj.parent = parent
    return obj

def empty(name, loc=(0, 0, 0), parent=None):
    e = bpy.data.objects.new(name, None)
    e.location = loc
    return link(e, parent)

def boxes_mesh(name, parts, pivot=(0, 0, 0), bevel=0.0, parent=None, parent_pivot=(0, 0, 0)):
    """parts: lijst van (center, size, material[, rot_x_deg]). Origin van het object = pivot (wereld)."""
    me = bpy.data.meshes.new(name)
    bm = bmesh.new()
    mats = []
    pv = Vector(pivot)
    for p in parts:
        c, s, m = Vector(p[0]), Vector(p[1]), p[2]
        rx = p[3] if len(p) > 3 else 0
        rax = p[4] if len(p) > 4 else 'X'
        if m not in mats:
            mats.append(m)
        mi = mats.index(m)
        res = bmesh.ops.create_cube(bm, size=1.0)
        vs = res["verts"]
        R = Matrix.Rotation(math.radians(rx), 4, rax)
        for v in vs:
            v.co = Vector((v.co.x * s.x, v.co.y * s.y, v.co.z * s.z))
            v.co = (R @ v.co) + c - pv
        for f in {f for v in vs for f in v.link_faces}:
            f.material_index = mi
    bm.to_mesh(me)
    bm.free()
    for m in mats:
        me.materials.append(m)
    ob = bpy.data.objects.new(name, me)
    ob.location = pv - Vector(parent_pivot)
    link(ob, parent)
    if bevel > 0:
        md = ob.modifiers.new("bevel", 'BEVEL')
        md.width = bevel
        md.segments = 2
        md.limit_method = 'ANGLE'
        md.harden_normals = True
    return ob

def cyl(name, r, length, center, mat_, axis='Y', verts=20, parent=None, parent_pivot=(0, 0, 0), bevel=0.0):
    me = bpy.data.meshes.new(name)
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=verts, radius1=r, radius2=r, depth=length)
    if axis == 'Y':
        bmesh.ops.rotate(bm, verts=bm.verts, matrix=Matrix.Rotation(math.radians(90), 3, 'X'))
    elif axis == 'X':
        bmesh.ops.rotate(bm, verts=bm.verts, matrix=Matrix.Rotation(math.radians(90), 3, 'Y'))
    bm.to_mesh(me)
    bm.free()
    for p in me.polygons:
        p.use_smooth = len(p.vertices) == 4
    me.materials.append(mat_)
    ob = bpy.data.objects.new(name, me)
    ob.location = Vector(center) - Vector(parent_pivot)
    link(ob, parent)
    if bevel > 0:
        md = ob.modifiers.new("bevel", 'BEVEL')
        md.width = bevel
        md.segments = 2
        md.limit_method = 'ANGLE'
    return ob

def export(fname):
    bpy.ops.export_scene.gltf(
        filepath=os.path.join(OUT, fname),
        export_format='GLB',
        export_apply=True,
        export_yup=True,
    )
    print("EXPORTED", fname)

# ---------------------------------------------------------------- WAPEN
def build_weapon():
    reset(); MATS.clear()
    gun = mat("GunMetal", (0.035, 0.037, 0.042), metal=0.9, rough=0.32)
    poly = mat("GunPolymer", (0.075, 0.08, 0.085), metal=0.0, rough=0.65)
    tan = mat("GunTan", (0.42, 0.34, 0.22), metal=0.0, rough=0.6)
    acc = mat("GunAccent", (1.0, 0.35, 0.05), metal=0.3, rough=0.35, emit=(1.0, 0.35, 0.05), strength=2.0)
    lens = mat("GunLens", (0.1, 0.9, 1.0), metal=0.0, rough=0.05, emit=(0.15, 0.9, 1.0), strength=6.0)

    root = empty("Weapon")
    # Gun wijst langs +Y in Blender (= -Z in Three.js)
    boxes_mesh("Receiver", [
        ((0, 0.04, 0.0), (0.058, 0.36, 0.085), gun),
        ((0, 0.04, 0.052), (0.05, 0.34, 0.02), gun),          # top
        ((0, -0.02, -0.05), (0.05, 0.12, 0.03), gun),         # trigger guard area
        ((0.031, 0.03, 0.005), (0.006, 0.12, 0.03), acc),     # accent streep
        ((-0.031, 0.03, 0.005), (0.006, 0.12, 0.03), acc),
    ], bevel=0.004, parent=root)
    boxes_mesh("Rail", [((0, 0.03 + i * 0.03 - 0.15, 0.068), (0.034, 0.016, 0.012), gun) for i in range(11)]
               + [((0, 0.03, 0.063), (0.024, 0.34, 0.006), gun)], parent=root)
    boxes_mesh("Handguard", [
        ((0, 0.31, 0.0), (0.066, 0.22, 0.072), tan),
        ((0, 0.31, 0.04), (0.04, 0.22, 0.012), gun),
        ((0.036, 0.31, 0.0), (0.008, 0.18, 0.012), gun),
        ((-0.036, 0.31, 0.0), (0.008, 0.18, 0.012), gun),
        ((0, 0.31, -0.04), (0.03, 0.2, 0.01), gun),
    ], bevel=0.006, parent=root)
    # ventilatie gaten in handguard (decoratieve blokjes)
    boxes_mesh("Vents", [((s * 0.034, 0.24 + i * 0.035, -0.018), (0.004, 0.02, 0.012), gun) for i in range(5) for s in (-1, 1)], parent=root)
    cyl("Barrel", 0.011, 0.36, (0, 0.5, 0.005), gun, parent=root)
    cyl("Muzzle", 0.019, 0.07, (0, 0.67, 0.005), gun, verts=6, parent=root, bevel=0.003)
    boxes_mesh("Magazine", [
        ((0, 0.1, -0.1), (0.032, 0.07, 0.14), poly, 12),
        ((0, 0.115, -0.175), (0.036, 0.08, 0.02), tan, 12),
    ], bevel=0.004, parent=root)
    boxes_mesh("Grip", [((0, -0.07, -0.085), (0.034, 0.048, 0.11), poly, -18)], bevel=0.006, parent=root)
    boxes_mesh("Trigger", [((0, -0.005, -0.045), (0.006, 0.012, 0.03), gun, 15)], parent=root)
    boxes_mesh("Stock", [
        ((0, -0.2, 0.0), (0.03, 0.12, 0.04), gun),
        ((0, -0.3, -0.012), (0.05, 0.12, 0.1), tan),
        ((0, -0.365, -0.012), (0.054, 0.02, 0.115), poly),
        ((0, -0.22, 0.025), (0.026, 0.1, 0.02), poly),
    ], bevel=0.006, parent=root)
    # Holografisch vizier
    boxes_mesh("Sight", [
        ((0, 0.02, 0.085), (0.04, 0.07, 0.02), gun),
        ((0.018, 0.0, 0.115), (0.006, 0.02, 0.05), gun),
        ((-0.018, 0.0, 0.115), (0.006, 0.02, 0.05), gun),
        ((0, 0.0, 0.142), (0.042, 0.02, 0.006), gun),
        ((0, 0.06, 0.1), (0.03, 0.04, 0.022), gun),
    ], bevel=0.002, parent=root)
    boxes_mesh("SightLens", [((0, 0.0, 0.115), (0.03, 0.002, 0.045), lens)], parent=root)
    # Laser module onder de loop
    boxes_mesh("Laser", [((0, 0.36, -0.058), (0.026, 0.06, 0.024), poly)], bevel=0.003, parent=root)
    cyl("LaserDot", 0.006, 0.004, (0, 0.392, -0.058), lens, parent=root)
    empty("MuzzlePoint", (0, 0.71, 0.005), parent=root)
    export("weapon.glb")

# ---------------------------------------------------------------- SPELER
def build_player():
    reset(); MATS.clear()
    armor = mat("Armor", (0.12, 0.13, 0.14), metal=0.6, rough=0.4)
    suit = mat("Suit", (0.05, 0.055, 0.06), metal=0.0, rough=0.8)
    team = mat("TeamColor", (0.9, 0.2, 0.1), metal=0.2, rough=0.35)
    visor = mat("Visor", (0.1, 0.9, 1.0), metal=0.0, rough=0.05, emit=(0.2, 0.9, 1.0), strength=5.0)
    glow = mat("TeamGlow", (1.0, 0.3, 0.1), emit=(1.0, 0.3, 0.1), strength=4.0)

    root = empty("Player")
    hip = (0, 0, 0.95)
    # Benen (pivot bij de heup)
    for side, nm in ((1, "LegL"), (-1, "LegR")):
        x = side * 0.12
        boxes_mesh(nm, [
            ((x, 0, 0.72), (0.17, 0.19, 0.45), suit),
            ((x, 0.02, 0.72), (0.18, 0.12, 0.3), armor),      # dij plaat
            ((x, 0.0, 0.3), (0.15, 0.17, 0.42), suit),
            ((x, 0.07, 0.42), (0.16, 0.08, 0.14), team),      # knie
            ((x, 0.04, 0.06), (0.17, 0.3, 0.12), armor),      # laars
            ((x, 0.06, 0.25), (0.16, 0.1, 0.2), armor),       # scheen
        ], pivot=(x, 0, 0.95), bevel=0.012, parent=root)

    torso = boxes_mesh("Torso", [
        ((0, 0, 1.03), (0.36, 0.22, 0.16), suit),             # heup
        ((0, 0, 1.18), (0.32, 0.2, 0.2), suit),               # buik
        ((0, 0, 1.38), (0.48, 0.28, 0.3), armor),             # borst
        ((0, 0.145, 1.38), (0.34, 0.03, 0.22), team),         # borstplaat
        ((0, 0.162, 1.42), (0.18, 0.01, 0.025), glow),        # gloeistreep
        ((0, -0.18, 1.33), (0.32, 0.1, 0.34), armor),         # rugzak
        ((0, -0.235, 1.35), (0.06, 0.02, 0.22), glow),
        ((0, 0, 1.08), (0.4, 0.24, 0.05), team),              # riem
        ((0.0, 0, 1.55), (0.14, 0.14, 0.06), suit),           # nek
    ], pivot=hip, bevel=0.015, parent=root)

    boxes_mesh("Head", [
        ((0, 0, 1.73), (0.26, 0.28, 0.27), armor),
        ((0, 0.01, 1.875), (0.22, 0.24, 0.04), team),         # helm top
        ((0, 0.142, 1.735), (0.22, 0.012, 0.08), visor),      # vizier
        ((0, 0.128, 1.65), (0.16, 0.04, 0.07), suit),         # kaak/masker
        ((0.14, -0.02, 1.74), (0.03, 0.1, 0.1), suit),        # oren
        ((-0.14, -0.02, 1.74), (0.03, 0.1, 0.1), suit),
        ((-0.1, -0.08, 1.92), (0.015, 0.015, 0.12), suit),    # antenne
    ], pivot=(0, 0, 1.58), bevel=0.02, parent=torso, parent_pivot=hip)

    for side, nm in ((1, "ArmL"), (-1, "ArmR")):
        x = side * 0.31
        sh = (x, 0, 1.47)
        boxes_mesh(nm, [
            ((x, 0, 1.45), (0.2, 0.22, 0.17), armor),         # schouderstuk
            ((x + side * 0.005, 0, 1.47), (0.21, 0.2, 0.04), team),
            ((x, 0, 1.25), (0.12, 0.13, 0.3), suit),
            ((x, 0, 1.0), (0.13, 0.14, 0.26), armor),         # onderarm
            ((x, 0, 0.83), (0.1, 0.11, 0.1), suit),           # hand
        ], pivot=sh, bevel=0.012, parent=torso, parent_pivot=hip)
    export("player.glb")

# ---------------------------------------------------------------- MAP
def build_map_arena():
    reset(); MATS.clear()
    ground = mat("Ground", (0.32, 0.3, 0.27), rough=0.9)
    concrete = mat("Concrete", (0.55, 0.54, 0.52), rough=0.85)
    darkc = mat("ConcreteDark", (0.22, 0.22, 0.23), rough=0.8)
    metal = mat("MetalPanel", (0.3, 0.32, 0.35), metal=0.85, rough=0.35)
    crate = mat("Crate", (0.45, 0.3, 0.16), rough=0.7)
    cont_r = mat("ContainerRed", (0.55, 0.1, 0.06), metal=0.6, rough=0.45)
    cont_b = mat("ContainerBlue", (0.06, 0.2, 0.5), metal=0.6, rough=0.45)
    cont_g = mat("ContainerGreen", (0.12, 0.32, 0.14), metal=0.6, rough=0.45)
    hazard = mat("Hazard", (0.95, 0.65, 0.05), rough=0.5)
    light = mat("LightPanel", (1, 0.85, 0.6), emit=(1, 0.8, 0.55), strength=12)
    neon_c = mat("NeonCyan", (0.1, 0.9, 1), emit=(0.1, 0.9, 1), strength=10)
    neon_o = mat("NeonOrange", (1, 0.4, 0.05), emit=(1, 0.35, 0.05), strength=10)

    root = empty("Map")
    n = [0]
    def B(c, s, m, prefix="col", bevel=0.0):
        n[0] += 1
        return boxes_mesh(f"{prefix}_{n[0]}", [(c, s, m)], bevel=bevel, parent=root)

    S = 36  # halve breedte arena
    B((0, 0, -0.5), (2 * S + 4, 2 * S + 4, 1), ground)
    # buitenmuren
    H = 7
    for sx, sy, w, d in ((0, S + 1, 2 * S + 4, 2), (0, -S - 1, 2 * S + 4, 2), (S + 1, 0, 2, 2 * S + 4), (-S - 1, 0, 2, 2 * S + 4)):
        B((sx, sy, H / 2), (w, d, H), concrete)
        # bovenrand
        B((sx, sy, H + 0.15), (w + 0.2 if w > 2 else 2.4, d + 0.2 if d > 2 else 2.4, 0.3), darkc, prefix="deco")
    # pilaren tegen de muur met lampen
    for i in range(-3, 4):
        p = i * 10
        for (x, y, lx, ly, lw, ld) in ((p, S - 0.4, p, S - 0.85, 1.2, 0.1), (p, -S + 0.4, p, -S + 0.85, 1.2, 0.1),
                                       (S - 0.4, p, S - 0.85, p, 0.1, 1.2), (-S + 0.4, p, -S + 0.85, p, 0.1, 1.2)):
            B((x, y, H / 2), (0.8 if lw > 0.5 else 0.8, 0.8, H), darkc, prefix="deco")
            B((lx, ly, 5.0), (lw, ld if ld > 0.5 else 0.1, 0.35), light, prefix="lamp")

    # centrale toren: platform met trappen
    PH = 2.4
    B((0, 0, PH / 2), (10, 10, PH), concrete, bevel=0.03)
    B((0, 0, PH + 0.05), (10.2, 10.2, 0.1), metal, prefix="col")
    for (x, y, w, d) in ((0, 5.05, 10, 0.1), (0, -5.05, 10, 0.1), (5.05, 0, 0.1, 10), (-5.05, 0, 0.1, 10)):
        B((x, y, 0.6), (w, d, 0.12), neon_c, prefix="deco")
    # borstweringen op platform
    for (x, y, w, d) in ((-3, 4.8, 4, 0.3), (3, -4.8, 4, 0.3), (4.8, 3, 0.3, 4), (-4.8, -3, 0.3, 4)):
        B((x, y, PH + 0.6), (w, d, 1.1), metal, bevel=0.02)
    # trappen (4 kanten afwisselend)
    steps = 6
    sh = PH / steps
    for k in range(steps):
        z = sh * (k + 1)
        # trap naar +Y kant rechts
        B((2.5, 5 + (steps - k) * 0.55 - 0.275, z / 2), (3, 0.55, z), darkc)
        B((-2.5, -5 - (steps - k) * 0.55 + 0.275, z / 2), (3, 0.55, z), darkc)
        B((5 + (steps - k) * 0.55 - 0.275, -2.5, z / 2), (0.55, 3, z), darkc)
        B((-5 - (steps - k) * 0.55 + 0.275, 2.5, z / 2), (0.55, 3, z), darkc)
    # dak boven toren op pilaren
    for (x, y) in ((4.5, 4.5), (-4.5, 4.5), (4.5, -4.5), (-4.5, -4.5)):
        B((x, y, PH + 2.2), (0.5, 0.5, 4.4), metal)
    B((0, 0, PH + 4.5), (10.5, 10.5, 0.25), darkc, bevel=0.02)
    B((0, 0, PH + 4.36), (4, 4, 0.04), light, prefix="lamp")

    # containers
    def container(x, y, rot90, m, z=0):
        w, d, h = (2.5, 6.2, 2.6) if not rot90 else (6.2, 2.5, 2.6)
        B((x, y, z + h / 2), (w, d, h), m, bevel=0.04)
        # ribbels (deco)
        for i in range(-5, 6):
            if not rot90:
                B((x + w / 2 + 0.03, y + i * 0.52, z + h / 2), (0.06, 0.12, h - 0.3), m, prefix="deco")
                B((x - w / 2 - 0.03, y + i * 0.52, z + h / 2), (0.06, 0.12, h - 0.3), m, prefix="deco")
            else:
                B((x + i * 0.52, y + d / 2 + 0.03, z + h / 2), (0.12, 0.06, h - 0.3), m, prefix="deco")
                B((x + i * 0.52, y - d / 2 - 0.03, z + h / 2), (0.12, 0.06, h - 0.3), m, prefix="deco")
    container(-18, 14, False, cont_r)
    container(-15, 14, False, cont_b)
    container(-16.5, 14, False, cont_g, z=2.6)
    container(18, -14, False, cont_b)
    container(15, -14, False, cont_r)
    container(16.5, -14, False, cont_g, z=2.6)
    container(14, 22, True, cont_g)
    container(-14, -22, True, cont_r)
    container(24, 8, True, cont_b)
    container(-24, -8, True, cont_b)
    # trappen naar de gestapelde containers (kratten als treden)
    for k, (zz) in enumerate((0.6, 1.2, 1.8, 2.4)):
        B((-16.5, 17.2 + 0.0 + (3 - k) * 0.6 + 0.3, zz / 2), (2.4, 0.6, zz), darkc)
        B((16.5, -17.2 - (3 - k) * 0.6 - 0.3, zz / 2), (2.4, 0.6, zz), darkc)

    # kratten
    crates = [(-8, 18, 0), (-6.8, 18, 0), (-7.4, 18, 1), (8, -18, 0), (9.2, -18, 0), (8.6, -18, 1),
              (22, 22, 0), (23.2, 22, 0), (22, 23.2, 0), (22.6, 22.6, 1),
              (-22, -22, 0), (-23.2, -22, 0), (-22, -23.2, 0), (-22.6, -22.6, 1),
              (-28, 18, 0), (28, -18, 0), (10, 10, 0), (-10, -10, 0), (12, -4, 0), (-12, 4, 0),
              (-30, 0, 0), (30, 0, 0), (0, 28, 0), (0, -28, 0), (1.2, 28, 0), (-1.2, -28, 0), (0.6, 28, 1), (-0.6, -28, 1)]
    for (x, y, lvl) in crates:
        B((x, y, 0.6 + lvl * 1.2), (1.2, 1.2, 1.2), crate, bevel=0.03)
        B((x, y, 0.6 + lvl * 1.2), (1.24, 1.24, 0.12), metal, prefix="deco")

    # lage dekkingsmuren met hazard streep
    walls = [(-20, 0, 0.6, 8), (20, 0, 0.6, 8), (0, 15, 8, 0.6), (0, -15, 8, 0.6),
             (-28, 28, 5, 0.6), (28, -28, 5, 0.6), (28, 28, 0.6, 5), (-28, -28, 0.6, 5),
             (-8, -6, 0.6, 4), (8, 6, 0.6, 4)]
    for (x, y, w, d) in walls:
        B((x, y, 0.65), (w, d, 1.3), concrete, bevel=0.03)
        B((x, y, 1.33), (w + 0.04, d + 0.04, 0.06), hazard, prefix="deco")
    # hoge muren met neon
    for (x, y, w, d, m) in ((-26, 12, 0.8, 6, neon_o), (26, -12, 0.8, 6, neon_o), (12, -26, 6, 0.8, neon_c), (-12, 26, 6, 0.8, neon_c)):
        B((x, y, 2), (w, d, 4), darkc, bevel=0.03)
        B((x, y, 3.2), (w + 0.04, d + 0.04, 0.1), m, prefix="deco")
        B((x, y, 0.8), (w + 0.04, d + 0.04, 0.1), m, prefix="deco")

    # spawnpunten
    sp = [(-32, -32), (32, 32), (-32, 32), (32, -32), (0, -32), (0, 32), (-32, 0), (32, 0),
          (-18, 30), (18, -30), (30, 15), (-30, -15)]
    for i, (x, y) in enumerate(sp):
        empty(f"spawn_{i}", (x, y, 0.1), parent=root)
    export("map_arena.glb")
    return {"name": "Neon Arena", "spawns": [(x, y, 0.1) for x, y in sp]}

exec(open(os.path.join(HERE, "maps_extra.py"), encoding="utf-8").read())
exec(open(os.path.join(HERE, "maps_valley.py"), encoding="utf-8").read())

def collect_cols():
    """Omhullende dozen van alle col_ objecten, in Three.js-assen (x, z, -y)."""
    bpy.context.view_layer.update()
    out = []
    for ob in bpy.data.objects:
        if not ob.name.startswith("col_") or ob.type != 'MESH':
            continue
        pts = [ob.matrix_world @ Vector(c) for c in ob.bound_box]
        xs = [p.x for p in pts]; ys = [p.y for p in pts]; zs = [p.z for p in pts]
        out.append([round(min(xs), 3), round(min(zs), 3), round(-max(ys), 3), round(max(xs), 3), round(max(zs), 3), round(-min(ys), 3)])
    return out

build_weapon()
build_player()
out = {}
for key, fn in (("arena", build_map_arena), ("haven", build_map_haven), ("ruins", build_map_ruins),
                ("city", build_map_city), ("valley", build_map_valley)):
    meta = fn()
    data = {"cols": collect_cols()}
    data.update(meta.pop("data", {}))
    with open(os.path.join(OUT, f"map_{key}_data.json"), "w", encoding="utf-8") as f:
        json.dump(data, f, separators=(",", ":"))
    # Blender (x, y, z) -> Three.js (x, z, -y)
    out[key] = {"name": meta["name"], "big": meta.get("big", False), "half": meta.get("half", 40),
                "spawns": [[x, z, -y] for (x, y, z) in meta["spawns"]]}
with open(os.path.join(OUT, "maps.json"), "w", encoding="utf-8") as f:
    json.dump(out, f, indent=1)
print("KLAAR")
