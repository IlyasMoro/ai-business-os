import { AuthShell } from "@/components/auth/auth-shell";
import { ForgotPasswordForm } from "@/components/auth/forgot-password-form";

export const metadata = {
  title: "Reset your password",
};

export default function ForgotPasswordPage() {
  return (
    <AuthShell
      title="Forgot your password?"
      sub="Enter your email and we will send you a link to choose a new one. It works for one hour."
    >
      <ForgotPasswordForm />
    </AuthShell>
  );
}
