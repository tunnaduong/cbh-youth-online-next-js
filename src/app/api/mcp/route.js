import { NextResponse } from "next/server";
import { extractTokenFromRequest, getWebBaseUrl } from "@/lib/mcp/client";
import {
  getServerDiscoveryInfo,
  handleJsonRpcMessage,
  SUPPORTED_PROTOCOL_VERSIONS,
} from "@/lib/mcp/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS",
  "Access-Control-Allow-Headers":
    "Content-Type, Accept, Authorization, X-CBH-Token, Mcp-Session-Id, MCP-Protocol-Version",
  "Access-Control-Expose-Headers": "Mcp-Session-Id, MCP-Protocol-Version",
};

function withCors(headers = {}) {
  return {
    ...CORS_HEADERS,
    "Cache-Control": "no-store",
    ...headers,
  };
}

export async function OPTIONS() {
  return new NextResponse(null, {
    status: 204,
    headers: withCors(),
  });
}

export async function GET(request) {
  const accept = (request.headers.get("accept") || "").toLowerCase();
  // Per MCP Streamable HTTP spec, a stateless server without an inbound SSE stream
  // returns 405 Method Not Allowed when a client requests an SSE stream via GET.
  if (accept.includes("text/event-stream") && !accept.includes("application/json")) {
    return new NextResponse("Method Not Allowed: use POST for Streamable HTTP MCP requests.", {
      status: 405,
      headers: withCors({ Allow: "POST, DELETE, OPTIONS" }),
    });
  }

  const endpointUrl = `${getWebBaseUrl()}/api/mcp`;
  return NextResponse.json(getServerDiscoveryInfo(endpointUrl), {
    status: 200,
    headers: withCors(),
  });
}

export async function DELETE() {
  return NextResponse.json({ ok: true }, { status: 200, headers: withCors() });
}

export async function POST(request) {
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

  const context = {
    token: extractTokenFromRequest(request),
  };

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
