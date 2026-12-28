/* The subscription plans, in one place so the pricing page, the comparison
   table and (later) billing and plan limits all read the same numbers.
   Each plan includes a number of users; more can be added per user on any
   plan. Prices are set in rand and in US dollars (lib/currency.ts). Public
   copy uses no hyphens. After changing a price, run scripts/stripe-plans.ts
   so Stripe charges the same. lib/plan-limits.ts applies the limits. */

import { ENTERPRISE, enterpriseFrom, enterpriseQuote, enterpriseUnitPrice, normalizeEnterprise } from "@/lib/enterprise";
import { priceText, type Currency } from "@/lib/currency";

export type PlanId = "solo" | "starter" | "growth" | "business" | "scale";

export type Plan = {
  id: PlanId;
  name: string;
  tagline: string;
  /** Price per month in rand when paid monthly; a year is ten months. */
  rand: number;
  /** Price per month in US dollars when paid monthly. */
  monthly: number;
  /** Price per year in US dollars when paid yearly (two months free). */
  yearly: number;
  popular?: boolean;
  /** Bought online: a pricing card with a price and offered on Billing.
   * Unlisted plans (Solo, Business, and Enterprise, which is agreed with
   * sales) still work for companies already on them, and Billing still
   * shows a company its own plan. */
  listed: boolean;
  /** Users included before extra users are charged. */
  users: number;
  /** Whether more users can be added at EXTRA_USER_PRICE. Off on Solo, so
   * Solo plus extras can never undercut Starter or Growth. */
  extraUsers: boolean;
  /** Branches allowed; null means unlimited. */
  branches: number | null;
  /** AI assistant requests a month. */
  aiRequests: number;
  /** Set to false on an Enterprise plan bought without the EDI add on
   * (lib/plan-limits.ts getCompanyPlan); otherwise EDI follows the plan. */
  edi?: boolean;
  /** Support level shown in the comparison table. */
  support: string;
  /** What this plan adds beyond more users, branches and AI requests, in
   * plain words for people who don't know the module names (Billing cards). */
  adds?: string[];
  /** Heading above the feature list, e.g. "Everything in Starter, plus". */
  includesLabel: string;
  features: string[];
};

/* "Coming soon" on the Gmail lines: take it off once GOOGLE_CLIENT_ID and
   GOOGLE_CLIENT_SECRET are on the live server and Google approved the app. */
export const PLANS: Plan[] = [
  {
    id: "solo",
    name: "Solo",
    tagline: "For very small teams getting started.",
    rand: 690,
    monthly: 79,
    yearly: 790,
    listed: false,
    users: 3,
    extraUsers: false,
    branches: 1,
    aiRequests: 150,
    support: "Email",
    includesLabel: "What's included",
    features: [
      "Up to 3 users with owner, admin and employee roles",
      "1 branch",
      "CRM, Sales, Invoicing, Returns, Support and Marketing",
      "Inventory, Procurement, Projects and Accounting",
      "HR, Payroll and Team",
      "AI assistant with 150 requests a month",
      "Email support",
    ],
  },
  {
    id: "starter",
    name: "Starter",
    tagline: "For one location getting everything in one place.",
    rand: 1990,
    monthly: 229,
    yearly: 2290,
    listed: true,
    users: 10,
    extraUsers: true,
    branches: 1,
    aiRequests: 500,
    support: "Email",
    adds: ["Sales, stock and invoices", "Accounting, HR and payroll"],
    // The first card on the pricing page, so it lists everything.
    includesLabel: "What's included",
    features: [
      "Up to 10 users with owner, admin and employee roles",
      "1 branch",
      "CRM with deals, quotes, lead scoring and a web lead form",
      "Sales, Invoicing, Returns, Support and Marketing",
      "Inventory, Procurement, Projects and Accounting",
      "HR, Payroll and Team",
      "Send emails from your own Gmail address, coming soon",
      "AI assistant with 500 requests a month",
      "Email support",
    ],
  },
  {
    id: "growth",
    name: "Growth",
    tagline: "For growing businesses with more than one location.",
    rand: 4990,
    monthly: 599,
    yearly: 5990,
    popular: true,
    listed: true,
    users: 30,
    extraUsers: true,
    branches: 3,
    aiRequests: 1500,
    support: "Faster email",
    adds: ["Everything in Starter", "Stock moves, production plans and budgets", "Automatic reminders and reorders"],
    includesLabel: "Everything in Starter, plus",
    features: [
      "Up to 30 users",
      "Up to 3 branches",
      "Stock transfers between branches",
      "Planning / MRP and Controlling",
      "Automations, CRM rules, scheduled reports and email sequences",
      "AI assistant with 1,500 requests a month",
      "Faster email support",
    ],
  },
  {
    id: "business",
    name: "Business",
    tagline: "For established teams across several sites.",
    rand: 7490,
    monthly: 899,
    yearly: 8990,
    listed: false,
    users: 50,
    extraUsers: true,
    branches: 5,
    aiRequests: 2500,
    support: "Faster email",
    includesLabel: "Everything in Growth, plus",
    features: ["Up to 50 users", "Up to 5 branches", "AI assistant with 2,500 requests a month"],
  },
  {
    // Sold as Enterprise through sales (CUSTOM_PLAN); the id stays "scale"
    // so existing companies, Stripe prices and plan checks keep working.
    id: "scale",
    name: "Enterprise",
    tagline: "For distributors and larger teams across many sites.",
    rand: 13500,
    monthly: 1599,
    yearly: 15990,
    listed: false,
    users: 100,
    extraUsers: true,
    branches: null,
    aiRequests: 5000,
    support: "Priority",
    adds: ["Orders with big retailers by EDI", "Priority support"],
    includesLabel: "Everything in Growth, plus",
    features: [
      "Up to 100 users",
      "Unlimited branches",
      "EDI with your trading partners",
      "AI assistant with 5,000 requests a month",
      "Priority support",
    ],
  },
];

