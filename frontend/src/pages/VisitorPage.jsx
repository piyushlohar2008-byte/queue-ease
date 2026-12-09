import { useEffect, useMemo, useState } from "react";
import Swal from "sweetalert2";
import { Link } from "react-router-dom";

import { sectorStyles } from "../data/mockData";

import {
  getMainOrganizations,
  getSubOrganizations,
  getOrganizationServices,
  createToken,
  getMyTokens,
} from "../services/api";
import useQueueRealtime from "../hooks/useQueueRealtime";

const normalizeOrganizationCategory = (value) =>
  String(value ?? "").trim().toLowerCase().replace(/s$/, "");

const getMainOrganizationStyle = (organization) => {
  const categoryNames = [organization.name, organization.sector]
    .filter(Boolean)
    .map(normalizeOrganizationCategory);
  const matchingStyle = Object.entries(sectorStyles).find(([category]) =>
    categoryNames.includes(normalizeOrganizationCategory(category))
  )?.[1];

  return (
    sectorStyles[organization.name] ||
    sectorStyles[organization.sector] ||
    matchingStyle || {
      icon: "•",
      color: "bg-slate-100 text-slate-700",
    }
  );
};

function VisitorPage() {
  // =========================================================
  // MAIN ORGANIZATION
  // =========================================================

  const [mainOrganizations, setMainOrganizations] = useState([]);
  const [selectedMainOrganization, setSelectedMainOrganization] =
    useState(null);

  const [mainOrganizationSearch, setMainOrganizationSearch] = useState("");

  const [mainOrganizationsLoading, setMainOrganizationsLoading] =
    useState(true);

  const [mainOrganizationsError, setMainOrganizationsError] = useState("");

  const [mainOrganizationsRetry, setMainOrganizationsRetry] = useState(0);

  // =========================================================
  // SUB-ORGANIZATION
  // =========================================================

  const [subOrganizations, setSubOrganizations] = useState([]);
  const [selectedSubOrganization, setSelectedSubOrganization] =
    useState(null);

  const [subOrganizationSearch, setSubOrganizationSearch] = useState("");

  const [subOrganizationsLoading, setSubOrganizationsLoading] =
    useState(false);

  const [subOrganizationsError, setSubOrganizationsError] = useState("");

  const [subOrganizationsRetry, setSubOrganizationsRetry] = useState(0);

  // =========================================================
  // SERVICES
  // =========================================================

  const [availableServices, setAvailableServices] = useState([]);
  const [selectedService, setSelectedService] = useState(null);
  const [selectedCounterId, setSelectedCounterId] = useState("");

  const [servicesLoading, setServicesLoading] = useState(false);
  const [servicesError, setServicesError] = useState("");

  const [servicesRetry, setServicesRetry] = useState(0);

  // =========================================================
  // TOKEN
  // =========================================================

  const [generatedToken, setGeneratedToken] = useState(null);
  const [generatingToken, setGeneratingToken] = useState(false);
  const [tokenGenerationError, setTokenGenerationError] = useState("");

  useEffect(() => {
    const tokenId = generatedToken?.id;
    if (!tokenId) return undefined;
    let active = true;
    let loading = false;
    const refreshEstimate = async () => {
      if (loading) return;
      loading = true;
      try {
        const activeTokens = await getMyTokens();
        if (!active) return;
        const liveToken = activeTokens.find((token) => token.id === tokenId);
        if (!liveToken) return;
        setGeneratedToken((previous) => previous?.id === tokenId ? { ...previous, ...liveToken } : previous);
      } catch {
        // Keep the last known estimate while the live stream recovers.
      } finally {
        loading = false;
      }
    };
    const fallback = window.setInterval(refreshEstimate, 15000);
    void refreshEstimate();
    return () => {
      active = false;
      window.clearInterval(fallback);
    };
  }, [generatedToken?.id]);

  useQueueRealtime(() => {
    const tokenId = generatedToken?.id;
    if (!tokenId) return;
    getMyTokens().then((activeTokens) => {
      const liveToken = activeTokens.find((token) => token.id === tokenId);
      if (!liveToken) return;
      setGeneratedToken((previous) => previous?.id === tokenId ? { ...previous, ...liveToken } : previous);
    }).catch(() => {});
  });

  // =========================================================
  // LOAD MAIN ORGANIZATIONS
  // =========================================================

  useEffect(() => {
    let isActive = true;

    const loadMainOrganizations = async () => {
      setMainOrganizationsLoading(true);
      setMainOrganizationsError("");

      try {
        const data = await getMainOrganizations();

        if (isActive) {
          setMainOrganizations(Array.isArray(data) ? data : []);
        }
      } catch (error) {
        if (isActive) {
          setMainOrganizationsError(
            error.message || "Unable to load main organizations."
          );

          setMainOrganizations([]);
        }
      } finally {
        if (isActive) {
          setMainOrganizationsLoading(false);
        }
      }
    };

    loadMainOrganizations();

    return () => {
      isActive = false;
    };
  }, [mainOrganizationsRetry]);

  // =========================================================
  // LOAD SUB-ORGANIZATIONS
  // =========================================================

  useEffect(() => {
    let isActive = true;

    const loadSubOrganizations = async () => {
      if (!selectedMainOrganization) {
        setSubOrganizations([]);
        setSubOrganizationsLoading(false);
        setSubOrganizationsError("");
        return;
      }

      setSubOrganizationsLoading(true);
      setSubOrganizationsError("");
      setSubOrganizations([]);
      setSelectedSubOrganization(null);
      setSelectedService(null);
      setAvailableServices([]);
      setServicesError("");

      try {
        const data = await getSubOrganizations(
          selectedMainOrganization.id
        );

        if (isActive) {
          setSubOrganizations(Array.isArray(data) ? data : []);
        }
      } catch (error) {
        if (isActive) {
          setSubOrganizationsError(
            error.message || "Unable to load sub-organizations."
          );

          setSubOrganizations([]);
        }
      } finally {
        if (isActive) {
          setSubOrganizationsLoading(false);
        }
      }
    };

    loadSubOrganizations();

    return () => {
      isActive = false;
    };
  }, [selectedMainOrganization, subOrganizationsRetry]);

  // =========================================================
  // LOAD SERVICES
  // =========================================================

  useEffect(() => {
    let isActive = true;

    const loadServices = async () => {
      if (!selectedSubOrganization) {
        setAvailableServices([]);
        setServicesLoading(false);
        setServicesError("");
        return;
      }

      setServicesLoading(true);
      setServicesError("");
      setAvailableServices([]);
      setSelectedService(null);

      try {
        const data = await getOrganizationServices(
          selectedSubOrganization.id
        );

        if (isActive) {
          /*
           * Backend response:
           *
           * {
           *   organization: {...},
           *   mainOrganization: {...},
           *   services: [...]
           * }
           */

          const services = Array.isArray(data)
            ? data
            : data?.services ?? [];

          setAvailableServices(services);
        }
      } catch (error) {
        if (isActive) {
          setServicesError(
            error.message || "Unable to load services."
          );

          setAvailableServices([]);
        }
      } finally {
        if (isActive) {
          setServicesLoading(false);
        }
      }
    };

    loadServices();

    return () => {
      isActive = false;
    };
  }, [selectedSubOrganization, servicesRetry]);

  useEffect(() => {
    if (!selectedSubOrganization) return undefined;
    let active = true;
    const refreshAvailability = async () => {
      try {
        const data = await getOrganizationServices(selectedSubOrganization.id);
        if (!active) return;
        const nextServices = Array.isArray(data) ? data : data?.services ?? [];
        setAvailableServices(nextServices);
        setSelectedService((previous) => previous ? nextServices.find((service) => service.id === previous.id) || previous : previous);
      } catch {
        // Retain the last known availability during a brief network interruption.
      }
    };
    const intervalId = window.setInterval(() => { void refreshAvailability(); }, 15000);
    return () => { active = false; window.clearInterval(intervalId); };
  }, [selectedSubOrganization]);

  // =========================================================
  // FILTER MAIN ORGANIZATIONS
  // =========================================================

  const filteredMainOrganizations = useMemo(() => {
    const search = mainOrganizationSearch.trim().toLowerCase();

    if (!search) {
      return mainOrganizations;
    }

    return mainOrganizations.filter((organization) => {
      const name = organization.name || "";
      const description = organization.description || "";

      return (
        name.toLowerCase().includes(search) ||
        description.toLowerCase().includes(search)
      );
    });
  }, [mainOrganizations, mainOrganizationSearch]);

  // =========================================================
  // FILTER SUB-ORGANIZATIONS
  // =========================================================

  const filteredSubOrganizations = useMemo(() => {
    const search = subOrganizationSearch.trim().toLowerCase();

    if (!search) {
      return subOrganizations;
    }

    return subOrganizations.filter((organization) => {
      const name = organization.name || "";
      const sector = organization.sector || "";
      const description = organization.description || "";
      const location = organization.location || "";

      return (
        name.toLowerCase().includes(search) ||
        sector.toLowerCase().includes(search) ||
        description.toLowerCase().includes(search) ||
        location.toLowerCase().includes(search)
      );
    });
  }, [subOrganizations, subOrganizationSearch]);

  // =========================================================
  // CURRENT GENERATED TOKEN
  // =========================================================

  const currentGeneratedToken = generatedToken;

  // =========================================================
  // SELECT MAIN ORGANIZATION
  // =========================================================

  const handleSelectMainOrganization = (organization) => {
    setSelectedMainOrganization(organization);

    setSelectedSubOrganization(null);
    setSelectedService(null);
    setSelectedCounterId("");

    setSubOrganizations([]);
    setAvailableServices([]);

    setSubOrganizationSearch("");

    setSubOrganizationsError("");
    setServicesError("");

    setGeneratedToken(null);
    setTokenGenerationError("");
  };

  // =========================================================
  // BACK TO MAIN ORGANIZATIONS
  // =========================================================

  const handleBackToMainOrganizations = () => {
    setSelectedMainOrganization(null);

    setSelectedSubOrganization(null);
    setSelectedService(null);
    setSelectedCounterId("");

    setSubOrganizations([]);
    setAvailableServices([]);

    setMainOrganizationSearch("");
    setSubOrganizationSearch("");

    setSubOrganizationsError("");
    setServicesError("");

    setGeneratedToken(null);
    setTokenGenerationError("");
  };

  // =========================================================
  // SELECT SUB-ORGANIZATION
  // =========================================================

  const handleSelectSubOrganization = (organization) => {
    setSelectedSubOrganization(organization);

    setSelectedService(null);
    setSelectedCounterId("");
    setAvailableServices([]);

    setServicesError("");
    setGeneratedToken(null);
    setTokenGenerationError("");
  };

  // =========================================================
  // BACK TO SUB-ORGANIZATIONS
  // =========================================================

  const handleBackToSubOrganizations = () => {
    setSelectedSubOrganization(null);
    setSelectedService(null);
    setSelectedCounterId("");

    setAvailableServices([]);
    setServicesError("");

    setGeneratedToken(null);
    setTokenGenerationError("");
  };

  // =========================================================
  // GENERATE TOKEN
  // =========================================================

  const handleGenerateToken = async () => {
    if (
      !selectedMainOrganization ||
      !selectedSubOrganization ||
      !selectedService ||
      (selectedService.counters?.length > 0 && !selectedCounterId) ||
      generatingToken
    ) {
      return;
    }

    setGeneratingToken(true);
    setTokenGenerationError("");

    try {
      /*
       * Current token API:
       *
       * organizationId = selected Sub-Organization
       * serviceId      = selected Service
       *
       * Main Organization is derived from the
       * Sub-Organization relationship on the backend.
       */

      const serverToken = await createToken(
        selectedSubOrganization.id,
        selectedService.id,
        selectedCounterId || null
      );

      const token = {
        ...serverToken,

        mainOrganizationId: selectedMainOrganization.id,
        mainOrganizationName: selectedMainOrganization.name,

        organizationId: selectedSubOrganization.id,
        organizationName: selectedSubOrganization.name,

        serviceId: selectedService.id,
        serviceName: selectedService.name,
        counterId: selectedCounterId || null,
        counter: serverToken.counter || selectedService.counters?.find((counter) => counter.id === selectedCounterId) || null,

        estimatedWait:
          serverToken.estimatedWait ?? selectedService.estimated_wait_minutes,

        status:
          serverToken.status === "WAITING"
            ? "Waiting"
            : serverToken.status || "Waiting",

        createdAt:
          serverToken.issuedAt ||
          serverToken.createdAt ||
          new Date().toISOString(),
      };

      setGeneratedToken(token);
    } catch (error) {
      const code = error.code || "";
      const message = error.message || "Unable to generate token. Please try again.";

      if (code === "CLOSED_HOURS" || code === "QUEUE_CUTOFF") {
        Swal.fire({
          icon: "warning",
          title: "Service Closed",
          html: `<p>${message}</p>`,
          confirmButtonColor: "#2563eb",
          confirmButtonText: "OK",
        });
      } else {
        setTokenGenerationError(message);
      }
    } finally {
      setGeneratingToken(false);
    }
  };

  // =========================================================
  // RESET EVERYTHING
  // =========================================================

  const resetSelection = () => {
    setSelectedMainOrganization(null);
    setSelectedSubOrganization(null);
    setSelectedService(null);

    setSubOrganizations([]);
    setAvailableServices([]);

    setMainOrganizationSearch("");
    setSubOrganizationSearch("");

    setSubOrganizationsError("");
    setServicesError("");

    setGeneratedToken(null);
    setTokenGenerationError("");
  };

  const currentStep = selectedSubOrganization
    ? 3
    : selectedMainOrganization
      ? 2
      : 1;

  // =========================================================
  // UI
  // =========================================================

  return (
    <div className="min-h-screen bg-canvas text-ink">
      <main id="main-content" className="mx-auto w-full max-w-7xl px-4 py-8 sm:px-6 lg:px-8">

        {/* ===================================================
            PAGE HEADER
        =================================================== */}

        <div className="relative isolate mb-7 overflow-hidden rounded-[1.6rem] bg-gradient-to-r from-[#122055] via-[#193995] to-[#2858f2] p-6 text-white shadow-xl shadow-blue-950/10 sm:p-8">
          <div aria-hidden="true" className="pointer-events-none absolute -right-10 -top-24 -z-10 size-64 rounded-full bg-cyan-300/20 blur-3xl" />
          <p className="mb-2 text-[10px] font-bold uppercase tracking-[.2em] text-blue-100">
            Visitor Portal
          </p>

          <h1 className="text-3xl font-black tracking-tight text-white sm:text-4xl">
            Join a queue
          </h1>

          <p className="mt-2 max-w-2xl text-sm text-blue-100 sm:text-base">
            Choose where you’re going, then pick a service and counter.
          </p>
        </div>

        {!currentGeneratedToken && <nav className="mb-7 rounded-2xl border border-slate-200 bg-white p-3 shadow-sm sm:p-4" aria-label="Token creation progress">
          <ol className="grid grid-cols-3 gap-2">
            {[
              ["Organization", true, () => { if (selectedMainOrganization) handleBackToMainOrganizations(); }],
              ["Location", Boolean(selectedMainOrganization), () => { if (selectedMainOrganization) handleBackToSubOrganizations(); }],
              ["Service", Boolean(selectedSubOrganization), () => {}],
            ].map(([label, available, onClick], index) => {
              const step = index + 1;
              const isCurrent = step === currentStep;
              const isComplete = step < currentStep;
              return <li key={label} className="min-w-0">
                        <button type="button" aria-current={isCurrent ? "step" : undefined} disabled={!available} onClick={onClick} className={`flex min-h-16 w-full min-w-0 flex-col items-center justify-center gap-1 rounded-xl border px-1 py-2 text-center text-[10px] font-semibold leading-tight transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2 disabled:cursor-not-allowed sm:min-h-12 sm:flex-row sm:justify-start sm:gap-3 sm:px-3 sm:text-left sm:text-sm ${isCurrent ? "border-blue-600 bg-blue-600 text-white shadow-sm" : isComplete ? "border-blue-100 bg-blue-50 text-blue-800 hover:bg-blue-100" : "border-slate-200 bg-slate-50 text-slate-400"}`}>
                  <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs ${isCurrent ? "bg-white/20 text-white" : isComplete ? "bg-blue-100 text-blue-700" : "bg-white text-slate-400"}`}>{isComplete ? "✓" : step}</span>
                  <span className="max-w-full break-words sm:truncate">{label}</span>
                </button>
              </li>;
            })}
          </ol>
          {(selectedMainOrganization || selectedSubOrganization) && <p className="mt-3 truncate text-xs text-slate-500 sm:text-sm">{[selectedMainOrganization?.name, selectedSubOrganization?.name].filter(Boolean).join(" / ")}</p>}
        </nav>}

        {/* ===================================================
            GENERATED TOKEN
        =================================================== */}

        {currentGeneratedToken ? (
          <section className="mx-auto max-w-2xl overflow-hidden rounded-3xl border border-emerald-200 bg-white p-5 text-center shadow-panel sm:p-8">

            <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-emerald-100 text-3xl text-emerald-700">
              ✓
            </div>

            <p className="text-sm font-semibold uppercase tracking-wider text-emerald-700">
              Queue token generated
            </p>

            <h2 className="mt-2 text-2xl font-bold text-slate-900">
              Your queue token
            </h2>

            <div className="relative isolate my-6 overflow-hidden rounded-2xl bg-gradient-to-br from-[#0b1530] via-[#172b66] to-[#315af5] px-4 py-7 text-white shadow-lg shadow-blue-950/15 sm:py-9">
              <div aria-hidden="true" className="pointer-events-none absolute -right-10 -top-16 -z-10 size-48 rounded-full bg-cyan-300/15 blur-3xl" />
              <p className="text-xs font-semibold uppercase tracking-[.18em] text-blue-100">
                Token number
              </p>

              <p className="mt-2 break-words text-5xl font-black tracking-tight text-white sm:text-6xl">
                {currentGeneratedToken.tokenNumber}
              </p>
              <p className="mt-2 break-words text-sm text-blue-100">{currentGeneratedToken.serviceName || "Queue token"}</p>
            </div>

            <div className="space-y-3 text-left">

              <div className="flex min-w-0 flex-col gap-1 border-b border-slate-100 pb-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
                <span className="text-slate-500">
                  Main Organization
                </span>

                <span className="min-w-0 break-words font-semibold sm:text-right">
                  {currentGeneratedToken.mainOrganizationName ||
                    "—"}
                </span>
              </div>

              <div className="flex min-w-0 flex-col gap-1 border-b border-slate-100 pb-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
                <span className="text-slate-500">
                  Sub-Organization
                </span>

                <span className="min-w-0 break-words font-semibold sm:text-right">
                  {currentGeneratedToken.organizationName ||
                    "—"}
                </span>
              </div>

              <div className="flex min-w-0 flex-col gap-1 border-b border-slate-100 pb-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
                <span className="text-slate-500">
                  Service
                </span>

                <span className="min-w-0 break-words font-semibold sm:text-right">
                  {currentGeneratedToken.serviceName || "—"}
                </span>
              </div>

              {currentGeneratedToken.counter?.label && <div className="flex min-w-0 flex-col gap-1 border-b border-slate-100 pb-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4"><span className="text-slate-500">Counter</span><span className="min-w-0 break-words font-semibold sm:text-right">{currentGeneratedToken.counter.label}{currentGeneratedToken.counter.location ? <span className="block text-xs font-normal text-slate-500">{currentGeneratedToken.counter.location}</span> : null}</span></div>}

              <div className="flex min-w-0 flex-col gap-1 border-b border-slate-100 pb-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
                <span className="text-slate-500">
                  Estimated wait
                </span>

                <span className="font-semibold">
                  {currentGeneratedToken.estimatedWait ?? "—"}{" "}
                  minutes
                </span>
              </div>

              <div className="flex min-w-0 flex-col gap-1 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
                <span className="text-slate-500">
                  Status
                </span>

                <span className="rounded-full bg-amber-100 px-3 py-1 text-sm font-semibold text-amber-800">
                  {currentGeneratedToken.status}
                </span>
              </div>

            </div>

            <p className="mt-5 text-sm text-slate-500">
              Live queue updates adjust this estimate automatically.
            </p>

            <div className="mt-7 flex flex-col justify-center gap-3 sm:flex-row">

              <Link
                to="/my-tokens"
                className="rounded-xl bg-blue-600 px-5 py-3 text-center font-semibold text-white transition hover:bg-blue-700"
              >
                View My Tokens
              </Link>

              <button
                type="button"
                onClick={resetSelection}
                className="rounded-xl border border-slate-300 px-5 py-3 font-semibold text-slate-700 transition hover:bg-slate-50"
              >
                Get Another Token
              </button>

            </div>

          </section>
        ) : (
          <>
            {/* =================================================
                STEP 1 — MAIN ORGANIZATION
            ================================================= */}

            {!selectedMainOrganization && (
              <section>
                <div className="mb-6 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-blue-100 bg-gradient-to-r from-blue-50 to-indigo-50 p-5 sm:p-6">
                  <Link
                    to="/my-tokens"
                    className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-blue-200 bg-white px-4 py-2 text-sm font-semibold text-blue-900 transition hover:border-blue-400 hover:bg-blue-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2"
                  >
                    <span aria-hidden="true">←</span>
                    Go Back to Home Page
                  </Link>
                </div>

                <div className="mb-5">
                  <h2 className="text-xl font-bold text-slate-900">
                    1. Select a main organization
                  </h2>

                  <p className="mt-1 text-sm text-slate-500">
                    Choose the type of organization you want to
                    visit.
                  </p>
                </div>

                {/* SEARCH */}

                <div className="mb-5">
                  <div className="relative">
                    <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-lg text-slate-400">
                      ⌕
                    </span>

                    <input
                      type="text"
                      value={mainOrganizationSearch}
                      onChange={(event) =>
                        setMainOrganizationSearch(
                          event.target.value
                        )
                      }
                      placeholder="Search main organizations..."
                      className="w-full rounded-xl border border-slate-200 bg-white py-3 pl-11 pr-4 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                    />
                  </div>
                </div>

                {/* MAIN ORGANIZATION CARDS */}

                <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">

                  {mainOrganizationsLoading ? (
                    <div className="rounded-xl border border-slate-200 bg-white p-8 text-center md:col-span-2 xl:col-span-3">
                      <p className="font-semibold text-slate-700">
                        Loading main organizations...
                      </p>

                      <p className="mt-1 text-sm text-slate-500">
                        Please wait while we connect to the
                        server.
                      </p>
                    </div>
                  ) : mainOrganizationsError ? (
                    <div className="rounded-xl border border-red-200 bg-white p-8 text-center md:col-span-2 xl:col-span-3">

                      <p className="font-semibold text-red-700">
                        Unable to load main organizations
                      </p>

                      <p className="mt-1 text-sm text-slate-500">
                        {mainOrganizationsError}
                      </p>

                      <button
                        type="button"
                        onClick={() =>
                          setMainOrganizationsRetry(
                            (previous) => previous + 1
                          )
                        }
                        className="mt-4 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-blue-700"
                      >
                        Retry
                      </button>

                    </div>
                  ) : filteredMainOrganizations.length > 0 ? (
                    filteredMainOrganizations.map(
                      (organization) => {
                        const style = getMainOrganizationStyle(organization);

                        return (
                          <button
                            type="button"
                            key={organization.id}
                            onClick={() =>
                              handleSelectMainOrganization(
                                organization
                              )
                            }
                            className="group rounded-2xl border border-slate-200 bg-white p-4 text-left transition duration-200 hover:-translate-y-0.5 hover:border-blue-400 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2 sm:p-5"
                          >
                            <div className="flex items-start gap-4">

                              <span
                                className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-xl ${style.color}`}
                              >
                                {style.icon}
                              </span>

                              <div className="min-w-0 flex-1">

                                <h3 className="font-bold text-slate-900">
                                  {organization.name}
                                </h3>

                                <p className="mt-1 line-clamp-2 text-sm leading-5 text-slate-500">
                                  {organization.description || "Select this category to view available locations."}
                                </p>

                                <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3">

                                  <span className="text-xs text-slate-500">
                                    {organization.subOrganizationCount ??
                                      0}{" "}
                                    sub-organization
                                    {(organization.subOrganizationCount ??
                                      0) === 1
                                      ? ""
                                      : "s"}
                                  </span>

                                  <span className="text-sm font-semibold text-blue-600 transition group-hover:translate-x-0.5">
                                    Choose <span aria-hidden="true">→</span>
                                  </span>

                                </div>
                              </div>
                            </div>
                          </button>
                        );
                      }
                    )
                  ) : (
                    <div className="rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center md:col-span-2 xl:col-span-3">

                      <p className="font-semibold text-slate-700">
                        No main organizations found
                      </p>

                      <p className="mt-1 text-sm text-slate-500">
                        Try another search term.
                      </p>

                    </div>
                  )}

                </div>
              </section>
            )}

            {/* =================================================
                STEP 2 — SUB-ORGANIZATION
            ================================================= */}

            {selectedMainOrganization &&
              !selectedSubOrganization && (
                <section>

                  {/* SELECTED MAIN ORGANIZATION */}

                  <div className="mb-7 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-blue-100 bg-gradient-to-r from-blue-50 to-indigo-50 p-5">

                    <p className="text-xs font-semibold uppercase tracking-wide text-blue-600">
                      Selected Main Organization
                    </p>

                    <p className="mt-1 text-lg font-bold text-blue-950">
                      {selectedMainOrganization.name}
                    </p>

                    {/* BACK TO MAIN ORGANIZATIONS */}

                    <button
                      type="button"
                      onClick={
                        handleBackToMainOrganizations
                      }
                      className="mt-4 inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 transition hover:border-blue-400 hover:bg-blue-50 hover:text-blue-700"
                    >
                      <span aria-hidden="true">←</span>
                      Back
                    </button>

                  </div>

                  <div className="mb-5">
                    <h2 className="text-xl font-bold text-slate-900">
                      2. Select a sub-organization
                    </h2>

                    <p className="mt-1 text-sm text-slate-500">
                      Choose the specific organization you want
                      to visit.
                    </p>
                  </div>

                  {/* SEARCH SUB-ORGANIZATIONS */}

                  <div className="mb-5">
                    <div className="relative">
                      <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-lg text-slate-400">
                        ⌕
                      </span>

                      <input
                        type="text"
                        value={subOrganizationSearch}
                        onChange={(event) =>
                          setSubOrganizationSearch(
                            event.target.value
                          )
                        }
                        placeholder="Search sub-organizations..."
                        className="w-full rounded-xl border border-slate-200 bg-white py-3 pl-11 pr-4 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                      />
                    </div>
                  </div>

                  {/* SUB-ORGANIZATION LIST */}

                  <div className="grid gap-3 md:grid-cols-2">

                    {subOrganizationsLoading ? (
                      <div className="rounded-xl border border-slate-200 bg-white p-8 text-center md:col-span-2">

                        <p className="font-semibold text-slate-700">
                          Loading sub-organizations...
                        </p>

                        <p className="mt-1 text-sm text-slate-500">
                          Fetching organizations under{" "}
                          {selectedMainOrganization.name}.
                        </p>

                      </div>
                    ) : subOrganizationsError ? (
                      <div className="rounded-xl border border-red-200 bg-white p-8 text-center md:col-span-2">

                        <p className="font-semibold text-red-700">
                          Unable to load sub-organizations
                        </p>

                        <p className="mt-1 text-sm text-slate-500">
                          {subOrganizationsError}
                        </p>

                        <button
                          type="button"
                          onClick={() =>
                            setSubOrganizationsRetry(
                              (previous) => previous + 1
                            )
                          }
                          className="mt-4 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-blue-700"
                        >
                          Retry
                        </button>

                      </div>
                    ) : filteredSubOrganizations.length >
                      0 ? (
                      filteredSubOrganizations.map(
                        (organization) => {
                          const style =
                            sectorStyles[
                              organization.sector
                            ] || {
                              icon: "•",
                              color:
                                "bg-slate-100 text-slate-700",
                            };

                          return (
                            <button
                              type="button"
                              key={organization.id}
                              onClick={() =>
                                handleSelectSubOrganization(
                                  organization
                                )
                              }
                              className="w-full min-w-0 rounded-2xl border border-slate-200 bg-white p-5 text-left shadow-sm transition hover:border-blue-300 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2"
                            >
                              <div className="flex items-start gap-4">

                                <span
                                  className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl text-2xl ${style.color}`}
                                >
                                  {style.icon}
                                </span>

                                <div className="min-w-0 flex-1">

                                  <div className="flex flex-wrap items-center justify-between gap-2">

                                    <h3 className="break-words font-bold text-slate-900">
                                      {organization.name}
                                    </h3>

                                    <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-600">
                                      {selectedMainOrganization.name}
                                    </span>

                                  </div>

                                  <p className="mt-1 break-words text-sm leading-6 text-slate-600">
                                    {organization.description ||
                                      "No description available."}
                                  </p>

                                  <div className="mt-3 flex flex-wrap items-center gap-4 text-xs text-slate-500">

                                    {organization.location && (
                                      <span className="flex items-center gap-1">
                                        <span>⌖</span>
                                        {organization.location}
                                      </span>
                                    )}

                                    <span>
                                      {organization.serviceCount ??
                                        0}{" "}
                                      services
                                    </span>

                                  </div>

                                </div>
                              </div>
                            </button>
                          );
                        }
                      )
                    ) : (
                      <div className="rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center md:col-span-2">

                        <p className="font-semibold text-slate-700">
                          No sub-organizations found
                        </p>

                        <p className="mt-1 text-sm text-slate-500">
                          Try another search term.
                        </p>

                      </div>
                    )}

                  </div>
                </section>
              )}

            {/* =================================================
                STEP 3 — SERVICES
            ================================================= */}

            {selectedMainOrganization &&
              selectedSubOrganization && (
                <section>

                  {/* SERVICES HEADER */}

                  <div className="mb-7 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-blue-100 bg-gradient-to-r from-blue-50 to-indigo-50 p-5">

                    <div className="flex flex-wrap items-center gap-2 text-xs font-semibold uppercase tracking-wide text-blue-600">

                      <span>
                        {selectedMainOrganization.name}
                      </span>

                      <span>→</span>

                      <span>
                        {selectedSubOrganization.name}
                      </span>

                    </div>

                    <p className="mt-2 text-lg font-bold text-blue-950">
                      Select a service
                    </p>

                    {/* BACK TO SUB-ORGANIZATIONS */}

                    <button
                      type="button"
                      onClick={
                        handleBackToSubOrganizations
                      }
                      className="mt-4 inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 transition hover:border-blue-400 hover:bg-blue-50 hover:text-blue-700"
                    >
                      <span aria-hidden="true">←</span>
                      Back
                    </button>

                  </div>

                  <div className="mb-5">
                    <h2 className="text-xl font-bold text-slate-900">
                      3. Select a service
                    </h2>

                    <p className="mt-1 text-sm text-slate-500">
                      Choose the service for which you need a
                      queue token.
                    </p>
                  </div>

                  {/* SERVICES */}

                  <div className="space-y-5">

                    {servicesLoading ? (
                      <div className="rounded-xl border border-slate-200 bg-white p-8 text-center">

                        <p className="font-semibold text-slate-700">
                          Loading services...
                        </p>

                        <p className="mt-1 text-sm text-slate-500">
                          Fetching available services for{" "}
                          {selectedSubOrganization.name}.
                        </p>

                      </div>
                    ) : servicesError ? (
                      <div className="rounded-xl border border-red-200 bg-white p-8 text-center">

                        <p className="font-semibold text-red-700">
                          Unable to load services
                        </p>

                        <p className="mt-1 text-sm text-slate-500">
                          {servicesError}
                        </p>

                        <button
                          type="button"
                          onClick={() =>
                            setServicesRetry(
                              (previous) => previous + 1
                            )
                          }
                          className="mt-4 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-blue-700"
                        >
                          Retry
                        </button>

                      </div>
                    ) : availableServices.length > 0 ? (
                      <>
                        <div className="grid gap-3 sm:grid-cols-2">
                        {availableServices.map((service) => {
                          const isSelected =
                            selectedService?.id ===
                            service.id;

                          return (
                            <button
                              type="button"
                              key={service.id}
                              aria-pressed={isSelected}
                              onClick={() => {
                                setSelectedService(service);
                                setSelectedCounterId(service.recommendedCounterId || (service.counters?.length === 1 ? service.counters[0].id : ""));
                              }}
                              className={`w-full min-w-0 rounded-2xl border bg-white p-4 text-left shadow-sm transition hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2 ${
                                isSelected
                                  ? "border-blue-500 ring-2 ring-blue-100"
                                  : "border-slate-200 hover:border-blue-300"
                              }`}
                            >
                              <div className="flex items-start justify-between gap-3">

                                <div className="min-w-0">
                                  <h3 className="break-words font-bold text-slate-900">
                                    {service.name}
                                  </h3>

                                  <p className="mt-1 break-words text-sm leading-6 text-slate-600">
                                    {service.description ||
                                      "No description available."}
                                  </p>
                                </div>

                                <span
                                  className={`mt-1 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ${
                                    isSelected
                                      ? "border-blue-600 bg-blue-600 text-xs text-white"
                                      : "border-slate-300"
                                  }`}
                                >
                                  {isSelected ? "✓" : ""}
                                </span>

                              </div>

                              {service.operatingHours && (
                                <div className="mt-3 flex items-center gap-2 border-t border-slate-100 pt-3 text-xs">
                                  <span className="text-slate-400">🕐</span>
                                  <span className="text-slate-600">{service.operatingHours}</span>
                                </div>
                              )}

                              <div className="mt-2 flex items-center justify-between border-t border-slate-100 pt-3">

                                <span className="text-xs text-slate-500">
                                  Typical time per visitor
                                </span>

                                <span className="text-sm font-semibold text-slate-700">
                                  {service.estimated_wait_minutes == null
                                    ? "Estimate after joining"
                                    : `${service.estimated_wait_minutes} min`}
                                </span>

                              </div>
                            </button>
                          );
                        })}
                        </div>

                        {selectedService?.counters?.length > 0 && (
                          <label className="block rounded-xl border border-slate-200 bg-white p-4 text-sm font-semibold text-slate-800">
                            Choose a counter
                            {selectedService.recommendedCounterId && (
                              <span className="mt-1 block text-xs font-medium text-emerald-700">Recommended automatically using live counter workload.</span>
                            )}
                            <select
                              required
                              value={selectedCounterId}
                              onChange={(event) => setSelectedCounterId(event.target.value)}
                              className="mt-2 w-full rounded-lg border border-slate-200 bg-white px-3 py-3 font-normal"
                            >
                              {selectedService.counters.length > 1 && <option value="">Select a counter</option>}
                              {selectedService.counters.map((counter) => (
                                <option key={counter.id} value={counter.id}>
                                  {counter.label}{counter.location ? ` · ${counter.location}` : ""} · {counter.activeTokens || 0} active{counter.isOpen === false ? " · Closed" : ""}{counter.recommended ? " · ★ Recommended" : ""}
                                </option>
                              ))}
                            </select>
                            {selectedCounterId && (() => {
                              const counter = selectedService.counters.find((c) => c.id === selectedCounterId);
                              if (!counter) return null;
                              return (
                                <div className="mt-3 flex flex-wrap items-center gap-3 text-xs">
                                  <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-medium ${counter.isOpen !== false ? "bg-emerald-50 text-emerald-700" : "bg-red-50 text-red-700"}`}>
                                    <span className={`h-1.5 w-1.5 rounded-full ${counter.isOpen !== false ? "bg-emerald-500" : "bg-red-500"}`} />
                                    {counter.isOpen !== false ? "Open" : "Closed"}
                                  </span>
                                  {counter.operatingHours && <span className="text-slate-500">🕐 {counter.operatingHours}</span>}
                                </div>
                              );
                            })()}
                          </label>
                        )}

                        {/* TOKEN ERROR */}

                        {tokenGenerationError && (
                          <p
                            role="alert"
                            className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700"
                          >
                            {tokenGenerationError}
                          </p>
                        )}

                        {/* GENERATE TOKEN */}

                        <button
                          type="button"
                          onClick={handleGenerateToken}
                          disabled={
                            !selectedService ||
                            (selectedService.counters?.length > 0 && !selectedCounterId) ||
                            servicesLoading ||
                            Boolean(servicesError) ||
                            generatingToken
                          }
                          className="mt-3 w-full rounded-xl bg-blue-600 px-5 py-3.5 font-semibold text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:bg-slate-300"
                        >
                          {generatingToken
                            ? "Generating..."
                            : "Generate Token"}
                        </button>

                        <p className="text-center text-xs text-slate-500">
                          Your token is generated and recorded
                          by the server.
                        </p>
                      </>
                    ) : (
                      <div className="rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center">

                        <p className="font-semibold text-slate-700">
                          No services available
                        </p>

                        <p className="mt-1 text-sm text-slate-500">
                          This organization currently has no
                          active services.
                        </p>

                      </div>
                    )}

                  </div>
                </section>
              )}

          </>
        )}
      </main>
    </div>
  );
}

export default VisitorPage;
