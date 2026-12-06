"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import type * as LT from "leaflet";
import {
  Check,
  Crosshair,
  Layers,
  LocateFixed,
  Map as MapIcon,
  MapPin,
  Maximize,
  Minimize,
  Minus,
  Plus,
  RotateCcw,
} from "lucide-react";
import {
  busy,
  districts,
  incidentPosition,
  locations,
  redistribution,
  score,
  type Incident,
  type Level,
  type State,
} from "../lib/response";
import { districtBoundaries } from "../lib/geography";
import type { DeviceFix } from "../hooks/use-device-location";

export type MapLayer = "Combined" | "Incidents" | "Weather" | "Inventory" | "Seismic" | "Teams";
type Basemap = "Streets" | "Satellite" | "Terrain" | "Offline";

const layers: MapLayer[] = ["Combined", "Incidents", "Weather", "Inventory", "Seismic", "Teams"];
const basemaps: Basemap[] = ["Streets", "Satellite", "Terrain", "Offline"];
const colors: Record<Level, string> = { Critical: "#e94b54", High: "#e78b2a", Moderate: "#4185cf" };
const rank: Record<Level, number> = { Critical: 0, High: 1, Moderate: 2 };

/* Icon bodies from lucide (ISC licence), inlined so markers are plain HTML. */
const icon = {
  Flood: '<path d="M2 12q2.5 2 5 0t5 0 5 0 5 0"/><path d="M2 19q2.5 2 5 0t5 0 5 0 5 0"/><path d="M2 5q2.5 2 5 0t5 0 5 0 5 0"/>',
  Earthquake:
    '<path d="M22 12h-2.48a2 2 0 0 0-1.93 1.46l-2.35 8.36a.25.25 0 0 1-.48 0L9.24 2.18a.25.25 0 0 0-.48 0l-2.35 8.36A2 2 0 0 1 4.49 12H2"/>',
  Landslide: '<path d="m8 3 4 8 5-5 5 15H2L8 3z"/><path d="M4.14 15.08c2.62-1.57 5.24-1.43 7.86.42 2.74 1.94 5.49 2 8.23.19"/>',
  Medical:
    '<path d="M2 9.5a5.5 5.5 0 0 1 9.591-3.676.56.56 0 0 0 .818 0A5.49 5.49 0 0 1 22 9.5c0 2.29-1.5 4-3 5.5l-5.492 5.313a2 2 0 0 1-3 .019L5 15c-1.5-1.5-3-3.2-3-5.5"/><path d="M3.22 13H9.5l.5-1 2 4.5 2-7 1.5 3.5h5.27"/>',
  Snow: '<path d="M4 14.899A7 7 0 1 1 15.71 8h1.79a4.5 4.5 0 0 1 2.5 8.242"/><path d="M8 15h.01"/><path d="M8 19h.01"/><path d="M12 17h.01"/><path d="M12 21h.01"/><path d="M16 15h.01"/><path d="M16 19h.01"/>',
  Supply:
    '<path d="M11 21.73a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73z"/><path d="M12 22V12"/><polyline points="3.29 7 12 12 20.71 7"/><path d="m7.5 4.27 9 5.15"/>',
  Weather: '<path d="M6 16.326A7 7 0 1 1 15.71 8h1.79a4.5 4.5 0 0 1 .5 8.973"/><path d="m13 12-3 5h4l-3 5"/>',
  Depot:
    '<path d="M18 21V10a1 1 0 0 0-1-1H7a1 1 0 0 0-1 1v11"/><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V8a2 2 0 0 1 1.132-1.803l7.95-3.974a2 2 0 0 1 1.837 0l7.948 3.974A2 2 0 0 1 22 8z"/><path d="M6 13h12"/><path d="M6 17h12"/>',
  Team: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><path d="M16 3.128a4 4 0 0 1 0 7.744"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><circle cx="9" cy="7" r="4"/>',
};
const svg = (body: string, size = 15) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
const esc = (v: unknown) =>
  String(v).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

