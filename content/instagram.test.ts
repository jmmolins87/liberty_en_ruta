import { expect, it } from "vitest";
import { formatCoordinates } from "@/content/instagram";

it("formatea coordenadas reales y trata 0,0 como no constan", () => {
  expect(formatCoordinates({ latitude: 40.55, longitude: -1.65 })).toBe("40.5500° N · 1.6500° O");
  expect(formatCoordinates({ latitude: 0, longitude: 0 })).toBeUndefined();
  expect(formatCoordinates({ latitude: 0, longitude: -6.25 })).toBe("0.0000° N · 6.2500° O");
  expect(formatCoordinates(null)).toBeUndefined();
  expect(formatCoordinates({ latitude: Number.NaN, longitude: 0 })).toBeUndefined();
});
