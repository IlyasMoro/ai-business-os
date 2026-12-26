import { cn } from "@/lib/utils";
import { DateField } from "./date-field";
import type { ComponentPropsWithRef, LabelHTMLAttributes } from "react";

const fieldBase =
  "block w-full rounded-md border border-white/[0.09] bg-white/[0.04] backdrop-blur-md px-3 py-2 text-sm text-white caret-white outline-none transition-colors duration-150 placeholder:text-slate-500 hover:border-slate-700 focus:border-cyan-400/60 focus:shadow-[0_0_0_3px_rgb(59_130_246/0.18)] " +
  "light:border-slate-300 light:bg-white/70 light:text-slate-900 light:caret-slate-900 light:placeholder:text-slate-400 light:hover:border-slate-400";

/** Field look for inputs that need extra classes, such as a search box with a
 * leading icon (pass "pl-9"). */
export function fieldStyles(className?: string) {
  return cn(fieldBase, className);
}

/** Dates open the system's calendar. The browser's own list of earlier
 * answers stays away (it has its own colours, and shows one customer's
 * details on the next one's form); fields that want it say so. */
export function Input({ className, type, autoComplete = type === "password" ? undefined : "off", ...props }: ComponentPropsWithRef<"input">) {
  if (type === "date" || type === "datetime-local") {
    return <DateField type={type as "date" | "datetime-local"} autoComplete={autoComplete} inputClassName={cn(fieldBase, className)} {...props} />;
  }
  return <input type={type} autoComplete={autoComplete} className={cn(fieldBase, className)} {...props} />;
}

export function Textarea({ className, ...props }: ComponentPropsWithRef<"textarea">) {
  return <textarea className={cn(fieldBase, className)} {...props} />;
}

export function Select({ className, ...props }: ComponentPropsWithRef<"select">) {
  return <select className={cn(fieldBase, className)} {...props} />;
}

export function Label({
  className,
  ...props
}: LabelHTMLAttributes<HTMLLabelElement>) {
  return (
    <label
      className={cn("mb-1 block text-sm font-medium text-slate-300 light:text-slate-600", className)}
      {...props}
    />
  );
}

export function FieldError({ messages }: { messages?: string[] }) {
  if (!messages?.length) return null;
  return <p className="mt-1 text-sm text-red-400 light:text-red-600">{messages[0]}</p>;
}
