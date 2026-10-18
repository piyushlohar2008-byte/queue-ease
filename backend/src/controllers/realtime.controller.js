import { addClient } from "../services/realtime.service.js";

export const streamQueueUpdates = async (req, res) => {
  const userId = req.user.id;

  // SSE response headers
  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache, no-transform");
  res.setHeader("Connection", "keep-alive");

  // Disable proxy buffering where supported.
  res.setHeader("X-Accel-Buffering", "no");

  // Send headers immediately.
  if (typeof res.flushHeaders === "function") {
    res.flushHeaders();
  }

  // Initial connection event.
  res.write(
    `event: CONNECTED\n` +
    `data: ${JSON.stringify({
      connected: true,
    })}\n\n`
  );

  // Register this browser connection.
  const removeClient = addClient(userId, res);

  // Clean up when browser closes the connection.
  req.on("close", () => {
    removeClient();
  });
};