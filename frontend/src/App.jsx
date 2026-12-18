import { lazy, Suspense, useEffect, useState } from "react";
import Swal from "sweetalert2";
import { Capacitor } from "@capacitor/core";

import {
  Link,
  Navigate,
  Route,
  Routes,
  useLocation,
} from "react-router-dom";

const VisitorPage = lazy(() => import("./pages/VisitorPage"));
const MyTokensPage = lazy(() => import("./pages/MyTokensPage"));
const VisitorHistoryPage = lazy(() => import("./pages/VisitorHistoryPage"));
const StaffPage = lazy(() => import("./pages/StaffPage"));
const OrganizationAdminPage = lazy(() => import("./pages/OrganizationAdminPage"));
const LoginPage = lazy(() => import("./pages/LoginPage"));
const RegisterOrganizationPage = lazy(() => import("./pages/RegisterOrganizationPage"));
const ProfilePage = lazy(() => import("./pages/ProfilePage"));
const ResetPasswordPage = lazy(() => import("./pages/ResetPasswordPage"));
const CaptchaPage = lazy(() => import("./pages/CaptchaPage"));
const PlatformAdminPage = lazy(() => import("./pages/PlatformAdminPage"));
const PlatformAdminAccessPage = lazy(() => import("./pages/PlatformAdminAccessPage"));

import Navbar from "./components/Navbar";
import QueueEaseMark from "./components/QueueEaseMark";

import { NotificationProvider } from "./context/NotificationContext";

import {
  getCurrentUser,
  initializeAuth,
  logoutUser,
} from "./services/auth";

function normalizeRole(role) {
  const normalizedRole = String(role || "").toLowerCase();

  const roleMap = {
    visitor: "visitor",
    staff: "staff",
    organization_admin: "admin",
    platform_admin: "platform_admin",
    admin: "admin",
  };

  return roleMap[normalizedRole] || "";
}

function getHomePath(role) {
  const paths = {
    visitor: "/my-tokens",
    staff: "/staff",
    admin: "/admin",
    platform_admin: "/platform-admin/home",
    organization: "/register-organization",
  };

  return (
    paths[normalizeRole(role)] ||
    "/profile"
  );
}

function AppLayout({ children, user }) {
  const role = normalizeRole(user?.role);
  const hasMobileNavigation = role !== "visitor";
  const hasDesktopSidebar = ["visitor", "staff", "admin", "platform_admin"].includes(role);
  const visitorBottomPadding = role === "visitor" ? "pb-[calc(6rem+env(safe-area-inset-bottom,0px))] min-[1200px]:pb-0" : "";

  return (
    <div className={`min-h-[100dvh] bg-canvas text-ink ${visitorBottomPadding || (hasMobileNavigation ? "pb-[calc(5rem+env(safe-area-inset-bottom,0px))] min-[500px]:pb-0" : "")}`}>
      <Navbar />
      <a href="#main-content" className="sr-only fixed left-4 top-4 z-[100] rounded-lg bg-surface px-4 py-3 font-semibold text-brand-700 shadow-lg focus:not-sr-only">
        Skip to main content
      </a>
      <div className={`mobile-safe-content min-w-0 ${hasDesktopSidebar ? "min-[1200px]:ml-64" : ""}`}>
        {children}
      </div>
    </div>
  );
}

function ProtectedRoute({
  user,
  allowedRoles,
  children,
}) {
  const location = useLocation();

  if (!user) {
    return (
      <Navigate
        to="/login"
        replace
        state={{ from: location }}
      />
    );
  }

  if (!normalizeRole(user.role)) {
    return <Navigate to="/profile" replace />;
  }

  if (
    allowedRoles &&
    !allowedRoles.includes(
      normalizeRole(user.role)
    )
  ) {
    return (
      <Navigate
        to={getHomePath(user.role)}
        replace
      />
    );
  }

  return (
    <AppLayout user={user}>
      {children}
    </AppLayout>
  );
}

