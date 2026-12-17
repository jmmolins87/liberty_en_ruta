// @vitest-environment jsdom
import { afterEach, expect, it } from "vitest";
import { mountCarousel } from "./carousel-navigation";

afterEach(() => document.body.replaceChildren());

it("sincroniza los controles, conserva el foco, gira en ambos sentidos y retira los listeners", () => {
  const root = document.createElement("section");
  document.body.append(root);
  root.innerHTML = `
    <span id="carousel-counter"></span>
    <button id="prev-slide"></button><button id="next-slide"></button>
    ${[0, 1, 2, 3].map(i => `
      <div data-slide-index="${i}"><a href="/historias/${i}">Ruta ${i}</a></div>
      <button data-dot="${i}"></button><button data-jump="${i}"></button>
    `).join("")}`;
  const dispose = mountCarousel(root);
  const button = (selector: string) => root.querySelector<HTMLButtonElement>(selector)!;
  function expectSlide(index: number) {
    expect(root.querySelectorAll("[data-slide-index]:not([hidden])")).toHaveLength(1);
    expect(root.querySelector("[data-slide-index]:not([hidden])")?.getAttribute("data-slide-index")).toBe(String(index));
    expect(button('[data-dot][aria-current="true"]').dataset.dot).toBe(String(index));
    expect(button('[data-jump][aria-current="true"]').dataset.jump).toBe(String(index));
    expect(root.querySelector("#carousel-counter")?.textContent).toBe(`Historia 0${index + 1} / 04`);
  }
  expectSlide(0);
  button("#prev-slide").click();
  expectSlide(3);
  button("#next-slide").click();
  expectSlide(0);
  button('[data-dot="2"]').click();
  expectSlide(2);
  button('[data-jump="1"]').click();
  expectSlide(1);
  const link = root.querySelector<HTMLAnchorElement>('[data-slide-index="1"] a')!;
  link.focus();
  link.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }));
  expectSlide(2);
  expect(document.activeElement).toBe(root.querySelector('[data-slide-index="2"] a'));
  dispose();
  button("#next-slide").click();
  expectSlide(2);
});
