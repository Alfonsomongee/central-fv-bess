import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { ErrorBoundary } from "./ErrorBoundary";

describe("ErrorBoundary", () => {
  it("transitions to error state via getDerivedStateFromError and renders fallback with fictional disclaimer", () => {
    const err = new Error("scene boom");
    const derived = ErrorBoundary.getDerivedStateFromError(err);
    expect(derived.error).toBe(err);

    const boundary = new ErrorBoundary({ scope: "view", resetKey: "/operacion", children: <span>ok</span> });
    boundary.state = derived;
    const html = renderToStaticMarkup(<>{boundary.render()}</>);

    expect(html).toContain('data-testid="error-boundary"');
    expect(html).toContain("planta ficticia");
    expect(html).toContain("Volver a cargar");
    expect(html).toContain("Ir al inicio");
  });

  it("supports a custom fallback for the 3D scene scope", () => {
    const boundary = new ErrorBoundary({
      scope: "scene",
      fallback: () => <p data-testid="custom-fallback">video fallback</p>,
      children: <span>scene</span>,
    });
    boundary.state = ErrorBoundary.getDerivedStateFromError(new Error("webgl error"));
    const html = renderToStaticMarkup(<>{boundary.render()}</>);
    expect(html).toContain('data-testid="custom-fallback"');
    expect(html).not.toContain('data-testid="error-boundary"');
  });

  it("clears the error when resetKey changes", () => {
    const boundary = new ErrorBoundary({ scope: "view", resetKey: "/a", children: <span>ok</span> });
    boundary.state = ErrorBoundary.getDerivedStateFromError(new Error("fail"));
    const setStateSpy = vi.spyOn(boundary, "setState").mockImplementation((next) => {
      if (typeof next === "object" && next !== null) boundary.state = next;
    });
    boundary.componentDidUpdate({ scope: "view", resetKey: "/b", children: <span>ok</span> });
    expect(setStateSpy).toHaveBeenCalledWith({ error: null });
    expect(boundary.state.error).toBeNull();
  });
});
