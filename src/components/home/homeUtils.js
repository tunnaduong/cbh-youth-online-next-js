import { generatePostSlug } from "@/utils/slugify";

export const getPostUrl = (post) =>
  `/${
    post.anonymous ? "anonymous" : post.author?.username || "anonymous"
  }/posts/${generatePostSlug(post.id, post.title)}`;

export const getAvatarUrl = (username, size = "full") =>
  `${process.env.NEXT_PUBLIC_API_URL}/v1.0/users/${encodeURIComponent(username)}/avatar?size=${encodeURIComponent(size)}&format=webp`;

export function getImageVariantUrl(imageUrl, size = "full") {
  if (!imageUrl) return imageUrl;

  const apiOrigin = process.env.NEXT_PUBLIC_API_URL || "https://api.chuyenbienhoa.com";
  try {
    const parsed = new URL(imageUrl, apiOrigin);
    if (parsed.origin !== new URL(apiOrigin).origin) return imageUrl;

    if (parsed.pathname.startsWith("/storage/")) {
      const storagePath = parsed.pathname.slice("/storage/".length);
      const token = btoa(storagePath).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
      parsed.pathname = `/v1.0/images/${token}`;
    }

    const isImageVariant = parsed.pathname.startsWith("/v1.0/images/");
    const isAvatar = /^\/v1\.0\/users\/[^/]+\/avatar$/.test(parsed.pathname);
    if (!isImageVariant && !isAvatar) return imageUrl;

    // The API versions avatar URLs when the profile photo changes. Keep that
    // cache-busting key last as the size and format parameters are added.
    const version = parsed.searchParams.get("v");
    parsed.searchParams.delete("v");
    parsed.searchParams.set("size", size);
    parsed.searchParams.set("format", "webp");
    if (version) parsed.searchParams.set("v", version);
    return parsed.toString();
  } catch {
    return imageUrl;
  }
}

// Plain-text excerpt from the HTML the topics API returns. Regex-based (not
// DOMParser) so the server render and the client hydration produce the same text.
export function htmlToText(html) {
  if (!html) return "";
  return html
    .replace(/<(br|\/p|\/div|\/li|\/h[1-6])\s*\/?>/gi, " ")
    .replace(/<[^>]*>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;/g, "'")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ")
    .trim();
}

// 1234 -> "1.2K". Kept locale-free so server and client output match.
export function formatCompact(value) {
  const num = Number(value) || 0;
  if (num < 1000) return String(num);
  if (num < 1_000_000) {
    return `${(num / 1000).toFixed(num < 10_000 ? 1 : 0).replace(/\.0$/, "")}K`;
  }
  return `${(num / 1_000_000).toFixed(1).replace(/\.0$/, "")}M`;
}

// 11231 -> "11.231" (Vietnamese thousands separator).
export function formatThousands(value) {
  return String(Number(value) || 0).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
}

// The topics API sends comment counts pre-rounded as strings like "05+".
export function parseCommentCount(value) {
  const num = parseInt(value, 10);
  return Number.isNaN(num) ? 0 : num;
}

export function formatCommentCount(value) {
  if (typeof value === "number") return formatCompact(value);
  const num = parseCommentCount(value);
  return String(value ?? "").includes("+") && num > 0 ? `${num}+` : String(num);
}

export const getVoteScore = (post) =>
  typeof post.vote_score === "number"
    ? post.vote_score
    : post.votes?.reduce((sum, vote) => sum + (vote.vote_value || 0), 0) || 0;

export const getLikeCount = (post) =>
  typeof post.like_count === "number"
    ? post.like_count
    : post.votes?.filter((vote) => vote.vote_value > 0).length || 0;

// Short label describing what kind of content a post carries.
export function getPostKind(post) {
  if (post.post_kind) return post.post_kind;
  if (post.document_urls?.length) return "Tài liệu";
  if (post.video_urls?.length) return "Video";
  if (post.image_urls?.length > 1) return "Album ảnh";
  if (post.image_urls?.length) return "Hình ảnh";
  return "Thảo luận";
}

// Strip raw HTML bodies and unused fields before passing posts across the
// Server -> Client RSC boundary (some posts carry 80+ KB of HTML, whereas
// homepage cards only display a 2-line plain-text excerpt).
export function slimHomePost(post) {
  if (!post) return post;
  const fullText = post.excerpt ?? htmlToText(post.content);
  const excerpt =
    fullText.length > 260 ? `${fullText.slice(0, 260).trimEnd()}…` : fullText;
  const firstImage = post.image_urls?.[0] || null;
  return {
    id: post.id,
    title: post.title || "",
    excerpt,
    anonymous: Boolean(post.anonymous),
    author: post.author
      ? {
          username: post.author.username,
          profile_name: post.author.profile_name,
          avatar_url: post.author.avatar_url || null,
          verified: Boolean(post.author.verified),
          profile_theme: post.author.profile_theme || null,
        }
      : null,
    time: post.time || "",
    views: post.views || 0,
    comments: post.comments ?? 0,
    vote_score: getVoteScore(post),
    like_count: getLikeCount(post),
    post_kind: getPostKind(post),
    image_urls: firstImage ? [firstImage] : [],
    cover_url: post.cover_url || null,
    has_video: Boolean(post.has_video || post.video_urls?.length),
    has_document: Boolean(post.has_document || post.document_urls?.length),
    hidden_from_latest: Boolean(post.hidden_from_latest),
  };
}

export function slimMainCategory(category) {
  if (!category) return category;
  return {
    id: category.id,
    name: category.name,
    slug: category.slug,
    subforums: (category.subforums || []).map((sub) => ({
      id: sub.id,
      name: sub.name,
      slug: sub.slug,
      topics_count: sub.topics_count,
      latest_topic: sub.latest_topic?.created_at
        ? { created_at: sub.latest_topic.created_at }
        : null,
    })),
  };
}

// Pick the most engaged posts out of a pool of recent ones, preferring
// posts that have a cover image so the featured cards have something to show.
export function pickFeaturedPosts(posts, count = 3) {
  const seen = new Set();
  return posts
    .filter((post) => {
      if (seen.has(post.id)) return false;
      if (post.hidden_from_latest) return false;
      seen.add(post.id);
      return true;
    })
    .map((post) => ({
      post,
      score:
        getVoteScore(post) * 3 +
        parseCommentCount(post.comments) * 2 +
        (Number(post.views) || 0) / 20 +
        (post.image_urls?.length || post.cover_url ? 4 : 0),
    }))
    .sort((a, b) => b.score - a.score)
    .slice(0, count)
    .map(({ post }) => post);
}

// "Thư giãn - Đố vui" -> "#ThưGiãnĐốVui"
export function toHashtag(name) {
  return (
    "#" +
    name
      .split(/[^\p{L}\p{N}]+/u)
      .filter(Boolean)
      .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
      .join("")
  );
}
