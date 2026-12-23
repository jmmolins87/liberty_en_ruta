// Public details only. Do not infer the publisher's identity from the invitation.
export const publisher = process.env.LEGAL_OWNER?.trim();
export const legalDetails = [
  ["Titular", publisher],
  ["Domicilio", process.env.LEGAL_ADDRESS?.trim()],
  ["Identificación fiscal", process.env.LEGAL_TAX_ID?.trim()],
  ["Datos registrales", process.env.LEGAL_REGISTRY?.trim()],
] as const;
