"""Shared pieces of the flora scripts (Blender 5.3, headless, deterministic).

Blender works with z up; the glTF exporter writes y up, so (x, y, z) here is (x, z, -y) there.
Every mesh carries COLOR_0 (linear tint, multiplies the texture) and TEXCOORD_1 = (wind bend weight,
ambient occlusion). See docs/place/README.md.
"""

from __future__ import annotations

import sys
from pathlib import Path

import bpy
import numpy as np


def script_args() -> dict[str, str]:
    raw = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    return {raw[i].lstrip("-"): raw[i + 1] for i in range(0, len(raw), 2)}


def reset() -> bpy.types.Scene:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    return bpy.context.scene


def unit(v: np.ndarray) -> np.ndarray:
    return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)


class Part:
    """Growing polygon soup with per-vertex attributes; one material."""

    def __init__(self, material: str) -> None:
        self.material = material
        self.data: dict[str, list[np.ndarray]] = {k: [] for k in ("p", "n", "uv", "c", "w")}
        self.tris: list[np.ndarray] = []
        self.count = 0

    def add(self, p, n, uv, c, w, tris) -> None:
        size = len(p)
        for key, value in zip(("p", "n", "uv", "c", "w"), (p, n, uv, c, w), strict=True):
            self.data[key].append(np.broadcast_to(value, (size, np.shape(value)[-1])))
        self.tris.append(np.asarray(tris) + self.count)
        self.count += size

    def arrays(self) -> dict[str, np.ndarray]:
        return {k: np.concatenate(v).astype(np.float32) for k, v in self.data.items()}


