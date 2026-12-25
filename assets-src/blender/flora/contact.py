"""Contact sheet of a flora GLB under a plain sky (Cycles, CPU). Not part of the asset build.

blender -b --factory-startup -P contact.py -- --glb a.glb --atlas <png folder> --out a.png
    --nodes oak_a_LOD0,oak_b_LOD0 --gap 11 [--size 1500x560] [--sun az,el] [--lens 50]
    [--dist 30] [--eye 1.7] [--aim 3.2] [--bark <png>]
"""

import math
import sys
from pathlib import Path

import bpy
from mathutils import Vector

sys.path.insert(0, str(Path(__file__).parent))
from common import reset, script_args

a = script_args()
sc = reset()
bpy.ops.import_scene.gltf(filepath=a["glb"])
names = a["nodes"].split(",")
gap = float(a.get("gap", 11))
for ob in list(bpy.data.objects):
    if ob.name not in names:
        bpy.data.objects.remove(ob)
for i, name in enumerate(names):
    bpy.data.objects[name].location = ((i - (len(names) - 1) / 2) * gap, 0, 0)

for m in bpy.data.materials:
    t = m.node_tree
    if not t:
        continue
    bsdf = next((n for n in t.nodes if n.type == "BSDF_PRINCIPLED"), None)
    if not bsdf:
        continue
    for link in list(bsdf.inputs["Base Color"].links):
        t.links.remove(link)
    col = t.nodes.new("ShaderNodeVertexColor")
    col.layer_name = "Color"
    uv1 = t.nodes.new("ShaderNodeUVMap")
    uv1.uv_map = "UVMap.001"
    sep = t.nodes.new("ShaderNodeSeparateXYZ")
    t.links.new(uv1.outputs[0], sep.inputs[0])
    ao = t.nodes.new("ShaderNodeMath")
    ao.operation = "SUBTRACT"
    ao.inputs[0].default_value = 1
    t.links.new(sep.outputs[1], ao.inputs[1])
    tint = t.nodes.new("ShaderNodeVectorMath")
    tint.operation = "SCALE"
    t.links.new(col.outputs[0], tint.inputs[0])
    t.links.new(ao.outputs[0], tint.inputs["Scale"])
    last = tint.outputs[0]
    image = None
    if m.name.startswith("oak_leaf"):
        image = f"{a['atlas']}/oak_leaf_color.png"
    elif m.name.startswith("oak_bark") and "bark" in a:
        image = a["bark"]
    if image:
        tex = t.nodes.new("ShaderNodeTexImage")
        tex.image = bpy.data.images.load(image, check_existing=True)
        uv = t.nodes.new("ShaderNodeUVMap")
        uv.uv_map = "UVMap"
        t.links.new(uv.outputs[0], tex.inputs[0])
        mul = t.nodes.new("ShaderNodeVectorMath")
        mul.operation = "MULTIPLY"
        t.links.new(last, mul.inputs[0])
        t.links.new(tex.outputs[0], mul.inputs[1])
        last = mul.outputs[0]
        if m.name.startswith("oak_leaf"):
            cut = t.nodes.new("ShaderNodeMath")
            cut.operation = "GREATER_THAN"
            cut.inputs[1].default_value = 0.5
            t.links.new(tex.outputs[1], cut.inputs[0])
            # Leaf normals of the atlas and light through the leaves, as the web shader should do.
            nt = t.nodes.new("ShaderNodeTexImage")
            nt.image = bpy.data.images.load(
                f"{a['atlas']}/oak_leaf_normal.png", check_existing=True
            )
            nt.image.colorspace_settings.name = "Non-Color"
            t.links.new(uv.outputs[0], nt.inputs[0])
            nm = t.nodes.new("ShaderNodeNormalMap")
            nm.uv_map = "UVMap"
            nm.inputs["Strength"].default_value = 0.6
            t.links.new(nt.outputs[0], nm.inputs["Color"])
            t.links.new(nm.outputs[0], bsdf.inputs["Normal"])
            thin = t.nodes.new("ShaderNodeBsdfTranslucent")
            t.links.new(last, thin.inputs[0])
            half = t.nodes.new("ShaderNodeMixShader")
            half.inputs[0].default_value = 0.3
            clear = t.nodes.new("ShaderNodeBsdfTransparent")
            see = t.nodes.new("ShaderNodeMixShader")
            out = next(n for n in t.nodes if n.type == "OUTPUT_MATERIAL")
            t.links.new(bsdf.outputs[0], half.inputs[1])
            t.links.new(thin.outputs[0], half.inputs[2])
            t.links.new(cut.outputs[0], see.inputs[0])
            t.links.new(clear.outputs[0], see.inputs[1])
            t.links.new(half.outputs[0], see.inputs[2])
            t.links.new(see.outputs[0], out.inputs[0])
    if m.name.startswith("grass"):
        # Both sides keep the normal of the mesh: no flip on the back face.
        geo = t.nodes.new("ShaderNodeNewGeometry")
        sign = t.nodes.new("ShaderNodeMath")
        sign.operation = "MULTIPLY_ADD"
        sign.inputs[1].default_value, sign.inputs[2].default_value = -2, 1
        t.links.new(geo.outputs["Backfacing"], sign.inputs[0])
        keep = t.nodes.new("ShaderNodeVectorMath")
        keep.operation = "SCALE"
        t.links.new(geo.outputs["Normal"], keep.inputs[0])
        t.links.new(sign.outputs[0], keep.inputs["Scale"])
        t.links.new(keep.outputs[0], bsdf.inputs["Normal"])
    t.links.new(last, bsdf.inputs["Base Color"])
    bsdf.inputs["Roughness"].default_value = 0.6 if m.name.startswith("oak_leaf") else 0.9

