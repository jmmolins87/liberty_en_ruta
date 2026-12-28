// Only our own photos go through the Next image optimizer: Supabase uploads and
// the local /api/photos route. Instagram/Google CDN URLs and blob:/data:
// previews of not-yet-uploaded files are served as-is, as before.
export function isOptimizablePhotoUrl(url: string): boolean {
  if (url.startsWith("/api/photos/")) return true;
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "https:") return false;
    if (/^[a-z\d-]+(?:\.public\.blob)?\.vercel-storage\.com$/.test(parsed.hostname)) return true;
    return /^[a-z\d-]+\.supabase\.co$/.test(parsed.hostname) &&
      parsed.pathname.startsWith("/storage/v1/object/public/");
  } catch {
    return false;
  }
}
