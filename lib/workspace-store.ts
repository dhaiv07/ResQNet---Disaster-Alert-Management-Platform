import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";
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

const supabaseStore: WorkspaceStore = {
  kind: "supabase",
  async authorize(request, mode) {
    const token = request.headers.get("authorization")?.match(/^Bearer (\S+)$/i)?.[1];
    // Anyone may read the exercise workspace.
    if (mode === "demo" && request.method === "GET" && !token) return { id: "anonymous", email: null };
    if (!token) throw new WorkspaceAccessError(401, "Sign in with Google to make changes in this workspace.");
    const { data, error } = await database().auth.getUser(token);
    if (error && (!error.status || error.status >= 500)) throw error;
    if (error || !data.user) throw new WorkspaceAccessError(401, "Your session expired. Sign in again.");
    if (mode === "live" && data.user.app_metadata?.resqnet_role !== "coordinator") {
      throw new WorkspaceAccessError(
        403,
        "Your account needs coordinator access to open the live workspace. Ask an administrator to grant the coordinator role.",
      );
    }
    return { id: data.user.id, email: data.user.email ?? null };
  },
  async read(mode) {
    const table = database().from("workspaces");
    const lookup = () => table.select("revision,data").eq("id", mode).maybeSingle();
    let row = await lookup();
    if (row.error) throw row.error;
    if (!row.data) {
      const { error } = await table.upsert(
        { id: mode, revision: 0, data: initial(mode, Date.now()) },
        { onConflict: "id", ignoreDuplicates: true },
      );
      if (error) throw error;
      row = await lookup();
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
    return data.length === 1;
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
    return { id: "local", email: null };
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
