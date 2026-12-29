import { useRef, type KeyboardEvent, type ReactNode } from "react";
import { usePageMessages } from "../i18n/pages";

export const HISTORY_TABS = ["anual", "degradacion", "diario"] as const;
export type HistoryTab = (typeof HISTORY_TABS)[number];

const tabId = (tab: HistoryTab) => `history-tab-${tab}`;
const panelId = (tab: HistoryTab) => `history-panel-${tab}`;

/** Tab that a key moves to from `tab`; the row goes round. */
export function tabForKey(tab: HistoryTab, key: string): HistoryTab | undefined {
  const last = HISTORY_TABS.length - 1;
  const from = HISTORY_TABS.indexOf(tab);
  const to = { ArrowRight: from === last ? 0 : from + 1, ArrowLeft: from === 0 ? last : from - 1, Home: 0, End: last }[key];
  return to === undefined ? undefined : HISTORY_TABS[to];
}

export function HistoryTabs({
  active,
  labels,
  onSelect,
}: {
  readonly active: HistoryTab;
  readonly labels: Readonly<Record<HistoryTab, string>>;
  readonly onSelect: (tab: HistoryTab) => void;
}) {
  const t = usePageMessages();
  const rowRef = useRef<HTMLDivElement | null>(null);
  const onKeyDown = (e: KeyboardEvent) => {
    const next = tabForKey(active, e.key);
    if (next === undefined) return;
    e.preventDefault();
    onSelect(next);
    rowRef.current?.querySelector<HTMLElement>(`#${tabId(next)}`)?.focus();
  };
  return (
    <div className="history-tabs" role="tablist" aria-label={t.historyTabsLabel} ref={rowRef} onKeyDown={onKeyDown}>
      {HISTORY_TABS.map((tab) => (
        <button
          key={tab}
          id={tabId(tab)}
          type="button"
          role="tab"
          className="history-tab"
          data-history-tab={tab}
          aria-selected={active === tab}
          aria-controls={panelId(tab)}
          tabIndex={active === tab ? 0 : -1}
          onClick={() => {
            onSelect(tab);
          }}
        >
          {labels[tab]}
        </button>
      ))}
    </div>
  );
}

/** Panel of one tab. Its content is built only while it is open: a chart cannot measure itself while hidden. */
export function HistoryTabPanel({
  tab,
  active,
  children,
}: {
  readonly tab: HistoryTab;
  readonly active: HistoryTab;
  readonly children: () => ReactNode;
}) {
  return (
    <div className="history-tabpanel" id={panelId(tab)} role="tabpanel" aria-labelledby={tabId(tab)} hidden={active !== tab} tabIndex={0}>
      {active === tab && children()}
    </div>
  );
}
