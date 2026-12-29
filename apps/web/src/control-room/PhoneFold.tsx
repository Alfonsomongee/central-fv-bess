import { useState, type ReactNode } from "react";
import { usePhone } from "../layout/usePhone";

/** Detail that waits on a phone until it is asked for. A wider screen has room for it from the start. */
export function PhoneFold({ summary, children }: { readonly summary: string; readonly children: ReactNode }) {
  const phone = usePhone();
  const [open, setOpen] = useState(false);
  if (!phone) return children;
  return (
    <details
      className="cr-more"
      onToggle={(e) => {
        setOpen(e.currentTarget.open);
      }}
    >
      <summary>{summary}</summary>
      {open && children}
    </details>
  );
}
