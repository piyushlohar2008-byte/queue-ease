const buttonVariants = {
  primary: "bg-gradient-to-r from-brand-600 to-accent-600 text-white shadow-md shadow-blue-950/10 hover:-translate-y-0.5 hover:shadow-glow active:translate-y-0 active:scale-[.99]",
  secondary: "border border-line bg-surface text-ink shadow-sm hover:border-brand-500/40 hover:bg-surface-muted active:scale-[.99]",
  danger: "border border-rose-200 bg-surface text-rose-700 hover:border-rose-300 hover:bg-rose-50 active:scale-[.99]",
};

export function Button({ variant = "primary", className = "", type = "button", ...props }) {
  return (
    <button
      type={type}
      className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 ${buttonVariants[variant] || buttonVariants.primary} ${className}`}
      {...props}
    />
  );
}

export function Panel({ as: Component = "section", className = "", ...props }) {
  return <Component className={`rounded-panel border border-line bg-surface shadow-panel ${className}`} {...props} />;
}

const statusStyles = {
  WAITING: "bg-warning-bg text-warning-text ring-amber-600/15",
  CALLED: "bg-brand-50 text-brand-700 ring-brand-600/15",
  SERVING: "bg-accent-500/10 text-accent-600 ring-accent-600/15",
  COMPLETED: "bg-success-bg text-success-text ring-emerald-600/15",
  SKIPPED: "bg-danger-bg text-danger-text ring-rose-600/15",
  CANCELLED: "bg-surface-muted text-ink-muted ring-line",
  UNKNOWN: "bg-surface-muted text-ink-muted ring-line",
};

export function StatusBadge({ status = "WAITING", className = "" }) {
  const normalized = String(status).trim().toUpperCase().replaceAll(" ", "_");
  const label = normalized.toLowerCase().replaceAll("_", " ");
  return (
    <span className={`inline-flex items-center gap-2 rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset ${statusStyles[normalized] || statusStyles.UNKNOWN} ${className}`}>
      <span className="size-1.5 rounded-full bg-current" aria-hidden="true" />
      {label}
    </span>
  );
}
