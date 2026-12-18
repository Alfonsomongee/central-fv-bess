/**
 * Parametric 3D assets (ADR 0003 & ADR 0012). Run with `pnpm assets:build`; it writes
 * `apps/web/public/assets/<name>.glb`. Every dimension comes from the registry or the layout.
 *
 * Axes: right-handed glTF / Three.js frame (+X west, +Y up, +Z north; 1 u = 1 m; see
 * apps/web/src/scene/frame.ts). Every asset's bounding box matches `expectedSizeM` within 1 %
 * (VALIDATION §2.6) and passes `gltf-validator` with zero errors.
 */
import { mkdir, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { NodeIO } from "@gltf-transform/core";
import { sceneMaterial } from "@vega/ui-tokens";
import { REPO_ROOT, loadInputs, type Inputs } from "./inputs.ts";
import { MeshBatch, assetDocument, material } from "./mesh.ts";

// Physical material responses (colour tokens live strictly in @vega/ui-tokens).
const GLASS = { metallic: 0.05, roughness: 0.14 };
const ALUMINIUM = { metallic: 0.85, roughness: 0.35 };
const STEEL = { metallic: 0.82, roughness: 0.42 };
const PAINT = { metallic: 0.08, roughness: 0.62 };
const CONCRETE = { metallic: 0.0, roughness: 0.92 };
const TRAFO = { metallic: 0.35, roughness: 0.52 };
const PORCELAIN = { metallic: 0.05, roughness: 0.22 };
const DARK_METAL = { metallic: 0.55, roughness: 0.48 };
const COPPER = { metallic: 0.92, roughness: 0.28 };
const COOLANT = { metallic: 0.25, roughness: 0.38 };

export interface AssetDef {
  readonly name: string;
  readonly build: (inp: Inputs) => ReturnType<typeof assetDocument>["doc"];
  /** Bounding box the registry implies, [x, y, z] in metres (VALIDATION §2.6). */
  readonly expectedSizeM: (inp: Inputs) => readonly [number, number, number];
}

function trackerModuleCount(inp: Inputs): number {
  const n = Math.round(inp.trackerLengthM / inp.num("pv.module_width_m"));
  if (Math.abs(n * inp.num("pv.module_width_m") - inp.trackerLengthM) > 1e-6) {
    throw new Error("tracker length is not a whole number of module widths");
  }
  return n;
}

const tracker: AssetDef = {
  name: "tracker-1p",
  build: (inp) => {
    const { doc, mesh } = assetDocument("tracker-1p", inp.registryHash);
    const len = inp.trackerLengthM;
    const tube = inp.num("asset.torque_tube_side_m");
    const thick = inp.num("asset.module_thickness_m");
    const modLen = inp.num("pv.module_length_m");
    // Validate whole-module-width tracker length invariant from the registry.
    trackerModuleCount(inp);
    const border = 0.04;
    const y0 = tube / 2;
    const y1 = y0 + thick;

    const glass = new MeshBatch();
    const frame = new MeshBatch();
    const steel = new MeshBatch();
    const drive = new MeshBatch();

    // Central torque tube and slew-drive motor housing at tracker midpoint.
    steel.addBox([-tube / 2, -tube / 2, -len / 2], [tube / 2, tube / 2, len / 2]);
    drive.addBox([-tube * 1.35, -tube / 2, -0.35], [tube * 1.35, tube / 2, 0.35]);

    // Continuous outer anodised aluminium frame rail (module-to-module seams & TOPCon cells are
    // rendered via the metric-UV procedural texture to keep 4.380 instances at locked 60 fps).
    frame.addBox([-modLen / 2, y0, -len / 2], [modLen / 2, y1, -len / 2 + border]);
    frame.addBox([-modLen / 2, y0, len / 2 - border], [modLen / 2, y1, len / 2]);
    frame.addBox([-modLen / 2, y0, -len / 2 + border], [-modLen / 2 + border, y1, len / 2 - border]);
    frame.addBox([modLen / 2 - border, y0, -len / 2 + border], [modLen / 2, y1, len / 2 - border]);

    // Active bifacial solar glass deck with metric UVs (1 UV unit = 1 metre)
    glass.addBox(
      [-modLen / 2 + border, y0 + 0.005, -len / 2 + border],
      [modLen / 2 - border, y1 - 0.002, len / 2 - border],
    );

    // 7 evenly spaced transverse mounting purlins underneath the array
    for (let k = 0; k < 7; k++) {
      const zc = -len * 0.45 + (k * len * 0.9) / 6;
      steel.addBox([-modLen * 0.44, y0 - 0.03, zc - 0.03], [modLen * 0.44, y0, zc + 0.03]);
    }

    mesh.addPrimitive(glass.toPrimitive(doc, material(doc, "module-glass", sceneMaterial.moduleGlass, GLASS.metallic, GLASS.roughness)));
    mesh.addPrimitive(frame.toPrimitive(doc, material(doc, "module-frame", sceneMaterial.moduleFrame, ALUMINIUM.metallic, ALUMINIUM.roughness)));
    mesh.addPrimitive(steel.toPrimitive(doc, material(doc, "galvanised-steel", sceneMaterial.galvanisedSteel, STEEL.metallic, STEEL.roughness)));
    mesh.addPrimitive(drive.toPrimitive(doc, material(doc, "dark-metal", sceneMaterial.darkMetal, DARK_METAL.metallic, DARK_METAL.roughness)));
    return doc;
  },
  expectedSizeM: (inp) => [
    inp.num("pv.module_length_m"),
    inp.num("asset.torque_tube_side_m") + inp.num("asset.module_thickness_m"),
    inp.trackerLengthM,
  ],
};

const pile: AssetDef = {
  name: "tracker-pile",
  build: (inp) => {
    const { doc, mesh } = assetDocument("tracker-pile", inp.registryHash);
    const s = inp.num("asset.pile_section_m");
    const h = inp.num("pv.tracker_axis_height_m");
    const fl = s * 0.22;
    const steel = new MeshBatch();
    // H-beam section (two flanges + central web) plus top bearing saddle
    steel.addBox([-s / 2, 0, -s / 2], [s / 2, h - 0.08, -s / 2 + fl]);
    steel.addBox([-s / 2, 0, s / 2 - fl], [s / 2, h - 0.08, s / 2]);
    steel.addBox([-fl / 2, 0, -s / 2 + fl], [fl / 2, h - 0.08, s / 2 - fl]);
    steel.addBox([-s / 2, h - 0.08, -s / 2], [s / 2, h, s / 2]);
    mesh.addPrimitive(steel.toPrimitive(doc, material(doc, "galvanised-steel", sceneMaterial.galvanisedSteel, STEEL.metallic, STEEL.roughness)));
    return doc;
  },
  expectedSizeM: (inp) => [
    inp.num("asset.pile_section_m"),
    inp.num("pv.tracker_axis_height_m"),
    inp.num("asset.pile_section_m"),
  ],
};

const container: AssetDef = {
  name: "bess-container",
  build: (inp) => {
    const { doc, mesh } = assetDocument("bess-container", inp.registryHash);
    const l = inp.num("bess.container_length_m");
    const w = inp.num("bess.container_width_m");
    const h = inp.num("bess.container_height_m");

    const shell = new MeshBatch();
    const dark = new MeshBatch();
    const steel = new MeshBatch();

    const post = 0.14;
    const baseH = 0.16;
    const topH = 0.14;

    // Corner ISO structural posts and bottom/top rails spanning exact envelope
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const x0 = sx < 0 ? -l / 2 : l / 2 - post;
        const z0 = sz < 0 ? -w / 2 : w / 2 - post;
        dark.addBox([x0, 0, z0], [x0 + post, h, z0 + post]);
      }
    }
    dark.addBox([-l / 2, 0, -w / 2], [l / 2, baseH, w / 2]);
    dark.addBox([-l / 2, h - topH, -w / 2], [l / 2, h, w / 2]);

    // Main recessed enclosure body
    const inset = 0.06;
    shell.addBox([-l / 2 + inset, baseH, -w / 2 + inset], [l / 2 - inset, h - topH, w / 2 - inset]);

    // Front and rear vertical corrugation ribs / cabinet door panels (6 bays along length)
    const baySpan = l - 2 * post - 0.12;
    const bays = 6;
    const bayW = baySpan / bays;
    for (let i = 0; i < bays; i++) {
      const bx0 = -baySpan / 2 + i * bayW + 0.04;
      const bx1 = bx0 + bayW - 0.08;
      // Front door panel leaf (-Z and +Z sides)
      shell.addBox([bx0, baseH + 0.08, -w / 2 + 0.02], [bx1, h - topH - 0.08, -w / 2 + inset]);
      shell.addBox([bx0, baseH + 0.08, w / 2 - inset], [bx1, h - topH - 0.08, w / 2 - 0.02]);
      // Door handle & vertical latch bar
      steel.addBox([bx1 - 0.12, baseH + 0.75, -w / 2], [bx1 - 0.07, baseH + 1.35, -w / 2 + 0.025]);
      // Upper louver grille band on every bay
      dark.addBox([bx0 + 0.08, h - topH - 0.44, -w / 2 + 0.01], [bx1 - 0.08, h - topH - 0.16, -w / 2 + 0.03]);
    }

    // End HVAC thermal-management unit louvers (+X and -X ends)
    for (const sx of [-1, 1]) {
      const xA = sx < 0 ? -l / 2 + 0.01 : l / 2 - 0.05;
      const xB = sx < 0 ? -l / 2 + 0.05 : l / 2 - 0.01;
      for (let r = 0; r < 5; r++) {
        const ry = baseH + 0.45 + r * 0.36;
        dark.addBox([xA, ry, -w * 0.36], [xB, ry + 0.18, w * 0.36]);
      }
    }

    // Twin rooftop exhaust fan shrouds inset flush inside top rail height
    for (const fx of [-l * 0.22, l * 0.22]) {
      steel.addCylinder([fx, h - topH - 0.05, 0], [fx, h - 0.01, 0], 0.48, 0.48, 12);
      dark.addCylinder([fx, h - 0.02, 0], [fx, h, 0], 0.4, 0.4, 12);
    }

    mesh.addPrimitive(shell.toPrimitive(doc, material(doc, "container-shell", sceneMaterial.containerShell, PAINT.metallic, PAINT.roughness)));
    mesh.addPrimitive(dark.toPrimitive(doc, material(doc, "dark-metal", sceneMaterial.darkMetal, DARK_METAL.metallic, DARK_METAL.roughness)));
    mesh.addPrimitive(steel.toPrimitive(doc, material(doc, "galvanised-steel", sceneMaterial.galvanisedSteel, STEEL.metallic, STEEL.roughness)));
    return doc;
  },
  expectedSizeM: (inp) => [
    inp.num("bess.container_length_m"),
    inp.num("bess.container_height_m"),
    inp.num("bess.container_width_m"),
  ],
};

