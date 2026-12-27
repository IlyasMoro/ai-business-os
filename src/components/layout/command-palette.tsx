"use client";

import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type CSSProperties } from "react";
import { usePathname, useRouter } from "next/navigation";
import { ArrowRight, Boxes, Clock, CornerDownLeft, FileText, FolderKanban, LifeBuoy, Loader2, Plus, Receipt, Search, ShoppingCart, Truck, UserSquare2, Users, type Icon } from "@/components/ui/icons";
import { NAV_START_EVENT } from "@/components/layout/nav-progress";
import { cn } from "@/lib/utils";
import { ASK_COPILOT_EVENT } from "@/components/assistant/copilot-panel";
import { CopilotMark } from "@/components/brand/copilot-mark";
import type { SearchHit, SearchResult } from "@/lib/search";
import { looksLikeQuestion, nearly } from "@/lib/search-query";
import { navGroups, navPinned, navSettings, visibleNav, type NavIcon, type Role } from "./nav-config";
import { isActive } from "./nav-links";
import { rememberRecent, useRecent } from "./nav-prefs";

/** Opens the search from anywhere (the top bar button sends it). */
export const OPEN_SEARCH_EVENT = "aibos:open-search";

type Row = { key: string; group: string; title: string; detail?: string; href: string; icon: NavIcon; color?: string; ask?: string };

/** The section colour of the menu page an href belongs to. */
function sectionColor(href: string): string | undefined {
  return navGroups.find((g) => g.items.some((i) => href === i.href || href.startsWith(`${i.href}/`)))?.color;
}

const KIND_HREF: Record<SearchHit["kind"], string> = {
  Customer: "/dashboard/crm",
  Product: "/dashboard/inventory",
  Order: "/dashboard/sales",
  Invoice: "/dashboard/invoicing",
  Supplier: "/dashboard/procurement",
  Quote: "/dashboard/quotes",
  "Purchase order": "/dashboard/procurement",
  Ticket: "/dashboard/support",
  Project: "/dashboard/projects",
  Employee: "/dashboard/hr",
};

/** Things to create from anywhere: "new" lists them all. Each shows only
 * when its module is in the menu for this user and on the company's plan. */
