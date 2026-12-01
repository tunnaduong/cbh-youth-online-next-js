/**
 * Nhãn [QTV] (quản trị viên) đặt ngay sau tên của admin, ở mọi nơi có tên
 * người dùng. API gửi `is_admin: true` trong `profile_theme` của tác giả
 * (xem `isAdminTheme`); trang cá nhân dùng `profile.role`.
 *
 * Là chữ trên nền đỏ, cỡ theo chữ xung quanh, không co trong hàng flex.
 */
export default function AdminBadge({ className = "" }) {
  return (
    <span
      title="Quản trị viên"
      aria-label="Quản trị viên"
      className={`ml-1 inline-flex flex-shrink-0 select-none items-center rounded bg-red-500 px-[0.35em] py-[0.1em] align-middle text-[0.65em] font-bold not-italic leading-none tracking-wide text-white dark:bg-red-600 ${className}`}
      style={{ WebkitTextFillColor: "#fff" }}
    >
      QTV
    </span>
  );
}
