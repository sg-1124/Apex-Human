/** Places for the landing page location picker: region → country → cities. */
export const PLACES: Record<string, Record<string, string[]>> = {
  Asia: {
    Philippines: ["Manila", "Cebu", "Davao"],
    Singapore: ["Singapore"],
    Japan: ["Tokyo", "Osaka"],
    India: ["Mumbai", "Bangalore"],
  },
  Europe: {
    "United Kingdom": ["London", "Manchester"],
    Germany: ["Berlin", "Munich"],
    France: ["Paris", "Lyon"],
    Spain: ["Madrid", "Barcelona"],
  },
  "North America": {
    "United States": ["New York", "San Francisco", "Austin"],
    Canada: ["Toronto", "Vancouver"],
    Mexico: ["Mexico City"],
  },
  Oceania: {
    Australia: ["Sydney", "Melbourne"],
    "New Zealand": ["Auckland"],
  },
};

/** A picked place: [] = Global, [region], [region, country] or [region, country, city]. */
export type PlacePath = string[];

export function placeLabel(path: PlacePath): string {
  return path.length === 0 ? "Global" : path.join(" › ");
}

/** The choices shown at one step of the picker. */
export function placeOptions(view: PlacePath): string[] {
  if (view.length === 0) return Object.keys(PLACES);
  if (view.length === 1) return Object.keys(PLACES[view[0]] ?? {});
  if (view.length === 2) return PLACES[view[0]]?.[view[1]] ?? [];
  return [];
}
