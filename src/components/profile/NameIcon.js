import { getNameIcon, getNameIconTier, isAdminTheme } from "@/lib/profileTheme";
import MemberTierBadge from "@/components/ui/MemberTierBadge";
import AdminBadge from "@/components/ui/AdminBadge";

/**
 * Biểu tượng nhỏ ngay sau tên người dùng (mốc Pro, 2000 điểm). Glyph do
 * API gửi trong theme (`name_icon_emoji`); không có thì không vẽ gì.
 *
 * Cỡ theo chữ xung quanh (1em), không co lại trong hàng flex, và chỉ để
 * trang trí (aria-hidden). Cố ý KHÔNG có nền/viền/màu xanh để không bao giờ
 * giống tích xác minh. Phải là anh em của tên chứ không nằm trong
 * `StyledName`: hiệu ứng gradient làm chữ bên trong trong suốt.
 *
 * Props:
 *   theme - `profile_theme` của người dùng từ API, hoặc null
 *   tier  - mốc của người dùng (id hoặc { id }) khi nó không nằm trong theme
 *   admin - true/false để ghi đè cờ `is_admin` của theme (nhãn [QTV])
 *
 * Không có glyph thì vẽ biểu tượng của một mốc thành viên: mốc người dùng
 * Pro đã chọn (`name_icon_tier`), mặc định là mốc họ đang đạt.
 */
export default function NameIcon({ theme, tier, admin, className = "" }) {
  // Nhãn [QTV] của admin đi sau biểu tượng tên. `admin` (vd. từ
  // `profile.role`) thắng cờ trong theme khi được truyền.
  const isAdmin = admin ?? isAdminTheme(theme);
  const badge = isAdmin ? <AdminBadge /> : null;

  const glyph = getNameIcon(theme);
  if (!glyph) {
    const tierId = getNameIconTier(theme, tier);
    if (!tierId) return badge;
    return (
      <>
        <MemberTierBadge tier={{ id: tierId }} className={className} />
        {badge}
      </>
    );
  }

  return (
    <>
      <span
        aria-hidden="true"
        className={`ml-1 inline-block flex-shrink-0 select-none font-normal not-italic leading-none ${className}`}
        style={{ fontSize: "1em" }}
      >
        {glyph}
      </span>
      {badge}
    </>
  );
}
