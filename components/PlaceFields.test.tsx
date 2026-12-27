// @vitest-environment jsdom
import { cleanup, fireEvent, render, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import PlaceFields from "@/components/PlaceFields";

afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.useRealTimers(); });

const granada = { options: [{ location: "Granada", region: "Granada", country: "ES", latitude: "37.17734", longitude: "-3.59856" }], total: 1, exact: 0 };

it.each([
  ["Lugar", "Grana"],
  ["Provincia o región", "Granada"],
])("al escribir en %s muestra la lista visible y al elegir rellena coordenadas", async (label, value) => {
  const fetchMock = vi.fn(async (_url: string, init: RequestInit) => {
    const form = init.body as FormData;
    if (label.startsWith("Provincia")) expect(form.get("field")).toBe("region");
    return Response.json(granada);
  });
  vi.stubGlobal("fetch", fetchMock);
  const view = render(<PlaceFields><span>relato</span></PlaceFields>);
  fireEvent.change(view.getByLabelText(new RegExp(label)), { target: { value } });
  const option = await view.findByRole("option", { name: /Granada · Granada · ES \(37\.17734, -3\.59856\)/ }, { timeout: 3000 });
  fireEvent.click(option);
  await waitFor(() => {
    expect((view.getByLabelText(/Latitud/) as HTMLInputElement).value).toBe("37.17734");
    expect((view.getByLabelText(/Longitud/) as HTMLInputElement).value).toBe("-3.59856");
    expect((view.getByLabelText(/Provincia o región/) as HTMLInputElement).value).toBe("Granada");
  });
});
