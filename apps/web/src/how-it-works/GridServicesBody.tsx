/** The two grid services, each on its own data: one that fails leaves the other in place. */
import { useCallback, type ReactNode } from "react";
import { loadDips, loadVoltageControl } from "../data/gridServices";
import { useRemote } from "../data/useRemote";
import { useMessages } from "../i18n";
import { DipFigures } from "./DipFigures";
import { VoltageControlFigures } from "./VoltageControlFigures";

export function GridServicesBody({ registryHash }: { readonly registryHash: string }) {
  const t = useMessages();
  const loadDip = useCallback((signal: AbortSignal) => loadDips(registryHash, signal), [registryHash]);
  const loadVoltage = useCallback((signal: AbortSignal) => loadVoltageControl(registryHash, signal), [registryHash]);
  return (
    <>
      <Service heading={t.gsDipHeading} error={t.gsDipError} load={loadDip}>
        {(dips) => <DipFigures dips={dips} />}
      </Service>
      <Service heading={t.gsVcHeading} error={t.gsVcError} load={loadVoltage}>
        {(control) => <VoltageControlFigures control={control} />}
      </Service>
    </>
  );
}

function Service<T>({
  heading,
  error,
  load,
  children,
}: {
  readonly heading: string;
  readonly error: string;
  readonly load: (signal: AbortSignal) => Promise<T>;
  readonly children: (data: T) => ReactNode;
}) {
  const t = useMessages();
  const remote = useRemote(load);
  return (
    <>
      <h3 className="hiw-h3">{heading}</h3>
      {remote.status === "loading" && (
        <p className="view-loading" role="status">
          {t.gsLoading}
        </p>
      )}
      {remote.status === "error" && (
        <p className="hiw-p" role="alert">
          {error}{" "}
          <button type="button" className="year-btn" onClick={remote.retry}>
            {t.errorActionReload}
          </button>
        </p>
      )}
      {remote.status === "ready" && children(remote.data)}
    </>
  );
}