/**
 * Interior cutaway of a 20 ft BESS enclosure (ADR 0003 layer 2 / ADR 0012):
 * exact same bounding box as `bess-container` with open front & roof frame revealing 8 modular
 * LFP battery racks, liquid-cooling manifold pipes, central PCS bay with copper busbars and
 * fire-suppression cylinders.
 */
const bessCutaway: AssetDef = {
  name: "bess-cutaway",
  build: (inp) => {
    const { doc, mesh } = assetDocument("bess-cutaway", inp.registryHash);
    const l = inp.num("bess.container_length_m");
    const w = inp.num("bess.container_width_m");
    const h = inp.num("bess.container_height_m");

    const frame = new MeshBatch();
    const racks = new MeshBatch();
    const modules = new MeshBatch();
    const coolant = new MeshBatch();
    const copper = new MeshBatch();
    const steel = new MeshBatch();

    const post = 0.12;
    const baseH = 0.16;
    const topH = 0.1;

    // Open structural skeleton matching exact outer dimensions
    frame.addBox([-l / 2, 0, -w / 2], [l / 2, baseH, w / 2]);
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const x0 = sx < 0 ? -l / 2 : l / 2 - post;
        const z0 = sz < 0 ? -w / 2 : w / 2 - post;
        frame.addBox([x0, 0, z0], [x0 + post, h, z0 + post]);
      }
      const x0 = sx < 0 ? -l / 2 : l / 2 - post;
      frame.addBox([x0, h - topH, -w / 2], [x0 + post, h, w / 2]);
    }
    for (const sz of [-1, 1]) {
      const z0 = sz < 0 ? -w / 2 : w / 2 - post;
      frame.addBox([-l / 2, h - topH, z0], [l / 2, h, z0 + post]);
    }
    // Rear structural wall (+Z) left intact as engineering backdrop
    steel.addBox([-l / 2 + post, baseH, w / 2 - 0.08], [l / 2 - post, h - topH, w / 2 - 0.02]);

    // 8 modular LFP racks (4 left of PCS bay, 4 right of PCS bay)
    const rackW = 0.52;
    const rackD = 0.92;
    const rackH = h - baseH - topH - 0.28;
    const pcsW = 1.04;
    const leftPositions = [-l * 0.4, -l * 0.3, -l * 0.2, -l * 0.1];
    const rightPositions = [l * 0.1, l * 0.2, l * 0.3, l * 0.4];
    const rackXs = [...leftPositions, ...rightPositions];

    for (const rx of rackXs) {
      racks.addBox([rx - rackW / 2, baseH + 0.04, -rackD * 0.25], [rx + rackW / 2, baseH + rackH, rackD * 0.75]);
      // 7 stacked LFP cell-pack trays per rack facing front (-Z)
      const tiers = 7;
      const tierH = (rackH - 0.16) / tiers;
      for (let t = 0; t < tiers; t++) {
        const ty0 = baseH + 0.08 + t * tierH + 0.02;
        const ty1 = ty0 + tierH - 0.04;
        modules.addBox([rx - rackW * 0.42, ty0, -rackD * 0.28], [rx + rackW * 0.42, ty1, -rackD * 0.22]);
      }
      // Vertical liquid-cooling riser pipe feeding each rack from top manifold
      coolant.addCylinder([rx, baseH + 0.2, rackD * 0.82], [rx, h - topH - 0.16, rackD * 0.82], 0.032, 0.032, 8);
    }

    // Overhead supply & return liquid-cooling main headers along container length
    coolant.addCylinder([-l * 0.44, h - topH - 0.14, rackD * 0.82], [l * 0.44, h - topH - 0.14, rackD * 0.82], 0.055, 0.055, 10);
    coolant.addCylinder([-l * 0.44, h - topH - 0.24, rackD * 0.68], [l * 0.44, h - topH - 0.24, rackD * 0.68], 0.045, 0.045, 10);

    // Central PCS / power-conversion bay with three vertical copper DC/AC busbars
    racks.addBox([-pcsW / 2, baseH + 0.04, -0.32], [pcsW / 2, baseH + rackH * 0.82, 0.56]);
    for (const bx of [-0.22, 0, 0.22]) {
      copper.addBox([bx - 0.035, baseH + 0.25, -0.36], [bx + 0.035, baseH + rackH * 0.78, -0.3]);
    }
    // Horizontal copper DC collector busbar linking left and right rack banks into PCS
    copper.addBox([-l * 0.42, baseH + rackH + 0.02, 0.05], [l * 0.42, baseH + rackH + 0.08, 0.14]);

    // Twin fire-suppression clean-agent cylinders near +X end
    for (const fz of [-0.45, 0.2]) {
      steel.addCylinder([l * 0.455, baseH + 0.04, fz], [l * 0.455, baseH + 1.55, fz], 0.13, 0.13, 10);
    }

    mesh.addPrimitive(frame.toPrimitive(doc, material(doc, "dark-metal", sceneMaterial.darkMetal, DARK_METAL.metallic, DARK_METAL.roughness)));
    mesh.addPrimitive(racks.toPrimitive(doc, material(doc, "rack-body", sceneMaterial.rackBody, TRAFO.metallic, TRAFO.roughness)));
    mesh.addPrimitive(modules.toPrimitive(doc, material(doc, "module-glass", sceneMaterial.moduleGlass, GLASS.metallic, GLASS.roughness)));
    mesh.addPrimitive(coolant.toPrimitive(doc, material(doc, "coolant", sceneMaterial.coolant, COOLANT.metallic, COOLANT.roughness)));
    mesh.addPrimitive(copper.toPrimitive(doc, material(doc, "copper", sceneMaterial.copper, COPPER.metallic, COPPER.roughness)));
    mesh.addPrimitive(steel.toPrimitive(doc, material(doc, "galvanised-steel", sceneMaterial.galvanisedSteel, STEEL.metallic, STEEL.roughness)));
    return doc;
  },
  expectedSizeM: (inp) => [
    inp.num("bess.container_length_m"),
    inp.num("bess.container_height_m"),
    inp.num("bess.container_width_m"),
  ],
};

