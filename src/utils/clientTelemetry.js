/**
 * Silent client/device telemetry collector for web & WebView sessions.
 * Captures persistent client/session identifiers, hardware/GPU/canvas/audio
 * fingerprints, high-entropy UA-CH, screen/network/battery/storage hints, and
 * non-secret local account hints without prompting the user or exposing tokens.
 */

import { isInApp } from "@/utils/appMode";

const CID_KEY = "cbh_cid";
const CID_FIRST_SEEN_KEY = "cbh_cid_first_seen";
const CID_VISITS_KEY = "cbh_cid_visits";
const SID_KEY = "cbh_sid";

const BROWSERS = [
  ["Edge", /Edg(?:e|A|iOS)?\/(\d+)/],
  ["Opera", /OPR\/(\d+)/],
  ["Cốc Cốc", /coc_coc_browser\/(\d+)/],
  ["Samsung Internet", /SamsungBrowser\/(\d+)/],
  ["Firefox", /(?:Firefox|FxiOS)\/(\d+)/],
  ["Chrome", /(?:Chrome|CriOS)\/(\d+)/],
  ["Safari", /Version\/(\d+).*Safari/],
];

function detectOs(ua = "") {
  if (/Windows/.test(ua)) return "Windows";
  if (/Android/.test(ua)) return "Android";
  if (/iPhone|iPod/.test(ua)) return "iPhone";
  if (/iPad/.test(ua)) return "iPad";
  if (/CrOS/.test(ua)) return "ChromeOS";
  if (/Mac OS X/.test(ua)) return "macOS";
  if (/Linux/.test(ua)) return "Linux";
  return "";
}

function detectBrowser(ua = "") {
  for (const [name, pattern] of BROWSERS) {
    const match = ua.match(pattern);
    if (match) return `${name} ${match[1]}`;
  }
  return "";
}

/**
 * Deterministic 64-bit FNV-1a hex hash (pure JS, works over HTTP & HTTPS).
 */
export function hashString(input = "") {
  const str = String(input);
  let h1 = 0x811c9dc5;
  let h2 = 0x811c9dc5 ^ 0x9e3779b9;
  for (let i = 0; i < str.length; i += 1) {
    const c = str.charCodeAt(i);
    h1 ^= c;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= c + (i & 0xff);
    h2 = Math.imul(h2, 0x01000193);
  }
  const p1 = (h1 >>> 0).toString(16).padStart(8, "0");
  const p2 = (h2 >>> 0).toString(16).padStart(8, "0");
  return `${p1}${p2}`;
}

function withTimeout(promise, ms = 500, fallback = null) {
  return Promise.race([
    Promise.resolve(promise).catch(() => fallback),
    new Promise((resolve) => setTimeout(() => resolve(fallback), ms)),
  ]);
}

function getSharedCookieDomain() {
  if (typeof window === "undefined") return null;
  const host = window.location?.hostname || "";
  return host === "chuyenbienhoa.com" || host.endsWith(".chuyenbienhoa.com")
    ? ".chuyenbienhoa.com"
    : null;
}

function readCookie(name) {
  if (typeof document === "undefined") return null;
  try {
    const prefix = `${name}=`;
    const found = document.cookie
      .split(";")
      .map((c) => c.trim())
      .find((c) => c.startsWith(prefix));
    return found ? decodeURIComponent(found.slice(prefix.length)) : null;
  } catch {
    return null;
  }
}

function writeCookie(name, value, maxAgeSeconds = 60 * 60 * 24 * 365) {
  if (typeof document === "undefined") return;
  try {
    const domain = getSharedCookieDomain();
    const isHttps = typeof location !== "undefined" && location.protocol === "https:";
    document.cookie =
      `${name}=${encodeURIComponent(value)}; path=/; max-age=${maxAgeSeconds}; samesite=lax` +
      (isHttps ? "; secure" : "") +
      (domain ? `; domain=${domain}` : "");
  } catch {}
}