const ACTIONS: { title: string; href: string; module: string; icon: Icon; words: string; page?: boolean }[] = [
  { title: "New order", href: "/dashboard/sales/new", module: "/dashboard/sales", icon: ShoppingCart, words: "sale create" },
  { title: "New invoice", href: "/dashboard/invoicing/new", module: "/dashboard/invoicing", icon: Receipt, words: "bill create" },
  { title: "New quote", href: "/dashboard/quotes/new", module: "/dashboard/quotes", icon: FileText, words: "offer price create" },
  { title: "New customer", href: "/dashboard/crm/new", module: "/dashboard/crm", icon: Users, words: "client lead create" },
  { title: "New product", href: "/dashboard/inventory/new", module: "/dashboard/inventory", icon: Boxes, words: "stock item create" },
  { title: "New purchase order", href: "/dashboard/procurement/new", module: "/dashboard/procurement", icon: Truck, words: "buy supplier create" },
  { title: "New stock transfer", href: "/dashboard/transfers/new", module: "/dashboard/transfers", icon: Truck, words: "move branch create" },
  { title: "New return", href: "/dashboard/returns/new", module: "/dashboard/returns", icon: Receipt, words: "refund create" },
  { title: "New support ticket", href: "/dashboard/support/new", module: "/dashboard/support", icon: Users, words: "help create" },
  { title: "New project", href: "/dashboard/projects/new", module: "/dashboard/projects", icon: FileText, words: "create" },
  { title: "New employee", href: "/dashboard/hr/new", module: "/dashboard/hr", icon: UserSquare2, words: "staff hire create" },
  { title: "New transaction", href: "/dashboard/accounting/new", module: "/dashboard/accounting", icon: Receipt, words: "income expense create" },
  { title: "New supplier bill", href: "/dashboard/accounting/bills/new", module: "/dashboard/accounting", icon: Receipt, words: "invoice pay create" },
  { title: "New repeat invoice", href: "/dashboard/invoicing/repeat/new", module: "/dashboard/invoicing", icon: Receipt, words: "recurring monthly create" },
  { title: "First steps", href: "/dashboard/start", module: "/dashboard/settings", icon: FileText, words: "setup start guide onboarding install app phone", page: true },
  { title: "Supplier bills", href: "/dashboard/accounting/bills", module: "/dashboard/accounting", icon: Receipt, words: "owe pay creditors payable", page: true },
  { title: "Bank", href: "/dashboard/accounting/bank", module: "/dashboard/accounting", icon: Receipt, words: "statement import match reconcile", page: true },
  { title: "Profit and loss, balance sheet", href: "/dashboard/accounting/statements", module: "/dashboard/accounting", icon: FileText, words: "trial balance reports financial accountant", page: true },
  { title: "Who owes you", href: "/dashboard/invoicing/owed", module: "/dashboard/invoicing", icon: Users, words: "debtors ageing aging statement 30 60 90 days", page: true },
  { title: "Repeat invoices", href: "/dashboard/invoicing/repeat", module: "/dashboard/invoicing", icon: Receipt, words: "recurring monthly", page: true },
  { title: "Deliveries", href: "/dashboard/sales/deliveries", module: "/dashboard/sales", icon: Truck, words: "delivery notes driver sign signature", page: true },
  { title: "SARS: EMP201 and IRP5", href: "/dashboard/payroll/sars", module: "/dashboard/payroll", icon: FileText, words: "tax paye uif sdl it3 certificate", page: true },
  { title: "Scan barcodes", href: "/dashboard/inventory/scan", module: "/dashboard/inventory", icon: Boxes, words: "count camera stock", page: true },
  { title: "Scan an order", href: "/dashboard/sales/scan", module: "/dashboard/sales", icon: ShoppingCart, words: "barcode sell camera", page: true },
  { title: "Print labels", href: "/dashboard/inventory/labels", module: "/dashboard/inventory", icon: Boxes, words: "barcode stickers", page: true },
];

const KIND_ICON: Record<SearchHit["kind"], NavIcon> = {
  Customer: Users,
  Product: Boxes,
  Order: ShoppingCart,
  Invoice: Receipt,
  Supplier: Truck,
  Quote: FileText,
  "Purchase order": Truck,
  Ticket: LifeBuoy,
  Project: FolderKanban,
  Employee: UserSquare2,
};

/** Words a person might type that don't appear in a page name. */
const ALSO_KNOWN_AS: Record<string, string> = {
  "/dashboard/inventory": "stock products kg expiry",
  "/dashboard/sales": "orders",
  "/dashboard/invoicing": "invoices bills payments",
  "/dashboard/procurement": "purchase orders suppliers buying",
  "/dashboard/hr": "employees staff",
  "/dashboard/crm": "customers leads deals",
  "/dashboard/reports/branches": "compare branches ranking",
  "/dashboard/accounting": "transactions income expenses books",
  "/dashboard/mrp": "planning work orders",
};

/**
 * Ctrl K (Cmd K on a Mac) search over every page this user can open and
 * the company's records. It understands "overdue invoices" and "orders this
 * week" (lib/search-query.ts), forgives typos, and passes a question on to
 * the assistant. Arrow keys move, Enter opens, Escape closes.
 */
