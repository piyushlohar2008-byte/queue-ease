import { API_BASE_URL } from "./config";

async function apiRequest(path, options = {}) {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    credentials: "include",
    headers: {
      ...(options.body
        ? { "Content-Type": "application/json" }
        : {}),
      ...options.headers,
    },
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    const error = new Error(
      data.message || `API request failed (${response.status})`
    );
    error.code = data.code || null;
    error.statusCode = response.status;
    throw error;
  }

  return data;
}

export function submitOrganizationInquiry(inquiry) {
  return apiRequest("/inquiries/organization", {
    method: "POST",
    body: JSON.stringify(inquiry),
  });
}

// ============================================================
// BACKEND HEALTH
// ============================================================

export function checkBackendHealth() {
  return apiRequest("/health");
}

// ============================================================
// MAIN ORGANIZATIONS
// ============================================================

export async function getMainOrganizations() {
  const data = await apiRequest(
    "/organizations/main-organizations"
  );

  /*
   * Current backend returns the main-organization array
   * directly.
   *
   * Fallbacks are kept so this remains compatible if the
   * controller wraps the result later.
   */
  return Array.isArray(data)
    ? data
    : data.mainOrganizations ?? data.organizations ?? [];
}

// ============================================================
// SUB-ORGANIZATIONS
// ============================================================

export async function getSubOrganizations(
  mainOrganizationId
) {
  const data = await apiRequest(
    `/organizations/main-organizations/${encodeURIComponent(
      mainOrganizationId
    )}/organizations`
  );

  /*
   * Current backend returns the sub-organization array
   * directly.
   */
  return Array.isArray(data)
    ? data
    : data.organizations ?? data.subOrganizations ?? [];
}

// ============================================================
// OLD ORGANIZATION API
// ============================================================

export function getOrganizations(search = "", sector = "") {
  const params = new URLSearchParams();

  if (search.trim()) {
    params.set("search", search.trim());
  }

  if (sector.trim() && sector !== "All") {
    params.set("sector", sector.trim());
  }

  const query = params.toString();

  return apiRequest(
    `/organizations${query ? `?${query}` : ""}`
  );
}

// ============================================================
// ORGANIZATION SERVICES
// ============================================================

export function getOrganizationServices(organizationId) {
  return apiRequest(
    `/organizations/${encodeURIComponent(
      organizationId
    )}/services`
  );
}

// ============================================================
// TOKEN CREATION
// ============================================================

export async function createToken(
  organizationId,
  serviceId,
  counterId = null
) {
  const data = await apiRequest("/tokens", {
    method: "POST",
    body: JSON.stringify({
      organizationId,
      serviceId,
      counterId,
    }),
  });

  return data.token;
}

// ============================================================
// MY TOKENS
// ============================================================

export async function getMyTokens() {
  const data = await apiRequest("/tokens/my");

  return data.tokens ?? data;
}

export async function getMyTokenHistory(month, timezone) {
  const params = new URLSearchParams();
  if (month) params.set("month", month);
  if (timezone) params.set("timezone", timezone);
  const query = params.toString();
  return apiRequest(`/tokens/my/history${query ? `?${query}` : ""}`);
}

// ============================================================
// CANCEL TOKEN
// ============================================================

export async function cancelToken(tokenId) {
  return apiRequest(
    `/tokens/${encodeURIComponent(tokenId)}`,
    {
      method: "DELETE",
    }
  );
}

// ============================================================
// STAFF
// ============================================================

// GET /api/staff
export async function getStaff() {
  const data = await apiRequest("/staff");

  return data.staff ?? [];
}

// POST /api/staff
export async function createStaff(staffData) {
  return apiRequest("/staff", {
    method: "POST",
    body: JSON.stringify(staffData),
  });
}

export async function getStaffQueue() {
  const data = await apiRequest("/staff/queue");
  return data;
}

export async function serveStaffToken(tokenId) {
  return apiRequest(
    `/staff/tokens/${encodeURIComponent(tokenId)}/serve`,
    {
      method: "POST",
    }
  );
}

