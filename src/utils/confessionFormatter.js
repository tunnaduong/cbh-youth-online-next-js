export const SITE_CONFESSION_URL = "https://www.chuyenbienhoa.com/confession";
export const CFS_HASHTAG_PREFIX = "#CBHCFS";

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

export const DEFAULT_CONFESSION_FOOTER_SETTINGS = {
  footer_enabled: true,
  footer_divider: "────────────────────",
  footer_caption: "📩 Gửi confession ẩn danh tại:",
  footer_link: SITE_CONFESSION_URL,
  footer_extra_text: "",
  footer_hashtags: "#ChuyenBienHoa #CBHYouthOnline #CBHConfession",
  footer_include_category_hashtag: true,
  batch_separator: "━━━━━━━━━━━━━━━━━━━━",
};

function normalizeLine(value) {
  return String(value ?? "")
    .replace(/\r\n|\r/g, "\n")
    .replace(/\n/g, " ")
    .trim();
}

function normalizeBlock(value) {
  return String(value ?? "")
    .replace(/\r\n|\r/g, "\n")
    .trim();
}

export function normalizeConfessionFooterSettings(raw = null) {
  const merged = {
    ...DEFAULT_CONFESSION_FOOTER_SETTINGS,
    ...(raw && typeof raw === "object" ? raw : {}),
  };

  return {
    footer_enabled:
      typeof merged.footer_enabled === "boolean"
        ? merged.footer_enabled
        : merged.footer_enabled !== "0" && merged.footer_enabled !== 0 && merged.footer_enabled !== "false",
    footer_divider: normalizeLine(merged.footer_divider),
    footer_caption: normalizeBlock(merged.footer_caption),
    footer_link: normalizeLine(merged.footer_link),
    footer_extra_text: normalizeBlock(merged.footer_extra_text),
    footer_hashtags: normalizeBlock(merged.footer_hashtags),
    footer_include_category_hashtag:
      typeof merged.footer_include_category_hashtag === "boolean"
        ? merged.footer_include_category_hashtag
        : merged.footer_include_category_hashtag !== "0" &&
          merged.footer_include_category_hashtag !== 0 &&
          merged.footer_include_category_hashtag !== "false",
    batch_separator: normalizeLine(merged.batch_separator),
  };
}

export function buildConfessionFooterLines(footerSettings = null, categoryHashtag = null) {
  const settings = normalizeConfessionFooterSettings(footerSettings);
  if (!settings.footer_enabled) {
    return [];
  }

  const lines = [];
  const divider = settings.footer_divider;
  const caption = settings.footer_caption;
  const link = settings.footer_link;
  const extraText = settings.footer_extra_text;
  const hashtags = settings.footer_hashtags;

  if (divider !== "") {
    lines.push(divider);
  }

  if (caption !== "" && link !== "") {
    if (caption.includes("{{link}}")) {
      lines.push(caption.split("{{link}}").join(link));
    } else if (caption.includes("\n")) {
      lines.push(caption, link);
    } else {
      lines.push(`${caption} ${link}`);
    }
  } else if (caption !== "") {
    const cleaned = caption
      .split("{{link}}")
      .join("")
      .split("\n")
      .map((line) => line.replace(/[ \t]{2,}/g, " ").trim())
      .join("\n")
      .trim();
    if (cleaned !== "") {
      lines.push(cleaned);
    }
  } else if (link !== "") {
    lines.push(link);
  }

  if (extraText !== "") {
    lines.push(extraText);
  }

  const catTag =
    settings.footer_include_category_hashtag && categoryHashtag
      ? String(categoryHashtag).trim()
      : "";

  if (hashtags !== "" && catTag !== "") {
    const tokens = hashtags.split(/\s+/).filter(Boolean);
    const lowerCat = catTag.toLowerCase();
    const alreadyPresent = tokens.some((token) => token.toLowerCase() === lowerCat);
    lines.push(alreadyPresent ? hashtags : `${hashtags} ${catTag}`);
  } else if (hashtags !== "") {
    lines.push(hashtags);
  } else if (catTag !== "") {
    lines.push(catTag);
  }

  return lines;
}

export function formatCfsTag(cfsNumber) {
  return cfsNumber ? `${CFS_HASHTAG_PREFIX}${cfsNumber}` : `${CFS_HASHTAG_PREFIX}?`;
}

/**
 * Format a single confession into ready-to-paste Facebook post copy.
 */
export function formatConfessionForFacebook(
  item,
  { includeFooter = true, includeAlias = true, footerSettings = null } = {}
) {
  if (!item) return "";
  const cat = CATEGORY_MAP[item.category];
  const header = `${formatCfsTag(item.cfs_number)}${cat ? ` • ${cat.label}` : ""}`;
  const body = String(item.content || "").trim();
  const lines = [header, "", body];

  if (includeAlias && item.author_alias) {
    lines.push("", `— ${String(item.author_alias).trim()}`);
  }

  if (includeFooter) {
    const footerLines = buildConfessionFooterLines(footerSettings, cat?.hashtag || null);
    if (footerLines.length > 0) {
      lines.push("", ...footerLines);
    }
  }

  return lines.join("\n");
}

/**
 * Format multiple confessions into one combined batch post for Facebook.
 */
export function formatConfessionBatchForFacebook(
  items,
  { includeAlias = true, footerSettings = null } = {}
) {
  const valid = (items || []).filter(Boolean);
  if (valid.length === 0) return "";
  if (valid.length === 1) {
    return formatConfessionForFacebook(valid[0], {
      includeFooter: true,
      includeAlias,
      footerSettings,
    });
  }

  const settings = normalizeConfessionFooterSettings(footerSettings);
  const blocks = valid.map((item) =>
    formatConfessionForFacebook(item, {
      includeFooter: false,
      includeAlias,
      footerSettings: settings,
    })
  );

  const batchSep = settings.batch_separator;
  const glue = batchSep !== "" ? `\n\n${batchSep}\n\n` : "\n\n";
  const body = blocks.join(glue);

  const footerLines = buildConfessionFooterLines(settings, null);
  if (footerLines.length > 0) {
    return `${body}\n\n${footerLines.join("\n")}`;
  }

  return body;
}
