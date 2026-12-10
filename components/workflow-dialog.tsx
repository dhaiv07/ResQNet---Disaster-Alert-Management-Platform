import { cloneElement, useEffect, useId, useRef, useState, type ReactElement } from "react";
import { Check, LocateFixed, MapPin, Radio, Users, X } from "lucide-react";
import type { DeviceFix } from "../hooks/use-device-location";
import {
  categories,
  districts,
  factors,
  goods,
  levels,
  recommendations,
  score,
  type Category,
  type Good,
  type Level,
  type Move,
  type State,
} from "../lib/response";
import { outcomes, type ReviewOutcome } from "../lib/review-policy";
import { browserAuth } from "../lib/browser-auth";
import { incidentEvidence, requiresEvidenceReview, validReviewNote } from "../lib/incident-verification";
import { assessDistrict, status as assessmentStatus, type Assessment } from "../app/anomaly/regional";
import type { Model } from "../app/anomaly/inference";
import { Badge, Place, dateTime } from "./shared";
export type ReportPrefill = {
  title?: string;
  district?: string;
  kind?: Category;
  severity?: Level;
  people?: number;
  details?: string;
  lat?: number;
  lon?: number;
};
export type Dialog = {
  type:
    | "report"
    | "team"
    | "stock"
    | "alert"
    | "location"
    | "workspace"
    | "rules"
    | "incident"
    | "transfer";
  id?: string;
  district?: string;
  kind?: Category;
  good?: Good;
  move?: Move;
  prefill?: ReportPrefill;
};
export type Action = (
  a: Record<string, unknown>,
  success: string,
) => Promise<boolean>;
type Props = {
  m: Dialog;
  s: State;
  now: number;
  mode: string;
  coordinator: boolean;
  changeMode: (m: "demo" | "live") => void;
  district: string;
  pickDistrict: (s: string) => void;
  close: () => void;
  act: Action;
  working: boolean;
  message: string;
  locationStatus: string;
  locating: boolean;
  locate: () => void;
  fix: DeviceFix | null;
  requestFix: (done: (fix: DeviceFix) => void) => void;
};
const field = (f: FormData, name: string) => String(f.get(name) || "").trim();
function Field({
  label,
  children,
}: {
  label: string;
  children: ReactElement<{ "aria-labelledby"?: string }>;
}) {
  const labelId = useId();
  return (
    <label className="field">
      <span id={labelId}>{label}</span>
      {cloneElement(children, { "aria-labelledby": labelId })}
    </label>
  );
}
function Options({ values }: { values: readonly string[] }) {
  return (
    <>
      {values.map((v) => (
        <option key={v}>{v}</option>
      ))}
    </>
  );
}
export function WorkflowDialog({
  m,
  s,
  now,
  mode,
  coordinator,
  changeMode,
  district,
  pickDistrict,
  close,
  act,
  working,
  message,
  locationStatus,
  locating,
  locate,
  fix,
  requestFix,
}: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d?.open) d?.showModal();
    return () => d?.close();
  }, []);
  const [d, setD] = useState(
      m.prefill?.district ||
        m.district ||
        (m.type === "report" && fix?.district) ||
        (district === "All districts" ? "Srinagar" : district),
    ),
    [g, setG] = useState<Good>(m.good || "Food kits"),
    // Attach the device position to a report when it lies inside a mapped district.
    [attached, setAttached] = useState<DeviceFix | null>(
      m.type === "report" && m.prefill?.lat !== undefined && m.prefill?.lon !== undefined
        ? {
            latitude: m.prefill.lat,
            longitude: m.prefill.lon,
            accuracy: 25,
            district: m.prefill.district || "Srinagar",
            at: now,
          }
        : m.type === "report" && fix?.district && !m.district && !m.prefill?.district
          ? fix
          : null,
    );

  const [reviewNote, setReviewNote] = useState("");
  const [outcome, setOutcome] = useState<ReviewOutcome>("Unverified");
  const [photo, setPhoto] = useState<File | null>(null);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [photoResult, setPhotoResult] = useState("");
  const canReview = mode === "demo" || coordinator;
  const [weatherEvidence, setWeatherEvidence] = useState<Assessment | null>(null);
  const [weatherBusy, setWeatherBusy] = useState(false);
  const [weatherError, setWeatherError] = useState("");
  const i = s.incidents.find((i) => i.id === m.id),
    rec = i ? recommendations(s).find((r) => r.incident.id === i.id) : null;
  const needsReview = !!i && requiresEvidenceReview(i, mode);
  const evidence = i ? incidentEvidence(i, s, now, mode === "demo") : [];
  async function checkWeather() {
    if (!i || weatherBusy) return;
    setWeatherBusy(true); setWeatherError(""); setWeatherEvidence(null);
    try {
      const response = await fetch("/anomaly-model.json");
      if (!response.ok) throw Error("Model unavailable");
      const model = await response.json() as Model;
      const districtModel = model.districts[i.district];
      if (!districtModel) throw Error("District model unavailable");
      setWeatherEvidence(await assessDistrict(i.district, districtModel));
    } catch { setWeatherError("Weather assessment unavailable; this does not disprove the report."); }
    finally { setWeatherBusy(false); }
  }
  async function analyzePhoto() {
    if (!i || !photo || photoBusy) return;
    setPhotoBusy(true); setPhotoResult("");
    try {
      const auth = await browserAuth();
      const session = await auth?.auth.getSession();
      const token = session?.data.session?.access_token;
      if (!token) throw Error("Sign in as a coordinator.");
      const form = new FormData();
      form.set("incident",i.id); form.set("photo",photo);
      const response = await fetch("/api/incident-photo",{method:"POST",headers:{Authorization:"Bearer "+token},body:form});
      const result = await response.json();
      if (!response.ok) throw Error(result.error || "Image assessment unavailable.");
      setPhotoResult(result.description);
    } catch(e) {setPhotoResult(e instanceof Error ? e.message : "Image assessment unavailable.");}
    finally {setPhotoBusy(false);}
  }
  // Figures as they were when the editor opened, for the stale-write check.
  const [originalStock] = useState(s.stock);
  const record = originalStock.find((r) => r.district === d && r.good === g),
    move = m.move;
  const names = {
    report: "Report an incident",
    team: "Register a response team",
    stock: "Update relief inventory",
    alert: "Send a district alert",
    location: "Your district",
    workspace: "Select workspace",
    rules: "How priorities are calculated",
    incident: i?.title || "Incident details",
    transfer: "Review relief transfer",
  };
  const save = async (a: Record<string, unknown>, msg: string) => {
    if (await act(a, msg)) close();
  };
  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    switch (m.type) {
      case "report":
        await save(
          {
            type: "report",
            title: field(f, "title"),
            district: d,
            kind: field(f, "kind"),
            severity: field(f, "severity"),
            people: Number(f.get("people")),
            details: field(f, "details"),
            ...(attached?.district === d
              ? {
                  lat: attached.latitude,
                  lon: attached.longitude,
                  accuracy: Math.min(10000000, Math.round(attached.accuracy)),
                }
              : {}),
          },
          "Incident reported. Priorities updated.",
        );
        break;
      case "stock":
        await save(
          {
            type: "stock",
            district: d,
            good: g,
            expectedOnHand: record?.onHand,
            expectedDemand: record?.demand,
            onHand: Number(f.get("onHand")),
            demand: Number(f.get("demand")),
          },
          "Inventory updated. Relief needs recalculated.",
        );
        break;
      case "team":
        await save(
          {
            type: "team",
            name: field(f, "name"),
            district: d,
            skill: field(f, "skill"),
            size: Number(f.get("size")),
          },
          "Team registered and available for dispatch.",
        );
        break;
      case "alert":
        await save(
          {
            type: "alert",
            title: field(f, "title"),
            body: field(f, "body"),
            district: field(f, "district"),
            level: field(f, "level"),
          },
          "Alert sent to the workspace.",
        );
        break;
      case "location":
        pickDistrict(d);
        close();
        break;
    }
  };
  const districtField = (
    <Field label="District">
      <select value={d} onChange={(e) => setD(e.target.value)}>
        <Options values={districts} />
      </select>
    </Field>
  );
  const titleField = (label: string, placeholder: string, defaultValue?: string) => (
    <Field label={label}>
      <input
        name="title"
        required
        maxLength={80}
        placeholder={placeholder}
        defaultValue={defaultValue}
      />
    </Field>
  );
  const buttons = (label: string) => (
    <div className="dialog-actions">
      <button type="button" className="btn" onClick={close}>
        Cancel
      </button>
      <button className="btn primary" disabled={working}>
        {working ? "Saving…" : label}
      </button>
    </div>
  );
  return (
    <dialog
      ref={ref}
      className="dialog"
      aria-labelledby="workflow-title"
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
    >
      <div className="dialog-inner">
        <div className="dialog-head">
          <span className="eyebrow">
            {mode === "demo" ? "Exercise workspace" : "Live workspace"}
          </span>
          <button
            type="button"
            className="icon-btn"
            title="Close dialog"
            aria-label="Close dialog"
            onClick={close}
          >
            <X size={17} />
          </button>
        </div>
        <h2 id="workflow-title">{names[m.type]}</h2>
        {m.type === "workspace" ? (
          <div className="workspace-choices">
            {(["demo", "live"] as const).map((v) => (
              <button
                className={v === mode ? "selected" : ""}
                key={v}
                onClick={() => {
                  changeMode(v);
                  close();
                }}
              >
                <Radio size={20} />
                <span>
                  <strong>
                    {v === "demo" ? "Exercise workspace" : "Live workspace"}
                  </strong>
                  <small>
                    {v === "demo"
                      ? "Practice dispatch and transfers with sample incidents."
                      : "Record field reports, sync official warnings and manage current stock."}
                  </small>
                </span>
                {v === mode && <Check size={17} />}
              </button>
            ))}
          </div>
        ) : m.type === "rules" ? (
          <>
            <p>
              Incident scores combine four factors. Higher scores are served
              first. Earlier reports break ties.
            </p>
            <ul className="rules">
              <li>
                <b>Severity · 45 points</b>
                <span>Critical 45, high 30, moderate 15.</span>
              </li>
              <li>
                <b>People affected · 25 points</b>
                <span>
                  Proportional to the reported population, up to 150 people.
                </span>
              </li>
              <li>
                <b>Relief shortfall · 15 points</b>
                <span>
                  The largest unmet share of food, medical or shelter demand in
                  the district.
                </span>
              </li>
              <li>
                <b>Weather exposure · 15 points</b>
                <span>
                  Current critical, high and moderate warnings add 15, 10 and 5
                  points respectively.
                </span>
              </li>
            </ul>
            <p>
              Each available team is proposed once. Specialists receive 55 match
              points and general teams receive 40. Proximity adds up to 35
              points, decreasing linearly to zero at 200 km between district
              centres. Crew size adds one point per person up to 10. A
              coordinator confirms each assignment.
            </p>
          </>
        ) : m.type === "incident" && i ? (
          <>
            <div className="row incident-meta">
              <Badge level={i.severity} />
              <Place district={i.district} />
              <span>{i.id}</span>
            </div>
            <p>{i.details}</p>
            <div className="info-grid">
              <div>
                <label>Reported by</label>
                <b>{i.source}</b>
              </div>
              <div>
                <label>People affected</label>
                <b>{i.people}</b>
              </div>
              <div>
                <label>Reported</label>
                <b>{dateTime(i.at)} IST</b>
              </div>
              <div>
                <label>Status</label>
                <b>{i.status}</b>
              </div>
            </div>
            <section className="incident-evidence">
              <h3>Multi-source incident verification</h3>
              <p><b>{mode === "demo" ? "Exercise evidence only" : (i.review?.outcome || "Unverified") + " · human review"}</b></p>
              <p>These checks provide context, not proof of an actual disaster. Missing evidence must not delay urgent contact with emergency services.</p>
              {evidence.map(row => <div className="evidence-row" key={row.source}>
                <strong>{row.source} · {row.status}</strong><p>{row.detail}</p>
              </div>)}
              {mode === "live" && ["Flood","Landslide","Snow"].includes(i.kind) && <div className="evidence-row">
                <strong>Isolation Forest · weather context</strong>
                <p>Latest completed day at district headquarters, not the exact incident location or time.</p>
                <button className="small-btn" disabled={weatherBusy} onClick={() => void checkWeather()}>{weatherBusy ? "Assessing…" : "Check environmental anomaly"}</button>
                {weatherError && <p role="status">{weatherError}</p>}
                {weatherEvidence && <p role="status">{assessmentStatus({assessment:weatherEvidence}, now)} · score {weatherEvidence.score.toFixed(4)} · {weatherEvidence.date}. Neither result confirms or rules out a disaster.</p>}
              </div>}
              {i.review && <div className="evidence-row"><strong>Recorded review: {i.review.outcome}</strong><p>{dateTime(i.review.at)} IST</p>{coordinator && <p>{i.review.note}</p>}</div>}
              {coordinator && <div className="evidence-row"><strong>Reporter history (prior reports only)</strong><p>{i.reportHistory ? i.reportHistory.total+" previous · "+i.reportHistory.corroborated+" corroborated · "+i.reportHistory.contradicted+" contradicted · "+i.reportHistory.unverified+" unverified" : "No linked history for this record."}</p><p>Review context only; no automatic penalty or priority adjustment.</p></div>}
              {mode==="live" && coordinator && <div className="evidence-row">
                <strong>Photo evidence · optional AI visual assessment</strong>
                <p>Only use an authorized image, without identifiable people or private information. The selected file is sent to Gemini for visual analysis; it is not stored by ResQNet. This cannot establish capture time, location or authenticity.</p>
                <input aria-label="Evidence photo" type="file" accept="image/jpeg,image/png,image/webp" onChange={e=>{setPhoto(e.target.files?.[0]||null);setPhotoResult("");}}/>
                <button className="small-btn" disabled={!photo||photoBusy} onClick={()=>void analyzePhoto()}>{photoBusy?"Analyzing…":"Send image for AI assessment"}</button>
                {photoResult && <p role="status">{photoResult}</p>}
              </div>}
              {mode==="live" && !coordinator && <p>Only authorized coordinators may record reviews or approve assignments.</p>}
              {canReview && <label className="field"><span>Review outcome</span><select value={outcome} onChange={e=>setOutcome(e.target.value as ReviewOutcome)}>{outcomes.map(o=><option key={o}>{o}</option>)}</select></label>}
              {canReview && <label className="field">
                <span>Review rationale (required for review or live assignment)</span>
                <textarea value={reviewNote} onChange={e => setReviewNote(e.target.value)} maxLength={600} placeholder="Describe evidence reviewed or urgency requiring precautionary response."/>
              </label>}
              {canReview && <button className="small-btn" disabled={working||!validReviewNote(reviewNote)} onClick={()=>void save({type:"review-incident",incident:i.id,outcome,reviewNote:reviewNote.trim()},"Incident review recorded.")}>Record review outcome</button>}
            </section>
            <div className="factor-head">
              <h3>Priority breakdown</h3>
              <b>{score(i, s)} / 100</b>
            </div>
            <div className="factor-list">
              {factors(i, s, now).map((f) => (
                <div key={f.name}>
                  <label>{f.name}</label>
                  <i>
                    <u style={{ width: (100 * f.value) / f.max + "%" }} />
                  </i>
                  <small>
                    {f.value} / {f.max}
                  </small>
                </div>
              ))}
            </div>
            {i.status === "Open" && (
              <div className="match">
                <Users size={21} />
                <div>
                  <strong>
                    {rec?.choice?.team.name || "Awaiting a compatible team"}
                  </strong>
                  <p>
                    {rec?.choice
                      ? rec.choice.team.skill +
                        " skills · " +
                        rec.choice.team.size +
                        " crew · " +
                        Math.round(rec.choice.km) +
                        " km between district centres"
                      : "Register an available team with the required specialty or general rescue skills."}
                  </p>
                </div>
              </div>
            )}
            {i.status === "Assigned" && (
              <p>
                <b>Assigned team</b> ·{" "}
                {s.teams.find((t) => t.id === i.team)?.name}
              </p>
            )}
            <div className="dialog-actions">
              {canReview && i.status !== "Resolved" && (
                <button
                  className="btn"
                  disabled={working}
                  onClick={() =>
                    save(
                      { type: "resolve", incident: i.id },
                      "Incident resolved. Team availability updated.",
                    )
                  }
                >
                  Mark resolved
                </button>
              )}
              {canReview && rec?.choice && (
                <button
                  className="btn primary"
                  disabled={working || (needsReview && !validReviewNote(reviewNote))}
                  onClick={() =>
                    save(
                      {
                        type: "assign",
                        incident: i.id,
                        team: rec.choice!.team.id,
                        ...(needsReview ? { reviewNote: reviewNote.trim() } : {}),
                      },
                      "Team assignment recorded.",
                    )
                  }
                >
                  <Check size={15} />
                  Approve assignment
                </button>
              )}
            </div>
          </>
        ) : m.type === "transfer" && move ? (
          <>
            <p>
              Redirect {move.qty} {move.good.toLowerCase()} from {move.from} to{" "}
              {move.to}.
            </p>
            <p className="move-reason">
              {move.from} holds {move.surplus} units above its own requirement. {move.to} still lacks{" "}
              {move.shortfall} units
              {move.priority ? " and its most urgent open incident scores " + move.priority + "/100" : ""}. The
              district headquarters are about {move.km} km apart.
            </p>
            <div className="transfer-summary">
              {[move.from, move.to].map((d, j) => {
                const r = s.stock.find(
                  (x) => x.district === d && x.good === move.good,
                )!;
                return (
                  <div key={d}>
                    <span>{j ? "Receiving district" : "Donor district"}</span>
                    <strong>{d}</strong>
                    <p>
                      {r.onHand} units allocated · {r.demand} required
                    </p>
                    <b>
                      After transfer · {r.onHand + (j ? 1 : -1) * move.qty}{" "}
                      units
                    </b>
                  </div>
                );
              })}
            </div>
            <div className="dialog-actions">
              <button className="btn" onClick={close}>
                Cancel
              </button>
              <button
                className="btn primary"
                disabled={working}
                onClick={() =>
                  save(
                    { type: "transfer", from: move.from, to: move.to, good: move.good, qty: move.qty },
                    "Relief allocation updated in both districts.",
                  )
                }
              >
                Confirm transfer
              </button>
            </div>
          </>
        ) : (
          <form onSubmit={submit}>
            {m.type === "report" && (
              <>
                {titleField(
                  "Incident title",
                  "e.g. Flooded homes near the river",
                  m.prefill?.title,
                )}
                <div className="form-row">
                  {districtField}
                  <Field label="Incident type">
                    <select name="kind" defaultValue={m.prefill?.kind || m.kind || "Flood"}>
                      <Options values={categories} />
                    </select>
                  </Field>
                </div>
                <div className="attach-location">
                  {attached?.district === d ? (
                    <>
                      <MapPin size={15} />
                      <span>
                        Location attached · {attached.latitude.toFixed(5)}, {attached.longitude.toFixed(5)} (±
                        {Math.round(attached.accuracy)} m)
                      </span>
                      <button type="button" className="text-btn" onClick={() => setAttached(null)}>
                        Remove
                      </button>
                    </>
                  ) : (
                    <>
                      <button
                        type="button"
                        className="btn"
                        disabled={locating}
                        onClick={() =>
                          requestFix((next) => {
                            if (!next.district) return;
                            setAttached(next);
                            setD(next.district);
                          })
                        }
                      >
                        <LocateFixed size={15} />
                        {locating ? "Locating…" : "Attach my location"}
                      </button>
                      <small>
                        {attached && attached.district !== d
                          ? "Your location is in " + attached.district + ". Select that district to attach it."
                          : locationStatus || "Optional. Helps rescue teams find the exact spot."}
                      </small>
                    </>
                  )}
                </div>
                <div className="form-row">
                  <Field label="Severity">
                    <select name="severity" defaultValue={m.prefill?.severity || "High"}>
                      <Options values={levels} />
                    </select>
                  </Field>
                  <Field label="People affected">
                    <input
                      name="people"
                      type="number"
                      required
                      min="0"
                      max="10000000"
                      placeholder="Estimated count"
                      defaultValue={m.prefill?.people}
                    />
                  </Field>
                </div>
                <Field label="What has been reported?">
                  <textarea
                    required
                    name="details"
                    maxLength={600}
                    rows={3}
                    placeholder="Describe the situation and assistance needed."
                    defaultValue={m.prefill?.details}
                  />
                </Field>
              </>
            )}
            {m.type === "stock" && (
              <>
                <div className="form-row">
                  {districtField}
                  <Field label="Resource">
                    <select
                      value={g}
                      onChange={(e) => setG(e.target.value as Good)}
                    >
                      <Options values={goods} />
                    </select>
                  </Field>
                </div>
                <div key={d + g} className="form-row">
                  <Field label="Allocated units">
                    <input
                      name="onHand"
                      type="number"
                      required
                      min="0"
                      max="10000000"
                      defaultValue={record?.onHand || 0}
                    />
                  </Field>
                  <Field label="Required units">
                    <input
                      name="demand"
                      type="number"
                      required
                      min="0"
                      max="10000000"
                      defaultValue={record?.demand || 0}
                    />
                  </Field>
                </div>
                <p>
                  Only units above the district’s recorded need are eligible for
                  redistribution.
                </p>
              </>
            )}
            {m.type === "team" && (
              <>
                <Field label="Team name">
                  <input
                    name="name"
                    required
                    maxLength={64}
                    placeholder="e.g. Valley Rescue 04"
                  />
                </Field>
                {districtField}
                <div className="form-row">
                  <Field label="Specialty">
                    <select name="skill">
                      <Options values={["General", ...categories]} />
                    </select>
                  </Field>
                  <Field label="Crew size">
                    <input
                      type="number"
                      name="size"
                      required
                      min="1"
                      max="10000000"
                      defaultValue="6"
                    />
                  </Field>
                </div>
              </>
            )}
            {m.type === "alert" && (
              <>
                {titleField("Alert title", "e.g. Shelter supplies available")}
                <div className="form-row">
                  <Field label="Recipient district">
                    <select name="district" defaultValue={district}>
                      <Options values={["All districts", ...districts]} />
                    </select>
                  </Field>
                  <Field label="Priority">
                    <select name="level" defaultValue="High">
                      <Options values={levels} />
                    </select>
                  </Field>
                </div>
                <Field label="Message">
                  <textarea
                    name="body"
                    required
                    maxLength={600}
                    rows={4}
                    placeholder="Enter the update for district coordinators."
                  />
                </Field>
                <p>
                  Delivered to the alert center and opted-in browsers while the
                  workspace is open.
                </p>
              </>
            )}
            {m.type === "location" && (
              <>
                <p role="status">
                  {locationStatus ||
                    "Use your device location or select a district."}
                </p>
                <button type="button" className="btn" onClick={locate} disabled={locating}>
                  <LocateFixed size={16} />
                  {locating ? "Locating…" : "Use device location"}
                </button>
                {districtField}
              </>
            )}
            {buttons(
              (
                {
                  report: "Submit report",
                  team: "Register team",
                  alert: "Send alert",
                  stock: "Save inventory",
                  location: "Use selected district",
                } as Record<string, string>
              )[m.type],
            )}
          </form>
        )}
        {message && (
          <div className="error-msg" role="alert">
            {message}
          </div>
        )}
      </div>
    </dialog>
  );
}
