// @vitest-environment jsdom
import { cleanup, fireEvent, render, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import InstagramReview from "@/components/InstagramReview";

vi.mock("@/components/UploadApproval", () => ({
  useUploadApproval: () => ({ approve: vi.fn(), dialog: null }),
}));

beforeEach(() => {
  window.localStorage.clear();
  window.sessionStorage.clear();
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

it("la guía técnica es secundaria si falta la app de Instagram", async () => {
  vi.stubGlobal("fetch", vi.fn(async () => new Response(
    JSON.stringify({ disabled: true, connectAvailable: false }),
    { headers: { "content-type": "application/json" } },
  )));
  const view = render(<InstagramReview />);
  const button = await view.findByRole("button", { name: "Ver pasos de configuración (opcional)" });
  expect(view.getByText(/puedes publicar en la web con normalidad/i)).toBeTruthy();
  expect(button.className).not.toContain("bg-primary");
  expect(button.getAttribute("aria-expanded")).toBe("false");
  expect(view.queryByRole("link", { name: /conectar Instagram/i })).toBeNull();
  fireEvent.click(button);
  expect(view.getByRole("button", { name: "Ocultar pasos" }).getAttribute("aria-expanded")).toBe("true");
  expect(view.getByText("https://www.libertyenruta.com/api/admin/instagram/connect")).toBeTruthy();
  expect(view.getByText(/INSTAGRAM_APP_ID/)).toBeTruthy();
  expect(view.getByText(/INSTAGRAM_APP_SECRET/)).toBeTruthy();
  expect(view.getByRole("link", { name: "Meta for Developers" }).getAttribute("href"))
    .toBe("https://developers.facebook.com/apps/");
  expect(view.getByRole("link", { name: /Vercel, proyecto liberty-en-ruta/ }).getAttribute("href"))
    .toContain("/liberty-en-ruta/settings/environment-variables");
  expect(view.getByText(/Aceptar y conectar Instagram/)).toBeTruthy();
});

const newPost = {
  key: "DhQCTPSDlBe." + "a".repeat(64),
  kind: "Publicación" as const,
  title: "Atardecer en la ruta",
  summary: "Atardecer en la ruta",
  publishedAt: "2026-12-22T12:00:00.000Z",
  source: "https://www.instagram.com/p/DhQCTPSDlBe/",
  images: ["https://scontent.cdninstagram.com/v/foto.jpg"],
};
const example = { ...newPost, key: "ejemplo." + "b".repeat(64), title: "Ejemplo de la demo" };

function jsonFetch(body: unknown) {
  return vi.fn<(url: string, init?: RequestInit) => Promise<Response>>(async () => new Response(JSON.stringify(body), {
    headers: { "content-type": "application/json" },
  }));
}

it("al acceder a la membresía comprueba Instagram y pregunta si actualizar", async () => {
  const fetchMock = jsonFetch({
    items: [newPost], skipped: 0, truncated: false,
    source: "public", connectAvailable: false,
  });
  vi.stubGlobal("fetch", fetchMock);
  const view = render(<InstagramReview />);
  expect(await view.findByText(/Hay publicaciones en Instagram que no están en la web/)).toBeTruthy();
  expect(view.getByText("Atardecer en la ruta")).toBeTruthy();
  expect(fetchMock).toHaveBeenCalledTimes(1);
  expect(fetchMock.mock.calls[0][0]).toBe("/api/admin/instagram");
  expect((view.getByRole("checkbox") as HTMLInputElement).checked).toBe(true);
  expect(view.getByRole("button", { name: "Importar selección (1)" })).toBeTruthy();
});

it("la demo también comprueba en lectura y no escribe nada", async () => {
  const fetchMock = jsonFetch({
    items: [newPost], skipped: 0, truncated: false,
    source: "public", connectAvailable: true,
  });
  vi.stubGlobal("fetch", fetchMock);
  const view = render(<InstagramReview example={example} />);
  expect(await view.findByText(/novedades son reales, pero no se importará nada/)).toBeTruthy();
  expect(view.getByText("Atardecer en la ruta")).toBeTruthy();
  expect(view.queryByRole("link", { name: /conectar Instagram/i })).toBeNull();
  fireEvent.click(view.getByRole("button", { name: "Importar selección (1)" }));
  expect(await view.findByText("Modo demo. La selección no se ha importado.")).toBeTruthy();
  expect(fetchMock).toHaveBeenCalledTimes(1);
  expect(fetchMock.mock.calls.every(call => !call[1]?.method)).toBe(true);
});

it("si la comprobación pública está bloqueada avisa y la demo usa el ejemplo", async () => {
  vi.stubGlobal("fetch", jsonFetch({
    disabled: true, publicCheckFailed: true, connectAvailable: false,
    profileUrl: "https://www.instagram.com/liberty_en_ruta/",
  }));
  const view = render(<InstagramReview example={example} />);
  expect(await view.findByText(/límite de consultas o bloqueo temporal/)).toBeTruthy();
  expect(view.getByRole("link", { name: /@liberty_en_ruta en Instagram/ }).getAttribute("href"))
    .toBe("https://www.instagram.com/liberty_en_ruta/");
  expect(view.getByText("Ejemplo de la demo")).toBeTruthy();
});

it("ofrece conectar cuando la app sí está configurada", async () => {
  vi.stubGlobal("fetch", vi.fn(async () => new Response(
    JSON.stringify({ disabled: true, connectAvailable: true }),
    { headers: { "content-type": "application/json" } },
  )));
  const view = render(<InstagramReview />);
  const connect = await view.findByRole("link", { name: "Aceptar y conectar Instagram" });
  expect(connect.getAttribute("href")).toBe("/api/admin/instagram/connect");
  expect(view.queryByRole("button", { name: /pasos de configuración/ })).toBeNull();
});

it("tras aceptar al activar sigue el enlace de conectar una sola vez", async () => {
  window.localStorage.setItem("liberty-instagram-connect", "1");
  const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
  vi.stubGlobal("fetch", jsonFetch({ disabled: true, connectAvailable: true }));
  const view = render(<InstagramReview />);
  const connect = await view.findByRole("link", { name: "Aceptar y conectar Instagram" });
  await waitFor(() => expect(click).toHaveBeenCalledTimes(1));
  expect(click.mock.contexts[0]).toBe(connect);
  // The acceptance is consumed, so coming back without connecting
  // does not redirect again.
  expect(window.localStorage.getItem("liberty-instagram-connect")).toBeNull();
});
