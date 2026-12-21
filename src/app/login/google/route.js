import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { safeRedirectPath } from "@/utils/externalLink";
export const runtime = "nodejs";

function toBase64Url(obj) {
  try {
    return Buffer.from(JSON.stringify(obj)).toString("base64url");
  } catch {
    return "";
  }
}

export async function GET(request) {
  const url = new URL(request.url);
  const continueParam = safeRedirectPath(url.searchParams.get("continue"), "/");

  const clientId = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID;
  const redirectUri = process.env.NEXT_PUBLIC_GOOGLE_REDIRECT_URI;

  if (!clientId || !redirectUri) {
    const error = encodeURIComponent("Google OAuth chưa được cấu hình");
    return NextResponse.redirect(new URL(`/login?error=${error}`, url.origin));
  }

  const csrf = crypto.randomBytes(24).toString("base64url");
  const state = toBase64Url({ csrf, returnUrl: continueParam });

  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: "code",
    scope: "openid email profile",
    access_type: "offline",
    prompt: "consent",
    state,
  });

  const authorizeUrl = `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;
  const response = NextResponse.redirect(authorizeUrl);
  response.cookies.set("oauth_state", csrf, {
    path: "/",
    httpOnly: true,
    sameSite: "lax",
    secure: url.protocol === "https:",
    maxAge: 600,
  });
  return response;
}
