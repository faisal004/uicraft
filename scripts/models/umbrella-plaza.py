"""Models the cafés and street furniture around the Umbrella QR plaza: public/models/umbrella-plaza.glb.

  /Applications/Blender.app/Contents/MacOS/Blender -b -P scripts/models/umbrella-plaza.py
  ... -- --preview sheet.png

Same space as the people: a person is 1 tall, y is up, and +z faces the plaza.
Materials are named solid, cloth, glass and glow, and the craft swaps in its own.
"""
import math
import os
import random

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

HERE = os.path.dirname(os.path.abspath(__file__))
exec(open(os.path.join(HERE, "umbrella-people.py")).read().split("# --- export")[0])
random.seed(7)
MATERIALS = ["solid", "cloth", "glass", "glow"]
tone = lambda h: tuple(((int(h[i:i + 2], 16) / 255 + 0.055) / 1.055) ** 2.4 for i in (0, 2, 4))


class Model:
    def __init__(self):
        self.verts, self.faces, self.colors, self.kinds = [], [], [], []

    def raw(self, verts, faces, color, kind="solid"):
        base = len(self.verts)
        self.verts += [tuple(v) for v in verts]
        self.faces += [tuple(base + i for i in f) for f in faces]
        paint = color if isinstance(color, list) else [tone(color)] * len(faces)
        self.colors += paint
        self.kinds += [kind] * len(faces)

    def take(self, bm, color, kind="solid"):
        bm.verts.ensure_lookup_table()
        bm.verts.index_update()
        self.raw([v.co[:] for v in bm.verts], [[v.index for v in f.verts] for f in bm.faces], color, kind)
        bm.free()

    def box(self, center, size, color, kind="solid", bevel=0.008, turn=(0, 0, 0)):
        bm = bmesh.new()
        bmesh.ops.create_cube(bm, size=1)
        bmesh.ops.scale(bm, vec=size, verts=bm.verts)
        if bevel:
            bmesh.ops.bevel(bm, geom=bm.edges, offset=min(bevel, min(size) * 0.3), segments=1, affect="EDGES")
        x, y, z = (Matrix.Rotation(a, 4, n) for a, n in zip(turn, "XYZ"))
        bmesh.ops.transform(bm, matrix=Matrix.Translation(center) @ y @ x @ z, verts=bm.verts)
        self.take(bm, color, kind)

    def tube(self, points, radius, color, sides=6, kind="solid", closed=False):
        pts = [Vector(p) for p in points]
        radii = radius if isinstance(radius, (list, tuple)) else [radius] * len(pts)
        verts, faces, side = [], [], None
        for i, p in enumerate(pts):
            ahead = pts[(i + 1) % len(pts)] if closed or i + 1 < len(pts) else p
            behind = pts[i - 1] if closed or i else p
            way = (ahead - behind).normalized()
            if side is None:
                side = way.cross(Vector((0.13, 0.2, 0.97)) if abs(way.z) < 0.9 else Vector((1, 0, 0))).normalized()
            side = (side - way * side.dot(way)).normalized()
            up = way.cross(side)
            verts += [p + (side * math.cos(a) + up * math.sin(a)) * radii[i] for a in (k * math.tau / sides for k in range(sides))]
        for i in range(len(pts) if closed else len(pts) - 1):
            j = (i + 1) % len(pts)
            faces += [(i * sides + k, i * sides + (k + 1) % sides, j * sides + (k + 1) % sides, j * sides + k) for k in range(sides)]
        if not closed:
            faces += [tuple(range(sides))[::-1], tuple((len(pts) - 1) * sides + k for k in range(sides))]
        self.raw(verts, faces, color, kind)

    def lathe(self, center, profile, color, sides=18, kind="solid"):
        x, y, z = center
        verts = [(x + r * math.cos(k * math.tau / sides), y + h, z + r * math.sin(k * math.tau / sides)) for r, h in profile for k in range(sides)]
        faces = [(i * sides + k, (i + 1) * sides + k, (i + 1) * sides + (k + 1) % sides, i * sides + (k + 1) % sides) for i in range(len(profile) - 1) for k in range(sides)]
        faces += [tuple(range(sides)), tuple((len(profile) - 1) * sides + k for k in range(sides))[::-1]]
        self.raw(verts, faces, color, kind)

    def ring(self, center, radius, thick, color, axis="y", count=20, sides=5, kind="solid"):
        x, y, z = center
        spot = {"y": lambda c, s: (x + c, y, z + s), "x": lambda c, s: (x, y + s, z + c), "z": lambda c, s: (x + c, y + s, z)}[axis]
        self.tube([spot(radius * math.cos(k * math.tau / count), radius * math.sin(k * math.tau / count)) for k in range(count)], thick, color, sides, kind, True)

    def join(self, other, at=(0, 0, 0), turn=0.0):
        c, s = math.cos(turn), math.sin(turn)
        base = len(self.verts)
        self.verts += [(x * c + z * s + at[0], y + at[1], z * c - x * s + at[2]) for x, y, z in other.verts]
        self.faces += [tuple(base + i for i in f) for f in other.faces]
        self.colors += other.colors
        self.kinds += other.kinds


