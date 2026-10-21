import { useEffect, useRef, useState } from "react";
import Swal from "sweetalert2";

import {
  Link,
  useLocation,
  useNavigate,
} from "react-router-dom";

import {
  getCurrentUser,
  logoutUser,
} from "../services/auth";
import NotificationBell from "./NotificationBell";
import ThemeToggle from "./ThemeToggle";
import { useTheme } from "../context/useTheme";


// ============================================================
// TOP NAVIGATION LINKS
// ============================================================

const navLinks = [
  {
    label: "Home",
    to: "/",
    roles: [
      "staff",
      "admin",
      "platform_admin",
      "organization",
    ],
  },

  {
    label: "Tokens",
    to: "/my-tokens",
    roles: ["visitor"],
  },

  {
    label: "Staff",
    to: "/staff",
    roles: ["staff"],
  },

  {
    label: "Admin",
    to: "/admin",
    roles: ["admin"],
  },

  {
    label: "Platform Admin",
    to: "/platform-admin/home",
    roles: ["platform_admin"],
  },

  {
    label: "Register Organization",
    to: "/register-organization",
    roles: [],
    publicOnly: true,
  },
];


// ============================================================
// ROLE-BASED MOBILE NAVIGATION
// ============================================================

const roleNavigation = {
  // ----------------------------------------------------------
  // VISITOR
  // ----------------------------------------------------------

  visitor: [
    {
      to: "/my-tokens",
      label: "Tokens",
      icon: "list",
    },

  ],


  // ----------------------------------------------------------
  // STAFF
  // ----------------------------------------------------------

  staff: [
    {
      label: "Home",
      to: "/staff",
      icon: "home",
    },

    {
      label: "History",
      to: "/staff/history",
      icon: "list",
    },

  ],


  // ----------------------------------------------------------
  // ADMIN
  // ----------------------------------------------------------

  admin: [
    {
      label: "Dashboard",
      mobileLabel: "Dash",
      to: "/admin/dashboard",
      icon: "dashboard",
    },

    {
      label: "Staff",
      to: "/admin/staff-management",
      icon: "users",
    },

    {
      label: "Operations",
      mobileLabel: "Ops",
      to: "/admin/operations",
      icon: "list",
    },

  ],

  platform_admin: [
    { label: "Home", to: "/platform-admin/home", icon: "home" },
    { label: "Assign Admin", to: "/platform-admin/assign-admin", icon: "users" },
    { label: "Assigned Admins", to: "/platform-admin/assigned-admins", icon: "list" },
  ],


  // ----------------------------------------------------------
  // ORGANIZATION
  // ----------------------------------------------------------

  organization: [
    {
      label: "Home",
      to: "/",
      icon: "home",
    },

    {
      label: "Logout",
      action: "logout",
      icon: "logout",
    },
  ],
};

const desktopRoleNavigation = {
  staff: [
    { label: "Queue operations", to: "/staff", icon: "home" },
    { label: "Task history", to: "/staff/history", icon: "list" },
  ],
  admin: [
    { label: "Overview", to: "/admin/dashboard", icon: "dashboard" },
    { label: "Staff", to: "/admin/staff-management", icon: "users" },
    { label: "Services & counters", to: "/admin/operations", icon: "list" },
  ],
  platform_admin: [
    { label: "Overview", to: "/platform-admin/home", icon: "dashboard" },
    { label: "Assign admin", to: "/platform-admin/assign-admin", icon: "users" },
    { label: "Admin directory", to: "/platform-admin/assigned-admins", icon: "list" },
  ],
};


// ============================================================
// PUBLIC NAVIGATION
// ============================================================

const publicNavigation = [
  {
    label: "Home",
    to: "/",
    icon: "home",
  },

  {
    label: "Register",
    to: "/register-organization",
    icon: "building",
  },

  {
    label: "Login",
    to: "/login",
    icon: "user",
  },
];


// ============================================================
// NAVIGATION ICONS
// ============================================================

