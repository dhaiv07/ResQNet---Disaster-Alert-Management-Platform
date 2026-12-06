import { districtAt } from "./geography";
import type { Quake } from "./response";

export async function recordedEarthquakes(now: number): Promise<Quake[]> {
  const endpoint = new URL("https://earthquake.usgs.gov/fdsnws/event/1/query");
  const since = now - 7 * 86400000;
  endpoint.search = new URLSearchParams({
    format: "geojson",
    eventtype: "earthquake",
    starttime: new Date(since).toISOString(),
    endtime: new Date(now).toISOString(),
    minlatitude: "32",
    maxlatitude: "35.5",
    minlongitude: "73",
    maxlongitude: "77.5",
    orderby: "time",
    limit: "200",
  }).toString();
  const res = await fetch(endpoint, { signal: AbortSignal.timeout(10000) });
  if (!res.ok) throw Error("USGS catalogue unavailable");
  const data = (await res.json()) as {
    type: string;
    features: {
      id: string;
      geometry: { coordinates: number[] };
      properties: {
        time: number;
        mag: number | null;
        url: string;
        type: string;
      };
    }[];
  };
  if (data.type !== "FeatureCollection" || !Array.isArray(data.features))
    throw Error("Invalid catalogue");
  return data.features.flatMap((f) => {
    const [lon, lat, depth] = f.geometry.coordinates,
      district = districtAt(lat, lon),
      p = f.properties;
    if (
      !district ||
      p.type !== "earthquake" ||
      !Number.isFinite(p.time) ||
      p.time < since ||
      p.time > now ||
      !Number.isFinite(depth)
    )
      return [];
    return [
      {
        id: f.id,
        district,
        lat,
        lon,
        depth,
        mag: p.mag,
        at: p.time,
        url: p.url?.startsWith("https://earthquake.usgs.gov/")
          ? p.url
          : "https://earthquake.usgs.gov/earthquakes/map/",
      },
    ];
  });
}
