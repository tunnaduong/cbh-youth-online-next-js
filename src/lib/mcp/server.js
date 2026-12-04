import { CbhApiError } from "./client.js";
import { MCP_PROMPTS, MCP_TOOLS, PROMPT_MAP, TOOL_MAP } from "./tools.js";

export const MCP_SERVER_INFO = {
  name: "cbh-forum-mcp",
  version: "1.0.0",
};

export const SUPPORTED_PROTOCOL_VERSIONS = [
  "2025-06-18",
  "2025-03-26",
  "2024-11-05",
];

const SERVER_INSTRUCTIONS =
  "CBH Youth Online (chuyenbienhoa.com) Forum MCP Server. " +
  "Use `cbh_list_categories` to discover subforum IDs, `cbh_list_topics` / `cbh_search_forum` / `cbh_get_topic` to browse discussions, " +
  "`cbh_create_post` to publish Markdown posts, and `cbh_create_comment` to comment or reply. " +
  "Write tools require authentication via the `Authorization: Bearer <sanctum_token>` header (or `cbh_login`).";

function jsonRpcResult(id, result) {
  return {
    jsonrpc: "2.0",
    id,
    result,
  };
}

function jsonRpcError(id, code, message, data) {
  const err = { code, message };
  if (data !== undefined) err.data = data;
  return {
    jsonrpc: "2.0",
    id: id ?? null,
    error: err,
  };
}

function negotiateProtocolVersion(requested) {
  if (typeof requested === "string" && SUPPORTED_PROTOCOL_VERSIONS.includes(requested)) {
    return requested;
  }
  return SUPPORTED_PROTOCOL_VERSIONS[0];
}

function serializeToolList() {
  return MCP_TOOLS.map(({ name, description, inputSchema, annotations }) => ({
    name,
    description,
    inputSchema,
    annotations,
  }));
}

function serializePromptList() {
  return MCP_PROMPTS.map(({ name, description, arguments: promptArgs }) => ({
    name,
    description,
    arguments: promptArgs,
  }));
}

/**
 * Process a single JSON-RPC 2.0 message.
 * Returns `null` for notifications (messages without an `id`).
 */
export async function handleJsonRpcMessage(message, context) {
  if (!message || typeof message !== "object" || Array.isArray(message)) {
    return jsonRpcError(null, -32600, "Invalid Request: expected JSON-RPC object.");
  }

  const { jsonrpc, id, method, params } = message;
  const isNotification = id === undefined;

  if (jsonrpc !== "2.0" || typeof method !== "string" || !method) {
    if (isNotification) return null;
    return jsonRpcError(id, -32600, "Invalid Request: missing `jsonrpc: \"2.0\"` or `method`.");
  }

  // Notifications require no response body (caller returns 202 Accepted)
  if (method.startsWith("notifications/") || isNotification) {
    return null;
  }

  switch (method) {
    case "initialize": {
      const protocolVersion = negotiateProtocolVersion(params?.protocolVersion);
      return jsonRpcResult(id, {
        protocolVersion,
        capabilities: {
          tools: { listChanged: false },
          prompts: { listChanged: false },
        },
        serverInfo: MCP_SERVER_INFO,
        instructions: SERVER_INSTRUCTIONS,
      });
    }

    case "ping": {
      return jsonRpcResult(id, {});
    }

    case "tools/list": {
      return jsonRpcResult(id, {
        tools: serializeToolList(),
      });
    }

    case "tools/call": {
      const toolName = params?.name;
      const toolArgs = params?.arguments && typeof params.arguments === "object" ? params.arguments : {};

      if (typeof toolName !== "string" || !toolName) {
        return jsonRpcError(id, -32602, "Invalid params: `name` is required.");
      }

      const tool = TOOL_MAP.get(toolName);
      if (!tool) {
        return jsonRpcError(id, -32602, `Unknown tool: ${toolName}`);
      }

      try {
        const result = await tool.handler(toolArgs, context);
        return jsonRpcResult(id, {
          content: [
            {
              type: "text",
              text: JSON.stringify(result, null, 2),
            },
          ],
          isError: false,
        });
      } catch (err) {
        const payload =
          err instanceof CbhApiError
            ? {
                error: err.message,
                status: err.status,
                details: err.data,
              }
            : {
                error: err?.message || "Unexpected error while executing tool.",
              };

        return jsonRpcResult(id, {
          content: [
            {
              type: "text",
              text: JSON.stringify(payload, null, 2),
            },
          ],
          isError: true,
        });
      }
    }

    case "prompts/list": {
      return jsonRpcResult(id, {
        prompts: serializePromptList(),
      });
    }

    case "prompts/get": {
      const promptName = params?.name;
      const prompt = PROMPT_MAP.get(promptName);
      if (!prompt) {
        return jsonRpcError(id, -32602, `Unknown prompt: ${promptName}`);
      }
      return jsonRpcResult(id, {
        description: prompt.description,
        messages: prompt.buildMessages(params?.arguments || {}),
      });
    }

    case "resources/list": {
      return jsonRpcResult(id, { resources: [] });
    }

    case "resources/templates/list": {
      return jsonRpcResult(id, { resourceTemplates: [] });
    }

    default: {
      return jsonRpcError(id, -32601, `Method not found: ${method}`);
    }
  }
}

export function getServerDiscoveryInfo(endpointUrl) {
  const origin = endpointUrl.replace(/\/api\/mcp$/, "");
  return {
    name: MCP_SERVER_INFO.name,
    version: MCP_SERVER_INFO.version,
    protocol: "Model Context Protocol (Streamable HTTP, JSON-RPC 2.0)",
    supportedProtocolVersions: SUPPORTED_PROTOCOL_VERSIONS,
    endpoint: endpointUrl,
    authentication: {
      oauth2: {
        protectedResourceMetadata: `${origin}/.well-known/oauth-protected-resource`,
        authorizationServerMetadata: `${origin}/.well-known/oauth-authorization-server`,
        authorizationEndpoint: `${origin}/oauth/authorize`,
        tokenEndpoint: `${origin}/api/oauth/token`,
        registrationEndpoint: `${origin}/api/oauth/register`,
        pkce: "S256",
      },
      bearerHeader: "Authorization: Bearer <sanctum_token>",
      alternateHeader: "X-CBH-Token: <sanctum_token>",
    },
    tools: MCP_TOOLS.map((t) => ({ name: t.name, description: t.description })),
    claudeCodeQuickstart: `claude mcp add --transport http cbh-forum ${endpointUrl}`,
  };
}
