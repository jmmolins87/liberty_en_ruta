import cities from "cities.json";
import { PhotonProvider } from "leaflet-geosearch/providers";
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

export type PlaceOption = {
  location: string; region: string; country: string;
  latitude: string; longitude: string; detail?: string;
};

export function countryName(code: string) {
  try {
    return new Intl.DisplayNames(["es"], { type: "region" }).of(code.toUpperCase()) ?? code;
  } catch {
    return code;
  }
}

let countryList: { code: string; name: string }[] | undefined;
function countries() {
  countryList ??= [...new Set(cities.map(city => city.country))]
    .map(code => ({ code, name: countryName(code) }))
    .sort((a, b) => a.name.localeCompare(b.name, "es"));
  return countryList;
}

function countryCode(value?: string) {
  if (!value?.trim()) return "";
  const wanted = normalize(value);
  return countries().find(country =>
    normalize(country.code) === wanted || normalize(country.name) === wanted)?.code ?? "";
}

export function placesByCountry(name: string, offset = 0) {
  const query = normalize(name);
  if (query.length < 2) return { options: [] as PlaceOption[], total: 0, exact: 0 };
  const matches = countries().filter(country =>
    normalize(country.name).includes(query) || normalize(country.code) === query);
  const options = matches.map(country => ({
    location: country.name, region: "", country: country.code, latitude: "", longitude: "",
  }));
  return {
    options: options.slice(offset, offset + 20), total: options.length,
    exact: matches.filter(country => normalize(country.name) === query).length,
  };
}

let names: string[] | undefined;
let regionLabels: string[] | undefined;
function searchPlacesAll(name: string, byRegion: boolean, country?: string) {
  const query = normalize(name);
  if (query.length < 2) return { options: [] as PlaceOption[], total: 0, exact: 0 };
  names ??= cities.map(city => normalize(city.name));
  regionLabels ??= cities.map(city => normalize(describe(city).region));
  const exact: City[] = [];
  const prefixes: City[] = [];
  const others: City[] = [];
  const regionMatches: City[] = [];
  const code = countryCode(country);
  cities.forEach((city, i) => {
    if (code && city.country !== code) return;
    const value = byRegion ? regionLabels![i] : names![i];
    const other = byRegion ? names![i] : regionLabels![i];
    if (value === query) exact.push(city);
    else if (value.startsWith(query)) prefixes.push(city);
    else if (value.includes(query)) others.push(city);
    else if (other.includes(query)) regionMatches.push(city);
  });
  const matches = [...exact, ...prefixes, ...others, ...regionMatches];
  return { options: matches.map(describe), total: matches.length, exact: byRegion ? 0 : exact.length };
}

function searchPlaces(name: string, offset: number, byRegion: boolean) {
  const all = searchPlacesAll(name, byRegion);
  return { ...all, options: all.options.slice(offset, offset + 20) };
}

export function placesByName(name: string, offset = 0) {
  return searchPlaces(name, offset, false);
}

export function placesByRegion(region: string, offset = 0) {
  return searchPlaces(region, offset, true);
}

// Ciudad o región: populated places and their province/region, optionally
// narrowed to the country already chosen in the first input.
export function placesByCity(name: string, offset = 0, country?: string) {
  const all = searchPlacesAll(name, false, country);
  return { ...all, options: all.options.slice(offset, offset + 20) };
}

// cities.json only knows populated places, so a site inside a city (La
// Alhambra in Granada) never appeared. Photon (OpenStreetMap data, built for
// autocomplete) supplies those points of interest; the local list stays as
// the fallback when it is unreachable, so search never breaks offline.
type PhotonFeature = {
  geometry?: { coordinates?: unknown };
  properties?: Record<string, unknown>;
};

const siteCache = new Map<string, { expires: number; options: PlaceOption[] }>();

function text(value: unknown) {
  return typeof value === "string" ? value.trim() : "";
}

