import { lookup } from "node:dns/promises";
import net from "node:net";

const DEFAULT_API_URL = "https://api.chuyenbienhoa.com";
const DEFAULT_WEB_URL = "https://chuyenbienhoa.com";
const REQUEST_TIMEOUT_MS = 25_000;
const AVATAR_FETCH_TIMEOUT_MS = 12_000;
const MEDIA_FETCH_TIMEOUT_MS = 20_000;
const MAX_AVATAR_BYTES = 10 * 1024 * 1024; // 10 MB
const MAX_DOCUMENT_BYTES = 25 * 1024 * 1024; // 25 MB
const MAX_AVATAR_REDIRECTS = 4;

export function getApiBaseUrl() {
  return (process.env.NEXT_PUBLIC_API_URL || DEFAULT_API_URL).replace(/\/+$/, "");
}

export function getWebBaseUrl() {
  return (process.env.NEXT_PUBLIC_APP_URL || DEFAULT_WEB_URL).replace(/\/+$/, "");
}

/**
 * Extract Sanctum bearer token from an incoming Next.js Request.
 * Priority: Authorization header -> X-CBH-Token header -> auth_token cookie.
 */
export function extractTokenFromRequest(request) {
  const authHeader = request.headers.get("authorization") || "";
  const bearerMatch = authHeader.match(/^Bearer\s+(.+)$/i);
  if (bearerMatch && bearerMatch[1].trim()) {
    return bearerMatch[1].trim();
  }

  const customToken = (request.headers.get("x-cbh-token") || "").trim();
  if (customToken) {
    return customToken;
  }

  const cookieToken = request.cookies?.get?.("auth_token")?.value?.trim();
  if (cookieToken) {
    return cookieToken;
  }

  return null;
}

/**
 * Call the CBH Laravel API under /v1.0.
 */
export async function cbhApiFetch(path, { method = "GET", token = null, body = null, query = null } = {}) {
  const baseUrl = getApiBaseUrl();
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  const url = new URL(`${baseUrl}/v1.0${normalizedPath}`);

  if (query && typeof query === "object") {
    for (const [key, value] of Object.entries(query)) {
      if (value !== undefined && value !== null && value !== "") {
        url.searchParams.set(key, String(value));
      }
    }
  }

  const headers = {
    Accept: "application/json",
    "X-Client-Platform": "mcp",
    "User-Agent": "CBH-Forum-MCP/1.0 (+https://chuyenbienhoa.com)",
  };

  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const init = {
    method,
    headers,
    cache: "no-store",
  };

  if (body !== null && body !== undefined && method !== "GET" && method !== "HEAD") {
    if (body instanceof FormData) {
      init.body = body;
    } else {
      headers["Content-Type"] = "application/json";
      init.body = JSON.stringify(body);
    }
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  init.signal = controller.signal;

  let response;
  try {
    response = await fetch(url.toString(), init);
  } catch (err) {
    if (err?.name === "AbortError") {
      throw new CbhApiError(504, "CBH API request timed out.", null);
    }
    throw new CbhApiError(502, `Failed to reach CBH API: ${err?.message || "network error"}`, null);
  } finally {
    clearTimeout(timer);
  }

  const rawText = await response.text();
  let data = null;
  if (rawText) {
    try {
      data = JSON.parse(rawText);
    } catch {
      data = { raw: rawText.slice(0, 1500) };
    }
  }

  if (!response.ok) {
    const message =
      data?.message ||
      (data?.errors ? formatValidationErrors(data.errors) : null) ||
      `CBH API error (HTTP ${response.status})`;
    throw new CbhApiError(response.status, message, data);
  }

  return data;
}

export class CbhApiError extends Error {
  constructor(status, message, data) {
    super(message);
    this.name = "CbhApiError";
    this.status = status;
    this.data = data;
  }
}

function formatValidationErrors(errors) {
  if (!errors || typeof errors !== "object") return null;
  const parts = [];
  for (const [field, value] of Object.entries(errors)) {
    const text = Array.isArray(value) ? value.join(", ") : String(value);
    parts.push(`${field}: ${text}`);
  }
  return parts.join("; ") || null;
}

export function buildTopicUrl(topic) {
  const webBase = getWebBaseUrl();
  const id = topic?.id;
  if (!id) return null;
  const username = topic?.author?.username || topic?.user?.username;
  if (!username || username === "Ẩn danh") {
    return `${webBase}/anonymous/posts/${id}`;
  }
  return `${webBase}/${encodeURIComponent(username)}/posts/${id}`;
}

export function stripHtml(html) {
  if (!html) return "";
  return String(html)
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/p>/gi, "\n\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function isPrivateIPv4(ip) {
  const [a, b] = ip.split(".").map(Number);
  return (
    a === 0 ||
    a === 10 ||
    a === 127 ||
    (a === 100 && b >= 64 && b <= 127) ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    (a === 192 && b === 0) ||
    (a === 198 && (b === 18 || b === 19)) ||
    a >= 224
  );
}

function isPrivateIp(ip) {
  if (net.isIPv4(ip)) return isPrivateIPv4(ip);
  if (!net.isIPv6(ip)) return true;
  const lower = ip.toLowerCase();
  const mapped = lower.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
  if (mapped) return isPrivateIPv4(mapped[1]);
  return (
    lower === "::" ||
    lower === "::1" ||
    lower.startsWith("fc") ||
    lower.startsWith("fd") ||
    /^fe[89ab]/.test(lower) ||
    lower.startsWith("ff") ||
    lower.startsWith("::ffff:") ||
    lower.startsWith("64:ff9b:")
  );
}

async function assertPublicAvatarHost(hostname) {
  const host = hostname.replace(/^\[|\]$/g, "").toLowerCase();
  if (!host || host === "localhost" || host.endsWith(".localhost")) {
    throw new Error("`avatar_url` host is not allowed.");
  }
  const addresses = net.isIP(host)
    ? [{ address: host }]
    : await lookup(host, { all: true, verbatim: true });
  if (!addresses.length || addresses.some(({ address }) => isPrivateIp(address))) {
    throw new Error("`avatar_url` resolves to a private or blocked IP address.");
  }
}

function parseAvatarUrl(raw) {
  const value = String(raw || "").trim();
  if (!value || value.length > 2048) {
    throw new Error("`avatar_url` must be a valid http(s) URL (max 2048 chars).");
  }
  let url;
  try {
    url = new URL(value);
  } catch {
    throw new Error("`avatar_url` is not a valid URL.");
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new Error("`avatar_url` must use http:// or https://.");
  }
  if (url.username || url.password) {
    throw new Error("`avatar_url` must not contain credentials.");
  }
  return url;
}

async function readResponseBytesLimited(response, maxBytes) {
  const contentLength = Number(response.headers.get("content-length") || 0);
  if (contentLength > maxBytes) {
    throw new Error("Avatar image exceeds the 10 MB size limit.");
  }
  if (!response.body) {
    const ab = await response.arrayBuffer();
    if (ab.byteLength > maxBytes) {
      throw new Error("Avatar image exceeds the 10 MB size limit.");
    }
    return Buffer.from(ab);
  }

  const reader = response.body.getReader();
  const chunks = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBytes) {
      reader.cancel().catch(() => {});
      throw new Error("Avatar image exceeds the 10 MB size limit.");
    }
    chunks.push(Buffer.from(value));
  }
  return Buffer.concat(chunks);
}

