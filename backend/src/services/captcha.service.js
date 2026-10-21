import { createHash } from "crypto";
import prisma from "../config/prisma.js";

export async function consumeCaptchaChallenge(challengeId, answer) {
  const validId = typeof challengeId === "string" && challengeId.length <= 128;
  const answerHash = typeof answer === "string"
    ? createHash("sha256").update(answer.trim().toUpperCase()).digest("hex")
    : "";
  const result = validId
    ? await prisma.captchaChallenge.deleteMany({
      where: { id: challengeId, answerHash, expiresAt: { gt: new Date() } },
    })
    : { count: 0 };
  if (!result.count && validId) {
    await prisma.captchaChallenge.deleteMany({ where: { id: challengeId } });
  }
  return Boolean(result.count);
}
