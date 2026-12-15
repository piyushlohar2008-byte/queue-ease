import { useEffect, useRef } from "react";

/**
 * Run a polling callback only while the app is visible. Requests are not
 * allowed to stack up, and the latest callback is used without resetting the
 * timer on every render.
 */
export default function useVisibleInterval(callback, delay, enabled = true) {
  const callbackRef = useRef(callback);

  useEffect(() => {
    callbackRef.current = callback;
  }, [callback]);

  useEffect(() => {
    if (!enabled || !Number.isFinite(delay) || delay <= 0) return undefined;

    let intervalId = null;
    let requestInFlight = false;
    let active = true;
    let initialized = false;

    const run = async () => {
      if (!active || document.visibilityState === "hidden" || requestInFlight) return;
      requestInFlight = true;
      try {
        await callbackRef.current();
      } catch (error) {
        console.warn("Background refresh failed:", error);
      } finally {
        requestInFlight = false;
      }
    };

    const syncInterval = () => {
      if (document.visibilityState === "hidden") {
        if (intervalId !== null) window.clearInterval(intervalId);
        intervalId = null;
        return;
      }

      if (intervalId === null) intervalId = window.setInterval(() => void run(), delay);
      if (initialized) void run();
      initialized = true;
    };

    syncInterval();
    document.addEventListener("visibilitychange", syncInterval);

    return () => {
      active = false;
      if (intervalId !== null) window.clearInterval(intervalId);
      document.removeEventListener("visibilitychange", syncInterval);
    };
  }, [delay, enabled]);
}
