"use client";

import dynamic from "next/dynamic";
import {
  CreatePostProvider,
  useCreatePost,
} from "@/contexts/CreatePostContext";
import Navbar from "@/components/include/navbar";
import Footer from "@/components/layout/Footer";
import LeftSidebar from "@/components/layout/LeftSidebar";
import BottomCTA from "@/components/marketing/BottomCTA";
import { useAuthContext } from "@/contexts/Support";
import { useState, useEffect } from "react";
import { isInApp } from "@/utils/appMode";

const RightSidebar = dynamic(() => import("@/components/layout/RightSidebar"), {
  ssr: false,
});
const AppDownloadAdSlider = dynamic(
  () => import("@/components/ads/AppDownloadAdSlider"),
  { ssr: false }
);

function HomeLayoutContent({
  children,
  activeNav,
  activeBar,
  onHandleCreatePost,
  sidebarItems,
  sidebarType,
  showRightSidebar = true,
  sidebarWidth = "260px",
  showLeftSidebar = true,
  showAds = true,
}) {
  const { setHandleCreatePost } = useCreatePost();
  const { loggedIn, currentUser } = useAuthContext();
  const [showAppBanner, setShowAppBanner] = useState(false);
  const [appBannerCheckComplete, setAppBannerCheckComplete] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (isInApp()) {
      setAppBannerCheckComplete(true);
      return;
    }
    const ua = navigator.userAgent;
    const isAndroidOrIOS =
      /Android/i.test(ua) || /iPhone|iPad|iPod/i.test(ua);
    if (
      isAndroidOrIOS &&
      !sessionStorage.getItem("home_app_banner_closed")
    ) {
      setShowAppBanner(true);
    }
    setAppBannerCheckComplete(true);
  }, []);

  const handleCloseAppBanner = () => {
    setShowAppBanner(false);
    sessionStorage.setItem("home_app_banner_closed", "1");
  };

  const handleRightSidebarCallback = (fn) => {
    setHandleCreatePost(() => fn);
    if (onHandleCreatePost) {
      onHandleCreatePost(fn);
    }
  };
  return (
    <div>
      <Navbar hasSidebar={showLeftSidebar} />
      <div>
        <div className="flex flex-col xl:flex-row flex-1 min-w-0 max-w-full w-full">
          {showLeftSidebar && (
            <LeftSidebar
              activeBar={activeBar}
              items={sidebarItems}
              type={sidebarType}
              width={sidebarWidth}
            />
          )}
          <div
            className={`flex-1 min-w-0 max-w-full w-full ${loggedIn && !currentUser?.email_verified_at
              ? "mt-[calc(4.3rem+56px)] md:mt-[calc(4.3rem+30px)]"
              : "mt-[4.3rem]"
              }`}
          >
            {showAds && (showAppBanner || !appBannerCheckComplete) && (
              <div className="px-3.5">
                <div className="mt-6 mb-2 min-h-[162px] w-full overflow-hidden rounded-lg shadow md:mx-auto md:min-h-[260px] md:max-w-[775px]">
                  {showAppBanner && <AppDownloadAdSlider onClose={handleCloseAppBanner} />}
                </div>
              </div>
            )}
            {children}
          </div>
          {showRightSidebar && (
            <RightSidebar onHandleCreatePost={handleRightSidebarCallback} />
          )}
        </div>
        <Footer />
      </div>
      <BottomCTA />
    </div>
  );
}

export default function HomeLayout(props) {
  return (
    <CreatePostProvider>
      <HomeLayoutContent {...props} />
    </CreatePostProvider>
  );
}
