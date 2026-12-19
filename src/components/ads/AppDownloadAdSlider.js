"use client";

import { useState, useRef, useEffect, useCallback, useId } from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight, Sparkles } from "lucide-react";

// Slide 1: Banner CBH Wrapped 2026
function Wrapped2026Slide({ onClose, onLinkClick }) {
  const reactId = useId();
  const filterId = `wrapped-banner-grain-${reactId.replace(/:/g, "")}`;

  return (
    <div className="relative h-full w-full overflow-hidden bg-[#0b0b0d] text-white">
      {/* Iridescent thermal / chromatic glow matching /wrapped */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            "radial-gradient(circle at 14% 18%, rgba(72, 108, 255, 0.85) 0%, rgba(16, 185, 129, 0.48) 28%, rgba(250, 204, 21, 0.24) 48%, rgba(11, 11, 13, 0.96) 78%, #0b0b0d 100%)",
        }}
      />
      <div
        className="pointer-events-none absolute -right-10 -bottom-16 h-56 w-56 rounded-full opacity-45 blur-2xl"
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
        onClick={onLinkClick}
        draggable={false}
        className="relative z-10 flex h-full w-full items-center justify-between gap-3 px-4 py-3.5 sm:px-7 sm:py-5"
      >
        <div className="flex min-w-0 items-center gap-3 sm:gap-4">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-white/25 bg-white/10 shadow-lg backdrop-blur-md sm:h-14 sm:w-14">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/images/logo.png"
              alt="CYO"
              draggable={false}
              className="h-7 w-7 object-contain brightness-0 invert sm:h-9 sm:w-9"
            />
          </div>

          <div className="min-w-0">
            <div className="inline-flex items-center gap-1 rounded-full border border-white/20 bg-white/10 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-[0.16em] text-emerald-200 backdrop-blur-sm sm:text-[11px]">
              <Sparkles className="h-3 w-3 shrink-0" />
              <span>CBH WRAPPED 2026</span>
            </div>
            <h3 className="mt-1 truncate text-sm font-extrabold tracking-tight text-white sm:text-xl">
              Nhìn lại năm 2026 cùng Chuyên Biên Hòa
            </h3>
            <p className="mt-0.5 hidden truncate text-xs text-white/80 xs:block sm:block sm:text-sm">
              Số tin nhắn, tương tác, bài viết nhiều view nhất của bạn
            </p>
          </div>
        </div>

        <div className="mr-7 flex shrink-0 flex-col items-end sm:mr-9">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-3.5 py-1.5 text-xs font-bold text-neutral-950 shadow-md transition hover:bg-white/90 sm:px-4 sm:py-2 sm:text-sm">
            <span>Xem ngay</span>
            <ArrowRight className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
          </span>
          <span className="mt-1 hidden text-[11px] text-white/70 sm:block">
            cbh.onl/wrapped
          </span>
        </div>
      </Link>

      <button
        type="button"
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          onClose?.();
        }}
        aria-label="Đóng"
        className="absolute right-2 top-2 z-20 flex items-center justify-center rounded-full bg-black/50 text-white transition-colors hover:bg-black/70"
        style={{
          width: "32px",
          height: "32px",
          fontSize: "16px",
          lineHeight: 1,
          border: "none",
          cursor: "pointer",
        }}
      >
        ✕
      </button>
    </div>
  );
}

// Slide 2: Banner tải app mobile
function AppDownloadSlide({ onClose, onLinkClick }) {
  return (
    <div className="relative h-full w-full">
      <a
        href="https://chuyenbienhoa.download?utm_source=cyo_home"
        onClick={onLinkClick}
        draggable={false}
        className="block h-full w-full"
      >
        <Image
          src="/images/mobile-app-download-banner.webp"
          alt="Tải ứng dụng Chuyên Biên Hòa Online"
          width={2373}
          height={645}
          sizes="(min-width: 800px) 775px, calc(100vw - 28px)"
          draggable={false}
          className="block h-auto w-full"
        />
      </a>
      <button
        type="button"
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          onClose?.();
        }}
        aria-label="Đóng"
        className="absolute right-2 top-2 flex items-center justify-center rounded-full bg-black/50 text-white transition-colors hover:bg-black/70"
        style={{
          width: "32px",
          height: "32px",
          fontSize: "16px",
          lineHeight: 1,
          border: "none",
          cursor: "pointer",
        }}
      >
        ✕
      </button>
    </div>
  );
}

