import type { Mode, State } from "./response";

export type Snapshot = { state: State; revision: number };
export type StorageKind = "supabase" | "local-file" | "memory";
export type Actor = { id: string; email: string | null; role: "coordinator" | "citizen" };

export interface WorkspaceStore {
  kind: StorageKind;
  /** Throws WorkspaceAccessError when the request may not use this mode. */
  authorize(request: Request, mode: Mode): Promise<Actor>;
  read(mode: Mode): Promise<Snapshot>;
  /** Compare-and-swap: returns false when another writer saved first. */
  save(mode: Mode, revision: number, state: State): Promise<boolean>;
  /** Best-effort audit trail of coordination decisions. */
  log(mode: Mode, actor: Actor, action: Record<string, unknown>): Promise<void>;
}

export class WorkspaceAccessError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}