function NavIcon({
  name,
  active = false,
}) {
  const iconClass = `h-[18px] w-[18px] ${active
      ? "text-blue-600"
      : "text-slate-500"
    }`;

  const commonProps = {
    className: iconClass,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.8,
    strokeLinecap: "round",
    strokeLinejoin: "round",
    "aria-hidden": true,
  };


  switch (name) {
    // --------------------------------------------------------
    // HOME
    // --------------------------------------------------------

    case "home":
      return (
        <svg {...commonProps}>
          <path d="m3 10 9-7 9 7" />
          <path d="M5 9v11h14V9" />
          <path d="M9 20v-6h6v6" />
        </svg>
      );


    // --------------------------------------------------------
    // TICKET
    // --------------------------------------------------------

    case "ticket":
      return (
        <svg {...commonProps}>
          <path d="M4 7V5a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v2a3 3 0 0 0 0 6v2a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-2a3 3 0 0 0 0-6Z" />
          <path d="M13 5v2M13 11v2M13 17v2" />
        </svg>
      );


    // --------------------------------------------------------
    // LIST
    // --------------------------------------------------------

    case "list":
      return (
        <svg {...commonProps}>
          <rect
            x="4"
            y="3"
            width="16"
            height="18"
            rx="2"
          />

          <path d="M8 8h8M8 12h8M8 16h5" />
        </svg>
      );


    // --------------------------------------------------------
    // USERS
    // --------------------------------------------------------

    case "users":
      return (
        <svg {...commonProps}>
          <path d="M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />

          <circle
            cx="10"
            cy="7"
            r="4"
          />

          <path d="M20 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" />
        </svg>
      );


    // --------------------------------------------------------
    // DASHBOARD
    // --------------------------------------------------------

    case "dashboard":
      return (
        <svg {...commonProps}>
          <rect
            x="3"
            y="3"
            width="8"
            height="8"
            rx="1"
          />

          <rect
            x="14"
            y="3"
            width="7"
            height="5"
            rx="1"
          />

          <rect
            x="14"
            y="11"
            width="7"
            height="10"
            rx="1"
          />

          <rect
            x="3"
            y="14"
            width="8"
            height="7"
            rx="1"
          />
        </svg>
      );


    // --------------------------------------------------------
    // BUILDING
    // --------------------------------------------------------

    case "building":
      return (
        <svg {...commonProps}>
          <rect
            x="4"
            y="3"
            width="16"
            height="18"
            rx="2"
          />

          <path d="M9 7h2M13 7h2M9 11h2M13 11h2M9 15h2M13 15h2M10 21v-3h4v3" />
        </svg>
      );


    // --------------------------------------------------------
    // USER
    // --------------------------------------------------------

    case "user":
      return (
        <svg {...commonProps}>
          <circle
            cx="12"
            cy="8"
            r="4"
          />

          <path d="M4 21v-2a8 8 0 0 1 16 0v2" />
        </svg>
      );


    // --------------------------------------------------------
    // LOGOUT
    // --------------------------------------------------------

    case "logout":
      return (
        <svg {...commonProps}>
          <path d="M10 17l5-5-5-5M15 12H3" />

          <path d="M12 3h6a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-6" />
        </svg>
      );


    default:
      return null;
  }
}


// ============================================================
// ROLE NORMALIZATION
// ============================================================

function normalizeRole(role) {
  const normalizedRole = String(
    role || ""
  ).toLowerCase();

  const roleMap = {
    visitor: "visitor",
    staff: "staff",
    organization_admin: "admin",
    platform_admin: "platform_admin",
    admin: "admin",
    organization: "organization",
  };

  return (
    roleMap[normalizedRole] ||
    "visitor"
  );
}


// ============================================================
// NAVBAR
// ============================================================

