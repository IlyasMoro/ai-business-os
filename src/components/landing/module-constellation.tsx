"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import {
  BarChart3,
  Boxes,
  Check,
  FolderKanban,
  Plug,
  SlidersHorizontal,
  UserSquare2,
  Users,
  Wallet,
  type Icon,
} from "@/components/ui/icons";
import { CopilotMark } from "@/components/brand/copilot-mark";
import { cn } from "@/lib/utils";

/* The AIBOS mark, told as a story: each of the eight outer dots is one of
   the menu's department groups, and the center dot is the AI assistant they
   all feed. Mirrors navGroups in components/layout/nav-config.ts. */

type Node = {
  name: string;
  tagline: string;
  modules: string[];
  /** Three things the department does, each true of the product. */
  points: [string, string, string];
  icon: Icon;
  color: string;
};

const CORE: Node = {
  name: "AI Assistant",
  tagline: "Reads every department, answers in plain language, and always asks before it acts.",
  modules: ["Dashboard", "AI Assistant", "Calendar"],
  points: ["Answers questions from your live data", "Proposes tasks, emails and orders", "Nothing changes until you approve"],
  icon: CopilotMark,
  color: "#67e8f9",
};

const DEPARTMENTS: Node[] = [
  {
    name: "Customers and Sales",
    tagline: "Win customers, take orders and get paid.",
    modules: ["CRM", "Marketing", "Sales", "Returns", "Invoicing", "Support"],
    points: ["Deals, quotes and orders in one flow", "Invoices with overdue flags", "Support tickets beside each customer"],
    icon: Users,
    color: "#60a5fa",
  },
  {
    name: "Operations",
    tagline: "Keep stock moving from supplier to shelf.",
    modules: ["Inventory", "Procurement", "Planning / MRP"],
    points: ["Reorder points and low stock alerts", "Purchase orders and stock transfers", "Material planning for what you make"],
    icon: Boxes,
    color: "#fbbf24",
  },
  {
    name: "Finance",
    tagline: "Income, spending and costs in one clear picture.",
    modules: ["Accounting", "Controlling"],
    points: ["Income and expenses by category", "Paid invoices recorded as income", "Costs tracked in Controlling"],
    icon: Wallet,
    color: "#34d399",
  },
  {
    name: "People",
    tagline: "Hire, pay and organize your team.",
    modules: ["HR", "Payroll", "Team"],
    points: ["Staff records in one place", "Payroll for the whole team", "You choose who can see pay"],
    icon: UserSquare2,
    color: "#f472b6",
  },
  {
    name: "Work Management",
    tagline: "Plan projects and automate the busywork.",
    modules: ["Projects", "Automation"],
    points: ["Projects with tasks and due dates", "Daily rules for reminders and restocking", "Drafts wait for your approval"],
    icon: FolderKanban,
    color: "#a78bfa",
  },
  {
    name: "Insights",
    tagline: "The whole business in one report, with what stands out.",
    modules: ["Reports"],
    points: ["Six month trends for the whole business", "Profit and margin for every branch", "Income expected next month"],
    icon: BarChart3,
    color: "#22d3ee",
  },
  {
    name: "Connectivity",
    tagline: "Connect the tools and trading partners you already use.",
    modules: ["Integrations", "EDI"],
    points: ["Connect the tools you already use", "EDI with your trading partners", "Alerts sent to your own systems"],
    icon: Plug,
    color: "#fb923c",
  },
  {
    name: "Administration",
    tagline: "Control access, billing and settings in one place.",
    modules: ["Billing", "Settings"],
    points: ["Roles for owners, admins and employees", "Your plan and billing in one place", "Company details and logo"],
    icon: SlidersHorizontal,
    color: "#94a3b8",
  },
];

// Index 0 is the core; 1 to 8 are the departments, clockwise from the top.
const NODES = [CORE, ...DEPARTMENTS];

const SIZE = 400;
const C = SIZE / 2;
const R = 146;

function position(i: number) {
  const angle = ((i * 45 - 90) * Math.PI) / 180;
  return { x: C + R * Math.cos(angle), y: C + R * Math.sin(angle) };
}

function subscribeReducedMotion(onChange: () => void) {
  const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
  mq.addEventListener("change", onChange);
  return () => mq.removeEventListener("change", onChange);
}