def seated(spec, palette, reach):
    spec = {k: v for k, v in spec.items() if k != "bag"}
    verts, tris, normal, region, shade, weights = build(spec, 0.24)
    joints = {"thigh": HIP, "shin": KNEE, "foot": ANKLE, "upper": SHOULDER, "fore": ELBOW, "hand": WRIST}
    angles = {"thigh": -1.5, "shin": 0.06, "foot": 0.0, "upper": -0.42 - 0.2 * reach, "fore": -1.45 - 0.55 * reach, "hand": -1.4 - 0.5 * reach}

    def spin(p, a):
        c, s = math.cos(a), math.sin(a)
        return np.stack([p[..., 0], c * p[..., 1] - s * p[..., 2], s * p[..., 1] + c * p[..., 2]], -1)

    out = verts * weights[:, 0:1]
    out += (V(0, 0.865, -0.01) + spin(verts - V(0, 0.865, -0.01), 0.12)) * weights[:, 1:2]
    for letter, side in (("L", 1), ("R", -1)):
        for chain in (("thigh", "shin", "foot"), ("upper", "fore", "hand")):
            at = V(*joints[chain[0]]) * V(side, 1, 1)
            for i, part in enumerate(chain):
                rest = V(*joints[part]) * V(side, 1, 1)
                if i:
                    before = V(*joints[chain[i - 1]]) * V(side, 1, 1)
                    at = at + spin(rest - before, angles[chain[i - 1]])
                out += (at + spin(verts - rest, angles[part])) * weights[:, [BONES.index(part + letter)]]
    colors = [tone(c) for c in palette] + [tone("1b1614"), tone("e8e4dc")]
    body = Model()
    body.raw(out + V(0, -0.235, 0), tris.tolist(), [[tuple(np.array(colors[int(region[i])]) * shade[i]) for i in t] for t in tris])
    return body


def chair(color):
    m = Model()
    m.lathe((0, 0.255, 0), [(0.105, 0), (0.112, 0.006), (0.112, 0.014), (0.1, 0.02)], "b98f5f", 16)
    m.ring((0, 0.25, 0), 0.105, 0.007, color, count=16)
    for x, z in ((0.075, 0.08), (-0.075, 0.08)):
        m.tube([(x, 0.25, z), (x * 1.18, 0, z * 1.25)], 0.0068, color)
    hoop_points = [(0.085 * math.cos(a), 0.40 + 0.12 * math.sin(a), -0.115 - 0.03 * math.sin(a)) for a in np.linspace(0, math.pi, 9)]
    m.tube([(0.115, 0, -0.12), (0.09, 0.25, -0.085)] + hoop_points + [(-0.09, 0.25, -0.085), (-0.115, 0, -0.12)], 0.0075, color)
    m.tube([(0.052 * math.cos(a), 0.37 + 0.105 * math.sin(a), -0.112 - 0.026 * math.sin(a)) for a in np.linspace(0, math.pi, 8)], 0.005, color)
    m.tube([(0.088, 0.36, -0.105), (-0.088, 0.36, -0.105)], 0.005, color)
    return m


