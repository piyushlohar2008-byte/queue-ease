
import nodemailer from "nodemailer";

const smtpPort = Number(process.env.SMTP_PORT || 587);
const emailConfigured = Boolean(
  process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS && process.env.EMAIL_FROM,
);
const transporter = emailConfigured ? nodemailer.createTransport({
  host: process.env.SMTP_HOST,
  port: smtpPort,
  secure: smtpPort === 465,
  connectionTimeout: 8000,
  greetingTimeout: 8000,
  socketTimeout: 15000,
  auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
}) : null;

let emailTransportStatus = emailConfigured ? "unverified" : "not_configured";

/** Check SMTP connectivity/authentication without sending an email. */
export async function verifyEmailTransport() {
  if (!transporter) return emailTransportStatus;
  try {
    await transporter.verify();
    emailTransportStatus = "ready";
  } catch (error) {
    emailTransportStatus = "unavailable";
    console.warn("Password recovery email is not ready:", error.message);
  }
  return emailTransportStatus;
}

export function getEmailTransportStatus() {
  return emailTransportStatus;
}

export const sendPasswordResetEmail = async (email, resetUrl) => {
  if (!transporter) throw new Error("SMTP is not configured.");
  try {
    const result = await transporter.sendMail({
      from: process.env.EMAIL_FROM,
      to: email,
      subject: "Reset Your QueueEase Password",
      text: `You requested a password reset for your QueueEase account.

Use this link to reset your password:
${resetUrl}

This link will expire in 15 minutes. If you did not request this, you can ignore this email.`,
      html: `
      <div style="font-family: Arial, sans-serif; max-width: 520px; margin: auto; padding: 24px; color: #222;">
        <h2 style="color: #2563eb;">QueueEase Password Reset</h2>
        <p>We received a request to reset the password for your account.</p>
        <p>Click the button below to choose a new password:</p>
        <p style="margin: 28px 0;">
          <a href="${resetUrl}"
             style="background: #2563eb; color: white; padding: 12px 20px; text-decoration: none; border-radius: 6px; display: inline-block;">
            Reset Password
          </a>
        </p>
        <p>This link will expire in <strong>15 minutes</strong>.</p>
        <p>If you did not request a password reset, you can safely ignore this email.</p>
        <hr style="border: 0; border-top: 1px solid #ddd; margin: 24px 0;" />
        <p style="font-size: 12px; color: #666;">QueueEase Notifications</p>
      </div>
      `,
    });
    emailTransportStatus = "ready";
    return result;
  } catch (error) {
    emailTransportStatus = "unavailable";
    throw error;
  }
};
