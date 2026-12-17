import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { loginPlatformPersonal, setupPlatformProfile, verifyPlatformSystemCredentials } from "../services/api";
import { setCurrentUser } from "../services/auth";
import ThemeToggle from "../components/ThemeToggle";
import QueueEaseMark from "../components/QueueEaseMark";

export default function PlatformAdminAccessPage({ onAuthSuccess }) {
  const navigate = useNavigate();
  const [step, setStep] = useState("system");
  const [form, setForm] = useState({ email: "", systemPassword: "", name: "", personalPassword: "" });
  const [ticket, setTicket] = useState("");
  const [mode, setMode] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const finish = (result) => {
    const authenticatedUser = setCurrentUser(result.user);
    onAuthSuccess(authenticatedUser);
    navigate("/platform-admin/home", { replace: true });
  };

  const verifySystem = async (event) => {
    event.preventDefault(); setBusy(true); setError("");
    try {
      const result = await verifyPlatformSystemCredentials({ email: form.email, masterPassword: form.systemPassword });
      setTicket(result.ticket);
      setMode(result.mode);
      setForm((previous) => ({ ...previous, email: result.email, name: result.name, systemPassword: "" }));
      setStep("personal");
    } catch (submitError) { setError(submitError.message || "System credentials could not be verified."); }
    finally { setBusy(false); }
  };

  const submitPersonal = async (event) => {
    event.preventDefault(); setBusy(true); setError("");
    try {
      const result = mode === "profile_setup"
        ? await setupPlatformProfile({ ticket, name: form.name, password: form.personalPassword, rememberMe })
        : await loginPlatformPersonal({ ticket, password: form.personalPassword, rememberMe });
      finish(result);
    } catch (submitError) { setError(submitError.message || "Unable to complete platform admin sign-in."); }
    finally { setBusy(false); }
  };

  return (
    <main id="main-content" className="qe-platform-access-main relative flex min-h-screen items-center justify-center bg-slate-50 px-4 py-10">
      <ThemeToggle compact className="fixed right-4 top-4 z-50" />
      <section className="qe-platform-access-card w-full max-w-lg rounded-3xl border border-slate-200 bg-white p-7 shadow-xl sm:p-9" data-step={step}>
        <div className="qe-auth-brand-row mb-6">
          <Link to="/login" className="text-sm font-medium text-slate-500 hover:text-blue-700">← Back to shared login</Link>
          <QueueEaseMark className="h-12 w-12 shrink-0 rounded-2xl text-xl" />
        </div>
        <p className="mt-5 text-xs font-bold uppercase tracking-[.18em] text-blue-700">Private system gateway</p>
        <h1 className="mt-2 text-3xl font-bold text-slate-900">Platform Admin access</h1>
        <p className="mt-2 text-sm leading-6 text-slate-600">Verify the pre-issued system credentials, then set up or unlock your personal administrator profile.</p>
        <div className="mt-5 flex items-center gap-2 text-xs font-semibold"><span className={`rounded-full px-3 py-1 ${step === "system" ? "bg-blue-100 text-blue-800" : "bg-emerald-100 text-emerald-800"}`}>1 · System credentials</span><span className={`rounded-full px-3 py-1 ${step === "personal" ? "bg-blue-100 text-blue-800" : "bg-slate-100 text-slate-500"}`}>2 · Personal profile</span></div>
        {error && <p role="alert" className="mt-5 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">{error}</p>}
        {step === "system" ? (
          <form onSubmit={verifySystem} className="mt-6 space-y-4">
            <label className="block text-sm font-semibold">System email<input type="email" autoComplete="username" required value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} className="mt-1.5 w-full rounded-xl border border-slate-200 px-4 py-3 font-normal" /></label>
            <label className="block text-sm font-semibold">System master password<span className="relative mt-1.5 block"><input type={showPassword ? "text" : "password"} autoComplete="current-password" required value={form.systemPassword} onChange={(event) => setForm({ ...form, systemPassword: event.target.value })} className="w-full rounded-xl border border-slate-200 px-4 py-3 pr-16 font-normal" /><button type="button" onClick={() => setShowPassword(!showPassword)} className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-blue-700">{showPassword ? "Hide" : "Show"}</button></span></label>
            <button disabled={busy} className="w-full rounded-xl bg-slate-900 px-4 py-3.5 font-semibold text-white disabled:opacity-50">{busy ? "Verifying…" : "Verify system credentials"}</button>
          </form>
        ) : (
          <form onSubmit={submitPersonal} className="mt-6 space-y-4">
            <label className="block text-sm font-semibold">System email<input readOnly value={form.email} className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 font-normal text-slate-600" /></label>
            {mode === "profile_setup" && <label className="block text-sm font-semibold">Your name<input required maxLength={100} value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} className="mt-1.5 w-full rounded-xl border border-slate-200 px-4 py-3 font-normal" /></label>}
            <label className="block text-sm font-semibold">{mode === "profile_setup" ? "Create personal platform admin password" : "Personal platform admin password"}<span className="relative mt-1.5 block"><input type={showPassword ? "text" : "password"} autoComplete={mode === "profile_setup" ? "new-password" : "current-password"} minLength={mode === "profile_setup" ? 12 : undefined} required value={form.personalPassword} onChange={(event) => setForm({ ...form, personalPassword: event.target.value })} className="w-full rounded-xl border border-slate-200 px-4 py-3 pr-16 font-normal" /><button type="button" onClick={() => setShowPassword(!showPassword)} className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-blue-700">{showPassword ? "Hide" : "Show"}</button></span></label>
            {mode !== "profile_setup" && <Link to="/forgot-password" state={{ email: form.email }} className="-mt-2 inline-flex text-sm font-medium text-blue-700 hover:text-blue-800 hover:underline">Forgot personal password?</Link>}
            {mode === "profile_setup" && <p className="text-xs text-slate-500">Use at least 12 characters. This personal password is used after system-gateway verification.</p>}
            <label className="flex items-center gap-2 text-sm font-medium text-slate-600"><input type="checkbox" checked={rememberMe} onChange={(event) => setRememberMe(event.target.checked)} className="h-4 w-4 rounded border-slate-300 accent-blue-600" />Keep me signed in for 30 days</label>
            <div className="flex gap-3"><button type="button" disabled={busy} onClick={() => { setStep("system"); setTicket(""); setForm({ ...form, systemPassword: "", personalPassword: "" }); setError(""); }} className="rounded-xl border border-slate-200 px-4 py-3 text-sm font-semibold">Start over</button><button disabled={busy} className="flex-1 rounded-xl bg-blue-600 px-4 py-3 font-semibold text-white disabled:opacity-50">{busy ? "Please wait…" : mode === "profile_setup" ? "Create admin profile" : "Sign in"}</button></div>
          </form>
        )}
      </section>
    </main>
  );
}
