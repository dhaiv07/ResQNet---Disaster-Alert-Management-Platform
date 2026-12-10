"use client";
import { useState, useEffect, useRef, useCallback, useMemo } from "react";
import {
  Bell,
  Activity,
  Boxes,
  Check,
  ChevronRight,
  ChevronsUpDown,
  ClipboardList,
  CloudLightning,
  LayoutDashboard,
  LocateFixed,
  Map as MapIcon,
  Plus,
  Radio,
  Siren,
  Waypoints,
  X,
} from "lucide-react";
import {
  distance,
  incidentPosition,
  initial,
  locations,
  type Mode,
  type State,
} from "../lib/response";
import type { StorageKind } from "../lib/workspace";
import { useDeviceLocation } from "../hooks/use-device-location";
import { fetchWorkspace } from "../lib/browser-auth";
import { AlertLog, DispatchBoard, HazardWatch, ist, ReliefBalance, StatusStrip } from "./overview";
import { SituationMap, type MapLayer } from "./situation-map";
import { Operations } from "./operations";
import { WorkflowDialog, type Dialog } from "./workflow-dialog";
import { ProfileMenu } from "./google-sign-in";
import { ScenarioWalkthrough } from "./scenario-walkthrough";
import { AiCopilot } from "./ai-copilot";
const nav = [
  { name: "Overview", I: LayoutDashboard },
  { name: "Earthquake monitor", I: Activity },
  { name: "Situation map", I: MapIcon },
  { name: "Incident reports", I: ClipboardList },
  { name: "Weather warnings", I: CloudLightning },
  { name: "Rescue allocation", I: Waypoints },
  { name: "Relief inventory", I: Boxes },
  { name: "Alert center", I: Bell },
];
const descriptions: Record<string, string> = {
  Overview:
    "Incidents, resources and response priorities across Jammu & Kashmir.",
  "Earthquake monitor":
    "Recorded earthquakes and local impact reports across Jammu & Kashmir.",
  "Situation map":
    "Explore incident, weather and relief layers across Jammu and Kashmir.",
  "Incident reports":
    "Review citizen and control-room reports by district and priority.",
  "Weather warnings":
    "Monitor official bulletins and their district-level impact.",
  "Rescue allocation":
    "Review incident priorities and match available teams to local needs.",
  "Relief inventory":
    "Track district demand and redirect surplus supplies to areas in need.",
  "Alert center": "Send district updates and receive response notifications.",
};
type Snapshot = { state: State; revision: number; storage?: StorageKind; role?: "coordinator" | "citizen" };
/** Radius for "near you" alerts around the device location. */
const NEAR_KM = 25;
const slug = (s: string) => s.toLowerCase().replaceAll(" ", "-");
export default function Dashboard({ start }: { start: number }) {
  const [mode, setMode] = useState<Mode>("demo"),
    [snap, setSnap] = useState<Snapshot>(() => ({
      state: initial("demo", start),
      revision: -1,
    })),
    [now, setNow] = useState(start),
    [view, setView] = useState("Overview"),
    [filter, setFilter] = useState("All districts"),
    [modal, setModal] = useState<Dialog | null>(null),
    [msg, setMsg] = useState(""),
    [toast, t] = useState(""),
    [working, setWorking] = useState(false),
    [online, setOnline] = useState(false),
    [connectionMessage, setConnectionMessage] = useState(""),
    [enabled, se] = useState(false),
    [ready, sr] = useState(false),
    [storage, setStorage] = useState<StorageKind | null>(null),
    [syncedAt, setSyncedAt] = useState(0),
    [locateKey, setLocateKey] = useState(0),
    [dismissedNear, setDismissedNear] = useState<string>(""),
    [workflowOpen, setWorkflowOpen] = useState(false);
  const modeRef = useRef(mode);
  const snapshot = useRef(snap);
  const locking = useRef(false);
  const weatherInFlight = useRef(false);
  const seen = useRef<Set<string> | null>(null);
  const prefs = useRef({ enabled, filter });
  // Keep the latest values available to async callbacks (declared first so it runs first).
  useEffect(() => {
    modeRef.current = mode;
    snapshot.current = snap;
    prefs.current = { enabled, filter };
  });
  const s = snap.state;
  const device = useDeviceLocation();
  const close = () => {
    device.cancel();
    setModal(null);
  };
  const go = (name: string) => {
    close();
    setView(name);
    const hash = "#" + slug(name);
    if (location.hash !== hash) history.pushState(null, "", location.pathname + hash);
    window.scrollTo(0, 0);
  };
  const open = (m: Dialog) => {
    device.cancel();
    setMsg("");
    setModal(m);
  };
  const switchMode = (m: Mode) => {
    if (m === modeRef.current) return;
    modeRef.current = m;
    setMode(m);
    setSnap({ state: initial(m, Date.now()), revision: -1 });
    seen.current = null;
    setOnline(false);
    setConnectionMessage("");
    setFilter("All districts");
    localStorage.setItem("relay:mode", m);
  };
  const locate = () => {
    setMsg("");
    setModal({ type: "location" });
    device.request(({ district, accuracy }) => {
      setLocateKey((k) => k + 1);
      if (!district) return; // Keep the dialog open with the explanation.
      setFilter(district);
      setModal(null);
      t("Location found · " + district + " district (±" + Math.round(accuracy) + " m)");
    });
  };
  useEffect(() => {
    // Browser-only preferences are read once after hydration.
    /* eslint-disable react-hooks/set-state-in-effect */
    if (localStorage.getItem("relay:mode") === "live") switchMode("live");
    const preferred = localStorage.getItem("relay:notifications") === "on";
    se(
      preferred &&
        "Notification" in window &&
        Notification.permission === "granted",
    );
    sr(true);
    /* eslint-enable react-hooks/set-state-in-effect */
    const route = () => {
      const ref = location.hash.slice(1);
      setView(
        ref === "alerts"
          ? "Alert center"
          : nav.find((n) => slug(n.name) === ref)?.name || "Overview",
      );
    };
    route();
    const initialAction = window.setTimeout(() => {
      const params = new URLSearchParams(location.search);
      const district = params.get("district");
      if (district && locations[district]) setFilter(district);
      const action = params.get("action");
      if (action === "report")
        open({
          type: "report",
          kind: params.get("kind") === "Earthquake" ? "Earthquake" : undefined,
        });
      else if (action === "rules" || action === "workspace")
        open({ type: action });
      else if (action === "locate") locate();
      if (action || district)
        history.replaceState(null, "", location.pathname + location.hash);
    }, 0);
    const onNavigate = () => {
      close();
      route();
    };
    window.addEventListener("hashchange", onNavigate);
    const onMessage = (e: MessageEvent) => {
      if (e.data?.view === "Alerts") go("Alert center");
    };
    navigator.serviceWorker?.addEventListener("message", onMessage);
    return () => {
      clearTimeout(initialAction);
      window.removeEventListener("hashchange", onNavigate);
      navigator.serviceWorker?.removeEventListener("message", onMessage);
    };
  }, []);
  const update = useCallback((p: Snapshot, m: Mode) => {
    if (m !== modeRef.current) return;
    setSnap((old) => (old.revision <= p.revision ? p : old));
    if (p.storage) setStorage(p.storage);
    setOnline(true);
    setSyncedAt(Date.now());
    setConnectionMessage("");
    const ids = [
      ...p.state.alerts.map((a) => ({
        id: a.id,
        title: a.title,
        body: a.body,
        district: a.district,
      })),
      ...p.state.warnings
        .filter((w) => w.expires > Date.now())
        .map((w) => ({
          id: w.id,
          title: "Weather warning · " + w.district,
          body: w.title,
          district: w.district,
        })),
    ];
    const prior = seen.current;
    if (prior) {
      const fresh = ids.filter((item) => !prior.has(item.id));
      const relevant = fresh.filter(
        (item) =>
          prefs.current.filter === "All districts" ||
          item.district === "All districts" ||
          item.district === prefs.current.filter,
      );
      // In-app alert for anything new, even without browser notifications.
      if (relevant.length)
        t(
          "New alert · " +
            relevant[0].title +
            (relevant.length > 1 ? " (+" + (relevant.length - 1) + " more)" : ""),
        );
      for (const item of ids) {
        if (prior.has(item.id)) continue;
        prior.add(item.id);
        if (
          prefs.current.filter !== "All districts" &&
          item.district !== "All districts" &&
          item.district !== prefs.current.filter
        )
          continue;
        if (
          prefs.current.enabled &&
          "Notification" in window &&
          Notification.permission === "granted"
        ) {
          const title = (m === "demo" ? "Exercise · " : "") + item.title;
          navigator.serviceWorker?.ready
            .then((sw) =>
              sw.showNotification(title, {
                body: item.body,
                tag: item.id,
                icon: "/favicon.svg",
              }),
            )
            .catch(() => {});
        }
      }
    } else seen.current = new Set(ids.map((x) => x.id));
  }, []);
  const refresh = useCallback(
    async (m: Mode) => {
      try {
        const r = await fetchWorkspace(m);
        if (!r.ok) {
          const problem = await r.json().catch(() => ({})) as { error?: string };
          if (m === modeRef.current && (r.status === 401 || r.status === 403)) {
            setSnap({ state: initial(m, Date.now()), revision: -1 });
          }
          throw Error(problem.error || "Could not connect to the workspace.");
        }
        const p = (await r.json()) as Snapshot & { error?: string };
        update(p, m);
        return p as Snapshot;
      } catch (error) {
        if (m === modeRef.current) {
          setOnline(false);
          setConnectionMessage(error instanceof Error ? error.message : "Could not connect to the workspace.");
        }
        return null;
      }
    },
    [update],
  );
  const weather = async (manual = true, base?: Snapshot) => {
    const m = modeRef.current;
    if (m !== "live") return;
    if (weatherInFlight.current) {
      if (manual) t("Checking the official feeds…");
      return;
    }
    const current = base || snapshot.current;
    if (current.revision < 0) {
      if (manual) t("Waiting for the live workspace connection. Retry once connected.");
      return;
    }
    weatherInFlight.current = true;

    try {
      const r = await fetchWorkspace("live", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type: "weather", revision: current.revision }),
      });
      const p = (await r.json()) as Snapshot & { error?: string };
      if (!r.ok) throw Error(p.error);
      update(p, m);
      if (manual)
        t(
          [p.state.weatherStatus, p.state.seismicStatus]
            .filter(Boolean)
            .join(" · "),
        );
    } catch {
      if (manual) t("Could not refresh the feed. Please try again.");
      await refresh(m);
    } finally {
      weatherInFlight.current = false;
    }
  };
  useEffect(() => {
    if (!ready) return;
    let active = true;
    const tick = async () => {
      setNow(Date.now());
      const p = await refresh(mode);
      if (
        active &&
        p &&
        mode === "live" &&
        Date.now() - p.state.weatherAt > 300000
      )
        void weather(false, p);
    };
    void tick();
    const id = setInterval(tick, 15000);
    return () => {
      active = false;
      clearInterval(id);
    };
  }, [mode, ready, refresh]);
  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => t(""), 6000);
    return () => clearTimeout(id);
  }, [toast]);
  const act = async (a: Record<string, unknown>, success: string) => {
    if (locking.current) {
      setMsg("A workspace update is in progress. Try again in a moment.");
      return false;
    }
    const m = modeRef.current;
    setMsg("");
    setWorking(true);
    locking.current = true;
    try {
      const r = await fetchWorkspace(m, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...a, revision: snapshot.current.revision }),
      });
      const p = (await r.json()) as Snapshot & { error?: string };
      if (!r.ok) {
        await refresh(m);
        throw Error(p.error || "Could not save the change.");
      }
      update(p, m);
      t(success);
      return true;
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "Could not reach the workspace.");
      return false;
    } finally {
      setWorking(false);
      locking.current = false;
    }
  };
  /** Map button: find the device without opening a dialog, then fly to it. */
  const locateOnMap = () => {
    device.request(
      ({ district, accuracy }) => {
        setLocateKey((k) => k + 1);
        t(
          district
            ? "You are in " + district + " district (±" + Math.round(accuracy) + " m)"
            : "Your location is outside Jammu and Kashmir. It is shown on the map.",
        );
      },
      (problem) => t(problem),
    );
  };
  /** Open incidents and warnings close to the device location. */
  const fix = device.fix;
  const nearby = useMemo(() => {
    if (!fix) return [];
    const here: [number, number] = [fix.latitude, fix.longitude];
    const items: { id: string; title: string; body: string; km: number | null; district: string }[] = [];
    for (const i of s.incidents) {
      if (i.status === "Resolved" || i.severity === "Moderate") continue;
      const exact = typeof i.lat === "number";
      const km = distance(here, incidentPosition(i));
      if ((exact && km <= NEAR_KM) || i.district === fix.district)
        items.push({
          id: i.id,
          title: i.title,
          body: i.severity + " " + i.kind.toLowerCase() + " · " + i.district,
          // Without a reported position only the district is known.
          km: exact ? km : null,
          district: i.district,
        });
    }
    for (const w of s.warnings)
      if (w.expires > now && w.level !== "Moderate" && (w.district === fix.district || w.district === "All districts"))
        items.push({ id: w.id, title: w.title, body: w.level + " weather warning · " + w.district, km: null, district: w.district });
    return items.sort((a, b) => (a.km ?? NEAR_KM) - (b.km ?? NEAR_KM));
  }, [fix, s.incidents, s.warnings, now]);
  const nearKey = nearby.map((n) => n.id).join("|");
  const nearNotified = useRef(new Set<string>());
  useEffect(() => {
    const fresh = nearby.filter((n) => !nearNotified.current.has(n.id));
    if (!fresh.length) return;
    fresh.forEach((n) => nearNotified.current.add(n.id));
    if (prefs.current.enabled && "Notification" in window && Notification.permission === "granted")
      navigator.serviceWorker?.ready
        .then((sw) =>
          sw.showNotification((mode === "demo" ? "Exercise · " : "") + "Near you · " + fresh[0].title, {
            body: fresh[0].body + (fresh.length > 1 ? " · +" + (fresh.length - 1) + " more nearby" : ""),
            tag: "near-" + fresh[0].id,
            icon: "/favicon.svg",
          }),
        )
        .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nearKey]);
  const notify = async () => {
    if (enabled) {
      se(false);
      localStorage.setItem("relay:notifications", "off");
      t("Browser notifications disabled.");
      return;
    }
    if (!("Notification" in window) || !("serviceWorker" in navigator)) {
      t("This browser supports alerts in the alert center only.");
      return;
    }
    try {
      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        t(
          "Allow notifications in browser settings to receive district alerts.",
        );
        return;
      }
      await navigator.serviceWorker.register("/notifications.js");
      se(true);
      localStorage.setItem("relay:notifications", "on");
      t("Browser notifications enabled while this workspace is open.");
    } catch {
      t("Notifications are unavailable in this browser context.");
    }
  };
  const onIncident = (i: { id: string }) =>
    open({ type: "incident", id: i.id });
  const onDistrict = (d: string, l: MapLayer) => {
    setFilter(d);
    go(
      l === "Seismic"
        ? "Earthquake monitor"
        : l === "Weather"
          ? "Weather warnings"
          : "Relief inventory",
    );
  };
  const map = (
    <SituationMap
      s={s}
      filter={filter}
      setFilter={setFilter}
      onIncident={onIncident}
      onDistrict={onDistrict}
      now={now}
      position={device.fix}
      onLocate={locateOnMap}
      locating={device.pending}
      locateKey={locateKey}
      large={view === "Situation map"}
    />
  );
  return (
    <div className="app-shell ops-red">
      <AiCopilot key={mode} mode={mode} />
      <div className="main-shell">
        <header className="topbar">
          <div className="crumb">
            <a href="/console#overview" className="workspace-word">
              Workspace
            </a>
            <ChevronRight size={13} />
            <b>{view}</b>
          </div>
          <div className="top-right">
            <button
              className={
                "connection workspace-status " +
                (mode === "demo" ? "exercise" : online ? "online" : "")
              }
              onClick={() => open({ type: "workspace" })}
              title="Switch workspace"
            >
              <i />
              {online
                ? mode === "demo"
                  ? "Exercise mode"
                  : "Live workspace"
                : snap.revision < 0
                  ? "Connecting"
                  : "Offline"}
              <ChevronsUpDown size={12} />
            </button>
            <span className="top-sep" />
            <button
              className="bell-btn"
              aria-label="Open alert center"
              onClick={() => go("Alert center")}
            >
              <Bell size={18} />
              {s.alerts.length > 0 && <i />}
            </button>
            <ProfileMenu variant="console" onWorkspace={() => open({ type: "workspace" })} />
          </div>
        </header>
        <main>
          {connectionMessage && <p className="error-msg" role="status">{connectionMessage}</p>}
          {nearby.length > 0 && dismissedNear !== nearKey && (
            <div className="near-banner" role="alert">
              <Siren size={22} />
              <div>
                <strong>
                  {nearby.length} active alert{nearby.length > 1 ? "s" : ""} near your location
                </strong>
                <p>
                  {nearby
                    .slice(0, 2)
                    .map((n) => n.title + (n.km !== null ? " (" + Math.round(n.km) + " km away)" : " (" + n.district + ")"))
                    .join(" · ")}
                  {nearby.length > 2 ? " · +" + (nearby.length - 2) + " more" : ""}
                </p>
              </div>
              <div className="row">
                <button className="btn" onClick={() => go("Situation map")}>
                  View on map
                </button>
                <button className="icon-btn" aria-label="Dismiss nearby alerts" onClick={() => setDismissedNear(nearKey)}>
                  <X size={16} />
                </button>
              </div>
            </div>
          )}
          {mode === "demo" && (
            <div className="exercise-band" role="note">
              <span>
                <b>Exercise</b> Sample incidents for training. Nothing here is a real event.
              </span>
              <button onClick={() => open({ type: "workspace" })}>Switch workspace</button>
            </div>
          )}
          <div className="page-heading">
            <div>
              <h1>{view === "Overview" ? "Jammu & Kashmir operations" : view}</h1>
              {view === "Overview" ? (
                <p className="ops-meta">
                  <span>20 districts</span>
                  <span>{ist(now)} IST</span>
                  <span className={online ? "synced" : "stale"}>
                    {online && syncedAt ? "Synced " + ist(syncedAt, true) : snap.revision < 0 ? "Connecting…" : "Not synced"}
                  </span>
                </p>
              ) : (
                <p>{descriptions[view]}</p>
              )}
            </div>
            <div className="heading-actions">
              <button
                className={"btn" + (workflowOpen ? " active-toggle" : "")}
                onClick={() => setWorkflowOpen((v) => !v)}
              >
                <Waypoints size={16} />
                {workflowOpen ? "Hide workflow" : "5-step workflow"}
              </button>
              <button className="btn locate" title="Get current location" onClick={locate}>
                <LocateFixed size={16} />
                Locate me
              </button>
              <button
                className="btn primary"
                onClick={() => open({ type: "report" })}
              >
                <Plus size={17} />
                Report incident
              </button>
            </div>
          </div>
          {workflowOpen && (
            <ScenarioWalkthrough
              s={s}
              now={now}
              mode={mode}
              storage={storage}
              filter={filter}
              setFilter={setFilter}
              open={open}
              go={go}
              act={act}
              working={working}
              close={() => setWorkflowOpen(false)}
            />
          )}
          {view === "Overview" ? (
            <>
              <StatusStrip s={s} now={now} go={go} />
              <div className="ops-grid">
                {map}
                <DispatchBoard s={s} now={now} go={go} open={onIncident} />
              </div>
              <div className="ops-lower">
                <ReliefBalance s={s} go={go} />
                <AlertLog s={s} go={go} />
                <HazardWatch s={s} now={now} go={go} />
              </div>
            </>
          ) : view === "Situation map" ? (
            <div className="large-map">{map}</div>
          ) : (
            <Operations
              key={view + mode}
              view={view}
              s={s}
              now={now}
              filter={filter}
              setFilter={setFilter}
              open={open}
              go={go}
              mode={mode}
              weather={() => weather()}
              notify={notify}
              enabled={enabled}
              working={working}
              act={act}
            />
          )}
          <footer>
            <span>
              <Radio size={13} />
              RESQNET · {mode === "demo" ? "exercise workspace" : "live workspace"}
            </span>
            <span className="storage-line">
              {storage === "supabase"
                ? "Shared database: Supabase"
                : storage === "memory"
                  ? "Temporary memory storage. Connect Supabase in Vercel to keep data."
                  : storage === "local-file"
                    ? "Local storage (.data/workspaces.json). Add Supabase keys to .env.local to share data."
                    : ""}
            </span>
          </footer>
        </main>
      </div>
      {modal && (
        <WorkflowDialog
          key={modal.type + (modal.id || "")}
          m={modal}
          s={s}
          now={now}
          mode={mode}
          coordinator={snap.role === "coordinator"}
          changeMode={switchMode}
          district={filter}
          pickDistrict={setFilter}
          close={close}
          act={act}
          working={working}
          message={msg}
          locationStatus={device.status}
          locating={device.pending}
          locate={locate}
          fix={device.fix}
          requestFix={(done) => device.request(done)}
        />
      )}{" "}
      {toast && (
        <div className="toast" role="status">
          <Check size={16} />
          {toast}
          <button onClick={() => t("")} aria-label="Dismiss">
            <X size={14} />
          </button>
        </div>
      )}
    </div>
  );
}
