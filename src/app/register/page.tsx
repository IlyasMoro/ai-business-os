import { RegisterForm } from "@/components/auth/register-form";
import { AuthShell } from "@/components/auth/auth-shell";

export const metadata = {
  title: "Create your account",
};

export default function RegisterPage() {
  return (
    <AuthShell
      title="Create your workspace"
      sub="14 days free with every module. No credit card needed."
      topLink={{ lead: "Already have an account?", label: "Sign in", href: "/login" }}
      panel="Everything your business runs on, ready in a minute."
    >
      <RegisterForm />
    </AuthShell>
  );
}
