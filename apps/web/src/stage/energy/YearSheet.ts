/**
 * The year drawn over the picture once it has been developed. Its pigments are read against a legend and a chart, so
 * they cannot take the warmth of the sun nor the curve of the lens as the plant does: the ochre would turn to
 * orange and the indigo to purple. It is a layer of its own that lies where the rows are.
 */
import { Mesh, MeshBasicNodeMaterial, NoBlending, NoToneMapping, Scene, SRGBColorSpace, type PassNode, type PerspectiveCamera } from "three/webgpu";
import { pass } from "three/tsl";
import type { FieldLayout } from "../../data/layout";
import { fieldSheet } from "../field/FarField";
import type { RowLight } from "../field/rows";
import type { Relief } from "../ground/relief";
import { YEAR_FIELD } from "../look";
import { Fn, cameraPosition, max, min, mix, normalize, positionWorld, renderOutput, smoothstep, vec4, vector, type N } from "../tsl";
import type { YearField } from "./YearField";

export class YearSheet {
  private readonly scene = new Scene();
  private readonly mesh: Mesh;
  private readonly material: MeshBasicNodeMaterial;
  private readonly layer: PassNode;

  constructor(year: YearField, layout: FieldLayout, relief: Relief, rows: RowLight, axisHeight: number, camera: PerspectiveCamera) {
    const material = new MeshBasicNodeMaterial({ transparent: true, blending: NoBlending, depthWrite: false });
    material.fragmentNode = vector(
      Fn(() => {
        const paint = year.at(positionWorld).toVar();
        const { value, inside } = rows.panelsAlong(positionWorld, normalize(positionWorld.sub(cameraPosition)));
        // The ground between two rows takes part of their colour: bare, it would mix its own with every pigment. Not that of
        // the hours at rest, whose lime stays on the glass and lets the rows be counted.
        const pigment = max(max(paint.r, paint.g), paint.b).sub(min(min(paint.r, paint.g), paint.b));
        const cover = max(value, inside.mul(YEAR_FIELD.between).mul(smoothstep(0.02, 0.12, pigment))).mul(paint.a).toVar();
        return vec4(paint.rgb.mul(cover), cover);
      })(),
    );
    this.material = material;
    this.mesh = new Mesh(fieldSheet(layout, relief, axisHeight), material);
    this.mesh.frustumCulled = false;
    this.scene.add(this.mesh);
    this.layer = pass(this.scene, camera, { samples: 4 });
  }

  /** The picture, developed but still linear, with the year on it, as the screen takes it. */
  over(picture: N): N {
    const paint = this.layer.getTextureNode() as unknown as N;
    return renderOutput(vec4(mix(picture.rgb, paint.rgb.div(max(paint.a, 0.0001)), paint.a), 1), NoToneMapping, SRGBColorSpace);
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.material.dispose();
    this.layer.dispose();
  }
}