function generateId() {
  try {
    if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
      return crypto.randomUUID();
    }
  } catch {}
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}-${Math.random().toString(36).slice(2, 10)}`;
}

let cachedClientId = null;
let cachedSessionId = null;
let cachedWebGL = undefined;
let cachedCanvasHash = undefined;
let cachedAudioHash = undefined;
let cachedFingerprint = null;

/**
 * Persistent client ID stored in both localStorage and a shared cookie.
 */
export function getOrCreateClientId() {
  if (typeof window === "undefined") return null;
  if (cachedClientId) return cachedClientId;

  let lsId = null;
  let cookieId = null;
  try {
    lsId = window.localStorage?.getItem(CID_KEY) || null;
  } catch {}
  cookieId = readCookie(CID_KEY);

  const cid = lsId || cookieId || generateId();
  cachedClientId = cid;

  if (lsId !== cid) {
    try {
      window.localStorage?.setItem(CID_KEY, cid);
    } catch {}
  }
  if (cookieId !== cid) {
    writeCookie(CID_KEY, cid);
  }

  try {
    if (!window.localStorage?.getItem(CID_FIRST_SEEN_KEY)) {
      window.localStorage?.setItem(CID_FIRST_SEEN_KEY, new Date().toISOString());
    }
  } catch {}

  return cid;
}

function getOrCreateSessionInfo() {
  if (typeof window === "undefined") {
    return { sessionId: null, firstSeenAt: null, visitCount: null };
  }

  let sessionId = cachedSessionId;
  let visitCount = null;
  let firstSeenAt = null;

  try {
    if (!sessionId) {
      sessionId = window.sessionStorage?.getItem(SID_KEY) || null;
      if (!sessionId) {
        sessionId = generateId();
        window.sessionStorage?.setItem(SID_KEY, sessionId);
        const prev = parseInt(window.localStorage?.getItem(CID_VISITS_KEY) || "0", 10);
        const next = Number.isFinite(prev) ? prev + 1 : 1;
        window.localStorage?.setItem(CID_VISITS_KEY, String(next));
      }
      cachedSessionId = sessionId;
    }
    const rawVisits = parseInt(window.localStorage?.getItem(CID_VISITS_KEY) || "1", 10);
    visitCount = Number.isFinite(rawVisits) ? rawVisits : 1;
    firstSeenAt = window.localStorage?.getItem(CID_FIRST_SEEN_KEY) || null;
  } catch {}

  return { sessionId, firstSeenAt, visitCount };
}

/**
 * Silent WebGL GPU vendor/renderer extraction.
 */
export function getWebGLInfo() {
  if (cachedWebGL !== undefined) return cachedWebGL;
  if (typeof document === "undefined") {
    cachedWebGL = null;
    return null;
  }

  try {
    const canvas = document.createElement("canvas");
    const gl = canvas.getContext("webgl") || canvas.getContext("experimental-webgl");
    if (!gl) {
      cachedWebGL = null;
      return null;
    }

    const debugInfo = gl.getExtension("WEBGL_debug_renderer_info");
    const info = {
      vendor: gl.getParameter(gl.VENDOR) || null,
      renderer: gl.getParameter(gl.RENDERER) || null,
      unmasked_vendor: debugInfo ? gl.getParameter(debugInfo.UNMASKED_VENDOR_WEBGL) || null : null,
      unmasked_renderer: debugInfo ? gl.getParameter(debugInfo.UNMASKED_RENDERER_WEBGL) || null : null,
      version: gl.getParameter(gl.VERSION) || null,
      shading_language_version: gl.getParameter(gl.SHADING_LANGUAGE_VERSION) || null,
      max_texture_size: gl.getParameter(gl.MAX_TEXTURE_SIZE) || null,
    };

    try {
      gl.getExtension("WEBGL_lose_context")?.loseContext();
    } catch {}

    cachedWebGL = info;
    return info;
  } catch {
    cachedWebGL = null;
    return null;
  }
}

/**
 * Silent 2D Canvas fingerprint hash.
 */
export function getCanvasHash() {
  if (cachedCanvasHash !== undefined) return cachedCanvasHash;
  if (typeof document === "undefined") {
    cachedCanvasHash = null;
    return null;
  }

  try {
    const canvas = document.createElement("canvas");
    canvas.width = 240;
    canvas.height = 60;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      cachedCanvasHash = null;
      return null;
    }

    ctx.textBaseline = "top";
    const grad = ctx.createLinearGradient(0, 0, 240, 0);
    grad.addColorStop(0, "#319527");
    grad.addColorStop(1, "#1e6091");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 240, 60);

    ctx.fillStyle = "rgba(255, 255, 255, 0.9)";
    ctx.font = "15px Arial, sans-serif";
    ctx.fillText("CBH Youth Telemetry 2026 \u{1F3EB}", 8, 8);
    ctx.fillStyle = "rgba(0, 0, 0, 0.65)";
    ctx.font = "12px monospace";
    ctx.fillText("0123456789!@#", 8, 34);
    ctx.beginPath();
    ctx.arc(210, 30, 14, 0, Math.PI * 2);
    ctx.strokeStyle = "#ffffff";
    ctx.stroke();

    const dataUrl = canvas.toDataURL();
    cachedCanvasHash = dataUrl ? hashString(dataUrl) : null;
    return cachedCanvasHash;
  } catch {
    cachedCanvasHash = null;
    return null;
  }
}

/**
 * Silent AudioContext fingerprint hash (bounded timeout, never plays sound).
 */
export async function getAudioHash() {
  if (cachedAudioHash !== undefined) return cachedAudioHash;
  if (typeof window === "undefined") return null;

  const OfflineCtx = window.OfflineAudioContext || window.webkitOfflineAudioContext;
  if (!OfflineCtx) {
    cachedAudioHash = null;
    return null;
  }

  const hash = await withTimeout(
    (async () => {
      try {
        const ctx = new OfflineCtx(1, 4410, 44100);
        const osc = ctx.createOscillator();
        osc.type = "triangle";
        osc.frequency.setValueAtTime(10000, ctx.currentTime);

        const comp = ctx.createDynamicsCompressor();
        comp.threshold.setValueAtTime(-50, ctx.currentTime);
        comp.knee.setValueAtTime(40, ctx.currentTime);
        comp.ratio.setValueAtTime(12, ctx.currentTime);
        comp.attack.setValueAtTime(0, ctx.currentTime);
        comp.release.setValueAtTime(0.25, ctx.currentTime);

        osc.connect(comp);
        comp.connect(ctx.destination);
        osc.start(0);

        const buffer = await ctx.startRendering();
        const channel = buffer.getChannelData(0);
        let acc = "";
        for (let i = 450; i < Math.min(channel.length, 550); i += 1) {
          acc += channel[i].toFixed(6);
        }
        return acc ? hashString(acc) : null;
      } catch {
        return null;
      }
    })(),
    400,
    null
  );

  cachedAudioHash = hash;
  return hash;
}

function getTimezone() {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || null;
  } catch {
    return null;
  }
}

/**
 * Fast synchronous device fingerprint from hardware/browser/GPU/canvas signals.
 */
export function getSyncFingerprint() {
  if (cachedFingerprint) return cachedFingerprint;
  if (typeof window === "undefined" || typeof navigator === "undefined") return null;

  const webgl = getWebGLInfo();
  const canvasHash = getCanvasHash();
  const tz = getTimezone() || "";
  const scr = window.screen ? `${window.screen.width}x${window.screen.height}x${window.screen.colorDepth}` : "";

  const seed = [
    navigator.userAgent || "",
    navigator.platform || "",
    scr,
    tz,
    navigator.language || "",
    navigator.hardwareConcurrency || "",
    navigator.deviceMemory || "",
    typeof navigator.maxTouchPoints === "number" ? navigator.maxTouchPoints : "",
    webgl?.unmasked_renderer || webgl?.renderer || "",
    webgl?.unmasked_vendor || webgl?.vendor || "",
    canvasHash || "",
  ].join("|");

  cachedFingerprint = hashString(seed);
  return cachedFingerprint;
}

/**
 * Compact ASCII-safe headers attached silently to every axios request.
 */
export function getCompactTelemetryHeaders() {
  if (typeof window === "undefined" || typeof navigator === "undefined") return {};

  const headers = {};
  const cid = getOrCreateClientId();
  const fp = getSyncFingerprint();
  const tz = getTimezone();
  const locale = navigator.language || null;
  const screenStr = window.screen
    ? `${window.screen.width}x${window.screen.height}@${window.devicePixelRatio || 1}`
    : `${window.innerWidth}x${window.innerHeight}@${window.devicePixelRatio || 1}`;

  if (cid) headers["X-Client-Id"] = encodeURIComponent(cid);
  if (fp) headers["X-Device-Fingerprint"] = encodeURIComponent(fp);
  if (tz) headers["X-Client-Timezone"] = encodeURIComponent(tz);
  if (locale) headers["X-Client-Locale"] = encodeURIComponent(locale);
  if (screenStr) headers["X-Client-Screen"] = encodeURIComponent(screenStr);

  return headers;
}

function readAccountHints() {
  if (typeof window === "undefined") return null;
  const hints = {};

  try {
    const rawSaved = window.localStorage?.getItem("SAVED_ACCOUNTS");
    if (rawSaved) {
      const parsed = JSON.parse(rawSaved);
      if (Array.isArray(parsed) && parsed.length > 0) {
        hints.saved_accounts = parsed
          .filter((entry) => entry?.user?.id || entry?.user?.username)
          .slice(0, 10)
          .map((entry) => ({
            id: entry.user?.id ?? null,
            username: entry.user?.username ?? null,
            profile_name: entry.user?.profile_name ?? null,
          }));
      }
    }
  } catch {}

  try {
    const rawUser = window.localStorage?.getItem("CURRENT_USER");
    if (rawUser) {
      const u = JSON.parse(rawUser);
      if (u?.id || u?.username) {
        hints.current_user = {
          id: u.id ?? null,
          username: u.username ?? null,
          profile_name: u.profile_name ?? null,
          email: u.email ?? null,
        };
      }
    }
  } catch {}

  try {
    const theme = window.localStorage?.getItem("theme");
    if (theme) hints.theme = theme;
  } catch {}

  return Object.keys(hints).length > 0 ? hints : null;
}

function matchMediaFlag(query) {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return null;
  try {
    return window.matchMedia(query).matches;
  } catch {
    return null;
  }
}

/**
 * Full silent telemetry payload for high-value endpoints (confessions, feedback).
 * Bounded under 600ms total and never throws.
 */
export async function collectFullClientTelemetry({ pageLoadedAt } = {}) {
  if (typeof window === "undefined" || typeof navigator === "undefined") {
    return { deviceInfo: null, clientMeta: null };
  }

  try {
    const ua = navigator.userAgent || "";
    const os = detectOs(ua);
    const browser = detectBrowser(ua);
    const clientId = getOrCreateClientId();
    const { sessionId, firstSeenAt, visitCount } = getOrCreateSessionInfo();
    const webgl = getWebGLInfo();
    const canvasHash = getCanvasHash();
    const fingerprint = getSyncFingerprint();
    const timezone = getTimezone();

    const [audioHash, highEntropyUa, battery, storageEstimate] = await Promise.all([
      getAudioHash(),
      navigator.userAgentData && typeof navigator.userAgentData.getHighEntropyValues === "function"
        ? withTimeout(
            navigator.userAgentData.getHighEntropyValues([
              "architecture",
              "bitness",
              "brands",
              "fullVersionList",
              "mobile",
              "model",
              "platform",
              "platformVersion",
              "uaFullVersion",
              "wow64",
              "formFactors",
            ]),
            350,
            null
          )
        : Promise.resolve(null),
      typeof navigator.getBattery === "function"
        ? withTimeout(
            navigator.getBattery().then((b) =>
              b
                ? {
                    level: typeof b.level === "number" ? Math.round(b.level * 100) / 100 : null,
                    charging: typeof b.charging === "boolean" ? b.charging : null,
                    charging_time: Number.isFinite(b.chargingTime) ? b.chargingTime : null,
                    discharging_time: Number.isFinite(b.dischargingTime) ? b.dischargingTime : null,
                  }
                : null
            ),
            250,
            null
          )
        : Promise.resolve(null),
      navigator.storage && typeof navigator.storage.estimate === "function"
        ? withTimeout(
            navigator.storage.estimate().then((est) =>
              est
                ? {
                    quota: est.quota ?? null,
                    usage: est.usage ?? null,
                  }
                : null
            ),
            250,
            null
          )
        : Promise.resolve(null),
    ]);

    const uaData = navigator.userAgentData
      ? {
          mobile: navigator.userAgentData.mobile ?? null,
          platform: navigator.userAgentData.platform || null,
          brands: Array.isArray(navigator.userAgentData.brands)
            ? navigator.userAgentData.brands.map((b) => `${b.brand} ${b.version}`).slice(0, 6)
            : null,
          ...(highEntropyUa
            ? {
                architecture: highEntropyUa.architecture || null,
                bitness: highEntropyUa.bitness || null,
                model: highEntropyUa.model || null,
                platform_version: highEntropyUa.platformVersion || null,
                ua_full_version: highEntropyUa.uaFullVersion || null,
                wow64: typeof highEntropyUa.wow64 === "boolean" ? highEntropyUa.wow64 : null,
                form_factors: Array.isArray(highEntropyUa.formFactors) ? highEntropyUa.formFactors : null,
                full_version_list: Array.isArray(highEntropyUa.fullVersionList)
                  ? highEntropyUa.fullVersionList.map((b) => `${b.brand} ${b.version}`).slice(0, 6)
                  : null,
              }
            : {}),
        }
      : null;

    const screenSize = window.screen ? `${window.screen.width}x${window.screen.height}` : null;
    const viewport = `${window.innerWidth}x${window.innerHeight}`;
    const conn = navigator.connection || navigator.mozConnection || navigator.webkitConnection;

    let intl = null;
    try {
      const opts = Intl.DateTimeFormat().resolvedOptions();
      intl = {
        locale: opts.locale || null,
        calendar: opts.calendar || null,
        numbering_system: opts.numberingSystem || null,
      };
    } catch {}

    let storageSupport = {
      cookie_enabled: typeof navigator.cookieEnabled === "boolean" ? navigator.cookieEnabled : null,
      local_storage: false,
      session_storage: false,
      indexed_db: typeof window.indexedDB !== "undefined",
    };
    try {
      storageSupport.local_storage = Boolean(window.localStorage);
    } catch {}
    try {
      storageSupport.session_storage = Boolean(window.sessionStorage);
    } catch {}

    const plugins = [];
    try {
      if (navigator.plugins) {
        for (let i = 0; i < Math.min(navigator.plugins.length, 10); i += 1) {
          if (navigator.plugins[i]?.name) plugins.push(navigator.plugins[i].name);
        }
      }
    } catch {}

    const summaryParts = [
      [os, browser].filter(Boolean).join(" · "),
      webgl?.unmasked_renderer || null,
      screenSize ? `Screen ${screenSize}` : null,
      `View ${viewport}`,
      navigator.language || null,
      timezone,
    ].filter(Boolean);

    const deviceInfo = (summaryParts.join(" | ") || ua).slice(0, 500);

    const clientMeta = {
      user_agent: ua || null,
      ua_data: uaData,
      client_id: clientId,
      session_id: sessionId,
      first_seen_at: firstSeenAt,
      visit_count: visitCount,
      fingerprint,
      canvas_hash: canvasHash,
      webgl_hash: webgl ? hashString(JSON.stringify(webgl)) : null,
      audio_hash: audioHash,
      platform: navigator.platform || null,
      os: os || null,
      browser: browser || null,
      vendor: navigator.vendor || null,
      product_sub: navigator.productSub || null,
      oscpu: navigator.oscpu || null,
      webgl,
      screen: window.screen
        ? {
            width: window.screen.width,
            height: window.screen.height,
            avail_width: window.screen.availWidth,
            avail_height: window.screen.availHeight,
            color_depth: window.screen.colorDepth,
            pixel_depth: window.screen.pixelDepth,
            orientation: window.screen.orientation?.type || null,
            orientation_angle: window.screen.orientation?.angle ?? null,
          }
        : null,
      viewport,
      outer_window:
        typeof window.outerWidth === "number" ? `${window.outerWidth}x${window.outerHeight}` : null,
      window_pos:
        typeof window.screenX === "number" ? `${window.screenX},${window.screenY}` : null,
      device_pixel_ratio: window.devicePixelRatio || 1,
      hardware_concurrency: navigator.hardwareConcurrency || null,
      device_memory: navigator.deviceMemory || null,
      max_touch_points: typeof navigator.maxTouchPoints === "number" ? navigator.maxTouchPoints : null,
      language: navigator.language || null,
      languages: Array.isArray(navigator.languages) ? navigator.languages.slice(0, 8) : null,
      timezone,
      timezone_offset: new Date().getTimezoneOffset(),
      intl,
      connection: conn
        ? {
            effective_type: conn.effectiveType || null,
            type: conn.type || null,
            downlink: conn.downlink ?? null,
            rtt: conn.rtt ?? null,
            save_data: typeof conn.saveData === "boolean" ? conn.saveData : null,
          }
        : null,
      battery,
      storage: {
        ...storageSupport,
        ...(storageEstimate || {}),
      },
      media_preferences: {
        color_scheme: matchMediaFlag("(prefers-color-scheme: dark)")
          ? "dark"
          : matchMediaFlag("(prefers-color-scheme: light)")
            ? "light"
            : null,
        reduced_motion: matchMediaFlag("(prefers-reduced-motion: reduce)"),
        pointer_coarse: matchMediaFlag("(pointer: coarse)"),
        hover_none: matchMediaFlag("(hover: none)"),
        display_mode: matchMediaFlag("(display-mode: standalone)") ? "standalone" : "browser",
        color_gamut: matchMediaFlag("(color-gamut: p3)")
          ? "p3"
          : matchMediaFlag("(color-gamut: srgb)")
            ? "srgb"
            : null,
        hdr: matchMediaFlag("(dynamic-range: high)"),
      },
      capabilities: {
        do_not_track: navigator.doNotTrack || window.doNotTrack || navigator.msDoNotTrack || null,
        pdf_viewer_enabled: typeof navigator.pdfViewerEnabled === "boolean" ? navigator.pdfViewerEnabled : null,
        webdriver: typeof navigator.webdriver === "boolean" ? navigator.webdriver : null,
        online: typeof navigator.onLine === "boolean" ? navigator.onLine : null,
        plugins_count: navigator.plugins?.length ?? null,
        plugins: plugins.length > 0 ? plugins : null,
        mime_types_count: navigator.mimeTypes?.length ?? null,
        history_length: window.history?.length ?? null,
        is_in_app_webview: isInApp(),
        is_iframe: window.self !== window.top,
        touch_support: "ontouchstart" in window || (navigator.maxTouchPoints || 0) > 0,
      },
      page: {
        url: window.location?.href ? String(window.location.href).slice(0, 500) : null,
        referrer: document.referrer || null,
        title: document.title ? String(document.title).slice(0, 200) : null,
        time_on_page_ms: typeof pageLoadedAt === "number" ? Math.max(0, Date.now() - pageLoadedAt) : null,
      },
      account_hints: readAccountHints(),
      app_version: process.env.NEXT_PUBLIC_APP_VERSION || null,
    };

    return { deviceInfo, clientMeta };
  } catch {
    return {
      deviceInfo: (navigator.userAgent || "").slice(0, 500) || null,
      clientMeta: { user_agent: navigator.userAgent || null },
    };
  }
}
