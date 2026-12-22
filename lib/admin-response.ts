import { NextResponse } from "next/server";

export function adminResponse(status: number, error?: string) {
  return NextResponse.json(error ? { error } : { ok: true }, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });
}

export function checkForm(request: Request, maxBytes: number) {
  const size = Number(request.headers.get("content-length"));
  if (!Number.isSafeInteger(size) || size <= 0 || size > maxBytes) {
    return adminResponse(413, "Comprueba el tamaño del envío.");
  }
  if (!request.headers.get("content-type")?.startsWith("multipart/form-data;")) {
    return adminResponse(415, "Formato de formulario no válido.");
  }
  return null;
}
