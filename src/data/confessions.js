export const FACEBOOK_PAGE_NAME = "CBH Youth Online";
export const FACEBOOK_PAGE_URL = "https://facebook.com/cbhyouthonline";
export const SITE_CONFESSION_URL = "https://www.chuyenbienhoa.com/confession";
export const CFS_HASHTAG_PREFIX = "#CBHCFS";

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

export const CONFESSION_CATEGORIES = [
  {
    value: "confession",
    label: "Tâm sự",
    hashtag: "#TamSu",
    tagColor: "green",
    description: "Chia sẻ nỗi lòng, chuyện trường lớp",
  },
  {
    value: "crush",
    label: "Crush / Tỏ tình",
    hashtag: "#Crush",
    tagColor: "magenta",
    description: "Nhắn gửi tới người ấy ở CBH",
  },
  {
    value: "study",
    label: "Học tập",
    hashtag: "#HocTap",
    tagColor: "blue",
    description: "Kinh nghiệm thi cử, môn chuyên",
  },
  {
    value: "question",
    label: "Hỏi đáp",
    hashtag: "#HoiDap",
    tagColor: "cyan",
    description: "Thắc mắc cần học sinh CBH giải đáp",
  },
  {
    value: "memory",
    label: "Kỷ niệm CBH",
    hashtag: "#KyNiemCBH",
    tagColor: "purple",
    description: "Khoảnh khắc đáng nhớ dưới mái trường",
  },
  {
    value: "other",
    label: "Khác",
    hashtag: "#Khac",
    tagColor: "default",
    description: "Những điều thú vị khác muốn kể",
  },
];

export const CATEGORY_MAP = Object.fromEntries(
  CONFESSION_CATEGORIES.map((c) => [c.value, c])
);

export const CONFESSION_STATUSES = {
  pending: { label: "Chờ duyệt", color: "gold" },
  approved: { label: "Đã duyệt (chờ đăng)", color: "blue" },
  scheduled: { label: "Đã lên lịch FB", color: "purple" },
  posted: { label: "Đã đăng Facebook", color: "green" },
  rejected: { label: "Từ chối", color: "red" },
};

export function formatCfsTag(cfsNumber) {
  return cfsNumber ? `${CFS_HASHTAG_PREFIX}${cfsNumber}` : `${CFS_HASHTAG_PREFIX}?`;
}

/**
 * Format a single confession into ready-to-paste Facebook post copy.
 */
export function formatConfessionForFacebook(item, { includeFooter = true, includeAlias = true } = {}) {
  if (!item) return "";
  const cat = CATEGORY_MAP[item.category];
  const header = `${formatCfsTag(item.cfs_number)}${cat ? ` • ${cat.label}` : ""}`;
  const body = String(item.content || "").trim();
  const lines = [header, "", body];

  if (includeAlias && item.author_alias) {
    lines.push("", `— ${item.author_alias}`);
  }

  if (includeFooter) {
    lines.push(
      "",
      "────────────────────",
      `📩 Gửi confession ẩn danh tại: ${SITE_CONFESSION_URL}`,
      `#ChuyenBienHoa #CBHYouthOnline #CBHConfession${cat ? ` ${cat.hashtag}` : ""}`
    );
  }

  return lines.join("\n");
}

/**
 * Format multiple confessions into one combined batch post for Facebook.
 */
export function formatConfessionBatchForFacebook(items, { includeAlias = true } = {}) {
  const valid = (items || []).filter(Boolean);
  if (valid.length === 0) return "";
  if (valid.length === 1) {
    return formatConfessionForFacebook(valid[0], { includeFooter: true, includeAlias });
  }

  const blocks = valid.map((item) =>
    formatConfessionForFacebook(item, { includeFooter: false, includeAlias })
  );

  return [
    ...blocks.flatMap((block, idx) => (idx === 0 ? [block] : ["", "━━━━━━━━━━━━━━━━━━━━", "", block])),
    "",
    "────────────────────",
    `📩 Gửi confession ẩn danh tại: ${SITE_CONFESSION_URL}`,
    "#ChuyenBienHoa #CBHYouthOnline #CBHConfession",
  ].join("\n");
}
