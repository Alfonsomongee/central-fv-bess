/** Heading of the grid services (ADR 0045). The calculations and their charts are fetched on approach. */
import { useEffect, useRef, useState } from "react";
import { useRemote } from "../data/useRemote";
import { RetryNote } from "../errors/RetryNote";
import { usePageMessages } from "../i18n/pages";

/** Distance to the viewport at which the section starts to load. */
const APPROACH = "600px 0px";

const loadBody = () => import("./GridServicesBody");

export function GridServicesSection({ registryHash }: { readonly registryHash: string }) {
  const t = usePageMessages();
  const ref = useRef<HTMLElement | null>(null);
  const [near, setNear] = useState(false);
  useEffect(() => {
    const section = ref.current;
    if (!section || near) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) setNear(true);
      },
      { rootMargin: APPROACH },
    );
    observer.observe(section);
    return () => {
      observer.disconnect();
    };
  }, [near]);
  return (
    <section className="hiw-section grid-services" aria-labelledby="hiw-grid-services" ref={ref}>
      <h2 id="hiw-grid-services" className="hiw-h2">
        {t.gsTitle}
      </h2>
      <p className="hiw-p">{t.gsLead}</p>
      {near ? (
        <Loaded registryHash={registryHash} />
      ) : (
        <p className="view-loading">{t.gsLoading}</p>
      )}
    </section>
  );
}

function Loaded({ registryHash }: { readonly registryHash: string }) {
  const t = usePageMessages();
  const body = useRemote(loadBody);
  if (body.status === "loading") {
    return (
      <p className="view-loading" role="status">
        {t.gsLoading}
      </p>
    );
  }
  if (body.status === "error") {
    // The browser remembers a module that failed: only a new page asks for it again.
    return (
      <RetryNote
        message={t.gsError}
        onRetry={() => {
          window.location.reload();
        }}
      />
    );
  }
  const { GridServicesBody } = body.data;
  return <GridServicesBody registryHash={registryHash} />;
}
