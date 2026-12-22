import cities from "cities.json";
import regions from "cities.json/admin1";
import provinces from "cities.json/admin2";

const regionNames = new Map(regions.map(({ code, name }) => [code, name]));
const provinceNames = new Map(provinces.map(({ code, name }) => [code, name]));
type City = typeof cities[number];

function describe(city: City) {
  const code = city.country + "." + city.admin1;
  const province = city.country === "ES" && provinceNames.get(code + "." + city.admin2);
  const region = province || regionNames.get(code) || "";
  return {
    location: city.name, country: city.country, latitude: city.lat, longitude: city.lng,
    region: region.replace(/^(?:Provincia de |Província de |Province of )/i, ""),
  };
}

function normalize(name: string) {
  return name.trim().normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
}

let names: string[] | undefined;
export function placesByName(name: string, offset = 0) {
  const query = normalize(name);
  if (query.length < 2) return { options: [], total: 0, exact: 0 };
  names ??= cities.map(city => normalize(city.name));
  const exact: City[] = [];
  const prefixes: City[] = [];
  const others: City[] = [];
  names.forEach((value, i) => {
    if (value === query) exact.push(cities[i]);
    else if (value.startsWith(query)) prefixes.push(cities[i]);
    else if (value.includes(query)) others.push(cities[i]);
  });
  const matches = [...exact, ...prefixes, ...others];
  return { options: matches.slice(offset, offset + 20).map(describe), total: matches.length, exact: exact.length };
}

export function placesNear(latitude: number, longitude: number, offset = 0) {
  const scale = Math.cos(latitude * Math.PI / 180);
  const limit = 15 / 111;
  const matches: { city: City; distance: number }[] = [];
  for (const city of cities) {
    const dy = Number(city.lat) - latitude;
    if (Math.abs(dy) > limit) continue;
    const dx = Math.abs(Number(city.lng) - longitude);
    const distance = dy ** 2 + (Math.min(dx, 360 - dx) * scale) ** 2;
    if (distance < limit ** 2) matches.push({ city, distance });
  }
  matches.sort((a, b) => a.distance - b.distance);
  return { options: matches.slice(offset, offset + 20).map(match => describe(match.city)), total: matches.length, exact: 0 };
}

export function nearbyPlace(latitude: number, longitude: number) {
  const match = placesNear(latitude, longitude).options[0];
  return match ? { location: match.location, region: match.region } : null;
}
