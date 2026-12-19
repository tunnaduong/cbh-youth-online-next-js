"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Clapperboard } from "lucide-react";
import SEOContent from "@/components/marketing/SEOContent";
import { getOnPageSeo } from "@/data/onPageSeo";
import StoriesSection from "@/components/stories/StoriesSection";
import { useAuthContext, useTopUsersContext } from "@/contexts/Support";
import { useForumData } from "@/contexts/ForumDataContext";
import useCreatePostGate from "@/hooks/useCreatePostGate";
import HomeHero from "./HomeHero";
import TrendingTopics from "./TrendingTopics";
import FeaturedPosts from "./FeaturedPosts";
import LatestPosts from "./LatestPosts";
import ProfileCard from "./ProfileCard";
import RankingCard from "./RankingCard";
import Ad300x250 from "@/components/ads/Ad300x250";
import ManagedAd from "@/components/ads/ManagedAd";
import NewsCard from "./NewsCard";
import ForumStatsCard from "./ForumStatsCard";
import CategoryGrid from "./CategoryGrid";
import CommunityBanner from "./CommunityBanner";
import FacebookGroupBanner from "./FacebookGroupBanner";
import WrappedBanner from "./WrappedBanner";
import { HomeCard, SectionHeader } from "./HomeCard";
import { pickFeaturedPosts } from "./homeUtils";

const CreatePostModal = dynamic(
  () => import("@/components/modals/CreatePostModal"),
  { ssr: false }
);

const PublicChat = dynamic(() => import("@/components/chat/PublicChat"), {
  ssr: false,
  loading: () => (
    <div className="border dark:!border-[#585857] rounded-lg long-shadow bg-white dark:bg-neutral-800 overflow-hidden min-h-[460px] flex items-center justify-center text-sm text-gray-500 dark:text-gray-400">
      Đang tải phòng tán gẫu...
    </div>
  ),
});

function DeferredPublicChat() {
  const containerRef = useRef(null);
  const [shouldRender, setShouldRender] = useState(false);

  useEffect(() => {
    if (shouldRender) return;
    const el = containerRef.current;
    if (!el || typeof IntersectionObserver === "undefined") {
      setShouldRender(true);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setShouldRender(true);
          observer.disconnect();
        }
      },
      { rootMargin: "350px 0px" }
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, [shouldRender]);

  return (
    <div ref={containerRef} className="min-h-[460px]">
      {shouldRender ? (
        <PublicChat />
      ) : (
        <div className="border dark:!border-[#585857] rounded-lg long-shadow bg-white dark:bg-neutral-800 overflow-hidden min-h-[460px] flex items-center justify-center text-sm text-gray-500 dark:text-gray-400">
          Cuộn xuống để mở phòng tán gẫu...
        </div>
      )}
    </div>
  );
}

export default function HomeClient({
  initialMainCategories = [],
  initialStats = null,
  initialFeed,
  initialFeaturedPosts = null,
  featuredPool = [],
}) {
  const { loggedIn, currentUser, authLoading } = useAuthContext();
  const { topUsers, loading: topUsersLoading } = useTopUsersContext();
  const { mainCategories: contextCategories, stats: contextStats } = useForumData();

  // Context data is only populated after a refresh (e.g. a new post was created).
  const mainCategories =
    contextCategories.length > 0 ? contextCategories : initialMainCategories;
  const stats = contextStats || initialStats;
  const featuredPosts = useMemo(
    () =>
      Array.isArray(initialFeaturedPosts)
        ? initialFeaturedPosts
        : pickFeaturedPosts(featuredPool),
    [initialFeaturedPosts, featuredPool]
  );
  const homeSeoContent = getOnPageSeo("/")?.contentHtml;

  const [composerOpen, setComposerOpen] = useState(false);
  const handleCreatePost = useCreatePostGate(
    useCallback(() => setComposerOpen(true), [])
  );

  return (
    <main className="mx-auto flex w-full max-w-[1240px] flex-col gap-4 px-3 pb-8 pt-4 sm:gap-5 sm:px-4 xl:pl-1 xl:pr-6 xl:pt-6">
      <WrappedBanner />
      <FacebookGroupBanner />

      <HomeHero
        currentUser={currentUser}
        authLoading={authLoading}
        onCreatePost={handleCreatePost}
      />

      <TrendingTopics categories={mainCategories} />

      <div className="grid grid-cols-1 gap-4 sm:gap-5 lg:grid-cols-[minmax(0,1fr)_320px] 2xl:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0 space-y-4 sm:space-y-5">
          <FeaturedPosts posts={featuredPosts} />

          <HomeCard className="p-4 sm:p-5">
            <SectionHeader icon={Clapperboard} title="Tin" />
            <StoriesSection />
          </HomeCard>

          <LatestPosts loggedIn={loggedIn} initialFeed={initialFeed} />

          <DeferredPublicChat />
        </div>

        <aside className="min-w-0 space-y-4 sm:space-y-5">
          <ProfileCard
            currentUser={currentUser}
            authLoading={authLoading}
            topUsers={topUsers}
          />
          <ManagedAd placement="sidebar" fallback={<Ad300x250 />} />
          <RankingCard
            topUsers={topUsers}
            loading={topUsersLoading}
            currentUser={currentUser}
          />
          {/* Follows the reader down the (much longer) post column. */}
          <div className="space-y-4 sm:space-y-5 lg:sticky lg:top-[88px]">
            <NewsCard />
            <ForumStatsCard stats={stats} />
          </div>
        </aside>
      </div>

      <CategoryGrid categories={mainCategories} />

      <CommunityBanner />

      <SEOContent
        contentHtml={homeSeoContent}
        className="rounded-2xl border border-[#EBEFEA] dark:border-neutral-600 sm:p-8"
      />

      {composerOpen && (
        <CreatePostModal open={composerOpen} onClose={() => setComposerOpen(false)} />
      )}
    </main>
  );
}
