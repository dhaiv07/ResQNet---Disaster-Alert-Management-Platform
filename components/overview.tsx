import { ArrowRight, Users } from "lucide-react";
import {
  busy,
  ranked,
  recommendations,
  redistribution,
  type Good,
  type Incident,
  type Level,
  type State,
} from "../lib/response";
import { age, Badge, Empty, Hazard } from "./shared";

const sevColor: Record<Level, string> = { Critical: "var(--crit)", High: "var(--high)", Moderate: "var(--mod)" };
const goodShort: Record<Good, string> = { "Food kits": "Food", "Medical kits": "Medical", "Shelter kits": "Shelter" };
const ist = (at: number, seconds = false) =>
  new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kolkata",
    hour: "2-digit",
    minute: "2-digit",
    ...(seconds ? { second: "2-digit" } : {}),
  }).format(at);
const n = (v: number) => v.toLocaleString("en-IN");
const pad = (v: number) => String(v).padStart(2, "0");

/* ------------------------------------------------------------------ */
/* Status strip: one line of numbers that each point to the next action */
/* ------------------------------------------------------------------ */
export function StatusStrip({ s, now, go }: { s: State; now: number; go: (v: string) => void }) {
  const open = s.incidents.filter((i) => i.status === "Open"),
    assigned = s.incidents.filter((i) => i.status === "Assigned"),
    critical = open.filter((i) => i.severity === "Critical");
  const free = s.teams.filter((t) => !busy(t, s));
  const short = new Set(s.stock.filter((x) => x.demand > x.onHand).map((x) => x.district));
  const moves = redistribution(s);
  const movable = moves.reduce((a, m) => a + m.qty, 0);
  const warnings = s.warnings.filter((w) => w.expires > now && w.issued <= now);
  const worst = [...warnings].sort((a, b) => ["Critical", "High", "Moderate"].indexOf(a.level) - ["Critical", "High", "Moderate"].indexOf(b.level))[0];
  const quake = (s.earthquakes || []).filter((e) => e.at >= now - 7 * 86400000).sort((a, b) => b.at - a.at)[0];
  return (
    <section className="status-strip" aria-label="Situation summary">
      <button onClick={() => go("Incident reports")}>
        <span className="ss-label">Awaiting a team</span>
        <strong>{open.length}</strong>
        <span className="ss-sub">
          {critical.length ? <b className="crit">{critical.length} critical</b> : "none critical"} · {assigned.length} in progress
        </span>
      </button>
      <button onClick={() => go("Rescue allocation")}>
        <span className="ss-label">Teams free</span>
        <strong>
          {free.length}
          <small>/{s.teams.length}</small>
        </strong>
        <span className="team-segments" aria-hidden="true">
          {s.teams.map((t) => (
            <i key={t.id} className={busy(t, s) ? "on-task" : ""} />
          ))}
        </span>
      </button>
      <button onClick={() => go("Relief inventory")}>
        <span className="ss-label">Districts short of relief</span>
        <strong>{short.size}</strong>
        <span className="ss-sub">
          {movable ? (
            <>
              <b className="ok">{n(movable)} units</b> can be redirected
            </>
          ) : (
            "no surplus to redirect"
          )}
        </span>
      </button>
      <button onClick={() => go("Weather warnings")}>
        <span className="ss-label">Weather warnings</span>
        <strong>{warnings.length}</strong>
        <span className="ss-sub">
          {worst ? (
            <>
              <b style={{ color: sevColor[worst.level] }}>{worst.level}</b> · {worst.district}
            </>
          ) : (
            "none in effect"
          )}
        </span>
      </button>
      <button onClick={() => go("Earthquake monitor")}>
        <span className="ss-label">Latest earthquake</span>
        <strong>{quake ? "M" + (quake.mag?.toFixed(1) ?? "?") : "—"}</strong>
        <span className="ss-sub">{quake ? quake.district + " · " + age(quake.at, now) : "none in 7 days"}</span>
      </button>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Dispatch board: ranked incidents with the proposed team              */
/* ------------------------------------------------------------------ */
export function DispatchBoard({
  s,
  now,
  go,
  open,
}: {
  s: State;
  now: number;
  go: (v: string) => void;
  open: (i: Incident) => void;
}) {
  const recs = recommendations(s);
  return (
    <section className="panel dispatch">
      <div className="panel-head">
        <h2>Dispatch board</h2>
        <span className="mono-count">{recs.length} open</span>
      </div>
      <ol className="dispatch-list">
        {recs.slice(0, 6).map((r, idx) => (
          <li key={r.incident.id} style={{ "--sev": sevColor[r.incident.severity] } as React.CSSProperties}>
            <span className="d-rank">{pad(idx + 1)}</span>
            <span className="d-score" title="Priority score out of 100">
              {r.score}
            </span>
            <div className="d-body">
              <strong>
                <Hazard kind={r.incident.kind} size={14} />
                {r.incident.title}
              </strong>
              <span className="d-meta">
                {r.incident.district} · {age(r.incident.at, now)} · {n(r.incident.people)} people
              </span>
              <span className={"d-team" + (r.choice ? "" : " none")}>
                {r.choice ? (
                  <>
                    <ArrowRight size={12} />
                    {r.choice.team.name} · {r.choice.km < 1 ? "same district" : Math.round(r.choice.km) + " km"}
                  </>
                ) : (
                  "No compatible team free"
                )}
              </span>
            </div>
            <button className="small-btn" onClick={() => open(r.incident)}>
              {r.choice ? "Dispatch" : "Review"}
            </button>
          </li>
        ))}
      </ol>
      {!recs.length && <Empty>Every incident has a team. Nothing waiting.</Empty>}
      <button className="panel-foot-link" onClick={() => go("Rescue allocation")}>
        Scoring and full allocation <ArrowRight size={14} />
      </button>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Relief balance: diverging bars, shortfall left, surplus right         */
/* ------------------------------------------------------------------ */
export function ReliefBalance({ s, go }: { s: State; go: (v: string) => void }) {
  const rows = s.stock
    .filter((x) => x.onHand !== x.demand)
    .map((x) => ({ ...x, diff: x.onHand - x.demand }))
    .sort((a, b) => (a.diff < 0 ? 0 : 1) - (b.diff < 0 ? 0 : 1) || Math.abs(b.diff) - Math.abs(a.diff))
    .slice(0, 9);
  const scale = Math.max(1, ...rows.map((r) => Math.abs(r.diff)));
  const moves = redistribution(s);
  return (
    <section className="panel relief-balance">
      <div className="panel-head">
        <h2>Relief balance</h2>
        <button className="text-btn" onClick={() => go("Relief inventory")}>
          {moves.length ? moves.length + " transfers proposed" : "Inventory"} <ArrowRight size={14} />
        </button>
      </div>
      <div className="rb-axis" aria-hidden="true">
        <span>Short</span>
        <span>Surplus</span>
      </div>
      <ul className="rb-rows">
        {rows.map((r) => (
          <li key={r.district + r.good}>
            <span className="rb-name">
              {r.district} <small>{goodShort[r.good]}</small>
            </span>
            <span className="rb-bar">
              <i
                className={r.diff < 0 ? "short" : "surplus"}
                style={{ width: (Math.abs(r.diff) / scale) * 50 + "%" }}
              />
            </span>
            <span className={"rb-val " + (r.diff < 0 ? "short" : "surplus")}>
              {r.diff > 0 ? "+" : "−"}
              {n(Math.abs(r.diff))}
            </span>
          </li>
        ))}
      </ul>
      {!rows.length && <Empty>Every district holds exactly what it needs.</Empty>}
      {moves[0] && (
        <p className="rb-next">
          Next: <b>{n(moves[0].qty)}</b> {moves[0].good.toLowerCase()} from {moves[0].from} → {moves[0].to}
        </p>
      )}
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Alert log                                                           */
/* ------------------------------------------------------------------ */
export function AlertLog({ s, go }: { s: State; go: (v: string) => void }) {
  return (
    <section className="panel alert-log">
      <div className="panel-head">
        <h2>Alert log</h2>
        <button className="text-btn" onClick={() => go("Alert center")}>
          Alert center <ArrowRight size={14} />
        </button>
      </div>
      <ul className="log-rows">
        {s.alerts.slice(0, 7).map((a) => (
          <li key={a.id} style={{ "--sev": sevColor[a.level] } as React.CSSProperties}>
            <time>{ist(a.at)}</time>
            <span>
              <strong>{a.title}</strong>
              <small>{a.district}</small>
            </span>
          </li>
        ))}
      </ul>
      {!s.alerts.length && <Empty>Dispatches, transfers and warnings are logged here.</Empty>}
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Hazard watch: official warnings and recorded earthquakes              */
/* ------------------------------------------------------------------ */
export function HazardWatch({ s, now, go }: { s: State; now: number; go: (v: string) => void }) {
  const warnings = s.warnings
    .filter((w) => w.expires > now && w.issued <= now)
    .sort((a, b) => ["Critical", "High", "Moderate"].indexOf(a.level) - ["Critical", "High", "Moderate"].indexOf(b.level));
  const quakes = (s.earthquakes || []).filter((e) => e.at >= now - 7 * 86400000).sort((a, b) => b.at - a.at);
  const hours = (ms: number) => Math.max(1, Math.round(ms / 3600000));
  return (
    <section className="panel hazard-watch">
      <div className="panel-head">
        <h2>Hazard watch</h2>
        <button className="text-btn" onClick={() => go("Weather warnings")}>
          Bulletins <ArrowRight size={14} />
        </button>
      </div>
      <ul className="log-rows">
        {warnings.slice(0, 5).map((w) => (
          <li key={w.id} style={{ "--sev": sevColor[w.level] } as React.CSSProperties}>
            <time>{hours(w.expires - now)}h left</time>
            <span>
              <strong>{w.title}</strong>
              <small>
                {w.district} · <Badge level={w.level} />
              </small>
            </span>
          </li>
        ))}
        {quakes.slice(0, 3).map((e) => (
          <li key={e.id} style={{ "--sev": "#7a1f33" } as React.CSSProperties}>
            <time>M{e.mag?.toFixed(1) ?? "?"}</time>
            <span>
              <strong>Earthquake · {e.district}</strong>
              <small>
                {e.depth.toFixed(0)} km deep · {age(e.at, now)}
              </small>
            </span>
          </li>
        ))}
      </ul>
      {!warnings.length && !quakes.length && <Empty>No warnings in effect and no earthquakes this week.</Empty>}
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Full allocation table (Rescue allocation view)                       */
/* ------------------------------------------------------------------ */
export function Allocations({
  s,
  open,
  go,
  limit,
  filter = "All districts",
}: {
  s: State;
  open: (i: Incident) => void;
  go: (v: string) => void;
  limit?: number;
  filter?: string;
}) {
  const recs = recommendations(s).filter((r) => filter === "All districts" || r.incident.district === filter);
  return (
    <section className="panel allocations">
      <div className="panel-head">
        <h2>Allocation recommendations</h2>
        {limit ? (
          <button className="text-btn" onClick={() => go("Rescue allocation")}>
            View all <ArrowRight size={14} />
          </button>
        ) : (
          <span className="mono-count">{ranked(s).length} open</span>
        )}
      </div>
      <div className="table-scroll">
        <table>
          <thead>
            <tr>
              <th>Rank</th>
              <th>Incident</th>
              <th>Recommended team</th>
              <th>Priority score</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {recs.slice(0, limit).map((r, idx) => (
              <tr key={r.incident.id}>
                <td>
                  <span className="rank-num">{pad(idx + 1)}</span>
                </td>
                <td>
                  <strong>{r.incident.title}</strong>
                  <small>
                    {r.incident.district} · <Badge level={r.incident.severity} />
                  </small>
                </td>
                <td>
                  <div className="team-cell">
                    <Users size={15} />
                    {r.choice
                      ? r.choice.team.name + " · " + (r.choice.km < 1 ? "same district" : Math.round(r.choice.km) + " km")
                      : "Awaiting a compatible team"}
                  </div>
                </td>
                <td>
                  <div className="score-cell">
                    <span>
                      <b>{r.score}</b> / 100
                    </span>
                    <i>
                      <u style={{ width: r.score + "%", background: sevColor[r.incident.severity] }} />
                    </i>
                  </div>
                </td>
                <td>
                  <button className="small-btn" onClick={() => open(r.incident)}>
                    Review
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!recs.length && <Empty>No open incidents in this view.</Empty>}
    </section>
  );
}

export { ist };
