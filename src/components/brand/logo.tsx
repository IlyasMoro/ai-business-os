import { FlowLogo } from "@/components/brand/flow-logo";

/**
 * The logo as it stands in headers, the phone menu and the sign in pages.
 * `alwaysDark` is for surfaces that stay dark in the light theme too, and
 * `onLight` for ones that are always white.
 */
export function Logo({ alwaysDark = false, onLight = false, className = "h-[38px]" }: { alwaysDark?: boolean; onLight?: boolean; className?: string }) {
  return (
    <>
      <FlowLogo tone={alwaysDark ? "on-dark" : onLight ? "on-light" : "auto"} className={className} />
      <span className="sr-only">AIBOS</span>
    </>
  );
}
