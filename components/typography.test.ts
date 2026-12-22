import { expect, it } from "vitest";
import { typography } from "./typography";

it.each([
  ["display-lg", "display"], ["headline-lg", "display"], ["body-lg", "body"],
  ["body-md", "body"], ["label-lg", "body"], ["label-sm", "body"],
  ["mono-sm", "body"], ["title-lg", "body"],
] as const)("identifica el token %s y su variante", (token, variant) => {
  expect(typography(token)).toEqual({
    "data-component-id": `typography-${variant}`,
    "data-component-type": "typography",
    "data-component-variant": variant,
    "data-design-text-token": token,
  });
});
