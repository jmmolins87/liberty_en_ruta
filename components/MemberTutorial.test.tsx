// @vitest-environment jsdom
import { cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import MemberTutorial from "@/components/MemberTutorial";

const renew = vi.fn(async () => Response.json({ ok: true }));

beforeEach(() => {
  window.localStorage.clear();
  window.sessionStorage.clear();
  renew.mockClear();
  vi.stubGlobal("fetch", renew);
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

it("enseña el tutorial en el primer registro y permite reabrirlo", async () => {
  const view = render(<MemberTutorial />);
  expect(await view.findByRole("heading", { name: /tutorial rápido/ })).toBeTruthy();
  // The address appears in the access step and again in the recovery step.
  expect(view.getAllByText(/admin@libertyenruta\.com/)).toHaveLength(2);
  expect(view.queryByText(/Configurar ahora/)).toBeNull();
  expect(renew).toHaveBeenCalledWith("/api/admin/login", expect.objectContaining({ method: "POST" }));
  fireEvent.click(view.getByRole("button", { name: "Entendido, empezar" }));
  expect(view.queryByRole("heading", { name: /tutorial rápido/ })).toBeNull();
  expect(window.localStorage.getItem("liberty-member-tutorial-v2")).toBe("done");
  fireEvent.click(view.getByRole("button", { name: "Ver tutorial de la membresía" }));
  expect(view.getByRole("heading", { name: /tutorial rápido/ })).toBeTruthy();
});

it("no lo enseña de nuevo si ya se completó en la clave vigente", () => {
  window.localStorage.setItem("liberty-member-tutorial-v2", "done");
  const view = render(<MemberTutorial />);
  expect(view.queryByRole("heading", { name: /tutorial rápido/ })).toBeNull();
  expect(view.getByRole("button", { name: "Ver tutorial de la membresía" })).toBeTruthy();
});

it("una finalización de la versión anterior no lo oculta", () => {
  window.localStorage.setItem("liberty-member-tutorial-v1", "done");
  const view = render(<MemberTutorial />);
  expect(view.getByRole("heading", { name: /tutorial rápido/ })).toBeTruthy();
});

it("tras activar se fuerza aunque conste completado, y al terminar se limpia", () => {
  window.localStorage.setItem("liberty-member-tutorial-v2", "done");
  window.sessionStorage.setItem("liberty-member-tutorial-force", "1");
  const view = render(<MemberTutorial />);
  expect(view.getByRole("heading", { name: /tutorial rápido/ })).toBeTruthy();
  fireEvent.click(view.getByRole("button", { name: "Entendido, empezar" }));
  expect(window.sessionStorage.getItem("liberty-member-tutorial-force")).toBeNull();
  expect(view.queryByRole("heading", { name: /tutorial rápido/ })).toBeNull();
});
