import { NextResponse } from "next/server";
import { extractTokenFromRequest } from "@/lib/mcp/client";
import {
  buildWwwAuthenticateHeader,
  getCanonicalOrigin,
} from "@/lib/mcp/oauth";
import {
  getServerDiscoveryInfo,
  handleJsonRpcMessage,
  SUPPORTED_PROTOCOL_VERSIONS,
} from "@/lib/mcp/server";
import { callRequiresOAuthChallenge } from "@/lib/mcp/tools";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS",
  "Access-Control-Allow-Headers":
    "Content-Type, Accept, Authorization, X-CBH-Token, Mcp-Session-Id, MCP-Protocol-Version",
  "Access-Control-Expose-Headers":
    "Mcp-Session-Id, MCP-Protocol-Version, WWW-Authenticate",
};

function withCors(headers = {}) {
  return {
    ...CORS_HEADERS,
    "Cache-Control": "no-store",
    ...headers,
  };
}

function unauthorizedResponse(request) {
  return NextResponse.json(
    {
      error: "unauthorized",
      error_description:
        "Authentication required. Authenticate via OAuth, pass Authorization: Bearer <token>, or call cbh_login and pass auth_token.",
    },
    {
      status: 401,
      headers: withCors({
        "WWW-Authenticate": buildWwwAuthenticateHeader(request),
      }),
    }
  );
}

function messageNeedsOAuthChallenge(message, headerToken) {
  if (!message || typeof message !== "object") return false;
  if (message.method !== "tools/call") return false;
  const toolName = message.params?.name;
  const toolArgs = message.params?.arguments;
  return callRequiresOAuthChallenge(toolName, toolArgs, headerToken);
}

export async function OPTIONS() {
  return new NextResponse(null, {
    status: 204,
    headers: withCors(),
  });
}

export async function GET(request) {
  const accept = (request.headers.get("accept") || "").toLowerCase();
  const wantsSse =
    accept.includes("text/event-stream") && !accept.includes("application/json");
  const strictAuth = request.nextUrl.searchParams.get("auth") === "required";

  if (wantsSse) {
    if (strictAuth && !extractTokenFromRequest(request)) {
      return unauthorizedResponse(request);
    }
    // Per MCP Streamable HTTP spec, a stateless server without an inbound SSE stream
    // returns 405 Method Not Allowed when a client opens an SSE stream via GET.
    return new NextResponse(
      "Method Not Allowed: use POST for Streamable HTTP MCP requests.",
      {
        status: 405,
        headers: withCors({ Allow: "POST, DELETE, OPTIONS" }),
      }
    );
  }

  const endpointUrl = `${getCanonicalOrigin(request)}/api/mcp`;
  return NextResponse.json(getServerDiscoveryInfo(endpointUrl), {
    status: 200,
    headers: withCors(),
  });
}

export async function DELETE() {
  return NextResponse.json({ ok: true }, { status: 200, headers: withCors() });
}

export async function POST(request) {
  const token = extractTokenFromRequest(request);
  const strictAuth = request.nextUrl.searchParams.get("auth") === "required";

  // Optional strict OAuth mode (?auth=required): immediately challenge on initialize
  if (strictAuth && !token) {
    return unauthorizedResponse(request);
  }

  let payload;
  try {
    payload = await request.json();
  } catch {
    return NextResponse.json(
      {
        jsonrpc: "2.0",
        id: null,
        error: { code: -32700, message: "Parse error: invalid JSON body." },
      },
      { status: 400, headers: withCors() }
    );
  }

  // Allow initialize, tools/list, read tools, cbh_login, and any tools/call carrying
  // `arguments.auth_token` (so LLMs can rotate multiple accounts via cbh_login without
  // failing at the HTTP transport layer). Only return HTTP 401 + WWW-Authenticate when
  // an auth-required write tool is called with neither a header token nor `auth_token`.
  if (!token) {
    const messages = Array.isArray(payload) ? payload : [payload];
    if (messages.some((msg) => messageNeedsOAuthChallenge(msg, token))) {
      return unauthorizedResponse(request);
    }
  }

  const context = { token };

  const protocolHeader =
    request.headers.get("mcp-protocol-version") || SUPPORTED_PROTOCOL_VERSIONS[0];
  const responseHeaders = withCors({
    "MCP-Protocol-Version": SUPPORTED_PROTOCOL_VERSIONS.includes(protocolHeader)
      ? protocolHeader
      : SUPPORTED_PROTOCOL_VERSIONS[0],
  });

  // JSON-RPC batch support
  if (Array.isArray(payload)) {
    if (payload.length === 0) {
      return NextResponse.json(
        {
          jsonrpc: "2.0",
          id: null,
          error: { code: -32600, message: "Invalid Request: empty batch." },
        },
        { status: 400, headers: responseHeaders }
      );
    }

    const responses = (
      await Promise.all(payload.map((msg) => handleJsonRpcMessage(msg, context)))
    ).filter(Boolean);

    if (responses.length === 0) {
      return new NextResponse(null, { status: 202, headers: responseHeaders });
    }

    return NextResponse.json(responses, { status: 200, headers: responseHeaders });
  }

  const response = await handleJsonRpcMessage(payload, context);
  if (response === null) {
    return new NextResponse(null, { status: 202, headers: responseHeaders });
  }

  return NextResponse.json(response, { status: 200, headers: responseHeaders });
}
