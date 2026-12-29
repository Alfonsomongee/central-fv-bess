import { useMemo, useRef, useState } from "react";
import { useDialogFocus } from "../a11y/useDialogFocus";
import type { EquipmentCatalogue } from "../data/equipment";
import { useLocale } from "../i18n";
import { usePageMessages } from "../i18n/pages";
import { groupEquipment, type DirectoryCategory } from "./directory";

const CATEGORY_LABEL_KEY: Record<
  DirectoryCategory,
  | "dirCatGrid"
  | "dirCatSubstationHv"
  | "dirCatSubstationMv"
  | "dirCatControl"
  | "dirCatSite"
  | "dirCatCollector"
  | "dirCatPv"
  | "dirCatBess"
> = {
  grid: "dirCatGrid",
  substation_hv: "dirCatSubstationHv",
  substation_mv: "dirCatSubstationMv",
  control: "dirCatControl",
  site: "dirCatSite",
  collector_mv: "dirCatCollector",
  pv: "dirCatPv",
  bess: "dirCatBess",
};

/**
 * Keyboard-accessible equipment directory (DESIGN §8): opens the exact same EquipmentSheet
 * as clicking in the 3D scene or the control-room SLD.
 */
export function EquipmentDirectory({
  catalogue,
  selectedId,
  onSelect,
  onClose,
}: {
  catalogue: EquipmentCatalogue;
  selectedId: string | null;
  onSelect: (id: string) => void;
  onClose: () => void;
}) {
  const t = usePageMessages();
  const locale = useLocale();
  const [query, setQuery] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const rootRef = useRef<HTMLElement>(null);
  // Modal list (DESIGN §8): focus starts in the search box, Tab stays inside, Esc/close returns it.
  useDialogFocus(rootRef, { trap: true, initial: inputRef });

  const groups = useMemo(() => groupEquipment(catalogue, locale, query), [catalogue, locale, query]);
  const totalShown = groups.reduce((acc, g) => acc + g.items.length, 0);

  return (
    <aside ref={rootRef} className="directory" role="dialog" aria-modal="true" aria-labelledby="directory-title">
      <header className="directory__header">
        <div>
          <h2 id="directory-title" className="directory__title">
            {t.dirTitle}
          </h2>
          <p className="directory__count">
            {totalShown} / {catalogue.byId.size}
          </p>
        </div>
        <button type="button" className="sheet__close" aria-label={t.dirClose} onClick={onClose}>
          ×
        </button>
      </header>

      <div className="directory__search-wrap">
        <input
          ref={inputRef}
          type="search"
          className="directory__search"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
          }}
          placeholder={t.dirSearchPlaceholder}
          aria-label={t.dirSearchPlaceholder}
        />
      </div>

      <div className="directory__list">
        {groups.length === 0 ? (
          <p className="directory__empty">{t.dirEmpty}</p>
        ) : (
          groups.map((g) => (
            <section className="directory__group" key={g.category}>
              <h3 className="directory__group-title">
                {t[CATEGORY_LABEL_KEY[g.category]]} ({g.items.length})
              </h3>
              <ul className="directory__items">
                {g.items.map((eq) => {
                  const active = eq.id === selectedId;
                  return (
                    <li key={eq.id}>
                      <button
                        type="button"
                        className={active ? "directory__item directory__item--active" : "directory__item"}
                        aria-current={active ? "true" : undefined}
                        onClick={() => {
                          onSelect(eq.id);
                        }}
                      >
                        <span className="directory__item-name">{eq.name[locale]}</span>
                        <span className="directory__item-meta">
                          {eq.id}, {eq.rds}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))
        )}
      </div>
    </aside>
  );
}
