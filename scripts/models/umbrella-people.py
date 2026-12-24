"""Models the Umbrella QR crowd in Blender and exports public/models/umbrella-people.glb.

  /Applications/Blender.app/Contents/MacOS/Blender -b -P scripts/models/umbrella-people.py
  ... -- --preview sheet.png --blend people.blend

Units: a person is 1 tall, y is up and +z is forward while modelling. Everybody shares one skeleton.
The texture coordinate carries data for the shader: u is the color region, v is baked shade.
"""
import json
import math
import os
import struct
import sys

import bmesh
import bpy
import numpy as np
import openvdb

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "../.."))
ARGS = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
option = lambda name: ARGS[ARGS.index(name) + 1] if name in ARGS else None

COAT, LEGS, SKIN, HAIR, ACCENT, DARK, LIGHT = range(7)
BONES = ["body", "head", "thighL", "shinL", "footL", "thighR", "shinR", "footR",
         "upperL", "foreL", "handL", "upperR", "foreR", "handR"]
HIP, KNEE, ANKLE = (0.047, 0.52, 0), (0.05, 0.285, 0.004), (0.05, 0.048, -0.006)
SHOULDER, ELBOW, WRIST, GRIP = (0.104, 0.812, -0.004), (0.13, 0.645, -0.008), (0.137, 0.502, 0.006), (0.137, 0.452, 0.012)
V = lambda *a: np.array(a, float)


def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def smin(a, b, k):
    h = np.clip(0.5 + 0.5 * (b - a) / k, 0, 1)
    return b + (a - b) * h - k * h * (1 - h)


def smax(a, b, k):
    return -smin(-a, -b, k)


def ball(p, c, r):
    q = (p - V(*c)) / V(*r)
    n = np.linalg.norm(q, axis=1)
    m = np.linalg.norm(q / V(*r), axis=1)
    return n * (n - 1) / np.maximum(m, 1e-6)


def limb(p, a, b, ra, rb):
    a, b = V(*a), V(*b)
    d = b - a
    t = np.clip((p - a) @ d / (d @ d), 0, 1)
    return np.linalg.norm(p - a - t[:, None] * d, axis=1) - (ra + (rb - ra) * t)


def box(p, c, half, r=0.0, tilt=0.0):
    q = p - V(*c)
    if tilt:
        s, o = math.sin(tilt), math.cos(tilt)
        q = np.stack([q[:, 0], q[:, 1] * o + q[:, 2] * s, -q[:, 1] * s + q[:, 2] * o], 1)
    q = np.abs(q) - (V(*half) - r)
    return np.linalg.norm(np.maximum(q, 0), axis=1) + np.minimum(q.max(1), 0) - r


def hoop(p, c, rx, rz, r, tilt=0.0):
    q = p - V(*c)
    s, o = math.sin(tilt), math.cos(tilt)
    y, z = q[:, 1] * o + q[:, 2] * s, -q[:, 1] * s + q[:, 2] * o
    n = np.sqrt((q[:, 0] / rx) ** 2 + (z / rz) ** 2)
    return np.sqrt(((n - 1) * min(rx, rz)) ** 2 + y ** 2) - r


def spline(knots, y):
    ys = np.array([k[0] for k in knots])
    out = []
    for column in range(1, len(knots[0])):
        vs = np.array([k[column] for k in knots], float)
        slopes = np.gradient(vs, ys)
        i = np.clip(np.searchsorted(ys, y) - 1, 0, len(ys) - 2)
        h = ys[i + 1] - ys[i]
        t = np.clip((y - ys[i]) / h, 0, 1)
        out.append((2 * t**3 - 3 * t**2 + 1) * vs[i] + (t**3 - 2 * t**2 + t) * h * slopes[i]
                   + (-2 * t**3 + 3 * t**2) * vs[i + 1] + (t**3 - t**2) * h * slopes[i + 1])
    return out


def loft(p, knots, power=2.3, crease=0.0, folds=7, seed=0.0, start=0.6):
    rx, rz, cz = spline(knots, p[:, 1])
    x, z = p[:, 0], p[:, 2] - cz
    low, high = knots[0][0], knots[-1][0]
    if crease:
        angle = np.arctan2(z / rz, x / rx)
        amount = crease * smooth(start, low, p[:, 1])
        wave = np.sin(angle * folds + seed) * 0.6 + np.sin(angle * (folds - 3) + 1.7 * seed + 1) * 0.4
        rx, rz = rx * (1 + amount * wave), rz * (1 + amount * wave)
    n = (np.abs(x / rx) ** power + np.abs(z / rz) ** power) ** (1 / power)
    side = (n - 1) * np.minimum(rx, rz)
    return smax(side, np.maximum(low - p[:, 1], p[:, 1] - high), 0.006)


def mirror(p, side):
    return p * V(side, 1, 1)