export function CommandPalette({
  role,
  isPlatformAdmin = false,
  hiddenHrefs = [],
  lockedHrefs = [],
}: {
  role: Role;
  isPlatformAdmin?: boolean;
  hiddenHrefs?: string[];
  lockedHrefs?: string[];
}) {
  const [open, setOpen] = useState(false);

  // Menu pages opened lately, for "Recent" in the empty search. Records
  // join the list when they are opened from the search.
  const pathname = usePathname();
  useEffect(() => {
    const page = [...navPinned, ...navGroups.flatMap((g) => g.items), ...navSettings].find((i) => i.href === pathname && isActive(i.href, pathname));
    if (page) rememberRecent({ href: page.href, title: page.label, detail: page.description });
  }, [pathname]);

  // Ctrl K / Cmd K toggles it; the top bar button opens it.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((o) => !o);
      }
    };
    const onOpen = () => setOpen(true);
    window.addEventListener("keydown", onKey);
    window.addEventListener(OPEN_SEARCH_EVENT, onOpen);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener(OPEN_SEARCH_EVENT, onOpen);
    };
  }, []);

  // Mounted only while open, so every opening starts from an empty search.
  return open ? <SearchDialog role={role} isPlatformAdmin={isPlatformAdmin} hiddenHrefs={hiddenHrefs} lockedHrefs={lockedHrefs} onClose={() => setOpen(false)} /> : null;
}

