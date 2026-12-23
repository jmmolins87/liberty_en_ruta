// @vitest-environment jsdom
import { cleanup, render } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import StoryMap from "@/components/StoryMap";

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

it("«Cómo llegar» enlaza en otra pestaña a /como-llegar sin pedir ubicación en la historia", () => {
  const open = vi.fn();
  vi.stubGlobal("open", open);
  const getCurrentPosition = vi.fn();
  Object.defineProperty(navigator, "geolocation", {
    configurable: true,
    value: { getCurrentPosition },
  });
  const view = render(
    <StoryMap place="Orihuela del Tremedal"
      points={[{ latitude: 40.55, longitude: -1.65, label: "Ubicación de la historia" }]} />,
  );
  const link = view.getByRole("link", { name: /Cómo llegar a Orihuela del Tremedal/, hidden: true });
  const url = new URL(link.getAttribute("href")!, "https://www.libertyenruta.com");
  expect(url.pathname).toBe("/como-llegar");
  expect(url.searchParams.get("lat")).toBe("40.55");
  expect(url.searchParams.get("lng")).toBe("-1.65");
  expect(url.searchParams.get("nombre")).toBe("Orihuela del Tremedal");
  expect(link.getAttribute("target")).toBe("_blank");
  expect(link.getAttribute("rel")).toContain("noopener");
  // No location request and no pre-opened blank tab on the story page.
  expect(getCurrentPosition).not.toHaveBeenCalled();
  expect(open).not.toHaveBeenCalled();
  expect(view.queryByRole("button", { name: /Cómo llegar/, hidden: true })).toBeNull();
});

it("cada punto del álbum enlaza a su propio destino y se mantiene «Abrir solo el destino»", () => {
  const getCurrentPosition = vi.fn();
  Object.defineProperty(navigator, "geolocation", {
    configurable: true,
    value: { getCurrentPosition },
  });
  const view = render(
    <StoryMap place="Orihuela del Tremedal" points={[
      { latitude: 40.55, longitude: -1.65, label: "Foto 1" },
      { latitude: 40.56, longitude: -1.66, label: "Foto 2" },
    ]} />,
  );
  const links = view.getAllByRole("link", { name: /Cómo llegar a Orihuela del Tremedal/, hidden: true });
  expect(links).toHaveLength(2);
  expect(links.map(link => {
    const url = new URL(link.getAttribute("href")!, "https://www.libertyenruta.com");
    return [url.searchParams.get("lat"), url.searchParams.get("nombre"), link.getAttribute("target")];
  })).toEqual([
    ["40.55", "Orihuela del Tremedal · Foto 1", "_blank"],
    ["40.56", "Orihuela del Tremedal · Foto 2", "_blank"],
  ]);
  const direct = view.getAllByRole("link", { name: /Abrir solo el destino/, hidden: true });
  expect(direct).toHaveLength(2);
  expect(new URL(direct[0].getAttribute("href")!).searchParams.has("origin")).toBe(false);
  expect(getCurrentPosition).not.toHaveBeenCalled();
});
