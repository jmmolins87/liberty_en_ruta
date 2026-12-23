export type Destination = { latitude: number; longitude: number; name: string };

export const maxDestinationName = 120;

// Plain decimal notation only: Number() would also accept "", hex, Infinity
// and surrounding junk that must never reach Google Maps as a destination.
const coordinatePattern = /^[+-]?\d+(?:\.\d+)?$/;

function coordinate(value: string | string[] | undefined, range: number) {
  if (typeof value !== "string") return null;
  const text = value.trim();
  if (!coordinatePattern.test(text)) return null;
  const parsed = Number(text);
  return Number.isFinite(parsed) && Math.abs(parsed) <= range ? parsed : null;
}

// Validates the /como-llegar query. Anything missing, repeated, out of range
// or with an empty/overlong name is not a destination we will route to.
export function parseDestination(params: {
  lat?: string | string[];
  lng?: string | string[];
  nombre?: string | string[];
}): Destination | null {
  const latitude = coordinate(params.lat, 90);
  const longitude = coordinate(params.lng, 180);
  const name = typeof params.nombre === "string" ? params.nombre.trim() : "";
  if (latitude === null || longitude === null || !name || name.length > maxDestinationName) {
    return null;
  }
  return { latitude, longitude, name };
}

export function comoLlegarUrl(
  destination: { latitude: number; longitude: number },
  name: string,
) {
  const params = new URLSearchParams({
    lat: String(destination.latitude),
    lng: String(destination.longitude),
    nombre: name.slice(0, maxDestinationName),
  });
  return "/como-llegar?" + params;
}

export function directionsUrl(
  destination: { latitude: number; longitude: number },
  origin?: { latitude: number; longitude: number },
) {
  const params = new URLSearchParams({
    api: "1",
    destination: destination.latitude + "," + destination.longitude,
  });
  if (origin) params.set("origin", origin.latitude + "," + origin.longitude);
  return "https://www.google.com/maps/dir/?" + params;
}
