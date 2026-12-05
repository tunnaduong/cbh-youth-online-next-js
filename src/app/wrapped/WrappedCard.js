"use client";

import { useEffect, useId, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, Flame, MessageCircle, ThumbsUp, Eye, Sparkles } from "lucide-react";
import { formatExactNumber, formatWrappedNumber } from "./wrappedUtils";

function useCountUp(target, activeKey, duration = 700, enabled = true) {
  const numericTarget = Number(target || 0);
  const [display, setDisplay] = useState(enabled ? 0 : numericTarget);

  useEffect(() => {
    if (!enabled) {
      setDisplay(numericTarget);
      return;
    }

    if (typeof window !== "undefined") {
      const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
      if (reduced) {
        setDisplay(numericTarget);
        return;
      }
    }

    if (numericTarget <= 0) {
      setDisplay(0);
      return;
    }

    let rafId = null;
    const start = performance.now();

    const tick = (now) => {
      const progress = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      setDisplay(Math.round(numericTarget * eased));
      if (progress < 1) {
        rafId = requestAnimationFrame(tick);
      } else {
        setDisplay(numericTarget);
      }
    };

    setDisplay(0);
    rafId = requestAnimationFrame(tick);

    return () => {
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [numericTarget, activeKey, duration, enabled]);

  return display;
}

function AnimatedStatNumber({
  value,
  activeKey,
  animate = true,
  compact = true,
  suffix = "",
  className = "",
}) {
  const animatedVal = useCountUp(value, activeKey, 750, animate);
  const formatted = formatWrappedNumber(animatedVal, { compact, suffix });
  const exact = formatExactNumber(value);

  return (
    <span
      title={`${exact}${suffix ? ` ${suffix}` : ""}`}
      style={{ fontFamily: "var(--font-unbounded), sans-serif" }}
      className={className}
    >
      {formatted}
    </span>
  );
}

function CardBackdrop({ theme, filterId }) {
  return (
    <>
      {theme === "intro" && (
        <div
          className="absolute inset-0"
          style={{
            background:
              "radial-gradient(circle at 18% 12%, rgba(72, 108, 255, 0.72) 0%, rgba(16, 185, 129, 0.35) 28%, rgba(250, 204, 21, 0.22) 44%, rgba(10, 10, 14, 0.96) 72%, #09090b 100%)",
          }}
        />
      )}

      {theme === "messages" && (
        /* IMG_1714 theme: grainy periwinkle / indigo top bleeding into obsidian */
        <div
          className="absolute inset-0"
          style={{
            background:
              "radial-gradient(125% 95% at 15% 0%, #c8cbf5 0%, #6d78e6 28%, #2e347a 55%, #121426 82%, #0b0c14 100%)",
          }}
        />
      )}

      {theme === "interactions" && (
        /* IMG_1715 theme: grainy charcoal-violet melting into warm peach/coral horizon */
        <div
          className="absolute inset-0"
          style={{
            background:
              "radial-gradient(110% 85% at 50% 105%, #f6a183 0%, #c86d6b 26%, #4c3b63 58%, #231e30 84%, #15131f 100%)",
          }}
        />
      )}

      {theme === "top-post" && (
        <div
          className="absolute inset-0"
          style={{
            background:
              "radial-gradient(120% 90% at 85% 10%, rgba(16, 185, 129, 0.58) 0%, rgba(14, 116, 144, 0.42) 34%, rgba(30, 27, 75, 0.65) 68%, #0a0b12 100%)",
          }}
        />
      )}

      {theme === "rhythm" && (
        <div
          className="absolute inset-0"
          style={{
            background:
              "radial-gradient(115% 95% at 12% 88%, rgba(217, 70, 239, 0.42) 0%, rgba(79, 70, 229, 0.48) 38%, rgba(15, 23, 42, 0.92) 76%, #090a10 100%)",
          }}
        />
      )}

      {theme === "summary" && (
        /* IMG_1716 theme: deep matte black with iridescent thermal chromatic wave swirl top-left */
        <div className="absolute inset-0 bg-[#0b0b0d]">
          <div
            className="absolute -left-[18%] -top-[22%] h-[78%] w-[95%] rounded-full opacity-95 blur-[18px]"
            style={{
              background:
                "repeating-radial-gradient(circle at 38% 36%, rgba(56, 87, 255, 0.92) 0px, rgba(37, 99, 235, 0.78) 22px, rgba(163, 230, 53, 0.85) 44px, rgba(251, 191, 36, 0.88) 60px, rgba(59, 130, 246, 0.8) 80px, rgba(11, 11, 13, 0) 118px)",
            }}
          />
          <div
            className="absolute inset-0"
            style={{
              background:
                "radial-gradient(circle at 58% 68%, rgba(11, 11, 13, 0.25) 0%, rgba(11, 11, 13, 0.92) 64%, #0b0b0d 100%)",
            }}
          />
        </div>
      )}

      {/* Analog film grain SVG overlay */}
      <svg
        className="pointer-events-none absolute inset-0 h-full w-full opacity-[0.28] mix-blend-overlay"
        aria-hidden="true"
      >
        <filter id={filterId}>
          <feTurbulence
            type="fractalNoise"
            baseFrequency="0.8"
            numOctaves="3"
            stitchTiles="stitch"
          />
          <feColorMatrix type="saturate" values="0" />
        </filter>
        <rect width="100%" height="100%" filter={`url(#${filterId})`} />
      </svg>

      {/* Subtle inner vignette */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          boxShadow: "inset 0 0 80px rgba(0, 0, 0, 0.35)",
        }}
      />
    </>
  );
}

function AvatarCircle({ avatarUrl, initials, isCommunity, sizeClass }) {
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    setImgError(false);
  }, [avatarUrl]);

  if (isCommunity) {
    return (
      <div
        className={`${sizeClass} relative flex items-center justify-center overflow-hidden rounded-full border border-white/25 bg-gradient-to-br from-emerald-500/40 via-sky-500/30 to-indigo-600/40 shadow-[0_18px_50px_rgba(0,0,0,0.65)] backdrop-blur-md`}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/images/logo.png"
          alt="CBH Youth Online"
          className="h-[62%] w-[62%] object-contain brightness-0 invert drop-shadow-[0_4px_16px_rgba(255,255,255,0.3)]"
        />
      </div>
    );
  }

  if (avatarUrl && !imgError) {
    return (
      <div
        className={`${sizeClass} relative overflow-hidden rounded-full border-2 border-white/25 bg-neutral-900 shadow-[0_18px_50px_rgba(0,0,0,0.65)]`}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={avatarUrl}
          alt={initials || "Avatar"}
          onError={() => setImgError(true)}
          className="h-full w-full object-cover"
        />
      </div>
    );
  }

  return (
    <div
      className={`${sizeClass} relative flex items-center justify-center overflow-hidden rounded-full border-2 border-white/25 bg-gradient-to-br from-emerald-500/70 via-teal-600/70 to-indigo-700/80 shadow-[0_18px_50px_rgba(0,0,0,0.65)]`}
    >
      <span
        style={{ fontFamily: "var(--font-unbounded), sans-serif" }}
        className="text-3xl font-black tracking-tight text-white sm:text-4xl"
      >
        {initials || "CBH"}
      </span>
    </div>
  );
}