export async function completeStaffToken(tokenId) {
  return apiRequest(
    `/staff/tokens/${encodeURIComponent(tokenId)}/complete`,
    {
      method: "POST",
    }
  );
}

export async function getNotifications() {
  const data = await apiRequest("/notifications");

  return {
    notifications: Array.isArray(data?.notifications)
      ? data.notifications
      : [],

    unreadCount: Number.isFinite(data?.unreadCount)
      ? data.unreadCount
      : 0,
  };
}

export async function markNotificationAsRead(
  notificationId
) {
  return apiRequest(
    `/notifications/${encodeURIComponent(
      notificationId
    )}/read`,
    {
      method: "PATCH",
    }
  );
}

export async function markAllNotificationsAsRead() {
  return apiRequest(
    "/notifications/read-all",
    {
      method: "PATCH",
    }
  );
}

export function registerPushDevice(token) {
  return apiRequest("/notifications/devices", {
    method: "POST",
    body: JSON.stringify({ token }),
  });
}

export async function updateStaffAssignment(staffId, assignment) {
  return apiRequest(`/staff/${encodeURIComponent(staffId)}/assignment`, {
    method: "PATCH",
    body: JSON.stringify(assignment),
  });
}

export async function updateStaffStatus(staffId, status) {
  return apiRequest(`/staff/${encodeURIComponent(staffId)}/status`, {
    method: "PATCH",
    body: JSON.stringify({ status }),
  });
}

export async function deleteStaffAccount(staffId) {
  return apiRequest(`/staff/${encodeURIComponent(staffId)}`, { method: "DELETE" });
}

export async function updateMyStaffAvailability(availability) {
  return apiRequest("/staff/availability", { method: "PATCH", body: JSON.stringify({ availability }) });
}

export function getStaffHistory(month = null) {
  const query = month ? `?month=${encodeURIComponent(month)}` : "";
  return apiRequest(`/staff/history${query}`);
}

export function acceptStaffToken(tokenId, arrivalMinutes) {
  return apiRequest(`/staff/tokens/${encodeURIComponent(tokenId)}/accept`, {
    method: "POST",
    body: JSON.stringify({ arrivalMinutes }),
  });
}

export function rejectStaffToken(tokenId, reason) {
  return apiRequest(`/staff/tokens/${encodeURIComponent(tokenId)}/reject`, {
    method: "POST",
    body: JSON.stringify({ reason }),
  });
}

export async function getPlatformOrganizations() {
  const data = await apiRequest("/organizations/platform-directory");
  return data.organizations ?? [];
}

export async function getAdminAssignmentHistory() {
  return apiRequest("/platform-admin/assignment-history");
}

export async function getPlatformMainOrganizations() {
  const data = await apiRequest("/organizations/platform-main-organizations");
  return data.mainOrganizations ?? [];
}

export async function createMainOrganization(input) {
  return apiRequest("/organizations/main-organizations", { method: "POST", body: JSON.stringify(input) });
}

export async function updateMainOrganizationStatus(id, status) {
  return apiRequest(`/organizations/main-organizations/${encodeURIComponent(id)}/status`, { method: "PATCH", body: JSON.stringify({ status }) });
}

export async function createSubOrganization(input) {
  return apiRequest("/organizations", { method: "POST", body: JSON.stringify(input) });
}

export async function updateSubOrganizationDetails(id, changes) {
  return apiRequest(`/organizations/${encodeURIComponent(id)}`, { method: "PATCH", body: JSON.stringify(changes) });
}

export async function updateSubOrganizationStatus(id, status) {
  return apiRequest(`/organizations/${encodeURIComponent(id)}/status`, { method: "PATCH", body: JSON.stringify({ status }) });
}

export async function deletePlatformMainOrganization(id, reassignToMainOrganizationId) {
  return apiRequest(`/platform-admin/main-organizations/${encodeURIComponent(id)}`, { method: "DELETE", body: JSON.stringify({ reassignToMainOrganizationId }) });
}

