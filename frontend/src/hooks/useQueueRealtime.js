import { useEffect, useRef } from "react";
import { API_BASE_URL } from "../services/config";

/*
 * Shared singleton EventSource so that every consumer
 * reuses the same HTTP connection to /realtime/queue.
 */
let sharedSource = null;
let listenerCount = 0;

function getSharedSource() {
  if (!sharedSource || sharedSource.readyState === EventSource.CLOSED) {
    sharedSource = new EventSource(`${API_BASE_URL}/realtime/queue`, { withCredentials: true });
  }
  listenerCount++;
  return sharedSource;
}

function releaseSharedSource() {
  listenerCount--;
  if (listenerCount <= 0) {
    listenerCount = 0;
    if (sharedSource) {
      sharedSource.close();
      sharedSource = null;
    }
  }
}

export default function useQueueRealtime(onQueueUpdate) {
  const callbackRef = useRef(onQueueUpdate);
  useEffect(() => {
    callbackRef.current = onQueueUpdate;
  }, [onQueueUpdate]);

  useEffect(() => {
    if (typeof EventSource === "undefined") return undefined;
    const source = getSharedSource();
    const handleUpdate = (event) => callbackRef.current?.(event);
    source.addEventListener("QUEUE_UPDATED", handleUpdate);
    return () => {
      source.removeEventListener("QUEUE_UPDATED", handleUpdate);
      releaseSharedSource();
    };
  }, []);
}
