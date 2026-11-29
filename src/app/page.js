import { getServer } from "@/utils/serverFetch";
import HomeLayout from "@/layouts/HomeLayout";
import HomeClient from "@/components/home/HomeClient";
import {
  pickFeaturedPosts,
  slimHomePost,
  slimMainCategory,
} from "@/components/home/homeUtils";
import { applyOnPageSeoMetadata } from "@/utils/seo";
import { getOnPageSeo } from "@/data/onPageSeo";

// Force dynamic rendering to avoid SSG issues with window/browser APIs
export const dynamic = "force-dynamic";

// Server-side data fetching (public categories/stats can be revalidated briefly)
async function getHomeDataServer(sort = "latest") {
  try {
    const data = await getServer(`/v1.0/home?sort=${sort}`, { revalidate: 60 });
    return data;
  } catch (error) {
    console.error("Error fetching home data:", error);
    return {
      latestPosts: [],
      mainCategories: [],
      stats: null,
    };
  }
}

// "Bài viết mới nhất" always comes from the live, uncached ?mode=latest
// feed (ordered strictly by created_at desc) rather than /home's own
// latestPosts, so a brand-new post shows up immediately even on the very
// first server-rendered load of the page. Guests get the same ordering
// (the feed endpoint falls back to the public topic list).
async function getLatestFeedPageServer(page, options = {}) {
  try {
    const data = await getServer(
      `/v1.0/topics/feed?mode=latest&page=${page}`,
      options
    );
    return {
      posts: data?.data || [],
      hasMore: Number(data?.current_page) < Number(data?.last_page),
    };
  } catch (error) {
    console.error(`Error fetching latest feed page ${page}:`, error);
    return { posts: [], hasMore: false };
  }
}

// Generate metadata for SEO
export async function generateMetadata() {
  const homeSeo = getOnPageSeo("/");
  const baseMetadata = {
    title: homeSeo?.metaTitle ?? "Diễn đàn học sinh Chuyên Biên Hòa",
    description:
      homeSeo?.metaDescription ??
      "Diễn đàn học sinh Chuyên Biên Hòa thuộc Trường THPT Chuyên Hà Nam",
    keywords:
      "trường thpt chuyên biên hòa, diễn đàn học sinh, chuyên biên hòa, thpt chuyên hà nam",
    openGraph: {
      title: homeSeo?.metaTitle ?? "Diễn đàn học sinh Chuyên Biên Hòa",
      description:
        homeSeo?.metaDescription ??
        "Diễn đàn học sinh Chuyên Biên Hòa thuộc Trường THPT Chuyên Hà Nam",
      images: ["/images/cyo_thumbnail.png"],
      type: "website",
    },
    twitter: {
      card: "summary_large_image",
      title: homeSeo?.metaTitle ?? "Diễn đàn học sinh Chuyên Biên Hòa",
      description:
        homeSeo?.metaDescription ??
        "Diễn đàn học sinh Chuyên Biên Hòa thuộc Trường THPT Chuyên Hà Nam",
      images: ["/images/cyo_thumbnail.png"],
    },
  };

  return applyOnPageSeoMetadata("/", homeSeo, baseMetadata);
}

export default async function Home() {
  // Page 2 doubles as a wider pool for "Bài viết nổi bật" and is handed to
  // the latest-posts list so its first "Tải thêm" needs no extra request.
  const [homeData, firstPage, secondPage] = await Promise.all([
    getHomeDataServer("latest"),
    getLatestFeedPageServer(1),
    getLatestFeedPageServer(2, { revalidate: 30 }),
  ]);

  const slimFirstPosts = firstPage.posts.map(slimHomePost);
  const slimSecondPosts = secondPage.posts.map(slimHomePost);
  const featuredPosts = pickFeaturedPosts([...slimFirstPosts, ...slimSecondPosts]);

  const initialFeed = {
    posts: slimFirstPosts,
    hasMore: firstPage.hasMore,
    nextPosts:
      firstPage.hasMore && slimSecondPosts.length > 0
        ? { posts: slimSecondPosts, hasMore: secondPage.hasMore }
        : null,
  };

  return (
    <HomeLayout activeNav="home" showRightSidebar={false}>
      <HomeClient
        initialMainCategories={(homeData.mainCategories || []).map(slimMainCategory)}
        initialStats={homeData.stats || null}
        initialFeed={initialFeed}
        initialFeaturedPosts={featuredPosts}
      />
    </HomeLayout>
  );
}
