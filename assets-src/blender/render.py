"""Review renders of a built GLB (Cycles, low sun). Not part of the asset build.

blender -b --factory-startup -P render.py -- --glb a.glb --out a.png --cam x,y,z --look x,y,z
  [--lod 0] [--lens 35] [--size 1100x700] [--spp 48] [--sun az,el] [--extra b.glb@x,y,z,rotZ;...]
Coordinates are in the scene frame (+X west, +Y up, +Z north).
"""

import math
import sys
from pathlib import Path

import bpy
from mathutils import Matrix, Vector

sys.path.insert(0, str(Path(__file__).parent))
from kit import script_args  # noqa: E402

a = script_args()


def vec(s):
    x, y, z = (float(c) for c in s.split(","))
    return Vector((x, -z, y))


bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
lod = a.get("lod", "0")


def load(path, mats):
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=path)
    new = [o for o in bpy.data.objects if o not in before]
    keep = [o for o in new if o.type == "MESH" and o.name.split(".")[0] == f"LOD{lod}"]
    for o in new:
        if o not in keep:
            bpy.data.objects.remove(o)
    for o in keep:
        base = o.matrix_world.copy()
        for i, m in enumerate(mats):
            c = o if i == 0 else o.copy()
            if i:
                sc.collection.objects.link(c)
            c.matrix_world = m @ base
    return keep


load(a["glb"], [Matrix.Identity(4)])
groups: dict = {}
for item in filter(None, a.get("extra", "").split(";")):
    path, at = item.split("@")
    x, y, z, r = (float(c) for c in at.split(","))
    groups.setdefault(path, []).append(Matrix.Translation((x, -z, y)) @ Matrix.Rotation(math.radians(-r), 4, "Y"))
for path, mats in groups.items():
    load(path, mats)

for m in bpy.data.materials:
    if not m.use_nodes:
        continue
    nt = m.node_tree
    bsdf = next((n for n in nt.nodes if n.type == "BSDF_PRINCIPLED"), None)
    if bsdf is None:
        continue
    name = m.name.split(".")[0]
    inp = bsdf.inputs["Base Color"]
    col = nt.nodes.new("ShaderNodeVertexColor")
    mix = nt.nodes.new("ShaderNodeMix")
    mix.data_type, mix.blend_type = "RGBA", "MULTIPLY"
    mix.inputs[0].default_value = 1
    if inp.links:
        src = inp.links[0].from_socket
        nt.links.new(src, mix.inputs[6])
    else:
        mix.inputs[6].default_value = inp.default_value
    if a.get("ao") == "1":  # show the baked occlusion alone
        nt.links.new(col.outputs[1], mix.inputs[6])
        mix.inputs[7].default_value = (1, 1, 1, 1)
    else:
        nt.links.new(col.outputs[0], mix.inputs[7])
    out = mix.outputs[2]
    if name in ("module-glass", "module-back"):
        # Preview of half-cut cells from the metric UVs; the web draws its own.
        uv = nt.nodes.new("ShaderNodeUVMap")
        br = nt.nodes.new("ShaderNodeTexBrick")
        br.offset = 0
        br.inputs["Scale"].default_value = 1
        br.inputs["Brick Width"].default_value = 2.38 / 26
        br.inputs["Row Height"].default_value = 1.3 / 6
        br.inputs["Mortar Size"].default_value = 0.0022
        dark = (0.012, 0.017, 0.028, 1)
        br.inputs["Color1"].default_value = br.inputs["Color2"].default_value = dark
        br.inputs["Mortar"].default_value = (0.35, 0.37, 0.4, 1)
        nt.links.new(uv.outputs[0], br.inputs["Vector"])
        out = br.outputs[0]
    nt.links.new(out, inp)
    if name == "lamp":
        bsdf.inputs["Emission Strength"].default_value = 2

# Ground
bpy.ops.mesh.primitive_plane_add(size=4000)
g = bpy.context.object
gm = bpy.data.materials.new("ground")
gm.use_nodes = True
nt = gm.node_tree
bsdf = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED")
noise = nt.nodes.new("ShaderNodeTexNoise")
noise.inputs["Scale"].default_value = 60000
noise.inputs["Detail"].default_value = 6
ramp = nt.nodes.new("ShaderNodeValToRGB")
ramp.color_ramp.elements[0].color = (0.20, 0.155, 0.095, 1)
ramp.color_ramp.elements[1].color = (0.46, 0.38, 0.26, 1)
nt.links.new(noise.outputs[0], ramp.inputs[0])
nt.links.new(ramp.outputs[0], bsdf.inputs["Base Color"])
bsdf.inputs["Roughness"].default_value = 0.95
g.data.materials.append(gm)

az, el = (float(c) for c in a.get("sun", "215,22").split(","))  # azimuth from north, clockwise
w = bpy.data.worlds.new("sky")
sc.world = w
w.use_nodes = True
nt = w.node_tree
sky = nt.nodes.new("ShaderNodeTexSky")
sky.sun_elevation = math.radians(el)
# Sky texture: rotation 0 puts the sun on +Y (Blender), which is -Z here (south), east is -X.
sky.sun_rotation = math.radians(180 - az) * -1
bg = next(n for n in nt.nodes if n.type == "BACKGROUND")
nt.links.new(sky.outputs[0], bg.inputs[0])
bg.inputs[1].default_value = float(a.get("sky", "0.16"))

cam = bpy.data.cameras.new("cam")
cam.lens = float(a.get("lens", "35"))
cam.clip_end = 5000
co = bpy.data.objects.new("cam", cam)
sc.collection.objects.link(co)
eye, look = vec(a["cam"]), vec(a["look"])
co.location = eye
co.rotation_euler = (look - eye).to_track_quat("-Z", "Y").to_euler()
sc.camera = co

sc.render.engine = "CYCLES"
sc.cycles.device = "CPU"
sc.cycles.samples = int(a.get("spp", "48"))
sc.cycles.use_denoising = True
sc.cycles.seed = 1
sc.view_settings.view_transform = "AgX"
sc.view_settings.exposure = float(a.get("ev", "0"))
wpx, hpx = (int(c) for c in a.get("size", "1100x700").split("x"))
sc.render.resolution_x, sc.render.resolution_y = wpx, hpx
sc.render.threads_mode, sc.render.threads = "FIXED", 10
sc.render.image_settings.file_format = "PNG"
sc.render.filepath = a["out"]
bpy.ops.render.render(write_still=True)
print("RENDERED", a["out"])
