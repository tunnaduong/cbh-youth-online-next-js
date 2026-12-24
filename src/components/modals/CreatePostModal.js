"use client";

import React, { useState, useEffect, useRef } from "react";
import { Modal, Button, Select, message, Switch, Dropdown, Tooltip } from "antd";
import { useRouter } from "@bprogress/next/app";
import CustomInput from "../ui/input";
import CustomColorButton from "../ui/CustomColorButton";
// // import { usePage, useForm } from "@inertiajs/react"; // TODO: Replace with Next.js equivalent // TODO: Replace with Next.js equivalent
import UserName from "@/components/profile/UserName";
import useOwnProfileTheme from "@/hooks/useOwnProfileTheme";
import MarkdownToolbar from "../ui/MarkdownToolbar";
import MarkdownRenderer from "../ui/MarkdownRenderer";
import { IoEarth, IoCaretDown } from "react-icons/io5";
import { FaEye, FaMarkdown, FaEdit, FaExpand } from "react-icons/fa";
import { FaFileLines } from "react-icons/fa6";
import { useAuthContext, useTopUsersContext } from "@/contexts/Support";
import { usePostRefresh } from "@/contexts/PostRefreshContext";
import { getForumData, createPost, updatePost, getPostDetail } from "@/app/Api";
import { useForumData } from "@/contexts/ForumDataContext";
import { useMentionInput } from "@/hooks/useMentionInput";
import { uploadInlineImage, collectImageFiles, compressImageForUpload } from "@/utils/imageUpload";
import { compressVideoForUpload } from "@/utils/videoCompression";
import MentionSuggestionsDropdown from "../ui/MentionSuggestionsDropdown";
import SortableImageGrid, { arrayMove } from "../ui/SortableImageGrid";
import useUnsavedChangesGuard from "@/hooks/useUnsavedChangesGuard";
import {
  buildHtml,
  getCaretOffset,
  getSelectionStartOffset,
  setCaretOffset,
  getContentText,
  makeProxyRef,
  applyHighlights,
  normalizeNewlines,
} from "@/utils/richInput";

// Read by ComposerClient.js (src/app/composer/ComposerClient.js) on mount so
// bailing out to the full /composer page via the "Nâng cao" button below
// doesn't lose whatever was already typed here. Not a persisted draft
// feature - written right before navigating, read once and discarded.
const COMPOSER_HANDOFF_KEY = "composer_modal_handoff";

const makeModalSnapshot = ({
  title = "",
  description = "",
  subforum_id = null,
  privacy = "public",
  anonymous = false,
  is_ai_generated = false,
  images = [],
  existingDocuments = [],
  documentFiles = [],
  existingVideos = [],
  videoPreviews = [],
}) =>
  JSON.stringify({
    title,
    description,
    subforum_id: subforum_id ?? null,
    privacy: privacy || "public",
    anonymous: Boolean(anonymous),
    is_ai_generated: Boolean(is_ai_generated),
    images: images.map((img) =>
      img.kind === "existing" ? `e:${img.id}` : `n:${img.uid}`
    ),
    documents: [
      ...existingDocuments.map((doc) => `e:${doc.id}`),
      ...documentFiles.map((f) => `n:${f.name}:${f.size}:${f.lastModified}`),
    ],
    videos: [
      ...existingVideos.map((vid) => `e:${vid.id}`),
      ...videoPreviews.map((v) => `n:${v.id}`),
    ],
  });

const EMPTY_MODAL_SNAPSHOT = makeModalSnapshot({});

