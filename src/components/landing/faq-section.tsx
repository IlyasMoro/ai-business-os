import Link from "next/link";
import { Plus } from "@/components/ui/icons";
import { LANDING_FAQ, type FaqItem } from "@/components/landing/faq-data";
import { cn } from "@/lib/utils";
import { Reveal } from "@/components/landing/reveal";
import styles from "@/components/landing/landing.module.css";

/** schema.org FAQPage markup, built from the same data as the visible rows so
 * the two can never disagree. `<` is escaped as the Next.js JSON-LD guide
 * recommends, so no string can close the script tag early. */
const faqJsonLd = JSON.stringify({
  "@context": "https://schema.org",
  "@type": "FAQPage",
  mainEntity: LANDING_FAQ.map((item) => ({
      "@type": "Question",
      name: item.q,
      acceptedAnswer: { "@type": "Answer", text: item.a },
    })),
}).replace(/</g, "\\u003c");

/* The heading on the left, the questions on the right. Rows are native
   <details> sharing one `name`, so only one answer is open at a time and it
   all works with the keyboard and screen readers without JavaScript. The
   smooth open and close lives in globals.css (.faq-item). */
export function FaqSection() {
  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,20rem)_minmax(0,1fr)] lg:gap-16">
      <Reveal>
        <p className={styles.eyebrow}>Questions</p>
        <h2 className={styles.title}>Good to know</h2>
        <p className={styles.sub}>
          Something else?{" "}
          <Link href="/contact" className="font-semibold text-[#1b3fbf] hover:underline">
            Ask us
          </Link>
        </p>
      </Reveal>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: faqJsonLd }} />
      <Reveal delay={90}>
        <FaqRows items={LANDING_FAQ} name="landing-faq" light />
      </Reveal>
    </div>
  );
}

/** Divider line question rows, shared with the pricing page. Rows with the
 * same `name` form one group where only one answer is open at a time.
 * `light` renders them for the white landing page; the pricing page keeps
 * the dark rows. */
export function FaqRows({
  items,
  name,
  className,
  light = false,
}: {
  items: FaqItem[];
  name: string;
  className?: string;
  light?: boolean;
}) {
  return (
    <div className={cn("border-t", light ? "border-[#d5dce5]" : "border-white/10", className)}>
      {items.map((item) => (
        <details
          key={item.q}
          name={name}
          className={cn("faq-item group border-b", light ? "border-[#d5dce5]" : "border-white/10")}
        >
          <summary
            className={cn(
              "flex cursor-pointer list-none items-center justify-between gap-6 py-5 text-left text-base transition-colors focus-visible:outline-none focus-visible:ring-2 [&::-webkit-details-marker]:hidden",
              light
                ? "font-semibold text-[#0b1f5e] hover:text-[#1b3fbf] focus-visible:ring-[#1b3fbf]/40"
                : "font-medium text-slate-100 hover:text-white focus-visible:ring-cyan-400"
            )}
          >
            {item.q}
            <span
              className={cn(
                "flex h-7 w-7 shrink-0 items-center justify-center rounded-full border transition-all duration-300 group-open:rotate-45",
                light
                  ? "border-transparent bg-[#eef2fb] text-[#0b1f5e] group-open:bg-[#0b1f5e] group-open:text-white"
                  : "border-white/15 text-slate-300 group-open:border-blue-400/50 group-open:bg-blue-500/15 group-open:text-blue-300"
              )}
            >
              <Plus className="h-4 w-4 [&_path]:stroke-current [&_path]:[stroke-width:10]" />
            </span>
          </summary>
          <p
            className={cn(
              "max-w-2xl pb-6 pr-12 text-[15px] leading-relaxed",
              light ? "text-[#3b4a63]" : "text-slate-400"
            )}
          >
            {item.a}
          </p>
        </details>
      ))}
    </div>
  );
}
