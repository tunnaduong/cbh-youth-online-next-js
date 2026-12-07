"use client";

import { useEffect, useRef, useState } from "react";
import { isInApp } from "@/utils/appMode";

const API = process.env.NEXT_PUBLIC_API_URL || "https://api.chuyenbienhoa.com";

// Adsterra Native Banner: shown only while the placement has no rows at all in
// /admin/ads (e.g. before the API seed migration ran). Once the placement is
// managed, an admin turning every creative off hides the box.
export const DEFAULT_NATIVE_BANNER_HTML = `<div id="container-d75e1be3578406d08612b5cc3623fa29"></div>
<script async="async" data-cfasync="false" src="https://pl32171519.profitableratecpmnetwork.com/d75e1be3578406d08612b5cc3623fa29/invoke.js"></script>`;

const cache = {};
function loadPlacement(placement) {
  if (!cache[placement]) {
    cache[placement] = fetch(`${API}/v1.0/ads?placement=${encodeURIComponent(placement)}`)
      .then(async (r) => {
        const managed = r.headers.get("X-Placement-Managed") === "1";
        const data = r.ok ? await r.json() : [];
        const raw = Array.isArray(data) ? data : data?.data || [];
        return { managed, ads: raw.filter((a) => a && (a.image_url || a.html_code)) };
      })
      .catch(() => ({ managed: false, ads: [] }));
  }
  return cache[placement];
}

function track(id, type) {
  try {
    fetch(`${API}/v1.0/ads/${id}/track`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ type }),
      keepalive: true,
    });
  } catch {}
}

const frameDoc = (html) => `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <style>
    * { box-sizing: border-box; }
    body { margin: 0; padding: 0; background: transparent; overflow: hidden;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; }
  </style>
</head>
<body>
${html}
<script>
  function checkHeight() {
    var h = document.body.scrollHeight;
    if (h > 50 && window.frameElement) window.frameElement.style.height = h + 'px';
  }
  window.addEventListener('load', checkHeight);
  setInterval(checkHeight, 1000);
</script>
</body>
</html>`;

// Ad-network HTML/script in an isolated iframe that grows to its content.
function HtmlAdFrame({ html, minHeight }) {
  const containerRef = useRef(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    container.innerHTML = "";

    const iframe = document.createElement("iframe");
    iframe.style.width = "100%";
    iframe.style.height = `${minHeight}px`;
    iframe.style.border = "none";
    iframe.style.overflow = "hidden";
    iframe.scrolling = "no";
    container.appendChild(iframe);

    const doc = frameDoc(html);
    try {
      const d = iframe.contentDocument || iframe.contentWindow?.document;
      d.open();
      d.write(doc);
      d.close();
    } catch {
      iframe.srcdoc = doc;
    }
  }, [html, minHeight]);

  return <div ref={containerRef} className="w-full flex justify-center" style={{ minHeight }} />;
}

/**
 * A native-ad box whose creatives are managed in /admin/ads under `placement`.
 * `header` is the box's title row (kept identical to the old hard-coded box).
 * Every live creative is stacked in priority order: HTML/script creatives in
 * an auto-height iframe, image creatives as a link.
 */
export default function ManagedNativeSlot({
  placement,
  header,
  className = "",
  minHeight = 160,
  fallbackHtml = DEFAULT_NATIVE_BANNER_HTML,
}) {
  const [state, setState] = useState(null);
  const trackedRef = useRef(new Set());

  useEffect(() => {
    if (isInApp()) return undefined;
    let alive = true;
    loadPlacement(placement).then((res) => {
      if (alive) setState(res);
    });
    return () => {
      alive = false;
    };
  }, [placement]);

  useEffect(() => {
    state?.ads?.forEach((ad) => {
      if (ad.id && !trackedRef.current.has(ad.id)) {
        trackedRef.current.add(ad.id);
        track(ad.id, "impression");
      }
    });
  }, [state]);

  if (!state) return null;

  const creatives = state.managed
    ? state.ads
    : fallbackHtml
      ? [{ id: null, html_code: fallbackHtml }]
      : [];
  if (creatives.length === 0) return null;

  return (
    <div className={className}>
      {header}
      <div className="flex flex-col gap-3">
        {creatives.map((ad, idx) => {
          if (!ad.image_url && ad.html_code) {
            return <HtmlAdFrame key={ad.id ?? `fallback-${idx}`} html={ad.html_code} minHeight={minHeight} />;
          }
          const external = ad.link_url && /^https?:/.test(ad.link_url);
          const img = (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={ad.image_url}
              alt={ad.alt_text || ad.name || "Quảng cáo"}
              loading="lazy"
              className="block h-auto w-full rounded-xl"
            />
          );
          return ad.link_url ? (
            <a
              key={ad.id ?? idx}
              href={ad.link_url}
              onClick={() => ad.id && track(ad.id, "click")}
              {...(external ? { target: "_blank", rel: "sponsored noopener noreferrer" } : {})}
              className="block"
            >
              {img}
            </a>
          ) : (
            <div key={ad.id ?? idx}>{img}</div>
          );
        })}
      </div>
    </div>
  );
}
