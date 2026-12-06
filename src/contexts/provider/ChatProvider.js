"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { compressMediaForUpload } from "@/utils/mediaCompression";
import PropTypes from "prop-types";
import ChatContext from "../ChatContext";
import {
  getConversations,
  getMessages,
  sendMessage as sendMessageApi,
  sendMessageWithFile as sendMessageWithFileApi,
  markAsRead as markAsReadApi,
  createPrivateConversation,
  reactToMessage as reactToMessageApi,
  removeMessageReaction as removeMessageReactionApi,
} from "@/app/Api";
import { useAuthContext } from "../Support";
import {
  unsubscribeFromPushNotifications,
  formatSubscriptionForServer,
  subscribeToPushNotifications as subscribePush,
  getPushSubscription,
} from "@/utils/pushNotifications";
import {
  subscribeToPushNotifications as subscribePushApi,
  unsubscribeFromPushNotifications as unsubscribePushApi,
} from "@/app/Api";
import { getEcho, disconnectEcho } from "@/lib/echo";

const TYPING_THROTTLE_MS = 2000;
const TYPING_EXPIRY_MS = 4000;

const ChatProvider = ({ children }) => {
  const { loggedIn, currentUser } = useAuthContext();
  const [isOpen, setIsOpen] = useState(false);
  const [isMinimized, setIsMinimized] = useState(false);
  const [conversations, setConversations] = useState([]);
  const [selectedConversationId, setSelectedConversationId] = useState(null);
  const [messages, setMessages] = useState({}); // { conversationId: [messages] }
  const [loading, setLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [typingUsers, setTypingUsers] = useState({}); // { conversationId: { [userId]: { userId, isAi } } }
  const [highlightMessageId, setHighlightMessageId] = useState(null);

  const previousConversationsRef = useRef([]); // Track previous conversations to detect new messages
  const notificationPermissionRequestedRef = useRef(false);
  const pushSubscriptionRef = useRef(null); // Track push subscription
  const subscriptionSentToServerRef = useRef(false); // Track if subscription has been sent to server

  // Realtime (Reverb/Echo) plumbing
  const channelsRef = useRef({}); // { conversationId: Echo presence channel }
  const typingTimeoutsRef = useRef({}); // { conversationId: { [userId]: auto-clear timer } }
  const aiStreamTimeoutsRef = useRef({}); // { [tempMessageId]: auto-clear timer }
  const typingLastSentRef = useRef({}); // { conversationId: timestamp of last whisper sent }
  const isOpenRef = useRef(isOpen);
  const isMinimizedRef = useRef(isMinimized);
  const selectedConversationIdRef = useRef(selectedConversationId);
  const loadConversationsRef = useRef(null);
  const loadMessagesRef = useRef(null);
  const markAsReadRef = useRef(null);

  useEffect(() => {
    isOpenRef.current = isOpen;
  }, [isOpen]);
  useEffect(() => {
    isMinimizedRef.current = isMinimized;
  }, [isMinimized]);
  useEffect(() => {
    selectedConversationIdRef.current = selectedConversationId;
  }, [selectedConversationId]);

  // Check for new messages and show notifications
  const checkForNewMessages = useCallback(
    (newConversations, isOpen, isMinimized, selectedConversationId) => {
      if (!Array.isArray(newConversations) || newConversations.length === 0) {
        return;
      }

      if (typeof window === "undefined" || !("Notification" in window)) {
        console.log("[ChatProvider] Browser doesn't support notifications");
        return;
      }

      // Don't show notification if permission is not granted
      if (Notification.permission !== "granted") {
        console.log(
          "[ChatProvider] Notification permission not granted:",
          Notification.permission
        );
        return;
      }

      const previousConversations = previousConversationsRef.current;

      newConversations.forEach((conversation) => {
        // Find previous conversation
        const previousConversation = previousConversations.find(
          (c) => c.id === conversation.id
        );

        // Skip if no latest_message at all
        if (!conversation.latest_message) {
          // If we had a message before but now don't, skip
          return;
        }

        // Skip if latest_message doesn't have created_at (used for comparison)
        if (!conversation.latest_message.created_at) {
          console.log(
            "[ChatProvider] Latest message has no created_at:",
            conversation.latest_message
          );
          return;
        }

        // Check if there's a new message
        // We need previous conversation to exist AND have a latest_message to compare
        // Since API doesn't return message id in latest_message, we compare created_at
        const hasNewMessage =
          previousConversation &&
          previousConversation.latest_message &&
          previousConversation.latest_message.created_at &&
          previousConversation.latest_message.created_at !==
            conversation.latest_message.created_at;

        if (hasNewMessage) {
          const message = conversation.latest_message;

          // Don't show notification if message is from current user
          if (message.is_myself) {
            console.log("[ChatProvider] Skipping notification - own message");
            return;
          }

          // Don't show notification if this conversation is currently selected and chat is open
          if (
            isOpen &&
            !isMinimized &&
            selectedConversationId === conversation.id
          ) {
            console.log(
              "[ChatProvider] Skipping notification - conversation is open"
            );
            return;
          }

          // Get sender name - API returns sender as string (username or guest_name)
          // For private conversations, get name from participants
          const senderName = message.is_myself
            ? "Bạn"
            : conversation.type === "group"
            ? typeof message.sender === "string"
              ? message.sender
              : message.sender?.profile_name ||
                message.sender?.username ||
                "Người dùng"
            : conversation.display_name ||
              conversation.participants?.[0]?.profile_name ||
              conversation.participants?.[0]?.username ||
              "Người dùng";
          const conversationName =
            conversation.type === "group"
              ? conversation.name || "Nhóm"
              : conversation.display_name ||
                conversation.participants?.[0]?.profile_name ||
                conversation.participants?.[0]?.username ||
                "Người dùng";

          // Get message preview
          const messagePreview =
            message.content?.length > 50
              ? message.content.substring(0, 50) + "..."
              : message.content || "";

          // Get avatar URL: the group's own avatar for groups, otherwise the
          // other participant's avatar for 1-on-1 conversations.
          const avatarUrl =
            conversation.type === "group"
              ? conversation.avatar_url || "/images/placeholder-user.jpg"
              : conversation.display_avatar_url ||
                conversation.participants?.[0]?.avatar_url ||
                "/images/placeholder-user.jpg";

          console.log("[ChatProvider] Showing notification for:", {
            senderName,
            conversationName,
            messagePreview,
          });

          try {
            const notification = new Notification(
              conversation.type === "group"
                ? `${senderName} trong ${conversationName}`
                : senderName,
              {
                body: messagePreview,
                icon: avatarUrl,
                tag: `chat-${conversation.id}-${message.created_at}`, // Prevent duplicate notifications
                requireInteraction: false,
                silent: false,
              }
            );

            console.log("[ChatProvider] Notification created:", notification);

            // Close notification after 5 seconds
            setTimeout(() => {
              notification.close();
            }, 5000);

            // Handle click on notification
            notification.onclick = () => {
              window.focus();
              notification.close();
            };
          } catch (error) {
            console.error("[ChatProvider] Error showing notification:", error);
          }
        } else {
          // Log for debugging - but only if we have a previous conversation to compare
          if (previousConversation && previousConversation.latest_message) {
            console.log("[ChatProvider] No new message detected", {
              conversationId: conversation.id,
              previousMessageCreatedAt:
                previousConversation.latest_message.created_at,
              currentMessageCreatedAt: conversation.latest_message?.created_at,
              messagesMatch:
                previousConversation.latest_message.created_at ===
                conversation.latest_message?.created_at,
            });
          } else if (!previousConversation) {
            // First time seeing this conversation - initialize for future comparisons
            console.log(
              "[ChatProvider] First time seeing conversation:",
              conversation.id,
              "latest_message created_at:",
              conversation.latest_message?.created_at || "none"
            );
          }
        }
      });

      // Update previous conversations - deep clone to preserve message created_at
      previousConversationsRef.current = newConversations.map((c) => {
        const cloned = {
          ...c,
          latest_message: c.latest_message
            ? {
                ...c.latest_message,
                created_at: c.latest_message.created_at,
                content: c.latest_message.content,
                is_myself: c.latest_message.is_myself,
              }
            : null,
        };
        return cloned;
      });

      // Debug: Log what we're storing
      console.log(
        "[ChatProvider] Updated previous conversations:",
        previousConversationsRef.current.map((c) => ({
          id: c.id,
          latest_message_created_at: c.latest_message?.created_at,
        }))
      );
    },
    []
  );

  // Load conversations - called on mount/login and whenever a realtime chat event arrives
  const loadConversations = useCallback(async () => {
    if (!loggedIn) return;

    try {
      const response = await getConversations();
      const data = response?.data || response;
      if (Array.isArray(data)) {
        // Check for new messages before updating state
        checkForNewMessages(data, isOpen, isMinimized, selectedConversationId);
        setConversations(data);
      }
    } catch (error) {
      console.error("[ChatProvider] Error loading conversations:", error);
    }
  }, [
    loggedIn,
    isOpen,
    isMinimized,
    selectedConversationId,
    checkForNewMessages,
  ]);

  // getMessages()'s page 1 is always the newest page (see the backend's
  // offset math), so anything already in `existing` that ISN'T in the fresh
  // page-1 result must be older history loaded from a later page - keep it
  // instead of dropping it. Without this, re-fetching just page 1 (as every
  // realtime "something changed, refresh" handler below does) wholesale
  // replaced the whole message list, throwing away any older pages the user
  // had already scrolled up to load.
  const mergeLatestPage = (existing = [], freshPage1 = []) => {
    const freshIds = new Set(freshPage1.map((m) => m.id));
    const preservedOlder = existing.filter((m) => !freshIds.has(m.id));
    return [...preservedOlder, ...freshPage1];
  };

  // Load messages for a conversation - called on selection and whenever a realtime chat event arrives
  const loadMessages = useCallback(
    async (conversationId, page = 1, append = false) => {
      if (!loggedIn || !conversationId) return { messages: [], pagination: {} };

      try {
        const response = await getMessages(conversationId, page);
        const responseData = response?.data || response;

        let messagesData = [];
        let paginationInfo = {};

        if (Array.isArray(responseData)) {
          messagesData = responseData;
        } else if (responseData?.data && Array.isArray(responseData.data)) {
          messagesData = responseData.data;
          const hasMore =
            typeof responseData.has_more_pages === "boolean"
              ? responseData.has_more_pages
              : (responseData.current_page < responseData.last_page || !!responseData.next_page_url);
          paginationInfo = {
            current_page: responseData.current_page,
            has_more_pages: hasMore,
            last_page: responseData.last_page,
          };
        }

        setMessages((prev) => ({
          ...prev,
          [conversationId]: append
            ? [...messagesData, ...(prev[conversationId] || [])]
            : messagesData,
        }));

        return { messages: messagesData, pagination: paginationInfo };
      } catch (error) {
        console.error("[ChatProvider] Error loading messages:", error);
        return { messages: [], pagination: {} };
      }
    },
    [loggedIn]
  );

  // Send message
  const sendMessage = useCallback(
    async (conversationId, content, type = "text", replyToMessageId = null) => {
      if (!loggedIn || !conversationId || !content?.trim()) return;

      setSending(true);
      try {
        const payload = { content: content.trim(), type };
        if (replyToMessageId) payload.reply_to_message_id = replyToMessageId;
        const response = await sendMessageApi(conversationId, payload);

        const messageData = response?.data || response;

        // Add message to local state immediately
        setMessages((prev) => ({
          ...prev,
          [conversationId]: [...(prev[conversationId] || []), messageData],
        }));

        // Reload messages to get the latest (without pagination for polling)
        const result = await loadMessages(conversationId);
        if (result && result.messages) {
          setMessages((prev) => ({
            ...prev,
            [conversationId]: mergeLatestPage(prev[conversationId], result.messages),
          }));
        }

        return messageData;
      } catch (error) {
        console.error("[ChatProvider] Error sending message:", error);
        throw error;
      } finally {
        setSending(false);
      }
    },
    [loggedIn, loadMessages]
  );

  // Send an image/file attachment message. `fileOrFiles` is either a single
  // File (the common case, unchanged behavior) or an array of 2-10 Files
  // (multi image/video attachments), as selected via the chat attach picker.
  const sendFileMessage = useCallback(
    async (conversationId, fileOrFiles) => {
      if (!loggedIn || !conversationId || !fileOrFiles) return;
      const files = Array.isArray(fileOrFiles) ? fileOrFiles : [fileOrFiles];
      if (files.length === 0) return;
      const file = files[0];

      // Some file pickers (mobile "Files" providers, certain Windows dialogs) leave
      // file.type blank or generic instead of a proper image/* or video/* MIME, which
      // would otherwise mislabel real images/videos as generic files forever (the
      // server just persists whatever type we tell it). Fall back to the filename
      // extension in that case.
      const IMAGE_EXTENSION_RE = /\.(png|jpe?g|gif|webp|bmp|svg|heic|heif)$/i;
      const VIDEO_EXTENSION_RE = /\.(mp4|mov|avi|webm|mkv)$/i;
      const isImage =
        file.type?.startsWith("image/") ||
        (!file.type && IMAGE_EXTENSION_RE.test(file.name || ""));
      const isVideo =
        !isImage &&
        (file.type?.startsWith("video/") ||
          (!file.type && VIDEO_EXTENSION_RE.test(file.name || "")));
      const type = isImage ? "image" : isVideo ? "video" : "file";
      const tempId = `temp-${Date.now()}`;
      const localUrls =
        isImage || isVideo ? files.map((f) => URL.createObjectURL(f)) : [];

      const optimisticMessage = {
        id: tempId,
        content: file.name,
        type,
        file_url: localUrls[0] || null,
        file_urls: localUrls.length > 1 ? localUrls : null,
        file_name: file.name,
        file_size: file.size,
        is_myself: true,
        is_sending: true,
        upload_progress: 0,
        created_at: new Date().toISOString(),
        read_at: null,
        // Kept so a failed upload can be retried without re-picking the file.
        _retryFiles: files,
      };

      setMessages((prev) => ({
        ...prev,
        [conversationId]: [...(prev[conversationId] || []), optimisticMessage],
      }));

      setSending(true);
      let didFail = false;
      try {
        // Photos and videos are compressed here, before upload (the API no
        // longer does it); a video shows a "Đang nén video..." notice.
        const uploads = [];
        for (const original of files) {
          uploads.push(await compressMediaForUpload(original));
        }

        const formData = new FormData();
        if (uploads.length > 1) {
          uploads.forEach((f) => formData.append("files[]", f));
        } else {
          formData.append("file", uploads[0]);
        }
        formData.append("type", type);
        formData.append("content", file.name);

        const response = await sendMessageWithFileApi(conversationId, formData, {
          // Large documents/videos can take a while over slow connections; the
          // default axios timeout is 0 (none), but some browsers/proxies still
          // abort long-idle requests, so give uploads generous headroom instead
          // of inheriting a short default meant for regular JSON requests.
          timeout: 10 * 60 * 1000,
          onUploadProgress: (progressEvent) => {
            const total = progressEvent.total;
            if (!total) return;
            const percent = Math.round((progressEvent.loaded * 100) / total);
            setMessages((prev) => ({
              ...prev,
              [conversationId]: (prev[conversationId] || []).map((m) =>
                m.id === tempId ? { ...m, upload_progress: percent } : m
              ),
            }));
          },
        });
        const messageData = response?.data || response;

        setMessages((prev) => ({
          ...prev,
          [conversationId]: (prev[conversationId] || []).map((m) =>
            m.id === tempId ? messageData : m
          ),
        }));

        return messageData;
      } catch (error) {
        console.error("[ChatProvider] Error sending file message:", error);

        // Previously the optimistic bubble was just removed on failure, which
        // for a large file looks like "progress hit 100% then vanished" with
        // no explanation. Keep it visible and mark it failed instead so the
        // user knows the upload didn't go through and can retry.
        const status = error?.response?.status;
        const serverMessage = error?.response?.data?.message;
        let failReason = serverMessage;
        if (!failReason) {
          if (status === 413) {
            failReason = "Tệp quá lớn, vượt quá giới hạn cho phép của máy chủ";
          } else if (error?.code === "ECONNABORTED") {
            failReason = "Quá thời gian tải lên, vui lòng thử lại";
          } else if (!error?.response) {
            failReason = "Mất kết nối mạng trong khi tải lên";
          } else {
            failReason = "Gửi tệp thất bại, vui lòng thử lại";
          }
        }

        setMessages((prev) => ({
          ...prev,
          [conversationId]: (prev[conversationId] || []).map((m) =>
            m.id === tempId
              ? { ...m, is_sending: false, is_failed: true, fail_reason: failReason }
              : m
          ),
        }));
        error.chatFailReason = failReason;
        // Keep the object URLs alive so the failed bubble still shows the
        // image/video preview instead of a broken thumbnail.
        didFail = true;
        throw error;
      } finally {
        if (!didFail) {
          localUrls.forEach((u) => URL.revokeObjectURL(u));
        }
        setSending(false);
      }
    },
    [loggedIn]
  );

  // Patch a single message's reactions summary in local state.
  const patchMessageReactions = useCallback((conversationId, messageId, reactions) => {
    setMessages((prev) => {
      const list = prev[conversationId];
      if (!list) return prev;
      return {
        ...prev,
        [conversationId]: list.map((m) =>
          String(m.id) === String(messageId) ? { ...m, reactions } : m
        ),
      };
    });
  }, []);

  // React to a message with one of the fixed reaction types (like/love/haha/wow/sad/angry).
  const reactToMessage = useCallback(
    async (conversationId, messageId, reactionType) => {
      if (!loggedIn || !conversationId || !messageId || !reactionType) return;

      try {
        const response = await reactToMessageApi(messageId, reactionType);
        const data = response?.data || response;
        if (data?.reactions) {
          patchMessageReactions(conversationId, messageId, data.reactions);
        }
        return data;
      } catch (error) {
        console.error("[ChatProvider] Error reacting to message:", error);
        throw error;
      }
    },
    [loggedIn, patchMessageReactions]
  );

  // Remove the current user's reaction from a message.
  const removeMessageReaction = useCallback(
    async (conversationId, messageId) => {
      if (!loggedIn || !conversationId || !messageId) return;

      try {
        const response = await removeMessageReactionApi(messageId);
        const data = response?.data || response;
        if (data?.reactions) {
          patchMessageReactions(conversationId, messageId, data.reactions);
        }
        return data;
      } catch (error) {
        console.error("[ChatProvider] Error removing message reaction:", error);
        throw error;
      }
    },
    [loggedIn, patchMessageReactions]
  );

  // Mark conversation as read
  const markAsRead = useCallback(
    async (conversationId) => {
      if (!loggedIn || !conversationId) return;

      try {
        await markAsReadApi(conversationId);
        // Update conversations to clear unread count
        await loadConversations();
      } catch (error) {
        console.error("[ChatProvider] Error marking as read:", error);
      }
    },
    [loggedIn, loadConversations]
  );

  useEffect(() => {
    loadConversationsRef.current = loadConversations;
  }, [loadConversations]);
  useEffect(() => {
    loadMessagesRef.current = loadMessages;
  }, [loadMessages]);
  useEffect(() => {
    markAsReadRef.current = markAsRead;
  }, [markAsRead]);

  const handleAiStream = useCallback((conversationId, data) => {
    if (!data?.stream_id || !data?.user_id) return;
    const streamId = String(data.stream_id);
    const tempId = `ai-stream-${streamId}`;
    const timers = aiStreamTimeoutsRef.current;

    // The stream's own "done" event is the normal end. This timer is the
    // fallback: if it is lost (socket dropped mid-answer) the "Đang tạo..."
    // bubble must not stay on screen forever.
    clearTimeout(timers[tempId]);
    if (!data.done) {
      timers[tempId] = setTimeout(() => {
        delete timers[tempId];
        setMessages((prev) => {
          const current = prev[conversationId] || [];
          if (!current.some((m) => m.id === tempId)) return prev;
          return { ...prev, [conversationId]: current.filter((m) => m.id !== tempId) };
        });
      }, 150000);
    } else {
      delete timers[tempId];
    }

    setMessages((prev) => {
      const current = prev[conversationId] || [];
      if (data.done) return { ...prev, [conversationId]: current.filter((m) => m.id !== tempId) };
      const index = current.findIndex((m) => m.id === tempId);
      const existing = index >= 0 ? current[index] : null;
      const previous = data.reset
        ? ""
        : existing?.is_streaming
          ? (existing.content === "Đang tạo..." ? "" : existing.content)
          : "";
      const content = `${previous}${data.delta || ""}`;
      const streamMessage = {
        id: tempId,
        type: "message",
        content: content || "Đang tạo...",
        is_myself: false,
        is_streaming: true,
        sender: { id: data.user_id, username: "yoyo.ai", profile_name: "Yoyo AI", avatar_url: data.avatar_url, is_ai: true },
        created_at: new Date().toISOString(),
        reactions: { summary: [], total: 0, my_reactions: [] },
      };
      if (index >= 0) {
        const next = [...current]; next[index] = streamMessage;
        return { ...prev, [conversationId]: next };
      }
      return { ...prev, [conversationId]: [...current, streamMessage] };
    });
  }, []);

  // Realtime: a message was sent in `conversationId`. If that conversation is the one
  // currently open, refetch its messages (and mark read); otherwise just refresh the
  // conversation list so unread badges/notifications update via checkForNewMessages.
  const handleMessageSent = useCallback((conversationId) => {
    const isViewingThisConversation =
      isOpenRef.current &&
      !isMinimizedRef.current &&
      String(selectedConversationIdRef.current) === String(conversationId);

    if (isViewingThisConversation) {
      loadMessagesRef.current?.(conversationId).then((result) => {
        if (result?.messages) {
          setMessages((prev) => ({ ...prev, [conversationId]: mergeLatestPage(prev[conversationId], result.messages) }));
        }
      });
      markAsReadRef.current?.(conversationId); // also refreshes the conversation list
    } else {
      loadConversationsRef.current?.();
    }
  }, []);

  // Realtime: a message was read/deleted in `conversationId` - refetch it if it's open.
  const handleMessageMutated = useCallback((conversationId) => {
    const isViewingThisConversation =
      isOpenRef.current &&
      !isMinimizedRef.current &&
      String(selectedConversationIdRef.current) === String(conversationId);

    if (isViewingThisConversation) {
      loadMessagesRef.current?.(conversationId).then((result) => {
        if (result?.messages) {
          setMessages((prev) => ({ ...prev, [conversationId]: mergeLatestPage(prev[conversationId], result.messages) }));
        }
      });
    }
  }, []);

  // Realtime: a message was recalled/edited in `conversationId`. A refetch
  // (not a local patch) is used deliberately - a locally patched message
  // would still leave any OTHER message's embedded reply_to snapshot
  // pointing at the old content, since that snapshot is just a denormalized
  // copy taken when the reply was sent. Refetching gets the server's fresh
  // copy of both the message itself and everyone else's reply_to snapshots
  // of it - but only for page 1 (see mergeLatestPage): if the edited/
  // recalled message is further back in history the user already scrolled
  // up to load, its stale copy there won't be refreshed by this until they
  // re-paginate that far again. Preferred over wiping all of that older,
  // already-loaded history just to guarantee this one edge case, which is
  // what happened before mergeLatestPage existed. If the conversation isn't
  // open, refresh the list instead so its last-message preview doesn't keep
  // showing stale/recalled content either.
  const handleMessageRecalledOrEdited = useCallback((conversationId) => {
    const isViewingThisConversation =
      isOpenRef.current &&
      !isMinimizedRef.current &&
      String(selectedConversationIdRef.current) === String(conversationId);

    if (isViewingThisConversation) {
      loadMessagesRef.current?.(conversationId).then((result) => {
        if (result?.messages) {
          setMessages((prev) => ({ ...prev, [conversationId]: mergeLatestPage(prev[conversationId], result.messages) }));
        }
      });
    } else {
      loadConversationsRef.current?.();
    }
  }, []);

  // Realtime: someone whispered that they're typing in `conversationId` - show it for
  // a few seconds, auto-clearing if no further whisper arrives (no explicit "stopped").
  // Sets/refreshes one user's "typing" entry for a conversation, keyed by
  // userId so multiple people (or the AI) can be shown typing at once
  // instead of the most recent one clobbering everyone else.
  const setTypingEntry = useCallback((conversationId, userId, entry) => {
    setTypingUsers((prev) => ({
      ...prev,
      [conversationId]: { ...prev[conversationId], [userId]: entry },
    }));

    const convTimeouts = typingTimeoutsRef.current[conversationId] || {};
    clearTimeout(convTimeouts[userId]);
    convTimeouts[userId] = setTimeout(() => {
      clearTypingEntry(conversationId, userId);
    }, TYPING_EXPIRY_MS);
    typingTimeoutsRef.current[conversationId] = convTimeouts;
  }, []);

  const clearTypingEntry = useCallback((conversationId, userId) => {
    clearTimeout(typingTimeoutsRef.current[conversationId]?.[userId]);
    if (typingTimeoutsRef.current[conversationId]) {
      delete typingTimeoutsRef.current[conversationId][userId];
    }
    setTypingUsers((prev) => {
      if (!prev[conversationId]?.[userId]) return prev;
      const nextConv = { ...prev[conversationId] };
      delete nextConv[userId];
      return { ...prev, [conversationId]: nextConv };
    });
  }, []);

  const handleTypingWhisper = useCallback((conversationId, data) => {
    if (!data || String(data.user_id) === String(currentUser?.id)) return;
    setTypingEntry(conversationId, data.user_id, { userId: data.user_id, isAi: false });
  }, [currentUser?.id, setTypingEntry]);

  // Yoyo AI has no client to whisper from, so its typing state arrives as a
  // real broadcast (see AiTyping.php) with an explicit start/stop instead of
  // a whisper that just expires - `starting` tells us which.
  const handleAiTyping = useCallback((conversationId, data) => {
    if (!data?.user_id) return;
    if (data.starting) {
      setTypingEntry(conversationId, data.user_id, {
        userId: data.user_id,
        isAi: true,
        avatarUrl: data.avatar_url,
      });
    } else {
      clearTypingEntry(conversationId, data.user_id);
    }
  }, [setTypingEntry, clearTypingEntry]);

  // Realtime: someone reacted (or unreacted) to a message in `conversationId` -
  // patch that message's reaction summary directly, no need to refetch.
  const handleMessageReacted = useCallback((conversationId, data) => {
    if (!data?.message_id || !data?.reactions) return;
    patchMessageReactions(conversationId, data.message_id, data.reactions);
  }, [patchMessageReactions]);

  const subscribeToConversation = useCallback(
    (conversationId) => {
      if (channelsRef.current[conversationId]) return;

      const echo = getEcho();
      if (!echo) return;

      const channel = echo
        .join(`chat.${conversationId}`)
        .listen(".message.sent", () => handleMessageSent(conversationId))
        .listen(".message.read", () => handleMessageMutated(conversationId))
        .listen(".message.deleted", () => handleMessageMutated(conversationId))
        .listen(".message.recalled", () => handleMessageRecalledOrEdited(conversationId))
        .listen(".message.edited", () => handleMessageRecalledOrEdited(conversationId))
        .listen(".message.reacted", (data) =>
          handleMessageReacted(conversationId, data)
        )
        .listenForWhisper("typing", (data) =>
          handleTypingWhisper(conversationId, data)
        )
        .listen(".ai.stream", (data) => handleAiStream(conversationId, data))
        .listen(".ai.typing", (data) => handleAiTyping(conversationId, data));

      channelsRef.current[conversationId] = channel;
    },
    [
      handleMessageSent,
      handleMessageMutated,
      handleMessageRecalledOrEdited,
      handleMessageReacted,
      handleTypingWhisper,
      handleAiTyping,
      handleAiStream,
    ]
  );

  const unsubscribeFromConversation = useCallback((conversationId) => {
    if (!channelsRef.current[conversationId]) return;
    getEcho()?.leave(`chat.${conversationId}`);
    delete channelsRef.current[conversationId];
    Object.values(typingTimeoutsRef.current[conversationId] || {}).forEach(clearTimeout);
    delete typingTimeoutsRef.current[conversationId];
    delete typingLastSentRef.current[conversationId];
  }, []);

  const sendTyping = useCallback(
    (conversationId) => {
      if (!conversationId || !currentUser?.id) return;

      const now = Date.now();
      const lastSent = typingLastSentRef.current[conversationId] || 0;
      if (now - lastSent < TYPING_THROTTLE_MS) return;
      typingLastSentRef.current[conversationId] = now;

      const channel = channelsRef.current[conversationId];
      if (!channel) return;

      channel.whisper("typing", { user_id: currentUser.id });
    },
    [currentUser?.id]
  );

  // Keep one presence-channel subscription per conversation the user is part of, so
  // message.sent/read/deleted events arrive instantly instead of via polling.
  useEffect(() => {
    if (!loggedIn) {
      Object.keys(channelsRef.current).forEach((id) =>
        unsubscribeFromConversation(id)
      );
      disconnectEcho();
      return;
    }

    const currentIds = conversations.map((c) => String(c.id));
    const subscribedIds = Object.keys(channelsRef.current);

    currentIds.forEach((id) => subscribeToConversation(id));
    subscribedIds
      .filter((id) => !currentIds.includes(id))
      .forEach((id) => unsubscribeFromConversation(id));
  }, [loggedIn, conversations, subscribeToConversation, unsubscribeFromConversation]);

  // Resync on reconnect - events fired while we were disconnected would otherwise be missed.
  useEffect(() => {
    if (!loggedIn) return undefined;

    const echo = getEcho();
    const pusher = echo?.connector?.pusher;
    if (!pusher) return undefined;

    const onConnected = () => {
      loadConversationsRef.current?.();
      const openId = selectedConversationIdRef.current;
      if (openId) {
        loadMessagesRef.current?.(openId).then((result) => {
          if (result?.messages) {
            setMessages((prev) => ({ ...prev, [openId]: result.messages }));
          }
        });
      }
    };

    pusher.connection.bind("connected", onConnected);
    return () => pusher.connection.unbind("connected", onConnected);
  }, [loggedIn]);

  // Create new conversation
  const createConversation = useCallback(
    async (userId) => {
      if (!loggedIn || !userId) return;

      try {
        const response = await createPrivateConversation({
          participant_id: userId,
        });
        const conversationData = response?.data || response;

        // Handle response format - API returns { conversation_id: ... }
        const conversation = conversationData.conversation_id
          ? { id: conversationData.conversation_id }
          : conversationData;

        // Reload conversations
        await loadConversations();

        // Select the new conversation
        if (conversation?.id) {
          setSelectedConversationId(conversation.id);
        }

        return conversation;
      } catch (error) {
        console.error("[ChatProvider] Error creating conversation:", error);
        throw error;
      }
    },
    [loggedIn, loadConversations]
  );

  // Select conversation
  const selectConversation = useCallback(
    async (conversationId) => {
      setSelectedConversationId(conversationId);

      // Load messages if not already loaded
      if (!messages[conversationId]) {
        const result = await loadMessages(conversationId);
        if (result && result.messages) {
          setMessages((prev) => ({
            ...prev,
            [conversationId]: result.messages,
          }));
        }
      }

      // Mark as read
      await markAsRead(conversationId);
    },
    [messages, loadMessages, markAsRead]
  );

  // Request notification permission
  const requestNotificationPermission = useCallback(async () => {
    if (typeof window === "undefined" || !("Notification" in window)) {
      console.log("[ChatProvider] Browser doesn't support notifications");
      return false;
    }

    console.log(
      "[ChatProvider] Current notification permission:",
      Notification.permission
    );

    // Check if permission was already requested
    if (notificationPermissionRequestedRef.current) {
      console.log(
        "[ChatProvider] Permission already requested, current status:",
        Notification.permission
      );
      return Notification.permission === "granted";
    }

    // Check if permission was already granted or denied
    if (Notification.permission === "granted") {
      notificationPermissionRequestedRef.current = true;
      console.log("[ChatProvider] Permission already granted");
      return true;
    }

    if (Notification.permission === "denied") {
      notificationPermissionRequestedRef.current = true;
      console.log("[ChatProvider] Permission already denied");
      return false;
    }

    // Request permission
    console.log("[ChatProvider] Requesting notification permission...");
    try {
      const permission = await Notification.requestPermission();
      notificationPermissionRequestedRef.current = true;

      if (permission === "granted") {
        console.log("[ChatProvider] Notification permission granted!");
        return true;
      } else {
        console.log(
          "[ChatProvider] Notification permission denied:",
          permission
        );
        return false;
      }
    } catch (error) {
      console.error(
        "[ChatProvider] Error requesting notification permission:",
        error
      );
      return false;
    }
  }, []);

  // Subscribe to push notifications for chat when logged in
  const subscribeToChatPush = useCallback(async () => {
    try {
      console.log(
        "[ChatProvider] Attempting to subscribe to chat push notifications"
      );

      // Check notification permission first
      if (!("Notification" in window)) {
        console.warn("[ChatProvider] Browser doesn't support notifications");
        return;
      }

      if (Notification.permission !== "granted") {
        console.log(
          "[ChatProvider] Notification permission not granted, requesting..."
        );
        const permission = await Notification.requestPermission();
        if (permission !== "granted") {
          console.warn(
            "[ChatProvider] Notification permission denied:",
            permission
          );
          return;
        }
      }

      console.log(
        "[ChatProvider] Notification permission granted, subscribing to push..."
      );

      let subscription;
      try {
        console.log("[ChatProvider] Calling subscribePush()...");
        subscription = await subscribePush();
        console.log(
          "[ChatProvider] subscribePush() completed, subscription:",
          subscription ? "Yes" : "No"
        );
      } catch (error) {
        console.error("[ChatProvider] Error in subscribePush():", error);
        throw error; // Re-throw to be caught by outer try-catch
      }

      if (subscription) {
        console.log(
          "[ChatProvider] Push subscription created:",
          subscription.endpoint
        );
        pushSubscriptionRef.current = subscription;

        // Check if this endpoint was already sent to server (using localStorage)
        // This persists across page refreshes
        const storedEndpoint = localStorage.getItem('push_subscription_endpoint');
        const currentEndpoint = subscription.endpoint;
        
        // Only send to server if endpoint changed or not yet stored
        if (!subscriptionSentToServerRef.current && storedEndpoint !== currentEndpoint) {
          const formattedSubscription =
            formatSubscriptionForServer(subscription);

          if (formattedSubscription) {
            console.log(
              "[ChatProvider] Sending subscription to server...",
              formattedSubscription
            );

            try {
              const response = await subscribePushApi({
                ...formattedSubscription,
                type: "chat", // Mark as chat subscription (though server might ignore this)
              });

              console.log(
                "[ChatProvider] Successfully subscribed to chat push notifications",
                response
              );

              // Mark as sent and store endpoint in localStorage
              subscriptionSentToServerRef.current = true;
              localStorage.setItem('push_subscription_endpoint', currentEndpoint);
            } catch (error) {
              console.error(
                "[ChatProvider] Failed to subscribe to push notifications on server:",
                error
              );
              // Don't store endpoint if server call failed
            }
          } else {
            console.error(
              "[ChatProvider] Failed to format subscription for server"
            );
          }
        } else {
          if (storedEndpoint === currentEndpoint) {
            console.log(
              "[ChatProvider] Subscription with this endpoint already sent to server, skipping..."
            );
          } else {
            console.log(
              "[ChatProvider] Subscription already sent to server (ref), skipping..."
            );
          }
          // Mark as sent to prevent duplicate sends in same session
          subscriptionSentToServerRef.current = true;
        }
      } else {
        console.error("[ChatProvider] Failed to create push subscription");
      }
    } catch (error) {
      console.error("[ChatProvider] Error subscribing to chat push:", error);
      console.error("[ChatProvider] Error details:", {
        message: error.message,
        stack: error.stack,
      });
      // Continue even if push subscription fails
    }
  }, []);

  // Chat controls
  const openChat = useCallback(async () => {
    setIsOpen(true);
    setIsMinimized(false);

    // Request notification permission when chat is opened for the first time
    if (!notificationPermissionRequestedRef.current) {
      await requestNotificationPermission();
    }

    // Subscribe to push notifications when opening chat (if not already subscribed)
    if (loggedIn && !pushSubscriptionRef.current) {
      console.log(
        "[ChatProvider] Opening chat, attempting to subscribe to push..."
      );
      try {
        await subscribeToChatPush();
      } catch (error) {
        console.error(
          "[ChatProvider] Error subscribing when opening chat:",
          error
        );
      }
    }

    if (loggedIn) {
      await loadConversations();
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loggedIn, loadConversations, requestNotificationPermission]);

  const closeChat = useCallback(() => {
    setIsOpen(false);
    setIsMinimized(false);
    setSelectedConversationId(null);
  }, []);

  const toggleChat = useCallback(() => {
    if (isOpen) {
      closeChat();
    } else {
      openChat();
    }
  }, [isOpen, openChat, closeChat]);

  const minimizeChat = useCallback(() => {
    setIsMinimized(true);
  }, []);

  const maximizeChat = useCallback(() => {
    setIsMinimized(false);
  }, []);

  // Load messages when conversation is selected
  useEffect(() => {
    if (selectedConversationId && loggedIn) {
      loadMessages(selectedConversationId).then((result) => {
        if (result && result.messages) {
          setMessages((prev) => ({
            ...prev,
            [selectedConversationId]: mergeLatestPage(prev[selectedConversationId], result.messages),
          }));
        }
      });
      markAsRead(selectedConversationId);
    }
  }, [selectedConversationId, loggedIn, loadMessages, markAsRead]);

  // Unsubscribe from push notifications when logged out
  const unsubscribeFromChatPush = useCallback(async () => {
    try {
      const subscription = await getPushSubscription();
      if (subscription) {
        // Try to unsubscribe from server if user is still authenticated
        // If user already logged out, this will fail silently
        try {
          await unsubscribePushApi(subscription.endpoint);
          console.log("[ChatProvider] Unsubscribed from server");
        } catch (serverError) {
          // If user already logged out, server will return 401/500
          // Just log and continue with local unsubscribe
          console.log(
            "[ChatProvider] Could not unsubscribe from server (user may have logged out):",
            serverError.message
          );
        }

             // Always unsubscribe locally (from browser push manager)
             await unsubscribeFromPushNotifications();
             pushSubscriptionRef.current = null;
             subscriptionSentToServerRef.current = false; // Reset flag when unsubscribing
             
             // Clear stored endpoint from localStorage
             localStorage.removeItem('push_subscription_endpoint');
             
             console.log(
               "[ChatProvider] Successfully unsubscribed from chat push notifications (local)"
             );
      }
    } catch (error) {
      console.error(
        "[ChatProvider] Error unsubscribing from chat push:",
        error
      );
    }
  }, []);

  // Initialize: load conversations once and subscribe to push when user is logged in.
  // Realtime updates after this are driven by the Echo subscriptions set up above.
  useEffect(() => {
    console.log("[ChatProvider] useEffect triggered, loggedIn:", loggedIn);

    if (loggedIn) {
      console.log(
        "[ChatProvider] User is logged in, initializing chat push subscription..."
      );

      // Subscribe to push notifications for chat
      // Use setTimeout to ensure service worker is ready
      const subscribeTimer = setTimeout(() => {
        console.log(
          "[ChatProvider] Timer expired, calling subscribeToChatPush..."
        );
        subscribeToChatPush().catch((error) => {
          console.error("[ChatProvider] Error in subscribeToChatPush:", error);
        });
      }, 2000); // Increase timeout to 2 seconds

      // Initial load - but don't check for notifications on first load
      // Just populate previousConversationsRef for future comparisons
      loadConversations().then(() => {
        // After initial load, set previous conversations for comparison
        // This will be updated after first load completes
      });

      return () => {
        clearTimeout(subscribeTimer);
      };
    } else {
      console.log(
        "[ChatProvider] User is not logged in, unsubscribing from chat push..."
      );
      // Unsubscribe when logged out
      unsubscribeFromChatPush();
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loggedIn, loadConversations]);

  const value = {
    // State
    isOpen,
    isMinimized,
    conversations,
    selectedConversationId,
    messages,
    loading,
    sending,
    typingUsers,
    handleAiStream,
    highlightMessageId,

    // Actions
    openChat,
    closeChat,
    toggleChat,
    minimizeChat,
    maximizeChat,
    loadConversations,
    selectConversation,
    loadMessages,
    sendMessage,
    sendFileMessage,
    markAsRead,
    createConversation,
    sendTyping,
    reactToMessage,
    removeMessageReaction,
    setHighlightMessageId,
    updateMessageLocally: (conversationId, messageId, patch) => {
      setMessages((prev) => {
        const updated = {
          ...prev,
          [conversationId]: (prev[conversationId] || []).map((m) =>
            m.id === messageId ? { ...m, ...patch } : m
          ),
        };
        // If the patched message is the last in the list, update latest_message in conversations
        const msgs = updated[conversationId] || [];
        const lastMsg = msgs[msgs.length - 1];
        if (lastMsg && lastMsg.id === messageId) {
          setConversations((prevC) =>
            prevC.map((c) =>
              String(c.id) === String(conversationId) && c.latest_message
                ? { ...c, latest_message: { ...c.latest_message, ...patch } }
                : c
            )
          );
        }
        return updated;
      });
    },
    removeMessageLocally: (conversationId, messageId) => {
      setMessages((prev) => ({
        ...prev,
        [conversationId]: (prev[conversationId] || []).filter(
          (m) => m.id !== messageId
        ),
      }));
    },
  };

  return <ChatContext.Provider value={value}>{children}</ChatContext.Provider>;
};

ChatProvider.propTypes = {
  children: PropTypes.node.isRequired,
};

export default ChatProvider;
