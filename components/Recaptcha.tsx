"use client";

import type { RecaptchaAction } from "@/lib/recaptcha";

type Enterprise = {
  ready: (callback: () => void) => void;
  execute: (key: string, options: { action: RecaptchaAction }) => Promise<string>;
};

let loading: Promise<Enterprise> | undefined;

function load(key: string) {
  if (!loading) {
    loading = new Promise<Enterprise>((resolve, reject) => {
      const script = document.createElement("script");
      const fail = () => {
        clearTimeout(timer);
        loading = undefined;
        script.remove();
        reject(new Error("reCAPTCHA no disponible"));
      };
      const timer = setTimeout(fail, 10000);
      script.src = "https://www.recaptcha.net/recaptcha/enterprise.js?hl=es&render=" + encodeURIComponent(key);
      script.async = true;
      script.onerror = fail;
      script.onload = () => {
        const api = (window as Window & { grecaptcha?: { enterprise?: Enterprise } }).grecaptcha?.enterprise;
        if (!api) return fail();
        api.ready(() => { clearTimeout(timer); resolve(api); });
      };
      document.head.append(script);
    });
  }
  return loading;
}

export async function addRecaptcha(form: FormData, key: string | undefined, action: RecaptchaAction) {
  if (!key) return true;
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const api = await load(key);
    const token = await Promise.race([
      api.execute(key, { action }),
      new Promise<never>((_, reject) => { timer = setTimeout(reject, 10000); }),
    ]);
    if (!token) return false;
    form.set("recaptcha", token);
    return true;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

export function RecaptchaNotice() {
  return (
    <p className="text-body-md text-on-surface-variant">
      Al enviar, Google reCAPTCHA comprueba que la solicitud no sea automática.{" "}
      <a tabIndex={0} className="text-primary underline" href="/privacidad#recaptcha">Cómo funciona</a>
    </p>
  );
}
