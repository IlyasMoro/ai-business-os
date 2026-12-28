import Image from "next/image";
import Link from "next/link";
import { COMPANY_NAME } from "@/lib/brand";
import { cn } from "@/lib/utils";
import { Logo } from "@/components/brand/logo";
import computer from "../../../public/screenshots/dashboard-overview.webp";
import phone from "../../../public/screenshots/phone-owed.webp";

/* The screen every public form sits on (sign in, sign up, password reset,
   invites, contact): the logo, one white card and nothing else. Sign up
   gives a `panel` as well: a dark side, like the landing page, with real
   pictures of AIBOS, for people who are still deciding. Always light, whatever theme
   the app is set to. */
export function AuthShell({
  title,
  sub,
  topLink,
  panel,
  below,
  wide = false,
  children,
}: {
  /** A wider card for longer forms (contact). */
  wide?: boolean;
  title: string;
  sub?: React.ReactNode;
  /** Under the card: "New to AIBOS? Start free trial" and the like. */
  topLink?: { lead: string; label: string; href: string };
  /** The words on the dark side, on wide screens. */
  panel?: { title: string; text: string };
  /** Small print under the form. */
  below?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className={cn("min-h-screen bg-[#f6f8fc] text-[#0b1f5e] [color-scheme:light]", panel && "lg:grid lg:grid-cols-2")}>
      <div className="relative isolate flex min-h-screen flex-col items-center px-4 py-8 sm:px-6 lg:data-[side]:py-5" data-side={panel ? "" : undefined}>
        {/* One soft breath of the brand blue, in the corner. */}
        {!panel && <div className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(60rem_36rem_at_100%_0%,rgba(27,63,191,0.09),transparent_70%)]" aria-hidden />}

        <main className={cn("flex w-full flex-1 flex-col justify-center", panel ? "max-w-[430px] py-3" : "py-6", !panel && (wide ? "max-w-[600px]" : "max-w-[440px]"))}>
          <Link href="/" aria-label="AIBOS home" className={cn("mx-auto rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1b3fbf]/40", panel ? "mb-5" : "mb-8")}>
            <Logo onLight className={panel ? "h-9" : "h-11"} />
          </Link>

          {/* Beside the panel the card is smaller: all of sign up fits a laptop without scrolling. */}
          <div
            className={cn(
              "rounded-2xl border border-slate-200/80 bg-white px-6 shadow-[0_1px_2px_rgba(11,31,94,0.04),0_16px_40px_-24px_rgba(11,31,94,0.18)]",
              panel ? "animate-fade-up py-6 sm:px-8 sm:py-7" : "py-8 sm:px-10 sm:py-10"
            )}
          >
            <h1 className={cn("font-display font-bold tracking-tight", panel ? "text-[1.35rem]" : "text-2xl")}>{title}</h1>
            {sub && <p className={cn("leading-relaxed text-slate-600", panel ? "mt-1 text-sm" : "mt-2 text-[0.95rem]")}>{sub}</p>}
            <div className={panel ? "mt-5" : "mt-7"}>{children}</div>
          </div>

          {topLink && (
            <p className={cn("text-center text-sm text-slate-600", panel ? "mt-4" : "mt-6")}>
              {topLink.lead}{" "}
              <Link href={topLink.href} className="font-semibold text-[#1b3fbf] hover:text-[#0b1f5e] hover:underline">
                {topLink.label}
              </Link>
            </p>
          )}
          {below && <div className="mt-6 flex justify-center text-xs text-slate-500">{below}</div>}
        </main>

        <footer className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-xs text-slate-500">
          <span>
            © {new Date().getFullYear()} {COMPANY_NAME}
          </span>
          <Link href="/privacy" className="hover:text-[#0b1f5e]">
            Privacy
          </Link>
          <Link href="/terms" className="hover:text-[#0b1f5e]">
            Terms
          </Link>
          <Link href="/contact" className="hover:text-[#0b1f5e]">
            Help
          </Link>
        </footer>
      </div>

      {panel && (
        <aside
          aria-label="About AIBOS"
          className="hidden overflow-hidden bg-[#0a1226] bg-[image:radial-gradient(46rem_40rem_at_90%_0%,rgba(27,63,191,0.5),transparent_75%),radial-gradient(44rem_36rem_at_0%_100%,rgba(34,211,238,0.12),transparent_75%)] px-12 text-white lg:sticky lg:top-0 lg:flex lg:h-screen lg:flex-col lg:justify-center xl:px-16"
        >
          <div className="mx-auto w-full max-w-[38rem]">
            <h2 className="animate-fade-up animate-fade-up-1 max-w-md text-balance font-display text-[1.75rem] font-bold leading-[1.2] tracking-tight xl:text-[2rem]">{panel.title}</h2>
            <p className="animate-fade-up animate-fade-up-2 mt-3 max-w-md leading-relaxed text-slate-300">{panel.text}</p>
            {/* AIBOS on a computer, with a phone at its corner. Both are real
                pictures of the example company, whole and never cut off. */}
            <div className="animate-fade-up animate-fade-up-3 relative mt-9 pb-[9%]">
              <Image src={computer} alt="The AIBOS home page: what is overdue, revenue, expenses and profit" sizes="608px" preload className="h-auto w-full rounded-xl border border-white/10 shadow-[0_30px_60px_-30px_rgba(0,0,0,0.7)]" />
              <div className="absolute bottom-0 right-[4%] w-[21%] rounded-[1.1rem] border border-white/20 bg-[#0b1220] p-1 shadow-[0_20px_45px_-12px_rgba(0,0,0,0.8)]">
                <Image src={phone} alt="Who owes you, in AIBOS on a phone" sizes="130px" preload className="h-auto w-full rounded-[0.9rem]" />
              </div>
            </div>
          </div>
        </aside>
      )}
    </div>
  );
}
