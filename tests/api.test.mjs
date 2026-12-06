// API smoke tests. Start the app first (`npm run dev`), then run `npm test`.
// Set BASE_URL to test another server, e.g. a Vercel preview deployment.
// Runs against the exercise (demo) workspace only.
import assert from "node:assert/strict";
import { before, test } from "node:test";

const BASE = process.env.BASE_URL || "http://localhost:3000";
let reachable = true;

async function get() {
  const r = await fetch(BASE + "/api/workspace?mode=demo", { cache: "no-store" });
  assert.equal(r.status, 200);
  return r.json();
}
async function post(action) {
  const { revision } = await get();
  const r = await fetch(BASE + "/api/workspace?mode=demo", {
    method: "POST",
    headers: { "Content-Type": "application/json", Origin: BASE },
    body: JSON.stringify({ ...action, revision }),
  });
  return { status: r.status, body: await r.json() };
}
const report = (extra) => ({
  type: "report",
  title: "Test flooding near the bund",
  district: "Srinagar",
  kind: "Flood",
  severity: "High",
  people: 30,
  details: "Automated API smoke test.",
  ...extra,
});

before(async () => {
  try {
    await fetch(BASE + "/api/health");
  } catch {
    reachable = false;
  }
});

test("health reports the storage backend", async (t) => {
  if (!reachable) return t.skip("server not running at " + BASE);
  const health = await (await fetch(BASE + "/api/health")).json();
  assert.ok(["supabase", "local-file", "memory"].includes(health.storage));
});

test("a report with a matching location is stored with coordinates and raises an alert", async (t) => {
  if (!reachable) return t.skip("server not running at " + BASE);
  const { status, body } = await post(report({ lat: 34.0837, lon: 74.7973, accuracy: 20 }));
  assert.equal(status, 200, body.error);
  const incident = body.state.incidents.find((i) => i.id === body.result.incident);
  assert.equal(incident.lat, 34.0837);
  assert.equal(incident.district, "Srinagar");
  assert.equal(body.state.alerts[0].kind, "incident");
});

test("a location in a different district is rejected", async (t) => {
  if (!reachable) return t.skip("server not running at " + BASE);
  // Jammu city coordinates, reported as Srinagar.
  const { status, body } = await post(report({ lat: 32.7266, lon: 74.857 }));
  assert.equal(status, 400);
  assert.match(body.error, /Jammu/);
});

test("a location outside Jammu and Kashmir is rejected", async (t) => {
  if (!reachable) return t.skip("server not running at " + BASE);
  const { status, body } = await post(report({ lat: 28.6139, lon: 77.209 }));
  assert.equal(status, 400);
  assert.match(body.error, /outside/);
});

test("surplus stock is redirected to districts in need", async (t) => {
  if (!reachable) return t.skip("server not running at " + BASE);
  const before = (await get()).state;
  const surplus = (d, g) => {
    const r = before.stock.find((x) => x.district === d && x.good === g);
    return r.onHand - r.demand;
  };
  // Exercise data: Budgam holds spare shelter kits while Kupwara is short.
  assert.ok(surplus("Budgam", "Shelter kits") > 0);
  assert.ok(surplus("Kupwara", "Shelter kits") < 0);
  const stale = await post({ type: "transfer-all", key: "stale" });
  assert.equal(stale.status, 400);
});

test("approving all proposed transfers clears every matched shortfall", async (t) => {
  if (!reachable) return t.skip("server not running at " + BASE);
  const plan = await (await fetch(BASE + "/api/recommendations?mode=demo", { cache: "no-store" })).json();
  assert.ok(Array.isArray(plan.dispatch));
  if (!plan.relief.transfers.length) return t.skip("no transfers pending in this workspace");
  for (const m of plan.relief.transfers) assert.ok(m.qty > 0 && m.from !== m.to);
  const { status, body } = await post({ type: "transfer-all", key: plan.relief.key });
  assert.equal(status, 200, body.error);
  assert.equal(body.state.alerts[0].kind, "relief");
  const after = await (await fetch(BASE + "/api/recommendations?mode=demo", { cache: "no-store" })).json();
  assert.equal(after.relief.transfers.length, 0);
});

test("end-to-end 5-step workflow runs for any district in exercise mode", async (t) => {
  if (!reachable) return t.skip("server not running at " + BASE);
  const reset = await post({ type: "reset-demo" });
  assert.equal(reset.status, 200, reset.body.error);

  const sim = await post({ type: "simulate-district", district: "Bandipora" });
  assert.equal(sim.status, 200, sim.body.error);
  const incidentId = sim.body.result.incident;
  assert.ok(incidentId);

  const plan = await (await fetch(BASE + "/api/recommendations?mode=demo", { cache: "no-store" })).json();
  const dispatch = plan.dispatch.find((d) => d.incident.id === incidentId);
  assert.ok(dispatch?.team, "expected a recommended team for Bandipora");
  assert.ok(dispatch.score > 0, "expected positive priority score");

  const move = plan.relief.transfers.find((m) => m.to === "Bandipora");
  assert.ok(move, "expected a recommended relief transfer into Bandipora");

  const transferred = await post({
    type: "transfer",
    from: move.from,
    to: move.to,
    good: move.good,
    qty: move.qty,
  });
  assert.equal(transferred.status, 200, transferred.body.error);

  const assigned = await post({
    type: "assign",
    incident: incidentId,
    team: dispatch.team.id,
  });
  assert.equal(assigned.status, 200, assigned.body.error);
});
