import { type NextRequest, NextResponse } from "next/server";
import { isMember, sameOrigin, sessionCookie } from "@/lib/admin-auth";
import { adminResponse, checkForm } from "@/lib/admin-response";
import { nearbyPlace } from "@/lib/photo-location";

export async function POST(request: NextRequest) {
  if (!sameOrigin(request)) return adminResponse(403, "Origen no permitido.");
  if (!await isMember(request.cookies.get(sessionCookie.name)?.value)) {
    return adminResponse(401, "Vuelve a iniciar sesión.");
  }
  const problem = checkForm(request, 2048);
  if (problem) return problem;
  const form = await request.formData().catch(() => null);
  const latitude = form?.get("latitude");
  const longitude = form?.get("longitude");
  const decimal = /^-?\d+(?:\.\d+)?$/;
  if (typeof latitude !== "string" || !decimal.test(latitude) || Math.abs(Number(latitude)) > 90 ||
      typeof longitude !== "string" || !decimal.test(longitude) || Math.abs(Number(longitude)) > 180) {
    return adminResponse(400, "Coordenadas no válidas.");
  }
  return NextResponse.json(nearbyPlace(Number(latitude), Number(longitude)), {
    headers: { "Cache-Control": "private, no-store" },
  });
}
