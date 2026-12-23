/**
 * Typed door to TSL, the shading language of three.js. The published typings do not follow swizzles nor
 * operator chains across functions; these cover what the scene uses, without giving up the strict compiler.
 */
import * as TSL from "three/tsl";
import type { Node, Vector4 } from "three/webgpu";

export type Arg = N | number | string | boolean | object;
type Op = (...args: readonly Arg[]) => N;

type Method =
  | "add"
  | "sub"
  | "mul"
  | "div"
  | "mod"
  | "pow"
  | "min"
  | "max"
  | "dot"
  | "cross"
  | "mix"
  | "step"
  | "smoothstep"
  | "clamp"
  | "negate"
  | "abs"
  | "floor"
  | "fract"
  | "ceil"
  | "round"
  | "sign"
  | "sin"
  | "cos"
  | "tan"
  | "exp"
  | "log"
  | "sqrt"
  | "oneMinus"
  | "reciprocal"
  | "normalize"
  | "length"
  | "saturate"
  | "distance"
  | "reflect"
  | "atan"
  | "lessThan"
  | "lessThanEqual"
  | "greaterThan"
  | "greaterThanEqual"
  | "equal"
  | "notEqual"
  | "and"
  | "or"
  | "not"
  | "select"
  | "toVar"
  | "toConst"
  | "toVarying"
  | "toFloat"
  | "toInt"
  | "toUint"
  | "toVec2"
  | "toVec3"
  | "toVec4"
  | "element"
  | "assign"
  | "addAssign"
  | "subAssign"
  | "mulAssign"
  | "sample"
  | "level"
  | "bias"
  | "grad"
  | "blur"
  | "context"
  | "transformDirection"
  | "setName"
  | "discard";
type Swizzle =
  | "x"
  | "xx"
  | "xy"
  | "xz"
  | "xw"
  | "y"
  | "yx"
  | "yy"
  | "yz"
  | "yw"
  | "z"
  | "zx"
  | "zy"
  | "zz"
  | "zw"
  | "w"
  | "wx"
  | "wy"
  | "wz"
  | "ww"
  | "xyz"
  | "xzy"
  | "yzx"
  | "zxy"
  | "zyx"
  | "yxz"
  | "xxx"
  | "yyy"
  | "zzz"
  | "www"
  | "xyy"
  | "xzz"
  | "rgb"
  | "r"
  | "g"
  | "b"
  | "a"
  | "rg"
  | "gb"
  | "ba"
  | "rgba"
  | "xyzw";

/** A node of a shader. */
export type N = Node & { readonly [K in Method]: Op } & { readonly [K in Swizzle]: N };

/** A uniform: its value is changed from the CPU between frames. */
export type U<T> = N & { value: T };

export type LoopBody = (index: { readonly i: N }) => void;

/** Hands a node to a slot of a material that wants a colour or a vector. */
export const vector = (n: N) => n as unknown as Node<"vec3">;
/** Hands a node to a slot of a material that wants one number per pixel. */
export const scalar = (n: N) => n as unknown as Node<"float">;

const op = (f: unknown) => f as Op;
const node = (n: unknown) => n as N;

