import crypto from "node:crypto";
import { getWebBaseUrl } from "./client.js";

export const OAUTH_SCOPES = ["forum:read", "forum:write"];
export const DEFAULT_SCOPE = OAUTH_SCOPES.join(" ");

const AUTH_CODE_TTL_MS = 5 * 60 * 1000; // 5 minutes
const CLIENT_ID_PREFIX = "cbhmcp_";
const AUTH_CODE_PREFIX = "cbhcode_";

// Track redeemed single-use authorization code JTIs in-process until expiry
// so replayed codes are rejected immediately.
const consumedAuthCodes = new Map();

function markAuthCodeConsumed(jti, exp) {
  const now = Date.now();
  for (const [key, expiresAt] of consumedAuthCodes.entries()) {
    if (expiresAt <= now) consumedAuthCodes.delete(key);
  }
  if (!jti || consumedAuthCodes.has(jti)) {
    return false;
  }
  consumedAuthCodes.set(jti, exp);
  return true;
}

const ALLOWED_CUSTOM_SCHEMES = new Set([
  "claude:",
  "cursor:",
  "vscode:",
  "vscode-insiders:",
  "windsurf:",
  "antigravity:",
  "raycast:",
  "zed:",
]);

export const OAUTH_CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Accept, Authorization, MCP-Protocol-Version",
};

function getSigningKey() {
  const rawSecret = process.env.MCP_OAUTH_SECRET;
  if (!rawSecret || !String(rawSecret).trim()) {
    throw new OAuthError(
      "server_error",
      "MCP_OAUTH_SECRET is not configured on the server.",
      500
    );
  }
  return crypto.createHash("sha256").update(String(rawSecret)).digest();
}

function toBase64Url(buf) {
  return Buffer.from(buf).toString("base64url");
}

function fromBase64Url(str) {
  return Buffer.from(str, "base64url");
}

function hmacSign(data) {
  return crypto.createHmac("sha256", getSigningKey()).update(data).digest("base64url");
}

