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

it("muestra Configurar ahora con los pasos de Meta y Vercel si falta la app", async () => {
  vi.stubGlobal("fetch", vi.fn(async () => new Response(
    JSON.stringify({ disabled: true, connectAvailable: false }),
    { headers: { "content-type": "application/json" } },
  )));
  const view = render(<InstagramReview />);
  const button = await view.findByRole("button", { name: "Configurar ahora" });
  expect(view.getByText("La sincronización con Instagram está pendiente de configurar.")).toBeTruthy();
  expect(button.getAttribute("aria-expanded")).toBe("false");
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
