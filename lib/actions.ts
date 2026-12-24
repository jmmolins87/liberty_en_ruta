"use server";

import { verifyRecaptcha } from "@/lib/recaptcha";
import { CONTACT_ENABLED } from "@/lib/features";
import { submitDraft } from "@/lib/inbox";
import { messageSchema } from "@/lib/validations";

type Result = { success: true } | { error: string };

export async function submitStoryForm(_previous: Result | null, form: FormData): Promise<Result> {
  if (!CONTACT_ENABLED) return { error: "El formulario no está disponible." };
  const invalid = { error: "Revisa los campos y el consentimiento. El formulario no admite archivos." };
  if (!(form instanceof FormData) || Array.from(form.values()).some(entry => entry instanceof File)) return invalid;
  const parsed = messageSchema.safeParse({ ...Object.fromEntries(form), permiso: form.get("permiso") === "on" });
  if (!parsed.success) return invalid;
  if (!await verifyRecaptcha(form, "CONTACT")) {
    return { error: "No se pudo verificar el envío con reCAPTCHA. Inténtalo de nuevo." };
  }
  const { nombre, email, ruta, mensaje } = parsed.data;
  try {
    await submitDraft({ tipo: "Contacto", nombre, email, ruta, mensaje });
    return { success: true };
  } catch (error) {
    // El límite de envíos se explica sin revelar el detalle interno;
    // cualquier otro fallo queda genérico y sin datos del visitante.
    if (error instanceof Error && error.message === "Demasiados envíos") {
      return { error: "Has enviado varios mensajes seguidos. Espera unos minutos y vuelve a intentarlo, o escribe a hola@libertyenruta.com." };
    }
    return { error: "Error al enviar. Inténtalo de nuevo." };
  }
}
