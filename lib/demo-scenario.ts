import {
  distance,
  districts,
  initial,
  locations,
  MAX_ALERTS,
  recommendations,
  redistribution,
  type State,
} from "./response";

/** Reset the exercise workspace cleanly, optionally clearing the pre-seeded Srinagar flood so any district can start from Step 1. */
export function resetDemoState(now: number, clearActiveSample = false): State {
  const s = initial("demo", now);
  if (clearActiveSample) {
    s.incidents = s.incidents.filter((i) => i.id !== "INC-208");
    s.alerts = s.alerts.filter((a) => a.id !== "EX-ALERT-0");
  }
  return s;
}

/**
 * Populate an end-to-end flood emergency scenario in any of the 20 districts
 * (for Exercise mode demonstrations) while using the real scoring and
 * redistribution engine.
 */
export function simulateDistrictScenario(
  s: State,
  districtInput: unknown,
  now: number,
) {
  if (typeof districtInput !== "string" || !districts.includes(districtInput)) {
    throw Error("Choose a valid Jammu and Kashmir district.");
  }
  const district = districtInput;

  // Step 1: Ensure there is an open incident in this district.
  let openIncident = s.incidents.find(
    (i) => i.district === district && i.status === "Open",
  );
  if (!openIncident) {
    const [lat, lon] = locations[district];
    const id = "INC-" + crypto.randomUUID().slice(0, 8).toUpperCase();
    openIncident = {
      id,
      title: "Flash flooding in " + district,
      district,
      kind: "Flood",
      severity: "Critical",
      people: 150,
      details:
        "Water has entered residential areas in " +
        district +
        ". 150 residents require boat evacuation and emergency food kits.",
      source: "Citizen report",
      at: now,
      status: "Open",
      lat: Math.round(lat * 1e5) / 1e5,
      lon: Math.round(lon * 1e5) / 1e5,
      accuracy: 25,
    };
    s.incidents.unshift(openIncident);
    s.alerts.unshift({
      id: crypto.randomUUID(),
      title: "Critical flood report · " + district,
      body:
        openIncident.title +
        " · 150 people affected. " +
        openIncident.details,
      district,
      level: "Critical",
      at: now,
      kind: "incident",
    });
  }

  // Ensure an available compatible rescue team exists to be recommended.
  const matched = recommendations(s).find(
    (r) => r.incident.id === openIncident.id,
  );
  if (!matched?.choice) {
    s.teams.push({
      id: crypto.randomUUID(),
      name: district + " Response Unit",
      district,
      skill: "General",
      size: 8,
    });
  }

  // Step 3 & 4: Ensure the district has a food-kit shortfall with a matching closest donor.
  const hasIncoming = redistribution(s).some((m) => m.to === district);
  if (!hasIncoming) {
    const target = s.stock.find(
      (x) => x.district === district && x.good === "Food kits",
    )!;
    if (target.demand <= target.onHand) {
      target.onHand = target.onHand || 140;
      target.demand = target.onHand + 160;
    }

    if (!redistribution(s).some((m) => m.to === district)) {
      const closestDonor = districts
        .filter((d) => d !== district)
        .sort(
          (a, b) =>
            distance(locations[a], locations[district]) -
            distance(locations[b], locations[district]),
        )[0];
      const donor = s.stock.find(
        (x) => x.district === closestDonor && x.good === "Food kits",
      )!;
      if (donor.demand === 0 && donor.onHand === 0) {
        donor.demand = 210;
        donor.onHand = 300;
      } else {
        donor.onHand = Math.max(donor.onHand, donor.demand) + 90;
      }
    }

    const moves = redistribution(s).filter((m) => m.to === district);
    const shortfall = Math.max(0, target.demand - target.onHand);
    s.alerts.unshift({
      id: crypto.randomUUID(),
      title: "Relief shortfall · " + district,
      body:
        district +
        " needs " +
        shortfall +
        " more food kits." +
        (moves.length
          ? " Surplus can be redirected from " +
            moves.map((m) => m.from + " (" + m.qty + ")").join(", ") +
            "."
          : ""),
      district,
      level: "High",
      at: now,
      kind: "relief",
    });
  }

  s.alerts.length = Math.min(s.alerts.length, MAX_ALERTS);
  return { incident: openIncident.id, district };
}
