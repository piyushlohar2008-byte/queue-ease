import { addClient, sendClientEvent } from "../services/realtime.service.js";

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

  // Register this browser connection.
  const removeClient = addClient(userId, res);
  sendClientEvent(res, "CONNECTED", { connected: true });

  // Clean up when browser closes the connection.
  req.on("close", () => {
    removeClient();
  });
};