function siteOption(feature: PhotonFeature, query: string, place = query): (PlaceOption & { score: number }) | null {
  const properties = feature.properties ?? {};
  const name = text(properties.name);
  const coordinates = feature.geometry?.coordinates;
  if (!name || !Array.isArray(coordinates) || coordinates.length < 2) return null;
  const [longitude, latitude] = coordinates.map(Number);
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude) ||
      Math.abs(latitude) > 90 || Math.abs(longitude) > 180) return null;
  // Populated places and streets duplicate the local list; keep sites.
  const key = text(properties.osm_key);
  const type = text(properties.type);
  if (text(properties.housenumber) && text(properties.street)) return null;
  if (["place", "boundary", "highway"].includes(key) ||
      ["city", "county", "state", "country", "street"].includes(type)) return null;
  const city = text(properties.city);
  const county = text(properties.county)
    .replace(/^(?:Provincia de |Província de |Province of )/i, "");
  // Photon often reports a comarca as county; the city is the useful
  // Ciudad/región there (Alhambra -> Granada, not Comarca de la Vega).
  const region = county && !/^comarca\b/i.test(county) ? county : city || text(properties.state);
  const country = text(properties.countrycode).toUpperCase();
  // Every word typed must be accounted for by the site or where it sits, so
  // "Alhambra Granada" finds La Alhambra and fuzzy noise stays out.
  const haystack = normalize([name, city, region, text(properties.state), text(properties.country)].join(" "));
  const tokens = normalize(query).split(/\s+/).filter(token => token.length > 2);
  if (!tokens.length || !tokens.every(token => haystack.includes(token))) return null;
  const bare = normalize(name).replace(/^(?:la|el|los|las) /, "");
  const wanted = normalize(place);
  let score = bare === wanted ? 0 : bare.startsWith(wanted) ? 1 : bare.includes(wanted) ? 2 : 3;
  if (country !== "ES") score += 4;
  if (!["tourism", "historic", "leisure", "natural"].includes(key)) score += 1;
  return {
    location: name, region, country,
    latitude: latitude.toFixed(5), longitude: longitude.toFixed(5),
    ...(city && normalize(city) !== normalize(name) && normalize(city) !== normalize(region)
      ? { detail: city } : {}),
    score,
  };
}

async function sitesByName(query: string, place: string): Promise<PlaceOption[]> {
  const base = process.env.PLACE_SEARCH_API_URL ?? "https://photon.komoot.io/api";
  if (!base || normalize(place).length < 3) return [];
  const cacheKey = base + "|" + normalize(query);
  const cached = siteCache.get(cacheKey);
  if (cached && cached.expires > Date.now()) return cached.options;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 3500);
  try {
    // leaflet-geosearch's Photon provider: OpenStreetMap data, built for
    // search-as-you-type, no API key. Bias towards Spain without excluding
    // trips abroad, so La Alhambra de Granada outranks Alhambra, California.
    const provider = new PhotonProvider({
      host: base.replace(/\/api\/?$/, ""),
      params: { lang: "default", limit: 15, lat: 40.2, lon: -3.6 },
    });
    const results = await provider.search({ query: query.trim(), signal: controller.signal });
    const options = results
      .map(result => siteOption(result.raw as PhotonFeature, query, place))
      .filter((option): option is PlaceOption & { score: number } => option !== null)
      .sort((a, b) => a.score - b.score)
      .map(option => { const { score, ...rest } = option; void score; return rest; });
    if (siteCache.size > 100) siteCache.clear();
    siteCache.set(cacheKey, { expires: Date.now() + 10 * 60_000, options });
    return options;
  } catch {
    return [];
  } finally {
    clearTimeout(timeout);
  }
}

export async function placesWithSites(
  name: string, offset = 0, byRegion = false,
  context: { country?: string; city?: string } = {},
) {
  const code = countryCode(context.country);
  const city = normalize(context.city ?? "");
  const inContext = (option: PlaceOption) =>
    (!code || option.country === code) &&
    (!city || [option.detail, option.region, option.location]
      .some(value => value && (normalize(value) === city || normalize(value).includes(city))));
  const localAll = searchPlacesAll(name, byRegion, context.country);
  const local = { ...localAll, options: localAll.options.filter(inContext) };
  local.total = local.options.length;
  const query = [name, context.city, code ? countryName(code) : context.country]
    .filter(Boolean).join(" ");
  const sites = (await sitesByName(query, name)).filter(inContext);
  if (!sites.length) {
    if (!local.options.length && (context.country || context.city)) {
      return placesWithSites(name, offset, byRegion);
    }
    return { ...local, total: local.options.length, options: local.options.slice(offset, offset + 20) };
  }
  const seen = new Set<string>();
  // Searching by place puts the site first; searching by region keeps the
  // province list first and the site right after its same-named towns.
  const merged = (byRegion ? [...local.options, ...sites] : [...sites, ...local.options])
    .filter(option => {
      const key = [normalize(option.location), normalize(option.region),
        Number(option.latitude).toFixed(3), Number(option.longitude).toFixed(3)].join("|");
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  if (!merged.length && (context.country || context.city)) {
    // A stale city must not hide the place being typed: retry unfiltered and
    // let choosing it correct país/ciudad.
    return placesWithSites(name, offset, byRegion);
  }
  // With a site in the list the person must choose; never auto-apply a town.
  return { options: merged.slice(offset, offset + 20), total: merged.length, exact: 0 };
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
