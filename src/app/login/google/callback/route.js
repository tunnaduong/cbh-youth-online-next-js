import { NextResponse } from "next/server";
import { postServer } from "../../../../utils/serverFetch";
import { clientHeadersFromUserAgent } from "../../../../utils/clientInfo";
import { safeRedirectPath } from "../../../../utils/externalLink";
import {
  clearOAuthStateCookie,
  redirectWithOAuthError,
  verifyOAuthStateCsrf,
} from "../../../../utils/oauthServer";

export const runtime = "nodejs";

function fromBase64Url(input) {
  try {
    const json = Buffer.from(input || "", "base64url").toString("utf8");
    return JSON.parse(json);
  } catch {
    return {};
  }
}

export async function GET(request) {
  const url = new URL(request.url);
  const isHttps = url.protocol === "https:";
  const code = url.searchParams.get("code");
  const stateParam = url.searchParams.get("state");
  const state = fromBase64Url(stateParam);
  const returnUrl = safeRedirectPath(state?.returnUrl, "/");

  if (!verifyOAuthStateCsrf(request, state)) {
    return redirectWithOAuthError(
      url,
      "Phiên đăng nhập Google không hợp lệ hoặc đã hết hạn (CSRF). Vui lòng thử lại.",
      { provider: "google", step: "invalid_state" }
    );
  }

  const clientId = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  const redirectUri = process.env.NEXT_PUBLIC_GOOGLE_REDIRECT_URI;

  if (!code) {
    return redirectWithOAuthError(url, "Thiếu mã xác thực từ Google", {
      provider: "google",
      step: "no_code",
      details: {},
    });
  }

  if (!clientId || !clientSecret || !redirectUri) {
    return redirectWithOAuthError(url, "Google OAuth chưa được cấu hình", {
      provider: "google",
      step: "config_missing",
      details: {
        NEXT_PUBLIC_GOOGLE_CLIENT_ID: !!clientId,
        GOOGLE_CLIENT_SECRET: !!clientSecret,
        NEXT_PUBLIC_GOOGLE_REDIRECT_URI: !!redirectUri,
      },
    });
  }

  try {
    const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: redirectUri,
        grant_type: "authorization_code",
        code,
      }),
      cache: "no-store",
    });

    if (!tokenRes.ok) {
      const msg = await tokenRes.text();
      console.error("Google token error:", msg);
      const redirect = NextResponse.redirect(new URL(`/login`, url.origin));
      redirect.cookies.set(
        "oauth_error",
        "Không lấy được access token Google",
        {
          path: "/",
          httpOnly: false,
          sameSite: "lax",
          secure: true,
          maxAge: 60,
        }
      );
      redirect.cookies.set(
        "oauth_debug",
        Buffer.from(
          JSON.stringify({
            provider: "google",
            step: "exchange_code",
            details: { status: tokenRes.status, body: msg?.slice(0, 500) },
          })
        ).toString("base64url"),
        {
          path: "/",
          httpOnly: false,
          sameSite: "lax",
          secure: true,
          maxAge: 60,
        }
      );
      return redirect;
    }

    const tokenJson = await tokenRes.json();
    const accessToken = tokenJson.access_token;
    const idToken = tokenJson.id_token;

    const profileRes = await fetch(
      "https://openidconnect.googleapis.com/v1/userinfo",
      {
        headers: {
          Authorization: `Bearer ${accessToken}`,
        },
        cache: "no-store",
      }
    );
    if (!profileRes.ok) {
      const msg = await profileRes.text();
      console.error("Google profile error:", msg);
      const redirect = NextResponse.redirect(new URL(`/login`, url.origin));
      redirect.cookies.set(
        "oauth_error",
        "Không lấy được thông tin người dùng Google",
        {
          path: "/",
          httpOnly: false,
          sameSite: "lax",
          secure: true,
          maxAge: 60,
        }
      );
      redirect.cookies.set(
        "oauth_debug",
        Buffer.from(
          JSON.stringify({
            provider: "google",
            step: "fetch_profile",
            details: { status: profileRes.status, body: msg?.slice(0, 500) },
          })
        ).toString("base64url"),
        {
          path: "/",
          httpOnly: false,
          sameSite: "lax",
          secure: true,
          maxAge: 60,
        }
      );
      return redirect;
    }

    const profile = await profileRes.json();

    // Call cbh-api to login/register with provider
    let apiResponse;
    try {
      apiResponse = await postServer("/v1.0/login/oauth", {
        provider: "google",
        accessToken,
        idToken,
        profile,
        // Lets a device the user chose to remember skip the two-factor step
        device_token: request.cookies.get("tf_device")?.value || undefined,
      }, {
        // This call comes from the server, so pass the browser's details along
        // for the "logged-in devices" list and the new-device login email.
        headers: clientHeadersFromUserAgent(
          request.headers.get("user-agent") || ""
        ),
      });
    } catch (err) {
      const redirect = NextResponse.redirect(new URL(`/login`, url.origin));
      redirect.cookies.set("oauth_error", "Đăng nhập bằng Google thất bại", {
        path: "/",
        httpOnly: false,
        sameSite: "lax",
        secure: true,
        maxAge: 60,
      });
      redirect.cookies.set(
        "oauth_debug",
        Buffer.from(
          JSON.stringify({
            provider: "google",
            step: "call_api",
            details: { message: err?.message },
          })
        ).toString("base64url"),
        {
          path: "/",
          httpOnly: false,
          sameSite: "lax",
          secure: true,
          maxAge: 60,
        }
      );
      return redirect;
    }

    // The account has two-factor on, so the API issued no token yet. Hand
    // the pending challenge to the login page, which asks for the code and
    // finishes the login from there.
    if (apiResponse?.two_factor_required) {
      const loginUrl = new URL("/login", url.origin);
      loginUrl.searchParams.set("continue", returnUrl);
      const redirect = NextResponse.redirect(loginUrl);
      redirect.cookies.set(
        "two_factor_challenge",
        Buffer.from(
          JSON.stringify({
            challenge_token: apiResponse.challenge_token,
            method: apiResponse.method,
            methods: apiResponse.methods,
            email: apiResponse.email,
            email_sent: apiResponse.email_sent,
          })
        ).toString("base64url"),
        {
          path: "/",
          httpOnly: false,
          sameSite: "lax",
          secure: true,
          maxAge: 600,
        }
      );
      return redirect;
    }

    const appAccessToken = apiResponse?.accessToken || apiResponse?.token || "";
    const appRefreshToken = apiResponse?.refreshToken || "";
    const appUser = apiResponse?.user || null;

    // Pass tokens strictly in response cookies, never in the URL query string.
    const setTokenUrl = new URL("/auth/set-token", url.origin);
    setTokenUrl.searchParams.set("return", returnUrl);

    const redirect = NextResponse.redirect(setTokenUrl);
    clearOAuthStateCookie(redirect, isHttps);

    if (appAccessToken) {
      redirect.cookies.set("auth_token", appAccessToken, {
        path: "/",
        httpOnly: false,
        sameSite: "lax",
        secure: isHttps,
        maxAge: 60 * 60 * 24 * 7,
      });
    }
    if (appRefreshToken) {
      redirect.cookies.set("refresh_token", appRefreshToken, {
        path: "/",
        httpOnly: false,
        sameSite: "lax",
        secure: isHttps,
        maxAge: 60 * 60 * 24 * 30,
      });
    }
    if (appUser) {
      redirect.cookies.set(
        "oauth_user",
        Buffer.from(JSON.stringify(appUser)).toString("base64url"),
        {
          path: "/",
          httpOnly: false,
          sameSite: "lax",
          secure: isHttps,
          maxAge: 60,
        }
      );
    }

    return redirect;
  } catch (e) {
    console.error(e);
    const redirect = NextResponse.redirect(new URL(`/login`, url.origin));
    redirect.cookies.set(
      "oauth_error",
      "Đăng nhập Google gặp lỗi không xác định",
      {
        path: "/",
        httpOnly: false,
        sameSite: "lax",
        secure: true,
        maxAge: 60,
      }
    );
    redirect.cookies.set(
      "oauth_debug",
      Buffer.from(
        JSON.stringify({
          provider: "google",
          step: "unknown",
          details: { message: e?.message },
        })
      ).toString("base64url"),
      {
        path: "/",
        httpOnly: false,
        sameSite: "lax",
        secure: true,
        maxAge: 60,
      }
    );
    return redirect;
  }
}
