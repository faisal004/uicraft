"""Models the tractor and the farmyard of Tiny Farm QR: public/models/farm.glb.

  /Applications/Blender.app/Contents/MacOS/Blender -b -P scripts/models/farm.py -- --preview sheet.png

A person is 1 tall and y is up. The tractor drives toward +x, and buildings face +z.
Materials: solid (matte), cloth (glossy paint) and glass.
"""
import os

HERE = os.path.dirname(os.path.abspath(__file__))
exec(open(os.path.join(HERE, "umbrella-plaza.py")).read().split("bpy.ops.wm.read_factory_settings")[0])


def shade_of(color, low=0.86, high=1.06):
    k = random.uniform(low, high)
    return "".join(f"{max(0, min(255, int(int(color[i:i + 2], 16) * k))):02x}" for i in (0, 2, 4))


def tyre(radius, wide, lugs, rim):
    m = Model()
    r, w = radius, wide / 2
    outline = [(r * 0.6, -w * 0.8), (r * 0.72, -w), (r * 0.88, -w * 1.04), (r * 0.96, -w * 0.82), (r * 0.975, 0), (r * 0.96, w * 0.82), (r * 0.88, w * 1.04), (r * 0.72, w), (r * 0.6, w * 0.8)]
    turn = lambda ring, count=30: ([(a * math.cos(k * math.tau / count), a * math.sin(k * math.tau / count), z) for a, z in ring for k in range(count)],
                                   [(i * count + k, i * count + (k + 1) % count, (i + 1) * count + (k + 1) % count, (i + 1) * count + k) for i in range(len(ring) - 1) for k in range(count)])
    m.raw(*turn(outline), "2b2a29")
    for k in range(lugs):
        for side in (-1, 1):
            a = (k + (0.5 if side > 0 else 0)) * math.tau / lugs
            verts, faces = [], [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)]
            for z, back in ((0.0, 0.0), (w * 0.98, 0.17)):
                for reach in (0.94, 1.02):
                    for d in (-0.035, 0.035):
                        t = a - back + d
                        verts.append((r * reach * math.cos(t), r * reach * math.sin(t), side * z))
            m.raw(verts, faces, "232221")
    m.raw(*turn([(r * 0.61, -w * 0.78), (r * 0.56, -w * 0.7), (r * 0.5, -w * 0.25), (r * 0.2, -w * 0.15), (r * 0.18, -w * 0.4), (0.001, -w * 0.4)]), rim, "cloth")
    m.raw(*turn([(0.001, w * 0.62), (r * 0.18, w * 0.62), (r * 0.2, w * 0.3), (r * 0.5, w * 0.4), (r * 0.56, w * 0.74), (r * 0.61, w * 0.8)]), rim, "cloth")
    for side in (-1, 1):
        for k in range(8):
            a = k * math.tau / 8
            m.box((r * 0.3 * math.cos(a), r * 0.3 * math.sin(a), side * w * (0.36 if side > 0 else 0.22)), (0.035, 0.035, 0.03), "6d6a60", bevel=0)
    return m


