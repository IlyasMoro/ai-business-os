"use client";

import { useLayoutEffect, type RefObject } from "react";

/** Puts an open list or calendar under its field, or above it when there is
 * more room there, and keeps it there while the page scrolls. The panels are
 * browser popovers, so no card or table can cut them off. `content` is
 * whatever changes the panel's size. */
export function usePopPlacement(open: boolean, anchor: RefObject<HTMLElement | null>, panel: RefObject<HTMLElement | null>, content: unknown, sameWidth = false) {
  useLayoutEffect(() => {
    if (!open) return;
    const place = () => {
      const a = anchor.current?.getBoundingClientRect();
      const p = panel.current;
      if (!a || !p) return;
      if (sameWidth) p.style.setProperty("width", `${a.width}px`);
      const [w, h] = [p.offsetWidth, p.offsetHeight];
      const below = window.innerHeight - a.bottom;
      const top = below < h + 14 && a.top > below ? a.top - h - 6 : a.bottom + 6;
      p.style.setProperty("top", `${Math.max(8, Math.min(top, window.innerHeight - h - 8))}px`);
      p.style.setProperty("left", `${Math.max(8, Math.min(a.left, window.innerWidth - w - 8))}px`);
    };
    place();
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [open, anchor, panel, content, sameWidth]);
}

/** Changes a field the way typing does, so forms that follow it see it. */
export function typeInto(input: HTMLInputElement, value: string) {
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, value);
  input.dispatchEvent(new Event("input", { bubbles: true }));
  input.dispatchEvent(new Event("change", { bubbles: true }));
}
