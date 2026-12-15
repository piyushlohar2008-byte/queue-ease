import { useEffect, useMemo, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import {
  assignOrganizationAdmin,
  getAssignedAdmins,
  getAdminAssignmentHistory,
  getMainOrganizations,
  getPlatformAdminProfile,
  getPlatformOverview,
  getPlatformOrganizations,
  getPlatformMainOrganizations,
  getSubOrganizations,
  createMainOrganization,
  createSubOrganization,
  updateMainOrganizationStatus,
  updateSubOrganizationStatus,
  updateSubOrganizationDetails,
  deletePlatformMainOrganization,
  deletePlatformSubOrganization,
} from "../services/api";
import { deleteCurrentAccount } from "../services/auth";
import { formatStoredDate, formatStoredDateTime, formatStoredTime } from "../utils/dateTime";
import { useTheme } from "../context/useTheme";

const navItems = [
  ["/platform-admin/home", "Home"],
  ["/platform-admin/organizations", "Organizations"],
  ["/platform-admin/assign-admin", "Assign Admin"],
  ["/platform-admin/assigned-admins", "Assigned Admins"],
];

function PlatformAdminPage({ user, onLogout }) {
  const location = useLocation();
  const navigate = useNavigate();
  const { theme } = useTheme();
  const darkTheme = theme === "dark";
  const path = location.pathname;
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [path]);
  const [metrics, setMetrics] = useState(null);
  const [metricsUpdatedAt, setMetricsUpdatedAt] = useState(null);
  const [admins, setAdmins] = useState([]);
  const [assignmentHistory, setAssignmentHistory] = useState([]);
  const [categories, setCategories] = useState([]);
  const [subOrganizations, setSubOrganizations] = useState([]);
  const [platformOrganizations, setPlatformOrganizations] = useState([]);
  const [platformCategories, setPlatformCategories] = useState([]);
  const [profile, setProfile] = useState(null);
  const [search, setSearch] = useState("");
  const [adminCategoryFilter, setAdminCategoryFilter] = useState("");
  const [adminOrganizationFilter, setAdminOrganizationFilter] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [organizationId, setOrganizationId] = useState(location.state?.organizationId || "");
  const [form, setForm] = useState({ name: "", email: "", temporaryPassword: "", systemPassword: "" });
  const [confirming, setConfirming] = useState(false);
  const [confirmingAccountDeletion, setConfirmingAccountDeletion] = useState(false);
  const [systemPasswordVisible, setSystemPasswordVisible] = useState(false);
  const [busy, setBusy] = useState(false);
  const [deletingAccount, setDeletingAccount] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const reloadAdmins = async () => {
    const result = await getAssignedAdmins();
    setAdmins(result.admins ?? []);
  };

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        if (path.endsWith("/home")) {
          const [result, adminResult] = await Promise.all([getPlatformOverview(), getAssignedAdmins()]);
          if (active) {
            setMetrics(result.metrics);
            setAdmins(adminResult.admins ?? []);
            setMetricsUpdatedAt(new Date());
          }
        } else if (path.endsWith("/organizations")) {
          const [organizations, mainOrganizations, adminResult] = await Promise.all([getPlatformOrganizations(), getPlatformMainOrganizations(), getAssignedAdmins()]);
          if (active) {
            setPlatformOrganizations(organizations);
            setPlatformCategories(mainOrganizations);
            setAdmins(adminResult.admins ?? []);
          }
        } else if (path.endsWith("/assign-admin") || path.endsWith("/assigned-admins")) {
          const [categoryResult, adminResult, organizationResult, historyResult] = await Promise.all([getMainOrganizations(), getAssignedAdmins(), getPlatformOrganizations(), getAdminAssignmentHistory()]);
          if (!active) return;
          setCategories(categoryResult);
          setAdmins(adminResult.admins ?? []);
          setAssignmentHistory(historyResult.history ?? []);
          if (location.state?.organizationId) {
            const matching = organizationResult.find((item) => item.id === location.state.organizationId);
            if (matching?.mainOrganizationId) {
              setCategoryId(matching.mainOrganizationId);
              setSubOrganizations(organizationResult.filter((item) => item.mainOrganizationId === matching.mainOrganizationId && item.status !== "INACTIVE"));
              setOrganizationId(matching.id);
            }
          }
        } else if (path.endsWith("/profile")) {
          const result = await getPlatformAdminProfile();
          if (active) setProfile(result.profile);
        }
      } catch (loadError) {
        if (active) setError(loadError.message || "Unable to load this page.");
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    return () => { active = false; };
  }, [path, location.state]);

  useEffect(() => {
    if (!path.endsWith("/home")) return undefined;

    let active = true;
    let requestInFlight = false;
    const refreshMetrics = async () => {
      if (requestInFlight || document.visibilityState === "hidden") return;
      requestInFlight = true;
      try {
        const result = await getPlatformOverview();
        if (active) {
          setMetrics(result.metrics);
          setMetricsUpdatedAt(new Date());
        }
      } catch (refreshError) {
        // Keep the last successful snapshot visible during temporary outages.
        console.warn("Unable to refresh platform metrics:", refreshError);
      } finally {
        requestInFlight = false;
      }
    };

    const intervalId = window.setInterval(() => void refreshMetrics(), 15000);
    document.addEventListener("visibilitychange", refreshMetrics);

    return () => {
      active = false;
      window.clearInterval(intervalId);
      document.removeEventListener("visibilitychange", refreshMetrics);
    };
  }, [path]);

  useEffect(() => {
    let active = true;
    if (!categoryId) {
      return () => { active = false; };
    }
    const loadChildren = path.endsWith("/assign-admin")
      ? getPlatformOrganizations().then((items) => items.filter((item) => item.mainOrganizationId === categoryId && item.status !== "INACTIVE"))
      : getSubOrganizations(categoryId);
    loadChildren
      .then((items) => { if (active) setSubOrganizations(items); })
      .catch((loadError) => { if (active) setError(loadError.message || "Unable to load sub-organizations."); });
    return () => { active = false; };
  }, [categoryId, path]);

  const filteredAdmins = useMemo(() => {
    const query = search.trim().toLowerCase();
    return admins.filter((admin) => [admin.name, admin.email, admin.organization?.name, admin.organization?.mainOrganization?.name]
      .concat([admin.assignedBy?.name, admin.assignedBy?.email])
      .some((value) => !query || String(value || "").toLowerCase().includes(query)))
      .filter((admin) => !adminCategoryFilter || admin.organization?.mainOrganization?.id === adminCategoryFilter)
      .filter((admin) => !adminOrganizationFilter || admin.organization?.id === adminOrganizationFilter);
  }, [admins, search, adminCategoryFilter, adminOrganizationFilter]);

  const adminCategoryOptions = useMemo(() => {
    const uniqueCategories = new Map();
    admins.forEach((admin) => {
      const category = admin.organization?.mainOrganization;
      if (category?.id) uniqueCategories.set(category.id, category.name);
    });
    return [...uniqueCategories].sort((a, b) => a[1].localeCompare(b[1]));
  }, [admins]);

  const adminOrganizationOptions = useMemo(() => admins
    .filter((admin) => !adminCategoryFilter || admin.organization?.mainOrganization?.id === adminCategoryFilter)
    .map((admin) => admin.organization)
    .filter((organization, index, list) => organization?.id && list.findIndex((item) => item?.id === organization.id) === index)
    .sort((a, b) => a.name.localeCompare(b.name)), [admins, adminCategoryFilter]);

  const refreshPlatformDirectory = async () => {
    const [organizations, mainOrganizations] = await Promise.all([getPlatformOrganizations(), getPlatformMainOrganizations()]);
    setPlatformOrganizations(organizations);
    setPlatformCategories(mainOrganizations);
  };

  const runOrganizationChange = async (action) => {
    setBusy(true); setError(""); setNotice("");
    try {
      const message = await action();
      setNotice(message || "Organization details updated.");
      await refreshPlatformDirectory();
      return true;
    } catch (changeError) { setError(changeError.message || "Unable to update the organization directory."); }
    finally { setBusy(false); }
    return false;
  };

  const handleCreateMainOrganization = (input) => runOrganizationChange(async () => {
    await createMainOrganization(input);
    return "Organization category created.";
  });

  const handleCreateSubOrganization = (input) => runOrganizationChange(async () => {
    await createSubOrganization(input);
    return "Sub-organization created. Assign its administrator to activate it.";
  });

  const handleUpdateSubOrganization = (id, changes) => runOrganizationChange(async () => {
    await updateSubOrganizationDetails(id, changes);
    return "Sub-organization details updated.";
  });

  const handleOrganizationStatus = (organization, kind) => runOrganizationChange(async () => {
    const nextStatus = organization.status === "ACTIVE" ? "INACTIVE" : "ACTIVE";
    const update = kind === "category" ? updateMainOrganizationStatus : updateSubOrganizationStatus;
    await update(organization.id, nextStatus);
    return `${organization.name} is now ${nextStatus.toLowerCase()}.`;
  });

  const handleDeleteOrganization = (organization, kind, destinationId) => {
    return runOrganizationChange(async () => {
      if (kind === "category") {
        const result = await deletePlatformMainOrganization(organization.id, destinationId);
        return result.message || `${organization.name} was deleted.`;
      }
      await deletePlatformSubOrganization(organization.id);
      return `${organization.name} was deleted.`;
    });
  };

  const submitAssignment = async (event) => {
    event.preventDefault();
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const result = await assignOrganizationAdmin({ ...form, organizationId, systemEmail: user?.email });
      setNotice(result.message || "Administrator assigned.");
      setForm({ name: "", email: "", temporaryPassword: "", systemPassword: "" });
      setConfirming(false);
      await reloadAdmins();
      navigate("/platform-admin/assigned-admins", { replace: true });
    } catch (submitError) {
      setError(submitError.message || "Unable to assign administrator.");
      setConfirming(false);
    } finally {
      setBusy(false);
    }
  };

  const pageTitle = path.endsWith("/home") ? "Platform overview"
    : path.endsWith("/organizations") ? "Organizations"
    : path.endsWith("/assign-admin") ? "Assign an administrator"
      : path.endsWith("/assigned-admins") ? "Assigned administrators"
        : "My profile";
  const pageSubtitle = path.endsWith("/home") ? "Manage organization administrator access across the platform."
    : path.endsWith("/organizations") ? "Create organization categories and manage their sub-organizations."
      : path.endsWith("/assign-admin") ? "Assign or replace the administrator for an active sub-organization."
        : path.endsWith("/assigned-admins") ? "Review current administrator access and assignment history."
          : "Review your Platform Admin account details and activity.";

  return (
    <main id="main-content" className={`qe-platform-admin-page min-h-[calc(100dvh-4rem)] bg-canvas px-3 py-5 text-ink sm:px-6 sm:py-8 lg:px-8 ${path.endsWith("/home") ? "qe-platform-admin-overview" : ""}`}>
      <div className="w-full max-w-none">
        <header className="relative isolate mb-5 overflow-hidden rounded-[1.4rem] bg-gradient-to-r from-[#111b4b] via-[#172d77] to-[#2858f2] px-4 py-5 text-white shadow-xl shadow-blue-950/10 sm:mb-7 sm:rounded-[1.6rem] sm:px-8 sm:py-8">
          <div aria-hidden="true" className="pointer-events-none absolute -right-12 -top-24 -z-10 size-72 rounded-full bg-violet-400/25 blur-3xl" />
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-blue-100 sm:tracking-[0.2em]">QueueEase · Platform admin</p>
            <h1 className="mt-2 break-words text-2xl font-black leading-tight tracking-tight text-white sm:text-4xl">{pageTitle}</h1>
            <p className="mt-2 max-w-2xl text-sm leading-5 text-blue-100 sm:leading-6">{pageSubtitle}</p>
          </div>
        </header>

        <nav className="mb-6 hidden flex-wrap gap-2 min-[500px]:flex min-[1200px]:hidden" aria-label="Platform admin pages">
          {navItems.map(([href, label]) => (
            <Link key={href} to={href} aria-current={path === href ? "page" : undefined} className={`rounded-xl px-4 py-2.5 text-sm font-semibold transition-colors ${path === href ? "bg-blue-600 text-white" : "border border-slate-200 bg-white text-slate-700 hover:border-blue-300 hover:bg-blue-50"}`}>{label}</Link>
          ))}
        </nav>

        {error && <div role="alert" className="mb-5 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">{error}</div>}
        {notice && <div role="status" className="mb-5 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800">{notice}</div>}
        {loading ? <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-slate-500">Loading platform data…</div> : (
          <>
            {path.endsWith("/home") && (
              <section className="qe-platform-admin-overview-content">
                <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
                  {[["Sub-organizations", metrics?.organizations, "from-blue-500 to-indigo-500"], ["Services", metrics?.services, "from-violet-500 to-purple-500"], ["Active staff", metrics?.staff, "from-cyan-500 to-blue-500"], ["Visitors", metrics?.visitors, "from-fuchsia-500 to-violet-500"]].map(([label, value, accent]) => (
                    <article key={label} className={`group relative overflow-hidden rounded-2xl border p-3 shadow-[0_18px_45px_rgba(8,17,42,.12)] transition duration-200 hover:-translate-y-0.5 hover:shadow-[0_22px_55px_rgba(8,17,42,.2)] sm:p-5 ${darkTheme ? "border-white/10 bg-gradient-to-br from-[#111d3d] to-[#172653] text-white" : "border-slate-200 bg-white text-slate-950"}`}>
                      <div aria-hidden="true" className={`absolute -right-8 -top-10 size-28 rounded-full bg-gradient-to-br ${accent} ${darkTheme ? "opacity-20" : "opacity-10"} blur-2xl transition group-hover:opacity-30`} />
                      <p className={`relative text-xs font-medium leading-4 sm:text-sm ${darkTheme ? "text-blue-100/75" : "text-slate-600"}`}>{label}</p><p className="relative mt-2 text-2xl font-bold tracking-tight sm:mt-3 sm:text-3xl">{value ?? "—"}</p>
                    </article>
                  ))}
                </div>
                <p className="mt-3 text-right text-xs text-slate-500" aria-live="polite">
                  {metricsUpdatedAt ? `Live · updated ${formatStoredTime(metricsUpdatedAt)}` : "Live · refreshing every 5 seconds"}
                </p>
                <section className={`mt-5 overflow-hidden rounded-2xl border p-4 shadow-[0_16px_42px_rgba(19,42,90,.07)] backdrop-blur-xl sm:mt-6 sm:p-6 ${darkTheme ? "border-slate-700 bg-slate-900/85" : "border-slate-200/80 bg-white/95"}`}>
                  <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                    <div><p className={`text-xs font-bold uppercase tracking-[.16em] ${darkTheme ? "text-blue-300" : "text-blue-700"}`}>Platform access</p><h2 className={`mt-1 text-lg font-bold ${darkTheme ? "text-white" : "text-slate-950"}`}>Administrator assignments</h2><p className={`mt-1 max-w-3xl text-sm leading-6 ${darkTheme ? "text-slate-300" : "text-slate-600"}`}>Assign one administrator to each active sub-organization, review current assignments, and replace access with password verification.</p></div>
                    <Link to="/platform-admin/assign-admin" className="inline-flex shrink-0 items-center justify-center rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 px-4 py-3 text-sm font-semibold text-white shadow-lg shadow-blue-600/20 transition hover:from-blue-700 hover:to-indigo-700">Assign an admin <span aria-hidden="true" className="ml-2">→</span></Link>
                  </div>
                </section>
              </section>
            )}

            {path.endsWith("/organizations") && (
              <PlatformOrganizationManager
                categories={platformCategories}
                organizations={platformOrganizations}
                admins={admins}
                busy={busy}
                onCreateMain={handleCreateMainOrganization}
                onCreateSub={handleCreateSubOrganization}
                onUpdateSub={handleUpdateSubOrganization}
                onToggle={handleOrganizationStatus}
                onDelete={handleDeleteOrganization}
                onAssign={(organizationId) => navigate("/platform-admin/assign-admin", { state: { organizationId } })}
              />
            )}

            {path.endsWith("/assign-admin") && (
              <section className="mx-auto max-w-3xl rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-8">
                <h2 className="text-lg font-bold sm:text-xl">Choose a sub-organization</h2>
                <p className="mt-1 text-sm text-slate-500">Each active sub-organization has one active administrator.</p>
                <form onSubmit={(event) => { event.preventDefault(); setConfirming(true); }} className="mt-5 space-y-4 sm:mt-6 sm:space-y-5">
                  <label className="block text-sm font-semibold">Category
                    <select value={categoryId} onChange={(event) => { setCategoryId(event.target.value); setOrganizationId(""); }} required className="mt-2 w-full rounded-xl border border-slate-200 bg-white px-4 py-3 font-normal">
                      <option value="">Select a category</option>{categories.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
                    </select>
                  </label>
                  <label className="block text-sm font-semibold">Sub-organization
                    <select value={organizationId} onChange={(event) => setOrganizationId(event.target.value)} required disabled={!categoryId} className="mt-2 w-full rounded-xl border border-slate-200 bg-white px-4 py-3 font-normal disabled:bg-slate-50">
                      <option value="">Select a sub-organization</option>{subOrganizations.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
                    </select>
                  </label>
                  {organizationId && admins.some((item) => item.organization?.id === organizationId) && <p className="rounded-xl bg-amber-50 p-3 text-sm leading-6 text-amber-800">The current administrator will become inactive and their sessions will be revoked immediately. The new administrator gets access to the same organization data, including services, staff, counters, and queue history. Historical actions stay attributed to the administrator who performed them, and both assignment records remain in the history.</p>}
                  <div className="grid gap-4 sm:grid-cols-2">
                    <label className="block text-sm font-semibold">Admin full name<input value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} required maxLength={100} className="mt-2 w-full rounded-xl border border-slate-200 px-4 py-3 font-normal" /></label>
                    <label className="block text-sm font-semibold">Admin email<input type="email" value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} required className="mt-2 w-full rounded-xl border border-slate-200 px-4 py-3 font-normal" /></label>
                    <label className="block text-sm font-semibold sm:col-span-2">Temporary password<input type="password" value={form.temporaryPassword} onChange={(event) => setForm({ ...form, temporaryPassword: event.target.value })} minLength={8} required autoComplete="new-password" className="mt-2 w-full rounded-xl border border-slate-200 px-4 py-3 font-normal" /></label>
                  </div>
                  <button type="submit" className="rounded-xl bg-blue-600 px-5 py-3 text-sm font-semibold text-white hover:bg-blue-700">Review assignment</button>
                </form>
              </section>
            )}

            {path.endsWith("/assigned-admins") && (
              <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                <div className="flex flex-col gap-3 border-b border-slate-100 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
                  <div><h2 className="text-lg font-bold">Current assignments</h2><p className="mt-1 text-sm text-slate-500">Showing {filteredAdmins.length} of {admins.length} active administrator{admins.length === 1 ? "" : "s"}</p></div>
                  <Link to="/platform-admin/assign-admin" className="w-fit rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white">Assign Admin</Link>
                </div>
                <div className="grid gap-3 border-b border-slate-100 bg-slate-50/70 p-4 sm:grid-cols-2 sm:p-5 xl:grid-cols-[minmax(220px,1fr)_minmax(170px,.7fr)_minmax(190px,.8fr)_auto]">
                  <label className="block text-xs font-semibold text-slate-600">Search admins<input aria-label="Search assigned admins" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Name, email, organization…" className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm font-normal text-slate-900" /></label>
                  <label className="block text-xs font-semibold text-slate-600">Category<select value={adminCategoryFilter} onChange={(event) => { setAdminCategoryFilter(event.target.value); setAdminOrganizationFilter(""); }} className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm font-normal text-slate-900"><option value="">All categories</option>{adminCategoryOptions.map(([id, name]) => <option key={id} value={id}>{name}</option>)}</select></label>
                  <label className="block text-xs font-semibold text-slate-600">Sub-organization<select value={adminOrganizationFilter} onChange={(event) => setAdminOrganizationFilter(event.target.value)} className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm font-normal text-slate-900"><option value="">All sub-organizations</option>{adminOrganizationOptions.map((organization) => <option key={organization.id} value={organization.id}>{organization.name}</option>)}</select></label>
                  {(search || adminCategoryFilter || adminOrganizationFilter) && <button type="button" onClick={() => { setSearch(""); setAdminCategoryFilter(""); setAdminOrganizationFilter(""); }} className="self-end rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm font-semibold text-slate-600 hover:bg-slate-100">Clear filters</button>}
                </div>
                {filteredAdmins.length ? <>
                  <div className="divide-y divide-slate-100 min-[900px]:hidden">
                    {filteredAdmins.map((admin) => <article key={admin.id} className="space-y-3 p-4">
                      <div className="min-w-0"><h3 className="break-words font-semibold">{admin.name}</h3><p className="break-all text-sm text-slate-500">{admin.email}</p></div>
                      <dl className="grid grid-cols-2 gap-x-3 gap-y-3 text-sm">
                        <div className="min-w-0"><dt className="text-xs text-slate-500">Category</dt><dd className="break-words font-medium">{admin.organization?.mainOrganization?.name || "—"}</dd></div>
                        <div className="min-w-0"><dt className="text-xs text-slate-500">Sub-organization</dt><dd className="break-words font-medium">{admin.organization?.name || "—"}</dd></div>
                        <div className="min-w-0"><dt className="text-xs text-slate-500">Assigned</dt><dd className="break-words font-medium">{formatStoredDateTime(admin.createdAt)}</dd></div>
                        <div className="col-span-2 min-w-0"><dt className="text-xs text-slate-500">Assigned by</dt><dd className="break-words font-medium">{admin.assignedBy?.name || "Platform administrator"}</dd>{admin.assignedBy?.email && <dd className="break-all text-xs text-slate-500">{admin.assignedBy.email}</dd>}</div>
                      </dl>
                      <Link state={{ organizationId: admin.organization?.id }} to="/platform-admin/assign-admin" className="inline-flex min-h-11 items-center font-semibold text-blue-700 hover:underline">Change admin</Link>
                    </article>)}
                  </div>
                  <div className="hidden overflow-x-auto min-[900px]:block"><table className="w-full min-w-[780px] text-left text-sm"><thead className="bg-slate-50 text-xs uppercase text-slate-500"><tr><th className="px-5 py-3">Administrator</th><th className="px-5 py-3">Category</th><th className="px-5 py-3">Sub-organization</th><th className="px-5 py-3">Assigned</th><th className="px-5 py-3">Assigned by</th><th className="px-5 py-3">Action</th></tr></thead><tbody className="divide-y divide-slate-100">{filteredAdmins.map((admin) => <tr key={admin.id}><td className="px-5 py-4"><div className="font-semibold">{admin.name}</div><div className="text-xs text-slate-500">{admin.email}</div></td><td className="px-5 py-4">{admin.organization?.mainOrganization?.name || "—"}</td><td className="px-5 py-4">{admin.organization?.name || "—"}</td><td className="px-5 py-4">{formatStoredDateTime(admin.createdAt)}</td><td className="px-5 py-4"><div className="font-medium">{admin.assignedBy?.name || "Platform administrator"}</div><div className="text-xs text-slate-500">{admin.assignedBy?.email || ""}</div></td><td className="px-5 py-4"><Link state={{ organizationId: admin.organization?.id }} to="/platform-admin/assign-admin" className="font-semibold text-blue-700 hover:underline">Change Admin</Link></td></tr>)}</tbody></table></div>
                </> : <p className="p-10 text-center text-sm text-slate-500">No active admin assignments match this search.</p>}
              </section>
            )}

            {path.endsWith("/assigned-admins") && <AssignmentHistoryPanel history={assignmentHistory} />}

            {path.endsWith("/profile") && (
              <section className="mx-auto max-w-2xl rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-8">
                <Link to="/platform-admin/home" className="mb-5 inline-flex items-center gap-2 rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:border-blue-200 hover:bg-blue-50 hover:text-blue-700"><span aria-hidden="true">←</span> Go back</Link>
                <div className="flex items-center gap-4"><div className="flex h-14 w-14 items-center justify-center rounded-full bg-blue-100 text-xl font-bold text-blue-700">{(profile?.name || user?.name || "A").slice(0, 1).toUpperCase()}</div><div><h2 className="text-xl font-bold">{profile?.name || user?.name}</h2><p className="text-sm text-slate-500">{profile?.email || user?.email}</p></div></div>
                <dl className="mt-6 divide-y divide-slate-100 rounded-xl border border-slate-100 px-4"><div className="flex justify-between gap-3 py-4 text-sm"><dt className="text-slate-500">Role</dt><dd className="font-semibold">Platform Administrator</dd></div><div className="flex justify-between gap-3 py-4 text-sm"><dt className="text-slate-500">Admin assignments made</dt><dd className="font-semibold">{profile?.assignmentCount ?? 0}</dd></div><div className="flex justify-between gap-3 py-4 text-sm"><dt className="text-slate-500">Account created</dt><dd className="font-semibold">{formatStoredDate(profile?.createdAt)}</dd></div></dl>
                <div className="mt-6 flex flex-wrap gap-3"><Link to="/platform-admin/assigned-admins" className="rounded-xl border border-slate-200 px-4 py-3 text-sm font-semibold">View assignment directory</Link><button type="button" onClick={() => setConfirmingAccountDeletion(true)} className="rounded-xl border border-rose-200 px-4 py-3 text-sm font-semibold text-rose-700">Delete account</button></div>
              </section>
            )}
          </>
        )}
      </div>

      {confirming && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/50 p-4" role="presentation">
          <form onSubmit={submitAssignment} className="max-h-[calc(100dvh-2rem)] w-full max-w-md overflow-y-auto rounded-2xl bg-white p-4 shadow-2xl sm:p-6" role="dialog" aria-modal="true" aria-labelledby="assignment-dialog-title">
            <h2 id="assignment-dialog-title" className="text-xl font-bold">Confirm administrator assignment</h2>
            <p className="mt-2 text-sm leading-6 text-slate-600">Assign {form.name || "this administrator"} to {subOrganizations.find((item) => item.id === organizationId)?.name || "the selected sub-organization"}? Your password is required to authorize this change.</p>
            <label className="mt-5 block text-sm font-semibold">Verified Platform Admin email<input readOnly value={user?.email || ""} className="mt-2 w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 font-normal text-slate-600" /></label>
            <label className="mt-4 block text-sm font-semibold">System master password<div className="mt-2 flex overflow-hidden rounded-xl border border-slate-200 focus-within:border-blue-500"><input type={systemPasswordVisible ? "text" : "password"} value={form.systemPassword} onChange={(event) => setForm({ ...form, systemPassword: event.target.value })} required autoFocus autoComplete="current-password" className="min-w-0 flex-1 px-4 py-3 font-normal outline-none" /><button type="button" onClick={() => setSystemPasswordVisible((visible) => !visible)} aria-label={systemPasswordVisible ? "Hide system password" : "Show system password"} className="px-4 text-sm font-semibold text-blue-700">{systemPasswordVisible ? "Hide" : "Show"}</button></div></label>
            <div className="mt-6 flex justify-end gap-3"><button type="button" disabled={busy} onClick={() => setConfirming(false)} className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold">Cancel</button><button type="submit" disabled={busy} className="rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-60">{busy ? "Assigning…" : "Confirm assignment"}</button></div>
          </form>
        </div>
      )}

      {confirmingAccountDeletion && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/55 p-4" role="presentation">
          <section className="w-full max-w-md rounded-2xl border border-rose-100 bg-white p-5 shadow-2xl sm:p-6" role="alertdialog" aria-modal="true" aria-labelledby="delete-platform-account-title" aria-describedby="delete-platform-account-description">
            <h2 id="delete-platform-account-title" className="text-xl font-bold text-slate-950">Delete this Platform Admin account?</h2>
            <p id="delete-platform-account-description" className="mt-3 text-sm leading-6 text-slate-600">This permanently deletes your account and signs you out. This action cannot be undone.</p>
            <div className="mt-6 flex flex-wrap justify-end gap-3">
              <button type="button" disabled={deletingAccount} onClick={() => setConfirmingAccountDeletion(false)} className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-700 disabled:opacity-60">Cancel</button>
              <button type="button" disabled={deletingAccount} onClick={async () => {
                setDeletingAccount(true);
                setError("");
                const result = await deleteCurrentAccount();
                if (result.success) {
                  onLogout();
                  navigate("/login", { replace: true });
                } else {
                  setError(result.message || "Unable to delete the account.");
                  setConfirmingAccountDeletion(false);
                }
                setDeletingAccount(false);
              }} className="rounded-xl bg-rose-600 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-60">{deletingAccount ? "Deleting…" : "Delete account"}</button>
            </div>
          </section>
        </div>
      )}
    </main>
  );
}

