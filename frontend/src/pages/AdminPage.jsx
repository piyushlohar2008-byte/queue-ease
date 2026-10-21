import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  mockOrganizations,
  mockServices,
  sectorStyles,
} from "../data/mockData";
import { getStaff, createStaff, getOrganizationServices } from "../services/api";
import { getCurrentUser } from "../services/auth";
import { formatStoredDateTime } from "../utils/dateTime";

function AdminPage({ tokens }) {
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState("All");
  const [selectedOrganization, setSelectedOrganization] = useState("All");
  const [staff, setStaff] = useState([]);
  const [organizationServices, setOrganizationServices] = useState([]);
  const [staffLoading, setStaffLoading] = useState(true);
  const [staffError, setStaffError] = useState("");
  const [staffMessage, setStaffMessage] = useState("");
  const [creatingStaff, setCreatingStaff] = useState(false);

  const [staffForm, setStaffForm] = useState({
    name: "",
    email: "",
    mobile: "",
    password: "",
    serviceId: "",
  });

  const loadStaff = async () => {
    try {
      const staffMembers = await getStaff();
      setStaff(staffMembers);
    } catch (error) {
      setStaffError(error.message || "Failed to load staff.");
    } finally {
      setStaffLoading(false);
    }
  };

  useEffect(() => {
    const organizationId = getCurrentUser()?.organizationId;
    let active = true;

    const staffRequest = getStaff();
    const servicesRequest = organizationId
      ? getOrganizationServices(organizationId)
      : Promise.resolve({ services: [] });

    Promise.all([staffRequest, servicesRequest])
      .then(([staffMembers, data]) => {
        if (!active) return;
        setStaff(staffMembers);

        const activeServices = data.services ?? [];
        setOrganizationServices(activeServices);
        setStaffForm((form) => ({
          ...form,
          serviceId: form.serviceId || activeServices[0]?.id || "",
        }));
      })
      .catch((error) => {
        if (active) setStaffError(error.message || "Failed to load staff and services.");
      })
      .finally(() => {
        if (active) setStaffLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const handleStaffInputChange = (event) => {
    const { name, value } = event.target;

    setStaffForm((previous) => ({
      ...previous,
      [name]: value,
    }));
  };

  const handleCreateStaff = async (event) => {
    event.preventDefault();

    setCreatingStaff(true);
    setStaffError("");
    setStaffMessage("");

    try {
      const response = await createStaff(staffForm);

      setStaffMessage(
        response.message || "Staff account created successfully."
      );

      setStaffForm({
        name: "",
        email: "",
        mobile: "",
        password: "",
        serviceId: organizationServices[0]?.id || "",
      });

      await loadStaff();
    } catch (error) {
      setStaffError(error.message || "Failed to create staff account.");
    } finally {
      setCreatingStaff(false);
    }
  };

  const statuses = ["All", "Waiting", "Serving", "Completed"];

  const waitingCount = tokens.filter(
    (token) => token.status === "Waiting"
  ).length;

  const servingCount = tokens.filter(
    (token) => token.status === "Serving"
  ).length;

  const completedCount = tokens.filter(
    (token) => token.status === "Completed"
  ).length;

  const filteredOrganizations = useMemo(() => {
    const search = searchTerm.toLowerCase();

    return mockOrganizations.filter((organization) => {
      const matchesSearch =
        organization.name.toLowerCase().includes(search) ||
        organization.sector.toLowerCase().includes(search) ||
        organization.location.toLowerCase().includes(search);

      return matchesSearch;
    });
  }, [searchTerm]);

  const filteredTokens = useMemo(() => {
    const search = searchTerm.toLowerCase();

    return tokens.filter((token) => {
      const matchesStatus =
        statusFilter === "All" || token.status === statusFilter;

      const matchesOrganization =
        selectedOrganization === "All" ||
        String(token.organizationId) === selectedOrganization;

      const matchesSearch =
        token.tokenNumber.toLowerCase().includes(search) ||
        token.organizationName.toLowerCase().includes(search) ||
        token.serviceName.toLowerCase().includes(search);

      return matchesStatus && matchesOrganization && matchesSearch;
    });
  }, [tokens, statusFilter, selectedOrganization, searchTerm]);

  const getStatusStyle = (status) => {
    switch (status) {
      case "Serving":
        return "bg-blue-100 text-blue-700";
      case "Completed":
        return "bg-emerald-100 text-emerald-700";
      default:
        return "bg-amber-100 text-amber-800";
    }
  };

  const getOrganizationTokenCount = (organizationId) =>
    tokens.filter((token) => token.organizationId === organizationId).length;

  const getOrganizationWaitingCount = (organizationId) =>
    tokens.filter(
      (token) =>
        token.organizationId === organizationId &&
        token.status === "Waiting"
    ).length;

  const getOrganizationName = (organizationId) =>
    mockOrganizations.find((organization) => organization.id === organizationId)
      ?.name || "Unknown Organization";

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

          <nav className="flex items-center gap-3 text-sm font-medium sm:gap-6">
            <Link to="/" className="text-slate-600 transition hover:text-blue-600">
              Home
            </Link>
            <Link
              to="/visitor"
              className="text-slate-600 transition hover:text-blue-600"
            >
              Visitor Portal
            </Link>
            <Link
              to="/staff"
              className="rounded-lg bg-blue-50 px-3 py-2 text-blue-700 transition hover:bg-blue-100"
            >
              Staff
            </Link>
          </nav>
        </div>
      </header>

      <main id="main-content" className="mx-auto max-w-7xl px-5 py-10 sm:px-8">
        <div className="mb-8 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <p className="mb-2 text-sm font-semibold uppercase tracking-wider text-blue-600">
              System Administration
            </p>
            <h1 className="text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">
              Admin Dashboard
            </h1>
            <p className="mt-3 text-slate-600">
              Monitor organizations and queue activity in one place.
            </p>
          </div>

          <span className="w-fit rounded-full bg-amber-100 px-4 py-2 text-xs font-semibold text-amber-800">
            Frontend Demo
          </span>
        </div>

        <section className="mb-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <p className="text-sm text-slate-500">Organizations</p>
            <p className="mt-2 text-3xl font-bold text-slate-900">
              {mockOrganizations.length}
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <p className="text-sm text-slate-500">Total tokens</p>
            <p className="mt-2 text-3xl font-bold text-slate-900">
              {tokens.length}
            </p>
          </div>

          <div className="rounded-xl border border-amber-200 bg-white p-5 shadow-sm">
            <p className="text-sm text-slate-500">Waiting</p>
            <p className="mt-2 text-3xl font-bold text-amber-600">
              {waitingCount}
            </p>
          </div>

          <div className="rounded-xl border border-blue-200 bg-white p-5 shadow-sm">
            <p className="text-sm text-slate-500">Serving</p>
            <p className="mt-2 text-3xl font-bold text-blue-600">
              {servingCount}
            </p>
          </div>

          <div className="rounded-xl border border-emerald-200 bg-white p-5 shadow-sm">
            <p className="text-sm text-slate-500">Completed</p>
            <p className="mt-2 text-3xl font-bold text-emerald-600">
              {completedCount}
            </p>
          </div>
        </section>

        <section className="mb-8 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="flex flex-col justify-between gap-3 border-b border-slate-200 p-5 sm:flex-row sm:items-center sm:p-6">
            <div>
              <h2 className="text-xl font-bold text-slate-900">
                Staff Management
              </h2>
              <p className="mt-1 text-sm text-slate-500">
                Create and manage staff accounts for your organization.
              </p>
            </div>

            <button
              type="button"
              onClick={() => {
                setStaffLoading(true);
                setStaffError("");
                void loadStaff();
              }}
              disabled={staffLoading}
              className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {staffLoading ? "Refreshing..." : "Refresh Staff"}
            </button>
          </div>

          <div className="grid gap-6 p-5 sm:p-6 lg:grid-cols-[0.85fr_1.15fr]">
            <form onSubmit={handleCreateStaff} className="space-y-4">
              <h3 className="font-semibold text-slate-900">
                Add New Staff
              </h3>

              <div>
                <label className="mb-1.5 block text-sm font-medium text-slate-700">
                  Full Name
                </label>
                <input
                  type="text"
                  name="name"
                  value={staffForm.name}
                  onChange={handleStaffInputChange}
                  placeholder="Enter staff name"
                  required
                  className="w-full rounded-xl border border-slate-200 px-4 py-3 text-sm outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-medium text-slate-700">
                  Email Address
                </label>
                <input
                  type="email"
                  name="email"
                  value={staffForm.email}
                  onChange={handleStaffInputChange}
                  placeholder="staff@example.com"
                  required
                  className="w-full rounded-xl border border-slate-200 px-4 py-3 text-sm outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-medium text-slate-700">
                  Mobile Number
                </label>
                <input
                  type="tel"
                  name="mobile"
                  value={staffForm.mobile}
                  onChange={handleStaffInputChange}
                  placeholder="Enter mobile number"
                  className="w-full rounded-xl border border-slate-200 px-4 py-3 text-sm outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-medium text-slate-700">
                  Assigned Service
                </label>
                <select
                  name="serviceId"
                  value={staffForm.serviceId}
                  onChange={handleStaffInputChange}
                  required
                  disabled={!organizationServices.length}
                  className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100 disabled:bg-slate-50"
                >
                  <option value="">{organizationServices.length ? "Select a service" : "No active services available"}</option>
                  {organizationServices.map((service) => (
                    <option key={service.id} value={service.id}>{service.name}</option>
                  ))}
                </select>
                <p className="mt-1 text-xs text-slate-500">Staff members are assigned to exactly one service.</p>
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-medium text-slate-700">
                  Temporary Password
                </label>
                <input
                  type="password"
                  name="password"
                  value={staffForm.password}
                  onChange={handleStaffInputChange}
                  placeholder="Minimum 8 characters"
                  minLength={8}
                  required
                  className="w-full rounded-xl border border-slate-200 px-4 py-3 text-sm outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                />
              </div>

              {staffError && (
                <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
                  {staffError}
                </p>
              )}

              {staffMessage && (
                <p className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-700">
                  {staffMessage}
                </p>
              )}

              <button
                type="submit"
                disabled={creatingStaff || !organizationServices.length}
                className="w-full rounded-xl bg-blue-600 px-4 py-3 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {creatingStaff ? "Creating Account..." : "Create Staff Account"}
              </button>
            </form>

            <div>
              <div className="mb-4 flex items-center justify-between gap-3">
                <h3 className="font-semibold text-slate-900">
                  Staff Directory
                </h3>
                <span className="rounded-full bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-700">
                  {staff.length} Staff
                </span>
              </div>

              {staffLoading ? (
                <div className="rounded-xl border border-dashed border-slate-200 p-8 text-center text-sm text-slate-500">
                  Loading staff members...
                </div>
              ) : staff.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-300 p-8 text-center">
                  <p className="font-semibold text-slate-700">
                    No staff accounts found
                  </p>
                  <p className="mt-1 text-sm text-slate-500">
                    Create a staff account using the form.
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {staff.map((member) => (
                    <article
                      key={member.id}
                      className="flex flex-col justify-between gap-3 rounded-xl border border-slate-200 p-4 sm:flex-row sm:items-center"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-blue-50 font-bold text-blue-700">
                          {member.name?.charAt(0)?.toUpperCase() || "S"}
                        </div>

                        <div className="min-w-0">
                          <p className="truncate font-semibold text-slate-900">
                            {member.name}
                          </p>
                          <p className="truncate text-sm text-slate-500">
                            {member.email}
                          </p>
                          {member.mobile && (
                            <p className="mt-1 text-xs text-slate-500">
                              {member.mobile}
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center gap-2">
                        <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-600">
                          {member.role}
                        </span>
                        <span
                          className={`rounded-full px-3 py-1 text-xs font-semibold ${member.status === "ACTIVE"
                              ? "bg-emerald-100 text-emerald-700"
                              : "bg-amber-100 text-amber-700"
                            }`}
                        >
                          {member.status}
                        </span>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </div>
          </div>
        </section>

        <section className="mb-8">
          <div className="mb-5 flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
            <div>
              <h2 className="text-xl font-bold text-slate-900">
                Organizations
              </h2>
              <p className="mt-1 text-sm text-slate-500">
                Overview of the organizations available in the demo.
              </p>
            </div>

            <div className="w-full sm:max-w-xs">
              <input
                type="text"
                value={searchTerm}
                onChange={(event) => setSearchTerm(event.target.value)}
                placeholder="Search organizations or tokens..."
                className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
              />
            </div>
          </div>

          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {filteredOrganizations.map((organization) => {
              const style = sectorStyles[organization.sector] || {
                icon: "•",
                color: "bg-slate-100 text-slate-700",
              };

              const serviceCount =
                mockServices[organization.id]?.length || 0;

              const tokenCount = getOrganizationTokenCount(organization.id);
              const organizationWaitingCount =
                getOrganizationWaitingCount(organization.id);

              const isSelected =
                selectedOrganization === String(organization.id);

              return (
                <article
                  key={organization.id}
                  className={`rounded-2xl border bg-white p-5 shadow-sm transition ${isSelected
                    ? "border-blue-500 ring-2 ring-blue-100"
                    : "border-slate-200 hover:border-blue-300"
                    }`}
                >
                  <div className="flex items-start gap-4">
                    <span
                      className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl text-2xl ${style.color}`}
                    >
                      {style.icon}
                    </span>

                    <div className="min-w-0 flex-1">
                      <h3 className="font-bold text-slate-900">
                        {organization.name}
                      </h3>
                      <p className="mt-1 text-sm text-slate-500">
                        {organization.sector}
                      </p>
                    </div>
                  </div>

                  <p className="mt-4 min-h-12 text-sm leading-6 text-slate-600">
                    {organization.description}
                  </p>

                  <p className="mt-3 text-xs text-slate-500">
                    ⌖ {organization.location}
                  </p>

                  <div className="mt-5 grid grid-cols-3 gap-2 border-t border-slate-100 pt-4">
                    <div>
                      <p className="text-xs text-slate-500">Services</p>
                      <p className="mt-1 text-lg font-bold text-slate-900">
                        {serviceCount}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-slate-500">Tokens</p>
                      <p className="mt-1 text-lg font-bold text-slate-900">
                        {tokenCount}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-slate-500">Waiting</p>
                      <p className="mt-1 text-lg font-bold text-amber-600">
                        {organizationWaitingCount}
                      </p>
                    </div>
                  </div>

                  <button
                    onClick={() =>
                      setSelectedOrganization(
                        isSelected ? "All" : String(organization.id)
                      )
                    }
                    className={`mt-5 w-full rounded-lg px-4 py-2.5 text-sm font-semibold transition ${isSelected
                      ? "border border-blue-200 bg-blue-50 text-blue-700 hover:bg-blue-100"
                      : "bg-slate-100 text-slate-700 hover:bg-blue-50 hover:text-blue-700"
                      }`}
                  >
                    {isSelected ? "Clear Organization Filter" : "View Queue"}
                  </button>
                </article>
              );
            })}
          </div>

          {filteredOrganizations.length === 0 && (
            <div className="rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center">
              <p className="font-semibold text-slate-700">
                No organizations found
              </p>
              <p className="mt-1 text-sm text-slate-500">
                Try a different search term.
              </p>
            </div>
          )}
        </section>

        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="border-b border-slate-200 p-5 sm:p-6">
            <h2 className="text-xl font-bold text-slate-900">
              Queue Activity
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              Review token status across all organizations or a selected one.
            </p>

            <div className="mt-5 flex flex-col gap-3 sm:flex-row">
              <select
                value={selectedOrganization}
                onChange={(event) =>
                  setSelectedOrganization(event.target.value)
                }
                className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm outline-none focus:border-blue-500 sm:max-w-xs"
              >
                <option value="All">All organizations</option>
                {mockOrganizations.map((organization) => (
                  <option
                    key={organization.id}
                    value={String(organization.id)}
                  >
                    {organization.name}
                  </option>
                ))}
              </select>

              <div className="flex flex-wrap gap-2">
                {statuses.map((status) => (
                  <button
                    key={status}
                    onClick={() => setStatusFilter(status)}
                    className={`rounded-full px-4 py-2 text-sm font-medium transition ${statusFilter === status
                      ? "bg-blue-600 text-white"
                      : "border border-slate-200 bg-white text-slate-600 hover:border-blue-300 hover:text-blue-700"
                      }`}
                  >
                    {status}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {filteredTokens.length === 0 ? (
            <div className="px-6 py-14 text-center">
              <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-slate-100 text-2xl text-slate-500">
                ▤
              </div>
              <h3 className="font-semibold text-slate-800">
                No queue activity found
              </h3>
              <p className="mt-2 text-sm text-slate-500">
                Generate a demo token or change the selected filters.
              </p>
              <Link
                to="/visitor"
                className="mt-5 inline-flex rounded-xl bg-blue-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-blue-700"
              >
                Open Visitor Portal
              </Link>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[700px] text-left text-sm">
                <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-5 py-4 font-semibold">Token</th>
                    <th className="px-5 py-4 font-semibold">Organization</th>
                    <th className="px-5 py-4 font-semibold">Service</th>
                    <th className="px-5 py-4 font-semibold">Wait</th>
                    <th className="px-5 py-4 font-semibold">Status</th>
                    <th className="px-5 py-4 font-semibold">Created</th>
                  </tr>
                </thead>

                <tbody className="divide-y divide-slate-100">
                  {filteredTokens.map((token) => (
                    <tr key={token.id} className="transition hover:bg-slate-50">
                      <td className="whitespace-nowrap px-5 py-4 font-bold text-blue-700">
                        {token.tokenNumber}
                      </td>
                      <td className="px-5 py-4 font-medium text-slate-800">
                        {getOrganizationName(token.organizationId)}
                      </td>
                      <td className="px-5 py-4 text-slate-600">
                        {token.serviceName}
                      </td>
                      <td className="whitespace-nowrap px-5 py-4 text-slate-600">
                        {token.estimatedWait} min
                      </td>
                      <td className="px-5 py-4">
                        <span
                          className={`whitespace-nowrap rounded-full px-3 py-1 text-xs font-semibold ${getStatusStyle(
                            token.status
                          )}`}
                        >
                          {token.status}
                        </span>
                      </td>
                      <td className="whitespace-nowrap px-5 py-4 text-xs text-slate-500">
                        {formatStoredDateTime(token.createdAt)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <p className="mt-6 text-center text-xs text-slate-500">
          Demo mode: this dashboard displays mock organizations and browser-
          stored demo tokens. It does not manage real organizations or users.
        </p>
      </main>
    </div>
  );
}

export default AdminPage;
