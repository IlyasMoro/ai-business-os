"use client";

import { useEffect, useRef, useSyncExternalStore } from "react";
import Link from "next/link";
import { CircleHelp, CreditCard, LogOut, Menu, Monitor, Moon, Plug, Settings, Sun, UserRound, ShieldCheck, Users, X } from "@/components/ui/icons";
import { logout } from "@/lib/actions/auth";
import { COMPANY_NAME } from "@/lib/brand";
import { cn } from "@/lib/utils";

type Role = "OWNER" | "ADMIN" | "EMPLOYEE";
type Theme = "light" | "dark" | "system";

const ROLE_LABEL: Record<Role, string> = { OWNER: "Owner", ADMIN: "Admin", EMPLOYEE: "Employee" };

// ---------- Theme ----------
// Stored in localStorage as "light", "dark" (the default) or "system";
// app/layout.tsx applies it before the first paint.

function readTheme(): Theme {
  try {
    const value = localStorage.getItem("theme");
    return value === "light" || value === "system" ? value : "dark";
  } catch {
    return "dark";
  }
}

function applyTheme(theme: Theme) {
  const light = theme === "light" || (theme === "system" && window.matchMedia("(prefers-color-scheme: light)").matches);
  document.documentElement.classList.toggle("light", light);
}

function subscribeTheme(callback: () => void) {
  window.addEventListener("theme-change", callback);
  return () => window.removeEventListener("theme-change", callback);
}

function setTheme(theme: Theme) {
  try {
    localStorage.setItem("theme", theme);
  } catch {
    // Private windows: it still applies for this visit, it just won't be remembered.
  }
  applyTheme(theme);
  window.dispatchEvent(new Event("theme-change"));
}

const THEMES: { value: Theme; label: string; icon: typeof Sun }[] = [
  { value: "light", label: "Light", icon: Sun },
  { value: "dark", label: "Dark", icon: Moon },
  { value: "system", label: "System", icon: Monitor },
];

const itemClass =
  "-mx-3 flex min-h-11 w-[calc(100%+1.5rem)] items-center gap-3.5 rounded-lg px-3 text-left text-[15px] text-slate-200 transition-colors hover:bg-white/[0.06] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-cyan-400 light:text-slate-700 light:hover:bg-slate-900/5 light:hover:text-slate-900";
const iconClass = "h-5 w-5 shrink-0 text-slate-400 light:text-slate-500";
const TONE = { ok: "text-slate-400 light:text-slate-500", warn: "text-amber-300 light:text-amber-700", bad: "text-red-300 light:text-red-700" };

/** Gives the page its scrolling back after the panel closes. */
function unlockPage() {
  document.documentElement.style.overflow = "";
  document.body.style.paddingRight = "";
}

/** "Menu" at the end of the top bar. It slides a panel in from the right with
 * everything about the account rather than the daily work: who is signed in,
 * company settings and billing (by role), appearance, help and sign out. */
