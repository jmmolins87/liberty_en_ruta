// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import { addRecaptcha } from "@/components/Recaptcha";

afterEach(() => vi.unstubAllGlobals());

it("descarga el script al enviar, permite reintentar y genera un token para cada formulario", async () => {
  const script = () => document.querySelector<HTMLScriptElement>('script[src*="recaptcha.net"]');
  const login = new FormData();
  const contact = new FormData();
  expect(script()).toBeNull();
  const blocked = addRecaptcha(login, "public-test", "LOGIN");
  script()!.dispatchEvent(new Event("error"));
  expect(await blocked).toBe(false);
  expect(login.has("recaptcha")).toBe(false);
  const execute = vi.fn().mockResolvedValueOnce("first").mockResolvedValueOnce("second");
  vi.stubGlobal("grecaptcha", { enterprise: { ready: (fn: () => void) => fn(), execute } });
  const attempt = addRecaptcha(login, "public-test", "LOGIN");
  script()!.dispatchEvent(new Event("load"));
  expect(await attempt).toBe(true);
  expect(await addRecaptcha(contact, "public-test", "CONTACT")).toBe(true);
  expect(execute.mock.calls).toEqual([["public-test", { action: "LOGIN" }], ["public-test", { action: "CONTACT" }]]);
  expect(login.get("recaptcha")).toBe("first");
  expect(contact.get("recaptcha")).toBe("second");
});
