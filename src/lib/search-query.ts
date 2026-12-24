import { startOfDay, startOfMonth, startOfWeek, subDays, subMonths } from "date-fns";

/* Reads what someone types in the search box: "overdue invoices", "unpaid
   salt river", "orders this week", "invoices over 5000", "low stock". Words
   it understands become filters; whatever is left is text to look for. No
   database access here, so it is easy to test. */

export type SearchKind = "Customer" | "Product" | "Order" | "Invoice" | "Quote" | "Purchase order" | "Supplier" | "Ticket" | "Project" | "Employee";

export type SearchFilter =
  | "overdue" | "unpaid" | "paid" | "draft" | "pending" | "confirmed" | "fulfilled" | "sent" | "accepted" | "declined" | "low" | "open" | "urgent" | "active" | "leads";

export type ParsedQuery = {
  /** Only these kinds, or null for everything. */
  kinds: SearchKind[] | null;
  filter: SearchFilter | null;
  from: Date | null;
  to: Date | null;
  min: number | null;
  max: number | null;
  /** The words left to match against names and numbers. */
  words: string[];
};

const KIND_WORDS: Record<string, SearchKind> = {
  customer: "Customer", client: "Customer", lead: "Customer",
  product: "Product", item: "Product", stock: "Product",
  order: "Order", sale: "Order",
  invoice: "Invoice", bill: "Invoice",
  quote: "Quote", quotation: "Quote",
  po: "Purchase order", purchase: "Purchase order",
  supplier: "Supplier", vendor: "Supplier",
  ticket: "Ticket", complaint: "Ticket",
  project: "Project",
  employee: "Employee", staff: "Employee",
};

/** Each status word, and the kinds it can describe (the first ones listed
 * are searched when no kind was typed). */
const FILTER_WORDS: Record<string, { filter: SearchFilter; kinds: SearchKind[] }> = {
  overdue: { filter: "overdue", kinds: ["Invoice"] },
  late: { filter: "overdue", kinds: ["Invoice"] },
  unpaid: { filter: "unpaid", kinds: ["Invoice"] },
  outstanding: { filter: "unpaid", kinds: ["Invoice"] },
  owing: { filter: "unpaid", kinds: ["Invoice"] },
  owes: { filter: "unpaid", kinds: ["Invoice"] },
  paid: { filter: "paid", kinds: ["Invoice"] },
  draft: { filter: "draft", kinds: ["Invoice", "Quote", "Purchase order"] },
  pending: { filter: "pending", kinds: ["Order"] },
  confirmed: { filter: "confirmed", kinds: ["Order"] },
  fulfilled: { filter: "fulfilled", kinds: ["Order"] },
  sent: { filter: "sent", kinds: ["Quote", "Invoice"] },
  accepted: { filter: "accepted", kinds: ["Quote"] },
  declined: { filter: "declined", kinds: ["Quote"] },
  low: { filter: "low", kinds: ["Product"] },
  open: { filter: "open", kinds: ["Ticket", "Order", "Purchase order"] },
  urgent: { filter: "urgent", kinds: ["Ticket"] },
  active: { filter: "active", kinds: ["Project", "Customer", "Employee"] },
};

/** Little words that say nothing about what to find. */
const FILLER = new Set(["the", "a", "an", "of", "for", "from", "to", "by", "in", "on", "with", "and", "all", "my", "our", "me", "show", "find", "list", "get", "search", "that", "are", "is", "on", "running", "priority", "number", "no", "nr"]);

const singular = (w: string) => (w.length > 3 && w.endsWith("ies") ? `${w.slice(0, -3)}y` : w.length > 3 && w.endsWith("s") && !w.endsWith("ss") ? w.slice(0, -1) : w);

const amount = (s: string | undefined): number | null => {
  const m = s?.toLowerCase().replace(/[r,\s]/g, "").match(/^(\d+(?:\.\d+)?)(k|m)?$/);
  return m ? Number(m[1]) * (m[2] === "k" ? 1000 : m[2] === "m" ? 1_000_000 : 1) : null;
};

