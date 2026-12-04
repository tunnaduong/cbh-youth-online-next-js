import { NextResponse } from "next/server";
import { buildAuthorizationServerMetadata, OAUTH_CORS_HEADERS } from "@/lib/mcp/oauth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: OAUTH_CORS_HEADERS });
}

export async function GET(request) {
  return NextResponse.json(buildAuthorizationServerMetadata(request), {
    status: 200,
    headers: {
      ...OAUTH_CORS_HEADERS,
      "Cache-Control": "no-store",
    },
  });
}
