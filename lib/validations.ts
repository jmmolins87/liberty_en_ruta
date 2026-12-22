import { z } from "zod";

export const topics = ["Proponer una ruta", "Enviar mis fotos", "Consulta general"] as const;
export const photoLimit = 3_800_000;
export const contactSchema = z.object({
  tipo: z.enum(topics, { error: "Selecciona un tipo de participación." }),
  nombre: z.string().trim().min(1, "Nombre es requerido").min(2, "Indica al menos dos caracteres.").max(100, "Máximo 100 caracteres."),
  email: z.string().trim().max(254, "Máximo 254 caracteres.").pipe(z.email("Correo electrónico inválido")),
  instagram: z.string().trim().max(64, "Máximo 64 caracteres.").optional(),
  ruta: z.string().trim().min(3, "Escribe al menos tres caracteres.").max(120, "Máximo 120 caracteres."),
  mensaje: z.string().trim().min(10, "Escribe al menos diez caracteres.").max(5000, "Máximo 5000 caracteres."),
  foto: z.file().min(1, "El archivo está vacío.").max(10 * 1024 * 1024, "Máximo 10 MB")
    .mime(["image/jpeg", "image/png", "image/webp"], "Elige un archivo JPG, PNG o WebP.").nullish(),
  permiso: z.boolean().refine(Boolean, "Confirma tu consentimiento para continuar."),
});

export const messageSchema = contactSchema.pick({
  nombre: true, email: true, ruta: true, mensaje: true, permiso: true,
});
export type Contact = z.infer<typeof messageSchema>;
