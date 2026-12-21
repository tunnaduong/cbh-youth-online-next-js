"use client";

import { useEffect, useMemo, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Button, message } from "antd";
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  MessageSquarePlus,
  ShieldCheck,
  UserCheck,
} from "lucide-react";
import { useAuthContext } from "@/contexts/Support";
import { getTokenFromAnywhere } from "@/utils/cookies";

const SCOPE_DESCRIPTIONS = {
  "forum:read": {
    icon: BookOpen,
    title: "Đọc nội dung diễn đàn",
    description: "Xem danh sách chuyên mục, bài viết, bình luận và tìm kiếm trên diễn đàn.",
  },
  "forum:write": {
    icon: MessageSquarePlus,
    title: "Đăng bài viết & bình luận",
    description: "Đăng bài mới, bình luận, trả lời, chỉnh sửa, xóa và vote bằng tài khoản của bạn.",
  },
};

export default function AuthorizeClient() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { currentUser, userToken, loggedIn, authLoading } = useAuthContext();

  const oauthParams = useMemo(
    () => ({
      response_type: searchParams.get("response_type") || "",
      client_id: searchParams.get("client_id") || "",
      redirect_uri: searchParams.get("redirect_uri") || "",
      code_challenge: searchParams.get("code_challenge") || "",
      code_challenge_method: searchParams.get("code_challenge_method") || "S256",
      state: searchParams.get("state") || "",
      scope: searchParams.get("scope") || "",
    }),
    [searchParams]
  );

  const [checking, setChecking] = useState(true);
  const [oauthInfo, setOauthInfo] = useState(null);
  const [validationError, setValidationError] = useState(null);
  const [submitting, setSubmitting] = useState(null); // "approve" | "deny" | null

  const currentAuthorizePath = useMemo(() => {
    const qs = searchParams.toString();
    return qs ? `/oauth/authorize?${qs}` : "/oauth/authorize";
  }, [searchParams]);

  // 1. Validate OAuth params against server (verifies signed client_id & redirect_uri)
  useEffect(() => {
    let cancelled = false;
    const qs = searchParams.toString();

    if (!oauthParams.client_id || !oauthParams.redirect_uri) {
      setValidationError(
        "Thiếu tham số ủy quyền OAuth (client_id hoặc redirect_uri). Hãy bắt đầu kết nối từ ứng dụng MCP (như Claude Code)."
      );
      setChecking(false);
      return;
    }

    setChecking(true);
    setValidationError(null);

    fetch(`/api/oauth/approve?${qs}`, { cache: "no-store" })
      .then((res) => res.json().then((data) => ({ ok: res.ok, data })))
      .then(({ ok, data }) => {
        if (cancelled) return;
        if (!ok || !data?.valid) {
          setValidationError(
            data?.error_description || "Yêu cầu cấp quyền OAuth không hợp lệ."
          );
          setOauthInfo(null);
        } else {
          setOauthInfo(data);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setValidationError("Không thể kiểm tra yêu cầu ủy quyền. Hãy tải lại trang.");
        }
      })
      .finally(() => {
        if (!cancelled) setChecking(false);
      });

    return () => {
      cancelled = true;
    };
  }, [searchParams, oauthParams.client_id, oauthParams.redirect_uri]);

  // 2. If params are valid and user is not logged in, redirect to /login?continue=...
  useEffect(() => {
    if (checking || authLoading || validationError || !oauthInfo) return;
    const token = userToken || getTokenFromAnywhere();
    if (!loggedIn && !token) {
      router.replace(`/login?continue=${encodeURIComponent(currentAuthorizePath)}`);
    }
  }, [checking, authLoading, validationError, oauthInfo, loggedIn, userToken, router, currentAuthorizePath]);

  const handleDecision = async (decision) => {
    setSubmitting(decision);
    try {
      const token = userToken || getTokenFromAnywhere();
      const headers = { "Content-Type": "application/json" };
      if (token) {
        headers.Authorization = `Bearer ${token}`;
      }

      const res = await fetch("/api/oauth/approve", {
        method: "POST",
        headers,
        body: JSON.stringify({
          ...oauthParams,
          decision,
        }),
      });
      const data = await res.json();

      if (res.status === 401) {
        message.warning(data?.error_description || "Phiên đăng nhập đã hết hạn.");
        router.replace(`/login?continue=${encodeURIComponent(currentAuthorizePath)}`);
        return;
      }

      if (!res.ok || !data?.redirect_url) {
        message.error(data?.error_description || "Có lỗi xảy ra khi xử lý yêu cầu.");
        setSubmitting(null);
        return;
      }

      window.location.href = data.redirect_url;
    } catch {
      message.error("Không thể kết nối máy chủ. Vui lòng thử lại.");
      setSubmitting(null);
    }
  };

  const displayName =
    currentUser?.profile_name || currentUser?.profile?.profile_name || currentUser?.username || "Thành viên CBH";
  const username = currentUser?.username || "";
  const avatarUrl =
    currentUser?.avatar_url ||
    (username
      ? `${process.env.NEXT_PUBLIC_API_URL || "https://api.chuyenbienhoa.com"}/v1.0/users/${encodeURIComponent(username)}/avatar`
      : null);
  const emailVerified = currentUser ? Boolean(currentUser.email_verified_at) : true;

  if (checking || (authLoading && !validationError)) {
    return (
      <div className="flex min-h-screen items-center justify-center px-4 py-10">
        <div className="w-full max-w-md rounded-2xl border border-[#EBEFEA] bg-white p-6 text-center shadow-[0_1px_3px_rgba(16,24,40,0.04)] dark:border-neutral-600 dark:!bg-[var(--main-white)]">
          <p className="text-sm text-gray-500 dark:text-neutral-400">
            Đang kiểm tra yêu cầu cấp quyền...
          </p>
        </div>
      </div>
    );
  }

  if (validationError) {
    return (
      <div className="flex min-h-screen items-center justify-center px-4 py-10">
        <div className="w-full max-w-md rounded-2xl border border-[#EBEFEA] bg-white p-6 shadow-[0_1px_3px_rgba(16,24,40,0.04)] dark:border-neutral-600 dark:!bg-[var(--main-white)]">
          <div className="mb-4 flex items-center gap-3">
            <div className="flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-full bg-red-50 dark:bg-red-900/30">
              <AlertTriangle className="h-5 w-5 text-red-500 dark:text-red-400" />
            </div>
            <div className="min-w-0">
              <h1 className="text-lg font-semibold text-gray-900 dark:text-white">
                Yêu cầu không hợp lệ
              </h1>
              <p className="text-xs text-gray-500 dark:text-neutral-400">
                CBH Youth Online OAuth
              </p>
            </div>
          </div>
          <p className="mb-5 text-sm text-gray-700 dark:text-gray-300">{validationError}</p>
          <Link
            href="/"
            className="inline-flex h-10 w-full items-center justify-center rounded-xl bg-primary-500 px-4 text-sm font-semibold !text-white shadow-sm transition-colors hover:bg-primary-600"
          >
            Về trang chủ
          </Link>
        </div>
      </div>
    );
  }

  const scopes = oauthInfo?.scopes?.length ? oauthInfo.scopes : ["forum:read", "forum:write"];

  return (
    <div className="flex min-h-screen items-center justify-center px-3 py-8 sm:px-4">
      <div className="w-full max-w-md rounded-2xl border border-[#EBEFEA] bg-white p-5 shadow-[0_1px_3px_rgba(16,24,40,0.04)] sm:p-6 dark:border-neutral-600 dark:!bg-[var(--main-white)]">
        {/* Header */}
        <div className="flex flex-col items-center text-center">
          <div className="mb-3 flex items-center gap-3">
            <Image
              src="/images/logo.png"
              alt="CBH Youth Online"
              width={44}
              height={44}
              className="rounded-xl"
            />
            <div className="flex h-9 w-9 items-center justify-center rounded-full bg-primary-50 dark:bg-[#2b3a2a]">
              <ShieldCheck className="h-5 w-5 text-primary-500 dark:text-[#6bcf60]" />
            </div>
          </div>
          <h1 className="text-xl font-bold text-gray-900 dark:text-white">
            Cấp quyền kết nối
          </h1>
          <p className="mt-1.5 text-sm text-gray-600 dark:text-neutral-300">
            <span className="font-semibold text-gray-900 dark:text-white">
              {oauthInfo?.client_name || "MCP Client"}
            </span>{" "}
            muốn truy cập tài khoản CBH Youth Online của bạn.
          </p>
          {oauthInfo?.redirect_uri && (
            <p className="mt-1.5 max-w-full break-all rounded-lg bg-gray-100 px-2.5 py-1 text-xs text-gray-600 dark:bg-neutral-800 dark:text-neutral-300">
              Chuyển hướng về:{" "}
              <span className="font-mono font-medium text-gray-900 dark:text-white">
                {(() => {
                  try {
                    const u = new URL(oauthInfo.redirect_uri);
                    return u.origin && u.origin !== "null" ? `${u.origin}${u.pathname}` : oauthInfo.redirect_uri;
                  } catch {
                    return oauthInfo.redirect_uri;
                  }
                })()}
              </span>
            </p>
          )}
        </div>

        {/* Active account */}
        <div className="mt-5 flex items-center justify-between gap-3 rounded-xl border border-gray-200 bg-gray-50 p-3 dark:border-neutral-600 dark:bg-neutral-800">
          <div className="flex min-w-0 items-center gap-3">
            {avatarUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={avatarUrl}
                alt=""
                className="h-10 w-10 flex-shrink-0 rounded-full border border-gray-200 bg-gray-200 object-cover dark:border-neutral-600 dark:bg-neutral-600"
              />
            ) : (
              <div className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-full bg-gray-200 dark:bg-neutral-600">
                <UserCheck className="h-5 w-5 text-gray-500 dark:text-neutral-300" />
              </div>
            )}
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-gray-900 dark:text-white">
                {displayName}
              </p>
              {username && (
                <p className="truncate text-xs text-gray-500 dark:text-neutral-400">
                  @{username}
                </p>
              )}
            </div>
          </div>
          <Link
            href={`/login?continue=${encodeURIComponent(currentAuthorizePath)}`}
            className="flex-shrink-0 text-xs font-medium text-primary-500 hover:text-primary-600 dark:text-[#6bcf60] dark:hover:text-[#86dc7c]"
          >
            Đổi tài khoản
          </Link>
        </div>

        {!emailVerified && (
          <div className="mt-3 flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-700 dark:border-amber-700/60 dark:bg-amber-900/20 dark:text-amber-300">
            <AlertTriangle className="mt-0.5 h-4 w-4 flex-shrink-0" />
            <span>
              Tài khoản của bạn chưa xác minh email. Bạn vẫn có thể kết nối nhưng cần xác minh email để đăng bài viết mới.
            </span>
          </div>
        )}

        {/* Requested permissions */}
        <div className="mt-5">
          <h2 className="text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-neutral-400">
            Quyền được yêu cầu
          </h2>
          <ul className="mt-2.5 space-y-2.5">
            {scopes.map((scopeKey) => {
              const meta = SCOPE_DESCRIPTIONS[scopeKey] || {
                icon: CheckCircle2,
                title: scopeKey,
                description: "Truy cập diễn đàn CBH Youth Online.",
              };
              const Icon = meta.icon;
              return (
                <li
                  key={scopeKey}
                  className="flex items-start gap-3 rounded-xl border border-gray-200 bg-white p-3 dark:border-neutral-600 dark:bg-neutral-700/50"
                >
                  <div className="mt-0.5 flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-lg bg-primary-50 dark:bg-[#2b3a2a]">
                    <Icon className="h-4 w-4 text-primary-500 dark:text-[#6bcf60]" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-gray-900 dark:text-white">
                      {meta.title}
                    </p>
                    <p className="mt-0.5 text-xs text-gray-500 dark:text-neutral-400">
                      {meta.description}
                    </p>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>

        {/* Actions */}
        <div className="mt-6 flex flex-col-reverse gap-2.5 sm:flex-row">
          <Button
            block
            size="large"
            disabled={submitting !== null}
            loading={submitting === "deny"}
            onClick={() => handleDecision("deny")}
          >
            Từ chối
          </Button>
          <Button
            type="primary"
            block
            size="large"
            disabled={submitting !== null}
            loading={submitting === "approve"}
            onClick={() => handleDecision("approve")}
          >
            Cho phép truy cập
          </Button>
        </div>

        <p className="mt-4 text-center text-xs text-gray-400 dark:text-neutral-400">
          Bạn có thể thu hồi phiên đăng nhập bất cứ lúc nào trong{" "}
          <Link
            href="/settings"
            className="text-primary-500 hover:text-primary-600 dark:text-[#6bcf60]"
          >
            Cài đặt tài khoản
          </Link>
          .
        </p>
      </div>
    </div>
  );
}