def table():
    m = Model()
    m.lathe((0, 0.425, 0), [(0.19, 0), (0.198, 0.005), (0.198, 0.015), (0.192, 0.019)], "e9e4da", 24)
    m.ring((0, 0.434, 0), 0.198, 0.006, "8d7a55", count=24)
    m.tube([(0, 0.03, 0), (0, 0.425, 0)], 0.014, "23282b", 8)
    for k in range(3):
        a = k * math.tau / 3 + 0.4
        m.tube([(0, 0.09, 0), (0.07 * math.cos(a), 0.06, 0.07 * math.sin(a)), (0.14 * math.cos(a), 0.006, 0.14 * math.sin(a))], 0.01, "23282b")
    for a, r in ((0.7, 0.1), (3.6, 0.11)):
        x, z = r * math.cos(a), r * math.sin(a)
        m.lathe((x, 0.444, z), [(0.012, 0), (0.034, 0.003), (0.036, 0.006), (0.012, 0.006)], "f4f1ea", 12)
        m.lathe((x, 0.449, z), [(0.012, 0), (0.019, 0.01), (0.021, 0.026), (0.018, 0.026)], "f4f1ea", 12)
        m.lathe((x, 0.47, z), [(0.017, 0), (0.017, 0.001), (0.001, 0.001)], "4a2c18", 10)
    m.lathe((-0.02, 0.444, -0.02), [(0.016, 0), (0.02, 0.02), (0.01, 0.04), (0.012, 0.05)], "7f9aa0", 10)
    for k in range(5):
        a = k * math.tau / 5
        m.tube([(-0.02, 0.49, -0.02), (-0.02 + 0.018 * math.cos(a), 0.54, -0.02 + 0.018 * math.sin(a))], 0.002, "55703f", 3)
        m.lathe((-0.02 + 0.018 * math.cos(a), 0.537, -0.02 + 0.018 * math.sin(a)), [(0.003, 0), (0.012, 0.006), (0.008, 0.014)], ["c94f3d", "e3b04b", "f0ead9"][k % 3], 7)
    return m


def parasol():
    m = Model()
    m.lathe((0, 0, 0), [(0.13, 0), (0.13, 0.03), (0.04, 0.05), (0.03, 0.09)], "4a4d4f", 18)
    m.tube([(0, 0.05, 0), (0, 1.52, 0)], 0.013, "a67c4e", 8)
    ribs, reach = 8, 0.82
    for k in range(ribs):
        a, b = (k * math.tau / ribs, (k + 1) * math.tau / ribs)
        steps = [0, 0.35, 0.7, 1]
        verts, faces = [], []
        for t in steps:
            for u in (0, 0.5, 1):
                angle = a + (b - a) * u
                r = reach * t * (1 if u != 0.5 else 0.945)
                verts.append((r * math.cos(angle), 1.5 - 0.3 * t ** 1.3 - (0.015 if u == 0.5 else 0) * t, r * math.sin(angle)))
        verts += [(v[0], v[1] - 0.075, v[2]) for v in verts[-3:]]
        for row in range(4):
            for col in range(2):
                i = row * 3 + col
                faces.append((i, i + 1, i + 4, i + 3))
        m.raw(verts, faces, "ffffff" if k % 2 else "d8d4ca", "cloth")
        m.tube([(0.02 * math.cos(a), 1.44, 0.02 * math.sin(a)), (reach * 0.97 * math.cos(a), 1.19, reach * 0.97 * math.sin(a))], 0.005, "a67c4e", 4)
    return m


