import type { Incident, State } from "./response";

export type Evidence = { source: string; status: "Supporting context" | "No match" | "Unavailable" | "Provided" | "Not provided" | "Review needed"; detail: string };
const hazardTerms: Partial<Record<Incident["kind"], RegExp>> = {
  Flood: /\b(flood\w*|heavy rain\w*|intense rain\w*|cloudburst\w*)\b/i,
  Landslide: /\b(landslide\w*|heavy rain\w*|intense rain\w*|cloudburst\w*)\b/i,
  Snow: /\b(snow\w*|avalanche\w*|blizzard\w*)\b/i,
};
const normalize = (v: string) => v.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
export function incidentEvidence(i: Incident, s: State, now: number, exercise = false): Evidence[] {
  const fresh = s.weatherAt > 0 && now >= s.weatherAt && now - s.weatherAt <= 900000;
  const rows: Evidence[] = [];
  const add = (source: string, status: Evidence["status"], detail: string) => rows.push({ source, status, detail });
  const terms = hazardTerms[i.kind];
  if (terms) {
    const usable = exercise || (fresh && s.weatherStatus.startsWith("Connected"));
    const matches = usable ? s.warnings.filter(w => w.district === i.district && w.issued <= now && w.expires > now && terms.test(w.title)) : [];
    add("NDMA / warning context", !usable ? "Unavailable" : matches.length ? "Supporting context" : "No match",
      !usable ? "Official warning feed is stale or unavailable. Refresh the feed." : matches.length ? matches.length + " active relevant district bulletin(s). A warning is not proof of an event." : "No matching active district bulletin. This does not disprove the report.");
  }
  if (i.kind === "Earthquake") {
    const usable = exercise || (fresh && !!s.seismicStatus?.startsWith("Connected"));
    const matches = usable ? (s.earthquakes || []).filter(q => q.district === i.district && q.at <= now && Math.abs(q.at-i.at) <= 6*3600000) : [];
    add("USGS catalogue", !usable ? "Unavailable" : matches.length ? "Supporting context" : "No match",
      !usable ? "Seismic feed is stale or unavailable." : matches.length ? matches.length + " recorded district event(s) within six hours of submission. Local impacts remain unverified." : "No matching catalogue event. Local impact remains unknown.");
  }
  add("Location", Number.isFinite(i.lat) && Number.isFinite(i.lon) ? "Provided" : "Not provided",
    Number.isFinite(i.lat) && Number.isFinite(i.lon) ? "Coordinates attached to report; not independent proof of presence or hazard." : "District only; no coordinates attached.");
  const similar = s.incidents.filter(other => other.id !== i.id && other.district === i.district && other.kind === i.kind && Math.abs(other.at-i.at) <= 24*3600000);
  const exact = similar.filter(other => normalize(other.title) === normalize(i.title) && normalize(other.details) === normalize(i.details));
  add("Related reports", exact.length ? "Review needed" : similar.length ? "Supporting context" : "No match",
    exact.length ? exact.length + " near-time report(s) repeat the normalized title and details. Possible duplicate; review rather than reject." : similar.length ? similar.length + " other same-district, same-hazard report(s) within 24 hours. Independence is unknown." : "No related report in the workspace. A first report can be genuine.");
  return rows;
}
export function requiresEvidenceReview(i: Incident, mode: string): boolean {
  return mode === "live" && i.source === "Citizen report";
}
export function validReviewNote(value: unknown): value is string {
  return typeof value === "string" && value.trim().length >= 12 && value.trim().length <= 600;
}
