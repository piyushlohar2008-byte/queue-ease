import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import Swal from "sweetalert2";
import { getCaptchaChallenge, loginUser, registerUser } from "../services/auth";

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
    <div className="min-h-screen bg-slate-50 text-slate-800">


      <main className="flex min-h-screen items-center justify-center px-5 py-10">
        <div className="grid w-full max-w-5xl overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-lg lg:grid-cols-2">
          <section className="hidden flex-col justify-between bg-blue-700 p-10 text-white lg:flex">
            <div>
              <div className="mb-10 flex h-14 w-14 items-center justify-center rounded-2xl bg-white/15 text-3xl font-bold">
                Q
              </div>

              <p className="text-sm font-semibold uppercase tracking-widest text-blue-100">
                Universal Digital Queue Management
              </p>

              <h1 className="mt-4 text-4xl font-bold leading-tight">
                Your time matters. Your queue, simplified.
              </h1>

              <p className="mt-5 leading-7 text-blue-100">
                Access services, manage queue tokens, and monitor queue
                activity through one convenient digital platform.
              </p>
            </div>

            <div className="rounded-2xl border border-white/20 bg-white/10 p-5">
              <p className="text-sm leading-6 text-blue-50">
                “A simpler way to join, track, and manage queues.”
              </p>

              <p className="mt-3 text-xs font-semibold uppercase tracking-wider text-blue-200">
                QueueEase
              </p>
            </div>
          </section>

          <section className="p-6 sm:p-10">
            <div className="mb-8 text-center lg:text-left">
              <p className="text-sm font-semibold uppercase tracking-wider text-blue-600">
                Welcome to QueueEase
              </p>

              <h2 className="mt-2 text-3xl font-bold text-slate-900">
                {isRegister ? "Create an account" : "Welcome back"}
              </h2>

              <p className="mt-2 text-sm text-slate-500">
                {isRegister
                  ? "Enter your details to create your visitor account."
                  : "Sign in to access your digital queue portal."}
              </p>
            </div>

            <fieldset className="mb-6">
              <legend className="mb-2 block text-sm font-semibold text-slate-700">
                {isRegister ? "Create account as" : "Sign in as"}
              </legend>
              <div className="grid grid-cols-3 gap-2" role="group" aria-label={isRegister ? "Choose account type" : "Choose your role"}>
                {[
                  ["visitor", "Visitor"],
                  ["admin", "Admin"],
                  ["staff", "Staff"],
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
                    className={`rounded-xl border px-3 py-2.5 text-sm font-semibold transition ${selectedRole === role
                      ? "border-blue-600 bg-blue-50 text-blue-700"
                      : "border-slate-200 bg-white text-slate-600 hover:border-blue-300"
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

            <div className="mb-7 grid grid-cols-2 rounded-xl bg-slate-100 p-1">
              <button
                type="button"
                onClick={() => changeMode("login")}
                disabled={isSubmitting}
                className={`rounded-lg px-4 py-2.5 text-sm font-semibold transition ${!isRegister
                  ? "bg-white text-blue-700 shadow-sm"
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
                  ? "bg-white text-blue-700 shadow-sm"
                  : "text-slate-500 hover:text-slate-800"
                  }`}
              >
                Register
              </button>
            </div>

            {visibleMessage && (
              <div
                role="alert"
                className={`mb-5 rounded-xl border p-4 text-sm leading-6 ${visibleMessageType === "error"
                  ? "border-red-200 bg-red-50 text-red-800"
                  : visibleMessageType === "success"
                    ? "border-green-200 bg-green-50 text-green-800"
                    : "border-blue-200 bg-blue-50 text-blue-800"
                  }`}
              >
                {visibleMessage}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-5">
              {isRegister && (
                <div>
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

              <div>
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
                <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <p className="text-sm font-semibold">Security check</p>
                      <p className="mt-1 text-xs text-slate-500">Solve the quick math check to continue.</p>
                    </div>
                    <button type="button" onClick={() => void refreshCaptcha()} disabled={captchaLoading || isSubmitting} className="text-xs font-semibold text-blue-700 disabled:opacity-50">New code</button>
                  </div>
                  <div aria-label="CAPTCHA code" className="mt-3 select-none rounded-xl border border-dashed border-slate-300 bg-white px-4 py-3 text-center font-mono text-xl font-bold tracking-[0.35em] text-slate-800">{captchaLoading ? "Loading…" : captcha.challenge || "Unavailable"}</div>
                    <label htmlFor="registerCaptcha" className="mt-3 block text-sm font-semibold">Answer<input id="registerCaptcha" inputMode="numeric" pattern="[0-9]*" value={captchaAnswer} onChange={(event) => setCaptchaAnswer(event.target.value.replace(/\D/g, "").slice(0, 3))} required maxLength={3} autoComplete="off" disabled={isSubmitting || captchaLoading || !captcha.challengeId} className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-4 py-3 font-mono tracking-widest" /></label>
                </div>
              )}

              <div>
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
                <div className="flex items-center justify-between gap-3 text-sm">
                  <label className="flex items-center gap-2 text-slate-600">
                    <input
                      type="checkbox"
                      defaultChecked
                      className="h-4 w-4 rounded border-slate-300 accent-blue-600"
                    />
                    Remember me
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
                className="w-full rounded-xl bg-blue-600 px-5 py-3.5 font-semibold text-white transition hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-300 focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {isSubmitting
                  ? "Please wait..."
                  : isRegister
                    ? "Create Account"
                    : "Login"}
              </button>
            </form>

            <div className="mt-7 text-center text-sm text-slate-500">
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
              <p className="mt-5 text-center text-xs text-slate-500">
                Platform administrators: <Link className="font-semibold text-blue-700 hover:underline" to="/platform-admin/access">Open the private admin gateway</Link>
              </p>
            )}
          </section>
        </div>
      </main>
    </div>
  );
}

export default LoginPage;
