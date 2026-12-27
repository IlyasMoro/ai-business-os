import { redirect } from "next/navigation";
import { readSecondStep } from "@/lib/session";
import { AuthShell } from "@/components/auth/auth-shell";
import { SecondStepForm } from "@/components/auth/second-step-form";

export const metadata = {
  title: "Two step sign in",
};

/* Second step of signing in, for people with two step sign in turned on:
   reached only with the short lived ticket a correct password leaves. */
export default async function VerifyPage() {
  if (!(await readSecondStep())) redirect("/login?expired=1");

  return (
    <AuthShell
      title="Check your app"
      sub="Your password was right. Enter the code from your authenticator app to finish signing in."
    >
      <SecondStepForm />
    </AuthShell>
  );
}
