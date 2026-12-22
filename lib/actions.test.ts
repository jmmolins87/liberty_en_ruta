import { beforeEach, expect, it, vi } from "vitest";
import { submitStoryForm } from "@/lib/actions";
import { submitDraft } from "@/lib/inbox";

const features = vi.hoisted(() => ({ CONTACT_ENABLED: true }));
vi.mock("@/lib/features", () => features);
vi.mock("@/lib/inbox", () => ({ submitDraft: vi.fn() }));

const contact = {
  tipo: "Proponer una ruta", nombre: "Mari", email: "mari@example.org",
  ruta: "Cabo de Gata", mensaje: "Nuestro mirador preferido.",
};

function proposal() {
  const form = new FormData();
  for (const [field, value] of Object.entries(contact)) form.set(field, value);
  form.set("permiso", "on");
  return form;
}

beforeEach(() => {
  features.CONTACT_ENABLED = true;
  vi.mocked(submitDraft).mockReset();
});

it("rechaza envíos incluso desde formularios antiguos cuando Contacto está oculto", async () => {
  features.CONTACT_ENABLED = false;
  expect(await submitStoryForm(null, proposal())).toEqual({ error: "El formulario no está disponible." });
  expect(submitDraft).not.toHaveBeenCalled();
});

it("envía solo los campos previstos a la bandeja privada con la foto", async () => {
  const form = proposal();
  form.set("published", "true");
  form.set("foto", new File(["foto"], "playa.webp", { type: "image/webp" }));
  expect(await submitStoryForm(null, form)).toEqual({ success: true });
  expect(submitDraft).toHaveBeenCalledWith(contact, form.get("foto"));
});

it("admite un formulario sin foto", async () => {
  const form = proposal();
  form.set("foto", new File([], ""));
  expect(await submitStoryForm(null, form)).toEqual({ success: true });
  expect(submitDraft).toHaveBeenCalledWith(contact, undefined);
});

it.each(["permiso", "ruta", "tipo", "nombre", "mensaje", "email"])("impide omitir %s al llamar a la acción", async (name) => {
  const form = proposal();
  form.delete(name);
  expect(await submitStoryForm(null, form)).toHaveProperty("error");
  expect(submitDraft).not.toHaveBeenCalled();
});

it("rechaza adjuntos múltiples o sin comprimir", async () => {
  const form = proposal();
  form.set("foto", new File([new Uint8Array(3_900_000)], "costa.png", { type: "image/png" }));
  expect(await submitStoryForm(null, form)).toHaveProperty("error");
  form.append("foto", new File(["foto"], "playa.jpeg", { type: "image/jpeg" }));
  expect(await submitStoryForm(null, form)).toHaveProperty("error");
  expect(submitDraft).not.toHaveBeenCalled();
});

it("protege los datos si falla la escritura", async () => {
  vi.mocked(submitDraft).mockRejectedValueOnce(new Error(contact.email));
  expect(await submitStoryForm(null, proposal())).toEqual({ error: "Error al enviar. Inténtalo de nuevo." });
});
