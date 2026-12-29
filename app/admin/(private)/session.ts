import { io } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { sessionCookie, sessionRole } from "@/lib/admin-auth";

export async function requirePanelRole() {
  await io();
  const role = await sessionRole((await cookies()).get(sessionCookie.name)?.value);
  if (!role) redirect("/admin");
  return role;
}

export async function requireMember() {
  const role = await requirePanelRole();
  if (role !== "member" && role !== "admin") redirect("/admin");
}
