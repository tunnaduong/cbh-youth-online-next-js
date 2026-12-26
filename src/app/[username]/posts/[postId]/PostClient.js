"use client";

import { useState, useEffect, useRef } from "react";
import { compressMediaForUpload } from "@/utils/mediaCompression";
import { useAuthContext, useTopUsersContext } from "@/contexts/Support";
import { useForumData } from "@/contexts/ForumDataContext";
import {
  getPostDetail,
  votePost,
  commentPost,
  updateComment,
  destroyComment,
} from "@/app/Api";
import { CommentInput } from "@/components/forum/CommentInput";
import Comment from "@/components/forum/Comment";
import EmptyCommentsState from "@/components/forum/EmptyCommentsState";
import RelatedPosts from "@/components/forum/RelatedPosts";
import PostItem from "@/components/forum/PostItem";
import NativeBanner from "@/components/ads/NativeBanner";
import ManagedAd from "@/components/ads/ManagedAd";
import { message } from "antd";
import Link from "next/link";
import Lottie from "@/components/ui/Lottie";
import refreshAnimation from "@/assets/refresh.json";
import { notFound } from "next/navigation";
import { useRouter } from "@bprogress/next/app";
import { generatePostSlug } from "@/utils/slugify";
import { registerView } from "@/app/Api";
import useOwnProfileTheme from "@/hooks/useOwnProfileTheme";

// Helper function to extract numeric ID from postId (e.g., "399873567-giveaway" -> "399873567")
const extractNumericId = (postId) => {
  if (postId == null) return "";
  const str = String(postId);
  const match = str.match(/^(\d+)/);
  return match ? match[1] : str;
};

const escapeHtml = (text) =>
  String(text || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/\n/g, "<br>");

// Yoyo AI may be answering any comment in the tree (including a nested reply).
const hasAiThinkingComment = (comments) =>
  Array.isArray(comments) &&
  comments.some(
    (comment) =>
      comment?.ai_thinking === true ||
      hasAiThinkingComment(comment?.replies)
  );

