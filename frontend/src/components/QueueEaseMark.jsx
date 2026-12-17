export default function QueueEaseMark({ className = "h-10 w-10" }) {
  return (
    <img
      aria-hidden="true"
      alt=""
      className={`inline-block shrink-0 object-contain ${className}`}
      height="48"
      src="/queueease-mark.png"
      width="48"
    />
  );
}
