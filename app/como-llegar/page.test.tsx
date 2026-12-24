// @vitest-environment jsdom
import { cleanup, render } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import ComoLlegar from "@/app/como-llegar/page";


afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function props(searchParams: Record<string, string>) {
  return { params: Promise.resolve({}), searchParams: Promise.resolve(searchParams) };
}

it("con un destino válido muestra la página intermedia y pide la ubicación allí", async () => {
  const getCurrentPosition = vi.fn(
    (_success: PositionCallback, error: PositionErrorCallback) =>
      error({ code: 1 } as GeolocationPositionError),
  );
  Object.defineProperty(navigator, "geolocation", {
    configurable: true,
    value: { getCurrentPosition },
  });
  const view = render(await ComoLlegar(
    props({ lat: "40.55", lng: "-1.65", nombre: "Orihuela del Tremedal" }),
  ));
  expect(view.getByRole("heading", { level: 1 }).textContent)
    .toContain("Cómo llegar a Orihuela del Tremedal");
  expect(getCurrentPosition).toHaveBeenCalledTimes(1);
  expect(view.getByRole("button", { name: "Reintentar" })).toBeTruthy();
  expect(view.queryByRole("link", { name: /solo con el destino/ })).toBeNull();
});

it("con un destino inválido no pide ubicación y enlaza a las historias", async () => {
  const getCurrentPosition = vi.fn();
  Object.defineProperty(navigator, "geolocation", {
    configurable: true,
    value: { getCurrentPosition },
  });
  const view = render(await ComoLlegar(
    props({ lat: "400", lng: "-1.65", nombre: "Orihuela del Tremedal" }),
  ));
  expect(getCurrentPosition).not.toHaveBeenCalled();
  expect(view.getByRole("alert").textContent).toContain("El destino de este enlace no es válido");
  expect(view.getByRole("link", { name: "Ver las historias" }).getAttribute("href"))
    .toBe("/historias");
});
