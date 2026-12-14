import { readFile } from "node:fs/promises";

const apiBase = process.env.APP_UPDATE_API_URL?.replace(/\/+$/, "");
const secret = process.env.APP_UPDATE_WEBHOOK_SECRET;
if (!apiBase || !secret) {
  throw new Error("APP_UPDATE_API_URL and APP_UPDATE_WEBHOOK_SECRET are required.");
}

const event = JSON.parse(await readFile(process.env.GITHUB_EVENT_PATH, "utf8"));
const release = event.release;
if (!release?.tag_name || !release?.html_url) {
  throw new Error("GitHub release event did not include a published release.");
}

const response = await fetch(`${apiBase}/app-updates/github-release`, {
  method: "POST",
  headers: {
    "content-type": "application/json",
    "x-app-update-secret": secret,
  },
  body: JSON.stringify({
    version: release.tag_name,
    title: release.name || `QueueEase ${release.tag_name}`,
    notes: release.body || "",
    htmlUrl: release.html_url,
  }),
});

const responseBody = await response.json().catch(() => ({}));
if (!response.ok) {
  throw new Error(`Update notification failed (${response.status}): ${responseBody.message || "API error"}`);
}
console.log(`Push sent to ${responseBody.sent} of ${responseBody.devices} registered devices.`);
