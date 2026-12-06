import { districts, type Warning } from "./response";
export const FEED =
  "https://sachet.ndma.gov.in/cap_public_website/rss/rss_jammu.xml";
const clean = (s: string) =>
  s
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/<[^>]+>/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/\s+/g, " ")
    .trim();
function tag(s: string, name: string) {
  return clean(
    s.match(
      new RegExp(
        "<(?:[\\w-]+:)?" +
          name +
          "(?:\\s[^>]*)?>([\\s\\S]*?)</(?:[\\w-]+:)?" +
          name +
          ">",
        "i",
      ),
    )?.[1] || "",
  );
}
async function xml(url: string) {
  const r = await fetch(url, {
    headers: { Accept: "application/xml, text/xml, text/html" },
    signal: AbortSignal.timeout(9000),
  });
  if (!r.ok) throw Error("Official feed returned " + r.status);
  return r.text();
}
export async function officialWarnings(now: number) {
  const listing = await xml(FEED);
  if (
    !/(<rss\b|CAP Integrated Alert System|CAP Disaster Alert Feeds)/i.test(
      listing,
    )
  )
    throw Error("Unrecognized official feed response.");
  const links = [
    ...new Set(
      listing.match(
        /https:\/\/sachet\.ndma\.gov\.in\/cap_public_website\/FetchXMLFile\?identifier=[\w.-]+/gi,
      ) || [],
    ),
  ];
  if (!links.length && /FetchXMLFile|<item\b/i.test(listing))
    throw Error("Cannot read the official bulletin links.");
  const warnings: Warning[] = [],
    superseded = new Set<string>();
  for (let i = 0; i < Math.min(links.length, 36); i += 6) {
    const pages = await Promise.all(
      links.slice(i, Math.min(i + 6, 36)).map(xml),
    );
    for (let k = 0; k < pages.length; k++) {
      const page = pages[k],
        id = tag(page, "identifier"),
        type = tag(page, "msgType");
      if (!id) throw Error("Invalid official bulletin.");
      if (tag(page, "status") !== "Actual" || tag(page, "scope") !== "Public")
        continue;
      if (type === "Update" || type === "Cancel")
        for (const ref of tag(page, "references").split(/\s+/)) {
          if (ref.includes(",")) superseded.add(ref.split(",")[1]);
        }
      if (type === "Cancel") continue;
      const infos = [
        ...page.matchAll(/<(?:\w+:)?info>([\s\S]*?)<\/(?:\w+:)?info>/gi),
      ].map((m) => m[1]);
      const info =
        infos.find((x) => /^en/i.test(tag(x, "language"))) || infos[0] || page;
      const expires = Date.parse(tag(info, "expires")),
        issued = Date.parse(tag(page, "sent"));
      if (
        !Number.isFinite(expires) ||
        !Number.isFinite(issued) ||
        expires <= now ||
        issued > now
      )
        continue;
      const event = tag(info, "event"),
        title = tag(info, "headline") || event,
        area = tag(info, "areaDesc");
      if (
        !/met|geo|env/i.test(tag(info, "category")) &&
        !/flood|avalanche|rain|snow|storm|fog|wind|heat|cold|lightning/i.test(
          event,
        )
      )
        continue;
      const names = (area + " " + title)
        .replace(/Bandipore/gi, "Bandipora")
        .replace(/Badgam/gi, "Budgam")
        .replace(/Punch/gi, "Poonch")
        .replace(/Baramula/gi, "Baramulla");
      const matched = districts.filter((d) =>
        new RegExp("\\b" + d + "\\b", "i").test(
          names.replace(/Jammu\s*(and|&)\s*Kashmir/gi, "J&K"),
        ),
      );
      const level =
        ({ Extreme: "Critical", Severe: "High" } as const)[
          tag(info, "severity") as "Extreme" | "Severe"
        ] || "Moderate";
      for (const district of matched.length ? matched : ["Regional bulletin"])
        warnings.push({
          id: id + "|" + district,
          title: title.slice(0, 800),
          district,
          level,
          source:
            tag(info, "senderName") || tag(page, "sender") || "NDMA SACHET",
          issued,
          expires,
          url: links[i + k],
        });
    }
  }
  return warnings
    .filter((w) => !superseded.has(w.id.split("|")[0]))
    .sort((a, b) => b.issued - a.issued);
}
