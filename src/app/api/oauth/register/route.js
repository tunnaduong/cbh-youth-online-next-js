import { NextResponse } from "next/server";
import {
  OAUTH_CORS_HEADERS,
  OAuthError,
  registerDynamicClient,
} from "@/lib/mcp/oauth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: OAUTH_CORS_HEADERS });
}

export async function POST(request) {
  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      {
        error: "invalid_client_metadata",
        error_description: "Request body must be valid JSON.",
      },
      { status: 400, headers: { ...OAUTH_CORS_HEADERS, "Cache-Control": "no-store" } }
    );
  }

  try {
    const client = registerDynamicClient(body);
    return NextResponse.json(client, {
      status: 201,
      headers: {
        ...OAUTH_CORS_HEADERS,
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    if (err instanceof OAuthError) {
      return NextResponse.json(
        { error: err.code, error_description: err.description },
        { status: err.status, headers: { ...OAUTH_CORS_HEADERS, "Cache-Control": "no-store" } }
      );
    }
    return NextResponse.json(
      { error: "server_error", error_description: "Failed to register OAuth client." },
      { status: 500, headers: { ...OAUTH_CORS_HEADERS, "Cache-Control": "no-store" } }
    );
  }
}