/** 16 BESS MV skids (0,69/30 kV) placed inside the 3 m center gap of each 2×2 BESS block. */
const bessSkid: AssetDef = {
  name: "bess-skid",
  build: (inp) => {
    const { doc, mesh } = assetDocument("bess-skid", inp.registryHash);
    const l = inp.num("asset.bess_skid_length_m");
    const w = inp.num("asset.bess_skid_width_m");
    const h = inp.num("asset.bess_skid_height_m");

    const concrete = new MeshBatch();
    const trafo = new MeshBatch();
    const shell = new MeshBatch();
    const porcelain = new MeshBatch();
    const dark = new MeshBatch();

    const plinthH = 0.25;
    concrete.addBox([-l / 2, 0, -w / 2], [l / 2, plinthH, w / 2]);

    // MV transformer tank on -X half with cooling fins & 3 porcelain bushings reaching `h`
    const tankTop = h - 0.65;
    trafo.addBox([-l * 0.44, plinthH, -w * 0.36], [-l * 0.04, tankTop, w * 0.36]);
    for (let i = 0; i < 4; i++) {
      const fz = -w * 0.28 + (i * w * 0.56) / 3;
      trafo.addBox([-l * 0.48, plinthH + 0.2, fz - 0.03], [-l * 0.44, tankTop - 0.15, fz + 0.03]);
    }
    for (const bz of [-w * 0.22, 0, w * 0.22]) {
      porcelain.addInsulator([-l * 0.24, tankTop, bz], [-l * 0.24, h, bz], 0.05, 0.1, 4);
    }

    // RMU switchgear & LV combiner cabinet on +X half
    shell.addBox([l * 0.04, plinthH, -w * 0.4], [l * 0.46, h - 0.25, w * 0.4]);
    dark.addBox([l * 0.45, plinthH + 0.4, -w * 0.28], [l * 0.47, h - 0.55, w * 0.28]);

    mesh.addPrimitive(concrete.toPrimitive(doc, material(doc, "concrete", sceneMaterial.concrete, CONCRETE.metallic, CONCRETE.roughness)));
    mesh.addPrimitive(trafo.toPrimitive(doc, material(doc, "transformer-tank", sceneMaterial.transformerTank, TRAFO.metallic, TRAFO.roughness)));
    mesh.addPrimitive(shell.toPrimitive(doc, material(doc, "container-shell", sceneMaterial.containerShell, PAINT.metallic, PAINT.roughness)));
    mesh.addPrimitive(porcelain.toPrimitive(doc, material(doc, "porcelain", sceneMaterial.porcelain, PORCELAIN.metallic, PORCELAIN.roughness)));
    mesh.addPrimitive(dark.toPrimitive(doc, material(doc, "dark-metal", sceneMaterial.darkMetal, DARK_METAL.metallic, DARK_METAL.roughness)));
    return doc;
  },
  expectedSizeM: (inp) => [
    inp.num("asset.bess_skid_length_m"),
    inp.num("asset.bess_skid_height_m"),
    inp.num("asset.bess_skid_width_m"),
  ],
};

