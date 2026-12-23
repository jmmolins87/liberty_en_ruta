// @vitest-environment jsdom
import { cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import StoryMap, { directionsUrl } from "@/components/StoryMap";

vi.mock("@/components/CookiePreferences", () => ({
  CookieSettings: () => null,
  useMapsAllowed: () => false,
}));
vi.mock("@/components/AlbumMap", () => ({ default: () => null }));
vi.mock("@/components/BrandSpinner", () => ({
  default: () => null,
  minimumDuration: 0,
}));

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

it("Cómo llegar abre la ruta desde la ubicación del usuario a la historia", () => {
  const tab = { location: { href: "" } };
  vi.stubGlobal("open", vi.fn(() => tab));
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
  fireEvent.click(view.getByRole("button", { name: "Cómo llegar", hidden: true }));
  const url = new URL(tab.location.href);
  expect(url.origin + url.pathname).toBe("https://www.google.com/maps/dir/");
  expect(url.searchParams.get("origin")).toBe("40.4168,-3.7038");
  expect(url.searchParams.get("destination")).toBe("40.55,-1.65");
});

it("sin ubicación abre la ruta solo con el destino", () => {
  expect(directionsUrl({ latitude: 40.55, longitude: -1.65 }))
    .toBe("https://www.google.com/maps/dir/?api=1&destination=40.55%2C-1.65");
});
