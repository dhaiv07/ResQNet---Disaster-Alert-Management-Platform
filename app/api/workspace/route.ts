import { workspaceStore } from "@/lib/workspace-store";
import { mayWrite, validOutcome, summarizeHistory } from "@/lib/review-policy";
import type { Actor } from "@/lib/workspace";
import { WorkspaceAccessError } from "@/lib/workspace";
import { initial, MAX_ALERTS, type Bulletin, type Mode, type State } from "@/lib/response";
import { requiresEvidenceReview, validReviewNote } from "@/lib/incident-verification";
import { applyAction } from "@/lib/actions";
import { resetDemoState, simulateDistrictScenario } from "@/lib/demo-scenario";
import { recordedEarthquakes } from "@/lib/seismic";
import { officialWarnings } from "@/lib/weather";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 60;

const json = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
function visibleState(state: State, actor: Actor) {
  return {...state, incidents: state.incidents.map(i => {
    const {reporterId, review, ...publicIncident} = i;
    void reporterId;
    const {reviewerId, note, ...publicReview} = review || {reviewerId:undefined,note:undefined};
    void reviewerId;
    return {...publicIncident, ...(review ? {review:{...publicReview, ...(actor.role==="coordinator" ? {note} : {})}} : {}), ...(actor.role==="coordinator" ? {reportHistory:summarizeHistory(state.incidents,i)} : {})};
  })};
}
const reply = (revision: number, state: State, actor: Actor) =>
  json({ revision, state:visibleState(state,actor), storage: workspaceStore.kind, role:actor.role });

function modeOf(req: Request): Mode {
  return new URL(req.url).searchParams.get("mode") === "live" ? "live" : "demo";
}
async function read(mode: Mode) {
  const { revision, state } = await workspaceStore.read(mode);
  // Older exercise workspaces were created before the seismic sample existed.
  if (mode === "demo" && !state.earthquakes) {
    const sample = initial("demo", state.incidents.find((i) => i.id === "INC-208")?.at || Date.now());
    state.earthquakes = sample.earthquakes;
    state.seismicStatus = sample.seismicStatus;
    state.incidents.push(sample.incidents.find((i) => i.id === "INC-EQ01")!);
    state.teams.push(sample.teams.find((t) => t.id === "T9")!);
  }
  return { revision, state };
}

export async function GET(req: Request) {
  try {
    const mode = modeOf(req);
    const actor = await workspaceStore.authorize(req, mode);
    const { revision, state } = await read(mode);
    return reply(revision, state, actor);
  } catch (error) {
    if (error instanceof WorkspaceAccessError) return json({ error: error.message }, error.status);
    console.error("[resqnet] workspace read failed", error);
    return json({ error: "The shared workspace is temporarily unavailable." }, 503);
  }
}

/** Pull NDMA SACHET bulletins and the USGS catalogue into the live workspace. */
async function refreshFeeds(state: State, now: number) {
  const [weather, seismic] = await Promise.allSettled([officialWarnings(now), recordedEarthquakes(now)]);
  const alerts: Bulletin[] = [];
  if (weather.status === "fulfilled") {
    const known = new Set(state.warnings.map((w) => w.id));
    const fresh = weather.value.filter((w) => !known.has(w.id) && w.level !== "Moderate");
    if (fresh.length > 3)
      alerts.push({
        id: "weather-batch-" + now,
        title: fresh.length + " new weather warnings",
        body: "NDMA SACHET issued warnings for " + [...new Set(fresh.map((w) => w.district))].join(", ") + ".",
        district: "All districts",
        level: fresh.some((w) => w.level === "Critical") ? "Critical" : "High",
        at: now,
        kind: "weather",
      });
    else
      for (const w of fresh)
        alerts.push({
          id: "weather-" + w.id,
          title: "Weather warning · " + w.district,
          body: w.title + " · " + w.source,
          district: w.district === "Regional bulletin" ? "All districts" : w.district,
          level: w.level,
          at: now,
          kind: "weather",
        });
    state.warnings = weather.value;
    state.weatherStatus = "Connected to NDMA SACHET";
  } else state.weatherStatus = "Feed unavailable. Last received bulletins are retained until expiry.";

  if (seismic.status === "fulfilled") {
    const known = new Set((state.earthquakes || []).map((e) => e.id));
    // The very first catalogue check only establishes a baseline.
    if (state.earthquakes)
      for (const event of seismic.value)
        if (!known.has(event.id) && event.at >= state.weatherAt)
          alerts.push({
            id: "seismic-" + event.id,
            title: "Earthquake recorded in " + event.district,
            body:
              "USGS recorded magnitude " +
              (event.mag ?? "unspecified") +
              " at " +
              new Date(event.at).toISOString() +
              ". Check local impact reports.",
            district: event.district,
            at: now,
            level: (event.mag ?? 0) >= 5 ? "Critical" : (event.mag ?? 0) >= 4 ? "High" : "Moderate",
            kind: "seismic",
          });
    state.earthquakes = seismic.value;
    state.seismicStatus = "Connected to the USGS earthquake catalogue.";
  } else
    state.seismicStatus =
      "USGS feed unavailable. Showing previously received observations within the last seven days.";
  state.alerts.unshift(...alerts);
  state.alerts.length = Math.min(state.alerts.length, MAX_ALERTS);
  state.weatherAt = now;
}

