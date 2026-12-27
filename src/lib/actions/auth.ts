"use server";

import { randomBytes, createHash } from "crypto";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { logEvent } from "@/lib/audit";
import { hashPassword, needsRehash, pretendToVerify, verifyPassword } from "@/lib/password";
import { passwordProblem } from "@/lib/password-rules";
import { appOrigin } from "@/lib/app-origin";
import { createSession, deleteSession, endSecondStep, readSecondStep, sessionCutoffNow } from "@/lib/session";
import { checkSecondStepCode, finishSignIn } from "@/lib/two-factor";
import { checkRateLimit, getClientIp, isLimited } from "@/lib/rate-limit";
import { sendEmail } from "@/lib/email";
import {
  LoginSchema,
  RegisterSchema,
  ForgotPasswordSchema,
  ResetPasswordSchema,
  type LoginFormState,
  type RegisterFormState,
  type ForgotPasswordFormState,
  type ResetPasswordFormState,
  type SecondStepFormState,
} from "@/lib/validation/auth";

const MAX_LOGIN_ATTEMPTS = 5;
/** Wrong sign ins from one address, over all accounts. An office shares one. */
const WRONG_LOGINS = { max: 30, windowMs: 15 * 60 * 1000 };
const LOCKOUT_DURATION_MS = 15 * 60 * 1000;
const RESET_TOKEN_TTL_MS = 60 * 60 * 1000;

function hashToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

export async function register(
  _state: RegisterFormState,
  formData: FormData
): Promise<RegisterFormState> {
  const validated = RegisterSchema.safeParse({
    companyName: formData.get("companyName"),
    name: formData.get("name"),
    email: formData.get("email"),
    password: formData.get("password"),
  });

  if (!validated.success) {
    return { errors: validated.error.flatten().fieldErrors };
  }

  const { companyName, name, email, password } = validated.data;
  const problem = passwordProblem(password, [name, email, companyName]);
  if (problem) return { errors: { password: [problem] } };

  // Only complete tries count, not ones sent back for a better password.
  const ip = await getClientIp();
  const allowed = await checkRateLimit(`register:${ip}`, { max: 5, windowMs: 60 * 60 * 1000 });
  if (!allowed) {
    return { message: "Too many signup attempts. Please try again later." };
  }

  const existing = await db.user.findUnique({ where: { email } });
  if (existing) {
    return { message: "An account with this email already exists." };
  }

  const passwordHash = await hashPassword(password);

  const TRIAL_LENGTH_MS = 14 * 24 * 60 * 60 * 1000;

  const user = await db.$transaction(async (tx) => {
    const company = await tx.company.create({
      data: {
        name: companyName,
        // Every company starts with its Main branch; more can be added later.
        branches: { create: { name: "Main branch", code: "MAIN", isMain: true } },
      },
    });
    await tx.subscription.create({
      data: {
        companyId: company.id,
        status: "TRIALING",
        trialEndsAt: new Date(Date.now() + TRIAL_LENGTH_MS),
      },
    });
    return tx.user.create({
      data: {
        name,
        email,
        passwordHash,
        role: "OWNER",
        companyId: company.id,
      },
    });
  });

  await createSession({
    userId: user.id,
    companyId: user.companyId,
    role: user.role,
    name: user.name,
    email: user.email,
  });

  redirect("/dashboard/start");
}

export async function login(
  _state: LoginFormState,
  formData: FormData
): Promise<LoginFormState> {
  const validated = LoginSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
  });

  if (!validated.success) {
    return { errors: validated.error.flatten().fieldErrors };
  }

  const { email, password } = validated.data;

  // One address trying many accounts: each account locks by itself after five
  // wrong passwords, this stops someone trying a few on every one of them.
  const wrongKey = `login:${await getClientIp()}`;
  if (await isLimited(wrongKey, WRONG_LOGINS)) {
    return { message: "Too many attempts. Please try again later." };
  }

  const user = await db.user.findUnique({ where: { email }, include: { company: { select: { name: true } } } });
  if (!user) {
    await checkRateLimit(wrongKey, WRONG_LOGINS);
    // Takes as long as a real check, so the wait doesn't tell which emails exist.
    await pretendToVerify(password);
    return { message: "Invalid email or password." };
  }

  if (user.lockedUntil && user.lockedUntil > new Date()) {
    return { message: "Too many failed attempts. Please try again in 15 minutes." };
  }

  const passwordMatches = await verifyPassword(password, user.passwordHash);
  if (!passwordMatches) {
    await checkRateLimit(wrongKey, WRONG_LOGINS);
    const failedLoginAttempts = user.failedLoginAttempts + 1;
    const lockedUntil =
      failedLoginAttempts >= MAX_LOGIN_ATTEMPTS ? new Date(Date.now() + LOCKOUT_DURATION_MS) : null;

    await db.user.update({
      where: { id: user.id },
      data: { failedLoginAttempts, lockedUntil },
    });
    await logEvent(lockedUntil ? "LOGIN_LOCKED" : "LOGIN_FAILED", user, lockedUntil ? "Account locked for 15 minutes" : "Wrong password");

    return {
      message: lockedUntil
        ? "Too many failed attempts. Please try again in 15 minutes."
        : "Invalid email or password.",
    };
  }

  await db.user.update({
    where: { id: user.id },
    data: { failedLoginAttempts: 0, lockedUntil: null, ...(needsRehash(user.passwordHash) && { passwordHash: await hashPassword(password) }) },
  });

  // In, or on to /login/verify when two step sign in is on.
  await finishSignIn(user, { remember: formData.get("remember") === "on", via: "password", weakPassword: passwordProblem(password, [user.name, user.email, user.company.name]) !== null });
}

