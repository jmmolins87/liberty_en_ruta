// @vitest-environment jsdom
import { cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import PhotoLocation from "@/components/PhotoLocation";
import StoryFields, { parseStoryDraft } from "@/components/StoryFields";

vi.mock("next/image", () => ({ default: () => null }));
vi.mock("@/components/PlaceFields", () => ({ default: () => null }));

afterEach(cleanup);

it("valida, avisa y borra la ubicación de una foto", () => {
  const view = render(<PhotoLocation number={2} point={{ latitude: 40.55, longitude: -1.65 }} />);
  const latitude = view.getByLabelText("Latitud de la foto 2") as HTMLInputElement;
  const longitude = view.getByLabelText("Longitud de la foto 2") as HTMLInputElement;
  expect(latitude.value).toBe("40.55");
  fireEvent.change(latitude, { target: { value: "400" } });
  expect(view.getByText(/Indica la latitud entre/)).toBeTruthy();
  expect(latitude.validationMessage).toContain("latitud");
  fireEvent.change(longitude, { target: { value: "999" } });
  expect(longitude.validationMessage).toContain("longitud");
  fireEvent.click(view.getByRole("button", { name: "Borrar ubicación de la foto 2" }));
  expect(latitude.value).toBe("");
  expect(longitude.value).toBe("");
  expect(view.queryByText(/Indica la latitud entre/)).toBeNull();
});

it("acepta solo borradores recientes y completos", () => {
  const draft = {
    title: "Navidad", summary: "Foto", location: "", region: "",
    startDate: "2026-12-22", endDate: "", savedAt: 1_000,
    clientKey: "123e4567-e89b-12d3-a456-426614174000",
  };
  expect(parseStoryDraft(JSON.stringify(draft), 2_000)?.title).toBe("Navidad");
  expect(parseStoryDraft(JSON.stringify({ ...draft, title: "" }), 2_000)?.summary).toBe("Foto");
  expect(parseStoryDraft(JSON.stringify({ ...draft, clientKey: "no" }), 2_000)).toBeNull();
  expect(parseStoryDraft(JSON.stringify(draft), 1_000 + 8 * 24 * 60 * 60 * 1000)).toBeNull();
  expect(parseStoryDraft("no-json")).toBeNull();
  expect(parseStoryDraft(null)).toBeNull();
});

it("muestra los campos de una historia nueva con borrador", () => {
  const view = render(<StoryFields reading={false} onReading={() => {}} draft={{
    title: "Navidad", summary: "Foto del 22", location: "", region: "",
    startDate: "2026-12-22", endDate: "", savedAt: Date.now(),
    clientKey: "123e4567-e89b-12d3-a456-426614174000",
  }} />);
  expect((view.getByLabelText(/Fecha de inicio/) as HTMLInputElement).value).toBe("2026-12-22");
  expect(view.getByLabelText(/Fotos/)).toBeTruthy();
});
