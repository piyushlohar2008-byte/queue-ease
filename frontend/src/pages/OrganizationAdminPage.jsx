import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import useQueueRealtime from "../hooks/useQueueRealtime";
import { formatStoredDateTime, formatStoredTime } from "../utils/dateTime";
import { AdminReportsPage, AdminSettingsPage } from "./AdminInsightsPages";
import {
  changePassword,
  createOrganizationService,
  createOrganizationCounter,
  createStaff,
  getOrganizationAdminDashboard,
  getOrganizationAdminServices,
  getOrganizationTokenAudit,
  getOrganizationAuditLog,
  getStaff,
  updateOrganizationService,
  updateOrganizationCounter,
  updateStaffAssignment,
  updateStaffStatus,
  deleteStaffAccount,
  deleteOrganizationService,
  deleteOrganizationCounter,
  recoverOrganizationToken,
} from "../services/api";

const pages = [
  ["/admin/dashboard", "Dashboard"],
  ["/admin/staff-management", "Staff Management"],
  ["/admin/operations", "Operations & Services"],
  ["/admin/reports", "Reports & Alerts"],
  ["/admin/settings", "Organization Settings"],
];

const defaultSchedule = { days: [1, 2, 3, 4, 5], openTime: "09:00", closeTime: "17:00", queueCutoffTime: "", closedDates: [] };
const dayLabels = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const currentLocalMonth = () => { const now = new Date(); return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`; };

function scheduleLabel(schedule) {
  if (!schedule) return "Schedule not configured";
  const days = (schedule.days || []).map((day) => dayLabels[day - 1]).filter(Boolean).join(", ");
  const closedDateCount = schedule.closedDates?.length || 0;
  return `${days || "No days"} · ${schedule.openTime || "—"}–${schedule.closeTime || "—"}${schedule.queueCutoffTime ? ` · cutoff ${schedule.queueCutoffTime}` : ""}${closedDateCount ? ` · ${closedDateCount} closed date${closedDateCount === 1 ? "" : "s"}` : ""}`;
}

function ScheduleFields({ schedule, onChange }) {
  const value = schedule || defaultSchedule;
  const [dateToAdd, setDateToAdd] = useState("");
  const toggleDay = (day) => {
    const days = value.days?.includes(day)
      ? value.days.filter((item) => item !== day)
      : [...(value.days || []), day].sort();
    onChange({ ...value, days });
  };
  const addClosedDate = () => {
    if (!dateToAdd || value.closedDates?.includes(dateToAdd)) return;
    onChange({ ...value, closedDates: [...(value.closedDates || []), dateToAdd].sort() });
    setDateToAdd("");
  };

  return <fieldset className="rounded-xl border border-slate-200 bg-slate-50 p-3">
    <legend className="px-1 text-sm font-semibold text-slate-800">Operating schedule</legend>
    <div className="mt-1 flex flex-wrap gap-x-3 gap-y-2">
      {dayLabels.map((label, index) => <label key={label} className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700"><input type="checkbox" checked={value.days?.includes(index + 1)} onChange={() => toggleDay(index + 1)} className="h-4 w-4 rounded border-slate-300 text-blue-600" />{label}</label>)}
    </div>
    <div className="mt-3 grid gap-3 sm:grid-cols-3">
      <label className="text-xs font-semibold text-slate-700">Opens<input required type="time" value={value.openTime || ""} onChange={(event) => onChange({ ...value, openTime: event.target.value })} className="mt-1 block w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-sm font-normal" /></label>
      <label className="text-xs font-semibold text-slate-700">Closes<input required type="time" value={value.closeTime || ""} onChange={(event) => onChange({ ...value, closeTime: event.target.value })} className="mt-1 block w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-sm font-normal" /></label>
      <label className="text-xs font-semibold text-slate-700">Queue cutoff <span className="font-normal text-slate-400">optional</span><input type="time" value={value.queueCutoffTime || ""} onChange={(event) => onChange({ ...value, queueCutoffTime: event.target.value })} className="mt-1 block w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-sm font-normal" /></label>
    </div>
    <div className="mt-3">
      <p className="text-xs font-semibold text-slate-700">Closed dates or holidays <span className="font-normal text-slate-400">optional</span></p>
      <div className="mt-1 flex flex-wrap items-center gap-2">
        <label className="text-xs text-slate-600"><span className="sr-only">Choose a closed date</span><input type="date" value={dateToAdd} onChange={(event) => setDateToAdd(event.target.value)} className="rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-sm" /></label>
        <button type="button" disabled={!dateToAdd || value.closedDates?.includes(dateToAdd)} onClick={addClosedDate} className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 disabled:opacity-50">Add closed date</button>
      </div>
      {value.closedDates?.length > 0 && <ul className="mt-2 flex flex-wrap gap-2" aria-label="Scheduled closed dates">{value.closedDates.map((date) => <li key={date} className="inline-flex items-center gap-2 rounded-full bg-rose-50 px-3 py-1 text-xs font-medium text-rose-800"><time dateTime={date}>{date}</time><button type="button" aria-label={`Remove closed date ${date}`} onClick={() => onChange({ ...value, closedDates: value.closedDates.filter((item) => item !== date) })} className="font-bold text-rose-700 hover:text-rose-900">×</button></li>)}</ul>}
    </div>
  </fieldset>;
}

function ScheduleOverrideFields({ schedule, onChange, inheritsLabel }) {
  return <div className="space-y-2">
    <label className="inline-flex items-center gap-2 text-sm font-semibold text-slate-700"><input type="checkbox" checked={Boolean(schedule)} onChange={(event) => onChange(event.target.checked ? (schedule || defaultSchedule) : null)} className="h-4 w-4 rounded border-slate-300 text-blue-600" />Set custom hours</label>
    {schedule ? <ScheduleFields schedule={schedule} onChange={onChange} /> : <p className="rounded-lg bg-blue-50 px-3 py-2 text-xs text-blue-800">Using {inheritsLabel}. Changes to the inherited schedule will apply here automatically.</p>}
  </div>;
}

function OrganizationAdminPage({ user }) {
  const { pathname } = useLocation();
  const path = pathname === "/admin" ? "/admin/dashboard" : pathname;
  const [dashboard, setDashboard] = useState(null);
  const [dashboardUpdatedAt, setDashboardUpdatedAt] = useState(null);
  const [staff, setStaff] = useState([]);
  const [services, setServices] = useState([]);
  const [audit, setAudit] = useState([]);
  const [auditLogs, setAuditLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [staffForm, setStaffForm] = useState({ name: "", email: "", mobile: "", password: "", serviceId: "", counterId: "" });
  const [serviceForm, setServiceForm] = useState({ name: "", description: "", counterLabel: "Counter 1", counterLocation: "", schedule: null });
  const [editingServiceId, setEditingServiceId] = useState("");
  const [confirmDeleteServiceId, setConfirmDeleteServiceId] = useState("");
  const [serviceEditForm, setServiceEditForm] = useState({ name: "", description: "", schedule: null });
  const [passwordForm, setPasswordForm] = useState({ currentPassword: "", newPassword: "" });
  const [showPasswords, setShowPasswords] = useState(false);
  const [auditFilter, setAuditFilter] = useState("ALL");
  const [auditMonth, setAuditMonth] = useState(currentLocalMonth);
  const [staffSearch, setStaffSearch] = useState("");
  const [staffStatusFilter, setStaffStatusFilter] = useState("ALL");
  const [confirmDeleteStaffId, setConfirmDeleteStaffId] = useState("");
  const [recoveringTokenId, setRecoveringTokenId] = useState("");
  const [recoveryReason, setRecoveryReason] = useState("");

  const loadPage = useCallback(async () => {
    try {
      if (path === "/admin/dashboard") {
        const data = await getOrganizationAdminDashboard();
        setDashboard(data);
        setDashboardUpdatedAt(new Date());
      } else if (path === "/admin/staff-management") {
        const [staffData, serviceData] = await Promise.all([getStaff(), getOrganizationAdminServices()]);
        setStaff(staffData);
        setServices(serviceData.services ?? []);
        const initialService = serviceData.services?.find((item) => item.status === "ACTIVE");
        setStaffForm((previous) => ({ ...previous, serviceId: previous.serviceId || initialService?.id || "", counterId: previous.counterId || initialService?.counters?.find((item) => item.status === "ACTIVE")?.id || "" }));
      } else if (path === "/admin/operations") {
        const [serviceData, tokenData, auditData] = await Promise.all([getOrganizationAdminServices(), getOrganizationTokenAudit(auditMonth), getOrganizationAuditLog()]);
        setServices(serviceData.services ?? []);
        setAudit(tokenData.tokens ?? []);
        setAuditLogs(auditData.logs ?? []);
      }
    } catch (loadError) {
      setError(loadError.message || "Unable to load this page.");
    } finally {
      setLoading(false);
    }
  }, [path, auditMonth]);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (!active) return;
      setError("");
      setNotice("");
      setLoading(true);
      return loadPage();
    });
    const refreshInterval = path === "/admin/dashboard" ? 15000 : path === "/admin/operations" ? 30000 : null;
    const intervalId = refreshInterval ? window.setInterval(() => { void loadPage(); }, refreshInterval) : null;
    return () => {
      active = false;
      if (intervalId) window.clearInterval(intervalId);
    };
  }, [path, loadPage]);

  useQueueRealtime(() => {
    if (path === "/admin/dashboard" || path === "/admin/operations") void loadPage();
  });

  const handleCreateStaff = async (event) => {
    event.preventDefault();
    setBusy(true); setError(""); setNotice("");
    try {
      const result = await createStaff(staffForm);
      setNotice(result.message || "Staff account created and assigned to the selected service.");
      setStaffForm({ name: "", email: "", mobile: "", password: "", serviceId: staffForm.serviceId, counterId: staffForm.counterId });
      await loadPage();
    } catch (submitError) { setError(submitError.message || "Unable to create staff account."); }
    finally { setBusy(false); }
  };

  const handleCreateService = async (event) => {
    event.preventDefault();
    setBusy(true); setError(""); setNotice("");
    try {
      await createOrganizationService({
        ...serviceForm,
      });
      setServiceForm({ name: "", description: "", counterLabel: "Counter 1", counterLocation: "", schedule: null });
      setNotice("Service created.");
      await loadPage();
    } catch (submitError) { setError(submitError.message || "Unable to create service."); }
    finally { setBusy(false); }
  };


  const saveCounterDetails = async (counterId, changes) => {
    setBusy(true); setError(""); setNotice("");
    try {
      await updateOrganizationCounter(counterId, changes);
      setNotice("Counter details updated.");
      await loadPage();
      return true;
    } catch (submitError) {
      setError(submitError.message || "Unable to update counter details.");
      return false;
    } finally { setBusy(false); }
  };

  const saveServiceDetails = async (serviceId, changes) => {
    setBusy(true); setError(""); setNotice("");
    try {
      await updateOrganizationService(serviceId, {
        ...changes,
      });
      setNotice("Service details updated.");
      setEditingServiceId("");
      await loadPage();
      return true;
    } catch (submitError) {
      setError(submitError.message || "Unable to update service details.");
      return false;
    } finally { setBusy(false); }
  };

  const removeService = async (service) => {
    setBusy(true); setError(""); setNotice("");
    try {
      const result = await deleteOrganizationService(service.id);
      setConfirmDeleteServiceId("");
      setNotice(result.message || `${service.name} was deleted.`);
      await loadPage();
    } catch (submitError) { setError(submitError.message || "Unable to delete service."); }
    finally { setBusy(false); }
  };

  const removeCounter = async (counter) => {
    setBusy(true); setError(""); setNotice("");
    try {
      const result = await deleteOrganizationCounter(counter.id);
      setNotice(result.message || `${counter.label} was deleted.`);
      await loadPage();
    } catch (submitError) { setError(submitError.message || "Unable to delete counter."); }
    finally { setBusy(false); }
  };


  const changeStaffService = async (person, serviceId) => {
    if (!serviceId || serviceId === person.staffAssignments?.[0]?.service?.id) return;
    const nextService = services.find((item) => item.id === serviceId);
    const nextCounterId = nextService?.counters?.find((counter) => counter.status === "ACTIVE")?.id ?? null;
    setBusy(true); setError(""); setNotice("");
    try {
      await updateStaffAssignment(person.id, { serviceId, counterId: nextCounterId });
      setNotice(`${person.name}'s service assignment was updated.`);
      await loadPage();
    } catch (submitError) { setError(submitError.message || "Unable to change staff assignment."); }
    finally { setBusy(false); }
  };

  const changeStaffCounter = async (person, counterId) => {
    const serviceId = person.staffAssignments?.[0]?.service?.id;
    if (!serviceId || counterId === (person.staffAssignments?.[0]?.counter?.id || "")) return;
    setBusy(true); setError(""); setNotice("");
    try {
      await updateStaffAssignment(person.id, { serviceId, counterId: counterId || null });
      setNotice(`${person.name}'s counter assignment was updated.`);
      await loadPage();
    } catch (submitError) { setError(submitError.message || "Unable to change staff counter."); }
    finally { setBusy(false); }
  };

  const toggleStaffStatus = async (person) => {
    const nextStatus = person.status === "ACTIVE" ? "INACTIVE" : "ACTIVE";
    setBusy(true); setError(""); setNotice("");
    try {
      const result = await updateStaffStatus(person.id, nextStatus);
      setNotice(result.message || `${person.name}'s account is ${nextStatus.toLowerCase()}.`);
      await loadPage();
    } catch (submitError) { setError(submitError.message || "Unable to update staff account."); }
    finally { setBusy(false); }
  };

  const removeStaffAccount = async (person) => {
    setBusy(true); setError(""); setNotice("");
    try {
      const result = await deleteStaffAccount(person.id);
      setConfirmDeleteStaffId("");
      setNotice(result.message || `${person.name}'s staff account was permanently deleted.`);
      await loadPage();
    } catch (submitError) { setError(submitError.message || "Unable to delete staff account."); }
    finally { setBusy(false); }
  };

  const handleChangePassword = async (event) => {
    event.preventDefault(); setBusy(true); setError(""); setNotice("");
    try {
      const result = await changePassword(passwordForm.currentPassword, passwordForm.newPassword);
      setNotice(result.message);
      setPasswordForm({ currentPassword: "", newPassword: "" });
    } catch (submitError) { setError(submitError.message || "Unable to update password."); }
    finally { setBusy(false); }
  };

  const title = pages.find(([href]) => href === path)?.[1] || "Organization Admin";
  const visibleAudit = audit.filter((token) => auditFilter === "ALL" || token.status === auditFilter);
  const visibleStaff = useMemo(() => {
    const query = staffSearch.trim().toLowerCase();
    return staff.filter((person) => {
      if (staffStatusFilter !== "ALL" && person.status !== staffStatusFilter) return false;
      const assignment = person.staffAssignments?.[0];
      const searchable = [person.name, person.email, assignment?.service?.name, assignment?.counter?.label, assignment?.counter?.location];
      return !query || searchable.some((value) => String(value || "").toLowerCase().includes(query));
    });
  }, [staff, staffSearch, staffStatusFilter]);
  const selectedStaffCounter = services
    .find((service) => service.id === staffForm.serviceId)
    ?.counters?.find((counter) => counter.id === staffForm.counterId);

  return (
    <main id="main-content" className="min-h-screen bg-canvas px-3 py-5 text-ink sm:px-6 sm:py-8 lg:px-8">
      <div className="mx-auto max-w-7xl">
        <header className="relative isolate mb-5 overflow-hidden rounded-[1.4rem] bg-gradient-to-r from-[#121f55] via-[#1a378f] to-[#2858f2] px-4 py-5 text-white shadow-xl shadow-blue-950/10 sm:mb-7 sm:rounded-[1.6rem] sm:px-8 sm:py-8">
          <div aria-hidden="true" className="pointer-events-none absolute -right-12 -top-24 -z-10 size-72 rounded-full bg-cyan-300/20 blur-3xl" />
          <p className="break-words text-[10px] font-bold uppercase tracking-[.16em] text-blue-100 sm:tracking-[.2em]">Organization admin · {dashboard?.organization?.name || user?.organization?.name || "Your organization"}</p>
          <h1 className="mt-2 break-words text-2xl font-black leading-tight tracking-tight text-white sm:text-4xl">{title}</h1>
          <p className="mt-2 max-w-2xl text-sm leading-5 text-blue-100 sm:leading-6">Manage services, staff, and queue operations for your sub-organization.</p>
        </header>
        <nav className="mb-6 hidden flex-wrap gap-2 min-[500px]:flex min-[1200px]:hidden" aria-label="Organization admin pages">{pages.map(([href, label]) => <Link key={href} to={href} aria-current={href === path ? "page" : undefined} className={`rounded-xl px-4 py-2.5 text-sm font-semibold transition-colors ${href === path ? "bg-blue-600 text-white" : "border border-slate-200 bg-white text-slate-700 hover:border-blue-300 hover:bg-blue-50"}`}>{label}</Link>)}</nav>
        {error && <div role="alert" className="mb-4 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">{error}</div>}
        {notice && <div role="status" className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800">{notice}</div>}
        {loading ? <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-slate-500">Loading organization data…</div> : (
          <>
            {path === "/admin/dashboard" && (() => {
              const metrics = dashboard?.metrics || {};
              const queueStates = [
                { label: "Waiting", value: metrics.waiting ?? 0, color: "bg-amber-400" },
                { label: "Serving", value: metrics.serving ?? 0, color: "bg-blue-500" },
                { label: "Completed", value: metrics.completed ?? 0, color: "bg-emerald-500" },
              ];
              const queueTotal = queueStates.reduce((total, item) => total + item.value, 0);
              const cards = [
                { label: "Visitors today", value: metrics.tokensToday, detail: "Tokens issued today", icon: "↗", tint: "bg-blue-50 text-blue-700" },
                { label: "Total counters", value: metrics.totalCounters, detail: "Active service counters", icon: "≋", tint: "bg-violet-50 text-violet-700" },
                { label: "Total staff", value: metrics.totalStaff, detail: "Staff accounts", icon: "◎", tint: "bg-emerald-50 text-emerald-700" },
                { label: "Active services", value: metrics.services, detail: "Services accepting visitors", icon: "▤", tint: "bg-amber-50 text-amber-700" },
              ];
              const staffStates = [
                { label: "Online", value: metrics.availability?.ONLINE, color: "bg-emerald-500", tint: "text-emerald-700" },
                { label: "Busy", value: metrics.availability?.BUSY, color: "bg-amber-400", tint: "text-amber-700" },
                { label: "Offline", value: metrics.availability?.OFFLINE, color: "bg-slate-300", tint: "text-slate-600" },
              ];
              const staffTotal = staffStates.reduce((total, item) => total + (item.value ?? 0), 0);
              return (
                <section className="space-y-4 sm:space-y-5" aria-label="Organization dashboard">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div><h2 className="text-xl font-bold">Today at a glance</h2><p className="mt-1 text-sm text-slate-500">A live summary of your organization.</p></div>
                    <div className="flex items-center gap-3"><span className="text-xs text-slate-500">{dashboardUpdatedAt ? `Updated ${formatStoredTime(dashboardUpdatedAt)}` : "Updating…"}</span><button type="button" disabled={loading} onClick={() => { setError(""); setLoading(true); void loadPage(); }} className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-semibold text-slate-700 shadow-sm transition hover:border-blue-300 hover:text-blue-700 disabled:opacity-60"><span aria-hidden="true" className={loading ? "animate-spin" : ""}>↻</span>Refresh</button></div>
                  </div>
                  <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
                    {cards.map((card) => <article key={card.label} className="rounded-panel border border-line bg-surface p-3 shadow-panel transition duration-200 hover:shadow-panel-hover sm:p-5"><div className="flex items-start justify-between gap-2"><div className="min-w-0"><p className="text-xs font-medium leading-4 text-ink-muted sm:text-sm">{card.label}</p><p className="mt-1.5 text-2xl font-bold tracking-tight text-ink sm:mt-2 sm:text-3xl">{card.value ?? "—"}</p></div><span aria-hidden="true" className={`grid h-8 w-8 shrink-0 place-items-center rounded-lg text-base font-bold sm:h-10 sm:w-10 sm:rounded-xl sm:text-lg ${card.tint}`}>{card.icon}</span></div><div className="mt-3 border-t border-line pt-2.5 sm:mt-4 sm:pt-3"><span className="text-xs leading-4 text-ink-muted">{card.detail}</span></div></article>)}
                  </div>
                  <div className="grid gap-4 lg:grid-cols-2 lg:gap-5">
                    <article className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5"><div className="flex items-center justify-between gap-3"><div><h3 className="font-bold">Queue flow</h3><p className="mt-1 text-sm text-slate-500">Today’s tokens by current status</p></div><Link to="/admin/operations" className="rounded-lg px-3 py-2 text-sm font-semibold text-blue-700 hover:bg-blue-50">View token log <span aria-hidden="true">→</span></Link></div><div className="mt-5 flex h-3 overflow-hidden rounded-full bg-slate-100" role="img" aria-label={`Queue flow: ${queueStates.map((item) => `${item.value} ${item.label.toLowerCase()}`).join(", ")}`}>{queueStates.map((item) => <span key={item.label} className={`${item.color} transition-all duration-500`} style={{ width: `${queueTotal ? item.value / queueTotal * 100 : 0}%` }} />)}</div><div className="mt-4 grid grid-cols-3 gap-2">{queueStates.map((item) => <div key={item.label} className="rounded-xl bg-slate-50 p-3"><p className="flex items-center gap-2 text-xs text-slate-500"><span className={`h-2 w-2 rounded-full ${item.color}`} />{item.label}</p><p className="mt-1 text-xl font-bold">{metrics[item.label === "Serving" ? "serving" : item.label.toLowerCase()] ?? 0}</p></div>)}</div></article>
                    <article className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5"><div className="flex items-center justify-between gap-3"><div><h3 className="font-bold">Team availability</h3><p className="mt-1 text-sm text-slate-500">Live staff status across your organization</p></div><Link to="/admin/staff-management" className="rounded-lg px-3 py-2 text-sm font-semibold text-blue-700 hover:bg-blue-50">Manage staff <span aria-hidden="true">→</span></Link></div><div className="mt-5 flex h-3 overflow-hidden rounded-full bg-slate-100" role="img" aria-label={`Team availability: ${staffStates.map((item) => `${item.value ?? 0} ${item.label.toLowerCase()}`).join(", ")}`}>{staffStates.map((item) => <span key={item.label} className={`${item.color} transition-all duration-500`} style={{ width: `${staffTotal ? (item.value ?? 0) / staffTotal * 100 : 0}%` }} />)}</div><div className="mt-4 grid grid-cols-3 gap-2">{staffStates.map((item) => <div key={item.label} className="rounded-xl bg-slate-50 p-3"><p className={`text-xs ${item.tint}`}>{item.label}</p><p className="mt-1 text-xl font-bold">{item.value ?? 0}</p></div>)}</div></article>
                  </div>
                  <div className="rounded-2xl bg-blue-950 p-5 text-white sm:flex sm:items-center sm:justify-between"><div><p className="text-sm font-semibold">Need to make a change?</p><p className="mt-1 text-sm text-blue-200">Jump straight into common organization tasks.</p></div><div className="mt-4 flex flex-wrap gap-2 sm:mt-0"><Link to="/admin/staff-management" className="rounded-lg bg-white px-3.5 py-2.5 text-sm font-semibold text-blue-950 transition hover:bg-blue-50">＋ Add staff</Link><Link to="/admin/operations" className="rounded-lg border border-white/20 px-3.5 py-2.5 text-sm font-semibold text-white transition hover:bg-white/10">Manage services & counters</Link></div></div>
                  <p className="text-xs text-slate-500">Metrics use today’s database queue sessions. Dashboard totals refresh automatically every 15 seconds.</p>
                </section>
              );
            })()}

            {path === "/admin/staff-management" && (
              <section className="grid gap-5 xl:grid-cols-[minmax(300px,.8fr)_minmax(0,1.2fr)]">
                <form onSubmit={handleCreateStaff} className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                  <div><h2 className="text-lg font-bold">Onboard staff</h2><p className="mt-1 text-sm text-slate-500">Each staff member is assigned to exactly one active service.</p></div>
                  <label className="block text-sm font-semibold">Full name<input required maxLength={100} value={staffForm.name} onChange={(event) => setStaffForm({ ...staffForm, name: event.target.value })} className="mt-1.5 w-full rounded-xl border border-slate-200 px-4 py-3 font-normal" /></label>
                  <label className="block text-sm font-semibold">Email<input type="email" required value={staffForm.email} onChange={(event) => setStaffForm({ ...staffForm, email: event.target.value })} className="mt-1.5 w-full rounded-xl border border-slate-200 px-4 py-3 font-normal" /></label>
                  <label className="block text-sm font-semibold">Mobile number<input type="tel" value={staffForm.mobile} onChange={(event) => setStaffForm({ ...staffForm, mobile: event.target.value })} className="mt-1.5 w-full rounded-xl border border-slate-200 px-4 py-3 font-normal" /></label>
                  <label className="block text-sm font-semibold">Assigned service<select required value={staffForm.serviceId} onChange={(event) => { const selected = services.find((item) => item.id === event.target.value); setStaffForm({ ...staffForm, serviceId: event.target.value, counterId: selected?.counters?.find((counter) => counter.status === "ACTIVE")?.id || "" }); }} className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-4 py-3 font-normal"><option value="">Choose one service</option>{services.filter((item) => item.status === "ACTIVE").map((service) => <option key={service.id} value={service.id}>{service.name}</option>)}</select></label>
                  <label className="block text-sm font-semibold">Counter (optional)<select value={staffForm.counterId} onChange={(event) => setStaffForm({ ...staffForm, counterId: event.target.value })} className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-4 py-3 font-normal"><option value="">No specific counter</option>{services.find((item) => item.id === staffForm.serviceId)?.counters?.filter((counter) => counter.status === "ACTIVE").map((counter) => <option key={counter.id} value={counter.id}>{counter.label}{counter.location ? ` · ${counter.location}` : ""}</option>)}</select></label>
                  {selectedStaffCounter?.location && <p className="-mt-2 rounded-lg bg-blue-50 px-3 py-2 text-sm text-blue-800"><span className="font-semibold">Counter location:</span> {selectedStaffCounter.location}</p>}
                  <label className="block text-sm font-semibold">Temporary password<input type="password" minLength={8} required autoComplete="new-password" value={staffForm.password} onChange={(event) => setStaffForm({ ...staffForm, password: event.target.value })} className="mt-1.5 w-full rounded-xl border border-slate-200 px-4 py-3 font-normal" /></label>
                  <button disabled={busy || !staffForm.serviceId} className="w-full rounded-xl bg-blue-600 px-4 py-3 font-semibold text-white disabled:opacity-50">{busy ? "Saving…" : "Create staff account"}</button>
                </form>

                <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                  <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="text-lg font-bold">Staff directory</h2><span className="text-sm font-medium text-slate-500">Showing {visibleStaff.length} of {staff.length}</span></div>
                  <div className="mt-4 grid gap-3 sm:grid-cols-[minmax(0,1fr)_140px]">
                    <input aria-label="Search staff directory" value={staffSearch} onChange={(event) => setStaffSearch(event.target.value)} placeholder="Search name, email, service or counter" className="w-full rounded-lg border border-slate-200 px-3 py-2.5 text-sm" />
                    <select aria-label="Filter staff by status" value={staffStatusFilter} onChange={(event) => setStaffStatusFilter(event.target.value)} className="rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm"><option value="ALL">All statuses</option><option value="ACTIVE">Active</option><option value="INACTIVE">Inactive</option></select>
                  </div>
                  {visibleStaff.length ? <div className="mt-2 divide-y divide-slate-100">{visibleStaff.map((person) => {
                    const assignment = person.staffAssignments?.[0];
                    const assignedService = services.find((service) => service.id === assignment?.service?.id);
                    const activeCounters = assignedService?.counters?.filter((counter) => counter.status === "ACTIVE") ?? [];
                    return <article key={person.id} className="flex w-full min-w-0 flex-col gap-3 py-4">
                      <div className="w-full min-w-0"><p className="break-words font-semibold">{person.name}</p><p className="break-words text-sm text-slate-500">{person.email}</p><p className="mt-1 break-words text-xs text-slate-600">{assignment?.service?.name || "No service"}{assignment?.counter?.label ? ` · ${assignment.counter.label}` : ""}{assignment?.counter?.location ? ` · ${assignment.counter.location}` : ""} · {person.status}</p></div>
                      <div className="grid w-full min-w-0 grid-cols-1 gap-2 sm:grid-cols-2 sm:items-end">
                        <label className="block min-w-0 text-xs font-semibold text-slate-600">Change service<select aria-label={`Change service for ${person.name}`} value={assignment?.service?.id || ""} disabled={busy || person.status !== "ACTIVE"} onChange={(event) => void changeStaffService(person, event.target.value)} className="mt-1 block w-full min-w-0 max-w-full rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-sm font-normal"><option value="" disabled>Choose service</option>{services.filter((item) => item.status === "ACTIVE").map((service) => <option key={service.id} value={service.id}>{service.name}</option>)}</select></label>
                        {assignment?.service && <label className="block min-w-0 text-xs font-semibold text-slate-600">Change counter<select aria-label={`Change counter for ${person.name}`} value={assignment.counter?.id || ""} disabled={busy || person.status !== "ACTIVE"} onChange={(event) => void changeStaffCounter(person, event.target.value)} className="mt-1 block w-full min-w-0 max-w-full rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-sm font-normal"><option value="">No specific counter</option>{activeCounters.map((counter) => <option key={counter.id} value={counter.id}>{counter.label}{counter.location ? ` · ${counter.location}` : ""}</option>)}</select></label>}
                        <div className="flex flex-wrap items-center gap-2 sm:col-span-2">
                          <button type="button" disabled={busy} onClick={() => void toggleStaffStatus(person)} className={`w-fit self-start rounded-lg px-3 py-1.5 text-xs font-semibold ${person.status === "ACTIVE" ? "bg-rose-50 text-rose-700" : "bg-emerald-50 text-emerald-700"}`}>{person.status === "ACTIVE" ? "Deactivate" : "Reactivate"}</button>
                          <button type="button" disabled={busy} onClick={() => setConfirmDeleteStaffId(confirmDeleteStaffId === person.id ? "" : person.id)} className="w-fit rounded-lg border border-rose-200 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-50">Delete account</button>
                        </div>
                      </div>
                      {confirmDeleteStaffId === person.id && <div className="w-full rounded-xl border border-rose-200 bg-rose-50 p-3" role="alert"><p className="text-sm font-semibold text-rose-900">Permanently delete {person.name}’s staff account?</p><p className="mt-1 text-xs leading-5 text-rose-800">The account and its sign-in access will be removed. Queue history will remain, and the staff member’s account reference will be detached. This cannot be undone. A staff member currently serving a token must finish it before deletion.</p><div className="mt-3 flex flex-wrap gap-2"><button type="button" disabled={busy} onClick={() => void removeStaffAccount(person)} className="rounded-lg bg-rose-600 px-3 py-2 text-xs font-semibold text-white disabled:opacity-50">{busy ? "Deleting…" : "Permanently delete account"}</button><button type="button" disabled={busy} onClick={() => setConfirmDeleteStaffId("")} className="rounded-lg border border-rose-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700">Cancel</button></div></div>}
                    </article>;
                  })}</div> : <p className="py-12 text-center text-sm text-slate-500">{staff.length ? "No staff match your search or status filter." : "No staff accounts yet."}</p>}
                </section>
              </section>
            )}

            {path === "/admin/operations" && (
              <section className="space-y-5">
                <div className="grid gap-5 lg:grid-cols-[.8fr_1.2fr]">
                  <form onSubmit={handleCreateService} className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                    <div><h2 className="text-lg font-bold">Add a service</h2><p className="mt-1 text-sm text-slate-500">Visitors can join queues for active services.</p></div>
                    <label className="block text-sm font-semibold">Service name<input required maxLength={100} value={serviceForm.name} onChange={(event) => setServiceForm({ ...serviceForm, name: event.target.value })} className="mt-1.5 w-full rounded-xl border border-slate-200 px-4 py-3 font-normal" /></label>
                    <label className="block text-sm font-semibold">Description<textarea rows={3} value={serviceForm.description} onChange={(event) => setServiceForm({ ...serviceForm, description: event.target.value })} className="mt-1.5 w-full rounded-xl border border-slate-200 px-4 py-3 font-normal" /></label>
                    <ScheduleOverrideFields schedule={serviceForm.schedule} onChange={(schedule) => setServiceForm({ ...serviceForm, schedule })} inheritsLabel="organization operating hours" />
                    <div className="border-t border-slate-100 pt-4"><h3 className="text-sm font-bold">First service counter</h3><p className="mt-1 text-xs text-slate-500">A first counter is created with this service. You can add more counters below.</p></div>
                    <label className="block text-sm font-semibold">Counter name<input required maxLength={80} value={serviceForm.counterLabel} onChange={(event) => setServiceForm({ ...serviceForm, counterLabel: event.target.value })} placeholder="Counter 1" className="mt-1.5 w-full rounded-xl border border-slate-200 px-4 py-3 font-normal" /></label>
                    <label className="block text-sm font-semibold">Counter location<input maxLength={200} value={serviceForm.counterLocation} onChange={(event) => setServiceForm({ ...serviceForm, counterLocation: event.target.value })} placeholder="Ground floor, Room 3" className="mt-1.5 w-full rounded-xl border border-slate-200 px-4 py-3 font-normal" /></label>
                    <button disabled={busy} className="rounded-xl bg-blue-600 px-4 py-3 font-semibold text-white disabled:opacity-50">Add service</button>
                  </form>
                  <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                    <h2 className="text-lg font-bold">Services</h2>
                    {services.length ? <div className="mt-3 divide-y divide-slate-100">{services.map((service) => (
                      <article key={service.id} className="py-4">
                        {editingServiceId === service.id ? (
                          <form onSubmit={(event) => { event.preventDefault(); void saveServiceDetails(service.id, serviceEditForm); }} className="grid gap-3 sm:grid-cols-2">
                            <label className="block text-sm font-semibold">Service name<input required maxLength={100} value={serviceEditForm.name} onChange={(event) => setServiceEditForm({ ...serviceEditForm, name: event.target.value })} className="mt-1.5 w-full rounded-xl border border-slate-200 px-3 py-2.5 font-normal" /></label>
                            <label className="block text-sm font-semibold sm:col-span-2">Description<textarea rows={2} maxLength={1000} value={serviceEditForm.description} onChange={(event) => setServiceEditForm({ ...serviceEditForm, description: event.target.value })} className="mt-1.5 w-full rounded-xl border border-slate-200 px-3 py-2.5 font-normal" /></label>
                            <div className="sm:col-span-2"><ScheduleOverrideFields schedule={serviceEditForm.schedule} onChange={(schedule) => setServiceEditForm({ ...serviceEditForm, schedule })} inheritsLabel="organization operating hours" /></div>
                            <div className="flex gap-2 sm:col-span-2"><button type="submit" disabled={busy} className="rounded-lg bg-blue-600 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50">{busy ? "Saving…" : "Save details"}</button><button type="button" disabled={busy} onClick={() => setEditingServiceId("")} className="rounded-lg border border-slate-200 px-3 py-2 text-sm font-semibold">Cancel</button></div>
                          </form>
                        ) : (
                          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                            <div><p className="font-semibold">{service.name}</p><p className="mt-1 text-sm text-slate-600">{service.description || "No description added"}</p><p className="mt-1 text-xs text-slate-500">{service._count?.staffAssignments ?? 0} staff assignments</p><p className="mt-1 text-xs font-medium text-blue-700">Operating: {service.settings?.operatingSchedule ? scheduleLabel(service.settings.operatingSchedule) : "Using organization hours"}</p></div>
                            <div className="flex flex-wrap gap-2"><button type="button" disabled={busy} onClick={() => { setEditingServiceId(service.id); setServiceEditForm({ name: service.name, description: service.description || "", schedule: service.settings?.operatingSchedule || null }); }} className="qe-edit-details-button">Edit schedule & details</button><button type="button" disabled={busy} onClick={() => setConfirmDeleteServiceId(confirmDeleteServiceId === service.id ? "" : service.id)} className="rounded-lg border border-rose-200 px-3 py-2 text-sm font-semibold text-rose-700 hover:bg-rose-50">Delete service</button></div>
                          </div>
                        )}
                        {confirmDeleteServiceId === service.id && editingServiceId !== service.id && <div className="mt-3 rounded-xl border border-rose-200 bg-rose-50 p-3"><p className="text-sm font-semibold text-rose-900">Delete {service.name} and its historical queue data?</p><p className="mt-1 text-xs text-rose-800">Active tokens prevent deletion. This cannot be undone.</p><div className="mt-3 flex gap-2"><button type="button" disabled={busy} onClick={() => void removeService(service)} className="rounded-lg bg-rose-600 px-3 py-2 text-xs font-semibold text-white">{busy ? "Deleting…" : "Confirm delete"}</button><button type="button" disabled={busy} onClick={() => setConfirmDeleteServiceId("")} className="rounded-lg border border-rose-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700">Cancel</button></div></div>}
                      </article>
                    ))}</div> : <p className="py-10 text-center text-sm text-slate-500">No services configured.</p>}
                  </section>
                </div>
              </section>
            )}

            {path === "/admin/operations" && <CounterManager services={services} busy={busy} onCreate={async (counter) => { setBusy(true); setError(""); setNotice(""); try { await createOrganizationCounter(counter); setNotice("Counter created."); await loadPage(); return true; } catch (submitError) { setError(submitError.message || "Unable to create counter."); return false; } finally { setBusy(false); } }} onUpdate={saveCounterDetails} onDelete={removeCounter} />}

            {path === "/admin/operations" && <section className="mt-5 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"><div className="flex flex-col gap-3 border-b border-slate-100 p-5 sm:flex-row sm:items-center sm:justify-between"><div><h2 className="text-lg font-bold">Token history & recovery</h2><p className="mt-1 text-sm text-slate-500">Choose a month to review tokens and recover completed or skipped tokens with a recorded reason.</p></div><div className="grid gap-2 sm:grid-cols-2"><label className="text-xs font-semibold">Month<input type="month" value={auditMonth} onChange={(event) => setAuditMonth(event.target.value)} className="mt-1 block rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"/></label><label className="text-xs font-semibold">Status<select value={auditFilter} onChange={(event) => setAuditFilter(event.target.value)} className="mt-1 block rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"><option value="ALL">All statuses</option>{["WAITING", "CALLED", "SERVING", "COMPLETED", "SKIPPED", "CANCELLED"].map((status) => <option key={status}>{status}</option>)}</select></label></div></div>{visibleAudit.length ? <><p className="px-4 pt-3 text-xs text-slate-500 sm:hidden">Swipe horizontally to view all token details.</p><div className="overflow-x-auto overscroll-x-contain" role="region" aria-label="Token log" tabIndex={0}><table className="w-full min-w-[760px] text-left text-sm"><thead className="bg-slate-50 text-xs uppercase text-slate-500"><tr><th className="px-5 py-3">Token</th><th className="px-5 py-3">Service</th><th className="px-5 py-3">Visitor</th><th className="px-5 py-3">Status</th><th className="px-5 py-3">Issued</th><th className="px-5 py-3">Admin action</th></tr></thead><tbody className="divide-y divide-slate-100">{visibleAudit.map((token) => <tr key={token.id}><td className="whitespace-nowrap px-5 py-4 font-bold text-blue-700">{token.tokenNumber}</td><td className="whitespace-nowrap px-5 py-4">{token.service?.name}</td><td className="whitespace-nowrap px-5 py-4">{token.visitor?.name || "Guest"}</td><td className="whitespace-nowrap px-5 py-4">{token.status}</td><td className="whitespace-nowrap px-5 py-4 text-xs text-slate-500">{formatStoredDateTime(token.issuedAt)}</td><td className="px-5 py-3">{["COMPLETED", "SKIPPED"].includes(token.status) && (recoveringTokenId === token.id ? <form className="flex min-w-56 flex-col gap-2" onSubmit={async (event) => { event.preventDefault(); setBusy(true); setError(""); try { const result = await recoverOrganizationToken(token.id, recoveryReason); setNotice(result.message || "Token restored to the end of the queue."); setRecoveringTokenId(""); setRecoveryReason(""); await loadPage(); } catch (e) { setError(e.message || "Unable to recover token."); } finally { setBusy(false); } }}><input required minLength={3} maxLength={300} value={recoveryReason} onChange={(event) => setRecoveryReason(event.target.value)} placeholder="Reason for recovery" className="rounded-lg border border-slate-200 px-2.5 py-2 text-xs"/><div className="flex gap-2"><button disabled={busy} className="rounded-lg bg-blue-600 px-2.5 py-1.5 text-xs font-semibold text-white">Restore to queue</button><button type="button" onClick={() => { setRecoveringTokenId(""); setRecoveryReason(""); }} className="rounded-lg border px-2.5 py-1.5 text-xs">Cancel</button></div></form> : <button type="button" onClick={() => setRecoveringTokenId(token.id)} className="rounded-lg border border-blue-200 px-3 py-1.5 text-xs font-semibold text-blue-700 hover:bg-blue-50">Recover token</button>)}</td></tr>)}</tbody></table></div></> : <p className="p-8 text-center text-sm text-slate-500">No tokens match this filter for {auditMonth}.</p>}</section>}

            {path === "/admin/operations" && <div className="mt-5"><AuditLogPanel logs={auditLogs} /></div>}

            {path === "/admin/reports" && <AdminReportsPage />}
            {path === "/admin/settings" && <AdminSettingsPage />}

            {path === "/admin/profile" && (
              <section className="mx-auto max-w-2xl space-y-5">
                <Link to="/admin/dashboard" className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:border-blue-200 hover:bg-blue-50 hover:text-blue-700">
                  <span aria-hidden="true">←</span> Go back
                </Link>
                <article className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"><p className="text-xs font-bold uppercase tracking-wider text-blue-700">My Profile</p><h2 className="mt-2 text-2xl font-bold">{user?.name}</h2><p className="mt-1 text-slate-500">{user?.email}</p><p className="mt-4 text-sm text-slate-600">Organization: {user?.organizationName || user?.organization?.name || "Assigned sub-organization"}</p></article>
                <form onSubmit={handleChangePassword} className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"><div><h2 className="text-lg font-bold">Update password</h2><p className="mt-1 text-sm text-slate-500">Your current session stays open; other sessions are signed out.</p></div><label className="block text-sm font-semibold">Current password<input type={showPasswords ? "text" : "password"} autoComplete="current-password" required value={passwordForm.currentPassword} onChange={(event) => setPasswordForm({ ...passwordForm, currentPassword: event.target.value })} className="mt-1.5 w-full rounded-xl border border-slate-200 px-4 py-3 font-normal" /></label><label className="block text-sm font-semibold">New password<input type={showPasswords ? "text" : "password"} autoComplete="new-password" minLength={8} required value={passwordForm.newPassword} onChange={(event) => setPasswordForm({ ...passwordForm, newPassword: event.target.value })} className="mt-1.5 w-full rounded-xl border border-slate-200 px-4 py-3 font-normal" /></label><label className="flex items-center gap-2 text-sm text-slate-600"><input type="checkbox" checked={showPasswords} onChange={(event) => setShowPasswords(event.target.checked)} className="accent-blue-600" />Show passwords</label><div className="flex gap-3"><button disabled={busy} className="rounded-xl bg-blue-600 px-5 py-3 text-sm font-semibold text-white">Update password</button></div></form>
              </section>
            )}
          </>
        )}
      </div>
    </main>
  );
}

