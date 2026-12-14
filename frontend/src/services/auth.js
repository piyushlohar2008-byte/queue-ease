
import { API_BASE_URL } from "./config";

let currentUser = null;

function normalizeUser(user) {
  if (!user) return null;

  return {
    ...user,
    role: String(user.role || "").toLowerCase(),
  };
}

async function authRequest(endpoint, payload) {
  try {
    const response = await fetch(`${API_BASE_URL}/auth/${endpoint}`, {
      method: "POST",
      credentials: "include",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
    });

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      return {
        success: false,
        message: data.message || "Authentication failed.",
        code: data.code || "AUTH_ERROR",
      };
    }

    const user = normalizeUser(data.user);
    currentUser = user;

    return {
      success: true,
      message: data.message,
      user,
    };
  } catch (error) {
    console.error("Authentication request failed:", error);

    return {
      success: false,
      message: "Unable to connect to the server. Please try again.",
      code: "NETWORK_ERROR",
    };
  }
}

export function getCurrentUser() {
  return currentUser;
}

export function setCurrentUser(user) {
  currentUser = normalizeUser(user);
  return currentUser;
}

export async function initializeAuth() {
  try {
    const response = await fetch(`${API_BASE_URL}/auth/me`, {
      method: "GET",
      credentials: "include",
    });

    const data = await response.json().catch(() => ({}));

    if (!response.ok || !data.user) {
      currentUser = null;
      return null;
    }

    currentUser = normalizeUser(data.user);
    return currentUser;
  } catch (error) {
    console.error("Unable to initialize authentication:", error);
    currentUser = null;
    return null;
  }
}

export function getAccessToken() {
  // Authentication uses an HttpOnly cookie, not a JS-readable token.
  return null;
}

export async function registerUser({
  name,
  email,
  password,
  role = "visitor",
  challengeId,
  captchaAnswer,
}) {
  if (!name?.trim() || !email?.trim() || !password) {
    return {
      success: false,
      code: "MISSING_FIELDS",
      message: "Please fill in all required fields.",
    };
  }

  if (password.length < 8) {
    return {
      success: false,
      code: "INVALID_PASSWORD",
      message: "Password must contain at least 8 characters.",
    };
  }

  if (String(role).toLowerCase() !== "visitor") {
    return {
      success: false,
      code: "INVALID_ROLE",
      message: "Only visitor registration is currently available.",
    };
  }

  if (!challengeId || !captchaAnswer?.trim()) {
    return { success: false, code: "CAPTCHA_INVALID", message: "Complete the security check to register." };
  }

  return authRequest("register", {
    name: name.trim(),
    email: email.trim().toLowerCase(),
    password,
    challengeId,
    captchaAnswer,
  });
}

export async function loginUser({ email, password, role, rememberMe = false }) {
  if (!email?.trim() || !password) {
    return {
      success: false,
      code: "MISSING_CREDENTIALS",
      message: "Please enter your email and password.",
    };
  }

  return authRequest("login", {
    email: email.trim().toLowerCase(),
    password,
    role,
    rememberMe,
  });
}

export async function getCaptchaChallenge() {
  try {
    const response = await fetch(`${API_BASE_URL}/auth/captcha-challenge`, {
      method: "POST",
      credentials: "include",
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.message || "Unable to create CAPTCHA.");
    return data;
  } catch (error) {
    return { success: false, message: error.message || "Unable to connect to the server." };
  }
}

export async function logoutUser() {
  try {
    const response = await fetch(`${API_BASE_URL}/auth/logout`, {
      method: "POST",
      credentials: "include",
    });

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      return {
        success: false,
        message: data.message || "Unable to log out on the server.",
      };
    }

    currentUser = null;

    return {
      success: true,
      message: data.message || "Logout successful.",
    };
  } catch (error) {
    console.error("Logout request failed:", error);

    return {
      success: false,
      message: "Unable to connect to the server. Please try again.",
    };
  }
}

export async function deleteCurrentAccount() {
  try {
    const response = await fetch(`${API_BASE_URL}/auth/me`, {
      method: "DELETE",
      credentials: "include",
    });

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      return {
        success: false,
        message: data.message || "Unable to delete the account.",
      };
    }

    currentUser = null;

    return {
      success: true,
      message: data.message || "Account permanently deleted.",
    };
  } catch (error) {
    console.error("Account deletion request failed:", error);

    return {
      success: false,
      message: "Unable to connect to the server.",
    };
  }
}

export async function requestPasswordReset(email) {
  try {
    const response = await fetch(
      `${API_BASE_URL}/auth/forgot-password`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ email: email.trim().toLowerCase() }),
      }
    );

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      return {
        success: false,
        message: data.message || "Unable to process your request.",
      };
    }

    return {
      success: true,
      message: data.message,
    };
  } catch (error) {
    console.error("Password reset request failed:", error);

    return {
      success: false,
      message: "Unable to connect to the server. Please try again.",
    };
  }
}

export async function resetPassword(token, password) {
  try {
    const response = await fetch(`${API_BASE_URL}/auth/reset-password`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ token, password }),
    });

    const data = await response.json().catch(() => ({}));

    return {
      success: response.ok && data.success !== false,
      message: data.message || (
        response.ok
          ? "Password reset successfully."
          : "Invalid or expired reset link."
      ),
    };
  } catch (error) {
    console.error("Reset password request failed:", error);
    return {
      success: false,
      message: "Unable to connect to the server. Please try again.",
    };
  }
}

