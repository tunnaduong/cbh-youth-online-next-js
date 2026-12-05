"use client";

import { useEffect, useMemo, useState } from "react";

// Track AI messages that have already finished streaming so re-renders,
// virtualizer recycling, or switching conversations never replay the effect.
const completedAiMessageIds = new Set();

const RECENT_THRESHOLD_MS = 15000;
const TICK_INTERVAL_MS = 22;

function isRecentMessage(createdAt) {
  if (!createdAt) return false;
  const ts = new Date(createdAt).getTime();
  if (Number.isNaN(ts)) return false;
  return Date.now() - ts < RECENT_THRESHOLD_MS;
}

/**
 * Renders Yoyo AI message text with a token-streaming / typewriter effect
 * when the message just arrived, while rendering historical messages immediately.
 */
export default function AiTypewriterText({
  content,
  messageId,
  createdAt,
  renderText,
}) {
  const fullText = String(content || "");
  const shouldAnimate = useMemo(() => {
    if (!fullText || !messageId) return false;
    if (completedAiMessageIds.has(messageId)) return false;
    return isRecentMessage(createdAt);
  }, [fullText, messageId, createdAt]);

  // Split into word + whitespace tokens for a natural LLM token-streaming feel.
  const tokens = useMemo(() => fullText.split(/(\s+)/), [fullText]);

  const [visibleCount, setVisibleCount] = useState(() =>
    shouldAnimate ? 1 : tokens.length
  );
  const [isStreaming, setIsStreaming] = useState(shouldAnimate);

  useEffect(() => {
    if (!shouldAnimate) {
      setVisibleCount(tokens.length);
      setIsStreaming(false);
      return;
    }

    setVisibleCount(1);
    setIsStreaming(true);

    const timer = setInterval(() => {
      setVisibleCount((prev) => {
        // Advance 1 token per tick (or 2 for very long replies so it doesn't drag)
        const step = tokens.length > 160 ? 2 : 1;
        const next = prev + step;
        if (next >= tokens.length) {
          clearInterval(timer);
          completedAiMessageIds.add(messageId);
          setIsStreaming(false);
          return tokens.length;
        }
        return next;
      });
    }, TICK_INTERVAL_MS);

    return () => clearInterval(timer);
  }, [shouldAnimate, tokens, messageId]);

  const visibleText = isStreaming
    ? tokens.slice(0, visibleCount).join("")
    : fullText;

  return (
    <>
      {renderText(visibleText)}
      {isStreaming && (
        <span
          aria-hidden="true"
          className="inline-block w-[2px] h-[1em] ml-0.5 align-middle bg-current animate-pulse"
        />
      )}
    </>
  );
}
