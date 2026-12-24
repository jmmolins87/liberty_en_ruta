import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { recaptchaFailureMessage, verifyRecaptcha, verifyRecaptchaDetailed } from "@/lib/recaptcha";

const token = new FormData();
token.set("recaptcha", "local-token");
token.set("password", "never-send");
const valid = { valid: true, hostname: "viaje.test", action: "CONTACT" };
const network = vi.fn<typeof fetch>();

beforeEach(() => {
  vi.stubEnv("ADMIN_SITE_URL", "https://viaje.test");
  vi.stubEnv("RECAPTCHA_SITE_KEY", "public-test");
  vi.stubEnv("RECAPTCHA_PROJECT_ID", "travel-test");
  vi.stubEnv("RECAPTCHA_API_KEY", "private-test");
  vi.stubGlobal("fetch", network.mockReset());
});
afterEach(() => vi.unstubAllGlobals());

it("verifica con Google solo el token, la acción y la clave del sitio", async () => {
  network.mockResolvedValue(Response.json({ tokenProperties: valid, riskAnalysis: { score: 0.5 } }));
  expect(await verifyRecaptcha(token, "CONTACT")).toBe(true);
  const [url, options] = network.mock.calls[0];
  expect(url).toBe("https://recaptchaenterprise.googleapis.com/v1/projects/travel-test/assessments");
  expect(options?.headers).toHaveProperty("X-Goog-Api-Key", "private-test");
  expect(JSON.parse(String(options?.body))).toEqual({
    event: { siteKey: "public-test", expectedAction: "CONTACT", token: "local-token" },
  });
});

it("acepta la acción de activación", async () => {
  network.mockResolvedValue(Response.json({
    tokenProperties: { ...valid, action: "ACTIVATE" }, riskAnalysis: { score: 0.9 },
  }));
  expect(await verifyRecaptchaDetailed(token, "ACTIVATE")).toEqual({ ok: true });
  expect(JSON.parse(String(network.mock.calls[0][1]?.body)).event.expectedAction).toBe("ACTIVATE");
});

it.each([
  [{ ...valid, action: "LOGIN" }, 1],
  [{ ...valid, hostname: "otro.test" }, 1],
  [{ ...valid, valid: false }, 1],
  [valid, 0.49],
  [valid, "1"],
  [valid, undefined],
])("rechaza datos de verificación inválidos (%#)", async (tokenProperties, score) => {
  network.mockResolvedValue(Response.json({ tokenProperties, riskAnalysis: { score } }));
  expect(await verifyRecaptcha(token, "CONTACT")).toBe(false);
});

it("distingue token ausente, puntuación baja, rechazo y servicio caído", async () => {
  expect(await verifyRecaptchaDetailed(new FormData(), "LOGIN"))
    .toEqual({ ok: false, reason: "missing" });
  expect(network).not.toHaveBeenCalled();

  network.mockResolvedValueOnce(Response.json({
    tokenProperties: { ...valid, action: "LOGIN" }, riskAnalysis: { score: 0.1 },
  }));
  expect(await verifyRecaptchaDetailed(token, "LOGIN"))
    .toEqual({ ok: false, reason: "low-score" });

  network.mockResolvedValueOnce(Response.json({
    tokenProperties: { ...valid, action: "LOGIN", valid: false }, riskAnalysis: { score: 1 },
  }));
  expect(await verifyRecaptchaDetailed(token, "LOGIN"))
    .toEqual({ ok: false, reason: "rejected" });

  network.mockRejectedValueOnce(new Error());
  expect(await verifyRecaptchaDetailed(token, "LOGIN"))
    .toEqual({ ok: false, reason: "unavailable" });

  // The messages differ and never reveal the score or configuration.
  const messages = (["missing", "low-score", "rejected", "unavailable", "unconfigured"] as const)
    .map(recaptchaFailureMessage);
  expect(new Set(messages).size).toBe(3);
  expect(messages.join(" ")).not.toMatch(/0\.1|score|clave|proyecto/i);
});

it("rechaza fallos del servicio, respuestas incompletas y tokens ausentes", async () => {
  network.mockRejectedValueOnce(new Error()).mockResolvedValueOnce(new Response("", { status: 503 }))
    .mockResolvedValueOnce(Response.json({}));
  expect(await verifyRecaptcha(token, "LOGIN")).toBe(false);
  expect(await verifyRecaptcha(token, "LOGIN")).toBe(false);
  expect(await verifyRecaptcha(token, "LOGIN")).toBe(false);
  expect(await verifyRecaptcha(new FormData(), "LOGIN")).toBe(false);
  expect(network).toHaveBeenCalledTimes(3);
});

it("una producción pública sin claves no puede omitir la verificación", async () => {
  vi.stubEnv("NODE_ENV", "production");
  for (const key of ["RECAPTCHA_SITE_KEY", "RECAPTCHA_PROJECT_ID", "RECAPTCHA_API_KEY"]) vi.stubEnv(key, "");
  expect(await verifyRecaptcha(token, "LOGIN")).toBe(false);
  expect(await verifyRecaptcha(token, "CONTACT")).toBe(false);
  expect(await verifyRecaptchaDetailed(token, "ACTIVATE"))
    .toEqual({ ok: false, reason: "unconfigured" });
  expect(network).not.toHaveBeenCalled();
});
