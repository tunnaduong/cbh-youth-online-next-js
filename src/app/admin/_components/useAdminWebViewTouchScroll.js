"use client";

import { useEffect } from "react";
import { isInApp } from "@/utils/appMode";

export const LOCK_THRESHOLD = 6;
export const NATIVE_PROBE_THRESHOLD = 12;
export const AXIS_RATIO = 1.15;

export const INTERACTIVE_SELECTOR =
  'input, textarea, select, [contenteditable="true"], .ant-slider';
export const H_SCROLL_SELECTOR =
  '.ant-table-content, .ant-table-body, .overflow-x-auto, [class*="overflow-x-auto"]';
export const V_SCROLL_SELECTOR =
  ".admin-sidebar-scroll, .ant-drawer-body, .ant-modal-body, .ant-table-body";

/**
 * Determine which scroll axis a drag gesture intends once it passes the tap deadzone.
 * Returns "x", "y", "other" (when diagonal or target lacks that axis), or null (still in deadzone).
 */
export function decideScrollAxis(dx, dy, hasH, hasV) {
  if (Math.hypot(dx, dy) < LOCK_THRESHOLD) return null;
  const absX = Math.abs(dx);
  const absY = Math.abs(dy);
  if (hasH && absX > absY * AXIS_RATIO) return "x";
  if (hasV && absY > absX * AXIS_RATIO) return "y";
  return "other";
}

/**
 * Check whether an overflow container still has room to scroll in the finger's drag direction.
 * `delta` is currentTouch - startTouch (negative = finger dragged left/up toward higher offset).
 */
export function canScrollInDirection(scrollPos, scrollSize, clientSize, delta) {
  const maxScroll = Math.max(0, scrollSize - clientSize);
  if (maxScroll <= 1) return false;
  if (delta < 0) return scrollPos < maxScroll - 1;
  if (delta > 0) return scrollPos > 1;
  return false;
}

const isRootBoundary = (el) => {
  if (!el) return true;
  const tag = el.tagName?.toUpperCase();
  return tag === "BODY" || tag === "HTML";
};

/**
 * Find the nearest ancestor horizontally scrollable container (wide tables / horizontal boards).
 */
export function findHorizontalScrollTarget(
  startEl,
  getStyle = (el) => window.getComputedStyle(el)
) {
  let el = startEl;
  while (el && !isRootBoundary(el)) {
    if (el.scrollWidth > el.clientWidth + 1) {
      const matchedSelector = typeof el.matches === "function" && el.matches(H_SCROLL_SELECTOR);
      const overflowX = getStyle(el)?.overflowX;
      if (matchedSelector || overflowX === "auto" || overflowX === "scroll") {
        return el;
      }
    }
    el = el.parentElement;
  }
  return null;
}

/**
 * Find the nearest ancestor vertically scrollable overlay/sidebar container.
 * Deliberately skips document/page containers so normal page scrolling is untouched.
 */
export function findVerticalScrollTarget(
  startEl,
  getStyle = (el) => window.getComputedStyle(el)
) {
  let el = startEl;
  while (el && !isRootBoundary(el)) {
    const matchedSelector = typeof el.matches === "function" && el.matches(V_SCROLL_SELECTOR);
    if (matchedSelector && el.scrollHeight > el.clientHeight + 1) {
      const overflowY = getStyle(el)?.overflowY;
      if (overflowY === "auto" || overflowY === "scroll") {
        return el;
      }
    }
    el = el.parentElement;
  }
  return null;
}

/**
 * Self-detecting touch-scroll fallback for Android WebViews.
 * Lets native WebView scrolling run first; only takes over with direct
 * scrollLeft/scrollTop updates + momentum glide when the Android compositor
 * leaves an inner table or sidebar/drawer scroll position stuck past 12px.
 */
