import { Link } from "react-router-dom";

function HomePage() {
  return (
    <div className="min-h-screen bg-white text-slate-900">
      {/* Navigation */}

      <main id="main-content">
        {/* Hero */}
        <section className="relative overflow-hidden bg-slate-950">
          <div className="absolute -right-32 -top-40 h-96 w-96 rounded-full bg-blue-500/20 blur-3xl" />
          <div className="absolute -bottom-48 left-1/3 h-96 w-96 rounded-full bg-indigo-500/20 blur-3xl" />

          <div className="relative mx-auto grid max-w-7xl items-center gap-12 px-4 py-16 sm:px-6 md:grid-cols-2 md:py-28">
            <div>
              <span className="mb-6 inline-flex items-center gap-2 rounded-full border border-blue-400/30 bg-blue-400/10 px-4 py-2 text-sm font-medium text-blue-200">
                <span className="h-2 w-2 rounded-full bg-emerald-400" />
                A smarter way to manage queues
              </span>

              <h1 className="max-w-2xl text-4xl font-bold leading-tight tracking-tight text-white sm:text-5xl md:text-6xl">
                Skip the wait.
                <br />
                <span className="text-blue-400">Not your turn.</span>
              </h1>

              <p className="mt-6 max-w-xl text-base leading-8 text-slate-300 sm:text-lg">
                One universal digital queue platform for colleges,
                hospitals, banks, government offices and more.
                Get your token and follow your queue digitally.
              </p>

              <div className="mt-5 flex items-center gap-2 text-sm text-slate-300">
                <span className="h-2.5 w-2.5 rounded-full bg-emerald-400" />
                Frontend demo mode
              </div>

              <div className="mt-9 flex flex-wrap gap-3">
                <Link
                  to="/visitor"
                  className="inline-flex items-center gap-3 rounded-xl bg-blue-600 px-6 py-3.5 font-semibold text-white shadow-lg transition hover:-translate-y-0.5 hover:bg-blue-500"
                >
                  Explore Organizations <span aria-hidden="true">→</span>
                </Link>

                
              </div>

              <p className="mt-5 text-sm text-slate-400">
                Simple access · Queue visibility · Less uncertainty
              </p>
            </div>

            {/* Illustrative queue preview */}
            <div className="mx-auto w-full max-w-md">
              <div className="rounded-2xl border border-white/10 bg-white/5 p-4 shadow-2xl backdrop-blur sm:p-5">
                <div className="flex items-center justify-between border-b border-white/10 pb-4">
                  <div>
                    <p className="text-sm text-slate-400">ABC College</p>
                    <h2 className="mt-1 text-lg font-semibold text-white">
                      Admission Desk
                    </h2>
                  </div>
                  <span className="rounded-full bg-emerald-400/10 px-3 py-1 text-xs font-semibold text-emerald-300">
                    Queue preview
                  </span>
                </div>

                <div className="my-5 rounded-xl bg-white p-6 text-center">
                  <p className="text-sm font-medium text-slate-500">
                    Sample token
                  </p>
                  <p className="my-2 text-5xl font-bold tracking-wider text-slate-900 sm:text-6xl">
                    A012
                  </p>
                  <span className="inline-flex rounded-full bg-blue-50 px-3 py-1 text-sm font-medium text-blue-700">
                    Waiting
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="rounded-xl bg-white/5 p-4">
                    <p className="text-sm text-slate-400">Now serving</p>
                    <p className="mt-2 text-2xl font-bold text-white">A007</p>
                  </div>
                  <div className="rounded-xl bg-white/5 p-4">
                    <p className="text-sm text-slate-400">People ahead</p>
                    <p className="mt-2 text-2xl font-bold text-white">5</p>
                  </div>
                </div>

                <div className="mt-4 flex items-center gap-3 rounded-xl bg-blue-500/10 p-3 text-sm text-blue-200">
                  <span className="text-xl">◷</span>
                  <span>Follow your queue without standing in line.</span>
                </div>

                <p className="mt-3 text-center text-xs text-slate-500">
                  Illustrative preview — not live queue data
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* About */}
        <section id="about" className="bg-white px-4 py-16 sm:px-6 sm:py-20">
          <div className="mx-auto grid max-w-7xl gap-10 md:grid-cols-2 md:items-center">
            <div>
              <span className="text-sm font-semibold uppercase tracking-widest text-blue-600">
                About QueueEase
              </span>
              <h2 className="mt-3 text-3xl font-bold tracking-tight sm:text-4xl">
                Queue management, made simpler.
              </h2>
              <p className="mt-5 leading-8 text-slate-600">
                QueueEase helps organizations manage service
                queues through configurable services, digital tokens
                and queue visibility. Visitors can follow their token
                status while staff manage queues through a dedicated
                interface.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-4">
              {[
                ["01", "Choose a service"],
                ["02", "Receive a token"],
                ["03", "Track your queue"],
                ["04", "Attend when called"],
              ].map(([number, label]) => (
                <div
                  key={number}
                  className="rounded-xl border border-slate-200 bg-slate-50 p-4 sm:p-5"
                >
                  <span className="text-sm font-bold text-blue-600">
                    {number}
                  </span>
                  <p className="mt-3 font-semibold">{label}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* How it works */}
        <section
          id="how-it-works"
          className="mx-auto max-w-7xl px-4 py-16 sm:px-6 sm:py-20"
        >
          <div className="text-center">
            <span className="text-sm font-semibold uppercase tracking-widest text-blue-600">
              The process
            </span>
            <h2 className="mt-3 text-3xl font-bold tracking-tight sm:text-4xl">
              How it works
            </h2>
          </div>

          <div className="mt-12 grid gap-10 md:grid-cols-3">
            {[
              [
                "01",
                "Select",
                "Choose an organization and the service you need.",
              ],
              [
                "02",
                "Get your token",
                "Receive a digital token for the selected queue.",
              ],
              [
                "03",
                "Track and attend",
                "Monitor queue progress and attend when called.",
              ],
            ].map(([number, title, description]) => (
              <div key={number} className="text-center">
                <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-blue-600 text-lg font-bold text-white">
                  {number}
                </div>
                <h3 className="mt-5 text-lg font-semibold">{title}</h3>
                <p className="mx-auto mt-2 max-w-xs text-sm leading-6 text-slate-600">
                  {description}
                </p>
              </div>
            ))}
          </div>

          <div className="mt-12 text-center">
            <Link
              to="/visitor"
              className="inline-flex rounded-xl bg-blue-600 px-6 py-3 font-semibold text-white transition hover:bg-blue-700"
            >
              Get Started <span className="ml-2">→</span>
            </Link>
          </div>
        </section>

        {/* Organization Registration CTA */}
        <section className="px-4 pb-16 sm:px-6 sm:pb-20">
          <div className="mx-auto max-w-6xl overflow-hidden rounded-3xl bg-blue-50 px-6 py-10 text-center sm:px-10 sm:py-14">
            <span className="inline-flex rounded-full bg-blue-100 px-4 py-2 text-sm font-semibold text-blue-700">
              For Service Providers
            </span>

            <h2 className="mx-auto mt-5 max-w-2xl text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
              Bring your organization to QueueEase
            </h2>

            <p className="mx-auto mt-4 max-w-2xl leading-7 text-slate-600">
              Simplify queue management for your visitors and staff with
              digital tokens, service queues, and queue visibility.
            </p>
          </div>
        </section>
      </main>

      {/* Professional footer: visible only above 500px */}
      <footer className="hidden min-[501px]:block bg-slate-950 px-5 py-10 text-white sm:px-6 sm:py-12">
        <div className="mx-auto max-w-7xl">
          <div className="flex flex-col justify-between gap-8 min-[700px]:flex-row min-[700px]:items-center">
            <div className="max-w-md">
              <Link to="/" className="inline-flex items-center gap-2">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-600 text-base font-bold text-white">
                  Q
                </span>
                <span className="text-xl font-bold tracking-tight text-white">
                  QueueEase
                </span>
              </Link>

              <p className="mt-3 text-sm leading-6 text-slate-400">
                Universal Digital Queue Management System
              </p>
              <p className="mt-1 text-sm text-slate-500">
                Smarter queue management. Better experiences.
              </p>
            </div>

            <nav
              aria-label="Footer navigation"
              className="flex flex-wrap items-center gap-x-7 gap-y-3 text-sm"
            >
              <a
                href="#about"
                className="text-slate-300 transition hover:text-white"
              >
                About
              </a>
              <a
                href="#how-it-works"
                className="text-slate-300 transition hover:text-white"
              >
                How It Works
              </a>
            </nav>
          </div>

          <div className="mt-8 border-t border-white/10 pt-5">
            <p className="text-xs text-slate-500">
              © {new Date().getFullYear()} QueueEase. All rights reserved.
            </p>
          </div>
        </div>
      </footer>
    </div>
  );
}

export default HomePage;
