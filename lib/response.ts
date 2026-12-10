export const locations: Record<string, [number, number]> = {
  Anantnag: [33.731, 75.155],
  Bandipora: [34.418, 74.642],
  Baramulla: [34.201, 74.344],
  Budgam: [34.019, 74.722],
  Doda: [33.145, 75.548],
  Ganderbal: [34.216, 74.772],
  Jammu: [32.727, 74.858],
  Kathua: [32.377, 75.518],
  Kishtwar: [33.313, 75.767],
  Kulgam: [33.646, 75.019],
  Kupwara: [34.526, 74.255],
  Poonch: [33.771, 74.093],
  Pulwama: [33.872, 74.897],
  Rajouri: [33.376, 74.31],
  Ramban: [33.242, 75.237],
  Reasi: [33.081, 74.832],
  Samba: [32.553, 75.111],
  Shopian: [33.721, 74.835],
  Srinagar: [34.084, 74.798],
  Udhampur: [32.915, 75.142],
};
export const districts = Object.keys(locations);
export const categories = [
  "Earthquake",
  "Flood",
  "Landslide",
  "Medical",
  "Snow",
  "Supply",
] as const;
export const levels = ["Critical", "High", "Moderate"] as const;
export const goods = ["Food kits", "Medical kits", "Shelter kits"] as const;
export type Category = (typeof categories)[number];
export type Level = (typeof levels)[number];
export type Good = (typeof goods)[number];
export type Mode = "demo" | "live";
export type Incident = {
  id: string;
  title: string;
  district: string;
  kind: Category;
  severity: Level;
  people: number;
  source: string;
  details: string;
  at: number;
  status: "Open" | "Assigned" | "Resolved";
  team?: string;
  /** Private server-side reporter identifier; never returned in public snapshots. */
  reporterId?: string;
  reportHistory?: { total:number; corroborated:number; contradicted:number; unverified:number } | null;
  photo?: { description: string; assessment: "Visual context only" | "Unavailable"; at: number };
  review?: { outcome: "Corroborated" | "Unverified" | "Contradicted"; at: number; note: string; reviewerId?: string };
  /** Exact report position when the reporter shared device location. */
  lat?: number;
  lon?: number;
  accuracy?: number;
};
export type Team = {
  id: string;
  name: string;
  district: string;
  skill: Category | "General";
  size: number;
};
export type Stock = {
  district: string;
  good: Good;
  onHand: number;
  demand: number;
};
export type Warning = {
  id: string;
  title: string;
  district: string;
  level: Level;
  source: string;
  issued: number;
  expires: number;
  url: string;
};
export type AlertKind =
  | "manual"
  | "incident"
  | "dispatch"
  | "relief"
  | "weather"
  | "seismic";
export type Bulletin = {
  id: string;
  title: string;
  body: string;
  district: string;
  at: number;
  level: Level;
  kind?: AlertKind;
};
export type Transfer = {
  id: string;
  from: string;
  to: string;
  good: Good;
  qty: number;
  at: number;
  km?: number;
};
/** A proposed redirection of surplus relief stock, with its reasoning. */
export type Move = {
  from: string;
  to: string;
  good: Good;
  qty: number;
  /** Road-agnostic distance between district headquarters. */
  km: number;
  /** Highest open-incident priority score in the receiving district. */
  priority: number;
  /** Units the receiver still lacks before this move. */
  shortfall: number;
  /** Units the donor holds above its own requirement before this move. */
  surplus: number;
};
export const MAX_ALERTS = 200;
/** Same signature on client and server, so a batch approval matches exactly. */
export const movesKey = (moves: Pick<Move, "from" | "to" | "good" | "qty">[]) =>
  moves.map((m) => [m.from, m.to, m.good, m.qty].join(":")).join("|");
