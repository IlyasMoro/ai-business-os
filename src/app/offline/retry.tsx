"use client";

import { useEffect } from "react";
import { Button, buttonStyles } from "@/components/ui-dark/button";

export function Retry() {
  useEffect(() => {
    // Back online: open what was asked for by itself.
    const again = () => location.pathname !== "/offline" && location.reload();
    window.addEventListener("online", again);
    return () => window.removeEventListener("online", again);
  }, []);
  return (
    <div className="mt-6 flex flex-wrap justify-center gap-2">
      <Button type="button" onClick={() => location.reload()}>
        Try again
      </Button>
      {/* Plain links: without internet only a full page load reaches what is kept. */}
      {[
        ["/dashboard/inventory/scan", "Scan products"],
        ["/dashboard/sales/scan", "Scan an order"],
      ].map(([href, label]) => (
        <a key={href} href={href} className={buttonStyles("secondary")}>
          {label}
        </a>
      ))}
    </div>
  );
}