def mesh_sdf(name, sdf, lo, hi, voxel, tris):
    lo, hi = V(*lo), V(*hi)
    n = np.ceil((hi - lo) / voxel).astype(int) + 1
    axes = [lo[i] + np.arange(n[i]) * voxel for i in range(3)]
    grid = np.stack(np.meshgrid(*axes, indexing="ij"), -1).reshape(-1, 3)
    field = np.concatenate([sdf(part) for part in np.array_split(grid, max(1, len(grid) // 400000))])
    volume = openvdb.FloatGrid(1.0)
    volume.copyFromArray(np.clip(field, -1, 1).reshape(n).astype(np.float32))
    points, triangles, quads = volume.convertToPolygons(0.0, 0.0)
    points = points * voxel + lo
    faces = [tuple(int(i) for i in f[::-1]) for f in quads] + [tuple(int(i) for i in f[::-1]) for f in triangles]
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(points.tolist(), [], faces)
    thing = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(thing)
    bm = bmesh.new()
    bm.from_mesh(mesh)
    bmesh.ops.triangulate(bm, faces=bm.faces)
    bm.to_mesh(mesh)
    bm.free()
    modifier = thing.modifiers.new("d", "DECIMATE")
    modifier.ratio = min(1, tris / max(1, len(mesh.polygons)))
    flat = thing.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh()
    verts = np.array([v.co[:] for v in flat.vertices])
    tri = np.array([poly.vertices[:] for poly in flat.polygons])
    bpy.data.objects.remove(thing)
    e = voxel * 0.7
    normal = np.stack([sdf(verts + e * a) - sdf(verts - e * a) for a in np.eye(3)], 1)
    normal /= np.maximum(np.linalg.norm(normal, axis=1, keepdims=True), 1e-9)
    corner = verts[tri]
    facing = np.cross(corner[:, 1] - corner[:, 0], corner[:, 2] - corner[:, 0])
    if (facing * normal[tri].mean(1)).sum() < 0:
        tri = tri[:, ::-1]
    return verts, tri, normal


class Person:
    def __init__(self, name, head=1.0, detail=1.0):
        self.name, self.head, self.detail, self.parts, self.fields = name, head, detail, [], []

    def add(self, sdf, lo, hi, voxel, tris, region, weigh, tone=None, occlude=True):
        if self.detail < 0.5 and tris < 50:
            return
        verts, tri, normal = mesh_sdf(self.name, sdf, lo, hi, voxel, tris * self.detail)
        weights = weigh(verts)
        shade = np.ones(len(verts)) if tone is None else tone(verts)
        self.parts.append([verts, tri, normal, np.full(len(verts), region), weights, shade])
        if occlude:
            self.fields.append(sdf)

    def finish(self):
        verts = np.concatenate([p[0] for p in self.parts])
        normal = np.concatenate([p[2] for p in self.parts])
        shade = np.concatenate([p[5] for p in self.parts])
        offset, tris = 0, []
        for part in self.parts:
            tris.append(part[1] + offset)
            offset += len(part[0])
        hidden = np.zeros(len(verts))
        for step, strength in ((0.012, 0.5), (0.03, 0.32), (0.06, 0.18)):
            at = verts + normal * step
            near = np.min([field(at) for field in self.fields], axis=0)
            hidden += strength * np.clip(1 - near / step, 0, 1)
        shade = shade * (1 - 0.72 * hidden) * (0.86 + 0.14 * smooth(-1, 0.6, normal[:, 1]))
        region = np.concatenate([p[3] for p in self.parts])
        weights = np.concatenate([p[4] for p in self.parts])
        return verts, np.concatenate(tris), normal, region, np.clip(shade, 0.05, 1), weights


def weigh(**bones):
    def apply(p):
        w = np.zeros((len(p), len(BONES)))
        for bone, f in bones.items():
            w[:, BONES.index(bone)] = f(p) if callable(f) else f
        return w / np.maximum(w.sum(1, keepdims=True), 1e-9)
    return apply


def torso_weights(hem, follow):
    def apply(p):
        w = np.zeros((len(p), len(BONES)))
        f = smooth(0.55, min(hem, 0.4), p[:, 1]) * follow
        left = smooth(-0.07, 0.07, p[:, 0])
        w[:, 2], w[:, 5], w[:, 0] = f * left, f * (1 - left), 1 - f
        return w
    return apply


def arm_weights(s):
    def apply(p):
        w = np.zeros((len(p), len(BONES)))
        body = smooth(0.806, 0.85, p[:, 1]) * 0.75
        fore = smooth(ELBOW[1] + 0.028, ELBOW[1] - 0.028, p[:, 1])
        w[:, 0], w[:, BONES.index("fore" + s)] = body, fore
        w[:, BONES.index("upper" + s)] = 1 - body - fore
        return w
    return apply


def leg_weights(s):
    def apply(p):
        w = np.zeros((len(p), len(BONES)))
        body = smooth(0.5, 0.57, p[:, 1])
        shin = smooth(KNEE[1] + 0.03, KNEE[1] - 0.03, p[:, 1])
        foot = smooth(ANKLE[1] + 0.03, ANKLE[1] - 0.012, p[:, 1])
        w[:, 0], w[:, BONES.index("foot" + s)] = body, foot
        w[:, BONES.index("shin" + s)] = shin - foot
        w[:, BONES.index("thigh" + s)] = 1 - body - shin
        return w
    return apply


def head_weights(p):
    w = np.zeros((len(p), len(BONES)))
    w[:, 1] = smooth(0.845, 0.885, p[:, 1])
    w[:, 0] = 1 - w[:, 1]
    return w


def scaled(sdf, k):
    base = V(0, 0.865, 0)
    return lambda p: sdf((p - base) / k + base) * k


def cranium(p, grow=0.0):
    skull = ball(p, (0, 0.952, -0.008), (0.056 + grow, 0.062 + grow, 0.069 + grow))
    return smin(skull, ball(p, (0, 0.918, 0.016), (0.045 + grow, 0.05 + grow, 0.05 + grow)), 0.02)


def face(p, soft):
    x = np.abs(p[:, 0])
    q = np.stack([x, p[:, 1], p[:, 2]], 1)
    d = cranium(p)
    d = smin(d, limb(q, (0.034, 0.91, -0.004), (0.01, 0.886, 0.05), 0.014, 0.011 - 0.002 * soft), 0.022)
    d = smin(d, ball(q, (0.027, 0.922, 0.046), (0.013, 0.012, 0.011)), 0.014)
    d = smin(d, limb(q, (0.006, 0.955, 0.056), (0.03, 0.954, 0.045), 0.006, 0.005), 0.012)
    d = smax(d, -ball(q, (0.0215, 0.941, 0.067), (0.013, 0.0085, 0.012)), 0.007)
    d = smin(d, limb(p, (0, 0.946, 0.059), (0, 0.925, 0.073), 0.0048, 0.0072 - 0.0012 * soft), 0.007)
    d = smin(d, ball(q, (0.007, 0.9225, 0.066), (0.006, 0.005, 0.006)), 0.004)
    d = smin(d, ball(p, (0, 0.9085, 0.059), (0.0155, 0.0036, 0.007)), 0.004)
    d = smin(d, ball(p, (0, 0.9025, 0.058), (0.0135, 0.004, 0.007)), 0.004)
    d = smax(d, -limb(q, (0, 0.9056, 0.069), (0.014, 0.906, 0.064), 0.0016, 0.001), 0.002)
    ear = smax(ball(q, (0.057, 0.937, -0.008), (0.0055, 0.0165, 0.0105)), -ball(q, (0.063, 0.939, -0.006), (0.004, 0.01, 0.006)), 0.003)
    d = smin(d, ear, 0.004)
    neck = limb(p, (0, 0.835, -0.012), (0, 0.905, -0.012), 0.032 - 0.004 * soft, 0.029 - 0.004 * soft)
    return smin(d, neck, 0.016)


def face_tone(p):
    lips = 1.5 * np.exp(-(((p[:, 0]) / 0.014) ** 2 + ((p[:, 1] - 0.9055) / 0.006) ** 2) ** 1.5) * (p[:, 2] > 0.05)
    cheeks = np.exp(-((np.abs(p[:, 0]) - 0.03) / 0.012) ** 2 - ((p[:, 1] - 0.92) / 0.012) ** 2) * (p[:, 2] > 0.03)
    return 1 - 0.3 * lips - 0.06 * cheeks


def hairline(p, front, side, back):
    ahead = smooth(-0.02, 0.05, p[:, 2])
    edge = back + (side - back) * smooth(-0.06, -0.005, p[:, 2])
    return edge + (front - edge) * ahead


def strands(p, depth, count=26):
    angle = np.arctan2(p[:, 0], p[:, 2] + 0.01)
    return depth * np.sin(angle * count + p[:, 1] * 60) * smooth(1.02, 0.99, p[:, 1])


def curls(p, depth, size):
    return depth * np.sin(p[:, 0] * size) * np.sin(p[:, 1] * size + 1) * np.sin(p[:, 2] * size + 2)


def hair_field(style):
    def cut(p, grow, front, side, back):
        d = cranium(p, grow) + strands(p, 0.0011)
        return smax(d, hairline(p, front, side, back) - p[:, 1], 0.006)

    def field(p):
        x = np.abs(p[:, 0])
        q = np.stack([x, p[:, 1], p[:, 2]], 1)
        if style == "short":
            top = smin(cut(p, 0.0075, 0.979, 0.947, 0.9), ball(p, (0.008, 1.004, 0.026), (0.042, 0.017, 0.036)) + strands(p, 0.001), 0.012)
            return top
        if style == "side":
            return smin(cut(p, 0.008, 0.981, 0.945, 0.897), limb(p, (-0.022, 1.004, 0.044), (0.034, 1.0, 0.03), 0.013, 0.012) + strands(p, 0.0008), 0.014)
        if style == "curly":
            return smax(cranium(p, 0.02) + curls(p, 0.0055, 230), hairline(p, 0.982, 0.94, 0.89) - p[:, 1], 0.01)
        if style == "thin":
            return cut(p, 0.0055, 1.002, 0.94, 0.9)
        if style == "bun":
            return smin(cut(p, 0.008, 0.982, 0.945, 0.895), ball(p, (0, 1.004, -0.062), (0.028, 0.027, 0.026)) + curls(p, 0.0012, 300), 0.008)
        if style == "bob":
            sheet = np.abs(cranium(p, 0.013)) - 0.009
            sides = smax(smin(cranium(p, 0.012), ball(p, (0, 0.905, -0.018), (0.07, 0.05, 0.062)), 0.02), 0.873 + 0.006 * (p[:, 2] < 0) - p[:, 1], 0.01)
            open_face = ball(p, (0, 0.92, 0.075), (0.047, 0.066, 0.055))
            return smax(sides + strands(p, 0.0014, 30), -open_face, 0.01)
        if style == "long":
            fall = smin(cranium(p, 0.012), limb(p, (0, 0.93, -0.03), (0.0, 0.76, -0.072), 0.056, 0.036), 0.03)
            fall = smin(fall, limb(q, (0.053, 0.94, 0.0), (0.056, 0.80, 0.028), 0.017, 0.012), 0.016)
            open_face = ball(p, (0, 0.922, 0.078), (0.046, 0.066, 0.058))
            return smax(smax(fall + strands(p, 0.002, 24), -open_face, 0.01), 0.745 - p[:, 1], 0.012)
        if style == "beanie":
            knit = 0.0004 * np.sin(np.arctan2(p[:, 0], p[:, 2]) * 46)
            shell = smax(smin(cranium(p, 0.013), ball(p, (0, 1.015, -0.03), (0.042, 0.03, 0.04)), 0.02), 0.966 + 0.25 * np.minimum(0, p[:, 2]) - p[:, 1], 0.004)
            band = smax(np.abs(p[:, 1] - 0.975 - 0.25 * np.minimum(0, p[:, 2])) - 0.013, cranium(p, 0.0185), 0.006)
            return smin(shell, band, 0.003) + knit
        if style == "cap":
            crown = smax(ball(p, (0, 0.992, -0.004), (0.074, 0.034, 0.086)), 0.978 - 0.12 * (p[:, 2] - 0.0) - p[:, 1], 0.006)
            peak = smax(ball(p, (0, 0.968, 0.075), (0.052, 0.011, 0.036)), -cranium(p, 0.002), 0.003)
            return smin(crown, peak, 0.008)
        if style == "hood":
            outer = smin(cranium(p, 0.02), ball(p, (0, 0.935, -0.03), (0.075, 0.085, 0.075)), 0.02)
            opening = ball(p, (0, 0.93, 0.08), (0.05, 0.064, 0.07))
            return smax(smax(outer, -opening, 0.008), 0.852 - p[:, 1], 0.012)
        raise ValueError(style)
    return field


def fist(p):
    """A closed hand around a shaft along z. Modelled as the right hand at the origin, palm towards +x."""
    d = box(p, (-0.012, 0.012, -0.002), (0.011, 0.024, 0.0225), 0.009)
    d = smin(d, limb(p, (-0.004, 0.05, -0.004), (-0.009, 0.026, -0.003), 0.0165, 0.018), 0.012)
    for index in range(4):
        z = 0.0185 - index * 0.0122
        r = 0.0067 - 0.0005 * abs(index - 1.3)
        chain = [(-0.0165, 0.001, z), (-0.0135, -0.0155, z), (0.002, -0.0215, z * 0.97), (0.0165, -0.0125, z * 0.95), (0.0165, 0.001, z * 0.95)]
        finger = np.min([limb(p, a, b, r, r * 0.96) for a, b in zip(chain, chain[1:])], axis=0)
        d = smin(d, finger, 0.0032)
    thumb = np.minimum(limb(p, (-0.003, 0.03, 0.014), (0.011, 0.019, 0.026), 0.0095, 0.0078), limb(p, (0.011, 0.019, 0.026), (0.018, -0.002, 0.024), 0.0078, 0.0064))
    d = smin(d, thumb, 0.005)
    return smax(d, -(np.hypot(p[:, 0], p[:, 1]) - 0.0108), 0.002)


def build(spec, detail):
    man = Person(spec["name"], spec.get("head", 1.0), detail)
    soft, wide = spec["soft"], spec["wide"]
    k = man.head

    man.add(scaled(lambda p: face(p, soft), k), (-0.075 * k, 0.83, -0.09 * k), (0.075 * k, 0.88 + 0.15 * k, 0.09 * k), 0.0024 * k, 950, SKIN, head_weights, lambda p: face_tone((p - V(0, 0.865, 0)) / k + V(0, 0.865, 0)))
    for s in (1, -1):
        eye = lambda p, s=s: ball(p, (0.0215 * s, 0.9405, 0.0535), (0.0085, 0.0058, 0.0055))
        man.add(scaled(eye, k), (0.0215 * s * k - 0.012 * k, 0.865 + 0.066 * k, 0.045 * k), (0.0215 * s * k + 0.012 * k, 0.865 + 0.085 * k, 0.062 * k), 0.0011 * k, 40, DARK, weigh(head=1), occlude=False)
        brow = lambda p, s=s: limb(p, (0.0115 * s, 0.9585, 0.0622), (0.032 * s, 0.9565, 0.0512), 0.0034, 0.0022)
        man.add(scaled(brow, k), (min(0.005 * s, 0.037 * s) * k, 0.865 + 0.083 * k, 0.044 * k), (max(0.005 * s, 0.037 * s) * k, 0.865 + 0.097 * k, 0.07 * k), 0.0012 * k, 44, HAIR, weigh(head=1), occlude=False)

    for index, style in enumerate(spec["hair"]):
        region = {"beanie": ACCENT, "cap": COAT, "hood": COAT}.get(style, HAIR)
        weights = head_weights
        if style == "long":
            weights = lambda p: weigh(head=lambda q: smooth(0.80, 0.90, q[:, 1]), body=lambda q: 1 - smooth(0.80, 0.90, q[:, 1]))(p)
        elif style == "hood":
            weights = weigh(head=lambda q: smooth(0.85, 0.9, q[:, 1]) * 0.98 + 0.01, body=lambda q: 1 - smooth(0.85, 0.9, q[:, 1]))
        man.add(scaled(hair_field(style), k), (-0.1 * k, 0.72, -0.13 * k), (0.1 * k, 0.88 + 0.19 * k, 0.12 * k), 0.003 * k, spec.get("hair_tris", 620), region, weights)
    if spec.get("glasses"):
        def frames(p):
            q = np.stack([np.abs(p[:, 0]), p[:, 1], p[:, 2]], 1)
            ring = np.sqrt((np.hypot((q[:, 0] - 0.0225) / 1.15, q[:, 1] - 0.94) - 0.0115) ** 2 + (q[:, 2] - 0.069 + q[:, 0] * 0.12) ** 2) - 0.0014
            return np.minimum(np.minimum(ring, limb(q, (0, 0.943, 0.0685), (0.01, 0.943, 0.0675), 0.0013, 0.0013)), limb(q, (0.036, 0.943, 0.064), (0.06, 0.944, -0.004), 0.0013, 0.0013))
        man.add(scaled(frames, k), (-0.064, 0.92, -0.01), (0.064, 0.96, 0.074), 0.0011, 420, DARK, weigh(head=1), occlude=False)
    if spec.get("beard"):
        beard = lambda p: smax(smax(face(p, 0) - 0.0035 + curls(p, 0.001, 500), p[:, 1] - (0.921 + 0.35 * np.maximum(0, np.abs(p[:, 0]) - 0.03)), 0.003), np.maximum(0.872 - p[:, 1], 0.0 - p[:, 2]), 0.004)
        lips = lambda p: ball(p, (0, 0.9055, 0.066), (0.0135, 0.0055, 0.014))
        man.add(scaled(lambda p: smax(beard(p), -lips(p), 0.002), k), (-0.07, 0.862, -0.005), (0.07, 0.945, 0.085), 0.0024, 320, HAIR, weigh(head=1), occlude=False)

    hem, waist, flare = spec["hem"], spec["waist"], spec["flare"]
    knots = [(hem, flare, flare * 0.8, 0.0)]
    if hem < 0.42:
        knots += [((hem + 0.56) / 2, (flare + spec["hips"]) / 2, (flare * 0.8 + spec["hips"] * 0.76) / 2, 0.0)]
    knots += [(0.56, spec["hips"], spec["hips"] * 0.76, -0.002), (0.645, waist, waist * 0.76, 0.0),
              (0.735, 0.1 * wide, 0.071 + 0.006 * spec["bulk"], 0.002), (0.79, 0.104 * wide, 0.067 + 0.004 * spec["bulk"], -0.004),
              (0.818, 0.088 * wide, 0.054, -0.01), (0.843, 0.052, 0.044, -0.012), (0.868, 0.04, 0.038, -0.012)]
    kind = spec["coat"]

    def front(p, half):
        return smooth(-half, half, p[:, 0])

    def coat(p):
        d = loft(p, knots, 2.35, spec["crease"], spec.get("folds", 7), spec.get("seed", 0.4), min(0.6, hem + 0.24))
        ahead = p[:, 2] > 0
        if kind == "puffer":
            d -= 0.0085 * np.abs(np.sin((p[:, 1] - hem) * math.pi / 0.052)) ** 0.7 * smooth(0.85, 0.82, p[:, 1])
            d += 0.004 * np.exp(-(p[:, 0] / 0.004) ** 2) * ahead
        else:
            wrinkle = 0.0016 * np.sin(p[:, 1] * 95 + np.abs(p[:, 0]) * 60 + 2 * np.sin(p[:, 0] * 40)) * np.exp(-((p[:, 1] - 0.64) / 0.05) ** 2)
            d += wrinkle
            d -= 0.0035 * front(p, 0.0012) * ahead * smooth(0.82, 0.78, p[:, 1])
        if spec.get("belt"):
            d = smin(d, smax(np.abs(p[:, 1] - 0.645) - 0.0115, d - 0.0045, 0.002), 0.001)
        if spec.get("pockets", True):
            q = np.stack([np.abs(p[:, 0]), p[:, 1], p[:, 2]], 1)
            d = np.minimum(d, smax(box(q, (0.062, 0.565, 0.06), (0.026, 0.011, 0.05), 0.003), d - 0.004, 0.002))
        if spec.get("open"):
            depth = smooth(0.70, 0.84, p[:, 1])
            d = smax(d, -smax(np.abs(p[:, 0]) - 0.034 * depth, 0.018 - p[:, 2], 0.003), 0.003)
        return d
    man.add(coat, (-0.2, hem - 0.01, -0.17), (0.2, 0.875, 0.17), 0.0042, spec.get("coat_tris", 1150), COAT, torso_weights(hem, 0.92 if hem < 0.42 else 0.55))

    if spec.get("open"):
        shirt = lambda p: loft(p, [(0.6, 0.06, 0.05, 0.004), (0.75, 0.075, 0.058, 0.004), (0.83, 0.05, 0.046, -0.002), (0.872, 0.036, 0.036, -0.008)], 2.1)
        man.add(shirt, (-0.09, 0.6, -0.07), (0.09, 0.88, 0.08), 0.004, 200, LIGHT, weigh(body=1))
        tie = lambda p: np.minimum(limb(p, (0, 0.845, 0.04), (0, 0.69, 0.067), 0.006, 0.012), ball(p, (0, 0.848, 0.036), (0.009, 0.009, 0.009)))
        man.add(tie, (-0.02, 0.67, 0.02), (0.02, 0.865, 0.085), 0.0025, 90, ACCENT, weigh(body=1))
    if kind in ("lapel", "suit"):
        def lapels(p):
            q = np.stack([np.abs(p[:, 0]), p[:, 1], p[:, 2]], 1)
            band = np.abs(q[:, 0] - (0.012 + 0.032 * smooth(0.69, 0.83, q[:, 1]))) - (0.004 + 0.015 * smooth(0.69, 0.80, q[:, 1]))
            leaf = smax(np.abs(loft(p, knots, 2.35) - 0.005) - 0.0035, np.maximum(band, np.maximum(0.69 - q[:, 1], q[:, 1] - 0.835)), 0.002)
            leaf = np.maximum(leaf, -p[:, 2])
            return np.minimum(leaf, hoop(p, (0, 0.853, -0.014), 0.044, 0.041, 0.0085, 0.28))
        man.add(lapels, (-0.09, 0.68, -0.08), (0.09, 0.885, 0.1), 0.003, 420, COAT, weigh(body=1), lambda p: np.full(len(p), 0.9))
    if kind in ("puffer", "hoodie", "rain"):
        neck = lambda p: hoop(p, (0, 0.855, -0.01), 0.046, 0.044, 0.0135, 0.2)
        man.add(neck, (-0.07, 0.825, -0.075), (0.07, 0.89, 0.06), 0.0035, 200, COAT, weigh(body=1))
    if kind == "hoodie":
        hood = lambda p: smax(ball(p, (0, 0.825, -0.062), (0.066, 0.042, 0.036)), -ball(p, (0, 0.865, -0.04), (0.045, 0.03, 0.03)), 0.01)
        man.add(hood, (-0.08, 0.77, -0.11), (0.08, 0.88, 0.0), 0.004, 200, COAT, weigh(body=1), lambda p: np.full(len(p), 0.92))
    if spec.get("buttons"):
        rows = [y for y in (0.755, 0.705, 0.595, 0.53) if y > hem + 0.03]
        spots = []
        for y in rows:
            for x in ((-0.017, 0.022) if spec["buttons"] == 2 else (0.012,)):
                zs = np.linspace(0.03, 0.14, 240)
                ray = np.stack([np.full(240, x), np.full(240, y), zs], 1)
                spots.append((x, y, zs[np.argmax(coat(ray) > 0)]))
        dots = lambda p: np.min([ball(p, s, (0.0052, 0.0052, 0.003)) for s in spots], axis=0)
        man.add(dots, (-0.03, 0.5, 0.03), (0.03, 0.77, 0.12), 0.0018, 26 * len(spots), DARK, torso_weights(hem, 0.92 if hem < 0.42 else 0.55), occlude=False)
    if spec.get("scarf"):
        def scarf(p):
            wrap = np.minimum(hoop(p, (0, 0.862, -0.006), 0.045, 0.045, 0.0165, 0.22), hoop(p, (0.004, 0.845, 0.0), 0.05, 0.049, 0.0145, 0.05))
            tail = smax(np.abs(loft(p, knots, 2.35) - 0.008) - 0.006, box(p, (0.03, 0.765, 0.07), (0.019, 0.08, 0.06), 0.004), 0.003)
            return smin(wrap, tail, 0.008) + 0.0012 * np.sin(p[:, 1] * 420 + p[:, 0] * 160)
        man.add(scarf, (-0.08, 0.675, -0.08), (0.08, 0.895, 0.12), 0.0034, 480, ACCENT, weigh(body=1))
    if spec.get("skirt"):
        skirt = lambda p: loft(p, [(spec["skirt"], 0.118, 0.098, 0), (0.45, 0.1, 0.08, 0), (0.51, 0.084, 0.064, 0), (0.62, 0.066, 0.048, 0)], 2.2, 0.075, 11, 0.4, 0.56)
        man.add(skirt, (-0.15, spec["skirt"] - 0.01, -0.13), (0.15, 0.63, 0.13), 0.0042, 460, LEGS, torso_weights(spec["skirt"], 0.92))

    thick, cuff = spec["legs"], spec["cuff"]
    for s, letter in ((1, "L"), (-1, "R")):
        def leg(p, s=s):
            q = mirror(p, s)
            bend = 0.0018 * np.sin(q[:, 1] * 150 + q[:, 0] * 50) * (np.exp(-((q[:, 1] - KNEE[1]) / 0.035) ** 2) + np.exp(-((q[:, 1] - 0.085) / 0.03) ** 2)) * (thick > 0.036)
            d = limb(q, (0.045, 0.545, -0.004), KNEE, 0.044, min(thick, 0.034) if hem < 0.42 else thick)
            d = smin(d, limb(q, KNEE, (0.05, 0.06, -0.004), thick, cuff), 0.012)
            d = smax(d, ball(q, (0.03, 0.5, -0.002), (0.06, 0.6, 0.05)), 0.01) if hem >= 0.42 else d
            d = smin(d, ball(q, (0.05, 0.215, -0.014), (thick * 0.95, 0.07, thick)), 0.02)
            return smax(d, 0.045 - q[:, 1], 0.004) + bend
        man.add(leg, (min(-0.03 * s, 0.12 * s), 0.035, -0.08), (max(-0.03 * s, 0.12 * s), 0.6, 0.08), 0.0042, 420, LEGS, leg_weights(letter))
        boot = spec["shoe"]

        def shoe(p, s=s):
            q = mirror(p, s)
            upper = smin(ball(q, (0.053, 0.026, 0.05), (0.0265, 0.023, 0.05)), ball(q, (0.051, 0.036, -0.004), (0.0265, 0.034, 0.036)), 0.022)
            sole = smax(np.abs(q[:, 1] - 0.0075) - 0.0075, smin(ball(q * V(1, 0, 1), (0.053, 0, 0.055), (0.0285, 1, 0.051)), ball(q * V(1, 0, 1), (0.051, 0, -0.008), (0.0265, 1, 0.034)), 0.02), 0.002)
            d = np.minimum(smax(upper, 0.012 - q[:, 1], 0.003), sole)
            if boot == "boot":
                d = smin(d, limb(q, (0.05, 0.05, -0.006), (0.05, spec["shaft"], -0.008), 0.031, 0.037 + 0.004 * (k > 1.1)), 0.012)
                d = smax(d, q[:, 1] - spec["shaft"], 0.004)
            return d
        top = spec.get("shaft", 0.09) + 0.01
        man.add(shoe, (min(0.005 * s, 0.1 * s), -0.002, -0.06), (max(0.005 * s, 0.1 * s), top, 0.115), 0.003, 330 if boot == "boot" else 260, spec.get("shoe_color", DARK), leg_weights(letter))

        def sleeve(p, s=s):
            q = mirror(p, s)
            r = spec["sleeve"]
            shoulder = V(0.089 * (0.5 + 0.5 * wide), 0.786, -0.005)
            d = smin(limb(q, shoulder, ELBOW, r + 0.003, r - 0.001), limb(q, ELBOW, (WRIST[0], 0.497, WRIST[2]), r - 0.001, r * 0.86), 0.004)
            if kind == "puffer":
                d -= 0.006 * np.abs(np.sin(q[:, 1] * math.pi / 0.046)) ** 0.7
            else:
                d += 0.0019 * np.sin(q[:, 1] * 165 + q[:, 2] * 70) * np.exp(-((q[:, 1] - ELBOW[1]) / 0.04) ** 2)
                d = np.minimum(d, smax(np.abs(q[:, 1] - 0.512) - 0.013, d - 0.0025, 0.002)) if kind != "hoodie" else d
            return smax(d, 0.496 - q[:, 1], 0.004)
        man.add(sleeve, (min(0.05 * s, 0.19 * s), 0.485, -0.07), (max(0.05 * s, 0.19 * s), 0.87, 0.07), 0.004, 400, COAT, arm_weights(letter))
        hand = lambda p, s=s: fist(mirror(p, -s) - V(-GRIP[0], GRIP[1], GRIP[2]))
        man.add(hand, (min(0.095 * s, 0.18 * s), 0.415, -0.03), (max(0.095 * s, 0.18 * s), 0.52, 0.06), 0.0021, 620 if s < 0 else 420, spec.get("gloves", SKIN), weigh(**{"hand" + letter: 1}))

    bag = spec.get("bag")
    gx, gy, gz = GRIP
    held = weigh(handL=1)
    if bag == "briefcase":
        man.add(lambda p: np.minimum(box(p, (gx, 0.345, gz), (0.021, 0.066, 0.098), 0.009), smax(np.abs(p[:, 1] - 0.362) - 0.003, box(p, (gx, 0.345, gz), (0.023, 0.066, 0.1), 0.009), 0.001)),
                (gx - 0.03, 0.27, gz - 0.11), (gx + 0.03, 0.42, gz + 0.11), 0.004, 160, DARK, held)
        man.add(lambda p: np.minimum(limb(p, (gx, gy, gz - 0.03), (gx, gy, gz + 0.03), 0.008, 0.008), np.minimum(limb(p, (gx, gy, gz - 0.03), (gx, 0.405, gz - 0.036), 0.006, 0.006), limb(p, (gx, gy, gz + 0.03), (gx, 0.405, gz + 0.036), 0.006, 0.006))),
                (gx - 0.015, 0.395, gz - 0.05), (gx + 0.015, 0.47, gz + 0.05), 0.003, 110, DARK, held)
    if bag in ("tote", "handbag"):
        tall = 0.075 if bag == "tote" else 0.048
        middle = 0.37 - tall
        man.add(lambda p: box(p, (gx, middle, gz), (0.019 + 0.10 * (0.375 - p[:, 1]).clip(0, 0.15), tall, 0.066 + 0.1 * (0.375 - p[:, 1]).clip(0, 0.15)) if False else (0.026, tall, 0.074), 0.012) + 0.0015 * np.sin(p[:, 2] * 90 + p[:, 1] * 50),
                (gx - 0.04, middle - tall - 0.01, gz - 0.09), (gx + 0.04, 0.38, gz + 0.09), 0.004, 170, ACCENT if bag == "tote" else DARK, held)
        def straps(p):
            y = np.clip((p[:, 1] - 0.36) / (gy - 0.36), 0, 1)
            reach = 0.042 * np.sqrt(np.maximum(0, 1 - y**2))
            return np.hypot(np.abs(p[:, 2] - gz) - reach, p[:, 0] - gx) * 0.6 - 0.0032 + 0.2 * np.maximum(0, p[:, 1] - gy - 0.004) + 0.2 * np.maximum(0, 0.355 - p[:, 1])
        man.add(straps, (gx - 0.012, 0.345, gz - 0.055), (gx + 0.012, 0.475, gz + 0.055), 0.0026, 180, DARK, held)
    if bag == "backpack":
        man.add(lambda p: smin(box(p, (0, 0.715, -0.115), (0.074, 0.098, 0.042), 0.028), box(p, (0, 0.672, -0.158), (0.052, 0.042, 0.016), 0.013), 0.004),
                (-0.09, 0.6, -0.19), (0.09, 0.83, -0.06), 0.0045, 640, ACCENT, weigh(body=1))
        def straps(p):
            q = np.stack([np.abs(p[:, 0]), p[:, 1], p[:, 2]], 1)
            return smax(np.abs(loft(p, knots, 2.35) - (0.012 if kind == "puffer" else 0.006)) - 0.0055, np.maximum(np.abs(q[:, 0] - 0.06) - 0.011, 0.63 - q[:, 1]), 0.002)
        man.add(straps, (-0.09, 0.62, -0.1), (0.09, 0.86, 0.11), 0.0038, 300, ACCENT, weigh(body=1), lambda p: np.full(len(p), 0.7))
    return man.finish()


MALE = dict(soft=0.0, wide=1.0, bulk=1, hips=0.093, waist=0.09, legs=0.041, cuff=0.034, sleeve=0.031, shoe="shoe", crease=0.05)
FEMALE = dict(soft=1.0, wide=0.93, bulk=0, hips=0.093, waist=0.075, legs=0.036, cuff=0.03, sleeve=0.027, shoe="shoe", crease=0.07)
PEOPLE = [
    dict(MALE, name="overcoat", hair=["short"], coat="lapel", hem=0.3, flare=0.112, buttons=1, scarf=True, bag="briefcase"),
    dict(FEMALE, name="trench", hair=["long"], coat="lapel", hem=0.29, flare=0.128, buttons=2, belt=True, bag="tote", shoe="boot", shaft=0.17, folds=9),
    dict(MALE, name="puffer", hair=["beanie"], coat="puffer", hem=0.475, flare=0.098, waist=0.1, hips=0.102, sleeve=0.034, crease=0, pockets=False, beard=True, bag="backpack", shoe_color=LIGHT),
    dict(FEMALE, name="dresscoat", hair=["bun"], coat="lapel", hem=0.36, flare=0.158, waist=0.071, buttons=1, scarf=True, legs=0.031, cuff=0.022, shoe="boot", shaft=0.2, crease=0.1, folds=11, bag="handbag"),
    dict(MALE, name="flatcap", hair=["thin", "cap"], hair_tris=420, coat="lapel", hem=0.44, flare=0.105, waist=0.096, hips=0.1, buttons=1, glasses=True, crease=0.03),
    dict(MALE, name="hoodie", hair=["curly"], hair_tris=800, coat="hoodie", hem=0.465, flare=0.093, wide=0.96, legs=0.0375, cuff=0.031, crease=0.02, bag="backpack", shoe_color=LIGHT),
    dict(MALE, name="suit", hair=["side"], coat="suit", open=True, hem=0.455, flare=0.1, waist=0.086, buttons=1, crease=0.025, bag="briefcase", glasses=True),
    dict(FEMALE, name="skirt", hair=["bob"], coat="lapel", hem=0.49, flare=0.101, buttons=1, skirt=0.33, legs=0.031, cuff=0.022, scarf=True, bag="tote", crease=0.03),
    dict(FEMALE, name="child", head=1.26, hair=["hood"], coat="rain", hem=0.36, flare=0.142, waist=0.094, hips=0.104, buttons=1, legs=0.033, cuff=0.022, shoe="boot", shaft=0.19, shoe_color=ACCENT, sleeve=0.03, crease=0.05),
]


def to_blender(points):
    return np.stack([points[:, 0], -points[:, 2], points[:, 1]], 1)


def skeleton():
    data = bpy.data.armatures.new("rig")
    rig = bpy.data.objects.new("rig", data)
    bpy.context.collection.objects.link(rig)
    bpy.context.view_layer.objects.active = rig
    bpy.ops.object.mode_set(mode="EDIT")
    flip = lambda j: (-j[0], j[1], j[2])
    joints = {"body": ((0, 0.52, 0), (0, 0.84, 0), None), "head": ((0, 0.865, -0.01), (0, 1.0, -0.01), "body")}
    for letter, side in (("L", lambda j: j), ("R", flip)):
        for name, a, b, parent in (("thigh", HIP, KNEE, "body"), ("shin", KNEE, ANKLE, "thigh"), ("foot", ANKLE, (0.05, 0.012, 0.08), "shin"),
                                   ("upper", SHOULDER, ELBOW, "body"), ("fore", ELBOW, WRIST, "upper"), ("hand", WRIST, GRIP, "fore")):
            joints[name + letter] = (side(a), side(b), parent if parent == "body" else parent + letter)
    for name in BONES:
        head, tail, parent = joints[name]
        bone = data.edit_bones.new(name)
        bone.head, bone.tail = [to_blender(np.array([j], float))[0] for j in (head, tail)]
        if parent:
            bone.parent = data.edit_bones[parent]
    bpy.ops.object.mode_set(mode="OBJECT")
    return rig


def publish(name, result, rig):
    verts, tris, normal, region, shade, weights = result
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(to_blender(verts).tolist(), [], tris.tolist())
    mesh.polygons.foreach_set("use_smooth", [True] * len(tris))
    layer = mesh.uv_layers.new(name="look")
    loops = np.empty(len(mesh.loops), int)
    mesh.loops.foreach_get("vertex_index", loops)
    layer.data.foreach_set("uv", np.stack([region[loops], 1 - shade[loops]], 1).ravel())
    mesh.normals_split_custom_set_from_vertices(to_blender(normal).tolist())
    thing = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(thing)
    for index, bone in enumerate(BONES):
        group = thing.vertex_groups.new(name=bone)
        for vertex in np.nonzero(weights[:, index] > 0.004)[0]:
            group.add([int(vertex)], float(weights[vertex, index]), "REPLACE")
    thing.modifiers.new("rig", "ARMATURE").object = rig
    thing.parent = rig
    return thing


def shrink(path):
    """Repacks a GLB with small integer attributes: normals, colors, weights and joints don't need floats."""
    data = open(path, "rb").read()
    size = struct.unpack_from("<I", data, 12)[0]
    doc = json.loads(data[20:20 + size])
    blob = data[28 + size:]
    kinds = {5120: np.int8, 5121: np.uint8, 5122: np.int16, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}
    widths = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4, "MAT4": 16}

    def read(accessor):
        view = doc["bufferViews"][accessor["bufferView"]]
        start = view.get("byteOffset", 0) + accessor.get("byteOffset", 0)
        width = widths[accessor["type"]]
        return np.frombuffer(blob, kinds[accessor["componentType"]], accessor["count"] * width, start).reshape(-1, width)

    roles = {}
    for mesh in doc["meshes"]:
        for part in mesh["primitives"]:
            for name, index in part["attributes"].items():
                roles[index] = name
            roles[part["indices"]] = "INDEX"
    out, views = bytearray(), []
    for index, accessor in enumerate(doc["accessors"]):
        values, role = read(accessor), roles.get(index, "")
        if role == "NORMAL":
            values = np.concatenate([np.round(values * 127), np.zeros((len(values), 1))], 1).astype(np.int8)
            accessor.update(componentType=5120, normalized=True)
        elif role.startswith("COLOR") and values.dtype == np.float32:
            values = np.round(np.clip(values[:, :3], 0, 1) * 65535).astype(np.uint16)
            values = np.concatenate([values, np.full((len(values), 1), 65535, np.uint16)], 1)
            accessor.update(componentType=5123, normalized=True, type="VEC4")
        elif role.startswith("WEIGHTS") and values.dtype == np.float32:
            values = np.round(values * 255).astype(int)
            values[np.arange(len(values)), values.argmax(1)] += 255 - values.sum(1)
            values = values.astype(np.uint8)
            accessor.update(componentType=5121, normalized=True)
        elif role == "INDEX" and values.max() < 65535:
            values = values.astype(np.uint16)
            accessor.update(componentType=5123)
        for key in ("min", "max"):
            if role != "POSITION":
                accessor.pop(key, None)
        accessor.pop("byteOffset", None)
        accessor["bufferView"] = len(views)
        view = dict(buffer=0, byteOffset=len(out), byteLength=values.nbytes)
        if role and role != "INDEX":
            view.update(target=34962, byteStride=values.nbytes // len(values))
        elif role:
            view["target"] = 34963
        views.append(view)
        out += values.tobytes()
        out += b"\0" * (-len(out) % 4)
    doc["bufferViews"], doc["buffers"] = views, [dict(byteLength=len(out))]
    for key in ("extensionsUsed", "extensionsRequired"):
        doc[key] = sorted(set(doc.get(key, [])) | {"KHR_mesh_quantization"})
    text = json.dumps(doc, separators=(",", ":")).encode()
    text += b" " * (-len(text) % 4)
    with open(path, "wb") as file:
        file.write(struct.pack("<4sIIII", b"glTF", 2, 28 + len(text) + len(out), len(text), 0x4E4F534A) + text)
        file.write(struct.pack("<II", len(out), 0x004E4942) + out)


# --- export (umbrella-plaza.py reuses everything above this line)
bpy.ops.wm.read_factory_settings(use_empty=True)
rig = skeleton()
people = []
for spec in PEOPLE:
    for suffix, detail in (("", 0.8), ("_far", 0.2)):
        result = build(spec, detail)
        thing = publish(spec["name"] + suffix, result, rig)
        if not suffix:
            people.append(thing)
        print("MODEL", spec["name"] + suffix, "verts", len(result[0]), "tris", len(result[1]), flush=True)

out = os.path.join(ROOT, "public/models/umbrella-people.glb")
bpy.ops.export_scene.gltf(filepath=out, export_format="GLB", export_yup=True, export_animations=False, export_materials="NONE",
                          export_skins=True, export_all_influences=False, export_morph=False)
shrink(out)
print("MODEL bytes", os.path.getsize(out))

if option("--preview"):
    for far in [o for o in bpy.data.objects if o.name.endswith("_far")]:
        bpy.data.objects.remove(far)
    swatches = [("2b3140", "2a2a2e", "d9a07c", "2b1c15", "9c3428"), ("ab8f68", "26262b", "e6b795", "5a3621", "c9b28a"), ("4d5a48", "3a4256", "9a6242", "1a1310", "b8862f"),
                ("7a2f2b", "1c1d22", "f0cbb0", "3b2317", "d9cdb5"), ("6c665b", "4a433b", "dea985", "a5a29c", "555555"), ("7b8288", "33405a", "70442c", "14100e", "9a4a2c"),
                ("2a2e37", "2a2e37", "e2b18e", "3a261a", "7a2230"), ("5d7183", "3b2f35", "c58c68", "17120f", "cfa24a"), ("d3a52e", "33405a", "eec3a4", "4a2d1c", "2f5a78")]
    linear = lambda h: [((int(h[i:i + 2], 16) / 255 + 0.055) / 1.055) ** 2.4 for i in (0, 2, 4)] + [1]
    for index, thing in enumerate(people):
        uv = thing.data.uv_layers["look"].data
        palette = [linear(c) for c in swatches[index]] + [linear("1b1614"), linear("e8e4dc")]
        layer = thing.data.color_attributes.new("paint", "FLOAT_COLOR", "CORNER")
        for corner, item in enumerate(uv):
            tint = palette[int(round(item.uv[0]))]
            layer.data[corner].color = [c * (1 - item.uv[1]) for c in tint[:3]] + [1]
        material = bpy.data.materials.new(thing.name)
        material.use_nodes = True
        nodes = material.node_tree.nodes
        source = nodes.new("ShaderNodeVertexColor")
        source.layer_name = "paint"
        surface = next(n for n in nodes if n.type == "BSDF_PRINCIPLED")
        surface.inputs["Roughness"].default_value = 0.75
        material.node_tree.links.new(source.outputs["Color"], surface.inputs["Base Color"])
        thing.data.materials.append(material)
        thing.location.x = (index - 4) * 0.42
        thing.rotation_euler.z = math.radians(-22 if index % 2 else 18)
    scene = bpy.context.scene
    floor = bpy.data.meshes.new("floor")
    floor.from_pydata([(-9, -9, 0), (9, -9, 0), (9, 9, 0), (-9, 9, 0)], [], [(0, 1, 2, 3)])
    scene.collection.objects.link(bpy.data.objects.new("floor", floor))
    sun = bpy.data.objects.new("sun", bpy.data.lights.new("sun", "SUN"))
    sun.data.energy, sun.data.angle = 3.2, 0.1
    sun.rotation_euler = (math.radians(48), 0, math.radians(35))
    scene.collection.objects.link(sun)
    scene.world = bpy.data.worlds.new("w")
    scene.world.use_nodes = True
    scene.world.node_tree.nodes["Background"].inputs[0].default_value = (0.75, 0.8, 0.9, 1)
    scene.world.node_tree.nodes["Background"].inputs[1].default_value = 0.7
    camera = bpy.data.objects.new("camera", bpy.data.cameras.new("camera"))
    camera.data.lens = 85
    camera.location, camera.rotation_euler = (0, -9.4, 1.5), (math.radians(84), 0, 0)
    scene.collection.objects.link(camera)
    scene.camera = camera
    scene.render.engine = "CYCLES"
    scene.cycles.samples = 40
    scene.render.resolution_x, scene.render.resolution_y = 2700, 900
    scene.view_settings.view_transform = "AgX"
    scene.render.filepath = os.path.abspath(option("--preview"))
    bpy.ops.render.render(write_still=True)
if option("--blend"):
    bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(option("--blend")))