def cafe(sitters, brick, frame):
    m = Model()
    wide, deep, tall = 7.0, 2.4, 2.75
    m.box((0, 0.06, 0.1), (wide + 0.3, 0.12, deep + 0.5), "a8a39a")
    m.box((0, tall / 2, -deep / 2 + 0.05), (wide, tall, 0.1), brick)
    for x in (-wide / 2 + 0.05, wide / 2 - 0.05):
        m.box((x, tall / 2, 0), (0.1, tall, deep), brick)
    for y in np.arange(0.2, tall - 0.1, 0.17):
        for x in (-wide / 2, wide / 2):
            m.box((x, y, 0), (0.012, 0.012, deep), "8d8a84", bevel=0)
    m.box((0, tall - 0.02, 0), (wide + 0.24, 0.12, deep + 0.24), "d9d3c6", bevel=0.02)
    m.box((0, tall + 0.1, 0), (wide + 0.36, 0.09, deep + 0.36), "c9c2b4", bevel=0.02)
    m.box((0, tall + 0.17, 0), (wide + 0.1, 0.08, deep + 0.1), "565b5f")
    m.box((1.9, tall + 0.36, -0.3), (0.6, 0.35, 0.45), "8f9496")
    m.tube([(-2.2, tall + 0.2, -0.5), (-2.2, tall + 0.6, -0.5), (-2.2, tall + 0.66, -0.4)], 0.07, "777c7f", 10)
    front = deep / 2
    m.box((0, 2.32, front), (wide, 0.72, 0.12), frame)
    m.box((0, 0.24, front), (wide, 0.36, 0.1), frame)
    for x in np.linspace(-wide / 2 + 0.09, wide / 2 - 0.09, 8):
        m.box((x, 1.1, front + 0.01), (0.11, 2.1, 0.13), frame)
    for i, x in enumerate(np.linspace(-3.0, 3.0, 7)):
        if i == 3:
            m.box((x, 1.02, front - 0.02), (0.82, 1.8, 0.05), frame)
            m.box((x, 1.2, front + 0.01), (0.58, 1.2, 0.03), "ffffff", "glass", 0)
            m.tube([(x + 0.33, 0.85, front + 0.05), (x + 0.33, 1.15, front + 0.05)], 0.013, "c9a45c")
            continue
        m.box((x, 1.18, front - 0.01), (0.84, 1.54, 0.03), "ffffff", "glass", 0)
        m.box((x, 1.56, front + 0.01), (0.84, 0.035, 0.05), frame)
        m.box((x, 0.24, front + 0.055), (0.66, 0.22, 0.02), frame)
        m.lathe((x, 1.36, front - 0.32), [(0.02, 0.14), (0.05, 0.1), (0.12, 0.0), (0.11, 0.0)], "33302c", 12)
        m.lathe((x, 1.31, front + 0.03), [(0.01, 0), (0.045, 0.025), (0.045, 0.055), (0.01, 0.08)], "ffe0a8", 10, "glow")
    drop, out, stripes = 0.52, 1.35, 28
    for k in range(stripes):
        a, b = (-wide / 2 + wide * k / stripes, -wide / 2 + wide * (k + 1) / stripes)
        y0, y1 = 2.02, 2.02 - drop
        rows = [(a, y0, front + 0.06), (b, y0, front + 0.06), (b, y0 - drop * 0.42, front + out * 0.5), (a, y0 - drop * 0.42, front + out * 0.5), (b, y1, front + out), (a, y1, front + out)]
        rows += [(b, y1 - 0.13, front + out + 0.01), ((a + b) / 2, y1 - 0.17, front + out + 0.01), (a, y1 - 0.13, front + out + 0.01)]
        m.raw(rows, [(0, 3, 2, 1), (3, 5, 4, 2), (5, 8, 7, 6, 4)], "ffffff" if k % 2 else "f6f0e4", "cloth" if k % 2 else "solid")
    for x in (-wide / 2 + 0.05, 0, wide / 2 - 0.05):
        m.tube([(x, 1.2, front + 0.08), (x, 1.5, front + out - 0.05)], 0.012, "2a2d2f")
    m.tube([(-wide / 2, 1.5, front + out - 0.01), (wide / 2, 1.5, front + out - 0.01)], 0.014, "2a2d2f")
    for x in np.linspace(-wide / 2 + 0.3, wide / 2 - 0.3, 9):
        m.lathe((x, 1.385, front + out - 0.08), [(0.006, 0.08), (0.026, 0.05), (0.03, 0.025), (0.004, 0)], "ffd592", 8, "glow")
    for x in (-wide / 2 - 0.02, wide / 2 + 0.02):
        m.lathe((x + 0.12 * np.sign(x), 1.7, front + 0.12), [(0.02, 0), (0.055, 0.03), (0.06, 0.17), (0.03, 0.2)], "ffe0a8", 10, "glow")
        m.lathe((x + 0.12 * np.sign(x), 1.9, front + 0.12), [(0.075, 0), (0.02, 0.06)], "23282b", 10)
    spots = [(-2.75, 2.0), (-1.55, 1.75), (1.35, 1.8), (2.65, 2.05), (-2.2, 3.05), (0.2, 3.1), (2.0, 3.15)]
    seat = 0
    for index, (x, z) in enumerate(spots):
        m.join(table(), (x, 0, z), index * 0.9)
        for k, a in enumerate((math.pi / 2 + 0.25 * math.sin(index * 5), -math.pi / 2 + 0.3 * math.sin(index * 3))):
            taken = sitters[seat % len(sitters)] if (index + k * 2) % 4 != 1 and seat < len(sitters) else None
            away = 0.33 if taken else 0.3
            sx, sz = x + away * math.sin(a), z + away * math.cos(a)
            m.join(chair("2c4a42" if frame != "7b2f2a" else "3a2b26"), (sx, 0, sz), a + math.pi)
            if taken:
                m.join(taken, (sx, 0, sz), a + math.pi)
                seat += 1
    for x, z in ((-2.2, 3.45), (0.2, 3.5), (2.0, 3.55)):
        m.join(parasol(), (x + 0.02, 0, z - 0.02 - 0.75))
    for x in (0.72, -0.72):
        m.lathe((x, 0.12, front + 0.3), [(0.1, 0), (0.14, 0.02), (0.16, 0.26), (0.17, 0.28), (0.14, 0.28)], "b5653f", 16)
    m.box((3.05, 0.33, 3.0), (0.34, 0.6, 0.02), "5b3d25", turn=(-0.2, -0.3, 0))
    m.box((3.053, 0.335, 3.012), (0.29, 0.52, 0.02), "20262a", turn=(-0.2, -0.3, 0), bevel=0)
    m.box((3.0, 0.33, 2.86), (0.34, 0.6, 0.02), "5b3d25", turn=(0.2, -0.3, 0))
    for row in range(5):
        m.box((3.056, 0.48 - row * 0.075, 3.022 + 0.0 - (0.48 - row * 0.075 - 0.33) * 0.2), (0.2 - 0.03 * (row % 3), 0.012, 0.012), "e9e4d6", turn=(-0.2, -0.3, 0), bevel=0)
    return m


