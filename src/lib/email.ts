// Logged-only email sender for the prototype phase.
// Pre-launch task: when real SMTP/transactional email is wired, REMOVE this
// file's dev-sender code path entirely (and drop the dev_email_outbox table).
// The pre-launch helper should NOT just gate the dev sender behind a flag.
import { db } from "@/db";
import { devEmailOutbox } from "@/db/schema/onboarding";

export type EmailMessage = {
  to: string;
  subject: string;
  body: string;
  metadata?: Record<string, unknown>;
};

export async function sendEmail(msg: EmailMessage): Promise<void> {
  // Hard guard: never quietly drop a verification email in production.
  if (process.env.NODE_ENV === "production") {
    throw new Error(
      "lib/email.ts dev-sender invoked in production. Wire a real transactional email provider before launch and remove this code path.",
    );
  }

  // Local dev visibility: console + dev_email_outbox row.
  // eslint-disable-next-line no-console
  console.log(
    `\n[dev-email] to=${msg.to}\n[dev-email] subject=${msg.subject}\n[dev-email] body:\n${msg.body}\n`,
  );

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
