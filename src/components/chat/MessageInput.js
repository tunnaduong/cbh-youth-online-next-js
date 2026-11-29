"use client";

import dynamic from "next/dynamic";
import { useState, useRef, useEffect, useCallback } from "react";
import { Button, Popover } from "antd";
import { Send, Paperclip, Pencil, X, FileText, Video, Undo2 } from "lucide-react";
import { RiEmojiStickerLine } from "react-icons/ri";
import { useTheme } from "@/contexts/themeContext";

const Picker = dynamic(() => import("@emoji-mart/react"), { ssr: false });
import MentionSuggestionsDropdown from "@/components/ui/MentionSuggestionsDropdown";
import SlashCommandSuggestionsDropdown from "@/components/ui/SlashCommandSuggestionsDropdown";
import { useMentionInput } from "@/hooks/useMentionInput";
import { useSlashCommandInput } from "@/hooks/useSlashCommandInput";
import { buildHtml, getCaretOffset, setCaretOffset, getContentText, makeProxyRef, applyHighlights } from "@/utils/richInput";

function EditComposerBar({ editingMessage, onCancel }) {
  if (!editingMessage) return null;
  return (
    <div className="flex items-center gap-2 px-1 py-1.5 mb-1 rounded border-l-[3px] border-blue-500 bg-gray-100 dark:bg-neutral-700">
      <div className="flex-1 min-w-0">
        <p className="text-[11px] font-semibold text-blue-500 flex items-center gap-1 truncate">
          <Pencil className="w-3 h-3" /> Đang sửa tin nhắn
        </p>
        <p className="text-[12px] truncate text-gray-600 dark:text-gray-300 overflow-hidden whitespace-nowrap">
          {editingMessage.content}
        </p>
      </div>
      <button type="button" onClick={onCancel} className="p-1 rounded-full hover:bg-gray-200 dark:hover:bg-neutral-600 text-gray-500 flex-shrink-0">
        <X className="w-3.5 h-3.5" />
      </button>
    </div>
  );
}

function ReplyComposerBar({ replyingTo, onCancel }) {
  if (!replyingTo) return null;
  const name = replyingTo.sender?.profile_name || replyingTo.sender?.username || "Ai đó";
  const resolveUrl = (url) =>
    !url ? url : url.startsWith("http") || url.startsWith("blob:") ? url : `${process.env.NEXT_PUBLIC_API_URL}${url}`;

  const preview =
    replyingTo.is_recalled ? (
      <span className="flex items-center gap-1 opacity-70 italic"><Undo2 className="w-3.5 h-3.5" /> Tin nhắn đã bị thu hồi</span>
    ) : replyingTo.type === "image" ? (
      <span className="flex items-center gap-1.5">
        {replyingTo.file_url && <img src={resolveUrl(replyingTo.file_url)} alt="" className="w-6 h-6 rounded object-cover flex-shrink-0" />}
        <span className="truncate opacity-70">Hình ảnh</span>
      </span>
    ) : replyingTo.type === "video" ? (
      <span className="flex items-center gap-1 opacity-70"><Video className="w-3.5 h-3.5" /> Video</span>
    ) : replyingTo.type === "file" ? (
      <span className="flex items-center gap-1 opacity-70"><FileText className="w-3.5 h-3.5" /> Tệp đính kèm</span>
    ) : (
      <span className="truncate opacity-70">{replyingTo.content}</span>
    );

  return (
    <div className="flex items-center gap-2 px-1 py-1.5 mb-1 rounded border-l-[3px] border-[#319527] bg-gray-100 dark:bg-neutral-700">
      <div className="flex-1 min-w-0">
        <p className="text-[11px] font-semibold text-[#319527] truncate">
          Đang trả lời {replyingTo.isSelf ? "chính bạn" : name}
        </p>
        <div className="text-[12px] whitespace-nowrap overflow-hidden">{preview}</div>
      </div>
      <button type="button" onClick={onCancel} className="p-1 rounded-full hover:bg-gray-200 dark:hover:bg-neutral-600 text-gray-500 flex-shrink-0">
        <X className="w-3.5 h-3.5" />
      </button>
    </div>
  );
}