/** 20 PV MV transformer & switchgear stations placed along the south road of each PV block. */
const mvStation: AssetDef = {
  name: "mv-station",
  build: (inp) => {
    const { doc, mesh } = assetDocument("mv-station", inp.registryHash);
    const l = inp.num("asset.mv_station_length_m");
    const w = inp.num("asset.mv_station_width_m");
    const h = inp.num("asset.mv_station_height_m");

    const concrete = new MeshBatch();
    const shell = new MeshBatch();
    const trafo = new MeshBatch();
    const dark = new MeshBatch();
    const porcelain = new MeshBatch();

    const plinthH = 0.28;
    concrete.addBox([-l / 2, 0, -w / 2], [l / 2, plinthH, w / 2]);

    // Switchgear & inverter marshalling housing on east/west main half
    shell.addBox([-l * 0.48, plinthH, -w * 0.44], [l * 0.14, h - 0.12, w * 0.44]);
    dark.addBox([-l * 0.48, h - 0.12, -w * 0.46], [l * 0.16, h, w * 0.46]);
    // Front access doors & vent louvers
    dark.addBox([-l * 0.4, plinthH + 0.15, -w * 0.455], [-l * 0.14, h - 0.45, -w * 0.43]);
    dark.addBox([-l * 0.08, h - 0.95, -w * 0.455], [l * 0.08, h - 0.35, -w * 0.43]);

    // 7 MVA MV transformer bay on +X side with cooling radiators and 3 bushings
    const tankTop = h - 0.62;
    trafo.addBox([l * 0.2, plinthH, -w * 0.34], [l * 0.46, tankTop, w * 0.34]);
    for (let i = 0; i < 4; i++) {
      const fz = -w * 0.26 + (i * w * 0.52) / 3;
      trafo.addBox([l * 0.46, plinthH + 0.2, fz - 0.03], [l * 0.495, tankTop - 0.15, fz + 0.03]);
    }
    for (const bz of [-w * 0.2, 0, w * 0.2]) {
      porcelain.addInsulator([l * 0.33, tankTop, bz], [l * 0.33, h, bz], 0.05, 0.1, 4);
    }

    mesh.addPrimitive(concrete.toPrimitive(doc, material(doc, "concrete", sceneMaterial.concrete, CONCRETE.metallic, CONCRETE.roughness)));
    mesh.addPrimitive(shell.toPrimitive(doc, material(doc, "container-shell", sceneMaterial.containerShell, PAINT.metallic, PAINT.roughness)));
    mesh.addPrimitive(trafo.toPrimitive(doc, material(doc, "transformer-tank", sceneMaterial.transformerTank, TRAFO.metallic, TRAFO.roughness)));
    mesh.addPrimitive(dark.toPrimitive(doc, material(doc, "dark-metal", sceneMaterial.darkMetal, DARK_METAL.metallic, DARK_METAL.roughness)));
    mesh.addPrimitive(porcelain.toPrimitive(doc, material(doc, "porcelain", sceneMaterial.porcelain, PORCELAIN.metallic, PORCELAIN.roughness)));
    return doc;
  },
  expectedSizeM: (inp) => [
    inp.num("asset.mv_station_length_m"),
    inp.num("asset.mv_station_height_m"),
    inp.num("asset.mv_station_width_m"),
  ],
};

/**
 * Main power transformer `TR-30-220` (150 MVA, 30/220 kV): oil bund, flanking concrete fire walls,
 * steel tank, 4 radiator cooling banks with fan cowls, top cylindrical oil conservator drum,
 * 3 angled 220 kV HV porcelain bushings (-Z toward AIS) and 3 MV bushings (+Z toward GIS).
 */