export function useAdminWebViewTouchScroll() {
  useEffect(() => {
    if (typeof window === "undefined" || typeof document === "undefined") return;

    const hasTouch =
      "ontouchstart" in window || (navigator.maxTouchPoints || 0) > 0;
    const shouldAttach =
      hasTouch && (/Android/i.test(navigator.userAgent || "") || isInApp());
    if (!shouldAttach) return;

    let state = null;
    let rafId = 0;

    const cancelMomentum = () => {
      if (rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
    };

    const startMomentum = (el, axis, initialVelocity) => {
      let velocity = initialVelocity;
      let lastTs = performance.now();

      const step = (now) => {
        const dt = Math.min(32, Math.max(1, now - lastTs));
        lastTs = now;
        velocity *= Math.pow(0.92, dt / 16);

        if (Math.abs(velocity) < 0.05) {
          rafId = 0;
          return;
        }

        const prev = axis === "x" ? el.scrollLeft : el.scrollTop;
        if (axis === "x") {
          el.scrollLeft = prev + velocity * dt;
        } else {
          el.scrollTop = prev + velocity * dt;
        }
        const next = axis === "x" ? el.scrollLeft : el.scrollTop;
        if (Math.abs(next - prev) < 0.25) {
          rafId = 0;
          return;
        }
        rafId = window.requestAnimationFrame(step);
      };

      rafId = window.requestAnimationFrame(step);
    };

    const onTouchStart = (e) => {
      cancelMomentum();
      state = null;
      if (!e.touches || e.touches.length !== 1) return;

      const rawTarget = e.target;
      const target =
        rawTarget instanceof Element ? rawTarget : rawTarget?.parentElement;
      if (!target || target.closest(INTERACTIVE_SELECTOR)) return;

      const hEl = findHorizontalScrollTarget(target);
      const vEl = findVerticalScrollTarget(target);
      if (!hEl && !vEl) return;

      const touch = e.touches[0];
      state = {
        hEl,
        vEl,
        startX: touch.clientX,
        startY: touch.clientY,
        lastX: touch.clientX,
        lastY: touch.clientY,
        lastTime: performance.now(),
        initialScrollLeft: hEl ? hEl.scrollLeft : 0,
        initialScrollTop: vEl ? vEl.scrollTop : 0,
        axis: null,
        nativeHandled: false,
        manualMode: false,
        velocity: 0,
      };
    };

    const onTouchMove = (e) => {
      if (!state || state.nativeHandled || state.axis === "other") return;
      if (!e.touches || e.touches.length !== 1) {
        state = null;
        return;
      }

      const touch = e.touches[0];
      const dx = touch.clientX - state.startX;
      const dy = touch.clientY - state.startY;

      if (!state.axis) {
        const decided = decideScrollAxis(dx, dy, !!state.hEl, !!state.vEl);
        if (!decided) return;
        state.axis = decided;
        if (decided === "other") return;
      }

      const isX = state.axis === "x";
      const el = isX ? state.hEl : state.vEl;
      if (!el) {
        state.nativeHandled = true;
        return;
      }

      const moved = isX ? dx : dy;
      const initialPos = isX ? state.initialScrollLeft : state.initialScrollTop;
      const currentPos = isX ? el.scrollLeft : el.scrollTop;
      const scrollSize = isX ? el.scrollWidth : el.scrollHeight;
      const clientSize = isX ? el.clientWidth : el.clientHeight;
      const stepDelta = isX ? touch.clientX - state.lastX : touch.clientY - state.lastY;
      const now = performance.now();

      if (!state.manualMode) {
        // Native scroll moved the container — let the browser handle the gesture untouched.
        if (Math.abs(currentPos - initialPos) > 1) {
          state.nativeHandled = true;
          return;
        }
        if (Math.abs(moved) < NATIVE_PROBE_THRESHOLD) {
          state.lastX = touch.clientX;
          state.lastY = touch.clientY;
          state.lastTime = now;
          return;
        }
        if (!canScrollInDirection(currentPos, scrollSize, clientSize, moved)) {
          state.nativeHandled = true;
          return;
        }
        state.manualMode = true;
        const maxScroll = Math.max(0, scrollSize - clientSize);
        const targetPos = Math.max(0, Math.min(maxScroll, initialPos - moved));
        if (isX) el.scrollLeft = targetPos;
        else el.scrollTop = targetPos;
      } else {
        if (isX) el.scrollLeft = currentPos - stepDelta;
        else el.scrollTop = currentPos - stepDelta;
      }

      if (e.cancelable) e.preventDefault();

      const dt = Math.max(1, now - state.lastTime);
      const instV = -stepDelta / dt;
      state.velocity = state.velocity * 0.4 + instV * 0.6;
      state.lastX = touch.clientX;
      state.lastY = touch.clientY;
      state.lastTime = now;
    };

    const onTouchEnd = () => {
      if (state?.manualMode && Math.abs(state.velocity) > 0.15) {
        const el = state.axis === "x" ? state.hEl : state.vEl;
        if (el) startMomentum(el, state.axis, state.velocity);
      }
      state = null;
    };

    document.addEventListener("touchstart", onTouchStart, { passive: true });
    document.addEventListener("touchmove", onTouchMove, { passive: false });
    document.addEventListener("touchend", onTouchEnd, { passive: true });
    document.addEventListener("touchcancel", onTouchEnd, { passive: true });

    return () => {
      cancelMomentum();
      document.removeEventListener("touchstart", onTouchStart);
      document.removeEventListener("touchmove", onTouchMove);
      document.removeEventListener("touchend", onTouchEnd);
      document.removeEventListener("touchcancel", onTouchEnd);
    };
  }, []);
}
