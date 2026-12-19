import { createHash, timingSafeEqual } from "node:crypto";
import prisma from "../config/prisma.js";
import { sendAppUpdatePush } from "../services/firebase-admin.service.js";

const configuredSecret = () => {
  const secret = process.env.APP_UPDATE_WEBHOOK_SECRET || "";
  return secret.length >= 32 ? secret : "";
};

function hasValidSecret(provided) {
  const expected = configuredSecret();
  if (!expected || typeof provided !== "string") return false;
  const expectedHash = createHash("sha256").update(expected).digest();
  const providedHash = createHash("sha256").update(provided).digest();
  return timingSafeEqual(expectedHash, providedHash);
}

export async function notifyVisitorsAboutRelease(req, res) {
  if (!configuredSecret()) {
    return res.status(503).json({ success: false, message: "App update notifications are not configured." });
  }
  if (!hasValidSecret(req.get("x-app-update-secret"))) {
    return res.status(401).json({ success: false, message: "Invalid update notification credentials." });
  }

  const { version, title, notes, htmlUrl } = req.body || {};
  let releaseUrl;
  try {
    releaseUrl = new URL(htmlUrl);
  } catch {
    return res.status(400).json({ success: false, message: "A valid GitHub release URL is required." });
  }
  if (releaseUrl.protocol !== "https:" || releaseUrl.hostname !== "github.com" || releaseUrl.pathname.split("/").slice(1, 3).join("/").toLowerCase() !== "piyushlohar2008-byte/queue-ease" || !releaseUrl.pathname.includes("/releases/")) {
    return res.status(400).json({ success: false, message: "The release URL must belong to the QueueEase GitHub repository." });
  }
  if (typeof version !== "string" || !/^v?\d+\.\d+(?:\.\d+)?(?:-[\w.-]+)?(?:\+[\w.-]+)?$/.test(version) || typeof title !== "string") {
    return res.status(400).json({ success: false, message: "A semantic version and release title are required." });
  }

  const userMessage = String(notes || "A new version is ready. Tap to view the release and download the updated app.")
    .replace(/https?:\/\/\S+/g, "")
    .replace(/[#*_`>\[\]()]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 220) || "A new version is ready. Tap to view the release and download the updated app.";
  const notificationTitle = `QueueEase update ${version} is available`;

  try {
    const recipients = await prisma.user.findMany({
      where: { role: { in: ["VISITOR", "STAFF", "ORGANIZATION_ADMIN", "PLATFORM_ADMIN"] }, status: "ACTIVE" },
      select: { id: true },
    });

    if (recipients.length) {
      await prisma.notification.createMany({
        data: recipients.map(({ id }) => ({
          userId: id,
          type: "APP_UPDATE",
          title: notificationTitle,
          message: userMessage,
        })),
      });
    }

    const delivery = await sendAppUpdatePush({
      version,
      title: notificationTitle,
      message: userMessage,
      releaseUrl: releaseUrl.toString(),
    });

    return res.status(200).json({ success: true, recipients: recipients.length, ...delivery });
  } catch (error) {
    console.error("App update push delivery error:", error);
    return res.status(503).json({ success: false, message: "Release notifications could not be sent. Check Firebase Admin configuration." });
  }
}
