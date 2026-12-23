export type RecaptchaAction = "LOGIN" | "CONTACT";

export async function verifyRecaptcha(form: FormData, action: RecaptchaAction) {
  const siteKey = process.env.RECAPTCHA_SITE_KEY?.trim();
  const project = process.env.RECAPTCHA_PROJECT_ID?.trim();
  const apiKey = process.env.RECAPTCHA_API_KEY?.trim();
  const site = URL.parse(process.env.ADMIN_SITE_URL ?? "https://www.libertyenruta.com");
  const local = !process.env.VERCEL && !process.env.VERCEL_ENV &&
    (process.env.NODE_ENV !== "production" || ["localhost", "127.0.0.1", "[::1]"].includes(site?.hostname ?? ""));
  if (local && !siteKey && !project && !apiKey) return true;
  const token = form.get("recaptcha");
  if (!site || !siteKey || !apiKey || !project || !/^[a-z0-9-]+$/.test(project) ||
      typeof token !== "string" || !token.trim() || token.length > 8192) return false;

  try {
    const response = await fetch(`https://recaptchaenterprise.googleapis.com/v1/projects/${project}/assessments`, {
      method: "POST",
      redirect: "error",
      cache: "no-store",
      signal: AbortSignal.timeout(8000),
      headers: { "Content-Type": "application/json", "X-Goog-Api-Key": apiKey },
      body: JSON.stringify({ event: { siteKey, token, expectedAction: action } }),
    });
    if (!response.ok) return false;
    const { tokenProperties, riskAnalysis } = await response.json();
    const score = riskAnalysis?.score;
    return tokenProperties?.valid === true && tokenProperties.action === action &&
      tokenProperties.hostname === site.hostname && typeof score === "number" && score >= 0.5 && score <= 1;
  } catch {
    return false;
  }
}
