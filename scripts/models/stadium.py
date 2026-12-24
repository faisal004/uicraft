"""Models the crowd and the seat of the Stadium QR stands: public/models/stadium.glb.

  /Applications/Blender.app/Contents/MacOS/Blender -b -P scripts/models/stadium.py

Each fan is one mesh, seated with hands on the lap, with two morph targets: "up"
stands with both arms raised and "hold" stands gripping a card. UV carries (color region, baked shade), like the umbrella people.
"""
import os

HERE = os.path.dirname(os.path.abspath(__file__))
exec(open(os.path.join(HERE, "umbrella-plaza.py")).read().split("bpy.ops.wm.read_factory_settings")[0])

JOINTS = {"thigh": HIP, "shin": KNEE, "foot": ANKLE, "upper": SHOULDER, "fore": ELBOW, "hand": WRIST}
SIT = {"thigh": -1.5, "shin": 0.06, "foot": 0.0, "upper": -0.5, "fore": -1.35, "hand": -1.3, "lean": 0.1, "drop": -0.235}
RISE = {"thigh": 0.0, "shin": 0.0, "foot": 0.0, "upper": -1.9, "fore": -2.6, "hand": -2.6, "lean": 0.0, "drop": 0.0}
HOLD = dict(RISE, upper=-0.6, fore=-2.0, hand=-2.0)


def spin(p, a):
    c, s = math.cos(a), math.sin(a)
    return np.stack([p[..., 0], c * p[..., 1] - s * p[..., 2], s * p[..., 1] + c * p[..., 2]], -1)


def pose(verts, weights, angles):
    neck = V(0, 0.865, -0.01)
    out = verts * weights[:, 0:1] + (neck + spin(verts - neck, angles["lean"])) * weights[:, 1:2]
    for letter, side in (("L", 1), ("R", -1)):
        for chain in (("thigh", "shin", "foot"), ("upper", "fore", "hand")):
            at = V(*JOINTS[chain[0]]) * V(side, 1, 1)
            for i, part in enumerate(chain):
                rest = V(*JOINTS[part]) * V(side, 1, 1)
                if i:
                    before = V(*JOINTS[chain[i - 1]]) * V(side, 1, 1)
                    at = at + spin(rest - before, angles[chain[i - 1]])
                out += (at + spin(verts - rest, angles[part])) * weights[:, [BONES.index(part + letter)]]
    return out + V(0, angles["drop"], 0)


def fan(name, spec):
    spec = {k: v for k, v in spec.items() if k != "bag"}
    verts, tris, normal, region, shade, weights = build(spec, 0.075)
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(to_blender(pose(verts, weights, SIT)).tolist(), [], tris.tolist())
    mesh.polygons.foreach_set("use_smooth", [True] * len(tris))
    uv = mesh.uv_layers.new(name="UVMap")
    for loop in mesh.loops:
        uv.data[loop.index].uv = (float(region[loop.vertex_index]), 1 - float(shade[loop.vertex_index]))
    thing = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(thing)
    thing.shape_key_add(name="Basis")
    for label, angles in (("up", RISE), ("hold", HOLD)):
        key = thing.shape_key_add(name=label)
        for i, spot in enumerate(to_blender(pose(verts, weights, angles))):
            key.data[i].co = spot.tolist()
    print("MODEL", name, "tris", len(tris), flush=True)


def seat():
    m = Model()
    across, rows = 5, []
    profile = [(0.2, 0.235), (0.21, 0.25), (0.12, 0.252), (0.0, 0.244), (-0.09, 0.25), (-0.14, 0.29), (-0.165, 0.38), (-0.185, 0.5), (-0.2, 0.6), (-0.215, 0.61)]
    for z, y in profile:
        for i in range(across):
            t = i / (across - 1) * 2 - 1
            wide = 0.205 - 0.05 * max(0, (y - 0.45) / 0.16) ** 2
            cup = 0.028 * abs(t) ** 3
            rows.append((t * wide, y + (cup if y < 0.28 else 0) - (0.03 * abs(t) ** 4 if y > 0.55 else 0), z + (cup * 1.6 if y > 0.28 else 0)))
    faces = [(r * across + i, r * across + i + 1, (r + 1) * across + i + 1, (r + 1) * across + i) for r in range(len(profile) - 1) for i in range(across - 1)]
    m.raw(rows, faces, "ffffff")
    m.box((0, 0.13, -0.05), (0.05, 0.22, 0.05), "3a3f45")
    m.box((0, 0.225, 0.02), (0.3, 0.02, 0.05), "3a3f45", bevel=0)
    return m


bpy.ops.wm.read_factory_settings(use_empty=True)
cast = {spec["name"]: spec for spec in PEOPLE}
for look in ("puffer", "flatcap", "hoodie", "suit", "skirt", "trench"):
    fan("fan_" + look, cast[look])
finish("seat", seat())
out = os.path.join(ROOT, "public/models/stadium.glb")
bpy.ops.export_scene.gltf(filepath=out, export_format="GLB", export_yup=True, export_animations=False, export_materials="NONE",
                          export_morph=True, export_morph_normal=True, export_vertex_color="ACTIVE", export_active_vertex_color_when_no_material=True)
shrink(out)

data = open(out, "rb").read()
size = struct.unpack_from("<I", data, 12)[0]
doc, rest = json.loads(data[20:20 + size]), data[20 + size:]
for mesh in doc["meshes"]:
    for part in mesh["primitives"]:
        for target in part.get("targets", []):
            doc["accessors"][target["POSITION"]].update(min=[-2, -2, -2], max=[2, 2, 2])
text = json.dumps(doc, separators=(",", ":")).encode()
text += b" " * (-len(text) % 4)
open(out, "wb").write(struct.pack("<4sII", b"glTF", 2, 20 + len(text) + len(rest)) + struct.pack("<I4s", len(text), b"JSON") + text + rest)
print("MODEL bytes", os.path.getsize(out))
