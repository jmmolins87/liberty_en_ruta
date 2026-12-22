"use server";

import { CONTACT_ENABLED } from "@/lib/features";
import { submitDraft } from "@/lib/inbox";
import { contactSchema, photoLimit } from "@/lib/validations";

type Result = { success: true } | { error: string };

export async function submitStoryForm(_previous: Result | null, form: FormData): Promise<Result> {
  if (!CONTACT_ENABLED) return { error: "El formulario no está disponible." };
  const invalid = { error: "Revisa los campos y el archivo adjunto." };
  if (!(form instanceof FormData) || form.getAll("foto").length > 1) return invalid;
  const file = form.get("foto");
  const parsed = contactSchema.safeParse({
    ...Object.fromEntries(form),
    foto: file instanceof File && !file.name && !file.size ? undefined : file,
    permiso: form.get("permiso") === "on",
  });
  if (!parsed.success) return invalid;

  const { tipo, nombre, email, instagram, ruta, mensaje, foto } = parsed.data;
  if (foto && foto.size > photoLimit) return { error: "Reduce el tamaño de la fotografía a 3,8 MB." };
  try {
    await submitDraft({ tipo, nombre, email, instagram, ruta, mensaje }, foto ?? undefined);
    return { success: true };
  } catch {
    return { error: "Error al enviar. Inténtalo de nuevo." };
  }
}
