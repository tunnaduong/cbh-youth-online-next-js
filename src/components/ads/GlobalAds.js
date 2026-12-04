"use client";

import { usePathname } from "next/navigation";
import Script from "next/script";
import { useEffect, useRef, useState } from "react";
import EzoicRouteHandler from "./EzoicRouteHandler";
import { EZOIC_ENABLED } from "@/lib/ezoic";
import { isInApp } from "@/utils/appMode";

const API = process.env.NEXT_PUBLIC_API_URL || "https://api.chuyenbienhoa.com";

let instantMessagePromise = null;
function fetchInstantMessageAds() {
  if (!instantMessagePromise) {
    instantMessagePromise = fetch(`${API}/v1.0/ads?placement=instant-message`)
      .then(async (r) => {
        const managed = r.headers.get("X-Placement-Managed") === "1";
        const data = r.ok ? await r.json() : [];
        const raw = Array.isArray(data) ? data : data?.data || [];
        return {
          managed,
          ads: raw.filter((a) => a && (a.image_url || a.html_code)),
        };
      })
      .catch(() => ({ managed: false, ads: [] }));
  }
  return instantMessagePromise;
}

function trackAd(id, type) {
  try {
    fetch(`${API}/v1.0/ads/${id}/track`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ type }),
      keepalive: true,
    });
  } catch {}
}

/**
 * Injects raw HTML + <script> tags into a container inside <body> so third-party
 * instant-message / social-bar scripts execute as they would in static HTML.
 */
function injectHtmlWithScripts(container, html) {
  const template = document.createElement("template");
  template.innerHTML = html;
  const fragment = template.content;

  const scripts = Array.from(fragment.querySelectorAll("script"));
  scripts.forEach((oldScript) => {
    const newScript = document.createElement("script");
    Array.from(oldScript.attributes).forEach((attr) => {
      newScript.setAttribute(attr.name, attr.value);
    });
    if (oldScript.textContent) {
      newScript.textContent = oldScript.textContent;
    }
    oldScript.parentNode?.replaceChild(newScript, oldScript);
  });

  container.appendChild(fragment);
}

/**
 * Manages third-party advertising scripts (Google AdSense, Instant Message / SocialBar, Ezoic).
 *
 * Ad scripts are strictly suppressed on:
 * - Admin routes (/admin/*)
 * - Gift shop routes (/shop/*)
 * - Mobile app WebViews (isInApp() / ?app=true / CBHYouthApp user agent)
 *
 * This prevents intrusive popups, banners, and compositor flickering inside
 * the admin dashboard and mobile app views.
 */
export default function GlobalAds() {
  const pathname = usePathname();
  const [canLoadAds, setCanLoadAds] = useState(false);
  const [instantState, setInstantState] = useState({ loaded: false, managed: false, ad: null });
  const [dismissed, setDismissed] = useState(false);
  const htmlContainerRef = useRef(null);
  const injectedAdIdRef = useRef(null);
  const trackedAdIdRef = useRef(null);

  useEffect(() => {
    const isAdmin = pathname?.startsWith("/admin");
    const isShop = pathname?.startsWith("/shop");
    const inApp = isInApp();

    if (isAdmin || isShop || inApp) {
      setCanLoadAds(false);
      if (htmlContainerRef.current) {
        htmlContainerRef.current.innerHTML = "";
        injectedAdIdRef.current = null;
      }
      // Clean up any dynamic ad containers or overlays injected by ad networks
      try {
        const adElements = document.querySelectorAll(
          "[id*='bicea'], .bicea, ins.adsbygoogle, iframe[src*='highrevenueformat'], iframe[src*='profitableratecpmnetwork']"
        );
        adElements.forEach((el) => {
          if (!el.closest("nav") && !el.closest("header")) {
            el.remove();
          }
        });
      } catch (e) {
        // Safe ignore
      }
      return;
    }

    setCanLoadAds(true);
  }, [pathname]);

  useEffect(() => {
    if (!canLoadAds || EZOIC_ENABLED) return;
    let alive = true;
    fetchInstantMessageAds().then(({ managed, ads }) => {
      if (!alive) return;
      setInstantState({ loaded: true, managed, ad: ads[0] || null });
    });
    return () => {
      alive = false;
    };
  }, [canLoadAds]);

  useEffect(() => {
    if (!canLoadAds || EZOIC_ENABLED || !instantState.loaded) return;
    const ad = instantState.ad;
    if (!ad) return;

    if (ad.id && trackedAdIdRef.current !== ad.id) {
      trackedAdIdRef.current = ad.id;
      trackAd(ad.id, "impression");
    }

    if (ad.html_code && htmlContainerRef.current && injectedAdIdRef.current !== ad.id) {
      injectedAdIdRef.current = ad.id;
      htmlContainerRef.current.innerHTML = "";
      injectHtmlWithScripts(htmlContainerRef.current, ad.html_code);
    }
  }, [canLoadAds, instantState]);

  if (!canLoadAds) return null;

  const managedAd = instantState.ad;
  const shouldUseFallbackSocialBar =
    instantState.loaded && !instantState.managed && !managedAd;

  return (
    <>
      {EZOIC_ENABLED ? (
        <EzoicRouteHandler />
      ) : (
        <>
          {/* Google Adsense */}
          <Script
            async
            src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-3425905751761094"
            crossOrigin="anonymous"
            strategy="lazyOnload"
          />
          <Script
            id="adsense"
            async
            src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-9033651898132595"
            crossOrigin="anonymous"
            strategy="lazyOnload"
          />

          {/* Instant Message / SocialBar Ad (managed in /admin/ads, fallback to Adsterra) */}
          <div ref={htmlContainerRef} data-ad-placement="instant-message" />

          {managedAd && !managedAd.html_code && managedAd.image_url && !dismissed ? (
            <div className="fixed bottom-4 right-4 z-50 max-w-[300px] rounded-2xl border border-[#EBEFEA] bg-white p-2 shadow-lg dark:border-neutral-600 dark:bg-neutral-800">
              <button
                type="button"
                onClick={() => setDismissed(true)}
                aria-label="Đóng quảng cáo"
                className="absolute -top-2 -right-2 flex h-6 w-6 items-center justify-center rounded-full bg-black/70 text-xs text-white hover:bg-black"
              >
                ✕
              </button>
              {managedAd.link_url ? (
                <a
                  href={managedAd.link_url}
                  onClick={() => managedAd.id && trackAd(managedAd.id, "click")}
                  {...(/^https?:/.test(managedAd.link_url)
                    ? { target: "_blank", rel: "sponsored noopener noreferrer" }
                    : {})}
                  className="block overflow-hidden rounded-xl"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={managedAd.image_url}
                    alt={managedAd.alt_text || managedAd.name}
                    className="block h-auto w-full rounded-xl"
                  />
                </a>
              ) : (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={managedAd.image_url}
                  alt={managedAd.alt_text || managedAd.name}
                  className="block h-auto w-full rounded-xl"
                />
              )}
            </div>
          ) : null}

          {shouldUseFallbackSocialBar ? (
            <Script
              src="https://bicea.org/14/7340e87d9ddbe42b3695cd5cd119ca77"
              strategy="lazyOnload"
              data-cfasync="false"
            />
          ) : null}
        </>
      )}
    </>
  );
}