const tiles: Record<Exclude<Basemap, "Offline">, { url: string; options: LT.TileLayerOptions }[]> = {
  Streets: [
    {
      url: "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
      options: {
        maxZoom: 19,
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
      },
    },
  ],
  Satellite: [
    {
      url: "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
      options: {
        maxZoom: 19,
        maxNativeZoom: 18,
        attribution: "Imagery &copy; Esri, Maxar, Earthstar Geographics",
      },
    },
    {
      url: "https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}",
      options: { maxZoom: 19, maxNativeZoom: 18, attribution: "Labels &copy; Esri" },
    },
  ],
  Terrain: [
    {
      url: "https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png",
      options: {
        maxZoom: 17,
        subdomains: "abc",
        attribution:
          'Map data &copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>, SRTM · Style &copy; <a href="https://opentopomap.org">OpenTopoMap</a> (CC-BY-SA)',
      },
    },
  ],
};
/** Bundled shaded-relief raster (equirectangular) used when tile servers are unreachable. */
const OFFLINE_BOUNDS: LT.LatLngBoundsExpression = [
  [31.8, 71.8],
  [35.4, 77.8],
];

type Props = {
  s: State;
  filter: string;
  setFilter: (s: string) => void;
  onIncident: (i: Incident) => void;
  onDistrict: (d: string, layer: MapLayer) => void;
  now: number;
  position: DeviceFix | null;
  onLocate: () => void;
  locating: boolean;
  /** Increments after each successful "Locate me" so the map flies to the fix. */
  locateKey: number;
  large?: boolean;
};

