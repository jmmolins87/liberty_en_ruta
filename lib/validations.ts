import { z } from "zod";

export const topics = ["Proponer una ruta", "Enviar mis fotos", "Consulta general"] as const;
export const photoLimit = 3_800_000;

// Sin caracteres de control: evita cabeceras de correo inyectadas y texto
// corrupto en el buzón. El mensaje sí admite saltos de línea y tabuladores.
const singleLine = (schema: z.ZodString) =>
  schema.refine(value => !/[\u0000-\u001f\u007f]/.test(value), "Usa solo texto en una línea.");

export const contactSchema = z.object({
  tipo: z.enum(topics, { error: "Selecciona un tipo de participación." }),
  nombre: singleLine(z.string().trim().min(1, "Nombre es requerido").min(2, "Indica al menos dos caracteres.").max(100, "Máximo 100 caracteres.")),
  // Normalizado a minúsculas: el mismo remitente cuenta igual en el límite
  // de envíos y en las respuestas, escriba como escriba su dirección.
  email: z.string().trim().toLowerCase().max(254, "Máximo 254 caracteres.").pipe(z.email("Correo electrónico inválido")),
  instagram: singleLine(z.string().trim().max(64, "Máximo 64 caracteres.")).optional(),
  ruta: singleLine(z.string().trim().min(3, "Escribe al menos tres caracteres.").max(120, "Máximo 120 caracteres.")),
  mensaje: z.string().trim().min(10, "Escribe al menos diez caracteres.").max(5000, "Máximo 5000 caracteres.")
    .refine(value => !/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(value), "Usa solo texto."),
  foto: z.file().min(1, "El archivo está vacío.").max(10 * 1024 * 1024, "Máximo 10 MB")
    .mime(["image/jpeg", "image/png", "image/webp"], "Elige un archivo JPG, PNG o WebP.").nullish(),
  permiso: z.boolean().refine(Boolean, "Confirma tu consentimiento para continuar."),
});

export const messageSchema = contactSchema.pick({
  nombre: true, email: true, ruta: true, mensaje: true, permiso: true,
});
export type Contact = z.infer<typeof messageSchema>;
