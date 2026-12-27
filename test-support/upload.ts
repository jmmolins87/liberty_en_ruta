import { memberEmail } from "@/lib/admin-auth";
import { contactEmail } from "@/lib/features";
import { randomUUID } from "node:crypto";
import { NextRequest } from "next/server";
import { expect, vi } from "vitest";
import { POST } from "@/app/api/admin/upload-approval/route";
import { uploadFingerprint, type UploadAction } from "@/lib/upload-fingerprint";

const origin = "https://viaje.test";

export function mailbox() {
  vi.stubEnv("ADMIN_SITE_URL", origin);
  vi.stubEnv("ADMIN_RECOVERY_EMAIL", memberEmail);
  vi.stubEnv("ADMIN_MAIL_FROM", "sender@example.test");
  vi.stubEnv("RESEND_API_KEY", randomUUID());
  let code = "";
  const previous = globalThis.fetch;
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
    if (url !== "https://api.resend.com/emails") return previous(url, init);
    const mail = JSON.parse(String(init?.body));
    expect(mail.to).toEqual([contactEmail]);
    code = /^Código para aprobar la subida: (\d{6})\b/.exec(mail.text)?.[1] ?? "";
    return Response.json({ id: "local" });
  });
  return () => code;
}

export async function exchange(cookie: string, fields: Record<string, string>, source = origin) {
  const body = new FormData();
  for (const [key, value] of Object.entries(fields)) body.set(key, value);
  const request = new NextRequest(origin + "/api/admin/upload-approval", {
    method: "POST", headers: { origin: source, cookie }, body,
  });
  request.headers.set("content-length", String((await request.clone().arrayBuffer()).byteLength));
  return POST(request);
}

export async function challenge(cookie: string, body: FormData, operation: UploadAction = "create") {
  const response = await exchange(cookie, {
    action: "send", operation, email: "attacker@example.test",
    count: String(body.getAll(operation === "import" ? "selection" : "photos").length), fingerprint: await uploadFingerprint(operation, body),
  });
  expect(response.status).toBe(200);
  expect(response.headers.get("cache-control")).toContain("no-store");
  const result = await response.json();
  expect(result).toEqual({ id: expect.any(String) });
  return result.id as string;
}

export async function approve(request: NextRequest, body: FormData, operation: UploadAction = "create") {
  const cookie = request.headers.get("cookie")!;
  const read = mailbox();
  const id = await challenge(cookie, body, operation);
  const response = await exchange(cookie, { action: "verify", id, code: read() });
  expect(response.status).toBe(200);
  request.headers.set("x-upload-approval", (await response.json()).grant);
  return request;
}
