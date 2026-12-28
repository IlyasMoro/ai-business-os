import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight, Check, Download, Lock, ShieldCheck, UserCog } from "@/components/ui/icons";
import { Reveal } from "@/components/landing/reveal";
import { SiteHeader } from "@/components/landing/site-header";
import { LandingFooter } from "@/components/landing/landing-footer";
import { AiTerminalPreview } from "@/components/landing/ai-terminal-preview";
import { ProductPreview } from "@/components/landing/product-preview";
import { SaleStory } from "@/components/landing/sale-story";
import { FeatureSlider } from "@/components/landing/feature-slider";
import { FaqSection } from "@/components/landing/faq-section";
import { priceText } from "@/lib/currency";
import { startingPrice } from "@/lib/plans";
import { cn } from "@/lib/utils";
import styles from "@/components/landing/landing.module.css";
import sars from "../../public/screenshots/feature-sars.webp";

/* A white page with dark glass accents: a black glass hero over the
   blurred dashboard, the product shot overlapping it, then what makes it
   fit South Africa, How it works, Features, the trust panel and the FAQ, closing on a dark glass
   footer. Styles live in components/landing/landing.module.css. */

// Each point restates an answer in faq-data.ts, so the two never disagree,
// and links to where a visitor can check it. Kept to about three lines each.
const TRUST = [
  {
    icon: ShieldCheck,
    title: "AI that asks first",
    text: "Every action the AI assistant proposes waits for an owner or admin to approve it.",
    link: { href: "#faq", label: "See how approvals work" },
  },
  {
    icon: Lock,
    title: "Your data stays private",
    text: "Kept separate from every other company, never sold, and never used to train AI for others.",
    link: { href: "/privacy", label: "Read the Privacy Policy" },
  },
  {
    icon: UserCog,
    title: "Roles for every user",
    text: "Employees see only their own modules. HR, payroll and accounting stay with owners, admins and the managers you choose.",
    link: { href: "/pricing", label: "Compare plans" },
  },
  {
    icon: Download,
    title: "Export anytime",
    text: "Export any list as a CSV file or download a full backup. Your data is never locked in.",
    link: { href: "#faq", label: "How backups work" },
  },
];

// Only what the product does today (lib/sars.ts, components/scan, app/d/[token]).
const LOCAL = [
  { title: "The figures SARS asks for", text: "PAYE, UIF and SDL added up for your EMP201 every month, and the IRP5 certificates once a year." },
  { title: "Everything in rand", text: "Your sales, stock, wages and profit, the way your accountant wants to see them." },
  { title: "Keeps going when the internet drops", text: "Scanning and open deliveries carry on, and are sent when you are back online." },
  { title: "WhatsApp, where your customers are", text: "Open a chat with the message and the quote link already written." },
];

const STATS = [
  [`From ${priceText(startingPrice("zar"), "zar")}`, "Per month"],
  ["14 days", "Free trial"],
  ["8 departments", "One workspace"],
];

// What people see in the browser tab and on Google: what AIBOS is, not just its name.
export const metadata: Metadata = {
  title: { absolute: "AIBOS by Synmart: business software for South African companies" },
  description:
    "Sales, stock, invoices, accounting and payroll in one place, made for South African companies, with an AI assistant that asks before it acts. 14 day free trial, no credit card.",
};

function SectionHead({ eyebrow, title, sub }: { eyebrow: string; title: string; sub?: string }) {
  return (
    <Reveal>
      <p className={styles.eyebrow}>{eyebrow}</p>
      <h2 className={styles.title}>{title}</h2>
      {sub && <p className={styles.sub}>{sub}</p>}
    </Reveal>
  );
}

