import { MobileNav } from "@/components/layout/mobile-nav";
import { NotificationBell } from "@/components/layout/notification-bell";
import { BranchSwitcher } from "@/components/layout/branch-switcher";
import { CopilotButton } from "@/components/assistant/copilot-panel";
import { CommandPalette, SearchButton } from "@/components/layout/command-palette";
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
  planName,
  logoUrl,
  branch,
  copilot = false,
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
  subscription: { status: string; trialEndsAt: Date | null; currentPeriodEnd: Date | null; cancelAtPeriodEnd: boolean } | null;
  planName: string;
  logoUrl: string | null;
  branch: { options: { id: string; name: string; code: string }[]; currentId: string | null; locked: boolean };
  /** This member can use the Copilot. */
  copilot?: boolean;
}) {
  return (
    <header className="relative z-30 flex h-16 items-center justify-between gap-2 border-b border-white/[0.09] px-3 sm:px-6 light:border-white/80 glass-panel">
      {/* The company card lives at the top of the menu (sidebar, or the phone
          menu), so the bar keeps only the branch, Search, the Copilot and the bell. */}
      <div className="flex min-w-0 items-center gap-2 sm:gap-3">
        <MobileNav
          role={role}
          userName={userName}
          email={email}
          companyName={companyName}
          isPlatformAdmin={isPlatformAdmin}
          hiddenHrefs={hiddenHrefs}
          lockedHrefs={lockedHrefs}
          badges={badges}
          company={{ subscription, planName, logoUrl }}
        />
        <BranchSwitcher branches={branch.options} currentId={branch.currentId} locked={branch.locked} />
      </div>
      <div className="flex shrink-0 items-center gap-2 sm:gap-3">
        <SearchButton />
        {copilot && <CopilotButton waiting={badges?.["/dashboard/assistant"]?.count} />}
        <NotificationBell notifications={notifications} />
      </div>
      <CommandPalette role={role} isPlatformAdmin={isPlatformAdmin} hiddenHrefs={hiddenHrefs} lockedHrefs={lockedHrefs} />
    </header>
  );
}