ground = bpy.data.meshes.new("g")
ground.from_pydata(
    [(-200, -200, 0), (200, -200, 0), (200, 200, 0), (-200, 200, 0)], [], [(0, 1, 2, 3)]
)
g = bpy.data.objects.new("g", ground)
gm = bpy.data.materials.new("g")
gm.use_nodes = True
next(n for n in gm.node_tree.nodes if n.type == "BSDF_PRINCIPLED").inputs[
    "Base Color"
].default_value = (0.33, 0.25, 0.14, 1)
ground.materials.append(gm)
sc.collection.objects.link(g)

az, el = (math.radians(float(v)) for v in a.get("sun", "-55,35").split(","))
sun = bpy.data.objects.new("sun", bpy.data.lights.new("sun", "SUN"))
sun.data.energy, sun.data.angle, sun.data.color = 4.2, 0.01, (1, 0.93, 0.82)
to = Vector((math.sin(az) * math.cos(el), -math.cos(az) * math.cos(el), math.sin(el)))
sun.rotation_euler = to.to_track_quat("Z", "Y").to_euler()
sc.collection.objects.link(sun)
w = bpy.data.worlds.new("w")
sc.world = w
w.use_nodes = True
next(n for n in w.node_tree.nodes if n.type == "BACKGROUND").inputs[0].default_value = (
    0.42,
    0.58,
    0.85,
    1,
)

cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
sc.collection.objects.link(cam)
sc.camera = cam
cam.data.lens = float(a.get("lens", 50))
cam.location = (0, -float(a.get("dist", 30)), float(a.get("eye", 1.7)))
aim = Vector((0, 0, float(a.get("aim", 3.2))))
cam.rotation_euler = (aim - cam.location).to_track_quat("-Z", "Y").to_euler()

sc.render.engine = "CYCLES"
sc.cycles.device = "CPU"
sc.cycles.samples = int(a.get("spp", 40))
sc.cycles.transparent_max_bounces = 48
sc.render.threads_mode, sc.render.threads = "FIXED", 6
sc.render.resolution_x, sc.render.resolution_y = (
    int(v) for v in a.get("size", "1500x560").split("x")
)
sc.view_settings.view_transform = "AgX"
sc.render.image_settings.file_format = "PNG"
sc.render.filepath = a["out"]
bpy.ops.render.render(write_still=True)
