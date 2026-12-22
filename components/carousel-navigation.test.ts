// @vitest-environment jsdom
import { afterEach, expect, it } from "vitest";
import { mountCarousel } from "./carousel-navigation";

afterEach(() => document.body.replaceChildren());

it("sincroniza los puntos y el contador en ambos sentidos y retira los listeners", () => {
  const root = document.createElement("section");
  document.body.append(root);
  root.innerHTML = `
    <span id="carousel-counter"></span>
    <section aria-roledescription="carousel"><a href="/historias/ultima">
    ${[0, 1, 2, 3].map(i => `
      <div data-slide-index="${i}">Foto ${i}</div>
    `).join("")}</a></section>
    ${[0, 1, 2, 3].map(i => `<button data-dot="${i}"></button>`).join("")}`;
  const dispose = mountCarousel(root);
  const button = (selector: string) => root.querySelector<HTMLButtonElement>(selector)!;
  function expectSlide(index: number) {
    expect(root.querySelectorAll("[data-slide-index]:not([hidden])")).toHaveLength(1);
    expect(root.querySelector("[data-slide-index]:not([hidden])")?.getAttribute("data-slide-index")).toBe(String(index));
    expect(button('[data-dot][aria-current="true"]').dataset.dot).toBe(String(index));
    expect(root.querySelector("#carousel-counter")?.textContent).toBe(`Foto 0${index + 1} / 04`);
  }
  expectSlide(0);
  const dots = root.querySelectorAll("button");
  dots[3].click();
  expectSlide(3);
  dots[0].click();
  expectSlide(0);
  dots[2].focus();
  dots[2].click();
  expectSlide(2);
  expect(document.activeElement).toBe(dots[2]);
  const link = root.querySelector("a")!;
  link.focus();
  link.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }));
  expectSlide(2);
  expect(document.activeElement).toBe(link);
  dispose();
  dots[1].click();
  expectSlide(2);
});