/**
 * Download an external avatar image URL with SSRF protection, normalize it to
 * a square-friendly JPEG via sharp (so WebP/AVIF/PNG/GIF/etc. all pass Laravel's
 * avatar validator), and return a Blob ready for FormData upload to the CBH CDN.
 */
export async function downloadAvatarForUpload(avatarUrl) {
  let url = parseAvatarUrl(avatarUrl);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), AVATAR_FETCH_TIMEOUT_MS);

  let response;
  try {
    for (let hop = 0; hop <= MAX_AVATAR_REDIRECTS; hop++) {
      await assertPublicAvatarHost(url.hostname);
      response = await fetch(url.toString(), {
        method: "GET",
        redirect: "manual",
        signal: controller.signal,
        cache: "no-store",
        headers: {
          Accept: "image/avif,image/webp,image/png,image/jpeg,image/gif,image/*,*/*;q=0.5",
          "User-Agent": "CBH-Forum-MCP/1.0 (+https://chuyenbienhoa.com)",
        },
      });

      if (response.status >= 300 && response.status < 400) {
        const location = response.headers.get("location");
        response.body?.cancel().catch(() => {});
        if (!location) {
          throw new Error("`avatar_url` returned an empty redirect.");
        }
        url = parseAvatarUrl(new URL(location, url).toString());
        if (hop === MAX_AVATAR_REDIRECTS) {
          throw new Error("`avatar_url` had too many redirects.");
        }
        continue;
      }
      break;
    }

    if (!response || !response.ok) {
      throw new Error(
        `Failed to download avatar from \`avatar_url\` (HTTP ${response?.status || "error"}).`
      );
    }

    const contentType = (response.headers.get("content-type") || "").toLowerCase();
    if (contentType && !contentType.startsWith("image/") && !contentType.includes("octet-stream")) {
      throw new Error(`\`avatar_url\` did not return an image (Content-Type: ${contentType}).`);
    }

    const rawBuffer = await readResponseBytesLimited(response, MAX_AVATAR_BYTES);
    if (!rawBuffer.length) {
      throw new Error("Downloaded avatar image is empty.");
    }

    // Normalize to JPEG (handles WebP, AVIF, PNG, GIF, SVG, EXIF orientation, etc.)
    try {
      const sharpModule = await import("sharp");
      const sharp = sharpModule.default || sharpModule;
      const jpegBuffer = await sharp(rawBuffer)
        .rotate()
        .resize(512, 512, { fit: "cover", withoutEnlargement: true })
        .jpeg({ quality: 88 })
        .toBuffer();

      return {
        blob: new Blob([jpegBuffer], { type: "image/jpeg" }),
        filename: "avatar.jpg",
      };
    } catch {
      const extMap = {
        "image/jpeg": { ext: "jpg", mime: "image/jpeg" },
        "image/jpg": { ext: "jpg", mime: "image/jpeg" },
        "image/png": { ext: "png", mime: "image/png" },
        "image/gif": { ext: "gif", mime: "image/gif" },
      };
      const matched = Object.entries(extMap).find(([k]) => contentType.startsWith(k));
      if (!matched) {
        throw new Error(
          "Could not decode image from `avatar_url`. Please provide a direct JPG, PNG, WebP, or GIF image URL."
        );
      }
      const { ext, mime } = matched[1];
      return {
        blob: new Blob([rawBuffer], { type: mime }),
        filename: `avatar.${ext}`,
      };
    }
  } catch (err) {
    if (err?.name === "AbortError") {
      throw new Error("Timed out downloading image from `avatar_url`.");
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

const IMAGE_MIME_TO_EXT = {
  "image/jpeg": "jpg",
  "image/jpg": "jpg",
  "image/png": "png",
  "image/gif": "gif",
  "image/webp": "webp",
  "image/bmp": "bmp",
};

const DOC_ALLOWED_EXTS = new Set(["pdf", "doc", "docx", "txt"]);

const DOC_MIME_TO_EXT = {
  "application/pdf": "pdf",
  "application/msword": "doc",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "docx",
  "text/plain": "txt",
};

const DOC_EXT_TO_MIME = {
  pdf: "application/pdf",
  doc: "application/msword",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  txt: "text/plain",
};

async function fetchPublicExternalResource(rawUrl, { fieldName, accept, maxBytes, timeoutMs }) {
  let url;
  try {
    url = parseAvatarUrl(rawUrl);
  } catch (err) {
    throw new Error(String(err.message || err).replace(/`avatar_url`/g, `\`${fieldName}\``));
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  let response;
  try {
    for (let hop = 0; hop <= MAX_AVATAR_REDIRECTS; hop++) {
      await assertPublicAvatarHost(url.hostname);
      response = await fetch(url.toString(), {
        method: "GET",
        redirect: "manual",
        signal: controller.signal,
        cache: "no-store",
        headers: {
          Accept: accept,
          "User-Agent": "CBH-Forum-MCP/1.0 (+https://chuyenbienhoa.com)",
        },
      });

      if (response.status >= 300 && response.status < 400) {
        const location = response.headers.get("location");
        response.body?.cancel().catch(() => {});
        if (!location) {
          throw new Error(`\`${fieldName}\` returned an empty redirect.`);
        }
        url = parseAvatarUrl(new URL(location, url).toString());
        if (hop === MAX_AVATAR_REDIRECTS) {
          throw new Error(`\`${fieldName}\` had too many redirects.`);
        }
        continue;
      }
      break;
    }

    if (!response || !response.ok) {
      throw new Error(
        `Failed to download from \`${fieldName}\` (HTTP ${response?.status || "error"}).`
      );
    }

    const buffer = await readResponseBytesLimited(response, maxBytes);
    if (!buffer.length) {
      throw new Error(`Downloaded file from \`${fieldName}\` is empty.`);
    }

    return {
      buffer,
      contentType: (response.headers.get("content-type") || "").split(";")[0].trim().toLowerCase(),
      finalUrl: url,
    };
  } catch (err) {
    if (err?.name === "AbortError") {
      throw new Error(`Timed out downloading from \`${fieldName}\`.`);
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

function sanitizeFilename(name, fallbackBase, ext) {
  const cleaned = String(name || "")
    .replace(/[/\\?%*:|"<>]/g, "_")
    .trim();
  const base = cleaned ? cleaned.replace(/\.[^.]+$/, "") : fallbackBase;
  const safeBase = (base || fallbackBase).slice(0, 100);
  return `${safeBase}.${ext}`;
}

function extractExtFromPath(pathname) {
  const seg = (pathname || "").split("/").pop() || "";
  const dot = seg.lastIndexOf(".");
  if (dot <= 0) return "";
  return seg.slice(dot + 1).toLowerCase();
}

/**
 * Download an external image URL for a forum post (preserves original aspect ratio,
 * SSRF-protected, max 10 MB). Converts unsupported web formats (e.g. AVIF) to JPEG.
 */
export async function downloadPostImageForUpload(imageUrl, index = 0) {
  const { buffer, contentType, finalUrl } = await fetchPublicExternalResource(imageUrl, {
    fieldName: `image_urls[${index}]`,
    accept: "image/avif,image/webp,image/png,image/jpeg,image/gif,image/*,*/*;q=0.5",
    maxBytes: MAX_AVATAR_BYTES,
    timeoutMs: MEDIA_FETCH_TIMEOUT_MS,
  });

  if (contentType && !contentType.startsWith("image/") && !contentType.includes("octet-stream")) {
    throw new Error(
      `\`image_urls[${index}]\` did not return an image (Content-Type: ${contentType}).`
    );
  }

  const directExt = IMAGE_MIME_TO_EXT[contentType];
  if (directExt) {
    const filename = sanitizeFilename(
      decodeURIComponent(finalUrl.pathname.split("/").pop() || ""),
      `image_${index + 1}`,
      directExt
    );
    return {
      blob: new Blob([buffer], { type: contentType }),
      filename,
    };
  }

  // Convert AVIF / HEIC / SVG / octet-stream images to JPEG via sharp
  try {
    const sharpModule = await import("sharp");
    const sharp = sharpModule.default || sharpModule;
    const jpegBuffer = await sharp(buffer).rotate().jpeg({ quality: 90 }).toBuffer();
    return {
      blob: new Blob([jpegBuffer], { type: "image/jpeg" }),
      filename: `image_${index + 1}.jpg`,
    };
  } catch {
    throw new Error(
      `Could not decode image at \`image_urls[${index}]\`. Provide a direct JPG, PNG, WebP, or GIF URL.`
    );
  }
}

/**
 * Download a public document URL (PDF, DOC, DOCX, TXT, max 25 MB) with SSRF protection.
 */
export async function downloadDocumentForUpload(item, index = 0) {
  const rawUrl = typeof item === "string" ? item : item?.url;
  const customFilename = typeof item === "object" && item?.filename ? String(item.filename) : "";

  const { buffer, contentType, finalUrl } = await fetchPublicExternalResource(rawUrl, {
    fieldName: `document_urls[${index}]`,
    accept:
      "application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain,*/*;q=0.5",
    maxBytes: MAX_DOCUMENT_BYTES,
    timeoutMs: MEDIA_FETCH_TIMEOUT_MS,
  });

  const extFromCustom = extractExtFromPath(customFilename);
  const extFromUrl = extractExtFromPath(decodeURIComponent(finalUrl.pathname || ""));
  const extFromMime = DOC_MIME_TO_EXT[contentType] || "";
  const ext = [extFromCustom, extFromUrl, extFromMime].find((e) => DOC_ALLOWED_EXTS.has(e));

  if (!ext) {
    throw new Error(
      `\`document_urls[${index}]\` must be a supported document type (pdf, doc, docx, txt). Got Content-Type: ${contentType || "unknown"}.`
    );
  }

  const mime = DOC_EXT_TO_MIME[ext];
  const filename = sanitizeFilename(
    customFilename || decodeURIComponent(finalUrl.pathname.split("/").pop() || ""),
    `document_${index + 1}`,
    ext
  );

  return {
    blob: new Blob([buffer], { type: mime }),
    filename,
  };
}

/**
 * Build a document attachment from inline utf8 text or base64 content (pdf, doc, docx, txt).
 */
export function buildInlineDocumentForUpload(item, index = 0) {
  const rawFilename = String(item?.filename || "").trim();
  const content = typeof item?.content === "string" ? item.content : "";
  const encoding = item?.encoding === "base64" ? "base64" : "utf8";

  if (!rawFilename) {
    throw new Error(`\`documents[${index}].filename\` is required.`);
  }
  if (!content) {
    throw new Error(`\`documents[${index}].content\` is required.`);
  }

  const ext = extractExtFromPath(rawFilename);
  if (!DOC_ALLOWED_EXTS.has(ext)) {
    throw new Error(
      `\`documents[${index}].filename\` must end with .pdf, .doc, .docx, or .txt.`
    );
  }

  const buffer = Buffer.from(content, encoding);
  if (buffer.byteLength === 0) {
    throw new Error(`\`documents[${index}]\` decoded to an empty file.`);
  }
  if (buffer.byteLength > MAX_DOCUMENT_BYTES) {
    throw new Error(`\`documents[${index}]\` exceeds the 25 MB limit.`);
  }

  const mime = DOC_EXT_TO_MIME[ext];
  const filename = sanitizeFilename(rawFilename, `document_${index + 1}`, ext);
  return {
    blob: new Blob([buffer], { type: mime }),
    filename,
  };
}
