import { NextResponse } from "next/server";
import { cbhApiFetch, CbhApiError, extractTokenFromRequest } from "@/lib/mcp/client";
import {
  createAuthorizationCode,
  OAuthError,
  validateAuthorizeParams,
} from "@/lib/mcp/oauth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/oauth/approve?...
 * Validates the OAuth authorization query parameters for the /oauth/authorize consent page
 * without exposing server signing keys to the browser.
 */
export async function GET(request) {
  const sp = request.nextUrl.searchParams;
  try {
    const validated = validateAuthorizeParams({
      response_type: sp.get("response_type"),
      client_id: sp.get("client_id"),
      redirect_uri: sp.get("redirect_uri"),
      code_challenge: sp.get("code_challenge"),
      code_challenge_method: sp.get("code_challenge_method") || "S256",
      state: sp.get("state") || "",
      scope: sp.get("scope") || "",
    });

    return NextResponse.json(
      {
        valid: true,
        client_name: validated.client.client_name,
        redirect_uri: validated.redirect_uri,
        scopes: validated.scopes,
        scope: validated.scope,
        state: validated.state,
      },
      { status: 200, headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    if (err instanceof OAuthError) {
      return NextResponse.json(
        { valid: false, error: err.code, error_description: err.description },
        { status: err.status, headers: { "Cache-Control": "no-store" } }
      );
    }
    return NextResponse.json(
      { valid: false, error: "server_error", error_description: "Invalid authorization request." },
      { status: 400, headers: { "Cache-Control": "no-store" } }
    );
  }
}

/**
 * POST /api/oauth/approve
 * Called by the /oauth/authorize consent screen when the signed-in user approves or denies.
 */
export async function POST(request) {
  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "invalid_request", error_description: "Invalid JSON body." },
      { status: 400 }
    );
  }

  let validated;
  try {
    validated = validateAuthorizeParams(body);
  } catch (err) {
    if (err instanceof OAuthError) {
      return NextResponse.json(
        { error: err.code, error_description: err.description },
        { status: err.status }
      );
    }
    return NextResponse.json(
      { error: "invalid_request", error_description: "Invalid authorization parameters." },
      { status: 400 }
    );
  }

  const decision = body?.decision === "approve" ? "approve" : "deny";
  const callbackUrl = new URL(validated.redirect_uri);

  if (decision !== "approve") {
    callbackUrl.searchParams.set("error", "access_denied");
    callbackUrl.searchParams.set("error_description", "Người dùng đã từ chối cấp quyền.");
    if (validated.state) callbackUrl.searchParams.set("state", validated.state);
    return NextResponse.json(
      { redirect_url: callbackUrl.toString() },
      { status: 200, headers: { "Cache-Control": "no-store" } }
    );
  }

  const token = extractTokenFromRequest(request);
  if (!token) {
    return NextResponse.json(
      { error: "login_required", error_description: "Bạn cần đăng nhập để cấp quyền." },
      { status: 401, headers: { "Cache-Control": "no-store" } }
    );
  }

  // Verify the Sanctum token against the CBH Laravel API before minting an auth code
  let user;
  try {
    user = await cbhApiFetch("/user", { token });
  } catch (err) {
    const status = err instanceof CbhApiError && err.status === 401 ? 401 : 502;
    return NextResponse.json(
      {
        error: status === 401 ? "login_required" : "server_error",
        error_description:
          status === 401
            ? "Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại."
            : "Không thể xác minh tài khoản với máy chủ CBH.",
      },
      { status, headers: { "Cache-Control": "no-store" } }
    );
  }

  const code = createAuthorizationCode({
    token,
    client_id: validated.client_id,
    redirect_uri: validated.redirect_uri,
    code_challenge: validated.code_challenge,
    scope: validated.scope,
    user_id: user?.id ?? null,
    username: user?.username ?? null,
  });

  callbackUrl.searchParams.set("code", code);
  if (validated.state) {
    callbackUrl.searchParams.set("state", validated.state);
  }

  return NextResponse.json(
    { redirect_url: callbackUrl.toString() },
    { status: 200, headers: { "Cache-Control": "no-store" } }
  );
}
