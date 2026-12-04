"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import Link from "next/link";
import { Modal, InputNumber, message } from "antd";
import { Heart, X, Copy, Check } from "lucide-react";
import { isInApp } from "@/utils/appMode";
import { useChatContext } from "@/contexts/Support";

// Same receiving account as the wallet deposit page (SePay). The transfer
// content has no "MW" code and no 6+ digit number, so the SePay webhook
// ignores it and no points are credited - it's a plain donation.
const ACCOUNT_NO = process.env.NEXT_PUBLIC_SEPAY_ACCOUNT_NO || "99421112003";
const BANK_NAME = process.env.NEXT_PUBLIC_SEPAY_BANK_NAME || "TPB";
const BANK_LABEL = "TPBank";
const TRANSFER_CONTENT = "UNG HO CBH YOUTH ONLINE";

const QUICK_AMOUNTS = [20000, 50000, 100000, 200000];
const DEFAULT_AMOUNT = 50000;

// The user can hide the button; it comes back after this long.
const HIDE_KEY = "cbh_donate_hidden_until";
const HIDE_FOR_MS = 7 * 24 * 60 * 60 * 1000;

// Pages that already use the corners or need the full screen.
const HIDDEN_PREFIXES = ["/admin", "/chat", "/explore/games/", "/wallet", "/auth", "/egg", "/wrapped"];

function formatVnd(v) {
  return `${Number(v || 0).toLocaleString("vi-VN")}đ`;
}

