"use client";

import { useEffect, useState } from "react";

// Normalize CJS/UMD interop in Vite/vinext where default import can be `{ default: Component }`.
const resolveComponent = (mod) => {
  const candidate = mod?.default ?? mod;
  if (typeof candidate === "function") return candidate;
  if (typeof candidate?.default === "function") return candidate.default;
  return null;
};

let lottiePromise = null;
let LottieComponent = null;

const loadLottie = () => {
  if (!lottiePromise) {
    lottiePromise = import("lottie-react").then((mod) => {
      LottieComponent = resolveComponent(mod);
      return LottieComponent;
    });
  }
  return lottiePromise;
};

/**
 * Wrapper around `lottie-react`, loaded only in the browser.
 *
 * lottie-web needs `document` and cannot draw on the server anyway, so the
 * ~330 KB library is imported lazily after mount. A static import put it in
 * the Cloudflare Worker's SSR bundle (parsed on every cold start) and in the
 * first client chunk of every page that shows an animation.
 *
 * Until it loads, an empty box with the same `className` / `style` keeps the
 * layout in place.
 */
export default function Lottie({ className, style, ...props }) {
  // Always start empty (like the server render) so hydration matches even
  // when the library was already loaded by another animation on the page.
  const [Component, setComponent] = useState(null);

  useEffect(() => {
    if (Component) return;
    if (LottieComponent) {
      setComponent(() => LottieComponent);
      return;
    }
    let alive = true;
    loadLottie()
      .then((C) => {
        if (alive && C) setComponent(() => C);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [Component]);

  if (!Component) {
    return <div className={className} style={style} aria-hidden="true" />;
  }
  return <Component className={className} style={style} {...props} />;
}