export default function WrappedCard({
  slide,
  activeKey = "0",
  animate = true,
  compact = false,
}) {
  const reactId = useId();
  const filterId = `cbh-grain-${reactId.replace(/:/g, "")}`;

  if (!slide) return null;

  return (
    <div className="relative aspect-square w-full select-none overflow-hidden rounded-[24px] bg-[#0b0b0d] text-white shadow-[0_24px_80px_rgba(0,0,0,0.65)] ring-1 ring-white/10">
      <CardBackdrop theme={slide.theme} filterId={filterId} />

      {/* Foreground flex column prevents content from ever overlapping corner branding */}
      <div className="relative z-20 flex h-full w-full flex-col">
        {/* Main Content Area */}
        <div
          className={`pointer-events-none flex min-h-0 flex-1 flex-col items-center justify-center ${
            compact ? "p-3 pb-1" : "px-5 pt-5 pb-2 sm:px-8 sm:pt-8 sm:pb-3"
          }`}
        >
          {/* Slide 1: Intro */}
          {slide.theme === "intro" && (
            <div className="flex w-full flex-col items-center justify-center text-center">
              <span
                className={`rounded-full border border-white/20 bg-white/10 font-semibold uppercase tracking-[0.22em] text-white/90 backdrop-blur-md ${
                  compact ? "px-2 py-0.5 text-[8px]" : "px-3 py-1 text-[10px] sm:text-xs"
                }`}
              >
                {slide.eyebrow}
              </span>

              <div className={compact ? "my-2.5" : "my-3.5 sm:my-5"}>
                <AvatarCircle
                  avatarUrl={slide.avatarUrl}
                  initials={slide.initials}
                  isCommunity={slide.isCommunity}
                  sizeClass={compact ? "h-14 w-14" : "h-20 w-20 sm:h-28 sm:w-28"}
                />
              </div>

              <div
                style={{ fontFamily: "var(--font-unbounded), sans-serif" }}
                className={`font-black leading-none tracking-tight text-white drop-shadow-[0_6px_28px_rgba(0,0,0,0.45)] ${
                  compact ? "text-2xl" : "text-4xl sm:text-6xl"
                }`}
              >
                {slide.yearText}
              </div>

              <h2
                className={`max-w-[92%] truncate font-bold tracking-tight text-white ${
                  compact ? "mt-1.5 text-xs" : "mt-2 text-lg sm:mt-3 sm:text-2xl"
                }`}
              >
                {slide.headline}
              </h2>
              <p
                className={`mt-1 max-w-[92%] truncate text-white/80 ${
                  compact ? "text-[9px]" : "text-xs sm:text-base"
                }`}
              >
                {slide.subheadline}
              </p>

              {slide.badgeText && !compact && (
                <div className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-[11px] font-medium text-emerald-200 ring-1 ring-white/15 backdrop-blur-sm sm:mt-4 sm:px-3.5 sm:py-1.5 sm:text-xs">
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>{slide.badgeText}</span>
                </div>
              )}
            </div>
          )}

          {/* Slide 2 & Slide 3: 3 stacked giant stats (IMG_1714 & IMG_1715 style) */}
          {(slide.theme === "messages" || slide.theme === "interactions") && (
            <div className="flex w-full flex-col items-center justify-center text-center">
              {!compact && (
                <span className="mb-2 text-[10px] font-semibold uppercase tracking-[0.22em] text-white/70 sm:mb-4 sm:text-[11px]">
                  {slide.eyebrow}
                </span>
              )}

              <div
                className={`flex w-full flex-col items-center ${
                  compact ? "gap-2" : "gap-3.5 sm:gap-6"
                }`}
              >
                {(slide.stats || []).map((item, idx) => (
                  <div key={idx} className="flex flex-col items-center">
                    <AnimatedStatNumber
                      value={item.value}
                      activeKey={`${activeKey}-${idx}`}
                      animate={animate && !compact}
                      className={`font-black leading-[1.02] tracking-tight text-white drop-shadow-[0_6px_24px_rgba(0,0,0,0.35)] ${
                        compact ? "text-xl" : "text-[34px] sm:text-[54px]"
                      }`}
                    />
                    <span
                      className={`mt-0.5 font-medium text-white/90 ${
                        compact ? "text-[9px]" : "text-xs sm:mt-1 sm:text-base"
                      }`}
                    >
                      {item.label}
                    </span>
                  </div>
                ))}
              </div>

              {slide.footnote && !compact && (
                <p className="mt-3 max-w-[92%] truncate rounded-full bg-black/25 px-3 py-1 text-[11px] text-white/85 ring-1 ring-white/10 backdrop-blur-sm sm:mt-5 sm:px-3.5 sm:py-1.5 sm:text-xs">
                  {slide.footnote}
                </p>
              )}
            </div>
          )}

          {/* Slide 4: Top Viewed Post */}
          {slide.theme === "top-post" && (
            <div className="flex w-full flex-col items-center justify-center text-center">
              <span
                className={`font-semibold uppercase tracking-[0.22em] text-emerald-200/90 ${
                  compact ? "mb-1.5 text-[7px]" : "mb-2 text-[10px] sm:mb-3 sm:text-xs"
                }`}
              >
                {slide.eyebrow}
              </span>

              {slide.post ? (
                <>
                  <AnimatedStatNumber
                    value={slide.post.views_count}
                    activeKey={`${activeKey}-top-post`}
                    animate={animate && !compact}
                    className={`font-black leading-[1.02] tracking-tight text-white drop-shadow-[0_6px_24px_rgba(0,0,0,0.4)] ${
                      compact ? "text-2xl" : "text-[40px] sm:text-[60px]"
                    }`}
                  />
                  <span
                    className={`font-medium text-white/90 ${
                      compact ? "mt-0.5 text-[9px]" : "mt-1 text-xs sm:text-base"
                    }`}
                  >
                    Lượt xem bài viết nổi bật nhất
                  </span>

                  <div
                    className={`w-full max-w-[95%] rounded-2xl border border-white/15 bg-black/35 text-left backdrop-blur-md ${
                      compact ? "mt-2 p-2" : "mt-3 p-3 sm:mt-5 sm:p-4"
                    }`}
                  >
                    <p
                      className={`line-clamp-2 font-semibold leading-snug text-white ${
                        compact ? "text-[10px]" : "text-xs sm:text-base"
                      }`}
                    >
                      “{slide.post.title}”
                    </p>

                    {!compact && (
                      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-white/75 sm:mt-3 sm:text-xs">
                        <div className="flex items-center gap-2.5 sm:gap-3">
                          {slide.post.author?.profile_name && (
                            <span className="max-w-[110px] truncate font-medium text-white/90">
                              {slide.post.author.profile_name}
                            </span>
                          )}
                          <span className="inline-flex items-center gap-1">
                            <ThumbsUp className="h-3.5 w-3.5 text-emerald-300" />
                            {formatExactNumber(slide.post.upvotes_count)}
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <MessageCircle className="h-3.5 w-3.5 text-sky-300" />
                            {formatExactNumber(slide.post.comments_count)}
                          </span>
                        </div>

                        <Link
                          href={slide.post.url}
                          onClick={(e) => e.stopPropagation()}
                          className="pointer-events-auto inline-flex items-center gap-1 rounded-full bg-white/15 px-2.5 py-1 font-semibold text-white transition hover:bg-white/25"
                        >
                          <span>Đọc bài</span>
                          <ArrowUpRight className="h-3.5 w-3.5" />
                        </Link>
                      </div>
                    )}
                  </div>

                  {slide.engagedPost &&
                    slide.engagedPost.id !== slide.post.id &&
                    !compact && (
                      <Link
                        href={slide.engagedPost.url}
                        onClick={(e) => e.stopPropagation()}
                        className="pointer-events-auto mt-2.5 inline-flex max-w-[95%] items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-3 py-1 text-[11px] text-white/90 transition hover:bg-white/20 sm:mt-3 sm:px-3.5 sm:py-1.5 sm:text-xs"
                      >
                        <Flame className="h-3.5 w-3.5 shrink-0 text-amber-300" />
                        <span className="truncate">
                          Sôi nổi nhất ({formatExactNumber(slide.engagedPost.comments_count)} bình
                          luận): {slide.engagedPost.title}
                        </span>
                      </Link>
                    )}
                </>
              ) : (
                <div
                  className={`flex w-full flex-col items-center ${
                    compact ? "gap-1.5" : "gap-3 sm:gap-5"
                  }`}
                >
                  {(slide.fallbackStats || []).map((item, idx) => (
                    <div key={idx} className="flex flex-col items-center">
                      <AnimatedStatNumber
                        value={item.value}
                        activeKey={`${activeKey}-fb-${idx}`}
                        animate={animate && !compact}
                        className={`font-black leading-[1.02] tracking-tight text-white ${
                          compact ? "text-xl" : "text-[34px] sm:text-[50px]"
                        }`}
                      />
                      <span
                        className={`mt-0.5 font-medium text-white/85 ${
                          compact ? "text-[9px]" : "text-xs sm:mt-1 sm:text-base"
                        }`}
                      >
                        {item.label}
                      </span>
                    </div>
                  ))}
                  {!compact && (
                    <p className="mt-1 max-w-[88%] text-[11px] text-white/75 sm:text-xs">
                      Bạn chưa đăng bài viết công khai nào trong năm {slide.year || ""} — thử viết một bài chia sẻ
                      nhé!
                    </p>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Slide 5: Rhythm & Persona */}
          {slide.theme === "rhythm" && (
            <div className="flex w-full flex-col items-center justify-center text-center">
              <span
                className={`rounded-full border border-white/20 bg-white/10 font-semibold uppercase tracking-[0.2em] text-fuchsia-200 ${
                  compact ? "px-2 py-0.5 text-[7px]" : "px-2.5 py-0.5 text-[10px] sm:px-3 sm:py-1 sm:text-[11px]"
                }`}
              >
                {slide.persona?.tag || slide.eyebrow}
              </span>

              <h3
                style={{ fontFamily: "var(--font-unbounded), sans-serif" }}
                className={`max-w-[94%] font-black leading-tight tracking-tight text-white ${
                  compact ? "mt-2 text-sm" : "mt-2 text-lg sm:mt-3 sm:text-3xl"
                }`}
              >
                {slide.persona?.title}
              </h3>

              {!compact && slide.persona?.subtitle && (
                <p className="mt-1.5 line-clamp-2 max-w-[90%] text-[11px] leading-snug text-white/80 sm:mt-2 sm:text-sm">
                  {slide.persona.subtitle}
                </p>
              )}

              <div
                className={`grid w-full max-w-[96%] grid-cols-2 ${
                  compact ? "mt-2 gap-1.5" : "mt-3 gap-2 sm:mt-5 sm:gap-3"
                }`}
              >
                {(slide.highlights || []).map((item, idx) => (
                  <div
                    key={idx}
                    className={`rounded-xl border border-white/12 bg-white/8 backdrop-blur-sm ${
                      compact ? "p-1.5" : "p-2 sm:p-3.5"
                    }`}
                  >
                    <div
                      style={{ fontFamily: "var(--font-unbounded), sans-serif" }}
                      className={`truncate font-extrabold text-white ${
                        compact ? "text-[11px]" : "text-sm sm:text-xl"
                      }`}
                    >
                      {item.valueText}
                    </div>
                    <div
                      className={`mt-0.5 truncate text-white/75 ${
                        compact ? "text-[8px]" : "text-[10px] sm:mt-1 sm:text-xs"
                      }`}
                    >
                      {item.label}
                    </div>
                  </div>
                ))}
              </div>

              {slide.partner && !compact && (
                <div className="mt-2.5 inline-flex max-w-[96%] items-center gap-1.5 rounded-full border border-white/15 bg-black/30 px-3 py-1 text-[11px] text-white/90 backdrop-blur-sm sm:mt-3.5 sm:px-3.5 sm:py-1.5 sm:text-xs">
                  <Eye className="hidden" />
                  <span className="truncate text-white/75">
                    Cạ cứng chat {slide.year || ""}:{" "}
                    <strong className="font-semibold text-white">
                      {slide.partner.profile_name}
                    </strong>{" "}
                    <span className="text-emerald-300">
                      ({formatExactNumber(slide.partner.messages_count)} tin)
                    </span>
                  </span>
                </div>
              )}
            </div>
          )}

          {/* Slide 6: Summary (EXACT IMG_1716 layout) */}
          {slide.theme === "summary" && (
            <div className="flex w-full flex-col items-center justify-center text-center">
              <div className={compact ? "mb-2.5" : "mb-3.5 sm:mb-6"}>
                <AvatarCircle
                  avatarUrl={slide.avatarUrl}
                  initials={slide.initials}
                  isCommunity={slide.isCommunity}
                  sizeClass={compact ? "h-16 w-16" : "h-28 w-28 sm:h-44 sm:w-44"}
                />
              </div>

              <div
                className={`grid w-full max-w-[94%] grid-cols-2 ${
                  compact ? "gap-2" : "gap-3 sm:gap-6"
                }`}
              >
                {(slide.topPair || []).map((item, idx) => (
                  <div key={idx} className="flex flex-col items-center">
                    <AnimatedStatNumber
                      value={item.value}
                      activeKey={`${activeKey}-pair-${idx}`}
                      animate={animate && !compact}
                      className={`font-black leading-[1.02] tracking-tight text-white ${
                        compact ? "text-lg" : "text-[28px] sm:text-[46px]"
                      }`}
                    />
                    <span
                      className={`mt-1 font-medium text-white/90 ${
                        compact ? "text-[9px]" : "text-xs sm:text-base"
                      }`}
                    >
                      {item.label}
                    </span>
                  </div>
                ))}
              </div>

              {slide.bottomStat && (
                <div className={`flex flex-col items-center ${compact ? "mt-2.5" : "mt-3.5 sm:mt-6"}`}>
                  <div className="flex items-baseline justify-center gap-1.5 sm:gap-2">
                    <AnimatedStatNumber
                      value={slide.bottomStat.value}
                      activeKey={`${activeKey}-countdown`}
                      animate={animate && !compact}
                      compact={false}
                      className={`font-black leading-[1.02] tracking-tight text-white ${
                        compact ? "text-xl" : "text-[32px] sm:text-[50px]"
                      }`}
                    />
                    <span
                      style={{ fontFamily: "var(--font-unbounded), sans-serif" }}
                      className={`font-black leading-[1.02] tracking-tight text-white ${
                        compact ? "text-lg" : "text-[28px] sm:text-[44px]"
                      }`}
                    >
                      {slide.bottomStat.unit}
                    </span>
                  </div>
                  <span
                    className={`mt-1 font-medium text-white/90 ${
                      compact ? "text-[9px]" : "text-xs sm:text-base"
                    }`}
                  >
                    {slide.bottomStat.label}
                  </span>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Persistent Corner Branding Footer (in-flow so it can never be overlapped) */}
        <div
          className={`pointer-events-none flex shrink-0 items-center justify-between ${
            compact ? "px-3 pb-2.5 pt-1" : "px-5 pb-4 pt-1 sm:px-7 sm:pb-5 sm:pt-2"
          }`}
        >
          <div className="flex items-center gap-2">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/images/logo.png"
              alt="CYO"
              className={`object-contain brightness-0 invert opacity-90 ${
                compact ? "h-5 w-5" : "h-8 w-8 sm:h-10 sm:w-10"
              }`}
            />
          </div>
          <span
            className={`font-normal tracking-tight text-white/80 ${
              compact ? "text-[9px]" : "text-xs sm:text-sm"
            }`}
          >
            cbh.onl/wrapped
          </span>
        </div>
      </div>
    </div>
  );
}
