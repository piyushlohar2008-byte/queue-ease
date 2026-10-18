import {
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";

import {
  getNotifications,
  markNotificationAsRead,
  markAllNotificationsAsRead,
} from "../services/api";
import NotificationContext from "./notification-context";
import { API_BASE_URL } from "../services/config";

const REALTIME_URL = `${API_BASE_URL}/realtime/queue`;

const MAX_NOTIFICATIONS = 50;

export function NotificationProvider({
  user,
  children,
}) {
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);

  const [isLoading, setIsLoading] = useState(false);

  const eventSourceRef = useRef(null);
  const reconnectTimerRef = useRef(null);
  const reconnectAttemptRef = useRef(0);
  const connectRealtimeRef = useRef(null);

  const audioContextRef = useRef(null);

  // ------------------------------------------------------------
  // LOAD NOTIFICATIONS FROM DATABASE
  // ------------------------------------------------------------

  const loadNotifications = useCallback(
    async () => {
      if (!user) {
        setNotifications([]);
        setUnreadCount(0);
        return;
      }

      try {
        setIsLoading(true);

        const data = await getNotifications();

        const loadedNotifications =
          Array.isArray(data?.notifications)
            ? data.notifications
            : [];

        setNotifications(
          loadedNotifications.slice(
            0,
            MAX_NOTIFICATIONS
          )
        );

        setUnreadCount(
          Number.isFinite(data?.unreadCount)
            ? data.unreadCount
            : 0
        );
      } catch (error) {
        console.error(
          "Load notifications error:",
          error
        );
      } finally {
        setIsLoading(false);
      }
    },
    [user]
  );

  // ------------------------------------------------------------
  // NOTIFICATION SOUND
  // ------------------------------------------------------------

  const playNotificationSound = useCallback(() => {
    try {
      const AudioContext =
        window.AudioContext ||
        window.webkitAudioContext;

      if (!AudioContext) {
        return;
      }

      if (!audioContextRef.current) {
        audioContextRef.current =
          new AudioContext();
      }

      const audioContext =
        audioContextRef.current;

      const playTone = () => {
        const oscillator =
          audioContext.createOscillator();

        const gainNode =
          audioContext.createGain();

        oscillator.type = "sine";

        oscillator.frequency.setValueAtTime(
          880,
          audioContext.currentTime
        );

        oscillator.frequency.setValueAtTime(
          660,
          audioContext.currentTime + 0.12
        );

        gainNode.gain.setValueAtTime(
          0.0001,
          audioContext.currentTime
        );

        gainNode.gain.exponentialRampToValueAtTime(
          0.18,
          audioContext.currentTime + 0.02
        );

        gainNode.gain.exponentialRampToValueAtTime(
          0.0001,
          audioContext.currentTime + 0.35
        );

        oscillator.connect(gainNode);
        gainNode.connect(audioContext.destination);

        oscillator.start();

        oscillator.stop(
          audioContext.currentTime + 0.35
        );
      };

      if (audioContext.state === "suspended") {
        audioContext
          .resume()
          .then(playTone)
          .catch(() => {});
      } else {
        playTone();
      }
    } catch (error) {
      console.error(
        "Notification sound error:",
        error
      );
    }
  }, []);

  // ------------------------------------------------------------
  // BROWSER NOTIFICATION
  // ------------------------------------------------------------

  const showBrowserNotification = useCallback(
    (notification) => {
      try {
        if (
          typeof window === "undefined" ||
          !("Notification" in window)
        ) {
          return;
        }

        if (
          Notification.permission !==
          "granted"
        ) {
          return;
        }

        if (
          document.visibilityState ===
          "visible"
        ) {
          return;
        }

        const browserNotification =
          new Notification(
            notification.title ||
              "QueueEase",
            {
              body:
                notification.message ||
                "You have a new notification.",
              tag:
                notification.id ||
                "queueease-notification",
            }
          );

        browserNotification.onclick =
          () => {
            window.focus();
            browserNotification.close();
          };
      } catch (error) {
        console.error(
          "Browser notification error:",
          error
        );
      }
    },
    []
  );

  // ------------------------------------------------------------
  // REQUEST BROWSER NOTIFICATION PERMISSION
  // ------------------------------------------------------------

  const requestBrowserNotificationPermission =
    useCallback(async () => {
      try {
        if (
          typeof window === "undefined" ||
          !("Notification" in window)
        ) {
          return "unsupported";
        }

        if (
          Notification.permission ===
          "granted"
        ) {
          return "granted";
        }

        if (
          Notification.permission ===
          "denied"
        ) {
          return "denied";
        }

        const permission =
          await Notification.requestPermission();

        return permission;
      } catch (error) {
        console.error(
          "Notification permission error:",
          error
        );

        return "default";
      }
    }, []);

  // ------------------------------------------------------------
  // ADD REALTIME NOTIFICATION
  // ------------------------------------------------------------

  const addNotification = useCallback(
    (notification) => {
      if (!notification) {
        return;
      }

      setNotifications((previous) => {
        const alreadyExists =
          previous.some(
            (item) =>
              item.id === notification.id
          );

        if (alreadyExists) {
          return previous;
        }

        return [
          notification,
          ...previous,
        ].slice(0, MAX_NOTIFICATIONS);
      });

      setUnreadCount(
        (previous) => previous + 1
      );

      playNotificationSound();

      showBrowserNotification(
        notification
      );
    },
    [
      playNotificationSound,
      showBrowserNotification,
    ]
  );

  // ------------------------------------------------------------
  // SSE CONNECTION
  // ------------------------------------------------------------

  const connectRealtime = useCallback(() => {
    if (!user) {
      return;
    }

    if (
      typeof window === "undefined" ||
      typeof EventSource === "undefined"
    ) {
      console.error(
        "EventSource is not supported by this browser."
      );
      return;
    }

    if (eventSourceRef.current) {
      eventSourceRef.current.close();
      eventSourceRef.current = null;
    }

    try {
      const eventSource =
        new EventSource(
          REALTIME_URL,
          {
            withCredentials: true,
          }
        );

      eventSourceRef.current =
        eventSource;

      eventSource.onopen = () => {
        reconnectAttemptRef.current = 0;

        console.log(
          "QueueEase realtime connection established."
        );
      };

      eventSource.addEventListener(
        "CONNECTED",
        () => {
          console.log(
            "QueueEase realtime stream connected."
          );
        }
      );

      // --------------------------------------------------------
      // NOTIFICATION EVENT
      // --------------------------------------------------------

      eventSource.addEventListener(
        "NOTIFICATION",
        (event) => {
          try {
            const data = JSON.parse(
              event.data
            );

            const notification =
              data?.notification;

            if (!notification) {
              return;
            }

            addNotification(
              notification
            );
          } catch (error) {
            console.error(
              "Invalid notification SSE data:",
              error
            );
          }
        }
      );

      // --------------------------------------------------------
      // QUEUE UPDATED EVENT
      // --------------------------------------------------------

      eventSource.addEventListener(
        "QUEUE_UPDATED",
        () => {
          // QueueDashboard already handles
          // its own database refresh.
          //
          // We intentionally do not modify
          // QueueDashboard here.
        }
      );

      eventSource.onerror = () => {
        console.warn(
          "QueueEase realtime connection lost."
        );

        eventSource.close();

        if (
          eventSourceRef.current ===
          eventSource
        ) {
          eventSourceRef.current = null;
        }

        const attempt =
          reconnectAttemptRef.current;

        const delay = Math.min(
          3000 * Math.pow(2, attempt),
          30000
        );

        reconnectAttemptRef.current =
          attempt + 1;

        if (
          reconnectTimerRef.current
        ) {
          clearTimeout(
            reconnectTimerRef.current
          );
        }

        reconnectTimerRef.current =
          setTimeout(() => {
            connectRealtimeRef.current?.();
          }, delay);
      };
    } catch (error) {
      console.error(
        "Realtime connection error:",
        error
      );
    }
  }, [
    user,
    addNotification,
  ]);

  useEffect(() => {
    connectRealtimeRef.current = connectRealtime;
  }, [connectRealtime]);

  // ------------------------------------------------------------
  // MARK ONE NOTIFICATION AS READ
  // ------------------------------------------------------------

  const markAsRead = useCallback(
    async (notificationId) => {
      if (!notificationId) {
        return;
      }

      try {
        await markNotificationAsRead(
          notificationId
        );

        setNotifications((previous) =>
          previous.map((notification) =>
            notification.id ===
            notificationId
              ? {
                  ...notification,
                  readAt:
                    notification.readAt ||
                    new Date().toISOString(),
                }
              : notification
          )
        );

        setUnreadCount((previous) =>
          Math.max(
            0,
            previous - 1
          )
        );
      } catch (error) {
        console.error(
          "Mark notification as read error:",
          error
        );
      }
    },
    []
  );

  // ------------------------------------------------------------
  // MARK ALL NOTIFICATIONS AS READ
  // ------------------------------------------------------------

  const markAllAsRead = useCallback(
    async () => {
      try {
        await markAllNotificationsAsRead();

        const now =
          new Date().toISOString();

        setNotifications((previous) =>
          previous.map(
            (notification) => ({
              ...notification,
              readAt:
                notification.readAt ||
                now,
            })
          )
        );

        setUnreadCount(0);
      } catch (error) {
        console.error(
          "Mark all notifications as read error:",
          error
        );
      }
    },
    []
  );

  // ------------------------------------------------------------
  // INITIAL LOAD + SSE
  // ------------------------------------------------------------

  useEffect(() => {
    if (!user) {
      const resetTimer = setTimeout(() => {
        setNotifications([]);
        setUnreadCount(0);
      }, 0);

      if (eventSourceRef.current) {
        eventSourceRef.current.close();
        eventSourceRef.current = null;
      }

      return () => clearTimeout(resetTimer);
    }

    let active = true;
    queueMicrotask(() => {
      if (active) void loadNotifications();
    });

    connectRealtime();

    return () => {
      active = false;
      if (
        reconnectTimerRef.current
      ) {
        clearTimeout(
          reconnectTimerRef.current
        );

        reconnectTimerRef.current = null;
      }

      if (eventSourceRef.current) {
        eventSourceRef.current.close();
        eventSourceRef.current = null;
      }

      reconnectAttemptRef.current = 0;
    };
  }, [
    user,
    loadNotifications,
    connectRealtime,
  ]);

  // ------------------------------------------------------------
  // CLEANUP AUDIO CONTEXT
  // ------------------------------------------------------------

  useEffect(() => {
    return () => {
      if (
        audioContextRef.current &&
        typeof audioContextRef.current.close ===
          "function"
      ) {
        audioContextRef.current
          .close()
          .catch(() => {});
      }
    };
  }, []);

  // ------------------------------------------------------------
  // CONTEXT VALUE
  // ------------------------------------------------------------

  const value = {
    notifications,
    unreadCount,
    isLoading,

    loadNotifications,

    markAsRead,
    markAllAsRead,

    requestBrowserNotificationPermission,

    playNotificationSound,
  };

  return (
    <NotificationContext.Provider
      value={value}
    >
      {children}
    </NotificationContext.Provider>
  );
}
