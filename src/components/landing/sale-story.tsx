"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { BarChart3, Boxes, FileText, FolderKanban, Plug, Receipt, ShieldCheck, ShoppingCart, SlidersHorizontal, Truck, Users, UserSquare2, Wallet } from "@/components/ui/icons";
import { CopilotMark } from "@/components/brand/copilot-mark";
import { cn } from "@/lib/utils";

/* "One sale, every department": what the system really does from a quote to
   the money, in order. Every line is behaviour in the code: quote-accept.ts,
   actions/sales.ts (credit and stock checks, fulfilment), createInvoiceFromOrder
   and invoice-payments.ts. All six steps can be read at once; the moving
   light only shows the order. Public copy uses no hyphens. */

type Icon = React.ComponentType<{ className?: string }>;

// The logo's two blues, blended along the line.
const STEPS: { icon: Icon; area: string; title: string; text: string; record: string; state: string; color: string }[] = [
  { icon: FileText, area: "Customers", title: "Quote accepted", text: "The customer accepts online. The deal is marked as won.", record: "Q0004", state: "Accepted", color: "#5b8bff" },
  { icon: ShoppingCart, area: "Sales", title: "Order created", text: "Same products, same prices. Nothing is typed twice.", record: "SO0034", state: "Pending", color: "#4f9bff" },
  { icon: ShieldCheck, area: "Control", title: "Stock and credit checked", text: "It can't be confirmed without the stock, or over the customer's limit.", record: "SO0034", state: "Confirmed", color: "#43abfb" },
  { icon: Truck, area: "Operations", title: "Goods delivered", text: "Stock goes down at the branch that shipped it.", record: "SO0034", state: "Fulfilled", color: "#38bbf6" },
  { icon: Receipt, area: "Invoicing", title: "Invoice ready", text: "Made from the order in one click, with tax and totals.", record: "INV0031", state: "Sent", color: "#2dc8f2" },
  { icon: Wallet, area: "Finance", title: "Payment received", text: "It lands in your income and in that branch's profit.", record: "R 7,299.45", state: "Paid", color: "#22d3ee" },
];

const DEPARTMENTS: { name: string; icon: Icon }[] = [
  { name: "Customers and Sales", icon: Users },
  { name: "Operations", icon: Boxes },
  { name: "Finance", icon: Wallet },
  { name: "People", icon: UserSquare2 },
  { name: "Work", icon: FolderKanban },
  { name: "Insights", icon: BarChart3 },
  { name: "Connectivity", icon: Plug },
  { name: "Administration", icon: SlidersHorizontal },
];

const LAST = STEPS.length - 1;

function subscribe(onChange: () => void) {
  const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
  mq.addEventListener("change", onChange);
  return () => mq.removeEventListener("change", onChange);
}

export function SaleStory() {
  const still = useSyncExternalStore(subscribe, () => window.matchMedia("(prefers-reduced-motion: reduce)").matches, () => true);
  const root = useRef<HTMLDivElement>(null);
  const [step, setStep] = useState(0);
  const [seen, setSeen] = useState(false);

  // Runs only while it is on screen.
  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => setSeen(e.isIntersecting), { threshold: 0.25 });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  useEffect(() => {
    if (still || !seen) return;
    const id = window.setTimeout(() => setStep((s) => (s === LAST ? 0 : s + 1)), step === LAST ? 5000 : 1700);
    return () => window.clearTimeout(id);
  }, [still, seen, step]);

  const at = still ? LAST : step;
  const done = at / LAST;

  return (
    <div ref={root}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
        <p className="font-display text-xl font-bold text-white sm:text-2xl">Follow one sale</p>
        <p className="text-sm text-white/60">Example: Cape Halaal Grill, R 7,299.45</p>
      </div>

      <ol className="relative mt-8 grid gap-0 lg:mt-10 lg:grid-cols-6 lg:gap-4">
        {/* The line: down the left on phones, across the top on wide screens. */}
        <li aria-hidden className="pointer-events-none absolute bottom-16 left-[1.6875rem] top-6 w-0.5 rounded-full bg-white/10 lg:hidden">
          <span className="block w-full rounded-full bg-gradient-to-b from-[#3f74f0] to-[#22d3ee] transition-[height] duration-1000 ease-out" style={{ height: `${done * 100}%` }} />
        </li>
        <li aria-hidden className="pointer-events-none absolute left-[calc(100%/12)] right-[calc(100%/12)] top-7 hidden h-0.5 rounded-full bg-white/10 lg:block">
          <span className="block h-full rounded-full bg-gradient-to-r from-[#3f74f0] to-[#22d3ee] transition-[width] duration-1000 ease-out" style={{ width: `${done * 100}%` }} />
        </li>

        {STEPS.map((s, i) => {
          const lit = i <= at;
          const now = i === at && !still;
          return (
            <li key={s.title} className="relative flex gap-4 pb-7 last:pb-0 lg:flex-col lg:items-center lg:gap-0 lg:pb-0 lg:text-center">
              <span
                className="relative z-10 flex h-14 w-14 shrink-0 items-center justify-center rounded-full border transition-all duration-500"
                style={{
                  borderColor: lit ? s.color : "rgb(255 255 255 / 0.16)",
                  background: lit ? `linear-gradient(145deg, ${s.color}55, #0c1526 75%)` : "#0c1526",
                  color: lit ? "#fff" : "rgb(255 255 255 / 0.55)",
                  boxShadow: now ? `0 0 0 5px ${s.color}26, 0 0 26px -2px ${s.color}` : "none",
                }}
              >
                <s.icon className="h-6 w-6" />
              </span>
              <div className="min-w-0 lg:mt-4">
                <p className="text-xs font-semibold" style={{ color: s.color }}>
                  {s.area}
                </p>
                <h3 className="font-display mt-0.5 text-lg font-bold leading-snug text-white lg:min-h-[2.8em] lg:text-[1.05rem] xl:text-lg">{s.title}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-white/70 lg:min-h-[6.6em] xl:min-h-[5em]">{s.text}</p>
                <p className="mt-3 inline-flex items-center gap-2 rounded-lg border border-white/10 bg-white/[0.05] px-2.5 py-1.5 text-xs">
                  <span className="font-semibold tabular-nums text-white">{s.record}</span>
                  <span className={cn("flex items-center gap-1 transition-colors duration-500", lit ? "text-emerald-300" : "text-white/45")}>
                    <span className="h-1.5 w-1.5 rounded-full bg-current" />
                    {s.state}
                  </span>
                </p>
              </div>
            </li>
          );
        })}
      </ol>

      <div className="mt-9 flex items-start gap-4 rounded-2xl border border-cyan-400/25 bg-cyan-400/[0.07] p-4 sm:items-center sm:p-5">
        <CopilotMark className="h-11 w-11" />
        <p className="text-[0.95rem] leading-relaxed text-white/80">
          <b className="font-bold text-white">The AI assistant helps you get paid.</b> Ask it which invoices are overdue. It prepares the follow up, and nothing happens until you approve it.
        </p>
      </div>

      <div className="mt-8 border-t border-white/10 pt-6">
        <p className="text-sm text-white/60">Eight departments work from the same records</p>
        <ul className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-4 xl:flex xl:justify-between xl:gap-x-2">
          {DEPARTMENTS.map((d) => (
            <li key={d.name} className="flex items-center gap-2 text-sm font-medium text-white/85">
              <d.icon className="h-5 w-5 shrink-0 text-cyan-300" />
              {d.name}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