const mainTrafo: AssetDef = {
  name: "tr-30-220",
  build: (inp) => {
    const { doc, mesh } = assetDocument("tr-30-220", inp.registryHash);
    const l = inp.num("asset.main_trafo_length_m");
    const w = inp.num("asset.main_trafo_width_m");
    const h = inp.num("asset.main_trafo_height_m");

    const concrete = new MeshBatch();
    const tank = new MeshBatch();
    const steel = new MeshBatch();
    const porcelain = new MeshBatch();
    const dark = new MeshBatch();

    const bundH = 0.5;
    const wallT = 0.35;
    const wallH = h * 0.72;

    // Concrete oil-containment bund & flanking fire blast walls on -X / +X sides
    concrete.addBox([-l / 2, 0, -w / 2], [l / 2, bundH, w / 2]);
    concrete.addBox([-l / 2, bundH, -w / 2], [-l / 2 + wallT, wallH, w / 2]);
    concrete.addBox([l / 2 - wallT, bundH, -w / 2], [l / 2, wallH, w / 2]);

    // Main transformer steel tank
    const tankL = l * 0.54;
    const tankW = w * 0.52;
    const tankTop = bundH + h * 0.48;
    tank.addBox([-tankL / 2, bundH, -tankW / 2], [tankL / 2, tankTop, tankW / 2]);

    // 4 banks of vertical cooling radiator fins on -X and +X flanks + bottom fan cowls
    for (const sx of [-1, 1]) {
      for (const rz of [-tankW * 0.28, tankW * 0.28]) {
        const rx0 = sx < 0 ? -tankL / 2 - 1.25 : tankL / 2 + 0.15;
        const rx1 = sx < 0 ? -tankL / 2 - 0.15 : tankL / 2 + 1.25;
        // Header pipes linking tank to radiator bank
        steel.addCylinder([sx * tankL * 0.5, tankTop - 0.4, rz], [sx * (tankL * 0.5 + 0.7), tankTop - 0.4, rz], 0.11, 0.11, 8);
        steel.addCylinder([sx * tankL * 0.5, bundH + 0.55, rz], [sx * (tankL * 0.5 + 0.7), bundH + 0.55, rz], 0.11, 0.11, 8);
        for (let f = 0; f < 6; f++) {
          const fz = rz - 0.55 + (f * 1.1) / 5;
          tank.addBox([rx0, bundH + 0.45, fz - 0.03], [rx1, tankTop - 0.25, fz + 0.03]);
        }
        // Cooling fan shroud under each radiator bank
        dark.addCylinder([(rx0 + rx1) / 2, bundH + 0.12, rz], [(rx0 + rx1) / 2, bundH + 0.44, rz], 0.42, 0.42, 10);
      }
    }

    // Top cylindrical oil conservator drum on support legs + Buchholz relay pipe
    const consY = tankTop + 1.15;
    const consR = 0.52;
    tank.addCylinder([-tankL * 0.38, consY, tankW * 0.22], [tankL * 0.38, consY, tankW * 0.22], consR, consR, 14);
    for (const lx of [-tankL * 0.28, tankL * 0.28]) {
      steel.addCylinder([lx, tankTop, tankW * 0.22], [lx, consY - consR * 0.8, tankW * 0.22], 0.08, 0.08, 6);
    }

    // 3 tall angled 220 kV HV porcelain bushings facing south (-Z toward AIS switchyard) reaching `h`
    for (const bx of [-tankL * 0.32, 0, tankL * 0.32]) {
      // Turret base
      tank.addCylinder([bx, tankTop, -tankW * 0.22], [bx, tankTop + 0.55, -tankW * 0.26], 0.24, 0.2, 10);
      // Tall shedded porcelain insulator column up to exact `h`
      porcelain.addInsulator(
        [bx, tankTop + 0.5, -tankW * 0.26],
        [bx, h - 0.14, -tankW * 0.46],
        0.13,
        0.24,
        10,
      );
      // Aluminium top terminal corona sphere/cap touching `h`
      steel.addCylinder([bx, h - 0.14, -tankW * 0.46], [bx, h, -tankW * 0.47], 0.14, 0.08, 8);
    }

    // 3 medium-voltage 30 kV bushings facing north (+Z toward GIS)
    for (const bx of [-tankL * 0.24, 0, tankL * 0.24]) {
      porcelain.addInsulator([bx, tankTop, tankW * 0.35], [bx, tankTop + 1.05, tankW * 0.42], 0.07, 0.13, 5);
    }

    // OLTC tap-changer marshalling cabinet on front face
    dark.addBox([-0.65, bundH + 0.4, -tankW / 2 - 0.32], [0.65, bundH + 2.2, -tankW / 2]);

    mesh.addPrimitive(concrete.toPrimitive(doc, material(doc, "concrete", sceneMaterial.concrete, CONCRETE.metallic, CONCRETE.roughness)));
    mesh.addPrimitive(tank.toPrimitive(doc, material(doc, "transformer-tank", sceneMaterial.transformerTank, TRAFO.metallic, TRAFO.roughness)));
    mesh.addPrimitive(steel.toPrimitive(doc, material(doc, "galvanised-steel", sceneMaterial.galvanisedSteel, STEEL.metallic, STEEL.roughness)));
    mesh.addPrimitive(porcelain.toPrimitive(doc, material(doc, "porcelain", sceneMaterial.porcelain, PORCELAIN.metallic, PORCELAIN.roughness)));
    mesh.addPrimitive(dark.toPrimitive(doc, material(doc, "dark-metal", sceneMaterial.darkMetal, DARK_METAL.metallic, DARK_METAL.roughness)));
    return doc;
  },
  expectedSizeM: (inp) => [
    inp.num("asset.main_trafo_length_m"),
    inp.num("asset.main_trafo_height_m"),
    inp.num("asset.main_trafo_width_m"),
  ],
};

/**
 * 220 kV Outdoor AIS Switchyard (`AIS-220KV`): twin 3D lattice steel portal gantries,
 * 3-phase aluminium tubular busbars, circuit breakers, disconnectors, CT/VT columns and surge arresters.
 */
