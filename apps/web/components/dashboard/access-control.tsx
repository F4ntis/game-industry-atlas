"use client";

import { useState } from "react";
import Image from "next/image";
import { AlertCircle, CheckCircle2, LoaderCircle, RefreshCw, ShieldCheck, UserRound, XCircle } from "lucide-react";

type RoleKey = "administrator" | "submitter" | "reviewer" | "publisher" | "source_manager";
type AccountStatus = "pending" | "active" | "suspended";
type RoleInfo = { roleKey: RoleKey; displayName: string; description: string };
type UserItem = {
  id: string;
  githubUserId: string;
  githubLogin: string;
  displayName: string | null;
  avatarUrl: string | null;
  accountStatus: AccountStatus;
  roles: RoleKey[];
  grantedRoles: Array<{ roleKey: RoleKey; grantedAt: string; grantedByLogin: string | null }>;
  firstLoginAt: string;
  lastLoginAt: string;
};
type Directory = { items: UserItem[]; roles: RoleInfo[] };

const inputClass = "w-full rounded-lg border border-white/[0.09] bg-[#0b0b0e] px-3 py-2.5 text-[11px] text-zinc-200 outline-none transition placeholder:text-zinc-700 focus:border-sky-400/40";
const buttonClass = "inline-flex items-center justify-center gap-2 rounded-lg border border-white/[0.1] bg-white/[0.045] px-3 py-2.5 text-[10px] font-semibold text-zinc-300 transition hover:border-white/20 hover:bg-white/[0.075] disabled:cursor-not-allowed disabled:opacity-40";

function formatDate(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "Unknown" : new Intl.DateTimeFormat("en", { dateStyle: "medium", timeStyle: "short" }).format(date);
}

function statusStyle(status: AccountStatus) {
  if (status === "active") return "border-emerald-500/20 bg-emerald-500/[0.05] text-emerald-300";
  if (status === "suspended") return "border-red-500/20 bg-red-500/[0.05] text-red-300";
  return "border-amber-500/20 bg-amber-500/[0.05] text-amber-300";
}

