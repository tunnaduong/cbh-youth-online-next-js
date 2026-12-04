import {
  buildInlineDocumentForUpload,
  buildTopicUrl,
  cbhApiFetch,
  downloadAvatarForUpload,
  downloadDocumentForUpload,
  downloadPostImageForUpload,
  getApiBaseUrl,
  stripHtml,
} from "./client.js";

const AUTH_TOKEN_PARAM = {
  type: "string",
  description:
    "Optional Sanctum bearer token override. Omit if Authorization: Bearer <token> header is already configured on the MCP client.",
};

function resolveToken(args, context) {
  const fromArg = typeof args?.auth_token === "string" ? args.auth_token.trim() : "";
  return fromArg || context.token || null;
}

function requireToken(args, context) {
  const token = resolveToken(args, context);
  if (!token) {
    throw new Error(
      "Authentication required. Configure `Authorization: Bearer <token>` on your MCP server connection, or call `cbh_login` first and pass `auth_token`."
    );
  }
  return token;
}

function requirePositiveInt(value, fieldName) {
  const num = Number(value);
  if (!Number.isInteger(num) || num <= 0) {
    throw new Error(`\`${fieldName}\` must be a positive integer.`);
  }
  return num;
}

function summarizeTopic(topic) {
  if (!topic || typeof topic !== "object") return topic;
  const rawContent = topic.description || topic.content || "";
  const plain = stripHtml(rawContent);
  return {
    id: topic.id,
    title: topic.title,
    url: buildTopicUrl(topic),
    subforum_id: topic.subforum_id ?? topic.subforum?.id ?? null,
    subforum_name: topic.subforum?.name ?? null,
    author: topic.author
      ? {
          id: topic.author.id ?? null,
          username: topic.author.username ?? null,
          profile_name: topic.author.profile_name ?? null,
          verified: Boolean(topic.author.verified),
        }
      : null,
    anonymous: Boolean(topic.anonymous),
    privacy: topic.privacy ?? "public",
    time: topic.time ?? topic.created_at ?? null,
    views: topic.views ?? topic.views_count ?? 0,
    comments_count: topic.comments_count ?? (typeof topic.comments === "number" ? topic.comments : Array.isArray(topic.comments) ? topic.comments.length : 0),
    votes_count: Array.isArray(topic.votes)
      ? topic.votes.reduce((sum, v) => sum + Number(v.vote_value || 0), 0)
      : topic.votes_count ?? 0,
    excerpt: plain.length > 400 ? `${plain.slice(0, 400)}…` : plain,
  };
}

function summarizeComment(comment) {
  if (!comment || typeof comment !== "object") return comment;
  const raw = comment.content || comment.comment || "";
  const result = {
    id: comment.id,
    author: comment.author
      ? {
          id: comment.author.id ?? null,
          username: comment.author.username ?? null,
          profile_name: comment.author.profile_name ?? null,
        }
      : null,
    is_anonymous: Boolean(comment.is_anonymous),
    content: stripHtml(raw),
    created_at: comment.created_at ?? null,
    votes_count: Array.isArray(comment.votes)
      ? comment.votes.reduce((sum, v) => sum + Number(v.vote_value || 0), 0)
      : 0,
  };
  if (Array.isArray(comment.replies) && comment.replies.length > 0) {
    result.replies = comment.replies.map(summarizeComment);
  }
  return result;
}

function normalizeUrlList(arrayVal, singleVal) {
  const list = [];
  if (Array.isArray(arrayVal)) {
    for (const item of arrayVal) {
      if (item) list.push(item);
    }
  } else if (typeof arrayVal === "string" && arrayVal.trim()) {
    list.push(arrayVal.trim());
  }
  if (typeof singleVal === "string" && singleVal.trim()) {
    list.push(singleVal.trim());
  } else if (singleVal && typeof singleVal === "object" && singleVal.url) {
    list.push(singleVal);
  }
  return list;
}

