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
  expect(view.getAllByRole("button")).toHaveLength(photos.length + 2);
  expect(view.getByRole("button", { name: "Foto anterior" })).toBeTruthy();
  expect(view.getByRole("button", { name: "Foto siguiente" })).toBeTruthy();
  const second = view.getByRole("button", { name: "Foto 2 de 2" });
  fireEvent.click(second);
  expect(view.getByRole("img", { name: "El bosque" })).toBeTruthy();
  expect(view.getByText("Foto 02 / 02")).toBeTruthy();
  expect(second.getAttribute("aria-current")).toBe("true");
  expect(view.getByRole("link", { name: /Ver historia completa/ }).getAttribute("href")).toBe("/historias/pinar");
  expect(view.getByRole("region", { name: "Fotos de la última historia: En el pinar" })).toBeTruthy();
});

it("las flechas del teclado cambian de foto en ambos sentidos", () => {
  const story = {
    slug: "pinar", title: "En el pinar", region: "Teruel", description: "Paseo entre los pinos.",
    image: "/pinar.jpg", alt: "Sendero entre pinos", photoCount: 2,
  };
  const photos = [{ url: story.image, alt: story.alt }, { url: "/bosque.jpg", alt: "El bosque" }];
  const view = render(<Carousel story={story} photos={photos}>{null}</Carousel>);
  const first = view.getByRole("button", { name: "Foto 1 de 2" });
  first.focus();
  fireEvent.keyDown(first, { key: "ArrowRight" });
  expect(view.getByText("Foto 02 / 02")).toBeTruthy();
  fireEvent.keyDown(document.activeElement!, { key: "ArrowLeft" });
  expect(view.getByText("Foto 01 / 02")).toBeTruthy();
});

it("muestra la única foto y conserva el enlace al álbum sin controles de navegación", () => {
  const story = {
    slug: "pinar", title: "En el pinar", region: "Teruel", description: "Paseo entre los pinos.",
    image: "/pinar.jpg", alt: "Sendero entre pinos", photoCount: 1,
  };
  const view = render(
    <Carousel story={story} photos={[{ url: story.image, alt: story.alt }]}>{null}</Carousel>,
  );
  const image = view.getByRole("img", { name: story.alt });
  expect(image.className).toContain("object-contain");
  expect(image.className).not.toContain("object-cover");
  expect(view.getByRole("link").getAttribute("href")).toBe("/historias/pinar");
  expect(view.getByText("Foto 01 / 01")).toBeTruthy();
  expect(view.queryByRole("slider")).toBeNull();
  expect(view.queryAllByRole("button")).toHaveLength(0);
});

it("los botones anterior y siguiente corren las fotos manteniendo los puntos", () => {
  const story = {
    slug: "pinar", title: "En el pinar", region: "Teruel", description: "Paseo.",
    image: "/pinar.jpg", alt: "Sendero", photoCount: 3,
  };
  const photos = [
    { url: "/pinar.jpg", alt: "Sendero" },
    { url: "/bosque.jpg", alt: "Bosque" },
    { url: "/rio.jpg", alt: "Río" },
  ];
  const view = render(<Carousel story={story} photos={photos}>{null}</Carousel>);
  fireEvent.click(view.getByRole("button", { name: "Foto siguiente" }));
  expect(view.getByText("Foto 02 / 03")).toBeTruthy();
  fireEvent.click(view.getByRole("button", { name: "Foto anterior" }));
  expect(view.getByText("Foto 01 / 03")).toBeTruthy();
  fireEvent.click(view.getByRole("button", { name: "Foto anterior" }));
  expect(view.getByText("Foto 03 / 03")).toBeTruthy();
});
