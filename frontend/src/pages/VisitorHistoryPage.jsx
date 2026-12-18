import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { getMyTokenHistory } from "../services/api";
import { formatStoredDateTime } from "../utils/dateTime";

function getCurrentMonth(timezone) {
  const parts = Object.fromEntries(new Intl.DateTimeFormat("en-CA", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
  }).formatToParts(new Date()).map(({ type, value }) => [type, value]));
  return `${parts.year}-${parts.month}`;
}

function formatMonth(month) {
  return new Intl.DateTimeFormat(undefined, {
    timeZone: "UTC",
    month: "long",
    year: "numeric",
  }).format(new Date(`${month}-01T00:00:00.000Z`));
}

function statusClass(status) {
  if (status === "Completed") return "bg-emerald-100 text-emerald-800";
  if (status === "Skipped") return "bg-rose-100 text-rose-800";
  if (status === "Cancelled") return "bg-slate-100 text-slate-700";
  if (status === "Serving") return "bg-blue-100 text-blue-800";
  if (status === "Called") return "bg-violet-100 text-violet-800";
  return "bg-amber-100 text-amber-800";
}

function getOutcome(token) {
  if (token.status === "Skipped") return token.skipReason || "Skipped";
  if (token.status === "Completed") return token.completedAt ? `Completed · ${formatStoredDateTime(token.completedAt)}` : "Completed";
  if (token.status === "Cancelled") return token.cancelledAt ? `Cancelled · ${formatStoredDateTime(token.cancelledAt)}` : "Cancelled";
  if (token.status === "Serving") return "Currently being served";
  if (token.status === "Called") return token.arrivalDeadline ? `Reach the counter by ${formatStoredDateTime(token.arrivalDeadline)}` : "Called to the counter";
  return "Waiting in queue";
}

