import axios, { AxiosError } from "axios";
import { useWidgetSessionStore } from "@/store/useWidgetSessionStore";

const apiBaseUrl =
  process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:8080/api/v1";

export const WIDGET_SESSION_HEADER = "X-Velora-Session";

export const axiosInstance = axios.create({
  baseURL: apiBaseUrl,
  headers: {
    "Content-Type": "application/json",
  },
  withCredentials: true,
});

// Attach the signed widget session token to every request.
axiosInstance.interceptors.request.use((config) => {
  const { sessionToken } = useWidgetSessionStore.getState();
  if (sessionToken) {
    config.headers.set(WIDGET_SESSION_HEADER, sessionToken);
  }
  return config;
});

/** Error that keeps the HTTP status so screens can react to 401/404/429. */
export class ApiError extends Error {
  response?: { status?: number };

  constructor(message: string, status?: number) {
    super(message);
    this.name = "ApiError";
    this.response = { status };
  }
}

axiosInstance.interceptors.response.use(
  (response) => {
    if (response.data && response.data.error) {
      return Promise.reject(
        new ApiError(
          response.data.error.message || "An API error occurred.",
          response.status,
        )
      );
    }
    return response;
  },
  (error: AxiosError) => {
    const errorMessage =
      (error.response?.data as { message?: string })?.message ||
      error.message ||
      "An unknown network error occurred.";
    return Promise.reject(new ApiError(errorMessage, error.response?.status));
  }
);
