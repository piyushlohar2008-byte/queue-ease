import { useEffect, useRef } from "react";
import { useNotifications } from "../context/useNotifications";

export default function useQueueRealtime(onQueueUpdate) {
  const callbackRef = useRef(onQueueUpdate);
  const { subscribeQueueUpdates } = useNotifications();

  useEffect(() => {
    callbackRef.current = onQueueUpdate;
  }, [onQueueUpdate]);

  useEffect(() => subscribeQueueUpdates((event) => callbackRef.current?.(event)), [subscribeQueueUpdates]);
}
