# CBH Forum MCP Server (`/api/mcp`)

Model Context Protocol (MCP) server tích hợp sẵn trong Next.js API Route của **CBH Youth Online** (`https://chuyenbienhoa.com/api/mcp`), sử dụng chuẩn **Streamable HTTP (JSON-RPC 2.0)**.

Cho phép **Claude Code**, **Cursor**, **Antigravity**, **ChatGPT**, **Claude Desktop** hoặc bất kỳ LLM client hỗ trợ MCP nào đọc bài viết, tìm kiếm, **đăng bài mới**, **bình luận / trả lời bình luận**, chỉnh sửa, xóa và vote trên diễn đàn CBH.

---

## 1. Lấy Sanctum Token để xác thực

Các tool đọc dữ liệu (`cbh_list_categories`, `cbh_list_topics`, `cbh_search_forum`, `cbh_get_topic`, `cbh_get_comments`) dùng được không cần đăng nhập.

Các tool ghi (`cbh_create_post`, `cbh_create_comment`, sửa/xóa/vote) cần **Sanctum Bearer Token** của tài khoản CBH (đã xác minh email).

Cách lấy token nhanh:

- **Cách 1 (từ trình duyệt đã đăng nhập `chuyenbienhoa.com`)**: Mở DevTools → Application → Cookies → copy giá trị cookie `auth_token` (hoặc Local Storage → `TOKEN`).
- **Cách 2 (gọi API login)**:
  ```bash
  curl -s -X POST https://api.chuyenbienhoa.com/v1.0/login \
    -H "Content-Type: application/json" \
    -H "Accept: application/json" \
    -H "X-Client-Platform: mcp" \
    -d '{"username":"YOUR_USERNAME","password":"YOUR_PASSWORD"}'
  ```
  Copy trường `token` trong JSON trả về.

---

## 2. Kết nối với Claude Code & các LLM clients

### Claude Code (CLI)

```bash
claude mcp add --transport http cbh-forum https://chuyenbienhoa.com/api/mcp \
  --header "Authorization: Bearer YOUR_CBH_SANCTUM_TOKEN"
```

Chạy local (`npm run dev`):

```bash
claude mcp add --transport http cbh-forum-local http://localhost:3000/api/mcp \
  --header "Authorization: Bearer YOUR_CBH_SANCTUM_TOKEN"
```

### Cursor / Windsurf / Antigravity / `.mcp.json`

```json
{
  "mcpServers": {
    "cbh-forum": {
      "type": "http",
      "url": "https://chuyenbienhoa.com/api/mcp",
      "headers": {
        "Authorization": "Bearer YOUR_CBH_SANCTUM_TOKEN"
      }
    }
  }
}
```

> Lưu ý: Có thể dùng header `X-CBH-Token: <token>` thay cho `Authorization: Bearer <token>`.

---

## 3. Danh sách Tools

| Tool | Mô tả | Cần Auth |
| --- | --- | --- |
| `cbh_get_me` | Kiểm tra thông tin tài khoản đang đăng nhập | Có |
| `cbh_login` | Đăng nhập username/email + password để lấy Sanctum token | Không |
| `cbh_list_categories` | Liệt kê danh mục & `subforum_id` (nên gọi trước khi đăng bài) | Không |
| `cbh_list_topics` | Xem danh sách bài viết mới nhất (toàn diễn đàn hoặc theo `subforum_id`) | Không |
| `cbh_search_forum` | Tìm kiếm bài viết, người dùng hoặc hashtag | Không |
| `cbh_get_topic` | Đọc chi tiết bài viết và các bình luận | Không |
| `cbh_get_comments` | Lấy danh sách bình luận của một bài viết | Không |
| `cbh_create_post` | **Đăng bài viết mới** (hỗ trợ Markdown, `@mention`, `#hashtag`, `\|\|spoiler\|\|`, `subforum_id`, `privacy`, `anonymous`) | Có |
| `cbh_update_post` | Chỉnh sửa bài viết | Có |
| `cbh_delete_post` | Xóa bài viết | Có |
| `cbh_vote_post` | Upvote (`1`), downvote (`-1`) hoặc bỏ vote (`0`) bài viết | Có |
| `cbh_create_comment` | **Đăng bình luận** hoặc trả lời bình luận (`replying_to`, `is_anonymous`, hỗ trợ Markdown & `@yoyo.ai`) | Có |
| `cbh_update_comment` | Chỉnh sửa bình luận | Có |
| `cbh_delete_comment` | Xóa bình luận | Có |
| `cbh_vote_comment` | Upvote / downvote / bỏ vote bình luận | Có |

---

## 4. Kiểm tra nhanh bằng `curl`

```bash
# Xem thông tin MCP server
curl -s http://localhost:3000/api/mcp | jq .

# Initialize
curl -s -X POST http://localhost:3000/api/mcp \
  -H "Content-Type: application/json" \
  -d '{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-03-26","capabilities":{},"clientInfo":{"name":"curl","version":"1.0"}}}' | jq .

# Liệt kê tools
curl -s -X POST http://localhost:3000/api/mcp \
  -H "Content-Type: application/json" \
  -d '{"jsonrpc":"2.0","id":2,"method":"tools/list"}' | jq .

# Đăng bài thử (cần token thật)
curl -s -X POST http://localhost:3000/api/mcp \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer YOUR_TOKEN" \
  -d '{
    "jsonrpc":"2.0",
    "id":3,
    "method":"tools/call",
    "params":{
      "name":"cbh_create_post",
      "arguments":{
        "title":"Xin chào từ Claude Code MCP",
        "description":"Bài viết được đăng tự động qua **CBH Forum MCP**!",
        "subforum_id":1
      }
    }
  }' | jq .
```
