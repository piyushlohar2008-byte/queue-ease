import { cert, getApps, initializeApp } from "firebase-admin/app";
import { getMessaging } from "firebase-admin/messaging";
import prisma from "../config/prisma.js";
import { readFileSync } from "node:fs";

function getFirebaseMessaging() {
  if (!getApps().length) {
    const serviceAccountPath = process.env.FIREBASE_SERVICE_ACCOUNT_PATH;
    const serviceAccountJson = serviceAccountPath
      ? readFileSync(serviceAccountPath, "utf8")
      : process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
    if (!serviceAccountJson) return null;

    let serviceAccount;
    try {
      serviceAccount = JSON.parse(serviceAccountJson);
    } catch {
      throw new Error("FIREBASE_SERVICE_ACCOUNT_JSON must contain valid JSON.");
    }

    initializeApp({ credential: cert(serviceAccount) });
  }

  return getMessaging();
}

export async function sendAppUpdatePush({ version, title, message, releaseUrl }) {
  const messaging = getFirebaseMessaging();
  if (!messaging) throw new Error("Firebase messaging is not configured.");

  const devices = await prisma.pushDevice.findMany({
    where: { user: { role: { in: ["VISITOR", "STAFF", "ORGANIZATION_ADMIN", "PLATFORM_ADMIN"] }, status: "ACTIVE" } },
    select: { token: true },
  });

  let sent = 0;
  let failed = 0;
  const staleTokens = [];

  for (let offset = 0; offset < devices.length; offset += 500) {
    const batch = devices.slice(offset, offset + 500);
    const result = await messaging.sendEachForMulticast(makeMessage(batch.map((device) => device.token), {
      title,
      message,
      data: { type: "APP_UPDATE", version, releaseUrl },
    }));

    sent += result.successCount;
    failed += result.failureCount;
    result.responses.forEach((response, index) => {
      if (["messaging/registration-token-not-registered", "messaging/invalid-registration-token"].includes(response.error?.code)) {
        staleTokens.push(batch[index].token);
      }
    });
  }

  if (staleTokens.length) {
    await prisma.pushDevice.deleteMany({ where: { token: { in: staleTokens } } });
  }

  return { devices: devices.length, sent, failed, removedStaleTokens: staleTokens.length };
}

function makeMessage(tokens, { title, message, data = {} }) {
  return {
    tokens,
    notification: { title, body: message },
    data: Object.fromEntries(Object.entries(data).map(([key, value]) => [key, String(value ?? "")])),
    android: {
      priority: "high",
      notification: { channelId: "queueease-notifications" },
    },
  };
}

export async function sendPushToUser({ userId, notification }) {
  let messaging;
  try {
    messaging = getFirebaseMessaging();
  } catch (error) {
    throw error;
  }
  if (!messaging) return { devices: 0, sent: 0, failed: 0 };

  const devices = await prisma.pushDevice.findMany({
    where: { userId, user: { role: { in: ["VISITOR", "STAFF", "ORGANIZATION_ADMIN", "PLATFORM_ADMIN"] }, status: "ACTIVE" } },
    select: { token: true },
  });
  if (!devices.length) return { devices: 0, sent: 0, failed: 0 };

  const staleTokens = [];
  let sent = 0;
  let failed = 0;
  for (let offset = 0; offset < devices.length; offset += 500) {
    const batch = devices.slice(offset, offset + 500);
    const result = await messaging.sendEachForMulticast(makeMessage(batch.map(({ token }) => token), {
      title: notification.title,
      message: notification.message,
      data: {
        type: notification.type,
        notificationId: notification.id,
        tokenId: notification.tokenId,
      },
    }));
    sent += result.successCount;
    failed += result.failureCount;
    result.responses.forEach((response, index) => {
      if (["messaging/registration-token-not-registered", "messaging/invalid-registration-token"].includes(response.error?.code)) {
        staleTokens.push(batch[index].token);
      }
    });
  }

  if (staleTokens.length) {
    await prisma.pushDevice.deleteMany({ where: { token: { in: staleTokens } } });
  }
  return { devices: devices.length, sent, failed, removedStaleTokens: staleTokens.length };
}
