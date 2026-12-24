import { expect, it } from "vitest";
import { comoLlegarUrl, directionsUrl, parseDestination } from "@/lib/directions";

it("acepta un destino válido y recorta el nombre", () => {
  expect(parseDestination({ lat: "40.55", lng: "-1.65", nombre: "  Orihuela del Tremedal  " }))
    .toEqual({ latitude: 40.55, longitude: -1.65, name: "Orihuela del Tremedal" });
  expect(parseDestination({ lat: "-90", lng: "180", nombre: "Extremo" }))
    .toEqual({ latitude: -90, longitude: 180, name: "Extremo" });
});

const invalidDestinations: [Record<string, string | string[] | undefined>, string][] = [
  [{ lng: "-1.65", nombre: "X" }, "sin latitud"],
  [{ lat: "40.55", nombre: "X" }, "sin longitud"],
  [{ lat: "40.55", lng: "-1.65" }, "sin nombre"],
  [{ lat: "90.0001", lng: "0", nombre: "X" }, "latitud fuera de rango"],
  [{ lat: "0", lng: "-180.0001", nombre: "X" }, "longitud fuera de rango"],
  [{ lat: "", lng: "0", nombre: "X" }, "latitud vacía (no es 0)"],
  [{ lat: "abc", lng: "0", nombre: "X" }, "latitud no numérica"],
  [{ lat: "0x10", lng: "0", nombre: "X" }, "latitud hexadecimal"],
  [{ lat: "Infinity", lng: "0", nombre: "X" }, "latitud infinita"],
  [{ lat: ["40.55", "41"], lng: "0", nombre: "X" }, "latitud repetida"],
  [{ lat: "40.55", lng: "-1.65", nombre: "   " }, "nombre vacío"],
  [{ lat: "40.55", lng: "-1.65", nombre: "x".repeat(121) }, "nombre demasiado largo"],
];

it.each(invalidDestinations)("rechaza un destino inválido", params => {
  expect(parseDestination(params)).toBeNull();
});

it("construye el enlace intermedio codificando el nombre", () => {
  const url = new URL(comoLlegarUrl({ latitude: 40.55, longitude: -1.65 }, "Sigüenza · Guadalajara"), "https://example.test");
  expect(url.pathname).toBe("/como-llegar");
  expect(url.searchParams.get("lat")).toBe("40.55");
  expect(url.searchParams.get("lng")).toBe("-1.65");
  expect(url.searchParams.get("nombre")).toBe("Sigüenza · Guadalajara");
  // And the intermediate page accepts exactly what StoryMap links to.
  expect(parseDestination(Object.fromEntries(url.searchParams)))
    .toEqual({ latitude: 40.55, longitude: -1.65, name: "Sigüenza · Guadalajara" });
});

it("la ruta de Google lleva origen solo si se conoce", () => {
  expect(directionsUrl({ latitude: 40.55, longitude: -1.65 }))
    .toBe("https://www.google.com/maps/dir/?api=1&destination=40.55%2C-1.65");
  const url = new URL(directionsUrl(
    { latitude: 40.55, longitude: -1.65 },
    { latitude: 40.4168, longitude: -3.7038 },
  ));
  expect(url.searchParams.get("origin")).toBe("40.4168,-3.7038");
  expect(url.searchParams.get("destination")).toBe("40.55,-1.65");
});
