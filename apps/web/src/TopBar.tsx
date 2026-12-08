import { useMessages } from "./i18n";

/** Thin top bar (PRODUCT §5). The fictional-plant disclaimer is never hidden. */
export function TopBar() {
  const t = useMessages();
  return (
    <header className="topbar">
      <span className="topbar__name">{t.plantName}</span>
      <span className="topbar__disclaimer">&nbsp;·&nbsp;{t.fictionalPlant}</span>
    </header>
  );
}