def bench():
    m = Model()
    for k in range(4):
        m.box((0, 0.262, -0.1 + k * 0.062), (1.15, 0.022, 0.052), "9a6b3f", bevel=0.005)
    for k in range(3):
        m.box((0, 0.345 + k * 0.072, -0.155 - k * 0.02), (1.15, 0.055, 0.02), "9a6b3f", bevel=0.005, turn=(-0.27, 0, 0))
    for x in (-0.5, 0.5):
        m.tube([(x, 0, 0.12), (x, 0.13, 0.1), (x, 0.245, 0.11), (x, 0.245, -0.12), (x, 0.52, -0.205)], 0.015, "20282a", 6)
        m.tube([(x, 0.245, -0.1), (x, 0.12, -0.12), (x, 0, -0.18)], 0.015, "20282a", 6)
        m.tube([(x, 0.25, 0.115), (x, 0.36, 0.125), (x, 0.385, 0.08), (x, 0.385, -0.15)], 0.013, "20282a", 6)
    return m


def bicycle(color):
    m = Model()
    for z in (-0.3, 0.3):
        m.ring((0, 0.2, z), 0.19, 0.0105, "1b1c1d", "x", 28)
        m.ring((0, 0.2, z), 0.178, 0.005, "b9bdc0", "x", 28)
        m.tube([(-0.02, 0.2, z), (0.02, 0.2, z)], 0.014, "8b9094", 8)
        for k in range(12):
            a = k * math.tau / 12
            m.tube([(0.012 * (-1) ** k, 0.2, z), (0, 0.2 + 0.178 * math.sin(a), z + 0.178 * math.cos(a))], 0.0013, "c3c7ca", 3)
    crank, seat, head = (0, 0.17, -0.02), (0, 0.45, -0.12), (0, 0.44, 0.2)
    for a, b in ((crank, seat), (crank, (0, 0.38, 0.22)), ((0, 0.41, -0.105), head), (seat, (0, 0.2, -0.3)), (crank, (0, 0.2, -0.3)), ((0, 0.52, 0.185), (0, 0.2, 0.3))):
        m.tube([a, b], 0.0105, color, 7)
    m.tube([seat, (0, 0.52, -0.14)], 0.008, "9ea3a6")
    m.box((0, 0.535, -0.15), (0.075, 0.03, 0.15), "4b2f1e", bevel=0.012)
    m.tube([(-0.15, 0.555, 0.09), (-0.12, 0.575, 0.17), (0, 0.55, 0.2), (0.12, 0.575, 0.17), (0.15, 0.555, 0.09)], 0.0085, "9ea3a6")
    m.ring((0.02, 0.17, -0.02), 0.045, 0.006, "6c7174", "x", 14)
    m.tube([(0.03, 0.17, -0.02), (0.03, 0.1, 0.02), (0.07, 0.1, 0.02)], 0.006, "6c7174")
    m.tube([(-0.03, 0.17, -0.02), (-0.03, 0.24, -0.06), (-0.07, 0.24, -0.06)], 0.006, "6c7174")
    for k in range(4):
        m.ring((0, 0.42 + k * 0.035, 0.34), 0.075 + k * 0.009, 0.007, "b78a52", "y", 14, 4)
    m.lathe((0, 0.415, 0.34), [(0.075, 0), (0.075, 0.01)], "9a7040", 14)
    return m


