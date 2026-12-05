"use client";

import { useEffect, useId, useState } from "react";
import Link from "next/link";
import { ArrowRight, Sparkles, X } from "lucide-react";
import { HomeCard } from "./HomeCard";
import { getWrappedYear, isWrappedSeason } from "@/utils/wrappedSeason";

export default function WrappedBanner() {
  const seasonActive = isWrappedSeason();
  const year = getWrappedYear();
  const dismissKey = `cbh_wrapped_${year}_banner_dismissed`;
  const [dismissed, setDismissed] = useState(false);
  const reactId = useId();
  const filterId = `wrapped-home-grain-${reactId.replace(/:/g, "")}`;

  useEffect(() => {
    try {
      if (localStorage.getItem(dismissKey) === "1") {
        setDismissed(true);
      }
    } catch {}
  }, [dismissKey]);

  const dismiss = () => {
    setDismissed(true);
    try {
      localStorage.setItem(dismissKey, "1");
      document.documentElement.classList.add("wrapped-banner-dismissed");
    } catch {}
  };

  if (!seasonActive || dismissed) return null;

  return (
    <HomeCard className="wrapped-home-banner hidden md:block p-2 sm:p-2.5">
      <div className="relative overflow-hidden rounded-xl border border-white/10 bg-[#0b0b0d] text-white">
        {/* Iridescent chromatic thermal radial glow */}
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              "radial-gradient(circle at 12% 20%, rgba(72, 108, 255, 0.85) 0%, rgba(16, 185, 129, 0.48) 28%, rgba(250, 204, 21, 0.24) 48%, rgba(11, 11, 13, 0.96) 78%, #0b0b0d 100%)",
          }}
        />
        <div
          className="pointer-events-none absolute -right-10 -bottom-14 h-44 w-44 rounded-full opacity-45 blur-2xl"
          style={{
            background:
              "radial-gradient(circle, rgba(244, 114, 182, 0.65) 0%, rgba(99, 102, 241, 0.35) 50%, transparent 75%)",
          }}
        />

        {/* Film grain overlay */}
        <svg
          className="pointer-events-none absolute inset-0 h-full w-full opacity-[0.26] mix-blend-overlay"
          aria-hidden="true"
        >
          <filter id={filterId}>
            <feTurbulence
              type="fractalNoise"
              baseFrequency="0.82"
              numOctaves="3"
              stitchTiles="stitch"
            />
            <feColorMatrix type="saturate" values="0" />
          </filter>
          <rect width="100%" height="100%" filter={`url(#${filterId})`} />
        </svg>

        <Link
          href="/wrapped"
          className="relative z-10 flex items-center justify-between gap-4 py-3 pl-3.5 pr-12 sm:py-3.5 sm:pl-4 sm:pr-14"
        >
          <div className="flex min-w-0 items-center gap-3.5">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-white/25 bg-white/10 shadow-md backdrop-blur-md sm:h-12 sm:w-12">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/images/logo.png"
                alt="CYO"
                className="h-7 w-7 object-contain brightness-0 invert sm:h-8 sm:w-8"
              />
            </div>

            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1 rounded-full border border-white/20 bg-white/10 px-2 py-0.5 text-[10px] font-bold uppercase tracking-[0.14em] text-emerald-200 backdrop-blur-sm">
                  <Sparkles className="h-3 w-3 shrink-0" />
                  <span>CBH WRAPPED {year}</span>
                </span>
                <span className="truncate text-sm font-bold tracking-tight text-white sm:text-[15px]">
                  Nhìn lại năm {year} cùng Chuyên Biên Hòa
                </span>
              </div>
              <p className="mt-0.5 truncate text-xs text-white/75 sm:text-[13px]">
                Số tin nhắn, tương tác, bài viết nhiều view nhất của bạn ·{" "}
                <span className="font-medium text-emerald-200">
                  cbh.onl/wrapped
                </span>
              </p>
            </div>
          </div>

          <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-white px-4 py-2 text-xs font-bold text-neutral-950 shadow-sm transition hover:bg-white/90 sm:text-[13px]">
            <span>Xem ngay</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </span>
        </Link>

        <button
          type="button"
          onClick={dismiss}
          aria-label="Đóng"
          className="absolute right-2.5 top-1/2 z-20 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full text-white/60 transition-colors hover:bg-white/15 hover:text-white"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </HomeCard>
  );
}
