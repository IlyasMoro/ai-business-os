import Link from "next/link";
import { FlowLogo } from "@/components/brand/flow-logo";
import { MobileNav } from "@/components/layout/mobile-nav";
import { NotificationBell } from "@/components/layout/notification-bell";
import { BranchSwitcher } from "@/components/layout/branch-switcher";
import { TopClock } from "@/components/layout/top-clock";
import { CopilotButton } from "@/components/assistant/copilot-panel";
import { CommandPalette, SearchButton } from "@/components/layout/command-palette";
import { UserMenu } from "@/components/layout/user-menu";
import { statusLine, type Subscription } from "@/components/layout/company-status";
import type { NavBadges, Role } from "@/components/layout/nav-config";
import type { Notification } from "@/lib/notifications";

export function Topbar({
  companyName,
  userName,
  email,
  role,
  isPlatformAdmin = false,
  hiddenHrefs,
  lockedHrefs,
  badges,
  notifications,
  subscription,
  branch,
  copilot = false,
  now,
  agenda,
}: {
  companyName: string;
  userName: string;
  email: string;
  role: Role;
  isPlatformAdmin?: boolean;
  hiddenHrefs?: string[];
  lockedHrefs?: string[];
  badges?: NavBadges;
  notifications: Notification[];
  subscription: Subscription;
  branch: { options: { id: string; name: string; code: string }[]; currentId: string | null; locked: boolean };
  /** This member can use the assistant. */
  copilot?: boolean;
  /** The minute this page was made, for the clock. */
  now: number;
  /** This member can open the calendar. */
  agenda: boolean;
}) {
  return (
    <header className="relative z-30 flex h-16 items-center justify-between gap-2 border-b md:grid md:grid-cols-[minmax(max-content,1fr)_minmax(0,20rem)_minmax(max-content,1fr)] md:gap-4 border-white/[0.09] px-3 sm:px-6 light:border-white/80 glass-panel">
      {/* Where you are, then Search, then the assistant, the bell and Menu:
          the left side of the app is only for the daily work. */}
      <div className="flex min-w-0 items-center gap-2 sm:gap-3">
        {/* On a phone the modules open from More, along the bottom. */}
        <Link href="/dashboard" aria-label="AIBOS dashboard" className="shrink-0 rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 sm:hidden">
          <FlowLogo mark className="h-9" />
        </Link>
        <MobileNav
          role={role}
          isPlatformAdmin={isPlatformAdmin}
          hiddenHrefs={hiddenHrefs}
          lockedHrefs={lockedHrefs}
          badges={badges}
        />
        <TopClock now={now} agenda={agenda} who={email} />
        <BranchSwitcher branches={branch.options} currentId={branch.currentId} locked={branch.locked} />
      </div>
      {/* Search is the quiet box in the middle; the assistant's star is
          the one spot of colour. On a phone Search is an icon beside the bell. */}
      <div className="ml-auto md:ml-0 md:w-full">
        <SearchButton />
      </div>
      <div className="flex shrink-0 items-center justify-end gap-1 sm:gap-2">
        {copilot && <CopilotButton waiting={badges?.["/dashboard/assistant"]?.count} />}
        <NotificationBell notifications={notifications} />
        <UserMenu userName={userName} email={email} role={role} companyName={companyName} status={statusLine(subscription)} />
      </div>
      <CommandPalette role={role} isPlatformAdmin={isPlatformAdmin} hiddenHrefs={hiddenHrefs} lockedHrefs={lockedHrefs} />
    </header>
  );
}
