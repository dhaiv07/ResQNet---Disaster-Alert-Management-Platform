"use client";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { User } from "@supabase/supabase-js";
import { ChevronRight, LogOut, ShieldCheck, UserRound } from "lucide-react";
import { browserAuth } from "../lib/browser-auth";

/* ------------------------------------------------------------------ */
/* Shared sign-in state (one Supabase subscription for the whole page)  */
/* ------------------------------------------------------------------ */

type AuthState = { user: User | null; error: string };
const signedOut: AuthState = { user: null, error: "" };
let state: AuthState = signedOut;
let started = false;
const listeners = new Set<() => void>();
function set(next: Partial<AuthState>) {
  state = { ...state, ...next };
  listeners.forEach((l) => l());
}
function start() {
  if (started) return;
  started = true;
  const callback = new URL(location.href);
  const oauthError =
    callback.searchParams.get("error_description") ||
    callback.searchParams.get("error") ||
    new URLSearchParams(callback.hash.slice(1)).get("error");
  if (oauthError) set({ error: "Google sign-in did not finish (" + oauthError + "). You can try again." });
  browserAuth()
    ?.then((client) => {
      client.auth.getUser().then(({ data }) => set({ user: data.user ?? null }));
      client.auth.onAuthStateChange((event, session) => {
        set({ user: session?.user ?? null });
        if (event === "SIGNED_OUT") location.reload();
      });
    })
    .catch(() => set({ error: "Google sign-in is unavailable. Check the Supabase connection." }));
}
function subscribe(listener: () => void) {
  listeners.add(listener);
  start();
  return () => listeners.delete(listener);
}
export function useAuthUser() {
  return useSyncExternalStore(
    subscribe,
    () => state,
    () => signedOut,
  );
}

const notConnected =
  "Google sign-in is ready but not connected yet. Add your Supabase URL and publishable key to .env.local (or the Vercel environment variables) and enable the Google provider in Supabase. Until then you can keep using the local workspace.";

async function signInWithGoogle() {
  const client = await browserAuth();
  if (!client) throw Error(notConnected);
  const { error } = await client.auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo: location.origin + "/console", queryParams: { prompt: "select_account" } },
  });
  if (error) throw Error("Google sign-in is unavailable. Check the connection and try again.");
}
async function signOut() {
  const client = await browserAuth();
  const { error } = (await client?.auth.signOut({ scope: "local" })) ?? {};
  if (error) throw Error("Could not sign out. Try again.");
}

/* ------------------------------------------------------------------ */
/* UI                                                                  */
/* ------------------------------------------------------------------ */

function GoogleLogo() {
  return (
    <svg className="google-logo" width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </svg>
  );
}

function Avatar({ user, size }: { user: User | null; size: number }) {
  const name = (user?.user_metadata?.full_name as string | undefined) || user?.email || "";
  const photo = user?.user_metadata?.avatar_url as string | undefined;
  if (photo)
    // eslint-disable-next-line @next/next/no-img-element
    return <img className="profile-photo" src={photo} alt="" width={size} height={size} referrerPolicy="no-referrer" />;
  if (user) return <span className="profile-initial">{name.slice(0, 1).toUpperCase()}</span>;
  return <UserRound />;
}

/**
 * Profile button with a dropdown that holds "Sign in with Google"
 * (or the signed-in account and "Sign out") and the workspace switcher.
 */
export function ProfileMenu({
  variant,
  workspaceHref,
  onWorkspace,
}: {
  /** "header": site navigation icon. "console": round avatar in the console bar. */
  variant: "header" | "console";
  workspaceHref?: string;
  onWorkspace?: () => void;
}) {
  const { user, error } = useAuthUser();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  /** Horizontal nudge so the dropdown stays on screen on narrow layouts. */
  const [shift, setShift] = useState(0);
  const root = useRef<HTMLDivElement>(null);
  const toggle = () => {
    if (!open && root.current) {
      const right = root.current.getBoundingClientRect().right;
      const width = Math.min(300, window.innerWidth - 24);
      setShift(Math.max(0, 12 - (right - width)));
    }
    setOpen(!open);
  };

  useEffect(() => {
    if (!open) return;
    const outside = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    const key = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("pointerdown", outside);
    window.addEventListener("keydown", key);
    return () => {
      window.removeEventListener("pointerdown", outside);
      window.removeEventListener("keydown", key);
    };
  }, [open]);

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setMessage("");
    try {
      await action();
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Something went wrong. Try again.");
    } finally {
      setBusy(false);
    }
  }

  const name = (user?.user_metadata?.full_name as string | undefined) || user?.email || "";
  const coordinator = user?.app_metadata?.resqnet_role === "coordinator";
  const notice = message || error;
  return (
    <div className={"profile-menu " + variant} ref={root}>
      <button
        type="button"
        className={variant === "console" ? "avatar profile-button" : "profile-button"}
        aria-label={user ? "Account: " + name : "Account and sign in"}
        aria-haspopup="true"
        aria-expanded={open}
        title={user ? name : "Account and sign in"}
        onClick={toggle}
      >
        <Avatar user={user} size={variant === "console" ? 29 : 28} />
        {error && !open && <i className="profile-alert" aria-hidden="true" />}
      </button>
      {open && (
        <div className="profile-pop" role="dialog" aria-label="Account" style={shift ? { right: -shift } : undefined}>
          <div className="profile-head">
            <span className="profile-big">
              <Avatar user={user} size={40} />
            </span>
            <span>
              <strong>{user ? name : "Not signed in"}</strong>
              <small>
                {user
                  ? (user.email ?? "") + (coordinator ? " · Coordinator" : "")
                  : "Sign in to report and coordinate in the shared workspace."}
              </small>
            </span>
          </div>
          {user ? (
            <button type="button" className="profile-item" disabled={busy} onClick={() => run(signOut)}>
              <LogOut />
              Sign out
            </button>
          ) : (
            <button type="button" className="google-sign-in" disabled={busy} onClick={() => run(signInWithGoogle)}>
              <GoogleLogo />
              <span>{busy ? "Opening Google…" : "Sign in with Google"}</span>
            </button>
          )}
          {notice && (
            <p className="profile-notice" role="status">
              {notice}
            </p>
          )}
          {user && !coordinator && (
            <p className="profile-hint">
              <ShieldCheck />
              The live workspace needs the coordinator role.
            </p>
          )}
          <div className="profile-sep" />
          {onWorkspace ? (
            <button
              type="button"
              className="profile-item"
              onClick={() => {
                setOpen(false);
                onWorkspace();
              }}
            >
              Select workspace
              <ChevronRight className="profile-chevron" />
            </button>
          ) : (
            <a className="profile-item" href={workspaceHref} onClick={() => setOpen(false)}>
              Select workspace
              <ChevronRight className="profile-chevron" />
            </a>
          )}
        </div>
      )}
    </div>
  );
}
