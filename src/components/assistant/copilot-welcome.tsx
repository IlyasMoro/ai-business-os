"use client";

import { useSyncExternalStore } from "react";
import Link from "next/link";
import { Boxes, LifeBuoy, Receipt, ShoppingCart, Upload, UserPlus, Users } from "@/components/ui/icons";
import { CopilotMark } from "@/components/brand/copilot-mark";
import type { Brief, BriefItem } from "@/lib/copilot-brief";
import { cn } from "@/lib/utils";

const ICON: Record<BriefItem["kind"], typeof Receipt> = { invoice: Receipt, stock: Boxes, ticket: LifeBuoy, order: ShoppingCart, deal: Users };

const FIRST_STEPS = [
  { href: "/dashboard/crm/new", icon: UserPlus, title: "Add your first customer" },
  { href: "/dashboard/inventory/new", icon: Boxes, title: "Add your first product" },
  { href: "/dashboard/crm/import", icon: Upload, title: "Import customers" },
];

const chip =
  "flex items-center gap-2 rounded-full border border-white/[0.11] px-4 py-2 text-sm text-slate-200 transition-colors hover:border-cyan-400/50 hover:bg-cyan-400/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 disabled:opacity-50 light:border-slate-300 light:bg-white/70 light:text-slate-700 light:hover:border-cyan-600/50 light:hover:bg-cyan-500/10 light:hover:text-slate-900";

const never = () => () => {};
const greet = () => {
  const h = new Date().getHours();
  return h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening";
};

/** The assistant's page before the first question. Kept calm on purpose: a
 * greeting, one large box (the children) in the middle, and one short row of
 * what is waiting today, each a click from an answer. A new company gets its
 * first steps in that row. */
export function Welcome({
  companyName,
  firstName,
  brief,
  onPick,
  disabled,
  children,
}: {
  companyName: string;
  firstName?: string;
  brief: Brief | null;
  onPick: (prompt: string) => void;
  disabled: boolean;
  children: React.ReactNode;
}) {
  // The visitor's own clock, not the server's.
  const hello = useSyncExternalStore(never, greet, () => "Hello");
  const items = brief?.items ?? [];
  const fresh = Boolean(brief?.isNew) && items.length === 0;

  const ideas = brief?.ideas ?? [];

  return (
    <div className="flex flex-1 flex-col">
      <div className="flex flex-1 flex-col justify-center py-8">
        <CopilotMark className="mx-auto h-12 w-12" />
        <h1 className="font-display mt-4 text-center text-2xl font-semibold text-slate-50 sm:text-[2rem] light:text-slate-900">
          {hello}
          {firstName ? `, ${firstName}` : ""}
        </h1>
        <p className="mb-8 mt-2 text-center text-base text-slate-400 light:text-slate-600">What do you want to know about {companyName}?</p>

        {children}

        <ul aria-label={fresh ? "First steps" : "Waiting for you today"} className="mx-auto mt-6 flex max-w-3xl flex-wrap justify-center gap-2.5">
          {fresh &&
            FIRST_STEPS.map((f) => (
              <li key={f.href}>
                <Link href={f.href} className={chip}>
                  <f.icon className="h-[18px] w-[18px] shrink-0 text-cyan-300 light:text-cyan-700" />
                  {f.title}
                </Link>
              </li>
            ))}
          {items.map((item) => {
            const Icon = ICON[item.kind];
            return (
              <li key={item.kind}>
                <button type="button" disabled={disabled} onClick={() => onPick(item.ask)} title={item.detail} className={chip}>
                  <Icon className={cn("h-[18px] w-[18px] shrink-0", item.urgent ? "text-red-400 light:text-red-600" : "text-cyan-300 light:text-cyan-700")} />
                  {item.title}
                </button>
              </li>
            );
          })}
          {/* With a busy list one general question is enough. */}
          {ideas.slice(0, items.length > 2 ? 1 : fresh ? 1 : 4).map((idea) => (
            <li key={idea}>
              <button type="button" disabled={disabled} onClick={() => onPick(idea)} className={chip}>
                {idea}
              </button>
            </li>
          ))}
        </ul>
      </div>
      <p className="pb-5 text-center text-xs text-slate-500">The assistant can make mistakes, and every change it proposes waits for approval.</p>
    </div>
  );
}
