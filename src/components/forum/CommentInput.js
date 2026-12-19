"use client";

import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";
import { Button, Popover, Dropdown, message } from "antd";
import { LuType, LuArrowUp, LuChevronDown } from "react-icons/lu";
import { RiEmojiStickerLine, RiImageAddLine } from "react-icons/ri";
import { useAuthContext } from "@/contexts/Support";
import { useTheme } from "@/contexts/themeContext";

const Picker = dynamic(() => import("@emoji-mart/react"), { ssr: false });
import MarkdownToolbar from "@/components/ui/MarkdownToolbar";
import MarkdownRenderer from "@/components/ui/MarkdownRenderer";
import MentionSuggestionsDropdown from "@/components/ui/MentionSuggestionsDropdown";
import SlashCommandSuggestionsDropdown from "@/components/ui/SlashCommandSuggestionsDropdown";
import { useMentionInput } from "@/hooks/useMentionInput";
import { COMMENT_AI_COMMANDS, useSlashCommandInput } from "@/hooks/useSlashCommandInput";
import { buildHtml, getCaretOffset, setCaretOffset, getContentText, makeProxyRef, applyHighlights } from "@/utils/richInput";
import SortableImageGrid, { arrayMove } from "@/components/ui/SortableImageGrid";
import GifPicker from "@/components/forum/GifPicker";

const MAX_IMAGES = 10;

