import { copyFile } from "node:fs/promises";

const appEntry = new URL("../dist/app.html", import.meta.url);
const landingEntry = new URL("../dist/index.html", import.meta.url);

// Keep Vite's real SPA entry available for all non-root routes on Vercel.
await copyFile(landingEntry, appEntry);
await copyFile(new URL("../public/landing.html", import.meta.url), new URL("../dist/index.html", import.meta.url));
console.log("Prepared the QueueEase information homepage and browser app entry for Vercel.");