/**
 * The second step: the code from the authenticator app, or a recovery code.
 * Five wrong codes in 10 minutes end the attempt; the person starts over
 * with their password.
 */
export async function verifySecondStep(_state: SecondStepFormState, formData: FormData): Promise<SecondStepFormState> {
  const ticket = await readSecondStep();
  if (!ticket) redirect("/login?expired=1");

  const code = String(formData.get("code") ?? "").trim();
  if (!code) return { message: "Type the 6 digit code from your app." };

  const limitKey = `second-step:${ticket.userId}`;
  if (!(await checkRateLimit(limitKey, { max: 5, windowMs: 10 * 60 * 1000 }))) {
    await endSecondStep();
    redirect("/login?expired=1");
  }

  const result = await checkSecondStepCode(ticket.userId, code);
  if (!result.ok) {
    const target = await db.user.findUnique({ where: { id: ticket.userId }, select: { id: true, companyId: true, name: true } });
    if (target) await logEvent("LOGIN_FAILED", target, "Right password, wrong code");
    return { message: "That code didn't work. Check it and try again." };
  }
  // Only wrong codes should count towards the limit: signing in on a few
  // devices in a row must not end the next attempt early.
  await db.rateLimitHit.deleteMany({ where: { key: limitKey } });

  const user = await db.user.findUnique({ where: { id: ticket.userId } });
  if (!user) redirect("/login?expired=1");

  await endSecondStep();
  await createSession({
    userId: user.id,
    companyId: user.companyId,
    role: user.role,
    name: user.name,
    email: user.email,
    remember: ticket.remember,
  });
  await logEvent("LOGIN", user, result.usedRecoveryCode ? "Password and recovery code" : "Password and code");
  redirect(result.usedRecoveryCode ? `/dashboard/account?saved=recovery-used&left=${result.recoveryCodesLeft}` : "/dashboard");
}

export async function logout() {
  await deleteSession();
  redirect("/login");
}

export async function requestPasswordReset(
  _state: ForgotPasswordFormState,
  formData: FormData
): Promise<ForgotPasswordFormState> {
  const validated = ForgotPasswordSchema.safeParse({
    email: formData.get("email"),
  });

  if (!validated.success) {
    return { errors: validated.error.flatten().fieldErrors };
  }

  const genericMessage = "If an account exists for that email, we've sent a password reset link.";

  const ip = await getClientIp();
  const allowed = await checkRateLimit(`password-reset:${ip}`, { max: 5, windowMs: 15 * 60 * 1000 });
  if (!allowed) {
    // Don't reveal that rate limiting kicked in — same generic response either way.
    return { message: genericMessage };
  }

  const user = await db.user.findUnique({
    where: { email: validated.data.email },
    select: { id: true, name: true, email: true },
  });

  if (user) {
    const rawToken = randomBytes(32).toString("hex");
    await db.passwordResetToken.create({
      data: {
        tokenHash: hashToken(rawToken),
        userId: user.id,
        expiresAt: new Date(Date.now() + RESET_TOKEN_TTL_MS),
      },
    });

    const resetUrl = `${await appOrigin()}/reset-password/${rawToken}`;

    try {
      await sendEmail({
        to: user.email,
        subject: "Reset your password",
        html: `<p>Hi ${user.name},</p><p>Click the link below to reset your password. This link expires in 1 hour.</p><p><a href="${resetUrl}">${resetUrl}</a></p><p>If you didn't request this, you can safely ignore this email.</p>`,
      });
    } catch {
      // Swallow send failures — surfacing them would confirm the account
      // exists, and the user can't act on a delivery failure anyway.
    }
  }

  return { message: genericMessage };
}

export async function resetPassword(
  token: string,
  _state: ResetPasswordFormState,
  formData: FormData
): Promise<ResetPasswordFormState> {
  const validated = ResetPasswordSchema.safeParse({
    password: formData.get("password"),
  });

  if (!validated.success) {
    return { errors: validated.error.flatten().fieldErrors };
  }

  const resetToken = await db.passwordResetToken.findUnique({
    where: { tokenHash: hashToken(token) },
    select: { id: true, userId: true, expiresAt: true, usedAt: true, user: { select: { name: true, email: true, company: { select: { name: true } } } } },
  });

  if (!resetToken || resetToken.usedAt || resetToken.expiresAt < new Date()) {
    return { message: "This reset link is invalid or has expired. Please request a new one." };
  }

  const { user: person } = resetToken;
  const problem = passwordProblem(validated.data.password, [person.name, person.email, person.company.name]);
  if (problem) return { errors: { password: [problem] } };

  const passwordHash = await hashPassword(validated.data.password);

  await db.$transaction([
    db.user.update({
      where: { id: resetToken.userId },
      // A reset signs out every device that still holds an old sign-in.
      data: { passwordHash, failedLoginAttempts: 0, lockedUntil: null, sessionsValidAfter: sessionCutoffNow() },
    }),
    db.passwordResetToken.updateMany({
      where: { userId: resetToken.userId, usedAt: null },
      data: { usedAt: new Date() },
    }),
  ]);

  redirect("/login?reset=success");
}
