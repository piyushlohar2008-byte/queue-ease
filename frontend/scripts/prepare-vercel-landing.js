import { copyFile } from "node:fs/promises";

await copyFile(new URL("../public/landing.html", import.meta.url), new URL("../dist/index.html", import.meta.url));
console.log("Prepared the QueueEase information page as the Vercel homepage.");
