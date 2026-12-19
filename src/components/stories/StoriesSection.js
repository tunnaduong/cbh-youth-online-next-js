"use client";

import React, { useState, useEffect, useRef, useCallback } from "react";
import dynamic from "next/dynamic";
import { IoIosAdd } from "react-icons/io";
// import { router, usePage } from "@inertiajs/react"; // TODO: Replace with Next.js equivalent
import { Drawer, message } from "antd";
import { useRouter } from "@bprogress/next/app";
import { useAuthContext } from "@/contexts/Support";
import { getStories } from "@/app/Api";
import StyledName from "@/components/profile/StyledName";
import NameIcon from "@/components/profile/NameIcon";
import AvatarFrame from "@/components/profile/AvatarFrame";
import { getAvatarFrame } from "@/lib/profileTheme";
import { getImageVariantUrl } from "@/components/home/homeUtils";

const CreateStoryModal = dynamic(() => import("../modals/CreateStoryModal"), {
  ssr: false,
});
const StoryViewer = dynamic(
  () => import("./StoryViewer").then((mod) => mod.StoryViewer),
  { ssr: false }
);

function StoriesSection() {
  const router = useRouter();
  const { currentUser, authLoading } = useAuthContext();
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [viewerModalOpen, setViewerModalOpen] = useState(false);
  const [selectedUserStories, setSelectedUserStories] = useState(null);
  const [currentStoryIndex, setCurrentStoryIndex] = useState(0);
  const [storiesData, setStoriesData] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const isInitialRender = useRef(true);

  // Function to fetch stories from API
  const fetchStories = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const response = await getStories();
      console.log("Stories API response:", response);
      setStoriesData(response.data.data);
    } catch (err) {
      console.error("Error fetching stories:", err);
      setError(err.message || "Failed to load stories");
      setStoriesData([]);
    } finally {
      setLoading(false);
    }
  }, []);

  const handleViewStory = useCallback((userStories, storyIndex = 0) => {
    if (!currentUser) {
      message.error("Bạn cần đăng nhập để xem tin");
      const clickedStoryId = userStories.stories[storyIndex]?.id;
      const redirectPath = clickedStoryId 
        ? `${window.location.pathname}?storyId=${clickedStoryId}`
        : window.location.pathname;
      router.push(`/login?continue=${encodeURIComponent(redirectPath)}`);
      return;
    }

    // Calculate global story index
    let globalIndex = 0;
    if (Array.isArray(storiesData)) {
      for (let i = 0; i < storiesData.length; i++) {
        if (storiesData[i].id === userStories.id) {
          globalIndex += storyIndex;
          break;
        }
        globalIndex += storiesData[i].stories.length;
      }
    }

    console.log("userStories", userStories);
    console.log("storyIndex", storyIndex);
    console.log("globalIndex", globalIndex);

    setSelectedUserStories(userStories);
    setCurrentStoryIndex(storyIndex);
    setViewerModalOpen(true);
  }, [currentUser, storiesData, router]);

  // Fetch stories on component mount
  useEffect(() => {
    fetchStories();
  }, [fetchStories]);

  // Redirect unauthenticated users early if they try to view a specific story link
  useEffect(() => {
    if (!authLoading && !currentUser) {
      const params = new URLSearchParams(window.location.search);
      const storyId = params.get("storyId");
      if (storyId) {
        message.error("Bạn cần đăng nhập để xem tin");
        const redirectPath = `${window.location.pathname}?storyId=${storyId}`;
        router.push(`/login?continue=${encodeURIComponent(redirectPath)}`);
      }
    }
  }, [authLoading, currentUser, router]);

  // Handle opening story from query parameter when stories data & auth is loaded
  useEffect(() => {
    if (!loading && !authLoading && storiesData && storiesData.length > 0) {
      const params = new URLSearchParams(window.location.search);
      const storyId = params.get("storyId");
      if (storyId) {
        // Find userStories and storyIndex containing this storyId
        let foundUserStories = null;
        let foundStoryIndex = 0;
        
        for (const userStories of storiesData) {
          const index = userStories.stories.findIndex(
            (s) => String(s.id) === String(storyId)
          );
          if (index !== -1) {
            foundUserStories = userStories;
            foundStoryIndex = index;
            break;
          }
        }
        
        if (foundUserStories) {
          handleViewStory(foundUserStories, foundStoryIndex);
        }
      }
    }
  }, [loading, authLoading, storiesData, handleViewStory]);

  useEffect(() => {
    // This effect should only run when the viewer is closed,
    // not on initial render or when it's opened.
    if (isInitialRender.current) {
      isInitialRender.current = false;
      return;
    }

    if (!viewerModalOpen) {
      // Clear storyId from URL
      const params = new URLSearchParams(window.location.search);
      if (params.has("storyId")) {
        params.delete("storyId");
        const newSearch = params.toString();
        const newUrl = window.location.pathname + (newSearch ? `?${newSearch}` : "");
        window.history.replaceState({}, "", newUrl);
      }

      // TODO: Replace with Next.js router refresh
      // router.reload({
      //   only: ["stories"],
      //   onSuccess: (page) => {
      //     setStoriesData(page.props.stories);
      //   },
      //   preserveState: true,
      //   showProgress: false,
      // });

      // đợi animation Drawer (300ms) rồi reset internal pointers
      setTimeout(() => {
        setSelectedUserStories(null);
        setCurrentStoryIndex(0);
      }, 320);
    }
  }, [viewerModalOpen]);

  const handleCreateStory = () => {
    if (!currentUser) {
      message.error("Bạn cần đăng nhập để tạo tin");
      // Next.js router navigation without full reload
      router.push("/login");
      return;
    }
    setCreateModalOpen(true);
  };

  const handleStoryCreated = () => {
    // Refresh stories data after creating a new story
    fetchStories();
  };

  const CreateStoryButton = () => (
    <div
      className="overflow-hidden rounded-xl border shadow-sm w-[90px] h-[160px] sm:w-[115px] sm:h-[195px] flex flex-col cursor-pointer hover:opacity-90 transition-opacity flex-shrink-0"
      onClick={handleCreateStory}
    >
      <img
        src={
          currentUser
          ? getImageVariantUrl(currentUser.avatar_url || `${process.env.NEXT_PUBLIC_API_URL}/v1.0/users/${currentUser.username}/avatar`, "230x230")
            : "/images/story_user.jpg"
        }
        loading="lazy"
        decoding="async"
        className="object-cover w-full flex-1 h-[145px]"
        alt={currentUser ? "User avatar" : "Create story"}
      />
      <div className="bg-white dark:bg-[#3c3c3c] flex flex-col items-center justify-center h-[50px] relative">
        <div className="bg-primary-500 rounded-full border-[4px] border-white dark:border-[#3c3c3c] absolute -top-[20px]">
          <IoIosAdd size={30} color="white" />
        </div>
        <span className="font-semibold text-[13px] text-black dark:text-neutral-300 mt-3">
          Tạo tin
        </span>
      </div>
    </div>
  );

  // Show loading state
  if (!storiesData || storiesData.length === 0) {
    return (
      <>
        <div className="w-full mx-auto mt-4 flex gap-2 overflow-x-auto flex-nowrap">
          {/* Create Story Button */}
          <CreateStoryButton />
          <div className="w-[90px] h-[160px] sm:w-[115px] sm:h-[195px] bg-gray-200 dark:bg-gray-700 rounded-xl animate-pulse flex-shrink-0"></div>
          <div className="w-[90px] h-[160px] sm:w-[115px] sm:h-[195px] bg-gray-200 dark:bg-gray-700 rounded-xl animate-pulse flex-shrink-0"></div>
          <div className="w-[90px] h-[160px] sm:w-[115px] sm:h-[195px] bg-gray-200 dark:bg-gray-700 rounded-xl animate-pulse flex-shrink-0"></div>
          <div className="w-[90px] h-[160px] sm:w-[115px] sm:h-[195px] bg-gray-200 dark:bg-gray-700 rounded-xl animate-pulse flex-shrink-0"></div>
          <div className="w-[90px] h-[160px] sm:w-[115px] sm:h-[195px] bg-gray-200 dark:bg-gray-700 rounded-xl animate-pulse flex-shrink-0 xs:block hidden"></div>
        </div>

        {/* Create Story Modal */}
        {createModalOpen && (
          <CreateStoryModal
            open={createModalOpen}
            onClose={() => setCreateModalOpen(false)}
            onStoryCreated={handleStoryCreated}
          />
        )}
      </>
    );
  }

  // Show error state
  if (error) {
    return (
      <>
        <div className="w-full mx-auto mt-4 flex gap-2 overflow-x-auto flex-nowrap">
          {/* Create Story Button */}
          <CreateStoryButton />
          <div className="flex-1 flex items-center justify-center text-gray-500 dark:text-gray-400">
            <div className="text-center">
              <p className="text-sm">Không thể tải tin</p>
              <button
                onClick={fetchStories}
                className="text-primary-500 hover:text-primary-600 text-sm mt-1"
              >
                Thử lại
              </button>
            </div>
          </div>
        </div>

        {/* Create Story Modal */}
        {createModalOpen && (
          <CreateStoryModal
            open={createModalOpen}
            onClose={() => setCreateModalOpen(false)}
            onStoryCreated={handleStoryCreated}
          />
        )}
      </>
    );
  }

  // Show empty state when no stories
  if (!storiesData || storiesData.length === 0) {
    return (
      <>
        <div className="w-full mx-auto mt-4 flex gap-2 overflow-x-auto flex-nowrap">
          {/* Create Story Button */}
          <CreateStoryButton />
        </div>

        {/* Create Story Modal */}
        {createModalOpen && (
          <CreateStoryModal
            open={createModalOpen}
            onClose={() => setCreateModalOpen(false)}
            onStoryCreated={handleStoryCreated}
          />
        )}
      </>
    );
  }

  return (
    <div className="w-full mx-auto mt-4 flex gap-2 overflow-x-auto flex-nowrap">
      {/* Create Story Button */}
      <CreateStoryButton />

      {/* User Stories */}
      {Array.isArray(storiesData) &&
        storiesData.map((userStories) => {
          const firstStory = userStories.stories[0];
          const hasUnviewedStories = userStories.stories.some(
            (story) =>
              !story.viewers?.some(
                (viewer) => viewer.user_id === currentUser?.id
              )
          );

          // Skip rendering if no stories
          if (!firstStory) {
            return null;
          }

          return (
            <div
              key={userStories.id}
              className="overflow-hidden rounded-xl shadow-sm w-[90px] h-[160px] sm:w-[115px] sm:h-[195px] flex flex-col relative cursor-pointer hover:opacity-90 transition-opacity flex-shrink-0"
              onClick={() => handleViewStory(userStories)}
            >
              {getAvatarFrame(userStories.profile_theme) ? (
                // The author picked an avatar frame (Khung) in their profile
                // appearance: it replaces the plain ring. Seen stories dim it.
                <div
                  className={`absolute top-3.5 left-3 w-[33px] h-[33px] ${
                    hasUnviewedStories ? "" : "opacity-60"
                  }`}
                >
                  <img
                    src={getImageVariantUrl(userStories.avatar_url || `${process.env.NEXT_PUBLIC_API_URL}/v1.0/users/${userStories.username}/avatar`, "56x56")}
                    loading="lazy"
                    decoding="async"
                    className="rounded-full w-full h-full object-cover"
                    alt={userStories.name}
                  />
                  <AvatarFrame theme={userStories.profile_theme} />
                </div>
              ) : (
                <div
                  className={`absolute top-3 left-2.5 border-[4px] ${
                    hasUnviewedStories ? "border-primary-500" : "border-gray-400"
                  } rounded-full p-0.5`}
                >
                  <img
                    src={`${process.env.NEXT_PUBLIC_API_URL}/v1.0/users/${userStories.username}/avatar`}
                    loading="lazy"
                    decoding="async"
                    className="rounded-full w-[25px] h-[25px]"
                    alt={userStories.name}
                  />
                </div>
              )}
              {firstStory.type === "text" ? (
                <div
                  className="w-full flex-1 flex items-center justify-center text-white text-lg sm:text-2xl font-bold text-center p-2 sm:p-4"
                  style={{
                    background: (() => {
                      if (!firstStory.background_color) return "#1877f2";

                      if (
                        firstStory.background_color.startsWith("[") ||
                        firstStory.background_color.startsWith("{")
                      ) {
                        try {
                          const bgColor = JSON.parse(
                            firstStory.background_color
                          );
                          if (Array.isArray(bgColor) && bgColor.length === 2) {
                            return `linear-gradient(135deg, ${bgColor[0]}, ${bgColor[1]})`;
                          }
                        } catch (error) {
                          console.log("Error parsing background_color:", error);
                        }
                      }

                      return firstStory.background_color;
                    })(),
                    fontStyle: firstStory.font_style || "normal",
                  }}
                >
                  <span className="break-words">{firstStory.text_content}</span>
                </div>
              ) : firstStory.type === "image" ? (
                <img
                  src={getImageVariantUrl(process.env.NEXT_PUBLIC_API_URL + firstStory.media_url, "230x400")}
                  alt={userStories.name}
                  className="media-loading w-full h-full object-cover"
                  loading="lazy"
                />
              ) : firstStory.type === "video" && firstStory.video_first_frame_url ? (
                <img
                  src={
                    process.env.NEXT_PUBLIC_API_URL +
                    firstStory.video_first_frame_url
                  }
                  alt={userStories.name}
                  className="media-loading w-full h-full object-cover"
                  loading="lazy"
                />
              ) : (
                <div className="w-full h-full bg-gray-800 flex flex-col items-center justify-center">
                  <span className="text-4xl mb-2">
                    {firstStory.type === "audio" ? "🎵" : "🎥"}
                  </span>
                  <span className="text-white text-sm">
                    {firstStory.type === "audio" ? "Tin âm thanh" : "Tin video"}
                  </span>
                </div>
              )}
              <div className="absolute inset-x-0 bottom-0 h-1/3 bg-gradient-to-t from-black/60 to-transparent" />
              <div
                className="absolute bottom-2 left-1 right-1 z-10"
                onClick={(e) => {
                  e.stopPropagation();
                  router.push(`/${userStories.username}`);
                }}
              >
                <p className="text-white text-xs sm:text-sm font-semibold px-1 line-clamp-2 drop-shadow hover:underline">
                  <StyledName theme={userStories.profile_theme}>{userStories.name}</StyledName>
                  <NameIcon theme={userStories.profile_theme} />
                </p>
              </div>
            </div>
          );
        })}

      {/* Create Story Modal */}
      {createModalOpen && (
        <CreateStoryModal
          open={createModalOpen}
          onClose={() => setCreateModalOpen(false)}
          onStoryCreated={handleStoryCreated}
        />
      )}

      {viewerModalOpen && (
        <Drawer
          open={viewerModalOpen}
          onClose={() => setViewerModalOpen(false)}
          width="100%"
          height="100%"
          placement="bottom"
          styles={{
            body: { padding: 0, height: "100dvh", overflow: "hidden" },
            content: { background: "transparent", opacity: undefined, height: "100dvh" },
            mask: { boxShadow: "none" },
          }}
          mask={false}
          transitionName=""
          destroyOnHidden={false}
          closeIcon={null}
          rootClassName="story-viewer-drawer"
        >
          <StoryViewer
            users={Array.isArray(storiesData) ? storiesData : []}
            isOpen={viewerModalOpen}
            onClose={() => setViewerModalOpen(false)}
            selectedUserIndex={
              selectedUserStories && Array.isArray(storiesData)
                ? storiesData.findIndex(
                    (user) => user.id === selectedUserStories.id
                  )
                : 0
            }
            selectedStoryIndex={currentStoryIndex}
            currentUser={currentUser}
            onStoryDeleted={() => {
              setViewerModalOpen(false);
              fetchStories();
            }}
          />
        </Drawer>
      )}
    </div>
  );
}

export default StoriesSection;
