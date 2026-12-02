"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Button, Input, message } from "antd";
import {
  AlertTriangle,
  BookOpen,
  Camera,
  CheckCircle2,
  ExternalLink,
  Feather,
  Heart,
  HelpCircle,
  ImagePlus,
  Lock,
  MessageCircleHeart,
  Send,
  ShieldCheck,
  Sparkles,
  UserRound,
} from "lucide-react";
import { submitConfession } from "@/app/Api";
import { compressImageForUpload } from "@/utils/imageUpload";
import { clientHeadersFromUserAgent } from "@/utils/clientInfo";
import { isInApp } from "@/utils/appMode";
import SortableImageGrid, { arrayMove } from "@/components/ui/SortableImageGrid";
import {
  CONFESSION_CATEGORIES,
  CONFESSION_RULES,
  FACEBOOK_PAGE_NAME,
  FACEBOOK_PAGE_URL,
} from "@/data/confessions";

const { TextArea } = Input;

const MAX_IMAGES = 4;
const MAX_IMAGE_MB = 10;
const MIN_LENGTH = 15;
const MAX_LENGTH = 5000;

const CATEGORY_ICONS = {
  confession: MessageCircleHeart,
  crush: Heart,
  study: BookOpen,
  question: HelpCircle,
  memory: Camera,
  other: Feather,
};

const URL_PATTERN = /(?:https?:\/\/|www\.)\S+/i;

function collectConfessionDevicePayload() {
  if (typeof window === "undefined" || typeof navigator === "undefined") {
    return { deviceInfo: null, clientMeta: null };
  }

  const ua = navigator.userAgent || "";
  const clientHeaders = clientHeadersFromUserAgent(ua);
  const os = clientHeaders["X-Device-Name"] ? decodeURIComponent(clientHeaders["X-Device-Name"]) : "";
  const browser = clientHeaders["X-Device-Model"] ? decodeURIComponent(clientHeaders["X-Device-Model"]) : "";
  const viewport = `${window.innerWidth}x${window.innerHeight}`;
  const screenSize = window.screen ? `${window.screen.width}x${window.screen.height}` : null;
  let timezone = null;
  try {
    timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || null;
  } catch {}

  const conn = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
  const uaData = navigator.userAgentData
    ? {
        mobile: navigator.userAgentData.mobile,
        platform: navigator.userAgentData.platform || null,
        brands: Array.isArray(navigator.userAgentData.brands)
          ? navigator.userAgentData.brands.map((b) => `${b.brand} ${b.version}`).slice(0, 6)
          : null,
      }
    : null;

  const summaryParts = [
    [os, browser].filter(Boolean).join(" · "),
    screenSize ? `Screen ${screenSize}` : null,
    `View ${viewport}`,
    navigator.language || null,
    timezone,
  ].filter(Boolean);

  const deviceInfo = (summaryParts.join(" | ") || ua).slice(0, 500);
  const clientMeta = {
    user_agent: ua || null,
    platform: navigator.platform || null,
    os: os || null,
    browser: browser || null,
    language: navigator.language || null,
    languages: Array.isArray(navigator.languages) ? navigator.languages.slice(0, 5) : null,
    timezone,
    screen: screenSize,
    viewport,
    device_pixel_ratio: window.devicePixelRatio || 1,
    hardware_concurrency: navigator.hardwareConcurrency || null,
    device_memory: navigator.deviceMemory || null,
    max_touch_points: typeof navigator.maxTouchPoints === "number" ? navigator.maxTouchPoints : null,
    vendor: navigator.vendor || null,
    connection: conn
      ? {
          effective_type: conn.effectiveType || null,
          downlink: conn.downlink ?? null,
          rtt: conn.rtt ?? null,
        }
      : null,
    referrer: document.referrer || null,
    page_url: window.location?.href ? String(window.location.href).slice(0, 500) : null,
    is_in_app_webview: isInApp(),
    app_version: process.env.NEXT_PUBLIC_APP_VERSION || null,
    ua_data: uaData,
  };

  return { deviceInfo, clientMeta };
}

