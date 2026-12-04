"use client";

import LottieModule from "lottie-react";

// Normalize CJS/UMD interop in Vite/vinext where default import can be `{ default: Component }`.
const LottieComponent =
  typeof LottieModule === "function"
    ? LottieModule
    : LottieModule?.default ?? LottieModule;

/**
 * Wrapper around `lottie-react` that safely resolves the component across
 * Next.js (Webpack) and Vite/vinext (Rollup/Rolldown) module interop.
 */
export default function Lottie(props) {
  if (typeof LottieComponent !== "function") return null;
  return <LottieComponent {...props} />;
}
