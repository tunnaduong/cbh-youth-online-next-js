"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { useAuthContext, useTopUsersContext } from "@/contexts/Support";
// // import { usePage, router } from "@inertiajs/react"; // TODO: Replace with Next.js equivalent // TODO: Replace with Next.js equivalent
import { Button, ConfigProvider, Input, message, Dropdown, Modal, Image } from "antd";
import { voteOnComment, destroyCommentVote } from "@/app/Api";
import {
  MessageCircle,
  Edit,
  Check,
  X,
  Share,
  MoreHorizontal,
  ChevronDown,
  ChevronRight,
} from "lucide-react";
import { FaEdit, FaEye } from "react-icons/fa";
import { IoArrowUpSharp, IoArrowDownSharp } from "react-icons/io5";
import { CommentInput } from "./CommentInput";
import CommentVotesModal from "./CommentVotesModal";
import { useRouter } from "@bprogress/next/app";
import UserName from "@/components/profile/UserName";
import UserAvatar from "@/components/profile/UserAvatar";
import MarkdownRenderer from "../ui/MarkdownRenderer";
import { linkifyMentionsInHtml } from "@/utils/mentionRender";
import { rewriteExternalLinksInHtml } from "@/utils/externalLink";
import { sanitizeHtml } from "@/utils/htmlSanitizer";
import AiThinkingIndicator from "./AiThinkingIndicator";

