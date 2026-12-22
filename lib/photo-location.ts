import cities from "cities.json";
import regions from "cities.json/admin1";
import provinces from "cities.json/admin2";

const regionNames = new Map(regions.map(({ code, name }) => [code, name]));
const provinceNames = new Map(provinces.map(({ code, name }) => [code, name]));

// One lookup per album. Filter by latitude before computing distances.
export function nearbyPlace(latitude: number, longitude: number) {
  const scale = Math.cos(latitude * Math.PI / 180);
  const limit = 15 / 111;
  let best = limit ** 2;
  let match: typeof cities[number] | undefined;
  for (const city of cities) {
    const dy = Number(city.lat) - latitude;
    if (Math.abs(dy) > limit) continue;
    const dx = Math.abs(Number(city.lng) - longitude);
    const distance = dy ** 2 + (Math.min(dx, 360 - dx) * scale) ** 2;
    if (distance < best) {
      best = distance;
      match = city;
    }
  }
  if (!match) return null;
  const code = match.country + "." + match.admin1;
  const province = match.country === "ES" && provinceNames.get(code + "." + match.admin2);
  const region = province || regionNames.get(code) || "";
  return {
    location: match.name,
    region: region.replace(/^(?:Provincia de |Província de |Province of )/i, ""),
  };
}
