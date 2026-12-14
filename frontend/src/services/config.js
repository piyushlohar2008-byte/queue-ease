const configuredApiBaseUrl = import.meta.env.MODE === "vercel"
  ? "/api"
  : import.meta.env.VITE_API_BASE_URL || "http://localhost:5000/api";

export const API_BASE_URL = configuredApiBaseUrl.replace(/\/+$/, "");
