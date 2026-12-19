import { useEffect, useMemo, useState } from "react";
import Swal from "sweetalert2";
import { Link, useLocation } from "react-router-dom";
import {
  getStaffQueue,
  getStaffHistory,
  changePassword,
  serveStaffToken,
  completeStaffToken,
  acceptStaffToken,
  rejectStaffToken,
  updateMyStaffAvailability,
  getStaffHandoverOptions,
  handoverStaffShift,
  respondToStaffHandover,
} from "../services/api";
import { downloadStaffHistoryExcel, downloadStaffHistoryPdf } from "../services/staff-report-export";
import useQueueRealtime from "../hooks/useQueueRealtime";
import { formatStoredDateTime } from "../utils/dateTime";
import { Button } from "../components/ui";
import ArrivalCountdown from "../components/ArrivalCountdown";

const EMPTY_TOKENS = [];

function StaffPage({ user }) {
  const location = useLocation();
  const [queue, setQueue] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [actionError, setActionError] = useState("");
  const [processingTokenId, setProcessingTokenId] = useState(null);
  const [arrivalWindowMinutes, setArrivalWindowMinutes] = useState("3");
  const [handoverOpen, setHandoverOpen] = useState(false);
  const [handoverStaff, setHandoverStaff] = useState([]);
  const [handoverTarget, setHandoverTarget] = useState("");
  const [handoverReason, setHandoverReason] = useState("");
  const [handoverBusy, setHandoverBusy] = useState(false);
  const [handoverResponseBusy, setHandoverResponseBusy] = useState(false);
  const [handoverResponseError, setHandoverResponseError] = useState("");
  const [selectedQueueId, setSelectedQueueId] = useState("");

  const loadQueue = async (showRefreshing = false) => {
    try {
      setError("");

      if (showRefreshing) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }

      const data = await getStaffQueue();
      setSelectedQueueId((current) => data.queues?.some((item) => item.queueId === current) ? current : (data.queues?.[0]?.queueId || ""));
      setQueue(data);
    } catch (err) {
      console.error("Load staff queue error:", err);
      setError(
        err?.message || "Unable to load the staff queue."
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    let active = true;
    const refresh = () => getStaffQueue()
      .then((data) => { if (active) { setSelectedQueueId((current) => data.queues?.some((item) => item.queueId === current) ? current : (data.queues?.[0]?.queueId || "")); setQueue(data); } })
      .catch((err) => { if (active) setError(err?.message || "Unable to load the staff queue."); })
      .finally(() => { if (active) setLoading(false); });
    void refresh();
    const intervalId = window.setInterval(refresh, 30000);
    return () => { active = false; window.clearInterval(intervalId); };
  }, []);

  const activeQueue = queue?.queues?.find((item) => item.queueId === selectedQueueId) || queue;
  const waitingTokens = activeQueue?.waitingTokens || EMPTY_TOKENS;
  const currentToken = activeQueue?.currentToken ?? null;
  const acceptedTokens = activeQueue?.acceptedTokens ?? [];
  const allQueueCurrentToken = queue?.queues?.some((item) => item.currentToken) || false;
  const allAcceptedTokens = queue?.queues?.flatMap((item) => item.acceptedTokens || []) || acceptedTokens;
  const allUnresolvedWaiting = queue?.queues?.reduce((sum, item) => sum + (item.waitingTokens?.length || 0), 0) ?? waitingTokens.length;
  const nextWaitingToken = waitingTokens[0] ?? null;
  const nextToken = acceptedTokens[0] ?? nextWaitingToken;
  const availability = queue?.availability || "OFFLINE";
  const pendingHandover = queue?.pendingHandovers?.[0] || null;

  const queueStats = useMemo(() => {
    return {
      waiting: waitingTokens.length,
      completed: activeQueue?.completedCount ?? 0,
    };
  }, [waitingTokens, activeQueue]);

  const handleServeToken = async (tokenId) => {
    try {
      setActionError("");
      setProcessingTokenId(tokenId);

      await serveStaffToken(tokenId);

      await loadQueue(true);
    } catch (err) {
      console.error("Serve token error:", err);
      setActionError(
        err?.message || "Unable to start serving this token."
      );
      // A different staff action or a real-time update may have changed the
      // queue between render and click. Refresh after a rejected action so the
      // controls immediately reflect the server's current token state.
      await loadQueue(true);
    } finally {
      setProcessingTokenId(null);
    }
  };

  const handleCompleteToken = async (tokenId) => {
    try {
      setActionError("");
      setProcessingTokenId(tokenId);

      await completeStaffToken(tokenId);

      await loadQueue(true);
    } catch (err) {
      console.error("Complete token error:", err);
      setActionError(
        err?.message || "Unable to complete this token."
      );
    } finally {
      setProcessingTokenId(null);
    }
  };

  useQueueRealtime(() => {
    void loadQueue(true);
  });

  const handleDecision = async (tokenId, action) => {
    let skipReason = "";
    if (action === "reject") {
      const result = await Swal.fire({
        title: "Skip this token?",
        html: `<label for="skip-reason" class="swal2-label">Choose a reason</label><select id="skip-reason" class="swal2-select"><option value="">Select a reason</option><option value="Visitor did not arrive">Visitor did not arrive</option><option value="Unable to contact visitor">Unable to contact visitor</option><option value="Wrong service or counter">Wrong service or counter</option><option value="Duplicate token">Duplicate token</option><option value="Other">Other</option></select><label id="skip-other-label" for="skip-other" class="swal2-label" hidden>Other reason</label><textarea id="skip-other" class="swal2-textarea" maxlength="300" placeholder="Enter the reason" hidden></textarea>`,
        showCancelButton: true,
        confirmButtonText: "Skip token",
        cancelButtonText: "Keep token",
        confirmButtonColor: "#e11d48",
        didOpen: () => {
          const select = document.getElementById("skip-reason");
          const label = document.getElementById("skip-other-label");
          const field = document.getElementById("skip-other");
          select.addEventListener("change", () => {
            const showOther = select.value === "Other";
            label.hidden = !showOther;
            field.hidden = !showOther;
          });
        },
        preConfirm: () => {
          const selection = document.getElementById("skip-reason").value;
          const other = document.getElementById("skip-other").value.trim();
          const reason = selection === "Other" ? other : selection;
          if (!reason) {
            Swal.showValidationMessage(selection === "Other" ? "Enter the reason for skipping." : "Choose a reason for skipping.");
            return false;
          }
          return reason;
        },
      });
      if (!result.isConfirmed) return;
      skipReason = result.value;
    }

    try {
      setActionError("");
      setProcessingTokenId(tokenId);
      if (action === "accept") await acceptStaffToken(tokenId, Number(arrivalWindowMinutes));
      else await rejectStaffToken(tokenId, skipReason);
      await loadQueue(true);
    } catch (err) {
      setActionError(err?.message || `Unable to ${action} this token.`);
      await loadQueue(true);
    } finally {
      setProcessingTokenId(null);
    }
  };

  const handleAvailabilityChange = async () => {
    const nextAvailability = availability === "ONLINE" ? "OFFLINE" : "ONLINE";
    setActionError("");

    if (nextAvailability === "OFFLINE") {
      const unresolvedCount = allUnresolvedWaiting + allAcceptedTokens.length;
      if (allQueueCurrentToken || unresolvedCount > 0) {
        Swal.fire({
          icon: "warning",
          title: "Active Queue Protection",
          html: `<p>You still have ${allQueueCurrentToken ? "a token currently being served" : ""}${allQueueCurrentToken && unresolvedCount > 0 ? " and " : ""}${unresolvedCount > 0 ? `${unresolvedCount} unresolved token(s)` : ""} across your queues. Please complete or skip them before switching to offline.</p>`,
          confirmButtonColor: "#2563eb",
          confirmButtonText: "Understood",
        });
        return;
      }
    }

    try {
      const result = await updateMyStaffAvailability(nextAvailability);
      setQueue((previous) => ({
        service: null,
        counter: null,
        currentToken: null,
        waitingTokens: [],
        acceptedTokens: [],
        completedCount: 0,
        ...previous,
        availability: result.availability,
      }));
      await loadQueue(true);
    } catch (err) {
      const message = err?.message || "Unable to update your availability.";
      setActionError(message);
      Swal.fire({
        icon: "warning",
        title: "Availability Update Blocked",
        html: `<p>${message}</p>`,
        confirmButtonColor: "#2563eb",
        confirmButtonText: "OK",
      });
    }
  };

  const openHandover = async () => {
    setActionError("");
    try {
      const result = await getStaffHandoverOptions();
      setHandoverStaff(result.staff || []);
      setHandoverTarget(result.staff?.[0]?.id || "");
      setHandoverOpen(true);
    } catch (err) { setActionError(err.message || "Unable to find eligible staff."); }
  };

  const submitHandover = async (event) => {
    event.preventDefault();
    setHandoverBusy(true); setActionError("");
    try {
      const result = await handoverStaffShift(handoverTarget, handoverReason);
      setHandoverOpen(false); setHandoverReason("");
      await loadQueue(true);
      setActionError(result.message || "Handover request sent.");
    } catch (err) { setActionError(err.message || "Unable to hand over this shift."); }
    finally { setHandoverBusy(false); }
  };

  const respondToHandover = async (decision) => {
    if (!pendingHandover || handoverResponseBusy) return;
    setHandoverResponseBusy(true);
    setHandoverResponseError("");
    try {
      const result = await respondToStaffHandover(pendingHandover.id, decision);
      setActionError(result.message || (decision === "ACCEPT" ? "Handover accepted." : "Handover declined."));
      await loadQueue(true);
    } catch (err) {
      setHandoverResponseError(err.message || "Unable to respond to this handover.");
      await loadQueue(true);
    } finally {
      setHandoverResponseBusy(false);
    }
  };

  if (location.pathname.endsWith("/history")) return <><StaffHistoryPage /><StaffHandoverDecisionDialog handover={pendingHandover} busy={handoverResponseBusy} error={handoverResponseError} onRespond={respondToHandover} /></>;
  if (location.pathname.endsWith("/profile")) return <><StaffProfilePage user={user} /><StaffHandoverDecisionDialog handover={pendingHandover} busy={handoverResponseBusy} error={handoverResponseError} onRespond={respondToHandover} /></>;

  if (loading) {
    return (
      <main id="main-content" className="min-h-screen bg-canvas px-4 py-8 sm:px-6">
        <div className="mx-auto max-w-7xl">
          <div className="rounded-3xl border border-slate-200 bg-white p-8 text-center shadow-sm">
            <p className="text-sm font-medium text-slate-600">
              Loading your service queue...
            </p>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main id="main-content" className="min-h-screen bg-canvas px-4 py-8 sm:px-6">
      <div className="mx-auto max-w-7xl space-y-7">

        <StaffHandoverDecisionDialog handover={pendingHandover} busy={handoverResponseBusy} error={handoverResponseError} onRespond={respondToHandover} />

        {/* Header */}
        <section className="space-y-5">
          <div className="relative isolate flex flex-col gap-4 overflow-hidden rounded-[1.6rem] bg-gradient-to-r from-[#121f55] via-[#1a378f] to-[#2858f2] p-5 text-white shadow-xl shadow-blue-950/10 sm:flex-row sm:items-center sm:justify-between sm:p-7">
            <div aria-hidden="true" className="pointer-events-none absolute -right-12 -top-24 -z-10 size-64 rounded-full bg-cyan-300/20 blur-3xl" />
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-blue-100">
                Staff Workspace
              </p>

              <h1 className="mt-2 text-3xl font-black tracking-tight text-white sm:text-4xl">
                Queue Operations
              </h1>

              <p className="mt-2 max-w-2xl text-sm leading-6 text-blue-100">
                Manage the queue for your assigned service. Your service
                assignment is enforced by the backend.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
              <span className={`inline-flex items-center gap-2 rounded-full px-3 py-2 text-xs font-bold ${availability === "ONLINE" ? "bg-emerald-100 text-emerald-800" : availability === "BUSY" ? "bg-amber-100 text-amber-800" : "bg-slate-200 text-slate-700"}`}><span aria-hidden="true" className={`h-2 w-2 rounded-full ${availability === "ONLINE" ? "bg-emerald-500" : availability === "BUSY" ? "bg-amber-500" : "bg-slate-500"}`} />{availability}</span>
              <button type="button" onClick={() => void handleAvailabilityChange()} disabled={refreshing || allQueueCurrentToken} aria-label={availability === "ONLINE" ? "Go offline" : "Go online"} className={`inline-flex h-10 items-center gap-2 rounded-xl border px-3 py-2 text-xs font-bold shadow-sm transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 ${availability === "ONLINE" ? "border-rose-200 bg-white text-rose-700 hover:bg-rose-50" : "border-emerald-200 bg-emerald-600 text-white hover:bg-emerald-700"}`}>
                <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" className="h-4 w-4" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M4 12h16M14 6l6 6-6 6M10 6l-6 6 6 6" /></svg>
                {availability === "ONLINE" ? "Go offline" : "Go online"}
              </button>
              <button type="button" onClick={() => loadQueue(true)} disabled={refreshing} className="inline-flex h-10 items-center rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 transition hover:border-blue-200 hover:bg-blue-50 hover:text-blue-700 disabled:cursor-not-allowed disabled:opacity-60 sm:hidden">
                {refreshing ? "Refreshing…" : "Refresh Queue"}
              </button>
            </div>
          </div>

          <div className="hidden flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-2.5 shadow-sm min-[500px]:flex lg:hidden">
            <nav aria-label="Staff pages" className="flex flex-wrap items-center gap-2">
              <Link to="/staff" className={`rounded-xl px-4 py-2.5 text-sm font-semibold transition ${location.pathname === "/staff" ? "bg-slate-900 text-white" : "text-slate-700 hover:bg-slate-100"}`}>Home</Link>
              <Link to="/staff/history" className={`rounded-xl px-4 py-2.5 text-sm font-semibold transition ${location.pathname.endsWith("/history") ? "bg-slate-900 text-white" : "text-slate-700 hover:bg-slate-100"}`}>History</Link>
            </nav>
          </div>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:flex sm:items-center sm:justify-between sm:gap-4">
          <div><h2 className="font-bold text-slate-900">Shift handover</h2><p className="mt-1 text-sm text-slate-500">Request a handover. Your queue stays yours until the colleague accepts it.</p></div>
          <button type="button" disabled={availability !== "ONLINE" || allQueueCurrentToken} onClick={() => void openHandover()} className="mt-3 shrink-0 rounded-xl border border-blue-200 bg-blue-50 px-4 py-2.5 text-sm font-semibold text-blue-700 disabled:cursor-not-allowed disabled:opacity-50 sm:mt-0">Hand over shift</button>
          {handoverOpen && <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/50 p-4" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setHandoverOpen(false); }}><form onSubmit={submitHandover} className="w-full max-w-lg space-y-4 rounded-2xl bg-white p-5 shadow-2xl"><div><h3 className="text-xl font-bold">Request a queue handover</h3><p className="mt-1 text-sm text-slate-500">Your colleague must accept before the queue moves. Your own assignment stays unchanged.</p></div><label className="block text-sm font-semibold">Colleague<select required value={handoverTarget} onChange={(event) => setHandoverTarget(event.target.value)} className="mt-1 block w-full rounded-xl border border-slate-200 bg-white px-3 py-3" disabled={!handoverStaff.length}><option value="">{handoverStaff.length ? "Select colleague" : "No eligible colleagues are assigned to this service"}</option>{handoverStaff.map((staff) => <option value={staff.id} key={staff.id}>{staff.name} · {staff.availability === "ONLINE" ? "Online" : "Offline"} · own counter: {staff.currentCounter}</option>)}</select></label><label className="block text-sm font-semibold">Handover note<textarea required minLength={3} maxLength={300} rows={3} value={handoverReason} onChange={(event) => setHandoverReason(event.target.value)} placeholder="Add a brief reason or context" className="mt-1 block w-full rounded-xl border border-slate-200 px-3 py-3 font-normal"/></label><p className="text-xs text-slate-500">You can continue working while the request is pending. Finish or resolve your current token before sending the request.</p><div className="flex justify-end gap-2"><button type="button" onClick={() => setHandoverOpen(false)} className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold">Cancel</button><button disabled={handoverBusy || !handoverTarget} className="rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50">{handoverBusy ? "Sending request…" : "Send handover request"}</button></div></form></div>}
        </section>

        {(queue?.queues?.length || 0) > 1 && <section className="rounded-2xl border border-blue-200 bg-white p-4 shadow-sm" aria-label="Choose queue">
          <h2 className="text-base font-bold text-slate-900">Your queues</h2>
          <p className="mt-1 text-sm text-slate-500">Your assigned queue and handed-over queues stay separate. Select one to view and serve its visitors.</p>
          <div className="mt-3 flex flex-wrap gap-2">{queue.queues.map((item) => <button key={item.queueId} type="button" onClick={() => setSelectedQueueId(item.queueId)} aria-pressed={selectedQueueId === item.queueId} className={`rounded-xl border px-4 py-2.5 text-left text-sm font-semibold ${selectedQueueId === item.queueId ? "border-blue-600 bg-blue-600 text-white" : "border-slate-200 bg-white text-slate-700"}`}>
            {item.queueType === "HANDOVER" ? `Handed over · ${item.sourceStaff?.name || "Colleague"}` : "My assigned queue"}<span className="mt-0.5 block text-xs font-normal opacity-80">{item.service.name} · {item.counter?.label || "All counters"} · {item.waitingTokens.length} waiting</span>
          </button>)}</div>
        </section>}

        {/* Error */}
        {error && (
          <section className="rounded-2xl border border-rose-200 bg-rose-50 p-4">
            <p className="text-sm font-medium text-rose-700">
              {error}
            </p>
          </section>
        )}

        {/* Action Error */}
        {actionError && (
          <section className="rounded-2xl border border-amber-200 bg-amber-50 p-4">
            <p className="text-sm font-medium text-amber-700">
              {actionError}
            </p>
          </section>
        )}

        {/* Service information */}
        <section className="grid gap-4 md:grid-cols-3">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Assigned Service
            </p>

            <p className="mt-2 text-xl font-bold text-slate-900">
              {activeQueue?.service?.name || "No service assigned"}
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Assigned Counter Name
            </p>

            <p className="mt-2 text-xl font-bold text-slate-900">
              {activeQueue?.counter?.label || "Not assigned"}
            </p>
            {activeQueue?.counter?.location && <p className="mt-1 text-sm text-slate-500">{activeQueue.counter.location}</p>}
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Queue Status
            </p>

            <p className="mt-2 text-xl font-bold text-slate-900">
              {queueStats.waiting} Waiting
            </p>

            <p className="mt-1 text-sm text-slate-500">
              {queueStats.completed} completed today
            </p>
          </div>
        </section>

        {/* Current Token */}
        <section className="rounded-3xl border border-blue-200 bg-white p-6 shadow-sm">
          <div className="flex flex-col gap-5 md:flex-row md:items-center md:justify-between">
            <div>
              <p className="text-sm font-semibold uppercase tracking-wide text-blue-600">
                Currently Serving
              </p>

              {currentToken ? (
                <>
                  <h2 className="mt-2 text-4xl font-black tracking-tight text-slate-900">
                    {currentToken.tokenNumber}
                  </h2>

                  <p className="mt-2 text-sm text-slate-600">
                    {currentToken.visitor?.name || "Visitor"}
                  </p>
                </>
              ) : (
                <>
                  <h2 className="mt-2 text-2xl font-bold text-slate-400">
                    No token currently serving
                  </h2>

                  <p className="mt-2 text-sm text-slate-500">
                    Start the next waiting token when ready.
                  </p>
                </>
              )}
            </div>

            {currentToken && (
              <button
                type="button"
                onClick={() =>
                  handleCompleteToken(currentToken.id)
                }
                disabled={processingTokenId === currentToken.id}
                className="rounded-xl bg-emerald-600 px-6 py-3 text-sm font-bold text-white transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {processingTokenId === currentToken.id
                  ? "Completing..."
                  : "Mark Completed"}
              </button>
            )}
          </div>
        </section>

        {/* Next Token */}
        <section className="rounded-panel border border-brand-500/30 bg-gradient-to-br from-surface to-brand-50 p-6 shadow-panel sm:p-7">
          <div className="flex flex-col gap-5 md:flex-row md:items-center md:justify-between">
            <div>
              <p className="text-sm font-semibold uppercase tracking-wide text-slate-500">
                Next Token
              </p>

              {nextToken ? (
                <>
                  <h2 className="mt-2 text-3xl font-black text-slate-900">
                    {nextToken.tokenNumber}
                  </h2>

                  <p className="mt-2 text-sm text-slate-600">
                    {nextToken.visitor?.name || "Visitor"}
                  </p>
                </>
              ) : (
                <>
                  <h2 className="mt-2 text-2xl font-bold text-slate-400">
                    Queue is empty
                  </h2>

                  <p className="mt-2 text-sm text-slate-500">
                    There are currently no waiting visitors.
                  </p>
                </>
              )}
            </div>

          </div>
        </section>

        {acceptedTokens.length > 0 && (
          <section className="rounded-panel border border-brand-500/30 bg-brand-50/70 p-5 shadow-panel sm:p-6">
            <h2 className="text-lg font-bold text-slate-900">Ready to serve</h2>
            <p className="mt-1 text-sm text-slate-600">The visitor has a limited time to reach the counter. Start serving before the arrival timer ends.</p>
            <div className="mt-3 divide-y divide-blue-100">
              {acceptedTokens.map((token) => (
                <div key={token.id} className="flex flex-col gap-3 py-3 sm:flex-row sm:items-center sm:justify-between">
                  <div><p className="text-lg font-bold">{token.tokenNumber}</p><p className="text-sm text-slate-600">{token.visitor?.name || "Visitor"}</p><p className="mt-1 text-sm text-amber-700">Arrival time remaining: <ArrivalCountdown deadline={token.arrivalDeadline} /></p></div>
                  <div className="flex flex-col gap-2 sm:flex-row"><Button onClick={() => handleServeToken(token.id)} disabled={queue?.availability !== "ONLINE" || allQueueCurrentToken || Boolean(processingTokenId)}>{processingTokenId === token.id ? "Starting…" : "Start serving"}</Button><Button variant="danger" onClick={() => handleDecision(token.id, "reject")} disabled={queue?.availability !== "ONLINE" || Boolean(processingTokenId)}>Skip token</Button></div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Waiting Queue */}
        <section className="rounded-3xl border border-slate-200 bg-white shadow-sm">
          <div className="border-b border-slate-100 p-6">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0 flex-1">
                <h2 className="text-xl font-bold text-slate-900">
                  Waiting Queue
                </h2>

                <p className="mt-1 text-sm text-slate-500">Accept the next visitor to start their arrival timer.</p>
              </div>

              <span className="inline-flex w-fit shrink-0 whitespace-nowrap rounded-full bg-amber-50 px-3 py-1.5 text-sm font-bold leading-5 text-amber-700">
                {waitingTokens.length} waiting
              </span>
            </div>
            <label className="mt-4 inline-flex items-center gap-3 text-sm font-semibold text-slate-700">Visitor arrival window<select value={arrivalWindowMinutes} onChange={(event) => setArrivalWindowMinutes(event.target.value)} className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"><option value="1">1 minute</option><option value="2">2 minutes</option><option value="3">3 minutes</option><option value="5">5 minutes</option><option value="10">10 minutes</option><option value="15">15 minutes</option></select></label>
          </div>

          {waitingTokens.length === 0 ? (
            <div className="p-10 text-center">
              <p className="text-sm font-medium text-slate-500">
                No visitors are currently waiting.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {waitingTokens.map((token, index) => (
                <div
                  key={token.id}
                  className="flex flex-col gap-4 p-5 md:flex-row md:items-center md:justify-between"
                >
                  <div className="flex items-center gap-4">
                    <div className="flex h-10 w-10 items-center justify-center rounded-full bg-slate-100 text-sm font-bold text-slate-600">
                      {index + 1}
                    </div>

                    <div>
                      <p className="text-lg font-bold text-slate-900">
                        {token.tokenNumber}
                      </p>

                      <p className="text-sm text-slate-500">
                        {token.visitor?.name || "Visitor"}
                      </p>
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <Button onClick={() => handleDecision(token.id, "accept")} disabled={queue?.availability !== "ONLINE" || allQueueCurrentToken || allAcceptedTokens.length > 0 || index > 0 || Boolean(processingTokenId)}>{processingTokenId === token.id ? "Accepting…" : "Accept"}</Button>
                    <Button variant="danger" onClick={() => handleDecision(token.id, "reject")} disabled={queue?.availability !== "ONLINE" || Boolean(processingTokenId)}>Skip token</Button>
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="flex flex-col gap-3 border-t border-slate-100 p-5">
            <p className="text-sm text-slate-500">
              {currentToken
                ? "Complete the current token before the next visitor is accepted."
                : acceptedTokens.length
                  ? `${acceptedTokens[0].tokenNumber} is accepted. Start serving before the arrival timer expires.`
                  : nextWaitingToken
                    ? `${nextWaitingToken.tokenNumber} is next in line for acceptance.`
                    : "No waiting visitors to call."}
            </p>
          </div>
        </section>

        {/* Footer */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5">
          <p className="text-center text-xs leading-5 text-slate-500">
            Queue data is retrieved from the backend database. Staff
            actions are validated server-side against the assigned
            organization and service.
          </p>
        </section>
      </div>
    </main>
  );
}

function StaffHandoverDecisionDialog({ handover, busy, error, onRespond }) {
  if (!handover) return null;
  return <div className="fixed inset-0 z-[110] flex items-center justify-center bg-slate-950/60 p-4" role="presentation"><section role="dialog" aria-modal="true" aria-labelledby="handover-request-title" className="w-full max-w-lg space-y-4 rounded-2xl bg-white p-5 shadow-2xl"><div><p className="text-xs font-bold uppercase tracking-wide text-blue-700">Shift handover request</p><h2 id="handover-request-title" className="mt-1 text-xl font-bold text-slate-900">Accept this queue?</h2><p className="mt-2 text-sm leading-6 text-slate-600">{handover.fromStaff?.name || "A colleague"} wants to hand over their queue to you. Your own queue and assignment remain separate.</p></div><div className="rounded-xl bg-slate-50 p-4 text-sm"><p><span className="font-semibold">Service:</span> {handover.service?.name || "Service"}</p><p className="mt-1"><span className="font-semibold">Counter:</span> {handover.counter?.label || "All counters"}</p><p className="mt-2"><span className="font-semibold">Reason:</span> {handover.reason}</p></div>{error && <p role="alert" className="rounded-lg bg-rose-50 p-3 text-sm text-rose-700">{error}</p>}<div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end"><button type="button" disabled={busy} onClick={() => void onRespond("REJECT")} className="rounded-xl border border-rose-200 px-4 py-2.5 text-sm font-semibold text-rose-700 disabled:opacity-50">{busy ? "Saving…" : "Reject shift"}</button><button type="button" disabled={busy} onClick={() => void onRespond("ACCEPT")} className="rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50">{busy ? "Saving…" : "Accept shift"}</button></div></section></div>;
}

function createHistoryMonthOptions(timezone = "Asia/Kolkata") {
  const current = Object.fromEntries(new Intl.DateTimeFormat("en-CA", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
  }).formatToParts(new Date()).map(({ type, value }) => [type, value]));
  const currentYear = Number(current.year);
  const currentMonth = Number(current.month);
  return Array.from({ length: 12 }, (_, index) => {
    const date = new Date(Date.UTC(currentYear, currentMonth - 1 - index, 1));
    const parts = Object.fromEntries(new Intl.DateTimeFormat("en-CA", {
      timeZone: "UTC",
      year: "numeric",
      month: "2-digit",
    }).formatToParts(date).map(({ type, value }) => [type, value]));
    return {
      value: `${parts.year}-${parts.month}`,
      label: new Intl.DateTimeFormat(undefined, { timeZone: "UTC", month: "long", year: "numeric" }).format(date),
    };
  });
}

function StaffHistoryPage() {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [selectedPeriod, setSelectedPeriod] = useState("today");
  const availableMonths = data?.availableMonths;
  const historyTimezone = data?.timezone;
  const monthOptions = useMemo(() => {
    if (Array.isArray(availableMonths)) {
      return availableMonths.map((value) => ({
        value,
        label: new Intl.DateTimeFormat(undefined, { timeZone: "UTC", month: "long", year: "numeric" })
          .format(new Date(`${value}-01T00:00:00.000Z`)),
      }));
    }
    return createHistoryMonthOptions(historyTimezone);
  }, [availableMonths, historyTimezone]);

  useEffect(() => {
    let active = true;
    getStaffHistory(selectedPeriod === "today" ? null : selectedPeriod)
      .then((result) => { if (active) setData(result); })
      .catch((loadError) => { if (active) setError(loadError.message || "Unable to load history."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [selectedPeriod]);

  const periodLabel = selectedPeriod === "today"
    ? "Today"
    : monthOptions.find((month) => month.value === selectedPeriod)?.label || selectedPeriod;
  const exportData = data ? { ...data, periodLabel } : null;

  return <main id="main-content" className="min-h-screen bg-canvas px-4 py-8 sm:px-6">
    <div className="mx-auto max-w-7xl">
      <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm font-bold uppercase tracking-widest text-blue-700">Staff workspace</p>
          <h1 className="mt-1 text-3xl font-bold">Task History</h1>
          <p className="mt-1 text-sm text-slate-500">{data?.service?.name || "Assigned service"} · {data?.counter?.label || "Assigned counter"}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <label className="text-sm font-semibold text-slate-600">
            <span className="sr-only">Filter task history by day or month</span>
            <select value={selectedPeriod} onChange={(event) => { setLoading(true); setError(""); setSelectedPeriod(event.target.value); }} className="rounded-xl border border-slate-200 bg-white px-3 py-3 text-sm font-medium text-slate-700 shadow-sm focus:border-blue-400 focus:outline-none focus:ring-2 focus:ring-blue-100">
              <option value="today">Today</option>
              {monthOptions.map((month) => <option key={month.value} value={month.value}>{month.label}</option>)}
            </select>
          </label>
          {!loading && exportData && <>
            <button type="button" onClick={() => downloadStaffHistoryPdf(exportData)} className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-slate-700 transition hover:border-blue-300 hover:text-blue-700">Download PDF</button>
            <button type="button" onClick={() => downloadStaffHistoryExcel(exportData)} className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-slate-700 transition hover:border-blue-300 hover:text-blue-700">Download Excel</button>
          </>}
          <Link to="/staff" className="rounded-xl bg-blue-600 px-4 py-3 text-sm font-semibold text-white">Go Back</Link>
        </div>
      </header>
      <p className="mb-4 text-sm text-slate-500">Showing completed and skipped tokens for {periodLabel.toLowerCase()}.</p>
      {error && <p role="alert" className="mb-4 rounded-xl bg-rose-50 p-4 text-sm text-rose-700">{error}</p>}
      {loading ? <p className="rounded-2xl bg-white p-8 text-center text-slate-500">Loading task history…</p> : <>
        <section className="mb-5 grid grid-cols-3 gap-2 sm:gap-4">
          {[["Completed", data?.metrics?.completed], ["Skipped", data?.metrics?.skipped], ["Average handling", data?.metrics?.averageHandlingMinutes == null ? "—" : `${data.metrics.averageHandlingMinutes} min`]].map(([label, value]) => <article key={label} className="min-w-0 rounded-2xl border border-slate-200 bg-white p-3 sm:p-5"><p className="text-xs leading-4 text-slate-500 sm:text-sm">{label}</p><p className="mt-2 break-words text-lg font-bold sm:text-2xl">{value ?? 0}</p></article>)}
        </section>
        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
          <h2 className="border-b border-slate-100 p-5 font-bold">Counter activity</h2>
          {data?.history?.length ? <>
            <p className="px-4 pt-3 text-xs text-slate-500 sm:hidden">Swipe horizontally to view all activity details.</p>
            <div className="overflow-x-auto overscroll-x-contain" role="region" aria-label="Staff counter activity history" tabIndex={0}><table className="w-full min-w-[650px] text-left text-sm"><thead className="bg-slate-50 text-xs uppercase text-slate-500"><tr><th className="px-5 py-3">Token</th><th className="px-5 py-3">Visitor</th><th className="px-5 py-3">Result</th><th className="px-5 py-3">Handling</th><th className="px-5 py-3">Issued</th></tr></thead><tbody className="divide-y divide-slate-100">{data.history.map((token) => <tr key={token.id}><td className="whitespace-nowrap px-5 py-4 font-bold text-blue-700">{token.tokenNumber}</td><td className="whitespace-nowrap px-5 py-4">{token.visitorName}</td><td className="whitespace-nowrap px-5 py-4">{token.status}</td><td className="whitespace-nowrap px-5 py-4">{token.handlingMinutes == null ? "—" : `${token.handlingMinutes} min`}</td><td className="whitespace-nowrap px-5 py-4 text-xs text-slate-500">{formatStoredDateTime(token.issuedAt)}</td></tr>)}</tbody></table></div>
          </> : <p className="p-10 text-center text-sm text-slate-500">No tokens were completed or skipped during {periodLabel.toLowerCase()}.</p>}
        </section>
      </>}
    </div>
  </main>;
}

function StaffProfilePage({ user }) {
  const [queue, setQueue] = useState(null);
  const [passwords, setPasswords] = useState({ currentPassword: "", newPassword: "" });
  const [visible, setVisible] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => { getStaffQueue().then(setQueue).catch((loadError) => setError(loadError.message || "Unable to load assignment details.")); }, []);
  const submit = async (event) => {
    event.preventDefault(); setBusy(true); setError(""); setMessage("");
    try { const result = await changePassword(passwords.currentPassword, passwords.newPassword); setMessage(result.message); setPasswords({ currentPassword: "", newPassword: "" }); }
    catch (submitError) { setError(submitError.message || "Unable to update password."); }
    finally { setBusy(false); }
  };
  return (
    <main id="main-content" className="min-h-screen bg-canvas px-4 py-8 sm:px-6">
      <div className="mx-auto max-w-3xl space-y-5">
        <header className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-[.18em] text-blue-700">Staff workspace</p>
            <h1 className="mt-2 text-3xl font-bold tracking-tight">My profile</h1>
            <p className="mt-1 text-sm text-slate-600">Review your assignment and keep your account secure.</p>
          </div>
          <Link to="/staff" className="inline-flex min-h-11 items-center justify-center rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:border-blue-300 hover:bg-blue-50">← Go back</Link>
        </header>
        {error && <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">{error}</p>}
        {message && <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-700">{message}</p>}
        <section className="rounded-panel border border-line bg-surface p-6 shadow-panel sm:p-7">
          <h2 className="text-xl font-bold">{user?.name}</h2>
          <p className="mt-1 text-sm text-slate-500">{user?.email}</p>
          <dl className="mt-5 divide-y divide-slate-100 text-sm">
            <div className="flex flex-col justify-between gap-1 py-3 sm:flex-row"><dt className="text-slate-500">Sub-organization</dt><dd className="font-semibold sm:text-right">{user?.organization?.name || "—"}</dd></div>
            <div className="flex flex-col justify-between gap-1 py-3 sm:flex-row"><dt className="text-slate-500">Service</dt><dd className="font-semibold sm:text-right">{queue?.service?.name || "—"}</dd></div>
            <div className="flex flex-col justify-between gap-1 py-3 sm:flex-row"><dt className="text-slate-500">Service counter</dt><dd className="font-semibold sm:text-right">{queue?.counter?.label || "—"}{queue?.counter?.location ? <span className="block text-xs font-normal text-slate-500">{queue.counter.location}</span> : null}</dd></div>
          </dl>
        </section>
        <form onSubmit={submit} className="space-y-4 rounded-panel border border-line bg-surface p-6 shadow-panel sm:p-7">
          <div><h2 className="text-lg font-bold">Update password</h2><p className="mt-1 text-sm text-slate-500">Choose a password with at least 8 characters.</p></div>
          <label className="block text-sm font-semibold">Current password<input required autoComplete="current-password" type={visible ? "text" : "password"} value={passwords.currentPassword} onChange={(event) => setPasswords({ ...passwords, currentPassword: event.target.value })} className="mt-1.5 min-h-11 w-full rounded-xl border border-slate-200 bg-white px-4 py-2.5 font-normal" /></label>
          <label className="block text-sm font-semibold">New password<input required autoComplete="new-password" minLength={8} type={visible ? "text" : "password"} value={passwords.newPassword} onChange={(event) => setPasswords({ ...passwords, newPassword: event.target.value })} className="mt-1.5 min-h-11 w-full rounded-xl border border-slate-200 bg-white px-4 py-2.5 font-normal" /></label>
          <label className="flex min-h-11 items-center gap-2 text-sm text-slate-600"><input type="checkbox" checked={visible} onChange={(event) => setVisible(event.target.checked)} className="size-4 accent-blue-600" />Show passwords</label>
          <Button type="submit" disabled={busy}>{busy ? "Updating…" : "Update password"}</Button>
        </form>
      </div>
    </main>
  );
}

export default StaffPage;
