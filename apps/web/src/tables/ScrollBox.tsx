import { useEffect, useRef, useState, type ReactNode, type RefObject } from "react";

/**
 * Box of a table that may be wider or taller than its place. While it scrolls it is a named stop of
 * the keyboard, so that the arrow keys reach what is cut; otherwise it is no stop at all.
 */
export function ScrollBox({
  label,
  className,
  boxRef,
  children,
}: {
  readonly label: string;
  readonly className: string;
  /** For an owner that moves the scroll itself. */
  readonly boxRef?: RefObject<HTMLDivElement | null>;
  readonly children: ReactNode;
}) {
  const ownRef = useRef<HTMLDivElement>(null);
  const ref = boxRef ?? ownRef;
  const [scrolls, setScrolls] = useState(false);

  useEffect(() => {
    const box = ref.current;
    if (!box) return;
    const observer = new ResizeObserver(() => {
      setScrolls(box.scrollWidth > box.clientWidth || box.scrollHeight > box.clientHeight);
    });
    observer.observe(box);
    for (const child of box.children) observer.observe(child);
    return () => {
      observer.disconnect();
    };
  }, [ref]);

  return (
    <div ref={ref} className={className} {...(scrolls ? { role: "region", "aria-label": label, tabIndex: 0 } : {})}>
      {children}
    </div>
  );
}
