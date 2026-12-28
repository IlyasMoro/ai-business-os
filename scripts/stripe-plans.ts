/**
 * Creates the Stripe products and prices for the plans in src/lib/plans.ts:
 * one product per plan, with a monthly and a yearly price, each tagged with
 * its lookup key (aibos_growth_yearly, ...), plus the "extra user" product
 * with its own monthly and yearly price, the per unit Enterprise parts
 * (user, branch, EDI, AI pack), and the one-time AI top-up pack.
 * Checkout and the webhook find prices by those keys.
 *
 * Every price holds two amounts, US dollars and rand (currency_options); a
 * price that has only dollars gets its rand amount added in place.
 *
 * Safe to run again: existing prices are kept when the amount still
 * matches. When a price in plans.ts changes, a new Stripe price is created
 * and the lookup key moves to it (transfer_lookup_key); current subscribers
 * keep paying the old price until they change plan.
 *
 * Uses STRIPE_SECRET_KEY from .env. Refuses a live key unless --live is
 * passed, so it can't touch real billing by accident.
 *
 * Run with: npx tsx --env-file=.env scripts/stripe-plans.ts [--live]
 */
import Stripe from "stripe";
import {
  AI_TOPUP_LOOKUP_KEY,
  AI_TOPUP_PRICE,
  AI_TOPUP_REQUESTS,
  extraUserPrice,
  planPrice,
  PLANS,
  extraUserLookupKey,
  priceLookupKey,
  type BillingInterval,
} from "../src/lib/plans";
import { ENTERPRISE, enterpriseLookupKey, enterpriseUnitPrice, type EnterprisePart } from "../src/lib/enterprise";

const key = process.env.STRIPE_SECRET_KEY;
if (!key) throw new Error("STRIPE_SECRET_KEY is not set");
const live = key.startsWith("sk_live_");
if (live && !process.argv.includes("--live")) {
  throw new Error("STRIPE_SECRET_KEY is a live key. Pass --live to create real prices.");
}

const stripe = new Stripe(key);

async function ensureProduct(id: string, name: string, description: string) {
  const product = await stripe.products.retrieve(id).catch(() => stripe.products.create({ id, name, description }));
  if (product.deleted) throw new Error(`Product ${id} was deleted in Stripe`);
  return product;
}

/** `interval` null makes a one-time price. */
async function ensurePrice(productId: string, lookupKey: string, nickname: string, dollars: number, rand: number, interval: "month" | "year" | null) {
  const cents = dollars * 100;
  const currency_options = { zar: { unit_amount: rand * 100 } };
  const per = interval ?? "once";
  const { data } = await stripe.prices.list({ lookup_keys: [lookupKey], active: true, limit: 1, expand: ["data.currency_options"] });
  const current = data[0];
  if (current && current.unit_amount === cents && (current.recurring?.interval ?? null) === interval) {
    const zar = current.currency_options?.zar?.unit_amount ?? null;
    if (zar === rand * 100) {
      console.log(`kept     ${lookupKey}  $${dollars} R${rand}/${per}  ${current.id}`);
      return;
    }
    if (zar === null) {
      await stripe.prices.update(current.id, { currency_options });
      console.log(`rand on  ${lookupKey}  $${dollars} R${rand}/${per}  ${current.id}`);
      return;
    }
  }
  const price = await stripe.prices.create({
    product: productId,
    currency: "usd",
    unit_amount: cents,
    currency_options,
    ...(interval ? { recurring: { interval } } : {}),
    lookup_key: lookupKey,
    transfer_lookup_key: true,
    nickname,
  });
  console.log(`created  ${lookupKey}  $${dollars} R${rand}/${per}  ${price.id}`);
}

async function main() {
  console.log(`Stripe ${live ? "LIVE" : "test"} mode\n`);

  for (const plan of PLANS) {
    const product = await ensureProduct(`aibos_${plan.id}`, `AIBOS ${plan.name}`, plan.tagline);
    const intervals: [BillingInterval, "month" | "year"][] = [
      ["monthly", "month"],
      ["yearly", "year"],
    ];
    for (const [interval, stripeInterval] of intervals) {
      await ensurePrice(product.id, priceLookupKey(plan.id, interval), `${plan.name} ${interval}`, planPrice(plan, interval, "usd"), planPrice(plan, interval, "zar"), stripeInterval);
    }
  }

  // Charged per member above the plan's included users, on any plan.
  const extra = await ensureProduct("aibos_extra_user", "AIBOS extra user", "Each user above the plan's included users.");
  await ensurePrice(extra.id, extraUserLookupKey("monthly"), "Extra user monthly", extraUserPrice("monthly", "usd"), extraUserPrice("monthly", "zar"), "month");
  await ensurePrice(extra.id, extraUserLookupKey("yearly"), "Extra user yearly", extraUserPrice("yearly", "usd"), extraUserPrice("yearly", "zar"), "year");

  // Enterprise, built by the client: one product per part, priced per unit.
  const parts: [EnterprisePart, string, string][] = [
    ["user", "AIBOS Enterprise user", "Each user on a built Enterprise plan."],
    ["branch", "AIBOS Enterprise branch", `Each branch above the ${ENTERPRISE.includedBranches} included on Enterprise.`],
    ["edi", "AIBOS Enterprise EDI", "EDI with your trading partners, added to Enterprise."],
    ["ai", "AIBOS Enterprise AI requests", `${ENTERPRISE.aiPackSize} more AI requests a month on Enterprise.`],
  ];
  for (const [part, name, description] of parts) {
    const product = await ensureProduct(`aibos_ent_${part}`, name, description);
    await ensurePrice(product.id, enterpriseLookupKey(part, "monthly"), `${name} monthly`, enterpriseUnitPrice(part, "monthly"), enterpriseUnitPrice(part, "monthly", "zar"), "month");
    await ensurePrice(product.id, enterpriseLookupKey(part, "yearly"), `${name} yearly`, enterpriseUnitPrice(part, "yearly"), enterpriseUnitPrice(part, "yearly", "zar"), "year");
  }

  // One-time AI top-up pack, bought on the Billing page.
  const topUp = await ensureProduct("aibos_ai_topup", "AIBOS AI requests", `${AI_TOPUP_REQUESTS} extra AI requests that never expire.`);
  await ensurePrice(topUp.id, AI_TOPUP_LOOKUP_KEY, `${AI_TOPUP_REQUESTS} AI requests`, AI_TOPUP_PRICE.usd, AI_TOPUP_PRICE.zar, null);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
