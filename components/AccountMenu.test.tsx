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
