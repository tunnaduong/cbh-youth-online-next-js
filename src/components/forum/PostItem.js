"use client";

import Link from "next/link";
import { useAuthContext, useTopUsersContext } from "@/contexts/Support";
// import { router, usePage } from "@inertiajs/react"; // TODO: Replace with Next.js equivalent
import ArrowUpOutline from "react-ionicons/lib/ArrowUpOutline";
import ArrowDownOutline from "react-ionicons/lib/ArrowDownOutline";
import Bookmark from "react-ionicons/lib/Bookmark";
import EyeOutline from "react-ionicons/lib/EyeOutline";
import ChatboxOutline from "react-ionicons/lib/ChatboxOutline";
import { generatePostSlug } from "@/utils/slugify";
import UserName from "@/components/profile/UserName";
import UserAvatar from "@/components/profile/UserAvatar";
import PhotoCollage from "@/components/ui/PhotoCollage";
import { useState, useEffect, useMemo } from "react";
import { extractHeadingsAndInjectIds } from "@/utils/toc";
import ArticleToc from "./ArticleToc";
import { linkifyMentionsInHtml } from "@/utils/mentionRender";
import { rewriteExternalLinksInHtml } from "@/utils/externalLink";
import { buildCleanIframeHtml, sanitizeHtml, sanitizeIframeSrc } from "@/utils/htmlSanitizer";
import { findPreviewableUrlInHtml } from "@/utils/linkPreview";
import LinkPreviewCard from "@/components/ui/LinkPreviewCard";
import CreatePostModal from "@/components/modals/CreatePostModal";

import { Button, ConfigProvider, message, Tooltip, Dropdown, Modal } from "antd";
import { useRouter } from "@bprogress/next/app";
import { openDeepLink } from "@/lib/deepLink";
import {
  savePost as savePostApi,
  unsavePost as unsavePostApi,
  hidePost as hidePostApi,
  unhidePost as unhidePostApi,
  archivePost as archivePostApi,
  unarchivePost as unarchivePostApi,
  deletePost,
  translateTopic,
} from "@/app/Api";
import { getAiTranslateLanguage, getLanguageLabel } from "@/utils/aiTranslation";
import {
  MoreHorizontal,
  Share,
  Edit,
  Trash,
  Flag,
  Smartphone,
  EyeOff,
  Archive,
  ArchiveRestore,
  Gift,
  Sparkles,
  Loader2,
} from "lucide-react";
import { usePostRefresh } from "@/contexts/PostRefreshContext";
import PostVotesModal from "./PostVotesModal";
import ReportModal from "@/components/ReportModal";
import SharePostModal from "@/components/modals/SharePostModal";
import GiftPointsModal from "@/components/modals/GiftPointsModal";
import { isStaffRole } from "@/utils/roles";

const NAMED_ENTITIES = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: "\u00a0" };

function decodeHtmlEntities(text) {
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (match, code) => {
    if (code[0] === "#") {
      const point =
        code[1] === "x" || code[1] === "X"
          ? parseInt(code.slice(2), 16)
          : parseInt(code.slice(1), 10);
      try {
        return String.fromCodePoint(point);
      } catch {
        return match;
      }
    }
    return NAMED_ENTITIES[code.toLowerCase()] ?? match;
  });
}

function escapeHtmlText(text) {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/\u00a0/g, "&nbsp;");
}

