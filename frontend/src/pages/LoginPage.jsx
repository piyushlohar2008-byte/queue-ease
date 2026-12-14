import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import Swal from "sweetalert2";
import { getCaptchaChallenge, loginUser, registerUser } from "../services/auth";
import ThemeToggle from "../components/ThemeToggle";
import QueueEaseMark from "../components/QueueEaseMark";

function getHomePath(role) {
  const normalizedRole = String(role || "").toLowerCase();
  const paths = {
    visitor: "/my-tokens",
    staff: "/staff",
    admin: "/admin",
    organization_admin: "/admin",
    platform_admin: "/platform-admin/home",
    organization: "/register-organization",
  };

  return paths[normalizedRole] || "/visitor";
}

function isDuplicateEmailError(error) {
  const code = String(error?.code || "").toUpperCase();
  const message = String(error?.message || "").toLowerCase();

  return (
    code === "EMAIL_ALREADY_EXISTS" ||
    code === "P2002" ||
    message.includes("already exists") ||
    message.includes("email already") ||
    message.includes("duplicate email") ||
    message.includes("email is taken")
  );
}

function LoginPage({ onAuthSuccess }) {
  const [mode, setMode] = useState("login");
  const [showPassword, setShowPassword] = useState(false);
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [rememberMe, setRememberMe] = useState(true);
  const [selectedRole, setSelectedRole] = useState("visitor");
  const [message, setMessage] = useState("");
  const [messageType, setMessageType] = useState("info");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [captcha, setCaptcha] = useState({ challengeId: "", challenge: "" });
  const [captchaAnswer, setCaptchaAnswer] = useState("");
  const [captchaLoading, setCaptchaLoading] = useState(false);

  const navigate = useNavigate();
  const location = useLocation();
  const isRegister = mode === "register";

  useEffect(() => {
    let active = true;
    if (!isRegister) return () => { active = false; };
    Promise.resolve().then(async () => {
      if (!active) return;
      setCaptchaLoading(true);
      const result = await getCaptchaChallenge();
      if (!active) return;
      if (result.success) setCaptcha({ challengeId: result.challengeId, challenge: result.challenge });
      else setMessage(result.message || "Unable to load the security check.");
      setCaptchaLoading(false);
    });
    return () => { active = false; };
  }, [isRegister]);

  const visibleMessage = message || (location.state?.passwordReset
    ? "Password updated. Sign in with your new password."
    : "");
  const visibleMessageType = message ? messageType : "success";

  const refreshCaptcha = async () => {
    setCaptchaLoading(true);
    const result = await getCaptchaChallenge();
    setCaptchaLoading(false);
    setCaptchaAnswer("");
    if (result.success) setCaptcha({ challengeId: result.challengeId, challenge: result.challenge });
    else setMessage(result.message || "Unable to load the security check.");
  };

  const changeMode = (nextMode) => {
    if (isSubmitting) return;

    setMode(nextMode);
    if (nextMode === "register") setSelectedRole("visitor");
    setMessage("");
    setPassword("");
    setMessageType("info");
  };

  const showDuplicateEmailPopup = async () => {
    const confirmation = await Swal.fire({
      icon: "warning",
      title: "Account already exists",
      text: "An account with this email already exists.",
      showCancelButton: true,
      confirmButtonText: "Login",
      cancelButtonText: "Close",
      reverseButtons: true,
      confirmButtonColor: "#2563eb",
      cancelButtonColor: "#64748b",
      allowOutsideClick: false,
      allowEscapeKey: true,
    });

    if (confirmation.isConfirmed) {
      setMode("login");
      setPassword("");
      setMessage("");
      setMessageType("info");
    }
  };

  const showAccountNotFoundPopup = async () => {
    const confirmation = await Swal.fire({
      icon: "info",
      title: "Account not found",
      text: "Please create an account first.",
      showCancelButton: true,
      confirmButtonText: "Create Account",
      cancelButtonText: "Close",
      reverseButtons: true,
      confirmButtonColor: "#2563eb",
      cancelButtonColor: "#64748b",
      allowOutsideClick: false,
    });

    if (confirmation.isConfirmed) {
      setMode("register");
      setPassword("");
      setMessage("");
      setMessageType("info");
    }
  };

  const handleForgotPassword = () => {
    if (isSubmitting) return;

    navigate("/forgot-password", {
      state: { email: email.trim() },
    });
  };

  const handleSubmit = async (event) => {
    event.preventDefault();

    if (isSubmitting) return;

    setMessage("");
    setIsSubmitting(true);

    try {
      const result = isRegister
        ? await registerUser({
          name: fullName.trim(),
          email: email.trim(),
          password,
          role: "visitor",
          challengeId: captcha.challengeId,
          captchaAnswer,
        })
        : await loginUser({
          email: email.trim(),
          password,
          role: selectedRole,
          rememberMe,
        });

      // Handle an unknown email during login.
      if (!isRegister && result?.code === "ACCOUNT_NOT_FOUND") {
        await showAccountNotFoundPopup();
        return;
      }

      // Handle duplicate email if the service returns an error result.
      if (isRegister && isDuplicateEmailError(result)) {
        await showDuplicateEmailPopup();
        return;
      }

      if (!result?.success) {
        const resultError = {
          code: result?.code,
          message: result?.message,
        };

        if (isRegister && isDuplicateEmailError(resultError)) {
          await showDuplicateEmailPopup();
          return;
        }

        setMessage(
          result?.message || "Unable to authenticate. Please try again."
        );
        if (isRegister && result?.code === "CAPTCHA_INVALID") await refreshCaptcha();
        setMessageType("error");
        return;
      }

      if (!result.user) {
        setMessage(
          "Authentication succeeded, but user details were not returned."
        );
        setMessageType("error");
        return;
      }

      onAuthSuccess(result.user);

      const requestedPath = location.state?.from?.pathname;
      const destination = String(result.user.role || "").toLowerCase() === "visitor"
        ? "/my-tokens"
        : requestedPath || getHomePath(result.user.role);

      navigate(destination, { replace: true });
    } catch (error) {
      console.error("Login or registration error:", error);

      // Handle duplicate email errors thrown by registerUser().
      if (isRegister && isDuplicateEmailError(error)) {
        await showDuplicateEmailPopup();
        return;
      }

      // Handle an unknown email if loginUser() throws an error.
      const errorCode = String(error?.code || "").toUpperCase();

      if (!isRegister && errorCode === "ACCOUNT_NOT_FOUND") {
        await showAccountNotFoundPopup();
        return;
      }

      setMessage(
        error?.message || "Something went wrong. Please try again."
      );
      setMessageType("error");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="qe-login-page min-h-screen bg-canvas text-ink" data-mode={isRegister ? "register" : "login"}>


      <main id="main-content" className="qe-login-main relative flex min-h-screen items-center justify-center px-3 py-8 sm:px-6 sm:py-10">
        <ThemeToggle compact className="fixed right-4 top-4 z-50 border-white/70 bg-white/80 shadow-lg backdrop-blur-xl" />
        <div className="qe-login-card grid w-full max-w-6xl overflow-hidden rounded-[1.8rem] border border-white/80 bg-white shadow-[0_30px_100px_-35px_rgba(22,42,91,.32)] lg:grid-cols-[.88fr_1.12fr]">
          <section className="qe-login-promo relative isolate hidden min-h-[260px] flex-col justify-between overflow-hidden bg-gradient-to-br from-[#244ff5] via-[#1737c9] to-[#101c70] px-6 py-7 text-white sm:min-h-[340px] sm:px-10 sm:py-9 lg:flex lg:min-h-[780px] lg:px-12 lg:py-11">
            <div aria-hidden="true" className="pointer-events-none absolute -right-24 -top-20 -z-10 size-80 rounded-full bg-cyan-300/20 blur-3xl" />
            <div aria-hidden="true" className="pointer-events-none absolute -bottom-32 -left-24 -z-10 size-96 rounded-full bg-violet-400/25 blur-3xl" />
            <div>
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <QueueEaseMark className="h-11 w-11 rounded-2xl" />
                  <div><p className="font-bold tracking-tight">QueueEase</p><p className="text-[10px] font-semibold uppercase tracking-[.18em] text-blue-100">Digital service platform</p></div>
                </div>
                <span className="hidden items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3 py-2 text-[10px] font-semibold text-blue-50 sm:inline-flex"><span className="size-1.5 rounded-full bg-emerald-300" />SECURE WORKSPACE</span>
              </div>

              <div className="mt-8 max-w-lg sm:mt-12 lg:mt-16">
                <p className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3 py-1.5 text-[10px] font-bold uppercase tracking-[.18em] text-blue-50 backdrop-blur">Universal digital queue management</p>
                <h1 className="mt-5 max-w-lg text-4xl font-black leading-[1.03] tracking-[-.045em] sm:text-5xl lg:text-[3.4rem]">Your time matters.<br /><span className="text-cyan-200">Your queue, simplified.</span></h1>
                <p className="mt-5 max-w-md text-sm leading-7 text-blue-100 sm:text-base">Access services, manage queue tokens, and follow live progress through one clear digital workspace.</p>
              </div>

              <div className="mt-7 flex flex-wrap gap-2">
                {["Live token updates", "Smarter queue flow", "Built for every role"].map((item) => <span key={item} className="rounded-full border border-white/15 bg-white/10 px-3 py-1.5 text-[10px] font-semibold text-white/90 backdrop-blur">✦ {item}</span>)}
              </div>
            </div>

            <div className="mt-8 rounded-2xl border border-white/15 bg-[#0b1b63]/35 p-4 shadow-2xl shadow-blue-950/20 backdrop-blur-xl sm:p-5">
              <div className="flex items-center justify-between gap-4">
                <div><p className="text-[10px] font-semibold uppercase tracking-[.16em] text-blue-200">One connected workspace</p><p className="mt-1 text-sm font-bold">From check-in to service</p></div>
                <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-cyan-300/15 text-lg text-cyan-100" aria-hidden="true">↗</span>
              </div>
              <div className="mt-4 grid grid-cols-3 gap-2 text-[10px] font-semibold">
                {["Join", "Track", "Serve"].map((step, index) => <div key={step} className="rounded-xl border border-white/10 bg-white/5 px-2 py-2.5 text-center"><span className="mr-1 text-cyan-200">0{index + 1}</span>{step}</div>)}
              </div>
              <p className="mt-4 text-[10px] text-blue-200">© 2026 QueueEase · All rights reserved</p>
            </div>
          </section>

          <section className="qe-login-form-panel flex items-center justify-center px-5 py-8 sm:px-10 sm:py-12 lg:px-14">
            <div className="qe-login-content w-full max-w-[440px]">
            <div className="qe-login-topline mb-8 flex items-center justify-between gap-3">
              <span className="inline-flex items-center gap-2 rounded-full border border-emerald-100 bg-emerald-50 px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-emerald-700"><span className="size-1.5 rounded-full bg-emerald-500" />Secure sign-in</span>
              <span className="text-[10px] font-medium text-slate-400">QueueEase Workspace</span>
            </div>
            <div className="qe-login-intro mb-7 text-left">
              <p className="text-[10px] font-bold uppercase tracking-[.2em] text-blue-600">Welcome to QueueEase</p>
              <h2 className="mt-2 text-3xl font-black tracking-tight text-ink sm:text-[2.1rem]">
                {isRegister ? "Create an account" : "Welcome back"}
              </h2>

              <p className="mt-2 text-sm leading-6 text-slate-500">
                {isRegister
                  ? "Enter your details to create your visitor account."
                  : "Sign in to access your digital queue portal."}
              </p>
              <p className="mt-3 text-sm text-slate-600">
                Represent a college or organization?{" "}
                <Link to="/register-organization" className="font-semibold text-blue-700 hover:underline focus-visible:rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500">
                  Send us an inquiry
                </Link>
              </p>
            </div>

            <div className="qe-login-options">
            <fieldset className="qe-login-roles mb-6">
              <legend className="mb-2 block text-sm font-semibold text-slate-700">
                {isRegister ? "Create account as" : "Sign in as"}
              </legend>
              <div className="grid grid-cols-3 gap-2" role="group" aria-label={isRegister ? "Choose account type" : "Choose your role"}>
                {[
                  ["visitor", "Visitor"],
                  ["staff", "Staff"],
                  ["admin", "Admin"],
                ].map(([role, label]) => (
                  <button
                    key={role}
                    type="button"
                    onClick={() => {
                      if (isRegister && role !== "visitor") return;
                      setSelectedRole(role);
                      setMessage("");
                    }}
                    aria-pressed={selectedRole === role}
                    aria-disabled={isRegister && role !== "visitor"}
                    disabled={isSubmitting || (isRegister && role !== "visitor")}
                    title={isRegister && role !== "visitor" ? "Admin and staff accounts are provisioned by an administrator." : undefined}
                    className={`min-h-11 rounded-xl border px-3 py-2.5 text-sm font-semibold transition ${selectedRole === role
                      ? "border-blue-600 bg-blue-50 text-blue-700 shadow-sm"
                      : "border-slate-200 bg-white text-slate-600 hover:border-blue-300 hover:bg-slate-50"
                      } disabled:cursor-not-allowed disabled:opacity-45`}
                  >
                    {label}
                  </button>
                ))}
              </div>
              {isRegister && (
                <p className="mt-2 text-xs leading-5 text-slate-500">
                  Visitor accounts can register here. Admin and staff accounts are created by authorized administrators and cannot be self-assigned.
                </p>
              )}
            </fieldset>

            <div className="qe-login-tabs mb-7 grid grid-cols-2 rounded-xl border border-slate-100 bg-slate-100 p-1">
              <button
                type="button"
                onClick={() => changeMode("login")}
                disabled={isSubmitting}
                className={`rounded-lg px-4 py-2.5 text-sm font-semibold transition ${!isRegister
                  ? "bg-white text-blue-700 shadow-sm ring-1 ring-slate-200/80"
                  : "text-slate-500 hover:text-slate-800"
                  }`}
              >
                Login
              </button>

              <button
                type="button"
                onClick={() => changeMode("register")}
                disabled={isSubmitting}
                className={`rounded-lg px-4 py-2.5 text-sm font-semibold transition ${isRegister
                  ? "bg-white text-blue-700 shadow-sm ring-1 ring-slate-200/80"
                  : "text-slate-500 hover:text-slate-800"
                  }`}
              >
                Register
              </button>
            </div>
            </div>

            {visibleMessage && (
              <div
                role="alert"
                className={`qe-login-message mb-5 rounded-xl border p-4 text-sm leading-6 ${visibleMessageType === "error"
                  ? "border-red-200 bg-red-50 text-red-800"
                  : visibleMessageType === "success"
                    ? "border-green-200 bg-green-50 text-green-800"
                    : "border-blue-200 bg-blue-50 text-blue-800"
                  }`}
              >
                {visibleMessage}
              </div>
            )}

            <form onSubmit={handleSubmit} className="qe-login-fields space-y-5">
              {isRegister && (
                <div className="qe-login-field">
                  <label
                    htmlFor="fullName"
                    className="mb-2 block text-sm font-semibold text-slate-700"
                  >
                    Full name
                  </label>

                  <input
                    id="fullName"
                    type="text"
                    value={fullName}
                    onChange={(event) => setFullName(event.target.value)}
                    placeholder="Enter your full name"
                    required
                    autoComplete="name"
                    maxLength={100}
                    disabled={isSubmitting}
                    className="w-full rounded-xl border border-slate-200 px-4 py-3 outline-none transition placeholder:text-slate-400 focus:border-blue-500 focus:ring-2 focus:ring-blue-100 disabled:opacity-60"
                  />
                </div>
              )}

              <div className="qe-login-field">
                <label
                  htmlFor="email"
                  className="mb-2 block text-sm font-semibold text-slate-700"
                >
                  Email address
                </label>

                <input
                  id="email"
                  type="email"
                  value={email}
                  onChange={(event) => {
                    setEmail(event.target.value);
                    setMessage("");
                  }}
                  placeholder="name@example.com"
                  required
                  autoComplete="email"
                  maxLength={254}
                  disabled={isSubmitting}
                  className="w-full rounded-xl border border-slate-200 px-4 py-3 outline-none transition placeholder:text-slate-400 focus:border-blue-500 focus:ring-2 focus:ring-blue-100 disabled:opacity-60"
                />
              </div>

              {isRegister && (
                <div className="qe-login-captcha rounded-2xl border border-slate-200 bg-slate-50 p-4">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <p className="text-sm font-semibold">Security check</p>
                      <p className="mt-1 text-xs text-slate-500">Enter the 6 characters shown below. The challenge expires in 5 minutes.</p>
                    </div>
                    <button type="button" onClick={() => void refreshCaptcha()} disabled={captchaLoading || isSubmitting} className="text-xs font-semibold text-blue-700 disabled:opacity-50">New code</button>
                  </div>
                  <div className="mt-3 flex min-h-[72px] items-center justify-center overflow-hidden rounded-xl border border-dashed border-slate-300 bg-white px-4 py-2">
                    {captchaLoading ? <span role="status" className="text-sm text-slate-500">Loading CAPTCHA…</span> : captcha.challenge ? <img src={captcha.challenge} alt="CAPTCHA image. Enter the six letters and numbers shown." className="h-[72px] w-[250px] max-w-full select-none" draggable="false" /> : <span className="text-sm text-slate-500">CAPTCHA unavailable</span>}
                  </div>
                    <label htmlFor="registerCaptcha" className="mt-3 block text-sm font-semibold">Enter characters<input id="registerCaptcha" type="text" inputMode="text" autoCapitalize="characters" autoCorrect="off" spellCheck="false" pattern="[A-HJ-NP-Z2-9]{6}" value={captchaAnswer} onChange={(event) => setCaptchaAnswer(event.target.value.toUpperCase().replace(/[^A-HJ-NP-Z2-9]/g, "").slice(0, 6))} required minLength={6} maxLength={6} autoComplete="off" disabled={isSubmitting || captchaLoading || !captcha.challengeId} className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-4 py-3 font-mono tracking-[0.3em] uppercase" /></label>
                </div>
              )}

              <div className="qe-login-field">
                <label
                  htmlFor="password"
                  className="mb-2 block text-sm font-semibold text-slate-700"
                >
                  Password
                </label>

                <div className="relative">
                  <input
                    id="password"
                    type={showPassword ? "text" : "password"}
                    value={password}
                    onChange={(event) => {
                      setPassword(event.target.value);
                      setMessage("");
                    }}
                    placeholder={
                      isRegister
                        ? "Create a password (8+ characters)"
                        : "Enter your password"
                    }
                    required
                    minLength={isRegister ? 8 : 1}
                    autoComplete={
                      isRegister ? "new-password" : "current-password"
                    }
                    disabled={isSubmitting}
                    className="w-full rounded-xl border border-slate-200 px-4 py-3 pr-20 outline-none transition placeholder:text-slate-400 focus:border-blue-500 focus:ring-2 focus:ring-blue-100 disabled:opacity-60"
                  />

                  <button
                    type="button"
                    onClick={() => setShowPassword((visible) => !visible)}
                    disabled={isSubmitting}
                    className="absolute right-3 top-1/2 -translate-y-1/2 rounded-md px-2 py-1 text-xs font-semibold text-blue-700 hover:bg-blue-50 disabled:opacity-60"
                  >
                    {showPassword ? "Hide" : "Show"}
                  </button>
                </div>

                {isRegister && (
                  <p className="mt-2 text-xs text-slate-500">
                    Use at least 8 characters. Passwords are limited to 72 bytes.
                  </p>
                )}
              </div>

              {!isRegister && (
                <div className="qe-login-remember flex items-center justify-between gap-3 text-sm">
                  <label className="flex items-center gap-2 text-slate-600">
                    <input
                      type="checkbox"
                      checked={rememberMe}
                      onChange={(event) => setRememberMe(event.target.checked)}
                      className="h-4 w-4 rounded border-slate-300 accent-blue-600"
                    />
                    Keep me signed in for 30 days
                  </label>

                  <button
                    type="button"
                    onClick={handleForgotPassword}
                    disabled={isSubmitting}
                    className="font-medium text-blue-700 hover:underline disabled:opacity-60"
                  >
                    Forgot password?
                  </button>
                </div>
              )}

              <button
                type="submit"
                disabled={isSubmitting || (isRegister && (!captcha.challengeId || !captchaAnswer.trim() || captchaLoading))}
                className="qe-login-submit inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 px-5 py-3.5 font-bold text-white shadow-lg shadow-blue-900/15 transition hover:-translate-y-0.5 hover:shadow-blue-900/25 focus:outline-none focus:ring-2 focus:ring-blue-300 focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {isSubmitting
                  ? "Please wait..."
                  : isRegister
                    ? "Create Account"
                    : "Login"}
              </button>
            </form>

            <div className="qe-login-create-account mt-7 text-center text-sm text-slate-500">
              {isRegister
                ? "Already have an account?"
                : "New to QueueEase?"}{" "}

              <button
                type="button"
                onClick={() =>
                  changeMode(isRegister ? "login" : "register")
                }
                disabled={isSubmitting}
                className="font-semibold text-blue-700 hover:underline disabled:opacity-60"
              >
                {isRegister ? "Login" : "Create an account"}
              </button>
            </div>

            {!isRegister && (
              <p className="qe-login-admin-link mt-5 text-center text-xs text-slate-500">
                Platform administrators: <Link className="font-semibold text-blue-700 hover:underline" to="/platform-admin/access">Open the private admin gateway</Link>
              </p>
            )}
            <div className="qe-login-footer mt-8 border-t border-slate-100 pt-4 text-center text-[10px] text-slate-400">
              QueueEase · Secure access for visitors, staff, and administrators
            </div>
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}

export default LoginPage;
