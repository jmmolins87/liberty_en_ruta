import { sameOrigin, sessionCookie } from "@/lib/admin-auth";
import { adminResponse } from "@/lib/admin-response";

export async function POST(request: Request) {
  if (!sameOrigin(request)) return adminResponse(403, "Origen no permitido.");
  const response = adminResponse(200);
  response.cookies.set({ ...sessionCookie, value: "", maxAge: 0 });
  return response;
}