def tractor():
    m = Model()
    red, dark, steel = "b52a20", "26282a", "7b7f82"
    m.box((0.56, 0.86, 0), (1.12, 0.4, 0.46), red, "cloth", bevel=0.09)
    m.box((0.54, 1.0, 0), (1.06, 0.2, 0.36), red, "cloth", bevel=0.075)
    m.box((1.1, 0.83, 0), (0.05, 0.4, 0.4), dark, bevel=0.02)
    for k in range(9):
        m.box((1.13, 0.68 + k * 0.038, 0), (0.02, 0.012, 0.34), steel, bevel=0)
    for side in (-1, 1):
        for k in range(6):
            m.box((0.34 + k * 0.09, 0.84, side * 0.232), (0.05, 0.16, 0.012), dark, bevel=0)
        m.box((0.62, 0.99, side * 0.225), (0.86, 0.025, 0.012), "ece7da", "cloth", bevel=0)
        m.lathe((1.08, 0.98, side * 0.27), [(0.0, 0), (0.05, 0.0), (0.058, 0.02), (0.058, 0.09), (0.045, 0.105), (0.0, 0.105)], "d8d5c8", 14)
        m.box((1.12, 1.03, side * 0.27), (0.03, 0.07, 0.09), "f6efd2", "glass", bevel=0.01)
        steps = 13
        for k in range(steps):
            a0, a1 = (math.pi * (0.03 + 0.8 * k / steps), math.pi * (0.03 + 0.8 * (k + 1) / steps))
            ring = lambda a, z, r=0.62: (-0.45 + r * math.cos(a), 0.56 + r * math.sin(a), side * z)
            m.raw([ring(a0, 0.34), ring(a1, 0.34), ring(a1, 0.7), ring(a0, 0.7), ring(a0, 0.34, 0.59), ring(a1, 0.34, 0.59), ring(a1, 0.7, 0.59), ring(a0, 0.7, 0.59)],
                  [(0, 1, 2, 3), (7, 6, 5, 4), (3, 2, 6, 7), (1, 0, 4, 5)], red, "cloth")
            m.raw([ring(a0, 0.34), ring(a1, 0.34), ring(a1, 0.34, 0.3), ring(a0, 0.34, 0.3)], [(0, 1, 2, 3), (3, 2, 1, 0)], red, "cloth")
        m.tube([(-0.82, 0.9, side * 0.34), (-0.8, 1.9, side * 0.33)], 0.022, dark)
        m.tube([(-0.02, 0.95, side * 0.32), (-0.06, 1.9, side * 0.33)], 0.02, dark)
        m.box((-0.12, 0.42, side * 0.36), (0.3, 0.025, 0.2), steel, bevel=0.005)
        m.box((-0.1, 0.28, side * 0.42), (0.18, 0.02, 0.1), steel, bevel=0)
        m.tube([(-0.02, 0.42, side * 0.44), (-0.02, 0.28, side * 0.44)], 0.01, dark, 4)
    m.box((-0.43, 1.93, 0), (0.98, 0.05, 0.84), "ded8c8", "cloth", bevel=0.03)
    m.box((0.25, 0.55, 0), (1.5, 0.22, 0.26), "3b3d3f", bevel=0.03)
    m.box((-0.45, 0.55, 0), (0.42, 0.34, 0.5), "3b3d3f", bevel=0.05)
    m.tube([(-0.45, 0.5, -0.62), (-0.45, 0.5, 0.62)], 0.06, dark, 10)
    m.tube([(0.82, 0.32, -0.42), (0.82, 0.38, 0), (0.82, 0.32, 0.42)], 0.04, dark, 8)
    m.tube([(0.7, 1.08, 0.13), (0.7, 1.26, 0.13)], 0.045, steel, 10)
    m.tube([(0.7, 1.26, 0.13), (0.7, 1.56, 0.13), (0.67, 1.62, 0.13)], 0.026, "4a4744", 10)
    m.box((0.02, 0.95, 0), (0.1, 0.3, 0.4), dark, bevel=0.03)
    m.tube([(0.0, 1.08, 0), (-0.13, 1.18, 0)], 0.014, dark)
    m.tube([(-0.13 - 0.06 * math.sin(a), 1.18 + 0.12 * math.sin(a), 0.14 * math.cos(a)) for a in np.linspace(0, math.tau, 21)[:-1]], 0.011, "17181a", 6, closed=True)
    m.box((-0.5, 0.8, 0), (0.34, 0.08, 0.36), "1f2022", bevel=0.03)
    m.box((-0.68, 0.98, 0), (0.07, 0.34, 0.34), "1f2022", bevel=0.03)
    cast = {spec["name"]: spec for spec in PEOPLE}
    m.join(seated(cast["flatcap"], ["4b6a86", "3d4552", "dba17c", "c9a45a", "b9893f"], 0.15), (-0.5, 0.585, 0), math.pi / 2)
    m.tube([(-0.8, 0.5, 0), (-1.0, 0.45, 0)], 0.035, dark, 8)
    m.box((-1.1, 0.55, 0), (0.5, 0.07, 0.09), "2c5377", "cloth", bevel=0.015)
    for z in (-0.3, 0.3):
        m.tube([(-0.7, 0.5, z * 0.7), (-1.4, 0.55, z)], 0.025, "2c5377", 6, "cloth")
    m.box((-1.42, 0.57, 0), (0.12, 0.12, 3.0), "2c5377", "cloth", bevel=0.02)
    return m


