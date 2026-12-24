// @vitest-environment jsdom
import { act } from "react";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { afterEach, expect, it, vi } from "vitest";
import BrandLoader, { BrandOverlay } from "@/components/BrandLoader";

vi.mock("next/navigation", () => ({
  usePathname: () => "/",
  useSearchParams: () => new URLSearchParams(),
}));

afterEach(() => {
  document.body.innerHTML = "";
  vi.restoreAllMocks();
});

it("hidrata sin mismatch cuando el script inicial ya marcó el loader visible", async () => {
  const html = renderToString(<BrandOverlay />).replace(
    'class="brand-loader',
    'data-visible="true" class="brand-loader',
  );
  const container = document.createElement("div");
  container.innerHTML = html;
  document.body.append(container);
  const error = vi.spyOn(console, "error").mockImplementation(() => {});

  let root: ReturnType<typeof hydrateRoot> | undefined;
  await act(async () => {
    root = hydrateRoot(container, <BrandOverlay />);
  });

  expect(error.mock.calls.flat().join(" ")).not.toMatch(/hydration|didn't match|data-visible/i);
  await act(async () => root?.unmount());
});

it("el marcador de carga es discreto y accesible", async () => {
  const { render } = await import("@testing-library/react");
  const view = render(<BrandLoader label="Cargando historias…" />);
  expect(view.getByRole("status").getAttribute("aria-label")).toBe("Cargando historias…");
});
