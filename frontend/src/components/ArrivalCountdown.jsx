import { useEffect, useState } from "react";

export default function ArrivalCountdown({ deadline }) {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (!deadline) return undefined;
    const intervalId = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(intervalId);
  }, [deadline]);

  const deadlineTime = new Date(deadline).getTime();
  const remaining = Number.isFinite(deadlineTime) ? Math.max(0, deadlineTime - now) : 0;
  const totalSeconds = Math.ceil(remaining / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  const validDeadline = new Date(deadline);
  return <time dateTime={Number.isFinite(validDeadline.getTime()) ? validDeadline.toISOString() : undefined} aria-label={`${minutes} minutes and ${seconds} seconds remaining`} className="font-bold tabular-nums">{minutes}:{String(seconds).padStart(2, "0")}</time>;
}
