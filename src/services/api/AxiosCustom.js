import axios from "axios";
import { getTokenFromAnywhere } from "@/utils/cookies";
import { getSocketId } from "@/lib/echo";
import { getClientHeaders } from "@/utils/clientInfo";
import { isApiDownError, notifyApiDown } from "@/components/maintenance/apiStatus";

// Hàm tạo một instance của axios với cấu hình tùy chỉnh
const axiosInstance = axios.create({
  baseURL: `${process.env.NEXT_PUBLIC_API_URL}`,
  headers: {
    "X-From-Frontend": "true",
    "Accept": "application/json",
  },
});

axiosInstance.interceptors.request.use((config) => {
  try {
    // Check if we're running on the client side
    if (typeof window !== "undefined") {
      const token = getTokenFromAnywhere();
      // Only add Authorization header if token exists and is not empty
      if (token && token.trim() !== "") {
        config.headers.Authorization = `Bearer ${token}`;
      }

      // Tells the API which browser/OS this is, for the "logged-in devices" list
      Object.assign(config.headers, getClientHeaders());

      // Lets broadcast()->toOthers() on the backend exclude this tab's own socket
      const socketId = getSocketId();
      if (socketId) {
        config.headers["X-Socket-Id"] = socketId;
      }
    }
    return config;
  } catch (error) {
    console.error("Error in request interceptor:", error);
    throw error;
  }
});

axiosInstance.interceptors.response.use(
  (response) => {
    return response;
  },
  (error) => {
    try {
      if (typeof window !== "undefined") {
        // A request may opt out (skipApiDown) when its 5xx means a slow third
        // party, not our API being down - e.g. the timetable AI import.
        if (isApiDownError(error) && !error.config?.skipApiDown) notifyApiDown();
        if (error.response && error.response.status === 401) {
          // WHEN: ERROR 401 (Unauthorized)
          // Drop the dead token from the account switcher too. Use the token
          // this request actually carried - by the time a slow 401 comes back
          // the active account may already have been switched.
          const sentAuth = error.config?.headers?.Authorization || "";
          const deadToken = sentAuth.startsWith("Bearer ") ? sentAuth.slice(7) : null;
          if (deadToken) {
            try {
              const saved = JSON.parse(localStorage.getItem("SAVED_ACCOUNTS") || "[]");
              localStorage.setItem(
                "SAVED_ACCOUNTS",
                JSON.stringify(saved.filter((a) => a?.token !== deadToken))
              );
            } catch {}
          }
          // A stale request from an account that is no longer active must not
          // sign out whoever is active now.
          if (deadToken && deadToken !== getTokenFromAnywhere()) {
            return Promise.reject(error);
          }
          localStorage.removeItem("TOKEN");
          localStorage.removeItem("CURRENT_USER");
          // Also clear cookies
          const { removeAuthCookie } = require("@/utils/cookies");
          removeAuthCookie();
          // In the app's WebView the app owns the login: tell it, and it
          // hands a fresh session over (one reload) instead of the visitor
          // seeing the login form flash by and a second reload after it.
          const { tellAppSignedOut } = require("@/utils/appMode");
          if (!tellAppSignedOut() && window.location.pathname !== "/login")
            window.location.href = "/login";
        }
      }
      return Promise.reject(error);
    } catch (interceptorError) {
      console.error("Error in response interceptor:", interceptorError);
      throw interceptorError;
    }
  }
);

export default axiosInstance;
