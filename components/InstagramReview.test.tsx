// @vitest-environment jsdom
import { cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import InstagramReview from "@/components/InstagramReview";

vi.mock("@/components/UploadApproval", () => ({
  useUploadApproval: () => ({ approve: vi.fn(), dialog: null }),
}));

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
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
