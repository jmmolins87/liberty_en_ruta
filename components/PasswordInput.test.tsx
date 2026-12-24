// @vitest-environment jsdom
import { cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import PasswordInput from "@/components/PasswordInput";

afterEach(cleanup);

it("muestra y oculta la contraseña con el ojo", () => {
  const view = render(<label>Contraseña<PasswordInput name="password" /></label>);
  const input = view.getByLabelText(/Contraseña/) as HTMLInputElement;
  expect(input.type).toBe("password");
  fireEvent.click(view.getByRole("button", { name: /Mostrar/ }));
  expect(input.type).toBe("text");
  fireEvent.click(view.getByRole("button", { name: /Ocultar/ }));
  expect(input.type).toBe("password");
});
