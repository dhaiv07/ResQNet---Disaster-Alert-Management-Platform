import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import { roleFromAppMetadata } from "./review-policy";
import { initial, type Mode, type State } from "./response";
import { serverDatabaseConfigured, supabaseSecretKey, supabaseUrl } from "./supabase-config";
import {
  WorkspaceAccessError,
  type Snapshot,
  type WorkspaceStore,
} from "./workspace";

/* ------------------------------------------------------------------ */
/* Supabase (production)                                               */
/* ------------------------------------------------------------------ */

let admin: SupabaseClient | undefined;
function database() {
  return (admin ??= createClient(supabaseUrl, supabaseSecretKey(), {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: { fetch: (input, init) => fetch(input, { ...init, cache: "no-store" }) },
  }));
}

async function syncById(
  table: string,
  mode: Mode,
  rows: Record<string, unknown>[],
) {
  const db = database();
  const { data: existing, error: readErr } = await db
    .from(table)
    .select("id")
    .eq("workspace", mode);
  if (readErr) return readErr;

  if (rows.length > 0) {
    const { error: upErr } = await db
      .from(table)
      .upsert(rows, { onConflict: "workspace,id" });
    if (upErr) return upErr;
  }

  const keep = new Set(rows.map((r) => String(r.id)));
  const stale = (existing || [])
    .map((r) => String((r as { id: string }).id))
    .filter((id) => !keep.has(id));
  if (stale.length > 0) {
    const { error: delErr } = await db
      .from(table)
      .delete()
      .eq("workspace", mode)
      .in("id", stale);
    if (delErr) return delErr;
  }
  return null;
}

async function syncStock(mode: Mode, state: State, nowIso: string) {
  const db = database();
  const rows = state.stock
    .filter((x) => x.onHand > 0 || x.demand > 0)
    .map((x) => ({
      workspace: mode,
      district: x.district,
      good: x.good,
      on_hand: x.onHand,
      demand: x.demand,
      updated_at: nowIso,
    }));
  const { data: existing, error: readErr } = await db
    .from("relief_inventory")
    .select("district,good")
    .eq("workspace", mode);
  if (readErr) return readErr;

  if (rows.length > 0) {
    const { error: upErr } = await db
      .from("relief_inventory")
      .upsert(rows, { onConflict: "workspace,district,good" });
    if (upErr) return upErr;
  }

  const keep = new Set(rows.map((r) => r.district + "|" + r.good));
  const stale = ((existing || []) as { district: string; good: string }[]).filter(
    (r) => !keep.has(r.district + "|" + r.good),
  );
  for (const r of stale) {
    const { error: delErr } = await db
      .from("relief_inventory")
      .delete()
      .eq("workspace", mode)
      .eq("district", r.district)
      .eq("good", r.good);
    if (delErr) return delErr;
  }
  return null;
}

/** Mirror workspace state into normalized Postgres tables for Supabase Table Editor & SQL queries. */
async function syncRelationalTables(mode: Mode, state: State) {
  const nowIso = new Date().toISOString();
  const results = await Promise.all([
    syncById(
      "incidents",
      mode,
      state.incidents.map((i) => ({
        workspace: mode,
        id: i.id,
        title: i.title,
        district: i.district,
        kind: i.kind,
        severity: i.severity,
        people: i.people,
        source: i.source,
        details: i.details,
        status: i.status,
        team_id: i.team ?? null,
        lat: i.lat ?? null,
        lon: i.lon ?? null,
        accuracy: i.accuracy ?? null,
        reported_at: new Date(i.at).toISOString(),
        updated_at: nowIso,
      })),
    ),
    syncById(
      "rescue_teams",
      mode,
      state.teams.map((t) => ({
        workspace: mode,
        id: t.id,
        name: t.name,
        district: t.district,
        skill: t.skill,
        crew_size: t.size,
        updated_at: nowIso,
      })),
    ),
    syncById(
      "relief_transfers",
      mode,
      state.transfers.map((tr) => ({
        workspace: mode,
        id: tr.id,
        from_district: tr.from,
        to_district: tr.to,
        good: tr.good,
        qty: tr.qty,
        km: tr.km ?? null,
        transferred_at: new Date(tr.at).toISOString(),
      })),
    ),
    syncById(
      "alerts",
      mode,
      state.alerts.map((a) => ({
        workspace: mode,
        id: a.id,
        title: a.title,
        body: a.body,
        district: a.district,
        level: a.level,
        kind: a.kind ?? null,
        created_at: new Date(a.at).toISOString(),
      })),
    ),
    syncStock(mode, state, nowIso),
  ]);
  for (const err of results) {
    if (err) console.warn("[resqnet] relational sync skipped:", err.message);
  }
}