def plough():
    m = Model()
    m.box((0.12, 0.44, 0), (0.09, 0.09, 0.94), "2c5377", "cloth", bevel=0.015)
    for k in range(4):
        z = -0.36 + k * 0.24
        m.tube([(0.1, 0.44, z), (0.02, 0.4, z), (-0.04, 0.24, z), (0.03, 0.1, z)], 0.02, "3a3c3e", 6)
        verts, faces, n = [], [], 7
        for i in range(n):
            t = i / (n - 1)
            for j in range(4):
                q = j / 3
                verts.append((0.09 - 0.26 * t - 0.05 * q * t, 0.0 + 0.23 * q, z - 0.05 + 0.17 * t * t + 0.06 * q * t))
        for i in range(n - 1):
            for j in range(3):
                f = (i * 4 + j, i * 4 + j + 1, i * 4 + j + 5, i * 4 + j + 4)
                faces += [f, f[::-1]]
        m.raw(verts, faces, "b4b7b8", "cloth")
    return m


def boards(m, x0, x1, y0, top, z, color, turn=0.0, wide=0.24, holes=()):
    c, s = math.cos(turn), math.sin(turn)
    count = max(1, round((x1 - x0) / wide))
    step = (x1 - x0) / count
    for k in range(count):
        x = x0 + (k + 0.5) * step
        spans = [(y0, top(x))]
        for hx0, hx1, hy0, hy1 in holes:
            if hx0 < x < hx1:
                spans = [(y0, hy0), (hy1, top(x))]
        for a, b in spans:
            if b - a > 0.02:
                cuts = max(1, round((b - a) / 0.8))
                tint = shade_of(color, 0.78, 1.1)
                for q in range(cuts):
                    ya, yb = a + (b - a) * q / cuts, a + (b - a) * (q + 1) / cuts
                    depth = random.uniform(0.045, 0.06)
                    m.box((x * c + z * s, (ya + yb) / 2, z * c - x * s), (step * 0.965, yb - ya, depth), tint, bevel=0, turn=(0, turn, 0))


def roof(m, wide, deep, base, peak, over, color, ridged):
    run, up = deep / 2 + over, peak * (deep / 2 + over) / (deep / 2)
    slope = math.hypot(run, up)
    lean = math.atan2(up, run)
    top = base + peak + 0.07
    for side in (-1, 1):
        if ridged:
            count = round((wide + 0.7) / 0.2)
            for k in range(count):
                x = -wide / 2 - 0.35 + (k + 0.5) * (wide + 0.7) / count
                tint = shade_of(color, 0.86, 1.1)
                m.box((x, top - up / 2, side * run / 2), ((wide + 0.7) / count * 0.98, 0.035, slope), tint, bevel=0, turn=(side * lean, 0, 0))
                m.box((x, top - up / 2 + 0.028, side * run / 2), (0.05, 0.05, slope), tint, bevel=0, turn=(side * lean, 0, 0))
        else:
            rows = round(slope / 0.24)
            for r in range(rows):
                t = (r + 0.5) / rows
                count = round((wide + 0.6) / 0.3)
                for k in range(count):
                    x = -wide / 2 - 0.3 + (k + (0.5 if r % 2 else 0.25)) * (wide + 0.6) / count
                    m.box((x, top - up * t + 0.03, side * run * t), (0.285, 0.045, 0.3), shade_of(color, 0.72, 1.15), bevel=0, turn=(side * (lean - 0.09), 0, 0))
    m.box((0, top + 0.05, 0), (wide + 0.72, 0.09, 0.2), shade_of(color, 0.8, 0.8), bevel=0.02)


def shed(wide, deep, tall, peak, color, holes):
    m = Model()
    gable = lambda x: tall + peak * (1 - abs(x) / (deep / 2)) - 0.03
    boards(m, -wide / 2, wide / 2, 0.25, lambda x: tall, deep / 2, color, holes=holes)
    boards(m, -wide / 2, wide / 2, 0.25, lambda x: tall, deep / 2, color, math.pi)
    for turn in (math.pi / 2, -math.pi / 2):
        boards(m, -deep / 2, deep / 2, 0.25, gable, wide / 2, color, turn)
    m.box((0, 0.13, 0), (wide + 0.12, 0.26, deep + 0.12), "8d8779")
    m.box((0, tall / 2, 0), (wide - 0.12, tall - 0.1, deep - 0.12), "17120f", bevel=0)
    return m


