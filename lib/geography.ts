import dataset from "../public/map/districts.json";

/** geoBoundaries ADM2 polygons for the 20 districts of Jammu and Kashmir. */
export const districtBoundaries = dataset;
type Ring = number[][];
function contains(ring: Ring, lat: number, lon: number) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [x, y] = ring[i],
      [a, b] = ring[j];
    if (y > lat !== b > lat && lon < ((a - x) * (lat - y)) / (b - y) + x)
      inside = !inside;
  }
  return inside;
}
export function districtAt(lat: number, lon: number): string | null {
  for (const feature of dataset.features) {
    const geometry = feature.geometry;
    const polygons = (
      geometry.type === "Polygon"
        ? [geometry.coordinates]
        : geometry.coordinates
    ) as Ring[][];
    if (
      polygons.some(
        (p) =>
          contains(p[0], lat, lon) &&
          !p.slice(1).some((r) => contains(r, lat, lon)),
      )
    )
      return feature.properties.name;
  }
  return null;
}
