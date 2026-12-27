import { ForgetPages } from "@/components/offline/app-ready";
import { ShieldCheck } from "@/components/ui/icons";
import { LoginForm } from "@/components/auth/login-form";
import { AuthShell } from "@/components/auth/auth-shell";
import { enabledProviders, providerLabel } from "@/lib/oauth-login";

export const metadata = {
  title: "Sign in",
};

export default function LoginPage() {
  // Google / Microsoft buttons show only once their keys are set.
  const providers = enabledProviders().map((id) => ({ id, label: providerLabel(id) }));

  return (
    <AuthShell
      title="Sign in"
      topLink={{ lead: "New to AIBOS?", label: "Start free trial", href: "/register" }}
      below={
        <span className="flex items-center gap-1.5">
          <ShieldCheck className="h-3.5 w-3.5 shrink-0" aria-hidden />
          Encrypted sign in
        </span>
      }
    >
      <ForgetPages />
      <LoginForm providers={providers} />
    </AuthShell>
  );
}
