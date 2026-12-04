import { NextResponse } from "next/server";
import {
  OAUTH_CORS_HEADERS,
  OAuthError,
  verifyAuthorizationCode,
} from "@/lib/mcp/oauth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const NO_STORE_HEADERS = {
  ...OAUTH_CORS_HEADERS,
  "Cache-Control": "no-store",
  Pragma: "no-cache",
};

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: OAUTH_CORS_HEADERS });
}

async function parseTokenBody(request) {
  const contentType = (request.headers.get("content-type") || "").toLowerCase();
  if (contentType.includes("application/json")) {
    return await request.json();
  }
  const text = await request.text();
  const params = new URLSearchParams(text);
  const obj = {};
  for (const [k, v] of params.entries()) {
    obj[k] = v;
  }
  return obj;
}

export async function POST(request) {
  let body;
  try {
    body = await parseTokenBody(request);
  } catch {
    return NextResponse.json(
      { error: "invalid_request", error_description: "Malformed token request body." },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const grantType = String(body?.grant_type || "");
  if (grantType !== "authorization_code") {
    return NextResponse.json(
      {
        error: "unsupported_grant_type",
        error_description: "Only grant_type=authorization_code is supported.",
      },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  try {
    const verified = verifyAuthorizationCode(body?.code, {
      client_id: body?.client_id ? String(body.client_id) : "",
      redirect_uri: body?.redirect_uri ? String(body.redirect_uri) : "",
      code_verifier: body?.code_verifier ? String(body.code_verifier) : "",
    });

    return NextResponse.json(
      {
        access_token: verified.token,
        token_type: "Bearer",
        scope: verified.scope,
      },
      { status: 200, headers: NO_STORE_HEADERS }
    );
  } catch (err) {
    if (err instanceof OAuthError) {
      return NextResponse.json(
        { error: err.code, error_description: err.description },
        { status: err.status, headers: NO_STORE_HEADERS }
      );
    }
    return NextResponse.json(
      { error: "server_error", error_description: "Failed to exchange authorization code." },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
