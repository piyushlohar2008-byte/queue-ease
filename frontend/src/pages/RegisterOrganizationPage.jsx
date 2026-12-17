
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { submitOrganizationInquiry } from "../services/api";
import { getCaptchaChallenge } from "../services/auth";
import QueueEaseMark from "../components/QueueEaseMark";

const sectors = [
  "Colleges",
  "Hospitals",
  "Banks",
  "Government Offices",
  "Other Services",
];

function RegisterOrganizationPage() {
  const [formData, setFormData] = useState({
    organizationName: "",
    sector: "",
    description: "",
    address: "",
    contactPerson: "",
    email: "",
    phone: "",
  });

  const [submitted, setSubmitted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const [captcha, setCaptcha] = useState({ challengeId: "", challenge: "" });
  const [captchaAnswer, setCaptchaAnswer] = useState("");
  const [captchaLoading, setCaptchaLoading] = useState(true);

  const refreshCaptcha = async () => {
    setCaptchaLoading(true);
    setCaptchaAnswer("");
    try {
      const result = await getCaptchaChallenge();
      if (result.success) setCaptcha({ challengeId: result.challengeId, challenge: result.challenge });
      else {
        setCaptcha({ challengeId: "", challenge: "" });
        setSubmitError(result.message || "Unable to load the CAPTCHA.");
      }
    } finally {
      setCaptchaLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    getCaptchaChallenge().then((result) => {
      if (!active) return;
      if (result.success) setCaptcha({ challengeId: result.challengeId, challenge: result.challenge });
      else {
        setCaptcha({ challengeId: "", challenge: "" });
        setSubmitError(result.message || "Unable to load the CAPTCHA.");
      }
      setCaptchaLoading(false);
    });
    return () => { active = false; };
  }, []);

  const handleChange = (event) => {
    const { name, value } = event.target;

    setFormData((previous) => ({
      ...previous,
      [name]: value,
    }));

    setSubmitted(false);
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setSubmitting(true);
    setSubmitError("");
    try {
      await submitOrganizationInquiry({ ...formData, challengeId: captcha.challengeId, captchaAnswer });
      setSubmitted(true);
    } catch (error) {
      setSubmitError(error.message || "We could not send your inquiry right now. Please try again.");
      await refreshCaptcha();
    } finally {
      setSubmitting(false);
    }
  };

  const inputClass =
    "w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-blue-500 focus:ring-2 focus:ring-blue-100";

  const labelClass = "mb-2 block text-sm font-semibold text-slate-700";

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800">
      <header className="qe-inquiry-header border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-5 py-4 sm:px-8">
          <div className="flex items-center gap-2" aria-label="QueueEase">
            <QueueEaseMark />
            <span className="text-xl font-bold tracking-tight text-slate-900">
              Queue<span className="text-blue-600">Ease</span>
            </span>
          </div>

          <Link
            to="/login"
            className="text-sm font-medium text-slate-600 transition hover:text-blue-600"
          >
            Back to login
          </Link>
        </div>
      </header>

      <main id="main-content" className="qe-inquiry-main mx-auto max-w-3xl px-4 py-8 sm:px-6 sm:py-12 lg:px-8 lg:py-14">
        <div className="mb-8 text-center">
          <p className="text-sm font-semibold uppercase tracking-wider text-blue-600">
            Organization Onboarding
          </p>
          <h1 className="mt-2 text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">
            Register Your Organization
          </h1>
          <p className="mx-auto mt-3 max-w-2xl text-slate-600">
            Bring your services to QueueEase and make queue management simpler
            for your visitors and staff.
          </p>
        </div>

        {submitted ? (
          <section
            role="status"
            className="rounded-3xl border border-emerald-200 bg-white p-7 text-center shadow-sm sm:p-10"
          >
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-emerald-100 text-3xl text-emerald-700">
              ✓
            </div>

            <p className="mt-6 text-sm font-semibold uppercase tracking-wider text-emerald-700">
              Inquiry sent
            </p>

            <h2 className="mt-2 text-2xl font-bold text-slate-900">
              Platform administrators have received your request
            </h2>

            <p className="mx-auto mt-3 max-w-lg leading-7 text-slate-600">
              Your inquiry for{" "}
              <strong>{formData.organizationName}</strong> has been submitted
              to the QueueEase platform administrators. They can reply directly
              to <strong>{formData.email}</strong> to discuss onboarding.
            </p>

            <div className="mt-7 flex flex-col justify-center gap-3 sm:flex-row">
              <button
                type="button"
                onClick={() => {
                  setFormData({
                    organizationName: "",
                    sector: "",
                    description: "",
                    address: "",
                    contactPerson: "",
                    email: "",
                    phone: "",
                  });
                  setSubmitted(false);
                  void refreshCaptcha();
                }}
                className="rounded-xl border border-slate-200 px-5 py-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
              >
                Register Another
              </button>

              <Link
                to="/login"
                className="rounded-xl bg-blue-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-blue-700"
              >
                Back to login
              </Link>
            </div>
          </section>
        ) : (
          <form
            onSubmit={handleSubmit}
            className="space-y-7 rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:space-y-8 sm:p-8"
          >
            <section>
              <div className="mb-5">
                <h2 className="text-lg font-bold text-slate-900">
                  Organization Details
                </h2>
                <p className="mt-1 text-sm text-slate-500">
                  Provide the basic information about your organization.
                </p>
              </div>

              <div className="grid gap-5 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label htmlFor="organizationName" className={labelClass}>
                    Organization name *
                  </label>
                  <input
                    id="organizationName"
                    name="organizationName"
                    value={formData.organizationName}
                    onChange={handleChange}
                    placeholder="e.g. ABC College"
                    required
                    className={inputClass}
                  />
                </div>

                <div>
                  <label htmlFor="sector" className={labelClass}>
                    Sector *
                  </label>
                  <select
                    id="sector"
                    name="sector"
                    value={formData.sector}
                    onChange={handleChange}
                    required
                    className={inputClass}
                  >
                    <option value="">Select a sector</option>
                    {sectors.map((sector) => (
                      <option key={sector} value={sector}>
                        {sector}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="phone" className={labelClass}>
                    Contact number *
                  </label>
                  <input
                    id="phone"
                    name="phone"
                    type="tel"
                    value={formData.phone}
                    onChange={handleChange}
                    placeholder="Enter contact number"
                    pattern="[0-9+\-\s()]{7,20}"
                    title="Enter a valid contact number."
                    required
                    className={inputClass}
                  />
                </div>

                <div className="sm:col-span-2">
                  <label htmlFor="address" className={labelClass}>
                    Organization address *
                  </label>
                  <textarea
                    id="address"
                    name="address"
                    value={formData.address}
                    onChange={handleChange}
                    placeholder="Street, city, state, postal code"
                    rows={3}
                    required
                    className={`${inputClass} resize-y`}
                  />
                </div>

                <div className="sm:col-span-2">
                  <label htmlFor="description" className={labelClass}>
                    Organization description *
                  </label>
                  <textarea
                    id="description"
                    name="description"
                    value={formData.description}
                    onChange={handleChange}
                    placeholder="Briefly describe your organization and its queue management needs."
                    rows={4}
                    required
                    className={`${inputClass} resize-y`}
                  />
                </div>
              </div>
            </section>

            <div className="border-t border-slate-100" />

            <section>
              <div className="mb-5">
                <h2 className="text-lg font-bold text-slate-900">
                  Contact Person
                </h2>
                <p className="mt-1 text-sm text-slate-500">
                  Add the details of the person responsible for this
                  registration.
                </p>
              </div>

              <div className="grid gap-5 sm:grid-cols-2">
                <div>
                  <label htmlFor="contactPerson" className={labelClass}>
                    Full name *
                  </label>
                  <input
                    id="contactPerson"
                    name="contactPerson"
                    value={formData.contactPerson}
                    onChange={handleChange}
                    placeholder="Contact person's name"
                    required
                    className={inputClass}
                  />
                </div>

                <div>
                  <label htmlFor="email" className={labelClass}>
                    Email address *
                  </label>
                  <input
                    id="email"
                    name="email"
                    type="email"
                    value={formData.email}
                    onChange={handleChange}
                    placeholder="name@organization.com"
                    required
                    className={inputClass}
                  />
                </div>
              </div>
            </section>

            <section className="rounded-2xl border border-slate-200 bg-slate-50 p-4" aria-labelledby="organization-captcha-heading">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h2 id="organization-captcha-heading" className="text-sm font-semibold text-slate-800">Security check</h2>
                  <p className="mt-1 text-xs text-slate-500">Enter the 6 characters shown. The challenge expires in 5 minutes.</p>
                </div>
                <button type="button" onClick={() => void refreshCaptcha()} disabled={captchaLoading || submitting} className="shrink-0 text-sm font-semibold text-blue-700 hover:underline disabled:opacity-50">{captchaLoading ? "Loading…" : "New code"}</button>
              </div>
              <div className="mt-3 flex min-h-[72px] items-center justify-center overflow-hidden rounded-xl border border-dashed border-slate-300 bg-white px-4 py-2">
                {captchaLoading ? <span role="status" className="text-sm text-slate-500">Loading CAPTCHA…</span> : captcha.challenge ? <img src={captcha.challenge} alt="CAPTCHA image. Enter the six letters and numbers shown." className="h-[72px] w-[250px] max-w-full select-none" draggable="false" /> : <span className="text-sm text-slate-500">CAPTCHA unavailable. Select New code to retry.</span>}
              </div>
              <label htmlFor="organizationCaptcha" className="mt-3 block text-sm font-semibold text-slate-700">Enter characters<input id="organizationCaptcha" type="text" inputMode="text" autoCapitalize="characters" autoCorrect="off" spellCheck="false" pattern="[A-HJ-NP-Z2-9]{6}" value={captchaAnswer} onChange={(event) => setCaptchaAnswer(event.target.value.toUpperCase().replace(/[^A-HJ-NP-Z2-9]/g, "").slice(0, 6))} required minLength={6} maxLength={6} autoComplete="off" disabled={submitting || captchaLoading || !captcha.challengeId} className={`${inputClass} mt-1.5 font-mono tracking-[0.3em] uppercase`} /></label>
            </section>

            {submitError && <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm leading-6 text-rose-800">{submitError}</p>}

            <button
              type="submit"
              disabled={submitting || captchaLoading || !captcha.challengeId || captchaAnswer.length !== 6}
              className="w-full rounded-xl bg-blue-600 px-5 py-3.5 font-semibold text-white transition hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-300 focus:ring-offset-2 disabled:cursor-wait disabled:opacity-70"
            >
              {submitting ? "Sending inquiry…" : "Send Inquiry to QueueEase"}
            </button>
          </form>
        )}
      </main>
    </div>
  );
}

export default RegisterOrganizationPage;