def barn():
    m = shed(9, 6, 3.4, 2.5, "8f2d22", [(-1.3, 1.3, 0.2, 2.75), (-3.7, -2.7, 1.4, 2.4), (2.7, 3.7, 1.4, 2.4)])
    trim = "e6dfcf"
    roof(m, 9, 6, 3.4, 2.5, 0.4, "6c7074", True)
    for side in (-1, 1):
        boards(m, side * 0.66 - 0.6, side * 0.66 + 0.6, 0.27, lambda x: 2.6, 3.06, "7a251c", wide=0.2)
        x = side * 0.66
        for y in (0.36, 1.45, 2.52):
            m.box((x, y, 3.11), (1.2, 0.13, 0.05), trim, bevel=0.01)
        for dx in (-0.54, 0.54):
            m.box((x + dx, 1.44, 3.11), (0.12, 2.3, 0.05), trim, bevel=0.01)
        for y in (0.9, 1.98):
            m.box((x, y, 3.105), (0.1, 1.42, 0.04), trim, bevel=0.01, turn=(0, 0, 0.76 * side))
        m.box((side * 4.5, 1.82, 3.02), (0.16, 3.1, 0.14), trim, bevel=0.01)
        m.box((side * 4.5, 1.82, -3.02), (0.16, 3.1, 0.14), trim, bevel=0.01)
        w = side * 3.2
        m.box((w, 1.9, 3.0), (0.9, 0.9, 0.03), "ffffff", "glass", 0)
        for bar in ((w, 1.38, 1.14, 0.1), (w, 2.42, 1.14, 0.1), (w - 0.52, 1.9, 0.1, 1.1), (w + 0.52, 1.9, 0.1, 1.1), (w, 1.9, 0.05, 1.0), (w, 1.9, 1.0, 0.05)):
            m.box((bar[0], bar[1], 3.05), (bar[2], bar[3], 0.06), trim, bevel=0.008)
    m.box((0, 2.86, 3.1), (3.1, 0.1, 0.1), "3a3c3e")
    m.box((0, 4.3, 0.0), (9.06, 0.001, 0.001), trim, bevel=0)
    return m


def silo():
    m = Model()
    for x, tall in ((0, 6.6), (2.35, 5.3)):
        rings = []
        for k in range(int(tall / 0.16) + 1):
            rings += [(1.0, k * 0.16), (1.018, k * 0.16 + 0.08)]
        m.lathe((x, 0, 0), rings, "a9adad", 28, "cloth")
        m.lathe((x, tall, 0), [(1.05, 0.0), (1.03, 0.1), (0.8, 0.42), (0.4, 0.66), (0.16, 0.72), (0.15, 0.85), (0.02, 0.88)], "8c9193", 28, "cloth")
        for k in range(1, 5):
            m.ring((x, tall * k / 5, 0), 1.03, 0.022, "6f7476", count=28)
        for z in (-0.13, 0.13):
            m.tube([(x + z, 0.1, 1.09), (x + z, tall, 1.09)], 0.014, "5a5e60", 4)
        for k in range(int(tall / 0.25)):
            m.tube([(x - 0.13, 0.25 + k * 0.25, 1.09), (x + 0.13, 0.25 + k * 0.25, 1.09)], 0.01, "5a5e60", 4)
    return m


