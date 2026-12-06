"use client";
import { useState } from "react";
import {
  CheckCircle2,
  CircleDot,
  Play,
  RotateCcw,
  ShieldCheck,
  X,
} from "lucide-react";
import {
  districts,
  factors,
  locations,
  recommendations,
  redistribution,
  score,
  type Mode,
  type State,
} from "../lib/response";
import type { StorageKind } from "../lib/workspace";
import { signInWithGoogle, useAuthUser } from "./google-sign-in";
import type { Action, Dialog } from "./workflow-dialog";

type Props = {
  s: State;
  now: number;
  mode: Mode;
  storage: StorageKind | null;
  filter: string;
  setFilter: (d: string) => void;
  open: (m: Dialog) => void;
  go: (v: string) => void;
  act: Action;
  working: boolean;
  close: () => void;
};

export function ScenarioWalkthrough({
  s,
  now,
  mode,
  storage,
  filter,
  setFilter,
  open,
  go,
  act,
  working,
  close,
}: Props) {
  const [localDistrict, setLocalDistrict] = useState("Srinagar");
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState("");
  const { user } = useAuthUser();

  const district = filter !== "All districts" ? filter : localDistrict;
  const selectDistrict = (d: string) => {
    setLocalDistrict(d);
    setFilter(d);
  };

  // Step 1: Latest open (highest priority) or handled incident in this district.
  const districtIncidents = s.incidents.filter((i) => i.district === district);
  const openIncident = [...districtIncidents]
    .filter((i) => i.status === "Open")
    .sort((a, b) => score(b, s) - score(a, s) || b.at - a.at)[0];
  const handledIncident = [...districtIncidents]
    .filter((i) => i.status !== "Open")
    .sort((a, b) => b.at - a.at)[0];
  const incident = openIncident || handledIncident;

  // Step 2: Live 4-factor risk assessment.
  const riskFactors = incident ? factors(incident, s, now) : [];
  const riskScore = incident ? score(incident, s) : 0;

  // Step 3: District inventory & shortfalls.
  const shortfalls = s.stock.filter(
    (x) => x.district === district && x.demand > x.onHand,
  );
  const districtStock = s.stock.filter(
    (x) => x.district === district && (x.onHand > 0 || x.demand > 0),
  );
  const totalShort = shortfalls.reduce(
    (sum, x) => sum + (x.demand - x.onHand),
    0,
  );

  // Step 4: Recommendations (closest donor transfer + best available rescue team).
  const incomingMoves = redistribution(s).filter((m) => m.to === district);
  const nextMove = incomingMoves[0];
  const completedTransfers = s.transfers.filter((t) => t.to === district);
  const rec = openIncident
    ? recommendations(s).find((r) => r.incident.id === openIncident.id)
    : undefined;
  const assignedTeam = incident?.team
    ? s.teams.find((t) => t.id === incident.team)
    : undefined;

  // Step 5: Human approval status.
  const transferDone = !nextMove && completedTransfers.length > 0;
  const dispatchDone = Boolean(incident && incident.status !== "Open");
  const needsAuth = storage === "supabase" && !user;

  const step1Done = Boolean(incident);
  const step2Done = Boolean(incident);
  const step3Done = Boolean(shortfalls.length > 0 || transferDone);
  const step4Done = Boolean(nextMove || transferDone || rec?.choice || dispatchDone);
  const step5Done = Boolean(
    incident &&
      dispatchDone &&
      (transferDone || (!nextMove && shortfalls.length === 0)),
  );
  const doneCount = [step1Done, step2Done, step3Done, step4Done, step5Done].filter(
    Boolean,
  ).length;

  const [lat, lon] = locations[district];

  const handleSignIn = async () => {
    setAuthBusy(true);
    setAuthError("");
    try {
      await signInWithGoogle();
    } catch (e) {
      setAuthError(
        e instanceof Error ? e.message : "Could not open Google sign-in.",
      );
    } finally {
      setAuthBusy(false);
    }
  };

  return (
    <section
      className="panel scenario-panel"
      aria-label="End-to-end disaster response workflow"
    >
      <div className="panel-head scenario-head">
        <div className="scenario-title">
          <span className="scenario-eyebrow">End-to-end workflow</span>
          <h2>{district} response pipeline</h2>
          <span className="soft-tag blue">{doneCount} / 5 steps ready</span>
        </div>
        <div className="scenario-controls">
          <label className="scenario-picker">
            <span>District</span>
            <select
              aria-label="Workflow district"
              value={district}
              onChange={(e) => selectDistrict(e.target.value)}
            >
              {districts.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
          </label>
          {filter !== "All districts" && (
            <button
              type="button"
              className="small-btn"
              onClick={() => setFilter("All districts")}
            >
              Show all on map
            </button>
          )}
          {mode === "demo" && (
            <>
              <button
                type="button"
                className="small-btn primary"
                disabled={working}
                onClick={() =>
                  void act(
                    { type: "simulate-district", district },
                    "Simulated emergency scenario ready for " + district + ".",
                  )
                }
              >
                <Play size={13} />
                Simulate in {district}
              </button>
              <button
                type="button"
                className="small-btn"
                disabled={working}
                onClick={() =>
                  void act(
                    { type: "reset-demo" },
                    "Exercise workspace reset to baseline.",
                  )
                }
              >
                <RotateCcw size={13} />
                Reset exercise
              </button>
            </>
          )}
          <button
            type="button"
            className="icon-btn"
            aria-label="Close workflow guide"
            title="Close workflow guide"
            onClick={close}
          >
            <X size={16} />
          </button>
        </div>
      </div>

      {needsAuth && (
        <div className="scenario-auth">
          <span>
            <ShieldCheck size={15} />
            Sign in with Google to run reports, transfers, and dispatches as an
            authorised operator.
          </span>
          <button
            type="button"
            className="small-btn"
            disabled={authBusy}
            onClick={() => void handleSignIn()}
          >
            {authBusy ? "Opening Google…" : "Sign in with Google"}
          </button>
          {authError && <small className="scenario-err">{authError}</small>}
        </div>
      )}

      <ol className="scenario-steps">
        <li className={step1Done ? "done" : ""}>
          <div className="step-head">
            <span className="step-num">Step 1</span>
            {step1Done ? <CheckCircle2 size={15} /> : <CircleDot size={15} />}
          </div>
          <strong>Incident reported</strong>
          <p>
            {incident
              ? `${incident.id} · ${incident.title} (${incident.people.toLocaleString("en-IN")} people, ${incident.severity})`
              : `No incident reported in ${district} yet.`}
          </p>
          <div className="step-actions">
            <button
              type="button"
              className="small-btn"
              onClick={() =>
                open({
                  type: "report",
                  district,
                  prefill:
                    mode === "demo"
                      ? {
                          title: "Flash flooding in " + district,
                          district,
                          kind: "Flood",
                          severity: "Critical",
                          people: 150,
                          details:
                            "Water has entered residential areas in " +
                            district +
                            ". 150 residents require boat evacuation and emergency food kits.",
                          lat,
                          lon,
                        }
                      : undefined,
                })
              }
            >
              Report in {district}
            </button>
          </div>
        </li>

        <li className={step2Done ? "done" : ""}>
          <div className="step-head">
            <span className="step-num">Step 2</span>
            {step2Done ? <CheckCircle2 size={15} /> : <CircleDot size={15} />}
          </div>
          <strong>Risk assessment</strong>
          <p>
            {incident
              ? `Score ${riskScore}/100 · ${riskFactors
                  .map((f) => `${f.name.split(" ")[0]} ${f.value}/${f.max}`)
                  .join(" · ")}`
              : "Evaluates severity, population, relief shortfall, and weather warnings."}
          </p>
          <div className="step-actions">
            {incident ? (
              <button
                type="button"
                className="small-btn"
                onClick={() => open({ type: "incident", id: incident.id })}
              >
                Inspect score
              </button>
            ) : (
              <button
                type="button"
                className="small-btn"
                onClick={() => open({ type: "rules" })}
              >
                Scoring method
              </button>
            )}
          </div>
        </li>

        <li className={step3Done ? "done" : ""}>
          <div className="step-head">
            <span className="step-num">Step 3</span>
            {step3Done ? <CheckCircle2 size={15} /> : <CircleDot size={15} />}
          </div>
          <strong>Resource allocation</strong>
          <p>
            {shortfalls.length > 0
              ? `${district} short ${totalShort.toLocaleString("en-IN")} units (${shortfalls
                  .map((x) => `${x.good}: ${x.onHand}/${x.demand}`)
                  .join(", ")})`
              : districtStock.length > 0
                ? `${district} inventory balanced (${districtStock
                    .map((x) => `${x.good}: ${x.onHand}/${x.demand}`)
                    .join(", ")})`
                : `No stock records entered for ${district} yet.`}
          </p>
          <div className="step-actions">
            <button
              type="button"
              className="small-btn"
              onClick={() =>
                open({
                  type: "stock",
                  district,
                  good: shortfalls[0]?.good || "Food kits",
                })
              }
            >
              Update {district} stock
            </button>
            <button
              type="button"
              className="text-btn"
              onClick={() => go("Relief inventory")}
            >
              Inventory
            </button>
          </div>
        </li>

        <li className={step4Done ? "done" : ""}>
          <div className="step-head">
            <span className="step-num">Step 4</span>
            {step4Done ? <CheckCircle2 size={15} /> : <CircleDot size={15} />}
          </div>
          <strong>Recommendation</strong>
          <p>
            {nextMove
              ? `Transfer ${nextMove.qty} ${nextMove.good.toLowerCase()} from ${nextMove.from} → ${district} (${nextMove.km} km, surplus ${nextMove.surplus}).`
              : completedTransfers.length > 0
                ? `Transferred ${completedTransfers[0].qty} ${completedTransfers[0].good.toLowerCase()} from ${completedTransfers[0].from} → ${district}.`
                : shortfalls.length > 0
                  ? `No donor currently holds surplus ${shortfalls[0].good.toLowerCase()}.`
                  : "Detects the closest donor surplus and best-matched rescue team."}
            {rec?.choice
              ? ` Team: ${rec.choice.team.name} (${Math.round(rec.choice.km)} km).`
              : assignedTeam
                ? ` Team: ${assignedTeam.name}.`
                : ""}
          </p>
          <div className="step-actions">
            {nextMove ? (
              <button
                type="button"
                className="small-btn"
                onClick={() => open({ type: "transfer", move: nextMove })}
              >
                Review transfer
              </button>
            ) : (
              <button
                type="button"
                className="small-btn"
                onClick={() => go("Rescue allocation")}
              >
                View allocations
              </button>
            )}
          </div>
        </li>

        <li className={step5Done ? "done" : ""}>
          <div className="step-head">
            <span className="step-num">Step 5</span>
            {step5Done ? <CheckCircle2 size={15} /> : <CircleDot size={15} />}
          </div>
          <strong>Human approval</strong>
          <p>
            {step5Done
              ? `Approved by operator${user?.email ? ` (${user.email})` : ""}. Transfer and dispatch logged.`
              : "Authorised operator confirms the relief transfer and team dispatch."}
          </p>
          <div className="step-actions">
            {nextMove && (
              <button
                type="button"
                className="small-btn primary"
                disabled={working || needsAuth}
                onClick={() =>
                  void act(
                    {
                      type: "transfer",
                      from: nextMove.from,
                      to: nextMove.to,
                      good: nextMove.good,
                      qty: nextMove.qty,
                    },
                    `Approved transfer of ${nextMove.qty} ${nextMove.good.toLowerCase()} from ${nextMove.from} to ${nextMove.to}.`,
                  )
                }
              >
                Approve {nextMove.qty} kits
              </button>
            )}
            {openIncident && rec?.choice && (
              <button
                type="button"
                className="small-btn primary"
                disabled={working || needsAuth}
                onClick={() =>
                  void act(
                    {
                      type: "assign",
                      incident: openIncident.id,
                      team: rec.choice!.team.id,
                    },
                    `${rec.choice.team.name} dispatched to ${district}.`,
                  )
                }
              >
                Assign {rec.choice.team.name}
              </button>
            )}
            {!nextMove && !(openIncident && rec?.choice) && (
              <span className="step-note">
                {step5Done ? "Workflow complete" : "Waiting on Steps 1–4"}
              </span>
            )}
          </div>
        </li>
      </ol>
    </section>
  );
}
