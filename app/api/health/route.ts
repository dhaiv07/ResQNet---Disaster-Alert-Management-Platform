import { workspaceStore } from "@/lib/workspace-store";
import { browserAuthConfigured } from "@/lib/supabase-config";

export const dynamic = "force-dynamic";

/** Deployment check: which storage backend is active and whether sign-in is configured. */
export function GET() {
  return Response.json(
    {
      ok: true,
      storage: workspaceStore.kind,
      supabaseAuth: browserAuthConfigured,
      vercel: Boolean(process.env.VERCEL),
      region: process.env.VERCEL_REGION ?? null,
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
