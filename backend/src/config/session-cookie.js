const secureCookie = process.env.COOKIE_SECURE === "true" || process.env.NODE_ENV === "production";
const sameSite = process.env.COOKIE_SAME_SITE || (secureCookie ? "none" : "lax");

export const sessionCookieOptions = (maxAge) => ({
  httpOnly: true,
  secure: secureCookie,
  sameSite,
  path: "/",
  ...(maxAge ? { maxAge } : {}),
});