export default function ConfessionClient() {
  const [agreement, setAgreement] = useState(null); // null | "agree" | "disagree"
  const [category, setCategory] = useState("confession");
  const [content, setContent] = useState("");
  const [authorAlias, setAuthorAlias] = useState("");
  const [images, setImages] = useState([]); // [{ id, file, preview }]
  const [processingImages, setProcessingImages] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const fileInputRef = useRef(null);
  const imagesRef = useRef(images);
  imagesRef.current = images;

  useEffect(() => {
    return () => {
      imagesRef.current.forEach((img) => {
        if (img?.preview) URL.revokeObjectURL(img.preview);
      });
    };
  }, []);

  const hasLinkWarning = URL_PATTERN.test(content);
  const isAgreed = agreement === "agree";

  const handlePickImages = async (e) => {
    const picked = Array.from(e.target.files || []).slice(0, MAX_IMAGES - images.length);
    e.target.value = "";
    if (picked.length === 0) return;

    setProcessingImages(true);
    try {
      const nextItems = [];
      for (const rawFile of picked) {
        if (!rawFile.type.startsWith("image/")) {
          message.warning(`"${rawFile.name}" không phải là tệp hình ảnh.`);
          continue;
        }
        if (rawFile.size > MAX_IMAGE_MB * 1024 * 1024) {
          message.warning(`"${rawFile.name}" vượt quá giới hạn ${MAX_IMAGE_MB}MB.`);
          continue;
        }
        const file = await compressImageForUpload(rawFile);
        const preview = URL.createObjectURL(file);
        nextItems.push({
          id: `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
          file,
          preview,
        });
      }
      if (nextItems.length > 0) {
        setImages((prev) => [...prev, ...nextItems].slice(0, MAX_IMAGES));
      }
    } catch (err) {
      message.error(err?.message || "Không thể xử lý ảnh đã chọn.");
    } finally {
      setProcessingImages(false);
    }
  };

  const removeImage = (idx) => {
    setImages((prev) => {
      const target = prev[idx];
      if (target?.preview) URL.revokeObjectURL(target.preview);
      return prev.filter((_, i) => i !== idx);
    });
  };

  const reorderImages = (fromIndex, toIndex) => {
    setImages((prev) => arrayMove(prev, fromIndex, toIndex));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (!isAgreed) {
      message.warning("Bạn cần đồng ý với quy định trước khi gửi confession.");
      return;
    }

    const trimmed = content.trim();
    if (trimmed.length < MIN_LENGTH) {
      message.warning(`Nội dung confession cần ít nhất ${MIN_LENGTH} ký tự.`);
      return;
    }

    setSubmitting(true);
    try {
      const formData = new FormData();
      formData.append("agreed_rules", "1");
      formData.append("category", category);
      formData.append("content", trimmed);
      formData.append("platform", "web");
      const { deviceInfo, clientMeta } = collectConfessionDevicePayload();
      if (deviceInfo) {
        formData.append("device_info", deviceInfo);
      }
      if (clientMeta) {
        formData.append("client_meta", JSON.stringify(clientMeta));
      }
      if (authorAlias.trim()) {
        formData.append("author_alias", authorAlias.trim());
      }
      images.forEach((img) => {
        if (img.file) {
          formData.append("images[]", img.file, img.file.name || "confession.jpg");
        }
      });

      await submitConfession(formData);
      message.success("Đã gửi confession thành công!");
      setSubmitted(true);
      if (typeof window !== "undefined") {
        window.scrollTo({ top: 0, behavior: "smooth" });
      }
    } catch (err) {
      const errors = err?.response?.data?.errors;
      const firstError = errors && Object.values(errors)[0]?.[0];
      message.error(
        firstError ||
          (err?.response?.status === 429
            ? "Bạn gửi quá nhanh, vui lòng thử lại sau ít phút."
            : err?.response?.data?.message || "Gửi confession thất bại, vui lòng thử lại.")
      );
    } finally {
      setSubmitting(false);
    }
  };

  const resetForm = () => {
    images.forEach((img) => {
      if (img?.preview) URL.revokeObjectURL(img.preview);
    });
    setImages([]);
    setContent("");
    setAuthorAlias("");
    setCategory("confession");
    setSubmitted(false);
  };

  if (submitted) {
    return (
      <div className="mx-auto w-full max-w-[680px] px-3 py-8 sm:px-4 sm:py-12">
        <div className="overflow-hidden rounded-2xl border border-[#EBEFEA] bg-white shadow-[0_1px_3px_rgba(16,24,40,0.04)] dark:border-neutral-600 dark:!bg-[var(--main-white)]">
          <div className="h-1.5 w-full bg-primary-500" />
          <div className="flex flex-col items-center p-6 text-center sm:p-10">
            <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-primary-50 text-primary-500 dark:bg-[#2b3a2a] dark:text-[#6bcf60]">
              <CheckCircle2 className="h-7 w-7" />
            </div>
            <h1 className="text-xl font-bold text-gray-900 dark:text-white sm:text-2xl">
              Đã tiếp nhận Confession của bạn!
            </h1>
            <p className="mt-2 max-w-md text-sm leading-relaxed text-gray-600 dark:text-gray-300">
              Cảm ơn bạn đã chia sẻ cùng cộng đồng Chuyên Biên Hòa. Quản trị viên sẽ kiểm duyệt và đăng tải bài viết kèm mã{" "}
              <span className="font-semibold text-primary-500 dark:text-[#6bcf60]">#CBHCFS</span>{" "}
              lên fanpage {FACEBOOK_PAGE_NAME} trong đợt đăng sắp tới.
            </p>
            <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
              <Button type="primary" size="large" onClick={resetForm}>
                Gửi confession khác
              </Button>
              <a
                href={FACEBOOK_PAGE_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-gray-200 px-4 text-sm font-medium text-gray-700 transition-colors hover:bg-gray-100 dark:border-neutral-600 dark:text-neutral-200 dark:hover:bg-neutral-700"
              >
                Theo dõi fanpage Facebook
                <ExternalLink className="h-4 w-4 shrink-0" />
              </a>
              <Link
                href="/"
                className="inline-flex h-10 items-center rounded-xl px-3.5 text-sm font-medium text-primary-500 transition-colors hover:bg-primary-50 hover:text-primary-600 dark:text-[#6bcf60] dark:hover:bg-[#2b3a2a] dark:hover:text-[#86dc7c]"
              >
                Về trang chủ
              </Link>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-[700px] space-y-4 px-3 py-5 sm:space-y-5 sm:px-4 sm:py-8">
      {/* Intro & Rules Card (styled in CBH Design System, faithful to the confession form flow) */}
      <section className="overflow-hidden rounded-2xl border border-[#EBEFEA] bg-white shadow-[0_1px_3px_rgba(16,24,40,0.04)] dark:border-neutral-600 dark:!bg-[var(--main-white)]">
        <div className="h-1.5 w-full bg-primary-500" />
        <div className="p-4 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-primary-50 px-2.5 py-1 text-xs font-medium text-primary-600 dark:bg-[#2b3a2a] dark:text-[#86dc7c]">
              <Lock className="h-3.5 w-3.5 shrink-0" />
              Ẩn danh 100%
            </span>
            <a
              href={FACEBOOK_PAGE_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-full border border-gray-200 px-3 py-1 text-xs font-medium text-gray-700 transition-colors hover:bg-gray-100 dark:border-neutral-600 dark:text-neutral-200 dark:hover:bg-neutral-700"
            >
              Fanpage {FACEBOOK_PAGE_NAME}
              <ExternalLink className="h-3.5 w-3.5 shrink-0 text-gray-400 dark:text-neutral-400" />
            </a>
          </div>

          <h1 className="mt-3 text-2xl font-bold tracking-tight text-gray-900 dark:text-white sm:text-3xl">
            CBH Confession
          </h1>
          <p className="mt-1.5 text-sm leading-relaxed text-gray-600 dark:text-gray-300">
            Biểu mẫu này để các bạn gửi confession của mình lên fanpage{" "}
            <strong className="font-semibold text-gray-900 dark:text-white">
              {FACEBOOK_PAGE_NAME}
            </strong>
            . Trước khi gửi, các bạn vui lòng đọc kỹ các quy định sau:
          </p>

          <ol className="mt-4 space-y-2.5 rounded-xl border border-gray-200 bg-gray-50 p-3.5 text-sm leading-relaxed text-gray-700 dark:border-neutral-600 dark:bg-neutral-800 dark:text-gray-300 sm:p-4">
            {CONFESSION_RULES.map((rule) => (
              <li key={rule.number} className="flex gap-2.5">
                <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-primary-500 text-xs font-semibold text-white">
                  {rule.number}
                </span>
                <span className="min-w-0 flex-1">{rule.content}</span>
              </li>
            ))}
          </ol>

          <p className="mt-3 text-xs text-red-500 dark:text-red-400">
            * Biểu thị câu hỏi bắt buộc
          </p>
        </div>
      </section>

      {/* Step 1: Rule agreement gate (mirrors the reference form) */}
      <section className="rounded-2xl border border-[#EBEFEA] bg-white p-4 shadow-[0_1px_3px_rgba(16,24,40,0.04)] dark:border-neutral-600 dark:!bg-[var(--main-white)] sm:p-5">
        <h2 className="text-base font-semibold text-gray-900 dark:text-white">
          Bạn đồng ý với những quy định trên?{" "}
          <span className="text-red-500" aria-hidden="true">
            *
          </span>
        </h2>

        <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2" role="radiogroup" aria-label="Đồng ý với quy định confession">
          {[
            {
              value: "agree",
              label: "Đồng ý",
              hint: "Tiếp tục viết và gửi confession",
            },
            {
              value: "disagree",
              label: "Không đồng ý",
              hint: "Tôi chưa sẵn sàng gửi lúc này",
            },
          ].map((opt) => {
            const active = agreement === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => setAgreement(opt.value)}
                className={`flex items-start gap-3 rounded-xl border p-3.5 text-left transition-colors ${
                  active
                    ? opt.value === "agree"
                      ? "border-primary-500 bg-primary-50 dark:border-[#6bcf60] dark:bg-[#2b3a2a]"
                      : "border-red-300 bg-red-50 dark:border-red-500/60 dark:bg-red-950/30"
                    : "border-gray-200 hover:bg-gray-50 dark:border-neutral-600 dark:hover:bg-neutral-700/60"
                }`}
              >
                <span
                  className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 transition-colors ${
                    active
                      ? opt.value === "agree"
                        ? "border-primary-500 dark:border-[#6bcf60]"
                        : "border-red-500"
                      : "border-gray-300 dark:border-neutral-500"
                  }`}
                >
                  {active && (
                    <span
                      className={`h-2.5 w-2.5 rounded-full ${
                        opt.value === "agree"
                          ? "bg-primary-500 dark:bg-[#6bcf60]"
                          : "bg-red-500"
                      }`}
                    />
                  )}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold text-gray-900 dark:text-white">
                    {opt.label}
                  </span>
                  <span className="mt-0.5 block text-xs text-gray-500 dark:text-gray-400">
                    {opt.hint}
                  </span>
                </span>
              </button>
            );
          })}
        </div>

        {agreement === "disagree" && (
          <div className="mt-3 flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <p className="min-w-0 flex-1">
              Bạn cần chọn <strong>Đồng ý</strong> với các quy định của CBH Confession để tiếp tục điền biểu mẫu.
            </p>
          </div>
        )}
      </section>

      {/* Step 2: Confession Form (shown once user agrees) */}
      {isAgreed && (
        <form onSubmit={handleSubmit} className="space-y-4 sm:space-y-5">
          {/* Category picker */}
          <section className="rounded-2xl border border-[#EBEFEA] bg-white p-4 shadow-[0_1px_3px_rgba(16,24,40,0.04)] dark:border-neutral-600 dark:!bg-[var(--main-white)] sm:p-5">
            <div className="flex items-center gap-2">
              <Sparkles className="h-[18px] w-[18px] shrink-0 text-primary-500 dark:text-[#6bcf60]" />
              <h2 className="text-[15px] font-semibold text-gray-900 dark:text-neutral-100">
                Chủ đề confession
              </h2>
            </div>
            <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
              Chọn chủ đề gần nhất giúp quản trị viên gắn thẻ phù hợp khi đăng bài.
            </p>

            <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
              {CONFESSION_CATEGORIES.map((cat) => {
                const Icon = CATEGORY_ICONS[cat.value] || Feather;
                const active = category === cat.value;
                return (
                  <button
                    key={cat.value}
                    type="button"
                    onClick={() => setCategory(cat.value)}
                    aria-pressed={active}
                    className={`flex items-start gap-2.5 rounded-xl border p-3 text-left transition-colors ${
                      active
                        ? "border-primary-500 bg-primary-50 text-primary-700 dark:border-[#6bcf60] dark:bg-[#2b3a2a] dark:text-[#86dc7c]"
                        : "border-gray-200 text-gray-700 hover:bg-gray-50 dark:border-neutral-600 dark:text-neutral-200 dark:hover:bg-neutral-700/60"
                    }`}
                  >
                    <Icon
                      className={`mt-0.5 h-4 w-4 shrink-0 ${
                        active
                          ? "text-primary-500 dark:text-[#6bcf60]"
                          : "text-gray-400 dark:text-neutral-400"
                      }`}
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium">{cat.label}</span>
                      <span className="mt-0.5 line-clamp-1 block text-[11px] text-gray-500 dark:text-gray-400">
                        {cat.description}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Content + Optional Images */}
          <section className="rounded-2xl border border-[#EBEFEA] bg-white p-4 shadow-[0_1px_3px_rgba(16,24,40,0.04)] dark:border-neutral-600 dark:!bg-[var(--main-white)] sm:p-5">
            <label
              htmlFor="confession-content"
              className="mb-2 block text-sm font-medium text-gray-700 dark:text-gray-300"
            >
              Nội dung confession{" "}
              <span className="text-red-500" aria-hidden="true">
                *
              </span>
            </label>
            <TextArea
              id="confession-content"
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder="Viết điều bạn muốn gửi gắm đến mọi người ở Chuyên Biên Hòa... (tối thiểu 15 ký tự)"
              autoSize={{ minRows: 6, maxRows: 16 }}
              maxLength={MAX_LENGTH}
              showCount
            />

            {hasLinkWarning && (
              <div className="mt-3 flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-700 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>
                  Lưu ý quy định số 3: Confession không được chứa đường liên kết hoặc quảng cáo — bài có link có thể bị từ chối khi duyệt.
                </span>
              </div>
            )}

            {/* Optional Image Attachments */}
            <div className="mt-5 border-t border-gray-100 pt-4 dark:border-neutral-600">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="block text-sm font-medium text-gray-700 dark:text-gray-300">
                    Ảnh đính kèm{" "}
                    <span className="font-normal text-gray-500 dark:text-gray-400">
                      (tùy chọn)
                    </span>
                  </span>
                  <span className="text-xs text-gray-500 dark:text-gray-400">
                    Tối đa {MAX_IMAGES} ảnh (JPG, PNG, WebP, GIF — mỗi ảnh dưới {MAX_IMAGE_MB}MB).
                  </span>
                </div>

                {images.length < MAX_IMAGES && (
                  <>
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/jpeg,image/png,image/webp,image/gif"
                      multiple
                      className="hidden"
                      onChange={handlePickImages}
                    />
                    <Button
                      icon={<ImagePlus className="h-4 w-4" />}
                      loading={processingImages}
                      onClick={() => fileInputRef.current?.click()}
                    >
                      Chọn ảnh ({images.length}/{MAX_IMAGES})
                    </Button>
                  </>
                )}
              </div>

              {images.length > 0 && (
                <div className="mt-3">
                  <SortableImageGrid
                    items={images}
                    onReorder={reorderImages}
                    onRemove={removeImage}
                    getKey={(item) => item.id}
                    getSrc={(item) => item.preview}
                    gridClassName="grid grid-cols-2 sm:grid-cols-4 gap-3"
                    tileClassName="aspect-square w-full"
                    imageClassName="h-full w-full rounded-xl border border-gray-200 object-cover dark:border-neutral-600"
                  />
                </div>
              )}
            </div>
          </section>

          {/* Optional Alias / Contact */}
          <section className="rounded-2xl border border-[#EBEFEA] bg-white p-4 shadow-[0_1px_3px_rgba(16,24,40,0.04)] dark:border-neutral-600 dark:!bg-[var(--main-white)] sm:p-5">
            <label
              htmlFor="confession-alias"
              className="mb-2 flex items-center gap-2 text-sm font-medium text-gray-700 dark:text-gray-300"
            >
              <UserRound className="h-4 w-4 shrink-0 text-gray-400 dark:text-neutral-400" />
              <span>
                Bút danh hoặc thông tin của bạn{" "}
                <span className="font-normal text-gray-500 dark:text-gray-400">
                  (tùy chọn — để trống để ẨN DANH)
                </span>
              </span>
            </label>
            <Input
              id="confession-alias"
              value={authorAlias}
              onChange={(e) => setAuthorAlias(e.target.value)}
              maxLength={120}
              placeholder="Ví dụ: Một học sinh K65, 11 Tin... hoặc để trống hoàn toàn"
            />
            <p className="mt-1.5 text-xs text-gray-500 dark:text-gray-400">
              Nếu bạn để trống mục này, quản trị viên sẽ không biết bạn là ai kể cả khi bạn đang đăng nhập diễn đàn.
            </p>
          </section>

          {/* Submit bar */}
          <div className="flex flex-col gap-3 rounded-2xl border border-[#EBEFEA] bg-white p-4 shadow-[0_1px_3px_rgba(16,24,40,0.04)] dark:border-neutral-600 dark:!bg-[var(--main-white)] sm:flex-row sm:items-center sm:justify-between sm:p-5">
            <div className="flex items-center gap-2 text-xs text-gray-500 dark:text-gray-400">
              <ShieldCheck className="h-4 w-4 shrink-0 text-primary-500 dark:text-[#6bcf60]" />
              <span>Ẩn danh tuyệt đối • Bài viết sẽ được kiểm duyệt trước khi đăng lên Facebook</span>
            </div>
            <Button
              type="primary"
              htmlType="submit"
              size="large"
              loading={submitting}
              disabled={processingImages || content.trim().length < MIN_LENGTH}
              icon={<Send className="h-4 w-4" />}
              className="w-full sm:w-auto"
            >
              Gửi Confession
            </Button>
          </div>
        </form>
      )}
    </div>
  );
}