export const MCP_TOOLS = [
  {
    name: "cbh_get_me",
    description:
      "Get the currently authenticated CBH Youth Online user profile (id, username, email, role, points, verification status). Use to verify authentication before posting or commenting.",
    inputSchema: {
      type: "object",
      properties: {
        auth_token: AUTH_TOKEN_PARAM,
      },
      additionalProperties: false,
    },
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    },
    async handler(args, context) {
      const token = requireToken(args, context);
      return cbhApiFetch("/user", { token });
    },
  },
  {
    name: "cbh_login",
    description:
      "Sign in to CBH Youth Online with username/email and password to obtain a Sanctum bearer token. Note: prefer configuring `Authorization: Bearer <token>` in your MCP client headers instead of sending passwords in chat.",
    inputSchema: {
      type: "object",
      properties: {
        username: {
          type: "string",
          description: "Username or email address of the CBH forum account.",
        },
        password: {
          type: "string",
          description: "Account password.",
        },
      },
      required: ["username", "password"],
      additionalProperties: false,
    },
    annotations: {
      readOnlyHint: false,
      destructiveHint: false,
      idempotentHint: false,
      openWorldHint: true,
    },
    async handler(args) {
      const username = String(args?.username || "").trim();
      const password = String(args?.password || "");
      if (!username || !password) {
        throw new Error("`username` and `password` are required.");
      }

      const data = await cbhApiFetch("/login", {
        method: "POST",
        body: { username, password },
      });

      if (data?.two_factor_required) {
        return {
          two_factor_required: true,
          message:
            "Account has two-factor authentication enabled. Please obtain a Sanctum token from your signed-in browser (`auth_token` cookie) and configure it in the MCP `Authorization: Bearer <token>` header.",
        };
      }

      return {
        token: data?.token || data?.access_token || null,
        user: data?.user || null,
        hint: "Pass this token in the `Authorization: Bearer <token>` header of your MCP client, or as the `auth_token` argument to write tools.",
      };
    },
  },
  {
    name: "cbh_create_account",
    description:
      "Create a new CBH Youth Online user account, optionally with an avatar downloaded from a public image URL (`avatar_url`) and stored in the CBH API CDN. Supports two modes: (1) `admin` (default when `email` is omitted, requires admin/teacher staff token): calls `POST /v1.0/admin/users` to create an immediately email-verified account (`<username>@tunnaduong.com`) with optional auto-generated password; (2) `register` (when `email` is provided or `mode='register'`): calls public `POST /v1.0/register` (requires `email` and `password` >= 6 chars) and uploads the avatar to `/v1.0/users/{username}/avatar`. Set `login_after_create: true` in admin mode to also return a Sanctum token for the new account.",
    inputSchema: {
      type: "object",
      properties: {
        username: {
          type: "string",
          minLength: 3,
          maxLength: 21,
          pattern: "^[a-zA-Z0-9_.-]+$",
          description:
            "Username (3-21 chars, ASCII letters/digits/underscore/dot/hyphen only, cannot be 'all').",
        },
        name: {
          type: "string",
          maxLength: 255,
          description: "Display name (`profile_name`) shown on the forum.",
        },
        password: {
          type: "string",
          minLength: 6,
          maxLength: 255,
          description:
            "Password (min 6 chars). Required for `register` mode; optional for `admin` mode (server generates a 12-char password if omitted).",
        },
        email: {
          type: "string",
          format: "email",
          description:
            "Email address. Provide to use public `register` mode; omit to use staff `admin` mode (`<username>@tunnaduong.com`, auto-verified).",
        },
        avatar_url: {
          type: "string",
          format: "uri",
          description:
            "Optional public http(s) URL of an avatar image (JPG, PNG, WebP, GIF, etc.). The MCP server downloads, normalizes, and uploads it into the CBH API CDN.",
        },
        mode: {
          type: "string",
          enum: ["auto", "admin", "register"],
          default: "auto",
          description:
            "Creation mode: `auto` (uses `register` if `email` is provided, else `admin`), `admin` (staff-only, auto-verified), or `register` (public sign-up).",
        },
        login_after_create: {
          type: "boolean",
          default: false,
          description:
            "If true in `admin` mode, also sign in as the newly created account and return its Sanctum bearer `token`.",
        },
        auth_token: AUTH_TOKEN_PARAM,
      },
      required: ["username", "name"],
      additionalProperties: false,
    },
    annotations: {
      readOnlyHint: false,
      destructiveHint: false,
      idempotentHint: false,
      openWorldHint: true,
    },
    async handler(args, context) {
      const username = String(args?.username || "").trim();
      const name = String(args?.name || "").trim();
      const password = typeof args?.password === "string" ? args.password : "";
      const email = typeof args?.email === "string" ? args.email.trim() : "";
      const avatarUrl = typeof args?.avatar_url === "string" ? args.avatar_url.trim() : "";
      const requestedMode = args?.mode || "auto";

      if (!username || username.length < 3 || username.length > 21) {
        throw new Error("`username` must be 3-21 characters.");
      }
      if (!/^[a-zA-Z0-9_.-]+$/.test(username)) {
        throw new Error("`username` may only contain letters, numbers, `_`, `.`, and `-`.");
      }
      if (username.toLowerCase() === "all") {
        throw new Error("`username` cannot be `all`.");
      }
      if (!name) {
        throw new Error("`name` is required.");
      }

      const useRegister =
        requestedMode === "register" || (requestedMode === "auto" && Boolean(email));

      if (useRegister) {
        if (!email) {
          throw new Error("`email` is required for `register` mode.");
        }
        if (!password || password.length < 6) {
          throw new Error("`password` (at least 6 characters) is required for `register` mode.");
        }
      } else {
        requireToken(args, context);
        if (password && password.length < 6) {
          throw new Error("`password` must be at least 6 characters when provided.");
        }
      }

      // Download and validate avatar image before creating the account so a broken
      // URL fails fast without leaving an avatar-less account behind.
      const avatarFile = avatarUrl ? await downloadAvatarForUpload(avatarUrl) : null;
      const cdnAvatarUrl = `${getApiBaseUrl()}/v1.0/users/${encodeURIComponent(username)}/avatar`;

      if (useRegister) {
        const data = await cbhApiFetch("/register", {
          method: "POST",
          body: { username, name, email, password },
        });

        const newToken = data?.token || data?.access_token || null;
        let avatarUploaded = false;
        let avatarError = null;

        if (avatarFile && newToken) {
          try {
            const form = new FormData();
            form.append("avatar", avatarFile.blob, avatarFile.filename);
            await cbhApiFetch(`/users/${encodeURIComponent(username)}/avatar`, {
              method: "POST",
              token: newToken,
              body: form,
            });
            avatarUploaded = true;
          } catch (err) {
            avatarError = err?.message || "Failed to upload avatar to CBH CDN.";
          }
        }

        return {
          success: true,
          mode: "register",
          user: data?.user || { username, email, profile_name: name },
          token: newToken,
          email_verified: false,
          avatar_uploaded: avatarUploaded,
          avatar_url: avatarUploaded ? cdnAvatarUrl : null,
          ...(avatarError ? { avatar_error: avatarError } : {}),
          message:
            data?.message ||
            "Đã đăng ký tài khoản. Cần xác minh email trước khi đăng bài viết mới.",
        };
      }

      const token = requireToken(args, context);
      let body;
      if (avatarFile) {
        const form = new FormData();
        form.append("username", username);
        form.append("name", name);
        if (password) form.append("password", password);
        form.append("avatar", avatarFile.blob, avatarFile.filename);
        body = form;
      } else {
        body = { username, name };
        if (password) body.password = password;
      }

      const data = await cbhApiFetch("/admin/users", {
        method: "POST",
        token,
        body,
      });

      const effectivePassword = password || data?.password || null;
      const result = {
        success: true,
        mode: "admin",
        user: data?.user || { username, profile_name: name },
        password: data?.password ?? null,
        email_verified: true,
        avatar_uploaded: Boolean(avatarFile),
        avatar_url: avatarFile ? cdnAvatarUrl : null,
        message: data?.message || `Đã tạo tài khoản @${username}.`,
      };

      if (args?.login_after_create && effectivePassword) {
        const loginData = await cbhApiFetch("/login", {
          method: "POST",
          body: { username, password: effectivePassword },
        });
        result.token = loginData?.token || loginData?.access_token || null;
      }

      return result;
    },
  },
  {
    name: "cbh_list_categories",
    description:
      "List all CBH forum main categories and their subforums (with `id` and `name`). Call this before `cbh_create_post` to choose the right `subforum_id`.",
    inputSchema: {
      type: "object",
      properties: {
        auth_token: AUTH_TOKEN_PARAM,
      },
      additionalProperties: false,
    },
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    },
    async handler(args, context) {
      const token = resolveToken(args, context);
      const data = await cbhApiFetch("/forum-data", { token });
      return {
        main_categories: data?.main_categories || [],
      };
    },
  },
  {
    name: "cbh_list_topics",
    description:
      "List recent forum posts (topics) on CBH Youth Online, either across the whole forum or filtered by a specific `subforum_id`.",
    inputSchema: {
      type: "object",
      properties: {
        subforum_id: {
          type: "integer",
          description: "Optional subforum ID from `cbh_list_categories`. Omit to list latest posts across the forum.",
        },
        page: {
          type: "integer",
          minimum: 1,
          default: 1,
          description: "Page number (default: 1).",
        },
        auth_token: AUTH_TOKEN_PARAM,
      },
      additionalProperties: false,
    },
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    },
    async handler(args, context) {
      const token = resolveToken(args, context);
      const page = args?.page ? requirePositiveInt(args.page, "page") : 1;

      if (args?.subforum_id !== undefined && args?.subforum_id !== null) {
        const subforumId = requirePositiveInt(args.subforum_id, "subforum_id");
        const data = await cbhApiFetch(`/forum/subforums/${subforumId}/topics`, {
          token,
          query: { page },
        });
        const items = Array.isArray(data?.topics)
          ? data.topics
          : Array.isArray(data?.data)
            ? data.data
            : [];
        return {
          subforum: data?.subforum || { id: subforumId },
          page,
          count: items.length,
          topics: items.map(summarizeTopic),
        };
      }

      const data = await cbhApiFetch("/topics", {
        token,
        query: { page },
      });
      const items = Array.isArray(data?.data) ? data.data : [];
      return {
        current_page: data?.current_page ?? page,
        last_page: data?.last_page ?? null,
        total: data?.total ?? items.length,
        topics: items.map(summarizeTopic),
      };
    },
  },
  {
    name: "cbh_search_forum",
    description:
      "Search CBH Youth Online for posts, users, or hashtags.",
    inputSchema: {
      type: "object",
      properties: {
        query: {
          type: "string",
          description: "Search keyword or hashtag (without # when type='hashtag').",
        },
        type: {
          type: "string",
          enum: ["all", "posts", "users", "hashtag"],
          default: "posts",
          description: "Result type to search (default: posts).",
        },
        limit: {
          type: "integer",
          minimum: 1,
          maximum: 50,
          default: 10,
          description: "Maximum number of results (1-50, default: 10).",
        },
        auth_token: AUTH_TOKEN_PARAM,
      },
      required: ["query"],
      additionalProperties: false,
    },
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    },
    async handler(args, context) {
      const query = String(args?.query || "").trim();
      if (!query) {
        throw new Error("`query` is required.");
      }
      const type = args?.type || "posts";
      const limit = args?.limit ? Math.min(50, Math.max(1, Number(args.limit))) : 10;
      const token = resolveToken(args, context);

      return cbhApiFetch("/search", {
        token,
        query: { query, type, limit },
      });
    },
  },
  {
    name: "cbh_get_topic",
    description:
      "Read a specific CBH forum post (topic) by ID, including its full content, metadata, and comments.",
    inputSchema: {
      type: "object",
      properties: {
        topic_id: {
          type: "integer",
          description: "Numeric ID of the forum post (topic).",
        },
        include_comments: {
          type: "boolean",
          default: true,
          description: "Whether to include comments in the response (default: true).",
        },
        auth_token: AUTH_TOKEN_PARAM,
      },
      required: ["topic_id"],
      additionalProperties: false,
    },
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    },
    async handler(args, context) {
      const topicId = requirePositiveInt(args?.topic_id, "topic_id");
      const token = resolveToken(args, context);
      const data = await cbhApiFetch(`/topics/${topicId}`, { token });
      const topic = data?.post || data?.topic || data?.data || data;

      const result = {
        id: topic?.id ?? topicId,
        title: topic?.title ?? null,
        url: buildTopicUrl(topic),
        subforum_id: topic?.subforum_id ?? topic?.subforum?.id ?? null,
        subforum_name: topic?.subforum?.name ?? null,
        author: topic?.author || null,
        anonymous: Boolean(topic?.anonymous),
        privacy: topic?.privacy ?? "public",
        created_at: topic?.created_at ?? topic?.time ?? null,
        views: topic?.views ?? topic?.views_count ?? 0,
        content_markdown: topic?.description ?? null,
        content_text: stripHtml(topic?.content || topic?.description || ""),
        image_urls: topic?.image_urls || [],
        document_urls: topic?.document_urls || [],
        images: topic?.images || [],
        documents: topic?.documents || [],
        votes_count: Array.isArray(topic?.votes)
          ? topic.votes.reduce((sum, v) => sum + Number(v.vote_value || 0), 0)
          : 0,
      };

      if (args?.include_comments !== false) {
        const comments = Array.isArray(topic?.comments) ? topic.comments : [];
        result.comments_count = comments.length;
        result.comments = comments.map(summarizeComment);
      }

      return result;
    },
  },
  {
    name: "cbh_get_comments",
    description: "Get the list of comments on a specific CBH forum post.",
    inputSchema: {
      type: "object",
      properties: {
        topic_id: {
          type: "integer",
          description: "Numeric ID of the forum post (topic).",
        },
        auth_token: AUTH_TOKEN_PARAM,
      },
      required: ["topic_id"],
      additionalProperties: false,
    },
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    },
    async handler(args, context) {
      const topicId = requirePositiveInt(args?.topic_id, "topic_id");
      const token = resolveToken(args, context);
      const data = await cbhApiFetch(`/topics/${topicId}/comments`, { token });
      const list = Array.isArray(data) ? data : Array.isArray(data?.data) ? data.data : [];
      return {
        topic_id: topicId,
        count: list.length,
        comments: list.map(summarizeComment),
      };
    },
  },
  {
    name: "cbh_create_post",
    description:
      "Create and publish a new forum post (topic) on CBH Youth Online. Supports Markdown in `description` (headings, lists, tables, code blocks, `||spoiler||`, `@username` mentions, `#hashtags`), plus optional image attachments (`image_urls`) and document attachments (`document_urls` or inline `documents` in `.pdf`, `.doc`, `.docx`, `.txt`). All external files are downloaded and uploaded into the CBH API CDN. Requires a verified email account.",
    inputSchema: {
      type: "object",
      properties: {
        title: {
          type: "string",
          maxLength: 255,
          description: "Post title (max 255 characters).",
        },
        description: {
          type: "string",
          description: "Post body in Markdown.",
        },
        subforum_id: {
          type: "integer",
          description:
            "Optional subforum ID (call `cbh_list_categories` first to find the appropriate subforum).",
        },
        privacy: {
          type: "string",
          enum: ["public", "followers", "private"],
          default: "public",
          description: "Visibility of the post (default: public).",
        },
        anonymous: {
          type: "boolean",
          default: false,
          description: "Whether to publish anonymously (default: false).",
        },
        image_url: {
          type: "string",
          format: "uri",
          description:
            "Optional single public http(s) image URL to attach (convenience alias for `image_urls`).",
        },
        image_urls: {
          type: "array",
          maxItems: 10,
          items: { type: "string", format: "uri" },
          description:
            "Optional list of public http(s) image URLs (JPG, PNG, WebP, GIF, AVIF, max 10 MB each, max 10 images) to attach to the post.",
        },
        document_url: {
          type: "string",
          format: "uri",
          description:
            "Optional single public http(s) document URL (.pdf, .doc, .docx, .txt) to attach (convenience alias for `document_urls`).",
        },
        document_urls: {
          type: "array",
          maxItems: 5,
          items: {
            oneOf: [
              { type: "string", format: "uri" },
              {
                type: "object",
                properties: {
                  url: { type: "string", format: "uri" },
                  filename: {
                    type: "string",
                    description: "Optional filename with extension (.pdf, .doc, .docx, .txt).",
                  },
                },
                required: ["url"],
                additionalProperties: false,
              },
            ],
          },
          description:
            "Optional list of public http(s) document URLs (.pdf, .doc, .docx, .txt, max 25 MB each, max 5 files) to attach to the post.",
        },
        documents: {
          type: "array",
          maxItems: 5,
          items: {
            type: "object",
            properties: {
              filename: {
                type: "string",
                description: "Filename ending in .pdf, .doc, .docx, or .txt.",
              },
              content: {
                type: "string",
                description: "File contents (plain UTF-8 text for .txt, or base64 for binary files).",
              },
              encoding: {
                type: "string",
                enum: ["utf8", "base64"],
                default: "utf8",
                description: "Encoding of `content`: `utf8` (default) or `base64`.",
              },
            },
            required: ["filename", "content"],
            additionalProperties: false,
          },
          description:
            "Optional inline document attachments generated directly by the LLM (e.g. .txt notes in utf8, or .pdf/.docx in base64).",
        },
        cdn_image_id: {
          type: "string",
          description: "Optional comma-separated pre-uploaded CDN image IDs.",
        },
        cdn_document_id: {
          type: "string",
          description: "Optional comma-separated pre-uploaded CDN document IDs.",
        },
        auth_token: AUTH_TOKEN_PARAM,
      },
      required: ["title", "description"],
      additionalProperties: false,
    },
    annotations: {
      readOnlyHint: false,
      destructiveHint: false,
      idempotentHint: false,
      openWorldHint: true,
    },
    async handler(args, context) {
      const token = requireToken(args, context);
      const title = String(args?.title || "").trim();
      const description = String(args?.description || "").trim();

      if (!title) throw new Error("`title` is required.");
      if (title.length > 255) throw new Error("`title` must be at most 255 characters.");
      if (!description) throw new Error("`description` is required.");

      const imageUrls = normalizeUrlList(args?.image_urls, args?.image_url);
      const docUrls = normalizeUrlList(args?.document_urls, args?.document_url);
      const inlineDocs = Array.isArray(args?.documents) ? args.documents.filter(Boolean) : [];

      if (imageUrls.length > 10) {
        throw new Error("At most 10 images can be attached per post.");
      }
      if (docUrls.length + inlineDocs.length > 5) {
        throw new Error("At most 5 document files can be attached per post.");
      }

      const subforumId =
        args?.subforum_id !== undefined && args?.subforum_id !== null
          ? requirePositiveInt(args.subforum_id, "subforum_id")
          : null;

      const hasFiles = imageUrls.length > 0 || docUrls.length > 0 || inlineDocs.length > 0;
      let body;

      if (hasFiles) {
        const [downloadedImages, downloadedDocs] = await Promise.all([
          Promise.all(imageUrls.map((u, idx) => downloadPostImageForUpload(u, idx))),
          Promise.all(docUrls.map((d, idx) => downloadDocumentForUpload(d, idx))),
        ]);
        const builtInlineDocs = inlineDocs.map((d, idx) => buildInlineDocumentForUpload(d, idx));
        const allDocs = [...downloadedDocs, ...builtInlineDocs];

        const form = new FormData();
        form.append("title", title);
        form.append("description", description);
        form.append("visibility", "0");
        form.append("privacy", args?.privacy || "public");
        form.append("anonymous", args?.anonymous ? "1" : "0");
        if (subforumId !== null) {
          form.append("subforum_id", String(subforumId));
        }
        for (const img of downloadedImages) {
          form.append("image_files[]", img.blob, img.filename);
        }
        for (const doc of allDocs) {
          form.append("document_files[]", doc.blob, doc.filename);
        }
        if (args?.cdn_image_id && downloadedImages.length === 0) {
          form.append("cdn_image_id", String(args.cdn_image_id));
        }
        if (args?.cdn_document_id && allDocs.length === 0) {
          form.append("cdn_document_id", String(args.cdn_document_id));
        }
        body = form;
      } else {
        body = {
          title,
          description,
          visibility: 0,
          privacy: args?.privacy || "public",
          anonymous: Boolean(args?.anonymous),
        };
        if (subforumId !== null) body.subforum_id = subforumId;
        if (args?.cdn_image_id) body.cdn_image_id = String(args.cdn_image_id);
        if (args?.cdn_document_id) body.cdn_document_id = String(args.cdn_document_id);
      }

      const data = await cbhApiFetch("/topics", {
        method: "POST",
        token,
        body,
      });

      const topic = data?.post || data?.topic || data?.data || data;
      return {
        success: true,
        id: topic?.id ?? null,
        title: topic?.title ?? title,
        url: buildTopicUrl(topic),
        image_urls: topic?.image_urls || [],
        document_urls: topic?.document_urls || [],
        moderation: data?.moderation ?? topic?.moderation ?? null,
        message: data?.message || "Đăng bài viết thành công.",
      };
    },
  },
  {
    name: "cbh_update_post",
    description:
      "Update an existing CBH forum post you own (or as staff/admin). Can edit `title`/`description`/`subforum_id`/`privacy` AND/OR attach images (`image_urls`) and documents (`document_urls`, `documents`) after the post was created — all external URLs are downloaded and saved into the CBH API CDN. `title` and `description` are optional: if omitted, existing values are preserved automatically. By default new images/documents are appended to existing ones; set `replace_images: true` or `replace_documents: true` to replace them.",
    inputSchema: {
      type: "object",
      properties: {
        topic_id: {
          type: "integer",
          description: "Numeric ID of the post to edit.",
        },
        title: {
          type: "string",
          maxLength: 255,
          description: "Optional updated post title (omit to keep current title).",
        },
        description: {
          type: "string",
          description: "Optional updated post body in Markdown (omit to keep current body).",
        },
        subforum_id: {
          type: "integer",
          description: "Optional new subforum ID.",
        },
        privacy: {
          type: "string",
          enum: ["public", "followers", "private"],
          description: "Optional updated privacy setting.",
        },
        anonymous: {
          type: "boolean",
          description: "Optional anonymous flag.",
        },
        image_url: {
          type: "string",
          format: "uri",
          description:
            "Optional single public http(s) image URL to download and save to the CBH API CDN (alias for `image_urls`).",
        },
        image_urls: {
          type: "array",
          maxItems: 10,
          items: { type: "string", format: "uri" },
          description:
            "Optional list of public http(s) image URLs to download and save to the CBH API CDN as attachments on this post.",
        },
        document_url: {
          type: "string",
          format: "uri",
          description:
            "Optional single public http(s) document URL (.pdf, .doc, .docx, .txt) to save to the CBH API CDN (alias for `document_urls`).",
        },
        document_urls: {
          type: "array",
          maxItems: 5,
          items: {
            oneOf: [
              { type: "string", format: "uri" },
              {
                type: "object",
                properties: {
                  url: { type: "string", format: "uri" },
                  filename: {
                    type: "string",
                    description: "Optional filename with extension (.pdf, .doc, .docx, .txt).",
                  },
                },
                required: ["url"],
                additionalProperties: false,
              },
            ],
          },
          description:
            "Optional list of public http(s) document URLs (.pdf, .doc, .docx, .txt) to download and save to the CBH API CDN.",
        },
        documents: {
          type: "array",
          maxItems: 5,
          items: {
            type: "object",
            properties: {
              filename: {
                type: "string",
                description: "Filename ending in .pdf, .doc, .docx, or .txt.",
              },
              content: {
                type: "string",
                description: "File contents (plain UTF-8 text for .txt, or base64 for binary files).",
              },
              encoding: {
                type: "string",
                enum: ["utf8", "base64"],
                default: "utf8",
                description: "Encoding of `content`: `utf8` (default) or `base64`.",
              },
            },
            required: ["filename", "content"],
            additionalProperties: false,
          },
          description: "Optional inline document attachments (.pdf, .doc, .docx, .txt).",
        },
        replace_images: {
          type: "boolean",
          default: false,
          description:
            "If true, replaces existing post images instead of appending (default: false, keeps existing images).",
        },
        replace_documents: {
          type: "boolean",
          default: false,
          description:
            "If true, replaces existing post documents instead of appending (default: false, keeps existing documents).",
        },
        kept_image_ids: {
          type: "string",
          description:
            "Optional comma-separated existing CDN image IDs to keep (advanced; overrides `replace_images`).",
        },
        kept_document_ids: {
          type: "string",
          description:
            "Optional comma-separated existing CDN document IDs to keep (advanced; overrides `replace_documents`).",
        },
        auth_token: AUTH_TOKEN_PARAM,
      },
      required: ["topic_id"],
      additionalProperties: false,
    },
    annotations: {
      readOnlyHint: false,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    },
    async handler(args, context) {
      const token = requireToken(args, context);
      const topicId = requirePositiveInt(args?.topic_id, "topic_id");

      let title = typeof args?.title === "string" ? args.title.trim() : "";
      let description = typeof args?.description === "string" ? args.description.trim() : "";
      let existingTopic = null;

      if (!title || !description) {
        const fetched = await cbhApiFetch(`/topics/${topicId}`, { token });
        existingTopic = fetched?.post || fetched?.topic || fetched?.data || fetched;
        if (!title) title = String(existingTopic?.title || "").trim();
        if (!description) {
          description = String(
            existingTopic?.description || stripHtml(existingTopic?.content || "") || ""
          ).trim();
        }
      }

      if (!title) throw new Error("`title` is required (could not read existing title).");
      if (title.length > 255) throw new Error("`title` must be at most 255 characters.");
      if (!description) {
        throw new Error("`description` is required (could not read existing description).");
      }

      const imageUrls = normalizeUrlList(args?.image_urls, args?.image_url);
      const docUrls = normalizeUrlList(args?.document_urls, args?.document_url);
      const inlineDocs = Array.isArray(args?.documents) ? args.documents.filter(Boolean) : [];

      if (imageUrls.length > 10) {
        throw new Error("At most 10 images can be attached per request.");
      }
      if (docUrls.length + inlineDocs.length > 5) {
        throw new Error("At most 5 document files can be attached per request.");
      }

      const subforumId =
        args?.subforum_id !== undefined && args?.subforum_id !== null
          ? requirePositiveInt(args.subforum_id, "subforum_id")
          : null;

      const hasFiles = imageUrls.length > 0 || docUrls.length > 0 || inlineDocs.length > 0;
      let data;

      if (hasFiles) {
        const [downloadedImages, downloadedDocs] = await Promise.all([
          Promise.all(imageUrls.map((u, idx) => downloadPostImageForUpload(u, idx))),
          Promise.all(docUrls.map((d, idx) => downloadDocumentForUpload(d, idx))),
        ]);
        const builtInlineDocs = inlineDocs.map((d, idx) => buildInlineDocumentForUpload(d, idx));
        const allDocs = [...downloadedDocs, ...builtInlineDocs];

        const form = new FormData();
        // PHP does not parse multipart/form-data on native PUT; use Laravel _method spoofing.
        form.append("_method", "PUT");
        form.append("title", title);
        form.append("description", description);
        if (subforumId !== null) form.append("subforum_id", String(subforumId));
        if (args?.privacy) form.append("privacy", args.privacy);
        if (typeof args?.anonymous === "boolean") {
          form.append("anonymous", args.anonymous ? "1" : "0");
        }

        if (typeof args?.kept_image_ids === "string") {
          form.append("kept_image_ids", args.kept_image_ids);
        } else if (args?.replace_images === true) {
          form.append("kept_image_ids", "");
        }

        if (typeof args?.kept_document_ids === "string") {
          form.append("kept_document_ids", args.kept_document_ids);
        } else if (args?.replace_documents === true) {
          form.append("kept_document_ids", "");
        }

        for (const img of downloadedImages) {
          form.append("image_files[]", img.blob, img.filename);
        }
        for (const doc of allDocs) {
          form.append("document_files[]", doc.blob, doc.filename);
        }

        data = await cbhApiFetch(`/topics/${topicId}`, {
          method: "POST",
          token,
          body: form,
        });
      } else {
        const payload = { title, description };
        if (subforumId !== null) payload.subforum_id = subforumId;
        if (args?.privacy) payload.privacy = args.privacy;
        if (typeof args?.anonymous === "boolean") payload.anonymous = args.anonymous;
        if (typeof args?.kept_image_ids === "string") {
          payload.kept_image_ids = args.kept_image_ids;
        } else if (args?.replace_images === true) {
          payload.kept_image_ids = "";
        }
        if (typeof args?.kept_document_ids === "string") {
          payload.kept_document_ids = args.kept_document_ids;
        } else if (args?.replace_documents === true) {
          payload.kept_document_ids = "";
        }

        data = await cbhApiFetch(`/topics/${topicId}`, {
          method: "PUT",
          token,
          body: payload,
        });
      }

      const topic = data?.data || data?.post || data?.topic || data;
      return {
        success: true,
        id: topic?.id ?? topicId,
        title: topic?.title ?? title,
        url: buildTopicUrl(topic),
        image_urls: topic?.image_urls || [],
        document_urls: topic?.document_urls || [],
        moderation: data?.moderation ?? null,
        message: data?.message || "Cập nhật bài viết thành công.",
      };
    },
  },
  {
    name: "cbh_delete_post",
    description: "Delete a CBH forum post you own (or as staff/admin).",
    inputSchema: {
      type: "object",
      properties: {
        topic_id: {
          type: "integer",
          description: "Numeric ID of the post to delete.",
        },
        auth_token: AUTH_TOKEN_PARAM,
      },
      required: ["topic_id"],
      additionalProperties: false,
    },
    annotations: {
      readOnlyHint: false,
      destructiveHint: true,
      idempotentHint: true,
      openWorldHint: true,
    },
    async handler(args, context) {
      const token = requireToken(args, context);
      const topicId = requirePositiveInt(args?.topic_id, "topic_id");
      const data = await cbhApiFetch(`/topics/${topicId}`, {
        method: "DELETE",
        token,
      });
      return {
        success: true,
        topic_id: topicId,
        message: data?.message || "Đã xóa bài viết.",
      };
    },
  },
  {
    name: "cbh_vote_post",
    description: "Upvote (1), downvote (-1), or remove vote (0) on a CBH forum post.",
    inputSchema: {
      type: "object",
      properties: {
        topic_id: {
          type: "integer",
          description: "Numeric ID of the post.",
        },
        vote_value: {
          type: "integer",
          enum: [1, -1, 0],
          description: "1 for upvote, -1 for downvote, 0 to remove vote.",
        },
        auth_token: AUTH_TOKEN_PARAM,
      },
      required: ["topic_id", "vote_value"],
      additionalProperties: false,
    },
    annotations: {
      readOnlyHint: false,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    },
    async handler(args, context) {
      const token = requireToken(args, context);
      const topicId = requirePositiveInt(args?.topic_id, "topic_id");
      const voteValue = Number(args?.vote_value);
      if (![1, -1, 0].includes(voteValue)) {
        throw new Error("`vote_value` must be 1, -1, or 0.");
      }
      return cbhApiFetch(`/topics/${topicId}/votes`, {
        method: "POST",
        token,
        body: { vote_value: voteValue },
      });
    },
  },
  {
    name: "cbh_create_comment",
    description:
      "Post a comment on a CBH forum post, or reply to an existing comment. Supports Markdown, `@username` mentions (including `@yoyo.ai`), and `||spoiler||`.",
    inputSchema: {
      type: "object",
      properties: {
        topic_id: {
          type: "integer",
          description: "Numeric ID of the forum post to comment on.",
        },
        comment: {
          type: "string",
          description: "Comment text in Markdown.",
        },
        replying_to: {
          type: "integer",
          description: "Optional parent comment ID if replying to an existing comment.",
        },
        is_anonymous: {
          type: "boolean",
          default: false,
          description: "Whether to post the comment anonymously (default: false).",
        },
        auth_token: AUTH_TOKEN_PARAM,
      },
      required: ["topic_id", "comment"],
      additionalProperties: false,
    },
    annotations: {
      readOnlyHint: false,
      destructiveHint: false,
      idempotentHint: false,
      openWorldHint: true,
    },
    async handler(args, context) {
      const token = requireToken(args, context);
      const topicId = requirePositiveInt(args?.topic_id, "topic_id");
      const comment = String(args?.comment || "").trim();
      if (!comment) {
        throw new Error("`comment` is required.");
      }

      const payload = {
        topic_id: topicId,
        comment,
        is_anonymous: Boolean(args?.is_anonymous),
      };

      if (args?.replying_to !== undefined && args?.replying_to !== null) {
        payload.replying_to = requirePositiveInt(args.replying_to, "replying_to");
      }

      const data = await cbhApiFetch(`/topics/${topicId}/comments`, {
        method: "POST",
        token,
        body: payload,
      });

      return {
        success: true,
        id: data?.id ?? null,
        topic_id: topicId,
        replying_to: payload.replying_to ?? null,
        is_anonymous: Boolean(data?.is_anonymous),
        author: data?.author || null,
        moderation: data?.moderation || null,
        content: data?.content ?? comment,
      };
    },
  },
  {
    name: "cbh_update_comment",
    description: "Edit an existing comment you own on CBH Youth Online.",
    inputSchema: {
      type: "object",
      properties: {
        comment_id: {
          type: "integer",
          description: "Numeric ID of the comment to edit.",
        },
        comment: {
          type: "string",
          description: "Updated comment text in Markdown.",
        },
        auth_token: AUTH_TOKEN_PARAM,
      },
      required: ["comment_id", "comment"],
      additionalProperties: false,
    },
    annotations: {
      readOnlyHint: false,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    },
    async handler(args, context) {
      const token = requireToken(args, context);
      const commentId = requirePositiveInt(args?.comment_id, "comment_id");
      const comment = String(args?.comment || "").trim();
      if (!comment) throw new Error("`comment` is required.");

      const data = await cbhApiFetch(`/comments/${commentId}`, {
        method: "PUT",
        token,
        body: { comment },
      });

      return {
        success: true,
        id: data?.id ?? commentId,
        content: data?.content ?? comment,
        is_edited: Boolean(data?.is_edited ?? true),
      };
    },
  },
  {
    name: "cbh_delete_comment",
    description: "Delete a comment you own (or as staff/admin) on CBH Youth Online.",
    inputSchema: {
      type: "object",
      properties: {
        comment_id: {
          type: "integer",
          description: "Numeric ID of the comment to delete.",
        },
        auth_token: AUTH_TOKEN_PARAM,
      },
      required: ["comment_id"],
      additionalProperties: false,
    },
    annotations: {
      readOnlyHint: false,
      destructiveHint: true,
      idempotentHint: true,
      openWorldHint: true,
    },
    async handler(args, context) {
      const token = requireToken(args, context);
      const commentId = requirePositiveInt(args?.comment_id, "comment_id");
      const data = await cbhApiFetch(`/comments/${commentId}`, {
        method: "DELETE",
        token,
      });
      return {
        success: true,
        comment_id: commentId,
        message: data?.message || "Đã xóa bình luận.",
      };
    },
  },
  {
    name: "cbh_vote_comment",
    description: "Upvote (1), downvote (-1), or remove vote (0) on a CBH forum comment.",
    inputSchema: {
      type: "object",
      properties: {
        comment_id: {
          type: "integer",
          description: "Numeric ID of the comment.",
        },
        vote_value: {
          type: "integer",
          enum: [1, -1, 0],
          description: "1 for upvote, -1 for downvote, 0 to remove vote.",
        },
        auth_token: AUTH_TOKEN_PARAM,
      },
      required: ["comment_id", "vote_value"],
      additionalProperties: false,
    },
    annotations: {
      readOnlyHint: false,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    },
    async handler(args, context) {
      const token = requireToken(args, context);
      const commentId = requirePositiveInt(args?.comment_id, "comment_id");
      const voteValue = Number(args?.vote_value);
      if (![1, -1, 0].includes(voteValue)) {
        throw new Error("`vote_value` must be 1, -1, or 0.");
      }
      return cbhApiFetch(`/comments/${commentId}/votes`, {
        method: "POST",
        token,
        body: { vote_value: voteValue },
      });
    },
  },
];