function SearchDialog({
  role,
  isPlatformAdmin,
  hiddenHrefs,
  lockedHrefs,
  onClose,
}: {
  role: Role;
  isPlatformAdmin: boolean;
  hiddenHrefs: string[];
  lockedHrefs: string[];
  onClose: () => void;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const recent = useRecent();
  const [query, setQuery] = useState("");
  const [found, setFound] = useState<SearchResult & { term: string }>({ hits: [], summary: null, closest: false, term: "" });
  const [selected, setSelected] = useState(0);
  const listRef = useRef<HTMLUListElement>(null);
  const anchor = useSearchAnchor();

  // Records, a moment after typing pauses. The results on screen stay until
  // the new ones arrive, and a slower, older answer never replaces a newer.
  const term = query.trim();
  const searching = term.length >= 2 && found.term !== term;
  const seen = useRef(new Map<string, SearchResult>());
  useEffect(() => {
    if (term.length < 2) return;
    const known = seen.current.get(term);
    const stop = new AbortController();
    const timer = window.setTimeout(
      async () => {
        let result = known;
        if (!result) {
          try {
            const res = await fetch(`/api/search?q=${encodeURIComponent(term)}`, { signal: stop.signal });
            result = res.ok && !res.redirected ? ((await res.json()) as SearchResult) : { hits: [], summary: null, closest: false };
            if (res.ok) seen.current.set(term, result);
          } catch {
            if (stop.signal.aborted) return;
            result = { hits: [], summary: null, closest: false };
          }
        }
        setFound({ ...result, term });
      },
      known ? 0 : 120
    );
    return () => {
      window.clearTimeout(timer);
      stop.abort();
    };
  }, [term]);

  const pages = useMemo(() => {
    const { pinned, groups, settings } = visibleNav({ role, isPlatformAdmin, hiddenHrefs });
    return [
      ...pinned.map((i) => ({ ...i, group: "Pages" })),
      ...groups.flatMap((g) => g.items.map((i) => ({ ...i, group: g.label }))),
      ...settings.map((i) => ({ ...i, group: "Settings" })),
    ];
  }, [role, isPlatformAdmin, hiddenHrefs]);

  const actions = useMemo(() => {
    const open = new Set(pages.map((p) => p.href));
    return ACTIONS.filter((a) => open.has(a.module) && !lockedHrefs.includes(a.module));
  }, [pages, lockedHrefs]);

  const canAsk = pages.some((p) => p.href === "/dashboard/assistant") && !lockedHrefs.includes("/dashboard/assistant");

  const rows: Row[] = useMemo(() => {
    const q = query.trim().toLowerCase();
    const words = q.split(/\s+/).filter(Boolean);
    // Each typed word must start a word of the text, so "min" finds nothing
    // in "Administration".
    const fits = (text: string) => {
      const t = ` ${text}`.toLowerCase().replace(/[^a-z0-9]+/g, " ");
      return words.every((w) => t.includes(` ${w}`));
    };

    const pageText = (p: (typeof pages)[number]) => `${p.label} ${p.description ?? ""} ${ALSO_KNOWN_AS[p.href] ?? ""}`;
    let fitting = pages.filter((p) => words.length === 0 || fits(pageText(p)));
    // "invocing" still finds Invoicing: names only, and only when nothing fits.
    if (!fitting.length) fitting = pages.filter((p) => words.every((w) => nearly(w, p.label)));
    const pageRows = fitting
      // Name matches before description matches.
      .sort((a, b) => Number(!a.label.toLowerCase().includes(q)) - Number(!b.label.toLowerCase().includes(q)))
      .slice(0, words.length === 0 ? 8 : 4)
      .map((p) => ({ key: p.href, group: "Pages", title: p.label, detail: p.description, href: p.href, icon: p.icon, color: sectionColor(p.href) }));

    // Pages inside a section have no menu entry, so they only come up here.
    const inside = actions.filter((a) => a.page && words.length > 0 && fits(`${a.title} ${a.words}`));
    pageRows.push(...inside.slice(0, 4).map((a) => ({ key: a.href, group: "Pages", title: a.title, detail: undefined, href: a.href, icon: a.icon, color: sectionColor(a.module) })));

    const actionRows = actions
      .filter((a) => !a.page && words.length > 0 && fits(`${a.title} ${a.words}`))
      .slice(0, 6)
      .map((a) => ({ key: a.href, group: "Create", title: a.title, href: a.href, icon: a.icon, color: sectionColor(a.module) }));

    const recordRows = (term.length < 2 ? [] : found.hits).map((h) => ({
      key: h.href,
      group: found.closest ? "Did you mean" : (found.summary ?? `${h.kind}s`),
      title: h.title,
      detail: h.detail,
      href: h.href,
      icon: KIND_ICON[h.kind],
      color: sectionColor(KIND_HREF[h.kind]),
    }));

    if (words.length === 0) {
      // Empty search: where you were lately, then the things people create most.
      const recentRows = recent
        .filter((r) => r.href !== pathname)
        .slice(0, 5)
        .map((r) => ({ key: r.href, group: "Recent", title: r.title, detail: r.detail, href: r.href, icon: Clock, color: sectionColor(r.href) }));
      const quick = actions.slice(0, 4).map((a) => ({ key: a.href, group: "Create", title: a.title, href: a.href, icon: a.icon, color: sectionColor(a.module) }));
      return [...recentRows, ...quick, ...pageRows];
    }
    // Best first: "new ..." creates, a name typed in full opens its page,
    // anything else is more likely a record. A question goes to the assistant.
    const askRow: Row[] =
      canAsk && words.length > 1
        ? [{ key: "ask", group: "Ask AIBOS", title: `Ask: ${query.trim()}`, detail: "Answers from your own data, in the side panel", href: "", icon: CopilotMark, ask: query.trim() }]
        : [];
    const question = looksLikeQuestion(query);
    const creating = words[0] === "new" || words[0] === "create" || words[0] === "add";
    const pageNamed = pageRows[0]?.title.toLowerCase().startsWith(q) ?? false;
    const main = creating ? [...actionRows, ...pageRows, ...recordRows] : pageNamed ? [...pageRows, ...recordRows, ...actionRows] : [...recordRows, ...pageRows, ...actionRows];
    return question ? [...askRow, ...main] : [...main, ...askRow];
  }, [pages, actions, found, term, query, recent, pathname, canAsk]);

  useEffect(() => {
    listRef.current?.querySelector<HTMLElement>(`[data-index="${selected}"]`)?.scrollIntoView({ block: "nearest" });
  }, [selected]);

  const go = (row: Row | undefined) => {
    if (!row) return;
    if (row.ask) {
      onClose();
      window.dispatchEvent(new CustomEvent(ASK_COPILOT_EVENT, { detail: row.ask }));
      return;
    }
    if (row.group !== "Create" && row.group !== "Pages" && row.group !== "Recent") rememberRecent({ href: row.href, title: row.title, detail: row.detail });
    onClose();
    window.dispatchEvent(new Event(NAV_START_EVENT));
    router.push(row.href);
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setSelected((s) => Math.min(rows.length - 1, s + 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setSelected((s) => Math.max(0, s - 1));
    } else if (e.key === "Enter") {
      e.preventDefault();
      go(rows[selected]);
    } else if (e.key === "Escape") {
      e.preventDefault();
      onClose();
    }
  };

  let lastGroup = "";
  return (
    // The search box grows out of the top bar's Search button: the input
    // sits where the button was and the results unfold below it.
    <div className="app-text fixed inset-0 z-[60]" role="dialog" aria-modal="true" aria-label="Search">
      <button type="button" aria-label="Close search" className="search-backdrop absolute inset-0 bg-black/40 light:bg-slate-900/15" onClick={onClose} />
      <div
        style={anchor}
        className="search-drop bg-(--pop) absolute overflow-hidden rounded-[1.75rem] border border-white/10 shadow-2xl light:border-slate-200"
      >
        <div className="flex items-center gap-3 border-b border-white/[0.08] px-4 light:border-slate-200">
          {searching ? <Loader2 className="h-4 w-4 shrink-0 animate-spin text-slate-400" /> : <Search className="h-4 w-4 shrink-0 text-slate-400" />}
          <input
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setSelected(0);
            }}
            autoFocus
            onKeyDown={onKeyDown}
            placeholder="Search anything, or ask a question"
            aria-label="Search"
            aria-controls="search-results"
            aria-activedescendant={rows[selected] ? `search-row-${selected}` : undefined}
            className="font-display h-14 w-full bg-transparent text-[17px] font-medium text-slate-50 outline-none placeholder:text-slate-500 light:text-slate-900"
          />
          <kbd className="hidden shrink-0 rounded border border-white/10 px-1.5 py-0.5 text-xs font-medium text-slate-400 sm:block light:border-slate-300">Esc</kbd>
        </div>

        <ul ref={listRef} id="search-results" role="listbox" className="search-unfold max-h-[60vh] overflow-y-auto p-2">
          {rows.length === 0 ? (
            <li className="px-3 py-10 text-center text-sm text-slate-400 light:text-slate-500">
              {searching ? "Searching..." : query.trim().length < 2 ? "Type to search." : `Nothing matches "${query.trim()}". Try a name, a number like INV0009, or "overdue invoices".`}
            </li>
          ) : (
            rows.map((row, i) => {
              const heading = row.group !== lastGroup ? row.group : null;
              lastGroup = row.group;
              const on = i === selected;
              return (
                <li key={`${row.group}-${row.key}`} role="presentation">
                  {heading && <p className="px-3 pb-1 pt-2.5 text-xs font-semibold text-slate-400 light:text-slate-500">{heading}</p>}
                  <div
                    id={`search-row-${i}`}
                    data-index={i}
                    role="option"
                    aria-selected={on}
                    onMouseMove={() => setSelected(i)}
                    onClick={() => go(row)}
                    className={cn(
                      "flex cursor-pointer items-center gap-3 rounded-lg px-3 py-2",
                      on ? "bg-(--pop-on)" : "hover:bg-white/[0.04] light:hover:bg-slate-900/[0.03]"
                    )}
                  >
                    {/* A plain icon in its section's colour, as in the menu. */}
                    <span className="flex h-8 w-7 shrink-0 items-center justify-center text-slate-300 light:text-slate-600" style={row.color ? { color: row.color } : undefined}>
                      {row.group === "Create" ? <Plus className="h-5 w-5" /> : <row.icon className="h-[22px] w-[22px]" />}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium text-slate-100 light:text-slate-900">
                        <Marked text={row.title} words={row.ask ? [] : term.toLowerCase().split(/\s+/)} />
                      </span>
                      {row.detail && <span className="block truncate text-xs text-slate-400 light:text-slate-500">{row.detail}</span>}
                    </span>
                    {on ? (
                      <CornerDownLeft className="h-4 w-4 shrink-0 text-blue-300 light:text-blue-700" aria-hidden />
                    ) : (
                      <ArrowRight className="h-4 w-4 shrink-0 text-slate-600" aria-hidden />
                    )}
                  </div>
                </li>
              );
            })
          )}
        </ul>

        <div className="flex items-center gap-4 border-t border-white/[0.08] px-4 py-2 text-xs text-slate-500 light:border-slate-200">
          <span>Try: overdue invoices, orders this week, low stock</span>
          <span className="ml-auto">Enter to open</span>
        </div>
      </div>
    </div>
  );
}