const CreatePostModal = ({ open, onClose, isEditMode = false, postData = null, onSuccess = null }) => {
  const router = useRouter();
  const { currentUser, refreshUser } = useAuthContext();
  const ownTheme = useOwnProfileTheme(currentUser);
  const { fetchTopUsers } = useTopUsersContext();
  const { triggerRefresh } = usePostRefresh();
  const { fetchHomeData } = useForumData();

  const [selectedSubforum, setSelectedSubforum] = useState(null);
  // Unified ordered list of attached images (existing + new), matching
  // usePostComposer.js so drag-to-reorder works seamlessly in both create and
  // edit modes.
  const [images, setImages] = useState([]);
  const [documentFiles, setDocumentFiles] = useState([]);
  const [videoFiles, setVideoFiles] = useState([]);
  const [videoPreviews, setVideoPreviews] = useState([]);
  const [selectedVisibility, setSelectedVisibility] = useState("public");
  const [forumData, setForumData] = useState({ main_categories: [] });
  const [loading, setLoading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  // "compressing" while photos are shrunk in the browser, "uploading" while
  // the request body is being sent.
  const [uploadStage, setUploadStage] = useState(null);

  const objectUrlsRef = useRef(new Set());
  const revokeObjectUrl = (url) => {
    if (url && objectUrlsRef.current.has(url)) {
      URL.revokeObjectURL(url);
      objectUrlsRef.current.delete(url);
    }
  };
  const revokeAllObjectUrls = () => {
    objectUrlsRef.current.forEach((url) => URL.revokeObjectURL(url));
    objectUrlsRef.current.clear();
  };
  useEffect(() => () => revokeAllObjectUrls(), []);

  const imageFiles = images.filter((img) => img.kind === "new").map((img) => img.file);

  // Fetch forum data when modal opens
  useEffect(() => {
    if (open && currentUser) {
      setLoading(true);
      getForumData()
        .then((response) => {
          setForumData(response.data || { main_categories: [] });
          setLoading(false);
        })
        .catch((error) => {
          console.error("Error fetching forum data:", error);
          setForumData({ main_categories: [] }); // Ensure we have a fallback structure
          message.error(
            "Không thể tải dữ liệu diễn đàn. Vui lòng thử lại sau."
          );
          setLoading(false);
        });
    }

    // Handle Edit Mode Data Pre-fill
    if (open && isEditMode && postData) {
      setLoading(true);
      setBaselineSnapshot(null);
      getPostDetail(postData.id)
        .then((response) => {
          const fetchedPost = response.data.post;
          // Posts stored with Windows line endings would otherwise have every
          // line break doubled the moment they were loaded here - see
          // normalizeNewlines() in richInput.js. Normalize at the boundary so
          // `data.description` matches what the contenteditable actually
          // holds (mention offsets are computed against it too).
          const fetchedDescription = normalizeNewlines(
            fetchedPost.description || fetchedPost.content || ""
          );
          const loadedImages = (fetchedPost.images || []).map((img) => ({
            uid: `existing-${img.id}`,
            kind: "existing",
            id: img.id,
            url: img.url,
          }));
          const loadedDocs = fetchedPost.documents || [];
          const loadedVideos = fetchedPost.videos || [];
          const loadedTitle = fetchedPost.title || "";
          const loadedSubforum = fetchedPost.subforum_id || null;
          const loadedPrivacy = fetchedPost.privacy || "public";
          const loadedAnonymous = Boolean(fetchedPost.anonymous);
          const loadedAiGenerated = Boolean(fetchedPost.is_ai_generated);

          programmaticChangeRef.current = true;
          setData({
            title: loadedTitle,
            description: fetchedDescription, // Prioritize description (raw content)
            subforum_id: loadedSubforum,
            image_files: [],
            document_files: [],
            video_files: [],
            visibility: fetchedPost.visibility || 0,
            privacy: loadedPrivacy,
            anonymous: loadedAnonymous,
            is_ai_generated: loadedAiGenerated,
          });
          descriptionHistoryRef.current = { undo: [], redo: [] };
          lastCommittedRef.current = { text: fetchedDescription, offset: 0 };
          lastEditTimeRef.current = 0;
          revokeAllObjectUrls();
          setImages(loadedImages);
          setExistingDocuments(loadedDocs);
          setExistingVideos(loadedVideos);
          setSelectedSubforum(loadedSubforum);
          setSelectedVisibility(loadedPrivacy);
          setBaselineSnapshot(
            makeModalSnapshot({
              title: loadedTitle,
              description: fetchedDescription,
              subforum_id: loadedSubforum,
              privacy: loadedPrivacy,
              anonymous: loadedAnonymous,
              is_ai_generated: loadedAiGenerated,
              images: loadedImages,
              existingDocuments: loadedDocs,
              existingVideos: loadedVideos,
            })
          );
          setLoading(false);
        })
        .catch((error) => {
          console.error("Error fetching post details:", error);
          message.error("Không thể tải chi tiết bài viết");
          setLoading(false);
          onClose();
        });
    } else if (open && !isEditMode) {
      reset(); // Reset if opening fresh
    }
    // Keyed on the post id rather than the `postData` object: a caller that
    // rebuilds that object each render would otherwise restart this fetch
    // after every setState it makes here, looping forever (that's exactly
    // what happened on the /composer page - see usePostComposer.js).
  }, [open, currentUser, isEditMode, postData?.id]);

  // Replace useForm with regular state management
  const [data, setData] = useState({
    title: "",
    description: "",
    subforum_id: null,
    image_files: [],
    document_files: [],
    video_files: [],
    visibility: 0, // 0: not hidden from feed, 1: hidden from feed
    privacy: "public", // public, followers, private
    anonymous: false, // false: normal post, true: anonymous post
    is_ai_generated: false,
  });
  const [existingDocuments, setExistingDocuments] = useState([]);
  const [existingVideos, setExistingVideos] = useState([]);
  const [baselineSnapshot, setBaselineSnapshot] = useState(
    isEditMode ? null : EMPTY_MODAL_SNAPSHOT
  );
  const [processing, setProcessing] = useState(false);
  const [errors, setErrors] = useState({});
  const [isPreviewMode, setIsPreviewMode] = useState(false);
  const [isDraggingFiles, setIsDraggingFiles] = useState(false);
  // divRef points at the real contentEditable DOM node (used for suggestion-
  // dropdown positioning); textareaRef is a proxy exposing the same
  // selectionStart/value/setSelectionRange/focus surface as a <textarea>, so
  // MarkdownToolbar and useMentionInput don't need to know it's not a real
  // textarea underneath.
  const divRef = useRef(null);
  const isComposingRef = useRef(false);
  // Manual undo/redo history for the description field. Native browser undo
  // doesn't work reliably here because onInput rebuilds the contentEditable's
  // innerHTML on every keystroke (for mention highlighting), which resets
  // the browser's own undo stack. Rapid keystrokes within EDIT_COALESCE_MS
  // are coalesced into a single undo step, like most text editors do.
  const descriptionHistoryRef = useRef({ undo: [], redo: [] });
  const lastCommittedRef = useRef({ text: "", offset: 0 });
  const lastEditTimeRef = useRef(0);
  const pendingCaretRef = useRef(null);
  const EDIT_COALESCE_MS = 600;
  const textareaRef = useRef(
    makeProxyRef(
      () => divRef.current,
      (value) => {
        // Also reached by MarkdownToolbar / mention insertion, which set
        // .value directly instead of going through onInput - record those
        // as history boundaries too so undo covers them.
        recordDescriptionEdit(value, value.length);
        setData((prev) => ({ ...prev, description: value }));
      },
      false
    )
  );
  const imageInputRef = useRef(null);
  const documentInputRef = useRef(null);
  const videoInputRef = useRef(null);
  const dragCounterRef = useRef(0);

  // Posts don't support "@all" broadcast mentions - that's a comment/chat
  // -only feature - so suggestions never include it here.
  const {
    handleChange: handleDescriptionMentionChange,
    insertMention: insertDescriptionMention,
    showSuggestions: showDescriptionSuggestions,
    suggestions: descriptionSuggestions,
    closeSuggestions: closeDescriptionSuggestions,
  } = useMentionInput({
    value: data.description,
    onChange: (value) => setData((prev) => ({ ...prev, description: value })),
    inputRef: textareaRef,
    allowAllMention: false,
  });

  // Set right before every setData({..., description}) call that changes
  // the text from *outside* the div's own native editing (edit-mode
  // preload, reset, list auto-continuation - which already syncs via the
  // textareaRef proxy setter, so it doesn't need this), and whenever
  // isPreviewMode toggles back to false (the contentEditable div unmounts
  // while true, so it needs a resync on return even if the text itself
  // didn't change meanwhile). Normal typing obviously shouldn't trigger a
  // resync of what the user just typed. This effect used to instead compare
  // getContentText(el) against `data.description` to infer whether a resync
  // was needed, but that comparison can race: some Linux IMEs (ibus-unikey/
  // Lotus in "X11 uinput" mode) fire a very fast native backspace-then-retype
  // sequence outside any composition event, and if a second native edit
  // lands on the DOM before this effect's read, it sees content newer than
  // the `data.description` closure it's about to force back in - reverting
  // the second edit and dropping/corrupting the character. An explicit flag
  // has no such race: it's true if and only if this effect is the one
  // that's actually supposed to act.
  const programmaticChangeRef = useRef(false);

  useEffect(() => {
    programmaticChangeRef.current = true;
  }, [isPreviewMode]);

  useEffect(() => {
    if (!programmaticChangeRef.current) return;
    programmaticChangeRef.current = false;
    if (isComposingRef.current) return;
    const el = divRef.current;
    if (!el) return;
    el.innerHTML = buildHtml(data.description);
    applyHighlights(el, data.description, false);
    // Undo/redo restores data.description from a history snapshot, which
    // also needs its caret position restored explicitly - unlike the other
    // callers of this effect (preload, reset, preview toggle), which don't
    // care where the caret ends up.
    if (pendingCaretRef.current != null) {
      setCaretOffset(el, pendingCaretRef.current);
      pendingCaretRef.current = null;
    }
  }, [data.description, isPreviewMode]);

  // Coalesce rapid keystrokes into a single undo step, like most editors do,
  // instead of pushing a history entry per character.
  const recordDescriptionEdit = (text, offset) => {
    const now = Date.now();
    if (now - lastEditTimeRef.current > EDIT_COALESCE_MS) {
      const { undo } = descriptionHistoryRef.current;
      undo.push(lastCommittedRef.current);
      if (undo.length > 100) undo.shift();
      descriptionHistoryRef.current.redo = [];
    }
    lastEditTimeRef.current = now;
    lastCommittedRef.current = { text, offset };
  };

  // Handle undo/redo and auto-continuation for lists
  const handleTextareaKeyDown = (e) => {
    const isUndo =
      (e.metaKey || e.ctrlKey) && !e.shiftKey && e.key.toLowerCase() === "z";
    const isRedo =
      (e.metaKey || e.ctrlKey) &&
      (e.key.toLowerCase() === "y" || (e.shiftKey && e.key.toLowerCase() === "z"));

    if ((isUndo || isRedo) && !isComposingRef.current) {
      e.preventDefault();
      const el = divRef.current;
      if (!el) return;

      const { undo, redo } = descriptionHistoryRef.current;
      const source = isUndo ? undo : redo;
      const dest = isUndo ? redo : undo;
      if (source.length === 0) return;

      const currentSnapshot = { text: getContentText(el), offset: getCaretOffset(el) };
      dest.push(currentSnapshot);
      const restored = source.pop();

      lastCommittedRef.current = restored;
      pendingCaretRef.current = restored.offset;
      programmaticChangeRef.current = true;
      setData((prev) => ({ ...prev, description: restored.text }));
      return;
    }

    if (e.key === "Enter") {
      const textarea =
        textareaRef.current?.resizableTextArea?.textArea || textareaRef.current;
      if (!textarea) return;

      const start = textarea.selectionStart;
      const end = textarea.selectionEnd;
      const text = textarea.value;

      // Get the current line
      const lines = text.substring(0, start).split("\n");
      const currentLine = lines[lines.length - 1];

      // Only auto-continue the list when the cursor is at the end of the
      // line - otherwise pressing Enter in the middle of a bullet's text
      // (e.g. while fixing a typo) would inject a stray "- " right at the
      // cursor and fracture whatever word is there.
      const restOfLine = text.substring(end).split("\n")[0];
      const atLineEnd = restOfLine.trim() === "";

      // Check if current line is a bullet list
      const bulletMatch = atLineEnd && currentLine.match(/^(\s*)(-\s)/);
      if (bulletMatch) {
        e.preventDefault();
        const indent = bulletMatch[1];
        const newLine = `\n${indent}- `;
        const newText =
          text.substring(0, start) + newLine + text.substring(end);
        const newCursorPos = start + newLine.length;

        textarea.value = newText;
        recordDescriptionEdit(newText, newCursorPos);
        setData((prev) => ({ ...prev, description: newText }));

        setTimeout(() => {
          textarea.setSelectionRange(newCursorPos, newCursorPos);
          textarea.focus();
        }, 0);
        return;
      }

      // Check if current line is a numbered list
      const numberedMatch = atLineEnd && currentLine.match(/^(\s*)(\d+\.\s)/);
      if (numberedMatch) {
        e.preventDefault();
        const indent = numberedMatch[1];
        const currentNumber = parseInt(numberedMatch[2]);
        const newLine = `\n${indent}${currentNumber + 1}. `;
        const newText =
          text.substring(0, start) + newLine + text.substring(end);
        const newCursorPos = start + newLine.length;

        textarea.value = newText;
        recordDescriptionEdit(newText, newCursorPos);
        setData((prev) => ({ ...prev, description: newText }));

        setTimeout(() => {
          textarea.setSelectionRange(newCursorPos, newCursorPos);
          textarea.focus();
        }, 0);
        return;
      }
    }
  };

  const reset = () => {
    programmaticChangeRef.current = true;
    descriptionHistoryRef.current = { undo: [], redo: [] };
    lastCommittedRef.current = { text: "", offset: 0 };
    lastEditTimeRef.current = 0;
    setData({
      title: "",
      description: "",
      subforum_id: null,
      image_files: [],
      document_files: [],
      video_files: [],
      visibility: 0,
      privacy: "public",
      anonymous: false,
      is_ai_generated: false,
    });
    revokeAllObjectUrls();
    setImages([]);
    setExistingDocuments([]);
    setExistingVideos([]);
    setErrors({});
    setDocumentFiles([]);
    setVideoFiles([]);
    setVideoPreviews([]);
    setBaselineSnapshot(EMPTY_MODAL_SNAPSHOT);
    setUploadProgress(0);
    setUploadStage(null);
  };

  const currentSnapshot = makeModalSnapshot({
    title: data.title,
    description: data.description,
    subforum_id: data.subforum_id,
    privacy: data.privacy,
    anonymous: data.anonymous,
    is_ai_generated: data.is_ai_generated,
    images,
    existingDocuments,
    documentFiles,
    existingVideos,
    videoPreviews,
  });
  const isDirty = baselineSnapshot !== null && currentSnapshot !== baselineSnapshot;

  const { confirmModal, confirmAction, bypassGuard } = useUnsavedChangesGuard({
    enabled: open && (isDirty || processing),
    isEditMode,
    interceptLinks: false,
  });

  const handleRequestClose = () => {
    confirmAction("close", () => {
      reset();
      onClose();
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    console.log("Form data:", data);
    console.log("Auth user:", currentUser);
    console.log("Form validation - Title:", data.title);
    console.log("Form validation - Description:", data.description);
    console.log("Form validation - Subforum:", data.subforum_id);

    // Check if user is authenticated
    if (!currentUser) {
      message.error("Bạn cần đăng nhập để tạo bài viết");
      return;
    }

    // Validate required fields
    if (!data.title.trim()) {
      message.error("Vui lòng nhập tiêu đề bài viết");
      return;
    }

    if (!data.description.trim()) {
      message.error("Vui lòng nhập nội dung bài viết");
      return;
    }

    // Create FormData for API call
    setProcessing(true);

    try {
      const formData = new FormData();

      // Add basic post data
      formData.append("title", data.title);
      formData.append("description", data.description);
      if (data.subforum_id !== null && data.subforum_id !== undefined) {
        formData.append("subforum_id", data.subforum_id);
      }
      formData.append("visibility", data.visibility);
      formData.append("privacy", data.privacy);
      formData.append("anonymous", data.anonymous ? "1" : "0");
      formData.append("is_ai_generated", data.is_ai_generated ? "1" : "0");

      const keptIds = [];
      const orderedNewFiles = [];
      const orderTokens = [];
      for (const item of images) {
        if (item.kind === "existing") {
          keptIds.push(item.id);
          orderTokens.push(`existing:${item.id}`);
        } else if (item.kind === "new") {
          const newIdx = orderedNewFiles.length;
          orderedNewFiles.push(item.file);
          orderTokens.push(`new:${newIdx}`);
        }
      }

      if (isEditMode) {
        // Pass the list of IDs we want to KEEP and the unified order
        formData.append("kept_image_ids", keptIds.join(","));
        if (orderTokens.length > 0) {
          formData.append("image_order", orderTokens.join(","));
        }
        formData.append("kept_document_ids", existingDocuments.map(doc => doc.id).join(','));
        formData.append("kept_video_ids", existingVideos.map(vid => vid.id).join(','));

        // For updates, often we need to specify method if backend requires it for FormData
        formData.append("_method", "PUT");
      }

      // Add image files - shrunk first, since sending full-size camera
      // photos made a dozen of them take minutes (or never finish).
      // One at a time so a batch of 12+ big photos doesn't hold a dozen
      // decoded bitmaps in memory at once.
      if (orderedNewFiles.length > 0) {
        setUploadStage("compressing");
        setUploadProgress(0);
        for (let index = 0; index < orderedNewFiles.length; index++) {
          const file = await compressImageForUpload(orderedNewFiles[index]);
          formData.append(`image_files[${index}]`, file);
          setUploadProgress(Math.round(((index + 1) * 100) / orderedNewFiles.length));
        }
      }

      // Add document files
      documentFiles.forEach((file, index) => {
        formData.append(`document_files[${index}]`, file);
      });

      // Add video files - compressed here (720p H.264), since the API no
      // longer does it. The progress bar shows the "compressing" stage.
      if (videoFiles.length > 0) {
        setUploadStage("compressing");
        setUploadProgress(0);
        for (let index = 0; index < videoFiles.length; index++) {
          const file = await compressVideoForUpload(videoFiles[index], {
            onProgress: (ratio) =>
              setUploadProgress(Math.round(((index + ratio) * 100) / videoFiles.length)),
          });
          formData.append(`video_files[${index}]`, file);
        }
      }

      setUploadStage("uploading");
      setUploadProgress(0);
      const config = {
        // No timeout by default - a stalled upload would otherwise spin
        // forever without telling the user anything.
        timeout: 10 * 60 * 1000,
        onUploadProgress: (progressEvent) => {
          if (!progressEvent.total) return;
          setUploadProgress(Math.round((progressEvent.loaded * 100) / progressEvent.total));
        },
      };

      // Make API call
      let response;
      if (isEditMode && postData && postData.id) {
        response = await updatePost(postData.id, formData, config);
      } else {
        response = await createPost(formData, config);
      }

      if (response.status === 201 || (isEditMode && response.status === 200)) {
        console.log(`Success: Post ${isEditMode ? 'updated' : 'created'}`, response.data);

        // AI moderation may hold the post for a human reviewer instead of
        // publishing it - say so rather than claiming it went up.
        const moderation = response.data?.moderation;
        if (moderation?.status === "pending") {
          message.warning(
            moderation.message ||
            "Bài viết của bạn đang chờ kiểm duyệt và sẽ được duyệt sớm.",
            6
          );
        } else {
          message.success(`Bài viết đã được ${isEditMode ? 'cập nhật' : 'tạo'} thành công!`);
        }
        reset();
        setSelectedSubforum(null);
        setDocumentFiles([]);
        setVideoFiles([]);
        setVideoPreviews([]);
        setProcessing(false);

        // Trigger refresh of posts after successful creation
        if (onSuccess) {
          onSuccess();
        } else {
          triggerRefresh(); // This will trigger ForumDataProvider to refresh
        }

        // Refresh points and ranking
        refreshUser();
        if (fetchTopUsers) fetchTopUsers(true);

        bypassGuard();
        onClose();
      } else {
        throw new Error("Unexpected response status");
      }
    } catch (error) {
      console.error(`Error ${isEditMode ? 'updating' : 'creating'} post:`, error);
      setProcessing(false);
      setUploadStage(null);

      if (error.response?.status === 413) {
        message.error("Tổng dung lượng tệp đính kèm quá lớn. Vui lòng bớt tệp và thử lại.");
      } else if (!error.response && (error.code === "ECONNABORTED" || error.code === "ERR_NETWORK")) {
        message.error("Tải lên bị gián đoạn hoặc quá lâu. Vui lòng kiểm tra kết nối mạng và thử lại.");
      } else if (error.response?.data?.message) {
        message.error(error.response.data.message);
      } else if (error.response?.data?.errors) {
        // Handle validation errors
        const errors = error.response.data.errors;
        setErrors(errors);
        message.error("Vui lòng kiểm tra lại thông tin đã nhập");
      } else {
        message.error(`Có lỗi xảy ra khi ${isEditMode ? 'cập nhật' : 'tạo'} bài viết. Vui lòng thử lại sau.`);
      }
    }
  };

  const handleImageFiles = (files) => {
    if (files.length === 0) return;

    for (const file of files) {
      if (!file.type.startsWith("image/")) {
        message.error("Vui lòng chọn file ảnh hợp lệ");
        return;
      }

      if (file.size > 10 * 1024 * 1024) {
        message.error("Kích thước file không được vượt quá 10MB");
        return;
      }
    }

    const added = files.map((file) => {
      const preview = URL.createObjectURL(file);
      objectUrlsRef.current.add(preview);
      return {
        uid: `new-${Date.now()}-${Math.random().toString(36).slice(2)}`,
        kind: "new",
        file,
        preview,
      };
    });

    setImages((prev) => {
      const next = [...prev, ...added];
      setData((d) => ({
        ...d,
        image_files: next.filter((i) => i.kind === "new").map((i) => i.file),
      }));
      return next;
    });
  };

  const handleDocumentFiles = (files) => {
    if (files.length === 0) return;

    for (const file of files) {
      const validTypes = [
        "application/pdf",
        "application/msword",
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        "text/plain",
        "application/vnd.ms-office", // For older Office files
        "application/octet-stream", // Sometimes used for .doc files
      ];

      if (!validTypes.includes(file.type)) {
        message.error(
          `File type không được hỗ trợ: ${file.type}. Vui lòng chọn file PDF, DOCX hoặc TXT`
        );
        return;
      }

      if (file.size > 25 * 1024 * 1024) {
        message.error("Kích thước file không được vượt quá 25MB");
        return;
      }
    }

    // Add new files to existing ones
    const newFiles = [...documentFiles, ...files];
    setDocumentFiles(newFiles);
    setData((prev) => ({ ...prev, document_files: newFiles }));
  };

  const handleVideoFiles = (files) => {
    if (files.length === 0) return;

    const validTypes = [
      "video/mp4",
      "video/quicktime", // .mov
      "video/x-msvideo", // .avi
      "video/webm",
      "video/x-matroska", // .mkv
    ];

    for (const file of files) {
      if (!validTypes.includes(file.type) && !file.type.startsWith("video/")) {
        message.error("Vui lòng chọn file video hợp lệ (mp4, mov, avi, webm, mkv)");
        return;
      }

      if (file.size > 100 * 1024 * 1024) {
        message.error("Kích thước video không được vượt quá 100MB");
        return;
      }
    }

    const newFiles = [...videoFiles, ...files];
    setVideoFiles(newFiles);
    setData((prev) => ({ ...prev, video_files: newFiles }));

    files.forEach((file) => {
      setVideoPreviews((prev) => [
        ...prev,
        {
          id: Date.now() + Math.random(),
          file: file,
          preview: URL.createObjectURL(file),
        },
      ]);
    });
  };

  const handleImageChange = (e) => {
    handleImageFiles(Array.from(e.target.files));
    e.target.value = "";
  };

  const handleDocumentChange = (e) => {
    handleDocumentFiles(Array.from(e.target.files));
    e.target.value = "";
  };

  const handleVideoChange = (e) => {
    handleVideoFiles(Array.from(e.target.files));
    e.target.value = "";
  };

  // A drag originating from another tab/page (e.g. dragging an <img> from a website)
  // never exposes "Files" - it shows up as a URL/HTML payload instead.
  const isDraggableImageSource = (dataTransfer) =>
    dataTransfer.types.includes("Files") ||
    dataTransfer.types.includes("text/uri-list") ||
    dataTransfer.types.includes("text/html");

  const extractImageUrlFromDataTransfer = (dataTransfer) => {
    const uriList = dataTransfer.getData("text/uri-list");
    if (uriList) {
      const url = uriList.split("\n").find((line) => line && !line.startsWith("#"));
      if (url) return url.trim();
    }

    const html = dataTransfer.getData("text/html");
    if (html) {
      const match = html.match(/<img[^>]+src=["']([^"']+)["']/i);
      if (match) return match[1];
    }

    const plainText = dataTransfer.getData("text/plain");
    if (plainText && /^https?:\/\//i.test(plainText.trim())) {
      return plainText.trim();
    }

    return null;
  };

  const handleRemoteImageDrop = async (url) => {
    try {
      const response = await fetch(url);
      if (!response.ok) throw new Error("Fetch failed");

      const blob = await response.blob();
      if (!blob.type.startsWith("image/")) {
        message.error("Đường dẫn kéo thả không phải là ảnh hợp lệ");
        return;
      }

      const extension = blob.type.split("/")[1] || "png";
      const fileName = `image-${Date.now()}.${extension}`;
      const file = new File([blob], fileName, { type: blob.type });
      handleImageFiles([file]);
    } catch (error) {
      console.error("Error fetching dropped image URL:", error);
      message.error(
        "Không thể tải ảnh từ đường dẫn này (có thể do giới hạn CORS của trang nguồn)"
      );
    }
  };

  const handleFilesDrop = (e) => {
    e.preventDefault();
    dragCounterRef.current = 0;
    setIsDraggingFiles(false);

    const files = Array.from(e.dataTransfer.files);
    if (files.length > 0) {
      const imageFilesToAdd = files.filter((file) => file.type.startsWith("image/"));
      const videoFilesToAdd = files.filter((file) => file.type.startsWith("video/"));
      const documentFilesToAdd = files.filter(
        (file) => !file.type.startsWith("image/") && !file.type.startsWith("video/")
      );

      if (imageFilesToAdd.length > 0) handleImageFiles(imageFilesToAdd);
      if (videoFilesToAdd.length > 0) handleVideoFiles(videoFilesToAdd);
      if (documentFilesToAdd.length > 0) handleDocumentFiles(documentFilesToAdd);
      return;
    }

    // No local files were dropped - this is likely an image dragged from another tab.
    const imageUrl = extractImageUrlFromDataTransfer(e.dataTransfer);
    if (imageUrl) {
      handleRemoteImageDrop(imageUrl);
    }
  };

  // Replaces [from, to) of the description with `insert` and puts the caret
  // right after it, going through the same programmaticChangeRef path the
  // edit-mode preload and undo/redo use (the div's own onInput never fires
  // for an edit we make ourselves).
  const replaceDescriptionRange = (insert, from, to) => {
    const el = divRef.current;
    if (!el) return;

    const text = getContentText(el);
    const start = Math.max(0, Math.min(from, text.length));
    const end = Math.max(start, Math.min(to ?? from, text.length));
    const newText = text.slice(0, start) + insert + text.slice(end);
    if (newText === text) return;

    const newCaret = start + insert.length;
    recordDescriptionEdit(newText, newCaret);
    pendingCaretRef.current = newCaret;
    programmaticChangeRef.current = true;
    setData((prev) => ({ ...prev, description: newText }));
    handleDescriptionMentionChange(newText, newCaret);
  };

  // Uploads images pasted/dropped into the body and writes them into the
  // Markdown as `![](url)` right where the caret was. They're inline
  // content, not attachments - the attachment list below is for files the
  // reader browses as a gallery underneath the post.
  const uploadAndInsertInlineImages = async (files, from, to) => {
    const key = `inline-image-${Date.now()}`;
    message.open({ key, type: "loading", content: "Đang tải ảnh lên...", duration: 0 });

    const urls = [];
    try {
      for (const file of files) {
        urls.push(await uploadInlineImage(file, currentUser?.id));
      }
      message.destroy(key);
    } catch (error) {
      message.destroy(key);
      message.error(
        error?.response?.data?.message || error?.message || "Tải ảnh lên thất bại"
      );
    }

    if (urls.length === 0) return;
    replaceDescriptionRange(urls.map((url) => `![](${url})`).join("\n"), from, to);
  };

  // Pasting into the description. Three things the browser's own default
  // does wrong here:
  //   1. An image on the clipboard (screenshot, "Copy image" from another
  //      tab, a file copied in Finder/Explorer) is simply dropped on the
  //      floor - the contenteditable is plain text, so nothing happens at
  //      all. Upload it and insert it inline instead.
  //   2. Rich text pastes as real HTML (<div>/<p>/<span>/<b>...), which this
  //      editor's plain-text-plus-<br> model doesn't understand - the block
  //      elements come back out of getContentText() as extra line breaks.
  //      Insert the plain-text flavour at the caret ourselves instead.
  const handleDescriptionPaste = (e) => {
    const clipboard = e.clipboardData;
    if (!clipboard) return;

    const el = divRef.current;
    if (!el) return;

    const caretEnd = getCaretOffset(el);
    const caretStart = getSelectionStartOffset(el);
    const from = Math.min(caretStart, caretEnd);
    const to = Math.max(caretStart, caretEnd);

    const pastedImages = collectImageFiles(clipboard);
    if (pastedImages.length > 0) {
      e.preventDefault();
      uploadAndInsertInlineImages(pastedImages, from, to);
      return;
    }

    const plainText = clipboard.getData("text/plain");

    // "Copy image" from a web page puts an <img> on the clipboard as HTML
    // with no text alongside it - that URL is already public, so it goes in
    // as-is. A copied *link* carries HTML too, but with the URL as its text,
    // and should stay a plain pasted link.
    if (!plainText.trim()) {
      const html = clipboard.getData("text/html");
      const match = html && html.match(/<img[^>]+src=["']([^"']+)["']/i);
      if (match && /^https?:\/\//i.test(match[1])) {
        e.preventDefault();
        replaceDescriptionRange(`![](${match[1]})`, from, to);
        return;
      }
    }

    // Nothing textual to paste (e.g. a non-image file on the clipboard).
    // Still swallow the event - the browser's fallback would be to insert
    // whatever HTML flavour is left, which this plain-text editor can't
    // represent.
    e.preventDefault();
    if (!plainText) return;

    replaceDescriptionRange(normalizeNewlines(plainText), from, to);
  };

  const handleFilesDragEnter = (e) => {
    e.preventDefault();
    if (!isDraggableImageSource(e.dataTransfer)) return;

    dragCounterRef.current += 1;
    setIsDraggingFiles(true);
  };

  const handleFilesDragLeave = (e) => {
    e.preventDefault();
    if (!isDraggableImageSource(e.dataTransfer)) return;

    dragCounterRef.current = Math.max(0, dragCounterRef.current - 1);
    if (dragCounterRef.current === 0) setIsDraggingFiles(false);
  };

  const removeImage = (index) => {
    setImages((prev) => {
      const target = prev[index];
      if (target?.kind === "new") revokeObjectUrl(target.preview);
      const next = prev.filter((_, i) => i !== index);
      setData((d) => ({
        ...d,
        image_files: next.filter((i) => i.kind === "new").map((i) => i.file),
      }));
      return next;
    });
  };

  const reorderImages = (fromIndex, toIndex) => {
    setImages((prev) => {
      const next = arrayMove(prev, fromIndex, toIndex);
      setData((d) => ({
        ...d,
        image_files: next.filter((i) => i.kind === "new").map((i) => i.file),
      }));
      return next;
    });
  };

  const removeDocument = (index) => {
    const newFiles = documentFiles.filter((_, i) => i !== index);
    setDocumentFiles(newFiles);
    setData((prev) => ({ ...prev, document_files: newFiles }));
  };

  const removeVideo = (index) => {
    const removed = videoPreviews[index];
    if (removed) URL.revokeObjectURL(removed.preview);

    const newFiles = videoFiles.filter((_, i) => i !== index);
    const newPreviews = videoPreviews.filter((_, i) => i !== index);

    setVideoFiles(newFiles);
    setVideoPreviews(newPreviews);
    setData((prev) => ({ ...prev, video_files: newFiles }));
  };

  const handleSubforumChange = (value) => {
    setSelectedSubforum(value);
    setData((prev) => ({ ...prev, subforum_id: value }));
  };

  const handleVisibilityChange = (value) => {
    setSelectedVisibility(value);
    // Always set visibility to 0 (not hidden from feed)
    setData((prev) => ({ ...prev, visibility: 0, privacy: value }));
  };

  // Hands the current draft off to the full-page /composer editor (Tiptap
  // WYSIWYG) for people who want more room, without losing what's typed here.
  const handleOpenAdvanced = () => {
    try {
      sessionStorage.setItem(
        COMPOSER_HANDOFF_KEY,
        JSON.stringify({
          title: data.title,
          description: data.description,
          subforum_id: data.subforum_id,
          privacy: data.privacy,
          anonymous: data.anonymous,
          is_ai_generated: Boolean(data.is_ai_generated),
        })
      );
    } catch {
      // sessionStorage unavailable (private mode etc.) - /composer just
      // opens with a clean draft instead of the current one.
    }
    bypassGuard();
    onClose();
    router.push(isEditMode && postData?.id ? `/composer?edit=${postData.id}` : "/composer");
  };

  const visibilityMenuItems = [
    {
      key: "public",
      label: (
        <div className="flex items-center gap-2">
          <IoEarth className="text-base" />
          <span>Công khai</span>
        </div>
      ),
    },
    {
      key: "followers",
      disabled: data.anonymous,
      label: (
        <div className="flex items-center gap-2">
          <svg
            xmlns="http://www.w3.org/2000/svg"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth={2}
            strokeLinecap="round"
            strokeLinejoin="round"
            className="w-4 h-4"
          >
            <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
            <circle cx="9" cy="7" r="4" />
            <path d="m22 21-2-2" />
            <path d="m16 16 2 2" />
          </svg>
          <span>Chỉ người theo dõi</span>
        </div>
      ),
    },
    {
      key: "private",
      label: (
        <div className="flex items-center gap-2">
          <svg
            xmlns="http://www.w3.org/2000/svg"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth={2}
            strokeLinecap="round"
            strokeLinejoin="round"
            className="w-4 h-4"
          >
            <rect width="18" height="11" x="3" y="11" rx="2" ry="2" />
            <circle cx="12" cy="16" r="1" />
            <path d="M7 11V7a5 5 0 0 1 10 0v4" />
          </svg>
          <span>Chỉ mình tôi</span>
        </div>
      ),
    },
  ];

  return (
    <>
      <Modal
        closable={{ "aria-label": "Custom Close Button" }}
        open={open}
        onOk={handleRequestClose}
        onCancel={handleRequestClose}
        footer={null}
        style={{ top: 40 }}
        className="custom-modal"
      >
        <div
          onDragEnter={handleFilesDragEnter}
          onDragOver={(e) => {
            e.preventDefault();
            if (isDraggableImageSource(e.dataTransfer)) {
              e.dataTransfer.dropEffect = "copy";
            }
          }}
          onDragLeave={handleFilesDragLeave}
          onDrop={handleFilesDrop}
        >
          <div className="flex flex-row justify-center items-center pb-[34px] relative">
            <h1 className="text-lg font-bold text-center absolute -top-1.5">
              {isEditMode ? 'Chỉnh sửa bài viết' : 'Tạo cuộc thảo luận'}
            </h1>
          </div>
          <hr className="absolute right-0 left-0 w-full" />
          <div className="flex flex-row items-center py-3">
            {data.anonymous ? (
              <div className="w-11 h-11 rounded-full bg-[#e9f1e9] dark:bg-[#1d281b] flex items-center justify-center text-[27px] font-semibold text-primary-500 dark:text-neutral-300">
                ?
              </div>
            ) : (
              <img
                src={`${process.env.NEXT_PUBLIC_API_URL}/v1.0/users/${currentUser?.username}/avatar`}
                alt={currentUser?.username}
                className="border w-11 h-11 rounded-full"
              />
            )}
            <div className="ml-2 min-w-0">
              <span className="text-base font-semibold mb-0.5 flex items-center min-w-0">
                {data.anonymous ? (
                  "Người dùng ẩn danh"
                ) : (
                  <UserName
                    name={currentUser?.profile_name || currentUser?.username}
                    theme={ownTheme}
                    variant="full"
                    verified={!!currentUser?.verified}
                  />
                )}
              </span>
              <Dropdown
                menu={{
                  items: visibilityMenuItems,
                  onClick: ({ key }) => handleVisibilityChange(key),
                }}
                trigger={["click"]}
                placement="bottomLeft"
              >
                <button className="flex items-center bg-gray-200 dark:bg-neutral-500 gap-x-0.5 rounded-md px-1.5 py-0.5 cursor-pointer w-max hover:bg-gray-300 dark:hover:bg-neutral-400 transition-colors">
                  {selectedVisibility === "public" ? (
                    <IoEarth className="text-base mt-[1px]" />
                  ) : selectedVisibility === "followers" ? (
                    <svg
                      xmlns="http://www.w3.org/2000/svg"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth={2}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      className="w-4 h-4 mt-[1px]"
                    >
                      <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
                      <circle cx="9" cy="7" r="4" />
                      <path d="m22 21-2-2" />
                      <path d="m16 16 2 2" />
                    </svg>
                  ) : (
                    <svg
                      xmlns="http://www.w3.org/2000/svg"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth={2}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      className="w-4 h-4 mt-[1px]"
                    >
                      <rect width="18" height="11" x="3" y="11" rx="2" ry="2" />
                      <circle cx="12" cy="16" r="1" />
                      <path d="M7 11V7a5 5 0 0 1 10 0v4" />
                    </svg>
                  )}
                  <span className="text-sm font-semibold">
                    {selectedVisibility === "public"
                      ? "Công khai"
                      : selectedVisibility === "followers"
                        ? "Chỉ người theo dõi"
                        : "Chỉ mình tôi"}
                  </span>
                  <IoCaretDown className="text-[9px] mt-[1px]" />
                </button>
              </Dropdown>
            </div>
          </div>
          <form onSubmit={handleSubmit} className="flex flex-col space-y-4">
            <CustomInput
              placeholder="Tiêu đề bài viết"
              value={data.title}
              onChange={(e) =>
                setData((prev) => ({ ...prev, title: e.target.value }))
              }
              error={errors.title}
            />
            <div className="rounded-md border shadow-sm pb-2 bg-gray-100 dark:bg-neutral-600 dark:!border-neutral-500">
              <MarkdownToolbar
                textareaRef={textareaRef}
                onTextChange={(value) =>
                  setData((prev) => ({ ...prev, description: value }))
                }
                isPreviewMode={isPreviewMode}
              />
              <div className="relative -mx-[1px] -mt-[1px]">
                {isPreviewMode ? (
                  <div className="min-h-[120px] p-3 bg-white dark:bg-[#3c3c3c] rounded-md border dark:!border-neutral-500">
                    <MarkdownRenderer content={data.description} />
                  </div>
                ) : (
                  <>
                    {/* contentEditable instead of a textarea+overlay pair - an
                        earlier textarea+overlay attempt kept drifting out of
                        sync with the real textarea's own text/caret metrics
                        (padding, selection rendering, font width rounding).
                        Mentions are colored via the CSS Custom Highlight API
                        (applyHighlights/richInput.js) instead of DOM spans, so
                        it never interferes with any IME - same technique as
                        ChatMessageInput. */}
                    <div
                      ref={divRef}
                      contentEditable
                      suppressContentEditableWarning
                      id="postDescription"
                      data-placeholder="Nội dung bài viết"
                      className="ce-input min-h-[120px] p-3 text-sm leading-[22px] bg-white dark:bg-[#3c3c3c] text-gray-900 dark:text-gray-100 outline-none whitespace-pre-wrap break-words overflow-y-auto"
                      spellCheck="false"
                      onInput={(e) => {
                        const el = e.currentTarget;
                        const offset = getCaretOffset(el);
                        const text = getContentText(el);
                        // Don't record history mid-IME-composition - the
                        // composing text isn't final yet, so it'd push a
                        // half-typed snapshot onto the undo stack.
                        if (!isComposingRef.current) {
                          recordDescriptionEdit(text, offset);
                        }
                        setData((prev) => ({ ...prev, description: text }));
                        handleDescriptionMentionChange(text, offset);
                        // The DOM itself is never touched here - only the
                        // CSS Custom Highlight API is updated (see
                        // applyHighlights/richInput.js), which colors text
                        // without mutating the contenteditable's node tree.
                        // That means normal typing, real IME composition,
                        // AND non-composition-event Linux input methods
                        // (ibus-unikey/fcitx5-Lotus's "X11 uinput" modes,
                        // which insert a Vietnamese tone mark via a
                        // synthesized raw backspace+retype outside any
                        // composition event) are all left completely
                        // undisturbed - there is no rebuild left to race with.
                        applyHighlights(el, text, false);
                      }}
                      onCompositionStart={() => {
                        isComposingRef.current = true;
                      }}
                      onCompositionEnd={(e) => {
                        isComposingRef.current = false;
                        const el = e.currentTarget;
                        const offset = getCaretOffset(el);
                        const text = getContentText(el);
                        recordDescriptionEdit(text, offset);
                        setData((prev) => ({ ...prev, description: text }));
                        handleDescriptionMentionChange(text, offset);
                        applyHighlights(el, text, false);
                      }}
                      onKeyDown={handleTextareaKeyDown}
                      onPaste={handleDescriptionPaste}
                    />
                    {showDescriptionSuggestions && (
                      <MentionSuggestionsDropdown
                        suggestions={descriptionSuggestions}
                        onSelect={(user) => {
                          programmaticChangeRef.current = true;
                          insertDescriptionMention(user);
                        }}
                        onClose={closeDescriptionSuggestions}
                        anchorRef={divRef}
                      />
                    )}
                  </>
                )}
                {errors.description && (
                  <div className="text-red-500 text-sm mt-1">
                    {errors.description}
                  </div>
                )}
              </div>
              <div className="px-3 flex items-center gap-x-2 mt-3 text-gray-500 dark:text-neutral-400">
                <a
                  href="/guide/markdown"
                  className="-mt-1.5 text-xs font-bold border-right pr-2 flex items-center"
                  target="_blank"
                >
                  <FaMarkdown className="mr-1" />
                  Hỗ trợ Markdown
                </a>
                <a
                  href="/policy/forum-rules"
                  className="-mt-1.5 text-xs font-bold flex items-center border-right pr-2"
                  target="_blank"
                >
                  <FaFileLines className="mr-1" />
                  Quy tắc
                </a>
                <button
                  type="button"
                  onClick={() => setIsPreviewMode(!isPreviewMode)}
                  className="-mt-1.5 text-xs font-bold flex items-center border-right pr-2"
                >
                  {isPreviewMode ? (
                    <>
                      <FaEdit className="mr-1" />
                      Chỉnh sửa
                    </>
                  ) : (
                    <>
                      <FaEye className="mr-1" />
                      Xem trước
                    </>
                  )}
                </button>


                <Tooltip title="Mở trình soạn thảo nâng cao (WYSIWYG, toàn màn hình)">
                  <button
                    type="button"
                    onClick={handleOpenAdvanced}
                    className="-mt-1.5 text-xs font-bold flex items-center hover:text-primary-500"
                  >
                    <FaExpand className="mr-1" />
                    Nâng cao
                  </button>
                </Tooltip>
              </div>
            </div>
            <Select
              value={selectedSubforum}
              onChange={handleSubforumChange}
              style={{ width: "100%" }}
              loading={loading}
              options={
                forumData?.main_categories
                  ?.filter(
                    (category) =>
                      category.subforums && category.subforums.length > 0
                  )
                  ?.map((category) => ({
                    label: <span>{category.name}</span>,
                    title: category.name,
                    options:
                      category.subforums?.map((subforum) => ({
                        label: <span>{subforum.name}</span>,
                        value: subforum.id,
                      })) || [],
                  })) || []
              }
              placeholder={loading ? "Đang tải..." : "Chọn chuyên mục phù hợp"}
              className="shadow-sm"
            />
            {errors.subforum_id && (
              <div className="text-red-500 text-sm">{errors.subforum_id}</div>
            )}

            {/* Anonymous Posting Switcher */}
            <div className="flex flex-col space-y-2 shadow-sm">
              <div className="flex items-center justify-between p-3 rounded-lg border dark:!border-neutral-500 bg-gray-50 dark:bg-neutral-700">
                <div className="flex flex-col">
                  <span className="text-sm font-medium text-gray-900 dark:text-gray-100">
                    Đăng ẩn danh
                  </span>
                  <span className="text-xs text-gray-500 dark:text-gray-400">
                    Người kiểm duyệt vẫn sẽ thấy thông tin của bạn
                  </span>
                </div>
                <Switch
                  checked={data.anonymous}
                  onChange={(checked) =>
                    setData((prev) => ({ ...prev, anonymous: checked }))
                  }
                  size="default"
                />
              </div>
              <div className="flex items-center justify-between p-3 rounded-lg border dark:!border-neutral-500 bg-gray-50 dark:bg-neutral-700">
                <div className="flex flex-col">
                  <span className="text-sm font-medium text-gray-900 dark:text-gray-100">
                    Nội dung do AI tạo
                  </span>
                  <span className="text-xs text-gray-500 dark:text-gray-400">
                    Đánh dấu nếu bài viết hoặc tệp đính kèm được tạo bởi AI
                  </span>
                </div>
                <Switch
                  checked={Boolean(data.is_ai_generated)}
                  onChange={(checked) =>
                    setData((prev) => ({ ...prev, is_ai_generated: checked }))
                  }
                  size="default"
                />
              </div>
            </div>

            {/* Images: New and Existing (drag to reorder) */}
            {images.length > 0 && (
              <SortableImageGrid
                className="mb-4"
                items={images}
                onReorder={reorderImages}
                onRemove={removeImage}
                getKey={(item) => item.uid}
                getSrc={(item) => (item.kind === "existing" ? item.url : item.preview)}
                getAlt={(_item, index) => `Ảnh ${index + 1}`}
              />
            )}

            {/* Videos: New and Existing */}
            {(videoPreviews.length > 0 || existingVideos.length > 0) && (
              <div className="grid grid-cols-4 gap-2 mb-4">
                {videoPreviews.map((preview, index) => (
                  <div key={preview.id} className="relative">
                    <video
                      src={preview.preview}
                      controls
                      className="border rounded-md dark:!border-neutral-500 w-full h-24 object-cover bg-black"
                    />
                    <button
                      type="button"
                      onClick={() => removeVideo(index)}
                      className="absolute -top-2 -right-2 bg-red-500 text-white rounded-full w-6 h-6 flex items-center justify-center hover:bg-red-600 transition-colors"
                    >
                      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4">
                        <path d="M18 6 6 18" /><path d="m6 6 12 12" />
                      </svg>
                    </button>
                  </div>
                ))}
                {existingVideos.map((vid) => (
                  <div key={`existing-video-${vid.id}`} className="relative">
                    <video
                      src={vid.url}
                      controls
                      className="border rounded-md dark:!border-neutral-500 w-full h-24 object-cover bg-black"
                    />
                    <button
                      type="button"
                      onClick={() => setExistingVideos(prev => prev.filter(item => item.id !== vid.id))}
                      className="absolute -top-2 -right-2 bg-red-500 text-white rounded-full w-6 h-6 flex items-center justify-center hover:bg-red-600 transition-colors"
                    >
                      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4">
                        <path d="M18 6 6 18" /><path d="m6 6 12 12" />
                      </svg>
                    </button>
                  </div>
                ))}
              </div>
            )}

            {/* Documents: New and Existing */}
            {(documentFiles.length > 0 || existingDocuments.length > 0) && (
              <div className="flex flex-col gap-2 mt-2 mb-4">
                {documentFiles.map((file, index) => (
                  <div key={`new-doc-${index}`} className="flex items-center justify-between p-2 bg-gray-100 dark:bg-neutral-600 rounded-md">
                    <div className="flex items-center overflow-hidden">
                      <FaFileLines size={16} className="text-blue-500 mr-2 flex-shrink-0" />
                      <span className="text-sm truncate">{file.name}</span>
                      <span className="text-xs text-gray-500 ml-2">({(file.size / 1024 / 1024).toFixed(2)} MB)</span>
                    </div>
                    <button type="button" onClick={() => removeDocument(index)} className="text-red-500 hover:text-red-700 ml-2">
                      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4">
                        <path d="M18 6 6 18" /><path d="m6 6 12 12" />
                      </svg>
                    </button>
                  </div>
                ))}
                {existingDocuments.map((doc) => (
                  <div key={`existing-doc-${doc.id}`} className="flex items-center justify-between p-2 bg-gray-100 dark:bg-neutral-600 rounded-md">
                    <div className="flex items-center overflow-hidden">
                      <FaFileLines size={16} className="text-blue-500 mr-2 flex-shrink-0" />
                      <span className="text-sm truncate">{doc.name || 'Tài liệu'}</span>
                      <span className="text-xs text-gray-500 ml-2">({doc.size ? (doc.size / 1024 / 1024).toFixed(2) : 0} MB)</span>
                    </div>
                    <button type="button" onClick={() => setExistingDocuments(prev => prev.filter(item => item.id !== doc.id))} className="text-red-500 hover:text-red-700 ml-2">
                      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4">
                        <path d="M18 6 6 18" /><path d="m6 6 12 12" />
                      </svg>
                    </button>
                  </div>
                ))}
              </div>
            )}

            <div className="flex flex-col gap-3">
              <div className="flex flex-row items-center rounded-lg border dark:!border-neutral-500 bg-gray-50 dark:bg-neutral-700 p-3 shadow-sm">
                <p className="text-sm font-medium flex-1">
                  Thêm vào bài viết của bạn
                  {(imageFiles.length > 0 || documentFiles.length > 0 || videoFiles.length > 0) && (
                    <span className="ml-2 text-primary-500 font-semibold">
                      ({imageFiles.length + documentFiles.length + videoFiles.length} đã chọn)
                    </span>
                  )}
                </p>
                <input
                  ref={imageInputRef}
                  id="fileInput"
                  accept="image/*"
                  type="file"
                  multiple
                  onChange={handleImageChange}
                  style={{ display: "none" }}
                />
                <input
                  ref={documentInputRef}
                  id="documentInput"
                  accept=".pdf,.doc,.docx,.txt"
                  type="file"
                  multiple
                  onChange={handleDocumentChange}
                  style={{ display: "none" }}
                />
                <input
                  ref={videoInputRef}
                  id="videoInput"
                  accept="video/mp4,video/quicktime,video/x-msvideo,video/webm,video/x-matroska,.mp4,.mov,.avi,.webm,.mkv"
                  type="file"
                  multiple
                  onChange={handleVideoChange}
                  style={{ display: "none" }}
                />
                <div className="flex gap-1">
                  <Button
                    size="small"
                    className="h-8 px-2 rounded-full border-0"
                    onClick={() => imageInputRef.current?.click()}
                  >
                    <svg
                      xmlns="http://www.w3.org/2000/svg"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth={2}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      className="lucide lucide-image h-4 w-4 text-emerald-500"
                    >
                      <rect
                        width={18}
                        height={18}
                        x={3}
                        y={3}
                        rx={2}
                        ry={2}
                      ></rect>
                      <circle cx={9} cy={9} r={2} />
                      <path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21" />
                    </svg>
                  </Button>
                  <Button
                    size="small"
                    className="h-8 px-2 rounded-full border-0"
                    onClick={() => documentInputRef.current?.click()}
                  >
                    <svg
                      xmlns="http://www.w3.org/2000/svg"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth={2}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      className="h-4 w-4 text-blue-500"
                    >
                      <path d="M14.5 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7.5L14.5 2z" />
                      <polyline points="14 2 14 8 20 8" />
                    </svg>
                  </Button>
                  <Button
                    size="small"
                    className="h-8 px-2 rounded-full border-0"
                    onClick={() => videoInputRef.current?.click()}
                  >
                    <svg
                      xmlns="http://www.w3.org/2000/svg"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth={2}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      className="h-4 w-4 text-purple-500"
                    >
                      <path d="m22 8-6 4 6 4V8Z" />
                      <rect width={14} height={12} x={2} y={6} rx={2} ry={2} />
                    </svg>
                  </Button>
                </div>
              </div>
              {isDraggingFiles && (
                <div
                  role="button"
                  tabIndex={0}
                  onClick={() => imageInputRef.current?.click()}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      imageInputRef.current?.click();
                    }
                  }}
                  className="rounded-lg border-2 border-dashed border-emerald-500 bg-emerald-50 p-4 text-center transition-colors dark:bg-emerald-950/30"
                >
                  <p className="text-sm font-medium">
                    Kéo và thả ảnh, video hoặc tài liệu vào đây
                  </p>
                  <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                    Ảnh tối đa 10MB, video tối đa 100MB, tài liệu PDF/DOC/DOCX/TXT tối đa 25MB
                  </p>
                </div>
              )}
            </div>
            {processing && uploadStage && (imageFiles.length > 0 || videoFiles.length > 0 || documentFiles.length > 0) && (
              <div className="w-full">
                <div className="flex justify-between text-xs text-gray-500 dark:text-gray-400 mb-1">
                  <span>{uploadStage === "compressing" ? "Đang nén ảnh/video..." : "Đang tải lên..."}</span>
                  <span>{uploadProgress}%</span>
                </div>
                <div className="w-full h-2 bg-gray-200 dark:bg-neutral-600 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-primary-500 transition-all duration-200"
                    style={{ width: `${uploadProgress}%` }}
                  />
                </div>
              </div>
            )}
            <CustomColorButton
              block
              bgColor="#318527"
              className="text-base font-semibold py-[19px] mb-1.5"
              type="submit"
              disabled={processing}
              onClick={handleSubmit}
            >
              {processing ? (isEditMode ? "Đang cập nhật..." : "Đang đăng...") : (isEditMode ? "Cập nhật" : "Đăng")}
            </CustomColorButton>
          </form >
        </div >
      </Modal >
      {confirmModal}
    </>
  );
};

export default CreatePostModal;