export const MAX_TRANSFERS = 300;
export type Quake = {
  id: string;
  district: string;
  lat: number;
  lon: number;
  depth: number;
  mag: number | null;
  at: number;
  url: string;
};
export type State = {
  earthquakes?: Quake[];
  seismicStatus?: string;
  incidents: Incident[];
  teams: Team[];
  stock: Stock[];
  warnings: Warning[];
  alerts: Bulletin[];
  transfers: Transfer[];
  weatherAt: number;
  weatherStatus: string;
};
export function initial(mode: Mode, now: number): State {
  const s: State = {
    incidents: [],
    teams: [],
    stock: districts.flatMap((district) =>
      goods.map((good) => ({ district, good, onHand: 0, demand: 0 })),
    ),
    warnings: [],
    alerts: [],
    transfers: [],
    weatherAt: 0,
    weatherStatus: "Official feed has not been checked yet.",
  };
  if (mode === "live") return s;
  const samples: [string, string, Category, Level, number, number, string][] = [
    [
      "Flash flooding",
      "Srinagar",
      "Flood",
      "Critical",
      150,
      18,
      "Water has entered riverside homes. Residents have requested boat evacuation and dry food.",
    ],
    [
      "Hillside collapse",
      "Ramban",
      "Landslide",
      "Critical",
      95,
      32,
      "Debris has blocked access to a hillside settlement. A technical rescue team is requested.",
    ],
    [
      "River overflow",
      "Anantnag",
      "Flood",
      "High",
      80,
      46,
      "Water levels have risen near residential areas. Residents need assisted evacuation.",
    ],
    [
      "Snowbound settlement",
      "Kupwara",
      "Snow",
      "High",
      55,
      68,
      "Snow has cut off a settlement from its supply route.",
    ],
    [
      "Road obstruction",
      "Doda",
      "Landslide",
      "High",
      42,
      87,
      "A road is obstructed by loose rock. Access is restricted.",
    ],
    [
      "Medical assistance",
      "Baramulla",
      "Medical",
      "High",
      18,
      105,
      "A field health post has requested support for injured residents.",
    ],
    [
      "Relief food requested",
      "Kulgam",
      "Supply",
      "Moderate",
      40,
      125,
      "Households have requested additional food kits.",
    ],
    [
      "Bridge approach flooded",
      "Jammu",
      "Flood",
      "Moderate",
      22,
      148,
      "Water is covering a bridge approach.",
    ],
    [
      "Shelter supplies needed",
      "Rajouri",
      "Supply",
      "Moderate",
      25,
      180,
      "A temporary shelter is running low on supplies.",
    ],
    [
      "Blocked access road",
      "Poonch",
      "Landslide",
      "Moderate",
      16,
      225,
      "A local access road requires clearance.",
    ],
    [
      "Clinic support",
      "Pulwama",
      "Medical",
      "Moderate",
      14,
      252,
      "Medical support is requested at a temporary clinic.",
    ],
    [
      "Stranded travellers",
      "Kishtwar",
      "Snow",
      "Moderate",
      12,
      294,
      "Travellers are sheltering after a road closure.",
    ],
  ];
  s.incidents = samples.map(
    ([title, district, kind, severity, people, mins, details], i) => ({
      id: "INC-" + String(208 - i),
      title,
      district,
      kind,
      severity,
      people,
      details,
      source: i % 3 === 1 ? "District control room" : "Citizen report",
      at: now - mins * 60000,
      status: i >= 10 ? "Assigned" : "Open",
      ...(i >= 10 ? { team: i === 10 ? "T7" : "T8" } : {}),
    }),
  );
  const teams: [string, string, Team["skill"], number][] = [
    ["Water Rescue 01", "Srinagar", "Flood", 8],
    ["Mountain Rescue 02", "Ramban", "Landslide", 10],
    ["Valley Response 03", "Anantnag", "General", 7],
    ["Alpine Rescue 04", "Kupwara", "Snow", 8],
    ["Medical Unit 05", "Baramulla", "Medical", 6],
    ["Relief Unit 06", "Jammu", "Supply", 6],
    ["Medical Unit 07", "Pulwama", "Medical", 5],
    ["Alpine Rescue 08", "Kishtwar", "Snow", 7],
  ];
  s.teams = teams.map(([name, district, skill, size], i) => ({
    id: "T" + (i + 1),
    name,
    district,
    skill,
    size,
  }));
  const stocks: [string, Good, number, number][] = [
    ["Jammu", "Food kits", 680, 360],
    ["Srinagar", "Food kits", 140, 400],
    ["Anantnag", "Food kits", 170, 280],
    ["Ramban", "Medical kits", 45, 110],
    ["Udhampur", "Medical kits", 160, 65],
    ["Budgam", "Shelter kits", 180, 80],
    ["Kupwara", "Shelter kits", 45, 110],
    ["Baramulla", "Food kits", 300, 210],
    ["Rajouri", "Food kits", 360, 280],
    ["Doda", "Food kits", 200, 175],
    ["Poonch", "Medical kits", 80, 80],
    ["Kulgam", "Shelter kits", 120, 135],
  ];
  stocks.forEach(([d, g, h, n]) =>
    Object.assign(s.stock.find((x) => x.district === d && x.good === g)!, {
      onHand: h,
      demand: n,
    }),
  );
  s.warnings = [
    ["Srinagar", "Heavy rainfall", "Critical"],
    ["Ramban", "Intense rain spell", "High"],
    ["Kupwara", "Heavy snowfall", "High"],
  ].map(([district, title, level], i) => ({
    id: "W" + i,
    district,
    title,
    level: level as Level,
    source: "Exercise bulletin",
    issued: now - 3600000,
    expires: now + 86400000,
    url: "",
  }));
  s.weatherStatus = "Illustrative weather bulletins for this exercise.";
  s.alerts = (
    [
      ["Critical flood report · Srinagar", "Flash flooding · 150 people affected. Residents have requested boat evacuation.", "Srinagar", "Critical", 18, "incident"],
      ["Critical landslide report · Ramban", "Hillside collapse · 95 people affected. A technical rescue team is requested.", "Ramban", "Critical", 32, "incident"],
      ["Weather warning · Srinagar", "Heavy rainfall · Exercise bulletin", "Srinagar", "Critical", 60, "weather"],
      ["Relief shortfall · Srinagar", "Srinagar needs 260 more food kits. Surplus can be redirected from Baramulla, Rajouri and Jammu.", "Srinagar", "High", 75, "relief"],
      ["Rescue team dispatched · Pulwama", "Medical Unit 07 assigned to Clinic support.", "Pulwama", "Moderate", 245, "dispatch"],
      ["Rescue team dispatched · Kishtwar", "Alpine Rescue 08 assigned to Stranded travellers.", "Kishtwar", "Moderate", 280, "dispatch"],
    ] as [string, string, string, Level, number, AlertKind][]
  ).map(([title, body, district, level, mins, kind], i) => ({
    id: "EX-ALERT-" + i,
    title,
    body,
    district,
    level,
    kind,
    at: now - mins * 60000,
  }));
  s.earthquakes = [
    {
      id: "EX-DODA",
      district: "Doda",
      lat: 33.145,
      lon: 75.548,
      depth: 12,
      mag: 4.3,
      at: now - 7200000,
      url: "",
    },
  ];
  s.seismicStatus = "Illustrative seismic observation for this exercise.";
  s.incidents.push({
    id: "INC-EQ01",
    title: "Earthquake damage reported",
    district: "Doda",
    kind: "Earthquake",
    severity: "High",
    people: 32,
    source: "Citizen report",
    details:
      "Exercise report of damaged homes after shaking. A structural search team is requested.",
    at: now - 5400000,
    status: "Open",
  });
  s.teams.push({
    id: "T9",
    name: "Structural Rescue 09",
    district: "Doda",
    skill: "Earthquake",
    size: 9,
  });
  return s;
}