/** The plans bought online: the priced pricing cards and the choices on
 * Billing. */
export const LISTED_PLANS = PLANS.filter((p) => p.listed);

/** The last pricing card: Enterprise (the "scale" plan), which the client
 * builds from per unit prices (lib/enterprise.ts) and buys on Billing. */
export const CUSTOM_PLAN = {
  id: "scale" as const,
  name: "Enterprise",
  tagline: "For larger teams and distributors. Build the plan you need.",
  includesLabel: "Everything in Growth, plus",
};

/** Enterprise's words with prices in them, in the chosen currency. */
export function customPlanCopy(currency: Currency) {
  const unit = (part: "user" | "branch" | "edi") => priceText(enterpriseUnitPrice(part, "monthly", currency), currency);
  return {
    priceLabel: `From ${priceText(enterpriseFrom(currency), currency)}`,
    priceNote: `${unit("user")} per user a month, ${ENTERPRISE.minUsers} users or more`,
    features: [
      `As many users as you need, up to ${ENTERPRISE.maxUsers} online`,
      `${ENTERPRISE.includedBranches} branches included, then ${unit("branch")} each`,
      `EDI with your trading partners, ${unit("edi")} a month`,
      `${ENTERPRISE.aiIncluded.toLocaleString("en-US")} AI assistant requests a month, more in packs`,
      "Change users and branches yourself, anytime",
      "Priority support",
    ],
  };
}

/** A plan's price for a month or a year. */
export function planPrice(plan: Plan, interval: BillingInterval, currency: Currency): number {
  if (currency === "zar") return interval === "monthly" ? plan.rand : plan.rand * 10;
  return interval === "monthly" ? plan.monthly : plan.yearly;
}

/** Where Enterprise questions go: contracts, invoicing, very large teams.
 * The public contact form, with the Enterprise topic picked. */
export const ENTERPRISE_CONTACT_HREF = "/contact?topic=enterprise";

/** What a plan costs a month for a team of `users`, extra users included. */
export function monthlyCostFor(plan: Plan, users: number, currency: Currency = "usd"): number {
  return planPrice(plan, "monthly", currency) + Math.max(0, users - plan.users) * extraUserPrice("monthly", currency);
}

/** What Enterprise costs a month for the same team, without add ons. */
export function enterpriseMonthlyFor(users: number, branches: number, currency: Currency = "usd"): number {
  return enterpriseQuote(normalizeEnterprise({ users, branches: Math.max(branches, ENTERPRISE.includedBranches) }), "monthly", currency).total;
}

/** The cheapest plan a month for a team of `users` (counting open
 * invites) and `branches` active branches, counting extra users above a
 * plan's included ones, among the plans on sale. Branches are a hard
 * limit; Enterprise when none fits, or when it costs less, which it does
 * from 33 users: it includes all of Growth at a lower price per user. */
export function recommendedPlan(users: number, branches: number): Plan {
  const fitting = LISTED_PLANS.filter(
    (p) => (p.branches === null || p.branches >= branches) && (p.extraUsers || users <= p.users)
  );
  // Bigger than any plan on sale (more branches than Growth): Enterprise.
  if (fitting.length === 0) return planById(CUSTOM_PLAN.id);
  const best = fitting.reduce((b, p) => (monthlyCostFor(p, users) < monthlyCostFor(b, users) ? p : b), fitting[fitting.length - 1]);
  return enterpriseMonthlyFor(users, branches) < monthlyCostFor(best, users) ? planById(CUSTOM_PLAN.id) : best;
}