export async function deletePlatformSubOrganization(id) {
  return apiRequest(`/platform-admin/organizations/${encodeURIComponent(id)}`, { method: "DELETE", body: JSON.stringify({ confirmPermanentDeletion: true }) });
}

// ============================================================
// PLATFORM ADMIN
// ============================================================

export function getPlatformOverview() {
  return apiRequest("/platform-admin/overview");
}

export function getAssignedAdmins() {
  return apiRequest("/platform-admin/assigned-admins");
}

export function assignOrganizationAdmin(assignment) {
  return apiRequest("/platform-admin/assign-admin", {
    method: "POST",
    body: JSON.stringify(assignment),
  });
}

export function getPlatformAdminProfile() {
  return apiRequest("/platform-admin/profile");
}

export function verifyPlatformSystemCredentials(credentials) {
  return apiRequest("/platform-access/verify-system", { method: "POST", body: JSON.stringify(credentials) });
}

export function setupPlatformProfile(payload) {
  return apiRequest("/platform-access/setup", { method: "POST", body: JSON.stringify(payload) });
}

export function loginPlatformPersonal(payload) {
  return apiRequest("/platform-access/login", { method: "POST", body: JSON.stringify(payload) });
}

export function getOrganizationAdminDashboard() {
  return apiRequest("/admin/dashboard");
}

export function getOrganizationAdminServices() {
  return apiRequest("/admin/services");
}

export function createOrganizationService(service) {
  return apiRequest("/admin/services", { method: "POST", body: JSON.stringify(service) });
}

export function createOrganizationCounter(counter) {
  return apiRequest("/admin/counters", { method: "POST", body: JSON.stringify(counter) });
}

export function updateOrganizationCounter(counterId, changes) {
  return apiRequest(`/admin/counters/${encodeURIComponent(counterId)}`, { method: "PATCH", body: JSON.stringify(changes) });
}

export function updateOrganizationService(serviceId, changes) {
  return apiRequest(`/admin/services/${encodeURIComponent(serviceId)}`, { method: "PATCH", body: JSON.stringify(changes) });
}

export function deleteOrganizationService(serviceId) {
  return apiRequest(`/admin/services/${encodeURIComponent(serviceId)}`, { method: "DELETE" });
}

export function deleteOrganizationCounter(counterId) {
  return apiRequest(`/admin/counters/${encodeURIComponent(counterId)}`, { method: "DELETE" });
}

export function getOrganizationTokenAudit(month) {
  const params = month ? `?month=${encodeURIComponent(month)}` : "";
  return apiRequest(`/admin/tokens${params}`);
}

export function getOrganizationAuditLog() {
  return apiRequest("/admin/audit-log");
}

export function getOrganizationReports(month, serviceId) {
  const params = new URLSearchParams();
  if (month) params.set("month", month);
  if (serviceId) params.set("serviceId", serviceId);
  return apiRequest(`/admin/reports${params.size ? `?${params}` : ""}`);
}

export function getOrganizationSettings() {
  return apiRequest("/admin/settings");
}

export function updateOrganizationSettings(settings) {
  return apiRequest("/admin/settings", { method: "PATCH", body: JSON.stringify(settings) });
}

export function recoverOrganizationToken(tokenId, reason) {
  return apiRequest(`/admin/tokens/${encodeURIComponent(tokenId)}/recover`, { method: "POST", body: JSON.stringify({ reason }) });
}

export function getOperationalAlerts() {
  return apiRequest("/admin/operational-alerts");
}

export function getStaffHandoverOptions() {
  return apiRequest("/staff/handover-options");
}

export function handoverStaffShift(toStaffId, reason) {
  return apiRequest("/staff/handover", { method: "POST", body: JSON.stringify({ toStaffId, reason }) });
}

export function respondToStaffHandover(handoverId, decision) {
  return apiRequest(`/staff/handovers/${encodeURIComponent(handoverId)}/respond`, { method: "POST", body: JSON.stringify({ decision }) });
}

export function changePassword(currentPassword, newPassword) {
  return apiRequest("/auth/change-password", {
    method: "POST",
    body: JSON.stringify({ currentPassword, newPassword }),
  });
}
