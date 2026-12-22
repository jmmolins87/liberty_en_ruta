// @vitest-environment jsdom
import { cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import Carousel from "@/components/Carousel";

afterEach(cleanup);

it("solo cambia de foto al activar un punto y mantiene el enlace de la historia", () => {
  const story = {
    slug: "pinar", title: "En el pinar", region: "Teruel", description: "Paseo entre los pinos.",
    image: "/pinar.jpg", alt: "Sendero entre pinos", photoCount: 2,
  };
  const photos = [{ url: story.image, alt: story.alt }, { url: "/bosque.jpg", alt: "El bosque" }];
  const view = render(<Carousel story={story} photos={photos}>{null}</Carousel>);
  expect(view.queryByRole("slider")).toBeNull();
  expect(view.getAllByRole("button")).toHaveLength(photos.length);
  const second = view.getByRole("button", { name: "Foto 2" });
  fireEvent.click(second);
  expect(view.getByRole("img", { name: "El bosque" })).toBeTruthy();
  expect(view.getByText("Foto 02 / 02")).toBeTruthy();
  expect(second.getAttribute("aria-current")).toBe("true");
  expect(view.getByRole("link").getAttribute("href")).toBe("/historias/pinar");
});

it("muestra la única foto y conserva el enlace al álbum sin controles de navegación", () => {
  const story = {
    slug: "pinar", title: "En el pinar", region: "Teruel", description: "Paseo entre los pinos.",
    image: "/pinar.jpg", alt: "Sendero entre pinos", photoCount: 1,
  };
  const view = render(
    <Carousel story={story} photos={[{ url: story.image, alt: story.alt }]}>{null}</Carousel>,
  );
  expect(view.getByRole("img", { name: story.alt })).toBeTruthy();
  expect(view.getByRole("link").getAttribute("href")).toBe("/historias/pinar");
  expect(view.getByText("Foto 01 / 01")).toBeTruthy();
  expect(view.queryByRole("slider")).toBeNull();
  expect(view.queryAllByRole("button")).toHaveLength(0);
});