function CounterManager({ services, busy, onCreate, onUpdate, onDelete }) {
  const [form, setForm] = useState({ serviceId: "", label: "", location: "", schedule: null });
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [editingCounterId, setEditingCounterId] = useState("");
  const [confirmDeleteCounterId, setConfirmDeleteCounterId] = useState("");
  const [editForm, setEditForm] = useState({ label: "", location: "", schedule: null });
  const activeServices = services.filter((service) => service.status === "ACTIVE");
  const selectedService = activeServices.find((service) => service.id === form.serviceId);
  const query = search.trim().toLowerCase();
  const visibleServices = services.map((service) => {
    const serviceMatches = service.name.toLowerCase().includes(query);
    const counters = (service.counters || []).filter((counter) => {
      if (statusFilter !== "ALL" && counter.status !== statusFilter) return false;
      return !query || serviceMatches || [counter.label, counter.location].some((value) => String(value || "").toLowerCase().includes(query));
    });
    return { ...service, visibleCounters: counters, visible: serviceMatches || counters.length > 0 || (!query && statusFilter === "ALL" && !service.counters?.length) };
  }).filter((service) => service.visible);

  const submit = async (event) => {
    event.preventDefault();
    if (await onCreate(form)) setForm((previous) => ({ ...previous, label: "", location: "", schedule: null }));
  };

  const beginEdit = (counter, service) => {
    setEditingCounterId(counter.id);
    setEditForm({ label: counter.label, location: counter.location || "", schedule: service.settings?.counterSchedules?.[counter.id] || null });
  };

  const saveEdit = async (event) => {
    event.preventDefault();
    if (await onUpdate(editingCounterId, editForm)) setEditingCounterId("");
  };

  return (
    <section className="mt-5 grid items-stretch gap-5 lg:grid-cols-[.8fr_1.2fr]">
      <form onSubmit={submit} className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div><h2 className="text-lg font-bold">Add a counter</h2><p className="mt-1 text-sm text-slate-500">Counters belong to one active service. Use names like Counter 2, Reception, or Window A.</p></div>
        <label className="block text-sm font-semibold">Service<select required value={form.serviceId} onChange={(event) => setForm({ ...form, serviceId: event.target.value })} className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-4 py-3 font-normal"><option value="">Select a service</option>{activeServices.map((service) => <option key={service.id} value={service.id}>{service.name}</option>)}</select></label>
        <label className="block text-sm font-semibold">Counter name<input required maxLength={80} value={form.label} onChange={(event) => setForm({ ...form, label: event.target.value })} placeholder="e.g. Counter 2" className="mt-1.5 w-full rounded-xl border border-slate-200 px-4 py-3 font-normal" /></label>
        <label className="block text-sm font-semibold">Counter location <span className="font-normal text-slate-500">(optional)</span><input maxLength={200} value={form.location} onChange={(event) => setForm({ ...form, location: event.target.value })} placeholder="Ground floor, Room 3" className="mt-1.5 w-full rounded-xl border border-slate-200 px-4 py-3 font-normal" /></label>
        <ScheduleOverrideFields schedule={form.schedule} onChange={(schedule) => setForm({ ...form, schedule })} inheritsLabel={`${selectedService?.name || "service"} hours`} />
        <button disabled={busy || !activeServices.length} className="rounded-xl bg-blue-600 px-4 py-3 font-semibold text-white disabled:opacity-50">Add counter</button>
      </form>

      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="text-lg font-bold">Service counters</h2><span className="text-sm text-slate-500">{visibleServices.reduce((count, service) => count + service.visibleCounters.length, 0)} shown</span></div>
        <div className="mt-4 grid gap-3 sm:grid-cols-[minmax(0,1fr)_140px]">
          <input aria-label="Search counters" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search service, counter, or location" className="w-full rounded-lg border border-slate-200 px-3 py-2.5 text-sm" />
          <select aria-label="Filter counters by status" value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)} className="rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm"><option value="ALL">All statuses</option><option value="ACTIVE">Active</option><option value="INACTIVE">Inactive</option></select>
        </div>
        <div className="mt-3 divide-y divide-slate-100">
          {visibleServices.map((service) => <div key={service.id} className="py-3"><p className="mb-2 font-semibold">{service.name}</p>{service.visibleCounters.length ? service.visibleCounters.map((counter) => <div key={counter.id} className="rounded-lg px-3 py-2 hover:bg-slate-50">{editingCounterId === counter.id ? <form onSubmit={saveEdit} className="space-y-3"><div className="grid gap-2 sm:grid-cols-2"><label className="sr-only" htmlFor={`counter-label-${counter.id}`}>Counter name</label><input id={`counter-label-${counter.id}`} required maxLength={80} value={editForm.label} onChange={(event) => setEditForm({ ...editForm, label: event.target.value })} className="rounded-lg border border-slate-200 px-3 py-2 text-sm" /><label className="sr-only" htmlFor={`counter-location-${counter.id}`}>Counter location</label><input id={`counter-location-${counter.id}`} maxLength={200} value={editForm.location} onChange={(event) => setEditForm({ ...editForm, location: event.target.value })} placeholder="Counter location" className="rounded-lg border border-slate-200 px-3 py-2 text-sm" /></div><ScheduleOverrideFields schedule={editForm.schedule} onChange={(schedule) => setEditForm({ ...editForm, schedule })} inheritsLabel={`${service.name} hours`} /><div className="flex gap-2"><button disabled={busy} className="rounded-lg bg-blue-600 px-3 py-2 text-xs font-semibold text-white">Save</button><button type="button" disabled={busy} onClick={() => setEditingCounterId("")} className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold">Cancel</button></div></form> : <div className="flex flex-wrap items-center justify-between gap-3"><div><p className="text-sm font-medium text-slate-800">{counter.label}</p><p className="mt-0.5 text-xs text-slate-500">{counter.location || "Location not set"}</p><p className="mt-1 text-xs font-medium text-blue-700">Operating: {service.settings?.counterSchedules?.[counter.id] ? scheduleLabel(service.settings.counterSchedules[counter.id]) : service.settings?.operatingSchedule ? "Using service hours" : "Using organization hours"}</p></div><div className="flex items-center gap-3"><button type="button" disabled={busy} onClick={() => beginEdit(counter, service)} className="qe-edit-details-button">Edit schedule & details</button><button type="button" disabled={busy} onClick={() => setConfirmDeleteCounterId(confirmDeleteCounterId === counter.id ? "" : counter.id)} className="text-xs font-semibold text-rose-700 hover:underline">Delete</button></div></div>}{confirmDeleteCounterId === counter.id && <div className="mt-2 rounded-lg border border-rose-200 bg-rose-50 p-3"><p className="text-xs text-rose-900">Delete {counter.label}? Active tokens must be finished or skipped first. Historical records will be kept.</p><div className="mt-2 flex gap-2"><button type="button" disabled={busy} onClick={async () => { await onDelete(counter); setConfirmDeleteCounterId(""); }} className="rounded-md bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white">Confirm delete</button><button type="button" disabled={busy} onClick={() => setConfirmDeleteCounterId("")} className="rounded-md border border-rose-200 bg-white px-3 py-1.5 text-xs font-semibold">Cancel</button></div></div>}</div>) : <p className="pl-3 text-sm text-slate-500">No matching counters.</p>}</div>)}
          {!visibleServices.length && <p className="py-10 text-center text-sm text-slate-500">No counters match your search or status filter.</p>}
        </div>
      </section>
    </section>
  );
}

function AuditLogPanel({ logs }) {
  return (
    <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      <div className="border-b border-slate-100 p-5"><h2 className="text-lg font-bold">Today’s organization audit log</h2><p className="mt-1 text-sm text-slate-500">Administrative changes recorded today in your organization’s local time.</p></div>
      {logs.length ? <><p className="px-4 pt-3 text-xs text-slate-500 sm:hidden">Swipe horizontally to view all audit details.</p><div className="overflow-x-auto overscroll-x-contain" role="region" aria-label="Organization audit log" tabIndex={0}><table className="w-full min-w-[700px] text-left text-sm"><thead className="bg-slate-50 text-xs uppercase text-slate-500"><tr><th className="px-5 py-3">Action</th><th className="px-5 py-3">Actor</th><th className="px-5 py-3">Record & details</th><th className="px-5 py-3">Time</th></tr></thead><tbody className="divide-y divide-slate-100">{logs.map((log) => <tr key={log.id}><td className="whitespace-nowrap px-5 py-4 font-semibold">{log.action.replaceAll("_", " ")}</td><td className="whitespace-nowrap px-5 py-4">{log.actorName || "System"}<div className="text-xs text-slate-500">{log.actorEmail || ""}</div></td><td className="max-w-sm px-5 py-4">{log.entityType}{log.details?.name ? ` · ${log.details.name}` : log.details?.tokenNumber ? ` · Token ${log.details.tokenNumber}` : ""}{log.details?.reason && <div className="mt-1 whitespace-normal text-xs text-slate-500">Reason: {log.details.reason}</div>}{log.details?.previousCounter !== undefined && log.details?.counter !== undefined && log.details.previousCounter !== log.details.counter && <div className="mt-1 whitespace-normal text-xs text-slate-500">Counter moved: {log.details.previousCounter} → {log.details.counter}</div>}</td><td className="whitespace-nowrap px-5 py-4 text-xs text-slate-500">{formatStoredDateTime(log.createdAt)}</td></tr>)}</tbody></table></div></> : <p className="p-8 text-center text-sm text-slate-500">No administrative changes have been recorded today.</p>}
    </section>
  );
}

export default OrganizationAdminPage;
