import crypto from "node:crypto";
import { NextResponse } from "next/server";

export function verifyOAuthStateCsrf(request, parsedState) {
  const cookieCsrf = request.cookies.get("oauth_state")?.value || "";
  const stateCsrf = typeof parsedState?.csrf === "string" ? parsedState.csrf : "";
  if (!cookieCsrf || !stateCsrf) {
    return false;
  }
  const bufCookie = Buffer.from(cookieCsrf, "utf8");
  const bufState = Buffer.from(stateCsrf, "utf8");
  if (bufCookie.length !== bufState.length) {
    return false;
  }
  return crypto.timingSafeEqual(bufCookie, bufState);
}

export function clearOAuthStateCookie(response, isHttps) {
  response.cookies.set("oauth_state", "", {
    path: "/",
    httpOnly: true,
    sameSite: "lax",
    secure: isHttps,
    maxAge: 0,
  });
}

export function redirectWithOAuthError(url, messageText, debugPayload) {
  const isHttps = url.protocol === "https:";
  const response = NextResponse.redirect(new URL("/login", url.origin));
  clearOAuthStateCookie(response, isHttps);
  response.cookies.set("oauth_error", messageText, {
    path: "/",
    httpOnly: false,
    sameSite: "lax",
    secure: isHttps,
    maxAge: 60,
  });
  if (debugPayload) {
    response.cookies.set(
      "oauth_debug",
      Buffer.from(JSON.stringify(debugPayload)).toString("base64url"),
      {
        path: "/",
        httpOnly: false,
        sameSite: "lax",
        secure: isHttps,
        maxAge: 60,
      }
    );
  }
  return response;
}