def cottage():
    m = Model()
    wide, deep, tall, peak = 5.4, 4.2, 2.7, 2.0
    stone = "cfc6b2"
    for face, (length, z, turn) in enumerate(((wide, deep / 2, 0), (wide, deep / 2, math.pi), (deep, wide / 2, math.pi / 2), (deep, wide / 2, -math.pi / 2))):
        c, s = math.cos(turn), math.sin(turn)
        y, row = 0.0, 0
        while y < tall + (peak if face > 1 else 0):
            high = 0.21
            limit = length / 2 if y < tall else length / 2 * max(0, 1 - (y + high - tall) / peak)
            x = -limit
            while x < limit - 0.03:
                w = min(random.uniform(0.28, 0.58), limit - x)
                mid = x + w / 2
                gap = face == 0 and ((abs(mid) < 0.55 and y < 1.75) or (abs(abs(mid) - 1.65) < 0.52 and 0.95 < y + high / 2 < 2.0))
                if not gap:
                    m.box((mid * c + z * s, y + high / 2, z * c - mid * s), (max(0.03, w - 0.02), high - 0.018, 0.12 + random.uniform(-0.012, 0.018)), shade_of(stone, 0.74, 1.08), bevel=0, turn=(0, turn, 0))
                x += w
            y += high
            row += 1
    m.box((0, tall / 2, 0), (wide - 0.05, tall, deep - 0.05), "9d9584", bevel=0)
    roof(m, wide, deep, tall, peak, 0.35, "85503a", False)
    m.box((0, 0.9, deep / 2 + 0.03), (0.92, 1.72, 0.06), "2f5747", "cloth", bevel=0.01)
    for x in (-0.22, 0.22):
        for y in (0.5, 1.2):
            m.box((x, y, deep / 2 + 0.07), (0.32, 0.55, 0.03), "294c3e", "cloth", bevel=0.012)
    m.lathe((0.36, 0.86, deep / 2 + 0.1), [(0.0, 0), (0.03, 0.01), (0.03, 0.04), (0.0, 0.05)], "c4a052", 8)
    m.box((0, 1.82, deep / 2 + 0.05), (1.3, 0.16, 0.14), "a89f8c")
    m.box((0, 0.05, deep / 2 + 0.3), (1.3, 0.12, 0.5), "a39b8a")
    for side in (-1, 1):
        x = side * 1.65
        m.box((x, 1.48, deep / 2 + 0.0), (0.94, 0.98, 0.03), "ffffff", "glass", 0)
        for bx, by, bw, bh in ((x, 0.98, 1.08, 0.07), (x, 1.98, 1.08, 0.07), (x - 0.5, 1.48, 0.07, 1.0), (x + 0.5, 1.48, 0.07, 1.0), (x, 1.48, 0.04, 1.0), (x, 1.48, 1.0, 0.04)):
            m.box((bx, by, deep / 2 + 0.04), (bw, bh, 0.07), "ece7db", bevel=0.008)
        m.box((x, 0.88, deep / 2 + 0.14), (1.1, 0.16, 0.2), "6d4a30")
        for k in range(16):
            fx, fz = x + random.uniform(-0.5, 0.5), deep / 2 + 0.14 + random.uniform(-0.08, 0.1)
            m.lathe((fx, 0.95 + random.uniform(0, 0.08), fz), [(0.0, 0), (0.05, 0.02), (0.04, 0.06), (0.0, 0.07)], random.choice(["c23b32", "d98aa3", "f0e6d4", "4f7a3c", "4f7a3c"]), 6)
    for y in np.arange(3.7, 5.35, 0.16):
        m.box((1.6, y, -0.5), (0.62, 0.145, 0.5), shade_of("8c4f3b", 0.8, 1.1), bevel=0.006)
    m.box((1.6, 5.4, -0.5), (0.74, 0.1, 0.62), "8b8577")
    m.lathe((1.6, 5.44, -0.5), [(0.13, 0), (0.15, 0.04), (0.12, 0.3), (0.14, 0.33)], "a8593f", 12)
    return m


def bale():
    m = Model()
    for k in range(230):
        a = k * math.tau / 230 + random.uniform(-0.01, 0.01)
        r = 0.715 + random.uniform(-0.012, 0.018)
        m.box((random.uniform(-0.12, 0.12) if k % 2 else 0, r * math.sin(a), r * math.cos(a)), (random.uniform(0.7, 1.08), 0.02, 0.02), shade_of("cfa95a", 0.62, 1.12), bevel=0, turn=(-a + random.uniform(-0.12, 0.12), random.uniform(-0.03, 0.03), random.uniform(-0.03, 0.03)))
    m.tube([(-0.53, 0, 0), (0.53, 0, 0)], 0.708, "a8823f", 40)
    for end in (-1, 1):
        for ring in range(1, 9):
            r = ring * 0.085
            count = 10 + ring * 4
            for k in range(count):
                a = (k + random.random() * 0.6) * math.tau / count
                m.box((end * (0.535 + random.uniform(0, 0.022)), r * math.sin(a), r * math.cos(a)), (0.03, math.tau * r / count * 1.25, 0.09), shade_of("c9a255", 0.55, 1.15), bevel=0, turn=(-a, 0, 0))
    lifted = Model()
    lifted.join(m, (0, 0.72, 0))
    return lifted


