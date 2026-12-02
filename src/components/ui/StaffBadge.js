/**
 * Nhãn vai trò đặt ngay sau tên, ở mọi nơi có tên người dùng:
 *   [QTV] (quản trị viên, nền đỏ), [GV] (giáo viên, nền xanh dương) và [AI]
 *   (tài khoản Yoyo AI, nền tím).
 * API gửi `is_admin` / `is_teacher` trong `profile_theme` của tác giả (xem
 * `getStaffBadge`); trang cá nhân dùng `profile.role`.
 *
 * Cỡ theo chữ xung quanh, không co trong hàng flex. Không dùng màu xanh lá để
 * không lẫn với tích xác minh.
 *
 * Props:
 *   kind - "admin" | "teacher" | "ai"
 */
const BADGES = {
  admin: { text: "QTV", label: "Quản trị viên", className: "bg-red-500 dark:bg-red-600" },
  teacher: { text: "GV", label: "Giáo viên", className: "bg-blue-500 dark:bg-blue-600" },
  ai: { text: "AI", label: "Trợ lý AI", className: "bg-violet-500 dark:bg-violet-600" },
};

export default function StaffBadge({ kind, className = "" }) {
  const badge = BADGES[kind];
  if (!badge) return null;

  return (
    <span
      title={badge.label}
      aria-label={badge.label}
      className={`ml-1 inline-flex flex-shrink-0 select-none items-center rounded px-[0.35em] py-[0.1em] align-middle text-[0.65em] font-bold not-italic leading-none tracking-wide text-white ${badge.className} ${className}`}
      style={{ WebkitTextFillColor: "#fff" }}
    >
      {badge.text}
    </span>
  );
}
