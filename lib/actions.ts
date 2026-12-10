import { districtAt } from "./geography";
import {
  categories,
  levels,
  districts,
  goods,
  recommendations,
  redistribution,
  MAX_ALERTS,
  MAX_TRANSFERS,
  movesKey,
  type AlertKind,
  type Move,
  type State,
  type Level,
} from "./response";

export function applyAction(s: State, a: Record<string, unknown>, now: number) {
  function str(key: string, max = 140) {
    const value = a[key];
    if (typeof value !== "string" || !value.trim() || value.trim().length > max)
      throw Error("Enter a valid " + key + ".");
    return value.trim();
  }
  function one<T extends string>(key: string, values: readonly T[]): T {
    const value = str(key);
    if (!values.includes(value as T)) throw Error("Choose a valid " + key + ".");
    return value as T;
  }
  function number(key: string, min = 0) {
    const v = a[key];
    if (typeof v !== "number" || !Number.isSafeInteger(v) || v < min || v > 10000000)
      throw Error("Enter a valid " + key + ".");
    return v;
  }
  function coordinate(key: string, limit: number) {
    const v = a[key];
    if (v === undefined || v === null) return undefined;
    if (typeof v !== "number" || !Number.isFinite(v) || Math.abs(v) > limit)
      throw Error("The shared location is invalid. Remove it and try again.");
    return Math.round(v * 1e5) / 1e5;
  }
  function notify(title: string, body: string, district: string, level: Level, kind: AlertKind) {
    s.alerts.unshift({ id: crypto.randomUUID(), title, body, district, level, at: now, kind });
    s.alerts.length = Math.min(s.alerts.length, MAX_ALERTS);
  }
  function record(move: Move) {
    s.stock.find((x) => x.district === move.from && x.good === move.good)!.onHand -= move.qty;
    s.stock.find((x) => x.district === move.to && x.good === move.good)!.onHand += move.qty;
    s.transfers.unshift({
      id: crypto.randomUUID(),
      from: move.from,
      to: move.to,
      good: move.good,
      qty: move.qty,
      km: move.km,
      at: now,
    });
    s.transfers.length = Math.min(s.transfers.length, MAX_TRANSFERS);
  }
  switch (a.type) {
    case "report": {
      const severity = one("severity", levels),
        kind = one("kind", categories),
        title = str("title", 80),
        people = number("people"),
        details = str("details", 600);
      let district = one("district", districts);
      const lat = coordinate("lat", 90),
        lon = coordinate("lon", 180),
        accuracy = a.accuracy === undefined ? undefined : number("accuracy");
      if ((lat === undefined) !== (lon === undefined))
        throw Error("The shared location is incomplete. Remove it and try again.");
      if (lat !== undefined && lon !== undefined) {
        const located = districtAt(lat, lon);
        if (!located)
          throw Error(
            "The shared location is outside the mapped districts of Jammu and Kashmir. Remove it to report by district.",
          );
        if (located !== district)
          throw Error(
            "The shared location is in " + located + " district. Select " + located + " or remove the location.",
          );
        district = located;
      }
      const id = "INC-" + crypto.randomUUID().slice(0, 8).toUpperCase();
      s.incidents.unshift({
        id,
        title,
        district,
        kind,
        severity,
        people,
        details,
        source: "Citizen report",
        at: now,
        status: "Open",
        ...(lat !== undefined && lon !== undefined
          ? { lat, lon, ...(accuracy !== undefined ? { accuracy } : {}) }
          : {}),
      });
      if (severity !== "Moderate")
        notify(
          (severity === "Critical" ? "Critical " : "High-priority ") + kind.toLowerCase() + " report · " + district,
          "Unverified citizen report: " + title + " · " + people.toLocaleString("en-IN") + " people reportedly affected. " + details,
          district,
          severity,
          "incident",
        );
      return { incident: id };
    }
    case "team": {
      s.teams.push({
        id: crypto.randomUUID(),
        name: str("name", 64),
        district: one("district", districts),
        size: number("size", 1),
        skill: one("skill", ["General", ...categories]),
      });
      return;
    }
    case "assign": {
      const rec = recommendations(s).find((r) => r.incident.id === a.incident);
      if (!rec?.choice || rec.choice.team.id !== a.team)
        throw Error("The recommendation has changed. Review the latest allocation.");
      rec.incident.status = "Assigned";
      rec.incident.team = rec.choice.team.id;
      notify(
        "Rescue team dispatched · " + rec.incident.district,
        rec.choice.team.name +
          " (" +
          rec.choice.team.skill.toLowerCase() +
          ", " +
          rec.choice.team.size +
          " crew) assigned to " +
          rec.incident.title +
          ", about " +
          Math.round(rec.choice.km) +
          " km from base.",
        rec.incident.district,
        rec.incident.severity,
        "dispatch",
      );
      return;
    }
    case "resolve": {
      const i = s.incidents.find((i) => i.id === a.incident);
      if (!i || i.status === "Resolved") throw Error("This incident is already closed or unavailable.");
      const team = i.status === "Assigned" ? s.teams.find((t) => t.id === i.team) : undefined;
      i.status = "Resolved";
      notify(
        "Incident closed · " + i.district,
        i.title + " was marked resolved." + (team ? " " + team.name + " is available for dispatch again." : ""),
        i.district,
        "Moderate",
        "dispatch",
      );
      return;
    }
    case "stock": {
      const d = one("district", districts),
        g = one("good", goods),
        current = s.stock.find((x) => x.district === d && x.good === g)!;
      if (current.onHand !== a.expectedOnHand || current.demand !== a.expectedDemand)
        throw Error("This stock record changed. Reopen the editor to see the latest figures.");
      const onHand = number("onHand"),
        demand = number("demand");
      Object.assign(current, { onHand, demand });
      const moves = redistribution(s);
      const incoming = moves.filter((m) => m.to === d && m.good === g),
        outgoing = moves.filter((m) => m.from === d && m.good === g);
      if (demand > onHand)
        notify(
          "Relief shortfall · " + d,
          d +
            " needs " +
            (demand - onHand) +
            " more " +
            g.toLowerCase() +
            "." +
            (incoming.length
              ? " Surplus can be redirected from " + incoming.map((m) => m.from + " (" + m.qty + ")").join(", ") + "."
              : " No district currently holds a surplus of this resource."),
          d,
          demand - onHand >= demand / 2 ? "High" : "Moderate",
          "relief",
        );
      else if (outgoing.length)
        notify(
          "Surplus relief can be redirected · " + d,
          d +
            " holds " +
            (onHand - demand) +
            " " +
            g.toLowerCase() +
            " above its requirement. Proposed: " +
            outgoing.map((m) => m.qty + " to " + m.to).join(", ") +
            ".",
          d,
          "Moderate",
          "relief",
        );
      return;
    }
    case "transfer": {
      const move = redistribution(s).find(
        (m) => m.from === a.from && m.to === a.to && m.good === a.good && m.qty === a.qty,
      );
      if (!move) throw Error("Stock or demand has changed. Review the new transfer quantity.");
      record(move);
      notify(
        "Relief redirected to " + move.to,
        move.qty + " " + move.good.toLowerCase() + " redirected from " + move.from + " (surplus) to " + move.to + ".",
        move.to,
        "Moderate",
        "relief",
      );
      return;
    }
    case "transfer-all": {
      // Approve every proposed transfer at once. The client sends the list it
      // reviewed; it must still match the engine's current proposal exactly.
      const moves = redistribution(s);
      if (!moves.length) throw Error("There are no transfers to approve.");
      if (a.key !== movesKey(moves))
        throw Error("Stock or demand has changed. Review the updated transfer list.");
      for (const move of moves) record(move);
      const units = moves.reduce((n, m) => n + m.qty, 0);
      notify(
        "Relief rebalanced across " + new Set(moves.map((m) => m.to)).size + " districts",
        units.toLocaleString("en-IN") +
          " units redirected: " +
          moves.map((m) => m.qty + " " + m.good.toLowerCase() + " " + m.from + "→" + m.to).join("; ") +
          ".",
        "All districts",
        "Moderate",
        "relief",
      );
      return;
    }
    case "alert": {
      notify(
        str("title", 80),
        str("body", 600),
        one("district", ["All districts", ...districts]),
        one("level", levels),
        "manual",
      );
      return;
    }
    default:
      throw Error("Unsupported operation.");
  }
}
