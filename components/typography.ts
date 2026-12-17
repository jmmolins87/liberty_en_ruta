type TextToken = "display-lg" | "headline-lg" | "title-lg" | "body-lg" | "body-md" | "label-lg" | "label-sm" | "mono-sm";

export function typography(token: TextToken) {
  const variant = token === "display-lg" || token === "headline-lg" ? "display" : "body";
  return {
    "data-component-id": `typography-${variant}`,
    "data-component-type": "typography",
    "data-component-variant": variant,
    "data-design-text-token": token,
  };
}
