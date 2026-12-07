"use client";

import ManagedNativeSlot from "./ManagedNativeSlot";

// "Nội dung được tài trợ" box: under a post (fallback of post-bottom) and in
// the feed (fallback of feed-inline). Its creatives are managed in /admin/ads
// under the `post-sponsored` placement.
export default function NativeBanner({ className = "" }) {
  return (
    <ManagedNativeSlot
      placement="post-sponsored"
      className={`rounded-xl bg-white p-3 dark:!bg-[var(--main-white)] long-shadow overflow-hidden ${className}`}
      header={
        <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-gray-400 dark:text-neutral-500">
          Nội dung được tài trợ
        </div>
      }
    />
  );
}