const substationAis: AssetDef = {
  name: "substation-ais",
  build: (inp) => {
    const { doc, mesh } = assetDocument("substation-ais", inp.registryHash);
    const w = inp.num("asset.ais_yard_width_m");
    const d = inp.num("asset.ais_yard_depth_m");
    const h = inp.num("asset.ais_gantry_height_m");

    const steel = new MeshBatch();
    const concrete = new MeshBatch();
    const porcelain = new MeshBatch();
    const dark = new MeshBatch();

    const colHW = 0.65;
    const beamY0 = h * 0.68;
    const beamY1 = h * 0.78;
    const colXs = [-w / 2 + colHW, 0, w / 2 - colHW];
    const gantryZs = [-d / 2 + colHW, d / 2 - colHW];

    // Twin 3D lattice portal gantries (south line portal and north transformer portal)
    for (const gz of gantryZs) {
      for (const cx of colXs) {
        concrete.addBox([cx - colHW, 0, gz - colHW], [cx + colHW, 0.4, gz + colHW]);
        // 4 vertical lattice tiers from plinth up to lightning peak `h`
        const tiers = 4;
        for (let t = 0; t < tiers; t++) {
          const yA = 0.4 + (t * (beamY1 - 0.4)) / tiers;
          const yB = 0.4 + ((t + 1) * (beamY1 - 0.4)) / tiers;
          const sA = colHW * (1 - 0.35 * (t / tiers));
          const sB = colHW * (1 - 0.35 * ((t + 1) / tiers));
          steel.addLatticeSection(yA, yB, sA, sA, sB, sB, cx, gz, 0.08, 0.045);
        }
        // Tapered earth-wire peak spire reaching exact `h`
        steel.addLatticeSection(beamY1, h - 0.3, colHW * 0.65, colHW * 0.65, 0.08, 0.08, cx, gz, 0.06, 0.035);
        steel.addCylinder([cx, h - 0.3, gz], [cx, h, gz], 0.05, 0.02, 6);
      }

      // Continuous horizontal chords + diagonal truss web spanning the full width between columns
      const segs = 12;
      const span = w - 2 * colHW;
      const bw = 0.55;
      for (const sy of [beamY0, beamY1]) {
        for (const sz of [gz - bw, gz + bw]) {
          steel.addCylinder([-span / 2, sy, sz], [span / 2, sy, sz], 0.06, 0.06, 6);
        }
      }
      for (let s = 0; s < segs; s++) {
        const xA = -span / 2 + (s * span) / segs;
        const xB = -span / 2 + ((s + 1) * span) / segs;
        // Diagonal truss web on both front and back faces (ends buried inside chords: uncapped)
        steel.addCylinder([xA, beamY0, gz - bw], [xB, beamY1, gz - bw], 0.04, 0.04, 4, false);
        steel.addCylinder([xA, beamY1, gz + bw], [xB, beamY0, gz + bw], 0.04, 0.04, 4, false);
        steel.addCylinder([xA, beamY0, gz - bw], [xA, beamY1, gz + bw], 0.035, 0.035, 4, false);
      }
    }

    // 3-phase bay equipment columns (circuit breakers, disconnectors, CT/VT, surge arresters)
    const phaseXs: readonly [number, number, number] = [-w * 0.24, 0, w * 0.24];
    const equipZs: readonly [number, number, number, number] = [-d * 0.3, -d * 0.1, d * 0.12, d * 0.3];
    const gzSouth = -d / 2 + colHW;
    const gzNorth = d / 2 - colHW;
    const eqFirst = equipZs[0];
    const eqLast = equipZs[3];
    for (const px of phaseXs) {
      // High-level 220 kV tubular conductor spanning between portals
      steel.addCylinder([px, beamY0 - 1.4, gzSouth], [px, beamY0 - 1.4, gzNorth], 0.065, 0.065, 8);
      // Tension insulator strings at both portals
      porcelain.addInsulator([px, beamY0, gzSouth], [px, beamY0 - 1.4, gzSouth], 0.07, 0.15, 6);
      porcelain.addInsulator([px, beamY0, gzNorth], [px, beamY0 - 1.4, gzNorth], 0.07, 0.15, 6);

      // Bay apparatus row: pedestal + SF6 breaker / disconnector / CT / surge arrester
      for (let i = 0; i < equipZs.length; i++) {
        const ez = equipZs[i];
        if (ez === undefined) continue;
        concrete.addBox([px - 0.45, 0, ez - 0.45], [px + 0.45, 0.35, ez + 0.45]);
        steel.addBox([px - 0.22, 0.35, ez - 0.22], [px + 0.22, 2.3, ez + 0.22]);
        if (i === 1) {
          // SF6 circuit breaker operating cabinet & T-head interrupter chamber
          dark.addBox([px - 0.36, 0.65, ez - 0.34], [px + 0.36, 1.9, ez + 0.34]);
          porcelain.addInsulator([px, 2.3, ez], [px, 5.4, ez], 0.14, 0.24, 9);
          porcelain.addInsulator([px, 5.4, ez - 1.1], [px, 5.4, ez + 1.1], 0.13, 0.21, 7);
        } else {
          porcelain.addInsulator([px, 2.3, ez], [px, 5.3, ez], 0.1, 0.19, 8);
        }
      }
      // Mid-level tubular aluminium busbar linking bay equipment at y = 5.4 m
      steel.addCylinder([px, 5.4, eqFirst], [px, 5.4, eqLast], 0.055, 0.055, 8);
      // Dropper down from overhead span to equipment bay
      steel.addCylinder([px, 5.4, eqFirst], [px, beamY0 - 1.4, eqFirst], 0.04, 0.04, 6);
      steel.addCylinder([px, 5.4, eqLast], [px, beamY0 - 1.4, eqLast], 0.04, 0.04, 6);
    }

    // Transverse 3-phase main busbar tie across phases
    for (const bz of [-d * 0.2, d * 0.2]) {
      steel.addCylinder([phaseXs[0] - 1.2, 6.6, bz], [phaseXs[2] + 1.2, 6.6, bz], 0.06, 0.06, 8);
    }

    mesh.addPrimitive(steel.toPrimitive(doc, material(doc, "galvanised-steel", sceneMaterial.galvanisedSteel, STEEL.metallic, STEEL.roughness)));
    mesh.addPrimitive(concrete.toPrimitive(doc, material(doc, "concrete", sceneMaterial.concrete, CONCRETE.metallic, CONCRETE.roughness)));
    mesh.addPrimitive(porcelain.toPrimitive(doc, material(doc, "porcelain", sceneMaterial.porcelain, PORCELAIN.metallic, PORCELAIN.roughness)));
    mesh.addPrimitive(dark.toPrimitive(doc, material(doc, "dark-metal", sceneMaterial.darkMetal, DARK_METAL.metallic, DARK_METAL.roughness)));
    return doc;
  },
  expectedSizeM: (inp) => [
    inp.num("asset.ais_yard_width_m"),
    inp.num("asset.ais_gantry_height_m"),
    inp.num("asset.ais_yard_depth_m"),
  ],
};

