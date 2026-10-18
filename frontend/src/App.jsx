import { lazy, Suspense, useEffect, useState } from "react";
import Swal from "sweetalert2";

import {
  Link,
  Navigate,
  Route,
  Routes,
  useLocation,
} from "react-router-dom";

const HomePage = lazy(() => import("./pages/HomePage"));
const VisitorPage = lazy(() => import("./pages/VisitorPage"));
const MyTokensPage = lazy(() => import("./pages/MyTokensPage"));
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
import NotificationBell from "./components/NotificationBell";

import { NotificationProvider } from "./context/NotificationContext";

import {
  getCurrentUser,
  initializeAuth,
  logoutUser,
} from "./services/auth";

const TOKEN_STORAGE_KEY = "dqms_demo_tokens";

function loadTokens() {
  try {
    const savedTokens = localStorage.getItem(
      TOKEN_STORAGE_KEY
    );

    return savedTokens ? JSON.parse(savedTokens) : [];
  } catch (error) {
    console.error(
      "Unable to load saved tokens:",
      error
    );

    return [];
  }
}

function normalizeRole(role) {
  const normalizedRole = String(role || "").toLowerCase();

  const roleMap = {
    visitor: "visitor",
    staff: "staff",
    organization_admin: "admin",
    platform_admin: "platform_admin",
    admin: "admin",
  };

  return roleMap[normalizedRole] || "visitor";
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
    "/visitor"
  );
}

function AppLayout({ children, user }) {
  const hasMobileNavigation = normalizeRole(user?.role) !== "visitor";

  return (
    <div className={`min-h-screen bg-slate-50 ${hasMobileNavigation ? "pb-20 min-[500px]:pb-0" : ""}`}>
      <Navbar />

      {children}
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
    <div className="flex min-h-screen flex-col items-center justify-center bg-slate-50 px-5 text-center">
      <h1 className="text-3xl font-bold text-slate-900">
        {title}
      </h1>

      <p className="mt-3 max-w-md text-slate-600">
        {description}
      </p>

      <Link
        to="/"
        className="mt-6 rounded-xl bg-blue-600 px-5 py-3 font-semibold text-white transition hover:bg-blue-700"
      >
        Back to Home
      </Link>
    </div>
  );
}

function App() {
  const [tokens, setTokens] = useState(
    loadTokens
  );

  const [user, setUser] = useState(
    getCurrentUser
  );

  const [authLoading, setAuthLoading] =
    useState(true);

  /*
   * Restore and validate the database-backed
   * cookie session on startup.
   */
  useEffect(() => {
    let isMounted = true;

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
        if (isMounted) {
          setAuthLoading(false);
        }
      }
    };

    restoreSession();

    return () => {
      isMounted = false;
    };
  }, []);

  /*
   * Keep the existing local token state
   * synchronized for now.
   */
  useEffect(() => {
    try {
      localStorage.setItem(
        TOKEN_STORAGE_KEY,
        JSON.stringify(tokens)
      );
    } catch (error) {
      console.error(
        "Unable to save tokens:",
        error
      );
    }
  }, [tokens]);

  /*
   * Synchronize token changes across
   * browser tabs and authentication changes
   * within this tab.
   */
  useEffect(() => {
    const syncStorage = (event) => {
      if (
        event.key === TOKEN_STORAGE_KEY
      ) {
        setTokens(loadTokens());
      }
    };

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
      "storage",
      syncStorage
    );

    window.addEventListener(
      "dqms-auth-change",
      syncAuth
    );

    return () => {
      window.removeEventListener(
        "storage",
        syncStorage
      );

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

    setAuthLoading(false);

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

  if (authLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50">
        <p className="text-sm font-medium text-slate-600">
          Checking your session...
        </p>
      </div>
    );
  }

  const notificationsEnabled = normalizeRole(user?.role) === "visitor";

  return (
    <NotificationProvider user={notificationsEnabled ? user : null}>

      {/* 
        Notification bell is rendered only
        when an authenticated user exists.
        
        Therefore:
        /login             -> hidden
        /forgot-password   -> hidden
        /reset-password    -> hidden
        authenticated user -> visible
      */}
      {user && notificationsEnabled && <NotificationBell />}

      <Suspense fallback={<div className="flex min-h-[50vh] items-center justify-center px-4 text-sm font-medium text-slate-600" role="status">Loading QueueEase…</div>}>
      <Routes>

        {/* =========================
            HOME
        ========================== */}
        <Route
          path="/"
          element={
            <ProtectedRoute user={user}>
              {normalizeRole(user?.role) === "visitor"
                ? <Navigate to="/my-tokens" replace />
                : <HomePage />}
            </ProtectedRoute>
          }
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
              <VisitorPage
                tokens={tokens}
                setTokens={setTokens}
              />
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
              <MyTokensPage
                tokens={tokens}
                setTokens={setTokens}
              />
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
              <Navigate to="/my-tokens" replace />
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
              <PlatformAdminPage user={user} onLogout={handleLogout} />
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
              <ProfilePage
                user={user}
                onLogout={handleLogout}
              />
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
          element={
            !user ? (
              <Navigate
                to="/login"
                replace
              />
            ) : normalizeRole(
                user.role
              ) !== "admin" ? (
              <Navigate
                to={getHomePath(user.role)}
                replace
              />
            ) : (
              <RegisterOrganizationPage />
            )
          }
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
