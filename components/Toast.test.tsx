// @vitest-environment jsdom
import { cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import { showToast, ToastOnMount, ToastViewport } from "@/components/Toast";

afterEach(cleanup);

it("muestra toast success, warning y danger con su tono y rol", async () => {
  const view = render(<ToastViewport />);
  showToast("success", "Contenido de portada guardado.");
  showToast("warning", "Instagram todavía no está conectado.");
  showToast("danger", "No se ha podido borrar la historia.");
  expect(await view.findByText("Contenido de portada guardado.")).toBeTruthy();
  expect(view.container.querySelector('[data-toast="success"]')?.getAttribute("role")).toBe("status");
  expect(view.container.querySelector('[data-toast="warning"]')?.getAttribute("role")).toBe("status");
  expect(view.container.querySelector('[data-toast="danger"]')?.getAttribute("role")).toBe("alert");
  // Same message again does not stack (re-check on every private route).
  showToast("warning", "Instagram todavía no está conectado.");
  expect(view.container.querySelectorAll('[data-toast="warning"]')).toHaveLength(1);
  fireEvent.click(view.getAllByRole("button", { name: "Cerrar aviso" })[0]);
  expect(view.queryByText("Contenido de portada guardado.")).toBeNull();
});

it("ToastOnMount avisa una sola vez tras la redirección", async () => {
  const view = render(<>
    <ToastViewport />
    <ToastOnMount tone="success" message="Historia borrada de la web." />
  </>);
  expect(await view.findByText("Historia borrada de la web.")).toBeTruthy();
  expect(view.container.querySelectorAll('[data-toast="success"]')).toHaveLength(1);
});
