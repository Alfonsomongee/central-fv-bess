import { useEffect, useState, type RefObject } from "react";

/** Width over height of a box of the page, or null while nobody asks for it. */
export function useAspect(box: RefObject<HTMLElement | null>, wanted: boolean): number | null {
  const [aspect, setAspect] = useState<number | null>(null);
  useEffect(() => {
    const el = box.current;
    if (!el || !wanted) return undefined;
    const size = new ResizeObserver(() => {
      if (el.clientHeight > 0) setAspect(el.clientWidth / el.clientHeight);
    });
    size.observe(el);
    return () => {
      size.disconnect();
    };
  }, [box, wanted]);
  return wanted ? aspect : null;
}