export default function Navbar() {
  const location = useLocation();
  const { theme } = useTheme();
  const darkTheme = theme === "dark";

  const navigate = useNavigate();

  const [menuOpen, setMenuOpen] =
    useState(false);

  const [profileMenuOpen, setProfileMenuOpen] = useState(false);

  const profileMenuRef = useRef(null);

  const [user, setUser] =
    useState(getCurrentUser);


  // ==========================================================
  // SYNC AUTHENTICATION
  // ==========================================================

  useEffect(() => {
    const syncUser = () =>
      setUser(getCurrentUser());

    window.addEventListener(
      "dqms-auth-change",
      syncUser
    );

    window.addEventListener(
      "storage",
      syncUser
    );

    return () => {
      window.removeEventListener(
        "dqms-auth-change",
        syncUser
      );

      window.removeEventListener(
        "storage",
        syncUser
      );
    };
  }, []);

  useEffect(() => {
    const closeOnOutsideClick = (event) => {
      if (!profileMenuRef.current?.contains(event.target)) setProfileMenuOpen(false);
    };
    const closeOnEscape = (event) => {
      if (event.key === "Escape") setProfileMenuOpen(false);
    };
    document.addEventListener("pointerdown", closeOnOutsideClick);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOnOutsideClick);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, []);


  const role = normalizeRole(
    user?.role
  );


  // ==========================================================
  // DESKTOP / TABLET NAVIGATION
  // ==========================================================

  const roleModuleLinks = ["staff", "admin", "platform_admin"].includes(role);
  const themedDark = Boolean(user) && darkTheme;
  const visibleNavLinks =
    navLinks.filter((link) => {
      if (!user) {
        return (
          link.publicOnly ||
          link.to === "/"
        );
      }

      if (link.publicOnly) {
        return false;
      }

      if (roleModuleLinks && link.label === "Home") return false;
      return link.roles.includes(role);
    });


  // ==========================================================
  // MOBILE NAVIGATION
  // ==========================================================

  const bottomLinks = user
    ? roleNavigation[role] ||
    roleNavigation.visitor
    : publicNavigation;
  const sidebarLinks = user ? desktopRoleNavigation[role] : null;


  // ==========================================================
  // ACTIVE LINK
  // ==========================================================

  const isActive = (path) =>
    location.pathname === path;


  const linkStyle = (path) =>
    `rounded-lg px-3 py-2 text-sm font-medium transition-colors ${isActive(path)
      ? themedDark ? "bg-blue-500/15 text-blue-200" : "bg-blue-50 text-blue-700"
      : themedDark ? "text-slate-300 hover:bg-white/10 hover:text-white" : "text-slate-600 hover:bg-slate-100 hover:text-blue-700"
    }`;


  // ==========================================================
  // CLOSE MENU
  // ==========================================================

  const closeMenu = () => {
    setMenuOpen(false);
    setProfileMenuOpen(false);
  };


  // ==========================================================
  // LOGOUT
  // ==========================================================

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
      return;
    }

    setUser(null);

    setMenuOpen(false);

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

    navigate("/login", {
      replace: true,
    });

  };

  const profilePath = {
    visitor: "/profile",
    staff: "/staff/profile",
    admin: "/admin/profile",
    platform_admin: "/platform-admin/profile",
    organization: "/profile",
  }[role] || "/profile";

  const initials = String(user?.name || "Q")
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() || "")
    .join("") || "Q";


  // ==========================================================
  // MOBILE BOTTOM NAVIGATION ITEM
  // ==========================================================

  const renderBottomItem = (item) => {
    const active = item.to
      ? isActive(item.to)
      : false;
    const mobileLabel = item.mobileLabel || ({
      "Assign Admin": "Assign",
      "Assigned Admins": "Admins",
      "My Profile": "Profile",
      "Visitor": "Tokens",
      "Dashboard": "Queue",
    }[item.label] || item.label);


    // --------------------------------------------------------
    // LOGOUT BUTTON
    // --------------------------------------------------------

    if (item.action === "logout") {
      return (
        <button
          key={item.label}
          type="button"
          onClick={handleLogout}
          className={`mx-0.5 my-1 flex min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-xl transition-colors ${themedDark ? "text-slate-300 hover:bg-white/10 hover:text-white" : "text-slate-500 hover:bg-slate-50 hover:text-blue-600"}`}
          aria-label={item.label}
        >
          <NavIcon
            name={item.icon}
          />

          <span className="whitespace-nowrap text-[10px] font-medium leading-tight tracking-tight">
            {mobileLabel}
          </span>
        </button>
      );
    }


    // --------------------------------------------------------
    // NORMAL LINK
    // --------------------------------------------------------

    return (
      <Link
        key={item.to}
        to={item.to}
        onClick={closeMenu}
        aria-current={
          active
            ? "page"
            : undefined
        }
        aria-label={item.label}
        className={`mx-0.5 my-1 flex min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-xl transition-colors ${active
            ? themedDark ? "bg-blue-500/15 text-blue-200" : "bg-blue-50 text-blue-700"
            : themedDark ? "text-slate-300 hover:bg-white/10 hover:text-white" : "text-slate-500 hover:bg-slate-50 hover:text-blue-600"
          }`}
      >
        <NavIcon
          name={item.icon}
          active={active}
        />

        <span
          className={`whitespace-nowrap text-[10px] leading-tight tracking-tight ${active
              ? "font-semibold"
              : "font-medium"
            }`}
        >
          {mobileLabel}
        </span>
      </Link>
    );
  };


  // ==========================================================
  // RENDER
  // ==========================================================

  return (
    <>
      {/* ======================================================
          TOP NAVBAR
      ======================================================= */}

        <header className={`sticky top-0 z-50 w-full border-b shadow-[0_4px_24px_rgba(16,32,80,.12)] backdrop-blur-2xl ${themedDark ? "qe-app-header border-white/10 bg-[#0d1730] text-white" : "border-slate-200/80 bg-white/95 text-slate-900"}`}>

        <nav className={`relative flex items-center justify-between px-4 py-3 ${user ? "w-full" : "mx-auto max-w-7xl sm:px-6 lg:px-8"}`}>

          {/* ==================================================
              LOGO
          =================================================== */}

          <Link
            to="/"
            onClick={closeMenu}
            className="flex shrink-0 items-center gap-2"
          >
            <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-br from-blue-600 via-blue-600 to-indigo-700 text-lg font-black text-white shadow-md shadow-blue-900/20">
              Q
            </span>

            <span className={`text-xl font-extrabold tracking-tight ${themedDark ? "text-white" : "text-slate-950"}`}>
              QueueEase
            </span>
          </Link>


          {/* ==================================================
              DESKTOP NAVIGATION
              860px AND ABOVE
          =================================================== */}

          <div className="hidden items-center gap-2 min-[860px]:flex">

            {visibleNavLinks.map(
              (link) => (
                <Link
                  key={link.to}
                  to={link.to}
                  className={linkStyle(
                    link.to
                  )}
                >
                  {link.label}
                </Link>
              )
            )}


            <div className="ml-1 flex items-center gap-2">
              {!user && (
                <Link
                  to="/login"
                  className="rounded-lg bg-blue-600 px-5 py-2.5 text-center text-sm font-semibold text-white transition-colors hover:bg-blue-700"
                >
                  Login
                </Link>
              )}

            </div>
          </div>

          {/* ==================================================
              COMPACT TOP NAVIGATION
              500px - 859px
          =================================================== */}

          {!user && <button
            type="button"
            onClick={() =>
              setMenuOpen(
                (open) => !open
              )
            }
            aria-label={
              menuOpen
                ? "Close navigation menu"
                : "Open navigation menu"
            }
            aria-expanded={menuOpen}
            className={`hidden h-11 w-11 items-center justify-center rounded-xl border transition-colors min-[500px]:flex min-[860px]:hidden min-[1200px]:hidden ${themedDark ? "border-white/15 text-white hover:bg-white/10" : "border-slate-200 text-slate-700 hover:bg-slate-100"}`}
          >
            {menuOpen ? (
              <svg
                xmlns="http://www.w3.org/2000/svg"
                className="h-6 w-6"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M18 6 6 18M6 6l12 12" />
              </svg>
            ) : (
              <svg
                xmlns="http://www.w3.org/2000/svg"
                className="h-6 w-6"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M4 6h16M4 12h16M4 18h16" />
              </svg>
            )}
          </button>}

          {user && <div className="ml-auto flex items-center gap-2 min-[860px]:ml-2">
            <ThemeToggle compact className="h-10 min-h-10 w-10 rounded-full border-slate-200 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700" />
            <div className="relative" ref={profileMenuRef}>
            <button
              type="button"
              onClick={() => setProfileMenuOpen((open) => !open)}
              aria-label="Open profile settings"
              aria-controls="account-popover"
              aria-expanded={profileMenuOpen}
              className="flex h-10 w-10 items-center justify-center rounded-full border border-blue-200 bg-blue-50 text-sm font-bold text-blue-800 transition hover:border-blue-400 hover:bg-blue-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
            >
              {initials}
            </button>
            {profileMenuOpen && <div id="account-popover" aria-label="Account menu" className="absolute right-0 top-[calc(100%+0.75rem)] z-[70] w-[min(20rem,calc(100vw-2rem))] overflow-hidden rounded-2xl border border-slate-200 bg-white text-slate-900 shadow-xl">
              <div className="border-b border-slate-100 px-5 py-4">
                <p className="truncate text-base font-semibold uppercase tracking-wide">{user.name || "QueueEase user"}</p>
                <p className="mt-1 truncate text-sm text-slate-500">{user.email || ""}</p>
              </div>
              <Link to={profilePath} onClick={() => setProfileMenuOpen(false)} className="flex min-h-12 items-center gap-3 px-5 py-4 text-sm font-medium transition hover:bg-slate-50 focus:bg-slate-50 focus:outline-none">
                <NavIcon name="user" />
                Profile Settings
              </Link>
              <button type="button" onClick={handleLogout} className="flex min-h-12 w-full items-center gap-3 px-5 py-4 text-left text-sm font-medium text-rose-700 transition hover:bg-rose-50 focus:bg-rose-50 focus:outline-none">
                <NavIcon name="logout" />
                Log out
              </button>
            </div>}
            </div>
          </div>}

          {user && role === "visitor" && <NotificationBell />}

        </nav>


        {/* ====================================================
            DROPDOWN MENU
            500px - 859px
        ===================================================== */}

        {menuOpen && !user && (
          <div className={`hidden border-t px-4 py-3 shadow-lg min-[500px]:block min-[860px]:hidden ${themedDark ? "border-white/10 bg-[#0d1730]" : "border-slate-200 bg-white"}`}>

            <div className="mx-auto flex max-w-7xl flex-col gap-1">

              {visibleNavLinks.map(
                (link) => (
                  <Link
                    key={link.to}
                    to={link.to}
                    onClick={closeMenu}
                    className={linkStyle(
                      link.to
                    )}
                  >
                    {link.label}
                  </Link>
                )
              )}


              {!user && (
                <Link
                  to="/login"
                  onClick={closeMenu}
                  className="mt-2 rounded-lg bg-blue-600 px-4 py-2.5 text-center text-sm font-semibold text-white transition-colors hover:bg-blue-700"
                >
                  Login
                </Link>
              )}

            </div>
          </div>
        )}

        {user && (
          <div className={`border-t px-4 py-2 min-[860px]:hidden ${themedDark ? "border-white/10 bg-[#0d1730]" : "border-slate-200 bg-white"}`}>
            <nav className="mx-auto flex min-h-10 max-w-7xl items-center" aria-label="Workspace navigation">
              {visibleNavLinks.map((link) => (
                <Link key={link.to} to={link.to} onClick={closeMenu} className={linkStyle(link.to)}>
                  {link.label}
                </Link>
              ))}
            </nav>
          </div>
        )}

      </header>

      {sidebarLinks && (
        <aside className={`fixed inset-x-auto bottom-0 left-0 top-16 z-40 hidden w-64 flex-col overflow-y-auto border-r px-4 py-6 shadow-[14px_0_40px_rgba(15,23,42,.12)] min-[1200px]:flex ${darkTheme ? "border-white/10 bg-gradient-to-b from-[#0b1530] via-[#111e49] to-[#111936] text-white" : "border-slate-200 bg-white text-slate-900"}`} aria-label={`${role.replaceAll("_", " ")} workspace sidebar`}>
          <p className={`px-3 text-[10px] font-bold uppercase tracking-[.2em] ${darkTheme ? "text-blue-200/80" : "text-slate-500"}`}>Workspace</p>
          <nav className="mt-3 space-y-1.5" aria-label="Workspace navigation">
            {sidebarLinks.map((item) => {
              const active = location.pathname === item.to || (item.to.endsWith("/dashboard") && location.pathname === "/admin");
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  aria-current={active ? "page" : undefined}
                  className={`flex min-h-12 items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold transition-all duration-150 ${active ? darkTheme ? "bg-blue-50 text-blue-800 shadow-lg shadow-slate-950/10" : "bg-blue-600 text-white shadow-lg shadow-blue-600/20" : darkTheme ? "text-blue-100/85 hover:bg-white/10 hover:text-white" : "text-slate-600 hover:bg-slate-100 hover:text-blue-700"}`}
                >
                  <NavIcon name={item.icon} active={active} />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </nav>
          <div className={`mt-auto rounded-2xl border p-4 backdrop-blur ${darkTheme ? "border-white/10 bg-white/5" : "border-slate-200 bg-slate-50"}`}>
            <p className={`text-sm font-semibold ${darkTheme ? "text-white" : "text-slate-900"}`}>Your queue, in control</p>
            <p className={`mt-1 text-xs leading-5 ${darkTheme ? "text-blue-100/75" : "text-slate-600"}`}>Manage operations from one secure workspace.</p>
          </div>
        </aside>
      )}


      {/* ======================================================
          FIXED MOBILE BOTTOM NAVIGATION
          BELOW 500px
      ======================================================= */}

      {(!user || role !== "visitor") && (
        <nav
          aria-label="Mobile navigation"
          className={`fixed inset-x-0 bottom-0 z-[60] flex min-h-[68px] items-stretch border-t px-1 pb-[env(safe-area-inset-bottom)] shadow-[0_-4px_16px_rgba(15,23,42,0.08)] min-[500px]:hidden ${themedDark ? "border-white/10 bg-[#111a2c]" : "border-slate-200 bg-white"}`}
        >
          {bottomLinks.map(
            renderBottomItem
          )}
        </nav>
      )}
    </>
  );
}