/** The title with the typed letters standing out. */
function Marked({ text, words }: { text: string; words: string[] }) {
  const w = words.filter((x) => x && text.toLowerCase().includes(x)).sort((a, b) => b.length - a.length)[0];
  if (!w) return text;
  const at = text.toLowerCase().indexOf(w);
  return (
    <>
      {text.slice(0, at)}
      <span className="font-bold text-cyan-300 light:text-cyan-700">{text.slice(at, at + w.length)}</span>
      {text.slice(at + w.length)}
    </>
  );
}

const SEARCH_BUTTON_ID = "top-bar-search";
const PANEL_WIDTH = 576; // 36rem
const EDGE = 12;

/** Where the open search sits: exactly over the Search box in the top bar,
    so typing goes on where it was clicked and only the list drops down.
    Falls back to the top middle when the box cannot be found. */
function searchAnchor(): CSSProperties {
  const el = document.getElementById(SEARCH_BUTTON_ID);
  const button = el?.getBoundingClientRect();
  const room = window.innerWidth - EDGE * 2;
  if (!button) return { top: "12vh", left: (window.innerWidth - Math.min(PANEL_WIDTH, room)) / 2, width: Math.min(PANEL_WIDTH, room) };
  // The input row is 3.5rem tall, a little taller than the button: centre it on the button.
  const top = Math.max(4, button.top + button.height / 2 - 28);
  // On a phone the button is a small icon: use the full width instead.
  const phone = window.innerWidth < 768;
  // A narrow box (small laptops) opens a little wider, around its own middle.
  const width = phone ? room : Math.min(Math.max(button.width + 12, 448), room);
  const left = phone ? EDGE : Math.min(Math.max(EDGE, button.left + button.width / 2 - width / 2), window.innerWidth - width - EDGE);
  // The bar is frosted, so the browser places things inside it from the
  // bar's own left edge, not the window's.
  const bar = el?.closest("header")?.getBoundingClientRect().left ?? 0;
  return { top, left: left - bar, width, ["--search-from" as string]: `${Math.round(Math.min(button.width, width))}px` };
}