export default function Comment({
  comment,
  level = 0,
  onEdit,
  onReply,
  onDelete,
  userAvatar,
  getTimeDisplay,
  isLast,
  parentConnectorHovered,
}) {
  const { currentUser, refreshUser } = useAuthContext();
  const { fetchTopUsers } = useTopUsersContext();
  const [isEditing, setIsEditing] = useState(false);
  const [editContent, setEditContent] = useState(comment.content || "");
  const [isPreviewMode, setIsPreviewMode] = useState(false);
  const [isReplying, setIsReplying] = useState(false);
  const [isConnectorHovered, setIsConnectorHovered] = useState(false);
  const [isCollapsed, setIsCollapsed] = useState(false);
  const [localVotes, setLocalVotes] = useState(comment.votes || []);
  const [votesModalOpen, setVotesModalOpen] = useState(false);

  const handleOpenVotesModal = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setVotesModalOpen(true);
  };
  const router = useRouter();

  const handleSaveEdit = async () => {
    if (comment.isPending) return;

    try {
      // Call parent callback to handle the API call and state update
      if (onEdit) {
        await onEdit(comment.id, editContent);
      }

      setIsEditing(false);
    } catch (error) {
      console.error("Error updating comment:", error);
      message.error("Có lỗi xảy ra khi cập nhật bình luận. Vui lòng thử lại.");
    }
  };

  const handleCancelEdit = () => {
    // Use raw markdown/text for editing, not HTML
    setEditContent(comment.content || "");
    setIsEditing(false);
    setIsPreviewMode(false);
  };

  const handleTogglePreview = () => {
    setIsPreviewMode(!isPreviewMode);
  };

  const handleSubmitReply = (content, isAnonymous = false, images = []) => {
    if (comment.isPending) return;
    if (onReply) {
      onReply(comment.id, content, isAnonymous, images);
    }
    setIsReplying(false);
  };

  const handleCancelReply = () => {
    setIsReplying(false);
  };

  const handleVote = async (voteValue) => {
    if (comment.isPending) return;
    if (!currentUser) {
      message.error("Bạn cần đăng nhập để thực hiện hành động này");
      router.push(
        "/login?continue=" + encodeURIComponent(window.location.href)
      );
      return;
    }

    const username = currentUser.username;
    const existingVote = localVotes.find((vote) => vote.username === username);

    // Optimistically update the UI
    let newVotes = [...localVotes];

    if (existingVote) {
      if (existingVote.vote_value === voteValue) {
        // User is undoing their vote
        newVotes = localVotes.filter((vote) => vote.username !== username);
      } else {
        // User is changing their vote
        newVotes = localVotes.map((vote) =>
          vote.username === username ? { ...vote, vote_value: voteValue } : vote
        );
      }
    } else {
      // User is voting for the first time
      newVotes = [...localVotes, { username, vote_value: voteValue }];
    }

    setLocalVotes(newVotes);

    try {
      if (existingVote && existingVote.vote_value === voteValue) {
        // User is undoing their vote - remove the vote
        await destroyCommentVote(comment.id);
      } else {
        // User is voting or changing their vote
        await voteOnComment(comment.id, { vote_value: voteValue });
      }

      // Refresh points and ranking
      refreshUser();
      if (fetchTopUsers) fetchTopUsers(true);
    } catch (error) {
      // Revert the optimistic update on error
      setLocalVotes(localVotes);
      message.error("Có lỗi xảy ra khi vote bình luận. Vui lòng thử lại.");
      console.error("Error voting on comment:", error);
    }
  };

  const voteCount = localVotes
    ? localVotes.reduce((acc, vote) => acc + vote.vote_value, 0)
    : 0;

  const userVote = currentUser
    ? localVotes.find((vote) => vote.username === currentUser.username)
    : null;

  const userVoteValue = userVote ? userVote.vote_value : 0;

  const CollapseIcon = () => (
    <ChevronDown className="w-4 h-4 dark:text-neutral-300" />
  );

  const ExpandIcon = () => (
    <ChevronRight className="w-4 h-4 dark:text-neutral-300" />
  );

  const UpvoteIcon = () => <IoArrowUpSharp size={16} />;
  const DownvoteIcon = () => <IoArrowDownSharp size={16} />;

  const canDelete =
    !!currentUser &&
    (comment.is_owner === true ||
      (comment.is_owner === undefined &&
        currentUser.id === comment.author.id)) &&
    !comment.isPending;

  const confirmDelete = () => {
    if (!currentUser) {
      message.error("Bạn cần đăng nhập để thực hiện hành động này");
      router.push(
        "/login?continue=" + encodeURIComponent(window.location.href)
      );
      return;
    }
    if (!canDelete) return;

    Modal.confirm({
      title: "Xác nhận xóa bình luận",
      content: "Bạn có chắc chắn muốn xóa bình luận này không?",
      okText: "Xóa",
      cancelText: "Hủy",
      okType: "danger",
      onOk: () => {
        if (onDelete) onDelete(comment.id);
      },
    });
  };

  const menuItems = [
    {
      key: "delete",
      label: "Xóa bình luận",
      danger: true,
      onClick: confirmDelete,
    },
  ];

  const commentDomId = comment?.id ? `comment-${comment.id}` : undefined;

  const [isHighlighted, setIsHighlighted] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined" || !commentDomId) return;

    const tryHighlight = () => {
      if (window.location.hash === `#${commentDomId}`) {
        setIsHighlighted(true);
        setTimeout(() => setIsHighlighted(false), 2500);
      }
    };

    tryHighlight();
    window.addEventListener("hashchange", tryHighlight);
    return () => window.removeEventListener("hashchange", tryHighlight);
  }, [commentDomId]);

  return (
    <div
      className={`relative transition-colors duration-700 rounded ${isHighlighted ? "bg-yellow-100 dark:bg-yellow-900/30" : ""}`}
      id={commentDomId}
    >
      <CommentVotesModal
        open={votesModalOpen}
        commentId={comment.id}
        onClose={() => setVotesModalOpen(false)}
      />
      {/* Reddit-style curved connector lines for nested comments */}
      {comment.replies?.length > 0 && !isCollapsed && (
        <div
          className={`absolute ${isConnectorHovered
              ? "bg-black dark:!bg-white"
              : "bg-gray-200 dark:!bg-gray-600"
            }`}
          style={{
            left: "20px",
            top: "40px",
            height: "100%",
            width: "1px",
          }}
          onMouseEnter={() => setIsConnectorHovered(true)}
          onMouseLeave={() => setIsConnectorHovered(false)}
        />
      )}

      {level > 0 && (
        <div className="absolute" style={{ left: "-12px", top: "7px" }}>
          {/* Curved connector like Reddit */}
          <div
            className={`box-border h-md border-0 border-tone-4 border-solid border-b-[1px] cursor-pointer w-[12px] border-s-[1px] rounded-es-[12px] ${parentConnectorHovered
                ? "border-black dark:!border-white"
                : "border-gray-200 dark:!border-gray-600"
              }`}
            style={{ height: "14px" }}
          />
        </div>
      )}

      {isLast && (
        <div
          className="absolute bg-background"
          style={{ left: "-12px", top: "12px", height: "128%", width: "1px" }}
        />
      )}

      {/* Comment content */}
      <div className={"mb-4"}>
        <div className="flex gap-3">
          {/* Avatar or Collapse Button */}
          <div className="flex-shrink-0">
            {isCollapsed ? (
              <div
                className="w-10 h-10 rounded-full bg-white dark:!bg-[#3C3C3C] flex items-center justify-center cursor-pointer border border-gray-200 dark:!border-gray-600"
                onClick={() => setIsCollapsed(!isCollapsed)}
              >
                <ExpandIcon />
              </div>
            ) : comment.is_anonymous ? (
              <div className="w-10 h-10 rounded-full bg-[#e9f1e9] dark:bg-[#1d281b] flex items-center justify-center border border-gray-200">
                <span className="text-2xl text-primary-500 dark:text-neutral-300 font-medium">?</span>
              </div>
            ) : (
              <Link href={`/${comment.author.username}`} className="flex">
                <UserAvatar
                  username={comment.author.username}
                  theme={comment.author.profile_theme}
                  alt={`${comment.author.profile_name}'s avatar`}
                  className="w-10 h-10"
                  imgClassName="border border-gray-200"
                />
              </Link>
            )}
          </div>

          {/* Comment text or edit form */}
          <div className="flex-1 min-w-0" style={{ paddingTop: "8px" }}>
            {/* Header */}
            {/* One line: the name truncates; icon, tick, tier badge and the date never wrap. */}
            <div className="flex min-w-0 items-center gap-2 mb-2">
              {comment.is_anonymous ? (
                <span className="min-w-0 truncate text-sm font-medium text-gray-900 dark:text-gray-100">
                  Người dùng ẩn danh
                </span>
              ) : (
                <Link href={`/${comment.author.username}`} className="flex min-w-0 items-center">
                  <UserName
                    name={comment.author.profile_name || comment.author.username}
                    theme={comment.author.profile_theme}
                    verified={!!comment.author.verified}
                    tier={comment.author?.member_tier}
                    nameClassName="dark:text-white"
                  />
                  {comment.moderation_status === "pending" && (
                    <span className="ml-1 shrink-0 text-[11px] font-medium text-amber-600 dark:text-amber-400">
                      (đang chờ kiểm duyệt)
                    </span>
                  )}
                </Link>
              )}
              <span className="text-gray-400 shrink-0">•</span>
              <span className="text-gray-500 dark:!text-gray-400 text-sm shrink-0">
                {comment.created_at}
                {(comment.is_edited !== undefined
                  ? comment.is_edited
                  : comment.updated_at && comment.updated_at !== comment.created_at) && (
                  <span className="ml-1 text-xs text-gray-400 dark:text-neutral-500">(Đã sửa)</span>
                )}
              </span>
            </div>

            {/* Comment text or edit form */}
            {isEditing ? (
              <div className="space-y-2 mb-3">
                {isPreviewMode ? (
                  <div className="min-h-[60px] p-2 text-sm bg-gray-50 dark:bg-gray-800 rounded border">
                    <MarkdownRenderer content={editContent} />
                  </div>
                ) : (
                  <Input.TextArea
                    value={editContent}
                    onChange={(e) => setEditContent(e.target.value)}
                    className="w-full min-h-[60px] p-2 text-sm"
                    placeholder="Sửa bình luận của bạn..."
                  />
                )}
                <div className="flex gap-2">
                  <Button
                    size="small"
                    type="primary"
                    onClick={handleSaveEdit}
                    className="flex items-center gap-1"
                  >
                    <Check className="w-3 h-3" />
                    Lưu
                  </Button>
                  <Button
                    size="small"
                    onClick={handleCancelEdit}
                    className="flex items-center gap-1"
                  >
                    <X className="w-3 h-3" />
                    Hủy
                  </Button>
                  <Button
                    size="small"
                    onClick={handleTogglePreview}
                    className={`flex items-center gap-1 ${isPreviewMode
                        ? "bg-primary-100 dark:bg-primary-900 text-primary-600 dark:text-primary-300"
                        : ""
                      }`}
                  >
                    {isPreviewMode ? (
                      <FaEdit className="w-3 h-3" />
                    ) : (
                      <FaEye className="w-3 h-3" />
                    )}

                    {isPreviewMode ? "Chỉnh sửa" : "Xem trước"}
                  </Button>
                </div>
              </div>
            ) : (
              !isCollapsed && (
                <div className="relative">
                  {/* Sandwich indicator: show which level-3 comment this is replying to */}
                  {comment.target_author && !isCollapsed && (
                    <div className="mb-2 text-xs text-gray-400 dark:text-gray-500 flex items-center gap-1">
                      <span>↩</span>
                      <Link href={`/${comment.target_author.username}`} className="font-medium text-blue-500 hover:underline">
                        {comment.target_author.profile_name || comment.target_author.username}
                      </Link>
                    </div>
                  )}
                  {/* Show notification if parent comment was deleted - at the top of comment */}
                  {comment.deleted_parent_username && !isCollapsed && (
                    <div className="mb-2 px-3 py-2 bg-gray-100 dark:bg-gray-800 rounded-md border border-gray-200 dark:border-gray-700">
                      <span className="text-sm text-gray-600 dark:text-gray-400">
                        Bình luận mà{" "}
                        <span className="font-medium">
                          {comment.author.profile_name ||
                            comment.author.username}
                        </span>{" "}
                        đang phản hồi đã bị xóa
                      </span>
                    </div>
                  )}
                  {comment.comment && (
                    <div
                      className="text-gray-700 dark:text-gray-300 text-sm mb-1 prose custom-prose markdown-preview dark:prose-invert flex flex-col"
                      dangerouslySetInnerHTML={{ __html: sanitizeHtml(rewriteExternalLinksInHtml(linkifyMentionsInHtml(
                        comment.comment,
                        Array.isArray(comment.mentions)
                          ? new Set(comment.mentions.map((m) => m.username.toLowerCase()))
                          : null,
                        { allowBroadcastMention: true, enableAiCommands: true }
                      ))) }}
                    />
                  )}
                  {comment.image_urls?.length > 0 && (
                    <Image.PreviewGroup>
                      <div className="flex flex-wrap gap-2 mt-1 mb-2">
                        {comment.image_urls.map((url, idx) => (
                          <Image
                            key={idx}
                            src={url}
                            alt={`Ảnh ${idx + 1}`}
                            rootClassName="rounded-lg overflow-hidden border dark:border-neutral-600"
                            className="max-h-48 max-w-[200px] object-cover cursor-pointer transition-[filter] duration-200 hover:brightness-90"
                            placeholder={<div className="media-loading h-32 w-40" />}
                            preview={{ mask: false }}
                          />
                        ))}
                      </div>
                    </Image.PreviewGroup>
                  )}
                  {/* Show optimistic update indicator */}
                  {comment.isOptimistic && (
                    <div className="absolute top-0 right-0 bg-blue-100 dark:bg-blue-900 text-blue-600 dark:text-blue-300 text-xs px-2 py-1 rounded-full">
                      Đang cập nhật...
                    </div>
                  )}
                  {comment.ai_thinking && !isCollapsed && (
                    <AiThinkingIndicator className="mt-2" />
                  )}
                </div>
              )
            )}

            {/* Actions */}
            {!isCollapsed && !comment.isPending && (
              <div
                className="flex items-center gap-1 relative"
                style={{ marginLeft: "-10px" }}
              >
                {comment.replies?.length > 0 && (
                  <div
                    className="absolute cursor-pointer z-10"
                    style={{ left: "-31px", top: "8px" }}
                    onClick={() => setIsCollapsed(!isCollapsed)}
                  >
                    <div className="bg-white dark:!bg-[#3C3C3C] rounded-full border border-gray-200 dark:!border-gray-600">
                      <CollapseIcon />
                    </div>
                  </div>
                )}

                {/* Vote buttons */}
                <Button
                  size="small"
                  className={`h-8 px-2 rounded-full border-0 ${userVoteValue === 1
                      ? "text-primary-500"
                      : "text-gray-500 hover:!text-primary-500"
                    }`}
                  onClick={() => handleVote(1)}
                >
                  <UpvoteIcon />
                </Button>
                <button
                  type="button"
                  className={`text-xs font-medium min-w-[1rem] text-center cursor-pointer rounded px-1 hover:underline focus:outline-none ${userVoteValue === 1
                      ? "text-primary-500"
                      : userVoteValue === -1
                        ? "text-red-600"
                        : "text-gray-500 dark:!text-gray-400"
                    }`}
                  onClick={handleOpenVotesModal}
                  aria-label="Xem danh sách người đã vote"
                  title="Xem danh sách người đã vote"
                >
                  {voteCount}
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
                    className={`h-8 px-2 text-gray-500 hover:!text-red-500 hover:!bg-red-50 dark:hover:!bg-[rgba(69,10,10,0.2)] rounded-full
                    border-0 ${userVoteValue === -1
                        ? "text-red-600"
                        : "text-gray-500 hover:!text-red-500"
                      }`}
                    onClick={() => handleVote(-1)}
                  >
                    <DownvoteIcon />
                  </Button>
                </ConfigProvider>

                {/* Action buttons */}
                <Button
                  size="small"
                  className="h-8 px-2 text-xs text-gray-500 dark:!text-gray-400 hover:text-gray-700 border-0 rounded-full"
                  onClick={() => {
                    if (!currentUser) {
                      message.error(
                        "Bạn cần đăng nhập để thực hiện hành động này"
                      );
                      router.push(
                        "/login?continue=" +
                        encodeURIComponent(window.location.href)
                      );
                    } else {
                      setIsReplying(!isReplying);
                    }
                  }}
                >
                  <MessageCircle className="w-4 h-4" />
                  <span className="hidden sm:inline">Trả lời</span>
                </Button>
                {currentUser &&
                  (comment.is_owner === true ||
                    (comment.is_owner === undefined &&
                      currentUser.id === comment.author.id)) && (
                    <Button
                      size="small"
                      className="h-8 px-2 text-xs text-gray-500 dark:!text-gray-400 hover:text-gray-700 border-0 rounded-full"
                      onClick={() => {
                        // Use raw markdown/text for editing, not HTML
                        setEditContent(comment.content || "");
                        setIsEditing(!isEditing);
                      }}
                    >
                      <Edit className="w-4 h-4" />
                    </Button>
                  )}
                {canDelete && (
                  <Dropdown
                    menu={{ items: menuItems }}
                    trigger={["click"]}
                    placement="bottomLeft"
                  >
                    <Button
                      size="small"
                      className="h-8 px-2 text-xs text-gray-500 dark:!text-gray-400 hover:text-gray-700 border-0 rounded-full"
                    >
                      <MoreHorizontal className="w-4 h-4" />
                    </Button>
                  </Dropdown>
                )}
              </div>
            )}

            {/* Reply Input */}
            {isReplying && !isCollapsed && !comment.isPending && (
              <div className="mt-4">
                <CommentInput
                  placeholder="Nhập trả lời của bạn..."
                  onSubmit={handleSubmitReply}
                  userAvatar={userAvatar}
                  onCancel={handleCancelReply}
                  focus={isReplying}
                />
              </div>
            )}

            {/* Pending state helper text */}
            {comment.isPending && !isCollapsed && (
              <div className="text-sm text-gray-400 mt-2">Đang viết...</div>
            )}
          </div>
        </div>
      </div>

      {/* Nested Replies */}
      {comment.replies?.length > 0 && !isCollapsed && (
        <div className="ml-8 space-y-0">
          {comment.replies.map((reply, index) => (
            <Comment
              key={reply.id}
              comment={reply}
              isReply={true}
              level={level + 1}
              onEdit={onEdit}
              onReply={onReply}
              onDelete={onDelete}
              userAvatar={userAvatar}
              getTimeDisplay={getTimeDisplay}
              isLast={index === comment.replies.length - 1}
              parentConnectorHovered={isConnectorHovered}
            />
          ))}
        </div>
      )}
    </div>
  );
}
