"use client";

import { AuthProvider, ChatProvider, NotificationProvider, CallProvider } from "../contexts";
import { HomePostProvider } from "@/contexts/HomePostContext";
import { ThemeProvider } from "@/contexts/themeContext";
import { TopUsersProvider } from "@/contexts";
import { PostRefreshProvider } from "@/contexts/PostRefreshContext";
import { ForumDataProvider } from "@/contexts/provider/ForumDataProvider";
import LoadingWrapper from "@/components/LoadingWrapper";
import AntdProvider from "@/components/AntdProvider";
import { AppProgressProvider as ProgressProvider } from "@bprogress/next";
import { App } from "antd";
import { trackOnlineUser } from "@/app/Api";
import { useEffect } from "react";
import { usePathname } from "next/navigation";
import AppBanner from "@/components/AppBanner";
import MaintenanceGuard from "@/components/maintenance/MaintenanceGuard";
import dynamic from "next/dynamic";

const AdBlockerModal = dynamic(() => import("@/components/ads/AdBlockerModal"), {
  ssr: false,
});
const UpdateNotification = dynamic(() => import("@/components/UpdateNotification"), {
  ssr: false,
});
const LoginApprovalPrompt = dynamic(() => import("@/components/LoginApprovalPrompt"), {
  ssr: false,
});
const IncomingCallModal = dynamic(() => import("@/components/call/IncomingCallModal"), {
  ssr: false,
});
const ActiveCallModal = dynamic(() => import("@/components/call/ActiveCallModal"), {
  ssr: false,
});
const DonateButton = dynamic(() => import("@/components/donate/DonateButton"), {
  ssr: false,
});
const ChatWidget = dynamic(() => import("@/components/chat/ChatWidget"), {
  ssr: false,
});

export default function ClientProviders({ children }) {
  const pathname = usePathname();

  // Register Service Worker early - this is crucial for push notifications to work
  // Service Worker must be registered before we can subscribe to push notifications
  useEffect(() => {
    if (typeof window !== "undefined" && "serviceWorker" in navigator) {
      // Service Worker registration is handled by useServiceWorker hook in UpdateNotification
      // But we ensure it's initialized early by registering here as a fallback
      navigator.serviceWorker
        .register("/sw.js")
        .then((registration) => {
          console.log("[ClientProviders] Service Worker registered:", registration.scope);
        })
        .catch((error) => {
          console.error("[ClientProviders] Service Worker registration failed:", error);
        });
    }
  }, []); // Only run once on mount

  // Track online user on initial load and every route change (deferred so it
  // doesn't compete with initial hydration / critical data requests)
  useEffect(() => {
    const timer = setTimeout(() => {
      trackOnlineUser().catch((error) => {
        console.error("Failed to track online user:", error);
      });
    }, 1000);
    return () => clearTimeout(timer);
  }, [pathname]); // Re-run whenever pathname changes

  return (
    <ThemeProvider>
      <LoadingWrapper>
        <App>
          <AntdProvider>
            <AuthProvider>
              <ChatProvider>
                <CallProvider>
              <NotificationProvider>
              <TopUsersProvider>
                <HomePostProvider>
                  <PostRefreshProvider>
                    <ForumDataProvider>
                      <ProgressProvider
                        height="3px"
                        color="#319528"
                        options={{ showSpinner: true }}
                        shallowRouting
                      >
                        {children}
                        <AppBanner />
                        <AdBlockerModal />
                        <ChatWidget />
                        <DonateButton />
                        <IncomingCallModal />
                        <ActiveCallModal />
                        <UpdateNotification />
                        <MaintenanceGuard />
                        {/* A login elsewhere waiting to be approved here (2FA) */}
                        <LoginApprovalPrompt />
                      </ProgressProvider>
                    </ForumDataProvider>
                  </PostRefreshProvider>
                </HomePostProvider>
              </TopUsersProvider>
              </NotificationProvider>
                </CallProvider>
              </ChatProvider>
            </AuthProvider>
          </AntdProvider>
        </App>
      </LoadingWrapper>
    </ThemeProvider>
  );
}