// Slide 3: Banner Adsterra 468x60
function AdBannerSlide() {
  const containerRef = useRef(null);

  useEffect(() => {
    if (!containerRef.current) return;
    const container = containerRef.current;
    container.innerHTML = "";

    const iframe = document.createElement("iframe");
    iframe.width = "468";
    iframe.height = "60";
    iframe.style.border = "none";
    iframe.style.overflow = "hidden";
    iframe.style.maxWidth = "100%";
    iframe.scrolling = "no";

    const html = `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <style>body { margin: 0; padding: 0; display: flex; justify-content: center; align-items: center; background: transparent; }</style>
</head>
<body>
  <script type="text/javascript">
    atOptions = {
      'key' : '48cd595d5561928deaed61ec924bfad7',
      'format' : 'iframe',
      'height' : 60,
      'width' : 468,
      'params' : {}
    };
  </script>
  <script type="text/javascript" src="https://bicea.org/22/48cd595d5561928deaed61ec924bfad7"></script>
</body>
</html>`;

    container.appendChild(iframe);
    try {
      const doc = iframe.contentWindow || iframe.contentDocument;
      if (doc.document) {
        doc.document.open();
        doc.document.write(html);
        doc.document.close();
      } else {
        doc.open();
        doc.write(html);
        doc.close();
      }
    } catch {
      iframe.srcdoc = html;
    }
  }, []);

  return (
    <div className="flex h-full min-h-[90px] w-full flex-col items-center justify-center rounded-lg border border-gray-100 bg-gray-50 px-2 py-2 dark:border-neutral-700 dark:bg-neutral-800">
      <div className="flex w-full items-center justify-center overflow-x-auto">
        <div
          ref={containerRef}
          className="flex max-w-full items-center justify-center overflow-hidden"
          style={{ minWidth: "300px", minHeight: "60px" }}
        />
      </div>
      <span className="mt-1 text-[10px] uppercase tracking-wider text-gray-400 dark:text-neutral-500">
        Quảng cáo
      </span>
    </div>
  );
}

export default function AppDownloadAdSlider({ onClose }) {
  const [activeIndex, setActiveIndex] = useState(0);
  const [dragStart, setDragStart] = useState(null);
  const [dragging, setDragging] = useState(false);
  const [dragOffset, setDragOffset] = useState(0);
  const containerRef = useRef(null);
  const wasDraggedRef = useRef(false);
  const totalSlides = 3;

  const goTo = useCallback(
    (index) => {
      setActiveIndex(Math.max(0, Math.min(index, totalSlides - 1)));
    },
    [totalSlides]
  );

  // Auto-advance every 6s
  useEffect(() => {
    const timer = setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % totalSlides);
    }, 6000);
    return () => clearInterval(timer);
  }, [totalSlides]);

  // --- Touch ---
  const handleTouchStart = (e) => {
    wasDraggedRef.current = false;
    setDragStart(e.touches[0].clientX);
    setDragging(true);
    setDragOffset(0);
  };
  const handleTouchMove = (e) => {
    if (dragStart === null) return;
    const offset = e.touches[0].clientX - dragStart;
    if (Math.abs(offset) > 8) {
      wasDraggedRef.current = true;
    }
    setDragOffset(offset);
  };
  const handleTouchEnd = () => {
    if (Math.abs(dragOffset) > 40) {
      goTo(activeIndex + (dragOffset < 0 ? 1 : -1));
    }
    setDragStart(null);
    setDragging(false);
    setDragOffset(0);
  };

  // --- Mouse ---
  const handleMouseDown = (e) => {
    wasDraggedRef.current = false;
    setDragStart(e.clientX);
    setDragging(true);
    setDragOffset(0);
  };
  const handleMouseMove = (e) => {
    if (!dragging || dragStart === null) return;
    const offset = e.clientX - dragStart;
    if (Math.abs(offset) > 8) {
      wasDraggedRef.current = true;
    }
    setDragOffset(offset);
  };
  const handleMouseUp = () => {
    if (Math.abs(dragOffset) > 40) {
      goTo(activeIndex + (dragOffset < 0 ? 1 : -1));
    }
    setDragStart(null);
    setDragging(false);
    setDragOffset(0);
  };

  const handleSlideLinkClick = (e) => {
    if (wasDraggedRef.current) {
      e.preventDefault();
      wasDraggedRef.current = false;
    }
  };

  const translateX =
    -(activeIndex * 100) +
    (dragging ? (dragOffset / (containerRef.current?.offsetWidth || 1)) * 100 : 0);

  return (
    <div className="w-full">
      {/* Slider track */}
      <div
        ref={containerRef}
        className="relative w-full cursor-grab select-none overflow-hidden rounded-lg active:cursor-grabbing"
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={handleMouseUp}
      >
        <div
          className="flex items-stretch"
          style={{
            transform: `translateX(${translateX}%)`,
            transition: dragging ? "none" : "transform 0.35s cubic-bezier(0.4, 0, 0.2, 1)",
            willChange: "transform",
          }}
        >
          {/* Slide 1: CBH Wrapped 2026 */}
          <div className="flex min-w-full">
            <Wrapped2026Slide onClose={onClose} onLinkClick={handleSlideLinkClick} />
          </div>
          {/* Slide 2: Tải app mobile */}
          <div className="flex min-w-full">
            <AppDownloadSlide onClose={onClose} onLinkClick={handleSlideLinkClick} />
          </div>
          {/* Slide 3: Adsterra 468x60 */}
          <div className="flex min-w-full">
            <AdBannerSlide />
          </div>
        </div>
      </div>

      {/* Dot indicators */}
      <div className="mb-1 mt-2 flex items-center justify-center gap-2">
        {Array.from({ length: totalSlides }).map((_, i) => (
          <button
            key={i}
            type="button"
            aria-label={`Slide ${i + 1}`}
            onClick={() => goTo(i)}
            className="flex h-11 w-11 items-center justify-center rounded-full transition-colors hover:bg-gray-100 dark:hover:bg-neutral-700"
            style={{ border: "none", padding: 0, cursor: "pointer" }}
          >
            <span
              aria-hidden="true"
              className={`rounded-full transition-all duration-300 ${
                i === activeIndex
                  ? "h-2 w-5 bg-primary-500"
                  : "h-2 w-2 bg-gray-300 dark:bg-neutral-600"
              }`}
            />
          </button>
        ))}
      </div>
    </div>
  );
}