export function distance(a: [number, number], b: [number, number]) {
  const rad = Math.PI / 180,
    dLat = (b[0] - a[0]) * rad,
    dLon = (b[1] - a[1]) * rad;
  return (
    6371 *
    2 *
    Math.asin(
      Math.min(
        1,
        Math.sqrt(
          Math.sin(dLat / 2) ** 2 +
            Math.cos(a[0] * rad) *
              Math.cos(b[0] * rad) *
              Math.sin(dLon / 2) ** 2,
        ),
      ),
    )
  );
}
/** Where an incident is: the reported position, else its district headquarters. */
export function incidentPosition(i: Incident): [number, number] {
  return typeof i.lat === "number" && typeof i.lon === "number"
    ? [i.lat, i.lon]
    : locations[i.district];
}
export function factors(i: Incident, s: State, now = Date.now()) {
  const stock = s.stock.filter(
    (x) => x.district === i.district && x.demand > 0,
  );
  const shortfall = Math.max(
    0,
    ...stock.map((x) => (x.demand - x.onHand) / x.demand),
  );
  const warning = Math.max(
    0,
    ...s.warnings
      .filter(
        (x) =>
          (x.district === i.district || x.district === "All districts") &&
          x.expires > now &&
          x.issued <= now,
      )
      .map((x) => ({ Critical: 15, High: 10, Moderate: 5 })[x.level]),
  );
  return [
    {
      name: "Incident severity",
      value: { Critical: 45, High: 30, Moderate: 15 }[i.severity],
      max: 45,
    },
    {
      name: "People affected",
      value: Math.round((Math.min(i.people, 150) / 150) * 25),
      max: 25,
    },
    {
      name: "Local relief shortfall",
      value: Math.round(shortfall * 15),
      max: 15,
    },
    { name: "Active weather warning", value: warning, max: 15 },
  ];
}
export const score = (i: Incident, s: State) =>
  factors(i, s).reduce((n, f) => n + f.value, 0);
