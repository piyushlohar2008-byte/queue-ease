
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

const escapeHtml = (value) => value.replace(/[&<>"']/g, (character) => ({
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
}[character]));

export async function sendOrganizationInquiryEmail(recipients, inquiry) {
  if (!transporter) throw new Error("SMTP is not configured.");
  if (!recipients.length) throw new Error("No platform administrator email addresses are configured.");

  const fields = [
    ["Organization", inquiry.organizationName],
    ["Sector", inquiry.sector],
    ["Description", inquiry.description],
    ["Address", inquiry.address],
    ["Contact person", inquiry.contactPerson],
    ["Email", inquiry.email],
    ["Phone", inquiry.phone],
  ];
  const text = ["A new organization inquiry was submitted through QueueEase.", "", ...fields.flatMap(([label, value]) => [`${label}:`, value, ""])].join("\n");
  const html = fields.map(([label, value]) => `<tr><th align="left" style="padding:8px 12px;border-bottom:1px solid #e2e8f0;vertical-align:top">${escapeHtml(label)}</th><td style="padding:8px 12px;border-bottom:1px solid #e2e8f0;white-space:pre-wrap">${escapeHtml(value)}</td></tr>`).join("");

  const result = await transporter.sendMail({
    from: process.env.EMAIL_FROM,
    to: recipients.join(", "),
    replyTo: inquiry.email,
    subject: "New QueueEase organization inquiry",
    text,
    html: `<div style="font-family:Arial,sans-serif;max-width:720px;margin:auto;padding:24px;color:#0f172a"><h2 style="color:#1d4ed8">New organization inquiry</h2><p>A prospective organization submitted this inquiry through QueueEase.</p><table style="width:100%;border-collapse:collapse">${html}</table></div>`,
  });
  emailTransportStatus = "ready";
  return result;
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
