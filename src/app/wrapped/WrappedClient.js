"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { message } from "antd";
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Download,
  LayoutGrid,
  LogIn,
  Pause,
  Play,
  RefreshCw,
  Share2,
  Sparkles,
  Users,
  User,
} from "lucide-react";
import { getWrappedStats } from "@/app/Api";
import { useAuthContext } from "@/contexts/Support";
import { isInApp } from "@/utils/appMode";
import { getWrappedYear, isWrappedSeason } from "@/utils/wrappedSeason";
import WrappedCard from "./WrappedCard";
import { buildWrappedSlides, SLIDE_AMBIENT_COLORS } from "./wrappedUtils";
import { renderWrappedSlideToBlob } from "./renderWrappedCanvas";

const STORY_DURATION_MS = 7000;

export default function WrappedClient() {
  const { loggedIn } = useAuthContext() || {};
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [mode, setMode] = useState("community");
  const [slideIndex, setSlideIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [viewMode, setViewMode] = useState("story"); // "story" | "grid"
  const [exporting, setExporting] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [inApp, setInApp] = useState(false);
  const [requestedYear, setRequestedYear] = useState(null);
  const [seasonReady, setSeasonReady] = useState(false);

  const touchStartX = useRef(null);
  const hasAutoPickedMode = useRef(false);

  useEffect(() => {
    setInApp(isInApp());
    try {
      const y = Number(new URLSearchParams(window.location.search).get("year"));
      if (Number.isFinite(y) && y >= 2024) {
        setRequestedYear(y);
      }
    } catch {}
    setSeasonReady(true);
  }, []);

  const wrappedYear = requestedYear || getWrappedYear();
  const isAvailable = isWrappedSeason() || Boolean(requestedYear);

  const fetchWrapped = useCallback(async () => {
    if (!seasonReady) return;
    if (!isAvailable) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await getWrappedStats(wrappedYear);
      const payload = res?.data;
      setData(payload);

      if (payload?.authenticated && payload?.personal?.has_activity) {
        if (!hasAutoPickedMode.current) {
          setMode("personal");
          hasAutoPickedMode.current = true;
        }
      } else if (!payload?.authenticated && !hasAutoPickedMode.current) {
        setMode("community");
        hasAutoPickedMode.current = true;
      }
    } catch (err) {
      console.error("Failed to fetch wrapped stats:", err);
      setError(`Không thể tải dữ liệu CBH Wrapped ${wrappedYear}. Vui lòng thử lại.`);
    } finally {
      setLoading(false);
    }
  }, [seasonReady, isAvailable, wrappedYear]);

  useEffect(() => {
    fetchWrapped();
  }, [fetchWrapped, loggedIn]);

  const slides = useMemo(() => buildWrappedSlides(data, mode), [data, mode]);
  const activeSlide = slides[slideIndex] || slides[0] || null;
  const needsLoginForPersonal = mode === "personal" && data && !data.authenticated;

  const goNext = useCallback(() => {
    if (slides.length === 0) return;
    setSlideIndex((prev) => (prev + 1) % slides.length);
  }, [slides.length]);

  const goPrev = useCallback(() => {
    if (slides.length === 0) return;
    setSlideIndex((prev) => (prev - 1 + slides.length) % slides.length);
  }, [slides.length]);

  const handleModeChange = (nextMode) => {
    setMode(nextMode);
    setSlideIndex(0);
    setPaused(false);
  };

  // Auto-advance timer in story mode
  useEffect(() => {
    if (
      loading ||
      error ||
      viewMode !== "story" ||
      paused ||
      needsLoginForPersonal ||
      slides.length <= 1 ||
      exporting ||
      sharing
    ) {
      return;
    }

    const timer = setInterval(() => {
      setSlideIndex((prev) => (prev + 1) % slides.length);
    }, STORY_DURATION_MS);

    return () => clearInterval(timer);
  }, [
    loading,
    error,
    viewMode,
    paused,
    needsLoginForPersonal,
    slides.length,
    exporting,
    sharing,
  ]);

  // Keyboard navigation
  useEffect(() => {
    const onKeyDown = (e) => {
      if (viewMode !== "story" || needsLoginForPersonal) return;
      if (e.key === "ArrowRight") {
        e.preventDefault();
        goNext();
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        goPrev();
      } else if (e.key === " ") {
        e.preventDefault();
        setPaused((p) => !p);
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [viewMode, needsLoginForPersonal, goNext, goPrev]);

  const handleDownloadSlide = async (targetSlide = activeSlide, idx = slideIndex) => {
    if (!targetSlide || exporting) return;
    setExporting(true);
    try {
      const blob = await renderWrappedSlideToBlob(targetSlide);
      if (!blob) {
        message.error("Không thể tạo ảnh thẻ lúc này.");
        return;
      }
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `cbh-wrapped-${wrappedYear}-${mode}-${idx + 1}.png`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      message.success(`Đã tải ảnh thẻ CBH Wrapped ${wrappedYear}!`);
    } catch (err) {
      console.error("Failed to download wrapped slide:", err);
      message.error("Có lỗi khi xuất ảnh PNG.");
    } finally {
      setExporting(false);
    }
  };

  const handleShareSlide = async () => {
    if (!activeSlide || sharing) return;
    setSharing(true);
    setPaused(true);

    const shareUrl = "https://cbh.onl/wrapped";
    const shareTitle = `CBH Wrapped ${wrappedYear} - Chuyên Biên Hòa Online`;
    const shareText = `Nhìn lại năm ${wrappedYear} cùng diễn đàn học sinh Chuyên Biên Hòa!`;

    try {
      const blob = await renderWrappedSlideToBlob(activeSlide);
      if (blob && typeof navigator !== "undefined" && typeof File !== "undefined") {
        const file = new File([blob], `cbh-wrapped-${wrappedYear}-${mode}-${slideIndex + 1}.png`, {
          type: "image/png",
        });

        if (navigator.canShare?.({ files: [file] })) {
          await navigator.share({
            files: [file],
            title: shareTitle,
            text: `${shareText} ${shareUrl}`,
          });
          return;
        }
      }

      if (typeof navigator !== "undefined" && navigator.share) {
        await navigator.share({
          title: shareTitle,
          text: shareText,
          url: shareUrl,
        });
        return;
      }

      await navigator.clipboard?.writeText(shareUrl);
      message.success("Đã sao chép liên kết cbh.onl/wrapped!");
    } catch (err) {
      if (err?.name !== "AbortError") {
        try {
          await navigator.clipboard?.writeText(shareUrl);
          message.success("Đã sao chép liên kết cbh.onl/wrapped!");
        } catch {
          message.error("Không thể chia sẻ lúc này.");
        }
      }
    } finally {
      setSharing(false);
    }
  };

  const ambientClass = activeSlide
    ? SLIDE_AMBIENT_COLORS[activeSlide.theme] || SLIDE_AMBIENT_COLORS.intro
    : SLIDE_AMBIENT_COLORS.intro;

  return (
    <div className="relative flex min-h-[100dvh] flex-col items-center justify-between overflow-x-hidden bg-[#07070a] px-4 py-5 text-white sm:px-6 sm:py-7">
      {/* Ambient radial glow matching active card */}
      <div
        className={`pointer-events-none fixed inset-0 bg-gradient-to-br ${ambientClass} opacity-60 blur-[120px] transition-all duration-700`}
        aria-hidden="true"
      />

      {/* Top Navigation & Mode Switcher */}
      <header className="relative z-20 flex w-full max-w-[1040px] flex-wrap items-center justify-between gap-3">
        <Link
          href="/"
          className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/8 px-3.5 py-2 text-xs font-medium text-white/90 backdrop-blur-md transition hover:bg-white/15 sm:text-sm"
        >
          <ArrowLeft className="h-4 w-4" />
          <span className="hidden sm:inline">Diễn đàn CBH</span>
          <span className="sm:hidden">Trang chủ</span>
        </Link>

        <div className="flex items-center rounded-full border border-white/15 bg-white/8 p-1 backdrop-blur-md">
          <button
            type="button"
            onClick={() => handleModeChange("personal")}
            className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition sm:text-sm ${
              mode === "personal"
                ? "bg-white text-neutral-950 shadow-sm"
                : "text-white/75 hover:text-white"
            }`}
          >
            <User className="h-3.5 w-3.5" />
            <span>Của tôi</span>
          </button>
          <button
            type="button"
            onClick={() => handleModeChange("community")}
            className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition sm:text-sm ${
              mode === "community"
                ? "bg-white text-neutral-950 shadow-sm"
                : "text-white/75 hover:text-white"
            }`}
          >
            <Users className="h-3.5 w-3.5" />
            <span>Cộng đồng CBH</span>
          </button>
        </div>

        <div className="flex items-center gap-2">
          {!loading && data && !data.authenticated && !inApp && (
            <Link
              href="/login?continue=/wrapped"
              className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500 px-3.5 py-2 text-xs font-semibold text-neutral-950 transition hover:bg-emerald-400 sm:text-sm"
            >
              <LogIn className="h-3.5 w-3.5" />
              <span>Đăng nhập</span>
            </Link>
          )}
        </div>
      </header>

      {/* Center Stage */}
      <main className="relative z-20 my-5 flex w-full max-w-[1040px] flex-1 flex-col items-center justify-center">
        {seasonReady && !isAvailable ? (
          <div className="w-full max-w-[520px] rounded-[24px] border border-white/15 bg-white/5 p-8 text-center backdrop-blur-md">
            <Sparkles className="mx-auto mb-3 h-10 w-10 text-emerald-400" />
            <h1
              style={{ fontFamily: "var(--font-unbounded), sans-serif" }}
              className="text-xl font-black text-white"
            >
              CBH Wrapped
            </h1>
            <p className="mt-2 text-sm text-white/75">
              CBH Wrapped sẽ mở lại vào tháng 12 hằng năm.
            </p>
            <Link
              href="/"
              className="mt-5 inline-flex items-center gap-2 rounded-full bg-white px-5 py-2.5 text-sm font-semibold text-neutral-950 transition hover:bg-white/90"
            >
              <ArrowLeft className="h-4 w-4" />
              <span>Về trang chủ</span>
            </Link>
          </div>
        ) : loading ? (
          <div className="w-full max-w-[540px]">
            <div className="aspect-square w-full animate-pulse rounded-[24px] border border-white/10 bg-white/5 p-8">
              <div className="flex h-full flex-col items-center justify-center gap-5">
                <div className="h-24 w-24 rounded-full bg-white/10" />
                <div className="h-10 w-44 rounded-xl bg-white/10" />
                <div className="h-4 w-56 rounded-lg bg-white/10" />
              </div>
            </div>
          </div>
        ) : error ? (
          <div className="w-full max-w-[520px] rounded-[24px] border border-white/15 bg-white/5 p-8 text-center backdrop-blur-md">
            <Sparkles className="mx-auto mb-3 h-10 w-10 text-emerald-400" />
            <h1
              style={{ fontFamily: "var(--font-unbounded), sans-serif" }}
              className="text-xl font-black text-white"
            >
              CBH Wrapped {wrappedYear}
            </h1>
            <p className="mt-2 text-sm text-white/75">{error}</p>
            <button
              type="button"
              onClick={fetchWrapped}
              className="mt-5 inline-flex items-center gap-2 rounded-full bg-white px-5 py-2.5 text-sm font-semibold text-neutral-950 transition hover:bg-white/90"
            >
              <RefreshCw className="h-4 w-4" />
              <span>Thử lại</span>
            </button>
          </div>
        ) : needsLoginForPersonal ? (
          <div className="w-full max-w-[540px]">
            <div className="relative flex aspect-square w-full flex-col items-center justify-center overflow-hidden rounded-[24px] border border-white/15 bg-gradient-to-br from-indigo-950/90 via-[#101018] to-[#0b0b0d] p-8 text-center shadow-2xl">
              <div className="mb-5 flex h-20 w-20 items-center justify-center rounded-full border border-white/20 bg-white/10">
                <Sparkles className="h-9 w-9 text-emerald-300" />
              </div>
              <h1
                style={{ fontFamily: "var(--font-unbounded), sans-serif" }}
                className="text-2xl font-black tracking-tight text-white sm:text-3xl"
              >
                Wrapped {wrappedYear} của riêng bạn
              </h1>
              <p className="mt-3 max-w-sm text-sm leading-relaxed text-white/75 sm:text-base">
                Đăng nhập tài khoản Chuyên Biên Hòa Online để xem số tin nhắn đã gửi, lượt tương
                tác, bài viết nhiều view nhất và danh hiệu {wrappedYear} của bạn.
              </p>

              <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
                {!inApp && (
                  <Link
                    href="/login?continue=/wrapped"
                    className="inline-flex items-center gap-2 rounded-full bg-white px-5 py-2.5 text-sm font-semibold text-neutral-950 transition hover:bg-white/90"
                  >
                    <LogIn className="h-4 w-4" />
                    <span>Đăng nhập ngay</span>
                  </Link>
                )}
                <button
                  type="button"
                  onClick={() => handleModeChange("community")}
                  className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-white/20"
                >
                  <Users className="h-4 w-4" />
                  <span>Xem bản Cộng đồng</span>
                </button>
              </div>
            </div>
          </div>
        ) : viewMode === "grid" ? (
          <div className="w-full">
            <div className="mb-4 flex items-center justify-between">
              <h2
                style={{ fontFamily: "var(--font-unbounded), sans-serif" }}
                className="text-base font-extrabold text-white sm:text-lg"
              >
                Tất cả {slides.length} thẻ Wrapped {wrappedYear}
              </h2>
              <button
                type="button"
                onClick={() => setViewMode("story")}
                className="rounded-full border border-white/20 bg-white/10 px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-white/20"
              >
                Chế độ Story
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-5">
              {slides.map((s, idx) => (
                <div key={s.id} className="group relative">
                  <div
                    role="button"
                    tabIndex={0}
                    onClick={() => {
                      setSlideIndex(idx);
                      setViewMode("story");
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        setSlideIndex(idx);
                        setViewMode("story");
                      }
                    }}
                    className="cursor-pointer transition duration-200 hover:scale-[1.02]"
                  >
                    <WrappedCard slide={s} activeKey={`grid-${mode}-${idx}`} animate={false} compact />
                  </div>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleDownloadSlide(s, idx);
                    }}
                    title="Tải ảnh thẻ này"
                    className="absolute right-2.5 top-2.5 z-30 flex h-8 w-8 items-center justify-center rounded-full border border-white/20 bg-black/60 text-white opacity-90 backdrop-blur-md transition hover:bg-white hover:text-black sm:opacity-0 sm:group-hover:opacity-100"
                  >
                    <Download className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <div className="flex w-full max-w-[540px] flex-col items-center">
            {mode === "personal" && data?.personal && !data.personal.has_activity && (
              <div className="mb-3 flex w-full items-center justify-between gap-2 rounded-2xl border border-amber-300/25 bg-amber-500/10 px-4 py-2.5 text-xs text-amber-100 backdrop-blur-md">
                <span>Bạn chưa có nhiều hoạt động trong năm {wrappedYear}.</span>
                <button
                  type="button"
                  onClick={() => handleModeChange("community")}
                  className="shrink-0 font-semibold text-amber-300 underline underline-offset-2"
                >
                  Xem Cộng đồng
                </button>
              </div>
            )}

            {/* 6-segment Story Progress Bar */}
            <div className="mb-3 flex w-full items-center gap-1.5 px-1">
              {slides.map((s, idx) => {
                const isDone = idx < slideIndex;
                const isActive = idx === slideIndex;
                return (
                  <button
                    key={s.id}
                    type="button"
                    aria-label={`Thẻ ${idx + 1}`}
                    onClick={() => setSlideIndex(idx)}
                    className="group relative h-1.5 flex-1 overflow-hidden rounded-full bg-white/20 transition hover:bg-white/30"
                  >
                    <span
                      key={`${mode}-${slideIndex}-${paused}`}
                      className={`block h-full rounded-full bg-white ${
                        isDone ? "w-full" : isActive ? "w-full" : "w-0"
                      }`}
                      style={
                        isActive && !paused
                          ? {
                              animation: `wrappedProgress ${STORY_DURATION_MS}ms linear forwards`,
                              transformOrigin: "left",
                            }
                          : undefined
                      }
                    />
                  </button>
                );
              })}

              <button
                type="button"
                onClick={() => setPaused((p) => !p)}
                aria-label={paused ? "Tiếp tục" : "Tạm dừng"}
                className="ml-1 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-white/10 text-white/80 transition hover:bg-white/20 hover:text-white"
              >
                {paused ? <Play className="h-3 w-3" /> : <Pause className="h-3 w-3" />}
              </button>
            </div>

            {/* Card Stage with Desktop Chevrons & Touch/Tap Controls */}
            <div className="relative flex w-full items-center justify-center">
              <button
                type="button"
                onClick={goPrev}
                aria-label="Thẻ trước"
                className="absolute -left-14 z-30 hidden h-10 w-10 items-center justify-center rounded-full border border-white/15 bg-white/10 text-white backdrop-blur-md transition hover:bg-white/20 md:flex"
              >
                <ChevronLeft className="h-5 w-5" />
              </button>

              <div
                className="relative w-full"
                onTouchStart={(e) => {
                  touchStartX.current = e.touches?.[0]?.clientX ?? null;
                }}
                onTouchEnd={(e) => {
                  if (touchStartX.current === null) return;
                  const endX = e.changedTouches?.[0]?.clientX ?? touchStartX.current;
                  const delta = endX - touchStartX.current;
                  touchStartX.current = null;
                  if (Math.abs(delta) > 42) {
                    if (delta < 0) goNext();
                    else goPrev();
                  }
                }}
              >
                <WrappedCard
                  slide={activeSlide}
                  activeKey={`${mode}-${slideIndex}`}
                  animate
                />

                {/* Left/right tap zones (above backdrop, below interactive links inside card) */}
                <button
                  type="button"
                  aria-label="Thẻ trước"
                  onClick={goPrev}
                  className="absolute inset-y-0 left-0 z-10 w-[26%] cursor-pointer bg-transparent focus:outline-none"
                />
                <button
                  type="button"
                  aria-label="Thẻ tiếp theo"
                  onClick={goNext}
                  className="absolute inset-y-0 right-0 z-10 w-[26%] cursor-pointer bg-transparent focus:outline-none"
                />
              </div>

              <button
                type="button"
                onClick={goNext}
                aria-label="Thẻ tiếp theo"
                className="absolute -right-14 z-30 hidden h-10 w-10 items-center justify-center rounded-full border border-white/15 bg-white/10 text-white backdrop-blur-md transition hover:bg-white/20 md:flex"
              >
                <ChevronRight className="h-5 w-5" />
              </button>
            </div>
          </div>
        )}
      </main>

      {/* Bottom Action Bar */}
      <footer className="relative z-20 flex w-full max-w-[540px] flex-col items-center gap-3">
        {!loading && !error && !needsLoginForPersonal && activeSlide && (
          <div className="flex w-full flex-wrap items-center justify-center gap-2.5">
            {viewMode === "story" && (
              <>
                <button
                  type="button"
                  onClick={() => handleDownloadSlide(activeSlide, slideIndex)}
                  disabled={exporting}
                  className="inline-flex items-center gap-2 rounded-full bg-white px-4 py-2.5 text-xs font-semibold text-neutral-950 shadow-lg transition hover:bg-white/90 disabled:opacity-60 sm:text-sm"
                >
                  <Download className="h-4 w-4" />
                  <span>{exporting ? "Đang xuất ảnh..." : "Tải ảnh thẻ (PNG)"}</span>
                </button>

                <button
                  type="button"
                  onClick={handleShareSlide}
                  disabled={sharing}
                  className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/12 px-4 py-2.5 text-xs font-semibold text-white backdrop-blur-md transition hover:bg-white/20 disabled:opacity-60 sm:text-sm"
                >
                  <Share2 className="h-4 w-4" />
                  <span>{sharing ? "Đang chuẩn bị..." : "Chia sẻ"}</span>
                </button>
              </>
            )}

            <button
              type="button"
              onClick={() => setViewMode((v) => (v === "story" ? "grid" : "story"))}
              className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/8 px-4 py-2.5 text-xs font-medium text-white/90 backdrop-blur-md transition hover:bg-white/15 sm:text-sm"
            >
              <LayoutGrid className="h-4 w-4" />
              <span>{viewMode === "story" ? "Xem tất cả thẻ" : "Quay lại Story"}</span>
            </button>
          </div>
        )}

        <p className="text-center text-[11px] text-white/45">
          CBH Youth Online • Chạm hai bên thẻ hoặc dùng phím mũi tên để chuyển thẻ
        </p>
      </footer>

      <style jsx global>{`
        @keyframes wrappedProgress {
          from {
            transform: scaleX(0);
          }
          to {
            transform: scaleX(1);
          }
        }
      `}</style>
    </div>
  );
}
