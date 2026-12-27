// @vitest-environment jsdom
import { cleanup, fireEvent, render, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import PlaceFields from "@/components/PlaceFields";

afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.useRealTimers(); });

const granada = { options: [{ location: "Granada", region: "Granada", country: "ES", latitude: "37.17734", longitude: "-3.59856" }], total: 1, exact: 0 };

it.each([
  ["Ciudad o región", "Grana", "city"],
  ["Lugar (opcional)", "Granada", "place"],
])("al escribir en %s muestra la lista visible y al elegir rellena país, ciudad y coordenadas", async (label, value, field) => {
  const fetchMock = vi.fn(async (_url: string, init: RequestInit) => {
    const form = init.body as FormData;
    expect(form.get("field")).toBe(field);
    expect(form.get("country")).toBe("España");
    return Response.json(granada);
  });
  vi.stubGlobal("fetch", fetchMock);
  const view = render(<PlaceFields><span>relato</span></PlaceFields>);
  expect((view.getByLabelText(/País/) as HTMLInputElement).value).toBe("España");
  fireEvent.change(view.getByLabelText(new RegExp(label.replace(/[()]/g, "\\$&"))), { target: { value } });
  const option = await view.findByRole("option", { name: /Granada · Granada · ES \(37\.17734, -3\.59856\)/ }, { timeout: 3000 });
  fireEvent.click(option);
  await waitFor(() => {
    expect((view.getByLabelText(/Latitud/) as HTMLInputElement).value).toBe("37.17734");
    expect((view.getByLabelText(/Longitud/) as HTMLInputElement).value).toBe("-3.59856");
    expect((view.getByLabelText(/Ciudad o región/) as HTMLInputElement).value).toBe("Granada");
    expect((view.getByLabelText(/País/) as HTMLInputElement).value).toBe("España");
  });
});

it.each([
  ["País", "Portu", "country", { location: "Portugal", region: "", country: "PT", latitude: "", longitude: "" }],
  ["Ciudad o región", "Grana", "city", granada.options[0]],
  ["Lugar (opcional)", "Alhambra", "place",
    { location: "La Alhambra", detail: "Granada", region: "Granada", country: "ES", latitude: "37.17608", longitude: "-3.58814" }],
])("muestra un spinner dentro de %s mientras busca y lo retira al terminar", async (label, value, field, optionData) => {
  let resolveFetch!: (response: Response) => void;
  const fetchMock = vi.fn((_url: string, init: RequestInit) => {
    expect((init.body as FormData).get("field")).toBe(field);
    return new Promise<Response>(resolve => { resolveFetch = resolve; });
  });
  vi.stubGlobal("fetch", fetchMock);
  const view = render(<PlaceFields><span>relato</span></PlaceFields>);
  const input = view.getByLabelText(new RegExp(label.replace(/[()]/g, "\\$&"))) as HTMLInputElement;
  fireEvent.change(input, { target: { value } });
  const spinner = await view.findByRole("status", { name: "Cargando opciones" }, { timeout: 3000 });
  expect(spinner.closest("label")?.textContent).toContain(label.split(" (")[0]);
  expect(input.getAttribute("aria-busy")).toBe("true");
  await waitFor(() => expect(fetchMock).toHaveBeenCalled());
  resolveFetch(Response.json({ options: [optionData], total: 1, exact: 0 }));
  const option = await view.findByRole("option", { name: new RegExp(optionData.location) });
  await waitFor(() => expect(view.queryByRole("status", { name: "Cargando opciones" })).toBeNull());
  fireEvent.click(option);
  await waitFor(() => expect(input.value).toBe(optionData.location === "La Alhambra" ? "La Alhambra" : optionData.location));
  if (field === "place") {
    expect((view.getByLabelText(/Ciudad o región/) as HTMLInputElement).value).toBe("Granada");
    expect((view.getByLabelText(/Latitud/) as HTMLInputElement).value).toBe("37.17608");
  }
});
