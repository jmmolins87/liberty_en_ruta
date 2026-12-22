import { io } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { isMember, sessionCookie } from "@/lib/admin-auth";

export async function requireMember() {
  await io();
  if (!await isMember((await cookies()).get(sessionCookie.name)?.value)) redirect("/admin");
}