export function SituationMap(props: Props) {
  const { s, filter, setFilter, now, position, onLocate, locating, locateKey, large = false } = props;
  const [full, setFull] = useState(false),
    [layer, setLayer] = useState<MapLayer>("Combined"),
    [basemap, setBasemap] = useState<Basemap>("Streets"),
    [menu, setMenu] = useState<"" | "layers" | "base">(""),
    [ready, setReady] = useState(false),
    [notice, setNotice] = useState(""),
    [hint, setHint] = useState(false),
    [zoom, setZoom] = useState(8);
  const host = useRef<HTMLDivElement>(null);
  const L = useRef<typeof LT | null>(null);
  const map = useRef<LT.Map | null>(null);
  const base = useRef<LT.Layer[]>([]);
  const overlay = useRef<LT.LayerGroup | null>(null);
  const labels = useRef<LT.LayerGroup | null>(null);
  const boundaries = useRef<LT.GeoJSON | null>(null);
  const you = useRef<{ dot: LT.Marker; ring: LT.Circle } | null>(null);
  const latest = useRef(props);
  const layerRef = useRef(layer);
  // Event handlers inside Leaflet read the newest props through these refs.
  useEffect(() => {
    latest.current = props;
    layerRef.current = layer;
  });
  const largeView = large || full;

  /* ---------- create the map once ---------- */
  useEffect(() => {
    let cancelled = false;
    let instance: LT.Map | undefined;
    let observer: ResizeObserver | undefined;
    import("leaflet").then((mod) => {
      const leaflet = ((mod as unknown as { default?: typeof LT }).default ?? mod) as typeof LT;
      if (cancelled || !host.current) return;
      L.current = leaflet;
      instance = leaflet.map(host.current, {
        zoomControl: false,
        minZoom: 3,
        maxZoom: 19,
        zoomSnap: 0.5,
        worldCopyJump: true,
        attributionControl: true,
      });
      // Keep popups clear of the floating map controls.
      leaflet.Popup.mergeOptions({ autoPanPaddingTopLeft: leaflet.point(60, 64), autoPanPaddingBottomRight: leaflet.point(20, 40) });
      instance.attributionControl.setPrefix('<a href="https://leafletjs.com">Leaflet</a>');
      leaflet.control.scale({ imperial: false, position: "bottomleft" }).addTo(instance);
      boundaries.current = leaflet
        .geoJSON(districtBoundaries as unknown as GeoJSON.FeatureCollection, {
          style: () => ({ color: "#304a6b", weight: 1.2, opacity: 0.75, fillOpacity: 0.04, fillColor: "#304a6b" }),
          onEachFeature: (feature, polygon) => {
            const name = (feature.properties as { name: string }).name;
            polygon.on("click", (e: LT.LeafletMouseEvent) => {
              leaflet.popup({ maxWidth: 280 }).setLatLng(e.latlng).setContent(districtPopup(name, latest.current.s, latest.current.now)).openOn(instance!);
            });
            polygon.on("mouseover", () => (polygon as LT.Path).setStyle({ weight: 2.6, opacity: 1 }));
            polygon.on("mouseout", () => styleDistricts(boundaries.current, latest.current, layerRef.current));
          },
        })
        .addTo(instance);
      instance.fitBounds(boundaries.current.getBounds(), { padding: [12, 12] });
      overlay.current = leaflet.layerGroup().addTo(instance);
      labels.current = leaflet.layerGroup();
      for (const d of districts)
        leaflet
          .marker(locations[d], {
            interactive: false,
            keyboard: false,
            icon: leaflet.divIcon({ className: "rq-district-label", html: esc(d), iconSize: undefined }),
          })
          .addTo(labels.current);
      const syncLabels = () => {
        const z = instance!.getZoom();
        setZoom(z);
        if (z >= 8 && z < 11) labels.current!.addTo(instance!);
        else labels.current!.remove();
      };
      instance.on("zoomend", syncLabels);
      syncLabels();
      // Popup buttons are plain HTML; route their clicks back into React.
      instance.getContainer().addEventListener("click", (e) => {
        const target = (e.target as HTMLElement).closest<HTMLElement>("[data-act]");
        if (!target) return;
        const { act, id, district } = target.dataset;
        const current = latest.current;
        instance!.closePopup();
        if (act === "incident") {
          const incident = current.s.incidents.find((i) => i.id === id);
          if (incident) current.onIncident(incident);
        } else if (act === "focus" && district) current.setFilter(district);
        else if (district) current.onDistrict(district, act as MapLayer);
      });
      observer = new ResizeObserver(() => instance?.invalidateSize());
      observer.observe(host.current);
      map.current = instance;
      setReady(true);
    });
    return () => {
      cancelled = true;
      observer?.disconnect();
      instance?.remove();
      map.current = null;
      overlay.current = null;
      boundaries.current = null;
      you.current = null;
      base.current = [];
      setReady(false);
    };
  }, []);

  /* ---------- scroll-wheel zoom: always in large views, after a click in compact ones ---------- */
  useEffect(() => {
    const m = map.current;
    if (!ready || !m) return;
    if (largeView) {
      m.scrollWheelZoom.enable();
      return;
    }
    m.scrollWheelZoom.disable();
    const el = m.getContainer();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const enable = () => {
      m.scrollWheelZoom.enable();
      setHint(false);
    };
    const disable = () => m.scrollWheelZoom.disable();
    const wheel = () => {
      if (m.scrollWheelZoom.enabled()) return;
      setHint(true);
      clearTimeout(timer);
      timer = setTimeout(() => setHint(false), 1600);
    };
    m.on("click", enable);
    m.on("focus", enable);
    el.addEventListener("mouseleave", disable);
    el.addEventListener("wheel", wheel, { passive: true });
    return () => {
      clearTimeout(timer);
      m.off("click", enable);
      m.off("focus", enable);
      el.removeEventListener("mouseleave", disable);
      el.removeEventListener("wheel", wheel);
    };
  }, [ready, largeView]);

  /* ---------- base map ---------- */
  useEffect(() => {
    const m = map.current,
      leaflet = L.current;
    if (!ready || !m || !leaflet) return;
    base.current.forEach((l) => l.remove());
    if (basemap === "Offline") {
      base.current = [leaflet.imageOverlay("/map/terrain.webp", OFFLINE_BOUNDS, { attribution: "Terrain · Mapzen Terrarium (AWS Open Data)" }).addTo(m)];
      m.setMaxZoom(13);
      return;
    }
    let loaded = 0,
      failed = 0;
    base.current = tiles[basemap].map(({ url, options }) => {
      const layer = leaflet.tileLayer(url, { crossOrigin: true, ...options });
      layer.on("tileload", () => loaded++);
      layer.on("tileerror", () => {
        failed++;
        if (failed >= 6 && loaded === 0) {
          setNotice("Online map tiles are unavailable. Showing the bundled terrain map.");
          setBasemap("Offline");
        }
      });
      return layer.addTo(m);
    });
    base.current.forEach((l) => (l as LT.TileLayer).bringToBack());
    m.setMaxZoom(tiles[basemap][0].options.maxZoom ?? 19);
  }, [ready, basemap]);

  /* ---------- district outlines ---------- */
  const activeWarnings = useMemo(() => s.warnings.filter((w) => w.expires > now && w.issued <= now), [s.warnings, now]);
  const warningKey = activeWarnings.map((w) => w.id + w.level).join("|");
  useEffect(() => {
    if (ready) styleDistricts(boundaries.current, { s, now, filter }, layer);
    // Restyle only when the visible inputs change, not on every 15 s refresh.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, filter, layer, warningKey]);

  /* ---------- markers (rebuilt only when their content changes) ---------- */
  const moves = useMemo(() => redistribution(s), [s]);
  const signature = useMemo(
    () =>
      JSON.stringify([
        layer,
        s.incidents.filter((i) => i.status !== "Resolved").map((i) => [i.id, i.status, i.severity, i.lat, i.lon, score(i, s)]),
        warningKey,
        s.stock.map((x) => [x.onHand, x.demand]),
        (s.earthquakes || []).filter((e) => e.at >= now - 7 * 86400000).map((e) => e.id),
        s.teams.map((t) => [t.id, busy(t, s)]),
        moves.map((m) => [m.from, m.to, m.good, m.qty]),
      ]),
    [layer, s, warningKey, now, moves],
  );
  useEffect(() => {
    const group = overlay.current,
      leaflet = L.current;
    if (!ready || !group || !leaflet) return;
    group.clearLayers();
    const show = (l: MapLayer) => layer === l || layer === "Combined";
    /** Incident marker: the priority score itself, coloured by severity; hollow once a team is assigned. */
    const scoreIcon = (value: number, color: string, assigned: boolean, label: string) =>
      leaflet.divIcon({
        className: "rq-score-wrap",
        html: `<span class="rq-score${assigned ? " assigned" : ""}" style="--pin:${color}" aria-label="${esc(label)}">${value}</span>`,
        iconSize: [30, 30],
        iconAnchor: [15, 15],
        popupAnchor: [0, -14],
        tooltipAnchor: [0, -16],
      });
    const badge = (color: string, body: string, label: string) =>
      leaflet.divIcon({
        className: "rq-badge-wrap",
        html: `<span class="rq-badge" style="--pin:${color}" aria-label="${esc(label)}">${svg(body, 13)}</span>`,
        iconSize: [24, 24],
        iconAnchor: [12, 12],
        popupAnchor: [0, -12],
      });
    const nudge = ([lat, lon]: [number, number], k: number, r = 0.035): [number, number] => {
      if (!k) return [lat, lon];
      const angle = k * 2.399963;
      return [lat + r * Math.sqrt(k) * Math.sin(angle), lon + r * 1.2 * Math.sqrt(k) * Math.cos(angle)];
    };

    if (show("Incidents")) {
      const perDistrict = new Map<string, number>();
      s.incidents
        .filter((i) => i.status !== "Resolved")
        .sort((a, b) => rank[a.severity] - rank[b.severity])
        .forEach((i) => {
          const exact = typeof i.lat === "number";
          const k = exact ? 0 : perDistrict.get(i.district) || 0;
          if (!exact) perDistrict.set(i.district, k + 1);
          const where = exact ? incidentPosition(i) : nudge(locations[i.district], k, 0.05);
          const team = i.status === "Assigned" ? s.teams.find((t) => t.id === i.team) : undefined;
          const priority = score(i, s);
          leaflet
            .marker(where, {
              icon: scoreIcon(priority, colors[i.severity], i.status === "Assigned", i.title),
              riseOnHover: true,
              zIndexOffset: priority * 10,
            })
            .bindTooltip(esc(i.title) + " · " + esc(i.district), { direction: "top", className: "rq-tip" })
            .bindPopup(
              `<div class="rq-pop"><span class="rq-pop-eyebrow" style="color:${colors[i.severity]}">${svg(icon[i.kind], 13)} ${esc(i.severity)} · ${esc(i.kind)}</span>
              <strong>${esc(i.title)}</strong>
              <p>${esc(i.district)} · ${esc(i.people.toLocaleString("en-IN"))} people · priority ${priority}/100</p>
              <p class="rq-pop-muted">${esc(i.status)}${team ? " · " + esc(team.name) : ""}${exact ? " · reported location" : " · district area"}</p>
              <button data-act="incident" data-id="${esc(i.id)}">Review incident</button></div>`,
            )
            .addTo(group);
        });
    }
    // In the combined view warnings are shown as tinted districts only, to keep the map readable.
    if (layer === "Weather") {
      const shown = new Set<string>();
      for (const w of [...activeWarnings].sort((a, b) => rank[a.level] - rank[b.level])) {
        if (!locations[w.district] || shown.has(w.district)) continue;
        shown.add(w.district);
        const [lat, lon] = locations[w.district];
        leaflet
          .marker([lat + 0.05, lon - 0.07], { icon: badge(colors[w.level], icon.Weather, "Weather warning"), title: "Weather warning · " + w.district })
          .bindPopup(
            `<div class="rq-pop"><span class="rq-pop-eyebrow" style="color:${colors[w.level]}">${esc(w.level)} weather warning</span>
            <strong>${esc(w.title)}</strong><p>${esc(w.district)} · ${esc(w.source)}</p>
            <button data-act="Weather" data-district="${esc(w.district)}">Open weather warnings</button></div>`,
          )
          .addTo(group);
      }
    }
    if (layer === "Inventory") {
      for (const d of districts) {
        const rows = s.stock.filter((r) => r.district === d && (r.onHand || r.demand));
        if (!rows.length) continue;
        const short = rows.some((r) => r.onHand < r.demand),
          surplus = rows.some((r) => r.onHand > r.demand);
        const color = short ? "#c8102e" : surplus ? "#258973" : "#5b6b80";
        const [lat, lon] = locations[d];
        const at: [number, number] = [lat, lon];
        leaflet
          .marker(at, { icon: badge(color, icon.Depot, "Relief depot"), title: "Relief stock · " + d })
          .bindPopup(
            `<div class="rq-pop"><span class="rq-pop-eyebrow">Relief depot</span><strong>${esc(d)}</strong>
            <table>${rows
              .map(
                (r) =>
                  `<tr><td>${esc(r.good)}</td><td>${r.onHand}/${r.demand}</td><td class="${r.onHand < r.demand ? "short" : r.onHand > r.demand ? "surplus" : ""}">${
                    r.onHand === r.demand ? "balanced" : Math.abs(r.onHand - r.demand) + (r.onHand < r.demand ? " short" : " surplus")
                  }</td></tr>`,
              )
              .join("")}</table>
            <button data-act="Inventory" data-district="${esc(d)}">Open relief inventory</button></div>`,
          )
          .addTo(group);
      }
      if (layer === "Inventory")
        for (const m of moves) {
          const line = leaflet
            .polyline([locations[m.from], locations[m.to]], {
              color: "#1f7a64",
              weight: 2 + Math.min(5, m.qty / 60),
              opacity: 0.85,
              dashArray: "8 6",
            })
            .bindTooltip(`${m.qty} ${esc(m.good.toLowerCase())}: ${esc(m.from)} → ${esc(m.to)} (${m.km} km)`, { sticky: true })
            .addTo(group);
          void line;
          leaflet
            .circleMarker(locations[m.to], { radius: 5, color: "#1f7a64", fillColor: "#fff", fillOpacity: 1, weight: 3 })
            .addTo(group);
        }
    }
    if (show("Seismic"))
      for (const e of (s.earthquakes || []).filter((e) => e.at >= now - 7 * 86400000))
        leaflet
          .circleMarker([e.lat, e.lon], {
            radius: 7 + Math.max(0, (e.mag ?? 3) - 2) * 3,
            color: "#b12440",
            weight: 2,
            fillColor: "#b12440",
            fillOpacity: 0.35,
          })
          .bindPopup(
            `<div class="rq-pop"><span class="rq-pop-eyebrow" style="color:#b12440">Recorded earthquake</span>
            <strong>M ${e.mag?.toFixed(1) ?? "n/a"} · ${esc(e.district)}</strong>
            <p>${e.depth.toFixed(1)} km deep · ${new Date(e.at).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })} IST</p>
            <button data-act="Seismic" data-district="${esc(e.district)}">Open earthquake monitor</button></div>`,
          )
          .addTo(group);
    if (layer === "Teams") {
      const perDistrict = new Map<string, number>();
      for (const t of s.teams) {
        const k = perDistrict.get(t.district) || 0;
        perDistrict.set(t.district, k + 1);
        const engaged = busy(t, s);
        leaflet
          .marker(nudge(locations[t.district], k, 0.03), {
            icon: badge(engaged ? "#7b8794" : "#258973", icon.Team, t.name),
            title: t.name,
          })
          .bindPopup(
            `<div class="rq-pop"><span class="rq-pop-eyebrow">${engaged ? "Assigned" : "Available"} team</span><strong>${esc(t.name)}</strong>
            <p>${esc(t.skill)} · ${t.size} crew · based in ${esc(t.district)}</p></div>`,
          )
          .addTo(group);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, signature]);

  /* ---------- you are here ---------- */
  useEffect(() => {
    const m = map.current,
      leaflet = L.current;
    if (!ready || !m || !leaflet) return;
    if (!position) {
      you.current?.dot.remove();
      you.current?.ring.remove();
      you.current = null;
      return;
    }
    const at: [number, number] = [position.latitude, position.longitude];
    const label = `<div class="rq-pop"><span class="rq-pop-eyebrow" style="color:#356fe7">You are here</span>
      <strong>${position.district ? esc(position.district) + " district" : "Outside the mapped districts"}</strong>
      <p>${position.latitude.toFixed(5)}, ${position.longitude.toFixed(5)} · ±${Math.round(position.accuracy)} m</p></div>`;
    if (!you.current) {
      you.current = {
        ring: leaflet
          .circle(at, { radius: position.accuracy, color: "#356fe7", weight: 1, fillColor: "#356fe7", fillOpacity: 0.12, interactive: false })
          .addTo(m),
        dot: leaflet
          .marker(at, {
            icon: leaflet.divIcon({ className: "rq-you-wrap", html: '<span class="rq-you"></span>', iconSize: [22, 22], iconAnchor: [11, 11] }),
            zIndexOffset: 2000,
            title: "Your location",
          })
          .bindPopup(label)
          .addTo(m),
      };
    } else {
      you.current.ring.setLatLng(at).setRadius(position.accuracy);
      you.current.dot.setLatLng(at).setPopupContent(label);
    }
  }, [ready, position]);

  const flyToYou = () => {
    const m = map.current,
      p = latest.current.position;
    if (!m || !p) return;
    m.flyTo([p.latitude, p.longitude], Math.max(m.getZoom(), 16), { duration: 1.2 });
  };

  /* ---------- district focus ---------- */
  useEffect(() => {
    const m = map.current,
      geo = boundaries.current;
    if (!ready || !m || !geo) return;
    if (filter === "All districts") {
      m.flyToBounds(geo.getBounds(), { padding: [12, 12], duration: 0.8 });
      return;
    }
    geo.eachLayer((l) => {
      const polygon = l as LT.Polygon & { feature?: GeoJSON.Feature };
      if ((polygon.feature?.properties as { name: string } | undefined)?.name === filter)
        m.flyToBounds(polygon.getBounds(), { padding: [24, 24], duration: 0.8, maxZoom: 11 });
    });
  }, [ready, filter]);

  // Runs after the district focus above, so "Locate me" wins over the district outline.
  useEffect(() => {
    if (ready && locateKey) flyToYou();
  }, [ready, locateKey]);
  useEffect(() => {
    if (!full) return;
    const key = (e: KeyboardEvent) => e.key === "Escape" && setFull(false);
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [full]);
  useEffect(() => {
    if (!notice) return;
    const id = setTimeout(() => setNotice(""), 8000);
    return () => clearTimeout(id);
  }, [notice]);

  const zoomBy = (d: number) => map.current?.setZoom((map.current.getZoom() || 8) + d);
  const legend =
    layer === "Seismic"
      ? [["#b12440", "Recorded epicentre (size = magnitude)"]]
      : layer === "Inventory"
        ? [
            ["#c8102e", "Shortfall"],
            ["#258973", "Surplus"],
            ["#1f7a64", "Proposed redirection"],
          ]
        : layer === "Teams"
          ? [
              ["#258973", "Available team"],
              ["#7b8794", "Assigned team"],
            ]
          : [
              ...Object.entries(colors).map(([label, col]) => [col, label]),
              ["transparent", "Number = priority score · hollow = team assigned"],
            ];

  return (
    <section className={"panel map-panel " + (full ? "map-full" : "")} aria-label="District situation map">
      <div className="panel-head">
        <div className="head-title">
          <MapIcon size={18} />
          <h2>Situation map</h2>
        </div>
        <div className="row compact">
          <select aria-label="Map district" value={filter} onChange={(e) => setFilter(e.target.value)}>
            <option>All districts</option>
            {districts.map((d) => (
              <option key={d}>{d}</option>
            ))}
          </select>
          <button aria-label={full ? "Close expanded map" : "Expand map"} className="icon-btn" onClick={() => setFull(!full)}>
            {full ? <Minimize size={16} /> : <Maximize size={16} />}
          </button>
        </div>
      </div>
      <div className="map-view leaflet-host-wrap">
        <div ref={host} className={"leaflet-host base-" + basemap.toLowerCase()} role="application" aria-label="Interactive map of Jammu and Kashmir" />
        {!ready && <div className="map-loading">Loading map…</div>}
        <div className="map-tools">
          <button title="Zoom in" aria-label="Zoom in" disabled={zoom >= 19} onClick={() => zoomBy(1)}>
            <Plus size={16} />
          </button>
          <button title="Zoom out" aria-label="Zoom out" disabled={zoom <= 3} onClick={() => zoomBy(-1)}>
            <Minus size={16} />
          </button>
          <button
            title={position ? "Show my location" : "Find my location"}
            aria-label={position ? "Show my location" : "Find my location"}
            className={position ? "located" : ""}
            disabled={locating}
            onClick={() => (position ? flyToYou() : onLocate())}
          >
            {locating ? <Crosshair size={15} className="spin" /> : <LocateFixed size={15} />}
          </button>
          <button
            title="Show all districts"
            aria-label="Show all districts"
            onClick={() => {
              if (filter !== "All districts") setFilter("All districts");
              else if (boundaries.current) map.current?.flyToBounds(boundaries.current.getBounds(), { padding: [12, 12] });
            }}
          >
            <RotateCcw size={15} />
          </button>
        </div>
        <div className="map-layer">
          <div className="row compact">
            <button onClick={() => setMenu(menu === "base" ? "" : "base")} aria-label={"Base map: " + basemap} aria-expanded={menu === "base"}>
              <MapIcon size={15} />
              {basemap}
            </button>
            <button onClick={() => setMenu(menu === "layers" ? "" : "layers")} aria-label={"Map layers: " + layer} aria-expanded={menu === "layers"}>
              <Layers size={15} />
              {layer}
            </button>
          </div>
          {menu && (
            <div className="map-menu">
              {(menu === "base" ? basemaps : layers).map((v) => (
                <button
                  key={v}
                  onClick={() => {
                    if (menu === "base") setBasemap(v as Basemap);
                    else setLayer(v as MapLayer);
                    setMenu("");
                  }}
                >
                  {v === "Offline" ? "Offline terrain" : v}
                  {(v === basemap || v === layer) && <Check size={14} />}
                </button>
              ))}
            </div>
          )}
        </div>
        {position && (
          <button className="you-chip" onClick={flyToYou} title="Zoom to my location">
            <i />
            {position.district ? position.district : "Your location"} · ±{Math.round(position.accuracy)} m
          </button>
        )}
        {hint && <div className="map-hint">Click the map, then scroll to zoom</div>}
        {notice && (
          <div className="map-hint" role="status">
            {notice}
          </div>
        )}
      </div>
      <div className="map-footer">
        <div className="legend">
          {legend.map(([col, label]) =>
            col === "transparent" ? (
              <span key={label} className="legend-note">
                {label}
              </span>
            ) : (
              <span key={label}>
                <i style={{ background: col }} />
                {label}
              </span>
            ),
          )}
          {position && (
            <span>
              <i style={{ background: "#356fe7" }} />
              You
            </span>
          )}
        </div>
        <span className="map-count">
          <MapPin size={12} />
          20 districts · zoom {Math.round(zoom)}
        </span>
      </div>
    </section>
  );
}

/** Outline every district; tint those under a weather warning; highlight the selection. */
function styleDistricts(
  geo: LT.GeoJSON | null,
  current: { s: State; now: number; filter: string },
  layer: MapLayer,
) {
  if (!geo) return;
  const warnings = current.s.warnings.filter((w) => w.expires > current.now && w.issued <= current.now);
  geo.eachLayer((l) => {
    const polygon = l as LT.Path & { feature?: GeoJSON.Feature };
    const name = (polygon.feature?.properties as { name: string } | undefined)?.name ?? "";
    const worst = warnings
      .filter((w) => w.district === name || w.district === "All districts")
      .sort((a, b) => rank[a.level] - rank[b.level])[0];
    const selected = current.filter === name;
    const tint = worst && (layer === "Weather" || layer === "Combined") ? colors[worst.level] : null;
    polygon.setStyle({
      color: selected ? "#c8102e" : (tint ?? "#304a6b"),
      weight: selected ? 3 : tint ? 1.6 : 1.2,
      opacity: selected ? 1 : 0.8,
      fillColor: tint ?? "#304a6b",
      fillOpacity: tint ? (layer === "Weather" ? 0.28 : 0.12) : selected ? 0.06 : 0.03,
      dashArray: selected || tint ? undefined : "4 3",
    });
  });
}

function districtPopup(d: string, s: State, now: number) {
  const open = s.incidents.filter((i) => i.district === d && i.status !== "Resolved");
  const warnings = s.warnings.filter((w) => w.district === d && w.expires > now);
  const rows = s.stock.filter((r) => r.district === d && (r.onHand || r.demand));
  const short = rows.filter((r) => r.onHand < r.demand);
  return `<div class="rq-pop"><span class="rq-pop-eyebrow">District</span><strong>${esc(d)}</strong>
    <p>${open.length} active incident${open.length === 1 ? "" : "s"} · ${warnings.length} weather warning${warnings.length === 1 ? "" : "s"}</p>
    <p class="rq-pop-muted">${
      rows.length
        ? short.length
          ? "Relief shortfall: " + short.map((r) => esc(r.good.toLowerCase()) + " (" + (r.demand - r.onHand) + ")").join(", ")
          : "Relief stock meets recorded need"
        : "No relief stock recorded"
    }</p>
    <div class="rq-pop-actions"><button data-act="focus" data-district="${esc(d)}">Focus district</button>
    <button data-act="Inventory" data-district="${esc(d)}">Inventory</button></div></div>`;
}