export default PlatformAdminPage;

function PlatformOrganizationManager({ categories, organizations, admins, busy, onCreateMain, onCreateSub, onUpdateSub, onToggle, onDelete, onAssign }) {
  const [categoryForm, setCategoryForm] = useState({ name: "", description: "" });
  const [organizationForm, setOrganizationForm] = useState({ mainOrganizationId: "", name: "", sector: "", location: "", description: "" });
  const [editingOrganizationId, setEditingOrganizationId] = useState("");
  const [editOrganizationForm, setEditOrganizationForm] = useState({ name: "", sector: "", location: "", description: "" });
  const [directorySearch, setDirectorySearch] = useState("");
  const [directoryStatus, setDirectoryStatus] = useState("ALL");
  const [pendingDelete, setPendingDelete] = useState(null);
  const [deleteDestinationId, setDeleteDestinationId] = useState("");
  const query = directorySearch.trim().toLowerCase();
  const statusMatches = (status) => directoryStatus === "ALL" || status === directoryStatus;
  const directoryGroups = categories.map((category) => {
    const categoryMatches = [category.name, category.description]
      .some((value) => String(value || "").toLowerCase().includes(query));
    const visibleOrganizations = organizations.filter((organization) => {
      if (organization.mainOrganizationId !== category.id || !statusMatches(organization.status)) return false;
      return !query || categoryMatches || [organization.name, organization.sector, organization.location, organization.description]
        .some((value) => String(value || "").toLowerCase().includes(query));
    });
    const categoryVisible = statusMatches(category.status) && (!query || categoryMatches || visibleOrganizations.length > 0);
    return { category, organizations: visibleOrganizations, visible: categoryVisible || visibleOrganizations.length > 0 };
  }).filter((group) => group.visible);
  const visibleSubOrganizationCount = directoryGroups.reduce((count, group) => count + group.organizations.length, 0);

  const beginOrganizationEdit = (organization) => {
    setEditingOrganizationId(organization.id);
    setEditOrganizationForm({ name: organization.name, sector: organization.sector, location: organization.location || "", description: organization.description || "" });
  };

  const saveOrganizationEdit = async (event, organizationId) => {
    event.preventDefault();
    if (await onUpdateSub(organizationId, editOrganizationForm)) setEditingOrganizationId("");
  };

  const beginDelete = (record, kind) => {
    setPendingDelete({ record, kind });
    setDeleteDestinationId("");
  };

  const confirmDelete = async () => {
    if (!pendingDelete) return;
    const { record, kind } = pendingDelete;
    const completed = await onDelete(record, kind, kind === "category" ? deleteDestinationId : undefined);
    if (completed) setPendingDelete(null);
  };

  const pendingChildren = pendingDelete?.kind === "category"
    ? organizations.filter((organization) => organization.mainOrganizationId === pendingDelete.record.id)
    : [];

  return (
    <section className="mt-5 space-y-4 sm:mt-6 sm:space-y-5">
      <div>
        <h2 className="text-xl font-bold">Organization directory</h2>
        <p className="mt-1 text-sm text-slate-500">Create organization categories and sub-organizations. New sub-organizations stay pending until an administrator is assigned.</p>
      </div>
      <div className="grid gap-4 lg:grid-cols-2 lg:gap-5">
        <form onSubmit={async (event) => { event.preventDefault(); if (await onCreateMain(categoryForm)) setCategoryForm({ name: "", description: "" }); }} className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
          <h3 className="font-bold">Add organization category</h3>
          <label className="block text-sm font-semibold">Name<input required maxLength={100} value={categoryForm.name} onChange={(event) => setCategoryForm({ ...categoryForm, name: event.target.value })} className="mt-1.5 w-full rounded-xl border border-slate-200 px-4 py-3 font-normal" /></label>
          <label className="block text-sm font-semibold">Description<input value={categoryForm.description} onChange={(event) => setCategoryForm({ ...categoryForm, description: event.target.value })} className="mt-1.5 w-full rounded-xl border border-slate-200 px-4 py-3 font-normal" /></label>
          <button disabled={busy} className="rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50">Add category</button>
        </form>
        <form onSubmit={async (event) => { event.preventDefault(); if (await onCreateSub(organizationForm)) setOrganizationForm({ mainOrganizationId: "", name: "", sector: "", location: "", description: "" }); }} className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
          <h3 className="font-bold">Add sub-organization</h3>
          <label className="block text-sm font-semibold">Category<select required value={organizationForm.mainOrganizationId} onChange={(event) => setOrganizationForm({ ...organizationForm, mainOrganizationId: event.target.value })} className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-4 py-3 font-normal"><option value="">Select category</option>{categories.filter((item) => item.status === "ACTIVE").map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
          <div className="grid gap-3 sm:grid-cols-2"><label className="block text-sm font-semibold">Organization name<input required maxLength={120} value={organizationForm.name} onChange={(event) => setOrganizationForm({ ...organizationForm, name: event.target.value })} className="mt-1.5 w-full rounded-xl border border-slate-200 px-4 py-3 font-normal" /></label><label className="block text-sm font-semibold">Sector<input required value={organizationForm.sector} onChange={(event) => setOrganizationForm({ ...organizationForm, sector: event.target.value })} placeholder="Education, health…" className="mt-1.5 w-full rounded-xl border border-slate-200 px-4 py-3 font-normal" /></label></div>
          <label className="block text-sm font-semibold">Location<input value={organizationForm.location} onChange={(event) => setOrganizationForm({ ...organizationForm, location: event.target.value })} className="mt-1.5 w-full rounded-xl border border-slate-200 px-4 py-3 font-normal" /></label>
          <label className="block text-sm font-semibold">Description <span className="font-normal text-slate-500">(optional)</span><textarea rows={3} maxLength={1000} value={organizationForm.description} onChange={(event) => setOrganizationForm({ ...organizationForm, description: event.target.value })} placeholder="Briefly describe this organization and the services it provides" className="mt-1.5 w-full rounded-xl border border-slate-200 px-4 py-3 font-normal" /></label>
          <button disabled={busy || !categories.some((item) => item.status === "ACTIVE")} className="rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50">Add sub-organization</button>
        </form>
      </div>
      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
        <div className="grid gap-3 border-b border-slate-100 p-4 sm:grid-cols-[minmax(220px,1fr)_180px_auto] sm:items-end sm:p-5">
          <label className="block text-xs font-semibold text-slate-600">Search directory<input aria-label="Search organization categories and sub-organizations" value={directorySearch} onChange={(event) => setDirectorySearch(event.target.value)} placeholder="Category, organization, sector…" className="mt-1.5 w-full rounded-lg border border-slate-200 px-3 py-2.5 text-sm font-normal text-slate-900" /></label>
          <label className="block text-xs font-semibold text-slate-600">Status<select value={directoryStatus} onChange={(event) => setDirectoryStatus(event.target.value)} className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm font-normal text-slate-900"><option value="ALL">All statuses</option><option value="ACTIVE">Active</option><option value="PENDING">Pending</option><option value="INACTIVE">Inactive</option></select></label>
          <p className="text-xs text-slate-500 sm:pb-2">{directoryGroups.length} categories · {visibleSubOrganizationCount} sub-organizations</p>
        </div>
        <div className="divide-y divide-slate-100">
          {directoryGroups.map(({ category, organizations: visibleOrganizations }) => <article key={category.id} className="p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-3"><div><p className="font-semibold">{category.name}</p><p className="text-xs text-slate-500">Category · {category.status} · {category.subOrganizationCount} sub-organizations</p></div><div className="flex flex-wrap gap-2"><button type="button" disabled={busy} onClick={() => void onToggle(category, "category")} className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold">{category.status === "ACTIVE" ? "Deactivate category" : "Reactivate category"}</button><button type="button" disabled={busy} onClick={() => beginDelete(category, "category")} className="rounded-lg border border-rose-200 px-3 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-50">Delete category</button></div></div>
            <div className="mt-3 space-y-2 pl-3">{visibleOrganizations.map((organization) => (
              (() => {
                const assignedAdmin = admins.find((admin) => admin.organization?.id === organization.id);
                return (
              <div key={organization.id} className="rounded-xl bg-slate-50 px-3 py-3">
                {editingOrganizationId === organization.id ? (
                  <form onSubmit={(event) => void saveOrganizationEdit(event, organization.id)} className="grid gap-3 sm:grid-cols-2">
                    <label className="block text-xs font-semibold text-slate-600">Organization name<input required maxLength={120} value={editOrganizationForm.name} onChange={(event) => setEditOrganizationForm({ ...editOrganizationForm, name: event.target.value })} className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-normal text-slate-900" /></label>
                    <label className="block text-xs font-semibold text-slate-600">Sector<input required maxLength={100} value={editOrganizationForm.sector} onChange={(event) => setEditOrganizationForm({ ...editOrganizationForm, sector: event.target.value })} className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-normal text-slate-900" /></label>
                    <label className="block text-xs font-semibold text-slate-600">Location<input maxLength={200} value={editOrganizationForm.location} onChange={(event) => setEditOrganizationForm({ ...editOrganizationForm, location: event.target.value })} className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-normal text-slate-900" /></label>
                    <label className="block text-xs font-semibold text-slate-600 sm:col-span-2">Description<textarea rows={3} maxLength={1000} value={editOrganizationForm.description} onChange={(event) => setEditOrganizationForm({ ...editOrganizationForm, description: event.target.value })} placeholder="Add a short description for visitors" className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-normal text-slate-900" /></label>
                    <div className="flex flex-wrap gap-2 sm:col-span-2"><button type="submit" disabled={busy} className="rounded-lg bg-blue-600 px-3 py-2 text-xs font-semibold text-white disabled:opacity-50">{busy ? "Saving…" : "Save details"}</button><button type="button" disabled={busy} onClick={() => setEditingOrganizationId("")} className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold">Cancel</button></div>
                  </form>
                ) : (
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="min-w-0"><p className="text-sm font-semibold">{organization.name}</p><p className="text-xs text-slate-500">{organization.sector} · {organization.status} · {organization.serviceCount} services</p><p className="mt-1 text-sm text-slate-600">{organization.description || "No description added yet."}</p>{assignedAdmin && <p className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-800"><span aria-hidden="true" className="size-1.5 rounded-full bg-emerald-500" />Admin assigned: {assignedAdmin.name}</p>}</div>
                    <div className="flex flex-wrap gap-2"><button type="button" disabled={busy} onClick={() => beginOrganizationEdit(organization)} className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold">Edit details</button>{organization.status !== "INACTIVE" && <button type="button" disabled={busy} onClick={() => onAssign(organization.id)} className={`rounded-lg px-3 py-2 text-xs font-semibold ${assignedAdmin ? "border border-blue-200 bg-blue-50 text-blue-800 hover:bg-blue-100" : "bg-blue-600 text-white hover:bg-blue-700"}`}>{assignedAdmin ? "Change admin" : "Assign admin"}</button>}<button type="button" disabled={busy} onClick={() => void onToggle(organization, "organization")} className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold">{organization.status === "ACTIVE" ? "Deactivate" : "Activate"}</button><button type="button" disabled={busy} onClick={() => beginDelete(organization, "organization")} className="rounded-lg border border-rose-200 bg-white px-3 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-50">Delete</button></div>
                  </div>
                )}
              </div>
                );
              })()
            ))}</div>
          </article>)}
          {!categories.length && <p className="p-8 text-center text-sm text-slate-500">No organization categories yet.</p>}
          {!!categories.length && !directoryGroups.length && <p className="p-8 text-center text-sm text-slate-500">No categories or sub-organizations match these filters.</p>}
        </div>
      </section>
      {pendingDelete && (
        <div className="fixed inset-0 z-[110] flex items-center justify-center bg-slate-950/55 p-4 backdrop-blur-sm" onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) setPendingDelete(null); }}>
          <section role="dialog" aria-modal="true" aria-labelledby="delete-organization-title" className="w-full max-w-lg overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
            <div className="flex items-start gap-4 border-b border-slate-100 p-5 sm:p-6"><div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-rose-50 text-xl font-bold text-rose-600" aria-hidden="true">×</div><div><h2 id="delete-organization-title" className="text-lg font-bold text-slate-900">Delete {pendingDelete.kind === "category" ? "organization category" : "sub-organization"}?</h2><p className="mt-1 text-sm text-slate-500">{pendingDelete.record.name}</p></div><button type="button" onClick={() => setPendingDelete(null)} disabled={busy} aria-label="Close delete dialog" className="ml-auto rounded-lg px-2 py-1 text-xl text-slate-400 hover:bg-slate-100 hover:text-slate-700">×</button></div>
            <div className="space-y-4 p-5 sm:p-6">
              {pendingDelete.kind === "category" && pendingChildren.length > 0 ? <>
                <p className="text-sm leading-6 text-slate-600">This category contains {pendingChildren.length} sub-organization{pendingChildren.length === 1 ? "" : "s"}. Choose where to move them so they remain available. Their services, accounts, counters, and queue history will be preserved.</p>
                <div className="rounded-xl bg-slate-50 p-3"><p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">Sub-organizations to keep</p><ul className="space-y-1 text-sm text-slate-700">{pendingChildren.map((child) => <li key={child.id}>• {child.name}</li>)}</ul></div>
                <label className="block text-sm font-semibold text-slate-700">Move them to<select value={deleteDestinationId} onChange={(event) => setDeleteDestinationId(event.target.value)} className="mt-2 w-full rounded-xl border border-slate-200 bg-white px-3 py-3 font-normal"><option value="">Choose an active category</option>{categories.filter((item) => item.id !== pendingDelete.record.id && item.status === "ACTIVE").map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
              </> : pendingDelete.kind === "organization" ? <div className="space-y-3"><p className="text-sm leading-6 text-slate-700">This permanently deletes <strong>{pendingDelete.record.name}</strong>, including its staff and administrator accounts, services, counters, queue sessions, tokens, events, notifications, assignment history, and organization audit records.</p><div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm leading-5 text-rose-800">This cannot be undone. Visitor accounts are retained, but tokens and notifications belonging to this sub-organization are removed.</div></div> : <p className="text-sm leading-6 text-slate-600">This permanently removes the empty category. No sub-organizations or linked records will be erased.</p>}
            </div>
            <div className="flex flex-col-reverse gap-2 border-t border-slate-100 bg-slate-50/70 p-4 sm:flex-row sm:justify-end sm:px-6"><button type="button" disabled={busy} onClick={() => setPendingDelete(null)} className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50">Cancel</button><button type="button" disabled={busy || (pendingDelete.kind === "category" && pendingChildren.length > 0 && !deleteDestinationId)} onClick={() => void confirmDelete()} className="rounded-xl bg-rose-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-rose-700 disabled:cursor-not-allowed disabled:opacity-50">{busy ? "Deleting…" : pendingDelete.kind === "organization" ? "Permanently delete all linked data" : pendingChildren.length > 0 ? "Move sub-organizations and delete" : "Delete category"}</button></div>
          </section>
        </div>
      )}
    </section>
  );
}

