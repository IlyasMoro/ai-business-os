"use client";

import { useState } from "react";
import Link from "next/link";
import { Check } from "@/components/ui/icons";
import { CUSTOM_PLAN, customPlanCopy, LISTED_PLANS, planPrice, ENTERPRISE_CONTACT_HREF } from "@/lib/plans";
import { priceText } from "@/lib/currency";
import { CurrencySwitch, useCurrency } from "@/components/billing/currency";
import { EnterpriseBuilder } from "@/components/billing/enterprise-builder";
import { cn } from "@/lib/utils";
import styles from "@/components/landing/landing.module.css";

type Cycle = "monthly" | "yearly";

/** Starter and Growth with a monthly / yearly switch, then Enterprise with
 * a builder that prices users, branches and add ons as you go. White cards
 * on the white page, with Growth in dark glass so the eye lands on it first. */
export function PricingPlans() {
  const [cycle, setCycle] = useState<Cycle>("monthly");
  const currency = useCurrency();
  const custom = customPlanCopy(currency);

  return (
    <div>
      <div className="flex flex-wrap items-center justify-center gap-3">
        <div role="group" aria-label="Billing period" className={cn(styles.glass, styles.cyclePill, "inline-flex")}>
          {(["monthly", "yearly"] as const).map((c) => (
            <button
              key={c}
              type="button"
              aria-pressed={cycle === c}
              onClick={() => setCycle(c)}
              className={cn(styles.cycleLink, cycle === c && styles.cycleOn)}
            >
              {c === "monthly" ? "Monthly" : "Yearly"}
              {c === "yearly" && <span className={styles.cycleSave}>2 months free</span>}
            </button>
          ))}
        </div>
        <CurrencySwitch className={cn(styles.glass, styles.cyclePill, "inline-flex")} button={styles.cycleLink} on={styles.cycleOn} />
      </div>

      <div className={styles.plans}>
        {LISTED_PLANS.map((plan) => {
          const perMonth = cycle === "monthly" ? planPrice(plan, "monthly", currency) : Math.round(planPrice(plan, "yearly", currency) / 12);
          return (
            <div key={plan.id} className={cn(styles.plan, plan.popular && cn(styles.glass, styles.planFeat))}>
              <div className={styles.planHead}>
                <h2 className={styles.planName}>{plan.name}</h2>
                {plan.popular && <span className={styles.planBadge}>Recommended</span>}
              </div>
              <p className={styles.planTag}>{plan.tagline}</p>

              <p className={styles.planAmt}>
                {priceText(perMonth, currency)}
                <span> / month</span>
              </p>
              <p className={styles.planNote}>
                {cycle === "yearly" ? `Billed ${priceText(planPrice(plan, "yearly", currency), currency)} a year` : "Billed monthly"}
              </p>

              <Link href="/register" className={cn(plan.popular ? styles.btn : styles.btnDark, styles.planBtn)}>
                Start free trial
              </Link>

              <div className={styles.planList}>
                <p className={styles.planListHead}>{plan.includesLabel}</p>
                <ul>
                  {plan.features.map((feature) => (
                    <li key={feature}>
                      <span className={styles.planTick} aria-hidden>
                        <Check />
                      </span>
                      {feature}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          );
        })}

        <div id="enterprise" className={cn(styles.plan, "scroll-mt-28")}>
          <div className={styles.planHead}>
            <h2 className={styles.planName}>{CUSTOM_PLAN.name}</h2>
          </div>
          <p className={styles.planTag}>{CUSTOM_PLAN.tagline}</p>

          <p className={styles.planAmt}>{custom.priceLabel}</p>
          <p className={styles.planNote}>{custom.priceNote}</p>

          <div className="mt-5">
            <EnterpriseBuilder tone="landing" interval={cycle}>
              {/* A column, so the button stretches like the other cards'. */}
              <div className="flex flex-col">
                <Link href="/register" className={cn(styles.btnDark, styles.planBtn)}>
                  Start free trial
                </Link>
              </div>
              <p className="text-center text-xs text-[#6b7686]">
                Buy it on Billing once you&apos;re in.
                {" "}Contracts, invoicing or more users?{" "}
                <Link href={ENTERPRISE_CONTACT_HREF} className="font-semibold text-[#0b1f5e] underline">
                  Talk to us
                </Link>
              </p>
            </EnterpriseBuilder>
          </div>

          <div className={styles.planList}>
            <p className={styles.planListHead}>{CUSTOM_PLAN.includesLabel}</p>
            <ul>
              {custom.features.map((feature) => (
                <li key={feature}>
                  <span className={styles.planTick} aria-hidden>
                    <Check />
                  </span>
                  {feature}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>

      <div className={styles.planFine}>
        <p className={styles.planFineSmall}>You pay in the currency you choose. Rand prices are for South African companies.</p>
      </div>
    </div>
  );
}
