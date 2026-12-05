import {
  CATEGORY_MAP,
  CFS_HASHTAG_PREFIX,
  CONFESSION_CATEGORIES,
  DEFAULT_CONFESSION_FOOTER_SETTINGS,
  SITE_CONFESSION_URL,
  buildConfessionFooterLines,
  formatCfsTag,
  formatConfessionBatchForFacebook,
  formatConfessionForFacebook,
  normalizeConfessionFooterSettings,
} from "@/utils/confessionFormatter";

export const FACEBOOK_PAGE_NAME = "CBH Youth Online";
export const FACEBOOK_PAGE_URL = "https://facebook.com/cbhyouthonline";

export {
  CATEGORY_MAP,
  CFS_HASHTAG_PREFIX,
  CONFESSION_CATEGORIES,
  DEFAULT_CONFESSION_FOOTER_SETTINGS,
  SITE_CONFESSION_URL,
  buildConfessionFooterLines,
  formatCfsTag,
  formatConfessionBatchForFacebook,
  formatConfessionForFacebook,
  normalizeConfessionFooterSettings,
};

export const CONFESSION_RULES = [
  {
    number: 1,
    content: (
      <>
        Người duyệt confession chỉ biết thông tin của bạn khi bạn tự điền vào, nếu để trống thì tất cả sẽ hoàn toàn là{" "}
        <strong className="font-semibold text-gray-900 dark:text-white">ẨN DANH</strong> (hệ thống không lưu tài khoản hay danh tính người gửi).
      </>
    ),
  },
  {
    number: 2,
    content: (
      <>
        Confession sẽ được quản trị viên duyệt và đăng định kỳ lên fanpage{" "}
        <strong className="font-semibold text-gray-900 dark:text-white">{FACEBOOK_PAGE_NAME}</strong>{" "}
        trên Facebook. Số lượt confession đăng tải trong một lần tùy thuộc vào độ dài ngắn của các bài viết — nếu bài của bạn chưa đến lượt, hãy kiên nhẫn chờ đợi nhé.
      </>
    ),
  },
  {
    number: 3,
    content: (
      <>
        Confession của bạn{" "}
        <strong className="font-semibold text-gray-900 dark:text-white">KHÔNG ĐƯỢC PHÉP</strong> có nội dung liên quan đến chính trị, tôn giáo, nội dung phản cảm, đả kích, gây thù chuốc oán đến bất kỳ cá nhân hay tổ chức nào. Bài viết hạn chế emoji và{" "}
        <strong className="font-semibold text-gray-900 dark:text-white">KHÔNG CÓ</strong> đường liên kết hay quảng cáo.
      </>
    ),
  },
];

export const CONFESSION_STATUSES = {
  pending: { label: "Chờ duyệt", color: "gold" },
  approved: { label: "Đã duyệt (chờ đăng)", color: "blue" },
  scheduled: { label: "Đã lên lịch FB", color: "purple" },
  posted: { label: "Đã đăng Facebook", color: "green" },
  rejected: { label: "Từ chối", color: "red" },
};
