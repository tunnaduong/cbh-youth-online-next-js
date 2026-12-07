import React, { cache } from "react";
import { getServer } from "@/utils/serverFetch";
import { notFound } from "next/navigation";
import { getOgImageURL, OG_IMAGE_SIZE } from "@/utils/seo";
import ProfileClient from "../ProfileClient";

// Server-side data fetching for user profile. React `cache` makes
// generateMetadata and the page share one API call per request.
const getUserProfileServer = cache(async (username) => {
  try {
    const data = await getServer(
      `/v1.0/users/${encodeURIComponent(username)}/profile`
    );
    return data;
  } catch (error) {
    if (error.message.includes("404")) {
      return null;
    }
    console.error("Error fetching user profile:", username, error?.message);
    throw error;
  }
});

// Generate metadata for SEO
export async function generateMetadata({ params }) {
  try {
    const { username, tab } = params;
    const userData = await getUserProfileServer(username);

    if (!userData) {
      return {
        title: "Người dùng không tồn tại - Diễn đàn học sinh Chuyên Biên Hòa",
        description: "Người dùng không tồn tại hoặc đã bị xóa",
      };
    }

    // API response may be direct user object or wrapped in 'user' key
    const user = userData.user || userData;
    const profileName = user.profile?.profile_name || user.username;
    const tabName =
      tab === "followers"
        ? "Người theo dõi"
        : tab === "following"
        ? "Đang theo dõi"
        : tab === "likes"
        ? "Bài viết được thích"
        : "";
    const title = `${profileName}${tabName ? ` - ${tabName}` : ""} - Diễn đàn học sinh Chuyên Biên Hòa`;
    const description =
      user.profile?.bio ||
      `Hồ sơ của ${profileName} trên diễn đàn học sinh Chuyên Biên Hòa`;

    const ogImage = {
      url: getOgImageURL(`/profile/${encodeURIComponent(user.username)}`),
      ...OG_IMAGE_SIZE,
      alt: profileName,
    };

    return {
      title,
      description,
      openGraph: {
        title,
        description,
        images: [ogImage],
        type: "profile",
      },
      twitter: {
        card: "summary_large_image",
        title,
        description,
        images: [ogImage.url],
      },
    };
  } catch (error) {
    console.error("Error generating user metadata:", error);
    return {
      title: "Người dùng - Diễn đàn học sinh Chuyên Biên Hòa",
      description:
        "Diễn đàn học sinh Chuyên Biên Hòa thuộc Trường THPT Chuyên Hà Nam",
    };
  }
}

export default async function UserProfileTab({ params }) {
  const { username, tab } = params;

  // Validate tab
  const validTabs = ["followers", "following", "likes"];
  if (!validTabs.includes(tab)) {
    notFound();
  }

  let userData = null;

  try {
    userData = await getUserProfileServer(username);
  } catch (error) {
    console.error("Error fetching user profile:", error);
    notFound();
  }

  if (!userData) {
    notFound();
  }

  // Wrap in 'user' key if needed for transformProfileData
  const profileData = userData.user ? userData : { user: userData };

  return (
    <ProfileClient
      initialProfile={profileData}
      activeTab={tab}
      username={username}
    />
  );
}

