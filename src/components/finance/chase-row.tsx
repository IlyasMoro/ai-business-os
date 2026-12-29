"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check, ChevronDown, MessageCircle } from "@/components/ui/icons";
import { Badge, type Tone } from "@/components/ui-dark/badge";
import { Button } from "@/components/ui-dark/button";
import { Textarea } from "@/components/ui-dark/input";
import { SubmitButton } from "@/components/ui-dark/submit-button";
import { chaseByEmail, chasedOnWhatsApp } from "@/lib/actions/chase";
import type { ChaseTone } from "@/lib/chase";
import { whatsappLink } from "@/lib/whatsapp";
import { cn } from "@/lib/utils";

const TONE: Record<ChaseTone, Tone> = { friendly: "blue", firm: "yellow", last: "red" };

/** One customer to ask for payment: the message is ready, and can be changed. */
export function ChaseRow({ id, name, owed, facts, tone, toneLabel, asked, rested, message, number, email }: {
  id: string;
  name: string;
  owed: string;
  facts: string;
  tone: ChaseTone;
  toneLabel: string;
  asked: string | null;
  rested: boolean;
  message: string;
  /** International digits, or null without a usable number. */
  number: string | null;
  email: string | null;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState(message);
  const [copied, setCopied] = useState(false);

  async function send() {
    if (!number) return;
    // Opened inside the click, so the browser doesn't block it.
    const win = window.open(whatsappLink(number, text), "_blank");
    if (win) win.opener = null;
    await chasedOnWhatsApp({ customerId: id, number, message: text });
    if (!win) window.location.href = whatsappLink(number, text);
    router.refresh();
  }

  return (
    <li className="border-b border-white/[0.06] px-5 py-4 last:border-0 light:border-slate-200">
      <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
        <div className="min-w-0 flex-1 basis-52">
          <Link href={`/dashboard/crm/${id}`} className="block truncate font-semibold text-slate-50 hover:underline light:text-slate-900">
            {name}
          </Link>
          <p className="mt-0.5 text-sm text-slate-400 light:text-slate-600">{facts}</p>
        </div>
        <p className="text-lg font-semibold tabular-nums text-slate-50 light:text-slate-900">{owed}</p>
        <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
          {rested ? (
            <Badge tone={TONE[tone]} className="max-sm:hidden">{toneLabel}</Badge>
          ) : (
            <Badge tone="green">
              <Check className="mr-1 inline h-3 w-3" />
              Asked {asked}
            </Badge>
          )}
          <Button type="button" variant="ghost" size="sm" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
            Message
            <ChevronDown className={cn("h-4 w-4 transition-transform", open && "rotate-180")} />
          </Button>
          <Button type="button" size="sm" variant={rested ? "primary" : "secondary"} disabled={!number} title={number ? undefined : "Add a mobile number to the customer first"} onClick={send} className="max-sm:ml-auto">
            <MessageCircle className="h-4 w-4" />
            WhatsApp
          </Button>
          {email && (
            <form action={chaseByEmail.bind(null, id)}>
              <SubmitButton variant="secondary" pendingText="Sending..." className="h-8 px-3 text-sm">
                Email
              </SubmitButton>
            </form>
          )}
        </div>
      </div>
      {open && (
        <div className="mt-3">
          <Textarea aria-label={`Message to ${name}`} rows={4} value={text} onChange={(e) => setText(e.target.value)} />
          <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs text-slate-500">You can change the words before you open WhatsApp.{email && " The email sends the standard words, with the statement attached."}</p>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => {
                void navigator.clipboard?.writeText(text).then(() => setCopied(true));
              }}
            >
              {copied ? "Copied" : "Copy"}
            </Button>
          </div>
        </div>
      )}
    </li>
  );
}
