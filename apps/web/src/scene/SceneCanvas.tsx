/**
 * Canvas of the scene, on the root API that React Three Fiber documents for custom canvases. Its `<Canvas>`
 * registers the whole `three` namespace as elements and so keeps every class of the library in the bundle;
 * here only the elements that the scene writes are registered.
 */
import { createRoot, events, extend, type ReconcilerRoot, type RenderProps } from "@react-three/fiber";
import {
  Suspense,
  useEffect,
  useInsertionEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  BoxGeometry,
  CylinderGeometry,
  DirectionalLight,
  Group,
  HemisphereLight,
  InstancedMesh,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  PointLight,
  RingGeometry,
  SphereGeometry,
} from "three";
import { ErrorBoundary } from "../errors/ErrorBoundary";

extend({
  BoxGeometry,
  CylinderGeometry,
  DirectionalLight,
  Group,
  HemisphereLight,
  InstancedMesh,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  PointLight,
  RingGeometry,
  SphereGeometry,
});

/** Hands an error of the scene to the page: the scene is another React tree, out of reach of its boundaries. */
function SceneFailure({ error, onFailure }: { readonly error: Error; readonly onFailure: (error: Error) => void }) {
  useEffect(() => {
    onFailure(error);
  }, [error, onFailure]);
  return null;
}

export function SceneCanvas({
  children,
  onCreated,
  ...options
}: Omit<RenderProps<HTMLCanvasElement>, "events" | "size"> & { readonly children: ReactNode }) {
  const hostRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const rootRef = useRef<ReconcilerRoot<HTMLCanvasElement> | null>(null);
  const [size, setSize] = useState<{ readonly width: number; readonly height: number } | null>(null);
  const [failure, setFailure] = useState<Error | null>(null);
  if (failure) throw failure;

  // An insertion effect is cleaned up only on removal, not in the effect replay of StrictMode.
  useInsertionEffect(
    () => () => {
      rootRef.current?.unmount();
      rootRef.current = null;
    },
    [],
  );

  useLayoutEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const measure = () => {
      const { clientWidth: width, clientHeight: height } = host;
      if (width > 0 && height > 0) {
        setSize((old) => (old?.width === width && old.height === height ? old : { width, height }));
      }
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(host);
    return () => {
      observer.disconnect();
    };
  }, []);

  // Without dependencies: each render of the page hands its children over to the scene.
  useLayoutEffect(() => {
    const canvas = canvasRef.current;
    const host = hostRef.current;
    if (!canvas || !host || !size) return;
    rootRef.current ??= createRoot(canvas);
    rootRef.current
      .configure({
        ...options,
        events,
        size: { ...size, top: 0, left: 0 },
        onCreated: (state) => {
          state.events.connect?.(host);
          onCreated?.(state);
        },
      })
      // Without WebGL the renderer cannot be made: the page falls back to the video.
      .catch(setFailure);
    rootRef.current.render(
      <ErrorBoundary scope="scene" fallback={(error) => <SceneFailure error={error} onFailure={setFailure} />}>
        <Suspense fallback={null}>{children}</Suspense>
      </ErrorBoundary>,
    );
  });

  return (
    <div ref={hostRef} className="scene__host">
      <canvas ref={canvasRef} />
    </div>
  );
}
