// @vitest-environment jsdom
import { act, cleanup, render, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import DirectionsRedirect from "@/components/DirectionsRedirect";

const destination = { latitude: 40.55, longitude: -1.65, name: "Orihuela del Tremedal" };

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function stubGeolocation(value: unknown) {
  Object.defineProperty(navigator, "geolocation", { configurable: true, value });
}

it("pide la ubicación al cargar, muestra el estado y redirige con origen y destino", () => {
  let succeed!: PositionCallback;
  const getCurrentPosition = vi.fn<(success: PositionCallback, error?: PositionErrorCallback, options?: PositionOptions) => void>(
    success => {
      succeed = success;
    },
  );
  stubGeolocation({ getCurrentPosition });
  const navigate = vi.fn();
  const view = render(<DirectionsRedirect destination={destination} navigate={navigate} />);
  expect(getCurrentPosition).toHaveBeenCalledTimes(1);
  expect(getCurrentPosition.mock.calls[0][2]).toMatchObject({ timeout: 10000 });
  expect(view.getByRole("status").textContent).toContain("Buscando tu ubicación…");
  expect(navigate).not.toHaveBeenCalled();
  act(() => succeed({
    coords: { latitude: 40.4168, longitude: -3.7038 },
  } as GeolocationPosition));
  expect(navigate).toHaveBeenCalledTimes(1);
  const url = new URL(navigate.mock.calls[0][0]);
  expect(url.origin + url.pathname).toBe("https://www.google.com/maps/dir/");
  expect(url.searchParams.get("origin")).toBe("40.4168,-3.7038");
  expect(url.searchParams.get("destination")).toBe("40.55,-1.65");
  expect(view.getByRole("status").textContent).toContain("Abriendo la ruta");
});

it.each([1, 2, 3])("si la ubicación falla (código %i) ofrece la ruta solo con el destino", code => {
  stubGeolocation({
    getCurrentPosition: (_success: PositionCallback, error: PositionErrorCallback) =>
      error({ code } as GeolocationPositionError),
  });
  const navigate = vi.fn();
  const view = render(<DirectionsRedirect destination={destination} navigate={navigate} />);
  expect(navigate).not.toHaveBeenCalled();
  expect(view.getByRole("alert").textContent).toContain("No hemos podido obtener tu ubicación");
  const link = view.getByRole("link", { name: /Abrir ruta solo con el destino/ });
  const url = new URL(link.getAttribute("href")!);
  expect(url.origin + url.pathname).toBe("https://www.google.com/maps/dir/");
  expect(url.searchParams.get("destination")).toBe("40.55,-1.65");
  expect(url.searchParams.has("origin")).toBe(false);
});

it("sin API de geolocalización muestra el mismo error y enlace", async () => {
  stubGeolocation(undefined);
  const navigate = vi.fn();
  const view = render(<DirectionsRedirect destination={destination} navigate={navigate} />);
  expect(view.getByRole("status").textContent).toContain("Buscando tu ubicación…");
  await waitFor(() => expect(view.getByRole("alert")).toBeTruthy());
  expect(navigate).not.toHaveBeenCalled();
  expect(view.getByRole("link", { name: /Abrir ruta solo con el destino/ })).toBeTruthy();
});