export default function PostClient({ params, initialPost = null }) {
  const routePostId = params?.postId ?? params?.value?.postId ?? "";
  const routeUsername = params?.username ?? params?.value?.username ?? "";
  const { currentUser, loggedIn, refreshUser } = useAuthContext();
  const ownTheme = useOwnProfileTheme(currentUser);
  const { fetchTopUsers } = useTopUsersContext();
  const [post, setPost] = useState(initialPost);
  const [comments, setComments] = useState(initialPost?.comments || []);
  const [loading, setLoading] = useState(!initialPost);
  const [error, setError] = useState(null);
  const router = useRouter();
  const hasScrolledToHashRef = useRef("");
  const [locationHash, setLocationHash] = useState("");

  useEffect(() => {
    if (typeof window === "undefined") return undefined;
    const updateHash = () => setLocationHash(window.location.hash);
    updateHash();
    window.addEventListener("hashchange", updateHash);
    return () => window.removeEventListener("hashchange", updateHash);
  }, []);

  const getTopicId = () =>
    post?.post?.id != null
      ? String(post.post.id)
      : extractNumericId(routePostId);

  const pollTopicId = getTopicId();
  const anyAiThinking = hasAiThinkingComment(comments);

  // While Yoyo AI is answering a comment, poll until the reply replaces the
  // "thinking" line, so every viewer sees the answer without refreshing.
  useEffect(() => {
    if (!anyAiThinking || !pollTopicId) return undefined;
    let cancelled = false;
    let attempts = 0;
    const interval = setInterval(async () => {
      attempts += 1;
      if (attempts > 40) {
        clearInterval(interval);
        return;
      }
      try {
        const response = await getPostDetail(pollTopicId);
        if (cancelled || !response?.data) return;
        if (response.data.comments) setComments(response.data.comments);
        if (response.data.post) setPost(response.data);
      } catch (err) {
        // Transient network errors: keep polling until the attempt cap.
      }
    }, 2500);
    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [anyAiThinking, pollTopicId]);

  // Track view immediately when post detail page loads (only once)
  const trackView = async () => {
    try {
      const postId = getTopicId();
      if (!postId) return;
      const response = await registerView(postId);
      console.log(response.data);
    } catch (error) {
      console.warn("Error tracking view:", error);
    }
  };

  useEffect(() => {
    trackView();
  }, []); // Empty dependency array - only run once on mount

  // Use context data for caching
  const {
    postDetails,
    postComments,
    postDataLoading,
    postDataError,
    fetchPostDetail,
  } = useForumData();

  // Fetch post detail and comments (only if no initial data)
  useEffect(() => {
    // If we have initial data, don't fetch
    if (initialPost) {
      setLoading(false);
      return;
    }

    const fetchPostData = async () => {
      try {
        setLoading(true);
        setError(null);

        const numericId = extractNumericId(routePostId);

        // First try to get from context cache
        if (postDetails[numericId]) {
          const cachedData = postDetails[numericId];
          setPost(cachedData);
          setComments(postComments[numericId] || []);

          // Check if the current URL slug matches the correct slug
          if (cachedData && cachedData.post) {
            const correctSlug = generatePostSlug(
              cachedData.post.id,
              cachedData.post.title
            );
            const currentSlug = routePostId;

            // Determine correct username
            const correctUsername = cachedData.post.anonymous
              ? "anonymous"
              : cachedData.post.author.username;

            // If the current slug or username doesn't match, redirect
            if (
              currentSlug !== correctSlug ||
              routeUsername !== correctUsername
            ) {
              const correctUrl = `/${correctUsername}/posts/${correctSlug}`;
              router.replace(correctUrl);
              return;
            }
          }

          setLoading(false);
          return;
        }

        // If not in cache, fetch from API with authentication
        const response = await getPostDetail(numericId);
        const data = response.data;
        setPost(data);
        setComments(data.comments || []);

        // Check if the current URL slug matches the correct slug
        if (data && data.post) {
          const correctSlug = generatePostSlug(data.post.id, data.post.title);
          const currentSlug = routePostId;

          // Determine correct username
          const correctUsername = data.post.anonymous
            ? "anonymous"
            : data.post.author.username;

          // If the current slug or username doesn't match, redirect
          if (
            currentSlug !== correctSlug ||
            routeUsername !== correctUsername
          ) {
            const correctUrl = `/${correctUsername}/posts/${correctSlug}`;
            router.replace(correctUrl);
            return;
          }
        }
      } catch (err) {
        setError(err.message || "Có lỗi xảy ra khi tải bài viết");
        message.error("Có lỗi xảy ra khi tải bài viết");
      } finally {
        setLoading(false);
      }
    };

    if (routePostId) {
      fetchPostData();
    }

    console.log(post);
  }, [routePostId, routeUsername, postDetails, postComments, fetchPostDetail, initialPost]);

  useEffect(() => {
    if (typeof window === "undefined") {
      return;
    }

    const hash = locationHash || window.location.hash;
    if (!hash || !hash.startsWith("#comment-")) {
      return;
    }
    if (hasScrolledToHashRef.current === hash) return;

    const scrollToHashTarget = () => {
      const targetElement = document.querySelector(hash);
      if (!targetElement) {
        return false;
      }

      hasScrolledToHashRef.current = hash;

      const NAVBAR_OFFSET = 90;
      const targetPosition =
        targetElement.getBoundingClientRect().top + window.scrollY - NAVBAR_OFFSET;

      window.scrollTo({
        top: targetPosition > 0 ? targetPosition : 0,
        behavior: "smooth",
      });

      return true;
    };

    if (scrollToHashTarget()) {
      return;
    }

    let attempts = 0;
    const maxAttempts = 10;
    const intervalId = setInterval(() => {
      attempts += 1;
      if (scrollToHashTarget() || attempts >= maxAttempts) {
        clearInterval(intervalId);
      }
    }, 200);

    return () => clearInterval(intervalId);
  }, [comments, locationHash]);

  // Helper function to get time display
  const getTimeDisplay = (comment) => {
    if (comment.created_at) {
      const now = new Date();
      const commentTime = new Date(comment.created_at);
      const diffInMinutes = Math.floor((now - commentTime) / (1000 * 60));

      if (diffInMinutes < 1) return "Vừa xong";
      if (diffInMinutes < 60) return `${diffInMinutes} phút trước`;
      if (diffInMinutes < 1440)
        return `${Math.floor(diffInMinutes / 60)} giờ trước`;
      return `${Math.floor(diffInMinutes / 1440)} ngày trước`;
    }
    return "Không rõ thời gian";
  };

  // Handle comment editing
  const handleEditComment = async (commentId, newContent) => {
    // Store original comments for rollback
    const originalComments = [...comments];

    // Optimistically update comment immediately with plain text
    setComments((prevComments) => {
      const updateCommentInTree = (comments) => {
        return comments.map((comment) => {
          if (comment.id === commentId) {
            return {
              ...comment,
              comment: newContent, // Show plain text immediately
              content: newContent, // Show plain text immediately
              isOptimistic: true, // Mark as optimistic update
            };
          }
          if (comment.replies && comment.replies.length > 0) {
            return {
              ...comment,
              replies: updateCommentInTree(comment.replies),
            };
          }
          return comment;
        });
      };
      return updateCommentInTree(prevComments);
    });

    try {
      const response = await updateComment(commentId, { comment: newContent });

      // Replace optimistic update with server response (includes processed HTML)
      setComments((prevComments) => {
        const updateCommentInTree = (comments) => {
          return comments.map((comment) => {
            if (comment.id === commentId) {
              return {
                ...comment,
                comment: response.data.comment, // Server's processed HTML for display
                content: response.data.content, // Server's raw markdown for editing
                mentions: response.data?.mentions ?? comment.mentions ?? [], // Keep mentions up-to-date
                updated_at: response.data.created_at,
                ai_thinking: response.data?.ai_thinking ?? false,
                isOptimistic: false, // Remove optimistic flag
              };
            }
            if (comment.replies && comment.replies.length > 0) {
              return {
                ...comment,
                replies: updateCommentInTree(comment.replies),
              };
            }
            return comment;
          });
        };
        return updateCommentInTree(prevComments);
      });
      message.success("Bình luận đã được cập nhật thành công");
    } catch (error) {
      // Rollback to original state on error
      setComments(originalComments);
      message.error("Có lỗi xảy ra khi cập nhật bình luận. Vui lòng thử lại.");
      console.error("Comment update error:", error);
    }
  };

  // Handle adding replies
  const handleReplyToComment = async (
    parentId,
    content,
    isAnonymous = false,
    images = []
  ) => {
    if (!currentUser) {
      message.error("Bạn cần đăng nhập để trả lời bình luận");
      router.push(
        "/login?continue=" + encodeURIComponent(window.location.href)
      );
      return;
    }

    const topicId = getTopicId();
    const originalComments = comments;

    // Optimistically add reply to UI
    const newReply = {
      id: Date.now().toString(),
      comment: content ? escapeHtml(content) : "",
      content: content,
      image_urls: images.map((f) => URL.createObjectURL(f)),
      topic_id: topicId,
      is_anonymous: isAnonymous,
      author: isAnonymous
        ? {
          username: "Người dùng ẩn danh",
          profile_name: "Người dùng ẩn danh",
        }
        : {
          username: currentUser?.username,
          profile_name: currentUser?.profile_name || currentUser?.username,
          // Own appearance, so the comment looks right before the server answers.
          profile_theme: ownTheme,
        },
      created_at: "vài giây trước",
      votes: [],
      replies: [],
      isPending: true,
    };

    let level2ParentId = null;

    const addReplyToComment = (comments, level = 1, parentLevel2Id = null) => {
      return comments.map((comment) => {
        // Found the target comment
        if (comment.id === parentId) {
          if (level >= 3) {
            // Store level 2 parent ID when target is at level 3 or deeper
            level2ParentId = parentLevel2Id;
            return comment;
          }

          // Normal case: add as child
          return {
            ...comment,
            replies: [...(comment.replies || []), newReply],
          };
        }

        // Search in replies
        if (comment.replies && comment.replies.length > 0) {
          // Check if target is in direct children (level 2)
          const directChild = comment.replies.find(
            (reply) => reply.id === parentId
          );
          if (directChild && level === 1) {
            // Target is at level 2, add normally
            return {
              ...comment,
              replies: comment.replies.map((reply) =>
                reply.id === parentId
                  ? { ...reply, replies: [...(reply.replies || []), newReply] }
                  : reply
              ),
            };
          }

          // Check if target is in grandchildren (level 3)
          const hasLevel3Target = comment.replies.some(
            (reply) =>
              reply.replies && reply.replies.some((r) => r.id === parentId)
          );

          if (hasLevel3Target && level === 1) {
            // Target is at level 3, add as sibling at level 3 (sandwich ordering)
            return {
              ...comment,
              replies: comment.replies.map((reply) => {
                if (
                  reply.replies &&
                  reply.replies.some((r) => r.id === parentId)
                ) {
                  level2ParentId = reply.id;
                  const targetSibling = reply.replies.find((r) => r.id === parentId);
                  const replyWithTarget = {
                    ...newReply,
                    target_comment_id: parentId,
                    target_author: targetSibling?.author ?? null,
                  };
                  // Insert right after the targeted sibling
                  const idx = reply.replies.findIndex((r) => r.id === parentId);
                  const newReplies = [...reply.replies];
                  newReplies.splice(idx + 1, 0, replyWithTarget);
                  return { ...reply, replies: newReplies };
                }
                return reply;
              }),
            };
          }

          // Continue searching deeper
          return {
            ...comment,
            replies: addReplyToComment(
              comment.replies,
              level + 1,
              level === 1 ? comment.id : parentLevel2Id
            ),
          };
        }

        return comment;
      });
    };

    const updatedComments = addReplyToComment(comments);
    setComments(updatedComments);

    // API
    try {
      let payload;
      if (images.length > 0) {
        const fd = new FormData();
        if (content) fd.append("comment", content);
        fd.append("replying_to", parentId);
        fd.append("topic_id", topicId);
        fd.append("is_anonymous", isAnonymous ? "1" : "0");
        for (let i = 0; i < images.length; i++) {
          fd.append(`images[${i}]`, await compressMediaForUpload(images[i]));
        }
        payload = fd;
      } else {
        payload = {
          comment: content,
          replying_to: parentId,
          topic_id: topicId,
          is_anonymous: isAnonymous,
        };
      }

      const response = await commentPost(topicId, payload);

      // Update the comment with real data from API response
      const realComment = {
        ...newReply,
        id: response.data.id,
        comment: response.data?.comment ?? "",
        content: response.data?.content ?? "",
        mentions: response.data?.mentions ?? [],
        image_urls: response.data?.image_urls ?? [],
        created_at: response.data.created_at,
        isPending: false,
        is_owner: response.data?.is_owner ?? true,
        ai_thinking: response.data?.ai_thinking ?? false,
        author: response.data?.author ?? newReply.author,
        target_comment_id: response.data?.target_comment_id ?? newReply.target_comment_id ?? null,
        target_author: response.data?.target_author ?? newReply.target_author ?? null,
      };

      setComments((prevComments) => {
        // Tìm và thay thế comment bằng cách tìm comment có cùng temp ID và isPending
        const updateCommentInTree = (comments) => {
          return comments.map((comment) => {
            if (comment.id === newReply.id && comment.isPending) {
              return realComment;
            }
            if (comment.replies) {
              return {
                ...comment,
                replies: updateCommentInTree(comment.replies),
              };
            }
            return comment;
          });
        };

        return updateCommentInTree(prevComments);
      });
      if (response.data?.moderation?.status === "pending") {
        message.warning(
          response.data.moderation.message ||
            "Bình luận của bạn đang chờ kiểm duyệt.",
          6
        );
      } else {
        message.success("Đã trả lời bình luận thành công");
      }

      // Refresh points and ranking
      refreshUser();
      if (fetchTopUsers) fetchTopUsers(true);
    } catch (error) {
      // Rollback on error
      setComments(originalComments);
      message.error(
        // A 422 from AI moderation carries the rejection reason - show it
        // instead of a generic failure, so the user knows what to change.
        error.response?.data?.message ||
          "Có lỗi xảy ra khi trả lời bình luận. Vui lòng thử lại."
      );
      console.error("Comment reply error:", error);
    }
  };

  const handleSubmitComment = async (content, isAnonymous = false, images = []) => {
    if (!currentUser) {
      message.error("Bạn cần đăng nhập để bình luận");
      router.push(
        "/login?continue=" + encodeURIComponent(window.location.href)
      );
      return;
    }

    const topicId = getTopicId();

    // Tạo comment placeholder ngay lập tức
    const placeholderId = Date.now().toString();
    const placeholderComment = {
      id: placeholderId,
      comment: content ? escapeHtml(content) : "",
      content: content,
      image_urls: images.map((f) => URL.createObjectURL(f)),
      topic_id: topicId,
      is_anonymous: isAnonymous,
      author: isAnonymous
        ? {
          username: "Người dùng ẩn danh",
          profile_name: "Người dùng ẩn danh",
        }
        : {
          username: currentUser?.username,
          profile_name: currentUser?.profile_name || currentUser?.username,
          // Own appearance, so the comment looks right before the server answers.
          profile_theme: ownTheme,
        },
      created_at: "vài giây trước",
      votes: [],
      replies: [],
      isPending: true,
    };

    // Thêm placeholder vào đầu danh sách comments
    setComments((prev) => [placeholderComment, ...prev]);

    try {
      const fd = new FormData();
      if (content) fd.append("comment", content);
      fd.append("topic_id", topicId);
      fd.append("is_anonymous", isAnonymous ? "1" : "0");
      // Compressed here, before upload (the API no longer does it).
      for (let i = 0; i < images.length; i++) {
        fd.append(`images[${i}]`, await compressMediaForUpload(images[i]));
      }
      const response = await commentPost(topicId, fd);

      const realComment = {
        id: response.data?.id ?? Date.now(),
        comment: response.data?.comment ?? "", // HTML for display
        content: response.data?.content ?? "", // Raw markdown for editing
        mentions: response.data?.mentions ?? [], // Needed for mention-tag rendering
        image_urls: response.data?.image_urls ?? [],
        topic_id: topicId,
        is_anonymous: response.data?.is_anonymous ?? false,
        is_owner: response.data?.is_owner ?? true, // New comment is always owned by creator
        author: response.data?.author ?? {
          username: isAnonymous ? "Người dùng ẩn danh" : currentUser?.username,
          profile_name: isAnonymous
            ? "Người dùng ẩn danh"
            : currentUser?.profile_name || currentUser?.username,
          verified: currentUser?.verified ?? false, // Add verified status
          profile_theme: isAnonymous ? null : ownTheme,
        },
        created_at: response.data?.created_at ?? "vài giây trước",
        votes: response.data?.votes ?? [],
        replies: [],
        isPending: false,
        ai_thinking: response.data?.ai_thinking ?? false,
      };

      setComments((prev) => {
        const updated = prev.map((comment) =>
          comment.id === placeholderId && comment.isPending
            ? realComment
            : comment
        );
        return updated;
      });

      if (response.data?.moderation?.status === "pending") {
        message.warning(
          response.data.moderation.message ||
            "Bình luận của bạn đang chờ kiểm duyệt.",
          6
        );
      } else {
        message.success("Bình luận đã được đăng thành công");
      }

      // Refresh points and ranking
      refreshUser();
      if (fetchTopUsers) fetchTopUsers(true);
    } catch (error) {
      // Xóa placeholder khi có lỗi
      setComments((prev) =>
        prev.filter(
          (comment) => !(comment.id === placeholderId && comment.isPending)
        )
      );
      message.error(
        // A 422 from AI moderation carries the rejection reason - show it
        // instead of a generic failure, so the user knows what to change.
        error.response?.data?.message ||
          "Có lỗi xảy ra khi đăng bình luận. Vui lòng thử lại."
      );
      console.error("Comment submission error:", error);
    }
  };

  const handleDeleteComment = async (commentId) => {
    // Store original comments for rollback
    const originalComments = [...comments];

    // Find the comment to delete and its parent
    let commentToDelete = null;
    let parentCommentId = null;

    const findCommentAndParent = (comments, parentId = null) => {
      for (const comment of comments) {
        if (comment.id === commentId) {
          commentToDelete = comment;
          parentCommentId = parentId;
          return true;
        }
        if (comment.replies && comment.replies.length > 0) {
          if (findCommentAndParent(comment.replies, comment.id)) {
            return true;
          }
        }
      }
      return false;
    };

    findCommentAndParent(comments);

    if (!commentToDelete) {
      message.error("Không tìm thấy bình luận cần xóa");
      return;
    }

    // Get only direct children (not all descendants)
    // We only promote direct children by 1 level, keeping nested structure intact
    const directChildren = (commentToDelete.replies || []).map((child) => ({
      ...child,
      deleted_parent_username: commentToDelete.is_anonymous
        ? "Người dùng ẩn danh"
        : commentToDelete.author.profile_name ||
        commentToDelete.author.username,
    }));

    // Get username of the deleted comment for notification
    const deletedCommentUsername = commentToDelete.is_anonymous
      ? "Người dùng ẩn danh"
      : commentToDelete.author.profile_name || commentToDelete.author.username;

    // Optimistically remove comment from UI and promote direct children by 1 level
    const removeCommentAndPromoteChildren = (comments) => {
      return comments
        .map((comment) => {
          // If this is the comment to delete, remove it
          if (comment.id === commentId) {
            return null; // Mark for removal
          }

          // Process replies if any
          let updatedReplies = [];
          if (comment.replies && comment.replies.length > 0) {
            updatedReplies = removeCommentAndPromoteChildren(comment.replies);
            updatedReplies = updatedReplies.filter((reply) => reply !== null);
          }

          // If this is the parent of the deleted comment, attach its direct children
          // Make sure not to add duplicates - only add if not already present
          if (comment.id === parentCommentId && directChildren.length > 0) {
            // Get existing reply IDs to avoid duplicates
            const existingReplyIds = new Set(
              updatedReplies.map((reply) => reply.id)
            );
            // Only add direct children that are not already in the replies
            const newChildren = directChildren.filter(
              (child) => !existingReplyIds.has(child.id)
            );
            updatedReplies = updatedReplies.concat(newChildren);
          }

          return {
            ...comment,
            replies: updatedReplies,
          };
        })
        .filter((comment) => comment !== null);
    };

    let updatedComments = removeCommentAndPromoteChildren(comments);

    // If deleting a level 1 comment (no parent), promote its direct children to level 1
    if (parentCommentId === null && directChildren.length > 0) {
      // Remove the deleted comment from top level
      updatedComments = updatedComments.filter(
        (comment) => comment && comment.id !== commentId
      );
      // Add direct children as top-level comments (promoted by 1 level)
      // Keep their nested structure intact
      updatedComments = updatedComments.concat(directChildren);
    }

    setComments(updatedComments);

    try {
      await destroyComment(commentId);
      message.success("Bình luận đã được xóa thành công");

      // Refresh points and ranking
      refreshUser();
      if (fetchTopUsers) fetchTopUsers(true);
    } catch (error) {
      // Revert the optimistic update on error
      setComments(originalComments);
      setComments(originalComments);
      message.error("Có lỗi xảy ra khi xóa bình luận. Vui lòng thử lại.");
      console.error("Comment delete error:", error);
    }
  };

  const handleRefreshPost = async () => {
    try {
      const numericId = getTopicId();
      if (!numericId) return;
      const response = await getPostDetail(numericId);
      const data = response.data;
      setPost(data);
      if (data.comments) setComments(data.comments);
    } catch (err) {
      console.error("Refresh failed", err);
    }
  };

  const handleVote = async (postId, value) => {
    if (!currentUser) {
      router.push(
        "/login?continue=" + encodeURIComponent(window.location.href)
      );
      message.error("Bạn cần đăng nhập để thực hiện hành động này");
      return;
    }

    // Store original state for rollback
    const originalPost = post;

    setPost((prev) => {
      // Kiểm tra user đã vote chưa
      let existingVote = prev.post.votes.find(
        (v) => v.username === currentUser?.username
      );
      let newVotes;

      if (existingVote) {
        if (existingVote.vote_value === value) {
          // Ấn lại -> bỏ vote
          newVotes = prev.post.votes.filter(
            (v) => v.username !== currentUser?.username
          );
        } else {
          // Đổi hướng vote
          newVotes = prev.post.votes.map((v) =>
            v.username === currentUser?.username
              ? { ...v, vote_value: value }
              : v
          );
        }
      } else {
        // Thêm vote mới
        newVotes = [
          ...prev.post.votes,
          { username: currentUser?.username, vote_value: value },
        ];
      }

      return { ...prev, post: { ...prev.post, votes: newVotes } };
    });

    try {
      // Call the vote API
      await votePost(postId, { vote_value: value });

      // Refresh points and ranking
      refreshUser();
      if (fetchTopUsers) fetchTopUsers(true);
    } catch (error) {
      // Rollback on error
      setPost(originalPost);
      message.error("Có lỗi xảy ra khi vote. Vui lòng thử lại.");
      console.error("Vote error:", error);
    }
  };

  if (loading || postDataLoading) {
    return (
      <div className="px-1 min-h-[calc(100vh-68px)] flex items-center justify-center">
        <div className="text-center">
          <Lottie
            animationData={refreshAnimation}
            loop={true}
            style={{ width: 80, height: 80 }}
            className="mx-auto mb-4"
          />
          <p className="dark:text-neutral-300">Đang tải bài viết...</p>
        </div>
      </div>
    );
  }

  if (error || postDataError || !post) {
    notFound();
  }

  return (
    <div className="px-1 xl:min-h-screen pt-6">
      <PostItem post={post.post} single={true} onVote={handleVote} onRefresh={handleRefreshPost} />
      <div className="px-1.5 md:px-0 md:max-w-[775px] mx-auto w-full my-4">
        <ManagedAd placement="post-bottom" fallback={<NativeBanner />} />
      </div>
      <div className="px-1.5 md:px-0 md:max-w-[775px] mx-auto w-full mb-4">
        <div className="shadow !mb-4 long-shadow h-min rounded-lg bg-white post-comment-container overflow-clip">
          <div className="flex flex-col space-y-1.5 p-6 text-xl -mb-4 dark:text-neutral-300 font-semibold max-w-sm overflow-hidden whitespace-nowrap overflow-ellipsis">
            Bình luận
          </div>
          <div className="p-6 pt-2 pb-0 relative">
            {!loggedIn ? (
              <div className="text-base dark:text-neutral-300">
                <Link
                  className="text-green-600 hover:text-green-600"
                  href={
                    "/login?continue=" +
                    (typeof window !== "undefined"
                      ? encodeURIComponent(window.location.href)
                      : "/")
                  }
                >
                  Đăng nhập
                </Link>{" "}
                để bình luận và tham gia thảo luận cùng cộng đồng.
              </div>
            ) : (
              <CommentInput onSubmit={handleSubmitComment} />
            )}
            <div className="pb-6 pt-2">
              {!Array.isArray(comments) || comments.length === 0 ? (
                <EmptyCommentsState />
              ) : (
                comments.map((comment) => (
                  <div key={comment.id} className="mt-6">
                    <Comment
                      comment={comment}
                      level={0}
                      onEdit={handleEditComment}
                      onReply={handleReplyToComment}
                      onDelete={handleDeleteComment}
                      userAvatar={`${process.env.NEXT_PUBLIC_API_URL}/v1.0/users/${currentUser?.username}/avatar`}
                      getTimeDisplay={getTimeDisplay}
                      parentConnectorHovered={false}
                    />
                  </div>
                ))
              )}
            </div>
            <div className="absolute bottom-0 left-0 w-full h-6 bg-white dark:bg-[#3c3c3c]"></div>
          </div>
        </div>
        <RelatedPosts postId={post.post.id} />
      </div>
    </div>
  );
}
