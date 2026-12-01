"use client";

/**
 * Previously rendered a full-screen 2.5s Lottie splash overlay that hid SSR
 * content behind `opacity-0` and bundled `lottie-react` (~300 KB) into every
 * page, pushing LCP above 5.5s. Kept as a pass-through wrapper so SSR content
 * paints immediately.
 */
export default function LoadingWrapper({ children }) {
  return children;
}
