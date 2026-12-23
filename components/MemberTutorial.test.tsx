// @vitest-environment jsdom
import { cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, expect, it } from "vitest";
import MemberTutorial from "@/components/MemberTutorial";

beforeEach(() => window.localStorage.clear());
afterEach(cleanup);

it("enseña el tutorial en el primer registro y permite reabrirlo", async () => {
  const view = render(<MemberTutorial />);
  expect(await view.findByRole("heading", { name: /tutorial rápido/ })).toBeTruthy();
  expect(view.getByText(/admin@libertyenruta\.com/)).toBeTruthy();
  expect(view.getByText(/Configurar ahora/)).toBeTruthy();
  fireEvent.click(view.getByRole("button", { name: "Entendido, empezar" }));
  expect(view.queryByRole("heading", { name: /tutorial rápido/ })).toBeNull();
  expect(window.localStorage.getItem("liberty-member-tutorial-v1")).toBe("done");
  fireEvent.click(view.getByRole("button", { name: "Ver tutorial de la membresía" }));
  expect(view.getByRole("heading", { name: /tutorial rápido/ })).toBeTruthy();
});

it("no lo enseña de nuevo si ya se completó", () => {
  window.localStorage.setItem("liberty-member-tutorial-v1", "done");
  const view = render(<MemberTutorial />);
  expect(view.queryByRole("heading", { name: /tutorial rápido/ })).toBeNull();
  expect(view.getByRole("button", { name: "Ver tutorial de la membresía" })).toBeTruthy();
});