function PlaceholderPage({
  title,
  description,
}) {
  return (
    <main id="main-content" className="flex min-h-screen flex-col items-center justify-center bg-slate-50 px-5 text-center">
      <h1 className="text-3xl font-bold text-slate-900">
        {title}
      </h1>

      <p className="mt-3 max-w-md text-slate-600">
        {description}
      </p>

      <Link
        to="/login"
        className="mt-6 rounded-xl bg-blue-600 px-5 py-3 font-semibold text-white transition hover:bg-blue-700"
      >
        Back to login
      </Link>
    </main>
  );
}

function App() {
  const isAndroidApp = Capacitor.getPlatform() === "android";
  const [user, setUser] = useState(
    getCurrentUser
  );
  const [isRestoringSession, setIsRestoringSession] = useState(isAndroidApp);

  /*
   * Restore and validate the database-backed
   * cookie session on startup.
   */
  useEffect(() => {
    let isMounted = true;
    const restoreStartedAt = Date.now();
    const startupTimeout = window.setTimeout(() => {
      if (isMounted) setIsRestoringSession(false);
    }, 8000);

    const restoreSession = async () => {
      try {
        const authenticatedUser =
          await initializeAuth();

        if (isMounted) {
          setUser(
            authenticatedUser
              ? {
                  ...authenticatedUser,
                  role: normalizeRole(
                    authenticatedUser.role
                  ),
                }
              : null
          );
        }
      } catch (error) {
        console.error(
          "Session restoration failed:",
          error
        );

        if (isMounted) {
          setUser(null);
        }
      } finally {
        window.clearTimeout(startupTimeout);
        const minimumSplashTimeRemaining = isAndroidApp
          ? Math.max(0, 650 - (Date.now() - restoreStartedAt))
          : 0;
        if (minimumSplashTimeRemaining) {
          await new Promise((resolve) => window.setTimeout(resolve, minimumSplashTimeRemaining));
        }
        if (isMounted) setIsRestoringSession(false);
      }
    };

    restoreSession();

    return () => {
      isMounted = false;
      window.clearTimeout(startupTimeout);
    };
  }, [isAndroidApp]);

  /*
   * Synchronize authentication changes within this tab.
   */
  useEffect(() => {
    const syncAuth = (event) => {
      if (
        event.detail &&
        Object.prototype.hasOwnProperty.call(
          event.detail,
          "user"
        )
      ) {
        const nextUser =
          event.detail.user;

        setUser(
          nextUser
            ? {
                ...nextUser,
                role: normalizeRole(
                  nextUser.role
                ),
              }
            : null
        );
      } else {
        setUser(getCurrentUser());
      }
    };

    window.addEventListener(
      "dqms-auth-change",
      syncAuth
    );

    return () => {
      window.removeEventListener(
        "dqms-auth-change",
        syncAuth
      );
    };
  }, []);

  const handleAuthSuccess = (
    authenticatedUser
  ) => {
    const normalizedUser = {
      ...authenticatedUser,
      role: normalizeRole(
        authenticatedUser.role
      ),
    };

    setUser(normalizedUser);

    window.dispatchEvent(
      new CustomEvent(
        "dqms-auth-change",
        {
          detail: {
            user: normalizedUser,
          },
        }
      )
    );
  };

  const handleLogout = async () => {
    const result = await logoutUser();
    if (!result.success) {
      Swal.fire({
        icon: "warning",
        title: "Logout Failed",
        html: `<p>${result.message}</p>`,
        confirmButtonColor: "#2563eb",
        confirmButtonText: "OK",
      });
      return false;
    }
    setUser(null);

    window.dispatchEvent(
      new CustomEvent(
        "dqms-auth-change",
        {
          detail: {
            user: null,
          },
        }
      )
    );

    return true;
  };

  return (
    <NotificationProvider user={user}>
      {isAndroidApp && isRestoringSession && (
        <div className="qe-native-startup" role="status" aria-live="polite">
          <div className="qe-native-startup-content">
            <div className="qe-native-startup-logo">
              <QueueEaseMark className="h-24 w-24" />
            </div>
            <span className="qe-native-startup-spinner" aria-hidden="true" />
            <p>Loading QueueEase…</p>
          </div>
        </div>
      )}

      <Suspense fallback={<div className="flex min-h-[50vh] items-center justify-center px-4 text-sm font-medium text-slate-600" role="status">Loading QueueEase…</div>}>
      <Routes>

        {/* The public landing page is retired; send users to login or their module. */}
        <Route
          path="/"
          element={user
            ? <Navigate to={getHomePath(user.role)} replace />
            : <Navigate to="/login" replace />}
        />

        {/* =========================
            VISITOR
        ========================== */}
        <Route
          path="/visitor"
          element={
            <ProtectedRoute
              user={user}
              allowedRoles={["visitor"]}
            >
              <VisitorPage />
            </ProtectedRoute>
          }
        />

        {/* =========================
            MY TOKENS
        ========================== */}
        <Route
          path="/my-tokens"
          element={
            <ProtectedRoute
              user={user}
              allowedRoles={["visitor"]}
            >
              <MyTokensPage />
            </ProtectedRoute>
          }
        />

        {/* =========================
            QUEUE DASHBOARD
        ========================== */}
        <Route
          path="/queue-dashboard"
          element={
            <ProtectedRoute
              user={user}
              allowedRoles={["visitor"]}
            >
              <MyTokensPage />
            </ProtectedRoute>
          }
        />

        <Route
          path="/visitor-history"
          element={
            <ProtectedRoute user={user} allowedRoles={["visitor"]}>
              <VisitorHistoryPage />
            </ProtectedRoute>
          }
        />

        {/* =========================
            STAFF
        ========================== */}
        <Route
          path="/staff/*"
          element={
            <ProtectedRoute
              user={user}
              allowedRoles={[
                "staff",
              ]}
            >
              <StaffPage user={user} onLogout={handleLogout} />
            </ProtectedRoute>
          }
        />

        {/* =========================
            ADMIN
        ========================== */}
        <Route
          path="/admin/*"
          element={
            <ProtectedRoute
              user={user}
              allowedRoles={["admin"]}
            >
              <OrganizationAdminPage user={user} onLogout={handleLogout} />
            </ProtectedRoute>
          }
        />

        <Route
          path="/platform-admin/access"
          element={<PlatformAdminAccessPage onAuthSuccess={handleAuthSuccess} />}
        />

        <Route
          path="/platform-admin/*"
          element={
            <ProtectedRoute user={user} allowedRoles={["platform_admin"]}>
              <PlatformAdminPage user={user} />
            </ProtectedRoute>
          }
        />

        {/* =========================
            PROFILE
        ========================== */}
        <Route
          path="/profile"
          element={
            <ProtectedRoute user={user}>
              <ProfilePage user={user} />
            </ProtectedRoute>
          }
        />

        {/* =========================
            LOGIN
        ========================== */}
        <Route
          path="/login"
          element={
            user ? (
              <Navigate
                to={getHomePath(user.role)}
                replace
              />
            ) : (
              <LoginPage
                onAuthSuccess={
                  handleAuthSuccess
                }
              />
            )
          }
        />

        {/* =========================
            ORGANIZATION REGISTRATION
        ========================== */}
        <Route
          path="/register-organization"
          element={<RegisterOrganizationPage />}
        />

        {/* =========================
            FORGOT PASSWORD / CAPTCHA
        ========================== */}
        <Route
          path="/forgot-password"
          element={<CaptchaPage />}
        />

        {/* =========================
            RESET PASSWORD
        ========================== */}
        <Route
          path="/reset-password"
          element={
            <ResetPasswordPage />
          }
        />

        {/* =========================
            404
        ========================== */}
        <Route
          path="*"
          element={
            <ProtectedRoute user={user}>
              <PlaceholderPage
                title="Page Not Found"
                description="The page you are looking for does not exist."
              />
            </ProtectedRoute>
          }
        />

      </Routes>
      </Suspense>
    </NotificationProvider>
  );
}

export default App;
