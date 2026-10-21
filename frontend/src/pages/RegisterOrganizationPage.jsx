
import { useState } from "react";
import { Link } from "react-router-dom";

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
    services: "",
  });

  const [submitted, setSubmitted] = useState(false);

  const handleChange = (event) => {
    const { name, value } = event.target;

    setFormData((previous) => ({
      ...previous,
      [name]: value,
    }));

    setSubmitted(false);
  };

  const handleSubmit = (event) => {
    event.preventDefault();
    setSubmitted(true);
  };

  const inputClass =
    "w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-blue-500 focus:ring-2 focus:ring-blue-100";

  const labelClass = "mb-2 block text-sm font-semibold text-slate-700";

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-5 py-4 sm:px-8">
          <Link to="/" className="flex items-center gap-2">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-600 text-xl font-bold text-white">
              Q
            </span>
            <span className="text-xl font-bold tracking-tight text-slate-900">
              Queue<span className="text-blue-600">Ease</span>
            </span>
          </Link>

          <Link
            to="/"
            className="text-sm font-medium text-slate-600 transition hover:text-blue-600"
          >
            Back to Home
          </Link>
        </div>
      </header>

      <main id="main-content" className="mx-auto max-w-4xl px-5 py-10 sm:px-8 sm:py-14">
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
              Demo submission complete
            </p>

            <h2 className="mt-2 text-2xl font-bold text-slate-900">
              Organization details received
            </h2>

            <p className="mx-auto mt-3 max-w-lg leading-7 text-slate-600">
              Your demo registration for{" "}
              <strong>{formData.organizationName}</strong> has been submitted
              on this page. No information has been sent to a server or saved
              as a real registration.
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
                    services: "",
                  });
                  setSubmitted(false);
                }}
                className="rounded-xl border border-slate-200 px-5 py-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
              >
                Register Another
              </button>

              <Link
                to="/"
                className="rounded-xl bg-blue-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-blue-700"
              >
                Back to Home
              </Link>
            </div>
          </section>
        ) : (
          <form
            onSubmit={handleSubmit}
            className="space-y-8 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm sm:p-9"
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
                    placeholder="Briefly describe your organization and its services."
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

            <div className="border-t border-slate-100" />

            <section>
              <div className="mb-5">
                <h2 className="text-lg font-bold text-slate-900">
                  Services Offered
                </h2>
                <p className="mt-1 text-sm text-slate-500">
                  List the services for which visitors may need a queue token.
                  Enter one service per line.
                </p>
              </div>

              <label htmlFor="services" className={labelClass}>
                Service names *
              </label>
              <textarea
                id="services"
                name="services"
                value={formData.services}
                onChange={handleChange}
                placeholder={"Admissions\nAccounts Section\nExamination Section"}
                rows={5}
                required
                className={`${inputClass} resize-y`}
              />

              <p className="mt-2 text-xs text-slate-500">
                Example: Admissions, Accounts Section, Examination Section.
              </p>
            </section>

            <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm leading-6 text-amber-800">
              <strong>Demo notice:</strong> This form is for frontend
              demonstration only. Registration review, approval, and saving
              organization details will be implemented later.
            </div>

            <button
              type="submit"
              className="w-full rounded-xl bg-blue-600 px-5 py-3.5 font-semibold text-white transition hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-300 focus:ring-offset-2"
            >
              Submit Organization Details
            </button>
          </form>
        )}
      </main>
    </div>
  );
}

export default RegisterOrganizationPage;