/** Modules that need more than Solo, and the lowest plan that has them. */
export type PlanFeature = "integrations" | "transfers" | "mrp" | "controlling" | "automation" | "edi";

export const FEATURE_MIN_PLAN: Record<PlanFeature, PlanId> = {
  integrations: "starter",
  transfers: "growth",
  mrp: "growth",
  controlling: "growth",
  automation: "growth",
  edi: "scale",
};

export const FEATURE_LABELS: Record<PlanFeature, string> = {
  integrations: "Integrations",
  transfers: "Stock transfers",
  mrp: "Planning / MRP",
  controlling: "Controlling",
  automation: "Automations",
  edi: "EDI",
};

export function planById(id: PlanId): Plan {
  return PLANS.find((p) => p.id === id)!;
}

/** Whether a plan includes a Growth or Enterprise module. */
export function planIncludes(planId: PlanId, feature: PlanFeature): boolean {
  const rank = (id: PlanId) => PLANS.findIndex((p) => p.id === id);
  return rank(planId) >= rank(FEATURE_MIN_PLAN[feature]);
}

/** Like planIncludes, for a company's own plan: a built Enterprise plan
 * has EDI only when the add on was bought. */
export function planAllows(plan: Plan, feature: PlanFeature): boolean {
  if (feature === "edi" && plan.edi === false) return false;
  return planIncludes(plan.id, feature);
}

// ---------- Stripe prices ----------

export type BillingInterval = "monthly" | "yearly";

/** Each plan's Stripe price is found by this lookup key, not a price ID, so
 * no environment variable per price is needed. scripts/stripe-plans.ts
 * creates the prices; the webhook reads the key back to set the plan. */
export function priceLookupKey(planId: PlanId, interval: BillingInterval): string {
  return `aibos_${planId}_${interval}`;
}

export function parsePriceLookupKey(key: string | null | undefined): { planId: PlanId; interval: BillingInterval } | null {
  const match = /^aibos_(solo|starter|growth|business|scale)_(monthly|yearly)$/.exec(key ?? "");
  return match ? { planId: match[1] as PlanId, interval: match[2] as BillingInterval } : null;
}

/** An AI top-up pack: bought once on Billing, used after the plan's
 * monthly requests run out, never expires. */
export const AI_TOPUP_REQUESTS = 500;
export const AI_TOPUP_PRICE: Record<Currency, number> = { zar: 170, usd: 20 };
export const AI_TOPUP_LOOKUP_KEY = "aibos_ai_topup_500";

/** Monthly price for each user beyond a plan's included users. */
export const EXTRA_USER_PRICE = 19;
/** Yearly price per extra user: ten months, like the plans' 2 months free. */
export const EXTRA_USER_YEARLY_PRICE = EXTRA_USER_PRICE * 10;
/** The same in rand, a month. */
export const EXTRA_USER_RAND = 155;

export function extraUserPrice(interval: BillingInterval, currency: Currency): number {
  return (currency === "zar" ? EXTRA_USER_RAND : EXTRA_USER_PRICE) * (interval === "monthly" ? 1 : 10);
}

/** Both prices, for places that don't know which one a company pays. */
export const EXTRA_USER_BOTH = `${priceText(EXTRA_USER_RAND, "zar")} (${priceText(EXTRA_USER_PRICE, "usd")})`;

/** The "Extra users" Stripe price for a billing period. Its quantity on a
 * subscription is the number of members above the plan's included users. */
export function extraUserLookupKey(interval: BillingInterval): string {
  return `aibos_extra_user_${interval}`;
}

/** Most people on any plan, extra users included; bigger companies get an Enterprise quote. */
export const MAX_USERS = 150;

/** The lowest monthly price, for "From R1,990" style copy. */
export const startingPrice = (currency: Currency) => Math.min(...LISTED_PLANS.map((p) => planPrice(p, "monthly", currency)));

/** One cell of the plan comparison: included, not included, or a value. */
export type PlanCell = boolean | string;
export type PlanRow = { label: string; values: PlanCell[] };
export type PlanRowGroup = { title: string; rows: PlanRow[] };

type Row = PlanCell[];
// One cell per pricing card: the plans on sale, then Enterprise.
const COMPARE_PLANS = [...LISTED_PLANS, planById(CUSTOM_PLAN.id)];
const ALL: Row = COMPARE_PLANS.map(() => true);
const perPlan = (f: (plan: Plan) => PlanCell): Row => COMPARE_PLANS.map(f);
/** Enterprise is built per client, so some of its cells give its unit prices. */
const enterprise = (row: Row, value: PlanCell): Row => [...row.slice(0, -1), value];
const withFeature = (feature: PlanFeature) => perPlan((p) => planIncludes(p.id, feature));

