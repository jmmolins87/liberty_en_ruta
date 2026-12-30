// @vitest-environment jsdom
import { cleanup, fireEvent, render, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import InstagramReview from "@/components/InstagramReview";

vi.mock("@/components/UploadApproval", () => ({
  useUploadApproval: () => ({ approve: vi.fn(), dialog: null }),
}));

const navigation = vi.hoisted(() => ({ pathname: "/admin" }));
vi.mock("next/navigation", () => ({
  usePathname: () => navigation.pathname,
}));

beforeEach(() => {
  navigation.pathname = "/admin";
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
  expect(view.getByText(/Pega el enlace de una publicación y se lee solo/i)).toBeTruthy();
  expect(view.getByRole("button", { name: "Sincronizar con Instagram" })).toBeTruthy();
  expect(view.queryByRole("button", { name: /Comprobar de nuevo|Ver publicación/ })).toBeNull();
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
  expect(view.getAllByText(/Sincronizar con Instagram/).length).toBeGreaterThan(0);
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
  expect(await view.findByText(/Se muestra un ejemplo porque la comprobación pública no fue posible/)).toBeTruthy();
  expect(view.queryByText(/No se pudo comprobar si hay publicaciones nuevas/)).toBeNull();
  expect(view.getByText("Ejemplo de la demo")).toBeTruthy();
});

it("un solo botón sincronizar abre la ventana oficial cuando la app está configurada", async () => {
  vi.stubGlobal("fetch", vi.fn(async () => new Response(
    JSON.stringify({ disabled: true, connectAvailable: true }),
    { headers: { "content-type": "application/json" } },
  )));
  const view = render(<InstagramReview />);
  const sync = await view.findByRole("button", { name: "Sincronizar con Instagram" });
  expect(view.queryByRole("button", { name: /pasos de configuración/ })).toBeNull();
  fireEvent.click(sync);
  expect(await view.findByText("Abrir ventana oficial de Instagram")).toBeTruthy();
});

it("tras aceptar al activar abre la ventana oficial una sola vez", async () => {
  window.localStorage.setItem("liberty-instagram-connect", "1");
  const open = vi.spyOn(window, "open").mockReturnValue({ closed: true, close: vi.fn() } as unknown as Window);
  vi.stubGlobal("fetch", jsonFetch({ disabled: true, connectAvailable: true }));
  render(<InstagramReview />);
  await waitFor(() => expect(open).toHaveBeenCalledTimes(1));
  expect(open.mock.calls[0][0]).toBe("/api/admin/instagram/connect");
  // The acceptance is consumed, so coming back without connecting
  // does not redirect again.
  expect(window.localStorage.getItem("liberty-instagram-connect")).toBeNull();
});

const outgoingStory = {
  slug: "ruta-web", title: "Ruta creada en la web",
  publishedAt: "2026-12-27T10:00:00.000Z", photoCount: 2, image: "", kind: "historia",
};

it("revisa en cada entrada privada, no solo la primera vez", async () => {
  const fetchMock = jsonFetch({
    items: [], skipped: 0, truncated: false, source: "public",
    connectAvailable: false, connected: false, destination: "disabled", outgoing: [],
  });
  vi.stubGlobal("fetch", fetchMock);
  const view = render(<InstagramReview />);
  expect(view.getByText(/Sincronizando con Instagram/)).toBeTruthy();
  expect(await view.findByText(/Sin historias nuevas para importar/)).toBeTruthy();
  expect(fetchMock).toHaveBeenCalledTimes(1);
  // Navigating to another private page re-runs the whole review.
  navigation.pathname = "/admin/historias";
  view.rerender(<InstagramReview />);
  expect(await view.findByText(/Sincronizando con Instagram/)).toBeTruthy();
  await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
  expect(await view.findByText(/Sin historias nuevas para importar/)).toBeTruthy();
  navigation.pathname = "/admin/mensajes";
  view.rerender(<InstagramReview />);
  await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(3));
});

it("pregunta por las historias web pendientes y avisa de conectar sin bloquear", async () => {
  vi.stubGlobal("fetch", jsonFetch({
    items: [], skipped: 0, truncated: false, source: "public",
    connectAvailable: false, connected: false, destination: "disabled",
    outgoing: [outgoingStory],
  }));
  const view = render(<InstagramReview />);
  expect(await view.findByText(/contenido en la web que no está en Instagram/)).toBeTruthy();
  expect(view.getByText(/primero hay que conectar @liberty_en_ruta/)).toBeTruthy();
  expect(view.getByText(/seguir utilizando el panel con normalidad/)).toBeTruthy();
  expect(view.getByText("Ruta creada en la web")).toBeTruthy();
  // Nothing can be published until the account is connected.
  expect(view.queryByRole("button", { name: /Publicar en Instagram/ })).toBeNull();
  expect(view.getByRole("button", { name: "Ver pasos de configuración (opcional)" })).toBeTruthy();
  fireEvent.click(view.getByRole("button", { name: "Dejarlo para luego" }));
  expect(await view.findByText(/No se ha publicado nada en Instagram/)).toBeTruthy();
});