export default function Home() {
  return (
    <div className={styles.page}>
      <SiteHeader light />

      <main>
        {/* Hero: black glass over the dashboard, blurred the way a photo would sit */}
        <section className={styles.hero}>
          <div
            aria-hidden
            className={styles.heroBg}
            style={{ backgroundImage: "url(/screenshots/hero-backdrop.webp)" }}
          />
          <div className={styles.heroIn}>
            <h1 className={cn(styles.heroH, "animate-fade-up animate-fade-up-2")}>
              Run your whole business in one place
            </h1>
            <p className={cn(styles.heroSub, "animate-fade-up animate-fade-up-3")}>
              Made for South African companies. Sales, stock, invoices and payroll, with an AI assistant that asks before
              it acts.
            </p>
            <div className={cn(styles.footCta, "justify-center animate-fade-up animate-fade-up-4")}>
              <Link href="/register" className={styles.btn}>
                Start free trial
              </Link>
              <Link href="#how" className={styles.footGhost}>
                See how it works
                <ArrowRight aria-hidden />
              </Link>
            </div>
            <p className={cn(styles.heroNote, "animate-fade-up animate-fade-up-4")}>
              14 day free trial &nbsp;·&nbsp; No credit card required
            </p>
          </div>
        </section>

        {/* Product shot overlapping the hero, with the AI assistant shown as a
            live widget on top of it. */}
        <section id="copilot" className="scroll-mt-24">
          <div className={styles.shot}>
            <ProductPreview />
            <div className="relative mx-auto mt-6 max-w-xl lg:absolute lg:-bottom-14 lg:right-4 lg:mx-0 lg:mt-0 lg:w-[23rem] min-[1360px]:-right-8">
              <AiTerminalPreview />
            </div>
          </div>
        </section>

        <div className={styles.stats}>
          {STATS.map(([value, label], i) => (
            <Reveal key={label} delay={i * 75}>
              <div className={cn(styles.stat, i === 0 && cn(styles.glass, styles.statFeat))}>
                <p className={styles.statValue}>{value}</p>
                <p className={styles.statLabel}>{label}</p>
              </div>
            </Reveal>
          ))}
        </div>

        <section id="south-africa" className={styles.section}>
          <div className={styles.local}>
            <div>
              <SectionHead eyebrow="Made for South Africa" title="It knows how business works here" />
              <Reveal>
                <ul className={styles.localList}>
                  {LOCAL.map((l) => (
                    <li key={l.title}>
                      <span className={styles.localTick} aria-hidden>
                        <Check />
                      </span>
                      <div>
                        <h3>{l.title}</h3>
                        <p>{l.text}</p>
                      </div>
                    </li>
                  ))}
                </ul>
              </Reveal>
            </div>
            <Reveal delay={90} className={cn(styles.glass, styles.localShot)}>
              <Image src={sars} alt="The SARS page in AIBOS: what is owed, and the EMP201 figures for November and December" sizes="(min-width: 1000px) 620px, 94vw" />
            </Reveal>
          </div>
        </section>

        {/* One sale, followed through every department */}
        <section id="how" className={styles.section}>
          <SectionHead
            eyebrow="How it works"
            title="One sale. Every department up to date."
            sub="Work is entered once. From the first quote to the money in the bank, each step updates the next, so nobody types the same thing twice."
          />
          <Reveal className={cn(styles.glass, styles.constellationPanel)}>
            <SaleStory />
          </Reveal>
        </section>

        <section id="features" className={styles.section}>
          <SectionHead
            eyebrow="Features"
            title="Every department, one workspace"
            sub="One system instead of five. What you enter once is there for the whole team."
          />
          <FeatureSlider />
        </section>

        <section className={styles.section}>
          <Reveal className={cn(styles.glass, styles.trustbox)}>
            <p className={styles.trustEyebrow}>What you can count on</p>
            <h2 className={styles.trustTitle}>Built to earn your trust</h2>
            <div className={styles.trustGrid}>
              {TRUST.map((item) => (
                <div key={item.title} className={styles.trust}>
                  <span className={styles.trustIc} aria-hidden>
                    <item.icon />
                  </span>
                  <p className={styles.trustT}>{item.title}</p>
                  <p className={styles.trustD}>{item.text}</p>
                  <Link href={item.link.href} className={styles.trustLink}>
                    {item.link.label}
                    <ArrowRight aria-hidden />
                  </Link>
                </div>
              ))}
            </div>
          </Reveal>
        </section>

        <section id="faq" className={styles.section}>
          <FaqSection />
        </section>
      </main>

      <LandingFooter />
    </div>
  );
}
