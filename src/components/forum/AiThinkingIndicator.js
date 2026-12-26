import { Sparkles } from "lucide-react";

/**
 * Shown under a comment addressed to Yoyo AI while its reply is being
 * generated, the way Instagram/Meta shows "Meta AI is thinking" under a
 * comment it was asked to answer.
 */
export default function AiThinkingIndicator({ className = "" }) {
  return (
    <div
      className={`flex items-center gap-1.5 text-xs font-medium text-gray-500 dark:text-neutral-400 ${className}`}
      role="status"
      aria-live="polite"
    >
      <Sparkles className="w-3.5 h-3.5 shrink-0 text-primary-500 dark:text-primary-400 animate-pulse" />
      <span>Yoyo AI đang suy nghĩ</span>
      <span className="inline-flex items-center gap-0.5" aria-hidden="true">
        {[0, 1, 2].map((i) => (
          <span
            key={i}
            className="w-1 h-1 rounded-full bg-gray-400 dark:bg-neutral-500 animate-bounce"
            style={{ animationDelay: `${i * 150}ms`, animationDuration: "900ms" }}
          />
        ))}
      </span>
    </div>
  );
}
