// @vitest-environment jsdom
import { cleanup, render } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import ActivationForm from "@/components/ActivationForm";

vi.mock("next/image", () => ({ default: () => null }));
vi.mock("@/resources/liberty.png", () => ({ default: "/liberty.png" }));
vi.mock("@/lib/features", () => ({ memberEmail: "admin@libertyenruta.com" }));
vi.mock("@/components/PasswordInput", () => ({
  default: (props: Record<string, unknown>) => <input {...props} type="password" />,
}));

const showModal = vi.fn();
const close = vi.fn();

beforeEach(() => {
  window.localStorage.clear();
  showModal.mockClear();
  close.mockClear();
  HTMLDialogElement.prototype.showModal = showModal;
  HTMLDialogElement.prototype.close = close;
});
afterEach(cleanup);

it("sin registro abre el modal del regalo solo la primera vez", () => {
  const first = render(<ActivationForm onReturn={() => {}} />);
  expect(showModal).toHaveBeenCalledTimes(1);
  expect(window.localStorage.getItem("liberty-gift-modal-seen")).toBe("1");
  first.unmount();

  const second = render(<ActivationForm onReturn={() => {}} />);
  expect(showModal).toHaveBeenCalledTimes(1);
  expect(second.getByRole("button", { name: "Activar mi regalo" })).toBeTruthy();
});
