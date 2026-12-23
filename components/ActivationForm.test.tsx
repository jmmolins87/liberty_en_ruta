// @vitest-environment jsdom
import { cleanup, fireEvent, render, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import ActivationForm from "@/components/ActivationForm";
import RecoveryForm from "@/components/RecoveryForm";

vi.mock("next/image", () => ({ default: () => null }));
vi.mock("@/resources/liberty.png", () => ({ default: "/liberty.png" }));
vi.mock("@/lib/features", () => ({ memberEmail: "admin@libertyenruta.com" }));
vi.mock("@/components/PasswordInput", () => ({
  default: (props: Record<string, unknown>) => <input {...props} type="password" />,
}));

// jsdom does not implement modal dialogs, and role queries treat the
// contents of a closed <dialog> as hidden. The mock must therefore flip
// `open` (and fire `close`) like a browser, or every heading, button,
// link and alert inside the gift modal is unfindable by role.
const showModal = vi.fn(function (this: HTMLDialogElement) {
  this.open = true;
});
const close = vi.fn(function (this: HTMLDialogElement) {
  if (!this.open) return;
  this.open = false;
  this.dispatchEvent(new Event("close"));
});

beforeEach(() => {
  window.localStorage.clear();
  window.sessionStorage.clear();
  window.history.replaceState(null, "", "/admin");
  showModal.mockClear();
  close.mockClear();
  HTMLDialogElement.prototype.showModal = showModal;
  HTMLDialogElement.prototype.close = close;
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

it("sin registro abre el modal del regalo y no lo marca visto hasta cerrarlo", () => {
  const first = render(<ActivationForm onReturn={() => {}} />);
  expect(showModal).toHaveBeenCalledTimes(1);
  // A reload while it is open must show it again, not lose the gift.
  expect(window.localStorage.getItem("liberty-gift-modal-seen")).toBeNull();
  fireEvent.click(first.getByRole("button", { name: "Volver al acceso" }));
  expect(window.localStorage.getItem("liberty-gift-modal-seen")).toBe("1");
  first.unmount();

  const second = render(<ActivationForm onReturn={() => {}} />);
  expect(showModal).toHaveBeenCalledTimes(1);
  expect(second.getByRole("button", { name: "Activar mi regalo" })).toBeTruthy();
});

it("reanuda el paso del código tras recargar, con el correo tecleado", () => {
  window.localStorage.setItem("liberty-gift-modal-seen", "1");
  window.localStorage.setItem("liberty-activation-resume",
    JSON.stringify({ email: "gift@example.test", at: Date.now() }));
  const view = render(<ActivationForm onReturn={() => {}} />);
  expect(showModal).toHaveBeenCalledTimes(1);
  expect(view.getByRole("heading", { name: "Activa tu diario" })).toBeTruthy();
  expect(view.getByText("gift@example.test")).toBeTruthy();
  expect(view.getByText(/spam o promociones/)).toBeTruthy();
  expect(view.getByText(/este mismo navegador/)).toBeTruthy();
  expect(view.getByLabelText("Código de activación")).toBeTruthy();
});

it("descarta una reanudación caducada", () => {
  window.localStorage.setItem("liberty-activation-resume",
    JSON.stringify({ email: "gift@example.test", at: Date.now() - 11 * 60_000 }));
  const view = render(<ActivationForm onReturn={() => {}} />);
  expect(view.getByRole("heading", { name: "Este diario es para ti" })).toBeTruthy();
  expect(window.localStorage.getItem("liberty-activation-resume")).toBeNull();
});

it("normaliza el código y la contraseña, persiste el paso y entra sin ofrecer Instagram sin configurar", async () => {
  const bodies: FormData[] = [];
  vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
    if (url === "/api/admin/instagram") {
      return Response.json({ disabled: true, connectAvailable: false });
    }
    bodies.push(init?.body as FormData);
    return Response.json({ ok: true });
  }));
  const view = render(<ActivationForm onReturn={() => {}} />);
  fireEvent.change(view.getByLabelText("Tu correo personal"), { target: { value: "  gift@example.test " } });
  fireEvent.submit(view.container.querySelector("form")!);
  await view.findByLabelText("Código de activación");
  expect(JSON.parse(window.localStorage.getItem("liberty-activation-resume")!).email).toBe("gift@example.test");
  expect(bodies[0].get("email")).toBe("gift@example.test");

  const codeInput = view.getByLabelText("Código de activación") as HTMLInputElement;
  fireEvent.change(codeInput, { target: { value: "12 34 56" } });
  expect(codeInput.value).toBe("123456");
  fireEvent.change(view.getByLabelText("Nueva contraseña"), { target: { value: "  una-clave-larga  " } });
  fireEvent.change(view.getByLabelText("Repite la contraseña"), { target: { value: "una-clave-larga" } });
  fireEvent.submit(view.container.querySelector("form")!);

  const enter = await view.findByRole("link", { name: "Entrar a mi diario" });
  expect(enter.getAttribute("href")).toBe("/admin");
  expect(bodies[1].get("code")).toBe("123456");
  expect(bodies[1].get("password")).toBe("una-clave-larga");
  expect(bodies[1].get("confirm")).toBe("una-clave-larga");
  expect(window.localStorage.getItem("liberty-activation-resume")).toBeNull();
  expect(window.localStorage.getItem("liberty-gift-modal-seen")).toBe("1");
  expect(window.sessionStorage.getItem("liberty-member-tutorial-force")).toBe("1");
  await waitFor(() => expect(view.queryByRole("link", { name: /Conectar Instagram/ })).toBeNull());
});