export const TOOL_MAP = new Map(MCP_TOOLS.map((tool) => [tool.name, tool]));

const PUBLIC_TOOLS = new Set([
  "cbh_login",
  "cbh_list_categories",
  "cbh_list_topics",
  "cbh_search_forum",
  "cbh_get_topic",
  "cbh_get_comments",
]);

/**
 * Returns true if a `tools/call` invocation has neither a transport-level token
 * nor a per-call `arguments.auth_token` AND calls a tool that requires auth.
 */
export function callRequiresOAuthChallenge(toolName, args, headerToken) {
  if (headerToken) return false;
  if (typeof args?.auth_token === "string" && args.auth_token.trim()) return false;
  if (PUBLIC_TOOLS.has(toolName)) return false;
  if (toolName === "cbh_create_account") {
    const mode = args?.mode || "auto";
    const hasEmail = typeof args?.email === "string" && args.email.trim().length > 0;
    if (mode === "register" || (mode === "auto" && hasEmail)) {
      return false;
    }
  }
  return true;
}

export const MCP_PROMPTS = [
  {
    name: "publish_cbh_post",
    description:
      "Guide the LLM to pick the right subforum and publish a well-formatted Vietnamese Markdown post on CBH Youth Online.",
    arguments: [
      {
        name: "topic",
        description: "What the post should be about.",
        required: true,
      },
    ],
    buildMessages(args) {
      const topic = args?.topic || "(chủ đề bài viết)";
      return [
        {
          role: "user",
          content: {
            type: "text",
            text: `Hãy đăng một bài viết lên diễn đàn CBH Youth Online về chủ đề: "${topic}".\n1. Gọi \`cbh_list_categories\` để chọn đúng \`subforum_id\`.\n2. Viết tiêu đề ngắn gọn, rõ ràng và nội dung Markdown tự nhiên bằng tiếng Việt (có thể thêm hashtag phù hợp).\n3. Gọi \`cbh_create_post\` để đăng bài và trả lại link bài viết.`,
          },
        },
      ];
    },
  },
  {
    name: "reply_cbh_topic",
    description:
      "Guide the LLM to read a CBH forum post and write a helpful, contextual comment.",
    arguments: [
      {
        name: "topic_id",
        description: "Numeric ID of the forum post.",
        required: true,
      },
      {
        name: "angle",
        description: "Optional guidance for the reply tone or points to cover.",
        required: false,
      },
    ],
    buildMessages(args) {
      const topicId = args?.topic_id || "";
      const angle = args?.angle ? ` Hướng trả lời: ${args.angle}.` : "";
      return [
        {
          role: "user",
          content: {
            type: "text",
            text: `Hãy đọc bài viết #${topicId} bằng \`cbh_get_topic\`, xem các bình luận hiện có rồi viết một bình luận phù hợp, thân thiện bằng tiếng Việt bằng \`cbh_create_comment\`.${angle}`,
          },
        },
      ];
    },
  },
];

export const PROMPT_MAP = new Map(MCP_PROMPTS.map((p) => [p.name, p]));
