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