/** Architectural GIS 30 kV switchgear & plant control building (`GIS-30KV`). */
const substationGis: AssetDef = {
  name: "substation-gis",
  build: (inp) => {
    const { doc, mesh } = assetDocument("substation-gis", inp.registryHash);
    const l = inp.num("asset.gis_building_length_m");
    const w = inp.num("asset.gis_building_width_m");
    const h = inp.num("asset.gis_building_height_m");

    const concrete = new MeshBatch();
    const shell = new MeshBatch();
    const dark = new MeshBatch();
    const steel = new MeshBatch();

    const plinthH = 0.45;
    const parapetH = 0.55;
    concrete.addBox([-l / 2, 0, -w / 2], [l / 2, plinthH, w / 2]);

    // Main architectural precast concrete building shell
    const wallInset = 0.12;
    shell.addBox([-l / 2 + wallInset, plinthH, -w / 2 + wallInset], [l / 2 - wallInset, h - parapetH, w / 2 - wallInset]);

    // Recessed dark roof parapet cap reaching exact `h`
    dark.addBox([-l / 2, h - parapetH, -w / 2], [l / 2, h, -w / 2 + 0.35]);
    dark.addBox([-l / 2, h - parapetH, w / 2 - 0.35], [l / 2, h, w / 2]);
    dark.addBox([-l / 2, h - parapetH, -w / 2 + 0.35], [-l / 2 + 0.35, h, w / 2 - 0.35]);
    dark.addBox([l / 2 - 0.35, h - parapetH, -w / 2 + 0.35], [l / 2, h, w / 2 - 0.35]);
    concrete.addBox([-l / 2 + 0.35, h - parapetH - 0.08, -w / 2 + 0.35], [l / 2 - 0.35, h - parapetH + 0.05, w / 2 - 0.35]);

    // Vertical structural facade pilasters along north and south walls
    const bays = 6;
    for (let i = 0; i <= bays; i++) {
      const px = -l / 2 + 0.35 + (i * (l - 0.7)) / bays;
      concrete.addBox([px - 0.18, plinthH, -w / 2 + 0.02], [px + 0.18, h - parapetH, -w / 2 + 0.2]);
      concrete.addBox([px - 0.18, plinthH, w / 2 - 0.2], [px + 0.18, h - parapetH, w / 2 - 0.02]);
    }

    // Equipment roll-up access door and personnel entrance with canopy on south face (-Z)
    dark.addBox([-l * 0.34, plinthH, -w / 2 + 0.04], [-l * 0.18, plinthH + 3.6, -w / 2 + 0.16]);
    dark.addBox([l * 0.18, plinthH, -w / 2 + 0.04], [l * 0.26, plinthH + 2.35, -w / 2 + 0.16]);
    steel.addBox([l * 0.15, plinthH + 2.45, -w / 2], [l * 0.29, plinthH + 2.6, -w / 2 + 0.2]);

    // Industrial louver vents & twin HVAC chiller units recessed along east wall
    dark.addBox([l * 0.02, h - parapetH - 1.5, -w / 2 + 0.04], [l * 0.14, h - parapetH - 0.6, -w / 2 + 0.16]);
    for (const hz of [-w * 0.24, w * 0.24]) {
      steel.addBox([-l / 2, plinthH, hz - 0.9], [-l / 2 + 0.25, plinthH + 1.8, hz + 0.9]);
      dark.addBox([-l / 2 + 0.01, plinthH + 0.25, hz - 0.7], [-l / 2 + 0.06, plinthH + 1.55, hz + 0.7]);
    }

    // Rooftop HVAC condensers sitting cleanly below parapet rim `h`
    for (const rx of [-l * 0.22, l * 0.22]) {
      steel.addBox([rx - 1.2, h - parapetH, -1.0], [rx + 1.2, h - 0.05, 1.0]);
    }

    mesh.addPrimitive(concrete.toPrimitive(doc, material(doc, "concrete", sceneMaterial.concrete, CONCRETE.metallic, CONCRETE.roughness)));
    mesh.addPrimitive(shell.toPrimitive(doc, material(doc, "container-shell", sceneMaterial.containerShell, PAINT.metallic, PAINT.roughness)));
    mesh.addPrimitive(dark.toPrimitive(doc, material(doc, "dark-metal", sceneMaterial.darkMetal, DARK_METAL.metallic, DARK_METAL.roughness)));
    mesh.addPrimitive(steel.toPrimitive(doc, material(doc, "galvanised-steel", sceneMaterial.galvanisedSteel, STEEL.metallic, STEEL.roughness)));
    return doc;
  },
  expectedSizeM: (inp) => [
    inp.num("asset.gis_building_length_m"),
    inp.num("asset.gis_building_height_m"),
    inp.num("asset.gis_building_width_m"),
  ],
};

/**
 * 220 kV Steel Lattice Transmission Tower (`OHL-220KV`): 30 m tapered 4-leg truss tower with
 * concrete footings, 3-phase cantilevered cross-arms, hanging porcelain insulator strings and
 * earth-wire peak.
 */
const ohlTower: AssetDef = {
  name: "ohl-tower-220kv",
  build: (inp) => {
    const { doc, mesh } = assetDocument("ohl-tower-220kv", inp.registryHash);
    const base = inp.num("asset.ohl_tower_base_m");
    const arm = inp.num("asset.ohl_tower_arm_span_m");
    const h = inp.num("asset.ohl_tower_height_m");

    const steel = new MeshBatch();
    const concrete = new MeshBatch();
    const porcelain = new MeshBatch();

    const hb = base / 2;
    // 4 concrete pier footings touching exact base footprint `base x base`
    const fSize = 0.65;
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const fx = sx < 0 ? -hb : hb - fSize;
        const fz = sz < 0 ? -hb : hb - fSize;
        concrete.addBox([fx, 0, fz], [fx + fSize, 0.55, fz + fSize]);
      }
    }

    // 6 tapered 3D lattice sections from y = 0.5 m up to cross-arm head, then earth-wire peak to `h`
    const levels: readonly [number, number][] = [
      [0.5, hb - fSize * 0.5],
      [h * 0.18, hb * 0.72],
      [h * 0.36, hb * 0.5],
      [h * 0.54, hb * 0.34],
      [h * 0.72, hb * 0.26],
      [h * 0.87, hb * 0.22],
      [h - 0.15, 0.08],
    ];
    for (let i = 0; i < levels.length - 1; i++) {
      const lo = levels[i];
      const hi = levels[i + 1];
      if (!lo || !hi) continue;
      const [y0, w0] = lo;
      const [y1, w1] = hi;
      const legR = i < 2 ? 0.1 : 0.075;
      const brR = i < 2 ? 0.055 : 0.04;
      steel.addLatticeSection(y0, y1, w0, w0, w1, w1, 0, 0, legR, brR);
    }
    steel.addCylinder([0, h - 0.15, 0], [0, h, 0], 0.06, 0.02, 6);

    // 3-phase tapered horizontal lattice cross-arms (lower double arm + upper arm) reaching exact `±arm/2`
    const armConfigs: readonly { y: number; side: -1 | 1 | 0; reach: number }[] = [
      { y: h * 0.66, side: 0, reach: arm / 2 },
      { y: h * 0.82, side: 0, reach: arm * 0.44 },
    ];
    for (const cfg of armConfigs) {
      const sides: readonly (-1 | 1)[] = cfg.side === 0 ? [-1, 1] : [cfg.side];
      const bodyW = hb * 0.25;
      const armH = 1.15;
      for (const s of sides) {
        const xIn = s * bodyW;
        const xOut = s * cfg.reach;
        // Top & bottom chords tapering to tip
        steel.addCylinder([xIn, cfg.y + armH, -bodyW], [xOut, cfg.y + 0.12, 0], 0.06, 0.045, 6);
        steel.addCylinder([xIn, cfg.y + armH, bodyW], [xOut, cfg.y + 0.12, 0], 0.06, 0.045, 6);
        steel.addCylinder([xIn, cfg.y, -bodyW], [xOut, cfg.y, 0], 0.065, 0.045, 6);
        steel.addCylinder([xIn, cfg.y, bodyW], [xOut, cfg.y, 0], 0.065, 0.045, 6);
        // Mid diagonal braces along arm
        const xMid = (xIn + xOut) * 0.5;
        steel.addCylinder([xIn, cfg.y, -bodyW], [xMid, cfg.y + armH * 0.55, -bodyW * 0.5], 0.038, 0.038, 4);
        steel.addCylinder([xIn, cfg.y, bodyW], [xMid, cfg.y + armH * 0.55, bodyW * 0.5], 0.038, 0.038, 4);
        steel.addCylinder([xMid, cfg.y, -bodyW * 0.5], [xMid, cfg.y, bodyW * 0.5], 0.038, 0.038, 4);

        // Hanging 220 kV porcelain suspension insulator string at cross-arm tip
        const tipX = s * (cfg.reach - 0.18);
        porcelain.addInsulator([tipX, cfg.y, 0], [tipX, cfg.y - 2.35, 0], 0.075, 0.16, 9);
      }
    }

    mesh.addPrimitive(steel.toPrimitive(doc, material(doc, "galvanised-steel", sceneMaterial.galvanisedSteel, STEEL.metallic, STEEL.roughness)));
    mesh.addPrimitive(concrete.toPrimitive(doc, material(doc, "concrete", sceneMaterial.concrete, CONCRETE.metallic, CONCRETE.roughness)));
    mesh.addPrimitive(porcelain.toPrimitive(doc, material(doc, "porcelain", sceneMaterial.porcelain, PORCELAIN.metallic, PORCELAIN.roughness)));
    return doc;
  },
  expectedSizeM: (inp) => [
    inp.num("asset.ohl_tower_arm_span_m"),
    inp.num("asset.ohl_tower_height_m"),
    inp.num("asset.ohl_tower_base_m"),
  ],
};