export const busy = (t: Team, s: State) =>
  s.incidents.some((i) => i.status === "Assigned" && i.team === t.id);
export const ranked = (s: State) =>
  s.incidents
    .filter((i) => i.status === "Open")
    .sort(
      (a, b) =>
        score(b, s) - score(a, s) || a.at - b.at || a.id.localeCompare(b.id),
    );
export function recommendations(s: State) {
  const available = s.teams.filter((t) => !busy(t, s));
  return ranked(s).map((incident) => {
    const pool = available
      .filter((t) => t.skill === incident.kind || t.skill === "General")
      .map((t) => {
        const km = distance(locations[t.district], incidentPosition(incident));
        const match =
          (t.skill === incident.kind ? 55 : 40) +
          35 * Math.max(0, 1 - km / 200) +
          10 * Math.min(1, t.size / 10);
        return { team: t, km, match };
      })
      .sort((a, b) => b.match - a.match || a.team.id.localeCompare(b.team.id));
    const choice = pool[0];
    if (choice)
      available.splice(
        available.findIndex((t) => t.id === choice.team.id),
        1,
      );
    return { incident, score: score(incident, s), choice };
  });
}
/**
 * Redirect relief stock from districts that hold more than they need to the
 * districts that need it most.
 *
 * - A donor only gives units above its own recorded requirement (surplus).
 * - Receivers are served in order of their most urgent open incident score,
 *   then by the share of their requirement that is still unmet.
 * - Each receiver draws from the closest donor holding the same resource first.
 */
export function redistribution(s: State): Move[] {
  const checked = s.stock.map((x) => ({ ...x })),
    priority = new Map(
      districts.map((d) => [
        d,
        Math.max(
          0,
          ...s.incidents
            .filter((i) => i.district === d && i.status !== "Resolved")
            .map((i) => score(i, s)),
        ),
      ]),
    );
  const needs = checked
    .filter((x) => x.demand > x.onHand)
    .sort(
      (a, b) =>
        priority.get(b.district)! - priority.get(a.district)! ||
        (b.demand - b.onHand) / b.demand - (a.demand - a.onHand) / a.demand ||
        a.district.localeCompare(b.district) ||
        a.good.localeCompare(b.good),
    );
  const moves: Move[] = [];
  for (const need of needs) {
    const donors = checked
      .filter((x) => x.good === need.good && x.onHand > x.demand)
      .map((x) => ({
        x,
        km: distance(locations[x.district], locations[need.district]),
      }))
      .sort((a, b) => a.km - b.km || a.x.district.localeCompare(b.x.district));
    for (const { x: donor, km } of donors) {
      const shortfall = need.demand - need.onHand,
        surplus = donor.onHand - donor.demand,
        qty = Math.min(surplus, shortfall);
      if (qty <= 0) break;
      moves.push({
        from: donor.district,
        to: need.district,
        good: need.good,
        qty,
        km: Math.round(km),
        priority: priority.get(need.district)!,
        shortfall,
        surplus,
      });
      donor.onHand -= qty;
      need.onHand += qty;
    }
  }
  return moves;
}
/** Districts holding more than they need, with no matching shortfall elsewhere. */
export function idleSurplus(s: State) {
  const moved = new Map<string, number>();
  for (const m of redistribution(s))
    moved.set(m.from + "|" + m.good, (moved.get(m.from + "|" + m.good) || 0) + m.qty);
  return s.stock
    .filter((x) => x.onHand > x.demand)
    .map((x) => ({
      ...x,
      surplus: x.onHand - x.demand - (moved.get(x.district + "|" + x.good) || 0),
    }))
    .filter((x) => x.surplus > 0);
}
