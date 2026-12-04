const DEFAULT_API_URL = "https://api.chuyenbienhoa.com";
const DEFAULT_WEB_URL = "https://chuyenbienhoa.com";
const REQUEST_TIMEOUT_MS = 25_000;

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
    headers["Content-Type"] = "application/json";
    init.body = JSON.stringify(body);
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
