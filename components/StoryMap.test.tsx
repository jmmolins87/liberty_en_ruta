// @vitest-environment jsdom
import { cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import StoryMap, { directionsUrl } from "@/components/StoryMap";

vi.mock("@/components/CookiePreferences", () => ({
  CookieSettings: () => null,
  useMapsAllowed: () => false,
}));
vi.mock("@/components/AlbumMap", () => ({ default: () => null }));
vi.mock("@/components/BrandSpinner", () => ({ default: () => null }));

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

it("Cómo llegar prepara en el modal el enlace final sin abrir una pestaña vacía", () => {
  const open = vi.fn();
  vi.stubGlobal("open", open);
  Object.defineProperty(navigator, "geolocation", {
    configurable: true,
    value: {
      getCurrentPosition: (success: PositionCallback) => success({
        coords: { latitude: 40.4168, longitude: -3.7038 },
      } as GeolocationPosition),
    },
  });
  const view = render(
    <StoryMap place="Orihuela del Tremedal"
      points={[{ latitude: 40.55, longitude: -1.65, label: "Ubicación de la historia" }]} />,
  );
  // Before pressing, no location is requested and only the destination link exists.
  expect(view.queryByRole("link", { name: /Abrir ruta a/, hidden: true })).toBeNull();
  fireEvent.click(view.getByRole("button", { name: "Cómo llegar", hidden: true }));
  expect(open).not.toHaveBeenCalled();
  expect(view.getByRole("status", { hidden: true }).textContent).toContain("Ubicación encontrada");
  const link = view.getByRole("link", { name: /Abrir ruta a Orihuela del Tremedal en Google Maps/, hidden: true });
  const url = new URL(link.getAttribute("href")!);
  expect(url.origin + url.pathname).toBe("https://www.google.com/maps/dir/");
  expect(url.searchParams.get("origin")).toBe("40.4168,-3.7038");
  expect(url.searchParams.get("destination")).toBe("40.55,-1.65");
  expect(link.getAttribute("target")).toBe("_blank");
  expect(link.getAttribute("rel")).toContain("noopener");
});

it("si se deniega la ubicación, el enlace final lleva solo el destino", () => {
  const open = vi.fn();
  vi.stubGlobal("open", open);
  Object.defineProperty(navigator, "geolocation", {
    configurable: true,
    value: {
      getCurrentPosition: (_success: PositionCallback, error: PositionErrorCallback) =>
        error({ code: 1 } as GeolocationPositionError),
    },
  });
  const view = render(
    <StoryMap place="Orihuela del Tremedal"
      points={[{ latitude: 40.55, longitude: -1.65, label: "Ubicación de la historia" }]} />,
  );
  fireEvent.click(view.getByRole("button", { name: "Cómo llegar", hidden: true }));
  expect(open).not.toHaveBeenCalled();
  expect(view.getByRole("status", { hidden: true }).textContent).toContain("solo con el destino");
  const link = view.getByRole("link", { name: /Abrir ruta a/, hidden: true });
  expect(new URL(link.getAttribute("href")!).searchParams.has("origin")).toBe(false);
});

it("sin ubicación abre la ruta solo con el destino", () => {
  expect(directionsUrl({ latitude: 40.55, longitude: -1.65 }))
    .toBe("https://www.google.com/maps/dir/?api=1&destination=40.55%2C-1.65");
});