export default function PostItem({
  post,
  single = false,
  onVote,
  onRefresh = null,
  onArchiveChange = null,
}) {
  const { currentUser, refreshUser } = useAuthContext();
  const { fetchTopUsers } = useTopUsersContext();
  const [showFullContent, setShowFullContent] = useState(false);
  const [isSaved, setIsSaved] = useState(!!(post.is_saved || post.saved));
  const [showVotesModal, setShowVotesModal] = useState(false);
  const [showReportModal, setShowReportModal] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [showShareModal, setShowShareModal] = useState(false);
  const [showGiftModal, setShowGiftModal] = useState(false);
  const [isHidden, setIsHidden] = useState(false);
  const [isTranslating, setIsTranslating] = useState(false);
  const [translatedData, setTranslatedData] = useState(null);
  const [isTranslated, setIsTranslated] = useState(false);

  const activeTitle = isTranslated && translatedData?.title ? translatedData.title : post.title;
  const activeContent = isTranslated && translatedData?.content_html ? translatedData.content_html : post.content;
  const [isArchived, setIsArchived] = useState(!!post.archived);
  const maxLength = 300; // Số ký tự tối đa trước khi truncate
  const myVote =
    post.votes?.find((v) => v.username === currentUser?.username)?.vote_value ||
    0;
  const votesCount =
    post?.votes?.reduce((sum, v) => sum + v.vote_value, 0) || 0;
  const router = useRouter();

  const { triggerRefresh } = usePostRefresh();

  const [isMobile, setIsMobile] = useState(false);

  useEffect(() => {
    setIsSaved(!!(post.is_saved || post.saved));
  }, [post.is_saved, post.saved]);

  useEffect(() => {
    setIsArchived(!!post.archived);
  }, [post.archived]);

  useEffect(() => {
    if (typeof window !== "undefined") {
      const checkMobile = () => {
        setIsMobile(/iPhone|iPad|iPod|Android/i.test(navigator.userAgent));
      };
      checkMobile();
    }
  }, []);

  const toggleShowFullContent = (e) => {
    e.preventDefault();
    setShowFullContent(!showFullContent);
  };

  const savePost = async (topicId) => {
    try {
      await savePostApi(topicId);
    } catch (error) {
      // If the post is already saved, we can consider this a success
      if (error?.response?.data?.message?.includes("already saved")) {
        return; // Don't throw error for already saved posts
      }
      throw error;
    }
  };

  const unsavePost = async (topicId) => {
    try {
      await unsavePostApi(topicId);
    } catch (error) {
      throw error;
    }
  };

  const handleSavePost = async () => {
    if (!currentUser) {
      router.push(
        "/login?continue=" + encodeURIComponent(window.location.href)
      );
      message.error("Bạn cần đăng nhập để thực hiện hành động này");
      return;
    }

    const newSavedStatus = !isSaved;
    setIsSaved(newSavedStatus);

    try {
      if (newSavedStatus) {
        message.success("Đã lưu bài viết");
        await savePost(post.id);
      } else {
        await unsavePost(post.id);
      }
    } catch (error) {
      // Revert UI if API call fails
      setIsSaved(!newSavedStatus);

      // Handle specific error cases
      if (error?.response?.data?.message) {
        const errorMessage = error.response.data.message;
        if (errorMessage.includes("already saved")) {
          message.info("Bài viết đã được lưu trước đó");
        } else {
          message.error(errorMessage);
        }
      } else {
        message.error("Có lỗi xảy ra khi lưu/bỏ lưu");
      }
    }
  };

  // Plain string work, no DOM: this also runs in the server render (a profile
  // page with posts used to answer 500 on "document is not defined").
  const truncateHtml = (html, maxLength) => {
    const textContent = decodeHtmlEntities(String(html || "").replace(/<[^>]*>/g, ""));

    if (textContent.length <= maxLength) {
      return html;
    }

    // Truncate text và thêm dấu ...
    const truncatedText = textContent.substring(0, maxLength);
    const lastSpaceIndex = truncatedText.lastIndexOf(" ");
    const finalText =
      lastSpaceIndex > 0
        ? truncatedText.substring(0, lastSpaceIndex)
        : truncatedText;

    return escapeHtmlText(finalText + "...");
  };

  // Helper function to rebuild & wrap allowlisted iframes in responsive containers
  const wrapIframes = (html) => {
    if (!html) return html;

    const iframeRegex = /<iframe\b([^>]*)>[\s\S]*?<\/iframe>/gis;

    return html.replace(iframeRegex, (_match, attrs) => {
      const srcMatch = String(attrs || "").match(/\bsrc\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i);
      const rawSrc = srcMatch ? srcMatch[1] ?? srcMatch[2] ?? srcMatch[3] ?? "" : "";
      const safeSrc = sanitizeIframeSrc(rawSrc);
      if (safeSrc) {
        return `<div class="iframe-wrapper">${buildCleanIframeHtml(safeSrc)}</div>`;
      }
      return "";
    });
  };

  // Detect plain YouTube URLs (youtube.com/watch, youtu.be, /shorts/) already present
  // in the post body and auto-embed them below the content - even when the author
  // didn't paste a proper <iframe>. Skips any video already embedded via an iframe.
  const YOUTUBE_URL_RE =
    /(?:https?:\/\/)?(?:www\.)?(?:youtube\.com\/(?:watch\?(?:[^"'\s]*&)?v=|shorts\/|embed\/)|youtu\.be\/)([a-zA-Z0-9_-]{11})/gi;

  const extractYoutubeEmbedIds = (html) => {
    if (!html) return [];

    const alreadyEmbeddedIds = new Set(
      [...html.matchAll(/<iframe[^>]+src="([^"]+)"/gi)]
        .map((m) => m[1].match(/(?:embed\/|v=)([a-zA-Z0-9_-]{11})/))
        .filter(Boolean)
        .map((m) => m[1])
    );

    const ids = [];
    const seen = new Set();
    for (const match of html.matchAll(YOUTUBE_URL_RE)) {
      const id = match[1];
      if (!seen.has(id) && !alreadyEmbeddedIds.has(id)) {
        seen.add(id);
        ids.push(id);
      }
    }
    return ids;
  };

  // Detect plain SoundCloud track/set URLs already present in the post body
  // and auto-embed them below the content - even when the author didn't
  // paste a proper <iframe>. Skips any track already embedded via an iframe.
  const SOUNDCLOUD_URL_RE =
    /(?:https?:\/\/)?(?:www\.)?soundcloud\.com\/[\w-]+\/(?:sets\/)?[\w-]+/gi;

  const extractSoundCloudEmbedUrls = (html) => {
    if (!html) return [];

    const alreadyEmbeddedUrls = new Set(
      [...html.matchAll(/<iframe[^>]+src="([^"]+)"/gi)]
        .map((m) => {
          try {
            return decodeURIComponent(
              new URL(m[1], "https://w.soundcloud.com").searchParams.get(
                "url"
              ) || ""
            );
          } catch {
            return "";
          }
        })
        .filter(Boolean)
    );

    const urls = [];
    const seen = new Set();
    for (const match of html.matchAll(SOUNDCLOUD_URL_RE)) {
      const url = match[0];
      if (!seen.has(url) && !alreadyEmbeddedUrls.has(url)) {
        seen.add(url);
        urls.push(url);
      }
    }
    return urls;
  };

  // Posts don't support "@all" broadcast mentions (that's a comment/chat-only
  // feature) - a real "all" username can never exist since it's reserved, so
  // this only lights up @mentions the backend actually resolved.
  const validMentions = Array.isArray(post.mentions)
    ? new Set(post.mentions.map((m) => m.username.toLowerCase()))
    : null;

  const getContentWithReadMore = () => {
    const textContent = activeContent?.replace(/<[^>]*>/g, ""); // Remove HTML tags để đếm text
    const needsTruncation = textContent?.length > maxLength;

    let content;
    if (showFullContent) {
      content = activeContent;
    } else {
      content = truncateHtml(activeContent, maxLength);
    }

    // Wrap iframes in responsive containers
    content = wrapIframes(content);
    content = linkifyMentionsInHtml(content, validMentions);

    if (!needsTruncation) {
      return content;
    }

    const readMoreLink = showFullContent
      ? ' <span class="text-[var(--tw-prose-body)] dark:text-[rgb(209_213_219)] hover:underline text-base font-medium read-more-link cursor-pointer">Thu gọn</span>'
      : ' <span class="text-[var(--tw-prose-body)] dark:text-[rgb(209_213_219)] hover:underline text-base font-medium read-more-link cursor-pointer">Xem thêm</span>';

    return content + readMoreLink;
  };

  // Only build a "Xem nhanh" ToC for the single post view, from the raw content
  // (headings get injected once here so ids match between the ToC and the body).
  const { html: contentWithHeadingIds, headings: tocHeadings } = useMemo(() => {
    if (!single || !activeContent) return { html: activeContent, headings: [] };
    return extractHeadingsAndInjectIds(linkifyMentionsInHtml(activeContent, validMentions));
  }, [single, activeContent, post.mentions]);

  const soundcloudEmbedUrls = useMemo(
    () => extractSoundCloudEmbedUrls(activeContent),
    [activeContent]
  );

  const youtubeEmbedIds = useMemo(
    () => extractYoutubeEmbedIds(activeContent),
    [activeContent]
  );

  // Facebook-style card for the first link in the body - only when the post
  // has no media of its own, which would already fill that space.
  const hasAttachedMedia =
    post.image_urls?.length > 0 ||
    post.video_urls?.length > 0 ||
    post.document_urls?.length > 0;
  const linkPreviewUrl = useMemo(
    () => (hasAttachedMedia ? null : findPreviewableUrlInHtml(activeContent)),
    [hasAttachedMedia, activeContent]
  );

  const handleShare = () => {
    setShowShareModal(true);
  };

  const handleEdit = () => {
    setShowEditModal(true);
  };

  const handleDelete = () => {
    Modal.confirm({
      title: "Xác nhận xóa bài viết",
      content:
        "Bạn có chắc chắn muốn xóa bài viết này không? Hành động này không thể hoàn tác.",
      okText: "Xóa",
      cancelText: "Hủy",
      okType: "danger",
      onOk: async () => {
        try {
          await deletePost(post.id);
          message.success("Đã xóa bài viết");

          triggerRefresh();

          // Refresh points and ranking
          refreshUser();
          if (fetchTopUsers) fetchTopUsers(true);

          router.push("/");
          router.refresh();
        } catch (error) {
          message.error("Có lỗi xảy ra khi xóa bài viết");
        }
      },
    });
  };

  const handleOpenInApp = () => {
    const postSlug = generatePostSlug(post.id, post.title);
    openDeepLink("post", postSlug, {
      onFallback: (storeUrl) => {
        Modal.confirm({
          title: "Mở trong ứng dụng",
          content: "Chưa cài app CBH Youth? Tải về để trải nghiệm tốt hơn!",
          okText: "Tải app",
          cancelText: "Đóng",
          onOk: () => {
            window.open(storeUrl, "_blank");
          },
        });
      },
    });
  };

  const handleOpenVotesModal = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setShowVotesModal(true);
  };

  // "Ẩn bài viết": a per-user feed filter, not a delete - the post stays public
  // and reachable by link, it just stops showing up in this user's feed. The
  // card is swapped for an undo placeholder rather than yanked out of the list,
  // so the undo stays reachable without re-fetching the feed.
  const handleHide = async () => {
    if (!currentUser) {
      message.warning("Bạn cần đăng nhập để ẩn bài viết.");
      return;
    }

    setIsHidden(true);

    try {
      await hidePostApi(post.id);
    } catch (error) {
      setIsHidden(false);
      message.error("Không thể ẩn bài viết. Vui lòng thử lại.");
    }
  };

  const handleUndoHide = async () => {
    setIsHidden(false);

    try {
      await unhidePostApi(post.id);
    } catch (error) {
      setIsHidden(true);
      message.error("Không thể hoàn tác. Vui lòng thử lại.");
    }
  };

  // "Chuyển vào kho lưu trữ" flips the post's own `hidden` column, so it
  // disappears for everyone - feeds, search and other people's view of the
  // author's profile - and only the author still sees it, on their profile
  // and at /my-archives, from where it can be restored.
  const handleArchive = async () => {
    Modal.confirm({
      title: "Chuyển vào kho lưu trữ",
      content:
        "Bài viết sẽ không còn hiển thị với người khác. Bạn có thể khôi phục bất cứ lúc nào trong Kho lưu trữ.",
      okText: "Lưu trữ",
      cancelText: "Hủy",
      onOk: async () => {
        try {
          await archivePostApi(post.id);
          setIsArchived(true);
          message.success("Đã chuyển bài viết vào kho lưu trữ");
          onArchiveChange?.(post.id, true);
          triggerRefresh();
        } catch (error) {
          message.error("Không thể lưu trữ bài viết. Vui lòng thử lại.");
        }
      },
    });
  };

  const handleUnarchive = async () => {
    try {
      await unarchivePostApi(post.id);
      setIsArchived(false);
      message.success("Đã khôi phục bài viết");
      onArchiveChange?.(post.id, false);
      triggerRefresh();
    } catch (error) {
      message.error("Không thể khôi phục bài viết. Vui lòng thử lại.");
    }
  };

  const handleReport = () => {
    if (!currentUser) {
      message.warning("Bạn cần đăng nhập để báo cáo bài viết.");
      return;
    }
    setShowReportModal(true);
  };

  const handleGiftPoints = () => {
    if (!currentUser) {
      message.warning("Bạn cần đăng nhập để tặng điểm.");
      return;
    }
    setShowGiftModal(true);
  };

  const isOwnPost = !!(
    currentUser &&
    (currentUser.username === post.author.username ||
      (post.anonymous && post.is_owner))
  );
  const isAdmin = isStaffRole(currentUser?.role);


  const handleToggleAiTranslate = async () => {
    if (isTranslated) {
      setIsTranslated(false);
      message.info("Đã chuyển về bài viết gốc");
      return;
    }
    if (translatedData) {
      setIsTranslated(true);
      message.success(`Đã hiển thị bản dịch (${getLanguageLabel(translatedData.target_lang)})`);
      return;
    }
    const targetLang = getAiTranslateLanguage();
    setIsTranslating(true);
    const hideToast = message.loading("Đang dịch bài viết bằng Yoyo AI...", 0);
    try {
      const res = await translateTopic(post.id, targetLang);
      hideToast();
      if (res.data?.success && res.data?.translated) {
        setTranslatedData({
          ...res.data.translated,
          target_lang: res.data.target_lang || targetLang,
        });
        setIsTranslated(true);
        message.success(`Đã dịch bài viết sang ${getLanguageLabel(res.data.target_lang || targetLang)}`);
      } else {
        message.error("Không thể dịch bài viết lúc này");
      }
    } catch (err) {
      hideToast();
      message.error(err?.response?.data?.message || "Lỗi dịch bài viết bằng Yoyo AI");
    } finally {
      setIsTranslating(false);
    }
  };

  const menuItems = [
    {
      key: "share",
      label: "Chia sẻ",
      icon: <Share size={16} />,
      onClick: handleShare,
    },
    {
      key: "translate-ai",
      label: isTranslating ? "Đang dịch bằng Yoyo AI..." : isTranslated ? "Xem bài viết gốc" : (translatedData ? "Xem bản dịch Yoyo AI" : "Dịch bằng Yoyo AI"),
      icon: isTranslating ? <Loader2 size={16} className="animate-spin text-emerald-500" /> : <Sparkles size={16} className="text-emerald-500" />,
      disabled: isTranslating,
      onClick: handleToggleAiTranslate,
    },
    // Gifting points to the author: other people's posts only (the server
    // resolves the recipient from the post, so anonymous authors stay hidden).
    ...(currentUser && !isOwnPost
      ? [
          {
            key: "gift-points",
            label: "Tặng điểm cho tác giả",
            icon: <Gift size={16} />,
            onClick: handleGiftPoints,
          },
        ]
      : []),
    // Other people's posts, in the feed only: this just curates your own feed,
    // so there's nothing to hide on your own post or on the post's own page.
    ...(!single && !isOwnPost
      ? [
          {
            key: "hide",
            label: "Ẩn khỏi bảng tin",
            icon: <EyeOff size={16} />,
            onClick: handleHide,
          },
        ]
      : []),
    // Archiving is the author's own (admins can archive anything, like the
    // rest of their menu) and is offered everywhere the post is shown.
    ...(isOwnPost || isAdmin
      ? [
          isArchived
            ? {
                key: "unarchive",
                label: "Khôi phục bài viết",
                icon: <ArchiveRestore size={16} />,
                onClick: handleUnarchive,
              }
            : {
                key: "archive",
                label: "Chuyển vào kho lưu trữ",
                icon: <Archive size={16} />,
                onClick: handleArchive,
              },
        ]
      : []),
    ...(isMobile
      ? [
          {
            key: "open-in-app",
            label: "Mở trong ứng dụng",
            icon: <Smartphone size={16} />,
            onClick: handleOpenInApp,
          },
        ]
      : []),
    {
      key: "report",
      label: "Báo cáo bài viết",
      icon: <Flag size={16} />,
      onClick: handleReport,
    },
  ];

  if (currentUser && (isOwnPost || isAdmin)) {
    menuItems.push({
      key: "edit",
      label: "Chỉnh sửa",
      icon: <Edit size={16} />,
      onClick: handleEdit,
    });
    menuItems.push({
      key: "delete",
      label: "Xóa",
      icon: <Trash size={16} />,
      danger: true,
      onClick: handleDelete,
    });
  }

  if (isHidden) {
    return (
      <div
        className="px-1.5 md:px-0 md:max-w-[775px] mx-auto w-full"
        key={post.id}
      >
        <div className="post-container mb-4 shadow-lg rounded-xl !p-6 bg-white flex items-center justify-between gap-4">
          <div>
            <p className="font-semibold dark:text-neutral-300">
              Đã ẩn bài viết
            </p>
            <p className="text-sm text-gray-500 dark:text-neutral-400">
              Bạn sẽ không thấy bài viết này trên bảng tin nữa.
            </p>
          </div>
          <Button type="link" className="!px-0" onClick={handleUndoHide}>
            Hoàn tác
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div
      className="px-1.5 md:px-0 md:max-w-[775px] mx-auto w-full"
      key={post.id}
    >
      <PostVotesModal
        open={showVotesModal}
        postId={post.id}
        postTitle={post.title}
        onClose={() => setShowVotesModal(false)}
      />
      <SharePostModal
        post={post}
        open={showShareModal}
        onClose={() => setShowShareModal(false)}
      />
      <GiftPointsModal
        post={post}
        open={showGiftModal}
        onClose={() => setShowGiftModal(false)}
      />
      <ReportModal
        open={showReportModal}
        onClose={() => setShowReportModal(false)}
        reportedUserId={post.author?.id}
        topicId={post.id}
        title="Báo cáo bài viết"
      />
      <CreatePostModal
        open={showEditModal}
        onClose={() => setShowEditModal(false)}
        isEditMode={true}
        postData={post}
        onSuccess={() => {
          if (onRefresh) {
            onRefresh();
          } else {
            router.refresh();
          }
          triggerRefresh();
        }}
      />
      <div className="post-container-post post-container mb-4 shadow-lg rounded-xl !p-6 bg-white flex flex-col-reverse md:flex-row">
        <div className="min-w-[72px]">
          <div className="sticky-reaction-bar items-center md:!mt-1 mt-3 gap-x-3 flex md:!flex-col flex-row md:ml-[-20px] text-[13px] font-semibold text-gray-400">
            <Button
              size="small"
              className={`w-8 px-2 rounded-full border-0 ${myVote === 1 ? "text-primary-500" : "text-gray-400"
                }`}
              onClick={() => onVote && onVote(post.id, myVote === 1 ? 0 : 1)}
            >
              <ArrowUpOutline height="26px" width="26px" color="currentColor" />
            </Button>
            <button
              type="button"
              className={`select-none text-lg vote-count ${myVote === 1
                ? "text-primary-500"
                : myVote === -1
                  ? "text-red-600"
                  : "text-gray-400"
                } cursor-pointer rounded px-1 hover:underline focus:outline-none focus:ring-2 focus:ring-primary-400 focus:ring-offset-2`}
              onClick={handleOpenVotesModal}
              aria-label="Xem danh sách người đã vote"
              title="Xem danh sách người đã vote"
            >
              {votesCount}
            </button>
            <ConfigProvider
              theme={{
                components: {
                  Button: {
                    colorPrimaryHover: "#df0909",
                    colorPrimaryActive: "#df0909",
                  },
                },
              }}
            >
              <Button
                size="small"
                className={`w-8 px-2 hover:!text-red-500 hover:!bg-red-50 dark:hover:!bg-[rgba(69,10,10,0.2)] rounded-full border-0
                downvote-button ${myVote === -1 ? "text-red-600" : "text-gray-400"
                  }`}
                onClick={() =>
                  onVote && onVote(post.id, myVote === -1 ? 0 : -1)
                }
              >
                <ArrowDownOutline
                  height="26px"
                  width="26px"
                  color="currentColor"
                />
              </Button>
            </ConfigProvider>
            <Button
              size="small"
              onClick={handleSavePost}
              aria-label={isSaved ? "Bỏ lưu bài viết" : "Lưu bài viết"}
              className={`border-0 rounded-lg w-[33.6px] h-[33.6px] md:mt-3 flex items-center justify-center dark:bg-neutral-500 dark:hover:!bg-neutral-600 ${isSaved
                ? "bg-green-100 hover:!bg-green-200"
                : "bg-[#EAEAEA] hover:!bg-[#e1e2e4]"
                }`}
            >
              <Bookmark
                height="20px"
                width="20px"
                color={isSaved ? "#16a34a" : "#9ca3af"}
              />
            </Button>
            <Button
              size="small"
              onClick={handleShare}
              aria-label="Chia sẻ bài viết"
              title="Chia sẻ bài viết"
              className="w-8 px-2 md:mt-2 rounded-full border-0 text-gray-400"
            >
              <Share size={22} />
            </Button>
            <div className="flex-1"></div>
            {/* Mobile view */}
            <div className="flex-1 flex md:hidden flex-row-reverse items-center text-gray-500">
              <span>
                {(post.view_count || post.views_count || post.views) ?? 0}
              </span>
              <EyeOutline
                height="20px"
                width="20px"
                color={"#9ca3af"}
                className="ml-2 mr-1"
              />
              {!single ? (
                <Link
                  href={
                    "/" +
                    (post.anonymous ? "anonymous" : post.author.username) +
                    "/posts/" +
                    generatePostSlug(post.id, post.title)
                  }
                  className="flex flex-row-reverse items-center"
                >
                  <span className="flex flex-row-reverse items-center">
                    <span>{post.reply_count || post.comments}</span>
                    <ChatboxOutline
                      height="20px"
                      width="20px"
                      color={"#9ca3af"}
                      className="mr-1"
                    />
                  </span>
                </Link>
              ) : (
                <span className="flex flex-row-reverse items-center">
                  <span>{post.reply_count || post.comments}</span>
                  <ChatboxOutline
                    height="20px"
                    width="20px"
                    color={"#9ca3af"}
                    className="mr-1"
                  />
                </span>
              )}
            </div>
          </div>
        </div>
        <div className="flex-1 flex flex-col overflow-hidden break-words">
          <div className="flex justify-between items-start gap-2">
            <div className="flex-1 min-w-0">
              {isArchived && (
                <span className="mb-1 inline-flex items-center gap-1 rounded-full bg-gray-100 px-2 py-0.5 text-[12px] font-medium text-gray-600 dark:bg-neutral-700 dark:text-neutral-300">
                  <Archive size={12} />
                  Đã lưu trữ
                </span>
              )}
              {isTranslated && translatedData && (
                <div className="flex items-center justify-between text-xs px-3 py-1.5 mb-2 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/60 transition-colors">
                  <span className="flex items-center gap-1.5 font-medium">
                    <Sparkles size={13} className="text-emerald-600 dark:text-emerald-400" />
                    Đã dịch bởi Yoyo AI sang {getLanguageLabel(translatedData.target_lang)}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setIsTranslated(false);
                      message.info("Đã chuyển về bài viết gốc");
                    }}
                    className="text-xs font-semibold hover:underline text-emerald-800 dark:text-emerald-200 cursor-pointer ml-2"
                  >
                    Xem bản gốc
                  </button>
                </div>
              )}
              {post.is_ai_generated && (
                <div className="mb-1.5 inline-flex items-center gap-1 rounded-full border border-violet-200 bg-violet-50 px-2.5 py-0.5 text-xs font-medium text-violet-700 dark:border-violet-800/60 dark:bg-violet-950/40 dark:text-violet-300">
                  <Sparkles size={12} className="shrink-0" />
                  <span>Nội dung do AI tạo</span>
                </div>
              )}
              {single ? (
                <h1 className="text-xl font-semibold mb-1 dark:text-neutral-300">
                  {activeTitle || (
                    <span className="text-gray-500">(Chưa có tiêu đề)</span>
                  )}
                </h1>
              ) : (
                <Link
                  href={
                    "/" +
                    (post.anonymous ? "anonymous" : post.author.username) +
                    "/posts/" +
                    generatePostSlug(post.id, post.title)
                  }
                >
                  <h1 className="text-xl font-semibold mb-1 dark:text-neutral-300">
                    {activeTitle || (
                      <span className="text-gray-500">Chưa có tiêu đề</span>
                    )}
                  </h1>
                </Link>
              )}
            </div>
            <div className="pt-1 flex items-center gap-1">
              {isMobile && (
                <button
                  onClick={handleOpenInApp}
                  className="p-1 rounded-full hover:bg-gray-100 dark:hover:bg-neutral-700 text-gray-500 dark:text-neutral-400"
                  title="Mở trong ứng dụng"
                >
                  <Smartphone size={20} />
                </button>
              )}
              <Dropdown
                menu={{ items: menuItems }}
                trigger={["click"]}
                placement="bottomRight"
              >
                <button className="p-1 rounded-full hover:bg-gray-100 dark:hover:bg-neutral-700 text-gray-500 dark:text-neutral-400">
                  <MoreHorizontal size={20} />
                </button>
              </Dropdown>
            </div>
          </div>
          {single && <ArticleToc headings={tocHeadings} />}
          <div
            className="text-base max-w-[600px] overflow-wrap prose mt-[0.75em]"
            dangerouslySetInnerHTML={{
              __html:
                !activeContent || activeContent.trim() === ""
                  ? '<span style="color: #9ca3af;">(Chưa có nội dung)</span>'
                  : sanitizeHtml(
                      rewriteExternalLinksInHtml(
                        single
                          ? wrapIframes(contentWithHeadingIds)
                          : getContentWithReadMore()
                      )
                    ),
            }}
            onClick={(e) => {
              const hashtagEl = e.target.closest(".hashtag-link");
              if (hashtagEl) {
                e.preventDefault();
                router.push(
                  "/search?type=hashtag&q=" +
                    encodeURIComponent(hashtagEl.dataset.hashtag || "")
                );
                return;
              }
              if (!single && e.target.classList.contains("read-more-link")) {
                toggleShowFullContent(e);
              }
            }}
          />

          {youtubeEmbedIds.length > 0 && (
            <div className="prose max-w-[600px]">
              {youtubeEmbedIds.map((id) => (
                <div key={id} className="iframe-wrapper">
                  <iframe
                    src={`https://www.youtube.com/embed/${id}`}
                    title="YouTube video"
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                    allowFullScreen
                  />
                </div>
              ))}
            </div>
          )}

          {soundcloudEmbedUrls.length > 0 && (
            <div className="prose max-w-[600px]">
              {soundcloudEmbedUrls.map((url) => (
                <div key={url} className="h-[166px] mt-2">
                  <iframe
                    src={`https://w.soundcloud.com/player/?url=${encodeURIComponent(
                      url
                    )}&color=%23ff5500&auto_play=false&hide_related=false&show_comments=true&show_user=true&show_reposts=false&show_teaser=true`}
                    title="SoundCloud track"
                    width="100%"
                    height="166"
                    frameBorder="0"
                    allow="autoplay"
                  />
                </div>
              ))}
            </div>
          )}

          {linkPreviewUrl && (
            <LinkPreviewCard url={linkPreviewUrl} className="mt-3" />
          )}

          {post.document_urls && post.document_urls.length > 0 && (
            <div className="flex flex-wrap gap-2 mt-3">
              {post.document_urls?.map((doc, index) => {
                const fileName = doc.split("/").pop();
                const fileNameWithoutExt = fileName
                  .split(".")
                  .slice(0, -1)
                  .join(".");
                const fileExt = fileName.split(".").pop().toLowerCase();
                const iconColor =
                  fileExt === "pdf"
                    ? "text-red-500"
                    : fileExt === "doc" || fileExt === "docx"
                      ? "text-blue-500"
                      : "text-gray-500";

                // Get file size from post.document_sizes if available
                const fileSize =
                  post.document_sizes && post.document_sizes[index]
                    ? (post.document_sizes[index] / (1024 * 1024)).toFixed(2) +
                    " MB"
                    : fileExt.toUpperCase();

                return (
                  <Tooltip key={index} title={fileName}>
                    <a
                      href={doc}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center p-2 bg-gray-100 dark:bg-neutral-700 rounded-lg hover:bg-gray-200 dark:hover:bg-neutral-600 transition-colors"
                      style={{ height: "150px", width: "150px" }}
                    >
                      <div className="flex flex-col items-center justify-center w-full">
                        <svg
                          xmlns="http://www.w3.org/2000/svg"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth={2}
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          className={`h-12 w-12 mb-2 ${iconColor}`}
                        >
                          <path d="M14.5 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7.5L14.5 2z" />
                          <polyline points="14 2 14 8 20 8" />
                        </svg>
                        <span className="text-xs text-center line-clamp-2 w-full px-2 mb-1 dark:text-neutral-300">
                          {fileNameWithoutExt.slice(0, 25)}
                        </span>
                        <span className="text-xs text-gray-500 text-center">
                          {fileSize}
                        </span>
                        <span className="text-xs text-gray-500 text-center">
                          {fileExt.toUpperCase()}
                        </span>
                      </div>
                    </a>
                  </Tooltip>
                );
              })}
            </div>
          )}

          {post.image_urls?.length > 0 && (
            <PhotoCollage
              images={post.image_urls}
              className="mt-3 rounded overflow-hidden"
            />
          )}
          {post.video_urls?.length != 0 && (
            <div className="mt-3 flex flex-col gap-2">
              {post.video_urls?.map((url, index) => (
                <video
                  key={`video-${post.id}-${index}`}
                  src={url}
                  controls
                  playsInline
                  preload="metadata"
                  poster={post.video_thumbnail_urls?.[index] || undefined}
                  // A fixed 16:9 box, so a video the browser can't decode (or
                  // hasn't loaded yet) never collapses into a bare controls
                  // bar that looks like an audio player.
                  className="post-video media-loading aspect-video w-full rounded-lg border dark:!border-neutral-500 max-h-[480px] object-contain"
                />
              ))}
            </div>
          )}
          {/* Pinned to the bottom of the card: the reaction bar beside it can be
              taller than a short post, and the gap belongs above the footer. */}
          <div className="mt-auto">
          <hr className="!my-5 border-t-2" />
          <div className="flex-row flex text-[13px] items-center">
            {post.anonymous ? (
              <>
                <span className="relative flex shrink-0 overflow-hidden rounded-full w-8 h-8">
                  <div className="border rounded-full aspect-square h-full w-full bg-[#e9f1e9] dark:bg-[#1d281b] dark:!border-gray-500 flex items-center justify-center">
                    <span className="text-lg font-bold text-primary-500 dark:text-gray-300">
                      ?
                    </span>
                  </div>
                </span>
                <span className="text-gray-500 hidden md:block ml-2">
                  Đăng bởi
                </span>
                <span className="flex flex-row items-center ml-2 md:ml-1 text-[#319527] font-bold">
                  Người dùng ẩn danh
                </span>
              </>
            ) : (
              <>
                <Link href={"/" + post.author.username} className="flex shrink-0">
                  <UserAvatar
                    username={post.author.username}
                    theme={post.author.profile_theme}
                    className="w-8 h-8"
                    imgClassName="border"
                  />
                </Link>
                <span className="text-gray-500 hidden md:block ml-2 shrink-0">
                  Đăng bởi
                </span>
                {/* One line: the name truncates, icon / tick / tier badge and the date never wrap. */}
                <Link
                  className="flex min-w-0 items-center ml-2 md:ml-1 text-[#319527] hover:text-[#319527] font-bold hover:underline"
                  href={"/" + post.author.username}
                >
                  <UserName
                    name={
                      post.author?.profile_name ||
                      post.author.profile?.profile_name ||
                      post.author.username
                    }
                    theme={post.author.profile_theme}
                    verified={
                      !!post.author.verified ||
                      post.author?.profile?.verified === true ||
                      post.author?.profile?.verified === "1"
                    }
                    tier={post.author?.member_tier}
                  />
                    {post.moderation_status === "pending" && (
                      <span className="ml-1 shrink-0 text-[11px] font-medium text-amber-600 dark:text-amber-400">
                        (đang chờ kiểm duyệt)
                      </span>
                    )}
                </Link>
              </>
            )}
            <span className="mb-2 ml-0.5 text-sm text-gray-500 shrink-0">.</span>
            <span className="ml-0.5 text-gray-500 shrink-0">
              {post.created_at_human || post.created_at || post.time}
              {post.is_edited && (
                <span className="ml-1 text-xs text-gray-400 dark:text-neutral-500">(Đã sửa)</span>
              )}
            </span>
            {/* Desktop view */}
            <div className="flex-1 flex-row-reverse items-center text-gray-500 hidden md:flex">
              <span>
                {(post.view_count || post.views_count || post.views) ?? 0}
              </span>
              <EyeOutline
                height="20px"
                width="20px"
                color={"#9ca3af"}
                className="ml-2 mr-1"
              />
              {!single ? (
                <Link
                  href={
                    "/" +
                    (post.anonymous ? "anonymous" : post.author.username) +
                    "/posts/" +
                    generatePostSlug(post.id, post.title)
                  }
                  className="flex flex-row-reverse items-center"
                >
                  <span>{post.reply_count || post.comments}</span>
                  <ChatboxOutline
                    height="20px"
                    width="20px"
                    color={"#9ca3af"}
                    className="mr-1"
                  />
                </Link>
              ) : (
                <span className="flex flex-row-reverse items-center">
                  <span>{post.reply_count || post.comments}</span>
                  <ChatboxOutline
                    height="20px"
                    width="20px"
                    color={"#9ca3af"}
                    className="mr-1"
                  />
                </span>
              )}
            </div>
          </div>
          </div>
        </div>
      </div>
    </div>
  );
}