export function CommentInput({
  placeholder = "Nhập bình luận của bạn...",
  onSubmit,
  onCancel,
  focus = false,
}) {
  const [comment, setComment] = useState("");
  const [isFocused, setIsFocused] = useState(false);
  const [showEmoji, setShowEmoji] = useState(false);
  const [showGifPicker, setShowGifPicker] = useState(false);
  const [isAnonymous, setIsAnonymous] = useState(false);
  const [showMarkdownToolbarState, setShowMarkdownToolbarState] = useState(false);
  const [isPreviewMode, setIsPreviewMode] = useState(false);
  // Array of { file, previewUrl }
  const [selectedImages, setSelectedImages] = useState([]);
  const wrapperRef = useRef(null);
  const divRef = useRef(null);
  const imageInputRef = useRef(null);
  const isComposingRef = useRef(false);

  // Proxy ref compatible with useMentionInput AND MarkdownToolbar
  const textareaRef = useRef(makeProxyRef(() => divRef.current, setComment));
  const { currentUser } = useAuthContext();
  const { theme } = useTheme();

  const {
    handleChange: handleMentionChange,
    insertMention,
    showSuggestions,
    suggestions,
    closeSuggestions,
  } = useMentionInput({ value: comment, onChange: setComment, inputRef: textareaRef });

  const {
    handleChange: handleSlashChange,
    selectCommand: selectSlashCommand,
    showSuggestions: showSlashSuggestions,
    suggestions: slashSuggestions,
    closeSuggestions: closeSlashSuggestions,
  } = useSlashCommandInput({ value: comment, onChange: setComment, commands: COMMENT_AI_COMMANDS });

  const handleSubmit = () => {
    if (comment.trim() || selectedImages.length > 0) {
      onSubmit?.(comment.trim(), isAnonymous, selectedImages.map((i) => i.file));
      if (comment !== "") {
        programmaticChangeRef.current = true;
        setComment("");
      } else if (divRef.current) {
        divRef.current.innerHTML = "";
        applyHighlights(divRef.current, "", true, true);
      }
      setIsAnonymous(false);
      setIsPreviewMode(false);
      setShowGifPicker(false);
      selectedImages.forEach((i) => URL.revokeObjectURL(i.previewUrl));
      setSelectedImages([]);
    }
  };

  const handleCancel = () => {
    if (comment !== "") {
      programmaticChangeRef.current = true;
      setComment("");
    } else if (divRef.current) {
      divRef.current.innerHTML = "";
      applyHighlights(divRef.current, "");
    }
    setIsFocused(false);
    setIsAnonymous(false);
    setIsPreviewMode(false);
    setShowGifPicker(false);
    selectedImages.forEach((i) => URL.revokeObjectURL(i.previewUrl));
    setSelectedImages([]);
    onCancel?.();
  };

  const handleImageSelect = (e) => {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;
    setSelectedImages((prev) => {
      const remaining = MAX_IMAGES - prev.length;
      const toAdd = files.slice(0, remaining).map((file) => ({
        file,
        previewUrl: URL.createObjectURL(file),
      }));
      return [...prev, ...toAdd];
    });
    setIsFocused(true);
    e.target.value = "";
  };

  const handleRemoveImage = (index) => {
    setSelectedImages((prev) => {
      URL.revokeObjectURL(prev[index].previewUrl);
      return prev.filter((_, i) => i !== index);
    });
  };

  const handleReorderImages = (fromIndex, toIndex) => {
    setSelectedImages((prev) => arrayMove(prev, fromIndex, toIndex));
  };

  const handleGifSelect = async (gif) => {
    if (selectedImages.length >= MAX_IMAGES) {
      message.warning(`Mỗi bình luận tối đa ${MAX_IMAGES} ảnh`);
      return;
    }
    try {
      const response = await fetch(gif.url);
      if (!response.ok) throw new Error("GIF download failed");
      const blob = await response.blob();
      const file = new File([blob], `cbh-${gif.id || Date.now()}.gif`, {
        type: "image/gif",
      });
      setSelectedImages((prev) => [
        ...prev,
        { file, previewUrl: URL.createObjectURL(file), isGif: true },
      ]);
      setIsFocused(true);
      setShowGifPicker(false);
    } catch {
      message.error("Không thể tải GIF này. Vui lòng thử lại.");
    }
  };

  const handleTogglePreview = () => setIsPreviewMode((p) => !p);

  const identityMenuItems = [
    {
      key: "public",
      label: (
        <div className="flex items-center gap-2">
          <img
            src={`${process.env.NEXT_PUBLIC_API_URL}/v1.0/users/${currentUser?.username}/avatar`}
            alt="Avatar của bạn"
            className="w-6 h-6 rounded-full"
          />
          <span>{currentUser?.profile_name || currentUser?.username}</span>
        </div>
      ),
      onClick: () => setIsAnonymous(false),
    },
    {
      key: "anonymous",
      label: (
        <div className="flex items-center gap-2">
          <div className="w-6 h-6 rounded-full bg-[#e9f1e9] dark:bg-[#1d281b] flex items-center justify-center">
            <span className="text-xs text-primary-500 dark:text-neutral-300">?</span>
          </div>
          <span>Ẩn danh</span>
        </div>
      ),
      onClick: () => setIsAnonymous(true),
    },
  ];

  const handleKeyDown = (e) => {
    if (e.nativeEvent.isComposing || isComposingRef.current || e.keyCode === 229) return;
    if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) handleSubmit();
    if (e.key === "Escape") handleCancel();
  };

  const insertEmojiAtCursor = (emojiNative) => {
    const el = divRef.current;
    if (!el) {
      setComment((prev) => prev + emojiNative);
      return;
    }
    el.focus();
    const offset = getCaretOffset(el);
    const text = getContentText(el);
    const newText = text.slice(0, offset) + emojiNative + text.slice(offset);
    el.innerHTML = buildHtml(newText);
    const newOffset = offset + emojiNative.length;
    setCaretOffset(el, newOffset);
    applyHighlights(el, newText);
    setComment(newText);
  };

  useEffect(() => {
    function handleClickOutside(event) {
      if (isPreviewMode) return;
      if (
        wrapperRef.current &&
        !wrapperRef.current.contains(event.target) &&
        !document.querySelector(".ant-popover")?.contains(event.target)
      ) {
        setIsFocused(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [isPreviewMode]);

  useEffect(() => {
    if (focus && divRef.current) {
      setIsFocused(true);
      divRef.current.focus();
    }
  }, [focus]);

  // Set right before every setComment() call that changes the text from
  // *outside* the div's own native editing (submit clear, cancel clear) -
  // emoji/mention insertion already write directly to el.innerHTML
  // themselves before calling setComment, and normal typing obviously
  // shouldn't trigger a resync of what the user just typed. This effect
  // used to instead compare getContentText(el) against `comment` to infer
  // whether a resync was needed, but that comparison can race: some Linux
  // IMEs (ibus-unikey/Lotus in "X11 uinput" mode) fire a very fast native
  // backspace-then-retype sequence outside any composition event, and if a
  // second native edit lands on the DOM before this effect's read, it sees
  // content newer than the `comment` closure it's about to force back in -
  // reverting the second edit and dropping/corrupting the character. An
  // explicit flag has no such race: it's true if and only if this effect is
  // the one that's actually supposed to act.
  const programmaticChangeRef = useRef(false);

  useEffect(() => {
    if (!programmaticChangeRef.current) return;
    programmaticChangeRef.current = false;
    if (isComposingRef.current) return;
    const el = divRef.current;
    if (!el) return;
    el.innerHTML = buildHtml(comment);
    applyHighlights(el, comment, true, true);
  }, [comment]);

  return (
    <div className="w-full max-w-4xl mx-auto" ref={wrapperRef}>
      <div
        onClick={() => setIsFocused(true)}
        className={`
        relative border rounded-2xl
        transition-all duration-200 dark:!border-gray-600
        ${isFocused ? "ring-2 ring-ring/20" : ""}
      `}
      >
        <div className={`flex gap-3 p-4 pb-0 ${!isFocused ? "pb-3" : ""}`}>
          <div className="relative flex-none self-start">
            {isAnonymous ? (
              <div className="w-8 h-8 rounded-full bg-[#e9f1e9] dark:bg-[#1d281b] flex items-center justify-center flex-shrink-0">
                <span className="text-xs text-primary-500 dark:text-neutral-300 font-medium">?</span>
              </div>
            ) : (
              <img
                src={`${process.env.NEXT_PUBLIC_API_URL}/v1.0/users/${currentUser?.username}/avatar`}
                alt="Avatar của bạn"
                className="w-8 h-8 rounded-full flex-shrink-0"
              />
            )}
            <Dropdown menu={{ items: identityMenuItems }} trigger={["click"]} placement="bottomLeft">
              <Button
                size="small"
                className="absolute -bottom-1 -right-1 w-4 h-4 p-0 rounded-full !bg-white border border-gray-300 hover:bg-gray-50 flex items-center justify-center"
              >
                <LuChevronDown className="w-3 h-3 text-gray-600" />
              </Button>
            </Dropdown>
          </div>
          <div className="flex-1">
            {isPreviewMode ? (
              <div className="min-h-[24px] p-2 text-sm bg-gray-50 dark:bg-gray-800 rounded border mb-3">
                <MarkdownRenderer content={comment} />
              </div>
            ) : (
              <div className="relative mt-1" style={{ transform: "translateZ(0)", WebkitTransform: "translateZ(0)" }}>
                <div
                  ref={divRef}
                  contentEditable
                  suppressContentEditableWarning
                  onInput={(e) => {
                    const el = e.currentTarget;
                    const offset = getCaretOffset(el);
                    const text = getContentText(el);
                    setComment(text);
                    handleMentionChange(text, offset);
                    handleSlashChange(text);
                    // The DOM itself is never touched here - only the CSS
                    // Custom Highlight API is updated (see applyHighlights/
                    // richInput.js), which colors text without mutating the
                    // contenteditable's node tree. That means normal typing,
                    // real IME composition, AND non-composition-event Linux
                    // input methods (ibus-unikey/fcitx5-Lotus's "X11 uinput"
                    // modes, which insert a Vietnamese tone mark via a
                    // synthesized raw backspace+retype outside any
                    // composition event) are all left completely
                    // undisturbed - there is no rebuild left to race with.
                    applyHighlights(el, text, true, true);
                  }}
                  onCompositionStart={() => {
                    isComposingRef.current = true;
                  }}
                  onCompositionEnd={(e) => {
                    isComposingRef.current = false;
                    const el = e.currentTarget;
                    const offset = getCaretOffset(el);
                    const text = getContentText(el);
                    setComment(text);
                    handleMentionChange(text, offset);
                    handleSlashChange(text);
                    applyHighlights(el, text, true, true);
                  }}
                  onFocus={() => setIsFocused(true)}
                  onKeyDown={handleKeyDown}
                  data-placeholder={placeholder}
                  className="
                    ce-input
                    w-full bg-transparent border-none outline-none resize-none
                    text-sm min-h-[24px] leading-6
                    text-gray-900 dark:text-gray-100
                    focus:outline-none focus:ring-0
                    whitespace-pre-wrap break-words overflow-y-auto
                  "
                  style={{
                    maxHeight: "120px",
                    transform: "translateZ(0)",
                    WebkitTransform: "translateZ(0)",
                    backfaceVisibility: "hidden",
                    WebkitBackfaceVisibility: "hidden",
                  }}
                />
                {showSuggestions && (
                  <MentionSuggestionsDropdown
                    suggestions={suggestions}
                    onSelect={(user) => {
                      programmaticChangeRef.current = true;
                      insertMention(user);
                    }}
                    onClose={closeSuggestions}
                    anchorRef={divRef}
                  />
                )}
                {showSlashSuggestions && (
                  <SlashCommandSuggestionsDropdown
                    suggestions={slashSuggestions}
                    onSelect={(item) => {
                      programmaticChangeRef.current = true;
                      selectSlashCommand(item);
                      requestAnimationFrame(() => {
                        if (divRef.current) {
                          divRef.current.focus();
                          setCaretOffset(divRef.current, `${item.command} `.length);
                        }
                      });
                    }}
                    onClose={closeSlashSuggestions}
                    anchorRef={divRef}
                  />
                )}
              </div>
            )}

            {/* Image previews (drag to reorder) */}
            {selectedImages.length > 0 && (
              <SortableImageGrid
                className="mt-2 mb-1"
                items={selectedImages}
                onReorder={handleReorderImages}
                onRemove={handleRemoveImage}
                getKey={(img) => img.previewUrl}
                getSrc={(img) => img.previewUrl}
                getAlt={(_img, index) => `Ảnh ${index + 1}`}
                gridClassName="flex flex-wrap gap-2"
                tileClassName="h-20 w-20"
                imageClassName="h-20 w-20 rounded-lg border object-cover"
                removeButtonClassName="absolute -top-1.5 -right-1.5 z-20 w-5 h-5 rounded-full bg-gray-800/80 text-white flex items-center justify-center hover:bg-gray-900"
                trailingSlot={
                  selectedImages.length < MAX_IMAGES ? (
                    <button
                      type="button"
                      onClick={() => imageInputRef.current?.click()}
                      className="h-20 w-20 rounded-lg border-2 border-dashed border-gray-300 dark:border-gray-600 flex items-center justify-center text-gray-400 hover:border-gray-400 hover:text-gray-500 transition-colors"
                    >
                      <RiImageAddLine className="w-5 h-5" />
                    </button>
                  ) : null
                }
              />
            )}
          </div>
        </div>

        <div
          className={`flex items-center justify-between px-4 ${
            !showMarkdownToolbarState && "pb-4"
          } ml-11 ${isFocused ? "fade-in-bottom" : "hidden"}`}
        >
          {/* Left side controls */}
          <div className="flex items-center gap-2">
            <Popover
              open={showEmoji}
              onOpenChange={(open) => setShowEmoji(open)}
              trigger={["click"]}
              placement="topLeft"
              content={
                showEmoji ? (
                  <div>
                    <Picker
                      data={async () => (await import("@emoji-mart/data")).default}
                      onEmojiSelect={(emoji) => insertEmojiAtCursor(emoji.native)}
                      previewPosition="none"
                      searchPosition="none"
                      navPosition="top"
                      locale="vi"
                      skinTonePosition="none"
                      theme={theme}
                    />
                  </div>
                ) : null
              }
              styles={{ body: { padding: 0 } }}
            >
              <Button
                variant="ghost"
                size="sm"
                className="h-8 w-8 p-0 rounded-full hover:bg-muted"
                onClick={() => setShowEmoji(!showEmoji)}
              >
                <RiEmojiStickerLine className="h-5 w-5 text-muted-foreground" />
              </Button>
            </Popover>
            <input
              ref={imageInputRef}
              type="file"
              accept="image/jpeg,image/jpg,image/png,image/gif,image/webp"
              multiple
              className="hidden"
              onChange={handleImageSelect}
            />
            <Button
              variant="ghost"
              size="sm"
              aria-label="Chọn GIF"
              title="Chọn GIF"
              className="h-8 min-w-8 rounded-full px-1.5 text-[10px] font-bold tracking-wide text-muted-foreground hover:bg-muted"
              onClick={() => {
                setShowGifPicker((open) => !open);
                setIsFocused(true);
              }}
              disabled={selectedImages.length >= MAX_IMAGES}
            >
              GIF
            </Button>
            <Button
              variant="ghost"
              size="sm"
              className="h-8 w-8 p-0 rounded-full hover:bg-muted"
              onClick={() => imageInputRef.current?.click()}
              disabled={selectedImages.length >= MAX_IMAGES}
            >
              <RiImageAddLine className="h-4 w-4 text-muted-foreground" />
            </Button>
            <Button
              variant="ghost"
              size="sm"
              className="h-8 w-8 p-0 rounded-full hover:bg-muted"
              onClick={() => setShowMarkdownToolbarState(!showMarkdownToolbarState)}
            >
              <LuType className="h-4 w-4 text-muted-foreground" />
            </Button>
          </div>

          {/* Right side actions */}
          <div className="flex items-center gap-2">
            <Button
              size="sm"
              onClick={handleSubmit}
              disabled={!comment.trim() && selectedImages.length === 0}
              className="!bg-primary-500 hover:!bg-primary-600 disabled:!bg-primary-200 disabled:!text-gray-400 text-white rounded-full h-8 w-8 p-0"
            >
              <LuArrowUp className="h-4 w-4" />
            </Button>
          </div>
        </div>

        {showGifPicker && isFocused && (
          <div className="ml-11 px-4 pb-3">
            <GifPicker onSelect={handleGifSelect} onClose={() => setShowGifPicker(false)} />
          </div>
        )}

        {/* Markdown Toolbar */}
        {isFocused && (
          <div className={`ml-11 ${showMarkdownToolbarState ? "fade-in-bottom" : "hidden"}`}>
            <MarkdownToolbar
              textareaRef={textareaRef}
              onTextChange={setComment}
              onTogglePreview={handleTogglePreview}
              isPreviewMode={isPreviewMode}
            />
          </div>
        )}
      </div>
    </div>
  );
}