function AssignmentHistoryPanel({ history }) {
  return (
    <section className="mt-6 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      <div className="border-b border-slate-100 p-4 sm:p-5"><h2 className="text-lg font-bold">Administrator assignment history</h2><p className="mt-1 text-sm text-slate-500">Historical assignments remain visible after an administrator is replaced.</p></div>
      {history.length ? <>
        <div className="divide-y divide-slate-100 min-[900px]:hidden">
          {history.map((item) => <article key={item.id} className="space-y-3 p-4">
            <div className="flex items-start justify-between gap-3"><div className="min-w-0"><h3 className="break-words font-semibold">{item.adminName}</h3><p className="break-all text-sm text-slate-500">{item.adminEmail}</p></div><span className="shrink-0 rounded-full bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-800">{item.action === "REPLACED" ? "Replaced" : "Assigned"}</span></div>
            <dl className="grid grid-cols-2 gap-x-3 gap-y-3 text-sm">
              <div className="min-w-0"><dt className="text-xs text-slate-500">Sub-organization</dt><dd className="break-words font-medium">{item.organization?.name || "Organization removed"}</dd><dd className="break-words text-xs text-slate-500">{item.organization?.mainOrganization?.name || "—"}</dd></div>
              <div className="col-span-2 min-w-0"><dt className="text-xs text-slate-500">Assigned by</dt><dd className="break-words font-medium">{item.assignedBy?.name || "Platform administrator"}</dd>{item.assignedBy?.email && <dd className="break-all text-xs text-slate-500">{item.assignedBy.email}</dd>}</div>
              <div className="min-w-0"><dt className="text-xs text-slate-500">Date</dt><dd className="break-words text-sm">{formatStoredDateTime(item.createdAt)}</dd></div>
            </dl>
          </article>)}
        </div>
        <div className="hidden overflow-x-auto min-[900px]:block"><table className="w-full min-w-[800px] text-left text-sm"><thead className="bg-slate-50 text-xs uppercase text-slate-500"><tr><th className="px-5 py-3">Action</th><th className="px-5 py-3">Administrator</th><th className="px-5 py-3">Sub-organization</th><th className="px-5 py-3">Assigned by</th><th className="px-5 py-3">Date</th></tr></thead><tbody className="divide-y divide-slate-100">{history.map((item) => <tr key={item.id}><td className="px-5 py-4">{item.action === "REPLACED" ? "Replaced" : "Assigned"}</td><td className="px-5 py-4"><div className="font-semibold">{item.adminName}</div><div className="text-xs text-slate-500">{item.adminEmail}</div></td><td className="px-5 py-4"><div>{item.organization?.name || "Organization removed"}</div><div className="text-xs text-slate-500">{item.organization?.mainOrganization?.name || "—"}</div></td><td className="px-5 py-4"><div>{item.assignedBy?.name || "Platform administrator"}</div><div className="text-xs text-slate-500">{item.assignedBy?.email || ""}</div></td><td className="px-5 py-4 text-xs text-slate-500">{formatStoredDateTime(item.createdAt)}</td></tr>)}</tbody></table></div>
      </> : <p className="p-8 text-center text-sm text-slate-500">No assignment history has been recorded yet.</p>}
    </section>
  );
}
