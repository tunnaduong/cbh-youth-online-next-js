"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import MaintenanceScreen from "./MaintenanceScreen";
import { API_DOWN_EVENT, checkApiAlive } from "./apiStatus";
import { isInApp } from "@/utils/appMode";

const POLL_INTERVAL = 15000;

// Lắng nghe tín hiệu API down từ axios, xác nhận lại bằng health check,
// hiện màn hình bảo trì và tự tải lại trang khi API sống lại.
export default function MaintenanceGuard({ initialDown = false, reloadOnRecover = true }) {
  const [down, setDown] = useState(initialDown);
  const [checking, setChecking] = useState(false);
  const checkingRef = useRef(false);

  // Requests cut off because the page is being left (a navigation, the app
  // reloading its WebView to hand a session over) fail like a dead network;
  // they say nothing about the API, so they must not bring up this screen.
  const leavingRef = useRef(false);
  useEffect(() => {
    const leaving = () => {
      leavingRef.current = true;
    };
    const back = () => {
      leavingRef.current = false;
    };
    window.addEventListener("pagehide", leaving);
    window.addEventListener("beforeunload", leaving);
    window.addEventListener("pageshow", back);
    return () => {
      window.removeEventListener("pagehide", leaving);
      window.removeEventListener("beforeunload", leaving);
      window.removeEventListener("pageshow", back);
    };
  }, []);

  const verify = useCallback(async () => {
    if (checkingRef.current || leavingRef.current) return;
    // /auth/* only passes a session along and moves on; a hiccup there is
    // not worth a full-screen notice.
    if (window.location.pathname.startsWith("/auth/")) return;
    checkingRef.current = true;
    setChecking(true);
    const alive = await checkApiAlive();
    checkingRef.current = false;
    setChecking(false);
    if (leavingRef.current) return;
    setDown((wasDown) => {
      // Trong webview ứng dụng di động (game, admin, giftshop...), không tự tải lại trang khi mạng hồi phục
      // để tránh mất dữ liệu game hoặc form đang điền dở
      if (wasDown && alive && reloadOnRecover && !isInApp()) {
        window.location.reload();
      }
      return !alive;
    });
  }, [reloadOnRecover]);

  useEffect(() => {
    window.addEventListener(API_DOWN_EVENT, verify);
    return () => window.removeEventListener(API_DOWN_EVENT, verify);
  }, [verify]);

  useEffect(() => {
    if (!down) return;
    const id = setInterval(verify, POLL_INTERVAL);
    window.addEventListener("online", verify);
    return () => {
      clearInterval(id);
      window.removeEventListener("online", verify);
    };
  }, [down, verify]);

  if (!down) return null;
  return <MaintenanceScreen onRetry={verify} checking={checking} />;
}