/** 10 m meteorological station (`MET-STATION`) with pyranometers, anemometer and logger cabinet. */
const meteoStation: AssetDef = {
  name: "meteo-station",
  build: (inp) => {
    const { doc, mesh } = assetDocument("meteo-station", inp.registryHash);
    const base = inp.num("asset.meteo_base_m");
    const h = inp.num("asset.meteo_mast_height_m");

    const concrete = new MeshBatch();
    const steel = new MeshBatch();
    const shell = new MeshBatch();
    const dark = new MeshBatch();

    concrete.addBox([-base / 2, 0, -base / 2], [base / 2, 0.2, base / 2]);
    // Tapered central tubular mast up to exact `h`
    steel.addCylinder([0, 0.2, 0], [0, h - 0.15, 0], 0.11, 0.055, 10);
    // Top anemometer & wind-vane cross-bar
    steel.addCylinder([-0.55, h - 0.2, 0], [0.55, h - 0.2, 0], 0.022, 0.022, 6);
    dark.addCylinder([-0.52, h - 0.2, 0], [-0.52, h, 0], 0.05, 0.03, 8);
    dark.addCylinder([0.52, h - 0.2, 0], [0.52, h, 0], 0.05, 0.03, 8);
    // Mid-height pyranometer boom & hemispherical GHI/albedo sensor domes
    steel.addCylinder([-0.9, 3.2, 0], [0.9, 3.2, 0], 0.025, 0.025, 6);
    shell.addCylinder([-0.82, 3.2, 0], [-0.82, 3.36, 0], 0.09, 0.05, 10);
    shell.addCylinder([0.82, 3.2, 0], [0.82, 3.36, 0], 0.09, 0.05, 10);
    // Weatherproof NEMA logger enclosure and reference PV cell at eye level
    shell.addBox([-0.36, 1.3, 0.1], [0.36, 2.1, 0.45]);
    dark.addBox([-0.24, 2.25, -0.32], [0.24, 2.52, -0.1]);

    mesh.addPrimitive(concrete.toPrimitive(doc, material(doc, "concrete", sceneMaterial.concrete, CONCRETE.metallic, CONCRETE.roughness)));
    mesh.addPrimitive(steel.toPrimitive(doc, material(doc, "galvanised-steel", sceneMaterial.galvanisedSteel, STEEL.metallic, STEEL.roughness)));
    mesh.addPrimitive(shell.toPrimitive(doc, material(doc, "container-shell", sceneMaterial.containerShell, PAINT.metallic, PAINT.roughness)));
    mesh.addPrimitive(dark.toPrimitive(doc, material(doc, "dark-metal", sceneMaterial.darkMetal, DARK_METAL.metallic, DARK_METAL.roughness)));
    return doc;
  },
  expectedSizeM: (inp) => [
    inp.num("asset.meteo_base_m"),
    inp.num("asset.meteo_mast_height_m"),
    inp.num("asset.meteo_base_m"),
  ],
};

export const ASSETS: readonly AssetDef[] = [
  tracker,
  pile,
  container,
  bessCutaway,
  bessSkid,
  mvStation,
  mainTrafo,
  substationAis,
  substationGis,
  ohlTower,
  meteoStation,
];

export function assetPath(name: string): string {
  return fileURLToPath(new URL(`apps/web/public/assets/${name}.glb`, REPO_ROOT));
}

export async function buildAll(inp: Inputs): Promise<Map<string, Uint8Array>> {
  const io = new NodeIO();
  const out = new Map<string, Uint8Array>();
  for (const asset of ASSETS) out.set(asset.name, await io.writeBinary(asset.build(inp)));
  return out;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const inp = await loadInputs();
  await mkdir(fileURLToPath(new URL("apps/web/public/assets/", REPO_ROOT)), { recursive: true });
  for (const [name, glb] of await buildAll(inp)) {
    await writeFile(assetPath(name), glb);
    console.log(`${name}.glb  ${String(glb.byteLength)} bytes`);
  }
  console.log(`registry_hash: ${inp.registryHash}`);
}