export function parseSearch(input: string, now = new Date()): ParsedQuery {
  let q = ` ${input.toLowerCase().replace(/[?!"']/g, " ").replace(/\s+/g, " ").trim()} `;
  let from: Date | null = null;
  let to: Date | null = null;
  let min: number | null = null;
  let max: number | null = null;

  const day = startOfDay(now);
  const week = startOfWeek(now, { weekStartsOn: 1 });
  const dates: [RegExp, Date, Date | null][] = [
    [/ today /, day, null],
    [/ yesterday /, subDays(day, 1), day],
    [/ this week /, week, null],
    [/ last week /, subDays(week, 7), week],
    [/ this month /, startOfMonth(now), null],
    [/ last month /, startOfMonth(subMonths(now, 1)), startOfMonth(now)],
  ];
  for (const [re, start, end] of dates) {
    if (!re.test(q)) continue;
    q = q.replace(re, " ");
    from = start;
    to = end;
    break;
  }
  q = q.replace(/ (?:over|above|more than|bigger than|>) ?(r? ?[\d,.]+[km]?) /, (all, n) => ((min = amount(n)) === null ? all : " "));
  q = q.replace(/ (?:under|below|less than|smaller than|<) ?(r? ?[\d,.]+[km]?) /, (all, n) => ((max = amount(n)) === null ? all : " "));

  const kinds = new Set<SearchKind>();
  let filter: SearchFilter | null = null;
  let filterKinds: SearchKind[] = [];
  const words: string[] = [];
  const tokens = q.split(" ").filter(Boolean);
  // "Purchase order" is one thing, not a purchase and an order.
  const po = tokens.some((t, i) => t === "purchase" && /^orders?$/.test(tokens[i + 1] ?? ""));
  for (const t of tokens) {
    const s = singular(t);
    if (po && s === "order") continue;
    if (s === "lead") filter ??= "leads";
    if (s in KIND_WORDS) kinds.add(KIND_WORDS[s]);
    else if (t in FILTER_WORDS && !filter) {
      filter = FILTER_WORDS[t].filter;
      filterKinds = FILTER_WORDS[t].kinds;
    } else if (!FILLER.has(t)) words.push(t);
  }
  // "Low stock", but "low" alone could be the start of a name.
  if (filter === "low" && !kinds.has("Product")) {
    filter = null;
    filterKinds = [];
    words.push("low");
  }

  // A status narrows to the kinds it fits; "open tickets" stays tickets.
  if (filterKinds.length) {
    const both = [...kinds].filter((k) => filterKinds.includes(k));
    if (both.length || !kinds.size) return { kinds: both.length ? both : filterKinds, filter, from, to, min, max, words };
    filter = null; // "paid customers": the status means nothing here.
  }
  return { kinds: kinds.size ? [...kinds] : null, filter, from, to, min, max, words };
}

/** True when it reads like a question for the assistant rather than a name. */
export function looksLikeQuestion(input: string): boolean {
  const q = input.trim().toLowerCase();
  return q.endsWith("?") || /^(who|what|which|when|why|how|where|should|can|could|do|does|did|is|are|summari[sz]e|explain|compare|send|create|draft|remind)\b/.test(q) && q.split(/\s+/).length >= 3;
}

/** Letters to change, add, remove or swap to turn one word into another. */
export function editDistance(a: string, b: string): number {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array<number>(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++) {
      const same = a[i - 1] === b[j - 1] ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + same);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
  return d[a.length][b.length];
}

/** Does a typed word match a word of the text, forgiving a typo? Short
 * words must be exact; longer ones may be a letter or two out. */
export function nearly(typed: string, text: string): boolean {
  const slack = typed.length < 4 ? 0 : typed.length < 8 ? 1 : 2;
  return text
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .some((w) => w.startsWith(typed) || (slack > 0 && (editDistance(typed, w) <= slack || (w.length > typed.length && editDistance(typed, w.slice(0, typed.length)) <= slack))));
}

/** 0 best: how well a title fits what was typed, for putting it first. */
export function rank(title: string, words: string[]): number {
  if (!words.length) return 3;
  const t = title.toLowerCase();
  const q = words.join(" ");
  if (t === q) return 0;
  if (t.startsWith(q)) return 1;
  if (words.every((w) => ` ${t}`.includes(` ${w}`))) return 2;
  return words.every((w) => t.includes(w)) ? 3 : 4;
}
