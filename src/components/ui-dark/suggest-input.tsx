"use client";

import { useId, useRef, useState, type ComponentPropsWithRef } from "react";
import { cn } from "@/lib/utils";
import { Input } from "./input";
import { usePopPlacement } from "./pop";

/** A text box that suggests what was used before, and still takes anything
 * new. The browser's own version of this can't take the system's colours. */
export function SuggestInput({
  options,
  value,
  onValue,
  ...props
}: Omit<ComponentPropsWithRef<"input">, "value" | "onChange" | "list" | "type"> & { options: string[]; value: string; onValue: (value: string) => void }) {
  const id = useId();
  const wrap = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  // Opened without typing, the whole list shows, whatever is filled in.
  const [typed, setTyped] = useState(false);

  const needle = value.trim().toLowerCase();
  const shown = typed && needle ? options.filter((o) => o.toLowerCase().includes(needle) && o.toLowerCase() !== needle) : options;
  usePopPlacement(open, wrap, list, shown.length, true);

  function show(on: boolean) {
    const el = list.current;
    if (!el || on === el.matches(":popover-open")) return;
    if (on) el.showPopover();
    else el.hidePopover();
    setOpen(on);
    setActive(-1);
  }
  function pick(option: string) {
    onValue(option);
    show(false);
  }
  function move(to: number) {
    const next = (to + shown.length) % shown.length;
    setActive(next);
    list.current?.children[next]?.scrollIntoView({ block: "nearest" });
  }

  return (
    <div ref={wrap} className="min-w-0 flex-1">
      <Input
        {...props}
        value={value}
        role="combobox"
        aria-expanded={open && shown.length > 0}
        aria-controls={id}
        aria-autocomplete="list"
        aria-activedescendant={active >= 0 ? `${id}-${active}` : undefined}
        onChange={(e) => {
          onValue(e.target.value);
          setTyped(true);
          show(true);
          setActive(-1);
        }}
        onClick={() => {
          setTyped(false);
          show(true);
        }}
        onBlur={() => show(false)}
        onKeyDown={(e) => {
          if (e.key === "Escape" || e.key === "Tab") return show(false);
          if (shown.length === 0) return;
          if (e.key === "ArrowDown" || e.key === "ArrowUp") {
            e.preventDefault();
            if (!open) setTyped(false);
            show(true);
            move(e.key === "ArrowDown" ? active + 1 : active < 0 ? -1 : active - 1);
          } else if (e.key === "Enter" && open && active >= 0) {
            e.preventDefault();
            pick(shown[active]);
          }
        }}
      />
      <ul ref={list} id={id} popover="manual" role="listbox" aria-label="Suggestions" className={cn("pop-panel max-h-72 overflow-y-auto p-[5px]", shown.length === 0 && "invisible")}>
        {shown.map((o, i) => (
          <li
            key={o}
            id={`${id}-${i}`}
            role="option"
            aria-selected={o === value}
            data-active={i === active || undefined}
            data-on={o === value || undefined}
            // Before the box loses focus, or the list would close first.
            onMouseDown={(e) => {
              e.preventDefault();
              pick(o);
            }}
            className="pop-item"
          >
            {o}
          </li>
        ))}
      </ul>
    </div>
  );
}