export function ModuleConstellation() {
  const reducedMotion = useSyncExternalStore(
    subscribeReducedMotion,
    () => window.matchMedia("(prefers-reduced-motion: reduce)").matches,
    () => true
  );
  const [active, setActive] = useState(1);
  const [paused, setPaused] = useState(false);
  const [lastPick, setLastPick] = useState(0);

  // Tour the eight departments on its own until the visitor takes over.
  // The AI assistant at the center is always lit, so it is not a stop.
  useEffect(() => {
    if (reducedMotion || paused) return;
    const id = window.setInterval(() => setActive((i) => (i % DEPARTMENTS.length) + 1), 6000);
    return () => window.clearInterval(id);
  }, [reducedMotion, paused]);

  // Resume the tour a while after the last pick. Touch screens never fire
  // a mouse leave, so without this one tap would stop it for good.
  useEffect(() => {
    if (!paused) return;
    const id = window.setTimeout(() => setPaused(false), 8000);
    return () => window.clearTimeout(id);
  }, [paused, lastPick]);

  const current = NODES[active];

  const select = (i: number) => {
    setActive(i);
    setPaused(true);
    setLastPick((n) => n + 1);
  };

  return (
    <div className="grid items-center gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,28rem)] lg:gap-12">
      <div className="relative mx-auto aspect-square w-full max-w-[30rem]">
        <svg viewBox={`0 0 ${SIZE} ${SIZE}`} className="absolute inset-0 h-full w-full" aria-hidden>
          <defs>
            <radialGradient id="aibos-core-glow">
              <stop offset="0%" stopColor="#67e8f9" stopOpacity="0.45" />
              <stop offset="100%" stopColor="#67e8f9" stopOpacity="0" />
            </radialGradient>
          </defs>

          <circle cx={C} cy={C} r={70} fill="url(#aibos-core-glow)" />
          <circle cx={C} cy={C} r={R} fill="none" stroke="rgb(96 165 250 / 0.28)" strokeWidth="1.5" />

          {DEPARTMENTS.map((dept, n) => {
            const i = n + 1;
            const { x, y } = position(n);
            const isActive = active === i || active === 0;
            const path = `M ${x} ${y} L ${C} ${C}`;
            return (
              <g key={dept.name}>
                <line
                  x1={x}
                  y1={y}
                  x2={C}
                  y2={C}
                  stroke={active === i ? dept.color : "rgb(96 165 250 / 0.28)"}
                  strokeWidth={active === i ? 2.5 : 1.5}
                  style={{ transition: "stroke 300ms ease, stroke-width 300ms ease" }}
                />
                {!reducedMotion && (
                  <circle r={active === i ? 4 : 3} fill={dept.color} opacity={isActive ? 1 : 0.55}>
                    <animateMotion
                      dur={active === i ? "1.1s" : "2.6s"}
                      begin={`${n * 0.33}s`}
                      repeatCount="indefinite"
                      path={path}
                    />
                  </circle>
                )}
              </g>
            );
          })}
        </svg>

        {/* Nodes are real buttons laid over the drawing, so they can be
            tabbed to and read by screen readers. */}
        {NODES.map((node, i) => {
          const isCore = i === 0;
          const { x, y } = isCore ? { x: C, y: C } : position(i - 1);
          const isActive = active === i;
          const Icon = node.icon;
          return (
            <button
              key={node.name}
              type="button"
              onClick={() => select(i)}
              onMouseEnter={() => select(i)}
              onFocus={() => select(i)}
              aria-pressed={isActive}
              aria-label={`${node.name}: ${node.modules.join(", ")}`}
              className="group absolute -translate-x-1/2 -translate-y-1/2 focus-visible:outline-none"
              style={{ left: `${(x / SIZE) * 100}%`, top: `${(y / SIZE) * 100}%` }}
            >
              <span
                className={cn(
                  "flex items-center justify-center rounded-full border backdrop-blur-md transition-all duration-300 group-focus-visible:ring-2 group-focus-visible:ring-white/70",
                  isCore ? "h-16 w-16 sm:h-20 sm:w-20" : "h-11 w-11 sm:h-14 sm:w-14",
                  isActive ? "scale-110" : "scale-100 group-hover:scale-105"
                )}
                style={{
                  borderColor: isActive ? node.color : "rgb(255 255 255 / 0.14)",
                  backgroundColor: isActive ? `${node.color}26` : "rgb(10 14 24 / 0.7)",
                  boxShadow: isActive ? `0 0 28px -4px ${node.color}` : "none",
                  color: isActive || isCore ? node.color : "rgb(226 232 240)",
                }}
              >
                <Icon className={isCore ? "h-10 w-10 sm:h-12 sm:w-12" : "h-5 w-5 sm:h-6 sm:w-6"} />
              </span>
              <span
                className={cn(
                  "pointer-events-none absolute left-1/2 top-full mt-1 -translate-x-1/2 whitespace-nowrap rounded-full bg-[#0c1526]/90 px-2 py-0.5 text-xs transition-colors",
                  isCore ? "block font-bold text-cyan-200" : "hidden font-medium sm:block",
                  !isCore && (isActive ? "text-white" : "text-slate-300 group-hover:text-white")
                )}
              >
                {node.name}
              </span>
            </button>
          );
        })}
      </div>

      {/* Editorial text straight on the glass panel: eyebrow and counter,
          a capital title in the landing heading style, an accent rule in the
          node's colour, its modules as chips and three points. Tall enough
          for the longest department, so the page below never moves. */}
      <div className="flex min-h-[32rem] flex-col min-[380px]:min-h-[29rem] sm:min-h-[26rem]">
        <div key={current.name} className="animate-fade-up" style={{ animationDuration: "0.35s" }}>
          <div className="flex items-baseline justify-between gap-4">
            <p className="text-xs font-extrabold uppercase tracking-[0.12em] text-cyan-400">
              {active === 0 ? "At the center" : "Department"}
            </p>
            {/* Departments count 01 to 08; the AI at the center is not one of them. */}
            {active > 0 && (
              <p className="text-xs tabular-nums text-white/60">
                <b className="font-extrabold text-white">{String(active).padStart(2, "0")}</b> /{" "}
                {String(DEPARTMENTS.length).padStart(2, "0")}
              </p>
            )}
          </div>
          <h3 className="font-display mt-3 text-3xl font-extrabold uppercase leading-[1.05] text-white sm:text-[2.1rem]">
            {current.name}
          </h3>
          <span aria-hidden className="mt-4 block h-1 w-11 rounded-full" style={{ backgroundColor: current.color }} />
          <p className="mt-4 max-w-md text-base leading-relaxed text-white/70">{current.tagline}</p>
          {/* The modules as chips in the node's colour. The core's own name
              is one of its modules; listing it again would repeat it. */}
          <ul className="mt-5 flex flex-wrap gap-2">
            {current.modules
              .filter((m) => m !== current.name)
              .map((m) => (
                <li
                  key={m}
                  className="rounded-full border px-3 py-1 text-xs font-semibold text-white"
                  style={{ borderColor: `${current.color}66`, backgroundColor: `${current.color}1f` }}
                >
                  {m}
                </li>
              ))}
          </ul>
          <ul className="mt-6 grid gap-2.5">
            {current.points.map((point) => (
              <li key={point} className="flex items-center gap-3 text-[0.95rem] font-semibold text-white">
                <span
                  aria-hidden
                  className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full"
                  style={{ color: current.color, backgroundColor: `${current.color}21`, boxShadow: `inset 0 0 0 1px ${current.color}6b` }}
                >
                  <Check className="h-3.5 w-3.5" strokeWidth={3} />
                </span>
                {point}
              </li>
            ))}
          </ul>
        </div>

        {/* One dash per department, in its colour when shown; each jumps to
            it. The AI assistant is the center, not a step. */}
        <div className="mt-auto pt-8">
          <div className="flex gap-1.5">
            {DEPARTMENTS.map((dept, n) => {
              const i = n + 1;
              return (
                <button
                  key={dept.name}
                  type="button"
                  aria-label={`Show ${dept.name}`}
                  aria-current={i === active ? "true" : undefined}
                  onClick={() => select(i)}
                  className="group flex-1 py-2 focus-visible:outline-none"
                >
                  <span
                    className={cn(
                      "block h-[3px] rounded-full transition-colors duration-300 group-focus-visible:ring-2 group-focus-visible:ring-cyan-400",
                      i !== active && "bg-white/15 group-hover:bg-white/35"
                    )}
                    style={i === active ? { backgroundColor: dept.color } : undefined}
                  />
                </button>
              );
            })}
          </div>
          <p className="mt-2 text-xs text-white/50">Tap a department, or the AI assistant in the middle, to explore.</p>
        </div>
      </div>
    </div>
  );
}