export default function MessageInput({
  onSend, onSendFile, sending, loggedIn,
  replyingTo, onCancelReply,
  editingMessage, onSaveEdit, onCancelEdit,
  conversationId,
}) {
  const [message, setMessage] = useState("");
  const [guestName, setGuestName] = useState("");
  const [showGuestNameInput, setShowGuestNameInput] = useState(false);
  const [showEmoji, setShowEmoji] = useState(false);
  const divRef = useRef(null);
  const fileInputRef = useRef(null);
  const isComposingRef = useRef(false);
  const { theme } = useTheme();

  // Proxy ref compatible with useMentionInput
  const textareaRef = useRef(makeProxyRef(() => divRef.current, setMessage, true, true));

  const {
    handleChange: handleMentionChange,
    insertMention,
    showSuggestions,
    suggestions,
    closeSuggestions,
  } = useMentionInput({
    value: message,
    onChange: setMessage,
    conversationId: loggedIn ? conversationId : null,
    inputRef: textareaRef,
  });

  const {
    handleChange: handleSlashChange,
    selectCommand,
    showSuggestions: showSlashSuggestions,
    suggestions: slashSuggestions,
    closeSuggestions: closeSlashSuggestions,
  } = useSlashCommandInput({ value: message, onChange: setMessage });

  // Set right before every setMessage() call that changes the text from
  // *outside* the div's own native editing (edit-mode prefill/clear,
  // post-submit clear) - emoji insertion and paste already write directly
  // to el.innerHTML themselves before calling setMessage, and normal typing
  // obviously shouldn't trigger a resync of what the user just typed. This
  // effect used to instead compare getContentText(el) against `message` to
  // infer whether a resync was needed, but that comparison can race: some
  // Linux IMEs (ibus-unikey/Lotus in "X11 uinput" mode) fire a very fast
  // native backspace-then-retype sequence outside any composition event, and
  // if a second native edit lands on the DOM before this effect's read, it
  // sees content newer than the `message` closure it's about to force back
  // in - reverting the second edit and dropping/corrupting the character.
  // An explicit flag has no such race: it's true if and only if this effect
  // is the one that's actually supposed to act.
  const programmaticChangeRef = useRef(false);

  useEffect(() => {
    if (!programmaticChangeRef.current) return;
    programmaticChangeRef.current = false;
    if (isComposingRef.current) return;
    const el = divRef.current;
    if (!el) return;
    el.innerHTML = buildHtml(message);
    if (message) setCaretOffset(el, message.length);
    applyHighlights(el, message, true, true);
  }, [message]);

  useEffect(() => {
    programmaticChangeRef.current = true;
    if (editingMessage) {
      setMessage(editingMessage.content || "");
      setTimeout(() => divRef.current?.focus(), 0);
    } else {
      setMessage("");
    }
  }, [editingMessage?.id]);

  useEffect(() => {
    console.log("[MessageInput] loggedIn:", loggedIn);
    if (!loggedIn) {
      const savedGuestName = localStorage.getItem("chat_guest_name");
      if (savedGuestName) {
        setGuestName(savedGuestName);
        setShowGuestNameInput(false);
      } else {
        setShowGuestNameInput(true);
      }
    } else {
      setShowGuestNameInput(false);
      setGuestName("");
    }
  }, [loggedIn]);

  const handleSubmit = useCallback(async () => {
    if (!message.trim()) return;
    try {
      if (editingMessage) {
        await onSaveEdit(message.trim());
        programmaticChangeRef.current = true;
        setMessage("");
        return;
      }
      if (loggedIn) {
        await onSend(message, null, replyingTo?.id || null);
        onCancelReply?.();
      } else {
        if (!guestName?.trim()) {
          setShowGuestNameInput(true);
          alert("Vui lòng nhập tên hiển thị");
          return;
        }
        localStorage.setItem("chat_guest_name", guestName.trim());
        await onSend(message, guestName.trim());
      }
      programmaticChangeRef.current = true;
      setMessage("");
      if (!loggedIn && guestName) setShowGuestNameInput(false);
    } catch (error) {
      console.error("[MessageInput] Error in handleSubmit:", error);
    }
  }, [message, editingMessage, loggedIn, replyingTo, guestName, onSend, onSaveEdit, onCancelReply]);

  const handleInput = useCallback((e) => {
    const el = e.currentTarget;
    const offset = getCaretOffset(el);
    const text = getContentText(el);
    setMessage(text);
    handleMentionChange(text, offset);
    handleSlashChange(text);
    // The DOM itself is never touched here - only the CSS Custom Highlight
    // API is updated (see applyHighlights/richInput.js), which colors text
    // without mutating the contenteditable's node tree. That means normal
    // typing, real IME composition, AND non-composition-event Linux input
    // methods (ibus-unikey/fcitx5-Lotus's "X11 uinput" modes, which insert a
    // Vietnamese tone mark via a synthesized raw backspace+retype outside
    // any composition event) are all left completely undisturbed - there is
    // no rebuild left to race with.
    applyHighlights(el, text, true, true);
  }, [handleMentionChange, handleSlashChange]);

  const handleCompositionStart = useCallback(() => {
    isComposingRef.current = true;
  }, []);

  const handleCompositionEnd = useCallback((e) => {
    isComposingRef.current = false;
    handleInput(e);
  }, [handleInput]);

  const handleKeyDown = useCallback((e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      if (e.nativeEvent.isComposing || isComposingRef.current || e.keyCode === 229) return;
      e.preventDefault();
      handleSubmit();
    }
  }, [handleSubmit]);

  const handlePaste = useCallback(async (e) => {
    if (!onSendFile || !loggedIn) return;
    const items = Array.from(e.clipboardData?.items || []);
    const fileItem = items.find((item) => item.kind === "file");
    if (!fileItem) return;
    e.preventDefault();
    const file = fileItem.getAsFile();
    if (!file) return;
    try {
      await onSendFile(file);
    } catch (error) {
      console.error("[MessageInput] Error sending pasted file:", error);
    }
  }, [onSendFile, loggedIn]);

  const handleFileChange = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || !onSendFile || !loggedIn) return;
    try { await onSendFile(file); } catch (error) {
      console.error("[MessageInput] Error sending file:", error);
    }
  };

  const insertEmoji = useCallback((emoji) => {
    const el = divRef.current;
    if (!el) {
      setMessage((prev) => prev + emoji);
      return;
    }
    el.focus();
    const offset = getCaretOffset(el);
    const text = getContentText(el);
    const newText = text.slice(0, offset) + emoji + text.slice(offset);
    el.innerHTML = buildHtml(newText);
    const newOffset = offset + emoji.length;
    setCaretOffset(el, newOffset);
    applyHighlights(el, newText, true, true);
    setMessage(newText);
    handleMentionChange(newText, newOffset);
  }, [handleMentionChange]);

  return (
    <div className="space-y-2">
      <EditComposerBar editingMessage={editingMessage} onCancel={onCancelEdit} />
      <ReplyComposerBar replyingTo={replyingTo} onCancel={onCancelReply} />

      {!loggedIn && showGuestNameInput && (
        <div className="mb-2">
          <input
            type="text"
            placeholder="Nhập tên hiển thị của bạn..."
            value={guestName}
            onChange={(e) => setGuestName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && guestName.trim()) {
                setShowGuestNameInput(false);
                localStorage.setItem("chat_guest_name", guestName.trim());
              }
            }}
            className="border border-gray-300 dark:border-neutral-600 rounded px-3 py-1.5 text-sm w-full max-w-[calc(100%-60px)] bg-white dark:bg-neutral-600 text-gray-900 dark:text-gray-100 focus:outline-none focus:border-[#319527] focus:shadow-[0_0_0_2px_rgba(49,149,39,0.1)]"
          />
          <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
            Tên này sẽ được hiển thị khi bạn gửi tin nhắn
          </p>
        </div>
      )}

      <div className="flex items-end gap-2">
        <div className="flex-1 relative" style={{ transform: "translateZ(0)", WebkitTransform: "translateZ(0)" }}>
          <div
            ref={divRef}
            contentEditable={!sending}
            suppressContentEditableWarning
            onInput={handleInput}
            onKeyDown={handleKeyDown}
            onCompositionStart={handleCompositionStart}
            onCompositionEnd={handleCompositionEnd}
            onPaste={handlePaste}
            data-placeholder="Viết một tin nhắn..."
            style={{
              maxHeight: "144px",
              transform: "translateZ(0)",
              WebkitTransform: "translateZ(0)",
              backfaceVisibility: "hidden",
              WebkitBackfaceVisibility: "hidden",
            }}
            className="
              ce-input
              w-full min-h-[38px]
              px-3 py-2
              text-sm leading-[1.375rem]
              text-gray-900 dark:text-gray-100
              bg-white dark:bg-neutral-600
              border border-gray-300 dark:border-[#585857]
              rounded-lg
              focus:outline-none focus:border-[#319527] focus:shadow-[0_0_0_2px_rgba(49,149,39,0.1)]
              whitespace-pre-wrap break-words overflow-y-auto
            "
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
                selectCommand(item);
              }}
              onClose={closeSlashSuggestions}
              anchorRef={divRef}
            />
          )}
        </div>

        {loggedIn && (
          <>
            <input ref={fileInputRef} type="file" onChange={handleFileChange} style={{ display: "none" }} />
            <button
              className="p-2 hover:bg-gray-200 dark:hover:bg-neutral-700 rounded transition flex items-center justify-center flex-shrink-0"
              title="Đính kèm ảnh, video hoặc tệp"
              disabled={sending}
              onClick={() => fileInputRef.current?.click()}
            >
              <Paperclip className="w-4 h-4 text-gray-600 dark:text-gray-400" />
            </button>
          </>
        )}

        <Popover
          trigger="click"
          placement="topLeft"
          open={showEmoji}
          onOpenChange={(open) => setShowEmoji(open)}
          content={
            showEmoji ? (
              <div>
                <Picker
                  data={async () => (await import("@emoji-mart/data")).default}
                  onEmojiSelect={(emoji) => insertEmoji(emoji.native)}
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
          <button
            className="p-2 hover:bg-gray-200 dark:hover:bg-neutral-700 rounded transition flex items-center justify-center flex-shrink-0"
            title="Emoji"
          >
            <RiEmojiStickerLine className="w-4 h-4 text-gray-600 dark:text-gray-400" />
          </button>
        </Popover>

        <Button
          onClick={handleSubmit}
          disabled={!message.trim() || sending}
          loading={sending}
          type="primary"
          className="h-9 px-4 flex-shrink-0"
        >
          <Send className="w-4 h-4" />
        </Button>
      </div>
    </div>
  );
}
