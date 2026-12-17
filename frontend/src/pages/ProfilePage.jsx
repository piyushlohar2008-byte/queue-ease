
import { useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import Swal from "sweetalert2";
import { deleteCurrentAccount } from "../services/auth";

function ProfilePage({ user }) {
  const [isDeleting, setIsDeleting] = useState(false);
  const [message, setMessage] = useState("");
  const navigate = useNavigate();
  const location = useLocation();

  const getModuleHome = () => {
    const role = String(user?.role || "").toLowerCase();
    if (role === "staff") return "/staff";
    if (["admin", "organization_admin"].includes(role)) return "/admin/dashboard";
    if (role === "platform_admin") return "/platform-admin/home";
    if (role === "visitor") return "/my-tokens";
    return "/";
  };

  const handleGoBack = () => {
    if (location.key !== "default" && window.history.state?.idx > 0) {
      navigate(-1);
      return;
    }
    navigate(getModuleHome(), { replace: true });
  };

  const handleDeleteAccount = async () => {
    const confirmation = await Swal.fire({
      title: "Delete Account?",
      text: "If you delete your account, it will be permanently deleted.",
      icon: "warning",
      showCancelButton: true,
      confirmButtonText: "Delete Account",
      cancelButtonText: "Cancel",
      confirmButtonColor: "#dc2626",
      cancelButtonColor: "#64748b",
      reverseButtons: true,
      focusCancel: true,
      allowOutsideClick: () => !isDeleting,
    });

    if (!confirmation.isConfirmed) {
      return;
    }

    try {
      setIsDeleting(true);
      setMessage("");

      const result = await deleteCurrentAccount();

      if (!result.success) {
        setMessage(result.message);

        await Swal.fire({
          title: "Deletion Failed",
          text: result.message,
          icon: "error",
          confirmButtonText: "OK",
          confirmButtonColor: "#2563eb",
        });

        return;
      }

      await Swal.fire({
        title: "Account Deleted",
        text: "The account has been permanently deleted.",
        icon: "success",
        confirmButtonText: "OK",
        confirmButtonColor: "#2563eb",
      });

      window.dispatchEvent(new CustomEvent("dqms-auth-change", { detail: { user: null } }));
      navigate("/login", { replace: true });
    } catch (error) {
      console.error("Account deletion error:", error);
      setMessage("Unable to delete the account. Please try again.");
    } finally {
      setIsDeleting(false);
    }
  };

  const displayRole = user?.role
    ? user.role.charAt(0).toUpperCase() + user.role.slice(1)
    : "User";

  return (
    <div className="min-h-screen bg-canvas text-ink">

      <main id="main-content" className="mx-auto w-full max-w-3xl px-4 py-10 sm:px-6">
        <div className="relative isolate mb-8 overflow-hidden rounded-[1.6rem] bg-gradient-to-r from-[#122055] via-[#193995] to-[#2858f2] p-6 text-white shadow-xl shadow-blue-950/10 sm:p-8">
          <div aria-hidden="true" className="pointer-events-none absolute -right-10 -top-24 -z-10 size-64 rounded-full bg-violet-300/20 blur-3xl" />
          <button
            type="button"
            onClick={handleGoBack}
            className="mb-5 inline-flex min-h-11 items-center gap-2 rounded-xl border border-white/20 bg-white/10 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-white/20 focus:outline-none focus:ring-2 focus:ring-white"
          >
            <span aria-hidden="true">←</span>
            Go back
          </button>

          <p className="text-[10px] font-bold uppercase tracking-[.2em] text-blue-100">
            Account settings
          </p>

          <h1 className="mt-2 text-3xl font-black tracking-tight text-white sm:text-4xl">
            My Profile
          </h1>

          <p className="mt-2 text-blue-100">
            View and manage your QueueEase account.
          </p>
        </div>

        {message && (
          <div
            role="alert"
            className="mb-5 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800"
          >
            {message}
          </div>
        )}

        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="flex flex-col items-center gap-4 bg-blue-700 px-6 py-8 text-center text-white sm:flex-row sm:text-left">
            <div className="flex h-20 w-20 shrink-0 items-center justify-center rounded-full bg-white/15 text-3xl font-bold">
              {user?.name?.trim()?.charAt(0)?.toUpperCase() || "U"}
            </div>

            <div className="min-w-0">
              <h2 className="break-words text-2xl font-bold">
                {user?.name || "QueueEase User"}
              </h2>

              <p className="mt-1 break-all text-sm text-blue-100">
                {user?.email || "No email available"}
              </p>

              <span className="mt-3 inline-flex rounded-full border border-white/25 bg-white/10 px-3 py-1 text-xs font-semibold">
                {displayRole} Account
              </span>
            </div>
          </div>

          <div className="p-6 sm:p-8">
            <h3 className="mb-5 text-lg font-bold text-slate-900">
              Account details
            </h3>

            <div className="divide-y divide-slate-100">
              <div className="flex flex-col gap-1 py-4 sm:flex-row sm:items-center sm:justify-between">
                <span className="text-sm text-slate-500">
                  Full name
                </span>
                <span className="break-words text-sm font-semibold text-slate-800 sm:text-right">
                  {user?.name || "Not available"}
                </span>
              </div>

              <div className="flex flex-col gap-1 py-4 sm:flex-row sm:items-center sm:justify-between">
                <span className="text-sm text-slate-500">
                  Email address
                </span>
                <span className="break-all text-sm font-semibold text-slate-800 sm:text-right">
                  {user?.email || "Not available"}
                </span>
              </div>

              <div className="flex flex-col gap-1 py-4 sm:flex-row sm:items-center sm:justify-between">
                <span className="text-sm text-slate-500">
                  Account type
                </span>
                <span className="text-sm font-semibold text-slate-800 sm:text-right">
                  {displayRole}
                </span>
              </div>

              <div className="flex flex-col gap-1 py-4 sm:flex-row sm:items-center sm:justify-between">
                <span className="text-sm text-slate-500">
                  Account ID
                </span>
                <span className="break-all font-mono text-xs text-slate-600 sm:max-w-[60%] sm:text-right">
                  {user?.id || "Not available"}
                </span>
              </div>
            </div>
          </div>
        </section>

        <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
          <h3 className="text-lg font-bold text-slate-900">
            Account actions
          </h3>

          <p className="mt-2 text-sm leading-6 text-slate-500">
            Permanently delete this account and its access.
          </p>

          <div className="mt-6 flex flex-col gap-3 sm:flex-row">
            <button
              type="button"
              onClick={handleDeleteAccount}
              disabled={isDeleting}
              className="inline-flex items-center justify-center rounded-xl border border-red-200 px-5 py-3 text-sm font-semibold text-red-700 transition hover:bg-red-50 focus:outline-none focus:ring-2 focus:ring-red-300 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {isDeleting ? "Deleting..." : "Delete Account"}
            </button>
          </div>
        </section>

        <p className="mt-5 text-center text-xs leading-5 text-slate-400">
          Account information is stored in the database.
          Account deletion is permanent.
        </p>
      </main>
    </div>
  );
}

export default ProfilePage;
