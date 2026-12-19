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
  registerPushDevice,
} from "../services/api";
import NotificationContext from "./notification-context";
import { API_BASE_URL } from "../services/config";
import { Capacitor } from "@capacitor/core";
import { PushNotifications } from "@capacitor/push-notifications";
import { Browser } from "@capacitor/browser";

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
  const queueUpdateListenersRef = useRef(new Set());
  const notificationIdsRef = useRef(new Set());
  const notificationRequestRef = useRef(0);
  const reconnectTimerRef = useRef(null);
  const reconnectAttemptRef = useRef(0);
  const connectRealtimeRef = useRef(null);

  const audioContextRef = useRef(null);
  const notificationRole = String(user?.role || "").toUpperCase();
  const canUseNotifications = ["VISITOR", "STAFF", "ORGANIZATION_ADMIN", "PLATFORM_ADMIN"].includes(notificationRole);

  // ------------------------------------------------------------
  // LOAD NOTIFICATIONS FROM DATABASE
  // ------------------------------------------------------------

  const loadNotifications = useCallback(
    async () => {
      const requestId = ++notificationRequestRef.current;
      if (!user || !canUseNotifications) {
        setNotifications([]);
        setUnreadCount(0);
        notificationIdsRef.current.clear();
        setIsLoading(false);
        return;
      }

      try {
        setIsLoading(true);

        const data = await getNotifications();
        if (requestId !== notificationRequestRef.current) return;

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
        notificationIdsRef.current = new Set(
          loadedNotifications.slice(0, MAX_NOTIFICATIONS).map((item) => item.id).filter(Boolean)
        );

        setUnreadCount(
          Number.isFinite(data?.unreadCount)
            ? data.unreadCount
            : 0
        );
      } catch (error) {
        if (requestId !== notificationRequestRef.current) return;
        console.error(
          "Load notifications error:",
          error
        );
      } finally {
        if (requestId === notificationRequestRef.current) setIsLoading(false);
      }
    },
    [canUseNotifications, user]
  );

  useEffect(() => {
    if (!user?.id || !canUseNotifications || Capacitor.getPlatform() !== "android") return undefined;
    let active = true;
    const handles = [];

    const addPushListener = async (eventName, callback) => {
      const handle = await PushNotifications.addListener(eventName, callback);
      if (active) handles.push(handle);
      else await handle.remove();
    };

    const initializePush = async () => {
      try {
        await addPushListener("registration", ({ value }) => {
          if (active && value) {
            void registerPushDevice(value).catch((error) => {
              console.error("Push device registration failed:", error);
            });
          }
        });
        await addPushListener("registrationError", (error) => {
          console.error("Push notification registration error:", error);
        });
        await addPushListener("pushNotificationReceived", () => {
          if (active) void loadNotifications();
        });
        await addPushListener("pushNotificationActionPerformed", ({ notification }) => {
          const releaseUrl = notification?.data?.releaseUrl;
          if (typeof releaseUrl === "string" && /^https:\/\/github\.com\/piyushlohar2008-byte\/queue-ease\/releases\//i.test(releaseUrl)) {
            void Browser.open({ url: releaseUrl }).catch((error) => {
              console.error("Unable to open the QueueEase release page:", error);
            });
          }
        });

        let permission = await PushNotifications.checkPermissions();
        if (["prompt", "prompt-with-rationale"].includes(permission.receive)) {
          permission = await PushNotifications.requestPermissions();
        }
        if (!active || permission.receive !== "granted") return;

        if (Capacitor.getPlatform() === "android") {
          await PushNotifications.createChannel({
            id: "queueease-notifications",
            name: "QueueEase notifications",
            description: "Queue events and app update alerts",
            importance: 4,
            visibility: 1,
            sound: "default",
            vibration: true,
          });
        }
        await PushNotifications.register();
      } catch (error) {
        console.error("Push notification setup failed:", error);
      }
    };

    void initializePush();
    return () => {
      active = false;
      handles.forEach((handle) => void handle.remove());
    };
  }, [user?.id, canUseNotifications, loadNotifications]);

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

      if (notification.id && notificationIdsRef.current.has(notification.id)) {
        return;
      }
      if (notification.id) {
        notificationIdsRef.current.add(notification.id);
        while (notificationIdsRef.current.size > MAX_NOTIFICATIONS) {
          notificationIdsRef.current.delete(notificationIdsRef.current.values().next().value);
        }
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

  const subscribeQueueUpdates = useCallback((listener) => {
    if (typeof listener !== "function") return () => {};
    queueUpdateListenersRef.current.add(listener);
    return () => queueUpdateListenersRef.current.delete(listener);
  }, []);

  const notifyQueueUpdateListeners = useCallback((event) => {
    for (const listener of queueUpdateListenersRef.current) {
      try {
        listener(event);
      } catch (error) {
        console.error("Queue update listener error:", error);
      }
    }
  }, []);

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
        notifyQueueUpdateListeners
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
    notifyQueueUpdateListeners,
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
        notificationIdsRef.current.clear();
      }, 0);

      if (eventSourceRef.current) {
        eventSourceRef.current.close();
        eventSourceRef.current = null;
      }

      return () => clearTimeout(resetTimer);
    }

    let active = true;
    if (canUseNotifications) {
      queueMicrotask(() => {
        if (active) void loadNotifications();
      });
    } else {
      queueMicrotask(() => {
        if (!active) return;
        setNotifications([]);
        setUnreadCount(0);
        notificationIdsRef.current.clear();
      });
    }

    connectRealtime();

    return () => {
      active = false;
      notificationRequestRef.current += 1;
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
    canUseNotifications,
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
    subscribeQueueUpdates,
  };

  return (
    <NotificationContext.Provider
      value={value}
    >
      {children}
    </NotificationContext.Provider>
  );
}