export async function POST(req: Request) {
  if (!req.headers.get("content-type")?.includes("application/json"))
    return json({ error: "Expected a JSON action." }, 415);
  const origin = req.headers.get("origin");
  if (origin && origin !== new URL(req.url).origin)
    return json({ error: "Use the workspace to submit this action." }, 403);
  const mode = modeOf(req);
  try {
    const actor = await workspaceStore.authorize(req, mode);
    const raw = await req.text();
    if (raw.length > 16384) return json({ error: "Action is too large." }, 413);
    let input: unknown;
    try {
      input = JSON.parse(raw);
    } catch {
      return json({ error: "Invalid action." }, 400);
    }
    if (!input || typeof input !== "object" || Array.isArray(input)) return json({ error: "Invalid action." }, 400);
    const action = input as Record<string, unknown>;
    if (!mayWrite(mode,action.type,actor.role)) return json({error:"Only authorized coordinators can change live operations."},403);
    const { revision, state } = await read(mode);
    if (action.revision !== revision)
      return json({ error: "The workspace changed. Review the latest data and try again." }, 409);
    const now = Date.now();
    let nextState = state;
    let result: unknown;
    if (action.type === "weather") {
      if (mode !== "live") return json({ error: "Official feeds are available in the live workspace." }, 400);
      if (now - nextState.weatherAt < 300000) return reply(revision, nextState, actor);
      await refreshFeeds(nextState, now);
    } else if (action.type === "reset-demo") {
      if (mode !== "demo") return json({ error: "Only the exercise workspace can be reset." }, 400);
      nextState = resetDemoState(now, Boolean(action.clean));
    } else if (action.type === "simulate-district") {
      if (mode !== "demo") return json({ error: "Simulations are only available in the exercise workspace." }, 400);
      try {
        result = simulateDistrictScenario(nextState, action.district, now);
      } catch (e) {
        return json({ error: e instanceof Error ? e.message : "Choose a valid district." }, 400);
      }
    } else if (action.type === "review-incident") {
      const incident = nextState.incidents.find(i=>i.id===action.incident);
      if (!incident || !validOutcome(action.outcome) || !validReviewNote(action.reviewNote))
        return json({error:"Choose a valid review outcome and explain the evidence."},400);
      if (mode==="live" && incident.reporterId===actor.id)
        return json({error:"A different coordinator must review your own report."},403);
      incident.review={outcome:action.outcome, note:action.reviewNote.trim(), at:now, reviewerId:actor.id};
    } else {
      if (action.type === "assign") {
        const incident = nextState.incidents.find(i => i.id === action.incident);
        if (incident && requiresEvidenceReview(incident, mode) && !validReviewNote(action.reviewNote))
          return json({ error: "Review the citizen report evidence and provide a review note before assignment." }, 400);
      }
      try {
        result = applyAction(nextState, action, now);
        if (action.type==="report" && workspaceStore.kind==="supabase") nextState.incidents[0].reporterId=actor.id;
      } catch (e) {
        return json({ error: e instanceof Error ? e.message : "Check the submitted details." }, 400);
      }
    }
    if (!(await workspaceStore.save(mode, revision, nextState)))
      return json({ error: "Another operator updated this workspace. Review and retry." }, 409);
    if (action.type !== "weather") await workspaceStore.log(mode, actor, action).catch(() => undefined);
    return json({ revision: revision + 1, state: visibleState(nextState,actor), storage: workspaceStore.kind, role:actor.role, result });
  } catch (error) {
    if (error instanceof WorkspaceAccessError) return json({ error: error.message }, error.status);
    console.error("[resqnet] workspace write failed", error);
    return json({ error: "Could not save this change. Refresh the workspace and retry." }, 503);
  }
}
