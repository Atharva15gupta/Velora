import axios, { AxiosError } from "axios";

const apiBaseUrl =
  process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:8080/api/v1";

export const axiosInstance = axios.create({
  baseURL: apiBaseUrl,
  headers: {
    "Content-Type": "application/json",
  },
  withCredentials: true,
});

// Clerk exposes itself on window after initialization.
const getClerk = () =>
  (window as unknown as {
    Clerk?: { session?: { getToken: () => Promise<string | null> } | null };
  }).Clerk;

// Attach Clerk session token to every request
axiosInstance.interceptors.request.use(async (config) => {
  if (typeof window !== "undefined") {
    try {
      let retries = 0;
      while (!getClerk() && retries < 10) {
        await new Promise((resolve) => setTimeout(resolve, 100));
        retries++;
      }
      
      const token = await getClerk()?.session?.getToken();
      if (token) {
        config.headers.Authorization = `Bearer ${token}`;
      }
    } catch {
      // Token fetch failed, proceed without auth header
    }
  }
  return config;
});

axiosInstance.interceptors.response.use(
  (response) => {
    if (response.data && response.data.error) {
      return Promise.reject(
        new Error(response.data.error.message || "An API error occurred.")
      );
    }
    return response;
  },
  (error: AxiosError) => {
    // Most endpoints send { message }, the subscription endpoints { error }.
    const data = error.response?.data as { message?: string; error?: unknown } | undefined;
    const errorMessage =
      data?.message ||
      (typeof data?.error === "string" ? data.error : undefined) ||
      error.message ||
      "An unknown network error occurred.";
    return Promise.reject(new Error(errorMessage));
  }
);