export function UserMenu({
  userName,
  email,
  role,
  companyName,
  status,
}: {
  userName: string;
  email: string;
  role: Role;
  companyName: string;
  /** The trial countdown or a billing problem, shown beside Plan and billing. */
  status: { text: string | null; short?: string; tone: "ok" | "warn" | "bad" };
}) {
  const panelRef = useRef<HTMLDialogElement>(null);
  const theme = useSyncExternalStore(subscribeTheme, readTheme, () => "dark" as Theme);
  const initial = userName.trim().charAt(0).toUpperCase() || "?";
  const manages = role === "OWNER" || role === "ADMIN";
  const urgent = role === "OWNER" && status.text !== null && status.tone !== "ok";

  const show = () => {
    // The page behind stays still, without jumping sideways as its scrollbar goes.
    const bar = window.innerWidth - document.documentElement.clientWidth;
    document.documentElement.style.overflow = "hidden";
    document.body.style.paddingRight = bar ? `${bar}px` : "";
    panelRef.current?.showModal();
  };
  const close = () => panelRef.current?.close();
  useEffect(() => unlockPage, []);

  // "System" follows the device when its light or dark setting changes.
  useEffect(() => {
    if (theme !== "system") return;
    const media = window.matchMedia("(prefers-color-scheme: light)");
    const follow = () => applyTheme("system");
    media.addEventListener("change", follow);
    return () => media.removeEventListener("change", follow);
  }, [theme]);

  const item = (href: string, label: string, Icon: typeof Sun, note?: React.ReactNode) => (
    <Link href={href} onClick={close} className={itemClass}>
      <Icon aria-hidden className={iconClass} />
      <span className="flex-1">{label}</span>
      {note}
    </Link>
  );

  return (
    <>
      <button
        type="button"
        onClick={show}
        aria-haspopup="dialog"
        aria-label={urgent ? `Menu, ${status.text}` : "Menu"}
        className="relative flex h-10 min-w-10 shrink-0 items-center justify-center gap-2 rounded-full text-sm font-medium text-slate-300 transition-colors hover:bg-white/[0.06] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 lg:px-3 light:text-slate-600 light:hover:bg-slate-900/5 light:hover:text-slate-900"
      >
        <Menu aria-hidden className="h-5 w-5" />
        <span className="hidden lg:inline">Menu</span>
        {urgent && <span aria-hidden className={cn("absolute right-1.5 top-1.5 h-2 w-2 rounded-full", status.tone === "bad" ? "bg-red-500" : "bg-amber-400")} />}
      </button>

      <dialog
        ref={panelRef}
        aria-label="Menu"
        onClose={unlockPage}
        // Only the darkened page outside the panel reports the dialog itself.
        onClick={(e) => e.target === e.currentTarget && close()}
        className="account-panel"
      >
        <div className="flex min-h-full flex-col px-5 pb-5 pt-4">
          <div className="flex items-start gap-3.5 pb-5">
            <span aria-hidden className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full border border-cyan-400/40 bg-cyan-400/10 text-lg font-semibold text-cyan-200 light:border-cyan-600/30 light:text-cyan-800">
              {initial}
            </span>
            <div className="min-w-0 flex-1 pt-0.5">
              <p className="truncate text-base font-semibold text-slate-50 light:text-slate-900">{userName}</p>
              <p className="truncate text-sm text-slate-400 light:text-slate-500">{email}</p>
              <p className="mt-1 text-sm text-slate-400 light:text-slate-500">
                {ROLE_LABEL[role]} · {companyName}
              </p>
            </div>
            <button
              type="button"
              onClick={close}
              aria-label="Close the menu"
              className="-mr-2 flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-white/[0.06] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 light:text-slate-500 light:hover:bg-slate-900/5 light:hover:text-slate-900"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <nav aria-label="Account and company" className="border-t border-white/10 py-2 light:border-slate-200">
            {item("/dashboard/account", "My account", UserRound)}
            {manages && item("/dashboard/settings", "Company settings", Settings)}
            {manages && item("/dashboard/team", "Team and roles", Users)}
            {role === "OWNER" && item("/dashboard/security", "Security", ShieldCheck)}
            {manages && item("/dashboard/integrations", "Integrations", Plug)}
            {role === "OWNER" &&
              item(
                "/dashboard/billing",
                "Plan and billing",
                CreditCard,
                status.text && <span className={cn("text-xs tabular-nums", TONE[status.tone])}>{status.short ?? status.text}</span>,
              )}
          </nav>

          <div className="border-t border-white/10 py-4 light:border-slate-200">
            <p className="mb-2 text-sm text-slate-400 light:text-slate-500">Appearance</p>
            <div role="radiogroup" aria-label="Appearance" className="grid grid-cols-3 gap-1 rounded-lg bg-white/[0.05] p-1 light:bg-slate-100">
              {THEMES.map(({ value, label, icon: Icon }) => (
                <button
                  key={value}
                  type="button"
                  role="radio"
                  aria-checked={theme === value}
                  onClick={() => setTheme(value)}
                  className={cn(
                    "flex h-9 items-center justify-center gap-1.5 rounded-md text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400",
                    theme === value
                      ? "bg-white/[0.12] font-medium text-white light:bg-white light:text-slate-900 light:shadow-sm"
                      : "text-slate-400 hover:text-white light:text-slate-600 light:hover:text-slate-900"
                  )}
                >
                  <Icon aria-hidden className="h-4 w-4" />
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="border-t border-white/10 pt-2 light:border-slate-200">
            {item("/#faq", "Help and FAQ", CircleHelp)}
            <form action={logout}>
              <button type="submit" className={itemClass}>
                <LogOut aria-hidden className={iconClass} />
                Sign out
              </button>
            </form>
          </div>
          <p className="mt-auto pt-4 text-xs text-slate-500">AIBOS ERP by {COMPANY_NAME}</p>
        </div>
      </dialog>
    </>
  );
}
