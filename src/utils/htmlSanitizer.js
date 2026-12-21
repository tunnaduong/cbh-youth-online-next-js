const ALLOWED_IFRAME_HOSTS = new Set([
  "youtube.com",
  "www.youtube.com",
  "youtube-nocookie.com",
  "www.youtube-nocookie.com",
  "player.vimeo.com",
  "w.soundcloud.com",
]);

function decodeEntitiesMinimal(value) {
  return String(value || "")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&#x27;/gi, "'")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">");
}

function escapeAttr(value) {
  return String(value || "")
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

/**
 * Validates and normalizes an iframe src URL to an allowlisted HTTPS embed URL.
 * Returns null if the URL or host is not on the embed allowlist.
 */
export function sanitizeIframeSrc(rawSrc) {
  const decoded = decodeEntitiesMinimal(rawSrc).trim();
  if (!decoded) return null;
  const candidate = decoded.startsWith("//") ? `https:${decoded}` : decoded;

  let parsed;
  try {
    parsed = new URL(candidate);
  } catch {
    return null;
  }

  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    return null;
  }

  const host = parsed.hostname.toLowerCase();
  if (!ALLOWED_IFRAME_HOSTS.has(host)) {
    return null;
  }

  parsed.protocol = "https:";
  return parsed.toString();
}

export function buildCleanIframeHtml(safeSrc) {
  const escaped = escapeAttr(safeSrc);
  return `<iframe src="${escaped}" loading="lazy" allowfullscreen frameborder="0" referrerpolicy="strict-origin-when-cross-origin" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"></iframe>`;
}

function isDangerousUri(value) {
  const normalized = decodeEntitiesMinimal(value)
    .replace(/[\u0000-\u0020]+/g, "")
    .toLowerCase();
  return (
    normalized.startsWith("javascript:") ||
    normalized.startsWith("vbscript:") ||
    normalized.startsWith("data:text/html") ||
    normalized.startsWith("data:image/svg+xml")
  );
}

/**
 * Defense-in-depth HTML sanitizer for rendered Markdown/UGC HTML.
 * Works identically in SSR (Node/Workers) and the browser without requiring jsdom.
 */
export function sanitizeHtml(html) {
  if (!html || typeof html !== "string") return "";

  let clean = html;

  // Strip executable or dangerous container tags and their inner contents.
  clean = clean.replace(
    /<\s*(script|style|object|embed|applet|svg|math|noscript|template|textarea|title)\b[^>]*>[\s\S]*?<\s*\/\s*\1\s*>/gi,
    ""
  );
  // Strip remaining standalone/self-closing dangerous tags.
  clean = clean.replace(
    /<\s*\/?\s*(script|style|object|embed|applet|svg|math|meta|link|base|form|input|button|select|textarea)\b[^>]*>/gi,
    ""
  );

  // Rebuild allowlisted iframes cleanly; strip all other iframes.
  clean = clean.replace(
    /<iframe\b([^>]*)>[\s\S]*?<\/iframe>/gi,
    (_full, attrs) => {
      const srcMatch = String(attrs || "").match(/\bsrc\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i);
      const rawSrc = srcMatch ? srcMatch[1] ?? srcMatch[2] ?? srcMatch[3] ?? "" : "";
      const safeSrc = sanitizeIframeSrc(rawSrc);
      return safeSrc ? buildCleanIframeHtml(safeSrc) : "";
    }
  );
  clean = clean.replace(/<iframe\b[^>]*\/?>/gi, "");

  // Strip inline event handlers (on*=) and srcdoc anywhere, and neutralize dangerous URLs.
  clean = clean.replace(
    /(<[a-z0-9-]+\b)([^>]*)(>)/gi,
    (_tag, open, attrs, close) => {
      let safeAttrs = attrs
        .replace(/\s+on[a-z0-9_-]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, "")
        .replace(/\s+srcdoc\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, "")
        .replace(
          /\s+(href|src|xlink:href|action|formaction|poster)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/gi,
          (attrFull, attrName, dVal, sVal, uVal) => {
            const val = dVal ?? sVal ?? uVal ?? "";
            if (isDangerousUri(val)) {
              return ` ${attrName}="#"`;
            }
            return attrFull;
          }
        );
      return `${open}${safeAttrs}${close}`;
    }
  );

  return clean;
}
