export type RecaptchaAction = "LOGIN" | "CONTACT" | "ACTIVATE";

export type RecaptchaResult =
  | { ok: true }
  | { ok: false; reason: "missing" | "unconfigured" | "rejected" | "low-score" | "unavailable" };

export function recaptchaFailureMessage(reason: Exclude<RecaptchaResult, { ok: true }>["reason"]) {
  switch (reason) {
    case "missing":
      return "No se pudo cargar la verificación de seguridad. Comprueba tu conexión, desactiva bloqueadores para esta web e inténtalo de nuevo.";
    case "low-score":
    case "rejected":
      return "La verificación de seguridad no ha pasado. Espera unos segundos e inténtalo de nuevo.";
    case "unconfigured":
    case "unavailable":
      return "La verificación de seguridad no está disponible ahora mismo. Inténtalo de nuevo en unos minutos.";
  }
}

export async function verifyRecaptchaDetailed(form: FormData, action: RecaptchaAction): Promise<RecaptchaResult> {
  const siteKey = process.env.RECAPTCHA_SITE_KEY?.trim();
  const project = process.env.RECAPTCHA_PROJECT_ID?.trim();
  const apiKey = process.env.RECAPTCHA_API_KEY?.trim();
  const site = URL.parse(process.env.ADMIN_SITE_URL ?? "https://www.libertyenruta.com");
  const local = !process.env.VERCEL && !process.env.VERCEL_ENV &&
    (process.env.NODE_ENV !== "production" || ["localhost", "127.0.0.1", "[::1]"].includes(site?.hostname ?? ""));
  if (local && !siteKey && !project && !apiKey) return { ok: true };
  if (!site || !siteKey || !apiKey || !project || !/^[a-z0-9-]+$/.test(project)) {
    return { ok: false, reason: "unconfigured" };
  }
  const token = form.get("recaptcha");
  if (typeof token !== "string" || !token.trim()) return { ok: false, reason: "missing" };
  if (token.length > 8192) return { ok: false, reason: "rejected" };

  try {
    const response = await fetch(`https://recaptchaenterprise.googleapis.com/v1/projects/${project}/assessments`, {
      method: "POST",
      redirect: "error",
      cache: "no-store",
      signal: AbortSignal.timeout(8000),
      headers: { "Content-Type": "application/json", "X-Goog-Api-Key": apiKey },
      body: JSON.stringify({ event: { siteKey, token, expectedAction: action } }),
    });
    if (!response.ok) return { ok: false, reason: "unavailable" };
    const { tokenProperties, riskAnalysis } = await response.json();
    const score = riskAnalysis?.score;
    if (tokenProperties?.valid !== true || tokenProperties.action !== action ||
        tokenProperties.hostname !== site.hostname) {
      return { ok: false, reason: "rejected" };
    }
    if (typeof score !== "number" || score > 1) return { ok: false, reason: "rejected" };
    if (score < 0.5) return { ok: false, reason: "low-score" };
    return { ok: true };
  } catch {
    return { ok: false, reason: "unavailable" };
  }
}

export async function verifyRecaptcha(form: FormData, action: RecaptchaAction) {
  return (await verifyRecaptchaDetailed(form, action)).ok;
}
