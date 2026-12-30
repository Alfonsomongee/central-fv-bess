/**
 * Shot script of the web (docs/GUION_PLANOS.md): every framing of the cover, the chapters and the film, in metres
 * of the plan (east, height over the ground, north). They are measured from the layout, so they follow the plant
 * if it changes; what is chosen by eye is the distance, the height and the lens.
 */
import type { CoverFormat } from "../../cover/frameList";
import type { FieldLayout, Rect } from "../../data/layout";
import { toScene } from "../../scene/frame";
import type { SubstationPlan } from "../../scene/substationLayout";
import type { Vec3 } from "./path";
import type { Shot } from "./Rig";

type Plan = readonly [east: number, height: number, north: number];

/** What each shot is for; the caption that goes with it is in the chapter texts. */
export interface FilmShot extends Shot {
  readonly name: string;
}

export interface Film {
  /** From a fingertip of glass to the whole plant. */
  readonly opening: readonly FilmShot[];
  /** The two pictures of the cover, for a tall window and for a wide one: the battery in front, and the field behind it. */
  readonly cover: Readonly<Record<CoverFormat, FilmShot>>;
  /** Shots of each chapter, in the order in which scrolling tells them. */
  readonly chapters: Readonly<Record<number, readonly [FilmShot, ...FilmShot[]]>>;
  /** The plant beside its single-line diagram: battery, substation and field under as much sky. */
  readonly now: FilmShot;
  /** The whole field as the table of its year: from the first days in the west to all of it. */
  readonly year: FilmShot;
}

const centre = (r: Rect): readonly [number, number] => [(r[0] + r[2]) / 2, (r[1] + r[3]) / 2];
const at = ([e, h, n]: Plan): Vec3 => {
  const [x, z] = toScene(e, n);
  return [x, h, z];
};

function shot(name: string, focalMm: number, from: readonly [Plan, Plan], to: readonly [Plan, Plan], seconds: number, extra: { readonly focalTo?: number } = {}): FilmShot {
  return {
    name,
    from: { position: at(from[0]), target: at(from[1]), focalMm },
    to: { position: at(to[0]), target: at(to[1]), focalMm: extra.focalTo ?? focalMm },
    seconds,
  };
}

const stillShot = (name: string, focalMm: number, from: Plan, to: Plan): FilmShot => ({ name, from: { position: at(from), target: at(to), focalMm } });

