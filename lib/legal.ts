// Public details only. Do not infer the publisher's identity from the invitation,
// the brand name or any account email: unset/blank values stay absent.
const clean = (value?: string) => value?.trim() || undefined;
export const publisher = clean(process.env.LEGAL_OWNER);
export const legalDetails = [
  ["Titular", publisher],
  ["Domicilio", clean(process.env.LEGAL_ADDRESS)],
  ["Identificación fiscal", clean(process.env.LEGAL_TAX_ID)],
  ["Datos registrales", clean(process.env.LEGAL_REGISTRY)],
] as const;