def rack():
    m = Model()
    for x in (-0.5, 0, 0.5):
        m.tube([(x, 0, -0.18), (x, 0.36, -0.16), (x, 0.42, 0), (x, 0.36, 0.16), (x, 0, 0.18)], 0.016, "8e9599", 8)
    for x, color, turn in ((-0.42, "a83a30", 0.05), (0.09, "2f5d57", math.pi - 0.06), (0.6, "d5cdbb", 0.08)):
        m.join(bicycle(color), (x, 0, 0.02), turn)
    return m


def box_planter():
    m = Model()
    m.box((0, 0.17, 0), (1.3, 0.34, 0.42), "7c7f7c", bevel=0.02)
    m.box((0, 0.335, 0), (1.36, 0.05, 0.48), "8d908c", bevel=0.012)
    m.box((0, 0.35, 0), (1.2, 0.03, 0.34), "2d231b", bevel=0)
    return m


def bin_post():
    m = Model()
    m.lathe((0, 0, 0), [(0.11, 0), (0.12, 0.02), (0.13, 0.4), (0.14, 0.42), (0.12, 0.44), (0.05, 0.45)], "27433b", 16)
    for y in (0.08, 0.36):
        m.ring((0, y, 0), 0.13, 0.008, "b08d4a", count=18)
    return m


def flower_cart():
    m = Model()
    m.box((0, 0.42, 0), (1.5, 0.06, 0.7), "8a5f38")
    for z in (-0.33, 0.33):
        m.box((0, 0.5, z), (1.5, 0.12, 0.03), "2f5d57")
    for x in (-0.74, 0.74):
        m.box((x, 0.5, 0), (0.03, 0.12, 0.7), "2f5d57")
    for z in (-0.38, 0.38):
        m.ring((-0.25, 0.24, z), 0.23, 0.016, "6b4526", "z", 24)
        for k in range(8):
            a = k * math.tau / 8
            m.tube([(-0.25, 0.24, z), (-0.25 + 0.22 * math.cos(a), 0.24 + 0.22 * math.sin(a), z)], 0.008, "6b4526", 4)
    m.tube([(0.6, 0.4, 0.25), (0.6, 0, 0.25)], 0.018, "6b4526")
    m.tube([(0.6, 0.4, -0.25), (0.6, 0, -0.25)], 0.018, "6b4526")
    for x in (-0.7, 0.7):
        for z in (-0.3, 0.3):
            m.tube([(x, 0.45, z), (x, 1.35, z)], 0.014, "6b4526")
    stripes = 12
    for k in range(stripes):
        a, b = -0.85 + 1.7 * k / stripes, -0.85 + 1.7 * (k + 1) / stripes
        rows = [(a, 1.52, 0), (b, 1.52, 0), (a, 1.34, 0.5), (b, 1.34, 0.5), (a, 1.34, -0.5), (b, 1.34, -0.5), (a, 1.25, 0.5), (b, 1.25, 0.5), (a, 1.25, -0.5), (b, 1.25, -0.5)]
        m.raw(rows, [(0, 2, 3, 1), (4, 0, 1, 5), (2, 6, 7, 3), (8, 4, 5, 9)], "ffffff" if k % 2 else "f6f0e4", "cloth" if k % 2 else "solid")
    blooms = ["c9433a", "e4b23f", "f1e9dc", "d98aa3", "8d6bb0", "e07b3c"]
    for col in range(6):
        for row in range(2):
            x, z = -0.6 + col * 0.24, -0.16 + row * 0.32
            m.lathe((x, 0.45, z), [(0.06, 0), (0.08, 0.17), (0.085, 0.18), (0.06, 0.18)], ["8f9698", "b5653f"][(col + row) % 2], 10)
            color = blooms[(col * 2 + row * 3) % 6]
            for k in range(11):
                a, r = k * 2.4, 0.026 * math.sqrt(k)
                h = 0.74 + 0.05 * math.sin(k * 3.1) - r * 0.5
                px, pz = x + r * 1.35 * math.cos(a), z + r * 1.35 * math.sin(a)
                m.tube([(x + r * 0.4 * math.cos(a), 0.6, z + r * 0.4 * math.sin(a)), (px, h, pz)], 0.004, "4c6b3a", 3)
                m.lathe((px, h - 0.005, pz), [(0.006, 0), (0.026, 0.012), (0.024, 0.026), (0.008, 0.032)], color, 6)
    return m


