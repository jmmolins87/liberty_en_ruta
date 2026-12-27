import { type NextRequest, NextResponse } from "next/server";
import { sessionRole, sameOrigin, sessionCookie } from "@/lib/admin-auth";
import { adminResponse, checkForm } from "@/lib/admin-response";
import { nearbyPlace, placesByCity, placesByCountry, placesNear, placesWithSites } from "@/lib/photo-location";

export async function POST(request: NextRequest) {
  if (!sameOrigin(request)) return adminResponse(403, "Origen no permitido.");
  if (!await sessionRole(request.cookies.get(sessionCookie.name)?.value)) {
    return adminResponse(401, "Vuelve a iniciar sesión.");
  }
  const problem = checkForm(request, 2048);
  if (problem) return problem;
  const form = await request.formData().catch(() => null);
  const offset = Number(form?.get("offset") ?? 0);
  if (!Number.isSafeInteger(offset) || offset < 0) return adminResponse(400, "Página no válida.");
  const headers = { "Cache-Control": "private, no-store" };
  const query = form?.get("query");
  if (query != null) {
    if (typeof query !== "string" || query.trim().length < 2 || query.length > 120) return adminResponse(400, "Nombre no válido.");
    const context = {
      country: typeof form?.get("country") === "string" ? String(form.get("country")).slice(0, 120) : undefined,
      city: typeof form?.get("city") === "string" ? String(form.get("city")).slice(0, 120) : undefined,
    };
    const field = form?.get("field");
    const result = field === "country" ? placesByCountry(query, offset)
      : field === "city" ? placesByCity(query, offset, context.country)
      : await placesWithSites(query, offset, field === "region", context);
    return NextResponse.json(result, { headers });
  }
  const value = (name: string) => String(form?.get(name) ?? "").trim().replace(",", ".");
  const latitude = value("latitude");
  const longitude = value("longitude");
  const decimal = /^[+-]?\d+(?:\.\d+)?$/;
  if (typeof latitude !== "string" || !decimal.test(latitude) || Math.abs(Number(latitude)) > 90 ||
      typeof longitude !== "string" || !decimal.test(longitude) || Math.abs(Number(longitude)) > 180) {
    return adminResponse(400, "Coordenadas no válidas.");
  }
  const lookup = form?.get("options") === "true" ? placesNear : nearbyPlace;
  return NextResponse.json(lookup(Number(latitude), Number(longitude), offset), { headers });
}