const supabaseStore: WorkspaceStore = {
  kind: "supabase",
  async authorize(request) {
    const token = request.headers.get("authorization")?.match(/^Bearer (\S+)$/i)?.[1];
    // Anyone may read either workspace; making changes requires signing in.
    if (request.method === "GET" && !token) return { id: "anonymous", email: null, role: "citizen" };
    if (!token) throw new WorkspaceAccessError(401, "Sign in with Google to make changes in this workspace.");
    const { data, error } = await database().auth.getUser(token);
    if (error && (!error.status || error.status >= 500)) throw error;
    if (error || !data.user) throw new WorkspaceAccessError(401, "Your session expired. Sign in again.");
    return { id: data.user.id, email: data.user.email ?? null, role: roleFromAppMetadata(data.user.app_metadata?.resqnet_role) };
  },
  async read(mode) {
    const table = database().from("workspaces");
    const lookup = () => table.select("revision,data").eq("id", mode).maybeSingle();
    let row = await lookup();
    if (row.error) throw row.error;
    if (!row.data) {
      const seed = initial(mode, Date.now());
      const { error } = await table.upsert(
        { id: mode, revision: 0, data: seed },
        { onConflict: "id", ignoreDuplicates: true },
      );
      if (error) throw error;
      row = await lookup();
      await syncRelationalTables(mode, seed).catch(() => undefined);
    }
    if (row.error || !row.data) throw row.error || Error("Workspace unavailable.");
    return { revision: row.data.revision as number, state: row.data.data as State };
  },
  async save(mode, revision, state) {
    const { data, error } = await database()
      .from("workspaces")
      .update({ revision: revision + 1, data: state, updated_at: new Date().toISOString() })
      .eq("id", mode)
      .eq("revision", revision)
      .select("id");
    if (error) throw error;
    if (data.length !== 1) return false;
    await syncRelationalTables(mode, state).catch(() => undefined);
    return true;
  },
  async log(mode, actor, action) {
    const { revision: _revision, ...payload } = action;
    void _revision;
    const { error } = await database().from("workspace_events").insert({
      workspace: mode,
      type: String(action.type ?? "unknown"),
      actor_id: actor.id === "anonymous" ? null : actor.id,
      actor_email: actor.email,
      payload,
    });
    if (error) console.warn("[resqnet] audit log skipped:", error.message);
  },
};

/* ------------------------------------------------------------------ */
/* Local fallback (development without Supabase)                       */
/* ------------------------------------------------------------------ */

type Saved = Partial<Record<Mode, Snapshot>>;
const onVercel = Boolean(process.env.VERCEL);
const dataFile = path.join(process.cwd(), ".data", "workspaces.json");
const memory = globalThis as typeof globalThis & { __resqnet?: Saved; __resqnetLock?: Promise<unknown> };

async function load(): Promise<Saved> {
  if (memory.__resqnet) return memory.__resqnet;
  let saved: Saved = {};
  if (!onVercel) {
    try {
      saved = JSON.parse(await readFile(dataFile, "utf8")) as Saved;
    } catch {
      saved = {};
    }
  }
  return (memory.__resqnet = saved);
}
async function persist(saved: Saved) {
  memory.__resqnet = saved;
  if (onVercel) return;
  await mkdir(path.dirname(dataFile), { recursive: true });
  const temp = dataFile + ".tmp";
  await writeFile(temp, JSON.stringify(saved));
  await rename(temp, dataFile);
}
/** Serialise writers inside this server process. */
function locked<T>(work: () => Promise<T>): Promise<T> {
  const run = (memory.__resqnetLock ?? Promise.resolve()).then(work, work);
  memory.__resqnetLock = run.catch(() => undefined);
  return run;
}
const clone = <T,>(v: T): T => structuredClone(v);

const localStore: WorkspaceStore = {
  kind: onVercel ? "memory" : "local-file",
  async authorize(_request, mode) {
    if (onVercel && mode === "live")
      throw new WorkspaceAccessError(
        503,
        "Connect the Supabase database to use the live workspace on a deployed site.",
      );
    return { id: "local", email: null, role: "citizen" };
  },
  async read(mode) {
    return locked(async () => {
      const saved = await load();
      if (!saved[mode]) {
        saved[mode] = { revision: 0, state: initial(mode, Date.now()) };
        await persist(saved);
      }
      return clone(saved[mode]!);
    });
  },
  async save(mode, revision, state) {
    return locked(async () => {
      const saved = await load();
      if ((saved[mode]?.revision ?? 0) !== revision) return false;
      saved[mode] = { revision: revision + 1, state: clone(state) };
      await persist(saved);
      return true;
    });
  },
  async log() {
    /* The local fallback keeps decisions in the workspace state only. */
  },
};

export const workspaceStore: WorkspaceStore = serverDatabaseConfigured() ? supabaseStore : localStore;