def pigeon(part):
    m = Model()
    if part == "body":
        rows = [(-0.085, 0.004, 0.0), (-0.06, 0.016, 0.004), (-0.03, 0.027, 0.004), (0.005, 0.031, 0.002), (0.035, 0.026, 0.008), (0.055, 0.016, 0.026), (0.062, 0.014, 0.045), (0.07, 0.0135, 0.057), (0.082, 0.009, 0.06), (0.094, 0.002, 0.056)]
        m.tube([(0, 0.06 + y, z) for z, r, y in rows], [r for z, r, y in rows], "7f8791", 9)
        m.tube([(0, 0.088, 0.047), (0, 0.108, 0.06)], [0.0172, 0.0152], "4d6b62", 9)
        for x in (-0.011, 0.011):
            m.tube([(x, 0.035, 0.004), (x, 0.004, 0.006), (x, 0.002, 0.022)], 0.0025, "b4543f", 4)
    else:
        m.raw([(0, 0, 0.035), (0.055, 0.004, 0.03), (0.125, 0, -0.005), (0.1, -0.002, -0.03), (0.05, 0, -0.045), (0, 0, -0.045)], [(0, 1, 4, 5), (1, 2, 3, 4)], ["8b939d"][0])
    return m


def finish(name, model):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(to_blender(np.array(model.verts)).tolist(), [], model.faces)
    for kind in MATERIALS:
        mesh.materials.append(bpy.data.materials.get(kind) or bpy.data.materials.new(kind))
    mesh.polygons.foreach_set("material_index", [MATERIALS.index(k) for k in model.kinds])
    mesh.polygons.foreach_set("use_smooth", [True] * len(model.faces))
    mesh.update()
    mesh.set_sharp_from_angle(angle=math.radians(38))
    tree = BVHTree.FromPolygons([v.co[:] for v in mesh.vertices], [p.vertices[:] for p in mesh.polygons])
    rays = []
    for k in range(20):
        z = 1 - (k + 0.5) / 20
        rays.append(Vector((math.sqrt(1 - z * z) * math.cos(k * 2.39996), math.sqrt(1 - z * z) * math.sin(k * 2.39996), z)))
    layer = mesh.color_attributes.new("Color", "FLOAT_COLOR", "CORNER")
    normals = [tuple(n.vector) for n in mesh.corner_normals]
    known = {}
    for poly, color, kind in zip(mesh.polygons, model.colors, model.kinds):
        for place, corner in enumerate(poly.loop_indices):
            spot = mesh.loops[corner].vertex_index
            key = (spot, *(round(n, 2) for n in normals[corner]))
            shade = known.get(key, 1.0)
            if kind in ("solid", "cloth") and key not in known:
                normal = Vector(normals[corner])
                turn = Vector((0, 0, 1)).rotation_difference(normal)
                at = mesh.vertices[spot].co.lerp(poly.center, 0.04) + normal * 0.004
                shut = 0.0
                for ray in rays:
                    way = turn @ ray
                    hit = tree.ray_cast(at, way, 0.7)[3]
                    if hit is None and way.z < 0:
                        hit = at.z / max(1e-4, -way.z)
                    if hit is not None and hit < 0.7:
                        shut += 1 - hit / 0.7
                shade = known[key] = 1 - 0.85 * shut / len(rays)
            tint = color[place] if isinstance(color[0], tuple) else color
            layer.data[corner].color = [c * shade for c in tint] + [1]
    mesh.color_attributes.active_color = layer
    mesh.color_attributes.render_color_index = 0
    thing = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(thing)
    print("MODEL", name, "tris", sum(len(f) - 2 for f in model.faces), flush=True)
    return thing