export function buildFilm(layout: FieldLayout, plan: SubstationPlan, trackerAxisM: number): Film {
  const yards = layout.bessBlocks.map((b) => b.rect);
  const yard: Rect = [Math.min(...yards.map((r) => r[0])), Math.min(...yards.map((r) => r[1])), Math.max(...yards.map((r) => r[2])), Math.max(...yards.map((r) => r[3]))];
  const [be, bn] = centre(yard);
  const [se, sn] = centre(layout.substation);
  const [ae, an] = plan.aisCenter;
  const [te, tn] = plan.trafoCenter;
  const [ge, gn] = plan.gisCenter;
  // The block of the field nearest to the battery, and the middle of the whole field.
  const near = [...layout.pvBlocks].sort((a, b) => Math.hypot(centre(a.rect)[0] - be, a.rect[1] - bn) - Math.hypot(centre(b.rect)[0] - be, b.rect[1] - bn))[0];
  if (!near) throw new RangeError("layout has no PV blocks");
  const [ne, nn] = [near.rect[0], near.rect[1]];
  const [fe, fn] = centre(layout.fence);
  // Middle aisle between two rows of containers.
  const norths = [...new Set(yards.map((r) => r[1]))].sort((a, b) => a - b);
  const middle = yards.filter((r) => r[1] === norths[2]);
  const aisle = (norths[2] ?? bn) - 5.6;
  const east = Math.max(...middle.map((r) => r[2]));
  const tower = plan.towerPoints[1] ?? plan.poiCenter;

  // The row nearest to the way in; its modules are nearly flat when the sun comes up.
  const first = layout.pvBlocks.filter((b) => b.rect[1] === near.rect[1]).sort((a, b) => Math.abs(a.rect[0] - be + 190) - Math.abs(b.rect[0] - be + 190))[0] ?? near;
  const [oe, on] = [first.rect[0] + first.rowPitchM / 2, first.rect[1]];
  // Middle of the aisle nearest to the station.
  const lane = ne + (Math.round(38 / near.rowPitchM) + 1) * near.rowPitchM;
  const glass = trackerAxisM + 0.1;
  const wake = shot("The plant wakes", 30, [[be - 262, 74, sn - 236], [be + 214, 0, fn - 266]], [[be - 244, 68, sn - 218], [be + 214, 0, fn - 262]], 60);

  return {
    opening: [
      // The first module of the row that the sun reaches first, seen from a hand away and against the light.
      shot("Dust on the glass", 40, [[oe - 0.95, glass + 0.23, on + 0.55], [oe - 0.55, glass + 0.147, on + 0.74]], [[oe - 0.98, glass + 0.29, on + 0.95], [oe - 0.56, glass + 0.18, on + 1.15]], 6.5),
      wake,
    ],
    // They do not drift: the scene takes the place of a picture of itself.
    cover: {
      tall: stillShot("The battery, tall", 24, [se + 20, 24, sn - 46], [be - 59, -4, bn + 41]),
      wide: stillShot("The battery, wide", 24, [se + 24, 21, sn - 50], [be - 39, -2, bn + 29]),
    },
    chapters: {
      0: [wake],
      1: [
        shot("Between two rows", 24, [[lane, 1.5, nn - 7], [lane, 1.95, nn + 40]], [[lane, 1.75, nn + 4], [lane, 2.1, nn + 60]], 13),
        shot("Trackers to the horizon", 40, [[ne + 210, 9, nn - 30], [ne + 60, 0, nn + 70]], [[ne + 190, 12, nn - 28], [ne + 50, 0, nn + 80]], 15),
        shot("Down to the substation", 32, [[ge + 34, 8, gn + 40], [ge - 15, 0, gn + 12]], [[ge + 29, 6.4, gn + 37], [ge - 13, 0, gn + 12]], 13),
      ],
      2: [
        shot("The battery fills", 40, [[be - 92, 17, bn - 52], [be + 8, 0, bn + 6]], [[be - 78, 15, bn - 60], [be + 10, 0, bn + 6]], 15),
        shot("One container after another", 28, [[east + 7, 1.7, aisle - 1.5], [east - 40, 1.9, aisle + 9]], [[east + 1, 1.7, aisle - 1], [east - 44, 1.9, aisle + 8]], 13),
        shot("The sun that is lost", 30, [[be - 40, 78, sn - 130], [fe + 110, 0, fn - 40]], [[be + 10, 96, sn - 110], [fe + 60, 0, fn - 20]], 16),
      ],
      3: [
        shot("What was kept goes out", 24, [[east + 8, 1.7, aisle], [east - 62, 4.4, aisle + 11]], [[east + 3, 1.75, aisle], [east - 66, 4.4, aisle + 9]], 14),
        shot("The transformer", 32, [[te - 24, 3.2, tn - 23], [te + 4, 6.6, tn - 7]], [[te - 20, 2.8, tn - 25], [te + 5, 7, tn - 8]], 13),
        shot("Out to the grid", 30, [[ae + 15, 4.5, an + 27], [tower[0] - 2, 14, tower[1]]], [[ae + 12, 6, an + 20], [tower[0] - 2, 16, tower[1]]], 15),
      ],
      4: [shot("The whole day", 32, [[be - 150, 58, bn + 150], [be + 40, 0, sn + 40]], [[be - 132, 52, bn + 138], [be + 42, 0, sn + 40]], 24)],
      5: [shot("A year of nights like this", 22, [[be - 79, 15, bn - 89], [be + 71, 22, bn + 11]], [[be - 70, 13, bn - 93], [be + 73, 21, bn + 11]], 30)],
      6: [shot("Where the grid is held", 28, [[se - 110, 40, sn - 118], [se - 44, 0, sn - 2]], [[se - 100, 37, sn - 122], [se - 44, 0, sn - 2]], 20)],
    },
    now: shot("The plant now", 32, [[be - 118, 34, sn - 78], [be + 52, 10, sn + 66]], [[be - 98, 29, sn - 84], [be + 56, 11, sn + 64]], 40),
    year: shot("A year on the field", 22, [[fe - 700, 300, sn - 330], [fe - 260, 0, fn - 90]], [[fe, 620, sn - 540], [fe, 0, fn - 106]], 7, { focalTo: 26 }),
  };
}
