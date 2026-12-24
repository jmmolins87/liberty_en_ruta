import { beforeEach, expect, it, vi } from "vitest";

beforeEach(() => {
  vi.resetModules();
  for (const key of ["LEGAL_OWNER", "LEGAL_TAX_ID", "LEGAL_ADDRESS", "LEGAL_REGISTRY"]) vi.stubEnv(key, undefined);
});

it("no deduce el titular de la invitación ni del usuario de acceso", async () => {
  vi.stubEnv("ADMIN_ACTIVATION_EMAIL", "invite@example.org");
  vi.stubEnv("ADMIN_RECOVERY_EMAIL", "member@example.org");
  const { publisher, legalDetails } = await import("./legal");
  expect(publisher).toBeUndefined();
  expect(legalDetails.filter(([, value]) => value)).toEqual([]);
});

it("los valores vacíos cuentan como ausentes, sin inventar titular", async () => {
  vi.stubEnv("LEGAL_OWNER", "   ");
  vi.stubEnv("LEGAL_ADDRESS", "");
  const { publisher, legalDetails } = await import("./legal");
  expect(publisher).toBeUndefined();
  expect(legalDetails.filter(([, value]) => value)).toEqual([]);
});

it("el aviso legal y la política de privacidad usan el mismo titular público", async () => {
  vi.stubEnv("LEGAL_OWNER", "  Titular de prueba  ");
  vi.stubEnv("LEGAL_ADDRESS", "Domicilio de prueba");
  vi.stubEnv("LEGAL_TAX_ID", "Identificador de prueba");
  vi.stubEnv("LEGAL_REGISTRY", "Registro de prueba");
  const { publisher, legalDetails } = await import("./legal");
  expect(publisher).toBe("Titular de prueba");
  expect(legalDetails).toEqual([
    ["Titular", publisher], ["Domicilio", "Domicilio de prueba"],
    ["Identificación fiscal", "Identificador de prueba"], ["Datos registrales", "Registro de prueba"],
  ]);
});