bpy.ops.wm.read_factory_settings(use_empty=True)
cast = {spec["name"]: spec for spec in PEOPLE}
guests = [
    seated(cast["suit"], ["3a4049", "2a2e37", "e2b18e", "3a261a", "7a2230"], 0.8),
    seated(cast["skirt"], ["9c4b3f", "3b2f35", "c58c68", "17120f", "e7e2d8"], 0.1),
    seated(cast["hoodie"], ["6f7f6a", "33405a", "70442c", "14100e", "9a4a2c"], 0.3),
    seated(cast["dresscoat"], ["c7a878", "1c1d22", "f0cbb0", "3b2317", "4c6a86"], 1.0),
    seated(cast["flatcap"], ["6c665b", "4a433b", "dea985", "a5a29c", "555555"], 0.5),
    seated(cast["trench"], ["3f5166", "26262b", "e6b795", "5a3621", "c9b28a"], 0.2),
    seated(cast["puffer"], ["a5803a", "3a4256", "9a6242", "1a1310", "2f5a78"], 0.6),
]
shelf = {
    "cafe_a": cafe(guests, "b9785a", "24463e"),
    "cafe_b": cafe(guests[3:] + guests[:3], "d8cfbd", "7b2f2a"),
    "bench": bench(), "rack": rack(), "planter": box_planter(), "bin": bin_post(), "cart": flower_cart(),
    "pigeon": pigeon("body"), "wing": pigeon("wing"),
}
things = [finish(name, model) for name, model in shelf.items()]
out = os.path.join(ROOT, "public/models/umbrella-plaza.glb")
bpy.ops.export_scene.gltf(filepath=out, export_format="GLB", export_yup=True, export_animations=False, export_texcoords=False,
                          export_vertex_color="ACTIVE", export_active_vertex_color_when_no_material=True)
shrink(out)
print("MODEL bytes", os.path.getsize(out))

if option("--preview"):
    for name, rough, light in (("solid", 0.7, 0), ("cloth", 0.8, 0), ("glass", 0.08, 0.6), ("glow", 0.4, 6)):
        material = bpy.data.materials[name]
        material.use_nodes = True
        nodes, links = material.node_tree.nodes, material.node_tree.links
        surface = next(n for n in nodes if n.type == "BSDF_PRINCIPLED")
        source = nodes.new("ShaderNodeVertexColor")
        source.layer_name = "Color"
        surface.inputs["Roughness"].default_value = rough
        if name == "cloth":
            surface.inputs["Base Color"].default_value = (0.03, 0.12, 0.09, 1)
        elif name == "glass":
            surface.inputs["Base Color"].default_value = (0.02, 0.02, 0.02, 1)
        else:
            links.new(source.outputs["Color"], surface.inputs["Base Color"])
        if light:
            surface.inputs["Emission Color"].default_value = (1, 0.6, 0.25, 1)
            surface.inputs["Emission Strength"].default_value = light
    for thing, (x, y, k) in zip(things, ((0, 0, 1), (20, 0, 1), (-4.9, -4.2, 1), (4.9, -4.4, 1), (-5.4, -2.0, 1), (-4.1, -4.0, 1), (5.4, -2.0, 1), (0, -5.6, 1), (0.6, -5.6, 1))):
        thing.location = (x, y, 0)
    scene = bpy.context.scene
    floor = bpy.data.meshes.new("floor")
    floor.from_pydata([(-90, -90, 0), (90, -90, 0), (90, 90, 0), (-90, 90, 0)], [], [(0, 1, 2, 3)])
    scene.collection.objects.link(bpy.data.objects.new("floor", floor))
    sun = bpy.data.objects.new("sun", bpy.data.lights.new("sun", "SUN"))
    sun.data.energy, sun.data.angle = 3, 0.05
    sun.rotation_euler = (math.radians(50), 0, math.radians(-35))
    scene.collection.objects.link(sun)
    scene.world = bpy.data.worlds.new("w")
    scene.world.use_nodes = True
    scene.world.node_tree.nodes["Background"].inputs[0].default_value = (0.75, 0.82, 0.92, 1)
    camera = bpy.data.objects.new("camera", bpy.data.cameras.new("camera"))
    camera.data.lens = 50
    camera.location, camera.rotation_euler = (0, -17, 4.2), (math.radians(79), 0, 0)
    scene.collection.objects.link(camera)
    scene.camera = camera
    scene.render.engine = "CYCLES"
    scene.cycles.samples = 48
    scene.render.resolution_x, scene.render.resolution_y = 2400, 1200
    scene.view_settings.view_transform = "AgX"
    scene.render.filepath = os.path.abspath(option("--preview"))
    bpy.ops.render.render(write_still=True)
