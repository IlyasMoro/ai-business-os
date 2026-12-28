import { RegisterForm } from "@/components/auth/register-form";
import { AuthShell } from "@/components/auth/auth-shell";

export const metadata = {
  title: "Create your account",
};

export default function RegisterPage() {
  return (
    <AuthShell
      title="Create your workspace"
      sub="14 days free. No credit card needed."
      topLink={{ lead: "Already have an account?", label: "Sign in", href: "/login" }}
      panel={{ title: "Run your business from your desk or your phone", text: "See who owes you, what is in stock and what you earn, wherever you are." }}
    >
      <RegisterForm />
    </AuthShell>
  );
}
