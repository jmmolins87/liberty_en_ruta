export const CONTACT_ENABLED = true;
// Buzón de la membresía: único usuario y destinatario de recuperación.
export const memberEmail = "admin@libertyenruta.com";
// Buzón público de contacto: respuestas y aviso de mensajes del formulario.
export const contactEmail = "hola@libertyenruta.com";

// Límite del formulario de contacto por instancia (ver lib/inbox.ts).
// Es una primera barrera junto a reCAPTCHA; un despliegue distribuido
// debería aplicar también límites en el perímetro.
export const CONTACT_RATE_LIMIT = {
  // Envíos por dirección IP en la ventana indicada.
  perIp: { max: 3, windowMs: 10 * 60_000 },
  // Envíos por correo del remitente (guardado como huella, no en claro).
  perEmail: { max: 3, windowMs: 60 * 60_000 },
} as const;