it("publica en Instagram solo tras pulsar el botón de confirmación", async () => {
  const fetchMock = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>(
    async (_url, init) => new Response(JSON.stringify(init?.method === "POST"
      ? { results: [{ slug: "ruta-web", result: "stories" }] }
      : {
          items: [], skipped: 0, truncated: false, source: "oauth",
          connectAvailable: true, connected: true, destination: "stories",
          outgoing: [outgoingStory],
        }), { headers: { "content-type": "application/json" } }));
  vi.stubGlobal("fetch", fetchMock);
  const view = render(<InstagramReview />);
  const publish = await view.findByRole("button", { name: "Publicar en Instagram (1)" });
  expect(view.getByText(/¿Quieres publicarlas en @liberty_en_ruta como Stories\?/)).toBeTruthy();
  // The review alone never writes.
  expect(fetchMock.mock.calls.every(call => !call[1]?.method)).toBe(true);
  fireEvent.click(publish);
  expect(await view.findByText(/Historias sincronizadas con Instagram: 1 de 1/)).toBeTruthy();
  const post = fetchMock.mock.calls.find(call => call[1]?.method === "POST");
  expect((post?.[1]?.body as FormData).getAll("publish")).toEqual(["ruta-web"]);
  expect(view.queryByText("Ruta creada en la web")).toBeNull();
});

it("la demo muestra la pregunta saliente pero no publica nada", async () => {
  const fetchMock = jsonFetch({
    items: [], skipped: 0, truncated: false, source: "oauth",
    connectAvailable: true, connected: true, destination: "stories",
    outgoing: [outgoingStory],
  });
  vi.stubGlobal("fetch", fetchMock);
  const view = render(<InstagramReview example={example} />);
  expect(await view.findByText(/Modo demo: se muestra la pregunta/)).toBeTruthy();
  fireEvent.click(view.getByRole("button", { name: "Publicar en Instagram (1)" }));
  expect(await view.findByText("Modo demo. No se ha publicado nada en Instagram.")).toBeTruthy();
  expect(fetchMock).toHaveBeenCalledTimes(1);
  expect(fetchMock.mock.calls.every(call => !call[1]?.method)).toBe(true);
});

it("un fallo al revisar lo saliente se explica sin ocultar lo entrante", async () => {
  vi.stubGlobal("fetch", jsonFetch({
    items: [newPost], skipped: 0, truncated: false, source: "public",
    connectAvailable: false, connected: false, destination: "disabled",
    outgoing: [], outgoingError: true,
  }));
  const view = render(<InstagramReview />);
  expect(await view.findByText(/No se pudo revisar qué historias de la web faltan/)).toBeTruthy();
  expect(view.getByText(/Hay publicaciones en Instagram que no están en la web/)).toBeTruthy();
});

it("pegar el enlace lee la publicación automáticamente sin otro botón", async () => {
  const fetchMock = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>(
    async (_url, init) => new Response(JSON.stringify(init?.method === "POST"
      ? { items: [newPost], skipped: 0, truncated: false, source: "link" }
      : { disabled: true, publicCheckFailed: true, connectAvailable: false, outgoing: [] }),
    { headers: { "content-type": "application/json" } }));
  vi.stubGlobal("fetch", fetchMock);
  const view = render(<InstagramReview />);
  expect(await view.findByText(/Instagram limita la comprobación automática/)).toBeTruthy();
  expect(view.queryByText(/No se pudo comprobar si hay publicaciones nuevas/)).toBeNull();
  const input = view.getByLabelText(/Enlace de la publicación/);
  fireEvent.change(input, { target: { value: "https://www.instagram.com/p/DhQCTPSDlBe/?igsh=abc" } });
  expect(await view.findByText("Atardecer en la ruta", {}, { timeout: 3000 })).toBeTruthy();
  const post = fetchMock.mock.calls.find(call => call[1]?.method === "POST");
  expect((post?.[1]?.body as FormData).get("action")).toBe("link-preview");
  expect(view.getByRole("button", { name: "Importar selección (1)" })).toBeTruthy();
});

it("sincronizar reintenta forzando la comprobación automática", async () => {
  const fetchMock = jsonFetch({
    disabled: true, publicCheckFailed: true, connectAvailable: false, outgoing: [],
  });
  vi.stubGlobal("fetch", fetchMock);
  const view = render(<InstagramReview />);
  const sync = await view.findByRole("button", { name: "Sincronizar con Instagram" });
  await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
  fireEvent.click(sync);
  await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
  expect(fetchMock.mock.calls[1][0]).toBe("/api/admin/instagram?force=1");
});

it("sincronizar bloqueado avisa que no añadió nada y enfoca el enlace", async () => {
  vi.stubGlobal("fetch", jsonFetch({ disabled:true, publicCheckFailed:true, connectAvailable:false, outgoing:[] }));
  const view=render(<InstagramReview/>);
  const sync=await view.findByRole("button",{name:"Sincronizar con Instagram"});
  await waitFor(()=>expect(sync).toBeTruthy());
  fireEvent.click(sync);
  expect(await view.findByText(/no se ha añadido nada todavía/)).toBeTruthy();
  expect(document.activeElement).toBe(view.getByLabelText(/Enlace de la publicación/));
});
