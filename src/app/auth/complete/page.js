"use client";

import { useEffect, useMemo, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { useRouter } from "@bprogress/next/app";
import { useAuthContext } from "@/contexts/Support";
import { safeRedirectPath } from "@/utils/externalLink";
import { setAuthCookie } from "@/utils/cookies";

function getCookie(name) {
  if (typeof document === "undefined") return "";
  const match = document.cookie.match(new RegExp(`(?:^|; )${name}=([^;]*)`));
  return match ? decodeURIComponent(match[1]) : "";
}

function decodeBase64UrlToJson(base64url) {
  try {
    let base64 = base64url.replace(/-/g, "+").replace(/_/g, "/");
    while (base64.length % 4 !== 0) base64 += "=";
    const jsonStr =
      typeof atob === "function"
        ? atob(base64)
        : Buffer.from(base64, "base64").toString("utf8");
    return JSON.parse(jsonStr);
  } catch (e) {
    return null;
  }
}

function AuthCompleteContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { setUserToken, setCurrentUser } = useAuthContext();

  const token = getCookie("auth_token") || searchParams.get("token");
  const userEncoded = getCookie("oauth_user") || searchParams.get("user");
  const returnUrl = safeRedirectPath(searchParams.get("continue"), "/");

  const user = useMemo(
    () => (userEncoded ? decodeBase64UrlToJson(userEncoded) : null),
    [userEncoded]
  );

  useEffect(() => {
    if (typeof document !== "undefined") {
      document.cookie =
        "oauth_user=; Max-Age=0; path=/; SameSite=Lax;" +
        (location.protocol === "https:" ? " Secure;" : "");
    }
    if (token && user) {
      setUserToken(token);
      setAuthCookie(token);
      setCurrentUser(user);
      router.replace(returnUrl);
    }
  }, [token, user, router, setUserToken, setCurrentUser, returnUrl]);

  return null;
}

export default function AuthCompletePage() {
  return (
    <Suspense fallback={null}>
      <AuthCompleteContent />
    </Suspense>
  );
}
