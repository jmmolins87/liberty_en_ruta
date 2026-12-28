// Only our own photos go through the Next image optimizer: Blob uploads and
// the local /api/photos route. Instagram/Google CDN URLs and blob:/data:
// previews of not-yet-uploaded files are served as-is, as before.
export function isOptimizablePhotoUrl(url: string): boolean {
  if (url.startsWith("/api/photos/")) return true;
  try {
    const parsed = new URL(url);
    return parsed.protocol === "https:" &&
      /^[a-z\d-]+(?:\.public\.blob)?\.vercel-storage\.com$/.test(parsed.hostname);
  } catch {
    return false;
  }
}