export function AccessControl() {
  const [directory, setDirectory] = useState<Directory | null>(null);
  const [busy, setBusy] = useState(false);
  const [query, setQuery] = useState("");
  const [rationales, setRationales] = useState<Record<string, string>>({});
  const [notice, setNotice] = useState<{ kind: "success" | "error"; message: string } | null>(null);

  async function request<T>(path: string, method = "GET", body?: Record<string, unknown>): Promise<T> {
    const response = await fetch(path, {
      method,
      cache: "no-store",
      headers: body ? { "Content-Type": "application/json" } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });
    const result = await response.json() as { data?: T; message?: string };
    if (!response.ok) throw new Error(result.message ?? "The access-control request failed.");
    return result.data as T;
  }

  async function load() {
    setBusy(true);
    setNotice(null);
    try {
      setDirectory(await request<Directory>("/api/access-control"));
    } catch (error) {
      setNotice({ kind: "error", message: error instanceof Error ? error.message : "Could not load accounts." });
    } finally {
      setBusy(false);
    }
  }

  async function changeRole(user: UserItem, role: RoleKey, enabled: boolean) {
    const rationale = rationales[user.id]?.trim() ?? "";
    if (rationale.length < 8) {
      setNotice({ kind: "error", message: "Add an audit rationale of at least eight characters before changing a role." });
      return;
    }
    setBusy(true);
    setNotice(null);
    try {
      await request("/api/access-control", "PATCH", {
        action: "set_role",
        targetUserId: user.id,
        roleKey: role,
        enabled,
        rationale,
      });
      setNotice({ kind: "success", message: enabled ? "Role granted and recorded." : "Role revoked and recorded." });
      await load();
    } catch (error) {
      setNotice({ kind: "error", message: error instanceof Error ? error.message : "Role update failed." });
    } finally {
      setBusy(false);
    }
  }

  async function changeStatus(user: UserItem, accountStatus: "active" | "suspended") {
    const rationale = rationales[user.id]?.trim() ?? "";
    if (rationale.length < 8) {
      setNotice({ kind: "error", message: "Add an audit rationale of at least eight characters before changing account status." });
      return;
    }
    setBusy(true);
    setNotice(null);
    try {
      await request("/api/access-control", "PATCH", {
        action: "set_status",
        targetUserId: user.id,
        accountStatus,
        rationale,
      });
      setNotice({ kind: "success", message: accountStatus === "active" ? "Account reactivated." : "Account suspended." });
      await load();
    } catch (error) {
      setNotice({ kind: "error", message: error instanceof Error ? error.message : "Account update failed." });
    } finally {
      setBusy(false);
    }
  }

  const filtered = (directory?.items ?? []).filter((user) => {
    const needle = query.trim().toLowerCase();
    return !needle || user.githubLogin.toLowerCase().includes(needle) ||
      user.githubUserId.includes(needle) || (user.displayName ?? "").toLowerCase().includes(needle);
  });

  return (
    <div className="space-y-5">
      <section className="rounded-xl border border-white/[0.07] bg-[#101013] p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 text-[9px] font-semibold tracking-[0.16em] text-sky-300/70">
              <ShieldCheck className="size-3.5" /> IDENTITY AND PERMISSIONS
            </div>
            <h1 className="mt-2 text-xl font-semibold text-zinc-100">Account access control</h1>
            <p className="mt-1 max-w-3xl text-[11px] leading-relaxed text-zinc-500">
              GitHub OAuth identities, explicit role grants and account suspension. Every role or status change is recorded with the administrator identity and rationale.
            </p>
          </div>
          <button type="button" onClick={load} disabled={busy} className={buttonClass}>
            {busy ? <LoaderCircle className="size-3.5 animate-spin" /> : <RefreshCw className="size-3.5" />}
            Load accounts
          </button>
        </div>
        <div className="mt-4 grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto]">
          <label className="block text-[9px] font-semibold uppercase tracking-[0.12em] text-zinc-500">
            Find GitHub account
            <input value={query} onChange={(event) => setQuery(event.target.value)} className={inputClass + " mt-1.5"} placeholder="Login, display name or numeric GitHub ID" />
          </label>
          <div className="flex items-end text-[9px] text-zinc-600">
            {directory ? filtered.length + " of " + directory.items.length + " accounts" : "No account list loaded"}
          </div>
        </div>
        {notice && (
          <div className={`mt-3 flex items-start gap-2 rounded-lg border px-3 py-2.5 text-[10px] ${notice.kind === "error" ? "border-red-500/20 bg-red-500/[0.05] text-red-200/80" : "border-emerald-500/20 bg-emerald-500/[0.05] text-emerald-200/80"}`}>
            {notice.kind === "error" ? <AlertCircle className="mt-0.5 size-3.5 shrink-0" /> : <CheckCircle2 className="mt-0.5 size-3.5 shrink-0" />}
            {notice.message}
          </div>
        )}
      </section>

      {directory && (
        <section className="space-y-3">
          {filtered.map((user) => (
            <article key={user.id} className="rounded-xl border border-white/[0.07] bg-[#101013] p-4 sm:p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex min-w-0 items-center gap-3">
                  {user.avatarUrl ? (
                    // GitHub profile avatars are public OAuth profile metadata.
                    <Image src={user.avatarUrl} alt="" width={40} height={40} unoptimized className="size-10 rounded-full border border-white/10" />
                  ) : (
                    <div className="flex size-10 items-center justify-center rounded-full border border-white/10 bg-white/[0.04] text-zinc-500"><UserRound className="size-4" /></div>
                  )}
                  <div className="min-w-0">
                    <div className="truncate text-[12px] font-semibold text-zinc-200">{user.displayName || user.githubLogin}</div>
                    <div className="mt-0.5 text-[10px] text-zinc-500">@{user.githubLogin} · GitHub ID {user.githubUserId}</div>
                    <div className="mt-1 text-[8px] text-zinc-600">Last sign-in {formatDate(user.lastLoginAt)}</div>
                  </div>
                </div>
                <span className={`rounded border px-2.5 py-1 text-[8px] uppercase tracking-wider ${statusStyle(user.accountStatus)}`}>{user.accountStatus}</span>
              </div>

              <div className="mt-4 grid gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(220px,0.8fr)]">
                <div className="rounded-lg border border-white/[0.06] bg-[#0b0b0e] p-3">
                  <div className="mb-2 text-[8px] font-semibold uppercase tracking-wider text-zinc-600">Role grants</div>
                  <div className="grid gap-2 sm:grid-cols-2">
                    {directory.roles.map((role) => {
                      const enabled = user.grantedRoles.some((grant) => grant.roleKey === role.roleKey);
                      return (
                        <label key={role.roleKey} className="flex items-start gap-2 rounded-md border border-white/[0.045] p-2.5">
                          <input
                            type="checkbox"
                            checked={enabled}
                            disabled={busy || user.accountStatus === "suspended"}
                            onChange={(event) => void changeRole(user, role.roleKey, event.target.checked)}
                            className="mt-0.5 accent-sky-400"
                          />
                          <span className="min-w-0">
                            <span className="block text-[9px] font-semibold text-zinc-300">{role.displayName}</span>
                            <span className="mt-0.5 block text-[8px] leading-relaxed text-zinc-600">{role.description}</span>
                          </span>
                        </label>
                      );
                    })}
                  </div>
                  {user.grantedRoles.length > 0 && (
                    <div className="mt-3 border-t border-white/[0.05] pt-2 text-[8px] text-zinc-600">
                      {user.grantedRoles.map((grant) => roleLabel(grant.roleKey) + " · " + (grant.grantedByLogin ? "granted by @" + grant.grantedByLogin : "bootstrap grant")).join("  |  ")}
                    </div>
                  )}
                </div>
                <div className="space-y-2 rounded-lg border border-white/[0.06] bg-[#0b0b0e] p-3">
                  <label className="block text-[8px] font-semibold uppercase tracking-wider text-zinc-600">
                    Audit rationale required for the next change
                    <textarea
                      rows={3}
                      value={rationales[user.id] ?? ""}
                      onChange={(event) => setRationales((current) => ({ ...current, [user.id]: event.target.value }))}
                      minLength={8}
                      maxLength={2000}
                      className={inputClass + " mt-1.5"}
                      placeholder="Explain why this role or account-status change is justified."
                    />
                  </label>
                  {user.accountStatus === "suspended" ? (
                    <button type="button" disabled={busy} onClick={() => void changeStatus(user, "active")} className={buttonClass}>
                      <CheckCircle2 className="size-3.5" /> Reactivate account
                    </button>
                  ) : (
                    <button type="button" disabled={busy} onClick={() => void changeStatus(user, "suspended")} className={buttonClass + " border-red-500/20 text-red-300"}>
                      <XCircle className="size-3.5" /> Suspend account
                    </button>
                  )}
                  <p className="text-[8px] leading-relaxed text-zinc-600">
                    Role checkboxes save immediately. Changes require an active administrator. The final administrator cannot revoke or suspend their own last admin access.
                  </p>
                </div>
              </div>
            </article>
          ))}
          {!filtered.length && <div className="rounded-xl border border-dashed border-white/[0.08] bg-[#101013] p-10 text-center text-[10px] text-zinc-600">No matching GitHub accounts.</div>}
        </section>
      )}

      {directory && (
        <section className="rounded-xl border border-white/[0.06] bg-[#101013] p-4">
          <div className="text-[10px] font-semibold text-zinc-300">Role permission model</div>
          <div className="mt-2 grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
            {directory.roles.map((role) => (
              <div key={role.roleKey} className="rounded-lg bg-white/[0.025] p-3">
                <div className="text-[9px] font-semibold text-zinc-300">{role.displayName}</div>
                <p className="mt-1 text-[9px] leading-relaxed text-zinc-600">{role.description}</p>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

function roleLabel(role: RoleKey) {
  return ({
    administrator: "Administrator",
    submitter: "Submitter",
    reviewer: "Reviewer",
    publisher: "Publisher",
    source_manager: "Source manager",
  })[role];
}
