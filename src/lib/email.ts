// Logged-only email sender. The prototype + small-cohort phase uses the
// `dev_email_outbox` table as the only delivery surface — the admin
// operator reads from `/admin/email-outbox` (or the table directly) and
// hand-relays verification + password-reset links to the cohort.
//
// PRE-LAUNCH (public sign-ups): wire a real transactional provider here
// (Resend / Sendgrid / SES). Once that's done, drop the dev_email_outbox
// table and this entire dev-sender path.
import { db } from "@/db";
import { devEmailOutbox } from "@/db/schema/onboarding";

export type EmailMessage = {
  to: string;
  subject: string;
  body: string;
  metadata?: Record<string, unknown>;
};

export async function sendEmail(msg: EmailMessage): Promise<void> {
  // No production hard-throw — for the small invited cohort we accept
  // manual relay from the admin outbox. The DB row is the single source
  // of truth; the operator monitors `/admin/email-outbox`.
  if (process.env.NODE_ENV !== "production") {
    // eslint-disable-next-line no-console
    console.log(
      `\n[dev-email] to=${msg.to}\n[dev-email] subject=${msg.subject}\n[dev-email] body:\n${msg.body}\n`,
    );
  }

  await db.insert(devEmailOutbox).values({
    toEmail: msg.to,
    subject: msg.subject,
    body: msg.body,
    metadata: msg.metadata ?? {},
  });
}

export function buildVerificationEmail(toEmail: string, verificationUrl: string): EmailMessage {
  return {
    to: toEmail,
    subject: "Verify your ESAT Prep account",
    body: `Welcome to ESAT Prep.\n\nClick the link below to verify your email:\n${verificationUrl}\n\nThis link expires in 24 hours.`,
    metadata: { type: "email_verification", verification_url: verificationUrl },
  };
}

export function buildPasswordResetEmail(toEmail: string, resetUrl: string): EmailMessage {
  return {
    to: toEmail,
    subject: "Reset your ESAT Prep password",
    body: `A password reset was requested for your account.\n\nIf you made this request, click the link below to choose a new password:\n${resetUrl}\n\nThis link expires in 1 hour. If you didn't request a reset, ignore this email.`,
    metadata: { type: "password_reset", reset_url: resetUrl },
  };
}
