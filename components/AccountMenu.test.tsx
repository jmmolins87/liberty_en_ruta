// @vitest-environment jsdom
import { cleanup, render } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import { LogoutButton } from "@/components/AccountMenu";

afterEach(cleanup);

it("en el menú móvil salir ocupa todo el ancho y muestra la etiqueta", () => {
  const view = render(<dialog open><LogoutButton /></dialog>);
  const button = view.getByRole("button", { name: "Cerrar sesión" });
  expect(button.className).toContain("in-[dialog]:w-full");
  expect(button.className).toContain("in-[dialog]:min-h-12");
  expect(view.getByText("Cerrar sesión").className).toContain("in-[dialog]:inline");
  expect(button.closest("form")?.className).toContain("in-[dialog]:w-full");
});

it("abre el menú de cuenta y muestra error si no puede cerrar sesión", async () => {
  const { default: AccountMenu } = await import("@/components/AccountMenu");
  const { fireEvent } = await import("@testing-library/react");
  const { vi } = await import("vitest");
  vi.stubGlobal("fetch", vi.fn(async () => new Response("", { status: 500 })));
  const view = render(<AccountMenu initial="J" />);
  const link = view.getByRole("link", { name: "Área de miembros" });
  fireEvent.pointerEnter(link.parentElement!, { pointerType: "mouse" });
  fireEvent.click(view.getByRole("button", { name: "Cerrar sesión" }));
  expect(await view.findByRole("alert")).toBeTruthy();
  fireEvent.keyDown(document, { key: "Escape" });
  fireEvent.pointerLeave(link.parentElement!);
  vi.unstubAllGlobals();
});