export const float = /*#__PURE__*/ op(TSL.float);
export const int = /*#__PURE__*/ op(TSL.int);
export const uint = /*#__PURE__*/ op(TSL.uint);
export const bool = /*#__PURE__*/ op(TSL.bool);
export const vec2 = /*#__PURE__*/ op(TSL.vec2);
export const vec3 = /*#__PURE__*/ op(TSL.vec3);
export const vec4 = /*#__PURE__*/ op(TSL.vec4);
export const mat3 = /*#__PURE__*/ op(TSL.mat3);
export const color = /*#__PURE__*/ op(TSL.color);
export const abs = /*#__PURE__*/ op(TSL.abs);
export const acos = /*#__PURE__*/ op(TSL.acos);
export const asin = /*#__PURE__*/ op(TSL.asin);
export const atan = /*#__PURE__*/ op(TSL.atan);
export const ceil = /*#__PURE__*/ op(TSL.ceil);
export const clamp = /*#__PURE__*/ op(TSL.clamp);
export const cos = /*#__PURE__*/ op(TSL.cos);
export const cross = /*#__PURE__*/ op(TSL.cross);
export const dFdx = /*#__PURE__*/ op(TSL.dFdx);
export const dFdy = /*#__PURE__*/ op(TSL.dFdy);
export const distance = /*#__PURE__*/ op(TSL.distance);
export const dot = /*#__PURE__*/ op(TSL.dot);
export const exp = /*#__PURE__*/ op(TSL.exp);
export const exp2 = /*#__PURE__*/ op(TSL.exp2);
export const floor = /*#__PURE__*/ op(TSL.floor);
export const fract = /*#__PURE__*/ op(TSL.fract);
export const fwidth = /*#__PURE__*/ op(TSL.fwidth);
export const hash = /*#__PURE__*/ op(TSL.hash);
export const inverseSqrt = /*#__PURE__*/ op(TSL.inverseSqrt);
export const length = /*#__PURE__*/ op(TSL.length);
export const log = /*#__PURE__*/ op(TSL.log);
export const log2 = /*#__PURE__*/ op(TSL.log2);
export const max = /*#__PURE__*/ op(TSL.max);
export const min = /*#__PURE__*/ op(TSL.min);
export const mix = /*#__PURE__*/ op(TSL.mix);
export const mod = /*#__PURE__*/ op(TSL.mod);
export const negate = /*#__PURE__*/ op(TSL.negate);
export const normalize = /*#__PURE__*/ op(TSL.normalize);
export const oneMinus = /*#__PURE__*/ op(TSL.oneMinus);
export const pow = /*#__PURE__*/ op(TSL.pow);
export const reflect = /*#__PURE__*/ op(TSL.reflect);
export const refract = /*#__PURE__*/ op(TSL.refract);
export const round = /*#__PURE__*/ op(TSL.round);
export const saturate = /*#__PURE__*/ op(TSL.saturate);
export const select = /*#__PURE__*/ op(TSL.select);
export const sign = /*#__PURE__*/ op(TSL.sign);
export const sin = /*#__PURE__*/ op(TSL.sin);
export const sqrt = /*#__PURE__*/ op(TSL.sqrt);
export const step = /*#__PURE__*/ op(TSL.step);
export const tan = /*#__PURE__*/ op(TSL.tan);
export const luminance = /*#__PURE__*/ op(TSL.luminance);
export const attribute = /*#__PURE__*/ op(TSL.attribute);
export const varying = /*#__PURE__*/ op(TSL.varying);
export const texture = /*#__PURE__*/ op(TSL.texture);
export const texture3D = /*#__PURE__*/ op(TSL.texture3D);
export const instancedBufferAttribute = /*#__PURE__*/ op(TSL.instancedBufferAttribute);
export const rotateUV = /*#__PURE__*/ op(TSL.rotateUV);
export const triNoise3D = /*#__PURE__*/ op(TSL.triNoise3D);
export const mx_noise_float = /*#__PURE__*/ op(TSL.mx_noise_float);
export const mx_fractal_noise_float = /*#__PURE__*/ op(TSL.mx_fractal_noise_float);
export const mx_worley_noise_float = /*#__PURE__*/ op(TSL.mx_worley_noise_float);
export const normalMap = /*#__PURE__*/ op(TSL.normalMap);
export const bumpMap = /*#__PURE__*/ op(TSL.bumpMap);
export const cubeTexture = /*#__PURE__*/ op(TSL.cubeTexture);
export const instancedDynamicBufferAttribute = /*#__PURE__*/ op(TSL.instancedDynamicBufferAttribute);
export const pmremTexture = /*#__PURE__*/ op(TSL.pmremTexture);
export const renderOutput = /*#__PURE__*/ op(TSL.renderOutput);
export const logarithmicDepthToViewZ = /*#__PURE__*/ op(TSL.logarithmicDepthToViewZ);
export const perspectiveDepthToViewZ = /*#__PURE__*/ op(TSL.perspectiveDepthToViewZ);
export const getViewPosition = /*#__PURE__*/ op(TSL.getViewPosition);
export const linearDepth = /*#__PURE__*/ op(TSL.linearDepth);
export const interleavedGradientNoise = /*#__PURE__*/ op(TSL.interleavedGradientNoise);