def material(name: str, double_sided: bool = False) -> bpy.types.Material:
    m = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    m.use_backface_culling = not double_sided
    m.use_nodes = True
    if not any(n.type == "VERTEX_COLOR" for n in m.node_tree.nodes):
        shader = next(n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
        shader.inputs["Roughness"].default_value = 0.85
        node = m.node_tree.nodes.new("ShaderNodeVertexColor")
        node.layer_name = "Color"
        m.node_tree.links.new(node.outputs["Color"], shader.inputs["Base Color"])
    return m


def build(name: str, parts: list[Part], double_sided: set[str]) -> bpy.types.Object:
    parts = [p for p in parts if p.count]
    sets = [p.arrays() for p in parts]
    a = {k: np.concatenate([s[k] for s in sets]) for k in sets[0]}
    offsets = np.cumsum([0] + [p.count for p in parts[:-1]])
    tris = [np.concatenate(p.tris) + o for p, o in zip(parts, offsets, strict=True)]
    slots = np.concatenate([np.full(len(t), i) for i, t in enumerate(tris)])
    faces = np.concatenate(tris).astype(np.int32)

    me = bpy.data.meshes.new(name)
    me.vertices.add(len(a["p"]))
    me.vertices.foreach_set("co", a["p"].ravel())
    me.loops.add(faces.size)
    me.loops.foreach_set("vertex_index", faces.ravel())
    me.polygons.add(len(faces))
    me.polygons.foreach_set("loop_start", np.arange(0, faces.size, 3, dtype=np.int32))
    me.polygons.foreach_set("loop_total", np.full(len(faces), 3, dtype=np.int32))
    for p in parts:
        me.materials.append(material(p.material, p.material in double_sided))
    me.polygons.foreach_set("material_index", slots.astype(np.int32))
    loop = faces.ravel()
    me.uv_layers.new(name="UVMap").data.foreach_set("uv", a["uv"][loop].ravel())
    # The exporter writes 1 - v, so the occlusion is stored upside down here.
    second = np.stack([a["w"][:, 0], 1 - a["w"][:, 1]], 1)
    me.uv_layers.new(name="WindAo").data.foreach_set("uv", second[loop].ravel())
    rgba = np.concatenate([np.clip(a["c"], 0, 1), np.ones((len(a["c"]), 1), np.float32)], 1)
    me.color_attributes.new("Color", "FLOAT_COLOR", "POINT").data.foreach_set("color", rgba.ravel())
    me.update()
    me.validate()
    me.polygons.foreach_set("use_smooth", np.ones(len(me.polygons), dtype=bool))
    me.normals_split_custom_set_from_vertices(unit(a["n"]).tolist())
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    print(f"{name}: {len(faces)} triangles, {len(a['p'])} vertices")
    return ob


def export(path: str) -> None:
    Path(path).parent.mkdir(parents=True, exist_ok=True)
    bpy.ops.export_scene.gltf(
        filepath=path,
        export_format="GLB",
        export_yup=True,
        export_normals=True,
        export_texcoords=True,
        export_vertex_color="ACTIVE",
        export_all_vertex_colors=False,
        export_animations=False,
        export_image_format="NONE",
    )


def noise3(p: np.ndarray, seed: int) -> np.ndarray:
    """Smooth value noise in [-1, 1] with unit cells."""
    i = np.floor(p).astype(np.int64)
    f = p - i
    f = f * f * (3 - 2 * f)
    out = np.zeros(len(p))
    for k in range(8):
        o = np.array([k & 1, k >> 1 & 1, k >> 2 & 1])
        c = i + o
        h = (
            c[:, 0] * 374761393 + c[:, 1] * 668265263 + c[:, 2] * 1274126177 + seed * 974711
        ) & 0x7FFFFFFF
        h = ((h ^ (h >> 13)) * 1103515245) & 0x7FFFFFFF
        v = ((h ^ (h >> 16)) & 0xFFFF) / 32767.5 - 1
        out += v * np.prod(np.where(o == 1, f, 1 - f), axis=1)
    return out


def flat_material(ob: bpy.types.Object, kind: str, atlas: dict[str, str] | None = None) -> None:
    """Unlit materials for baking: `albedo` (tint x texture x occlusion) or `normal` (object)."""
    for slot, old in enumerate(list(ob.data.materials)):
        m = bpy.data.materials.new(f"{old.name}_{kind}")
        m.use_nodes = True
        t = m.node_tree
        t.nodes.clear()
        out = t.nodes.new("ShaderNodeOutputMaterial")
        emit = t.nodes.new("ShaderNodeEmission")
        surface = emit.outputs[0]
        image = (atlas or {}).get(old.name)
        tex = None
        if image:
            tex = t.nodes.new("ShaderNodeTexImage")
            tex.image = bpy.data.images.load(image, check_existing=True)
            uv = t.nodes.new("ShaderNodeUVMap")
            uv.uv_map = "UVMap"
            t.links.new(uv.outputs[0], tex.inputs[0])
        if kind == "albedo":
            col = t.nodes.new("ShaderNodeVertexColor")
            col.layer_name = "Color"
            wind = t.nodes.new("ShaderNodeUVMap")
            wind.uv_map = "WindAo"
            split = t.nodes.new("ShaderNodeSeparateXYZ")
            t.links.new(wind.outputs[0], split.inputs[0])
            ao = t.nodes.new("ShaderNodeMath")
            ao.operation = "SUBTRACT"
            ao.inputs[0].default_value = 1
            t.links.new(split.outputs[1], ao.inputs[1])
            scale = t.nodes.new("ShaderNodeVectorMath")
            scale.operation = "SCALE"
            t.links.new(ao.outputs[0], scale.inputs["Scale"])
            if tex:
                mul = t.nodes.new("ShaderNodeVectorMath")
                mul.operation = "MULTIPLY"
                t.links.new(col.outputs[0], mul.inputs[0])
                t.links.new(tex.outputs[0], mul.inputs[1])
                t.links.new(mul.outputs[0], scale.inputs[0])
            else:
                t.links.new(col.outputs[0], scale.inputs[0])
            t.links.new(scale.outputs[0], emit.inputs[0])
        else:
            geo = t.nodes.new("ShaderNodeNewGeometry")
            back = t.nodes.new("ShaderNodeVectorMath")
            back.operation = "SCALE"
            sign = t.nodes.new("ShaderNodeMath")
            sign.operation = "MULTIPLY_ADD"
            sign.inputs[1].default_value, sign.inputs[2].default_value = -2, 1
            t.links.new(geo.outputs["Backfacing"], sign.inputs[0])
            t.links.new(geo.outputs["Normal"], back.inputs[0])
            t.links.new(sign.outputs[0], back.inputs["Scale"])
            turn = t.nodes.new("ShaderNodeVectorTransform")
            turn.vector_type = "NORMAL"
            turn.convert_from, turn.convert_to = "WORLD", "OBJECT"
            t.links.new(back.outputs[0], turn.inputs[0])
            half = t.nodes.new("ShaderNodeVectorMath")
            half.operation = "MULTIPLY_ADD"
            half.inputs[1].default_value = (0.5, 0.5, 0.5)
            half.inputs[2].default_value = (0.5, 0.5, 0.5)
            t.links.new(turn.outputs[0], half.inputs[0])
            t.links.new(half.outputs[0], emit.inputs[0])
        if tex:
            cut = t.nodes.new("ShaderNodeMath")
            cut.operation = "GREATER_THAN"
            cut.inputs[1].default_value = 0.5
            t.links.new(tex.outputs[1], cut.inputs[0])
            clear = t.nodes.new("ShaderNodeBsdfTransparent")
            mix = t.nodes.new("ShaderNodeMixShader")
            t.links.new(cut.outputs[0], mix.inputs[0])
            t.links.new(clear.outputs[0], mix.inputs[1])
            t.links.new(emit.outputs[0], mix.inputs[2])
            surface = mix.outputs[0]
        t.links.new(surface, out.inputs[0])
        ob.data.materials[slot] = m


def render_flat(path: str, width: int, height: int, raw: bool, samples: int = 24) -> np.ndarray:
    """Transparent emission render; returns RGBA floats, row 0 at the top, not premultiplied."""
    sc = bpy.context.scene
    sc.render.engine = "CYCLES"
    sc.cycles.device = "CPU"
    sc.cycles.samples = samples
    sc.cycles.use_denoising = False
    sc.cycles.seed = 1
    sc.cycles.transparent_max_bounces = 64
    sc.render.threads_mode, sc.render.threads = "FIXED", 6
    sc.render.film_transparent = True
    sc.render.resolution_x, sc.render.resolution_y = width, height
    sc.render.resolution_percentage = 100
    sc.view_settings.view_transform = "Raw" if raw else "Standard"
    sc.render.image_settings.file_format = "PNG"
    sc.render.image_settings.color_mode = "RGBA"
    sc.render.filepath = path
    bpy.ops.render.render(write_still=True)
    im = bpy.data.images.load(path)
    im.colorspace_settings.name = "Non-Color"
    px = np.empty(width * height * 4, np.float32)
    im.pixels.foreach_get(px)
    bpy.data.images.remove(im)
    return px.reshape(height, width, 4)[::-1]


def dilate(px: np.ndarray, rounds: int = 24) -> np.ndarray:
    """Spread the colour of the covered texels into the empty ones, so mipmaps have no fringe."""
    rgb = np.pad(px[..., :3], ((1, 1), (1, 1), (0, 0)))
    known = np.pad(px[..., 3] > 0.35, 1)
    mean = rgb[known].mean(0) if known.any() else np.zeros(3)
    inner = np.zeros_like(known)
    inner[1:-1, 1:-1] = True
    for _ in range(rounds):
        total, count = np.zeros_like(rgb), np.zeros(known.shape)
        for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0)):
            k = np.roll(known, (dy, dx), (0, 1))
            total += np.roll(rgb, (dy, dx), (0, 1)) * k[..., None]
            count += k
        new = ~known & (count > 0) & inner
        rgb[new] = total[new] / count[new][:, None]
        known |= new
    rgb[~known] = mean
    return np.concatenate([rgb[1:-1, 1:-1], px[..., 3:]], -1)


def save_png(path: str, px: np.ndarray) -> None:
    h, w = px.shape[:2]
    im = bpy.data.images.new("out", w, h, alpha=True)
    im.colorspace_settings.name = "Non-Color"
    im.alpha_mode = "CHANNEL_PACKED"
    im.pixels.foreach_set(np.clip(px[::-1], 0, 1).astype(np.float32).ravel())
    im.filepath_raw, im.file_format = path, "PNG"
    im.save()
    bpy.data.images.remove(im)


def save_raw(path: str, px: np.ndarray) -> None:
    Path(path).write_bytes((np.clip(px, 0, 1) * 255 + 0.5).astype(np.uint8).tobytes())
