import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";

import { getMyTokens } from "../services/api";
import useQueueRealtime from "../hooks/useQueueRealtime";
import useVisibleInterval from "../hooks/useVisibleInterval";
import ArrivalCountdown from "../components/ArrivalCountdown";
import { formatStoredDateTime, formatStoredTime } from "../utils/dateTime";
import { StatusBadge } from "../components/ui";


// ============================================================
// QUEUE DASHBOARD
// ============================================================

function QueueDashboard({ embedded = false, onViewTokens }) {
  const [tokens, setTokens] = useState([]);
  const [selectedTokenId, setSelectedTokenId] = useState(null);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [lastUpdated, setLastUpdated] = useState(null);

  // Track whether the component is still mounted.
  const isMountedRef = useRef(true);

  // Prevent unnecessary duplicate loads.
  const loadingRef = useRef(false);


  // =========================================================
  // LOAD VISITOR TOKENS
  // =========================================================

  const loadTokens = async (isInitialLoad = false) => {
    if (loadingRef.current && !isInitialLoad) {
      return;
    }

    loadingRef.current = true;

    try {
      if (isInitialLoad) {
        setLoading(true);
      } else {
        setRefreshing(true);
      }

      setError("");

      const data = await getMyTokens();

      const serverTokens = Array.isArray(data)
        ? data
        : [];

      if (!isMountedRef.current) {
        return;
      }

      setTokens(serverTokens);
      setLastUpdated(new Date());

      setSelectedTokenId((previousId) => {
        // Keep the currently selected token if it still exists.
        if (
          previousId &&
          serverTokens.some(
            (token) => token.id === previousId
          )
        ) {
          return previousId;
        }

        // Otherwise select the first active token.
        const activeToken = serverTokens.find((token) =>
          [
            "WAITING",
            "CALLED",
            "SERVING",
          ].includes(token.status)
        );

        return (
          activeToken?.id ||
          serverTokens[0]?.id ||
          null
        );
      });
    } catch (requestError) {
      if (isMountedRef.current) {
        setError(
          requestError.message ||
            "Unable to load your queue tokens."
        );
      }
    } finally {
      loadingRef.current = false;

      if (isMountedRef.current) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  };


  // =========================================================
  // INITIAL LOAD + FALLBACK POLLING
  // =========================================================

  useEffect(() => {
    isMountedRef.current = true;

    Promise.resolve().then(() => loadTokens(true));

    /*
     * Keep polling as a fallback.
     *
     * SSE is the primary realtime mechanism.
     * Polling protects the dashboard if:
     * - SSE is temporarily unavailable
     * - the browser/network drops the stream
     * - the backend restarts
     */
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  useVisibleInterval(() => loadTokens(false), 30000);


  // =========================================================
  // SERVER-SENT EVENTS (shared connection)
  // =========================================================

  useQueueRealtime(() => loadTokens(false));


  // =========================================================
  // SELECTED TOKEN
  // =========================================================

  const selectedToken = useMemo(() => {
    return (
      tokens.find(
        (token) => token.id === selectedTokenId
      ) ||
      tokens.find((token) =>
        [
          "WAITING",
          "CALLED",
          "SERVING",
        ].includes(token.status)
      ) ||
      tokens[0] ||
      null
    );
  }, [tokens, selectedTokenId]);


  // =========================================================
  // STATUS HELPERS
  // =========================================================

  const normalizedStatus =
    selectedToken?.status === "Waiting"
      ? "WAITING"
      : selectedToken?.status === "Called"
      ? "CALLED"
      : selectedToken?.status === "Serving"
      ? "SERVING"
      : selectedToken?.status === "Completed"
      ? "COMPLETED"
      : selectedToken?.status === "Skipped"
      ? "SKIPPED"
      : selectedToken?.status === "Cancelled"
      ? "CANCELLED"
      : selectedToken?.status || "WAITING";

  // =========================================================
  // QUEUE TELEMETRY
  // =========================================================

  const peopleAhead = Number.isFinite(
    selectedToken?.peopleAhead
  )
    ? selectedToken.peopleAhead
    : 0;

  const queuePosition = Number.isFinite(
    selectedToken?.queuePosition
  )
    ? selectedToken.queuePosition
    : null;

  const totalWaiting = Number.isFinite(
    selectedToken?.totalWaiting
  )
    ? selectedToken.totalWaiting
    : 0;

  const totalCompleted = Number.isFinite(
    selectedToken?.totalCompleted
  )
    ? selectedToken.totalCompleted
    : 0;

  const currentServingToken =
    selectedToken?.currentServingToken || null;


  // =========================================================
  // MANUAL REFRESH
  // =========================================================

  const handleManualRefresh = () => {
    loadTokens(false);
  };

  const ContentWrapper = embedded ? "section" : "main";


  // =========================================================
  // UI
  // =========================================================

  return (
    <div className={`bg-canvas text-ink ${embedded ? "" : "min-h-screen pb-20"}`}>
      <ContentWrapper id={!embedded ? "main-content" : undefined} className={`mx-auto ${embedded ? "max-w-5xl px-0 py-2" : "max-w-7xl px-5 py-10 sm:px-8"}`}>

        {/* PAGE HEADER */}

        <div className="relative isolate mb-8 flex flex-col justify-between gap-5 overflow-hidden rounded-[1.6rem] bg-gradient-to-r from-[#122055] via-[#193995] to-[#2858f2] p-6 text-white shadow-xl shadow-blue-950/10 sm:flex-row sm:items-end sm:p-8">
          <div aria-hidden="true" className="pointer-events-none absolute -right-10 -top-24 -z-10 size-64 rounded-full bg-cyan-300/20 blur-3xl" />
          <div>
            <p className="mb-2 text-[10px] font-bold uppercase tracking-[.2em] text-blue-100">
              Visitor Portal
            </p>

            <h1 className="text-3xl font-black tracking-tight text-white sm:text-4xl">
              {embedded ? "Queue Dashboard" : "My Queue Dashboard"}
            </h1>

            <p className="mt-3 max-w-2xl text-blue-100">
              Track your active queue token and see live queue
              information directly from the server.
            </p>
          </div>

          <button
            type="button"
            onClick={handleManualRefresh}
            disabled={refreshing}
            className="rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {refreshing ? "Refreshing..." : "Refresh"}
          </button>
        </div>


        {/* ERROR */}

        {error && (
          <div className="mb-6 rounded-xl border border-red-200 bg-red-50 p-4">
            <p className="font-semibold text-red-700">
              Unable to load queue information
            </p>

            <p className="mt-1 text-sm text-red-600">
              {error}
            </p>

            <button
              type="button"
              onClick={() => loadTokens(false)}
              className="mt-3 rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700"
            >
              Try Again
            </button>
          </div>
        )}


        {/* LOADING */}

        {loading ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center shadow-sm">
            <p className="font-semibold text-slate-700">
              Loading your queue...
            </p>

            <p className="mt-1 text-sm text-slate-500">
              Fetching your latest token information.
            </p>
          </div>
        ) : tokens.length === 0 ? (

          /* EMPTY STATE */

          <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center shadow-sm">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-slate-100 text-2xl">
              —
            </div>

            <h2 className="mt-5 text-xl font-bold text-slate-900">
              No queue tokens found
            </h2>

            <p className="mx-auto mt-2 max-w-md text-sm text-slate-500">
              You do not currently have any tokens associated
              with your visitor account.
            </p>

            <Link
              to="/visitor"
              className="mt-6 inline-flex rounded-xl bg-blue-600 px-5 py-3 font-semibold text-white hover:bg-blue-700"
            >
              Get a Token
            </Link>
          </div>

        ) : (

          <div className="grid gap-6 lg:grid-cols-[280px_1fr]">

            {/* TOKEN LIST */}

            <aside className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <div className="mb-4">
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  My Tokens
                </p>

                <p className="mt-1 text-sm text-slate-500">
                  Select a token to view its queue.
                </p>
              </div>

              <div className="space-y-2">
                {tokens.map((token) => {
                  const isSelected =
                    token.id === selectedToken?.id;

                  const tokenStatus =
                    token.status === "WAITING"
                      ? "Waiting"
                      : token.status === "CALLED"
                      ? "Called"
                      : token.status === "SERVING"
                      ? "Serving"
                      : token.status === "COMPLETED"
                      ? "Completed"
                      : token.status === "SKIPPED"
                      ? "Skipped"
                      : token.status === "CANCELLED"
                      ? "Cancelled"
                      : token.status;

                  return (
                    <button
                      key={token.id}
                      type="button"
                      onClick={() =>
                        setSelectedTokenId(token.id)
                      }
                      className={`w-full rounded-xl border p-3 text-left transition ${
                        isSelected
                          ? "border-blue-500 bg-blue-50"
                          : "border-slate-200 hover:border-blue-300 hover:bg-slate-50"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-3">
                        <span className="font-bold text-slate-900">
                          {token.tokenNumber}
                        </span>

                        <span className="text-xs font-semibold text-slate-500">
                          {tokenStatus}
                        </span>
                      </div>

                      <p className="mt-1 truncate text-xs text-slate-500">
                        {token.serviceName ||
                          token.session?.Service?.name ||
                          "Service"}
                      </p>
                    </button>
                  );
                })}
              </div>
            </aside>


            {/* DASHBOARD */}

            {selectedToken && (
              <section className="rounded-panel border border-line bg-surface p-6 shadow-panel sm:p-8">

                {/* TOKEN */}

                <div className="text-center">
                  <p className="text-sm font-semibold uppercase tracking-wider text-blue-600">
                    Your token
                  </p>

                  <p className="mt-3 text-5xl font-extrabold tracking-tight text-blue-700 sm:text-6xl">
                    {selectedToken.tokenNumber}
                  </p>

                  <StatusBadge status={normalizedStatus} className="mt-4 px-4 py-2 text-sm capitalize" />
                  <p className="mt-2 text-sm text-slate-500">Your place in line and queue progress</p>
                </div>


                {/* ORGANIZATION DETAILS */}

                <div className="mt-8 space-y-3">
                  <div className="flex flex-col justify-between gap-1 border-b border-slate-100 pb-3 sm:flex-row sm:gap-4">
                    <span className="text-slate-500">
                      Main Organization
                    </span>

                    <span className="font-semibold sm:text-right">
                      {selectedToken.mainOrganizationName ||
                        selectedToken.session?.organization
                          ?.mainOrganization?.name ||
                        "—"}
                    </span>
                  </div>

                  <div className="flex flex-col justify-between gap-1 border-b border-slate-100 pb-3 sm:flex-row sm:gap-4">
                    <span className="text-slate-500">
                      Sub-Organization
                    </span>

                    <span className="font-semibold sm:text-right">
                      {selectedToken.organizationName ||
                        selectedToken.session?.organization?.name ||
                        "—"}
                    </span>
                  </div>

                  <div className="flex flex-col justify-between gap-1 border-b border-slate-100 pb-3 sm:flex-row sm:gap-4">
                    <span className="text-slate-500">
                      Service
                    </span>

                    <span className="font-semibold sm:text-right">
                      {selectedToken.serviceName ||
                        selectedToken.session?.Service?.name ||
                        "—"}
                    </span>
                  </div>

                  {selectedToken.counter?.label && <div className="flex flex-col justify-between gap-1 border-b border-slate-100 pb-3 sm:flex-row sm:gap-4"><span className="text-slate-500">Counter</span><span className="font-semibold sm:text-right">{selectedToken.counter.label}{selectedToken.counter.location ? ` · ${selectedToken.counter.location}` : ""}</span></div>}
                </div>


                {/* LIVE QUEUE STATUS */}

                <div className="mt-7 rounded-2xl border border-blue-200 bg-blue-50 p-5">
                  <p className="text-xs font-semibold uppercase tracking-wide text-blue-600">
                    Live Queue Status
                  </p>

                  <p className="mt-1 text-sm text-blue-900">
                    Queue information is synchronized with the
                    database in real time.
                  </p>
                </div>


                {/* TELEMETRY */}

                <div className="mt-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">

                  <div className="rounded-xl border border-slate-200 p-4">
                    <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                      Queue Position
                    </p>

                    <p className="mt-2 text-3xl font-extrabold text-slate-900">
                      {queuePosition ?? "—"}
                    </p>

                    <p className="mt-1 text-xs text-slate-500">
                      Your position
                    </p>
                  </div>


                  <div className="rounded-xl border border-slate-200 p-4">
                    <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                      People Ahead
                    </p>

                    <p className="mt-2 text-3xl font-extrabold text-slate-900">
                      {peopleAhead}
                    </p>

                    <p className="mt-1 text-xs text-slate-500">
                      Waiting before you
                    </p>
                  </div>


                  <div className="rounded-xl border border-slate-200 p-4">
                    <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                      Total Waiting
                    </p>

                    <p className="mt-2 text-3xl font-extrabold text-slate-900">
                      {totalWaiting}
                    </p>

                    <p className="mt-1 text-xs text-slate-500">
                      Active waiting tokens
                    </p>
                  </div>


                  <div className="rounded-xl border border-slate-200 p-4">
                    <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                      Completed
                    </p>

                    <p className="mt-2 text-3xl font-extrabold text-slate-900">
                      {totalCompleted}
                    </p>

                    <p className="mt-1 text-xs text-slate-500">
                      Completed today
                    </p>
                  </div>

                </div>


                {/* CURRENTLY SERVING */}

                <section aria-labelledby="current-serving-title" className="relative isolate mt-5 overflow-hidden rounded-[1.75rem] border border-white/15 bg-gradient-to-br from-slate-950 via-blue-950 to-indigo-950 p-6 text-white shadow-2xl shadow-blue-950/20 sm:p-9">
                  <div aria-hidden="true" className="pointer-events-none absolute -right-16 -top-20 size-72 rounded-full bg-blue-500/20 blur-3xl" />
                  <div className="relative">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <p id="current-serving-title" className="text-sm font-semibold text-blue-100">Current serving</p>
                        <p className="mt-1 text-xs text-blue-200">Live queue context · this is the token being served now</p>
                      </div>
                      {currentServingToken ? <StatusBadge status="SERVING" className="bg-white/10 text-white ring-white/20" /> : <span className="inline-flex items-center rounded-full bg-white/10 px-2.5 py-1 text-xs font-semibold text-blue-100 ring-1 ring-inset ring-white/20">No token serving</span>}
                    </div>

                    <p className="mt-5 text-6xl font-black tracking-tight sm:text-8xl">
                      {currentServingToken?.tokenNumber || "—"}
                    </p>

                    <div className="mt-6 grid gap-4 border-t border-white/15 pt-5 sm:grid-cols-3">
                      <div><p className="text-xs text-blue-200">Service</p><p className="mt-1 font-semibold">{selectedToken.serviceName || selectedToken.session?.Service?.name || "—"}</p></div>
                      <div><p className="text-xs text-blue-200">Counter</p><p className="mt-1 font-semibold">{selectedToken.counter?.label || "Awaiting assignment"}</p></div>
                      <div><p className="text-xs text-blue-200">Your estimated wait</p><p className="mt-1 font-semibold">{selectedToken.estimatedWait ?? "—"} min</p></div>
                    </div>
                    {selectedToken.status === "Called" && selectedToken.arrivalDeadline && <p className="mt-4 rounded-xl bg-amber-400/10 px-4 py-3 text-sm text-amber-100">Please reach {selectedToken.counter?.label || "the designated counter"} within <ArrivalCountdown deadline={selectedToken.arrivalDeadline} />. Your estimated wait includes this arrival window.</p>}
                  </div>
                </section>


                {/* ESTIMATED WAIT */}

                <div className="mt-5 rounded-xl border border-slate-200 p-5">
                  <div className="flex items-center justify-between gap-4">

                    <div>
                      <p className="text-sm font-semibold text-slate-700">
                        Estimated Waiting Time
                      </p>

                      <p className="mt-1 text-xs text-slate-500">
                        Updates live using recent service times.
                      </p>
                    </div>

                    <p className="text-xl font-extrabold text-slate-900">
                      {selectedToken.estimatedWait ?? "—"}{" "}
                      min
                    </p>

                  </div>
                </div>


                {/* TIMESTAMPS */}

                <div className="mt-5 grid gap-3 sm:grid-cols-2">

                  <div className="rounded-xl bg-slate-50 p-4">
                    <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                      Issued At
                    </p>

                    <p className="mt-1 text-sm font-semibold text-slate-800">
                      {selectedToken.issuedAt
                        ? formatStoredDateTime(selectedToken.issuedAt)
                        : "—"}
                    </p>
                  </div>


                  <div className="rounded-xl bg-slate-50 p-4">
                    <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                      Last Updated
                    </p>

                    <p className="mt-1 text-sm font-semibold text-slate-800">
                      {lastUpdated
                        ? formatStoredTime(lastUpdated)
                        : "—"}
                    </p>
                  </div>

                </div>


                {/* ACTIONS */}

                <div className="mt-7 flex flex-col justify-center gap-3 sm:flex-row">

                  <Link
                    to="/visitor"
                    className="rounded-xl bg-blue-600 px-5 py-3 text-center font-semibold text-white transition hover:bg-blue-700"
                  >
                    Get Another Token
                  </Link>

                  {embedded ? <button
                    type="button"
                    onClick={onViewTokens}
                    className="rounded-xl border border-slate-300 px-5 py-3 text-center font-semibold text-slate-700 transition hover:bg-slate-50"
                  >View All My Tokens</button> : <Link
                    to="/my-tokens"
                    className="rounded-xl border border-slate-300 px-5 py-3 text-center font-semibold text-slate-700 transition hover:bg-slate-50"
                  >View All My Tokens</Link>}

                </div>


                <p className="mt-5 text-center text-xs text-slate-400">
                  Queue changes are received in real time with
                  automatic polling fallback.
                </p>

              </section>
            )}

          </div>
        )}

      </ContentWrapper>
    </div>
  );
}


export default QueueDashboard;
