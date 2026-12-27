import Image from "next/image";
import Link from "next/link";
import { COMPANY_NAME } from "@/lib/brand";
import { cn } from "@/lib/utils";
import { Logo } from "@/components/brand/logo";
import reports from "../../../public/screenshots/feature-reports.png";

/* The screen every public form sits on (sign in, sign up, password reset,
   invites, contact): the logo, one white card and nothing else. Sign up
   gives a `panel` as well: a blue side with one line and a real picture of
   AIBOS, for people who are still deciding. Always light, whatever theme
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
  /** The line on the blue side, on wide screens. */
  panel?: string;
  /** Small print under the form. */
  below?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className={cn("min-h-screen bg-[#f6f8fc] text-[#0b1f5e] [color-scheme:light]", panel && "lg:grid lg:grid-cols-2")}>
      <div className="relative isolate flex min-h-screen flex-col items-center px-4 py-8 sm:px-6">
        {/* One soft breath of the brand blue, in the corner. */}
        {!panel && <div className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(60rem_36rem_at_100%_0%,rgba(27,63,191,0.09),transparent_70%)]" aria-hidden />}

        <main className={cn("flex w-full flex-1 flex-col justify-center py-6", wide ? "max-w-[600px]" : "max-w-[440px]")}>
          <Link href="/" aria-label="AIBOS home" className="mx-auto mb-8 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1b3fbf]/40">
            <Logo onLight className="h-11" />
          </Link>

          <div className="rounded-2xl border border-slate-200/80 bg-white px-6 py-8 shadow-[0_1px_2px_rgba(11,31,94,0.04),0_16px_40px_-24px_rgba(11,31,94,0.18)] sm:px-10 sm:py-10">
            <h1 className="font-display text-2xl font-bold tracking-tight">{title}</h1>
            {sub && <p className="mt-2 text-[0.95rem] leading-relaxed text-slate-600">{sub}</p>}
            <div className="mt-7">{children}</div>
          </div>

          {topLink && (
            <p className="mt-6 text-center text-sm text-slate-600">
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
        <aside aria-label="About AIBOS" className="hidden bg-[#0b1f5e] px-12 text-white lg:sticky lg:top-0 lg:flex lg:h-screen lg:flex-col lg:justify-center xl:px-16">
          <div className="mx-auto w-full max-w-2xl">
            <h2 className="max-w-md font-display text-[2.1rem] font-bold leading-[1.15] tracking-tight">{panel}</h2>
            <Image
              src={reports}
              alt="The Reports page in AIBOS: income, expenses and profit"
              sizes="(min-width: 1536px) 672px, 50vw"
              preload
              className="mt-10 aspect-[1888/1160] w-full rounded-2xl border border-white/15 object-cover object-top shadow-[0_30px_60px_-30px_rgba(0,0,0,0.6)]"
            />
          </div>
        </aside>
      )}
    </div>
  );
}
