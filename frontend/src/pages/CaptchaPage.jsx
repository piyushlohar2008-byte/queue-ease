import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { requestPasswordReset } from "../services/auth";
import ThemeToggle from "../components/ThemeToggle";
import QueueEaseMark from "../components/QueueEaseMark";

export default function CaptchaPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const [email, setEmail] = useState(location.state?.email || "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [sent, setSent] = useState(false);

  useEffect(() => {
    const handlePasswordReset = (event) => {
      if (event.key !== "dqms-password-reset-complete") return;
      navigate("/login", {
        replace: true,
        state: { passwordReset: true },
      });
    };

    window.addEventListener("storage", handlePasswordReset);
    return () => window.removeEventListener("storage", handlePasswordReset);
  }, [navigate]);

  const submit = async (event) => {
    event.preventDefault();
    setBusy(true);
    setError("");
    const result = await requestPasswordReset(email);
    setBusy(false);
    if (!result.success) {
      setError(result.message || "Unable to process your request.");
      return;
    }
    setSent(true);
  };

  return (
    <main id="main-content" className="relative flex min-h-[calc(100vh-4rem)] items-center justify-center bg-slate-50 px-4 py-10">
      <ThemeToggle compact className="fixed right-4 top-4 z-50" />
      <section className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-7 shadow-xl shadow-slate-200/60 sm:p-9">
        <div className="qe-auth-brand-row mb-6">
          <Link to="/login" className="inline-flex items-center gap-2 text-sm font-medium text-slate-500 hover:text-blue-700"><span aria-hidden="true">←</span> Back to login</Link>
          <QueueEaseMark className="h-12 w-12 shrink-0 rounded-2xl text-xl" />
        </div>
        <p className="text-xs font-bold uppercase tracking-[.18em] text-blue-700">Account recovery</p>
        <h1 className="mt-2 text-3xl font-bold tracking-tight text-slate-900">Forgot your password?</h1>
        {sent ? (
          <div role="status" className="mt-5 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm leading-6 text-emerald-800">
            If an account exists for <strong className="break-all">{email.trim()}</strong>, a password-reset link has been sent. The link expires in 15 minutes. This page will return to sign in when your password is changed.
          </div>
        ) : (
          <>
            <p className="mt-2 text-sm leading-6 text-slate-600">Enter the email address on your account. We’ll send a secure, one-time reset link if it matches an account.</p>
            {error && <p role="alert" className="mt-5 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">{error}</p>}
            <form onSubmit={submit} className="mt-6 space-y-4">
              <label className="block text-sm font-semibold">Account email<input type="email" value={email} onChange={(event) => setEmail(event.target.value)} autoComplete="email" required maxLength={254} placeholder="name@example.com" className="mt-1.5 w-full rounded-xl border border-slate-300 px-4 py-3 font-normal focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100" /></label>
              <button type="submit" disabled={busy} className="w-full rounded-xl bg-blue-600 px-5 py-3.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50">{busy ? "Sending link…" : "Send reset link"}</button>
            </form>
          </>
        )}
      </section>
    </main>
  );
}
