import { workspaceStore } from "@/lib/workspace-store";
import { WorkspaceAccessError } from "@/lib/workspace";
import { factors, idleSurplus, movesKey, recommendations, redistribution, type Mode } from "@/lib/response";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * Read-only decision support: incident priorities with their factor breakdown,
 * the proposed rescue team for each, and proposed relief redirections.
 * GET /api/recommendations?mode=demo|live
 */
export async function GET(req: Request) {
  const mode: Mode = new URL(req.url).searchParams.get("mode") === "live" ? "live" : "demo";
  try {
    await workspaceStore.authorize(req, mode);
    const { revision, state } = await workspaceStore.read(mode);
    const now = Date.now();
    const moves = redistribution(state);
    return Response.json(
      {
        mode,
        revision,
        generatedAt: new Date(now).toISOString(),
        dispatch: recommendations(state).map((r, rank) => ({
          rank: rank + 1,
          incident: {
            id: r.incident.id,
            title: r.incident.title,
            district: r.incident.district,
            kind: r.incident.kind,
            severity: r.incident.severity,
            people: r.incident.people,
          },
          score: r.score,
          factors: factors(r.incident, state, now),
          team: r.choice
            ? {
                id: r.choice.team.id,
                name: r.choice.team.name,
                skill: r.choice.team.skill,
                size: r.choice.team.size,
                km: Math.round(r.choice.km),
                match: Math.round(r.choice.match),
              }
            : null,
        })),
        relief: {
          key: movesKey(moves),
          transfers: moves,
          unneededSurplus: idleSurplus(state).map(({ district, good, surplus }) => ({ district, good, surplus })),
        },
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    if (error instanceof WorkspaceAccessError) return Response.json({ error: error.message }, { status: error.status });
    console.error("[resqnet] recommendations failed", error);
    return Response.json({ error: "Recommendations are temporarily unavailable." }, { status: 503 });
  }
}
