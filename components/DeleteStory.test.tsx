// @vitest-environment jsdom
import { cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import DeleteStory from "@/components/DeleteStory";

HTMLDialogElement.prototype.showModal = function () { this.open = true; };
HTMLDialogElement.prototype.close = function () { this.open = false; };

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const props = {
  slug: "ruta-web", title: "Ruta web", version: "a".repeat(64),
  source: "https://www.instagram.com/p/ABC123/", demo: false,
};

it("pregunta explícitamente por Instagram y por defecto solo borra en la web", async () => {
  const fetchMock = vi.fn(async () => new Response(
    JSON.stringify({ slug: "ruta-web", photosRemoved: 1, photosFailed: 0 }),
    { headers: { "content-type": "application/json" } },
  ));
  vi.stubGlobal("fetch", fetchMock);
  const view = render(<DeleteStory {...props} />);
  fireEvent.click(view.getByRole("button", { name: "Borrar historia Ruta web" }));
  expect(view.getByText("¿Borrar también en Instagram?")).toBeTruthy();
  const webOnly = view.getByRole("radio", { name: /No, solo en la web/ }) as HTMLInputElement;
  expect(webOnly.checked).toBe(true);
  expect(view.getByText(/Instagram no se tocará/)).toBeTruthy();
  fireEvent.click(view.getByRole("radio", { name: /Sí, quiero borrarla también en Instagram/ }));
  expect(view.getByText(/no permite borrar publicaciones desde la web/)).toBeTruthy();
  expect(view.getByText(/borrarla a mano en la app de Instagram/)).toBeTruthy();
  fireEvent.click(webOnly);
  // jsdom cannot navigate; the delete request is what matters here.
  const replace = vi.fn();
  Object.defineProperty(window, "location", {
    value: { ...window.location, replace }, configurable: true,
  });
  fireEvent.click(view.getByRole("button", { name: "Borrar de la web" }));
  await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
  const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
  expect(url).toBe("/api/admin/stories/delete");
  expect((init.body as FormData).get("slug")).toBe("ruta-web");
  await vi.waitFor(() => expect(replace).toHaveBeenCalledWith(
    expect.stringContaining("/admin/historias?borrada=Ruta+web")));
  expect(replace.mock.calls[0][0]).not.toContain("instagram=");
});

it("la demo no borra nada", async () => {
  const fetchMock = vi.fn();
  vi.stubGlobal("fetch", fetchMock);
  const view = render(<DeleteStory {...props} demo />);
  fireEvent.click(view.getByRole("button", { name: "Borrar historia Ruta web" }));
  fireEvent.click(view.getByRole("button", { name: "Borrar de la web" }));
  expect(await view.findByText("Modo demo. No se ha borrado nada.")).toBeTruthy();
  expect(fetchMock).not.toHaveBeenCalled();
});
