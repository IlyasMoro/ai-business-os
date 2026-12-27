"use client";

import { startTransition, useActionState, useState } from "react";
import type { TaxFormState } from "@/lib/actions/sars";
import { Button } from "@/components/ui-dark/button";
import { Input, Label, Select } from "@/components/ui-dark/input";

type Action = (state: TaxFormState, f: FormData) => Promise<TaxFormState>;
type Text = string | null | undefined;

function Field({ name, label, hint, value, ...rest }: { name: string; label: string; hint?: string; value?: Text } & Omit<React.ComponentProps<typeof Input>, "name" | "value">) {
  return (
    <div>
      <Label htmlFor={name}>{label}</Label>
      <Input id={name} name={name} defaultValue={value ?? ""} aria-describedby={hint ? `${name}-hint` : undefined} {...rest} />
      {hint && (
        <p id={`${name}-hint`} className="mt-1 text-xs text-slate-500">
          {hint}
        </p>
      )}
    </div>
  );
}

function Address({ v }: { v: { street?: Text; suburb?: Text; city?: Text; postalCode?: Text } }) {
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
      <Field name="street" label="Street and number" value={v.street} maxLength={26} />
      <Field name="suburb" label="Suburb" value={v.suburb} maxLength={33} />
      <Field name="city" label="City" value={v.city} maxLength={21} />
      <Field name="postalCode" label="Postal code" value={v.postalCode} inputMode="numeric" maxLength={4} />
    </div>
  );
}

const Heading = ({ children }: { children: React.ReactNode }) => <h2 className="border-t border-white/[0.06] pt-5 text-sm font-semibold text-slate-50 first:border-0 first:pt-0 light:border-slate-200 light:text-slate-900">{children}</h2>;

/** Sent by hand, so a message about one number doesn't empty the others. */
function useKeptForm(action: Action) {
  const [state, formAction, pending] = useActionState(action, undefined);
  const onSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    startTransition(() => formAction(data));
  };
  return { state, pending, onSubmit };
}

const End = ({ state, pending }: { state: TaxFormState; pending: boolean }) => (
  <>
    {state?.message && (
      <p role="alert" className="text-sm text-red-400 light:text-red-700">
        {state.message}
      </p>
    )}
    <Button type="submit" disabled={pending}>
      {pending ? "Saving..." : "Save"}
    </Button>
  </>
);

export type EmployerValues = { payeNumber: Text; sdlNumber: Text; uifNumber: Text; paysSdl: boolean; sicCode: Text; contactFirst: Text; contactLast: Text; phone: Text; email: Text; street: Text; suburb: Text; city: Text; postalCode: Text };

export function EmployerTaxForm({ action, v }: { action: Action; v: EmployerValues | null }) {
  const { state, pending, onSubmit } = useKeptForm(action);
  const [sdl, setSdl] = useState(v?.paysSdl ?? false);
  return (
    <form onSubmit={onSubmit} className="space-y-5 p-5">
      <Heading>Numbers from SARS</Heading>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Field name="payeNumber" label="PAYE number" hint="Starts with 7" value={v?.payeNumber} maxLength={14} />
        <Field name="uifNumber" label="UIF number at SARS" hint="Starts with U" value={v?.uifNumber} maxLength={14} />
        <Field name="sdlNumber" label="SDL number" hint={sdl ? "Starts with L" : "Only if you pay SDL"} value={v?.sdlNumber} maxLength={14} />
      </div>
      <label className="flex items-start gap-2 text-sm text-slate-300 light:text-slate-700">
        <input type="checkbox" name="paysSdl" checked={sdl} onChange={(e) => setSdl(e.target.checked)} className="mt-0.5 h-4 w-4 accent-cyan-400" />
        We pay the Skills Development Levy (needed when all pay together is over R500 000 in a year)
      </label>
      <Field name="sicCode" label="Industry code (SIC7)" hint="5 digits, on your SARS registration" value={v?.sicCode} inputMode="numeric" maxLength={5} />
      <Heading>Who SARS can call</Heading>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Field name="contactFirst" label="First name" value={v?.contactFirst} maxLength={50} />
        <Field name="contactLast" label="Surname" value={v?.contactLast} maxLength={50} />
        <Field name="phone" label="Phone" type="tel" value={v?.phone} maxLength={20} />
        <Field name="email" label="Email" type="email" value={v?.email} maxLength={70} />
      </div>
      <Heading>Business address</Heading>
      <Address v={v ?? {}} />
      <End state={state} pending={pending} />
    </form>
  );
}

export type EmployeeValues = { firstNames: Text; surname: Text; idEnd: Text; passportEnd: Text; passportCountry: Text; birthDate: string; taxNumber: Text; phone: Text; street: Text; suburb: Text; city: Text; postalCode: Text; bankType: number; accountEnd: Text; bankBranch: Text };

/** A number that is stored but only its end is shown. */
function Secret({ name, label, end }: { name: string; label: string; end: Text }) {
  return (
    <div>
      <Label htmlFor={name}>{label}</Label>
      <Input id={name} name={name} maxLength={24} placeholder={end ? `Saved, ends in ${end}` : ""} />
      {end && (
        <label className="mt-1.5 flex items-center gap-2 text-xs text-slate-500">
          <input type="checkbox" name={`remove_${name}`} className="h-3.5 w-3.5 accent-cyan-400" />
          Remove the saved number
        </label>
      )}
    </div>
  );
}

export function EmployeeTaxForm({ action, v, next }: { action: Action; v: EmployeeValues; next?: string }) {
  const { state, pending, onSubmit } = useKeptForm(action);
  const [bank, setBank] = useState(String(v.bankType));
  return (
    <form onSubmit={onSubmit} className="space-y-5 p-5">
      {next && <input type="hidden" name="next" value={next} />}
      <Heading>The person</Heading>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Field name="firstNames" label="First names, as on the id" value={v.firstNames} maxLength={90} />
        <Field name="surname" label="Surname" value={v.surname} maxLength={120} />
        <Secret name="idNumber" label="South African id number" end={v.idEnd} />
        <Field name="birthDate" label="Date of birth" type="date" value={v.birthDate} hint="Read from the id number when left empty" />
        <Secret name="passportNumber" label="Passport number (without SA id)" end={v.passportEnd} />
        <Field name="passportCountry" label="Passport country" value={v.passportCountry} hint="3 letters, for example ZWE or CPV" maxLength={3} />
        <Field name="taxNumber" label="Income tax number" value={v.taxNumber} inputMode="numeric" maxLength={14} />
        <Field name="phone" label="Phone" type="tel" value={v.phone} maxLength={20} />
      </div>
      <Heading>Home address</Heading>
      <Address v={v} />
      <Heading>Bank account the pay goes to</Heading>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div>
          <Label htmlFor="bankType">Kind</Label>
          <Select id="bankType" name="bankType" value={bank} onChange={(e) => setBank(e.target.value)}>
            <option value="0">Not paid into a bank</option>
            <option value="1">Current or cheque</option>
            <option value="2">Savings</option>
            <option value="3">Transmission</option>
          </Select>
        </div>
        {bank !== "0" && (
          <>
            <Secret name="bankAccount" label="Account number" end={v.accountEnd} />
            <Field name="bankBranch" label="Branch code" value={v.bankBranch} inputMode="numeric" maxLength={8} />
          </>
        )}
      </div>
      <End state={state} pending={pending} />
    </form>
  );
}
