export default function QueueEaseMark({ className = "h-10 w-10" }) {
  return (
    <span
      aria-hidden="true"
      className={`inline-flex shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-blue-600 via-blue-600 to-indigo-700 text-lg font-black leading-none text-white shadow-md shadow-blue-900/20 ${className}`}
    >
      Q
    </span>
  );
}
