"use client";

import { useEffect } from "react";

export const LOCK_THRESHOLD = 5;
export const AXIS_RATIO = 1.1;
export const MAX_VELOCITY = 3.5;
export const STALE_MOVE_MS = 90;
export const CLICK_SUPPRESS_MS = 350;
export const ANDROID_CLASS = "admin-webview-touch-scroll";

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
 * Compute anchored scroll position clamped to [0, maxScroll].
 * Keeps anchor-relative float math across 90/120Hz fractional touch steps and
 * re-anchors immediately when hitting 0 or maxScroll so reversing direction
 * never hits a dead zone or gets locked at an edge.
 */
export function computeAnchoredScroll(anchorPos, anchorTouch, currentTouch, maxScroll) {
  const safeMax = Math.max(0, maxScroll);
  const raw = anchorPos - (currentTouch - anchorTouch);
  if (raw <= 0) {
    return { pos: 0, anchorPos: 0, anchorTouch: currentTouch };
  }
  if (raw >= safeMax) {
    return { pos: safeMax, anchorPos: safeMax, anchorTouch: currentTouch };
  }
  return { pos: raw, anchorPos, anchorTouch };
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
      const matchedTable =
        typeof el.matches === "function" && el.matches(".ant-table-content, .ant-table-body");
      const overflowX = getStyle(el)?.overflowX;
      if (matchedTable || overflowX === "auto" || overflowX === "scroll") {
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
 * Anchor-based touch-scroll controller for Android WebViews in /admin.
 * Claims horizontal table pans and vertical sidebar/drawer pans below Android's
 * 8px touch slop with float anchor math and edge re-anchoring so swiping to
 * maxScroll (or 0) never locks out reversing direction. iOS/desktop stay native.
 */
export function useAdminWebViewTouchScroll() {
  useEffect(() => {
    if (typeof window === "undefined" || typeof document === "undefined") return;

    const hasTouch =
      "ontouchstart" in window || (navigator.maxTouchPoints || 0) > 0;
    const isAndroid = /Android/i.test(navigator.userAgent || "");
    if (!hasTouch || !isAndroid) return;

    document.documentElement.classList.add(ANDROID_CLASS);

    let state = null;
    let rafId = 0;
    let suppressClickUntil = 0;

    const cancelMomentum = () => {
      if (rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
    };

    const startMomentum = (el, axis, initialVelocity) => {
      let velocity = Math.max(-MAX_VELOCITY, Math.min(MAX_VELOCITY, initialVelocity));
      let virtualPos = axis === "x" ? el.scrollLeft : el.scrollTop;
      let lastTs = performance.now();

      const step = (now) => {
        const dt = Math.min(32, Math.max(1, now - lastTs));
        lastTs = now;
        velocity *= Math.pow(0.92, dt / 16);

        if (Math.abs(velocity) < 0.05) {
          rafId = 0;
          return;
        }

        const maxScroll = Math.max(
          0,
          axis === "x" ? el.scrollWidth - el.clientWidth : el.scrollHeight - el.clientHeight
        );
        virtualPos += velocity * dt;

        if (virtualPos <= 0) {
          if (axis === "x") el.scrollLeft = 0;
          else el.scrollTop = 0;
          rafId = 0;
          return;
        }
        if (virtualPos >= maxScroll) {
          if (axis === "x") el.scrollLeft = maxScroll;
          else el.scrollTop = maxScroll;
          rafId = 0;
          return;
        }

        if (axis === "x") el.scrollLeft = virtualPos;
        else el.scrollTop = virtualPos;
        rafId = window.requestAnimationFrame(step);
      };

      rafId = window.requestAnimationFrame(step);
    };

    const onClickCapture = (e) => {
      if (performance.now() < suppressClickUntil) {
        e.preventDefault();
        e.stopPropagation();
        suppressClickUntil = 0;
      }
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
      const now = performance.now();
      state = {
        hEl,
        vEl,
        startX: touch.clientX,
        startY: touch.clientY,
        anchorPos: 0,
        anchorTouch: 0,
        lastTouch: 0,
        lastTime: now,
        lastMoveTime: now,
        axis: null,
        active: false,
        totalMoved: 0,
        velocity: 0,
      };
    };

    const onTouchMove = (e) => {
      if (!state || state.axis === "other") return;
      if (!e.touches || e.touches.length !== 1) {
        state = null;
        return;
      }

      const touch = e.touches[0];
      const dx = touch.clientX - state.startX;
      const dy = touch.clientY - state.startY;
      const now = performance.now();

      if (!state.axis) {
        const decided = decideScrollAxis(dx, dy, !!state.hEl, !!state.vEl);
        if (!decided) return;
        state.axis = decided;
        if (decided === "other") return;

        const isX = decided === "x";
        const el = isX ? state.hEl : state.vEl;
        if (!el) {
          state.axis = "other";
          return;
        }
        const currentTouch = isX ? touch.clientX : touch.clientY;
        state.anchorPos = isX ? el.scrollLeft : el.scrollTop;
        state.anchorTouch = currentTouch;
        state.lastTouch = currentTouch;
        state.lastTime = now;
        state.lastMoveTime = now;
        state.active = true;
      }

      if (!state.active) return;

      const isX = state.axis === "x";
      const el = isX ? state.hEl : state.vEl;
      if (!el) return;

      const currentTouch = isX ? touch.clientX : touch.clientY;
      const maxScroll = Math.max(
        0,
        isX ? el.scrollWidth - el.clientWidth : el.scrollHeight - el.clientHeight
      );
      const prevPos = isX ? el.scrollLeft : el.scrollTop;
      const next = computeAnchoredScroll(
        state.anchorPos,
        state.anchorTouch,
        currentTouch,
        maxScroll
      );

      state.anchorPos = next.anchorPos;
      state.anchorTouch = next.anchorTouch;

      if (isX) el.scrollLeft = next.pos;
      else el.scrollTop = next.pos;

      state.totalMoved += Math.abs(next.pos - prevPos);

      if (e.cancelable) e.preventDefault();

      const dt = now - state.lastTime;
      const step = currentTouch - state.lastTouch;
      if (dt >= 4) {
        const instV = Math.max(-MAX_VELOCITY, Math.min(MAX_VELOCITY, -step / dt));
        state.velocity = state.velocity * 0.35 + instV * 0.65;
        state.lastTouch = currentTouch;
        state.lastTime = now;
      }
      state.lastMoveTime = now;
    };

    const onTouchEnd = () => {
      if (state?.active) {
        if (state.totalMoved > 6) {
          suppressClickUntil = performance.now() + CLICK_SUPPRESS_MS;
        }
        if (
          performance.now() - state.lastMoveTime <= STALE_MOVE_MS &&
          Math.abs(state.velocity) > 0.15
        ) {
          const el = state.axis === "x" ? state.hEl : state.vEl;
          if (el) startMomentum(el, state.axis, state.velocity);
        }
      }
      state = null;
    };

    const onTouchCancel = () => {
      state = null;
    };

    document.addEventListener("click", onClickCapture, true);
    document.addEventListener("touchstart", onTouchStart, { passive: true });
    document.addEventListener("touchmove", onTouchMove, { passive: false });
    document.addEventListener("touchend", onTouchEnd, { passive: true });
    document.addEventListener("touchcancel", onTouchCancel, { passive: true });

    return () => {
      cancelMomentum();
      document.documentElement.classList.remove(ANDROID_CLASS);
      document.removeEventListener("click", onClickCapture, true);
      document.removeEventListener("touchstart", onTouchStart);
      document.removeEventListener("touchmove", onTouchMove);
      document.removeEventListener("touchend", onTouchEnd);
      document.removeEventListener("touchcancel", onTouchCancel);
    };
  }, []);
}
