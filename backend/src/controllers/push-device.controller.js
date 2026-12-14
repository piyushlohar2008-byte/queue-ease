import prisma from "../config/prisma.js";

const isValidToken = (value) => typeof value === "string" && value.trim().length >= 32 && value.trim().length <= 4096;

export async function registerPushDevice(req, res) {
  const rawToken = req.body?.token;
  if (!isValidToken(rawToken)) {
    return res.status(400).json({ success: false, message: "A valid device push token is required." });
  }
  const token = rawToken.trim();

  try {
    const device = await prisma.pushDevice.upsert({
      where: { token },
      create: { userId: req.user.id, token, platform: "ANDROID" },
      update: { userId: req.user.id, platform: "ANDROID", updatedAt: new Date() },
      select: { id: true },
    });
    return res.status(200).json({ success: true, deviceId: device.id });
  } catch (error) {
    console.error("Register push device error:", error);
    return res.status(500).json({ success: false, message: "Unable to register this device for notifications." });
  }
}

export async function unregisterPushDevice(req, res) {
  const rawToken = req.body?.token;
  if (!isValidToken(rawToken)) {
    return res.status(400).json({ success: false, message: "A valid device push token is required." });
  }
  const token = rawToken.trim();

  try {
    await prisma.pushDevice.deleteMany({ where: { userId: req.user.id, token } });
    return res.status(200).json({ success: true });
  } catch (error) {
    console.error("Unregister push device error:", error);
    return res.status(500).json({ success: false, message: "Unable to remove this device from notifications." });
  }
}