export const positionLocal = /*#__PURE__*/ node(TSL.positionLocal);
export const positionWorld = /*#__PURE__*/ node(TSL.positionWorld);
export const positionView = /*#__PURE__*/ node(TSL.positionView);
export const positionGeometry = /*#__PURE__*/ node(TSL.positionGeometry);
export const normalLocal = /*#__PURE__*/ node(TSL.normalLocal);
export const normalWorld = /*#__PURE__*/ node(TSL.normalWorld);
export const normalWorldGeometry = /*#__PURE__*/ node(TSL.normalWorldGeometry);
export const normalView = /*#__PURE__*/ node(TSL.normalView);
export const normalGeometry = /*#__PURE__*/ node(TSL.normalGeometry);
export const tangentView = /*#__PURE__*/ node(TSL.tangentView);
export const cameraPosition = /*#__PURE__*/ node(TSL.cameraPosition);
export const cameraViewMatrix = /*#__PURE__*/ node(TSL.cameraViewMatrix);
export const cameraProjectionMatrix = /*#__PURE__*/ node(TSL.cameraProjectionMatrix);
export const cameraWorldMatrix = /*#__PURE__*/ node(TSL.cameraWorldMatrix);
export const cameraNear = /*#__PURE__*/ node(TSL.cameraNear);
export const cameraFar = /*#__PURE__*/ node(TSL.cameraFar);
export const modelWorldMatrix = /*#__PURE__*/ node(TSL.modelWorldMatrix);
export const instanceIndex = /*#__PURE__*/ node(TSL.instanceIndex);
export const vertexIndex = /*#__PURE__*/ node(TSL.vertexIndex);
export const screenUV = /*#__PURE__*/ node(TSL.screenUV);
export const screenCoordinate = /*#__PURE__*/ node(TSL.screenCoordinate);
export const screenSize = /*#__PURE__*/ node(TSL.screenSize);
export const viewportSize = /*#__PURE__*/ node(TSL.viewportSize);
export const time = /*#__PURE__*/ node(TSL.time);
export const frontFacing = /*#__PURE__*/ node(TSL.frontFacing);
export const output = /*#__PURE__*/ node(TSL.output);
export const positionViewDirection = /*#__PURE__*/ node(TSL.positionViewDirection);
export const pointUV = /*#__PURE__*/ node(TSL.pointUV);
export const cameraProjectionMatrixInverse = /*#__PURE__*/ node(TSL.cameraProjectionMatrixInverse);
export const uv = /*#__PURE__*/ op(TSL.uv);
export const vertexColor = /*#__PURE__*/ op(TSL.vertexColor);

export const uniform = <T>(value: T): U<T> => TSL.uniform(value as never) as unknown as U<T>;

/** A list of vectors read in the shader by index. */
export const vectorList = (values: readonly Vector4[]): N => TSL.uniformArray(values as never, "vec4") as unknown as N;

/** A function of the shader. Called without parameters it is an inline block of statements. */
export function Fn<A extends readonly N[]>(body: (args: A) => N | undefined): (...args: { [K in keyof A]: Arg }) => N {
  return TSL.Fn(body as never) as never;
}

interface Branch {
  Else: (body: () => void) => void;
  ElseIf: (condition: N, body: () => void) => Branch;
}
export const If = (condition: N, body: () => void): Branch => TSL.If(condition, body);
export const Loop = (count: number, body: LoopBody): void => {
  TSL.Loop(count as never, body as never);
};
export const Discard = (condition: N): void => {
  TSL.Discard(condition);
};

type Scalar = N | number;
/**
 * The formula and not the built-in one, which leaves its result undefined when the first edge is the larger:
 * some drivers then return zero, and here falling edges are as common as rising ones.
 */
export const smoothstep = (from: Scalar, to: Scalar, x: Scalar): N => {
  const node = (v: Scalar): N => (typeof v === "number" ? float(v) : v);
  const span = typeof from === "number" && typeof to === "number" ? float(to - from) : node(to).sub(from);
  const t = node(x).sub(from).div(span).clamp(0, 1);
  return t.mul(t).mul(t.mul(-2).add(3));
};
