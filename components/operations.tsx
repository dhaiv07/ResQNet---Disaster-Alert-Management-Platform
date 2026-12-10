import { Earthquakes } from "./earthquakes";
import { useState } from "react";
import {
  ArrowLeftRight,
  Bell,
  Check,
  CloudLightning,
  Database,
  Info,
  Package,
  Plus,
  Radio,
  RefreshCw,
  Search,
  Send,
  Users,
} from "lucide-react";
import {
  busy,
  districts,
  idleSurplus,
  movesKey,
  redistribution,
  score,
  type State,
} from "../lib/response";
import { age, Badge, dateTime, Empty, Hazard, Place } from "./shared";
import { Allocations } from "./overview";
import type { Action, Dialog } from "./workflow-dialog";
type Props = {
  view: string;
  s: State;
  now: number;
  filter: string;
  setFilter: (d: string) => void;
  open: (m: Dialog) => void;
  go: (v: string) => void;
  mode: string;
  weather: () => void;
  notify: () => void;
  enabled: boolean;
  working: boolean;
  act: Action;
};
export function Operations({
  view,
  s,
  now,
  filter,
  setFilter,
  open,
  go,
  mode,
  weather,
  notify,
  enabled,
  working,
  act,
}: Props) {
  const [query, setQuery] = useState(""),
    [status, ss] = useState("All statuses");
  const valid = (d: string) => filter === "All districts" || d === filter;
  const districtSelect = (
    <select
      className="filter-select"
      aria-label="Filter by district"
      value={filter}
      onChange={(e) => setFilter(e.target.value)}
    >
      <option>All districts</option>
      {districts.map((d) => (
        <option key={d}>{d}</option>
      ))}
    </select>
  );
  if (view === "Earthquake monitor")
    return (
      <Earthquakes
        s={s}
        now={now}
        filter={filter}
        setFilter={setFilter}
        mode={mode}
        open={open}
        weather={weather}
      />
    );
  if (view === "Incident reports") {
    const inc = s.incidents
      .filter(
        (i) =>
          valid(i.district) &&
          (status === "All statuses" || i.status === status) &&
          (i.title + " " + i.district + " " + i.id)
            .toLowerCase()
            .includes(query.toLowerCase()),
      )
      .sort((a, b) => score(b, s) - score(a, s));
    return (
      <section className="panel">
        <div className="filters">
          <label className="search">
            <Search size={16} />
            <input
              placeholder="Search incidents"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </label>
          {districtSelect}
          <select
            aria-label="Incident status"
            value={status}
            onChange={(e) => ss(e.target.value)}
          >
            {["All statuses", "Open", "Assigned", "Resolved"].map((v) => (
              <option key={v}>{v}</option>
            ))}
          </select>
        </div>
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>Incident</th>
                <th>District</th>
                <th>Severity</th>
                <th>Status</th>
                <th>Reported</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {inc.map((i) => (
                <tr key={i.id}>
                  <td>
                    <div className="team-cell">
                      <span className={"hazard-square " + i.kind.toLowerCase()}>
                        <Hazard kind={i.kind} />
                      </span>
                      <span>
                        <strong>{i.title}</strong>
                        <small>
                          {i.id} · {i.source}{i.source === "Citizen report" ? " · " + (i.review?.outcome || "Unverified") : ""}
                        </small>
                      </span>
                    </div>
                  </td>
                  <td>{i.district}</td>
                  <td>
                    <Badge level={i.severity} />
                  </td>
                  <td>{i.status}</td>
                  <td>{age(i.at, now)}</td>
                  <td>
                    <button
                      className="small-btn"
                      onClick={() => open({ type: "incident", id: i.id })}
                    >
                      Review
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {!inc.length && <Empty>No incidents match this view.</Empty>}
      </section>
    );
  }
  if (view === "Rescue allocation")
    return (
      <div className="stack">
        <div className="sub-toolbar">
          {districtSelect}
          <button className="btn" onClick={() => open({ type: "rules" })}>
            <Info size={16} />
            Scoring method
          </button>
        </div>
        <Allocations
          s={s}
          filter={filter}
          go={go}
          open={(i) => open({ type: "incident", id: i.id })}
        />
        <section className="panel">
          <div className="panel-head">
            <div className="head-title">
              <Users size={18} />
              <h2>Team roster</h2>
            </div>
            <button
              className="small-btn"
              onClick={() => open({ type: "team" })}
            >
              <Plus size={14} />
              Register team
            </button>
          </div>
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>Team</th>
                  <th>Base district</th>
                  <th>Specialty</th>
                  <th>Crew</th>
                  <th>Availability</th>
                </tr>
              </thead>
              <tbody>
                {s.teams
                  .filter((t) => valid(t.district))
                  .map((t) => (
                    <tr key={t.id}>
                      <td>
                        <strong>{t.name}</strong>
                      </td>
                      <td>{t.district}</td>
                      <td>{t.skill}</td>
                      <td>{t.size}</td>
                      <td>
                        <span
                          className={"soft-tag " + (!busy(t, s) ? "green" : "")}
                        >
                          {busy(t, s) ? "Assigned" : "Available"}
                        </span>
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
          {!s.teams.filter((t) => valid(t.district)).length && (
            <Empty>Register a team to receive dispatch recommendations.</Empty>
          )}
        </section>
      </div>
    );
  if (view === "Relief inventory") {
    const allMoves = redistribution(s),
      moves = allMoves.filter((m) => valid(m.from) || valid(m.to)),
      idle = idleSurplus(s).filter((x) => valid(x.district)),
      stock = s.stock.filter(
        (r) => valid(r.district) && (r.onHand || r.demand),
      );
    return (
      <div className="stack">
        <div className="sub-toolbar">
          {districtSelect}
          <button
            className="btn primary"
            onClick={() => open({ type: "stock" })}
          >
            <Plus size={16} />
            Update inventory
          </button>
        </div>
        <section className="panel">
          <div className="panel-head">
            <div className="head-title">
              <ArrowLeftRight size={19} />
              <h2>Relief redistribution</h2>
            </div>
            <div className="row">
              <span className="soft-tag blue">{moves.length} proposed</span>
              {allMoves.length > 1 && (
                <button
                  className="small-btn"
                  disabled={working}
                  onClick={() => {
                    const units = allMoves.reduce((n, m) => n + m.qty, 0);
                    if (
                      confirm(
                        "Approve all " +
                          allMoves.length +
                          " proposed transfers (" +
                          units +
                          " units) across every district?",
                      )
                    )
                      void act({ type: "transfer-all", key: movesKey(allMoves) }, "All proposed transfers approved.");
                  }}
                >
                  <Check size={14} />
                  Approve all
                </button>
              )}
            </div>
          </div>
          <p className="source-line">
            Units allocated above a district&apos;s recorded requirement are redirected to districts that are short,
            highest-priority incidents first, from the closest donor.
          </p>
          <div className="transfer-cards">
            {moves.map((m) => (
              <div className="move" key={m.from + m.to + m.good}>
                <span className="move-icon">
                  <Package size={20} />
                </span>
                <div>
                  <strong>
                    {m.qty} {m.good.toLowerCase()}
                  </strong>
                  <p>
                    {m.from} <ArrowLeftRight size={12} /> {m.to} · {m.km} km
                  </p>
                  <span className="move-reason">
                    {m.to} short {m.shortfall}
                    {m.priority ? " · priority " + m.priority : ""} · {m.from} surplus {m.surplus}
                  </span>
                </div>
                <button
                  className="small-btn"
                  onClick={() => open({ type: "transfer", move: m })}
                >
                  Review transfer
                </button>
              </div>
            ))}
          </div>
          {!moves.length && (
            <Empty>No matching same-resource surplus and shortfall.</Empty>
          )}
          {idle.length > 0 && (
            <p className="idle-list">
              Unneeded stock with no current shortfall elsewhere:{" "}
              {idle.map((x) => x.surplus + " " + x.good.toLowerCase() + " in " + x.district).join(", ")}.
            </p>
          )}
        </section>
        <section className="panel">
          <div className="panel-head">
            <div className="head-title">
              <Database size={18} />
              <h2>District stock and demand</h2>
            </div>
          </div>
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>District</th>
                  <th>Resource</th>
                  <th>Allocated</th>
                  <th>Required</th>
                  <th>Balance</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {stock.map((r) => (
                  <tr key={r.district + r.good}>
                    <td>
                      <strong>{r.district}</strong>
                    </td>
                    <td>{r.good}</td>
                    <td>{r.onHand}</td>
                    <td>{r.demand}</td>
                    <td>
                      <span
                        className={
                          "soft-tag " + (r.onHand < r.demand ? "red" : "green")
                        }
                      >
                        {r.onHand === r.demand
                          ? "Balanced"
                          : Math.abs(r.onHand - r.demand) +
                            " " +
                            (r.onHand < r.demand ? "short" : "surplus")}
                      </span>
                    </td>
                    <td>
                      <button
                        className="small-btn"
                        onClick={() =>
                          open({
                            type: "stock",
                            district: r.district,
                            good: r.good,
                          })
                        }
                      >
                        Edit
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {!stock.length && (
            <Empty>
              Enter district stock and demand to calculate relief transfers.
            </Empty>
          )}
        </section>
        {s.transfers.length > 0 && (
          <section className="panel">
            <div className="panel-head">
              <h2>Transfer history</h2>
            </div>
            {s.transfers
              .filter((t) => valid(t.from) || valid(t.to))
              .map((t) => (
                <div className="feed-row" key={t.id}>
                  <Check size={16} />
                  <span>
                    <strong>
                      {t.qty} {t.good.toLowerCase()} · {t.from} to {t.to}
                    </strong>
                    <small>{dateTime(t.at)} IST</small>
                  </span>
                </div>
              ))}
          </section>
        )}
      </div>
    );
  }
  if (view === "Weather warnings") {
    const warnings = s.warnings.filter(
      (w) =>
        w.expires > now &&
        (valid(w.district) || w.district === "Regional bulletin"),
    );
    return (
      <div className="stack">
        <div className="sub-toolbar">
          {districtSelect}
          {mode === "live" && (
            <button disabled={working} className="btn" onClick={weather}>
              <RefreshCw size={15} />
              Check official feed
            </button>
          )}
        </div>
        <section className="panel">
          <div className="panel-head">
            <div className="head-title">
              <CloudLightning size={18} />
              <h2>Weather bulletins</h2>
            </div>
            <span className="soft-tag blue">
              {mode === "demo" ? "Exercise data" : "NDMA SACHET"}
            </span>
          </div>
          <div className="source-line">
            {s.weatherStatus}{" "}
            {s.weatherAt > 0 && " · Checked " + dateTime(s.weatherAt) + " IST"}
          </div>
          {warnings.map((w) => (
            <article className="feed-row" key={w.id}>
              <span className="metric-icon weather">
                <CloudLightning size={19} />
              </span>
              <div className="feed-body">
                <div className="feed-title">
                  <strong>{w.title}</strong>
                  <Badge level={w.level} />
                </div>
                <p>
                  <Place district={w.district} /> · {w.source}
                </p>
                <small>
                  Issued {dateTime(w.issued)} · Expires {dateTime(w.expires)}{" "}
                  IST
                </small>
                {w.url && (
                  <a href={w.url} target="_blank" rel="noreferrer">
                    Read official bulletin
                  </a>
                )}
              </div>
            </article>
          ))}
          {!warnings.length && (
            <Empty>
              {s.weatherStatus.startsWith("Connected")
                ? "No current bulletins for this view."
                : "No current bulletins are available in the workspace."}
            </Empty>
          )}
        </section>
      </div>
    );
  }
  const alerts = s.alerts.filter(
    (a) => valid(a.district) || a.district === "All districts",
  );
  return (
    <div className="stack">
      <div className="sub-toolbar">
        {districtSelect}
        <div className="row">
          <button className="btn" onClick={notify}>
            <Bell size={16} />
            {enabled ? "Disable notifications" : "Enable notifications"}
          </button>
          <button
            className="btn primary"
            onClick={() => open({ type: "alert" })}
          >
            <Send size={15} />
            Send alert
          </button>
        </div>
      </div>
      <section className="panel">
        <div className="panel-head">
          <div className="head-title">
            <Radio size={18} />
            <h2>District alert feed</h2>
          </div>
          <span className="count-pill">{alerts.length}</span>
        </div>
        {alerts.map((a) => (
          <article key={a.id} className="feed-row">
            <span className="team-icon">
              <Bell size={18} />
            </span>
            <div className="feed-body">
              <div className="feed-title">
                <strong>{a.title}</strong>
                <Badge level={a.level} />
              </div>
              <p>{a.body}</p>
              <small>
                {a.district} · {dateTime(a.at)} IST
              </small>
            </div>
          </article>
        ))}
        {!alerts.length && (
          <Empty>
            District alerts, confirmed assignments and relief transfers will
            appear here.
          </Empty>
        )}
      </section>
    </div>
  );
}
