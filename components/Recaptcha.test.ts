// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import { addRecaptcha } from "@/components/Recaptcha";

afterEach(() => vi.unstubAllGlobals());

it("descarga el script al enviar, permite reintentar y genera un token para cada formulario", async () => {
  const script = () => document.querySelector<HTMLScriptElement>('script[src*="recaptcha.net"]');
  const login = new FormData();
  const contact = new FormData();
  const activate = new FormData();
  expect(script()).toBeNull();
  const blocked = addRecaptcha(login, "public-test", "LOGIN");
  script()!.dispatchEvent(new Event("error"));
  expect(await blocked).toBe(false);
  expect(login.has("recaptcha")).toBe(false);
  const execute = vi.fn()
    .mockResolvedValueOnce("first").mockResolvedValueOnce("second").mockResolvedValueOnce("third");
  vi.stubGlobal("grecaptcha", { enterprise: { ready: (fn: () => void) => fn(), execute } });
  const attempt = addRecaptcha(login, "public-test", "LOGIN");
  script()!.dispatchEvent(new Event("load"));
  expect(await attempt).toBe(true);
  expect(await addRecaptcha(contact, "public-test", "CONTACT")).toBe(true);
  expect(await addRecaptcha(activate, "public-test", "ACTIVATE")).toBe(true);
  expect(execute.mock.calls).toEqual([
    ["public-test", { action: "LOGIN" }],
    ["public-test", { action: "CONTACT" }],
    ["public-test", { action: "ACTIVATE" }],
  ]);
  expect(login.get("recaptcha")).toBe("first");
  expect(contact.get("recaptcha")).toBe("second");
  expect(activate.get("recaptcha")).toBe("third");
  // Without a site key (local development) no token is required.
  expect(await addRecaptcha(new FormData(), undefined, "ACTIVATE")).toBe(true);
});
