import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight, Check, Download, Lock, ShieldCheck, UserCog } from "@/components/ui/icons";
import { Reveal } from "@/components/landing/reveal";
import { SiteHeader } from "@/components/landing/site-header";
import { LandingFooter } from "@/components/landing/landing-footer";
import { AiTerminalPreview } from "@/components/landing/ai-terminal-preview";
import { FeatureGrid } from "@/components/landing/feature-grid";
import { SaleStory } from "@/components/landing/sale-story";
import { FaqSection } from "@/components/landing/faq-section";
import { aboutRand, STARTING_PRICE } from "@/lib/plans";
import { cn } from "@/lib/utils";
import styles from "@/components/landing/landing.module.css";
import dashboard from "../../public/screenshots/dashboard-overview.webp";
import sars from "../../public/screenshots/feature-sars.webp";

/* The public home page, in the same calm look as sign in: white and very
   light grey, navy, soft corners, one main button. In order: what it is and
   for whom, a real picture, why it fits South Africa, everything it does,
   the assistant, one sale from start to end, trust, questions. Styles live
   in components/landing/landing.module.css. */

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
        <section className={styles.hero}>
          <h1 className={cn(styles.heroH, "animate-fade-up animate-fade-up-2")}>Run your whole business in one place</h1>
          <p className={cn(styles.heroSub, "animate-fade-up animate-fade-up-3")}>
            Made for South African companies. Sales, stock, invoices and payroll, with an AI assistant that asks before it acts.
          </p>
          <div className={cn(styles.heroCta, "animate-fade-up animate-fade-up-4")}>
            <Link href="/register" className={styles.btnDark}>
              Start free trial
            </Link>
            <Link href="#features" className={styles.btnLine}>
              See what it does
            </Link>
          </div>
          <p className={cn(styles.heroNote, "animate-fade-up animate-fade-up-4")}>
            <span>14 days free</span>
            <span>No credit card</span>
            <span>
              From ${STARTING_PRICE} a month ({aboutRand(STARTING_PRICE).replace("About", "about")})
            </span>
          </p>
        </section>

        <div className={styles.shot}>
          <Image
            src={dashboard}
            alt="The AIBOS home page of an example company: money overdue, revenue, expenses, profit, projects and customers"
            className={styles.shotImg}
            sizes="(min-width: 1280px) 1180px, 94vw"
            preload
          />
        </div>

        <section id="south-africa" className={styles.section}>
          <div className={styles.split}>
            <Reveal>
              <p className={styles.eyebrow}>Made for South Africa</p>
              <h2 className={styles.title}>It knows how business works here</h2>
              <ul className={styles.ticks}>
                {LOCAL.map((l) => (
                  <li key={l.title}>
                    <span aria-hidden>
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
            <Reveal delay={90}>
              <Image src={sars} alt="The SARS page in AIBOS: what is owed, and the EMP201 figures for November and December" className={styles.shotImg} sizes="(min-width: 1000px) 600px, 94vw" />
            </Reveal>
          </div>
        </section>

        <section id="features" className={styles.section}>
          <SectionHead eyebrow="Features" title="Everything your business needs" sub="One system instead of five. What you enter once is there for everyone who needs it." />
          <Reveal>
            <FeatureGrid />
          </Reveal>
        </section>

        <section id="copilot" className={styles.section}>
          <div className={cn(styles.split, styles.splitFlip)}>
            {/* The words first, for reading and on phones; the picture stands on the left on wide screens. */}
            <Reveal>
              <p className={styles.eyebrow}>AI assistant</p>
              <h2 className={styles.title}>Ask it anything. You decide.</h2>
              <p className={styles.sub}>
                Ask who owes you money, what is running low or which deals may close. It answers from your own figures and prepares the next step. Nothing is sent or changed until you approve it.
              </p>
            </Reveal>
            <Reveal delay={90}>
              <AiTerminalPreview />
            </Reveal>
          </div>
        </section>

        <section id="how" className={styles.section}>
          <SectionHead eyebrow="How it works" title="One sale. Every department up to date." sub="From the first quote to the money in the bank, each step updates the next. Nobody types the same thing twice." />
          <Reveal className={cn(styles.glass, styles.storyPanel)}>
            <SaleStory />
          </Reveal>
        </section>

        <section className={styles.section}>
          <SectionHead eyebrow="Trust" title="Your business stays yours" />
          <Reveal className={styles.trustGrid}>
            {TRUST.map((item) => (
              <div key={item.title} className={styles.trust}>
                <item.icon className={styles.trustIc} aria-hidden />
                <h3 className={styles.cardT}>{item.title}</h3>
                <p className={styles.cardD}>{item.text}</p>
                <Link href={item.link.href} className={styles.trustLink}>
                  {item.link.label}
                  <ArrowRight aria-hidden />
                </Link>
              </div>
            ))}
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