it("ofrece conectar Instagram solo si está configurado", async () => {
  window.localStorage.setItem("liberty-activation-resume",
    JSON.stringify({ email: "gift@example.test", at: Date.now() }));
  vi.stubGlobal("fetch", vi.fn(async (url: string) => url === "/api/admin/instagram"
    ? Response.json({ disabled: true, connectAvailable: true })
    : Response.json({ ok: true })));
  const view = render(<ActivationForm onReturn={() => {}} />);
  fireEvent.change(view.getByLabelText("Código de activación"), { target: { value: "123456" } });
  fireEvent.change(view.getByLabelText("Nueva contraseña"), { target: { value: "una-clave-larga" } });
  fireEvent.change(view.getByLabelText("Repite la contraseña"), { target: { value: "una-clave-larga" } });
  fireEvent.submit(view.container.querySelector("form")!);
  const connect = await view.findByRole("link", { name: /Conectar Instagram/ });
  expect(connect.getAttribute("href")).toBe("/api/admin/instagram/connect");
  expect(view.getByRole("link", { name: "Entrar a mi diario" })).toBeTruthy();
});

it("enfoca el error para que se lea al fallar", async () => {
  window.localStorage.setItem("liberty-activation-resume",
    JSON.stringify({ email: "gift@example.test", at: Date.now() }));
  vi.stubGlobal("fetch", vi.fn(async () => Response.json(
    { error: "Código incorrecto o caducado." }, { status: 403 })));
  const view = render(<ActivationForm onReturn={() => {}} />);
  fireEvent.change(view.getByLabelText("Código de activación"), { target: { value: "123456" } });
  fireEvent.change(view.getByLabelText("Nueva contraseña"), { target: { value: "una-clave-larga" } });
  fireEvent.change(view.getByLabelText("Repite la contraseña"), { target: { value: "una-clave-larga" } });
  fireEvent.submit(view.container.querySelector("form")!);
  const alert = await view.findByRole("alert");
  await waitFor(() => expect(document.activeElement).toBe(alert));
});

// RecoveryForm has no test file of its own in the allowed set; its resume
// behaviour is covered here.
it("recuperación: el enlace sobrevive a una recarga y la contraseña se recorta", async () => {
  window.history.replaceState(null, "", "/admin/restablecer#1234567890123.token-de-prueba");
  const bodies: FormData[] = [];
  vi.stubGlobal("fetch", vi.fn(async (_url: string, init?: RequestInit) => {
    bodies.push(init?.body as FormData);
    return Response.json({ ok: true });
  }));
  const first = render(<RecoveryForm action="reset" />);
  expect(window.location.hash).toBe("");
  expect(window.sessionStorage.getItem("liberty-recovery-token")).toBe("1234567890123.token-de-prueba");
  expect(first.container.querySelector<HTMLInputElement>('input[name="username"]')?.value)
    .toBe("admin@libertyenruta.com");
  first.unmount();

  const second = render(<RecoveryForm action="reset" />);
  fireEvent.change(second.getByLabelText("Nueva contraseña"), { target: { value: "  otra-clave-larga  " } });
  fireEvent.change(second.getByLabelText("Repite la contraseña"), { target: { value: "otra-clave-larga" } });
  fireEvent.submit(second.container.querySelector("form")!);
  expect(await second.findByRole("link", { name: "Iniciar sesión" })).toBeTruthy();
  expect(bodies[0].get("token")).toBe("1234567890123.token-de-prueba");
  expect(bodies[0].get("password")).toBe("otra-clave-larga");
  expect(window.sessionStorage.getItem("liberty-recovery-token")).toBeNull();
});

it("recuperación: avisa de revisar ambos correos y spam", async () => {
  vi.stubGlobal("fetch", vi.fn(async () => Response.json({ ok: true })));
  const view = render(<RecoveryForm action="request" />);
  expect(view.getByText(/correo personal vinculado/)).toBeTruthy();
  fireEvent.submit(view.container.querySelector("form")!);
  const status = await view.findByRole("status");
  expect(status.textContent).toContain("admin@libertyenruta.com");
  expect(status.textContent).toContain("spam");
});
