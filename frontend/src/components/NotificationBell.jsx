import { useEffect, useRef, useState } from "react";
import { useNotifications } from "../context/useNotifications";
import { formatStoredDate } from "../utils/dateTime";

export default function NotificationBell() {
  const {
    notifications,
    unreadCount,
    isLoading,
    markAsRead,
    markAllAsRead,
    requestBrowserNotificationPermission,
  } = useNotifications();

  const [isOpen, setIsOpen] = useState(false);
  const [currentTime, setCurrentTime] = useState(null);

  const containerRef = useRef(null);

  // ------------------------------------------------------------
  // CLOSE DROPDOWN WHEN CLICKING OUTSIDE
  // ------------------------------------------------------------

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target)
      ) {
        setIsOpen(false);
      }
    };

    document.addEventListener(
      "mousedown",
      handleClickOutside
    );

    return () => {
      document.removeEventListener(
        "mousedown",
        handleClickOutside
      );
    };
  }, []);

  useEffect(() => {
    const updateCurrentTime = () => setCurrentTime(Date.now());
    updateCurrentTime();
    const intervalId = window.setInterval(updateCurrentTime, 60_000);

    return () => window.clearInterval(intervalId);
  }, []);

  // ------------------------------------------------------------
  // REQUEST BROWSER NOTIFICATION PERMISSION
  // ------------------------------------------------------------

  const handleOpen = async () => {
    setIsOpen((previous) => !previous);

    if (
      typeof window !== "undefined" &&
      "Notification" in window &&
      Notification.permission === "default"
    ) {
      await requestBrowserNotificationPermission();
    }
  };

  // ------------------------------------------------------------
  // FORMAT NOTIFICATION TIME
  // ------------------------------------------------------------

  const formatTime = (dateValue, now) => {
    if (!dateValue || now === null) {
      return "";
    }

    const date = new Date(dateValue);

    if (Number.isNaN(date.getTime())) {
      return "";
    }

    const difference = now - date.getTime();

    const seconds = Math.floor(
      difference / 1000
    );

    if (seconds < 60) {
      return "Just now";
    }

    const minutes = Math.floor(
      seconds / 60
    );

    if (minutes < 60) {
      return `${minutes}m ago`;
    }

    const hours = Math.floor(
      minutes / 60
    );

    if (hours < 24) {
      return `${hours}h ago`;
    }

    const days = Math.floor(
      hours / 24
    );

    if (days < 7) {
      return `${days}d ago`;
    }

    return formatStoredDate(date);
  };

  // ------------------------------------------------------------
  // HANDLE NOTIFICATION CLICK
  // ------------------------------------------------------------

  const handleNotificationClick = async (
    notification
  ) => {
    if (
      notification.readAt ||
      !notification.id
    ) {
      return;
    }

    await markAsRead(
      notification.id
    );
  };

  // ------------------------------------------------------------
  // RENDER
  // ------------------------------------------------------------

  return (
    <div
      ref={containerRef}
      className="absolute right-4 top-full z-[100] mt-2 sm:right-6 lg:right-8"
    >
      {/* ======================================================
          BELL BUTTON
          ====================================================== */}

      <button
        type="button"
        onClick={handleOpen}
        aria-label="Notifications"
        aria-expanded={isOpen}
        className="
          relative
          flex
          h-10
          w-10
          items-center
          justify-center
          rounded-full
          border
          border-slate-200
          bg-white
          text-slate-700
          shadow-md
          transition
          hover:bg-slate-50
          hover:text-blue-600
          focus:outline-none
          focus:ring-2
          focus:ring-blue-500
          focus:ring-offset-2
        "
      >
        {/* Bell SVG */}

        <svg
          xmlns="http://www.w3.org/2000/svg"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          className="h-5 w-5"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M14.857 17.082a23.848 23.848 0 0 1-5.714 0A2.985 2.985 0 0 1 6.375 14.1V11a5.625 5.625 0 0 1 11.25 0v3.1a2.985 2.985 0 0 1-2.768 2.982Z"
          />

          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M9.75 19.5a2.25 2.25 0 0 0 4.5 0"
          />
        </svg>

        {/* ==================================================
            UNREAD BADGE
            ================================================== */}

        {unreadCount > 0 && (
          <span
            className="
              absolute
              -right-1
              -top-1
              flex
              min-h-5
              min-w-5
              items-center
              justify-center
              rounded-full
              bg-red-500
              px-1
              text-[10px]
              font-bold
              leading-none
              text-white
              ring-2
              ring-white
            "
          >
            {unreadCount > 99
              ? "99+"
              : unreadCount}
          </span>
        )}
      </button>

      {/* ======================================================
          NOTIFICATION DROPDOWN
          ====================================================== */}

      {isOpen && (
        <div
          className="
            absolute
            right-0
            mt-3
            w-[calc(100vw-2rem)]
            max-w-sm
            overflow-hidden
            rounded-2xl
            border
            border-slate-200
            bg-white
            shadow-2xl
          "
        >
          {/* ==================================================
              HEADER
              ================================================== */}

          <div
            className="
              flex
              items-center
              justify-between
              border-b
              border-slate-200
              px-4
              py-3
            "
          >
            <div>
              <h3
                className="
                  text-sm
                  font-bold
                  text-slate-900
                "
              >
                Notifications
              </h3>

              <p
                className="
                  mt-0.5
                  text-xs
                  text-slate-500
                "
              >
                {unreadCount > 0
                  ? `${unreadCount} unread`
                  : "You're all caught up"}
              </p>
            </div>

            {unreadCount > 0 && (
              <button
                type="button"
                onClick={markAllAsRead}
                className="
                  text-xs
                  font-semibold
                  text-blue-600
                  hover:text-blue-700
                "
              >
                Mark all read
              </button>
            )}
          </div>

          {/* ==================================================
              NOTIFICATION LIST
              ================================================== */}

          <div
            className="
              max-h-[min(28rem,65vh)]
              overflow-y-auto
            "
          >
            {isLoading ? (
              <div
                className="
                  px-5
                  py-10
                  text-center
                  text-sm
                  text-slate-500
                "
              >
                Loading notifications...
              </div>
            ) : notifications.length === 0 ? (
              <div
                className="
                  px-5
                  py-10
                  text-center
                "
              >
                <div
                  className="
                    mx-auto
                    mb-3
                    flex
                    h-11
                    w-11
                    items-center
                    justify-center
                    rounded-full
                    bg-slate-100
                    text-slate-400
                  "
                >
                  <svg
                    xmlns="http://www.w3.org/2000/svg"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.8"
                    className="h-5 w-5"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M14.857 17.082a23.848 23.848 0 0 1-5.714 0A2.985 2.985 0 0 1 6.375 14.1V11a5.625 5.625 0 0 1 11.25 0v3.1a2.985 2.985 0 0 1-2.768 2.982Z"
                    />

                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M9.75 19.5a2.25 2.25 0 0 0 4.5 0"
                    />
                  </svg>
                </div>

                <p
                  className="
                    text-sm
                    font-medium
                    text-slate-700
                  "
                >
                  No notifications
                </p>

                <p
                  className="
                    mt-1
                    text-xs
                    text-slate-500
                  "
                >
                  QueueEase notifications will
                  appear here.
                </p>
              </div>
            ) : (
              notifications.map(
                (notification) => {
                  const isUnread =
                    !notification.readAt;

                  return (
                    <button
                      key={
                        notification.id
                      }
                      type="button"
                      onClick={() =>
                        handleNotificationClick(
                          notification
                        )
                      }
                      className={`
                        flex
                        w-full
                        gap-3
                        border-b
                        border-slate-100
                        px-4
                        py-3
                        text-left
                        transition
                        last:border-b-0
                        hover:bg-slate-50
                        ${
                          isUnread
                            ? "bg-blue-50/50"
                            : "bg-white"
                        }
                      `}
                    >
                      {/* Notification indicator */}

                      <div className="pt-1">
                        <span
                          className={`
                            block
                            h-2.5
                            w-2.5
                            rounded-full
                            ${
                              isUnread
                                ? "bg-blue-600"
                                : "bg-slate-200"
                            }
                          `}
                        />
                      </div>

                      {/* Notification content */}

                      <div className="min-w-0 flex-1">
                        <div
                          className="
                            flex
                            items-start
                            justify-between
                            gap-2
                          "
                        >
                          <p
                            className={`
                              text-sm
                              ${
                                isUnread
                                  ? "font-bold text-slate-900"
                                  : "font-semibold text-slate-700"
                              }
                            `}
                          >
                            {
                              notification.title
                            }
                          </p>

                          <span
                            className="
                              shrink-0
                              text-[10px]
                              text-slate-400
                            "
                          >
                            {formatTime(
                              notification.createdAt,
                              currentTime
                            )}
                          </span>
                        </div>

                        <p
                          className="
                            mt-1
                            text-xs
                            leading-5
                            text-slate-600
                          "
                        >
                          {
                            notification.message
                          }
                        </p>

                        {notification.token
                          ?.tokenNumber && (
                          <span
                            className="
                              mt-2
                              inline-flex
                              rounded-full
                              bg-slate-100
                              px-2
                              py-1
                              text-[10px]
                              font-semibold
                              text-slate-600
                            "
                          >
                            Token{" "}
                            {
                              notification
                                .token
                                .tokenNumber
                            }
                          </span>
                        )}
                      </div>
                    </button>
                  );
                }
              )
            )}
          </div>
        </div>
      )}
    </div>
  );
}
