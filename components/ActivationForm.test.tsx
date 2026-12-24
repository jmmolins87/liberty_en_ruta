// @vitest-environment jsdom
import { cleanup, render } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import ActivationForm from "@/components/ActivationForm";

afterEach(() => { cleanup(); localStorage.clear(); vi.restoreAllMocks(); });

it("abre siempre el modal del regalo al acceder, aunque ya se hubiera visto", () => {
  localStorage.setItem("liberty-gift-modal-seen", "1");
  const showModal = vi.fn(function (this: HTMLDialogElement) { this.open = true; });
  HTMLDialogElement.prototype.showModal = showModal;
  HTMLDialogElement.prototype.close = vi.fn(function (this: HTMLDialogElement) { this.open = false; });
  const view = render(<ActivationForm onReturn={() => {}} />);
  expect(showModal).toHaveBeenCalled();
  expect(view.getByRole("button", { name: "Activar mi regalo" })).toBeTruthy();
});

it("pide código y activa la cuenta en el mismo modal", async () => {
  const { fireEvent } = await import("@testing-library/react");
  HTMLDialogElement.prototype.showModal = vi.fn(function (this: HTMLDialogElement) { this.open = true; });
  HTMLDialogElement.prototype.close = vi.fn(function (this: HTMLDialogElement) { this.open = false; });
  vi.stubGlobal("fetch", vi.fn(async (url: string) =>
    url.includes("instagram")
      ? Response.json({ connectAvailable: false })
      : Response.json({ ok: true })));
  const view = render(<ActivationForm onReturn={() => {}} />);
  fireEvent.change(view.getByLabelText(/Tu correo personal/), { target: { value: "persona@example.test" } });
  fireEvent.click(view.getByRole("button", { name: "Enviar código" }));
  expect(await view.findByText("Activa tu diario")).toBeTruthy();
  fireEvent.change(view.getByLabelText(/Código de activación/), { target: { value: "123456" } });
  fireEvent.change(view.getByLabelText(/Nueva contraseña/), { target: { value: "una contraseña larga" } });
  fireEvent.change(view.getByLabelText(/Repite la contraseña/), { target: { value: "otra contraseña larga" } });
  fireEvent.click(view.getByRole("button", { name: "Activar mi cuenta" }));
  expect(await view.findByRole("alert")).toBeTruthy();
  fireEvent.change(view.getByLabelText(/Repite la contraseña/), { target: { value: "una contraseña larga" } });
  fireEvent.click(view.getByRole("button", { name: "Activar mi cuenta" }));
  expect(await view.findByText("¡Tu diario está listo!")).toBeTruthy();
  vi.unstubAllGlobals();
});