def fence():
    m = Model()
    m.box((-0.95, 0.42, 0), (0.12, 0.86, 0.12), "8a7a64", bevel=0.012, turn=(0.02, 0.1, 0.02))
    for y in (0.3, 0.66):
        m.box((0, y, 0.07), (2.0, 0.12, 0.045), shade_of("93836c"), bevel=0.008, turn=(0, 0, random.uniform(-0.012, 0.012)))
    return m


bpy.ops.wm.read_factory_settings(use_empty=True)
shelf = {"tractor": tractor(), "wheel_big": tyre(0.5, 0.3, 15, "d3ab2f"), "wheel_small": tyre(0.3, 0.19, 12, "d3ab2f"), "plough": plough(),
         "barn": barn(), "silo": silo(), "cottage": cottage(), "bale": bale(), "fence": fence()}
things = [finish(name, model) for name, model in shelf.items()]
out = os.path.join(ROOT, "public/models/farm.glb")
bpy.ops.export_scene.gltf(filepath=out, export_format="GLB", export_yup=True, export_animations=False, export_texcoords=False,
                          export_vertex_color="ACTIVE", export_active_vertex_color_when_no_material=True)
shrink(out)
print("MODEL bytes", os.path.getsize(out))

if option("--preview"):
    for name in ("solid", "cloth", "glass"):
        material = bpy.data.materials[name]
        material.use_nodes = True
        surface = next(n for n in material.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
        source = material.node_tree.nodes.new("ShaderNodeVertexColor")
        source.layer_name = "Color"
        surface.inputs["Roughness"].default_value = {"solid": 0.8, "cloth": 0.3, "glass": 0.05}[name]
        if name == "glass":
            surface.inputs["Base Color"].default_value = (0.02, 0.03, 0.04, 1)
        else:
            material.node_tree.links.new(source.outputs["Color"], surface.inputs["Base Color"])
    spots = {"tractor": (-2.2, -9, 0), "barn": (-5, 3, 0), "silo": (2.2, 3, 0), "cottage": (8.6, 2, 0), "bale": (2.4, -7, 0), "fence": (5, -5, 0), "wheel_big": (-2.65, -9.55, 0.5), "wheel_small": (-1.38, -9.45, 0.3), "plough": (-4.0, -9, 0)}
    for thing in things:
        thing.location = spots[thing.name]
    scene = bpy.context.scene
    floor = bpy.data.meshes.new("floor")
    floor.from_pydata([(-90, -90, 0), (90, -90, 0), (90, 90, 0), (-90, 90, 0)], [], [(0, 1, 2, 3)])
    scene.collection.objects.link(bpy.data.objects.new("floor", floor))
    sun = bpy.data.objects.new("sun", bpy.data.lights.new("sun", "SUN"))
    sun.data.energy, sun.data.angle = 4, 0.02
    sun.rotation_euler = (math.radians(50), 0, math.radians(-35))
    scene.collection.objects.link(sun)
    scene.world = bpy.data.worlds.new("w")
    scene.world.use_nodes = True
    scene.world.node_tree.nodes["Background"].inputs[0].default_value = (0.6, 0.75, 0.95, 1)
    camera = bpy.data.objects.new("camera", bpy.data.cameras.new("camera"))
    camera.data.lens = 50
    camera.location, camera.rotation_euler = (0.5, -22, 4), (math.radians(82), 0, 0)
    scene.collection.objects.link(camera)
    scene.camera = camera
    scene.render.engine = "CYCLES"
    scene.cycles.samples = 40
    scene.render.resolution_x, scene.render.resolution_y = 2000, 1000
    scene.view_settings.view_transform = "AgX"
    scene.render.filepath = os.path.abspath(option("--preview"))
    bpy.ops.render.render(write_still=True)
