import { getWrappedYear } from "@/utils/wrappedSeason";

/**
 * Formatting and slide-building helpers for CBH Wrapped.
 * Note: Avoid regex lookbehinds here for Safari 15 compatibility.
 */

export function formatWrappedNumber(rawValue, { compact = true, suffix = "" } = {}) {
  const num = Number(rawValue || 0);
  if (!Number.isFinite(num)) return "0";

  const abs = Math.abs(num);

  if (compact) {
    if (abs >= 1_000_000) {
      const m = num / 1_000_000;
      const formatted = abs >= 10_000_000 ? Math.round(m).toString() : m.toFixed(1).replace(".", ",");
      return `${formatted.endsWith(",0") ? formatted.slice(0, -2) : formatted}M${suffix}`;
    }

    if (abs >= 10_000) {
      const n = num / 1_000;
      const formatted = abs >= 100_000 ? Math.round(n).toString() : n.toFixed(1).replace(".", ",");
      return `${formatted.endsWith(",0") ? formatted.slice(0, -2) : formatted}N${suffix}`;
    }
  }

  return `${Math.round(num).toLocaleString("vi-VN")}${suffix}`;
}

export function formatExactNumber(rawValue) {
  const num = Number(rawValue || 0);
  if (!Number.isFinite(num)) return "0";
  return Math.round(num).toLocaleString("vi-VN");
}

export function formatHourLabel(hour) {
  if (hour === null || hour === undefined || Number.isNaN(Number(hour))) {
    return "Chưa rõ";
  }
  const h = Math.max(0, Math.min(23, Number(hour)));
  return `${String(h).padStart(2, "0")}:00`;
}

export function formatMonthLabel(month, year = getWrappedYear()) {
  if (!month) return String(year);
  return `Tháng ${month}`;
}