export default function VisitorHistoryPage() {
  const timezone = useMemo(() => Intl.DateTimeFormat().resolvedOptions().timeZone || "Asia/Kolkata", []);
  const [selectedMonth, setSelectedMonth] = useState(() => getCurrentMonth(timezone));
  const [historyRequest, setHistoryRequest] = useState(() => ({
    month: getCurrentMonth(timezone),
    data: null,
    loading: true,
    error: "",
  }));

  useEffect(() => {
    let active = true;
    getMyTokenHistory(selectedMonth, timezone)
      .then((data) => { if (active) setHistoryRequest({ month: selectedMonth, data, loading: false, error: "" }); })
      .catch((loadError) => { if (active) setHistoryRequest({ month: selectedMonth, data: null, loading: false, error: loadError.message || "Unable to load your token history." }); });
    return () => { active = false; };
  }, [selectedMonth, timezone]);

  const loading = historyRequest.month !== selectedMonth || historyRequest.loading;
  const data = historyRequest.month === selectedMonth ? historyRequest.data : null;
  const error = historyRequest.month === selectedMonth ? historyRequest.error : "";
  const monthOptions = useMemo(() => {
    const months = data?.availableMonths || [selectedMonth];
    return [...new Set([selectedMonth, ...months])]
      .sort((first, second) => second.localeCompare(first))
      .map((month) => ({ value: month, label: formatMonth(month) }));
  }, [data?.availableMonths, selectedMonth]);

  const metrics = data?.metrics || { total: 0, completed: 0, skipped: 0, cancelled: 0 };

  return (
    <main id="main-content" className="min-h-screen bg-canvas px-4 py-8 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-7xl">
        <header className="mb-6 rounded-[1.6rem] bg-gradient-to-r from-[#122055] via-[#193995] to-[#2858f2] p-6 text-white shadow-xl shadow-blue-950/10 sm:p-8">
          <p className="text-[10px] font-bold uppercase tracking-[.2em] text-blue-100">Visitor portal</p>
          <div className="mt-2 flex flex-wrap items-end justify-between gap-4">
            <div>
              <h1 className="text-3xl font-black tracking-tight sm:text-4xl">Token History</h1>
              <p className="mt-2 max-w-2xl text-sm leading-6 text-blue-100 sm:text-base">All queue tokens you’ve generated, organized by the month they were created.</p>
            </div>
            <Link to="/my-tokens" className="inline-flex min-h-11 items-center rounded-xl border border-white/30 bg-white/10 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-white/20">Current tokens</Link>
          </div>
        </header>

        <section className="mb-5 flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:flex-row sm:items-center sm:justify-between sm:p-5">
          <div>
            <h2 className="font-bold text-slate-900">Your generated queues</h2>
            <p className="mt-1 text-sm text-slate-500">Filter your tokens by the month they were issued.</p>
          </div>
          <label className="flex flex-col gap-1.5 text-sm font-semibold text-slate-600 sm:min-w-56">
            <span>Month</span>
            <select value={selectedMonth} onChange={(event) => setSelectedMonth(event.target.value)} className="min-h-11 rounded-xl border border-slate-200 bg-white px-3 text-sm font-medium text-slate-700 focus:border-blue-400 focus:outline-none focus:ring-2 focus:ring-blue-100">
              {monthOptions.map((month) => <option key={month.value} value={month.value}>{month.label}</option>)}
            </select>
          </label>
        </section>

        {error && <p role="alert" className="mb-5 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">{error}</p>}

        {loading ? (
          <div role="status" className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-slate-500">Loading your token history…</div>
        ) : !error && (
          <>
            <section aria-label="Token history summary" className="mb-5 grid grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-4">
              {[["Tokens", metrics.total, "text-slate-900"], ["Completed", metrics.completed, "text-emerald-700"], ["Skipped", metrics.skipped, "text-rose-700"], ["Cancelled", metrics.cancelled, "text-slate-600"]].map(([label, value, color]) => (
                <article key={label} className="min-w-0 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
                  <p className="text-xs text-slate-500 sm:text-sm">{label}</p>
                  <p className={`mt-2 text-2xl font-bold ${color}`}>{value ?? 0}</p>
                </article>
              ))}
            </section>

            <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
              <div className="border-b border-slate-100 p-4 sm:p-5">
                <h2 className="font-bold text-slate-900">Queue activity · {formatMonth(selectedMonth)}</h2>
                <p className="mt-1 text-sm text-slate-500">Your history stays attached to your account, including after a token is completed or cancelled.</p>
              </div>
              {data?.history?.length ? <>
                <p className="px-4 pt-3 text-xs text-slate-500 sm:hidden">Swipe horizontally to view all token details.</p>
                <div className="overflow-x-auto overscroll-x-contain" role="region" aria-label="Visitor token history" tabIndex={0}>
                  <table className="w-full min-w-[760px] text-left text-sm">
                    <thead className="bg-slate-50 text-xs uppercase text-slate-500"><tr><th className="px-5 py-3">Token</th><th className="px-5 py-3">Organization &amp; service</th><th className="px-5 py-3">Status</th><th className="px-5 py-3">Created</th><th className="px-5 py-3">Queue result</th></tr></thead>
                    <tbody className="divide-y divide-slate-100">
                      {data.history.map((token) => (
                        <tr key={token.id}>
                          <td className="whitespace-nowrap px-5 py-4 font-bold text-blue-700">{token.tokenNumber}</td>
                          <td className="px-5 py-4"><span className="block whitespace-nowrap font-semibold text-slate-900">{token.organizationName}</span><span className="mt-1 block whitespace-nowrap text-xs text-slate-500">{token.serviceName}{token.counter?.label ? ` · ${token.counter.label}` : ""}</span></td>
                          <td className="whitespace-nowrap px-5 py-4"><span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${statusClass(token.status)}`}>{token.status}</span></td>
                          <td className="whitespace-nowrap px-5 py-4 text-xs text-slate-500">{formatStoredDateTime(token.createdAt)}</td>
                          <td className="max-w-72 px-5 py-4 text-xs leading-5 text-slate-600">{getOutcome(token)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </> : <div className="px-6 py-12 text-center">
                <p className="font-semibold text-slate-800">No tokens for {formatMonth(selectedMonth)}</p>
                <p className="mt-2 text-sm text-slate-500">Choose another month or generate a token to see it here.</p>
                <Link to="/visitor" className="mt-5 inline-flex min-h-11 items-center rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700">Generate a token</Link>
              </div>}
            </section>
          </>
        )}
      </div>
    </main>
  );
}