/** Every feature by plan (in PLANS order), for the pricing page's
 * comparison table. Keep it in step with each plan's `features` above. */
export const planMatrix = (currency: Currency): PlanRowGroup[] => [
  {
    title: "Team and locations",
    rows: [
      { label: "Users included", values: enterprise(perPlan((p) => String(p.users)), `${ENTERPRISE.minUsers} to ${ENTERPRISE.maxUsers}`) },
      {
        label: "Extra users, each a month",
        values: enterprise(perPlan((p) => (p.extraUsers ? priceText(extraUserPrice("monthly", currency), currency) : false)), priceText(enterpriseUnitPrice("user", "monthly", currency), currency)),
      },
      {
        label: "Branches",
        values: enterprise(
          perPlan((p) => (p.branches === null ? "Unlimited" : p.branches === 1 ? "1" : `Up to ${p.branches}`)),
          `${ENTERPRISE.includedBranches}, then ${priceText(enterpriseUnitPrice("branch", "monthly", currency), currency)} each`
        ),
      },
      { label: "Owner, admin and employee roles", values: ALL },
    ],
  },
  {
    title: "Modules",
    rows: [
      { label: "Dashboard and Calendar", values: ALL },
      { label: "CRM, Sales and Marketing", values: ALL },
      { label: "Invoicing, Returns and Support", values: ALL },
      { label: "Inventory and Procurement", values: ALL },
      { label: "Projects", values: ALL },
      { label: "Accounting", values: ALL },
      { label: "HR, Payroll and Team", values: ALL },
      { label: "Reports", values: ALL },
      { label: "Stock transfers between branches", values: withFeature("transfers") },
      { label: "Planning / MRP", values: withFeature("mrp") },
      { label: "Controlling", values: withFeature("controlling") },
      { label: "Automations and scheduled report emails", values: withFeature("automation") },
      { label: "EDI with your trading partners", values: enterprise(withFeature("edi"), `${priceText(enterpriseUnitPrice("edi", "monthly", currency), currency)} add on`) },
    ],
  },
  {
    // Every CRM feature comes with every plan, except the ones that run on
    // Automations (sequences, rules) and the Google integration (email logging).
    title: "CRM and sales",
    rows: [
      { label: "Deals pipeline board with win chances", values: ALL },
      { label: "Activity history and reminders on the calendar", values: ALL },
      { label: "Account owners and lead sources", values: ALL },
      { label: "Products and amounts on deals", values: ALL },
      { label: "WhatsApp customers with ready written messages", values: ALL },
      { label: "Automatic follow up reminders and a morning summary", values: ALL },
      { label: "Tags, custom fields and lead scoring", values: ALL },
      { label: "Quotes that become orders, with PDF and email", values: ALL },
      { label: "Customers accept quotes online", values: ALL },
      { label: "Web lead form for your website", values: ALL },
      { label: "Find and merge duplicate customers", values: ALL },
      { label: "Employees limited to their own customers", values: ALL },
      { label: "Sales report with forecast and win rate", values: ALL },
      { label: "Import customers from a CSV file", values: ALL },
      { label: "Log customer emails from Gmail, coming soon", values: withFeature("integrations") },
      { label: "Email sequences that stop when they reply", values: withFeature("automation") },
      { label: "Rules: when a deal is won, do the next step for you", values: withFeature("automation") },
    ],
  },
  {
    title: "AI and integrations",
    rows: [
      {
        label: "AI assistant requests a month",
        values: enterprise(perPlan((p) => p.aiRequests.toLocaleString("en-US")), `${ENTERPRISE.aiIncluded.toLocaleString("en-US")} and up`),
      },
      { label: "AI asks before it acts", values: ALL },
      { label: "Extra AI requests, never expire", values: perPlan(() => `${priceText(AI_TOPUP_PRICE[currency], currency)} per ${AI_TOPUP_REQUESTS}`) },
      { label: "Send emails from your own Gmail address, coming soon", values: withFeature("integrations") },
      { label: "Email for invoices, quotes, reminders and notifications", values: ALL },
    ],
  },
  {
    title: "Data and support",
    rows: [
      { label: "Export your data anytime", values: ALL },
      { label: "Cancel anytime", values: ALL },
      { label: "14 day free trial", values: ALL },
      { label: "Support", values: perPlan((p) => p.support) },
    ],
  },
];