export function getInitials(name) {
  if (!name) return "CBH";
  const parts = String(name).trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "CBH";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export const SLIDE_AMBIENT_COLORS = {
  intro: "from-blue-600/30 via-emerald-500/20 to-amber-500/20",
  messages: "from-indigo-500/35 via-blue-600/20 to-slate-900/40",
  interactions: "from-purple-700/30 via-rose-500/25 to-amber-400/25",
  "top-post": "from-emerald-500/30 via-teal-600/20 to-indigo-700/25",
  rhythm: "from-fuchsia-600/30 via-indigo-600/25 to-cyan-500/20",
  summary: "from-blue-600/30 via-lime-400/20 to-amber-400/20",
};

/**
 * Build the 6 ordered Wrapped slides from the API payload for either
 * "personal" or "community" mode.
 */
export function buildWrappedSlides(data, mode) {
  if (!data) return [];

  const year = data.year || getWrappedYear();
  const countdown = data.exam_countdown || {
    days_remaining: 189,
    label: `Đến kì thi THPTQG ${year + 1}`,
  };

  if (mode === "personal" && data.personal) {
    const p = data.personal;
    const u = p.user || {};
    const displayName = u.profile_name || u.username || "Thành viên CBH";

    return [
      {
        id: "intro",
        theme: "intro",
        eyebrow: `CBH WRAPPED ${year}`,
        headline: displayName,
        subheadline: u.class_name
          ? `${u.class_name} • ${u.tier?.name || "Thành viên CBH"}`
          : u.tier?.name || "Thành viên Chuyên Biên Hòa",
        yearText: String(year),
        badgeText: p.has_activity
          ? `${formatExactNumber(u.days_as_member)} ngày đồng hành`
          : "Chào mừng trở lại CBH",
        avatarUrl: u.avatar_url || null,
        initials: getInitials(displayName),
      },
      {
        id: "messages",
        theme: "messages",
        eyebrow: "NHẮN TIN & ĐIỂM DANH",
        stats: [
          {
            value: p.messages_sent || 0,
            label: "Tin nhắn đã gửi",
          },
          {
            value: p.message_reactions_given || 0,
            label: "Lượt thả cảm xúc",
          },
          {
            value: p.checkin_days || 0,
            label: "Ngày điểm danh",
          },
        ],
        footnote: p.top_chat_partner
          ? `Nhắn nhiều nhất với ${p.top_chat_partner.profile_name} (${formatExactNumber(
              p.top_chat_partner.messages_count
            )} tin)`
          : p.game_minutes > 0
            ? `${formatExactNumber(p.game_minutes)} phút giải trí ở Góc Game`
            : null,
      },
      {
        id: "interactions",
        theme: "interactions",
        eyebrow: "TƯƠNG TÁC & BÌNH LUẬN",
        stats: [
          {
            value: p.total_interactions || 0,
            label: "Tổng lượt tương tác",
          },
          {
            value: p.comments_count || 0,
            label: "Bình luận đã viết",
          },
          {
            value: p.upvotes_received || 0,
            label: "Upvote nhận được",
          },
        ],
        footnote: `Đã thả ${formatExactNumber(p.votes_given || 0)} lượt vote • +${formatExactNumber(
          p.new_followers || 0
        )} người theo dõi mới`,
      },
      {
        id: "top-post",
        theme: "top-post",
        eyebrow: "BÀI VIẾT NHIỀU VIEW NHẤT",
        post: p.top_post || null,
        totalPostViews: p.total_post_views || 0,
        postsCount: p.posts_count || 0,
        fallbackStats: [
          {
            value: p.posts_count || 0,
            label: "Bài viết đã đăng",
          },
          {
            value: p.points_earned || 0,
            label: `Điểm tích luỹ ${year}`,
          },
          {
            value: p.stories_count || 0,
            label: "Story đã chia sẻ",
          },
        ],
      },
      {
        id: "rhythm",
        theme: "rhythm",
        year,
        eyebrow: `DANH HIỆU & NHỊP SỐNG ${year}`,
        persona: p.persona || {
          title: "Thành viên Chuyên Biên Hòa",
          subtitle: `Một năm ${year} đáng nhớ trên diễn đàn học sinh CBH.`,
          tag: `CBH ${year}`,
        },
        highlights: [
          {
            label: "Tháng năng suất nhất",
            valueText: p.most_active_month ? formatMonthLabel(p.most_active_month.month) : "Cả năm",
          },
          {
            label: "Khung giờ vàng",
            valueText: formatHourLabel(p.most_active_hour),
          },
          {
            label: "Xếp hạng tích cực",
            valueText: `Top ${p.top_percent || 50}%`,
          },
          {
            label: "Chuỗi điểm danh dài nhất",
            valueText: `${formatExactNumber(p.longest_streak || 0)} ngày`,
          },
        ],
        partner: p.top_chat_partner || null,
      },
      {
        id: "summary",
        theme: "summary",
        eyebrow: `TỔNG KẾT ${year}`,
        avatarUrl: u.avatar_url || null,
        initials: getInitials(displayName),
        topPair: [
          {
            value: p.total_interactions || 0,
            label: "Tương tác",
          },
          {
            value: p.messages_sent || 0,
            label: "Tin nhắn",
          },
        ],
        bottomStat: {
          value: countdown.days_remaining,
          unit: "ngày",
          label: countdown.label,
        },
      },
    ];
  }

  // Community mode (default for guests or when user selects "Cộng đồng CBH")
  const c = data.community || {};

  return [
    {
      id: "intro",
      theme: "intro",
      eyebrow: `CBH WRAPPED ${year}`,
      headline: "Cộng đồng Chuyên Biên Hòa",
      subheadline: `${formatExactNumber(c.total_members || 0)} thành viên • ${formatExactNumber(
        c.new_members || 0
      )} gương mặt mới năm ${year}`,
      yearText: String(year),
      badgeText: c.total_visits
        ? `${formatWrappedNumber(c.total_visits)} lượt ghé thăm`
        : "Diễn đàn học sinh CBH",
      avatarUrl: null,
      initials: "CBH",
      isCommunity: true,
    },
    {
      id: "messages",
      theme: "messages",
      year,
      eyebrow: `NHỊP ĐẬP TRÒ CHUYỆN ${year}`,
      stats: [
        {
          value: c.total_messages || 0,
          label: "Tin nhắn đã gửi",
        },
        {
          value: c.total_stories || 0,
          label: "Story thanh xuân",
        },
        {
          value: c.total_confessions || 0,
          label: "Confession gửi về",
        },
      ],
      footnote: c.total_checkins
        ? `${formatExactNumber(c.total_checkins)} lượt điểm danh mỗi ngày`
        : null,
    },
    {
      id: "interactions",
      theme: "interactions",
      eyebrow: "TƯƠNG TÁC & BÌNH LUẬN",
      stats: [
        {
          value: c.total_interactions || 0,
          label: "Lượt tương tác",
        },
        {
          value: c.total_comments || 0,
          label: "Bình luận sôi nổi",
        },
        {
          value: c.total_views || 0,
          label: "Lượt xem bài viết",
        },
      ],
      footnote: `${formatExactNumber(c.total_posts || 0)} bài viết mới • ${formatExactNumber(
        c.total_votes || 0
      )} lượt upvote/downvote`,
    },
    {
      id: "top-post",
      theme: "top-post",
      year,
      eyebrow: `BÀI VIẾT NHIỀU VIEW NHẤT ${year}`,
      post: c.top_post || null,
      engagedPost: c.top_engaged_post || null,
      totalPostViews: c.total_views || 0,
      postsCount: c.total_posts || 0,
      isCommunity: true,
      fallbackStats: [
        {
          value: c.total_posts || 0,
          label: "Bài viết toàn diễn đàn",
        },
        {
          value: c.total_comments || 0,
          label: "Bình luận đã tạo",
        },
        {
          value: c.total_votes || 0,
          label: "Lượt bình chọn",
        },
      ],
    },
    {
      id: "rhythm",
      theme: "rhythm",
      year,
      eyebrow: `DẤU ẤN CỘNG ĐỒNG ${year}`,
      isCommunity: true,
      persona: {
        title: c.top_subforum ? c.top_subforum.name : "Ngôi nhà chung CBH",
        subtitle: c.top_subforum
          ? `Chuyên mục sôi động nhất năm với ${formatExactNumber(
              c.top_subforum.posts_count
            )} bài viết mới.`
          : "Nơi lưu giữ mọi khoảnh khắc đáng nhớ của học sinh Chuyên Biên Hòa.",
        tag: "TOP SUBFORUM",
      },
      highlights: [
        {
          label: "Tháng bùng nổ nhất",
          valueText: c.busiest_month ? formatMonthLabel(c.busiest_month.month, year) : String(year),
        },
        {
          label: "Kỉ lục cùng online",
          valueText: `${formatExactNumber(c.max_online || 0)} người`,
        },
        {
          label: "Thành viên mới",
          valueText: `+${formatExactNumber(c.new_members || 0)}`,
        },
        {
          label: `Bài viết năm ${year}`,
          valueText: formatExactNumber(c.total_posts || 0),
        },
      ],
    },
    {
      id: "summary",
      theme: "summary",
      eyebrow: `TỔNG KẾT ${year}`,
      avatarUrl: null,
      initials: "CBH",
      isCommunity: true,
      topPair: [
        {
          value: c.total_views || 0,
          label: "Lượt xem",
        },
        {
          value: c.total_messages || 0,
          label: "Tin nhắn",
        },
      ],
      bottomStat: {
        value: countdown.days_remaining,
        unit: "ngày",
        label: countdown.label,
      },
    },
  ];
}
