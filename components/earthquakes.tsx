import { Activity, Plus, RefreshCw } from "lucide-react";
import { dateTime, Empty } from "./shared";
import { districts, type State } from "../lib/response";
import type { Dialog } from "./workflow-dialog";
export function Earthquakes({
  s,
  now,
  filter,
  setFilter,
  mode,
  open,
  weather,
}: {
  s: State;
  now: number;
  filter: string;
  setFilter: (d: string) => void;
  mode: string;
  open: (m: Dialog) => void;
  weather: () => void;
}) {
  const entries = (s.earthquakes || []).filter(
    (e) =>
      e.at >= now - 7 * 86400000 &&
      (filter === "All districts" || filter === e.district),
  );
  return (
    <div className="stack">
      <div className="sub-toolbar">
        <select
          aria-label="Filter earthquakes by district"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
        >
          {["All districts", ...districts].map((d) => (
            <option key={d}>{d}</option>
          ))}
        </select>
        <div className="row">
          {mode === "live" && (
            <button className="btn" onClick={weather}>
              <RefreshCw size={15} />
              Check feeds
            </button>
          )}
          <button
            className="btn primary"
            onClick={() => open({ type: "report", kind: "Earthquake" })}
          >
            <Plus size={15} />
            Report local impact
          </button>
        </div>
      </div>
      <section className="panel">
        <div className="panel-head">
          <div className="head-title">
            <Activity size={19} />
            <h2>Recorded earthquakes</h2>
          </div>
          <span className="soft-tag">
            {mode === "demo" ? "Exercise data" : "USGS · past 7 days"}
          </span>
        </div>
        <div className="source-line">
          {s.seismicStatus || "Waiting for the first catalogue check."}
          {mode === "live" &&
            s.weatherAt > 0 &&
            " · Checked " + dateTime(s.weatherAt) + " IST"}
        </div>
        {entries.length ? (
          <div className="seismic-events">
            {entries.map((e) => (
              <article key={e.id} className="seismic-event">
                <h3>
                  M {e.mag?.toFixed(1) ?? "unavailable"} · {e.district}
                </h3>
                <p>
                  {dateTime(e.at)} IST · {e.depth.toFixed(1)} km depth
                </p>
                <small>
                  Epicentre {e.lat.toFixed(3)}° N, {e.lon.toFixed(3)}° E
                </small>
                {e.url && (
                  <a href={e.url} rel="noreferrer" target="_blank">
                    Read USGS event record
                  </a>
                )}
                <button
                  className="btn"
                  onClick={() =>
                    open({
                      type: "report",
                      district: e.district,
                      kind: "Earthquake",
                    })
                  }
                >
                  Report district impact
                </button>
              </article>
            ))}
          </div>
        ) : (
          <Empty>
            {s.seismicStatus?.startsWith("Connected")
              ? "The catalogue contains no events in the selected districts for the past seven days."
              : "No recent observations are available in this view."}
          </Empty>
        )}
      </section>
    </div>
  );
}
