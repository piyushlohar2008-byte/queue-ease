import prisma from "../config/prisma.js";
import { sendOrganizationInquiryEmail } from "../config/email.js";
import { consumeCaptchaChallenge } from "../services/captcha.service.js";

const requiredText = (value, maxLength) =>
  typeof value === "string" && value.trim().length > 0 && value.trim().length <= maxLength;

export const submitOrganizationInquiry = async (req, res) => {
  const { organizationName, sector, description, address, contactPerson, email, phone, challengeId, captchaAnswer } = req.body;
  const normalizedEmail = typeof email === "string" ? email.trim().toLowerCase() : "";

  if (
    !requiredText(organizationName, 180) ||
    !["Colleges", "Hospitals", "Banks", "Government Offices", "Other Services"].includes(sector) ||
    !requiredText(description, 2000) ||
    !requiredText(address, 500) ||
    !requiredText(contactPerson, 180) ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail) ||
    normalizedEmail.length > 254 ||
    !requiredText(phone, 30)
  ) {
    return res.status(400).json({ success: false, message: "Complete all organization inquiry fields with valid details." });
  }

  try {
    if (!(await consumeCaptchaChallenge(challengeId, captchaAnswer))) {
      return res.status(400).json({ success: false, code: "CAPTCHA_INVALID", message: "The CAPTCHA was incorrect or expired. Please try again." });
    }

    const [credentials, platformAdmins] = await Promise.all([
      prisma.platformAdminCredential.findMany({ select: { email: true } }),
      prisma.user.findMany({ where: { role: "PLATFORM_ADMIN", status: "ACTIVE" }, select: { email: true } }),
    ]);
    const recipients = [...new Set([...credentials, ...platformAdmins].map(({ email: adminEmail }) => adminEmail.trim().toLowerCase()).filter(Boolean))];
    if (!recipients.length) {
      return res.status(503).json({ success: false, message: "Organization inquiries are temporarily unavailable. Please try again later." });
    }

    await sendOrganizationInquiryEmail(recipients, {
      organizationName: organizationName.trim(),
      sector,
      description: description.trim(),
      address: address.trim(),
      contactPerson: contactPerson.trim(),
      email: normalizedEmail,
      phone: phone.trim(),
    });
    return res.status(201).json({ success: true, message: "Your inquiry was sent to the QueueEase platform administrators. They can reply directly to your email." });
  } catch (error) {
    console.error("Organization inquiry email failed:", error.message);
    return res.status(503).json({ success: false, message: "We could not send your inquiry right now. Please try again later." });
  }
};
