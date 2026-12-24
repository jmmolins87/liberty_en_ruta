// @vitest-environment jsdom
import { cleanup, render } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import NavigationLoader from "@/components/NavigationLoader";

let pathname = "/";
vi.mock("next/navigation", () => ({
  usePathname: () => pathname,
  useSearchParams: () => new URLSearchParams(),
}));
afterEach(() => { cleanup(); document.body.innerHTML = ""; pathname = "/"; vi.restoreAllMocks(); });

it("muestra el loader discreto solo al navegar, no al hidratar", () => {
  window.matchMedia = vi.fn(() => ({ matches: false })) as never;
  const loader = document.createElement("div");
  loader.className = "brand-loader";
  loader.animate = vi.fn(() => ({ finished: Promise.resolve() })) as never;
  loader.getAnimations = vi.fn(() => []) as never;
  document.body.append(loader);
  const view = render(<NavigationLoader duration={100} />);
  expect(loader.dataset.visible).toBeUndefined();
  pathname = "/historias";
  view.rerender(<NavigationLoader duration={100} />);
  expect(loader.dataset.visible).toBe("true");
});
