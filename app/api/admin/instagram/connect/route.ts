import { NextResponse, type NextRequest } from "next/server";
import { isMember, sessionCookie } from "@/lib/admin-auth";
import {
  createInstagramState,
  exchangeInstagramCode,
  instagramAuthorizationUrl,
  instagramConnectConfigured,
  validInstagramState,
} from "@/lib/instagram-connection";

const stateCookie = "__Host-liberty-instagram-state";

function redirect(request: NextRequest, result: "connected" | "error") {
  const url = new URL("/admin", process.env.ADMIN_SITE_URL?.trim() || request.url);
  url.searchParams.set("instagram", result);
  const response = NextResponse.redirect(url);
  response.cookies.set(stateCookie, "", {
    httpOnly: true,
    secure: true,
    sameSite: "lax",
    path: "/api/admin/instagram",
    maxAge: 0,
  });
  response.headers.set("Cache-Control", "private, no-store");
  return response;
}

export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get("code");
  const state = request.nextUrl.searchParams.get("state");

  // Callback from Instagram. The member session cookie is SameSite=Strict and
  // is intentionally not sent on this cross-site return, so the signed,
  // single-purpose state cookie created for an authenticated member is the
  // proof that this callback belongs to that member's recent request.
  if (code || state || request.nextUrl.searchParams.has("error")) {
    if (!code || !validInstagramState(state, request.cookies.get(stateCookie)?.value)) {
      return redirect(request, "error");
    }
    try {
      await exchangeInstagramCode(code, request);
      return redirect(request, "connected");
    } catch {
      return redirect(request, "error");
    }
  }

  if (!await isMember(request.cookies.get(sessionCookie.name)?.value)) {
    return NextResponse.redirect(new URL("/admin", request.url));
  }
  if (!await instagramConnectConfigured()) return redirect(request, "error");

  const nextState = createInstagramState();
  const response = NextResponse.redirect(await instagramAuthorizationUrl(request, nextState));
  response.cookies.set(stateCookie, nextState, {
    httpOnly: true,
    secure: true,
    sameSite: "lax",
    path: "/api/admin/instagram",
    maxAge: 10 * 60,
  });
  response.headers.set("Cache-Control", "private, no-store");
  return response;
}