export default function DonateButton() {
  const pathname = usePathname() || "/";
  const [mounted, setMounted] = useState(false);
  const [hidden, setHidden] = useState(false);
  const [inApp, setInApp] = useState(false);
  const [open, setOpen] = useState(false);
  const [amount, setAmount] = useState(DEFAULT_AMOUNT);
  const [copied, setCopied] = useState(null);
  // The chat widget opens in the same corner - step aside while it is open.
  const { isOpen: chatOpen } = useChatContext() || {};

  useEffect(() => {
    setMounted(true);
    setInApp(isInApp());
    try {
      const until = Number(localStorage.getItem(HIDE_KEY) || 0);
      if (until > Date.now()) setHidden(true);
    } catch (e) {}
  }, []);

  if (!mounted || hidden || inApp || chatOpen) return null;
  if (HIDDEN_PREFIXES.some((p) => pathname.startsWith(p))) return null;

  const hideForAWhile = (e) => {
    e.stopPropagation();
    setHidden(true);
    try {
      localStorage.setItem(HIDE_KEY, String(Date.now() + HIDE_FOR_MS));
    } catch (err) {}
  };

  const copy = (key, text) => {
    navigator.clipboard?.writeText(text);
    setCopied(key);
    message.success("Đã sao chép!");
    setTimeout(() => setCopied((k) => (k === key ? null : k)), 2000);
  };

  const validAmount = typeof amount === "number" && amount >= 1000;
  const qrUrl = `https://qr.sepay.vn/img?acc=${encodeURIComponent(ACCOUNT_NO)}&bank=${encodeURIComponent(
    BANK_NAME
  )}${validAmount ? `&amount=${amount}` : ""}&des=${encodeURIComponent(TRANSFER_CONTENT)}&template=compact`;

  return (
    <>
      <div
        className="group fixed right-4 z-40 transition-[bottom] duration-200"
        style={{ bottom: "calc(1rem + var(--bottom-cta-offset, 0px))" }}
      >
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label="Ủng hộ CBH Youth Online"
          className="flex h-11 min-w-[2.75rem] items-center justify-center rounded-full border border-gray-200 bg-white px-[11px] text-rose-500 shadow-lg transition-all duration-200 group-hover:pr-4 group-focus-within:pr-4 dark:border-neutral-600 dark:bg-neutral-700 dark:text-rose-400"
        >
          <Heart className="h-5 w-5 flex-shrink-0 fill-current" />
          <span className="ml-0 max-w-0 overflow-hidden whitespace-nowrap text-sm font-semibold text-gray-900 transition-all duration-200 group-hover:ml-2 group-hover:max-w-[120px] group-focus-within:ml-2 group-focus-within:max-w-[120px] dark:text-neutral-100">
            Ủng hộ
          </span>
        </button>
        <button
          type="button"
          onClick={hideForAWhile}
          aria-label="Ẩn nút ủng hộ"
          title="Ẩn trong 7 ngày"
          className="absolute -left-1.5 -top-1.5 hidden h-5 w-5 items-center justify-center rounded-full bg-gray-500 text-white transition-colors hover:bg-gray-700 group-hover:flex group-focus-within:flex dark:bg-neutral-500 dark:hover:bg-neutral-400"
        >
          <X className="h-3 w-3" />
        </button>
      </div>

      <Modal
        open={open}
        onCancel={() => setOpen(false)}
        footer={null}
        centered
        width={420}
        className="custom-modal"
        title={
          <span className="flex items-center gap-2">
            <Heart className="h-[18px] w-[18px] fill-current text-rose-500 dark:text-rose-400" />
            Ủng hộ CBH Youth Online
          </span>
        }
      >
        <div className="flex flex-col gap-4 pt-1">
          <p className="!mb-0 text-sm text-gray-700 dark:text-gray-300">
            CBH Youth Online do học sinh tự xây dựng và duy trì, không thu phí. Mỗi khoản ủng hộ giúp
            chúng mình trả tiền máy chủ, tên miền và phát triển thêm tính năng mới. Cảm ơn bạn rất
            nhiều! 💚
          </p>

          <div>
            <div className="flex flex-wrap gap-2 mb-2">
              {QUICK_AMOUNTS.map((v) => (
                <button
                  key={v}
                  type="button"
                  onClick={() => setAmount(v)}
                  className={`rounded-full border px-3 py-1 text-sm transition-colors ${
                    amount === v
                      ? "border-primary-500 bg-primary-500 text-white"
                      : "border-gray-300 text-gray-700 hover:border-primary-500 dark:border-neutral-500 dark:text-neutral-300"
                  }`}
                >
                  {formatVnd(v)}
                </button>
              ))}
            </div>
            <InputNumber
              min={1000}
              step={10000}
              value={amount}
              onChange={(v) => setAmount(typeof v === "number" ? Math.floor(v) : null)}
              formatter={(v) => `${v}`.replace(/\B(?=(\d{3})+(?!\d))/g, ".")}
              parser={(v) => (v || "").replace(/\D/g, "")}
              addonAfter="VNĐ"
              placeholder="Số tiền tuỳ ý"
              className="w-full"
            />
          </div>

          <div className="flex justify-center">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={qrUrl}
              alt="Mã QR chuyển khoản ủng hộ"
              width={220}
              height={220}
              className="media-loading h-[220px] w-[220px] rounded-xl border border-gray-200 bg-white object-contain dark:border-neutral-600"
            />
          </div>
          <p className="!-mt-2 !mb-0 text-center text-xs text-gray-500 dark:text-gray-400">
            Quét mã bằng ứng dụng ngân hàng bất kỳ
          </p>

          <div className="flex flex-col gap-2 rounded-xl border border-gray-200 bg-gray-50 p-3 text-sm dark:border-neutral-600 dark:bg-neutral-800">
            <InfoRow label="Ngân hàng" value={BANK_LABEL} />
            <InfoRow
              label="Số tài khoản"
              value={ACCOUNT_NO}
              copied={copied === "acc"}
              onCopy={() => copy("acc", ACCOUNT_NO)}
            />
            <InfoRow
              label="Nội dung"
              value={TRANSFER_CONTENT}
              copied={copied === "content"}
              onCopy={() => copy("content", TRANSFER_CONTENT)}
            />
          </div>

          <p className="!mb-0 text-xs text-gray-500 dark:text-gray-400">
            Khoản ủng hộ không được quy đổi thành điểm. Muốn nạp điểm, hãy dùng trang{" "}
            <Link
              href="/wallet/deposit"
              onClick={() => setOpen(false)}
              className="text-primary-500 hover:text-primary-600 dark:text-[#6bcf60] dark:hover:text-[#86dc7c]"
            >
              Nạp điểm
            </Link>
            .
          </p>
        </div>
      </Modal>
    </>
  );
}

function InfoRow({ label, value, onCopy, copied }) {
  return (
    <div className="flex items-center justify-between gap-2">
      <span className="flex-shrink-0 text-gray-500 dark:text-gray-400">{label}</span>
      <span className="flex min-w-0 items-center gap-1.5 text-right font-medium text-gray-900 dark:text-neutral-100">
        <span className="break-all">{value}</span>
        {onCopy && (
          <button
            type="button"
            onClick={onCopy}
            aria-label={`Sao chép ${label.toLowerCase()}`}
            className="flex-shrink-0 text-gray-400 transition-colors hover:text-primary-500 dark:text-neutral-400 dark:hover:text-[#6bcf60]"
          >
            {copied ? (
              <Check className="h-4 w-4 text-primary-500 dark:text-[#6bcf60]" />
            ) : (
              <Copy className="h-4 w-4" />
            )}
          </button>
        )}
      </span>
    </div>
  );
}