function timingSafeEqualStr(a, b) {
  const bufA = Buffer.from(String(a || ""), "utf8");
  const bufB = Buffer.from(String(b || ""), "utf8");
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

/**
 * Determine the incoming request's public origin (protocol + host).
 */
export function getRequestOrigin(request) {
  const host = (
    request?.headers?.get("x-forwarded-host") ||
    request?.headers?.get("host") ||
    ""
  )
    .split(",")[0]
    .trim();

  if (!host) {
    return getWebBaseUrl();
  }

  const isLocal =
    host.startsWith("localhost") ||
    host.startsWith("127.0.0.1") ||
    host.startsWith("[::1]");

  const proto = (
    request?.headers?.get("x-forwarded-proto") ||
    (isLocal ? "http" : "https")
  )
    .split(",")[0]
    .trim();

  return `${proto}://${host}`;
}

/**
 * Canonical origin for interactive OAuth endpoints (/oauth/authorize, /api/oauth/*).
 * On bare chuyenbienhoa.com, next.config.mjs permanently redirects non-.well-known
 * paths to www.chuyenbienhoa.com, so point OAuth endpoints at www directly to avoid
 * POST redirects.
 */
export function getCanonicalOrigin(request) {
  const origin = getRequestOrigin(request);
  try {
    const parsed = new URL(origin);
    if (parsed.hostname === "chuyenbienhoa.com") {
      parsed.hostname = "www.chuyenbienhoa.com";
      return parsed.origin;
    }
    return parsed.origin;
  } catch {
    return getWebBaseUrl();
  }
}

export function isLocalhostUrl(urlObj) {
  return (
    urlObj.hostname === "localhost" ||
    urlObj.hostname === "127.0.0.1" ||
    urlObj.hostname === "::1" ||
    urlObj.hostname === "[::1]"
  );
}

/**
 * Validate redirect_uri per OAuth 2.1 & MCP best practices:
 * - https:// URLs
 * - http:// only for loopback (localhost / 127.0.0.1 / [::1])
 * - Known desktop IDE/assistant deep-link schemes
 */
export function isAllowedRedirectUri(uri) {
  if (typeof uri !== "string" || !uri.trim() || uri.length > 2048) {
    return false;
  }
  let parsed;
  try {
    parsed = new URL(uri);
  } catch {
    return false;
  }

  if (parsed.hash) return false;
  if (parsed.protocol === "https:") return true;
  if (parsed.protocol === "http:" && isLocalhostUrl(parsed)) return true;
  if (ALLOWED_CUSTOM_SCHEMES.has(parsed.protocol)) return true;
  return false;
}

/**
 * RFC 7591 Stateless Dynamic Client Registration.
 * Encodes client metadata into an HMAC-signed client_id so no DB is required.
 */
export function registerDynamicClient(body) {
  const rawRedirectUris = Array.isArray(body?.redirect_uris) ? body.redirect_uris : [];
  const redirectUris = rawRedirectUris
    .map((u) => (typeof u === "string" ? u.trim() : ""))
    .filter(Boolean);

  if (redirectUris.length === 0) {
    throw new OAuthError("invalid_redirect_uri", "At least one redirect_uri is required.", 400);
  }
  if (redirectUris.length > 10) {
    throw new OAuthError("invalid_redirect_uri", "Too many redirect_uris (max 10).", 400);
  }
  for (const uri of redirectUris) {
    if (!isAllowedRedirectUri(uri)) {
      throw new OAuthError(
        "invalid_redirect_uri",
        `Invalid or disallowed redirect_uri: ${uri}`,
        400
      );
    }
  }

  const clientName = String(body?.client_name || "MCP Client").trim().slice(0, 100) || "MCP Client";
  const issuedAt = Math.floor(Date.now() / 1000);

  const payload = {
    n: clientName,
    r: redirectUris,
    iat: issuedAt,
  };
  const encoded = toBase64Url(JSON.stringify(payload));
  const sig = hmacSign(`client:${encoded}`);
  const clientId = `${CLIENT_ID_PREFIX}${encoded}.${sig}`;

  return {
    client_id: clientId,
    client_name: clientName,
    redirect_uris: redirectUris,
    grant_types: ["authorization_code"],
    response_types: ["code"],
    token_endpoint_auth_method: "none",
    client_id_issued_at: issuedAt,
  };
}

/**
 * Verify a dynamically registered client_id and return its metadata.
 */
export function verifyClientId(clientId) {
  if (typeof clientId !== "string" || !clientId.startsWith(CLIENT_ID_PREFIX)) {
    return null;
  }
  const rest = clientId.slice(CLIENT_ID_PREFIX.length);
  const dotIdx = rest.lastIndexOf(".");
  if (dotIdx <= 0) return null;

  const encoded = rest.slice(0, dotIdx);
  const sig = rest.slice(dotIdx + 1);
  const expectedSig = hmacSign(`client:${encoded}`);
  if (!timingSafeEqualStr(sig, expectedSig)) {
    return null;
  }

  try {
    const parsed = JSON.parse(fromBase64Url(encoded).toString("utf8"));
    if (!parsed || !Array.isArray(parsed.r) || parsed.r.length === 0) {
      return null;
    }
    return {
      client_id: clientId,
      client_name: String(parsed.n || "MCP Client"),
      redirect_uris: parsed.r,
      iat: parsed.iat || null,
    };
  } catch {
    return null;
  }
}

/**
 * Validate OAuth authorization request parameters.
 */
export function validateAuthorizeParams(params) {
  const responseType = String(params?.response_type || "");
  const clientId = String(params?.client_id || "").trim();
  const redirectUri = String(params?.redirect_uri || "").trim();
  const codeChallenge = String(params?.code_challenge || "").trim();
  const codeChallengeMethod = String(params?.code_challenge_method || "S256").trim();
  const state = params?.state ? String(params.state) : "";
  const rawScope = String(params?.scope || DEFAULT_SCOPE).trim();

  if (responseType !== "code") {
    throw new OAuthError("unsupported_response_type", "Only response_type=code is supported.", 400);
  }

  if (!clientId) {
    throw new OAuthError("invalid_request", "Missing client_id.", 400);
  }

  const client = verifyClientId(clientId);
  if (!client) {
    throw new OAuthError(
      "invalid_client",
      "Unknown or invalid client_id. Register via /api/oauth/register first.",
      400
    );
  }

  if (!redirectUri || !client.redirect_uris.includes(redirectUri)) {
    throw new OAuthError(
      "invalid_redirect_uri",
      "redirect_uri does not match the registered client.",
      400
    );
  }

  if (!codeChallenge || codeChallenge.length < 43 || codeChallenge.length > 128) {
    throw new OAuthError(
      "invalid_request",
      "Valid PKCE code_challenge (43-128 chars) is required.",
      400
    );
  }

  if (codeChallengeMethod !== "S256") {
    throw new OAuthError(
      "invalid_request",
      "Only PKCE code_challenge_method=S256 is supported.",
      400
    );
  }

  const requestedScopes = rawScope
    .split(/\s+/)
    .filter((s) => OAUTH_SCOPES.includes(s));
  const scopes = requestedScopes.length > 0 ? requestedScopes : [...OAUTH_SCOPES];

  return {
    client,
    client_id: clientId,
    redirect_uri: redirectUri,
    code_challenge: codeChallenge,
    code_challenge_method: "S256",
    state,
    scopes,
    scope: scopes.join(" "),
  };
}

/**
 * Encrypt a short-lived authorization code (AES-256-GCM) containing the
 * user's Sanctum token and PKCE challenge.
 */
export function createAuthorizationCode({
  token,
  client_id,
  redirect_uri,
  code_challenge,
  scope,
  user_id,
  username,
}) {
  const key = getSigningKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);

  const payload = JSON.stringify({
    jti: crypto.randomBytes(16).toString("hex"),
    t: token,
    c: client_id,
    r: redirect_uri,
    ch: code_challenge,
    s: scope || DEFAULT_SCOPE,
    u: user_id ?? null,
    un: username ?? null,
    exp: Date.now() + AUTH_CODE_TTL_MS,
  });

  const encrypted = Buffer.concat([cipher.update(payload, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();

  return `${AUTH_CODE_PREFIX}${toBase64Url(iv)}.${toBase64Url(tag)}.${toBase64Url(encrypted)}`;
}

/**
 * Decrypt and verify an authorization code + PKCE code_verifier (S256).
 */
export function verifyAuthorizationCode(code, { client_id, redirect_uri, code_verifier }) {
  if (typeof code !== "string" || !code.startsWith(AUTH_CODE_PREFIX)) {
    throw new OAuthError("invalid_grant", "Invalid authorization code.", 400);
  }

  const parts = code.slice(AUTH_CODE_PREFIX.length).split(".");
  if (parts.length !== 3) {
    throw new OAuthError("invalid_grant", "Malformed authorization code.", 400);
  }

  let data;
  try {
    const [ivB64, tagB64, cipherB64] = parts;
    const decipher = crypto.createDecipheriv(
      "aes-256-gcm",
      getSigningKey(),
      fromBase64Url(ivB64)
    );
    decipher.setAuthTag(fromBase64Url(tagB64));
    const decrypted = Buffer.concat([
      decipher.update(fromBase64Url(cipherB64)),
      decipher.final(),
    ]);
    data = JSON.parse(decrypted.toString("utf8"));
  } catch {
    throw new OAuthError("invalid_grant", "Authorization code could not be verified.", 400);
  }

  if (!data?.exp || Date.now() > data.exp) {
    throw new OAuthError("invalid_grant", "Authorization code has expired.", 400);
  }

  if (client_id && data.c !== client_id) {
    throw new OAuthError("invalid_grant", "client_id does not match authorization code.", 400);
  }

  if (redirect_uri && data.r !== redirect_uri) {
    throw new OAuthError("invalid_grant", "redirect_uri does not match authorization code.", 400);
  }

  if (typeof code_verifier !== "string" || !code_verifier.trim()) {
    throw new OAuthError("invalid_grant", "Missing PKCE code_verifier.", 400);
  }

  const computedChallenge = crypto
    .createHash("sha256")
    .update(code_verifier)
    .digest("base64url");

  if (!timingSafeEqualStr(computedChallenge, data.ch)) {
    throw new OAuthError("invalid_grant", "PKCE code_verifier verification failed.", 400);
  }

  if (!markAuthCodeConsumed(data.jti, data.exp)) {
    throw new OAuthError("invalid_grant", "Authorization code has already been used.", 400);
  }

  return {
    token: data.t,
    scope: data.s || DEFAULT_SCOPE,
    user_id: data.u ?? null,
    username: data.un ?? null,
  };
}

export function buildProtectedResourceMetadata(request) {
  const canonical = getCanonicalOrigin(request);
  return {
    resource: `${canonical}/api/mcp`,
    authorization_servers: [canonical],
    scopes_supported: OAUTH_SCOPES,
    bearer_methods_supported: ["header"],
    resource_name: "CBH Youth Online Forum MCP",
    resource_documentation: `${canonical}/api/mcp`,
  };
}

export function buildAuthorizationServerMetadata(request) {
  const issuer = getRequestOrigin(request);
  const canonical = getCanonicalOrigin(request);
  return {
    issuer,
    authorization_endpoint: `${canonical}/oauth/authorize`,
    token_endpoint: `${canonical}/api/oauth/token`,
    registration_endpoint: `${canonical}/api/oauth/register`,
    response_types_supported: ["code"],
    response_modes_supported: ["query"],
    grant_types_supported: ["authorization_code"],
    token_endpoint_auth_methods_supported: ["none", "client_secret_post"],
    code_challenge_methods_supported: ["S256"],
    scopes_supported: OAUTH_SCOPES,
    service_documentation: `${canonical}/api/mcp`,
  };
}

export function buildWwwAuthenticateHeader(request, error = null, errorDescription = null) {
  const canonical = getCanonicalOrigin(request);
  const parts = [
    `realm="cbh-forum-mcp"`,
    `resource_metadata="${canonical}/.well-known/oauth-protected-resource"`,
    `scope="${DEFAULT_SCOPE}"`,
  ];
  if (error) parts.push(`error="${error}"`);
  if (errorDescription) {
    parts.push(`error_description="${String(errorDescription).replace(/"/g, "'")}"`);
  }
  return `Bearer ${parts.join(", ")}`;
}

export class OAuthError extends Error {
  constructor(code, description, status = 400) {
    super(description);
    this.name = "OAuthError";
    this.code = code;
    this.description = description;
    this.status = status;
  }
}
