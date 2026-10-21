
import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { getMyTokens, cancelToken } from "../services/api";
import useQueueRealtime from "../hooks/useQueueRealtime";
import QueueDashboard from "./QueueDashboard";
import { formatStoredDateTime } from "../utils/dateTime";

function MyTokensPage() {
  const [tokens, setTokens] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [cancelError, setCancelError] = useState("");
  const [cancellingTokenId, setCancellingTokenId] = useState(null);
  const [search, setSearch] = useState("");
  const [activeView, setActiveView] = useState("tokens");

  // Fetch tokens belonging to the logged-in user.
  const loadTokens = useCallback(async (showLoader = false) => {
    try {
      if (showLoader) setLoading(true);
      setError("");

      const userTokens = await getMyTokens();

      if (!Array.isArray(userTokens)) {
        throw new Error("Invalid token data received from server.");
      }

      setTokens(userTokens);
    } catch (err) {
      setError(err.message || "Unable to load tokens.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    queueMicrotask(() => {
      void loadTokens(false);
    });
    const refreshTimer = window.setInterval(() => void loadTokens(false), 30000);
    return () => window.clearInterval(refreshTimer);
  }, [loadTokens]);

  useQueueRealtime(() => void loadTokens());

  // Cancel a waiting token through the backend.
  const handleCancelToken = async (tokenId) => {
    try {
      setCancelError("");
      setCancellingTokenId(tokenId);

      await cancelToken(tokenId);

      setTokens((previousTokens) => previousTokens.filter((token) => token.id !== tokenId));
    } catch (err) {
      setCancelError(
        err.message || "Unable to cancel token. Please try again."
      );
    } finally {
      setCancellingTokenId(null);
    }
  };

  // Status badge styling.
  const getStatusStyle = (status) => {
    switch (status) {
      case "Serving":
        return "bg-blue-100 text-blue-700";
      case "Completed":
        return "bg-emerald-100 text-emerald-700";
      case "Cancelled":
        return "bg-rose-100 text-rose-700";
      default:
        return "bg-amber-100 text-amber-800";
    }
  };

  const waitingCount = tokens.filter(
    (token) => token.status === "Waiting"
  ).length;

  const servingCount = tokens.filter((token) => token.status === "Serving").length;

  const visibleTokens = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return tokens;
    return tokens.filter((token) => [token.tokenNumber, token.organizationName, token.serviceName, token.counter?.label, token.counter?.location]
      .some((value) => String(value || "").toLowerCase().includes(query)));
  }, [tokens, search]);

  return (
    <div className="min-h-screen bg-canvas text-ink">

      <main id="main-content" className="mx-auto w-full max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        {/* Page heading */}
        <div className="relative isolate mb-8 overflow-hidden rounded-[1.6rem] bg-gradient-to-r from-[#122055] via-[#193995] to-[#2858f2] p-6 text-white shadow-xl shadow-blue-950/10 sm:p-8">
          <div aria-hidden="true" className="pointer-events-none absolute -right-10 -top-24 -z-10 size-64 rounded-full bg-violet-300/20 blur-3xl" />
          <p className="mb-2 text-[10px] font-bold uppercase tracking-[.2em] text-blue-100">
            Visitor Portal
          </p>

          <h1 className="text-3xl font-black tracking-tight text-white sm:text-4xl">
            Tokens
          </h1>

          <p className="mt-3 text-blue-100">
            View and manage your active queue tokens. Completed and cancelled tokens are removed from this list automatically.
          </p>
          <Link to="/visitor" className="mt-4 inline-flex rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-700">Generate a token</Link>
        </div>

        <div role="tablist" aria-label="Token views" className="mb-6 flex w-fit max-w-full gap-1 rounded-2xl border border-slate-200 bg-white p-1 shadow-sm">
          <button type="button" role="tab" aria-selected={activeView === "tokens"} onClick={() => setActiveView("tokens")} className={`rounded-xl px-4 py-2.5 text-sm font-semibold transition ${activeView === "tokens" ? "bg-blue-600 text-white shadow-sm" : "text-slate-600 hover:bg-slate-50"}`}>My tokens</button>
          <button type="button" role="tab" aria-selected={activeView === "dashboard"} onClick={() => setActiveView("dashboard")} className={`rounded-xl px-4 py-2.5 text-sm font-semibold transition ${activeView === "dashboard" ? "bg-blue-600 text-white shadow-sm" : "text-slate-600 hover:bg-slate-50"}`}>Queue dashboard</button>
        </div>

        {activeView === "dashboard" && <QueueDashboard embedded onViewTokens={() => setActiveView("tokens")} />}
        {activeView === "tokens" && <>

        {/* Loading state */}
        {loading && (
          <div className="rounded-xl border border-slate-200 bg-white p-6 text-center text-slate-600 shadow-sm">
            Loading tokens...
          </div>
        )}

        {/* Token-loading error */}
        {!loading && error && (
          <div
            role="alert"
            className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700"
          >
            {error}
          </div>
        )}

        {/* Token content */}
        {!loading && !error && (
          <>
            {/* Cancellation error */}
            {cancelError && (
              <div
                role="alert"
                className="mb-6 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700"
              >
                {cancelError}
              </div>
            )}

            {/* Token summary */}
            <div className="mb-6 grid gap-4 sm:grid-cols-3">
              <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
                <p className="text-sm text-slate-500">
                  Active tokens
                </p>

                <p className="mt-2 text-3xl font-bold text-slate-900">
                  {tokens.length}
                </p>
              </div>

              <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
                <p className="text-sm text-slate-500">
                  Waiting
                </p>

                <p className="mt-2 text-3xl font-bold text-amber-600">
                  {waitingCount}
                </p>
              </div>

              <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
                <p className="text-sm text-slate-500">
                  Currently serving
                </p>

                <p className="mt-2 text-3xl font-bold text-emerald-600">
                  {servingCount}
                </p>
              </div>
            </div>

            {/* Empty state */}
            {tokens.length === 0 ? (
              <section className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-14 text-center">
                <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-blue-50 text-3xl text-blue-600">
                  ▤
                </div>

                <h2 className="text-xl font-bold text-slate-900">
                  No active tokens
                </h2>

                <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-slate-500">
                  You have no active queue tokens right now. Choose an organization and service to generate one.
                </p>

                <Link
                  to="/visitor"
                  className="mt-6 inline-flex rounded-xl bg-blue-600 px-5 py-3 font-semibold text-white transition hover:bg-blue-700"
                >
                  Generate a Token
                </Link>
              </section>
            ) : (
              /* Token list */
              <section className="space-y-4">
                <div className="flex flex-col gap-3 sm:flex-row">
                  <input type="search" aria-label="Search active tokens" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search token, organization, service, or counter" className="min-w-0 flex-1 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm" />
                  <span className="self-center text-sm text-slate-500">Showing {visibleTokens.length} of {tokens.length}</span>
                </div>
                {visibleTokens.length ? visibleTokens.map((token) => (
                  <article
                    key={token.id}
                    className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6"
                  >
                    <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
                      <div>
                        <div className="flex flex-wrap items-center gap-3">
                          <h2 className="text-2xl font-extrabold tracking-wide text-blue-700">
                            {token.tokenNumber}
                          </h2>

                          <span
                            className={`rounded-full px-3 py-1 text-xs font-semibold ${getStatusStyle(
                              token.status
                            )}`}
                          >
                            {token.status}
                          </span>
                        </div>

                        <p className="mt-3 font-semibold text-slate-900">
                          {token.organizationName}
                        </p>

                        <p className="mt-1 text-sm text-slate-600">
                          {token.serviceName}
                        </p>
                        {token.counter?.label && <p className="mt-1 text-xs text-slate-500">{token.counter.label}{token.counter.location ? ` · ${token.counter.location}` : ""}</p>}
                      </div>

                      <div className="rounded-xl bg-slate-50 px-4 py-3 sm:min-w-36 sm:text-right">
                        <p className="text-xs text-slate-500">
                          Estimated wait
                        </p>

                        <p className="mt-1 text-xl font-bold text-slate-900">
                          {token.estimatedWait ?? 0} min
                        </p>
                      </div>
                    </div>

                    {/* Creation date and cancellation */}
                    <div className="mt-5 flex flex-col justify-between gap-3 border-t border-slate-100 pt-4 sm:flex-row sm:items-center">
                      <p className="text-xs text-slate-500">
                        Created:{" "}
                        {token.createdAt
                          ? formatStoredDateTime(token.createdAt)
                          : "Not available"}
                      </p>

                      {token.status === "Waiting" && (
                        <button
                          type="button"
                          onClick={() => handleCancelToken(token.id)}
                          disabled={cancellingTokenId !== null}
                          className="rounded-lg border border-rose-200 px-4 py-2 text-sm font-semibold text-rose-600 transition hover:bg-rose-50 disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          {cancellingTokenId === token.id
                            ? "Cancelling..."
                            : "Cancel Token"}
                        </button>
                      )}
                    </div>
                  </article>
                )) : <p className="rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500">No active tokens match your search.</p>}
              </section>
            )}
          </>
        )}

        {/* Footer */}
        <p className="mt-6 text-center text-xs leading-5 text-slate-500">
          Your tokens are retrieved from the account and stored in
          the database. They remain available after refreshing
          the page or signing in again.
        </p>
        </>}
      </main>
    </div>
  );
}

export default MyTokensPage;