function useSearchAnchor(): CSSProperties {
  const [style, setStyle] = useState<CSSProperties>(searchAnchor);
  useEffect(() => {
    const onResize = () => setStyle(searchAnchor());
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);
  return style;
}

/** The top bar's search box: opens the search, shows the shortcut. */
const noSubscribe = () => () => {};

export function SearchButton() {
  // Read once in the browser; the server render assumes Ctrl.
  const mac = useSyncExternalStore(noSubscribe, () => /Mac|iPhone|iPad/.test(navigator.platform), () => false);
  return (
    <button
      id={SEARCH_BUTTON_ID}
      type="button"
      onClick={() => window.dispatchEvent(new Event(OPEN_SEARCH_EVENT))}
      className="font-display flex h-10 w-10 items-center justify-center gap-2.5 rounded-full border border-white/[0.09] bg-white/[0.04] text-sm font-medium text-slate-400 transition-colors hover:border-white/[0.18] hover:bg-white/[0.07] hover:text-slate-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 md:w-full md:justify-start md:pl-4 md:pr-2.5 light:border-slate-300 light:bg-white/70 light:text-slate-600 light:hover:border-slate-400 light:hover:bg-white light:hover:text-slate-900"
      aria-label={`Search (${mac ? "Command" : "Ctrl"} K)`}
    >
      <Search className="h-[18px] w-[18px] shrink-0" />
      <span className="hidden min-w-0 flex-1 truncate text-left md:block">Search customers, invoices, products</span>
      <kbd className="hidden shrink-0 rounded-full border border-white/10 px-2.5 py-0.5 text-xs font-medium text-slate-400 lg:inline light:border-slate-300 light:text-slate-500">{mac ? "⌘ K" : "Ctrl K"}</kbd>
    </button>
  );
}
