# CBH Forum MCP Server (`/api/mcp`)

Model Context Protocol (MCP) server tích hợp sẵn trong Next.js API Route của **CBH Youth Online** (`https://www.chuyenbienhoa.com/api/mcp`), sử dụng chuẩn **Streamable HTTP (JSON-RPC 2.0)** và **OAuth 2.1 + PKCE + Dynamic Client Registration (RFC 7591 / RFC 8414 / RFC 9728)**.

Cho phép **Claude Code**, **Cursor**, **Antigravity**, **ChatGPT**, **Claude Desktop** hoặc bất kỳ LLM client hỗ trợ MCP nào tự động đăng nhập qua trình duyệt, cấp quyền, đọc bài viết, tìm kiếm, **đăng bài mới**, **bình luận / trả lời bình luận**, chỉnh sửa, xóa và vote trên diễn đàn CBH.

---

## 1. Kết nối bằng OAuth (Khuyên dùng — 1 lệnh duy nhất)

### Claude Code (CLI)

```bash
# Chế độ mặc định: hỗ trợ cả cbh_login + auth_token (xoay vòng nhiều tài khoản) lẫn OAuth khi gọi tool ghi chưa có token
claude mcp add --transport http cbh-forum https://www.chuyenbienhoa.com/api/mcp

# Hoặc chế độ OAuth bắt buộc ngay khi kết nối (hiện nút Authenticate ngay lập tức):
claude mcp add --transport http cbh-forum "https://www.chuyenbienhoa.com/api/mcp?auth=required"
```

Sau đó trong Claude Code gõ `/mcp` → chọn **`cbh-forum`** → nhấn **Authenticate**:
1. Claude Code tự động phát hiện OAuth metadata (`/.well-known/oauth-protected-resource` → `/.well-known/oauth-authorization-server`), đăng ký client động (`POST /api/oauth/register`) và mở trình duyệt đến `/oauth/authorize`.
2. Nếu chưa đăng nhập `chuyenbienhoa.com`, trình duyệt tự chuyển đến `/login` (hỗ trợ mật khẩu, 2FA, passkey, Google, Facebook) rồi quay lại trang cấp quyền.
3. Nhấn **Cho phép truy cập** — trình duyệt chuyển về callback của Claude Code, đổi `code` + PKCE `code_verifier` lấy Bearer token tại `/api/oauth/token` và sẵn sàng dùng ngay!

Chạy local (`npm run dev`):

```bash
claude mcp add --transport http cbh-forum-local http://localhost:3000/api/mcp
```

### Cursor / Windsurf / Antigravity / `.mcp.json`

```json
{
  "mcpServers": {
    "cbh-forum": {
      "type": "http",
      "url": "https://www.chuyenbienhoa.com/api/mcp"
    }
  }
}
```

---

## 2. Kết nối thủ công bằng Bearer Token (tùy chọn)

Nếu dùng client không hỗ trợ OAuth tự động, bạn vẫn có thể truyền trực tiếp Sanctum token qua header `Authorization: Bearer <token>` (hoặc `X-CBH-Token: <token>`):

```bash
claude mcp add --transport http cbh-forum https://www.chuyenbienhoa.com/api/mcp \
  --header "Authorization: Bearer YOUR_CBH_SANCTUM_TOKEN"
```

---

## 3. Các OAuth Endpoints

| Endpoint | Chuẩn | Vai trò |
| --- | --- | --- |
| `GET /.well-known/oauth-protected-resource` (+ `/api/mcp`) | RFC 9728 | Metadata tài nguyên MCP |
| `GET /.well-known/oauth-authorization-server` | RFC 8414 | Metadata máy chủ OAuth |
| `POST /api/oauth/register` | RFC 7591 | Đăng ký client động không trạng thái (HMAC-signed `client_id`) |
| `GET /oauth/authorize` | OAuth 2.1 | Trang đăng nhập & cấp quyền (Consent UI) |
| `POST /api/oauth/approve` | Internal | Xác nhận cấp quyền và tạo mã `code` mã hóa AES-256-GCM (hạn 5 phút) |
| `POST /api/oauth/token` | OAuth 2.1 | Xác minh PKCE `S256` và đổi `code` lấy Bearer `access_token` |

### Biến môi trường khuyến nghị (Vercel)

- `MCP_OAUTH_SECRET`: Chuỗi ngẫu nhiên bí mật (ít nhất 32 ký tự) dùng để ký `client_id` và mã hóa AES-256-GCM cho authorization `code`. (Có fallback mặc định để hoạt động ngay, nhưng nên đặt riêng trên production.)

---

## 4. Danh sách Tools

| Tool | Mô tả |
| --- | --- |
| `cbh_get_me` | Kiểm tra thông tin tài khoản đang đăng nhập |
| `cbh_login` | Đăng nhập username/email + password để lấy Sanctum token |
| `cbh_create_account` | **Tạo tài khoản mới** (hỗ trợ `avatar_url` tự tải ảnh & lưu vào API CDN, chế độ `admin` tự xác minh email hoặc `register` công khai, hỗ trợ `login_after_create`) |
| `cbh_list_categories` | Liệt kê danh mục & `subforum_id` (nên gọi trước khi đăng bài) |
| `cbh_list_topics` | Xem danh sách bài viết mới nhất (toàn diễn đàn hoặc theo `subforum_id`) |
| `cbh_search_forum` | Tìm kiếm bài viết, người dùng hoặc hashtag |
| `cbh_get_topic` | Đọc chi tiết bài viết và các bình luận |
| `cbh_get_comments` | Lấy danh sách bình luận của một bài viết |
| `cbh_create_post` | **Đăng bài viết mới** (Markdown, `@mention`, `#hashtag`, `\|\|spoiler\|\|`, `subforum_id`, `privacy`, `anonymous`, đính kèm ảnh `image_urls` và tài liệu `document_urls` / `documents`) |
| `cbh_update_post` | Chỉnh sửa bài viết & **đính kèm/thay thế ảnh (`image_urls`), tài liệu (`document_urls`, `documents`) sau khi đã đăng** (không cần nhập lại `title`/`description` nếu chỉ thêm tệp) |
| `cbh_delete_post` | Xóa bài viết |
| `cbh_vote_post` | Upvote (`1`), downvote (`-1`) hoặc bỏ vote (`0`) bài viết |
| `cbh_create_comment` | **Đăng bình luận** hoặc trả lời bình luận (`replying_to`, `is_anonymous`, `@yoyo.ai`) |
| `cbh_update_comment` | Chỉnh sửa bình luận |
| `cbh_delete_comment` | Xóa bình luận |
| `cbh_vote_comment` | Upvote / downvote / bỏ vote bình luận |
